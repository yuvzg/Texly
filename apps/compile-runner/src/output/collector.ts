import fs from 'node:fs';
import path from 'node:path';
import type { CompileLimits } from '@texly/shared';
import type { JobWorkDir } from '../workdir/workdir-manager.js';

export class OutputCollectionError extends Error {
  constructor(
    message: string,
    public readonly code: string = 'OUTPUT_COLLECTION_FAILED',
  ) {
    super(message);
    this.name = 'OutputCollectionError';
  }
}

export interface CollectedOutputs {
  pdfPath?: string | undefined;
  pdfSizeBytes?: number | undefined;
  synctexPath?: string | undefined;
  synctexSizeBytes?: number | undefined;
  logPath: string;
  logSizeBytes: number;
  rawLogContent: string;
  totalOutputFileCount: number;
}

async function assertRegularFileNoSymlink(filePath: string): Promise<number> {
  const stat = await fs.promises.lstat(filePath);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new OutputCollectionError(
      `Output artifact is not a regular file: '${path.basename(filePath)}'`,
      'UNSAFE_OUTPUT_FILE',
    );
  }
  return stat.size;
}

export async function collectSafeOutputs(
  workDirs: JobWorkDir,
  mainFile: string,
  limits: CompileLimits,
): Promise<CollectedOutputs> {
  const mainBasename = path.basename(mainFile, path.extname(mainFile));
  if (
    !mainBasename ||
    mainBasename.includes('/') ||
    mainBasename.includes('\\') ||
    mainBasename.includes('..') ||
    mainBasename.includes('\0')
  ) {
    throw new OutputCollectionError(
      'Invalid main file basename for output collection',
      'INVALID_NAME',
    );
  }

  const maxPdfBytes = limits.maxPdfMb * 1024 * 1024;
  const maxLogBytes = limits.maxLogMb * 1024 * 1024;
  const maxWorkDirBytes = limits.workDirMb * 1024 * 1024;
  const maxOutputFiles = limits.maxOutputFiles;

  let totalOutputFileCount = 0;
  let totalOutputBytes = 0;

  // Function to safely scan directory with lstat (ignoring symlinks, FIFOs, devices)
  async function scanDirectory(
    dirPath: string,
    depth = 0,
  ): Promise<Map<string, { fullPath: string; size: number }>> {
    const fileMap = new Map<string, { fullPath: string; size: number }>();
    if (depth > 16 || !fs.existsSync(dirPath)) {
      return fileMap;
    }

    const dirStat = await fs.promises.lstat(dirPath);
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
      return fileMap;
    }

    const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.name.includes('/') || entry.name.includes('\\') || entry.name.includes('\0')) {
        continue;
      }

      const entryPath = path.join(dirPath, entry.name);
      const stat = await fs.promises.lstat(entryPath);

      // Strictly reject symlinks, FIFOs, sockets, block/char devices
      if (stat.isSymbolicLink()) {
        continue;
      }

      if (stat.isDirectory()) {
        const subFiles = await scanDirectory(entryPath, depth + 1);
        for (const [k, v] of subFiles.entries()) {
          if (!fileMap.has(k)) {
            fileMap.set(k, v);
          }
        }
        continue;
      }

      if (stat.isFile()) {
        totalOutputFileCount++;
        if (totalOutputFileCount > maxOutputFiles) {
          throw new OutputCollectionError(
            `Total output files (${totalOutputFileCount}) exceeded maximum allowed limit (${maxOutputFiles})`,
            'MAX_OUTPUT_FILES_EXCEEDED',
          );
        }
        totalOutputBytes += stat.size;
        if (totalOutputBytes > maxWorkDirBytes) {
          throw new OutputCollectionError(
            `Total output size (${totalOutputBytes} bytes) exceeded workspace limit (${maxWorkDirBytes} bytes)`,
            'OUTPUT_TOO_LARGE',
          );
        }
        fileMap.set(entry.name, { fullPath: entryPath, size: stat.size });
      }
    }

    return fileMap;
  }

  const outFiles = await scanDirectory(workDirs.outDir);
  const auxFiles = await scanDirectory(workDirs.auxDir);

  // 1. Locate PDF (check /work/out/<mainBasename>.pdf)
  const expectedPdfName = `${mainBasename}.pdf`;
  const pdfEntry = outFiles.get(expectedPdfName);
  let pdfPath: string | undefined;
  let pdfSizeBytes: number | undefined;

  if (pdfEntry) {
    const verifiedSize = await assertRegularFileNoSymlink(pdfEntry.fullPath);
    if (verifiedSize > maxPdfBytes) {
      throw new OutputCollectionError(
        `PDF file size (${verifiedSize} bytes) exceeds limit of ${maxPdfBytes} bytes`,
        'OUTPUT_TOO_LARGE',
      );
    }
    pdfPath = pdfEntry.fullPath;
    pdfSizeBytes = verifiedSize;
  }

  // 2. Locate SyncTeX (check /work/out/<mainBasename>.synctex.gz)
  const expectedSyncTexName = `${mainBasename}.synctex.gz`;
  const synctexEntry = outFiles.get(expectedSyncTexName) || auxFiles.get(expectedSyncTexName);
  let synctexPath: string | undefined;
  let synctexSizeBytes: number | undefined;

  if (synctexEntry) {
    const verifiedSize = await assertRegularFileNoSymlink(synctexEntry.fullPath);
    synctexPath = synctexEntry.fullPath;
    synctexSizeBytes = verifiedSize;
  }

  // 3. Locate Log (check /work/out/<mainBasename>.log or /work/aux/<mainBasename>.log)
  const expectedLogName = `${mainBasename}.log`;
  const logEntry = outFiles.get(expectedLogName) || auxFiles.get(expectedLogName);

  let rawLogContent = '';
  let logPath = '';
  let logSizeBytes = 0;

  if (logEntry) {
    logPath = logEntry.fullPath;
    logSizeBytes = await assertRegularFileNoSymlink(logPath);

    // Open with O_NOFOLLOW to prevent TOCTOU symlink swap
    const fd = await fs.promises.open(logPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      if (logSizeBytes > maxLogBytes) {
        const headSize = Math.floor(maxLogBytes * 0.6);
        const tailSize = Math.floor(maxLogBytes * 0.4);

        const headBuf = Buffer.alloc(headSize);
        await fd.read(headBuf, 0, headSize, 0);

        const tailBuf = Buffer.alloc(tailSize);
        await fd.read(tailBuf, 0, tailSize, logSizeBytes - tailSize);

        const truncationNotice = '\n\n[... TEXLY LOG TRUNCATED DUE TO SIZE LIMIT ...]\n\n';
        rawLogContent = headBuf.toString('utf-8') + truncationNotice + tailBuf.toString('utf-8');
      } else {
        const buf = Buffer.alloc(logSizeBytes);
        await fd.read(buf, 0, logSizeBytes, 0);
        rawLogContent = buf.toString('utf-8');
      }
    } finally {
      await fd.close();
    }

    if (logSizeBytes > maxLogBytes) {
      const outFd = await fs.promises.open(
        logPath,
        fs.constants.O_WRONLY | fs.constants.O_TRUNC | fs.constants.O_NOFOLLOW,
        0o644,
      );
      try {
        await outFd.writeFile(rawLogContent, 'utf-8');
      } finally {
        await outFd.close();
      }
      logSizeBytes = Buffer.byteLength(rawLogContent);
    }
  } else {
    // If no log file generated, write an empty log file in outDir
    logPath = path.join(workDirs.outDir, expectedLogName);
    rawLogContent = 'No LaTeX log file was generated during compilation.';
    await fs.promises.writeFile(logPath, rawLogContent, 'utf-8');
    logSizeBytes = Buffer.byteLength(rawLogContent);
  }

  return {
    pdfPath,
    pdfSizeBytes,
    synctexPath,
    synctexSizeBytes,
    logPath,
    logSizeBytes,
    rawLogContent,
    totalOutputFileCount,
  };
}
