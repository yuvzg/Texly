'use client';

import React, { useState, useRef, useCallback } from 'react';
import {
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  FileText,
  Play,
  Loader2,
  ArrowLeft,
  PanelRightClose,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWorkspaceLayout } from '@/components/layout/workspace-layout';
import {
  PdfViewer,
  type PdfSyncTexHighlight,
  type PdfViewerControlHandle,
} from '@/components/pdf/pdf-viewer';
import type { CompilationDTO } from '@texly/shared';
import { cn } from '@/lib/utils';

export interface PdfPreviewPanelProps {
  pdfUrl: string | null;
  compilation: CompilationDTO | null;
  lastSuccessCompilation?: CompilationDTO | null | undefined;
  isCompiling: boolean;
  projectName?: string | undefined;
  highlightTarget?: PdfSyncTexHighlight | null | undefined;
  isViewingHistorical?: boolean | undefined;
  onReturnToLatest?: (() => void) | undefined;
  onGoToPdf?: (() => void) | undefined;
  onInverseSyncTex?: ((page: number, xPt: number, yPt: number) => void) | undefined;
  onCompile?: (() => void) | undefined;
  onViewLog?: (() => void) | undefined;
  onToggleCollapse?: (() => void) | undefined;
  className?: string | undefined;
}

export function PdfPreviewPanel({
  pdfUrl,
  compilation,
  lastSuccessCompilation = null,
  isCompiling,
  projectName = 'document',
  highlightTarget = null,
  isViewingHistorical = false,
  onReturnToLatest,
  onGoToPdf,
  onInverseSyncTex,
  onCompile,
  onViewLog,
  onToggleCollapse,
  className = '',
}: PdfPreviewPanelProps) {
  const layoutCtx = useWorkspaceLayout();
  const handleToggleCollapse = onToggleCollapse ?? layoutCtx?.togglePdf;
  const [zoomLevel, setZoomLevel] = useState(100);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const viewerControlRef = useRef<PdfViewerControlHandle | null>(null);

  const handleViewportChange = useCallback(
    (state: { currentPage: number; numPages: number; scale: number }) => {
      setCurrentPage(state.currentPage);
      setTotalPages(Math.max(1, state.numPages));
      setZoomLevel(Math.round(state.scale * 100));
    },
    [],
  );

  const handleZoomIn = () => {
    if (viewerControlRef.current) {
      viewerControlRef.current.zoomIn();
    } else {
      setZoomLevel((prev) => Math.min(prev + 15, 400));
    }
  };
  const handleZoomOut = () => {
    if (viewerControlRef.current) {
      viewerControlRef.current.zoomOut();
    } else {
      setZoomLevel((prev) => Math.max(prev - 15, 50));
    }
  };

  return (
    <div
      className={cn(
        'flex flex-col h-full bg-[#050505] border-l border-[#27272A]/40 overflow-hidden relative select-none',
        className,
      )}
      data-testid="pdf-preview-panel"
      aria-label="PDF Preview"
    >
      {/* Historical compilation banner */}
      {isViewingHistorical && onReturnToLatest && (
        <div
          className="px-3 py-1.5 bg-amber-950/50 border-b border-amber-700/40 text-amber-200 text-[11px] flex items-center justify-between shrink-0"
          data-testid="pdf-historical-banner"
        >
          <span>
            Viewing historical compilation
            {compilation?.queuedAt
              ? ` (${new Date(compilation.queuedAt).toLocaleTimeString()})`
              : ''}
          </span>
          <button
            type="button"
            onClick={onReturnToLatest}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-900/60 hover:bg-amber-800/80 text-amber-100 font-medium transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3 w-3" /> Return to latest
          </button>
        </div>
      )}

      {/* 2. Main PDF Viewport */}
      <div className="flex-1 overflow-hidden relative bg-[var(--bg-secondary)] flex flex-col items-center justify-center">
        {pdfUrl ? (
          <PdfViewer
            pdfUrl={pdfUrl}
            compilation={compilation ?? lastSuccessCompilation}
            isCompiling={isCompiling}
            projectName={projectName}
            highlightTarget={highlightTarget}
            onInverseSyncTex={onInverseSyncTex}
            onViewportChange={handleViewportChange}
            controlRef={viewerControlRef}
            onCompile={onCompile}
            onViewLog={onViewLog}
            onCollapsePanel={handleToggleCollapse}
            className="w-full h-full"
          />
        ) : (
          /* Deliberate Empty State */
          <>
            {handleToggleCollapse && (
              <Button
                size="sm"
                variant="ghost"
                onClick={handleToggleCollapse}
                title="Collapse Preview Panel (Mod-Alt-P)"
                aria-label="Collapse right panel"
                data-testid="pdf-collapse-button"
                className="absolute right-2 top-2 z-30 h-7 w-7 p-0 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] focus-visible:outline-none"
              >
                <PanelRightClose className="h-4 w-4" />
              </Button>
            )}
            <div
              className="flex flex-col items-center justify-center p-8 text-center max-w-sm select-none"
              data-testid="pdf-empty-state-card"
            >
              <div className="h-16 w-16 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-default)] flex items-center justify-center mb-4">
                {isCompiling ? (
                  <Loader2 className="h-8 w-8 text-[var(--accent-blue-hover)] animate-spin" />
                ) : (
                  <FileText className="h-8 w-8 text-[var(--text-secondary)]" />
                )}
              </div>

              <h3 className="text-base font-semibold text-[var(--text-primary)] mb-1">
                {isCompiling ? 'Compiling Document...' : 'No PDF Compiled Yet'}
              </h3>

              <p className="text-xs text-[var(--text-secondary)] mb-6 leading-relaxed">
                {isCompiling
                  ? 'Building your document with LaTeX engine. The preview will render automatically.'
                  : 'Press Compile to preview your document and view generated output.'}
              </p>

              <Button
                onClick={onCompile}
                disabled={isCompiling}
                className="bg-[var(--accent-blue)] text-white hover:bg-[var(--accent-blue-hover)] font-medium flex items-center gap-2 cursor-pointer"
                data-testid="pdf-empty-compile-button"
              >
                {isCompiling ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Compiling...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" /> Compile Document
                  </>
                )}
              </Button>
            </div>
          </>
        )}

        {/* 3. Floating Pill Toolbar (Docked Bottom-Center) */}
        {pdfUrl && (
          <div
            className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--bg-elevated)]/95 backdrop-blur-md border border-[var(--border-default)] shadow-2xl text-xs text-[var(--text-primary)]"
            data-testid="pdf-floating-pill"
          >
            {/* Zoom Controls */}
            <div className="flex items-center gap-1 border-r border-[#27272A]/60 pr-2">
              <button
                type="button"
                onClick={handleZoomOut}
                className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-[#172554]/50 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                title="Zoom Out"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono text-[11px] min-w-[36px] text-center">{zoomLevel}%</span>
              <button
                type="button"
                onClick={handleZoomIn}
                className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-[#172554]/50 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                title="Zoom In"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Page Navigation */}
            <div className="flex items-center gap-1 border-r border-[#27272A]/60 pr-2">
              <button
                type="button"
                onClick={() => {
                  const next = Math.max(currentPage - 1, 1);
                  if (viewerControlRef.current) {
                    viewerControlRef.current.goToPage(next);
                  } else {
                    setCurrentPage(next);
                  }
                }}
                disabled={currentPage <= 1}
                className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-[#172554]/50 text-zinc-400 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                title="Previous Page"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono text-[11px] px-1 text-zinc-300">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = Math.min(currentPage + 1, totalPages);
                  if (viewerControlRef.current) {
                    viewerControlRef.current.goToPage(next);
                  } else {
                    setCurrentPage(next);
                  }
                }}
                disabled={currentPage >= totalPages}
                className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-[#172554]/50 text-zinc-400 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                title="Next Page"
                aria-label="Next page"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Go to PDF (SyncTeX forward jump) */}
            <button
              type="button"
              onClick={onGoToPdf}
              disabled={!onGoToPdf}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-[#172554]/50 text-[#60A5FA] font-medium transition-colors cursor-pointer disabled:opacity-40 text-[11px]"
              title="Go to PDF (SyncTeX forward sync)"
              aria-label="Go to PDF"
              data-testid="go-to-pdf-button"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Go to PDF</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
