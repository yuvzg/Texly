# Compilation & PDF Preview User Guide

## 1. Compiling Your Project
1. Edit your LaTeX files in the center CodeMirror editor (autosave runs every 1.5s and flushes automatically before every compile).
2. Select a supported engine (`pdfLaTeX`, `XeLaTeX`, or `LuaLaTeX`) from the **Compile Toolbar** or **Tools → Settings**.
3. Click **Compile** (or press `Ctrl+Enter` / `Cmd+Enter`).
4. Watch real-time status transitions (`Queued` → `Running` → `Compiled` / `Failed`) via Socket.IO + REST polling.

## 2. Viewing & Navigating PDFs
- **Zoom & Fit:** Use the top PDF toolbar or `Ctrl/Cmd + Scroll` (`50%` to `400%`, `Fit Width`, `Fit Page`).
- **View Modes:** Toggle between **Continuous Scroll** and **Single-Page** view in the PDF toolbar.
- **Refresh & Download:** Click **Refresh PDF** to reload the current artifact, or **Download PDF** to save it locally.
- **Failed Compilations:** If a compilation fails, the last successful PDF remains visible with an **Out of date** indicator.

## 3. Diagnostics & Source Navigation
- Open the bottom **Tools** panel (**Problems** tab) to filter by **All**, **Errors**, or **Warnings**.
- Click any diagnostic row to open its source file (including nested project files) and jump directly to the reported line.
- Switch to the **Log** tab to search or copy raw compiler output.

## 4. Compilation History
- Click the **History** icon in the Compile Toolbar to view past compilations (engine, trigger, timestamp, duration, cache hit, error/warning counts).
- Click **Preview** on any compilation with a PDF to inspect it in the preview panel, then click **Return to latest** in the banner to switch back.

## 5. SyncTeX Navigation
- **Source → PDF:** Place your cursor in the editor and click **Go to PDF** in the bottom floating pill to jump to and highlight the corresponding PDF location.
- **PDF → Source:** Double-click any location in the rendered PDF to open the corresponding source file and jump to that line and column.
