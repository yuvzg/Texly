import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { ProposalDTO } from '@texly/shared';
import { AiDiffReview } from '@/components/editor/ai-diff-review';

const baseProposal: ProposalDTO = {
  id: '01931a00-0000-7000-8000-000000000099',
  conversationId: '01931a00-0000-7000-8000-000000000010',
  documentId: '01931a00-0000-7000-8000-000000000020',
  status: 'PENDING',
  baseRevision: 3,
  baseContentHash: 'a'.repeat(64),
  model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
  provider: 'openrouter',
  summary: 'Added academic abstract section.',
  diffStats: { added: 3, removed: 0, hunks: 1 },
  validation: [],
  proposedContent:
    '\\documentclass{article}\n\\begin{document}\n\\begin{abstract}Hello\\end{abstract}\n\\end{document}',
  createdAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 3600_000).toISOString(),
};

describe('AiDiffReview Component', () => {
  it('renders diff review modal with stats, mode toggles, and accept/reject controls', () => {
    const onAccept = vi.fn();
    const onReject = vi.fn();
    const onClose = vi.fn();

    render(
      <AiDiffReview
        proposal={baseProposal}
        baseContent={'\\documentclass{article}\n\\begin{document}\n\\end{document}'}
        documentPath="main.tex"
        currentDocumentRevision={3}
        onAccept={onAccept}
        onReject={onReject}
        onClose={onClose}
      />,
    );

    expect(screen.getByTestId('ai-diff-review-modal')).toBeInTheDocument();
    expect(screen.getByText(/Proposal Review: main.tex/)).toBeInTheDocument();
    expect(screen.getByText('Added academic abstract section.')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('diff-mode-unified'));
    fireEvent.click(screen.getByTestId('diff-mode-side-by-side'));

    fireEvent.click(screen.getByTestId('ai-accept-proposal-button'));
    expect(onAccept).toHaveBeenCalledWith(baseProposal);

    fireEvent.click(screen.getByTestId('ai-reject-proposal-button'));
    expect(onReject).toHaveBeenCalledWith(baseProposal.id);
  });

  it('shows empty diff state when base and proposed content match', () => {
    render(
      <AiDiffReview
        proposal={{
          ...baseProposal,
          diffStats: { added: 0, removed: 0, hunks: 0 },
          proposedContent: 'same',
        }}
        baseContent="same"
        documentPath="main.tex"
        currentDocumentRevision={3}
        onAccept={vi.fn()}
        onReject={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByTestId('ai-diff-empty')).toBeInTheDocument();
  });

  it('disables Accept and shows stale warning when baseRevision !== currentDocumentRevision', () => {
    const onRefresh = vi.fn();

    render(
      <AiDiffReview
        proposal={baseProposal}
        baseContent="old"
        documentPath="main.tex"
        currentDocumentRevision={5}
        onAccept={vi.fn()}
        onReject={vi.fn()}
        onClose={vi.fn()}
        onRefreshDocument={onRefresh}
      />,
    );

    expect(screen.getByTestId('ai-diff-stale-warning')).toBeInTheDocument();
    expect(screen.getByTestId('ai-accept-proposal-button')).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Refresh Document/i }));
    expect(onRefresh).toHaveBeenCalled();
  });

  it('disables Accept when backend validation contains an error', () => {
    render(
      <AiDiffReview
        proposal={{
          ...baseProposal,
          validation: [
            {
              severity: 'error',
              code: 'V11_DANGEROUS_PRIMITIVES',
              message: 'Blocked \\write18',
            },
          ],
        }}
        baseContent="old"
        documentPath="main.tex"
        currentDocumentRevision={3}
        onAccept={vi.fn()}
        onReject={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/V11_DANGEROUS_PRIMITIVES/)).toBeInTheDocument();
    expect(screen.getByTestId('ai-accept-proposal-button')).toBeDisabled();
  });
});
