'use client';

import React, { useMemo, useState } from 'react';
import {
  ListTree,
  ChevronRight,
  ChevronDown,
  Hash,
  Heading1,
  Heading2,
  Heading3,
} from 'lucide-react';
import { parseLatexOutline } from '@/lib/latex-outline';
import { useDocumentOutline } from '@/features/editor/outline/use-document-outline';
import { cn } from '@/lib/utils';

export interface DocumentOutlineProps {
  content?: string | undefined;
  onSelectSection?: ((line: number) => void) | undefined;
  activeLine?: number | undefined;
  className?: string | undefined;
  defaultExpanded?: boolean | undefined;
}

export function DocumentOutline({
  content = '',
  onSelectSection,
  activeLine,
  className = '',
  defaultExpanded = true,
}: DocumentOutlineProps) {
  const [isSectionOpen, setIsSectionOpen] = useState(defaultExpanded);

  const items = useDocumentOutline(content, { debounceMs: 150 });

  const renderIcon = (level: number) => {
    switch (level) {
      case 0:
        return <Heading1 className="h-3.5 w-3.5 text-[var(--text-primary)] shrink-0" />;
      case 1:
        return <Heading2 className="h-3 w-3 text-[var(--text-secondary)] shrink-0" />;
      case 2:
        return <Heading3 className="h-3 w-3 text-[var(--text-muted)] shrink-0" />;
      default:
        return <Hash className="h-2.5 w-2.5 text-[var(--text-muted)] shrink-0" />;
    }
  };

  return (
    <div
      className={cn(
        'flex flex-col border-t border-[var(--border-subtle)] text-xs select-none',
        className,
      )}
      data-testid="document-outline"
    >
      {/* Header with expand/collapse */}
      <button
        type="button"
        onClick={() => setIsSectionOpen((prev) => !prev)}
        className="flex items-center justify-between px-3 py-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors duration-150 w-full text-left cursor-pointer"
        aria-expanded={isSectionOpen}
      >
        <div className="flex items-center gap-1.5 font-medium tracking-wider text-[11px] uppercase">
          {isSectionOpen ? (
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          )}
          <ListTree className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
          <span>Document Outline</span>
        </div>
        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] font-mono">
          {items.length}
        </span>
      </button>

      {/* Outline Items List */}
      {isSectionOpen && (
        <div className="flex-1 overflow-y-auto px-1 py-1 space-y-0.5 max-h-56 scrollbar-thin">
          {items.length === 0 ? (
            <div className="px-3 py-4 text-center text-zinc-500 text-[11px] italic">
              No sections found in active document
            </div>
          ) : (
            items.map((item) => {
              const isActive = activeLine === item.line;
              const indentPadding =
                item.level === 0
                  ? 'pl-2'
                  : item.level === 1
                    ? 'pl-4'
                    : item.level === 2
                      ? 'pl-6'
                      : 'pl-8';

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection?.(item.line)}
                  title={`${item.command}: ${item.title} (line ${item.line})`}
                  className={cn(
                    'w-full flex items-center justify-between py-1 pr-2 rounded text-left transition-colors group cursor-pointer',
                    indentPadding,
                    isActive
                      ? 'bg-[#2563EB]/15 text-[#60A5FA] font-medium'
                      : 'text-zinc-300 hover:bg-[#172554]/30 hover:text-white',
                  )}
                  data-testid={`outline-item-${item.line}`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    {renderIcon(item.level)}
                    <span className="truncate text-[11px]">{item.title}</span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500 group-hover:text-zinc-400 shrink-0 ml-1">
                    L{item.line}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
