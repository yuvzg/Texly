import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PdfPreviewPanel } from '@/components/pdf/pdf-preview-panel';
import type { CompilationDTO } from '@texly/shared';

vi.mock('@/components/pdf/pdf-viewer', () => ({
  PdfViewer: ({ pdfUrl, onCollapsePanel }: { pdfUrl: string; onCollapsePanel?: () => void }) => (
    <div data-testid="mocked-pdf-viewer">
      PDF Viewer for {pdfUrl}
      {onCollapsePanel && (
        <button type="button" onClick={onCollapsePanel} data-testid="mocked-viewer-collapse-button">
          Collapse
        </button>
      )}
    </div>
  ),
}));

describe('PdfPreviewPanel Component', () => {
  const dummyCompilation: CompilationDTO = {
    id: 'comp-1',
    projectId: 'p-1',
    status: 'SUCCEEDED',
    trigger: 'MANUAL',
    engine: 'PDFLATEX',
    bibTool: 'AUTO',
    mainFilePath: 'main.tex',
    queuedAt: '2026-11-20T10:00:00.000Z',
    startedAt: '2026-11-20T10:00:00.000Z',
    finishedAt: '2026-11-20T10:00:01.000Z',
    durationMs: 1000,
    errorCount: 0,
    warningCount: 0,
    pageCount: 3,
    hasPdf: true,
    cacheHit: false,
  };

  it('renders pdf preview panel without duplicate top header', () => {
    render(
      <PdfPreviewPanel
        pdfUrl="https://example.com/doc.pdf"
        compilation={dummyCompilation}
        isCompiling={false}
        projectName="Research Article"
      />,
    );

    expect(screen.getByTestId('pdf-preview-panel')).toBeInTheDocument();
    expect(screen.queryByTestId('pdf-preview-header')).not.toBeInTheDocument();
    expect(screen.getByTestId('mocked-pdf-viewer')).toBeInTheDocument();
  });

  it('renders deliberate empty state when pdfUrl is null', () => {
    const onCompile = vi.fn();
    render(
      <PdfPreviewPanel
        pdfUrl={null}
        compilation={null}
        isCompiling={false}
        onCompile={onCompile}
      />,
    );

    expect(screen.getByTestId('pdf-empty-state-card')).toBeInTheDocument();
    expect(screen.getByText('No PDF Compiled Yet')).toBeInTheDocument();
    expect(
      screen.getByText('Press Compile to preview your document and view generated output.'),
    ).toBeInTheDocument();

    const compileBtn = screen.getByTestId('pdf-empty-compile-button');
    fireEvent.click(compileBtn);
    expect(onCompile).toHaveBeenCalledTimes(1);
  });

  it('renders floating pill toolbar when pdfUrl is available', () => {
    render(
      <PdfPreviewPanel
        pdfUrl="https://example.com/doc.pdf"
        compilation={dummyCompilation}
        isCompiling={false}
      />,
    );

    expect(screen.getByTestId('mocked-pdf-viewer')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-floating-pill')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('Go to PDF')).toBeInTheDocument();
  });

  it('invokes onGoToPdf and renders historical compilation banner with return action', () => {
    const onGoToPdf = vi.fn();
    const onReturnToLatest = vi.fn();

    render(
      <PdfPreviewPanel
        pdfUrl="https://example.com/doc.pdf"
        compilation={dummyCompilation}
        isCompiling={false}
        isViewingHistorical={true}
        onGoToPdf={onGoToPdf}
        onReturnToLatest={onReturnToLatest}
      />,
    );

    fireEvent.click(screen.getByTestId('go-to-pdf-button'));
    expect(onGoToPdf).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId('pdf-historical-banner')).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Return to latest/i));
    expect(onReturnToLatest).toHaveBeenCalledTimes(1);
  });

  it('renders right panel collapse button in empty state and forwards onCollapsePanel to PdfViewer', () => {
    const onToggleCollapse = vi.fn();

    const { rerender } = render(
      <PdfPreviewPanel
        pdfUrl={null}
        compilation={null}
        isCompiling={false}
        onToggleCollapse={onToggleCollapse}
      />,
    );

    const collapseBtn = screen.getByTestId('pdf-collapse-button');
    expect(collapseBtn).toBeInTheDocument();
    fireEvent.click(collapseBtn);
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);

    rerender(
      <PdfPreviewPanel
        pdfUrl="https://example.com/doc.pdf"
        compilation={dummyCompilation}
        isCompiling={false}
        onToggleCollapse={onToggleCollapse}
      />,
    );

    const viewerCollapseBtn = screen.getByTestId('mocked-viewer-collapse-button');
    fireEvent.click(viewerCollapseBtn);
    expect(onToggleCollapse).toHaveBeenCalledTimes(2);
  });
});
