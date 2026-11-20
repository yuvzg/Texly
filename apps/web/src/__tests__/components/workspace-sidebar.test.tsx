import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WorkspaceSidebar } from '@/components/sidebar/workspace-sidebar';
import { useAuthStore } from '@/stores/auth.store';

vi.mock('@/components/editor/file-explorer/file-explorer', () => ({
  FileExplorer: ({ projectId }: { projectId: string }) => (
    <div data-testid="mocked-file-explorer">File Explorer for {projectId}</div>
  ),
}));

describe('WorkspaceSidebar Component', () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const renderWithProviders = (ui: React.ReactElement) => {
    return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
  };

  beforeEach(() => {
    useAuthStore.getState().setSession({
      user: {
        id: 'user-1',
        email: 'alice@texly.app',
        name: 'Alice Johnson',
        emailVerified: true,
      },
      workspaces: [
        {
          id: 'ws-1',
          name: 'Research Team',
          slug: 'research-team',
          role: 'OWNER',
          isPersonal: false,
        },
      ],
      settings: {
        userId: 'user-1',
        theme: 'dark',
        editorFontSize: 14,
        keymap: 'default',
        defaultModelId: 'claude-3-5-sonnet',
        autoCompile: true,
        layout: {},
        updatedAt: new Date().toISOString(),
      },
      plan: 'PRO',
    });
  });

  it('renders sidebar structure, Texly logo, and collapse button', () => {
    const onToggleCollapse = vi.fn();
    renderWithProviders(
      <WorkspaceSidebar
        projectId="p-1"
        projectName="Quantum Paper"
        onToggleCollapse={onToggleCollapse}
      />,
    );

    expect(screen.getByTestId('workspace-sidebar')).toBeInTheDocument();
    expect(screen.getByText('Texly')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-collapse-button')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('sidebar-collapse-button'));
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);
  });

  it('renders workspace selector and command palette project switcher', () => {
    renderWithProviders(<WorkspaceSidebar projectId="p-1" projectName="Quantum Paper" />);

    expect(screen.getByTestId('workspace-switcher')).toHaveTextContent('Research Team');
    expect(screen.getByTestId('project-selector')).toHaveTextContent('Quantum Paper');
  });

  it('switches between Files and AI Chats tabs', () => {
    renderWithProviders(<WorkspaceSidebar projectId="p-1" />);

    // Files tab active by default
    expect(screen.getByTestId('mocked-file-explorer')).toBeInTheDocument();
    expect(screen.getByTestId('document-outline')).toBeInTheDocument();

    // Switch to AI Chats
    const chatsTab = screen.getByTestId('tab-chats');
    fireEvent.click(chatsTab);

    expect(screen.queryByTestId('mocked-file-explorer')).not.toBeInTheDocument();
    expect(screen.getByText('New AI Conversation')).toBeInTheDocument();

    // Switch back to Files
    const filesTab = screen.getByTestId('tab-files');
    fireEvent.click(filesTab);
    expect(screen.getByTestId('mocked-file-explorer')).toBeInTheDocument();
  });

  it('renders user account chip with initials and plan badge', () => {
    renderWithProviders(<WorkspaceSidebar projectId="p-1" />);

    const chip = screen.getByTestId('account-profile-chip');
    expect(chip).toHaveTextContent('Alice Johnson');
    expect(chip).toHaveTextContent('PRO');
    expect(chip).toHaveTextContent('AJ'); // Initials

    // Click chip opens popover
    fireEvent.click(chip);
    expect(screen.getByTestId('account-popover-menu')).toBeInTheDocument();
    expect(screen.getByText('Workspace Settings')).toBeInTheDocument();
    expect(screen.getByText('Sign Out')).toBeInTheDocument();
  });
});
