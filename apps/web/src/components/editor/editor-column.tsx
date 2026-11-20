'use client';

import React, { useRef, useState } from 'react';
import type { ImperativePanelHandle } from 'react-resizable-panels';
import { Code2, Loader2 } from 'lucide-react';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable';
import { DocumentTabs } from '@/components/editor/document-tabs';
import { DraftRecoveryBanner } from '@/components/editor/draft-recovery-banner';
import { SaveStatusIndicator } from '@/components/editor/save-status-indicator';
import {
  CodeMirrorEditor,
  type CodeMirrorEditorHandle,
} from '@/components/editor/codemirror-editor';
import { ToolsPanel, type ToolsPanelTab } from '@/components/editor/tools-panel';
import { AiPanel } from '@/components/editor/ai-panel';
import type { DocumentTab } from '@/stores/editor.store';
import type {
  ProjectDTO,
  CompilationDiagnostic,
  CompilationLogDTO,
  Engine,
  BibTool,
} from '@texly/shared';
import type { SaveStatus } from '@/hooks/use-document-autosave';
import type { DocumentDraft } from '@/lib/draft-storage';
import { cn } from '@/lib/utils';

export interface EditorColumnProps {
  projectId: string;
  activeTab?: DocumentTab | null | undefined;
  document?: {
    id: string;
    path: string;
    revision: number;
  } | null | undefined;
  content: string;
  onContentChange: (newContent: string) => void;
  status: SaveStatus;
  errorMessage?: string | null | undefined;
  lastSavedAt?: Date | null | undefined;
  isLoading?: boolean | undefined;
  unrecoveredDraft?: DocumentDraft | null | undefined;
  onRestoreDraft?: (() => void) | undefined;
  onDiscardDraft?: (() => void) | undefined;
  onFlushSave?: (() => Promise<unknown>) | undefined;
  onReloadDocument?: (() => Promise<void>) | undefined;
  onResolveConflict?: (() => void) | undefined;
  diagnostics?: CompilationDiagnostic[] | undefined;
  selectedLog?: CompilationLogDTO | null | undefined;
  isToolsOpen: boolean;
  onToggleToolsOpen: () => void;
  toolsActiveTab: ToolsPanelTab;
  onSelectToolsTab: (tab: ToolsPanelTab) => void;
  onNavigateToLine: (line: number) => void;
  onCompile: () => void;
  mainFileId?: string | null | undefined;
  onSetMainFile: (fileId: string) => Promise<void>;
  project?: ProjectDTO | null | undefined;
  onUpdateSettings?: ((settings: {
    engine?: Engine | undefined;
    bibTool?: BibTool | undefined;
    autoCompile?: boolean | undefined;
  }) => Promise<void>) | undefined;
  editorHandleRef?: React.RefObject<CodeMirrorEditorHandle | null> | undefined;
  className?: string | undefined;
}

