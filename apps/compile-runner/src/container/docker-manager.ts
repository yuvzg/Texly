import Docker from 'dockerode';
import type { ContainerCreateOptions } from 'dockerode';
import fs from 'node:fs';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import type { CompileJobV1 } from '@texly/shared';
import { buildLatexmkArgv } from './command-builder.js';
import type { JobWorkDir } from '../workdir/workdir-manager.js';

export interface ContainerExecutionResult {
  exitCode: number;
  oomKilled: boolean;
  timedOut: boolean;
  cancelled?: boolean | undefined;
  durationMs: number;
  stdout: string;
  stderr: string;
  stdioTruncated: boolean;
}

export type CompileRuntime = 'runc' | 'runsc';

export interface DockerManagerOptions {
  socketPath?: string | undefined;
  image: string;
  texmfCnfPath: string;
  runtime?: CompileRuntime | undefined;
  seccompProfilePath?: string | undefined;
  apparmorProfile?: string | undefined;
  maxStdioBytes?: number | undefined;
}

const DEFAULT_MAX_STDIO_BYTES = 1024 * 1024; // 1 MiB

export class DockerManager {
  private docker: Docker;
  private image: string;
  private texmfCnfPath: string;
  private runtime: CompileRuntime;
  private seccompProfilePath: string | undefined;
  private apparmorProfile: string | undefined;
  private maxStdioBytes: number;
  private cachedSeccompJson: string | undefined;

  constructor(options: DockerManagerOptions) {
    this.docker = new Docker({ socketPath: options.socketPath || '/var/run/docker.sock' });
    this.image = options.image;
    this.texmfCnfPath = path.resolve(options.texmfCnfPath);
    this.runtime = options.runtime ?? 'runc';
    this.seccompProfilePath = options.seccompProfilePath
      ? path.resolve(options.seccompProfilePath)
      : undefined;
    this.apparmorProfile = options.apparmorProfile?.trim() || undefined;
    this.maxStdioBytes = options.maxStdioBytes ?? DEFAULT_MAX_STDIO_BYTES;
  }

  async ping(): Promise<boolean> {
    try {
      const res = await this.docker.ping();
      return res.toString().toLowerCase().includes('ok');
    } catch {
      return false;
    }
  }

  async checkRuntimeSupport(runtime: CompileRuntime = this.runtime): Promise<boolean> {
    try {
      const info = (await this.docker.info()) as { Runtimes?: Record<string, unknown> };
      if (!info.Runtimes) return runtime === 'runc';
      return Object.prototype.hasOwnProperty.call(info.Runtimes, runtime);
    } catch {
      return false;
    }
  }

  getDockerClient(): Docker {
    return this.docker;
  }

  private loadSeccompJson(): string | undefined {
    if (this.cachedSeccompJson !== undefined) {
      return this.cachedSeccompJson;
    }
    if (!this.seccompProfilePath || !fs.existsSync(this.seccompProfilePath)) {
      return undefined;
    }
    const raw = fs.readFileSync(this.seccompProfilePath, 'utf-8');
    // Parse and re-serialize minified so Dockerode accepts it in SecurityOpt
    this.cachedSeccompJson = JSON.stringify(JSON.parse(raw));
    return this.cachedSeccompJson;
  }

  /**
   * Builds the hardened Docker container creation configuration.
   * Exposed for deterministic security verification in unit tests.
   */
  buildContainerCreateOptions(
    job: CompileJobV1,
    workDirs: JobWorkDir,
    deadlineEpoch: number,
  ): ContainerCreateOptions {
    const limits = job.limits;
    const cmd = buildLatexmkArgv({
      engine: job.engine,
      bibTool: job.bibTool,
      mainFile: job.mainFile,
      draft: job.draft,
      limits: job.limits,
    });

    const memoryBytes = limits.memoryMb * 1024 * 1024;
    const nanoCpus = Math.floor(limits.cpus * 1e9);

    const securityOpt: string[] = ['no-new-privileges:true'];
    const seccompJson = this.loadSeccompJson();
    if (seccompJson) {
      securityOpt.push(`seccomp=${seccompJson}`);
    }
    if (this.apparmorProfile) {
      securityOpt.push(`apparmor=${this.apparmorProfile}`);
    }

    const hostConfig: NonNullable<ContainerCreateOptions['HostConfig']> = {
      NetworkMode: 'none',
      ReadonlyRootfs: true,
      Privileged: false,
      IpcMode: 'private',
      PidMode: '',
      CapDrop: ['ALL'],
      SecurityOpt: securityOpt,
      PidsLimit: limits.pidsLimit,
      Memory: memoryBytes,
      MemorySwap: memoryBytes, // Same as memory -> no swap, OOM kill at cap
      NanoCpus: nanoCpus,
      Ulimits: [
        { Name: 'nofile', Soft: 1024, Hard: 1024 },
        { Name: 'nproc', Soft: limits.pidsLimit, Hard: limits.pidsLimit },
        { Name: 'fsize', Soft: 104857600, Hard: 104857600 }, // 100 MiB max file size
        { Name: 'core', Soft: 0, Hard: 0 },
      ],
      Tmpfs: {
        '/tmp': 'rw,noexec,nosuid,nodev,size=64m',
      },
      Binds: [`${workDirs.workDir}:/work:rw`, `${this.texmfCnfPath}:/opt/texly/texmf.cnf:ro`],
      AutoRemove: false,
    };

    if (this.runtime === 'runsc') {
      hostConfig.Runtime = 'runsc';
    }

    return {
      Image: this.image,
      Cmd: cmd,
      WorkingDir: '/work',
      User: '10001:10001',
      NetworkDisabled: true,
      AttachStdout: true,
      AttachStderr: true,
      Tty: false,
      Env: [
        'TEXMFCNF=/opt/texly/:',
        'TEXMFVAR=/tmp/texmf-var',
        'TEXMFHOME=/tmp/texmf-home',
        'HOME=/tmp',
        'SOURCE_DATE_EPOCH=1700000000',
        'TEXINPUTS=/work/src//::',
        'BIBINPUTS=/work/src//::',
      ],
      Labels: {
        'texly.job': job.compilationId,
        'texly.deadline': String(deadlineEpoch),
        'texly.runtime': this.runtime,
      },
      HostConfig: hostConfig,
      StopTimeout: 1,
    };
  }

