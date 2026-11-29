# Texly Proposal Review Experience

## 1. CodeMirror 6 Diff Review (`AiDiffReview`)

`apps/web/src/components/editor/ai-diff-review.tsx` implements proposal review using `@codemirror/merge` (`MergeView` for side-by-side diff, `unifiedMergeView` for unified diff) with `@codemirror/view` (`EditorView.editable.of(false)`) and LaTeX `stex` syntax highlighting.

## 2. Safety & Correctness Guarantees

1. **Immutable Base Snapshot**: Compares the authoritative backend snapshot at `proposal.baseRevision` against `proposal.proposedContent`, never against an arbitrary dirty editor buffer.
2. **No Client-Side Edit Engine**: The frontend renders backend-provided `proposedContent` and `diffStats`; it never runs its own edit engine.
3. **Explicit Accept / Reject**:
   - **Accept**: Calls `POST /api/v1/ai/proposals/:proposalId/accept` with `{ expectedBaseRevision: proposal.baseRevision }`, waits for backend confirmation, then refreshes the document via `reloadDocument()`.
   - **Reject**: Calls `POST /api/v1/ai/proposals/:proposalId/reject`, leaving the authoritative document unchanged.
4. **Conflict Handling**: If `proposal.baseRevision !== currentDocumentRevision` or the backend returns `409`, Accept is disabled, a stale-proposal warning is displayed with a **Refresh Document** action, and no silent rebase is attempted.
5. **Validation Enforcement**: Proposals with `error`-severity issues in `proposal.validation` disable the **Accept Changes** button.
