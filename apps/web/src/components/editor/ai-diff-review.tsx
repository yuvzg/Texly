'use client';

import React, { useEffect, useRef, useState } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, lineNumbers } from '@codemirror/view';
import { StreamLanguage } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { MergeView, unifiedMergeView } from '@codemirror/merge';
import {
  AlertTriangle,
  Check,
  Columns2,
  FileCode2,
  Loader2,
  RefreshCw,
  Rows2,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { ProposalDTO } from '@texly/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type DiffViewMode = 'side-by-side' | 'unified';

export interface AiDiffReviewProps {
  proposal: ProposalDTO;
  baseContent: string | null;
  documentPath: string;
  currentDocumentRevision: number;
  isResolving?: boolean | undefined;
  conflictWarning?: string | null | undefined;
  onAccept: (proposal: ProposalDTO) => void | Promise<void>;
  onReject: (proposalId: string) => void | Promise<void>;
  onClose: () => void;
  onRefreshDocument?: (() => void | Promise<void>) | undefined;
  onNavigateToLine?: ((line: number) => void) | undefined;
}

const diffDarkEmeraldTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#050505',
      color: '#E5E7EB',
      fontSize: '12px',
      fontFamily: 'var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)',
    },
    '.cm-gutters': {
      backgroundColor: '#070C0A',
      color: '#6B7280',
      borderRight: '1px solid #1E2923',
    },
    '.cm-mergeView .cm-changedLine': {
      backgroundColor: 'rgba(0, 214, 154, 0.08)',
    },
    '.cm-deletedChunk': {
      backgroundColor: 'rgba(239, 68, 68, 0.12)',
    },
    '.cm-insertedLine': {
      backgroundColor: 'rgba(0, 214, 154, 0.12)',
    },
    '.cm-changedText': {
      backgroundColor: 'rgba(0, 214, 154, 0.25)',
    },
  },
  { dark: true },
);

function findFirstChangedLine(baseText: string, proposedText: string): number {
  const aLines = baseText.split('\n');
  const bLines = proposedText.split('\n');
  const len = Math.max(aLines.length, bLines.length);
  for (let i = 0; i < len; i++) {
    if (aLines[i] !== bLines[i]) {
      return i + 1;
    }
  }
  return 1;
}

