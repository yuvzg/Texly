import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AIProposalUpdatedEvent, DocumentDTO, ProposalDTO } from '@texly/shared';
import { AiPanel } from '@/components/editor/ai-panel';
import { ApiClientError } from '@/lib/api-client';
import * as aiLib from '@/lib/ai';
import * as filesLib from '@/lib/files';

let proposalUpdateHandler: ((event: AIProposalUpdatedEvent) => void) | null = null;

vi.mock('@/lib/socket-client', () => ({
  socketClient: {
    onAIProposalUpdated: vi.fn((handler: (event: AIProposalUpdatedEvent) => void) => {
      proposalUpdateHandler = handler;
      return () => {
        proposalUpdateHandler = null;
      };
    }),
    subscribeStatus: vi.fn(() => () => {}),
  },
}));

vi.mock('@/lib/ai', () => ({
  fetchAvailableAIModels: vi.fn(),
  listDocumentProposals: vi.fn(),
  createDocumentProposal: vi.fn(),
  getAIProposal: vi.fn(),
  acceptAIProposal: vi.fn(),
  rejectAIProposal: vi.fn(),
  cancelAIProposal: vi.fn(),
}));

vi.mock('@/lib/files', () => ({
  fetchFiles: vi.fn().mockResolvedValue({ files: [], mainFileId: null }),
  uploadProjectFile: vi.fn(),
}));

const projectId = '01931a00-0000-7000-8000-000000000001';
const documentId = '01931a00-0000-7000-8000-000000000002';

const baseDocument: DocumentDTO = {
  id: documentId,
  projectId,
  fileId: '01931a00-0000-7000-8000-000000000003',
  path: 'main.tex',
  content: '\\documentclass{article}\n\\begin{document}\nHello.\n\\end{document}',
  contentHash: 'a'.repeat(64),
  sizeBytes: 64,
  revision: 1,
  updatedAt: new Date().toISOString(),
};

const queuedProposal: ProposalDTO = {
  id: '01931a00-0000-7000-8000-000000000090',
  conversationId: '01931a00-0000-7000-8000-000000000011',
  documentId,
  status: 'QUEUED',
  baseRevision: 1,
  baseContentHash: 'a'.repeat(64),
  model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
  provider: 'openrouter',
  summary: 'Generating...',
  diffStats: { added: 0, removed: 0, hunks: 0 },
  validation: [],
  createdAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 3600_000).toISOString(),
};

const pendingProposal: ProposalDTO = {
  ...queuedProposal,
  status: 'PENDING',
  summary: 'Added abstract section.',
  diffStats: { added: 1, removed: 0, hunks: 1 },
  proposedContent:
    '\\documentclass{article}\n\\begin{document}\n\\begin{abstract}Hi\\end{abstract}\nHello.\n\\end{document}',
};

