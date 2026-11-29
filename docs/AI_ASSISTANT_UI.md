# Texly AI Assistant UI

## 1. Overview

Phase 17 integrates the AI assistant UI into the existing Dark Emerald three-panel editor (`apps/web/src/app/workspace/page.tsx`) without redesigning the application or bypassing backend proposal validation.

## 2. Components & State

- **`apps/web/src/lib/ai.ts`**: Typed REST client wrapping `/ai/models`, `/ai/health`, `/projects/:projectId/documents/:documentId/ai-proposals`, `/ai/proposals/:proposalId`, `/ai/proposals/:proposalId/accept`, `/ai/proposals/:proposalId/reject`, and `/ai/proposals/:proposalId` (`DELETE`).
- **`apps/web/src/lib/socket-client.ts`**: Subscribes to notification-only `ai.proposal.updated` events and reconnect status.
- **`apps/web/src/hooks/use-ai-assistant.ts`**: Manages model catalog loading, proposal submission (with duplicate-submit prevention and explicit autosave flush before generation), immutable base content snapshots (`${documentId}:${revision}`), Socket.IO + polling updates, atomic acceptance, rejection, cancellation, and explicit `409` stale-conflict warnings.
- **`apps/web/src/components/editor/ai-panel.tsx`**:
  - Preserves `Mod-J` toggle, quick-prompt chips, model selector, and Dark Emerald tokens (`#050807`, `#003D30`, `#00D69A`).
  - Adds context scope selector (`Selection`, `Section`, `Full File`) reading CodeMirror selection and LaTeX `\section{...}` headings from `editorHandleRef`.
  - Displays proposal lifecycle badges (`QUEUED`, `GENERATING`, `PENDING`, `ACCEPTED`, `REJECTED`, `FAILED`, `EXPIRED`, `CANCELLED`), cancellation, error banners (preserving user input on failure), and a Proposal History tab.
