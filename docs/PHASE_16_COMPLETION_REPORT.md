# Phase 16 Completion Report — AI Safety, Validation & Proposal Lifecycle Hardening

**Date:** 2026-11-29  
**Status:** Complete

## 1. Summary of Changes

1. **Prompt Injection & Context Isolation (`@texly/llm`)**
   - Hardened `SYSTEM_PROMPTS.v1` in `packages/llm/src/prompts/system-prompts.ts` with explicit untrusted-data isolation rules for `<document>`, `<preamble>`, `<outline>`, `<bibliography>`, `<history>`, and `<attachments>`.

2. **LaTeX Safety & Scope Validation (`@texly/latex` & `@texly/server`)**
   - Extended V11 dangerous primitives in `packages/latex/src/validators/v11-dangerous-primitives.ts` to detect `\luadirect`, `\special{...}`, and backslash/mixed path escapes in `\input`/`\include`/`\verbatiminput`/`\lstinputlisting`.
   - Created `apps/server/src/modules/ai/ai-validation.helper.ts` (`offsetsToSelectionRange`, `validateStoredEditOps`, `toLLMEdits`, `applyAndValidateEdits`) and wired it into `ai.worker.ts` so `V9_SCOPE_BOUNDARY` receives accurate line/column `selectionRange` coordinates.

3. **Atomic Proposal Acceptance & Rejection (`@texly/server`)**
   - Implemented `acceptProposalAtomically` and `rejectProposal` in `apps/server/src/modules/ai/ai.repository.ts`.
   - Implemented `acceptProposal` and `rejectProposal` in `apps/server/src/modules/ai/ai.service.ts` with `EDITOR+` RBAC, deterministic edit recomputation, SHA-256 hash verification, `DocumentVersion` (`AI_ACCEPT`) creation, and post-commit Socket.IO notifications.
   - Added `POST /api/v1/ai/proposals/:proposalId/accept` and `POST /api/v1/ai/proposals/:proposalId/reject` in `ai.controller.ts` and `ai.routes.ts`.

4. **Abandoned & Expired Proposal Reconciliation (`AIReconciler`)**
   - Implemented `AIReconciler` in `apps/server/src/modules/ai/ai.reconciler.ts`, wired it into `apps/server/src/container.ts`, and started/stopped it in `apps/server/src/entrypoints/worker.ts`.

5. **Automated Tests**
   - Added `apps/server/src/modules/ai/__tests__/ai-safety.unit.test.ts` (12 tests covering V11 primitives, V9 selection scope boundaries, prompt injection rules, and stored edit schema validation).
   - Extended `apps/server/src/__tests__/ai-proposals.integration.test.ts` with Phase 16 integration tests covering `VIEWER` 403 RBAC, `rejectProposal` idempotency, atomic `acceptProposal`, `DocumentVersion` (`AI_ACCEPT`), `409` stale revision/hash conflicts, `EXPIRED` persistence on expired acceptance, and `AIReconciler` recovery of abandoned `GENERATING` jobs.

## 2. Verification Results

- `pnpm typecheck`: **12/12 tasks passed**
- `pnpm check:boundaries`: **Passed** (1416 modules, 3216 dependencies cruised, 0 violations)
- `pnpm build`: **8/8 packages built**
- `pnpm --filter @texly/latex test`: **11/11 test files, 55/55 tests passed**
- `pnpm --filter @texly/llm test`: **7/7 test files, 43/43 tests passed**
- `pnpm --filter @texly/server exec vitest run src/modules/ai/__tests__ src/__tests__/ai-proposals.integration.test.ts`: **4/4 test files, 43/43 tests passed**
  - `src/__tests__/ai-proposals.integration.test.ts`: 6/6 passed
  - `src/modules/ai/__tests__/openrouter.provider.test.ts`: 15/15 passed
  - `src/modules/ai/__tests__/ai-proposal.unit.test.ts`: 10/10 passed
  - `src/modules/ai/__tests__/ai-safety.unit.test.ts`: 12/12 passed