describe('Phase 17: AiPanel + useAIAssistant Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    proposalUpdateHandler = null;
    vi.mocked(aiLib.fetchAvailableAIModels).mockResolvedValue([
      {
        providerId: 'openrouter',
        modelId: 'nvidia/nemotron-3-ultra-550b-a55b:free',
        spec: 'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free',
        displayName: 'Nemotron 3 Ultra (OpenRouter)',
        contextWindow: 131_072,
        maxOutputTokens: 8192,
        supportsStructuredOutput: false,
        supportsJsonMode: true,
        available: true,
      },
    ]);
    vi.mocked(aiLib.listDocumentProposals).mockResolvedValue([]);
  });

  it('submits request, receives socket update, reviews diff, and accepts atomically', async () => {
    const onReloadDocument = vi.fn().mockResolvedValue(undefined);
    vi.mocked(aiLib.createDocumentProposal).mockResolvedValue({
      message: {
        id: '01931a00-0000-7000-8000-000000000050',
        conversationId: queuedProposal.conversationId,
        role: 'user',
        content: 'Add an abstract',
        createdAt: new Date().toISOString(),
      },
      proposal: queuedProposal,
    });
    vi.mocked(aiLib.listDocumentProposals).mockResolvedValue([pendingProposal]);
    vi.mocked(aiLib.getAIProposal).mockResolvedValue(pendingProposal);
    vi.mocked(aiLib.acceptAIProposal).mockResolvedValue({
      documentId,
      revision: 2,
      contentHash: 'b'.repeat(64),
      proposalId: pendingProposal.id,
      status: 'ACCEPTED',
    });

    render(
      <AiPanel
        isExpanded={true}
        onToggleExpand={vi.fn()}
        projectId={projectId}
        document={baseDocument}
        saveStatus="CLEAN"
        onReloadDocument={onReloadDocument}
      />,
    );

    const input = screen.getByTestId('ai-prompt-input');
    fireEvent.change(input, { target: { value: 'Add an abstract' } });
    fireEvent.click(screen.getByTestId('ai-send-button'));

    await waitFor(() => {
      expect(screen.getByTestId('ai-active-proposal-card')).toBeInTheDocument();
    });

    // Simulate Socket.IO notification
    act(() => {
      proposalUpdateHandler?.({
        projectId,
        documentId,
        proposalId: pendingProposal.id,
        status: 'PENDING',
        timestamp: new Date().toISOString(),
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('ai-review-diff-button')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('ai-review-diff-button'));
    expect(screen.getByTestId('ai-diff-review-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('ai-accept-proposal-button'));
    await waitFor(() => {
      expect(aiLib.acceptAIProposal).toHaveBeenCalledWith(pendingProposal.id, 1);
      expect(onReloadDocument).toHaveBeenCalled();
    });
  });

  it('preserves user prompt on 429 rate-limit error', async () => {
    vi.mocked(aiLib.createDocumentProposal).mockRejectedValue(
      new ApiClientError(429, 'AI_RATE_LIMITED', 'Daily AI quota exceeded.'),
    );

    render(
      <AiPanel
        isExpanded={true}
        onToggleExpand={vi.fn()}
        projectId={projectId}
        document={baseDocument}
        saveStatus="CLEAN"
      />,
    );

    const input = screen.getByTestId('ai-prompt-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Fix my table' } });
    fireEvent.click(screen.getByTestId('ai-send-button'));

    await waitFor(() => {
      expect(screen.getByTestId('ai-error-banner')).toHaveTextContent('Daily AI quota exceeded.');
    });
    expect(input.value).toBe('Fix my table');
  });

  it('rejects proposal without modifying document and handles 409 conflict on accept', async () => {
    const onReloadDocument = vi.fn().mockResolvedValue(undefined);
    vi.mocked(aiLib.listDocumentProposals).mockResolvedValue([pendingProposal]);
    vi.mocked(aiLib.getAIProposal).mockResolvedValue(pendingProposal);
    vi.mocked(aiLib.acceptAIProposal).mockRejectedValue(
      new ApiClientError(409, 'REVISION_CONFLICT', 'Document modified since proposal.'),
    );
    vi.mocked(aiLib.rejectAIProposal).mockResolvedValue({ status: 'REJECTED' });

    render(
      <AiPanel
        isExpanded={true}
        onToggleExpand={vi.fn()}
        projectId={projectId}
        document={baseDocument}
        saveStatus="CLEAN"
        onReloadDocument={onReloadDocument}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('ai-review-diff-button')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('ai-review-diff-button'));
    fireEvent.click(screen.getByTestId('ai-accept-proposal-button'));

    await waitFor(() => {
      expect(screen.getByTestId('ai-diff-stale-warning')).toHaveTextContent(
        'Document modified since proposal.',
      );
    });
    expect(onReloadDocument).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('ai-reject-proposal-button'));
    await waitFor(() => {
      expect(aiLib.rejectAIProposal).toHaveBeenCalledWith(pendingProposal.id);
    });
    expect(onReloadDocument).not.toHaveBeenCalled();
  });

  it('uploads a file into the project from AI chat and includes its fileId in the proposal request', async () => {
    const uploadedFileId = '01931a00-0000-7000-8000-000000000099';
    vi.mocked(filesLib.uploadProjectFile).mockResolvedValue({
      id: uploadedFileId,
      name: 'references.bib',
      path: 'references.bib',
      parentId: null,
      nodeType: 'FILE',
      kind: 'TEXT',
      sizeBytes: 42,
      mimeType: 'application/x-bibtex',
      updatedAt: new Date().toISOString(),
    });
    vi.mocked(aiLib.createDocumentProposal).mockResolvedValue({
      proposal: { ...pendingProposal, status: 'QUEUED' },
      message: {
        id: '01931a00-0000-7000-8000-000000000012',
        conversationId: pendingProposal.conversationId,
        role: 'user',
        content: 'Cite einstein1905 from references.bib',
        createdAt: new Date().toISOString(),
      },
    });

    render(
      <AiPanel
        isExpanded={true}
        onToggleExpand={vi.fn()}
        projectId={projectId}
        document={baseDocument}
        saveStatus="CLEAN"
      />,
    );

    fireEvent.click(screen.getByTestId('ai-add-context-button'));
    expect(screen.getByTestId('ai-upload-file-button')).toBeInTheDocument();

    const uploadInput = screen.getByTestId('ai-file-upload-input') as HTMLInputElement;
    const bibFile = new File(['@article{einstein1905, title={Relativity}}'], 'references.bib', {
      type: 'text/plain',
    });
    fireEvent.change(uploadInput, { target: { files: [bibFile] } });

    await waitFor(() => {
      expect(filesLib.uploadProjectFile).toHaveBeenCalledWith(projectId, bibFile, null);
      expect(screen.getByTestId(`ai-attachment-chip-${uploadedFileId}`)).toHaveTextContent(
        'references.bib',
      );
    });

    fireEvent.change(screen.getByTestId('ai-prompt-input'), {
      target: { value: 'Cite einstein1905 from references.bib' },
    });
    fireEvent.submit(screen.getByTestId('ai-prompt-input').closest('form')!);

    await waitFor(() => {
      expect(aiLib.createDocumentProposal).toHaveBeenCalledWith(
        projectId,
        documentId,
        expect.objectContaining({
          include: expect.objectContaining({
            attachments: [uploadedFileId],
          }),
        }),
      );
    });
  });
});
