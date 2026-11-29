import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { logger } from '../logging/logger.js';

const execFileAsync = promisify(execFile);

export interface QuotaCheckResult {
  usedBytes: number;
  limitBytes: number;
  exceeded: boolean;
  enforcedBy: 'xfs' | 'host-du';
}

export class QuotaManager {
  private xfsSupported: boolean | null = null;

  constructor(
    private readonly jobsRootDir: string,
    private readonly enableXfsQuota: boolean = false,
  ) {}

  /**
   * Detects whether the jobsRootDir filesystem is XFS and `xfs_quota` is available.
   */
  async isXfsQuotaAvailable(): Promise<boolean> {
    if (!this.enableXfsQuota) return false;
    if (this.xfsSupported !== null) return this.xfsSupported;

    try {
      await fs.promises.mkdir(this.jobsRootDir, { recursive: true });
      const { stdout } = await execFileAsync('stat', ['-f', '-c', '%T', this.jobsRootDir]);
      const fsType = stdout.trim().toLowerCase();
      if (fsType !== 'xfs') {
        this.xfsSupported = false;
        return false;
      }
      await execFileAsync('which', ['xfs_quota']);
      this.xfsSupported = true;
      return true;
    } catch {
      this.xfsSupported = false;
      return false;
    }
  }

  /**
   * Derives a deterministic positive numeric XFS project ID (10000–2147483647) from compilationId.
   */
  deriveProjectId(compilationId: string): number {
    let hash = 2166136261;
    for (let i = 0; i < compilationId.length; i++) {
      hash ^= compilationId.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return 10000 + (Math.abs(hash) % 2000000000);
  }

  /**
   * Applies an XFS project quota to workDir if XFS quotas are enabled and supported.
   */
  async applyJobQuota(compilationId: string, workDir: string, limitMb: number): Promise<void> {
    if (!(await this.isXfsQuotaAvailable())) {
      return;
    }

    const projId = this.deriveProjectId(compilationId);
    const limitArg = `${Math.max(1, Math.floor(limitMb))}m`;

    try {
      await execFileAsync('xfs_quota', [
        '-x',
        '-c',
        `project -s -p ${workDir} ${projId}`,
        this.jobsRootDir,
      ]);
      await execFileAsync('xfs_quota', [
        '-x',
        '-c',
        `limit -p bsoft=${limitArg} bhard=${limitArg} ${projId}`,
        this.jobsRootDir,
      ]);
    } catch (err) {
      logger.warn(
        { err, compilationId, workDir },
        'Failed to apply XFS project quota; falling back to host disk-usage enforcement',
      );
    }
  }

  /**
   * Releases an XFS project quota after job completion.
   */
  async releaseJobQuota(compilationId: string): Promise<void> {
    if (!(await this.isXfsQuotaAvailable())) {
      return;
    }

    const projId = this.deriveProjectId(compilationId);
    try {
      await execFileAsync('xfs_quota', [
        '-x',
        '-c',
        `limit -p bsoft=0 bhard=0 ${projId}`,
        this.jobsRootDir,
      ]);
    } catch {
      // Best-effort quota release
    }
  }

  /**
   * Measures total regular-file bytes inside a directory using lstat (ignoring symlinks).
   */
  async measureDirBytes(dirPath: string): Promise<number> {
    let total = 0;

    async function walk(current: string, depth: number): Promise<void> {
      if (depth > 32) return;
      let entries: fs.Dirent[];
      try {
        entries = await fs.promises.readdir(current, { withFileTypes: true });
      } catch {
        return;
      }

      for (const entry of entries) {
        const fullPath = path.join(current, entry.name);
        try {
          const stat = await fs.promises.lstat(fullPath);
          if (stat.isSymbolicLink()) continue;
          if (stat.isDirectory()) {
            await walk(fullPath, depth + 1);
          } else if (stat.isFile()) {
            total += stat.size;
          }
        } catch {
          // Ignore disappeared files
        }
      }
    }

    await walk(dirPath, 0);
    return total;
  }

  /**
   * Verifies that workDir has not exceeded its byte limit.
   */
  async checkWorkDirUsage(workDir: string, limitMb: number): Promise<QuotaCheckResult> {
    const limitBytes = limitMb * 1024 * 1024;
    const usedBytes = await this.measureDirBytes(workDir);
    const xfsActive = await this.isXfsQuotaAvailable();

    return {
      usedBytes,
      limitBytes,
      exceeded: usedBytes > limitBytes,
      enforcedBy: xfsActive ? 'xfs' : 'host-du',
    };
  }
}
