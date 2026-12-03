'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  PanelLeftClose,
  Command,
  ChevronDown,
  Settings,
  LogOut,
  Check,
  FolderKanban,
  FileText,
  Sparkles,
  LayoutTemplate,
  History,
} from 'lucide-react';
import { TexlyLogo } from '@/components/common/texly-logo';
import { FileExplorer } from '@/components/editor/file-explorer/file-explorer';
import { DocumentOutline } from '@/components/sidebar/document-outline';
import { ProjectSelectorModal } from '@/components/sidebar/project-selector-modal';
import { NewProjectModal } from '@/components/dashboard/new-project-modal';
import { useAuthStore } from '@/stores/auth.store';
import { useProjects } from '@/hooks/use-projects';
import { useWorkspaceLayout } from '@/components/layout/workspace-layout';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type {
  ProjectFileDTO,
  ProjectDTO,
  AuthWorkspaceSummaryDTO,
} from '@texly/shared';

export interface WorkspaceSidebarProps {
  projectId: string;
  projectName?: string | undefined;
  documentContent?: string | undefined;
  onNavigateToLine?: ((line: number) => void) | undefined;
  onToggleCollapse?: (() => void) | undefined;
  onFileSelect?: ((file: ProjectFileDTO) => void) | undefined;
  onSelectProject?: ((projectId: string) => void) | undefined;
  activeTab?: ('files' | 'chats') | undefined;
  onTabChange?: ((tab: 'files' | 'chats') => void) | undefined;
  className?: string | undefined;
}

