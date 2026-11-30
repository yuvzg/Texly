# Phase 18 Collaboration Manual QA Procedure

1. **Two Users in One Project:** Log in as User A (`OWNER`) in Browser 1 and User B (`EDITOR`) in Browser 2. User A clicks **Share**, invites User B's email, User B opens `/invites/accept?token=...` (from Mailpit at `http://localhost:8025`). Expect User B redirects to `/workspace?projectId=...` and both see each other's avatar in `PresenceBar`.
2. **Multi-Tab Presence:** Open a second tab for User B, close the first tab. Expect User A still sees User B online until both tabs close.
3. **Document Change Awareness:** User B edits and saves; User A (clean) receives `remote-save-notice` and sees the updated content.
4. **Concurrent Save Conflict & Draft Recovery:** Both open Rev N; User A saves first; User B edits and triggers save. Expect User B gets `ConflictModal` with local draft preserved in IndexedDB and can choose **Reload Server** or **Keep Local Draft**.
5. **Role Downgrade & Member Removal:** User A changes User B to `VIEWER` -> User B save fails with `403`. User A removes User B -> User B sees `access-revoked-banner`, socket leaves `project:<id>`, and REST refresh returns `404`.
6. **Redis / Network Resilience:** Disconnect network or restart Redis; editor remains usable with IndexedDB drafts and reconnects automatically.
