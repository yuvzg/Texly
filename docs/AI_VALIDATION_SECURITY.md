# Texly AI Validation & Security Architecture

## 1. Shared Deterministic Validation Helper

`apps/server/src/modules/ai/ai-validation.helper.ts` centralizes deterministic edit application and LaTeX safety validation so that **proposal generation** (`AIWorker`) and **proposal acceptance** (`AIService.acceptProposal` + `AIRepository.acceptProposalAtomically`) execute identical logic:

- `offsetsToSelectionRange(content, from, to)`: Converts UTF-16 character offsets into 1-based `{ startLine, startCol, endLine, endCol }` coordinates for V9 validation.
- `validateStoredEditOps(rawOps)`: Re-validates persisted JSON `editOps` against `EditOpSchema` (max 40 operations).
- `applyAndValidateEdits({ baseContent, edits, scope, engine })`: Applies deterministic edits via `@texly/llm`'s `applyEdits` (enforcing `scopeRange` for `selection` scopes) and runs `@texly/latex`'s V1–V13 `validateProposal` with `scope` and `selectionRange`.

## 2. LaTeX Safety Validators (V1–V13)

Key Phase 16 hardening in `@texly/latex`:

- **V9 (`V9_SCOPE_BOUNDARY`)**: Enforced for `selection` scopes using `offsetsToSelectionRange` so edits modifying lines outside the user's selected region are flagged as errors.
- **V11 (`V11_DANGEROUS_PRIMITIVES`)**: Blocks newly introduced `\write18`, `\immediate\write`, `\openin`, `\openout`, `\directlua`, `\luadirect`, `\usepackage{shellesc}`, `\catcode`, `\special{...}`, and `\input`/`\include`/`\verbatiminput`/`\lstinputlisting` targeting absolute or parent-traversal paths (`/` or `..` with `/` or `\`).

## 3. Prompt Isolation

`SYSTEM_PROMPTS.v1` in `packages/llm/src/prompts/system-prompts.ts` enforces strict untrusted-data boundaries around `<document>`, `<preamble>`, `<outline>`, `<bibliography>`, `<history>`, and `<attachments>`.
