# PDF Viewer Architecture (Phase 13)

## 1. Overview
Texly's PDF preview experience is built on client-side **PDF.js** (`pdfjs-dist`) integrated into the three-panel Dark Emerald workspace (`apps/web/src/components/pdf/`).

## 2. Component Hierarchy
- `PdfPreviewPanel` (`apps/web/src/components/pdf/pdf-preview-panel.tsx`)
  - Header: `CompileStatusChip`, fullscreen toggle, download button, more-options menu (`Recompile Document`, `Reset Zoom (100%)`).
  - Historical banner: Displays when previewing an older compilation from history, with a **Return to latest** action.
  - Floating bottom-center pill: Zoom in/out, page navigation (`currentPage / totalPages`), and **Go to PDF** (SyncTeX forward jump), synced via `PdfViewerControlHandle` and `onViewportChange`.
- `PdfViewer` (`apps/web/src/components/pdf/pdf-viewer.tsx`)
  - Lazy client-only PDF.js loader (`getPDFJS()` in `pdf-loader.ts`) using `/pdf.worker.min.mjs`.
  - Toolbar (`PdfToolbar`): Page input/prev/next, zoom presets (`Fit Width`, `Fit Page`, `50%–400%`), **Single-Page / Continuous Scroll** toggle (`viewMode`), **Refresh PDF**, Fullscreen, Download, and `Updated` / `Out of date` status badges.
  - Responsive `ResizeObserver` (100ms debounced) recalculating `fit-width` and `fit-page` scales on panel resize.
  - Resource lifecycle: Cancels stale async document loads (`cancelled` flag) and calls `prevDoc.destroy()` on document swap and unmount.
- `PdfPage` (`apps/web/src/components/pdf/pdf-page.tsx`)
  - `IntersectionObserver` virtualization (`rootMargin: '600px 0px'`) so off-screen pages are unrendered when far from the viewport (`>2000px`).
  - High-DPI `<canvas>` rendering capped at `3x` DPR (`Math.min(Math.max(dpr, 1), 3)`).
  - PDF.js `TextLayer` for text selection, SyncTeX highlight overlay (`synctex-highlight-overlay`), and double-click inverse SyncTeX coordinate mapping.

## 3. Security & Artifact Access
- Presigned S3/R2/MinIO URLs are fetched via `GET /api/v1/compilations/:id/pdf` (`fetchCompilationPdf`).
- No permanent storage credentials are exposed to the browser.
- CSP in `apps/web/next.config.ts` restricts `connect-src` and `img-src` to configured origins (`NEXT_PUBLIC_FILES_ORIGIN` / local MinIO in development).
