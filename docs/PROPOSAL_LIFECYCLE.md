# Texly AI Proposal Lifecycle

## 1. Proposal States

```
QUEUED ──► GENERATING ──► PENDING ──► ACCEPTED
  │            │             │
  │            │             ├──► REJECTED
  │            │             ├──► EXPIRED
  │            │             └──► CANCELLED
  │            └──► FAILED (including ABANDONED_GENERATING_JOB via AIReconciler)
  └──► CANCELLED
```

## 2. Lifecycle Endpoints & Semantics

- **Generate**: `POST /api/v1/projects/:projectId/documents/:documentId/ai-proposals` (returns `202 Accepted`). Creates a `QUEUED` proposal without modifying `Document`.
- **Cancel**: `DELETE /api/v1/ai/proposals/:proposalId`. Cancels `QUEUED`, `GENERATING`, or `PENDING` proposals (`EDITOR+`).
- **Reject**: `POST /api/v1/ai/proposals/:proposalId/reject`. Atomically transitions `PENDING` -> `REJECTED` (`EDITOR+`), idempotent if already `REJECTED`, returns `409` for other non-`PENDING` states. Never modifies `Document`.
- **Accept**: `POST /api/v1/ai/proposals/:proposalId/accept` with `{ expectedBaseRevision }`.
  1. Verifies `EDITOR+` access.
  2. Checks proposal is `PENDING` and not expired (persisting `EXPIRED` + returning `409` if past `expiresAt`).
  3. Locks `documents` row `FOR UPDATE` inside a database transaction.
  4. Verifies `expectedBaseRevision === proposal.baseRevision === lockedDoc.revision` and `lockedDoc.content_hash === proposal.baseContentHash` (else `409 REVISION_CONFLICT`).
  5. Re-validates stored `editOps` and runs `applyAndValidateEdits`, blocking acceptance (`409`) if `errorCount > 0`.
  6. Atomically updates `Document`, `ProjectFile`, `Project.updatedAt`, creates `DocumentVersion` (`source: 'AI_ACCEPT'`), and marks `AIProposal` `ACCEPTED`.
  7. Emits `document.revision.changed` and `ai.proposal.updated` Socket.IO events post-commit.

## 3. Background Reconciliation (`AIReconciler`)

`apps/server/src/modules/ai/ai.reconciler.ts` runs periodically in the worker process (`apps/server/src/entrypoints/worker.ts`):
- Marks `GENERATING` proposals whose `updatedAt` is older than 5 minutes as `FAILED` (`ABANDONED_GENERATING_JOB`).
- Marks `PENDING` proposals past `expiresAt` as `EXPIRED`.
- Emits `ai.proposal.updated` notifications for recovered/expired proposals.
