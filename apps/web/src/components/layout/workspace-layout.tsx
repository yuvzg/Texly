'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { ImperativePanelHandle } from 'react-resizable-panels';
import {
  PanelLeft,
  PanelLeftClose,
  PanelRight,
  PanelRightClose,
  Files,
  Code2,
  Sparkles,
  FileText,
  X,
  Menu,
} from 'lucide-react';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type MobileWorkspaceTab = 'files' | 'editor' | 'ai' | 'pdf';

export interface WorkspaceLayoutProps {
  sidebarContent: React.ReactNode;
  editorContent: React.ReactNode;
  aiContent?: React.ReactNode;
  pdfContent: React.ReactNode;
  headerContent?: React.ReactNode;
  isSidebarCollapsed?: boolean;
  isPdfCollapsed?: boolean;
  onToggleSidebar?: () => void;
  onTogglePdf?: () => void;
  className?: string;
}

export function WorkspaceLayout({
  sidebarContent,
  editorContent,
  aiContent,
  pdfContent,
  headerContent,
  className = '',
}: WorkspaceLayoutProps) {
  // Panel handles for react-resizable-panels
  const sidebarPanelRef = useRef<ImperativePanelHandle>(null);
  const pdfPanelRef = useRef<ImperativePanelHandle>(null);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isPdfCollapsed, setIsPdfCollapsed] = useState(false);

  // Tablet drawer state
  const [isTabletDrawerOpen, setIsTabletDrawerOpen] = useState(false);

  // Mobile active tab ('files' | 'editor' | 'ai' | 'pdf')
  const [mobileTab, setMobileTab] = useState<MobileWorkspaceTab>('editor');

  // Keyboard shortcut handlers (Mod-\ for sidebar, Mod-Alt-P for PDF)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        const panel = sidebarPanelRef.current;
        if (panel) {
          try {
            if (panel.isCollapsed()) {
              panel.expand();
              setIsSidebarCollapsed(false);
            } else {
              panel.collapse();
              setIsSidebarCollapsed(true);
            }
          } catch {
            setIsSidebarCollapsed((prev) => !prev);
          }
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.altKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        const panel = pdfPanelRef.current;
        if (panel) {
          try {
            if (panel.isCollapsed()) {
              panel.expand();
              setIsPdfCollapsed(false);
            } else {
              panel.collapse();
              setIsPdfCollapsed(true);
            }
          } catch {
            setIsPdfCollapsed((prev) => !prev);
          }
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const toggleSidebar = useCallback(() => {
    const panel = sidebarPanelRef.current;
    if (panel) {
      try {
        if (panel.isCollapsed()) {
          panel.expand();
          setIsSidebarCollapsed(false);
        } else {
          panel.collapse();
          setIsSidebarCollapsed(true);
        }
      } catch {
        setIsSidebarCollapsed((prev) => !prev);
      }
    }
  }, []);

  const togglePdf = useCallback(() => {
    const panel = pdfPanelRef.current;
    if (panel) {
      try {
        if (panel.isCollapsed()) {
          panel.expand();
          setIsPdfCollapsed(false);
        } else {
          panel.collapse();
          setIsPdfCollapsed(true);
        }
      } catch {
        setIsPdfCollapsed((prev) => !prev);
      }
    }
  }, []);

  return (
    <div
      className={cn('h-screen flex flex-col bg-[#050807] overflow-hidden select-none', className)}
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
      <div className="md:hidden flex flex-col flex-1 overflow-hidden" data-testid="mobile-workspace">
        {/* Mobile Viewport */}
        <div className="flex-1 overflow-hidden">
          {mobileTab === 'files' && <div className="h-full">{sidebarContent}</div>}
          {mobileTab === 'editor' && <div className="h-full">{editorContent}</div>}
          {mobileTab === 'ai' && (
            <div className="h-full bg-[#070D0B]">{aiContent || editorContent}</div>
          )}
          {mobileTab === 'pdf' && <div className="h-full">{pdfContent}</div>}
        </div>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          className="h-14 bg-[#0A120E] border-t border-[#003D30]/40 flex items-center justify-around px-2 shrink-0 z-20"
          aria-label="Mobile workspace navigation"
          data-testid="mobile-nav-bar"
        >
          <button
            type="button"
            onClick={() => setMobileTab('files')}
            className={cn(
              'flex flex-col items-center justify-center gap-1 py-1 px-3 rounded-md transition-colors cursor-pointer text-[10px]',
              mobileTab === 'files'
                ? 'text-[#00D69A] font-semibold'
                : 'text-zinc-400 hover:text-zinc-200',
            )}
            data-testid="mobile-tab-files"
          >
            <Files className="h-4 w-4" />
            <span>Files</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('editor')}
            className={cn(
              'flex flex-col items-center justify-center gap-1 py-1 px-3 rounded-md transition-colors cursor-pointer text-[10px]',
              mobileTab === 'editor'
                ? 'text-[#00D69A] font-semibold'
                : 'text-zinc-400 hover:text-zinc-200',
            )}
            data-testid="mobile-tab-editor"
          >
            <Code2 className="h-4 w-4" />
            <span>Editor</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('ai')}
            className={cn(
              'flex flex-col items-center justify-center gap-1 py-1 px-3 rounded-md transition-colors cursor-pointer text-[10px]',
              mobileTab === 'ai'
                ? 'text-[#00D69A] font-semibold'
                : 'text-zinc-400 hover:text-zinc-200',
            )}
            data-testid="mobile-tab-ai"
          >
            <Sparkles className="h-4 w-4" />
            <span>AI</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('pdf')}
            className={cn(
              'flex flex-col items-center justify-center gap-1 py-1 px-3 rounded-md transition-colors cursor-pointer text-[10px]',
              mobileTab === 'pdf'
                ? 'text-[#00D69A] font-semibold'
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
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex"
            onClick={() => setIsTabletDrawerOpen(false)}
            data-testid="tablet-drawer-backdrop"
          >
            <div
              className="w-72 h-full bg-[#050807] shadow-2xl relative"
              onClick={(e) => e.stopPropagation()}
              data-testid="tablet-drawer-content"
            >
              <div className="absolute top-3 right-3 z-50">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setIsTabletDrawerOpen(false)}
                  className="h-7 w-7 p-0 text-zinc-400 hover:text-white"
                  title="Close sidebar"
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
          <div className="h-8 px-3 bg-[#0A120E] border-b border-[#003D30]/40 flex items-center justify-between text-xs text-zinc-400 shrink-0">
            <button
              type="button"
              onClick={() => setIsTabletDrawerOpen(true)}
              className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#0D1915] border border-[#003D30] text-[#00D69A] hover:bg-[#003D30]/30 transition-colors text-xs font-medium cursor-pointer"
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
        className="hidden xl:flex flex-1 overflow-hidden"
        data-testid="desktop-workspace"
      >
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
            onCollapse={() => setIsSidebarCollapsed(true)}
            onExpand={() => setIsSidebarCollapsed(false)}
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
            onCollapse={() => setIsPdfCollapsed(true)}
            onExpand={() => setIsPdfCollapsed(false)}
            className="flex flex-col overflow-hidden"
          >
            {pdfContent}
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
    </div>
  );
}

