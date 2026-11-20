import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import axe from 'axe-core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WorkspaceSidebar } from '@/components/sidebar/workspace-sidebar';
import { AiPanel } from '@/components/editor/ai-panel';
import { PdfPreviewPanel } from '@/components/pdf/pdf-preview-panel';
import { ProjectSelectorModal } from '@/components/sidebar/project-selector-modal';
import { WorkspaceLayout } from '@/components/layout/workspace-layout';
import { useAuthStore } from '@/stores/auth.store';

vi.mock('@/components/editor/file-explorer/file-explorer', () => ({
  FileExplorer: () => <div data-testid="mocked-files">Files</div>,
}));

vi.mock('@/components/pdf/pdf-viewer', () => ({
  PdfViewer: () => <div data-testid="mocked-pdf">PDF</div>,
}));

describe('WCAG 2.2 AA Accessibility Audits', () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  beforeEach(() => {
    useAuthStore.getState().setSession({
      user: {
        id: 'u-1',
        email: 'dev@texly.app',
        name: 'Developer',
        emailVerified: true,
      },
      workspaces: [
        {
          id: 'ws-1',
          name: 'Main Workspace',
          slug: 'main',
          role: 'OWNER',
          isPersonal: true,
        },
      ],
      settings: {
        userId: 'u-1',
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

  it('WorkspaceSidebar passes axe accessibility scan', async () => {
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <WorkspaceSidebar projectId="p-1" projectName="Research Paper" />
      </QueryClientProvider>,
    );

    const results = await axe.run(container, {
      rules: {
        // Exclude color-contrast in jsdom as synthetic styles lack layout geometry
        'color-contrast': { enabled: false },
      },
    });

    const severeViolations = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severeViolations).toHaveLength(0);
  });

  it('AiPanel passes axe accessibility scan in both collapsed and expanded states', async () => {
    const { container: collapsedContainer } = render(
      <AiPanel isExpanded={false} onToggleExpand={vi.fn()} />,
    );

    let results = await axe.run(collapsedContainer, {
      rules: { 'color-contrast': { enabled: false } },
    });
    let severeViolations = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severeViolations).toHaveLength(0);

    const { container: expandedContainer } = render(
      <AiPanel isExpanded={true} onToggleExpand={vi.fn()} />,
    );

    results = await axe.run(expandedContainer, {
      rules: { 'color-contrast': { enabled: false } },
    });
    severeViolations = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severeViolations).toHaveLength(0);
  });

  it('PdfPreviewPanel passes axe accessibility scan', async () => {
    const { container } = render(
      <PdfPreviewPanel
        pdfUrl={null}
        compilation={null}
        isCompiling={false}
        projectName="Research"
      />,
    );

    const results = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });

    const severeViolations = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severeViolations).toHaveLength(0);
  });

  it('ProjectSelectorModal dialog manages focus and closes on Escape key', () => {
    const onClose = vi.fn();
    render(
      <ProjectSelectorModal
        isOpen={true}
        onClose={onClose}
        projects={[
          {
            id: 'p-1',
            name: 'Thesis',
            engine: 'PDFLATEX',
            bibTool: 'AUTO',
            workspaceId: 'ws-1',
            autoCompile: false,
            storageBytes: 2048,
            createdAt: '2026-11-20T10:00:00Z',
            updatedAt: '2026-11-20T10:00:00Z',
          },
        ]}
        currentProjectId="p-1"
        onSelectProject={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    // Press Escape
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('WorkspaceLayout provides proper semantic navigation and ARIA landmarks', () => {
    render(
      <WorkspaceLayout
        sidebarContent={<div>Sidebar</div>}
        editorContent={<div>Editor</div>}
        pdfContent={<div>PDF</div>}
      />,
    );

    const nav = screen.getByTestId('mobile-nav-bar');
    expect(nav).toHaveAttribute('aria-label', 'Mobile workspace navigation');
  });
});

