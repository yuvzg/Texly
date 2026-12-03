import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DockerManager } from '../container/docker-manager.js';
import type { CompileJobV1 } from '@texly/shared';

const TEXMF_CNF_PATH = path.resolve(__dirname, '../../../../docker/texlive/texmf.cnf');
const SECCOMP_PATH = path.resolve(__dirname, '../../../../docker/texlive/seccomp-texly.json');

function createMockJob(overrides: Partial<CompileJobV1> = {}): CompileJobV1 {
  return {
    version: 1,
    compilationId: '018f3a2b-4c5d-7e8f-9a0b-1c2d3e4f5a6b',
    projectId: '018f3a2b-4c5d-7e8f-9a0b-1c2d3e4f5a6c',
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
        url: 'https://storage.texly.internal/bundle.tar',
        sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        sizeBytes: 1024,
      },
      assets: [],
    },
    outputs: {
      pdf: { url: 'https://storage.texly.internal/upload/main.pdf' },
      synctex: { url: 'https://storage.texly.internal/upload/main.synctex.gz' },
      log: { url: 'https://storage.texly.internal/upload/main.log' },
    },
    expiresAt: new Date(Date.now() + 600000).toISOString(),
    ...overrides,
  };
}

const mockWorkDirs = {
  jobDir: '/tmp/texly-jobs/job-1',
  workDir: '/tmp/texly-jobs/job-1/work',
  srcDir: '/tmp/texly-jobs/job-1/work/src',
  outDir: '/tmp/texly-jobs/job-1/work/out',
  auxDir: '/tmp/texly-jobs/job-1/work/aux',
};

describe('Docker Sandbox Hardening Configuration', () => {
  it('enforces all mandatory privilege, filesystem, network, and resource controls', () => {
    const manager = new DockerManager({
      image: 'texly/texlive:dev',
      texmfCnfPath: TEXMF_CNF_PATH,
      seccompProfilePath: SECCOMP_PATH,
      apparmorProfile: 'texly-texlive',
      runtime: 'runc',
    });

    const job = createMockJob();
    const opts = manager.buildContainerCreateOptions(job, mockWorkDirs, Date.now() + 65000);
    const host = opts.HostConfig!;

    // Privilege isolation
    expect(opts.User).toBe('10001:10001');
    expect(host.Privileged).toBe(false);
    expect(host.CapDrop).toEqual(['ALL']);
    expect(host.IpcMode).toBe('private');
    expect(host.PidMode).toBe('');
    expect(host.SecurityOpt).toContain('no-new-privileges:true');
    expect(host.SecurityOpt).toContain('apparmor=texly-texlive');

    // Seccomp profile loaded and embedded
    const seccompOpt = host.SecurityOpt?.find((o: string) => o.startsWith('seccomp='));
    expect(seccompOpt).toBeDefined();
    const parsedSeccomp = JSON.parse(seccompOpt!.slice('seccomp='.length)) as {
      defaultAction: string;
      syscalls: { names: string[]; action: string }[];
    };
    expect(parsedSeccomp.defaultAction).toBe('SCMP_ACT_ERRNO');

    // Network isolation
    expect(opts.NetworkDisabled).toBe(true);
    expect(host.NetworkMode).toBe('none');

    // Filesystem isolation
    expect(host.ReadonlyRootfs).toBe(true);
    expect(host.Tmpfs?.['/tmp']).toContain('noexec');
    expect(host.Tmpfs?.['/tmp']).toContain('nosuid');
    expect(host.Tmpfs?.['/tmp']).toContain('nodev');

    // No Docker socket or sensitive host mounts
    const binds = host.Binds ?? [];
    expect(binds.some((b) => b.includes('docker.sock'))).toBe(false);
    expect(binds.some((b) => b.includes('/etc/passwd'))).toBe(false);
    expect(binds).toContain(`${mockWorkDirs.workDir}:/work:rw`);
    expect(binds).toContain(`${path.resolve(TEXMF_CNF_PATH)}:/opt/texly/texmf.cnf:ro`);

    // Resource restrictions
    expect(host.Memory).toBe(1024 * 1024 * 1024);
    expect(host.MemorySwap).toBe(host.Memory);
    expect(host.PidsLimit).toBe(256);
    expect(host.NanoCpus).toBe(1e9);
    expect(host.Ulimits).toEqual(
      expect.arrayContaining([
        { Name: 'nofile', Soft: 1024, Hard: 1024 },
        { Name: 'nproc', Soft: 256, Hard: 256 },
        { Name: 'fsize', Soft: 104857600, Hard: 104857600 },
        { Name: 'core', Soft: 0, Hard: 0 },
      ]),
    );
    expect(host.Runtime).toBeUndefined();
  });

  it('configures gVisor (runsc) runtime when explicitly enabled', () => {
    const manager = new DockerManager({
      image: 'texly/texlive:dev',
      texmfCnfPath: TEXMF_CNF_PATH,
      runtime: 'runsc',
    });

    const opts = manager.buildContainerCreateOptions(
      createMockJob(),
      mockWorkDirs,
      Date.now() + 65000,
    );
    expect(opts.HostConfig?.Runtime).toBe('runsc');
    expect(opts.Labels?.['texly.runtime']).toBe('runsc');
  });

  it('validates seccomp-texly.json blocks dangerous syscalls', () => {
    const raw = fs.readFileSync(SECCOMP_PATH, 'utf-8');
    const profile = JSON.parse(raw) as {
      defaultAction: string;
      syscalls: { names: string[]; action: string }[];
    };

    expect(profile.defaultAction).toBe('SCMP_ACT_ERRNO');
    const allowedSyscalls = new Set(
      profile.syscalls.filter((s) => s.action === 'SCMP_ACT_ALLOW').flatMap((s) => s.names),
    );

    const dangerousSyscalls = [
      'ptrace',
      'mount',
      'umount2',
      'pivot_root',
      'chroot',
      'bpf',
      'perf_event_open',
      'kexec_load',
      'init_module',
      'finit_module',
      'delete_module',
      'keyctl',
      'add_key',
      'unshare',
      'setns',
      'io_uring_setup',
    ];

    for (const sys of dangerousSyscalls) {
      expect(allowedSyscalls.has(sys)).toBe(false);
    }
  });
});
