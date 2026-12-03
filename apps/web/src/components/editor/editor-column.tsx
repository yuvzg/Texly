'use client';

import React, { useRef, useState } from 'react';
import type { ImperativePanelHandle } from 'react-resizable-panels';
import { Code2, Loader2 } from 'lucide-react';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable';
import { EditorTabs } from '@/features/editor/components/EditorTabs';
import { EditorStatusBar } from '@/features/editor/components/EditorStatusBar';
import { CodeEditor, type CodeEditorHandle } from '@/features/editor/components/CodeEditor';
import type { DocumentStats } from '@/features/editor/services/editor-service';
import type { TransactionOrigin } from '@/features/editor';
import { DraftRecoveryBanner } from '@/components/editor/draft-recovery-banner';
import { ToolsPanel, type ToolsPanelTab } from '@/components/editor/tools-panel';
import { AiPanel } from '@/components/editor/ai-panel';
import { AssetPreview } from '@/components/editor/asset-preview';
import type { DocumentTab } from '@/stores/editor.store';
import type {
  ProjectDTO,
  DocumentDTO,
  CompilationDiagnostic,
  CompilationLogDTO,
  CompilationStatus,
  Engine,
  BibTool,
} from '@texly/shared';
import type { SaveStatus } from '@/hooks/use-document-autosave';
import type { DocumentDraft } from '@/lib/draft-storage';
import { cn } from '@/lib/utils';

export interface EditorColumnProps {
  projectId: string;
  activeTab?: DocumentTab | null | undefined;
  document?:
    | DocumentDTO
    | {
        id: string;
        path: string;
        revision: number;
        content?: string | undefined;
      }
    | null
    | undefined;
  content: string;
  onContentChange: (newContent: string, origin?: TransactionOrigin) => void;
  status: SaveStatus;
  compilationStatus?: CompilationStatus | null | undefined;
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
  onNavigateToLine: (line: number, file?: string) => void;
  onCompile: () => void;
  mainFileId?: string | null | undefined;
  onSetMainFile: (fileId: string) => Promise<void>;
  project?: ProjectDTO | null | undefined;
  onUpdateSettings?:
    | ((settings: {
        engine?: Engine | undefined;
        bibTool?: BibTool | undefined;
        autoCompile?: boolean | undefined;
      }) => Promise<void>)
    | undefined;
  editorHandleRef?: React.RefObject<CodeEditorHandle | null> | undefined;
  className?: string | undefined;
}

export function EditorColumn({
  projectId,
  activeTab,
  document,
  content,
  onContentChange,
  status,
  compilationStatus = null,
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
  const [cursorPos, setCursorPos] = useState({ line: 1, ch: 1 });
  const [stats, setStats] = useState<DocumentStats | undefined>(undefined);
  const aiPanelRef = useRef<ImperativePanelHandle>(null);

  const toggleAiExpanded = () => {
    setIsAiExpanded((prev) => !prev);
  };

  return (
    <div
      className={cn('flex flex-col h-full bg-[var(--bg-main)] overflow-hidden', className)}
      data-testid="editor-column"
    >
      <ResizablePanelGroup direction="vertical" className="flex-1 overflow-hidden">
        {/* Upper Panel: Document Tabs, CodeMirror, Status Bar, and Tools */}
        <ResizablePanel
          id="editor-workspace-panel"
          order={1}
          defaultSize={isAiExpanded ? 65 : 100}
          minSize={35}
          className="flex flex-col overflow-hidden"
        >
          {/* Document Tabs */}
          <EditorTabs mainFileId={mainFileId} onSetMainFile={onSetMainFile} />

          {/* Local Crash Recovery Draft Banner */}
          {unrecoveredDraft && (
            <DraftRecoveryBanner
              draft={unrecoveredDraft}
              onRestore={onRestoreDraft || (() => {})}
              onDiscard={onDiscardDraft || (() => {})}
            />
          )}

          {/* CodeMirror LaTeX Editor or Binary Asset Preview */}
          <div className="flex-1 overflow-hidden relative bg-[var(--bg-main)]">
            {activeTab?.assetId ? (
              <AssetPreview
                projectId={projectId}
                assetId={activeTab.assetId}
                path={activeTab.path}
                name={activeTab.name}
                mimeType={activeTab.mimeType}
              />
            ) : isLoading ? (
              <div className="absolute inset-0 flex items-center justify-center bg-[var(--bg-main)]/80 z-20">
                <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-blue-hover)]" />
              </div>
            ) : (
              <CodeEditor
                {...(editorHandleRef ? { ref: editorHandleRef } : {})}
                fileId={activeTab?.fileId || document?.id}
                value={content}
                readOnly={project?.role === 'VIEWER' || project?.role === 'COMMENTER'}
                onChange={onContentChange}
                diagnostics={diagnostics}
                onCompile={onCompile}
                onCursorChange={setCursorPos}
                onStatsChange={setStats}
                className="w-full h-full"
              />
            )}
          </div>

          {/* Bottom Editor Status Bar */}
          <EditorStatusBar
            path={activeTab?.path || document?.path || 'main.tex'}
            revision={document?.revision}
            cursorPos={cursorPos}
            stats={stats}
            status={status}
            compilationStatus={compilationStatus}
            errorMessage={errorMessage}
            lastSavedAt={lastSavedAt}
            onRetry={() => {
              if (onFlushSave) void onFlushSave();
            }}
            {...(onReloadDocument ? { onReload: onReloadDocument } : {})}
            {...(onResolveConflict ? { onResolveConflict } : {})}
          />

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
              activeDocumentPath={document?.path || activeTab?.path || 'main.tex'}
              activeDocumentRevision={document?.revision || 1}
              projectId={projectId}
              document={document}
              saveStatus={status}
              onFlushSave={
                onFlushSave
                  ? async () => {
                      await onFlushSave();
                    }
                  : undefined
              }
              onReloadDocument={onReloadDocument}
              onNavigateToLine={(line) => onNavigateToLine(line)}
              editorHandleRef={editorHandleRef}
              diagnostics={diagnostics}
              className="h-full"
            />
          </ResizablePanel>
        ) : (
          /* Collapsed ~56px composer bar docked at bottom */
          <div className="shrink-0">
            <AiPanel
              isExpanded={false}
              onToggleExpand={toggleAiExpanded}
              activeDocumentPath={document?.path || activeTab?.path || 'main.tex'}
              activeDocumentRevision={document?.revision || 1}
              projectId={projectId}
              document={document}
              saveStatus={status}
              onFlushSave={
                onFlushSave
                  ? async () => {
                      await onFlushSave();
                    }
                  : undefined
              }
              onReloadDocument={onReloadDocument}
              onNavigateToLine={(line) => onNavigateToLine(line)}
              editorHandleRef={editorHandleRef}
              diagnostics={diagnostics}
            />
          </div>
        )}
      </ResizablePanelGroup>
    </div>
  );
}
