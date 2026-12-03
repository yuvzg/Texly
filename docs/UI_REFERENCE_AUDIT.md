# Texly Workspace UI Audit & Reference Implementation Plan

**Phase:** 1 (Audit & Planning — No Code Changes)  
**Target:** `apps/web` (`@texly/web`)  
**Visual Reference:** Curvet pure-black (`#000000`) monochrome + cobalt-blue (`#0F4C97` / `#1D4ED8`) & crisp white (`#FFFFFF`) matte aesthetic (from provided reference screenshots), combined with the target workspace layout requirements.

---

## 1. Existing Frontend Architecture Summary

### 1.1 Folder Structure (`apps/web/src/`)
- **`app/`** — Next.js App Router pages:
  - `layout.tsx`: Root HTML shell (`className="dark"`), Google Fonts (`Instrument Serif`, `Plus Jakarta Sans`, `Urbanist`, `JetBrains Mono`), `ThemeProvider`.
  - `page.tsx`: Marketing / hero landing page.
  - `(auth)/`: `login`, `register`, `forgot-password`, `reset-password`, `verify-email`.
  - `dashboard/`: Project & workspace dashboard (`page.tsx`) and user settings (`settings/page.tsx`).
  - `workspace/page.tsx`: Main collaborative LaTeX IDE (`ProtectedRoute` -> `WorkspaceContent`), orchestrating autosave, real-time Socket.IO sync, presence, compilation, SyncTeX, and AI proposals.
- **`components/`** — Reusable UI & workspace modules:
  - `layout/workspace-layout.tsx`: 3-breakpoint responsive shell (`< 768px` mobile bottom-tabbed view, `768px–1279px` tablet drawer + 2-pane split, `>= 1280px` desktop 3-pane `react-resizable-panels` layout).
  - `sidebar/`: `workspace-sidebar.tsx`, `document-outline.tsx`, `project-selector-modal.tsx`.
  - `editor/`: `editor-column.tsx`, `ai-panel.tsx`, `ai-diff-review.tsx`, `asset-preview.tsx`, `compile-toolbar.tsx`, `compile-status-chip.tsx`, `compilation-history-modal.tsx`, `compilation-log-modal.tsx`, `collaborators-modal.tsx`, `conflict-modal.tsx`, `draft-recovery-banner.tsx`, `presence-bar.tsx`, `save-status-indicator.tsx`, `tools-panel.tsx`, and `file-explorer/` (`file-explorer.tsx`, `file-tree-item.tsx`, `delete-file-modal.tsx`).
  - `pdf/`: `pdf-preview-panel.tsx`, `pdf-viewer.tsx`, `pdf-toolbar.tsx`, `pdf-page.tsx`, `pdf-empty-state.tsx`.
  - `ui/`: `button.tsx`, `resizable.tsx`.
- **`features/editor/`** — Modular CodeMirror 6 subsystem:
  - `components/CodeEditor.tsx`, `EditorTabs.tsx`, `EditorStatusBar.tsx`.
  - `extensions/syntax-highlighting.ts` (`texlyHighlightStyle`, `darkEmeraldTheme`), `autocomplete.ts`, `diagnostics.ts`, `line-numbers.ts`, `keymaps.ts`, `search.ts`, `folding.ts`.
  - `hooks/useEditorController.ts`, `services/editor-service.ts`.
- **`hooks/`, `stores/`, `providers/`, `styles/`**:
  - `stores/editor.store.ts` (Zustand tabs, dirty state, conflicts, drafts).
  - `hooks/use-ai-assistant.ts`, `use-compilation.ts`, `use-document-autosave.ts`, `use-collaboration.ts`, `use-workspace-preferences.ts`.
  - `providers/theme-provider.tsx` (currently enforces `.dark` on `<html>`), `auth-provider.tsx`.
  - `styles/globals.css` (Tailwind v4 `@theme`, CSS variables, PDF.js text layer, reveal keyframes).

