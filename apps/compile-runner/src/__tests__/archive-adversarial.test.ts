import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import tar from 'tar-stream';
import { pipeline } from 'node:stream/promises';
import { safeExtractTar, ExtractionError } from '../storage/extractor.js';

describe('Adversarial Archive Extraction Security Suite', () => {
  let tmpDir: string;
  let targetDir: string;

  beforeEach(async () => {
    tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'texly-adv-tar-'));
    targetDir = path.join(tmpDir, 'target');
    await fs.promises.mkdir(targetDir, { recursive: true });
  });

  afterEach(async () => {
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  });

  async function buildTar(
    tarPath: string,
    entries: {
      name: string;
      content?: string | Buffer;
      type?: 'file' | 'directory' | 'symlink' | 'link' | 'fifo' | 'character-device';
      linkname?: string;
    }[],
    gzip = false,
  ): Promise<void> {
    const pack = tar.pack();
    const dest = fs.createWriteStream(tarPath);
    const streams = gzip ? pipeline(pack, zlib.createGzip(), dest) : pipeline(pack, dest);

    for (const entry of entries) {
      const type = entry.type ?? 'file';
      if (type === 'directory') {
        pack.entry({ name: entry.name, type: 'directory' });
      } else if (type === 'symlink' || type === 'link') {
        pack.entry({ name: entry.name, type, linkname: entry.linkname ?? '/etc/passwd' });
      } else if (type === 'fifo' || type === 'character-device') {
        pack.entry({ name: entry.name, type });
      } else {
        const buf = Buffer.isBuffer(entry.content)
          ? entry.content
          : Buffer.from(entry.content ?? 'ok');
        pack.entry({ name: entry.name, size: buf.length, type: 'file' }, buf);
      }
    }
    pack.finalize();
    await streams;
  }

  it('rejects null bytes and control characters in filenames', async () => {
    const tarFile = path.join(tmpDir, 'nullbyte.tar');
    await buildTar(tarFile, [{ name: 'main\x00.tex', content: 'evil' }]);
    await expect(safeExtractTar(tarFile, targetDir)).rejects.toThrowError(ExtractionError);
  });

  it('rejects leading-hyphen segments and backslashes', async () => {
    const tarHyphen = path.join(tmpDir, 'hyphen.tar');
    await buildTar(tarHyphen, [{ name: '-rf.tex', content: 'evil' }]);
    await expect(safeExtractTar(tarHyphen, targetDir)).rejects.toThrowError(ExtractionError);

    const tarBackslash = path.join(tmpDir, 'backslash.tar');
    await buildTar(tarBackslash, [{ name: '..\\..\\etc\\passwd.tex', content: 'evil' }]);
    await expect(safeExtractTar(tarBackslash, targetDir)).rejects.toThrowError(ExtractionError);
  });

  it('rejects Unicode NFC vs NFD normalized path collisions', async () => {
    const tarFile = path.join(tmpDir, 'unicode.tar');
    await buildTar(tarFile, [
      { name: 'caf\u00e9.tex', content: 'NFC' },
      { name: 'cafe\u0301.tex', content: 'NFD' },
    ]);
    await expect(safeExtractTar(tarFile, targetDir)).rejects.toThrow(/colliding/i);
  });

  it('rejects filenames exceeding max segment or path length', async () => {
    const tarLongSeg = path.join(tmpDir, 'longseg.tar');
    await buildTar(tarLongSeg, [{ name: `${'a'.repeat(256)}.tex`, content: 'x' }]);
    await expect(safeExtractTar(tarLongSeg, targetDir)).rejects.toThrowError(ExtractionError);
  });

  it('rejects excessive directory depth (> 12)', async () => {
    const deepPath = `${Array.from({ length: 14 }, (_, i) => `d${i}`).join('/')}/main.tex`;
    const tarDeep = path.join(tmpDir, 'deep.tar');
    await buildTar(tarDeep, [{ name: deepPath, content: 'x' }]);
    await expect(safeExtractTar(tarDeep, targetDir)).rejects.toThrow(/depth/i);
  });

  it('rejects special file types (FIFO, character device)', async () => {
    const tarFifo = path.join(tmpDir, 'fifo.tar');
    await buildTar(tarFifo, [{ name: 'pipe.tex', type: 'fifo' }]);
    await expect(safeExtractTar(tarFifo, targetDir)).rejects.toThrow(/forbidden special file/i);
  });

  it('rejects unsupported executable/script extensions', async () => {
    const tarSh = path.join(tmpDir, 'script.tar');
    await buildTar(tarSh, [{ name: 'exploit.sh', content: '#!/bin/sh\nid' }]);
    await expect(safeExtractTar(tarSh, targetDir)).rejects.toThrow(/unsupported file type/i);
  });

  it('rejects oversized files exceeding maxTotalBytes and cleans up partial extraction', async () => {
    const tarBig = path.join(tmpDir, 'oversize.tar');
    await buildTar(tarBig, [
      { name: 'first.tex', content: 'hello' },
      { name: 'second.tex', content: Buffer.alloc(2048, 'A') },
    ]);

    await expect(safeExtractTar(tarBig, targetDir, { maxTotalBytes: 1024 })).rejects.toThrow(
      /exceeds/i,
    );

    // Partial extraction must be cleaned up
    expect(fs.existsSync(path.join(targetDir, 'first.tex'))).toBe(false);
  });

  it('rejects gzip archive bombs exceeding compression ratio limit', async () => {
    const tarBomb = path.join(tmpDir, 'bomb.tar.gz');
    // 12 MiB of zeroes compresses to ~12 KiB (>1000:1 ratio)
    await buildTar(
      tarBomb,
      [{ name: 'zeros.txt', content: Buffer.alloc(12 * 1024 * 1024, 0) }],
      true,
    );

    await expect(
      safeExtractTar(tarBomb, targetDir, {
        maxTotalBytes: 64 * 1024 * 1024,
        maxFileBytes: 64 * 1024 * 1024,
        maxCompressionRatio: 100,
      }),
    ).rejects.toThrow(/compression ratio/i);
  });

  it('strips nested .latexmkrc and latexmkrc files while keeping valid TeX files', async () => {
    const tarRc = path.join(tmpDir, 'nested-rc.tar');
    await buildTar(tarRc, [
      { name: 'main.tex', content: '\\documentclass{article}' },
      { name: 'sub/.latexmkrc', content: 'system("id");' },
      { name: 'sub/latexmkrc', content: 'system("id");' },
    ]);

    const res = await safeExtractTar(tarRc, targetDir);
    expect(res.extractedFiles).toEqual(['main.tex']);
    expect(fs.existsSync(path.join(targetDir, 'sub/.latexmkrc'))).toBe(false);
    expect(fs.existsSync(path.join(targetDir, 'sub/latexmkrc'))).toBe(false);
  });
});
