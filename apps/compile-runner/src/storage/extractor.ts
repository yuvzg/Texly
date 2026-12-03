import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import tar from 'tar-stream';
import { pipeline } from 'node:stream/promises';

export class ExtractionError extends Error {
  constructor(
    message: string,
    public readonly code: string = 'EXTRACTION_FAILED',
  ) {
    super(message);
    this.name = 'ExtractionError';
  }
}

export interface ExtractionOptions {
  maxFiles?: number;
  maxTotalBytes?: number;
  maxFileBytes?: number;
  maxCompressionRatio?: number;
}

const DEFAULT_MAX_FILES = 1000;
const DEFAULT_MAX_BYTES = 512 * 1024 * 1024; // 512 MiB
const DEFAULT_MAX_FILE_BYTES = 100 * 1024 * 1024; // 100 MiB
const DEFAULT_MAX_COMPRESSION_RATIO = 100;
const MAX_PATH_LENGTH = 1024;
const MAX_SEGMENT_LENGTH = 255;
const MAX_PATH_DEPTH = 12;

const ALLOWED_ARCHIVE_EXTENSIONS = new Set([
  '.tex',
  '.bib',
  '.sty',
  '.cls',
  '.bst',
  '.txt',
  '.md',
  '.csv',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.pdf',
  '.eps',
  '.svg',
  '.ttf',
  '.otf',
]);

const FORBIDDEN_BASENAMES = new Set(['.latexmkrc', 'latexmkrc']);

function hasControlChars(str: string): boolean {
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if ((code >= 0 && code <= 31) || code === 127) {
      return true;
    }
  }
  return false;
}

async function assertNoSymlinkComponents(rootDir: string, targetPath: string): Promise<void> {
  const rel = path.relative(rootDir, targetPath);
  if (!rel || rel === '.') return;
  const parts = rel.split(path.sep).filter(Boolean);
  let current = rootDir;
  for (const part of parts) {
    current = path.join(current, part);
    try {
      const stat = await fs.promises.lstat(current);
      if (stat.isSymbolicLink()) {
        throw new ExtractionError(
          `Refusing to traverse symbolic link component: '${part}'`,
          'SYMLINK_TRAVERSAL',
        );
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        break;
      }
      throw err;
    }
  }
}

