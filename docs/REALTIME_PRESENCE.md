# Real-Time User Presence (`PresenceService`)

## 1. Distributed Presence Model

`apps/server/src/realtime/presence.service.ts` stores ephemeral socket-level presence in Redis (`presence:project:<projectId>` hash keyed by `socketId` with a 90-second TTL), with automatic fallback to an in-memory map if Redis is unavailable.

## 2. Multi-Tab & Reconnection Behavior

- **Multi-tab:** Joining a project registers the specific `socketId`. `presence:joined` is emitted only when a user opens their first tab (`isFirstTabForUser`); additional tabs emit `presence:updated`. Closing one tab emits `presence:left` only when the user's last remaining tab disconnects (`isLastTabForUser`).
- **Heartbeat & TTL Cleanup:** Clients send `presence.heartbeat` every 30s (`apps/web/src/hooks/use-collaboration.ts`). Stale entries older than 90s are pruned on read and counted in `PresenceMetrics.presenceCleanups`.
- **Observability:** `PresenceService.getMetrics()` tracks `activeConnections`, `activeUsers`, `activeProjectSubscriptions`, `presenceCleanups`, and `redisFailures`.