export function EditorColumn({
  projectId: _projectId,
  activeTab,
  document,
  content,
  onContentChange,
  status,
  errorMessage,
  lastSavedAt,
  isLoading = false,
  unrecoveredDraft,
  onRestoreDraft,
  onDiscardDraft,
  onFlushSave,
  onReloadDocument,
  onResolveConflict,
  diagnostics = [],
  selectedLog = null,
  isToolsOpen,
  onToggleToolsOpen,
  toolsActiveTab,
  onSelectToolsTab,
  onNavigateToLine,
  onCompile,
  mainFileId,
  onSetMainFile,
  project,
  onUpdateSettings,
  editorHandleRef,
  className = '',
}: EditorColumnProps) {
  const [isAiExpanded, setIsAiExpanded] = useState(false);
  const aiPanelRef = useRef<ImperativePanelHandle>(null);

  const toggleAiExpanded = () => {
    setIsAiExpanded((prev) => !prev);
  };

  return (
    <div
      className={cn('flex flex-col h-full bg-[#050807] overflow-hidden', className)}
      data-testid="editor-column"
    >
      <ResizablePanelGroup direction="vertical" className="flex-1 overflow-hidden">
        {/* Upper Panel: Document Tabs, Subheader, CodeMirror, and Tools */}
        <ResizablePanel
          id="editor-workspace-panel"
          order={1}
          defaultSize={isAiExpanded ? 65 : 100}
          minSize={35}
          className="flex flex-col overflow-hidden"
        >
          {/* Document Tabs */}
          <DocumentTabs mainFileId={mainFileId} onSetMainFile={onSetMainFile} />

          {/* Local Crash Recovery Draft Banner */}
          {unrecoveredDraft && (
            <DraftRecoveryBanner
              draft={unrecoveredDraft}
              onRestore={onRestoreDraft || (() => {})}
              onDiscard={onDiscardDraft || (() => {})}
            />
          )}

          {/* Editor Subheader / Status Bar */}
          <div
            className="h-9 border-b border-[#003D30]/40 px-3 sm:px-4 flex items-center justify-between text-xs text-zinc-400 bg-[#0A120E] shrink-0 select-none"
            data-testid="editor-subheader"
          >
            <div className="flex items-center gap-2 truncate">
              <Code2 className="h-3.5 w-3.5 text-[#00D69A] shrink-0" />
              <span className="font-medium text-zinc-200 truncate">
                {activeTab?.path || document?.path || 'main.tex'}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <SaveStatusIndicator
                status={status}
                errorMessage={errorMessage ?? null}
                lastSavedAt={lastSavedAt ?? null}
                onRetry={() => {
                  if (onFlushSave) void onFlushSave();
                }}
                {...(onReloadDocument ? { onReload: onReloadDocument } : {})}
                {...(onResolveConflict ? { onResolveConflict } : {})}
              />
              <span className="text-[11px] text-zinc-500 font-mono hidden sm:inline">
                {document ? `Rev ${document.revision} • LaTeX • UTF-8` : 'LaTeX • UTF-8'}
              </span>
            </div>
          </div>

          {/* CodeMirror LaTeX Editor Viewport */}
          <div className="flex-1 overflow-hidden relative bg-[#050807]">
            {isLoading ? (
              <div className="absolute inset-0 flex items-center justify-center bg-[#050807]/80 z-20">
                <Loader2 className="h-6 w-6 animate-spin text-[#00D69A]" />
              </div>
            ) : (
              <CodeMirrorEditor
                {...(editorHandleRef ? { ref: editorHandleRef } : {})}
                value={content}
                onChange={onContentChange}
                diagnostics={diagnostics}
                onCompile={onCompile}
                className="w-full h-full"
              />
            )}
          </div>

          {/* Docked Diagnostics & Tools Panel */}
          <ToolsPanel
            isOpen={isToolsOpen}
            onToggleOpen={onToggleToolsOpen}
            activeTab={toolsActiveTab}
            onSelectTab={onSelectToolsTab}
            diagnostics={diagnostics}
            logData={selectedLog}
            onNavigateToLine={onNavigateToLine}
            currentEngine={project?.engine || 'PDFLATEX'}
            currentBibTool={project?.bibTool || 'AUTO'}
            autoCompileEnabled={project?.autoCompile ?? false}
            mainFileName={document?.path || 'main.tex'}
            {...(onUpdateSettings ? { onUpdateSettings } : {})}
          />
        </ResizablePanel>

        {/* Resizable Divider (visible when expanded) */}
        {isAiExpanded && <ResizableHandle withHandle />}

        {/* Lower Panel: AI Chat Panel (vertically resizable when expanded) */}
        {isAiExpanded ? (
          <ResizablePanel
            ref={aiPanelRef}
            id="ai-chat-panel"
            order={2}
            defaultSize={35}
            minSize={15}
            maxSize={70}
            className="flex flex-col overflow-hidden"
          >
            <AiPanel
              isExpanded={true}
              onToggleExpand={toggleAiExpanded}
              onCollapse={() => setIsAiExpanded(false)}
              className="h-full"
            />
          </ResizablePanel>
        ) : (
          /* Collapsed ~56px composer bar docked at bottom */
          <div className="shrink-0">
            <AiPanel
              isExpanded={false}
              onToggleExpand={toggleAiExpanded}
            />
          </div>
        )}
      </ResizablePanelGroup>
    </div>
  );
}
