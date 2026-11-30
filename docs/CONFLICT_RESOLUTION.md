# Conflict Resolution & Offline Recovery

## 1. Optimistic Concurrency Flow

1. Client saves via `PUT /api/v1/projects/:projectId/documents/:documentId/content` with `{ baseRevision, content, clientHash }`.
2. Backend checks `baseRevision === document.revision`; if another collaborator saved first, backend returns `409 REVISION_CONFLICT` with authoritative server state.
3. On commit, backend emits `document.revision.changed` to `project:<projectId>`.

## 2. Client Reconciliation

- **Clean Editor (`CLEAN` / `SAVED`):** `useRealtimeSync` calls `reloadDocument()` and displays a non-intrusive remote-save notification banner (`remote-save-notice`).
- **Dirty Editor (`DIRTY` / `SAVING`):** Local edits are never overwritten; `useRealtimeSync` flags a conflict warning and `useDocumentAutosave` opens `ConflictModal` (`Reload Server` vs `Keep Local Draft`).
- **IndexedDB Recovery:** Unsaved drafts persist in IndexedDB (`draft-storage.ts`) across disconnects, refreshes, and conflicts until explicitly saved or discarded.
