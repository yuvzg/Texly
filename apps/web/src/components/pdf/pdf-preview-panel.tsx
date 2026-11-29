'use client';

import React, { useState, useRef, useCallback } from 'react';
import {
  Maximize2,
  Minimize2,
  Download,
  MoreVertical,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  FileText,
  Play,
  Loader2,
  RotateCw,
  ArrowLeft,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CompileStatusChip } from '@/components/editor/compile-status-chip';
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
  className = '',
}: PdfPreviewPanelProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerControlRef = useRef<PdfViewerControlHandle | null>(null);

  const handleViewportChange = useCallback(
    (state: { currentPage: number; numPages: number; scale: number }) => {
      setCurrentPage(state.currentPage);
      setTotalPages(Math.max(1, state.numPages));
      setZoomLevel(Math.round(state.scale * 100));
    },
    [],
  );

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document
        .exitFullscreen()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  };

  const handleDownload = () => {
    if (!pdfUrl) return;
    const a = document.createElement('a');
    a.href = pdfUrl;
    a.download = `${projectName.toLowerCase().replace(/\s+/g, '-')}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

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
      ref={containerRef}
      className={cn(
        'flex flex-col h-full bg-[#050807] border-l border-[#003D30]/40 overflow-hidden relative select-none',
        isFullscreen && 'fixed inset-0 z-50',
        className,
      )}
      data-testid="pdf-preview-panel"
      aria-label="PDF Preview"
    >
      {/* 1. Header with compiled status indicator, fullscreen, download, more menu */}
      <div
        className="h-10 px-3 border-b border-[#003D30]/40 bg-[#0A120E] flex items-center justify-between shrink-0 text-xs"
        data-testid="pdf-preview-header"
      >
        {/* Left: Compile Status Indicator */}
        <div className="flex items-center gap-2 truncate">
          <CompileStatusChip
            currentCompilation={compilation}
            lastSuccessfulCompilation={lastSuccessCompilation}
            isCompiling={isCompiling}
            isSaving={false}
          />
        </div>

        {/* Right: Actions (Fullscreen, Download, More Menu) */}
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={toggleFullscreen}
            className="h-7 w-7 p-0 text-zinc-400 hover:text-zinc-200 hover:bg-[#003D30]/40 cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen (⛶)'}
            aria-label="Toggle fullscreen"
            data-testid="pdf-fullscreen-button"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={handleDownload}
            disabled={!pdfUrl}
            className="h-7 w-7 p-0 text-zinc-400 hover:text-zinc-200 hover:bg-[#003D30]/40 disabled:opacity-40 cursor-pointer"
            title="Download PDF (⬇)"
            aria-label="Download PDF"
            data-testid="pdf-download-button"
          >
            <Download className="h-4 w-4" />
          </Button>

          {/* More options menu (⋯) */}
          <div className="relative">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setIsMoreMenuOpen((prev) => !prev)}
              className="h-7 w-7 p-0 text-zinc-400 hover:text-zinc-200 hover:bg-[#003D30]/40 cursor-pointer"
              title="More options (⋯)"
              aria-label="More options"
              data-testid="pdf-more-menu-button"
            >
              <MoreVertical className="h-4 w-4" />
            </Button>

            {isMoreMenuOpen && (
              <div
                className="absolute right-0 top-full mt-1 w-44 bg-[#0A120E] border border-[#003D30] rounded-md shadow-2xl py-1 z-30 text-xs animate-in fade-in"
                data-testid="pdf-more-dropdown"
              >
                <button
                  type="button"
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    onCompile?.();
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 text-zinc-200 hover:bg-[#003D30]/40 hover:text-[#00D69A] text-left cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>Recompile Document</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    if (viewerControlRef.current) {
                      viewerControlRef.current.setScale(1.0);
                    } else {
                      setZoomLevel(100);
                    }
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 text-zinc-200 hover:bg-[#003D30]/40 hover:text-[#00D69A] text-left cursor-pointer"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Reset Zoom (100%)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Historical compilation banner */}
      {isViewingHistorical && onReturnToLatest && (
        <div
          className="px-3 py-1.5 bg-amber-950/50 border-b border-amber-700/40 text-amber-200 text-[11px] flex items-center justify-between shrink-0"
          data-testid="pdf-historical-banner"
        >
          <span>
            Viewing historical compilation
            {compilation?.queuedAt ? ` (${new Date(compilation.queuedAt).toLocaleTimeString()})` : ''}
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

      {/* 2. Main PDF Viewport with Light Background for pages */}
      <div className="flex-1 overflow-hidden relative bg-[#1A1F1D] flex flex-col items-center justify-center">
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
            className="w-full h-full"
          />
        ) : (
          /* Deliberate Empty State */
          <div
            className="flex flex-col items-center justify-center p-8 text-center max-w-sm select-none"
            data-testid="pdf-empty-state-card"
          >
            <div className="h-16 w-16 rounded-2xl bg-[#003D30]/40 border border-[#00D69A]/30 flex items-center justify-center mb-4 shadow-[0_0_25px_rgba(0,214,154,0.15)]">
              {isCompiling ? (
                <Loader2 className="h-8 w-8 text-[#00D69A] animate-spin" />
              ) : (
                <FileText className="h-8 w-8 text-[#00D69A]" />
              )}
            </div>

            <h3 className="text-base font-semibold text-zinc-100 mb-1">
              {isCompiling ? 'Compiling Document...' : 'No PDF Compiled Yet'}
            </h3>

            <p className="text-xs text-zinc-400 mb-6 leading-relaxed">
              {isCompiling
                ? 'Building your document with LaTeX engine. The preview will render automatically.'
                : 'Press Compile to preview your document and view generated output.'}
            </p>

            <Button
              onClick={onCompile}
              disabled={isCompiling}
              className="bg-[#00D69A] text-[#050807] hover:bg-[#00BF89] font-medium shadow-[0_0_15px_rgba(0,214,154,0.25)] flex items-center gap-2 cursor-pointer"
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
        )}

        {/* 3. Floating Pill Toolbar (Docked Bottom-Center) */}
        {pdfUrl && (
          <div
            className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0A120E]/90 backdrop-blur-md border border-[#00D69A]/25 shadow-2xl text-xs text-zinc-200"
            data-testid="pdf-floating-pill"
          >
            {/* Zoom Controls */}
            <div className="flex items-center gap-1 border-r border-[#003D30]/60 pr-2">
              <button
                type="button"
                onClick={handleZoomOut}
                className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-[#003D30]/50 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                title="Zoom Out"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono text-[11px] min-w-[36px] text-center">{zoomLevel}%</span>
              <button
                type="button"
                onClick={handleZoomIn}
                className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-[#003D30]/50 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                title="Zoom In"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Page Navigation */}
            <div className="flex items-center gap-1 border-r border-[#003D30]/60 pr-2">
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
                className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-[#003D30]/50 text-zinc-400 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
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
                className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-[#003D30]/50 text-zinc-400 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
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
              className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-[#003D30]/50 text-[#00D69A] font-medium transition-colors cursor-pointer disabled:opacity-40 text-[11px]"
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
