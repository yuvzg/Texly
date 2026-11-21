# Phase 10B Completion Report — @texly/llm Core Library

**Document Version:** 1.0.0  
**Phase:** 10B — `@texly/llm` Core Library & Final Validation  
**Date:** November 22, 2026  
**Status:** Completed  

---

## 1. Executive Summary

Phase 10B implements `@texly/llm` as an independent, pure-logic TypeScript library responsible for structured LLM response validation, deterministic LaTeX edit operations, anchor repair, context budgeting, and reliability utilities.

The package contains no production provider credentials, no vendor SDK wiring (deferred to Phase 15), and no AI approval UI (deferred to Phase 17). It provides the core abstractions and mathematical guarantees ensuring that document edits are safe, bounded, immutable-base calculated, and deterministic.

---

## 2. Package Architecture

```text
packages/llm/src/
├── errors/              # Typed LLM error hierarchy & normalizer
├── schemas/             # Zod validation schemas for structured LLM outputs
├── edits/               # Deterministic edit engine (applyEdits) & anchor repair
├── prompts/             # Versioned system & user prompt construction with XML delimiters
├── context/             # Priority context budgeter with active-document safety
├── retry/               # Exponential backoff retry with jitter & Retry-After handling
├── circuit-breaker/     # Instance-managed CLOSED/OPEN/HALF_OPEN circuit breaker
├── usage/               # Token accounting & integer micro-USD financial calculations
├── models/              # Known models catalog & pricing metadata
├── providers/           # Provider-independent LLMProvider interface
├── testing/             # MockLLMProvider & test fixtures
└── index.ts             # Unified public exports with TSDoc documentation
```

### Dependency Boundaries
- Consumes `@texly/shared` and `@texly/latex`.
- Contains zero dependencies on Express, Prisma, PostgreSQL, Redis, Cloudflare SDK, or browser DOM APIs.

---

## 3. Core Subsystems & Guarantees

### 3.1 Deterministic Edit Operation Engine (`applyEdits()`)
- **Operations:** Supports `insert_before`, `insert_after`, `replace`, and `delete` (requiring `confirmDeletion: true`).
- **Immutable-Base Requirement:** All anchors and edit ranges are resolved against the single immutable base document before any edits are performed.
- **Exact-Text Anchors:** Matches anchor text character-for-character including whitespace after CRLF normalization.
- **Uniqueness & Disambiguation:** Anchors matching multiple locations without a 1-based `occurrence` are rejected as ambiguous (`ANCHOR_AMBIGUOUS`). Missing anchors are rejected as `ANCHOR_NOT_FOUND`.
- **Scope Containment:** Rejects operations lying outside the declared line range or scope offset boundaries (`ANCHOR_OUT_OF_SCOPE`).
- **Non-Overlap Invariant:** Rejects overlapping operations (`ANCHOR_OVERLAP`).
- **Descending Offset Application:** Edits are applied in descending source-offset order, ensuring unmentioned content remains byte-identical.
- **Bounded Edits:** Hard cap of 40 edit operations per proposal (`MAX_ALLOWED_EDITS = 40`).
- **Mass-Deletion Protection:** Rejects proposals deleting > 25% of document characters or single operations removing > 60% of content.

### 3.2 Anchor Repair
- Extracts nearby source line context around failed anchor attempts (±3 lines).
- Constructs structured repair request prompts for the LLM to provide corrected anchors without modifying edit content.
- Bounded repair policy: maximum 1 repair attempt (`MAX_REPAIR_ATTEMPTS = 1`).

### 3.3 Structured Output Validation
- Validates model responses using Zod schemas (`StructuredLLMResponseSchema`).
- Enforces presence of summary, valid operation type (`insert_before`, `insert_after`, `replace`, `delete`), non-empty anchors, delete confirmation, and warnings array.
- Rejects malformed JSON with `LLMInvalidStructuredOutputError`.

### 3.4 Versioned Prompt Builder
- Version `v1` system prompt enforcing 10 critical invariants (content preservation, exact anchors, scope adherence, duplicate package avoidance, citation preservation, and rejection of dangerous primitives).
- User prompt construction using explicit XML delimiters (`<document>`, `<preamble>`, `<diagnostics>`, `<outline>`, `<bibliography>`, `<history>`, `<attachments>`) ensuring untrusted user content cannot manipulate system instructions.

### 3.5 Context Budgeter
- **Priority Order:**
  1. System prompt
  2. User prompt
  3. Active document scope
  4. Preamble
  5. Compilation diagnostics
  6. Project outline
  7. Bibliography keys
  8. Conversation history
  9. Attachments
- **Active-Document Safety:** The active document scope is NEVER silently truncated. If `system + user + activeDocument > maxInputTokens`, throws `LLMContextBudgetExceededError`.
- **Conservative Estimation:** Estimates tokens at `chars / 3.2`.
- Explicit truncation and drop metadata recorded in `truncations` for lower-priority context items.

### 3.6 Reliability Utilities
- **Retry:** `withRetry()` supporting exponential backoff, full jitter, `Retry-After` header/property adherence, non-retryable error short-circuiting, and `AbortSignal` cancellation.
- **Circuit Breaker:** `CircuitBreaker` class supporting `CLOSED`, `OPEN`, and `HALF_OPEN` states, configurable failure thresholds, recovery timeouts, and typed rejection (`LLMCircuitBreakerError`).
- **Usage & Pricing:** Token accounting with exact integer micro-USD pricing calculations ($1 = 1,000,000 micro-USD) eliminating floating-point errors.
- **Error Normalization:** Typed error classes (`LLMError`, `LLMValidationError`, `LLMAnchorError`, `LLMTimeoutError`, `LLMCancellationError`, `LLMCircuitBreakerError`, `LLMProviderError`).

---

## 4. Test Suite & Validation

The test suite is located in `packages/llm/tests/`:

| Test Suite | Tests | Result | Description |
|---|---|---|---|
| `tests/edits.test.ts` | 16 | Passed | Exact anchors, occurrences, scope boundaries, non-overlap, mass deletion, CRLF, Unicode |
| `tests/anchor-repair.test.ts` | 4 | Passed | Diagnostic construction, nearby context extraction, repair prompt builder, bounded attempts |
| `tests/schemas.test.ts` | 6 | Passed | Structured JSON validation, malformed JSON, unknown ops, missing fields, max 40 edits |
| `tests/prompts.test.ts` | 2 | Passed | Versioned system prompts, XML context isolation, scope metadata |
| `tests/context-budgeter.test.ts` | 4 | Passed | Priority allocation, active document overflow safety, lower priority item truncation |
| `tests/reliability.test.ts` | 7 | Passed | Retry with backoff, circuit breaker state transitions, integer micro-USD pricing, error normalization |
| `tests/property-based.test.ts` | 4 | Passed | Determinism invariant, unrelated text preservation, overlapping edit rejection, line-ending invariant |
| **Total** | **43** | **Passed** | **All 43 tests passing across 7 test suites** |

---

## 5. Architectural Compliance & Deferred Items

- **Dependency Cruiser:** Validated with 0 boundary violations across the monorepo.
- **TypeScript:** Strict typecheck passing cleanly across `@texly/llm` and all packages.
- **Deferred to Phase 15:** Production vendor SDKs (Anthropic, OpenAI, Google Gemini), API key persistence, and network transport routes.
- **Deferred to Phase 17:** AI approval review UI and multi-hunk diff navigation controls.