  async runCompileContainer(
    job: CompileJobV1,
    workDirs: JobWorkDir,
    abortSignal?: AbortSignal,
  ): Promise<ContainerExecutionResult> {
    if (abortSignal?.aborted) {
      return {
        exitCode: 137,
        oomKilled: false,
        timedOut: false,
        cancelled: true,
        durationMs: 0,
        stdout: '',
        stderr: '',
        stdioTruncated: false,
      };
    }

    const limits = job.limits;
    const timeoutSec = Math.max(1, limits.timeoutSec);
    const hostDeadlineMs = (timeoutSec + 5) * 1000;
    const deadlineEpoch = Date.now() + hostDeadlineMs;

    const createOptions = this.buildContainerCreateOptions(job, workDirs, deadlineEpoch);
    const container = await this.docker.createContainer(createOptions);

    let timedOut = false;
    let cancelled = false;
    let timerId: NodeJS.Timeout | undefined;
    let onAbort: (() => void) | undefined;
    const startTime = Date.now();

    try {
      const stream = await container.attach({
        stream: true,
        stdout: true,
        stderr: true,
      });

      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];
      let stdoutBytes = 0;
      let stderrBytes = 0;
      let stdioTruncated = false;

      const stdoutStream = new PassThrough();
      const stderrStream = new PassThrough();
      stdoutStream.on('data', (chunk: Buffer) => {
        if (stdoutBytes < this.maxStdioBytes) {
          const remaining = this.maxStdioBytes - stdoutBytes;
          const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
          stdoutChunks.push(slice);
          stdoutBytes += slice.length;
          if (chunk.length > remaining) {
            stdioTruncated = true;
          }
        } else {
          stdioTruncated = true;
        }
      });
      stderrStream.on('data', (chunk: Buffer) => {
        if (stderrBytes < this.maxStdioBytes) {
          const remaining = this.maxStdioBytes - stderrBytes;
          const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
          stderrChunks.push(slice);
          stderrBytes += slice.length;
          if (chunk.length > remaining) {
            stdioTruncated = true;
          }
        } else {
          stdioTruncated = true;
        }
      });

      this.docker.modem.demuxStream(stream, stdoutStream, stderrStream);

      await container.start();

      // Host-side deadline watchdog
      const timeoutPromise = new Promise<{ isTimeout: boolean; isCancelled?: boolean }>((resolve) => {
        timerId = setTimeout(async () => {
          timedOut = true;
          try {
            await container.kill({ signal: 'SIGKILL' });
          } catch {
            // Container may have already terminated
          }
          resolve({ isTimeout: true });
        }, hostDeadlineMs);
      });

      const abortPromise = new Promise<{ isTimeout: boolean; isCancelled?: boolean }>((resolve) => {
        if (!abortSignal) return;
        onAbort = () => {
          cancelled = true;
          void container
            .kill({ signal: 'SIGKILL' })
            .catch(() => {})
            .finally(() => resolve({ isTimeout: false, isCancelled: true }));
        };
        if (abortSignal.aborted) {
          onAbort();
        } else {
          abortSignal.addEventListener('abort', onAbort, { once: true });
        }
      });

      const waitPromise: Promise<{ isTimeout: boolean; isCancelled?: boolean; statusCode?: number }> =
        container.wait().then((res) => ({
          isTimeout: false,
          statusCode: (res as { StatusCode?: number }).StatusCode ?? 0,
        }));

      const raceResult = await Promise.race([
        waitPromise,
        timeoutPromise,
        ...(abortSignal ? [abortPromise] : []),
      ]);

      if (raceResult.isTimeout) {
        timedOut = true;
      }
      if (raceResult.isCancelled) {
        cancelled = true;
      }

      const durationMs = Date.now() - startTime;

      // Inspect container for exit status and OOM
      let oomKilled = false;
      let inspectExitCode = 0;
      try {
        const inspectData = await container.inspect();
        oomKilled = inspectData.State?.OOMKilled ?? false;
        inspectExitCode = inspectData.State?.ExitCode ?? 0;
      } catch {
        // Container may already be removed or unreachable on abort
      }
      const exitCode = cancelled
        ? 137
        : timedOut
          ? 124
          : oomKilled
            ? 137
            : inspectExitCode;

      const stdout = Buffer.concat(stdoutChunks).toString('utf-8');
      const stderr = Buffer.concat(stderrChunks).toString('utf-8');

      return {
        exitCode,
        oomKilled,
        timedOut,
        cancelled,
        durationMs,
        stdout,
        stderr,
        stdioTruncated,
      };
    } finally {
      if (timerId) {
        clearTimeout(timerId);
      }
      if (abortSignal && onAbort) {
        abortSignal.removeEventListener('abort', onAbort);
      }
      try {
        await container.kill({ signal: 'SIGKILL' });
      } catch {
        // Already stopped/killed
      }
      try {
        await container.remove({ force: true, v: true });
      } catch {
        // Container cleanup error ignored
      }
    }
  }
}
