# SyncTeX Integration (Phase 13)

## 1. Artifact Generation
The compile runner (`apps/compile-runner/src/container/command-builder.ts`) invokes `latexmk` with `-synctex=1` for `pdflatex`, `xelatex`, and `lualatex`. After compilation, `apps/compile-runner/src/output/collector.ts` harvests `<main>.synctex.gz`, uploads it to S3/R2/MinIO (`output.synctex.gz`), and `compilations.worker.ts` persists `synctexKey` on the `Compilation` record in PostgreSQL.

## 2. Backend Parser & Query Endpoints
- **Parser:** `apps/server/src/modules/compilations/synctex-parser.ts`
  - Decompresses `.synctex.gz` via `zlib.gunzipSync` with a `32 MiB` output cap (`MAX_SYNCTEX_DECOMPRESSED_BYTES`).
  - Parses `Input:<tag>:<path>`, `Unit`, `Magnification`, page blocks (`{<page>` / `}<page>`), and positioned box/node records (`[`, `(`, `x`, `h`, `v`, `k`, `g`, `$`).
  - **Path Sanitization (`sanitizeSyncTexPath`):** Strips `/work/src/`, `/work/out/`, `/work/aux/`, and `./` prefixes, and rejects `..`, null bytes, and absolute system paths (e.g., `/usr/share/texlive/...`).
- **Endpoints (`apps/server/src/modules/compilations/compilations.service.ts`):**
  - `POST /api/v1/compilations/:compilationId/synctex/forward` (`{ file, line, column }`) → `{ matches: [{ page, x, y, width, height }] }` (in PDF points).
  - `POST /api/v1/compilations/:compilationId/synctex/inverse` (`{ page, x, y }`) → `{ file, line, column }`.
  - Both enforce project membership (`assertProjectAccess`) and return `409 NO_SYNCTEX` when `synctexKey` is absent.

## 3. Frontend Wiring
- **Forward:** `handleGoToPdf` in `apps/web/src/app/workspace/page.tsx` calls `syncTexForward` with the active document path and CodeMirror cursor position, scrolls `PdfViewer` to the target page, and renders `synctex-highlight-overlay` in `PdfPage` for 2.5 seconds.
- **Inverse:** Double-clicking a `PdfPage` computes PDF point coordinates `(clientX - rect.left) / scale`, `(clientY - rect.top) / scale`, calls `syncTexInverse`, opens the resolved project file tab if needed, and jumps CodeMirror to `(line, column)`.
