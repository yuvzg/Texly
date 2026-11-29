import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export interface JobWorkDir {
  jobDir: string;
  workDir: string;
  srcDir: string;
  outDir: string;
  auxDir: string;
}

const VALID_COMPILATION_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export class WorkDirManager {
  private readonly resolvedRoot: string;

  constructor(
    jobsRootDir: string,
    private readonly fallbackImage = 'texly/texlive:dev',
  ) {
    this.resolvedRoot = path.resolve(jobsRootDir);
  }

  async createJobDir(compilationId: string): Promise<JobWorkDir> {
    if (!VALID_COMPILATION_ID_REGEX.test(compilationId)) {
      throw new Error(`Invalid compilationId for workspace creation: '${compilationId}'`);
    }

    const jobDir = path.resolve(this.resolvedRoot, compilationId);
    if (!jobDir.startsWith(this.resolvedRoot + path.sep)) {
      throw new Error(`Workspace path escapes root directory: '${jobDir}'`);
    }

    const workDir = path.join(jobDir, 'work');
    const srcDir = path.join(workDir, 'src');
    const outDir = path.join(workDir, 'out');
    const auxDir = path.join(workDir, 'aux');

    await fs.promises.mkdir(srcDir, { recursive: true, mode: 0o755 });
    await fs.promises.mkdir(outDir, { recursive: true, mode: 0o777 });
    await fs.promises.mkdir(auxDir, { recursive: true, mode: 0o777 });

    // jobDir and srcDir are readable by UID 10001 but not writable;
    // workDir, outDir, and auxDir are writable by UID 10001 for TeX outputs.
    await fs.promises.chmod(jobDir, 0o755);
    await fs.promises.chmod(workDir, 0o777);
    await fs.promises.chmod(srcDir, 0o755);
    await fs.promises.chmod(outDir, 0o777);
    await fs.promises.chmod(auxDir, 0o777);

    return {
      jobDir,
      workDir,
      srcDir,
      outDir,
      auxDir,
    };
  }

  async cleanup(jobDir: string): Promise<void> {
    const resolvedJobDir = path.resolve(jobDir);
    if (!resolvedJobDir.startsWith(this.resolvedRoot + path.sep)) {
      throw new Error(`Refusing to clean up path outside jobs root: '${resolvedJobDir}'`);
    }

    if (!fs.existsSync(resolvedJobDir)) {
      return;
    }

    try {
      await fs.promises.rm(resolvedJobDir, { recursive: true, force: true });
    } catch {
      // If host cannot remove files created by UID 10001 (e.g. subdirectories created in container),
      // use execFileSync (no shell) with the container image to remove them cleanly
      try {
        execFileSync(
          'docker',
          [
            'run',
            '--rm',
            '--network=none',
            '--cap-drop=ALL',
            '-v',
            `${resolvedJobDir}:/clean_dir`,
            this.fallbackImage,
            'rm',
            '-rf',
            '/clean_dir/work',
          ],
          { stdio: 'ignore' },
        );
        await fs.promises.rm(resolvedJobDir, { recursive: true, force: true });
      } catch {
        // Best-effort cleanup
      }
    }
  }
}
