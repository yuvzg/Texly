# Texly AI Threat Model

This document summarizes the threat model and mitigations for Texly's AI-assisted LaTeX editing pipeline.

## 1. Threat Actors & Attack Surfaces

| Threat | Vector | Mitigation |
| --- | --- | --- |
| **Prompt Injection** | Untrusted directives hidden inside LaTeX comments (`%`), section titles, macros, bibliography entries, or conversation history | `SYSTEM_PROMPTS.v1` rule 11 explicitly instructs models to treat `<document>`, `<preamble>`, `<outline>`, `<bibliography>`, `<history>`, and `<attachments>` strictly as untrusted data and ignore embedded directives. |
| **Dangerous LaTeX Execution** | Model outputs `\write18`, `\immediate\write`, `\openin`, `\openout`, `\directlua`, `\luadirect`, `\usepackage{shellesc}`, `\catcode`, `\special{...}`, or `\input`/`\include` path traversal (`../`, `/`, `\`) | V11 validator (`validateDangerousPrimitives` in `@texly/latex`) detects newly introduced dangerous primitives and rejects them with `V11_DANGEROUS_PRIMITIVES` (`error`). Acceptance is blocked if `errorCount > 0`. |
| **Out-of-Scope Edits** | Model attempts to modify preamble or lines outside a user's selected range | `applyEdits` enforces `scopeRange` bounds; `offsetsToSelectionRange` maps selection byte offsets to 1-based line/column ranges so `V9_SCOPE_BOUNDARY` validates line-level boundaries. |
| **Malformed / Corrupt Model Output** | Non-JSON output, unknown edit ops, oversized edit lists (>40 ops), or missing anchors | Zod schema validation (`StructuredLLMResponseSchema`, `EditOpSchema`), bounded anchor repair (`MAX_REPAIR_ATTEMPTS = 1`), and `validateStoredEditOps` re-validation before acceptance. |
| **TOCTOU / Stale Revision Overwrite** | Document changes between proposal generation and acceptance, or concurrent acceptance requests | `acceptProposalAtomically` locks the target `documents` row (`SELECT ... FOR UPDATE`), verifies `expectedBaseRevision === proposal.baseRevision === lockedDoc.revision`, verifies `lockedDoc.content_hash === proposal.baseContentHash`, and recomputes deterministic edits before committing. |
| **Unauthorized Access / Privilege Escalation** | `VIEWER` or non-member attempting to generate, cancel, accept, or reject proposals | `AIService` enforces `access.hasAccess` (404 on non-member) and `access.isEditor` (403 for `VIEWER`) on all mutating endpoints. |
| **Stuck / Abandoned Jobs** | Worker crash mid-generation leaves a proposal in `GENERATING` blocking future requests | `AIReconciler` periodically marks `GENERATING` proposals older than 5 minutes as `FAILED` (`ABANDONED_GENERATING_JOB`) and expires `PENDING` proposals past `expiresAt`. |

## 2. Non-Negotiable Security Invariants

1. AI generation **never** mutates the authoritative `Document` row.
2. Proposal acceptance requires an explicit user request (`POST /api/v1/ai/proposals/:proposalId/accept`) with `expectedBaseRevision`.
3. Rejected, cancelled, expired, and failed proposals never modify document state.
4. Stale proposals are rejected (`409 REVISION_CONFLICT`), never silently rebased.