export function AiDiffReview({
  proposal,
  baseContent,
  documentPath,
  currentDocumentRevision,
  isResolving = false,
  conflictWarning,
  onAccept,
  onReject,
  onClose,
  onRefreshDocument,
  onNavigateToLine,
}: AiDiffReviewProps) {
  const [viewMode, setViewMode] = useState<DiffViewMode>('side-by-side');
  const [cmFallback, setCmFallback] = useState(false);
  const diffHostRef = useRef<HTMLDivElement>(null);

  const proposedContent = proposal.proposedContent ?? '';
  const hasBaseSnapshot = baseContent !== null;
  const effectiveBase = baseContent ?? '';
  const isEmptyDiff =
    hasBaseSnapshot &&
    effectiveBase === proposedContent &&
    proposal.diffStats.added === 0 &&
    proposal.diffStats.removed === 0;

  const isStaleRevision = proposal.baseRevision !== currentDocumentRevision;
  const validationErrors = proposal.validation.filter((v) => v.severity === 'error');
  const hasValidationErrors = validationErrors.length > 0;
  const isPending = proposal.status === 'PENDING';
  const canAccept = isPending && !isStaleRevision && !hasValidationErrors && !isResolving;

  useEffect(() => {
    const host = diffHostRef.current;
    if (!host || !hasBaseSnapshot || isEmptyDiff) return;

    host.innerHTML = '';
    setCmFallback(false);

    const sharedExtensions = [
      lineNumbers(),
      StreamLanguage.define(stex),
      EditorView.editable.of(false),
      EditorState.readOnly.of(true),
      diffDarkEmeraldTheme,
    ];

    let cleanup: (() => void) | null = null;
    try {
      if (viewMode === 'side-by-side') {
        const merge = new MergeView({
          a: { doc: effectiveBase, extensions: sharedExtensions },
          b: { doc: proposedContent, extensions: sharedExtensions },
          parent: host,
          gutter: true,
        });
        cleanup = () => {
          try {
            merge.destroy();
          } catch {
            // Ignore CodeMirror teardown errors if host already detached
          }
        };
      } else {
        const view = new EditorView({
          state: EditorState.create({
            doc: proposedContent,
            extensions: [
              ...sharedExtensions,
              unifiedMergeView({
                original: effectiveBase,
                mergeControls: false,
              }),
            ],
          }),
          parent: host,
        });
        cleanup = () => {
          try {
            view.destroy();
          } catch {
            // Ignore CodeMirror teardown errors if host already detached
          }
        };
      }
    } catch {
      setCmFallback(true);
    }

    return () => {
      cleanup?.();
    };
  }, [effectiveBase, proposedContent, viewMode, hasBaseSnapshot, isEmptyDiff]);

  useEffect(() => {
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape' && !isResolving) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose, isResolving]);

  const firstChangedLine = hasBaseSnapshot
    ? findFirstChangedLine(effectiveBase, proposedContent)
    : 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Review AI proposal for ${documentPath}`}
      data-testid="ai-diff-review-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="flex h-[85vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-emerald-900/60 bg-[#050505] text-gray-100 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-900/50 bg-[#07110D] px-4 py-3">
          <div className="flex items-center gap-3">
            <FileCode2 className="h-5 w-5 text-[#60A5FA]" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-white">
                  Proposal Review: {documentPath}
                </h2>
                <span
                  data-testid="ai-diff-status-badge"
                  className="rounded-full bg-[#172554] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#60A5FA]"
                >
                  {proposal.status}
                </span>
              </div>
              <p className="text-xs text-gray-400">
                1 file affected &middot; Base Rev {proposal.baseRevision} (Current Rev{' '}
                {currentDocumentRevision}) &middot;{' '}
                <span className="text-[#60A5FA]">+{proposal.diffStats.added}</span> /{' '}
                <span className="text-red-400">-{proposal.diffStats.removed}</span> across{' '}
                {proposal.diffStats.hunks} hunk{proposal.diffStats.hunks === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onNavigateToLine && hasBaseSnapshot && !isEmptyDiff && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onNavigateToLine(firstChangedLine)}
                className="h-7 border-emerald-900/60 bg-transparent text-xs text-gray-200 hover:bg-[#172554]/50"
              >
                Jump to Line {firstChangedLine}
              </Button>
            )}
            <div
              role="group"
              aria-label="Diff view mode"
              className="flex rounded-md border border-emerald-900/60 bg-[#050505] p-0.5"
            >
              <button
                type="button"
                data-testid="diff-mode-side-by-side"
                onClick={() => setViewMode('side-by-side')}
                className={cn(
                  'flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors',
                  viewMode === 'side-by-side'
                    ? 'bg-[#172554] text-[#60A5FA]'
                    : 'text-gray-400 hover:text-gray-200',
                )}
              >
                <Columns2 className="h-3.5 w-3.5" />
                Side-by-Side
              </button>
              <button
                type="button"
                data-testid="diff-mode-unified"
                onClick={() => setViewMode('unified')}
                className={cn(
                  'flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors',
                  viewMode === 'unified'
                    ? 'bg-[#172554] text-[#60A5FA]'
                    : 'text-gray-400 hover:text-gray-200',
                )}
              >
                <Rows2 className="h-3.5 w-3.5" />
                Unified
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close diff review"
              className="rounded p-1 text-gray-400 hover:bg-gray-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary & Warnings */}
        <div className="space-y-2 border-b border-emerald-900/40 bg-[#060B09] px-4 py-2.5 text-xs">
          <p className="text-gray-200">{proposal.summary}</p>

          {(isStaleRevision || conflictWarning) && (
            <div
              role="alert"
              data-testid="ai-diff-stale-warning"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-600/50 bg-amber-950/40 px-3 py-2 text-amber-200"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  {conflictWarning ||
                    `Stale proposal: generated against Rev ${proposal.baseRevision}, but the document is now at Rev ${currentDocumentRevision}.`}
                </span>
              </div>
              {onRefreshDocument && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void onRefreshDocument()}
                  className="h-7 border-amber-500/50 bg-transparent text-xs text-amber-100 hover:bg-amber-900/40"
                >
                  <RefreshCw className="mr-1 h-3 w-3" />
                  Refresh Document
                </Button>
              )}
            </div>
          )}

          {proposal.validation.length > 0 && (
            <div className="space-y-1">
              {proposal.validation.map((issue, idx) => (
                <div
                  key={`${issue.code}-${idx}`}
                  className={cn(
                    'flex items-center gap-2 rounded px-2.5 py-1.5',
                    issue.severity === 'error'
                      ? 'border border-red-700/50 bg-red-950/40 text-red-200'
                      : 'border border-amber-700/40 bg-amber-950/30 text-amber-200',
                  )}
                >
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    <strong className="font-mono">{issue.code}:</strong> {issue.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Diff Body */}
        <div className="flex-1 overflow-auto bg-[#050505]">
          {!hasBaseSnapshot ? (
            <div className="p-4 text-xs text-gray-300">
              <p className="mb-2 text-amber-300">
                Original snapshot for Rev {proposal.baseRevision} is not cached in this session.
                Showing proposed source from backend:
              </p>
              <pre className="overflow-x-auto rounded border border-emerald-900/40 bg-[#070C0A] p-3 font-mono text-xs text-gray-200">
                {proposedContent}
              </pre>
            </div>
          ) : isEmptyDiff ? (
            <div
              data-testid="ai-diff-empty"
              className="flex h-full items-center justify-center p-6 text-sm text-gray-400"
            >
              No source changes were produced by this proposal.
            </div>
          ) : cmFallback ? (
            <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2">
              <div>
                <div className="mb-1 text-[11px] font-semibold text-gray-400">
                  Original (Rev {proposal.baseRevision})
                </div>
                <pre className="overflow-x-auto rounded border border-red-900/40 bg-[#0A0707] p-3 font-mono text-xs text-gray-200">
                  {effectiveBase}
                </pre>
              </div>
              <div>
                <div className="mb-1 text-[11px] font-semibold text-[#60A5FA]">Proposed</div>
                <pre className="overflow-x-auto rounded border border-emerald-900/50 bg-[#070C0A] p-3 font-mono text-xs text-gray-200">
                  {proposedContent}
                </pre>
              </div>
            </div>
          ) : (
            <div ref={diffHostRef} data-testid="ai-diff-codemirror-host" className="min-h-full" />
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-900/50 bg-[#07110D] px-4 py-3">
          <p className="text-xs text-gray-400">
            Accepting applies these edits atomically to{' '}
            <strong className="text-gray-200">{documentPath}</strong> and increments its revision.
          </p>
          <div className="flex items-center gap-2">
            {isPending && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  data-testid="ai-reject-proposal-button"
                  disabled={isResolving}
                  onClick={() => void onReject(proposal.id)}
                  className="border-red-800/60 bg-transparent text-red-300 hover:bg-red-950/50 hover:text-red-200"
                >
                  <X className="mr-1.5 h-4 w-4" />
                  Reject
                </Button>
                <Button
                  type="button"
                  data-testid="ai-accept-proposal-button"
                  disabled={!canAccept}
                  onClick={() => void onAccept(proposal)}
                  className="bg-[#2563EB] font-semibold text-[#F5F5F5] hover:bg-[#00C08A] disabled:opacity-50"
                >
                  {isResolving ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="mr-1.5 h-4 w-4" />
                  )}
                  Accept Changes
                </Button>
              </>
            )}
            {!isPending && (
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="border-emerald-900/60 bg-transparent text-gray-200 hover:bg-[#172554]/40"
              >
                Close
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