### 1.2 Current Visual Tokens vs. Reference Direction
- **Current Palette:** Deep emerald-black (`#050807`), emerald-tinted surfaces (`#0A1310`, `#0D1915`, `#003D30`), mint accent (`#00D69A`), and `rgba(0, 214, 154, 0.15)` borders.
- **Reference Screenshots (`Curvet` Aesthetic):**
  - **Application Background:** Pure black (`#000000`) canvas with subtle hairline grid/surface separation.
  - **Elevated Matte Surfaces:** Neutral obsidian/charcoal (`#0A0A0B`, `#111113`, `#161618`) with zero green tint.
  - **Borders & Dividers:** Crisp `1px` neutral borders (`rgba(255, 255, 255, 0.08)` / `border-zinc-800/80`).
  - **Primary Action Accents:** Royal cobalt blue (`#1D4ED8` / `#0F4C97` — seen in *"Generate your first API key"*, *"Let's start"*, audio/action buttons) paired with high-contrast white (`#FFFFFF` pill buttons / active filter chips) and restrained zinc text hierarchy (`#FFFFFF`, `#A1A1AA`, `#71717A`).
  - **Sidebar Navigation:** Compact pure-black left rail (`#050506` / `#000000`), rounded active pill (`bg-white/10`), collapse rail icon pinned at bottom-left.

---

## 2. Reference-to-Component Mapping

