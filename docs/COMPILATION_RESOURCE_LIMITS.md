# Compilation Resource Limits & Quota Configuration

**Phase:** 11 — Compilation Sandbox Hardening & Security

---

## 1. Per-Container Limits (`DockerManager` & `CompileJobV1`)

| Control | Free Default | Pro Default | Enforcement Mechanism | Rationale |
|---|---|---|---|---|
| **Execution Timeout** | 60 s | 240 s | In-container `timeout --signal=KILL` + host-side `setTimeout` (`timeout + 5s`) -> `SIGKILL` | Prevents infinite macro loops / runaway jobs |
| **Memory & Swap** | 1024 MiB | 2048 MiB | `Memory === MemorySwap` (swap disabled) | Triggers container OOM kill (`exitCode 137`) instead of host swap thrashing |
| **CPU** | 1 vCPU | 2 vCPU | `NanoCpus = cpus * 1e9` | Fair multi-tenant CPU scheduling |
| **PIDs** | 256 | 256 | `PidsLimit` + `ulimit nproc` | Stops fork bombs immediately |
| **Open FDs** | 1024 | 1024 | `ulimit nofile=1024:1024` | Prevents file descriptor exhaustion |
| **Max Single File** | 100 MiB | 100 MiB | `ulimit fsize=104857600` | Blocks single-file disk fill attacks |
| **Core Dumps** | 0 | 0 | `ulimit core=0` | Prevents large core files and memory disclosure |
| **Stdio Capture** | 1 MiB | 1 MiB | `COMPILE_MAX_STDOUT_BYTES` in `DockerManager` | Prevents stdout/stderr flood from OOM-killing runner |
| **PDF / Log / Files** | 50 MiB / 5 MiB / 200 | 150 MiB / 5 MiB / 200 | `collectSafeOutputs` (`lstat` + `O_NOFOLLOW`) | Bounds storage & parser memory |

---

## 2. Workspace Disk Quotas (`QuotaManager`)

### Option A: XFS Project Quotas (Production EC2 Compile Nodes)
When `JOBS_ROOT_DIR` is mounted on an XFS filesystem with `prjquota` enabled and `COMPILE_ENABLE_XFS_QUOTA=true`:
1. `QuotaManager.isXfsQuotaAvailable()` verifies `stat -f -c %T` is `xfs` and `xfs_quota` is installed.
2. Before container start, `applyJobQuota()` assigns a deterministic project ID (`10000–2010000000`) to `workDir` and sets `bsoft=${workDirMb}m bhard=${workDirMb}m`.
3. Any write exceeding `workDirMb` fails at the kernel filesystem layer (`EDQUOT`).
4. In `finally`, `releaseJobQuota()` resets the project quota before `WorkDirManager.cleanup()`.

### Option B: Host-Side `du` Fallback (ext4 / Local Development)
When XFS is unavailable (e.g. `ext4` in local dev):
- `QuotaManager.checkWorkDirUsage()` walks `workDir` with `lstat` (ignoring symlinks) after container exit.
- If `usedBytes > workDirMb * 1024 * 1024`, the job is rejected with `OUTPUT_TOO_LARGE` and cleaned up.
- Combined with `ulimit fsize=100MiB`, `timeout`, and `HealthMonitor` (`MIN_DISK_FREE_PERCENT=15`), host disk exhaustion is bounded.

---

## 3. Runner Environment Variables (`apps/compile-runner/src/config/env.ts`)

- `COMPILE_RUNTIME`: `'runc'` (default) or `'runsc'` (gVisor)
- `COMPILE_SECCOMP_PROFILE`: Path to seccomp JSON (default `docker/texlive/seccomp-texly.json`)
- `COMPILE_APPARMOR_PROFILE`: Optional AppArmor profile name (e.g. `texly-texlive`)
- `COMPILE_MAX_STDOUT_BYTES`: Max stdout/stderr bytes buffered per job (default `1048576`)
- `COMPILE_ENABLE_XFS_QUOTA`: Boolean (default `false`)
- `MIN_DISK_FREE_PERCENT`: Health check threshold (default `15`)
