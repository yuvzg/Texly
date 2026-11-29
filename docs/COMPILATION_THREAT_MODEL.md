# Compilation Threat Model & Initial Security Audit

**Phase:** 11 — Compilation Sandbox Hardening & Security  
**Scope:** End-to-end compilation pipeline (`apps/server` → BullMQ → `apps/compile-runner` → Docker sandbox → S3/R2)

---

## 1. Trust Boundaries

1. **Internet ↔ `apps/server` (API):** Untrusted user HTTP requests, project files, and compilation triggers. Authenticated via JWT + RBAC (`EDITOR`+) and rate-limited.
2. **`apps/server` ↔ BullMQ (`compile` / `compile-results`):** Server mints short-lived presigned URLs (`CompileJobV1`) and validates `CompileResultV1` on ingestion.
3. **`apps/compile-runner` ↔ S3/R2:** Runner has **zero** AWS/R2/DB/LLM credentials (ADR-001/ADR-013). Accesses only job-scoped presigned URLs.
4. **`apps/compile-runner` ↔ Sandbox Container:** Hardest boundary. Container runs untrusted LaTeX with `--network=none`, `--read-only`, `--cap-drop=ALL`, `10001:10001`, seccomp, and resource caps.

---

## 2. Initial Security Audit Findings & Remediations

| Area | Pre-Phase 11 State | Risk | Phase 11 Remediation |
|---|---|---|---|
| **Seccomp Profile** | `SecurityOpt` only had `no-new-privileges` (no custom seccomp) | High — kernel syscalls like `io_uring`, `unshare`, `ptrace` relied solely on Docker defaults | Added `docker/texlive/seccomp-texly.json` (`SCMP_ACT_ERRNO` allowlist) and embedded it in `DockerManager` |
| **AppArmor & gVisor** | Not configurable in `DockerManager` or `env.ts` | Medium — shared kernel exposure on `runc` | Added `COMPILE_RUNTIME=runc\|runsc` with startup verification & `COMPILE_APPARMOR_PROFILE` + `apparmor-texly-texlive` |
| **Container Stdio Capture** | Unbounded `stdoutChunks` / `stderrChunks` in `DockerManager` | High (DoS) — log-flooding container could OOM compile-runner host | Added `COMPILE_MAX_STDOUT_BYTES` (default 1 MiB) streaming cap |
| **Tmpfs Flags** | `/tmp` had `rw,noexec,nosuid,size=64m` (missing `nodev`) | Low | Added `nodev` to `/tmp` tmpfs mount options |
| **WorkDir Permissions & Cleanup** | `0o777` on all dirs incl. `srcDir`; `execSync` string interpolation in `cleanup` | High — command injection risk & writable source dir | Validated `compilationId` regex, set `0o755` on `jobDir`/`srcDir`, replaced `execSync` with `execFileSync` |
| **Disk Quota Enforcement** | No per-job XFS or post-run `du` quota check | High (DoS) — container could fill `/work` up to `fsize` × many files | Added `QuotaManager` (XFS project quota when available + `lstat`-safe `measureDirBytes` fallback) |
| **Archive Extraction** | Missing Unicode NFC collision check, depth/length caps, `O_NOFOLLOW`, archive bomb ratio guard, partial cleanup on error | Critical — zip-bomb / symlink race / Unicode collision | Hardened `safeExtractTar` with NFC collision, depth/length/ext checks, `O_NOFOLLOW`, compression ratio guard, and rollback cleanup |
| **Output Collection** | `logPath` opened without `O_NOFOLLOW`; no total output bytes cap | High — TOCTOU symlink swap exfiltration | Added `O_NOFOLLOW` on `open()`, `lstat` re-verification, and `totalOutputBytes` cap |
| **Runner Logging & URLs** | `compile-runner` Pino logger had no `redact` config; error messages could expose presigned URLs | Medium — presigned bearer token leakage | Added Pino `redact` config in `compile-runner` & `server`, plus `redactPresignedUrl()` in downloader/uploader |
| **Reaper Resilience** | Docker `listContainers` failure aborted directory sweep | Medium — stale workspace accumulation | Isolated Docker sweep and directory sweep into independent `try/catch` blocks |
| **Web CSP & API Headers** | `next.config.ts` had no CSP/security headers; API lacked `Cache-Control: no-store` | Medium — XSS / clickjacking / caching | Added CSP + security headers in `next.config.ts`, Helmet HSTS/ReferrerPolicy + `no-store` in `app.ts`, and AWS WAF Terraform module |
