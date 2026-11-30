# Collaboration Security & Threat Model

## 1. Threats & Mitigations

| Threat | Mitigation |
| --- | --- |
| **Unauthorized Room Joining / Cross-Workspace Leakage** | `workspace.join`, `project.join`, `document.join`, and `project.sync` verify server-side membership in Prisma (`WorkspaceMember`, `ProjectMember`) and reject unauthorized sockets with `FORBIDDEN`. |
| **Forged User Identity** | User ID and display name are derived exclusively from the verified JWT access token during Socket.IO handshake (`io.use`), never from client event payloads. |
| **Subscription Flooding / DoS** | Each socket is bounded to `MAX_PROJECT_SUBSCRIPTIONS = 20` active project rooms; excess subscriptions are rejected and logged. |
| **Invitation Token Theft / Replay / Wrong User** | Invitations use 32-byte `crypto.randomBytes` tokens stored only as SHA-256 `tokenHash`, single-use `ACCEPTED` transitions, 7-day `expiresAt`, email binding (`user.email === invite.email`), `REVOKED` support, and rate limiting (30/hr). Raw tokens are never logged or returned in REST payloads. |
| **Revoked Member Retaining Socket Access** | `removeMember` (project & workspace) calls `RealtimeEmitter.revokeUserProjectAccess` / `revokeUserWorkspaceAccess`, immediately emitting `workspace:member_removed` and forcing `socket.leave(...)` on all active rooms for that user. |
| **Role Downgrade** | Every REST save (`PUT /documents/:id/content`), compile, and AI action re-queries current DB role; downgrading `EDITOR` -> `VIEWER` immediately blocks subsequent mutations with `403`. |
