'use client';

import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ChevronRight,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/route-guards';
import { CompileToolbar } from '@/components/editor/compile-toolbar';
import { SaveStatusIndicator } from '@/components/editor/save-status-indicator';
import { ConflictModal } from '@/components/editor/conflict-modal';
import { PresenceBar } from '@/components/editor/presence-bar';
import { CollaboratorsModal } from '@/components/editor/collaborators-modal';
import { WorkspaceLayout } from '@/components/layout/workspace-layout';
import { WorkspaceSidebar } from '@/components/sidebar/workspace-sidebar';
import { EditorColumn } from '@/components/editor/editor-column';
import { PdfPreviewPanel } from '@/components/pdf/pdf-preview-panel';
import { AiPanel } from '@/components/editor/ai-panel';
import type { CodeMirrorEditorHandle } from '@/components/editor/codemirror-editor';
import type { ToolsPanelTab } from '@/components/editor/tools-panel';
import { useDocumentAutosave } from '@/hooks/use-document-autosave';
import { useAutoCompile } from '@/hooks/use-auto-compile';
import { useRealtimeSync } from '@/hooks/use-realtime-sync';
import { useCollaboration } from '@/hooks/use-collaboration';
import { useEditorStore } from '@/stores/editor.store';
import { useProjectFiles, useSetMainFile } from '@/hooks/use-files';
import { fetchProject, updateProject } from '@/lib/projects';
import { fetchCompilationPdf, syncTexForward, syncTexInverse } from '@/lib/compilations';
import type { PdfSyncTexHighlight } from '@/components/pdf/pdf-viewer';
import { useWorkspacePreferences } from '@/hooks/use-workspace-preferences';
import type {
  ProjectDTO,
  CompilationDTO,
  CompilationDiagnostic,
  CompilationLogDTO,
  Engine,
  BibTool,
} from '@texly/shared';

const DEFAULT_DEMO_PROJECT_ID = '01931a00-0000-7000-8000-000000000003';

function WorkspaceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryProjectId = searchParams.get('projectId');
  const projectId = queryProjectId || DEFAULT_DEMO_PROJECT_ID;

  const [project, setProject] = useState<ProjectDTO | null>(null);

  // Layout and view preferences
  const { preferences, setSidebarTab, setLastProjectId } = useWorkspacePreferences();

  // Remember current project ID in preferences
  useEffect(() => {
    if (projectId) {
      setLastProjectId(projectId);
    }
  }, [projectId, setLastProjectId]);

  // Editor handle
  const editorHandleRef = useRef<CodeMirrorEditorHandle>(null);

  // Compilation & PDF Preview state
  const compileRef = useRef<(() => Promise<void>) | null>(null);
  const [currentCompilation, setCurrentCompilation] = useState<CompilationDTO | null>(null);
  const [lastSuccessCompilation, setLastSuccessCompilation] = useState<CompilationDTO | null>(null);
  const [historicalCompilation, setHistoricalCompilation] = useState<CompilationDTO | null>(null);
  const [highlightTarget, setHighlightTarget] = useState<PdfSyncTexHighlight | null>(null);
  const highlightTimerRef = useRef<NodeJS.Timeout | null>(null);
  const pendingJumpRef = useRef<{ fileId: string; line: number; column?: number | undefined } | null>(
    null,
  );
  const [isCompiling, setIsCompiling] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [_pageCount, setPageCount] = useState<number | null>(null);
  const [_isLoadingPdf, setIsLoadingPdf] = useState(false);

  // Diagnostics and Tools Panel state
  const [diagnostics, setDiagnostics] = useState<CompilationDiagnostic[]>([]);
  const [selectedLog, setSelectedLog] = useState<CompilationLogDTO | null>(null);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [toolsActiveTab, setToolsActiveTab] = useState<ToolsPanelTab>('problems');
  const [isCollaboratorsOpen, setIsCollaboratorsOpen] = useState(false);
  const [remoteNotice, setRemoteNotice] = useState<{
    message: string;
    variant: 'info' | 'warning';
  } | null>(null);

  // Document Tabs & Editor State
  const tabs = useEditorStore((state) => state.tabs);
  const activeFileId = useEditorStore((state) => state.activeFileId);
  const openTab = useEditorStore((state) => state.openTab);
  const setTabDirty = useEditorStore((state) => state.setTabDirty);

  const { data: filesData } = useProjectFiles(projectId);
  const setMainFileMutation = useSetMainFile(projectId);

  const activeTab = tabs.find((t) => t.fileId === activeFileId);
  const activeDocumentId = activeTab?.documentId;

  // Reset editor tabs when switching to a different project via URL/navigation
  const prevProjectIdRef = useRef(projectId);
  useEffect(() => {
    if (prevProjectIdRef.current !== projectId) {
      prevProjectIdRef.current = projectId;
      useEditorStore.getState().reset();
    }
  }, [projectId]);

  // Auto-open main document or first file if tabs are empty
  useEffect(() => {
    if (!filesData?.files || filesData.files.length === 0) return;
    if (tabs.length === 0) {
      const mainFile = filesData.mainFileId
        ? filesData.files.find((f) => f.id === filesData.mainFileId)
        : null;
      const target =
        mainFile ||
        filesData.files.find((f) => f.nodeType === 'FILE' && f.kind === 'TEXT') ||
        filesData.files[0];
      if (target) {
        openTab({
          fileId: target.id,
          documentId: target.documentId,
          path: target.path,
          name: target.name,
        });
      }
    }
  }, [filesData, tabs.length, openTab]);

  // Fetch project settings on mount or when projectId changes
  useEffect(() => {
    let isMounted = true;
    if (projectId) {
      fetchProject(projectId)
        .then((p) => {
          if (isMounted) setProject(p);
        })
        .catch(() => {});
    }
    return () => {
      isMounted = false;
    };
  }, [projectId]);

  // Project switching handler (resets tabs to avoid stale content across projects)
  const handleSelectProject = useCallback(
    (newProjectId: string) => {
      if (newProjectId === projectId) return;
      useEditorStore.getState().reset();
      setLastProjectId(newProjectId);
      router.push(`/workspace?projectId=${newProjectId}`);
    },
    [projectId, router, setLastProjectId],
  );

  // Document autosave & conflict resolution
  const [isConflictModalOpen, setIsConflictModalOpen] = useState(false);

  const {
    document,
    content,
    setContent,
    status,
    errorMessage,
    lastSavedAt,
    isLoading,
    unrecoveredDraft,
    activeConflict,
    flushSave,
    reloadDocument,
    resolveConflictUseServer,
    resolveConflictKeepMine,
    applyDraft,
    discardDraft,
  } = useDocumentAutosave({
    projectId,
    documentId: activeDocumentId,
    readOnly: project?.role === 'VIEWER' || project?.role === 'COMMENTER',
    debounceMs: 1500,
  });

  // Automatically open conflict modal when a conflict is detected
  useEffect(() => {
    if (activeConflict) {
      setIsConflictModalOpen(true);
    }
  }, [activeConflict]);

  // Realtime Socket.IO Synchronization
  useRealtimeSync({
    projectId,
    activeDocumentId,
    saveStatus: status,
    onRemoteRevisionUpdate: (event) => {
      void reloadDocument();
      setRemoteNotice({
        message: `Document updated to Rev ${event.revision} by a collaborator.`,
        variant: 'info',
      });
    },
    onRemoteRevisionConflict: (event) => {
      setRemoteNotice({
        message: `Collaborator saved Rev ${event.revision} while you have unsaved local changes.`,
        variant: 'warning',
      });
    },
  });

  // Real-time Presence & Membership Events
  const { collaborators, connectionStatus, accessRevoked, currentUserId } = useCollaboration({
    projectId,
    workspaceId: project?.workspaceId,
    activeDocumentId,
    activity: status === 'DIRTY' || status === 'SAVING' ? 'editing' : 'viewing',
    onMembershipChanged: () => {
      void fetchProject(projectId)
        .then((p) => setProject(p))
        .catch(() => {});
    },
  });

  // Synchronize dirty tab status with autosave state
  useEffect(() => {
    if (activeFileId) {
      if (status === 'DIRTY' || status === 'unsaved') {
        setTabDirty(activeFileId, true, content);
      } else if (status === 'SAVED' || status === 'saved' || status === 'CLEAN') {
        setTabDirty(activeFileId, false);
      }
    }
  }, [activeFileId, status, content, setTabDirty]);

  const handleSetMainFile = async (fileId: string) => {
    await setMainFileMutation.mutateAsync(fileId);
  };

  // Auto-compile integration (2.5s debounce after successful save)
  useAutoCompile({
    enabled: project?.autoCompile ?? false,
    saveStatus: status,
    lastSavedAt,
    isCompiling,
    compile: async () => {
      if (compileRef.current) {
        await compileRef.current();
      }
    },
    debounceMs: 2500,
  });

  const handleCompilationChange = useCallback(
    (current: CompilationDTO | null, lastSuccess: CompilationDTO | null, compiling: boolean) => {
      setCurrentCompilation(current);
      setLastSuccessCompilation(lastSuccess);
      setIsCompiling(compiling);
      if (current?.status === 'SUCCEEDED') {
        setHistoricalCompilation(null);
      }
    },
    [],
  );

  const handleDiagnosticsChange = useCallback(
    (diags: CompilationDiagnostic[], log: CompilationLogDTO | null) => {
      setDiagnostics(diags);
      setSelectedLog(log);
      if (diags.some((d) => d.level === 'error')) {
        setIsToolsOpen(true);
        setToolsActiveTab('problems');
      }
    },
    [],
  );

  // Automatically fetch PDF presigned URL on successful compilation (or historical preview)
  const latestCompilationId =
    (currentCompilation?.status === 'SUCCEEDED' && currentCompilation.hasPdf
      ? currentCompilation.id
      : null) ?? (lastSuccessCompilation?.hasPdf ? lastSuccessCompilation.id : null);
  const targetCompilationId =
    historicalCompilation && historicalCompilation.hasPdf
      ? historicalCompilation.id
      : latestCompilationId;

  useEffect(() => {
    let isMounted = true;
    if (targetCompilationId) {
      setIsLoadingPdf(true);
      fetchCompilationPdf(targetCompilationId, false)
        .then((res) => {
          if (isMounted) {
            setPdfUrl(res.url);
            if (res.pageCount) setPageCount(res.pageCount);
          }
        })
        .catch(() => {
          if (isMounted) {
            setPdfUrl(null);
          }
        })
        .finally(() => {
          if (isMounted) {
            setIsLoadingPdf(false);
          }
        });
    } else {
      setPdfUrl(null);
      setPageCount(null);
    }
    return () => {
      isMounted = false;
    };
  }, [targetCompilationId]);

  // Update Project Settings handler
  const handleUpdateSettings = async (settings: {
    engine?: Engine | undefined;
    bibTool?: BibTool | undefined;
    autoCompile?: boolean | undefined;
  }) => {
    if (!projectId) return;
    try {
      const updated = await updateProject(projectId, settings);
      setProject(updated);
    } catch {
      // Background failure
    }
  };

  // Jump to problem/SyncTeX line in editor (supports opening nested project files)
  const handleNavigateToProblem = useCallback(
    (line: number, file?: string, column?: number) => {
      const normalized = file
        ?.trim()
        .replace(/\\/g, '/')
        .replace(/^\/work\/(?:src|out|aux)\//, '')
        .replace(/^\.\//, '');

      if (normalized && filesData?.files) {
        const currentPath = (document?.path || activeTab?.path || '').replace(/^\.\//, '');
        if (normalized !== currentPath) {
          const targetFile =
            filesData.files.find(
              (f) =>
                f.nodeType === 'FILE' &&
                (f.path === normalized || f.path.toLowerCase() === normalized.toLowerCase()),
            ) ??
            filesData.files.find(
              (f) => f.nodeType === 'FILE' && f.path.endsWith(`/${normalized}`),
            );
          if (targetFile) {
            pendingJumpRef.current = { fileId: targetFile.id, line, column };
            openTab({
              fileId: targetFile.id,
              documentId: targetFile.documentId,
              path: targetFile.path,
              name: targetFile.name,
            });
            return;
          }
        }
      }

      if (editorHandleRef.current) {
        editorHandleRef.current.goToLine(line, column);
        editorHandleRef.current.focus();
      }
    },
    [filesData, document?.path, activeTab?.path, openTab],
  );

  // Execute deferred jump after target tab finishes loading
  useEffect(() => {
    const pending = pendingJumpRef.current;
    if (!pending || isLoading || activeFileId !== pending.fileId || !editorHandleRef.current) {
      return;
    }
    pendingJumpRef.current = null;
    editorHandleRef.current.goToLine(pending.line, pending.column);
    editorHandleRef.current.focus();
  }, [isLoading, activeFileId]);

  // SyncTeX Forward: editor cursor -> PDF highlight
  const handleGoToPdf = useCallback(async () => {
    if (!targetCompilationId) return;
    const activePath = document?.path || activeTab?.path || 'main.tex';
    const cursor = editorHandleRef.current?.getCursorPos() ?? { line: 1, ch: 1 };
    try {
      const res = await syncTexForward(targetCompilationId, {
        file: activePath,
        line: cursor.line,
        column: cursor.ch,
      });
      const first = res.matches[0];
      if (first) {
        setHighlightTarget(first);
        if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = setTimeout(() => {
          setHighlightTarget(null);
        }, 2500);
      }
    } catch {
      // Ignore if SyncTeX unavailable for this compilation
    }
  }, [targetCompilationId, document?.path, activeTab?.path]);

  // SyncTeX Inverse: PDF double-click -> source file & line
  const handleInverseSyncTex = useCallback(
    async (page: number, xPt: number, yPt: number) => {
      if (!targetCompilationId) return;
      try {
        const res = await syncTexInverse(targetCompilationId, { page, x: xPt, y: yPt });
        handleNavigateToProblem(res.line, res.file, res.column);
      } catch {
        // Ignore if SyncTeX unavailable for this compilation
      }
    },
    [targetCompilationId, handleNavigateToProblem],
  );

  // Top Navigation Bar
  const renderHeader = () => (
    <header className="h-12 bg-[var(--bg-main)] border-b border-[var(--border-subtle)] px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0">
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        <Link
          href="/dashboard"
          className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] p-1.5 rounded-[var(--radius-md)] hover:bg-[var(--bg-surface)] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] focus-visible:outline-none shrink-0"
          title="Back to Dashboard"
          aria-label="Back to Dashboard"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>

        {/* Project Identity & Breadcrumb */}
        <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] min-w-0">
          <span className="font-semibold text-[var(--text-primary)] truncate max-w-[120px] sm:max-w-[200px]">
            {project?.name || 'Project'}
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
          <span className="text-[var(--text-secondary)] truncate max-w-[110px] sm:max-w-[220px] font-mono text-[11px]">
            {document?.path || 'main.tex'}
          </span>
        </div>

        <SaveStatusIndicator
          status={status}
          lastSavedAt={lastSavedAt}
          errorMessage={errorMessage}
          onRetry={flushSave}
          onReload={reloadDocument}
          onResolveConflict={() => setIsConflictModalOpen(true)}
        />
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <PresenceBar
          collaborators={collaborators}
          currentUserId={currentUserId}
          activeDocumentId={activeDocumentId}
          connectionStatus={connectionStatus}
          onOpenCollaborators={() => setIsCollaboratorsOpen(true)}
        />

        {/* Integrated Compile Toolbar */}
        <CompileToolbar
          projectId={projectId}
          defaultEngine={project?.engine || 'PDFLATEX'}
          autoCompile={project?.autoCompile ?? false}
          onFlushSave={flushSave}
          onCompilationChange={handleCompilationChange}
          onDiagnosticsChange={handleDiagnosticsChange}
          onOpenToolsTab={(tab) => {
            setIsToolsOpen(true);
            setToolsActiveTab(tab);
          }}
          onSelectHistoricalCompilation={(comp) => {
            setHistoricalCompilation(comp);
          }}
          onChangeEngine={(eng) => {
            void handleUpdateSettings({ engine: eng });
          }}
          onToggleAutoCompile={(enabled) => {
            void handleUpdateSettings({ autoCompile: enabled });
          }}
          compileRef={compileRef}
        />
      </div>
    </header>
  );

  return (
    <>
      <WorkspaceLayout
        headerContent={renderHeader()}
        sidebarContent={
          <WorkspaceSidebar
            projectId={projectId}
            projectName={project?.name || 'Project'}
            documentContent={content}
            onNavigateToLine={handleNavigateToProblem}
            onSelectProject={handleSelectProject}
            activeTab={preferences.sidebarTab}
            onTabChange={setSidebarTab}
          />
        }
        editorContent={
          <EditorColumn
            projectId={projectId}
            activeTab={activeTab}
            document={document}
            content={content}
            onContentChange={setContent}
            status={status}
            compilationStatus={currentCompilation?.status ?? null}
            errorMessage={errorMessage}
            lastSavedAt={lastSavedAt}
            isLoading={isLoading}
            unrecoveredDraft={unrecoveredDraft}
            onRestoreDraft={applyDraft}
            onDiscardDraft={discardDraft}
            onFlushSave={async () => {
              await flushSave();
            }}
            onReloadDocument={reloadDocument}
            onResolveConflict={() => setIsConflictModalOpen(true)}
            diagnostics={diagnostics}
            selectedLog={selectedLog}
            isToolsOpen={isToolsOpen}
            onToggleToolsOpen={() => setIsToolsOpen((prev) => !prev)}
            toolsActiveTab={toolsActiveTab}
            onSelectToolsTab={setToolsActiveTab}
            onNavigateToLine={handleNavigateToProblem}
            onCompile={() => {
              void compileRef.current?.();
            }}
            mainFileId={project?.mainFileId ?? filesData?.mainFileId}
            onSetMainFile={handleSetMainFile}
            project={project}
            onUpdateSettings={handleUpdateSettings}
            editorHandleRef={editorHandleRef}
          />
        }
        aiContent={
          <AiPanel
            isExpanded={true}
            onToggleExpand={() => {}}
            activeDocumentPath={document?.path || activeTab?.path || 'main.tex'}
            activeDocumentRevision={document?.revision || 1}
            projectId={projectId}
            document={document}
            saveStatus={status}
            onFlushSave={async () => {
              await flushSave();
            }}
            onReloadDocument={reloadDocument}
            onNavigateToLine={handleNavigateToProblem}
            editorHandleRef={editorHandleRef}
            diagnostics={diagnostics}
            className="h-full"
          />
        }
        pdfContent={
          <PdfPreviewPanel
            pdfUrl={pdfUrl}
            compilation={historicalCompilation ?? currentCompilation}
            lastSuccessCompilation={lastSuccessCompilation}
            isCompiling={isCompiling}
            projectName={project?.name || 'document'}
            highlightTarget={highlightTarget}
            isViewingHistorical={historicalCompilation !== null}
            onReturnToLatest={() => setHistoricalCompilation(null)}
            onGoToPdf={targetCompilationId ? () => void handleGoToPdf() : undefined}
            onInverseSyncTex={
              targetCompilationId
                ? (page, xPt, yPt) => void handleInverseSyncTex(page, xPt, yPt)
                : undefined
            }
            onCompile={() => {
              void compileRef.current?.();
            }}
            onViewLog={() => {
              setIsToolsOpen(true);
              setToolsActiveTab('log');
            }}
          />
        }
      />

      {/* Revision Conflict Resolution Modal */}
      <ConflictModal
        isOpen={isConflictModalOpen}
        conflict={activeConflict}
        onUseServer={resolveConflictUseServer}
        onKeepMine={resolveConflictKeepMine}
        onClose={() => setIsConflictModalOpen(false)}
      />

      {/* Collaborators & Invitations Modal */}
      <CollaboratorsModal
        isOpen={isCollaboratorsOpen}
        projectId={projectId}
        projectName={project?.name || 'Project'}
        currentUserId={currentUserId}
        currentUserRole={project?.role}
        onClose={() => setIsCollaboratorsOpen(false)}
      />

      {/* Access Revoked / Remote Save Notification Banner */}
      {(accessRevoked || remoteNotice) && (
        <div
          role="status"
          data-testid={accessRevoked ? 'access-revoked-banner' : 'remote-save-notice'}
          className={`fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-lg border px-3.5 py-2 text-xs shadow-xl ${
            accessRevoked || remoteNotice?.variant === 'warning'
              ? 'border-amber-600/60 bg-amber-950/90 text-amber-100'
              : 'border-[#27272A] bg-[#111114]/95 text-[#60A5FA]'
          }`}
        >
          <span>
            {accessRevoked
              ? 'Your access to this project was revoked. Please return to the dashboard.'
              : remoteNotice?.message}
          </span>
          {!accessRevoked && (
            <button
              type="button"
              onClick={() => setRemoteNotice(null)}
              className="text-zinc-400 hover:text-white"
              aria-label="Dismiss notification"
            >
              &times;
            </button>
          )}
        </div>
      )}
    </>
  );
}

export default function WorkspacePage() {
  return (
    <ProtectedRoute>
      <Suspense
        fallback={
          <div className="h-screen flex items-center justify-center text-sm text-gray-500 dark:text-gray-400">
            Loading workspace...
          </div>
        }
      >
        <WorkspaceContent />
      </Suspense>
    </ProtectedRoute>
  );
}
