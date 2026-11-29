# Security Sandbox Hardening (`texly/texlive` & `compile-runner`)

**Phase:** 11 — Compilation Sandbox Hardening & Security  
**Applies to:** `apps/compile-runner`, `docker/texlive/`

---

## 1. Defense-in-Depth Layers

Texly executes untrusted user-supplied LaTeX inside ephemeral containers. Security does not rely on any single control:

1. **TeX Engine Layer (`docker/texlive/texmf.cnf` & `command-builder.ts`):**
   - `shell_escape = f`, `shell_escape_commands = none`, `-no-shell-escape` on all engines.
   - `openin_any = p` and `openout_any = p` (paranoid: blocks absolute paths, `..`, dotfiles).
   - `parse_first_line = f`.
   - `latexmk -norc` (ignores any `.latexmkrc` / `latexmkrc`) + archive extractor strips `.latexmkrc` / `latexmkrc` at all depths.
   - LuaLaTeX invoked with `--safer --nosocket`.
2. **Container Privilege & Namespace Isolation (`docker-manager.ts`):**
   - `User: '10001:10001'` (non-root `texly` user).
   - `Privileged: false`, `CapDrop: ['ALL']`, `SecurityOpt: ['no-new-privileges:true']`.
   - `IpcMode: 'private'`, `PidMode: ''` (never host namespaces).
   - No Docker socket mount, no host `/` or `/etc` mounts.
3. **Filesystem Isolation:**
   - `ReadonlyRootfs: true`.
   - `/tmp` mounted as `tmpfs` with `rw,noexec,nosuid,nodev,size=64m`.
   - `/opt/texly/texmf.cnf` mounted `:ro`.
   - Per-job `/work` mounted `:rw`; host `srcDir` set to `0o755` (read-only to UID 10001), `outDir`/`auxDir` `0o777`.
4. **Network Isolation:**
   - `NetworkMode: 'none'`, `NetworkDisabled: true`.
   - Host-side `compile-runner` handles presigned S3/R2 GET/PUT outside the container.
5. **Kernel Attack Surface Reduction (`seccomp-texly.json` & `apparmor-texly-texlive`):**
   - Custom seccomp allowlist (`SCMP_ACT_ERRNO` defaultAction) blocking `ptrace`, `mount`, `umount2`, `pivot_root`, `chroot`, `bpf`, `perf_event_open`, `kexec_load`, `init_module`, `finit_module`, `delete_module`, `keyctl`, `add_key`, `request_key`, `unshare`, `setns`, `io_uring_*`, and `CLONE_NEW*` flags.
   - `socket(2)` restricted to `AF_UNIX` (`1`) only.
   - `clone3` returns `ENOSYS` (`38`) so glibc falls back to seccomp-filtered `clone`.
   - Optional AppArmor profile (`docker/texlive/apparmor-texly-texlive`) via `COMPILE_APPARMOR_PROFILE=texly-texlive`.
   - Optional gVisor (`runsc`) user-space kernel via `COMPILE_RUNTIME=runsc`.

---

## 2. Seccomp Non-Obvious Syscall Exceptions

| Syscall | Reason Needed |
|---|---|
| `socket` (`AF_UNIX` only) | Required by glibc NSS/fontconfig/local IPC; `AF_INET`/`AF_INET6`/`AF_NETLINK`/`AF_PACKET` are blocked. |
| `clone` (masked) | Required for Perl/`latexmk` subprocesses and threads; `CLONE_NEW*` (`0x7e020000`) is blocked. |
| `clone3` (`ENOSYS`) | Forces glibc 2.34+ to fall back to `clone` where `CLONE_NEW*` flags are filtered. |
| `memfd_create` | Used by fontconfig / Ghostscript / shared memory libraries. |
| `statx` / `newfstatat` / `openat2` | Modern glibc file operations in Debian Bookworm. |
| `prlimit64` / `setrlimit` | Used by `timeout` and TeX binaries. |
| `seccomp` | Required when runtime/wrappers query seccomp state. |

---

## 3. Host Platform Detection & Fallbacks

- **Seccomp:** Automatically loaded from `COMPILE_SECCOMP_PROFILE` (default `docker/texlive/seccomp-texly.json`).
- **AppArmor:** Enabled when `COMPILE_APPARMOR_PROFILE` is set and the profile is loaded via `apparmor_parser -r docker/texlive/apparmor-texly-texlive`.
- **gVisor (`runsc`):** Enabled when `COMPILE_RUNTIME=runsc`; `runner.ts` verifies `docker.info().Runtimes.runsc` at startup and fails fast if missing.
