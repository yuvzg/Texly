import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { WorkspaceLayout, useWorkspaceLayout } from '@/components/layout/workspace-layout';

describe('WorkspaceLayout Component', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const defaultProps = {
    headerContent: <div data-testid="test-header">Header</div>,
    sidebarContent: <div data-testid="test-sidebar">Sidebar Content</div>,
    editorContent: <div data-testid="test-editor">Editor Content</div>,
    aiContent: <div data-testid="test-ai">AI Content</div>,
    pdfContent: <div data-testid="test-pdf">PDF Content</div>,
  };

  it('renders root layout container and header', () => {
    render(<WorkspaceLayout {...defaultProps} />);

    expect(screen.getByTestId('workspace-layout-root')).toBeInTheDocument();
    expect(screen.getByTestId('test-header')).toBeInTheDocument();
    expect(screen.getByTestId('desktop-workspace')).toBeInTheDocument();
    expect(screen.getByTestId('tablet-workspace')).toBeInTheDocument();
    expect(screen.getByTestId('mobile-workspace')).toBeInTheDocument();
  });

  it('handles mobile bottom navigation tab switching', () => {
    render(<WorkspaceLayout {...defaultProps} />);

    const navBar = screen.getByTestId('mobile-nav-bar');
    expect(navBar).toBeInTheDocument();

    // Default mobile tab is 'editor'
    expect(screen.getByTestId('mobile-tab-editor')).toHaveClass('text-[#60A5FA]');

    // Switch to Files
    fireEvent.click(screen.getByTestId('mobile-tab-files'));
    expect(screen.getByTestId('mobile-tab-files')).toHaveClass('text-[#60A5FA]');

    // Switch to AI
    fireEvent.click(screen.getByTestId('mobile-tab-ai'));
    expect(screen.getByTestId('mobile-tab-ai')).toHaveClass('text-[#60A5FA]');

    // Switch to PDF
    fireEvent.click(screen.getByTestId('mobile-tab-pdf'));
    expect(screen.getByTestId('mobile-tab-pdf')).toHaveClass('text-[#60A5FA]');
  });

  it('opens and closes tablet drawer', () => {
    render(<WorkspaceLayout {...defaultProps} />);

    const openDrawerBtn = screen.getByTestId('tablet-open-drawer-button');
    fireEvent.click(openDrawerBtn);

    expect(screen.getByTestId('tablet-drawer-content')).toBeInTheDocument();

    // Click backdrop closes drawer
    fireEvent.click(screen.getByTestId('tablet-drawer-backdrop'));
    expect(screen.queryByTestId('tablet-drawer-content')).not.toBeInTheDocument();
  });

  it('listens for keyboard shortcuts Mod-\\ and Mod-Alt-P', () => {
    render(<WorkspaceLayout {...defaultProps} />);

    // Test that keydown does not throw errors
    fireEvent.keyDown(window, { key: '\\', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'p', ctrlKey: true, altKey: true });
  });

  it('toggles right PDF panel collapse/expand via context and expand button', () => {
    function RightPanelCollapseProbe() {
      const ctx = useWorkspaceLayout();
      return (
        <button type="button" onClick={() => ctx?.togglePdf()} data-testid="probe-pdf-collapse">
          {ctx?.isPdfCollapsed ? 'Collapsed' : 'Expanded'}
        </button>
      );
    }

    render(<WorkspaceLayout {...defaultProps} pdfContent={<RightPanelCollapseProbe />} />);

    expect(screen.queryByTestId('pdf-expand-button')).not.toBeInTheDocument();

    const collapseTriggers = screen.getAllByTestId('probe-pdf-collapse');
    fireEvent.click(collapseTriggers[collapseTriggers.length - 1]!);

    const expandBtn = screen.getByTestId('pdf-expand-button');
    expect(expandBtn).toBeInTheDocument();

    fireEvent.click(expandBtn);
    expect(screen.queryByTestId('pdf-expand-button')).not.toBeInTheDocument();
  });
});
