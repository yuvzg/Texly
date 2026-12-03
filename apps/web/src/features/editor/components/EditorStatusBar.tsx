'use client';

import React from 'react';
import { Code2 } from 'lucide-react';
import { SaveStatusIndicator, type SaveStatus } from '@/components/editor/save-status-indicator';
import type { CompilationStatus } from '@texly/shared';
import type { DocumentStats } from '../services/editor-service';
import { cn } from '@/lib/utils';

export interface EditorStatusBarProps {
  path?: string | undefined;
  revision?: number | undefined;
  cursorPos?: { line: number; ch: number } | undefined;
  stats?: DocumentStats | undefined;
  status?: SaveStatus | undefined;
  compilationStatus?: CompilationStatus | null | undefined;
  errorMessage?: string | null | undefined;
  lastSavedAt?: Date | null | undefined;
  onRetry?: (() => void) | undefined;
  onReload?: (() => void) | undefined;
  onResolveConflict?: (() => void) | undefined;
  className?: string | undefined;
  dataTestId?: string | undefined;
}

export function EditorStatusBar({
  path = 'main.tex',
  revision,
  cursorPos = { line: 1, ch: 1 },
  stats,
  status = 'idle',
  compilationStatus,
  errorMessage,
  lastSavedAt,
  onRetry,
  onReload,
  onResolveConflict,
  className,
  dataTestId = 'editor-status-bar',
}: EditorStatusBarProps) {
  const wordsText = stats ? `${stats.words} ${stats.words === 1 ? 'word' : 'words'}` : null;
  const linesText = stats ? `${stats.lines} ${stats.lines === 1 ? 'line' : 'lines'}` : null;
  const selectedText = stats && stats.selectedChars > 0 ? ` (${stats.selectedChars} selected)` : '';

  return (
    <div
      role="status"
      aria-label="Editor status and statistics"
      data-testid={dataTestId}
      className={cn(
        'h-8 border-t border-[var(--border-subtle)] px-3 sm:px-4 flex items-center justify-between text-xs text-[var(--text-secondary)] bg-[var(--bg-secondary)] shrink-0 select-none',
        className,
      )}
    >
      {/* Left: Document Path and Revision */}
      <div className="flex items-center gap-2 truncate">
        <Code2 className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
        <span className="font-medium text-[var(--text-primary)] truncate" title={path}>
          {path}
        </span>
        {revision !== undefined && (
          <span className="text-[11px] text-[var(--text-muted)] font-mono shrink-0">
            • Rev {revision}
          </span>
        )}
      </div>

      {/* Right: Cursor, Stats, Save Status & Mode */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Cursor coordinates & Selection */}
        <span
          className="text-[11px] text-zinc-400 font-mono hidden md:inline"
          data-testid="cursor-position"
        >
          Ln {cursorPos.line}, Col {cursorPos.ch}
          {selectedText}
        </span>

        {/* Document Stats: Words & Lines */}
        {stats && (
          <span
            className="text-[11px] text-zinc-500 font-mono hidden lg:inline"
            data-testid="document-stats"
          >
            {wordsText} • {linesText}
          </span>
        )}

        {/* Save Status Indicator */}
        <SaveStatusIndicator
          status={status}
          errorMessage={errorMessage ?? null}
          lastSavedAt={lastSavedAt ?? null}
          {...(onRetry ? { onRetry } : {})}
          {...(onReload ? { onReload } : {})}
          {...(onResolveConflict ? { onResolveConflict } : {})}
        />

        {/* Real Compilation Status (only shown when a compilation state exists) */}
        {compilationStatus && (
          <span
            data-testid="status-bar-compilation"
            className={cn(
              'text-[11px] font-mono hidden sm:inline-flex items-center gap-1.5',
              compilationStatus === 'SUCCEEDED'
                ? 'text-[var(--status-success)]'
                : compilationStatus === 'FAILED'
                  ? 'text-[var(--status-error)]'
                  : compilationStatus === 'QUEUED' || compilationStatus === 'RUNNING'
                    ? 'text-[var(--accent-blue-hover)]'
                    : 'text-[var(--text-muted)]',
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                compilationStatus === 'SUCCEEDED'
                  ? 'bg-[var(--status-success)]'
                  : compilationStatus === 'FAILED'
                    ? 'bg-[var(--status-error)]'
                    : compilationStatus === 'QUEUED' || compilationStatus === 'RUNNING'
                      ? 'bg-[var(--accent-blue-hover)] animate-pulse'
                      : 'bg-[var(--text-muted)]',
              )}
            />
            {compilationStatus === 'SUCCEEDED'
              ? 'Compiled'
              : compilationStatus === 'FAILED'
                ? 'Compile Failed'
                : compilationStatus === 'QUEUED' || compilationStatus === 'RUNNING'
                  ? 'Compiling...'
                  : 'Cancelled'}
          </span>
        )}

        {/* Mode Badge */}
        <span className="text-[11px] text-[var(--text-muted)] font-mono hidden sm:inline">
          LaTeX • UTF-8
        </span>
      </div>
    </div>
  );
}
