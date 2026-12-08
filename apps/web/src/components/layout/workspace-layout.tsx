'use client';

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import type { ImperativePanelHandle } from 'react-resizable-panels';
import {
  Files,
  Code2,
  Sparkles,
  FileText,
  X,
  Menu,
  PanelLeftOpen,
  PanelRightOpen,
} from 'lucide-react';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable';
import { Button } from '@/components/ui/button';
import { useWorkspacePreferences } from '@/hooks/use-workspace-preferences';
import { cn } from '@/lib/utils';

export type MobileWorkspaceTab = 'files' | 'editor' | 'ai' | 'pdf';

interface WorkspaceLayoutContextValue {
  toggleSidebar: () => void;
  isSidebarCollapsed: boolean;
  togglePdf: () => void;
  isPdfCollapsed: boolean;
}

const WorkspaceLayoutContext = createContext<WorkspaceLayoutContextValue | null>(null);

export function useWorkspaceLayout(): WorkspaceLayoutContextValue | null {
  return useContext(WorkspaceLayoutContext);
}

export interface WorkspaceLayoutProps {
  sidebarContent: React.ReactNode;
  editorContent: React.ReactNode;
  aiContent?: React.ReactNode;
  pdfContent: React.ReactNode;
  headerContent?: React.ReactNode;
  activeMobileTab?: MobileWorkspaceTab | undefined;
  onMobileTabChange?: ((tab: MobileWorkspaceTab) => void) | undefined;
  className?: string | undefined;
}

