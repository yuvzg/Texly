import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PdfPreviewPanel } from '@/components/pdf/pdf-preview-panel';
import type { CompilationDTO } from '@texly/shared';

vi.mock('@/components/pdf/pdf-viewer', () => ({
  PdfViewer: ({ pdfUrl }: { pdfUrl: string }) => (
    <div data-testid="mocked-pdf-viewer">PDF Viewer for {pdfUrl}</div>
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

  it('renders header, compile status, fullscreen, and download buttons', () => {
    render(
      <PdfPreviewPanel
        pdfUrl="https://example.com/doc.pdf"
        compilation={dummyCompilation}
        isCompiling={false}
        projectName="Research Article"
      />,
    );

    expect(screen.getByTestId('pdf-preview-panel')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-preview-header')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-fullscreen-button')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-download-button')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-more-menu-button')).toBeInTheDocument();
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

  it('handles more menu actions', () => {
    const onCompile = vi.fn();
    render(
      <PdfPreviewPanel
        pdfUrl="https://example.com/doc.pdf"
        compilation={dummyCompilation}
        isCompiling={false}
        onCompile={onCompile}
      />,
    );

    const moreBtn = screen.getByTestId('pdf-more-menu-button');
    fireEvent.click(moreBtn);

    expect(screen.getByTestId('pdf-more-dropdown')).toBeInTheDocument();
    expect(screen.getByText('Recompile Document')).toBeInTheDocument();
    expect(screen.getByText('Reset Zoom (100%)')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Recompile Document'));
    expect(onCompile).toHaveBeenCalledTimes(1);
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
});