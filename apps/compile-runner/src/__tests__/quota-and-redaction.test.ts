import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { QuotaManager } from '../workdir/quota-manager.js';
import { WorkDirManager } from '../workdir/workdir-manager.js';
import { collectSafeOutputs, OutputCollectionError } from '../output/collector.js';
import { redactPresignedUrl } from '../logging/logger.js';

describe('Quota, Workspace Isolation, Output Safety & Redaction', () => {
  let tmpRoot: string;

  beforeEach(async () => {
    tmpRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'texly-sec-quota-'));
  });

  afterEach(async () => {
    await fs.promises.rm(tmpRoot, { recursive: true, force: true });
  });

  it('WorkDirManager rejects invalid or traversal compilationId', async () => {
    const manager = new WorkDirManager(tmpRoot);
    await expect(manager.createJobDir('../escape')).rejects.toThrow(/Invalid compilationId/);
    await expect(manager.createJobDir('job/../../etc')).rejects.toThrow(/Invalid compilationId/);
    await expect(manager.cleanup(path.resolve(tmpRoot, '../outside'))).rejects.toThrow(
      /outside jobs root/,
    );
  });

  it('QuotaManager measures regular files ignoring symlinks and enforces limit', async () => {
    const quota = new QuotaManager(tmpRoot, false);
    const workDir = path.join(tmpRoot, 'job-1', 'work');
    await fs.promises.mkdir(workDir, { recursive: true });

    // Create a symlink to a large file or /etc/passwd — must not be counted
    await fs.promises.symlink('/etc/passwd', path.join(workDir, 'passwd-link'));
    await fs.promises.writeFile(path.join(workDir, 'data.bin'), Buffer.alloc(2048));

    const checkPass = await quota.checkWorkDirUsage(workDir, 1);
    expect(checkPass.usedBytes).toBe(2048);
    expect(checkPass.exceeded).toBe(false);
    expect(checkPass.enforcedBy).toBe('host-du');

    // Exceed 0.001 MB (~1024 bytes)
    const checkFail = await quota.checkWorkDirUsage(workDir, 0.001);
    expect(checkFail.exceeded).toBe(true);
  });

  it('collectSafeOutputs ignores symlinks in /work/out and blocks O_NOFOLLOW log symlink', async () => {
    const manager = new WorkDirManager(tmpRoot);
    const workDirs = await manager.createJobDir('job-symlink-out');

    // Plant a symlink for main.pdf pointing to /etc/passwd
    await fs.promises.symlink('/etc/passwd', path.join(workDirs.outDir, 'main.pdf'));
    await fs.promises.writeFile(path.join(workDirs.outDir, 'main.log'), 'This is pdfTeX\n');

    const outputs = await collectSafeOutputs(workDirs, 'main.tex', {
      timeoutSec: 60,
      memoryMb: 1024,
      cpus: 1,
      pidsLimit: 256,
      maxPdfMb: 50,
      maxLogMb: 5,
      maxOutputFiles: 200,
      workDirMb: 512,
    });

    expect(outputs.pdfPath).toBeUndefined();
    expect(outputs.logPath).toBe(path.join(workDirs.outDir, 'main.log'));
  });

  it('collectSafeOutputs rejects PDFs exceeding maxPdfMb', async () => {
    const manager = new WorkDirManager(tmpRoot);
    const workDirs = await manager.createJobDir('job-big-pdf');

    await fs.promises.writeFile(
      path.join(workDirs.outDir, 'main.pdf'),
      Buffer.alloc(2 * 1024 * 1024),
    );
    await fs.promises.writeFile(path.join(workDirs.outDir, 'main.log'), 'ok');

    await expect(
      collectSafeOutputs(workDirs, 'main.tex', {
        timeoutSec: 60,
        memoryMb: 1024,
        cpus: 1,
        pidsLimit: 256,
        maxPdfMb: 1,
        maxLogMb: 5,
        maxOutputFiles: 200,
        workDirMb: 512,
      }),
    ).rejects.toThrowError(OutputCollectionError);
  });

  it('redactPresignedUrl strips query signatures and credentials', () => {
    const raw =
      'https://r2.example.com/ws/w1/p/p1/inputs.tar.gz?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=deadbeef1234';
    const redacted = redactPresignedUrl(raw);
    expect(redacted).toBe('https://r2.example.com/ws/w1/p/p1/inputs.tar.gz?[REDACTED]');
    expect(redacted).not.toContain('deadbeef1234');
    expect(redactPresignedUrl('not-a-url')).toBe('[REDACTED_URL]');
  });
});
