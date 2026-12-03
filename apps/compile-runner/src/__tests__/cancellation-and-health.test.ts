import { describe, it, expect, vi } from 'vitest';
import type { Redis } from 'ioredis';
import type { CompileJobV1 } from '@texly/shared';
import { cancelActiveCompilation } from '../queue/consumer.js';
import { DockerManager } from '../container/docker-manager.js';
import { HealthMonitor } from '../health/health-monitor.js';
import type { JobWorkDir } from '../workdir/workdir-manager.js';

describe('Active Cancellation and Readiness Health Checks', () => {
  it('aborts active compilation via AbortController registry', () => {
    const activeJobs = new Map<string, AbortController>();
    const controller = new AbortController();
    activeJobs.set('comp-123', controller);

    expect(controller.signal.aborted).toBe(false);
    expect(cancelActiveCompilation(activeJobs, 'comp-123')).toBe(true);
    expect(controller.signal.aborted).toBe(true);
    expect(cancelActiveCompilation(activeJobs, 'missing-id')).toBe(false);
  });

  it('returns cancelled result immediately when abortSignal is already aborted', async () => {
    const dockerManager = new DockerManager({
      image: 'texly/texlive:dev',
      texmfCnfPath: '/opt/texly/texmf.cnf',
    });

    const controller = new AbortController();
    controller.abort();

    const job: CompileJobV1 = {
      version: 1,
      compilationId: '01930000-0000-7000-8000-000000000001',
      projectId: '01930000-0000-7000-8000-000000000002',
      engine: 'PDFLATEX',
      bibTool: 'AUTO',
      mainFile: 'main.tex',
      draft: false,
      limits: {
        timeoutSec: 60,
        memoryMb: 1024,
        cpus: 1,
        pidsLimit: 256,
        maxPdfMb: 50,
        maxLogMb: 5,
        maxOutputFiles: 200,
        workDirMb: 512,
      },
      inputs: {
        textBundle: {
          url: 'https://example.com/bundle.tar.gz',
          sha256: 'abc',
          sizeBytes: 100,
        },
        assets: [],
      },
      outputs: {
        pdf: { url: 'https://example.com/out.pdf' },
        synctex: { url: 'https://example.com/out.synctex.gz' },
        log: { url: 'https://example.com/out.log' },
      },
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    };

    const workDirs: JobWorkDir = {
      jobDir: '/tmp/job',
      workDir: '/tmp/job/work',
      srcDir: '/tmp/job/work/src',
      outDir: '/tmp/job/work/out',
      auxDir: '/tmp/job/work/aux',
    };

    const result = await dockerManager.runCompileContainer(job, workDirs, controller.signal);
    expect(result.cancelled).toBe(true);
    expect(result.exitCode).toBe(137);
  });

  it('checks Docker, disk, and Redis in HealthMonitor.checkReadiness', async () => {
    const mockDocker = {
      ping: vi.fn().mockResolvedValue(true),
    } as unknown as DockerManager;
    const monitor = new HealthMonitor(mockDocker, '/tmp', 1);

    const healthyRedis = { ping: vi.fn().mockResolvedValue('PONG') } as unknown as Redis;
    const okRes = await monitor.checkReadiness(healthyRedis);
    expect(okRes.healthy).toBe(true);
    expect(okRes.docker).toBe(true);
    expect(okRes.redis).toBe(true);

    const failingRedis = {
      ping: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    } as unknown as Redis;
    const failRes = await monitor.checkReadiness(failingRedis);
    expect(failRes.healthy).toBe(false);
    expect(failRes.redis).toBe(false);
  });
});
