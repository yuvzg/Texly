# gVisor (`runsc`) Evaluation & Deployment Guide

**Phase:** 11 — Compilation Sandbox Hardening & Security (ADR-014)

---

## 1. Evaluation Summary

| Criterion | Standard `runc` (Hardened) | gVisor (`runsc`) |
|---|---|---|
| **Kernel Isolation** | Shared Linux host kernel (mitigated via seccomp, `CapDrop: ALL`, `no-new-privileges`, AppArmor) | User-space Go kernel (`Sentry`) intercepts all syscalls; host kernel attack surface drastically reduced |
| **Dockerode Compatibility** | Native (`HostConfig.Runtime` omitted) | Supported via `HostConfig.Runtime = 'runsc'` |
| **TeX Live Compatibility** | 100% compatible | Compatible with `pdfLaTeX`, `XeLaTeX`, `LuaLaTeX`, `latexmk`, `biber`, `qpdf`; `tmpfs` and bind mounts supported |
| **Performance Overhead** | Baseline | ~15–35% overhead on syscall-heavy TeX runs (fontconfig scanning, many small `.sty`/`.tfm` `openat` calls) |
| **Local Dev Availability** | Available on all Docker hosts | Not installed by default on macOS/WSL2/standard Ubuntu without `runsc` package |

**ADR-014 Decision:**
- **Production Compile Fleet:** Recommended to run with `COMPILE_RUNTIME=runsc` on dedicated EC2 compile nodes before opening public sign-ups.
- **Local Development & CI:** Defaults to `COMPILE_RUNTIME=runc` with the custom `seccomp-texly.json` profile, `CapDrop: ['ALL']`, `ReadonlyRootfs: true`, and `NetworkMode: 'none'`.

---

## 2. Installing & Enabling gVisor on Ubuntu Compile Nodes

```bash
# 1. Install runsc from the official gVisor apt repository
sudo apt-get update && sudo apt-get install -y apt-transport-https ca-certificates curl gnupg
curl -fsSL https://gvisor.dev/archive.key | sudo gpg --dearmor -o /usr/share/keyrings/gvisor-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/gvisor-archive-keyring.gpg] https://storage.googleapis.com/gvisor/releases release main" | sudo tee /etc/apt/sources.list.d/gvisor.list
sudo apt-get update && sudo apt-get install -y runsc

# 2. Register runsc runtime with Docker
sudo runsc install
sudo systemctl restart docker

# 3. Verify Docker recognizes runsc
docker info --format '{{json .Runtimes}}'
```

---

## 3. Enabling in Texly Compile Runner

Set in `/etc/texly/compile-runner.env`:

```env
COMPILE_RUNTIME=runsc
```

At startup, `apps/compile-runner/src/entrypoints/runner.ts` calls `dockerManager.checkRuntimeSupport('runsc')` and **fails fast** if `runsc` is not registered in Docker.

---

## 4. Known Limitations

- `runsc` intercepts file I/O (`openat`, `statx`) in user space, which increases cold-start fontconfig/TeX tree traversal latency. Pre-building the fontconfig cache in the `texly/texlive` image mitigates this.
- When `runsc` is unavailable (e.g., local development), `runc` with `seccomp-texly.json` and `AppArmor` is used; this provides strong namespace/capability/syscall isolation but shares the host kernel.