export function WorkspaceLayout({
  sidebarContent,
  editorContent,
  aiContent,
  pdfContent,
  headerContent,
  activeMobileTab,
  onMobileTabChange,
  className = '',
}: WorkspaceLayoutProps) {
  // Panel handles for react-resizable-panels
  const sidebarPanelRef = useRef<ImperativePanelHandle>(null);
  const pdfPanelRef = useRef<ImperativePanelHandle>(null);

  // Tablet drawer state and focus restoration trigger
  const [isTabletDrawerOpen, setIsTabletDrawerOpen] = useState(false);
  const drawerTriggerRef = useRef<HTMLButtonElement>(null);

  // Workspace preferences persistence
  const {
    preferences,
    isHydrated,
    setSidebarCollapsed,
    setPdfCollapsed,
    setMobileTab: persistMobileTab,
  } = useWorkspacePreferences();

  // Internal vs controlled mobile tab
  const [internalMobileTab, setInternalMobileTab] = useState<MobileWorkspaceTab>('editor');
  const currentMobileTab =
    activeMobileTab ?? (isHydrated ? preferences.mobileTab : internalMobileTab);

  const handleMobileTabSelect = (tab: MobileWorkspaceTab) => {
    setInternalMobileTab(tab);
    persistMobileTab(tab);
    onMobileTabChange?.(tab);
  };

  // Keyboard shortcut handlers (Mod-\ for sidebar, Mod-Alt-P for PDF, Escape for drawer)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        toggleSidebar();
      } else if ((e.metaKey || e.ctrlKey) && e.altKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        togglePdf();
      } else if (e.key === 'Escape') {
        if (isTabletDrawerOpen) {
          setIsTabletDrawerOpen(false);
          drawerTriggerRef.current?.focus();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTabletDrawerOpen]);

  const toggleSidebar = useCallback(() => {
    const panel = sidebarPanelRef.current;
    if (panel) {
      try {
        if (panel.isCollapsed()) {
          panel.expand();
          setSidebarCollapsed(false);
        } else {
          panel.collapse();
          setSidebarCollapsed(true);
        }
      } catch {
        setSidebarCollapsed(!preferences.isSidebarCollapsed);
      }
    }
  }, [preferences.isSidebarCollapsed, setSidebarCollapsed]);

  const togglePdf = useCallback(() => {
    const panel = pdfPanelRef.current;
    if (panel) {
      try {
        if (panel.isCollapsed()) {
          panel.expand();
          setPdfCollapsed(false);
        } else {
          panel.collapse();
          setPdfCollapsed(true);
        }
      } catch {
        setPdfCollapsed(!preferences.isPdfCollapsed);
      }
    }
  }, [preferences.isPdfCollapsed, setPdfCollapsed]);

  return (
    <WorkspaceLayoutContext.Provider
      value={{
        toggleSidebar,
        isSidebarCollapsed: preferences.isSidebarCollapsed,
        togglePdf,
        isPdfCollapsed: preferences.isPdfCollapsed,
      }}
    >
      <div
        className={cn(
          'h-screen flex flex-col bg-[var(--bg-main)] overflow-hidden select-none',
          className,
        )}
        data-testid="workspace-layout-root"
      >
        {/* Top Header Row (if supplied) */}
        {headerContent && (
          <div className="shrink-0 z-30" data-testid="workspace-header-container">
            {headerContent}
          </div>
        )}

        {/* ============================================================ */}
        {/* 1. Mobile Layout (< 768px): Single-Column with Tab Switcher */}
        {/* ============================================================ */}
        <div
          className="md:hidden flex flex-col flex-1 overflow-hidden"
          data-testid="mobile-workspace"
        >
          {/* Mobile Viewport */}
          <div className="flex-1 overflow-hidden">
            {currentMobileTab === 'files' && <div className="h-full">{sidebarContent}</div>}
            {currentMobileTab === 'editor' && <div className="h-full">{editorContent}</div>}
            {currentMobileTab === 'ai' && (
              <div className="h-full bg-[var(--bg-main)]">{aiContent || editorContent}</div>
            )}
            {currentMobileTab === 'pdf' && <div className="h-full">{pdfContent}</div>}
          </div>

          {/* Mobile Bottom Navigation Bar */}
          <nav
            className="h-14 bg-[var(--bg-secondary)] border-t border-[var(--border-subtle)] flex items-center justify-around px-2 shrink-0 z-20"
            aria-label="Mobile workspace navigation"
            data-testid="mobile-nav-bar"
          >
            <button
              type="button"
              onClick={() => handleMobileTabSelect('files')}
              className={cn(
                'flex flex-col items-center justify-center gap-1 py-1 px-3 rounded-md transition-colors cursor-pointer text-[10px] focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none',
                currentMobileTab === 'files'
                  ? 'text-[#60A5FA] font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
              data-testid="mobile-tab-files"
            >
              <Files className="h-4 w-4" />
              <span>Files</span>
            </button>
            <button
              type="button"
              onClick={() => handleMobileTabSelect('editor')}
              className={cn(
                'flex flex-col items-center justify-center gap-1 py-1 px-3 rounded-md transition-colors cursor-pointer text-[10px] focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none',
                currentMobileTab === 'editor'
                  ? 'text-[#60A5FA] font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
              data-testid="mobile-tab-editor"
            >
              <Code2 className="h-4 w-4" />
              <span>Editor</span>
            </button>
            <button
              type="button"
              onClick={() => handleMobileTabSelect('ai')}
              className={cn(
                'flex flex-col items-center justify-center gap-1 py-1 px-3 rounded-md transition-colors cursor-pointer text-[10px] focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none',
                currentMobileTab === 'ai'
                  ? 'text-[#60A5FA] font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
              data-testid="mobile-tab-ai"
            >
              <Sparkles className="h-4 w-4" />
              <span>AI</span>
            </button>
            <button
              type="button"
              onClick={() => handleMobileTabSelect('pdf')}
              className={cn(
                'flex flex-col items-center justify-center gap-1 py-1 px-3 rounded-md transition-colors cursor-pointer text-[10px] focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:outline-none',
                currentMobileTab === 'pdf'
                  ? 'text-[#60A5FA] font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
              data-testid="mobile-tab-pdf"
            >
              <FileText className="h-4 w-4" />
              <span>PDF</span>
            </button>
          </nav>
        </div>

        {/* ============================================================ */}
        {/* 2. Tablet Layout (768px - 1279px): Collapsible Drawer + Split */}
        {/* ============================================================ */}
        <div
          className="hidden md:flex xl:hidden flex-1 overflow-hidden relative"
          data-testid="tablet-workspace"
        >
          {/* Tablet Slide-out Drawer */}
          {isTabletDrawerOpen && (
            <div
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex animate-in fade-in"
              onClick={() => {
                setIsTabletDrawerOpen(false);
                drawerTriggerRef.current?.focus();
              }}
              data-testid="tablet-drawer-backdrop"
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Project files drawer"
                className="w-72 h-full bg-[var(--bg-main)] border-r border-[var(--border-subtle)] shadow-2xl relative"
                onClick={(e) => e.stopPropagation()}
                data-testid="tablet-drawer-content"
              >
                <div className="absolute top-3 right-3 z-50">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setIsTabletDrawerOpen(false);
                      drawerTriggerRef.current?.focus();
                    }}
                    className="h-7 w-7 p-0 text-zinc-400 hover:text-white cursor-pointer focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                    title="Close sidebar drawer"
                    aria-label="Close sidebar drawer"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                {sidebarContent}
              </div>
            </div>
          )}

          {/* Tablet Main Split: Editor and PDF */}
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Drawer trigger button on tablet */}
            <div className="h-8 px-3 bg-[var(--bg-secondary)] border-b border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)] shrink-0">
              <button
                ref={drawerTriggerRef}
                type="button"
                onClick={() => setIsTabletDrawerOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={isTabletDrawerOpen}
                className="flex items-center gap-1.5 px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors text-xs font-medium cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] focus-visible:outline-none"
                data-testid="tablet-open-drawer-button"
              >
                <Menu className="h-3.5 w-3.5" />
                <span>Project Files</span>
              </button>
              <span className="text-[11px] text-zinc-500 font-mono">Tablet Mode</span>
            </div>

            <ResizablePanelGroup direction="horizontal" className="flex-1 overflow-hidden">
              <ResizablePanel id="tablet-editor" order={1} defaultSize={55} minSize={30}>
                {editorContent}
              </ResizablePanel>
              <ResizableHandle withHandle />
              <ResizablePanel id="tablet-pdf" order={2} defaultSize={45} minSize={25}>
                {pdfContent}
              </ResizablePanel>
            </ResizablePanelGroup>
          </div>
        </div>

        {/* ============================================================ */}
        {/* 3. Desktop Three-Panel Resizable Layout (>= 1280px / xl)   */}
        {/* ============================================================ */}
        <div
          className="hidden xl:flex flex-1 overflow-hidden relative"
          data-testid="desktop-workspace"
        >
          {preferences.isSidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              title="Expand Sidebar (Mod-\)"
              aria-label="Expand sidebar"
              data-testid="sidebar-expand-button"
              className="absolute left-2 top-2 z-30 h-7 w-7 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] flex items-center justify-center shadow-lg hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
          {preferences.isPdfCollapsed && (
            <button
              type="button"
              onClick={togglePdf}
              title="Expand Preview Panel (Mod-Alt-P)"
              aria-label="Expand right panel"
              data-testid="pdf-expand-button"
              className="absolute right-2 top-2 z-30 h-7 w-7 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] flex items-center justify-center shadow-lg hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
            >
              <PanelRightOpen className="h-4 w-4" />
            </button>
          )}
          <ResizablePanelGroup
            direction="horizontal"
            autoSaveId="texly-desktop-3panel-workspace-v1"
            className="flex-1 overflow-hidden"
          >
            {/* Left Panel: Sidebar (15% default, min ~200px / 12%, collapsible to 0) */}
            <ResizablePanel
              ref={sidebarPanelRef}
              id="workspace-sidebar-panel"
              order={1}
              defaultSize={15}
              minSize={12}
              maxSize={28}
              collapsible={true}
              onCollapse={() => setSidebarCollapsed(true)}
              onExpand={() => setSidebarCollapsed(false)}
              className="flex flex-col overflow-hidden"
            >
              {sidebarContent}
            </ResizablePanel>

            <ResizableHandle withHandle />

            {/* Center Panel: Editor Column (50% default, min 30%) */}
            <ResizablePanel
              id="workspace-editor-panel"
              order={2}
              defaultSize={50}
              minSize={30}
              className="flex flex-col overflow-hidden"
            >
              {editorContent}
            </ResizablePanel>

            <ResizableHandle withHandle />

            {/* Right Panel: PDF Preview (35% default, min 20%, maxSize 60%, collapsible to 0) */}
            <ResizablePanel
              ref={pdfPanelRef}
              id="workspace-pdf-panel"
              order={3}
              defaultSize={35}
              minSize={20}
              maxSize={60}
              collapsible={true}
              onCollapse={() => setPdfCollapsed(true)}
              onExpand={() => setPdfCollapsed(false)}
              className="flex flex-col overflow-hidden"
            >
              {pdfContent}
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      </div>
    </WorkspaceLayoutContext.Provider>
  );
}
