'use client';

import React, { useState } from 'react';
import {
  Files,
  Sparkles,
  PanelLeftClose,
  Plus,
  Command,
  ChevronDown,
  Settings,
  LogOut,
  MessageSquare,
  Check,
} from 'lucide-react';
import { TexlyLogo } from '@/components/common/texly-logo';
import { FileExplorer } from '@/components/editor/file-explorer/file-explorer';
import { DocumentOutline } from '@/components/sidebar/document-outline';
import { useAuthStore } from '@/stores/auth.store';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ProjectFileDTO } from '@texly/shared';

export interface WorkspaceSidebarProps {
  projectId: string;
  projectName?: string | undefined;
  documentContent?: string | undefined;
  onNavigateToLine?: ((line: number) => void) | undefined;
  onToggleCollapse?: (() => void) | undefined;
  onFileSelect?: ((file: ProjectFileDTO) => void) | undefined;
  className?: string | undefined;
}

export function WorkspaceSidebar({
  projectId,
  projectName = 'Document',
  documentContent = '',
  onNavigateToLine,
  onToggleCollapse,
  onFileSelect,
  className = '',
}: WorkspaceSidebarProps) {
  const [activeTab, setActiveTab] = useState<'files' | 'chats'>('files');
  const [isWorkspaceMenuOpen, setIsWorkspaceMenuOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);

  const user = useAuthStore((state) => state.user);
  const workspaces = useAuthStore((state) => state.workspaces);
  const plan = useAuthStore((state) => state.plan) || 'PRO';
  const clearSession = useAuthStore((state) => state.clearSession);

  const activeWorkspace = workspaces[0];
  const activeWorkspaceName = activeWorkspace?.name || 'Personal Workspace';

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

  return (
    <aside
      className={cn(
        'flex flex-col h-full bg-[#050807] border-r border-[#003D30]/40 text-zinc-300 select-none overflow-hidden',
        className,
      )}
      data-testid="workspace-sidebar"
      aria-label="Sidebar"
    >
      {/* 1. Brand Header */}
      <div className="h-13 px-3 border-b border-[#003D30]/40 flex items-center justify-between shrink-0 bg-[#0A120E]">
        <TexlyLogo size="sm" showText subtitle="IDE" />
        <Button
          size="sm"
          variant="ghost"
          onClick={onToggleCollapse}
          className="h-7 w-7 p-0 text-zinc-400 hover:text-[#00D69A] hover:bg-[#003D30]/40 cursor-pointer"
          title="Collapse Sidebar (Mod-\)"
          aria-label="Collapse sidebar"
          data-testid="sidebar-collapse-button"
        >
          <PanelLeftClose className="h-4 w-4" />
        </Button>
      </div>

      {/* 2. Workspace & Project Selector */}
      <div className="p-2.5 border-b border-[#003D30]/30 bg-[#070D0B] shrink-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsWorkspaceMenuOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md bg-[#0D1915] border border-[#003D30]/50 hover:border-[#00D69A]/30 text-left transition-colors cursor-pointer group"
            data-testid="workspace-switcher"
          >
            <div className="truncate pr-1">
              <div className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold">
                Workspace
              </div>
              <div className="text-xs font-medium text-zinc-200 truncate group-hover:text-[#00D69A] transition-colors">
                {activeWorkspaceName}
              </div>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-zinc-400 shrink-0 group-hover:text-zinc-200" />
          </button>

          {/* Workspace dropdown popover */}
          {isWorkspaceMenuOpen && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-[#0A120E] border border-[#003D30] rounded-md shadow-xl py-1 z-30 text-xs">
              <div className="px-2.5 py-1 text-[10px] uppercase font-semibold text-zinc-500 tracking-wider">
                Workspaces
              </div>
              <button
                type="button"
                onClick={() => setIsWorkspaceMenuOpen(false)}
                className="w-full px-2.5 py-1.5 flex items-center justify-between text-zinc-200 hover:bg-[#003D30]/30 hover:text-[#00D69A] text-left cursor-pointer"
              >
                <span>{activeWorkspaceName}</span>
                <Check className="h-3.5 w-3.5 text-[#00D69A]" />
              </button>
            </div>
          )}
        </div>

        {/* Project Selector / Command Palette Trigger */}
        <button
          type="button"
          className="mt-1.5 w-full flex items-center justify-between px-2.5 py-1 rounded bg-transparent hover:bg-[#003D30]/20 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
          title="Switch Project (Mod-K)"
          data-testid="project-selector"
        >
          <div className="flex items-center gap-1.5 truncate">
            <span className="text-[11px] font-medium text-zinc-300 truncate">{projectName}</span>
          </div>
          <div className="flex items-center gap-1 text-[10px] font-mono text-zinc-500 bg-[#003D30]/30 px-1 rounded">
            <Command className="h-2.5 w-2.5" />
            <span>K</span>
          </div>
        </button>
      </div>

      {/* 3. Files vs Chats Switcher Tabs */}
      <div className="px-2.5 pt-2 pb-1.5 flex items-center gap-1 shrink-0 bg-[#050807]">
        <button
          type="button"
          onClick={() => setActiveTab('files')}
          className={cn(
            'flex-1 flex items-center justify-center gap-1.5 py-1 px-2 rounded text-xs font-medium transition-colors cursor-pointer',
            activeTab === 'files'
              ? 'bg-[#003D30]/60 text-[#00D69A] border border-[#00D69A]/30 shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#003D30]/20 border border-transparent',
          )}
          data-testid="tab-files"
        >
          <Files className="h-3.5 w-3.5" />
          <span>Files</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('chats')}
          className={cn(
            'flex-1 flex items-center justify-center gap-1.5 py-1 px-2 rounded text-xs font-medium transition-colors cursor-pointer',
            activeTab === 'chats'
              ? 'bg-[#003D30]/60 text-[#00D69A] border border-[#00D69A]/30 shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#003D30]/20 border border-transparent',
          )}
          data-testid="tab-chats"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>AI Chats</span>
        </button>
      </div>

      {/* 4. Tab Content */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {activeTab === 'files' ? (
          <>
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
          </>
        ) : (
          /* AI Chats Tab Content */
          <div className="flex-1 p-3 flex flex-col text-xs text-zinc-400 overflow-y-auto">
            <button
              type="button"
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md bg-[#003D30]/40 text-[#00D69A] border border-[#00D69A]/30 hover:bg-[#003D30]/60 transition-colors font-medium cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New AI Chat</span>
            </button>
            <div className="mt-4 px-2 py-6 text-center text-zinc-500 text-[11px]">
              <MessageSquare className="h-6 w-6 text-zinc-600 mx-auto mb-2 opacity-50" />
              <p>No previous conversations.</p>
              <p className="mt-1 text-zinc-600">Start an AI session or use the composer below.</p>
            </div>
          </div>
        )}
      </div>

      {/* 5. Account / Profile Popover Chip */}
      <div className="p-2 border-t border-[#003D30]/40 bg-[#070D0B] shrink-0 relative">
        <button
          type="button"
          onClick={() => setIsAccountMenuOpen((prev) => !prev)}
          className="w-full flex items-center justify-between p-1.5 rounded-md hover:bg-[#003D30]/30 transition-colors cursor-pointer group"
          data-testid="account-profile-chip"
        >
          <div className="flex items-center gap-2 truncate">
            <div className="h-7 w-7 rounded-full bg-[#003D30] border border-[#00D69A]/40 flex items-center justify-center text-[#00D69A] font-semibold text-xs shrink-0 shadow-[0_0_8px_rgba(0,214,154,0.2)]">
              {initials}
            </div>
            <div className="truncate text-left">
              <div className="text-xs font-medium text-zinc-200 truncate group-hover:text-[#00D69A] transition-colors">
                {user?.name || user?.email || 'Texly Author'}
              </div>
              <div className="text-[10px] text-zinc-500 truncate">
                {user?.email || 'author@texly.app'}
              </div>
            </div>
          </div>
          <span className="text-[9px] font-semibold tracking-wider px-1.5 py-0.5 rounded bg-[#00D69A]/15 text-[#00D69A] uppercase border border-[#00D69A]/30">
            {plan}
          </span>
        </button>

        {/* Account Menu Popover */}
        {isAccountMenuOpen && (
          <div
            className="absolute bottom-full left-2 right-2 mb-1 bg-[#0A120E] border border-[#003D30] rounded-md shadow-2xl py-1 z-30 text-xs animate-in fade-in slide-in-from-bottom-2"
            data-testid="account-popover-menu"
          >
            <div className="px-3 py-1.5 border-b border-[#003D30]/40">
              <div className="font-semibold text-zinc-200 truncate">
                {user?.name || 'Texly Author'}
              </div>
              <div className="text-[10px] text-zinc-500 truncate">{user?.email}</div>
            </div>
            <a
              href="/settings"
              className="w-full px-3 py-1.5 flex items-center gap-2 text-zinc-300 hover:bg-[#003D30]/30 hover:text-[#00D69A] transition-colors"
            >
              <Settings className="h-3.5 w-3.5 text-zinc-400" />
              <span>Workspace Settings</span>
            </a>
            <button
              type="button"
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
    </aside>
  );
}
