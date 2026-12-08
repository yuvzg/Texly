'use client';

import React, { useState, useEffect, useRef, useMemo, useContext } from 'react';
import {
  Sparkles,
  Paperclip,
  Mic,
  ChevronDown,
  ChevronUp,
  Bot,
  User,
  Check,
  HelpCircle,
  Code,
  FileText,
  AlertCircle,
  FileCode,
  X,
  Loader2,
  GitCompare,
  History,
  Ban,
  AlertTriangle,
  Upload,
} from 'lucide-react';
import { QueryClientContext } from '@tanstack/react-query';
import type { AIScope, CompilationDiagnostic, ProjectFileDTO, ProposalDTO } from '@texly/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAIAssistant, type AIDocumentRef } from '@/hooks/use-ai-assistant';
import type { SaveStatus } from '@/hooks/use-document-autosave';
import { fetchFiles, uploadProjectFile } from '@/lib/files';
import { FILE_QUERY_KEYS } from '@/hooks/use-files';
import type { CodeMirrorEditorHandle } from './codemirror-editor';
import { AiDiffReview } from './ai-diff-review';

export interface AiPanelProps {
  isExpanded: boolean;
  onToggleExpand: () => void;
  onCollapse?: (() => void) | undefined;
  className?: string | undefined;
  activeDocumentPath?: string | undefined;
  activeDocumentRevision?: number | undefined;
  onSendMessage?: ((text: string) => void) | undefined;
  // Phase 17 workspace integration props
  projectId?: string | undefined;
  document?: AIDocumentRef | null | undefined;
  saveStatus?: SaveStatus | undefined;
  onFlushSave?: (() => Promise<void>) | undefined;
  onReloadDocument?: (() => Promise<void>) | undefined;
  onNavigateToLine?: ((line: number) => void) | undefined;
  editorHandleRef?: React.RefObject<CodeMirrorEditorHandle | null> | undefined;
  diagnostics?: CompilationDiagnostic[] | undefined;
}

interface UiModelOption {
  id: string;
  name: string;
  tag: string;
}

const FALLBACK_AI_MODELS: readonly UiModelOption[] = [
  {
    id: 'openrouter:nvidia/nemotron-3.5-super-vl:free',
    name: 'NVIDIA Nemotron 3.5 Super VL (Free)',
    tag: 'openrouter',
  },
  {
    id: 'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free',
    name: 'NVIDIA Nemotron 3 Ultra 550B (Free)',
    tag: 'openrouter',
  },
];

type ContextScopeKind = 'file' | 'selection' | 'section';
type PanelTab = 'assistant' | 'history';

interface MessageItem {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  statusNote?: string | undefined;
}

function extractCurrentSectionHeading(text: string, offset: number): string[] | null {
  const slice = text.slice(0, Math.max(0, offset));
  const regex = /\\(sub)*section\*?\{([^}]*)\}/g;
  let lastSection: string | null = null;
  let lastSubsection: string | null = null;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(slice)) !== null) {
    const full = match[0];
    const title = match[2]?.trim();
    if (!title) continue;
    if (full.startsWith('\\section')) {
      lastSection = title;
      lastSubsection = null;
    } else if (full.startsWith('\\subsection')) {
      lastSubsection = title;
    }
  }
  if (lastSection && lastSubsection) return [lastSection, lastSubsection];
  if (lastSection) return [lastSection];
  if (lastSubsection) return [lastSubsection];
  return null;
}

function getStatusBadgeStyle(status: ProposalDTO['status']): string {
  switch (status) {
    case 'QUEUED':
    case 'GENERATING':
      return 'bg-amber-950/60 text-amber-300 border-amber-700/50';
    case 'PENDING':
      return 'bg-[#172554] text-[#60A5FA] border-[#2563EB]/50';
    case 'ACCEPTED':
      return 'bg-emerald-950/70 text-emerald-300 border-emerald-700/50';
    case 'REJECTED':
    case 'CANCELLED':
    case 'EXPIRED':
      return 'bg-zinc-900 text-zinc-400 border-zinc-700/60';
    case 'FAILED':
      return 'bg-red-950/60 text-red-300 border-red-700/50';
    default:
      return 'bg-zinc-900 text-zinc-400 border-zinc-700/60';
  }
}