export function WorkspaceSidebar({
  projectId,
  projectName = 'Document',
  documentContent = '',
  onNavigateToLine,
  onToggleCollapse,
  onFileSelect,
  onSelectProject,
  activeTab: controlledTab,
  onTabChange,
  className = '',
}: WorkspaceSidebarProps) {
  const [internalTab, setInternalTab] = useState<'files' | 'chats'>('files');
  const activeTab = controlledTab ?? internalTab;

  const [isWorkspaceMenuOpen, setIsWorkspaceMenuOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [isProjectSelectorOpen, setIsProjectSelectorOpen] = useState(false);
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);

  const user = useAuthStore((state) => state.user);
  const workspaces = useAuthStore((state) => state.workspaces);
  const plan = useAuthStore((state) => state.plan) || 'PRO';
  const clearSession = useAuthStore((state) => state.clearSession);

  // Active workspace state
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | undefined>(
    workspaces[0]?.id,
  );

  useEffect(() => {
    if (!selectedWorkspaceId && workspaces.length > 0) {
      setSelectedWorkspaceId(workspaces[0]?.id);
    }
  }, [workspaces, selectedWorkspaceId]);

  const activeWorkspace =
    workspaces.find((w) => w.id === selectedWorkspaceId) || workspaces[0];
  const activeWorkspaceName = activeWorkspace?.name || 'Personal Workspace';

  // Fetch projects using TanStack Query
  const { data: projects = [], isLoading: isLoadingProjects, error: projectsError } =
    useProjects(selectedWorkspaceId);

  // Global Mod-K shortcut for project switcher
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setIsProjectSelectorOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleTabSelect = (tab: 'files' | 'chats') => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };

  const handleProjectSelected = (newProjectId: string) => {
    if (newProjectId !== projectId) {
      onSelectProject?.(newProjectId);
    }
    setIsProjectSelectorOpen(false);
  };

  // Get user initials
  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : user?.email
      ? user.email.slice(0, 2).toUpperCase()
      : 'TX';

  const layoutCtx = useWorkspaceLayout();
  const handleToggleCollapse = onToggleCollapse ?? layoutCtx?.toggleSidebar;

  return (
    <aside
      className={cn(
        'flex flex-col h-full bg-[var(--bg-main)] border-r border-[var(--border-subtle)] text-[var(--text-secondary)] select-none overflow-hidden',
        className,
      )}
      data-testid="workspace-sidebar"
      aria-label="Sidebar"
    >
      {/* 1. Brand Header */}
      <div className="h-12 px-3 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0 bg-[var(--bg-main)]">
        <TexlyLogo size="sm" showText subtitle="IDE" />
        <Button
          size="sm"
          variant="ghost"
          onClick={handleToggleCollapse}
          className="h-7 w-7 p-0 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] focus-visible:outline-none"
          title="Collapse Sidebar (Mod-\)"
          aria-label="Collapse sidebar"
          data-testid="sidebar-collapse-button"
        >
          <PanelLeftClose className="h-4 w-4" />
        </Button>
      </div>

      {/* 2. Workspace & Project Selector */}
      <div className="p-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] shrink-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsWorkspaceMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={isWorkspaceMenuOpen}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-default)] text-left transition-colors duration-150 cursor-pointer group focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] focus-visible:outline-none"
            data-testid="workspace-switcher"
          >
            <div className="truncate pr-1">
              <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
                Workspace
              </div>
              <div className="text-xs font-medium text-[var(--text-primary)] truncate transition-colors">
                {activeWorkspaceName}
              </div>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0 group-hover:text-[var(--text-primary)]" />
          </button>

          {/* Workspace dropdown popover */}
          {isWorkspaceMenuOpen && (
            <div
              role="menu"
              className="absolute top-full left-0 right-0 mt-1 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-[var(--radius-md)] shadow-xl py-1 z-30 text-xs"
            >
              <div className="px-2.5 py-1 text-[10px] uppercase font-semibold text-[var(--text-muted)] tracking-wider">
                Workspaces
              </div>
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSelectedWorkspaceId(ws.id);
                    setIsWorkspaceMenuOpen(false);
                  }}
                  className="w-full px-2.5 py-1.5 flex items-center justify-between text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] text-left cursor-pointer transition-colors"
                >
                  <span className="truncate">{ws.name}</span>
                  {ws.id === activeWorkspace?.id && (
                    <Check className="h-3.5 w-3.5 text-[var(--accent-blue-hover)] shrink-0" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Project Selector Trigger (opens Command Palette Modal) */}
        <button
          type="button"
          onClick={() => setIsProjectSelectorOpen(true)}
          className="mt-1.5 w-full flex items-center justify-between px-2.5 py-1.5 rounded-[var(--radius-md)] bg-transparent hover:bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] focus-visible:outline-none"
          title="Switch Project (Mod-K)"
          aria-haspopup="dialog"
          aria-expanded={isProjectSelectorOpen}
          data-testid="project-selector"
        >
          <div className="flex items-center gap-1.5 truncate">
            <span className="text-[11px] font-medium text-[var(--text-primary)] truncate">{projectName}</span>
          </div>
          <div className="flex items-center gap-1 text-[10px] font-mono text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-1.5 py-0.5 rounded-[var(--radius-sm)]">
            <Command className="h-2.5 w-2.5" />
            <span>K</span>
          </div>
        </button>
      </div>

      {/* 2b. Compact Workspace Navigation */}
      <nav
        aria-label="Workspace navigation"
        className="px-2 py-2 border-b border-[var(--border-subtle)] space-y-0.5 shrink-0 bg-[var(--bg-main)]"
      >
        <button
          type="button"
          onClick={() => setIsProjectSelectorOpen(true)}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-md)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors duration-150 cursor-pointer text-left"
        >
          <FolderKanban className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
          <span className="truncate">Projects</span>
        </button>
        <div className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-md)] text-xs font-medium text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <FileText className="h-3.5 w-3.5 text-[var(--text-primary)] shrink-0" />
          <span className="truncate">Documents</span>
        </div>
        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(new CustomEvent('texly:toggle-ai'));
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-md)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors duration-150 cursor-pointer text-left"
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
          <span className="truncate">AI Studio</span>
        </button>
        <a
          href="/dashboard"
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-md)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors duration-150"
        >
          <LayoutTemplate className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
          <span className="truncate">Templates</span>
        </a>
        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(new CustomEvent('texly:open-history'));
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-md)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors duration-150 cursor-pointer text-left"
        >
          <History className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
          <span className="truncate">History</span>
        </button>
      </nav>

      {/* 3. Files & Document Outline */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <div
          id="sidebar-panel-files"
          className="flex-1 flex flex-col overflow-hidden"
        >
          {/* File Explorer Tree Area */}
          <div className="flex-1 overflow-hidden">
            <FileExplorer
              projectId={projectId}
              className="h-full border-none"
              {...(onFileSelect ? { onFileSelect } : {})}
            />
          </div>

          {/* Document Outline Accordion at bottom of sidebar */}
          <DocumentOutline
            content={documentContent}
            {...(onNavigateToLine ? { onSelectSection: onNavigateToLine } : {})}
            className="shrink-0"
          />
        </div>
      </div>

      {/* 5. Account / Profile Popover Chip */}
      <div className="p-2 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] shrink-0 relative">
        <button
          type="button"
          onClick={() => setIsAccountMenuOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={isAccountMenuOpen}
          className="w-full flex items-center justify-between p-1.5 rounded-[var(--radius-md)] hover:bg-[var(--bg-surface)] transition-colors duration-150 cursor-pointer group focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] focus-visible:outline-none"
          data-testid="account-profile-chip"
        >
          <div className="flex items-center gap-2 truncate">
            <div className="h-7 w-7 rounded-full bg-[var(--bg-surface)] border border-[var(--border-default)] flex items-center justify-center text-[var(--text-primary)] font-semibold text-xs shrink-0">
              {initials}
            </div>
            <div className="truncate text-left">
              <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                {user?.name || user?.email || 'Texly Author'}
              </div>
              <div className="text-[10px] text-[var(--text-muted)] truncate">
                {user?.email || 'author@texly.app'}
              </div>
            </div>
          </div>
          <span className="text-[9px] font-semibold tracking-wider px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] text-[var(--text-secondary)] uppercase border border-[var(--border-default)]">
            {plan}
          </span>
        </button>

        {/* Account Menu Popover */}
        {isAccountMenuOpen && (
          <div
            role="menu"
            className="absolute bottom-full left-2 right-2 mb-1 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-[var(--radius-md)] shadow-2xl py-1 z-30 text-xs animate-in fade-in slide-in-from-bottom-2"
            data-testid="account-popover-menu"
          >
            <div className="px-3 py-1.5 border-b border-[var(--border-subtle)]">
              <div className="font-semibold text-[var(--text-primary)] truncate">
                {user?.name || 'Texly Author'}
              </div>
              <div className="text-[10px] text-[var(--text-muted)] truncate">{user?.email}</div>
            </div>
            <a
              href="/dashboard/settings"
              role="menuitem"
              className="w-full px-3 py-1.5 flex items-center gap-2 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Settings className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span>Workspace Settings</span>
            </a>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                clearSession();
                window.location.href = '/login';
              }}
              className="w-full px-3 py-1.5 flex items-center gap-2 text-red-400 hover:bg-red-950/30 hover:text-red-300 transition-colors text-left cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5 text-red-400" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </div>

      {/* Project Selector Modal (Command Palette) */}
      <ProjectSelectorModal
        isOpen={isProjectSelectorOpen}
        onClose={() => setIsProjectSelectorOpen(false)}
        projects={projects}
        currentProjectId={projectId}
        onSelectProject={handleProjectSelected}
        onOpenNewProjectModal={() => setIsNewProjectModalOpen(true)}
        isLoading={isLoadingProjects}
        errorMessage={projectsError ? projectsError.message : null}
      />

      {/* New Project Modal (reused from Dashboard) */}
      <NewProjectModal
        isOpen={isNewProjectModalOpen}
        onClose={() => setIsNewProjectModalOpen(false)}
        onSuccess={(created) => {
          setIsNewProjectModalOpen(false);
          handleProjectSelected(created.id);
        }}
        workspaces={workspaces}
        defaultWorkspaceId={selectedWorkspaceId}
      />
    </aside>
  );
}