| Reference Element | Existing Texly Component | Required Changes |
| --- | --- | --- |
| **Pure-black app background & tokens** | [globals.css](file:///home/yuv/projects/Texly/apps/web/src/styles/globals.css), [button.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/ui/button.tsx) | Shift `:root` / `.dark` tokens from `#050807`/`#0A1310` emerald-tinted surfaces to pure black `#000000` canvas and `#0A0A0B` / `#111113` matte cards with neutral `rgba(255,255,255,0.08)` borders; add cobalt-blue primary action variant (`#1D4ED8` / `#2563EB`) and crisp white secondary/pill buttons where appropriate. |
| **Workspace header** | `renderHeader()` in [workspace/page.tsx](file:///home/yuv/projects/Texly/apps/web/src/app/workspace/page.tsx#L427-L496), [save-status-indicator.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/editor/save-status-indicator.tsx), [presence-bar.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/editor/presence-bar.tsx), [compile-toolbar.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/editor/compile-toolbar.tsx) | Restyle header to compact `h-12` pure-black `#000000` bar with `1px` `border-white/10`; remove `ThemeToggle` clutter or restyle consistently; align project identity, active document title, save status indicator, presence/share button, and compile controls to neutral matte + cobalt-blue primary Compile CTA. |
| **Sidebar** | [workspace-sidebar.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/sidebar/workspace-sidebar.tsx), [document-outline.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/sidebar/document-outline.tsx) | Replace `#050807` / `#003D30` emerald styling with `#000000` / `#0A0A0B` neutral surfaces, `border-white/10`, active `bg-white/10` pills, and a clean bottom-aligned collapse rail button matching the reference sidebar. |
| **File explorer** | [file-explorer.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/editor/file-explorer/file-explorer.tsx), [file-tree-item.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/editor/file-explorer/file-tree-item.tsx) | Remove remaining `bg-white dark:bg-[#0A1310]` light-mode remnants; apply `#000000` / `#0A0A0B` matte surfaces, monochrome folder/file icons with subtle blue/white active state (`bg-white/10 text-white`), and clean action toolbar buttons (new file, new folder, upload figure, refresh). |
| **Editor** | [editor-column.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/editor/editor-column.tsx), [CodeEditor.tsx](file:///home/yuv/projects/Texly/apps/web/src/features/editor/components/CodeEditor.tsx), [EditorTabs.tsx](file:///home/yuv/projects/Texly/apps/web/src/features/editor/components/EditorTabs.tsx), [syntax-highlighting.ts](file:///home/yuv/projects/Texly/apps/web/src/features/editor/extensions/syntax-highlighting.ts) | Update `darkEmeraldTheme` in `syntax-highlighting.ts` from `#050807` to pure-black `#000000` background with `#0A0A0B` gutter/line-number surface and crisp `#2563EB` / `#60A5FA` / `#E4E4E7` LaTeX syntax highlighting; restyle `EditorTabs` with `#0A0A0B` bar, `#000000` active tab, and cobalt-blue/white top indicator. |
| **AI Assistant** | [ai-panel.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/editor/ai-panel.tsx), [ai-diff-review.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/editor/ai-diff-review.tsx) | Positioned beneath the editor inside `EditorColumn` (and dedicated mobile `AI` tab). Restyle collapsed ~56px bar and expanded panel to `#0A0A0B` / `#111113` with `border-white/10`, replace `#00D69A` send button with a prominent cobalt-blue **Ask AI** button (`bg-[#1D4ED8] hover:bg-[#2563EB] text-white`), and align model selector / context popover / history cards to matte monochrome surfaces. |
| **Status bar** | [EditorStatusBar.tsx](file:///home/yuv/projects/Texly/apps/web/src/features/editor/components/EditorStatusBar.tsx), [compile-status-chip.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/editor/compile-status-chip.tsx), [tools-panel.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/editor/tools-panel.tsx) | Note: Currently `EditorStatusBar` sits *above* `CodeEditor` (subheader). Move or provide a compact **bottom status bar** (`h-7`/`h-8`, `bg-[#000000]`, `border-t border-white/10`) beneath the editor/AI stack (or at the base of the editor viewport) displaying cursor position, `LaTeX • UTF-8` encoding, save status, and compilation status chip cleanly. |
| **PDF viewer & modals** | [pdf-preview-panel.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/pdf/pdf-preview-panel.tsx), [pdf-toolbar.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/pdf/pdf-toolbar.tsx), [pdf-empty-state.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/pdf/pdf-empty-state.tsx), [asset-preview.tsx](file:///home/yuv/projects/Texly/apps/web/src/components/editor/asset-preview.tsx) | Restyle PDF preview surround (`#000000` / `#0A0A0B`), toolbar, and empty state to neutral matte surfaces with cobalt-blue primary action buttons and `border-white/10` dividers. |

---

## 3. Component Reuse Strategy

### Reuse Without Structural Changes (Preserve Logic & Contracts)
- **State & Hooks:** `useEditorController`, `useDocumentAutosave`, `useCompilation`, `useAutoCompile`, `useCollaboration`, `useAIAssistant`, `useProjectFiles`, `useUploadAsset`, `useWorkspacePreferences`, `useEditorStore`.
- **Modals & Functional Overlays (Visual Token Alignment Only):** `CollaboratorsModal`, `CompilationHistoryModal`, `CompilationLogModal`, `ConflictModal`, `DeleteFileModal`, `ProjectSelectorModal`, `DraftRecoveryBanner`, `AiDiffReview`.
- **Layout Engine:** `WorkspaceLayout` (`react-resizable-panels` desktop 3-pane, tablet drawer, mobile bottom bar) and all keyboard shortcuts (`Mod-\`, `Mod-Alt-P`, `Mod-J`, `Escape`).

### Components Requiring Visual Refactoring
1. **Design Tokens (`globals.css`, `button.tsx`)** — Centralize pure-black (`#000000`), matte surface (`#0A0A0B`, `#111113`), border (`rgba(255,255,255,0.08)`), and cobalt-blue (`#1D4ED8`) tokens.
2. **Workspace Shell (`workspace/page.tsx` header, `workspace-layout.tsx` handles/drawers, `workspace-sidebar.tsx`, `file-explorer.tsx`)** — Unify backgrounds/borders and remove leftover `bg-white dark:...` light-mode classes.
3. **Editor & Status Bar (`CodeEditor`, `syntax-highlighting.ts`, `EditorTabs.tsx`, `EditorStatusBar.tsx`)** — Pure-black CodeMirror theme + bottom status bar placement.
4. **AI Assistant (`ai-panel.tsx`)** — Matte composer bar with prominent cobalt-blue **Ask AI** button and neutral history/context cards.
5. **PDF & Asset Preview (`pdf-toolbar.tsx`, `pdf-preview-panel.tsx`, `pdf-empty-state.tsx`, `asset-preview.tsx`)** — Neutral dark matte framing.

*(No net-new functional components are required; `EditorStatusBar` can be repositioned in `EditorColumn` without creating duplicate state.)*

---

## 4. Proposed Implementation Sequence

1. **Step 1 — Design Tokens & Shared Primitives:** Update `globals.css` CSS variables and `Button` variants (`default` -> cobalt blue or high-contrast white where specified, neutral `outline`/`secondary`).
2. **Step 2 — Workspace Header & Sidebar:** Refactor `renderHeader()` in `workspace/page.tsx`, `WorkspaceLayout` handles/tablet drawer, `WorkspaceSidebar`, `FileExplorer`, and `DocumentOutline` to `#000000` / `#0A0A0B` matte surfaces.
3. **Step 3 — CodeMirror Editor, Tabs & Bottom Status Bar:** Update `darkEmeraldTheme` (or export `texlyDarkTheme`) in `syntax-highlighting.ts` to `#000000` background, restyle `EditorTabs`, and reposition `EditorStatusBar` to the bottom of the editor pane with LaTeX encoding + compilation status.
4. **Step 4 — AI Assistant Panel:** Refactor `AiPanel` to pure-black/charcoal matte surfaces with the prominent blue **Ask AI** submit control and clean context/history cards.
5. **Step 5 — PDF Viewer, Asset Preview & Modals:** Align `PdfToolbar`, `PdfPreviewPanel`, `PdfEmptyState`, `AssetPreview`, and workspace modals to the same neutral matte visual language.
6. **Step 6 — Verification:** Run `pnpm --filter @texly/web typecheck`, unit/integration/accessibility Vitest suites (`workspace-sidebar.test.tsx`, `workspace-integration.test.tsx`, `workspace-a11y.test.tsx`, `pdf-preview-panel.test.tsx`), and visual/responsive checks at `375px`, `768px`, and `1440px`.

---

## 5. Risks, Constraints & Preservation Checklist

- **Test & Selector Stability:** Existing Vitest and Playwright tests rely on `data-testid` attributes (`editor-column`, `editor-status-bar`, `ai-composer-bar`, `ai-prompt-input`, `ai-send-button`, `ai-proposal-history`, `file-explorer-upload-btn`, `mobile-nav-bar`, etc.) and ARIA roles. All `data-testid` and `aria-*` attributes must be preserved verbatim.
- **Accessibility (WCAG 2.2 AA):** `workspace-a11y.test.tsx` runs `axe` scans against `WorkspaceSidebar`, `AiPanel`, etc. Ensure text on `#000000`/`#0A0A0B` maintains >= 4.5:1 contrast (`#FFFFFF`, `#E4E4E7`, `#A1A1AA`), and cobalt-blue buttons (`#1D4ED8` with `#FFFFFF` text) meet contrast requirements.
- **Layout & Scrollbar Conflicts:** Moving `EditorStatusBar` to the bottom of the editor pane must not clip CodeMirror's scroll container or interfere with `ResizablePanel` collapse/expand of `AiPanel` (`ai-chat-panel`) or `ToolsPanel`.
- **Functionality to Preserve Unchanged:**
  - Optimistic concurrency, revision tracking, IndexedDB draft recovery, and `ConflictModal`.
  - RBAC read-only enforcement for `VIEWER` / `COMMENTER` roles in `CodeEditor` and asset/file mutations.
  - Real-time Socket.IO presence (`PresenceBar`), document change notifications, and SyncTeX forward/inverse navigation.
  - Responsive behavior across mobile (`< 768px`), tablet (`768px–1279px`), and desktop (`>= 1280px`).