export async function safeExtractTar(
  archivePath: string,
  targetDir: string,
  options: ExtractionOptions = {},
): Promise<{ extractedFiles: string[]; totalBytes: number }> {
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_BYTES;
  const maxFileBytes = Math.min(options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES, maxTotalBytes);
  const maxCompressionRatio = options.maxCompressionRatio ?? DEFAULT_MAX_COMPRESSION_RATIO;

  const resolvedTargetDir = path.resolve(targetDir);
  await fs.promises.mkdir(resolvedTargetDir, { recursive: true });

  const seenPaths = new Set<string>();
  const extractedFiles: string[] = [];
  const createdEntries: string[] = [];
  let fileCount = 0;
  let totalBytes = 0;
  let declaredTotalBytes = 0;
  let compressedBytesRead = 0;

  // Check if file is gzipped (starts with 0x1f 0x8b)
  const fd = await fs.promises.open(archivePath, 'r');
  const magic = Buffer.alloc(2);
  await fd.read(magic, 0, 2, 0);
  await fd.close();
  const isGzipped = magic[0] === 0x1f && magic[1] === 0x8b;

  const extract = tar.extract();
  const sourceStream = fs.createReadStream(archivePath);
  sourceStream.on('data', (chunk: Buffer | string) => {
    compressedBytesRead += typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.length;
  });

  const decompressor = isGzipped ? zlib.createGunzip() : null;

  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false;

      function fail(err: unknown) {
        if (settled) return;
        settled = true;
        try {
          sourceStream.destroy();
          if (decompressor) decompressor.destroy();
          extract.destroy();
        } catch {
          // Ignore
        }
        reject(err instanceof Error ? err : new ExtractionError(String(err)));
      }

      extract.on('entry', async (header, stream, next) => {
        try {
          if (settled) {
            stream.resume();
            return;
          }

          const entryType = header.type;

          // 1. Strictly forbid symlinks, hardlinks, FIFOs, devices
          if (entryType === 'symlink' || entryType === 'link') {
            stream.resume();
            fail(
              new ExtractionError(
                `Archive contains forbidden link entry: '${header.name}' (type=${entryType})`,
                'FORBIDDEN_LINK',
              ),
            );
            return;
          }

          if (entryType !== 'file' && entryType !== 'directory') {
            stream.resume();
            fail(
              new ExtractionError(
                `Archive contains forbidden special file: '${header.name}' (type=${entryType})`,
                'FORBIDDEN_SPECIAL_FILE',
              ),
            );
            return;
          }

          // 2. Normalize Unicode (NFC) and validate entry path
          const rawName = header.name.normalize('NFC').trim();

          if (!rawName || rawName === '.' || rawName === './') {
            if (entryType === 'directory') {
              stream.resume();
              next();
              return;
            }
            stream.resume();
            fail(new ExtractionError('Archive contains empty entry path', 'INVALID_PATH'));
            return;
          }

          if (
            rawName.length > MAX_PATH_LENGTH ||
            Buffer.byteLength(rawName, 'utf8') > MAX_PATH_LENGTH
          ) {
            stream.resume();
            fail(
              new ExtractionError(
                `Archive entry path exceeds ${MAX_PATH_LENGTH} bytes`,
                'PATH_TOO_LONG',
              ),
            );
            return;
          }

          if (
            path.isAbsolute(rawName) ||
            rawName.startsWith('/') ||
            rawName.startsWith('\\') ||
            rawName.includes('\\') ||
            hasControlChars(rawName)
          ) {
            stream.resume();
            fail(
              new ExtractionError(
                `Archive entry path is absolute or contains forbidden characters: '${rawName}'`,
                'PATH_TRAVERSAL',
              ),
            );
            return;
          }

          // Validate segments
          const stripped = rawName.replace(/^\.\//, '').replace(/\/+$/, '');
          const segments = stripped.split('/').filter((s) => s.length > 0);
          if (segments.length > MAX_PATH_DEPTH) {
            stream.resume();
            fail(
              new ExtractionError(
                `Archive entry exceeds maximum directory depth (${MAX_PATH_DEPTH}): '${rawName}'`,
                'PATH_DEPTH_EXCEEDED',
              ),
            );
            return;
          }

          for (const seg of segments) {
            if (
              seg === '..' ||
              seg === '.' ||
              seg.startsWith('-') ||
              Buffer.byteLength(seg, 'utf8') > MAX_SEGMENT_LENGTH
            ) {
              stream.resume();
              fail(
                new ExtractionError(
                  `Archive entry attempts path traversal (invalid segment '${seg}'): '${rawName}'`,
                  'PATH_TRAVERSAL',
                ),
              );
              return;
            }
          }

          const normalizedRelative = path.normalize(segments.join('/'));
          if (
            normalizedRelative === '..' ||
            normalizedRelative.startsWith(`..${path.sep}`) ||
            normalizedRelative.startsWith('../')
          ) {
            stream.resume();
            fail(
              new ExtractionError(
                `Archive entry attempts path traversal: '${rawName}'`,
                'PATH_TRAVERSAL',
              ),
            );
            return;
          }

          const destPath = path.resolve(resolvedTargetDir, normalizedRelative);
          if (
            !destPath.startsWith(resolvedTargetDir + path.sep) &&
            destPath !== resolvedTargetDir
          ) {
            stream.resume();
            fail(
              new ExtractionError(
                `Archive entry resolves outside target directory: '${rawName}'`,
                'PATH_TRAVERSAL',
              ),
            );
            return;
          }

          // 3. Skip/strip forbidden latexmkrc config files at any depth
          const basename = path.basename(normalizedRelative);
          if (entryType === 'file' && FORBIDDEN_BASENAMES.has(basename.toLowerCase())) {
            stream.resume();
            next();
            return;
          }

          // 4. Enforce allowed file extensions for regular files
          if (entryType === 'file' && basename !== '.gitkeep') {
            const ext = path.extname(basename).toLowerCase();
            if (!ALLOWED_ARCHIVE_EXTENSIONS.has(ext)) {
              stream.resume();
              fail(
                new ExtractionError(
                  `Archive contains unsupported file type '${ext}': '${normalizedRelative}'`,
                  'FORBIDDEN_FILE_TYPE',
                ),
              );
              return;
            }
          }

          // 5. Case-insensitive + Unicode NFC collision detection
          const collisionKey = normalizedRelative.normalize('NFC').toLowerCase();
          if (entryType === 'file') {
            if (seenPaths.has(collisionKey)) {
              stream.resume();
              fail(
                new ExtractionError(
                  `Archive contains duplicate or case-colliding (Unicode NFC) file: '${rawName}'`,
                  'DUPLICATE_ENTRY',
                ),
              );
              return;
            }
            seenPaths.add(collisionKey);

            fileCount++;
            if (fileCount > maxFiles) {
              stream.resume();
              fail(
                new ExtractionError(
                  `Archive exceeds maximum file count limit (${maxFiles})`,
                  'MAX_FILES_EXCEEDED',
                ),
              );
              return;
            }

            // Pre-check declared header size before streaming
            const declaredSize = header.size ?? 0;
            if (declaredSize < 0 || declaredSize > maxFileBytes) {
              stream.resume();
              fail(
                new ExtractionError(
                  `Archive entry '${rawName}' size (${declaredSize} bytes) exceeds per-file limit (${maxFileBytes} bytes)`,
                  'SIZE_EXCEEDED',
                ),
              );
              return;
            }
            declaredTotalBytes += declaredSize;
            if (declaredTotalBytes > maxTotalBytes) {
              stream.resume();
              fail(
                new ExtractionError(
                  `Archive declared total size (${declaredTotalBytes} bytes) exceeds limit (${maxTotalBytes} bytes)`,
                  'SIZE_EXCEEDED',
                ),
              );
              return;
            }
          }

          // 6. Verify no symlink exists along parent path, then extract
          await assertNoSymlinkComponents(resolvedTargetDir, path.dirname(destPath));

          if (entryType === 'directory') {
            await fs.promises.mkdir(destPath, { recursive: true });
            createdEntries.push(destPath);
            stream.resume();
            next();
            return;
          }

          await fs.promises.mkdir(path.dirname(destPath), { recursive: true });

          // Open with O_NOFOLLOW so kernel rejects any symlink at destPath
          const fileHandle = await fs.promises.open(
            destPath,
            fs.constants.O_WRONLY |
              fs.constants.O_CREAT |
              fs.constants.O_TRUNC |
              fs.constants.O_NOFOLLOW,
            0o644,
          );
          const writeStream = fileHandle.createWriteStream();
          createdEntries.push(destPath);

          let entryBytes = 0;
          stream.on('data', (chunk: unknown) => {
            const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
            entryBytes += buffer.length;
            totalBytes += buffer.length;

            if (entryBytes > maxFileBytes || totalBytes > maxTotalBytes) {
              stream.destroy();
              fail(
                new ExtractionError(
                  `Extracted archive contents exceed maximum size limit of ${maxTotalBytes} bytes`,
                  'SIZE_EXCEEDED',
                ),
              );
              return;
            }

            if (
              isGzipped &&
              totalBytes > 10 * 1024 * 1024 &&
              compressedBytesRead > 0 &&
              totalBytes / compressedBytesRead > maxCompressionRatio
            ) {
              stream.destroy();
              fail(
                new ExtractionError(
                  `Archive compression ratio exceeded safety limit (${maxCompressionRatio}:1)`,
                  'ARCHIVE_BOMB',
                ),
              );
            }
          });

          await pipeline(stream, writeStream);
          extractedFiles.push(normalizedRelative);

          if (!settled) {
            next();
          }
        } catch (err) {
          stream.resume();
          fail(err);
        }
      });

      extract.on('finish', () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      });

      extract.on('error', fail);
      sourceStream.on('error', fail);
      if (decompressor) {
        decompressor.on('error', fail);
      }

      if (decompressor) {
        sourceStream.pipe(decompressor).pipe(extract);
      } else {
        sourceStream.pipe(extract);
      }
    });
  } catch (err) {
    // Clean up any partial extraction on failure
    for (let i = createdEntries.length - 1; i >= 0; i--) {
      const entry = createdEntries[i];
      if (!entry) continue;
      try {
        await fs.promises.rm(entry, { recursive: true, force: true });
      } catch {
        // Best-effort cleanup
      }
    }
    throw err;
  }

  return {
    extractedFiles,
    totalBytes,
  };
}
