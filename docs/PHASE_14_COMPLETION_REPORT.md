# Phase 14 Completion Report — AI Proposal Backend & Worker Integration

**Date:** 2026-11-28  
**Phase:** 14 — AI Proposal Backend & Worker Integration  
**Status:** Implemented & Verified

---

## 1. Initial Audit & Architecture Reused
- **Database (`packages/db`):** Reused existing `AIConversation`, `AIMessage`, `AIProposal`, `LLMUsageEvent`, `ProposalStatus` (`QUEUED`, `GENERATING`, `PENDING`, `ACCEPTED`, `REJECTED`, `STALE`, `SUPERSEDED`, `FAILED`, `CANCELLED`, `EXPIRED`), and partial unique index `ai_proposals_one_active_per_document_uq` (`WHERE status IN ('QUEUED', 'GENERATING', 'PENDING')`).
- **Contracts (`packages/shared`):** Reused `AI_GENERATE_QUEUE`, `AIGenerateJobV1Schema`, `AIProposalUpdatedEventSchema`, `CreateConversationRequestSchema`, `CreateAIMessageRequestSchema`, `ProposalDTOSchema`, `StructuredLLMResponseSchema`.
- **Libraries (`@texly/llm` & `@texly/latex`):** Reused `allocateContextBudget`, `buildPrompt`, `applyEdits`, `buildAnchorDiagnostic`, `buildAnchorRepairRequest`, `withRetry`, `CircuitBreaker`, `calculateCostMicroUsd`, `parseOutline`, `parsePreamble`, `parseBibtex`, and `validateProposal` (V1–V13).

---

## 2. Implemented Components (`apps/server`)
- **Queue Producer:** `apps/server/src/infrastructure/queues/ai-queue.service.ts` (`AIQueueService` for `ai-generate` BullMQ queue, job deduplication by `proposalId`, retries with exponential backoff, and cancellation publishing).
- **Realtime Notifications:** Added `emitAIProposalUpdated` (`ai.proposal.updated`) to `apps/server/src/realtime/realtime-emitter.ts`.
- **Provider Registry:** `apps/server/src/modules/ai/ai-provider.registry.ts` (server-side OpenAI/Anthropic/custom `LLMProvider` resolution; API keys stay exclusively in `apps/server/src/config/env.ts`).
- **Repository & Service:** `apps/server/src/modules/ai/ai.repository.ts` & `ai.service.ts`:
  - RBAC enforcement (`EDITOR+` to generate/cancel, `VIEWER+` to read).
  - Hourly per-user rate limit & daily workspace micro-USD quota enforcement.
  - Immutable base document snapshot (`baseContent`, `baseRevision`, `baseContentHash`) captured in `contextManifest`.
  - Orphan cleanup if BullMQ enqueue fails.
- **Endpoints (`ai.controller.ts`, `ai.routes.ts`, `http/routes.ts`):**
  - `POST /api/v1/projects/:projectId/ai/conversations`
  - `GET /api/v1/projects/:projectId/ai/conversations`
  - `POST /api/v1/ai/conversations/:conversationId/messages`
  - `POST /api/v1/projects/:projectId/documents/:documentId/ai-proposals`
  - `GET /api/v1/projects/:projectId/documents/:documentId/ai-proposals`
  - `GET /api/v1/ai/proposals/:proposalId`
  - `DELETE /api/v1/ai/proposals/:proposalId`
- **BullMQ Worker (`ai.worker.ts`, `entrypoints/worker.ts`):**
  - Validates `AIGenerateJobV1Schema` and persisted proposal ownership.
  - Builds budgeted context (`allocateContextBudget`), runs `CircuitBreaker` + `withRetry`, applies deterministic `applyEdits()` with bounded anchor repair (`MAX_REPAIR_ATTEMPTS = 1`), runs V1–V13 `validateProposal()`, checks stale revision/hash (`STALE` vs `PENDING`), records `LLMUsageEvent` in integer micro-USD, and never mutates the authoritative `Document` row.

---

## 3. Verification Results

| Check / Suite | Scope | Result |
|---|---|---|
| `apps/server` AI unit tests | `src/modules/ai/__tests__/ai-proposal.unit.test.ts` | **PASSED** (`1/1` file, `5/5` tests) |
| `apps/server` AI integration tests | `src/__tests__/ai-proposals.integration.test.ts` (Testcontainers Postgres + Express + AIWorker) | **PASSED** (`1/1` file, `3/3` tests) |
| `pnpm typecheck` | All 8 workspace packages | **PASSED** (`12/12` tasks) |
| `pnpm check:boundaries` | `depcruise` across `apps` & `packages` | **PASSED** (`1397` modules, `3132` deps, `0` violations) |
| `pnpm build` | Turborepo production build | **PASSED** (`7/7` tasks) |
