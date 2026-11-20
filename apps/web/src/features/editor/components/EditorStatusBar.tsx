'use client';

import React from 'react';
import { Code2 } from 'lucide-react';
import { SaveStatusIndicator, type SaveStatus } from '@/components/editor/save-status-indicator';
import type { DocumentStats } from '../services/editor-service';
import { cn } from '@/lib/utils';

export interface EditorStatusBarProps {
  path?: string | undefined;
  revision?: number | undefined;
  cursorPos?: { line: number; ch: number } | undefined;
  stats?: DocumentStats | undefined;
  status?: SaveStatus | undefined;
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
        'h-9 border-b border-[#003D30]/40 px-3 sm:px-4 flex items-center justify-between text-xs text-zinc-400 bg-[#0A120E] shrink-0 select-none',
        className,
      )}
    >
      {/* Left: Document Path and Revision */}
      <div className="flex items-center gap-2 truncate">
        <Code2 className="h-3.5 w-3.5 text-[#00D69A] shrink-0" aria-hidden="true" />
        <span className="font-medium text-zinc-200 truncate" title={path}>
          {path}
        </span>
        {revision !== undefined && (
          <span className="text-[11px] text-zinc-500 font-mono shrink-0">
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

        {/* Mode Badge */}
        <span className="text-[11px] text-zinc-500 font-mono hidden sm:inline">
          LaTeX • UTF-8
        </span>
      </div>
    </div>
  );
}
