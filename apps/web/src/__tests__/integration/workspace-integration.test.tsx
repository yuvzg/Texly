import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WorkspaceSidebar } from '@/components/sidebar/workspace-sidebar';
import { AiPanel } from '@/components/editor/ai-panel';
import { ProjectSelectorModal } from '@/components/sidebar/project-selector-modal';
import { useAuthStore } from '@/stores/auth.store';
import { useEditorStore } from '@/stores/editor.store';
import type { ProjectDTO } from '@texly/shared';

interface SelectedFileStub {
  id: string;
  documentId?: string | undefined;
  path: string;
  name: string;
}

// Mock FileExplorer to isolate sidebar integration
vi.mock('@/components/editor/file-explorer/file-explorer', () => ({
  FileExplorer: ({
    projectId,
    onFileSelect,
  }: {
    projectId: string;
    onFileSelect?: (file: SelectedFileStub) => void;
  }) => (
    <div data-testid="mocked-file-explorer">
      <span>File Explorer for {projectId}</span>
      <button
        type="button"
        onClick={() =>
          onFileSelect?.({
            id: 'file-2',
            name: 'chapter1.tex',
            path: 'sections/chapter1.tex',
            documentId: 'doc-2',
          })
        }
        data-testid="mock-select-file"
      >
        Open Chapter 1
      </button>
    </div>
  ),
}));

describe('Workspace Integration Tests', () => {
  let queryClient: QueryClient;

  const mockProjects: ProjectDTO[] = [
    {
      id: 'proj-1',
      name: 'Quantum Optics',
      engine: 'PDFLATEX',
      bibTool: 'AUTO',
      workspaceId: 'ws-1',
      autoCompile: false,
      storageBytes: 1024,
      createdAt: '2026-11-20T10:00:00Z',
      updatedAt: '2026-11-20T11:00:00Z',
    },
    {
      id: 'proj-2',
      name: 'Statistical Mechanics',
      engine: 'XELATEX',
      bibTool: 'BIBTEX',
      workspaceId: 'ws-1',
      autoCompile: true,
      storageBytes: 2048,
      createdAt: '2026-11-19T10:00:00Z',
      updatedAt: '2026-11-20T09:00:00Z',
    },
  ];

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    useEditorStore.getState().reset();

    useAuthStore.getState().setSession({
      user: {
        id: 'user-1',
        email: 'alice@texly.app',
        name: 'Alice Johnson',
        emailVerified: true,
      },
      workspaces: [
        {
          id: 'ws-1',
          name: 'Research Lab',
          slug: 'research-lab',
          role: 'OWNER',
          isPersonal: false,
        },
      ],
      settings: {
        userId: 'user-1',
        theme: 'dark',
        editorFontSize: 14,
        keymap: 'default',
        defaultModelId: 'claude-3-5-sonnet',
        autoCompile: true,
        layout: {},
        updatedAt: new Date().toISOString(),
      },
      plan: 'PRO',
    });
  });

  it('allows opening project selector modal and switching projects', () => {
    const onSelectProject = vi.fn((_newId: string) => {
      // Simulate project switch tab reset
      useEditorStore.getState().reset();
    });

    // Populate tabs in editor store before switch
    useEditorStore.getState().openTab({
      fileId: 'old-file-1',
      documentId: 'old-doc-1',
      path: 'main.tex',
      name: 'main.tex',
    });
    expect(useEditorStore.getState().tabs).toHaveLength(1);

    render(
      <QueryClientProvider client={queryClient}>
        <ProjectSelectorModal
          isOpen={true}
          onClose={vi.fn()}
          projects={mockProjects}
          currentProjectId="proj-1"
          onSelectProject={onSelectProject}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('project-selector-modal')).toBeInTheDocument();
    expect(screen.getByText('Quantum Optics')).toBeInTheDocument();
    expect(screen.getByText('Statistical Mechanics')).toBeInTheDocument();

    // Select second project
    const proj2Button = screen.getByTestId('project-item-proj-2');
    fireEvent.click(proj2Button);

    expect(onSelectProject).toHaveBeenCalledWith('proj-2');
    // Ensure tabs are reset to prevent displaying stale content from the previous project
    expect(useEditorStore.getState().tabs).toHaveLength(0);
  });

  it('filters projects dynamically in project selector modal', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ProjectSelectorModal
          isOpen={true}
          onClose={vi.fn()}
          projects={mockProjects}
          currentProjectId="proj-1"
          onSelectProject={vi.fn()}
        />
      </QueryClientProvider>,
    );

    const searchInput = screen.getByTestId('project-search-input');
    fireEvent.change(searchInput, { target: { value: 'Statistical' } });

    expect(screen.queryByText('Quantum Optics')).not.toBeInTheDocument();
    expect(screen.getByText('Statistical Mechanics')).toBeInTheDocument();
  });

  it('connects file selection to opening document tabs', () => {
    const handleFileSelect = (file: SelectedFileStub) => {
      if (!file.documentId) return;
      useEditorStore.getState().openTab({
        fileId: file.id,
        documentId: file.documentId,
        path: file.path,
        name: file.name,
      });
    };

    render(
      <QueryClientProvider client={queryClient}>
        <WorkspaceSidebar
          projectId="proj-1"
          projectName="Quantum Optics"
          onFileSelect={handleFileSelect}
        />
      </QueryClientProvider>,
    );

    const openFileBtn = screen.getByTestId('mock-select-file');
    fireEvent.click(openFileBtn);

    const tabs = useEditorStore.getState().tabs;
    expect(tabs).toHaveLength(1);
    expect(tabs[0]?.path).toBe('sections/chapter1.tex');
    expect(useEditorStore.getState().activeFileId).toBe('file-2');
  });

  it('displays document context in AI panel without simulating fake LLM responses', () => {
    render(
      <AiPanel
        isExpanded={true}
        onToggleExpand={vi.fn()}
        activeDocumentPath="sections/chapter1.tex"
        activeDocumentRevision={3}
      />,
    );

    // Context button inspect
    const contextBtn = screen.getByTestId('ai-add-context-button');
    fireEvent.click(contextBtn);

    expect(screen.getByTestId('ai-context-popover')).toBeInTheDocument();
    expect(screen.getByText('sections/chapter1.tex')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();

    // Submit user prompt
    const input = screen.getByTestId('ai-prompt-input');
    fireEvent.change(input, { target: { value: 'Can you check my equation alignment?' } });

    const sendBtn = screen.getByTestId('ai-send-button');
    fireEvent.click(sendBtn);

    // Verify user message is rendered and honest status note is shown
    expect(screen.getByTestId('ai-message-user')).toHaveTextContent(
      'Can you check my equation alignment?',
    );
    expect(screen.getByTestId('ai-message-assistant')).toHaveTextContent(
      'AI edit-generation and user-controlled proposal review workflows will be available in the upcoming AI integration phase. No autonomous changes were made to your document.',
    );
  });
});
