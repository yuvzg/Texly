# Texly Collaboration Architecture (Phase 18)

## 1. Architectural Invariants (ADR-007 Preserved)

- **PostgreSQL** remains the single source of truth for workspace/project memberships, invitations, documents, and revisions.
- **REST APIs** handle all mutations (document saves, member role updates, member removals, invitation creation/acceptance/revocation).
- **Socket.IO + Redis Adapter** remains strictly **notification-only**: it delivers presence updates, document revision notifications, compilation/AI notifications, and membership revocation notices, never mutating document content.
- **No CRDT/OT**: Concurrent editing uses monotonic `revision` + `contentHash` optimistic concurrency and explicit conflict resolution (`ConflictModal` + IndexedDB draft recovery).

## 2. Backend Modules

- **Shared Contracts**: `packages/shared/src/events/presence.ts`, `packages/shared/src/schemas/projects/index.ts`, `packages/shared/src/schemas/workspaces/index.ts`
- **Presence & Socket Hardening**: `apps/server/src/realtime/presence.service.ts`, `apps/server/src/realtime/socket-server.ts`, `apps/server/src/realtime/realtime-emitter.ts`
- **Project Collaboration & Invitations**: `apps/server/src/modules/projects/projects-collaboration.repository.ts`, `projects.service.ts`, `projects.controller.ts`, `projects.routes.ts`
- **Workspace Member Management**: `apps/server/src/modules/workspaces/workspaces.repository.ts`, `workspaces.controller.ts`, `workspaces.routes.ts`

## 3. Frontend Modules

- **REST Client**: `apps/web/src/lib/collaboration.ts`
- **Socket Client**: `apps/web/src/lib/socket-client.ts`
- **Collaboration Hook**: `apps/web/src/hooks/use-collaboration.ts`
- **UI**: `apps/web/src/components/editor/presence-bar.tsx`, `apps/web/src/components/editor/collaborators-modal.tsx`, `apps/web/src/app/invites/accept/page.tsx`, wired into `apps/web/src/app/workspace/page.tsx`.
