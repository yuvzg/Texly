# Phase 11 Completion Report — Compilation Sandbox Hardening & Security

**Date:** 2026-11-26  
**Phase:** 11 — Compilation Sandbox Hardening & Security  
**Status:** Implemented & Verified (Host Docker / `runsc` / XFS live-kernel tests require target Linux host with Docker daemon)

---

## 1. Initial Security Audit Findings

An end-to-end audit of `apps/server`, `apps/compile-runner`, `apps/web`, `docker/texlive`, and `infra/terraform` identified 11 concrete gaps documented in [COMPILATION_THREAT_MODEL.md](file:///home/yuv/projects/Texly/docs/COMPILATION_THREAT_MODEL.md).

---

## 2. Vulnerabilities Addressed

- **Missing seccomp profile in `DockerManager`:** Added `docker/texlive/seccomp-texly.json` (`SCMP_ACT_ERRNO` allowlist) and embedded it into `HostConfig.SecurityOpt`.
- **Unbounded container stdout/stderr capture:** Added `COMPILE_MAX_STDOUT_BYTES` (default 1 MiB) streaming cap in `DockerManager.runCompileContainer`.
- **Command injection & overly broad permissions in `WorkDirManager`:** Validated `compilationId` against `/^[a-zA-Z0-9_-]{1,128}$/`, tightened `jobDir`/`srcDir` permissions to `0o755`, and replaced `execSync` string interpolation with parameterized `execFileSync('docker', [...])`.
- **Missing per-job disk quota enforcement:** Added `QuotaManager` (`apps/compile-runner/src/workdir/quota-manager.ts`) supporting XFS project quotas and `lstat`-safe host-side `measureDirBytes` fallback.
- **Archive extraction gaps (`safeExtractTar`):** Added Unicode NFC normalization collision checks, segment/path/depth limits, allowed extension enforcement, `O_NOFOLLOW` file creation, parent symlink traversal checks, gzip compression ratio bomb guard, and partial extraction rollback cleanup.
- **TOCTOU symlink risk in `collectSafeOutputs`:** Added `O_NOFOLLOW` when opening log files, `lstat` re-verification before returning artifact paths, and total output byte ceilings.
- **Presigned URL / secret leakage in logs:** Added Pino `redact` rules in `apps/compile-runner/src/logging/logger.ts` and `apps/server/src/logging/logger.ts`, plus `redactPresignedUrl()` in `downloader.ts` and `uploader.ts`.
- **Reaper resilience:** Separated Docker container sweep and directory sweep into independent `try/catch` blocks in `apps/compile-runner/src/cleanup/reaper.ts`.
- **Web CSP, API caching & WAF:** Added CSP and security headers in `apps/web/next.config.ts`, Helmet HSTS/ReferrerPolicy + `Cache-Control: no-store` in `apps/server/src/http/app.ts`, storage key validation in `s3-storage.service.ts`, and AWS WAFv2 Terraform module in `infra/terraform/modules/waf/`.

---

## 3. Container Hardening Configuration

Enforced in `apps/compile-runner/src/container/docker-manager.ts` (`buildContainerCreateOptions`):
- `User: '10001:10001'`
- `NetworkDisabled: true`, `HostConfig.NetworkMode: 'none'`
- `HostConfig.ReadonlyRootfs: true`
- `HostConfig.Privileged: false`
- `HostConfig.IpcMode: 'private'`, `HostConfig.PidMode: ''`
- `HostConfig.CapDrop: ['ALL']`
- `HostConfig.SecurityOpt`: `no-new-privileges:true`, `seccomp=<minified-json>`, optional `apparmor=<profile>`
- `HostConfig.Tmpfs`: `{ '/tmp': 'rw,noexec,nosuid,nodev,size=64m' }`
- `HostConfig.Memory === HostConfig.MemorySwap`, `PidsLimit`, `NanoCpus`, `Ulimits` (`nofile`, `nproc`, `fsize`, `core=0`)
- `finally` watchdog: `container.kill({ signal: 'SIGKILL' })` followed by `container.remove({ force: true, v: true })`.

---

## 4. Seccomp and AppArmor Configuration

- **Seccomp:** `docker/texlive/seccomp-texly.json` uses `SCMP_ACT_ERRNO` as default action, permits syscalls required by `latexmk`, Perl, `pdflatex`, `xelatex`, `lualatex`, `bibtex`, `biber`, `gs`, `qpdf`, and `timeout`, blocks `CLONE_NEW*` flags on `clone`, returns `ENOSYS` for `clone3`, and restricts `socket(2)` to `AF_UNIX`.
- **AppArmor:** `docker/texlive/apparmor-texly-texlive` provides MAC rules denying `network`, `capability`, `ptrace`, `mount`, `/proc/kcore`, `/sys/**` writes, and restricting writes to `/work/**` and `/tmp/**`. Enabled via `COMPILE_APPARMOR_PROFILE`.

---

## 5. gVisor (`runsc`) Compatibility and Decision

- `DockerManager` supports `runtime: 'runsc'` via `COMPILE_RUNTIME=runsc` and validates availability with `checkRuntimeSupport('runsc')` at runner startup.
- In this sandbox environment, `runsc` is not installed and `/var/run/docker.sock` is unavailable, so `COMPILE_RUNTIME` defaults to `runc` (hardened with seccomp + `CapDrop: ALL` + `no-new-privileges` + `ReadonlyRootfs` + `NetworkMode: none`).
- Updated ADR-014 in `docs/DECISIONS.md` and documented installation/deployment in `docs/GVISOR_DEPLOYMENT_GUIDE.md`.

---

## 6. XFS Quota Implementation / Fallback

- `QuotaManager` checks `stat -f -c %T` and `which xfs_quota` when `COMPILE_ENABLE_XFS_QUOTA=true`.
- Because the current environment uses `ext4` on `/tmp` and has no `xfs_quota`, the host-side `measureDirBytes` fallback (`lstat`-safe directory size check) was exercised and verified in unit tests.

---

## 7. Archive Extraction Hardening

- Implemented in `apps/compile-runner/src/storage/extractor.ts` and verified with 17 tests across `storage.test.ts` and `archive-adversarial.test.ts` covering traversal, absolute paths, symlinks, hardlinks, FIFOs, null bytes, leading hyphens, backslashes, NFC/NFD Unicode collisions, excessive length/depth, disallowed extensions, gzip archive bombs, nested `.latexmkrc` stripping, and partial extraction cleanup.

---

## 8. Presigned URL & Secret Exposure Audit

- `S3StorageService.buildKey` and `presignPut`/`presignGet` reject traversal segments (`..`, `/`, `\`, `\0`) and cap presign TTLs.
- Compile-runner remains 100% secret-free (no DB, R2, JWT, or LLM keys in `apps/compile-runner/src/config/env.ts`).
- Pino redaction and `redactPresignedUrl()` prevent bearer token query strings from appearing in logs or error messages.

---

## 9. Test Cases and Actual Results

| Target | Command / Scope | Result |
|---|---|---|
| `pnpm typecheck` | All 8 workspace packages + root | **PASSED** (12/12 tasks, 0 errors) |
| `pnpm check:boundaries` | `depcruise` across `apps` & `packages` | **PASSED** (1390 modules, 3002 deps, 0 violations) |
| `pnpm build` | Turborepo production build (incl. Next.js 16) | **PASSED** (7/7 tasks) |
| `@texly/compile-runner` | 10 unit/security/soak test files (excl. live Docker socket tests) | **PASSED** (49/49 tests) |
| `@texly/server` | `security-headers.test.ts` | **PASSED** (2/2 tests) |
| `@texly/shared` | Full package suite | **PASSED** (40/40 tests) |
| `@texly/latex` | Full package suite | **PASSED** (55/55 tests) |
| `@texly/llm` | Full package suite | **PASSED** (43/43 tests) |
| Live Docker / `runsc` / `verify.sh` | `runner-pipeline.integration.test.ts`, `sandbox-security.test.ts` | **NOT RUN** (`/var/run/docker.sock` unavailable in sandbox) |

---

## 10. Performance Benchmarks

- Live container startup/compile benchmarks (`runc` vs `runsc`) could not be executed in this sandbox due to the absence of `/var/run/docker.sock` and `runsc`.
- `soak.test.ts` (1,000 sequential workspace/cache/output/reaper cycles) completed in **11.05s** with **1000/1000** successes, **0** leaked file descriptors (20 → 20), and **0** leaked directories.

---

## 11. Remaining Limitations & Accepted Risks

- **Target Linux Host Validation Required:** Live Docker daemon integration (`docker/texlive/verify.sh`, `runner-pipeline.integration.test.ts`), `seccomp-texly.json` execution against real `pdflatex`/`xelatex`/`lualatex` containers, AppArmor enforcement, `runsc` benchmarks, and XFS `xfs_quota` enforcement must be run on a Docker-enabled Linux host.
- **CSP `unsafe-inline`:** `next.config.ts` retains `'unsafe-inline'` for `script-src`/`style-src` for Next.js hydration and inline theme bootstrap; `'unsafe-eval'` is disabled in production.

---

## 12. Deployment Requirements

- Build and pin `texly/texlive` image by digest.
- Mount `/var/compile` on XFS with `prjquota` and set `COMPILE_ENABLE_XFS_QUOTA=true`.
- Load `docker/texlive/apparmor-texly-texlive` and set `COMPILE_APPARMOR_PROFILE=texly-texlive`.
- Install `runsc` and set `COMPILE_RUNTIME=runsc` for production EC2 compile nodes.
- Attach `infra/terraform/modules/waf` to the production ALB.