export function AiPanel({
  isExpanded,
  onToggleExpand,
  onCollapse,
  className = '',
  activeDocumentPath = 'main.tex',
  activeDocumentRevision = 1,
  onSendMessage,
  projectId,
  document,
  saveStatus,
  onFlushSave,
  onReloadDocument,
  onNavigateToLine,
  editorHandleRef,
  diagnostics = [],
}: AiPanelProps) {
  const isBackendConnected = Boolean(projectId && document?.id);
  const queryClient = useContext(QueryClientContext);

  const ai = useAIAssistant({
    projectId,
    document,
    saveStatus,
    onFlushSave,
    onReloadDocument,
  });

  const [attachedFiles, setAttachedFiles] = useState<ProjectFileDTO[]>([]);
  const [projectFiles, setProjectFiles] = useState<ProjectFileDTO[]>([]);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileUploadInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAttachedFiles([]);
    setUploadError(null);
  }, [projectId, document?.id]);

  const modelOptions: readonly UiModelOption[] = useMemo(() => {
    const available = ai.models.filter((m) => m.available);
    if (available.length > 0) {
      return available.map((m) => ({
        id: m.spec,
        name: m.displayName.replace(/\s*\(OpenRouter\)$/, ''),
        tag: m.providerId,
      }));
    }
    return FALLBACK_AI_MODELS;
  }, [ai.models]);

  const [selectedModelId, setSelectedModelId] = useState<string>(FALLBACK_AI_MODELS[0]!.id);
  const selectedModel =
    modelOptions.find((m) => m.id === selectedModelId) ?? modelOptions[0] ?? FALLBACK_AI_MODELS[0]!;

  // Automatically pick first backend-available model when models load
  useEffect(() => {
    if (ai.models.length > 0 && !ai.models.some((m) => m.spec === selectedModelId)) {
      const firstAvail = ai.models.find((m) => m.available) ?? ai.models[0];
      if (firstAvail) {
        setSelectedModelId(firstAvail.spec);
      }
    }
  }, [ai.models, selectedModelId]);

  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [isContextPopoverOpen, setIsContextPopoverOpen] = useState(false);
  const [scopeKind, setScopeKind] = useState<ContextScopeKind>('file');
  const [includeCompileErrors, setIncludeCompileErrors] = useState(false);
  const [activeTab, setActiveTab] = useState<PanelTab>('assistant');
  const [isDiffModalOpen, setIsDiffModalOpen] = useState(false);
  const [inputPrompt, setInputPrompt] = useState('');
  const [isMicActive, setIsMicActive] = useState(false);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Shortcut Mod-J to toggle AI panel
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'j' || e.key === 'J')) {
        e.preventDefault();
        onToggleExpand();
        if (!isExpanded) {
          setTimeout(() => inputRef.current?.focus(), 100);
        }
      } else if (e.key === 'Escape') {
        setIsModelMenuOpen(false);
        setIsContextPopoverOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExpanded, onToggleExpand]);

  const resolveScopeFromEditor = (): AIScope | null => {
    if (scopeKind === 'file') {
      return { kind: 'file' };
    }
    const view = editorHandleRef?.current?.getView();
    if (!view) {
      ai.setError('Editor is not ready to read selection or section context.');
      return null;
    }
    const sel = view.state.selection.main;
    if (scopeKind === 'selection') {
      if (sel.empty) {
        ai.setError('Select text in the editor before choosing Selected Text scope.');
        return null;
      }
      return { kind: 'selection', from: sel.from, to: sel.to };
    }
    const headingPath = extractCurrentSectionHeading(view.state.doc.toString(), sel.head);
    if (!headingPath) {
      ai.setError('Place your cursor inside a \\section{...} to use Current Section scope.');
      return null;
    }
    return { kind: 'section', headingPath };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = inputPrompt.trim();
    if (!prompt) return;

    const userMsg: MessageItem = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: prompt,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    if (!isBackendConnected) {
      const assistantMsg: MessageItem = {
        id: `asst-${Date.now() + 1}`,
        role: 'assistant',
        content: `Prompt received for context "${activeDocumentPath}" (Rev ${activeDocumentRevision}).`,
        statusNote:
          'AI edit-generation and user-controlled proposal review workflows will be available in the upcoming AI integration phase. No autonomous changes were made to your document.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      onSendMessage?.(prompt);
      setInputPrompt('');
      if (!isExpanded) onToggleExpand();
      return;
    }

    const scope = resolveScopeFromEditor();
    if (!scope) {
      if (!isExpanded) onToggleExpand();
      return;
    }

    onSendMessage?.(prompt);
    const created = await ai.submitRequest({
      content: prompt,
      mode: 'edit',
      scope,
      model: selectedModel.id,
      includeCompileErrors,
      attachments: attachedFiles.map((f) => f.id),
    });

    if (created) {
      setMessages((prev) => [...prev, userMsg]);
      setInputPrompt('');
      setAttachedFiles([]);
      setActiveTab('assistant');
    }
    if (!isExpanded) {
      onToggleExpand();
    }
  };

  const handleQuickPrompt = (prompt: string) => {
    setInputPrompt(prompt);
    inputRef.current?.focus();
    if (!isExpanded) {
      onToggleExpand();
    }
  };

  const toggleAttachedFile = (file: ProjectFileDTO) => {
    setAttachedFiles((prev) =>
      prev.some((f) => f.id === file.id) ? prev.filter((f) => f.id !== file.id) : [...prev, file],
    );
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || !projectId) return;

    setIsUploadingFile(true);
    setUploadError(null);
    try {
      for (const file of Array.from(fileList)) {
        const createdFile = await uploadProjectFile(projectId, file, null);
        setProjectFiles((prev) => [
          createdFile,
          ...prev.filter((existing) => existing.id !== createdFile.id),
        ]);
        setAttachedFiles((prev) =>
          prev.some((f) => f.id === createdFile.id) ? prev : [...prev, createdFile],
        );
      }
      void queryClient?.invalidateQueries({ queryKey: FILE_QUERY_KEYS.all(projectId) });
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload file to project.');
    } finally {
      setIsUploadingFile(false);
      if (fileUploadInputRef.current) {
        fileUploadInputRef.current.value = '';
      }
    }
  };

  const handleOpenContextPopover = () => {
    const nextOpen = !isContextPopoverOpen;
    setIsContextPopoverOpen(nextOpen);
    if (nextOpen && isBackendConnected && projectId) {
      void fetchFiles(projectId)
        .then((res) => {
          setProjectFiles(res.files.filter((f) => f.nodeType === 'FILE'));
        })
        .catch(() => {});
    }
  };

  const displayRevision = document?.revision ?? activeDocumentRevision;
  const displayPath = document?.path ?? activeDocumentPath;
  const activeProposal = ai.activeProposal;
  const isGenerating =
    ai.isSubmitting ||
    activeProposal?.status === 'QUEUED' ||
    activeProposal?.status === 'GENERATING';

  return (
    <div
      className={cn(
        'flex flex-col bg-[var(--bg-secondary)] border-t border-[var(--border-subtle)] select-none overflow-hidden transition-colors duration-150',
        className,
      )}
      data-testid="ai-panel"
      aria-label="AI Assistant"
    >
      {/* Expanded Header */}
      {isExpanded && (
        <div
          className="h-10 px-3 bg-[var(--bg-secondary)] border-b border-[var(--border-subtle)] flex items-center justify-between text-xs shrink-0"
          data-testid="ai-panel-header"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-blue-hover)] shrink-0" />
            <span className="font-semibold text-[var(--text-primary)] truncate">
              Texly AI Assistant
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-default)] font-mono truncate max-w-[140px]">
              {selectedModel.name}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {isBackendConnected && (
              <div className="flex items-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-0.5 mr-1">
                <button
                  type="button"
                  data-testid="ai-tab-assistant"
                  onClick={() => setActiveTab('assistant')}
                  className={cn(
                    'px-2 py-0.5 rounded text-[10px] transition-colors cursor-pointer',
                    activeTab === 'assistant'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  Assistant
                </button>
                <button
                  type="button"
                  data-testid="ai-tab-history"
                  onClick={() => {
                    setActiveTab('history');
                    void ai.refreshProposals();
                  }}
                  className={cn(
                    'px-2 py-0.5 rounded text-[10px] flex items-center gap-1 transition-colors cursor-pointer',
                    activeTab === 'history'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <History className="h-3 w-3" />
                  History ({ai.proposals.length})
                </button>
              </div>
            )}
            <span className="text-[10px] text-[var(--text-muted)] font-mono mr-2 hidden sm:inline">
              Mod-J to close
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={onCollapse || onToggleExpand}
              className="h-7 w-7 p-0 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
              title="Collapse AI Panel (Mod-J)"
              aria-label="Collapse AI panel"
              data-testid="collapse-ai-panel-button"
            >
              <ChevronDown className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Expanded Thread / History Body */}
      {isExpanded && (
        <div
          className="flex-1 overflow-y-auto p-4 space-y-3 text-xs scrollbar-thin"
          data-testid="ai-thread-viewport"
        >
          {/* Error / Conflict / Success Alerts */}
          {ai.error && (
            <div
              role="alert"
              data-testid="ai-error-banner"
              className="p-2.5 rounded-md border border-red-800/60 bg-red-950/40 text-red-200 flex items-start justify-between gap-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                <span>{ai.error}</span>
              </div>
              <button
                type="button"
                onClick={() => ai.setError(null)}
                aria-label="Dismiss error"
                className="text-red-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {ai.conflictWarning && (
            <div
              role="alert"
              data-testid="ai-conflict-banner"
              className="p-2.5 rounded-md border border-amber-700/60 bg-amber-950/40 text-amber-200 flex items-start gap-2"
            >
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{ai.conflictWarning}</span>
            </div>
          )}

          {ai.successNotice && (
            <div
              role="status"
              data-testid="ai-success-banner"
              className="p-2.5 rounded-md border border-emerald-700/60 bg-emerald-950/40 text-emerald-200 flex items-center justify-between gap-2"
            >
              <span>{ai.successNotice}</span>
              <button
                type="button"
                onClick={() => ai.setSuccessNotice(null)}
                aria-label="Dismiss notice"
                className="text-emerald-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {activeTab === 'history' && isBackendConnected ? (
            <div data-testid="ai-proposal-history" className="space-y-2">
              {ai.isLoadingProposals && ai.proposals.length === 0 ? (
                <div className="flex items-center gap-2 text-zinc-400 py-4 justify-center">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading proposal history...</span>
                </div>
              ) : ai.proposals.length === 0 ? (
                <div className="text-center text-zinc-500 py-6">
                  No AI proposals generated for this document yet.
                </div>
              ) : (
                ai.proposals.map((prop) => (
                  <div
                    key={prop.id}
                    data-testid={`ai-history-item-${prop.id}`}
                    className="p-3 rounded-lg bg-[#111114] border border-[#27272A]/60 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase',
                          getStatusBadgeStyle(prop.status),
                        )}
                      >
                        {prop.status}
                      </span>
                      <span className="text-[10px] text-zinc-500 font-mono">
                        Rev {prop.baseRevision} &middot;{' '}
                        {new Date(prop.createdAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-zinc-200 line-clamp-2">
                      {prop.summary || 'AI edit proposal'}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-zinc-400 font-mono">
                        +{prop.diffStats.added} / -{prop.diffStats.removed}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          void ai.openProposal(prop.id).then(() => {
                            setIsDiffModalOpen(true);
                          });
                        }}
                        className="h-6 px-2 text-[11px] border-[#27272A] bg-transparent text-[#60A5FA] hover:bg-[#172554]/40"
                      >
                        <GitCompare className="mr-1 h-3 w-3" />
                        Inspect Diff
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
              {/* Welcome / System Card */}
              <div className="p-3.5 rounded-[var(--radius-lg)] bg-[var(--bg-surface)] border border-[var(--border-default)] space-y-2">
                <div className="flex items-center gap-2 text-[var(--text-primary)] font-medium">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-blue-hover)] shrink-0" />
                  <span>AI Assistant</span>
                </div>
                <p className="text-[var(--text-secondary)] text-[11px] leading-relaxed">
                  Ask questions about LaTeX syntax, request mathematical equation derivations,
                  generate formatted tables, or diagnose compilation errors. Proposals never modify
                  your document until you review and accept them.
                </p>

                {/* Quick Action Chips */}
                <div className="pt-1 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleQuickPrompt('Explain any errors in my latest compilation')}
                    className="px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-default)] transition-colors duration-150 text-[10px] cursor-pointer flex items-center gap-1 focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
                  >
                    <HelpCircle className="h-3 w-3" /> Explain Errors
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickPrompt('Generate a clean LaTeX tabularx layout')}
                    className="px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-default)] transition-colors duration-150 text-[10px] cursor-pointer flex items-center gap-1 focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
                  >
                    <Code className="h-3 w-3" /> Generate Table
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickPrompt('Add bibliography BibTeX entry')}
                    className="px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-default)] transition-colors duration-150 text-[10px] cursor-pointer flex items-center gap-1 focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
                  >
                    <FileText className="h-3 w-3" /> BibTeX Template
                  </button>
                </div>
              </div>

              {/* Active Proposal Card */}
              {activeProposal && (
                <div
                  data-testid="ai-active-proposal-card"
                  aria-live="polite"
                  className="p-3 rounded-[var(--radius-lg)] bg-[var(--bg-surface)] border border-[var(--border-strong)] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      data-testid="ai-proposal-status-badge"
                      className={cn(
                        'px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase flex items-center gap-1',
                        getStatusBadgeStyle(activeProposal.status),
                      )}
                    >
                      {(activeProposal.status === 'QUEUED' ||
                        activeProposal.status === 'GENERATING') && (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                      {activeProposal.status}
                    </span>
                    <span className="text-[10px] text-zinc-400 font-mono">
                      Base Rev {activeProposal.baseRevision}
                    </span>
                  </div>

                  {activeProposal.status === 'QUEUED' || activeProposal.status === 'GENERATING' ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-300">
                        {activeProposal.status === 'QUEUED'
                          ? 'Proposal queued for generation...'
                          : 'Generating safe LaTeX edits...'}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        data-testid="ai-cancel-proposal-button"
                        disabled={ai.isResolving}
                        onClick={() => void ai.cancelProposal(activeProposal.id)}
                        className="h-6 px-2 text-[11px] border-red-800/50 bg-transparent text-red-300 hover:bg-red-950/50"
                      >
                        <Ban className="mr-1 h-3 w-3" />
                        Cancel
                      </Button>
                    </div>
                  ) : activeProposal.status === 'FAILED' ? (
                    <p className="text-red-300">
                      {activeProposal.errorMessage || 'Proposal generation failed.'}
                    </p>
                  ) : (
                    <>
                      <p className="text-zinc-200">{activeProposal.summary}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] font-mono text-zinc-400">
                          <span className="text-[#60A5FA]">+{activeProposal.diffStats.added}</span>{' '}
                          /{' '}
                          <span className="text-red-400">-{activeProposal.diffStats.removed}</span>{' '}
                          &middot; {activeProposal.diffStats.hunks} hunks
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            data-testid="ai-review-diff-button"
                            onClick={() => setIsDiffModalOpen(true)}
                            className="h-7 px-2.5 text-xs bg-[#2563EB] text-[#F5F5F5] font-semibold hover:bg-[#00C08A]"
                          >
                            <GitCompare className="mr-1.5 h-3.5 w-3.5" />
                            Review Diff
                          </Button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Rendered Conversation Messages */}
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    'flex flex-col gap-1 rounded-lg p-3 max-w-[85%] text-xs',
                    msg.role === 'user'
                      ? 'ml-auto bg-[#172554]/50 border border-[#27272A] text-zinc-100'
                      : 'mr-auto bg-[#111114] border border-[#27272A]/60 text-zinc-300',
                  )}
                  data-testid={`ai-message-${msg.role}`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-400 font-mono mb-0.5">
                    <span className="flex items-center gap-1 font-semibold text-[#60A5FA]">
                      {msg.role === 'user' ? (
                        <User className="h-3 w-3" />
                      ) : (
                        <Bot className="h-3 w-3" />
                      )}
                      {msg.role === 'user' ? 'You' : 'Texly AI'}
                    </span>
                    <span>{msg.timestamp}</span>
                  </div>
                  <p className="leading-relaxed">{msg.content}</p>
                  {msg.statusNote && (
                    <div className="mt-2 p-2 rounded bg-[#18181C] border border-[#27272A] text-[10px] text-zinc-400 flex items-start gap-1.5 leading-normal">
                      <AlertCircle className="h-3.5 w-3.5 text-[#60A5FA] shrink-0 mt-0.5" />
                      <span>{msg.statusNote}</span>
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* Attached Files Bar */}
      {attachedFiles.length > 0 && (
        <div
          className="px-3 py-1.5 bg-[var(--bg-main)] border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-1.5 shrink-0"
          data-testid="ai-attached-files-bar"
        >
          <span className="text-[10px] text-[var(--text-muted)] mr-1">Attached:</span>
          {attachedFiles.map((file) => (
            <span
              key={file.id}
              data-testid={`ai-attachment-chip-${file.id}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent-blue-subtle)] border border-[var(--accent-blue)]/40 text-[11px] text-white font-mono max-w-[180px]"
            >
              <span className="truncate">{file.path}</span>
              <button
                type="button"
                onClick={() => toggleAttachedFile(file)}
                className="text-zinc-300 hover:text-white cursor-pointer"
                aria-label={`Remove ${file.name}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Composer Bar (~56px high) */}
      <div
        className={cn(
          'p-2 bg-[var(--bg-surface)] flex items-center gap-2 shrink-0 border-t border-[var(--border-subtle)] relative',
          !isExpanded && 'h-14',
        )}
        data-testid="ai-composer-bar"
      >
        <input
          ref={fileUploadInputRef}
          type="file"
          multiple
          accept=".tex,.bib,.sty,.cls,.bst,.txt,.md,.csv,.png,.jpg,.jpeg,.gif,.webp,.pdf,.eps,.svg,.ttf,.otf"
          onChange={(e) => void handleUploadFiles(e)}
          aria-label="Upload file to project"
          className="hidden"
          data-testid="ai-file-upload-input"
        />
        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 flex items-center gap-1.5">
          {/* Attachments / Context (+) button */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={handleOpenContextPopover}
              className={cn(
                'h-8 w-8 rounded-[var(--radius-md)] flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] relative',
                attachedFiles.length > 0
                  ? 'text-[#60A5FA] bg-[var(--accent-blue-subtle)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]',
              )}
              title="Configure Document Context & Attach Files"
              aria-label="View active document context"
              aria-haspopup="dialog"
              aria-expanded={isContextPopoverOpen}
              data-testid="ai-add-context-button"
            >
              <Paperclip className="h-4 w-4" />
              {attachedFiles.length > 0 && (
                <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[var(--accent-blue)] text-[9px] font-semibold text-white flex items-center justify-center">
                  {attachedFiles.length}
                </span>
              )}
            </button>

            {/* Context Popover Card */}
            {isContextPopoverOpen && (
              <div
                role="dialog"
                aria-label="Document context details"
                className="absolute bottom-full left-0 mb-2 w-72 p-3 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-[var(--radius-lg)] shadow-2xl z-40 text-xs animate-in fade-in space-y-2.5"
                data-testid="ai-context-popover"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)] text-xs">
                    Document Context
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsContextPopoverOpen(false)}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    aria-label="Close context"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-1">
                  <div className="flex items-center gap-1.5 text-[var(--text-primary)] font-mono text-[11px] truncate">
                    <FileCode className="h-3.5 w-3.5 text-[var(--accent-blue-hover)] shrink-0" />
                    <span className="truncate">{displayPath}</span>
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    Revision:{' '}
                    <span className="font-mono text-[var(--text-secondary)]">
                      {displayRevision}
                    </span>
                  </div>
                </div>

                {isBackendConnected && (
                  <div className="space-y-1.5">
                    <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)] font-semibold">
                      Edit Scope
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'selection', label: 'Selection' },
                          { id: 'section', label: 'Section' },
                          { id: 'file', label: 'Full File' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`ai-scope-${opt.id}`}
                          onClick={() => setScopeKind(opt.id)}
                          className={cn(
                            'px-2 py-1 rounded-[var(--radius-sm)] text-[11px] border transition-colors cursor-pointer',
                            scopeKind === opt.id
                              ? 'bg-[var(--accent-blue-subtle)] border-[var(--accent-blue)] text-white'
                              : 'bg-[var(--bg-main)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {diagnostics.length > 0 && (
                      <label className="flex items-center gap-2 pt-1 text-[11px] text-[var(--text-secondary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeCompileErrors}
                          onChange={(e) => setIncludeCompileErrors(e.target.checked)}
                          className="rounded border-[var(--border-default)] bg-[var(--bg-main)] text-[var(--accent-blue)]"
                        />
                        Include compile diagnostics ({diagnostics.length})
                      </label>
                    )}

                    {/* Upload & Attach Files to Project */}
                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)] font-semibold">
                          Project Attachments
                        </span>
                        <button
                          type="button"
                          disabled={isUploadingFile}
                          onClick={() => fileUploadInputRef.current?.click()}
                          data-testid="ai-upload-file-button"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white text-[10px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isUploadingFile ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Upload className="h-3 w-3" />
                          )}
                          Upload to Project
                        </button>
                      </div>

                      {uploadError && (
                        <div className="text-[10px] text-red-400 bg-red-950/40 border border-red-800/40 rounded px-2 py-1">
                          {uploadError}
                        </div>
                      )}

                      {projectFiles.filter((f) => f.id !== document?.id).length > 0 && (
                        <div className="max-h-28 overflow-y-auto space-y-1 pr-0.5">
                          {projectFiles
                            .filter((f) => f.id !== document?.id)
                            .map((pf) => {
                              const isAttached = attachedFiles.some((af) => af.id === pf.id);
                              return (
                                <button
                                  key={pf.id}
                                  type="button"
                                  onClick={() => toggleAttachedFile(pf)}
                                  data-testid={`ai-attach-file-${pf.id}`}
                                  className={cn(
                                    'w-full flex items-center justify-between px-2 py-1 rounded-[var(--radius-sm)] text-[11px] border text-left transition-colors cursor-pointer',
                                    isAttached
                                      ? 'bg-[var(--accent-blue-subtle)] border-[var(--accent-blue)] text-white'
                                      : 'bg-[var(--bg-main)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                                  )}
                                >
                                  <span className="truncate font-mono">{pf.path}</span>
                                  {isAttached && (
                                    <Check className="h-3 w-3 text-[#60A5FA] shrink-0 ml-1" />
                                  )}
                                </button>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <p className="text-[10px] text-[var(--text-muted)]">
                  Proposals never overwrite your document until you review and accept them.
                </p>
              </div>
            )}
          </div>

          {/* Model Selector Dropdown Trigger */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsModelMenuOpen((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={isModelMenuOpen}
              className="h-8 px-2 rounded-[var(--radius-md)] bg-[var(--bg-main)] border border-[var(--border-default)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
              title="Select AI Model"
              data-testid="ai-model-selector"
            >
              <span className="truncate max-w-[85px] sm:max-w-[120px]">{selectedModel.name}</span>
              <ChevronDown className="h-3 w-3 text-[var(--text-muted)]" />
            </button>

            {isModelMenuOpen && (
              <div
                role="listbox"
                aria-label="Available AI models"
                className="absolute bottom-full left-0 mb-1 w-56 max-h-64 overflow-y-auto bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-[var(--radius-md)] shadow-2xl py-1 z-40 text-xs animate-in fade-in"
                data-testid="ai-model-dropdown"
              >
                {modelOptions.map((model) => (
                  <button
                    key={model.id}
                    type="button"
                    role="option"
                    aria-selected={selectedModel.id === model.id}
                    onClick={() => {
                      setSelectedModelId(model.id);
                      setIsModelMenuOpen(false);
                    }}
                    className="w-full px-2.5 py-1.5 flex items-center justify-between text-left hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="font-medium text-[var(--text-primary)] truncate">
                        {model.name}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">{model.tag}</div>
                    </div>
                    {selectedModel.id === model.id && (
                      <Check className="h-3.5 w-3.5 text-[var(--accent-blue-hover)] shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Prompt Input Field */}
          <div className="relative flex-1">
            <input
              ref={inputRef}
              type="text"
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              placeholder={
                isExpanded
                  ? 'Ask anything about this document...'
                  : 'Ask AI about this document... (Mod-J to expand)'
              }
              aria-label="AI message input"
              className="w-full h-8 px-3 rounded-[var(--radius-md)] bg-[var(--bg-main)] border border-[var(--border-default)] focus:border-[var(--accent-blue)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-blue)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150"
              data-testid="ai-prompt-input"
            />
          </div>

          {/* Voice Input Button */}
          <button
            type="button"
            onClick={() => setIsMicActive((prev) => !prev)}
            className={cn(
              'h-8 w-8 rounded-[var(--radius-md)] flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]',
              isMicActive
                ? 'bg-[#3b1216] text-[var(--status-error)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]',
            )}
            title="Voice Input (Dictation)"
            aria-label="Voice input"
            data-testid="ai-voice-button"
          >
            <Mic className="h-4 w-4" />
          </button>

          {/* Blue Ask AI Button */}
          <button
            type="submit"
            disabled={!inputPrompt.trim() || isGenerating}
            className={cn(
              'h-8 px-3 rounded-[var(--radius-md)] flex items-center justify-center gap-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]',
              inputPrompt.trim() && !isGenerating
                ? 'bg-[var(--accent-blue)] text-white hover:bg-[var(--accent-blue-hover)]'
                : 'bg-[var(--accent-blue)]/50 text-white/60 cursor-not-allowed',
            )}
            title="Ask AI"
            aria-label="Ask AI"
            data-testid="ai-send-button"
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">Ask AI</span>
          </button>

          {/* Toggle Expand Button (in collapsed bar) */}
          {!isExpanded && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="h-8 w-8 rounded-[var(--radius-md)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150 cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
              title="Expand AI Assistant (Mod-J)"
              aria-label="Expand AI assistant"
              data-testid="expand-ai-panel-button"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>

      {/* Diff Review Modal */}
      {isDiffModalOpen && activeProposal && (
        <AiDiffReview
          proposal={activeProposal}
          baseContent={ai.getBaseContentForProposal(activeProposal)}
          documentPath={displayPath}
          currentDocumentRevision={displayRevision}
          isResolving={ai.isResolving}
          conflictWarning={ai.conflictWarning}
          onAccept={async (prop) => {
            const ok = await ai.acceptProposal(prop);
            if (ok) {
              setIsDiffModalOpen(false);
            }
          }}
          onReject={async (id) => {
            const ok = await ai.rejectProposal(id);
            if (ok) {
              setIsDiffModalOpen(false);
            }
          }}
          onClose={() => setIsDiffModalOpen(false)}
          onRefreshDocument={onReloadDocument}
          onNavigateToLine={onNavigateToLine}
        />
      )}
    </div>
  );
}
