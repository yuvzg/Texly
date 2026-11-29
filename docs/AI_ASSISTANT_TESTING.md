# Phase 17 AI Assistant Testing

## 1. Component Tests
- `apps/web/src/__tests__/components/ai-panel.test.tsx` (5 tests): collapsed/expanded rendering, model dropdown, prompt submission, `Mod-J` shortcut.
- `apps/web/src/__tests__/components/ai-diff-review.test.tsx` (4 tests): side-by-side/unified toggle, accept/reject callbacks, empty diff state, stale revision warning + disabled Accept, backend validation error blocking Accept.

## 2. Integration & Accessibility Tests
- `apps/web/src/__tests__/integration/ai-assistant.integration.test.tsx` (3 tests): end-to-end `AiPanel` + `useAIAssistant` + `AiDiffReview` workflow (request -> Socket.IO `ai.proposal.updated` -> diff review -> atomic accept -> `onReloadDocument`), `429` error preserving prompt, `409` conflict warning + rejection without document mutation.
- `apps/web/src/__tests__/integration/workspace-integration.test.tsx` (4 tests): workspace integration including AI panel.
- `apps/web/src/__tests__/accessibility/workspace-a11y.test.tsx` (5 tests): WCAG 2.2 AA axe scans for `AiPanel` (collapsed and expanded).

## 3. End-to-End Playwright Spec
- `apps/web/e2e/ai-assistant.spec.ts`: Deterministic route-intercepted E2E workflow covering request submission, diff review, rejection (document/revision unchanged), second proposal acceptance (revision increment + updated content), and `409` stale conflict handling.
