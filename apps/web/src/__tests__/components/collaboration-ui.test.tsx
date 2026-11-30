import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PresenceBar } from '@/components/editor/presence-bar';
import { CollaboratorsModal } from '@/components/editor/collaborators-modal';
import * as collabLib from '@/lib/collaboration';

vi.mock('@/lib/collaboration', () => ({
  fetchProjectMembers: vi.fn(),
  fetchProjectInvites: vi.fn(),
  createProjectInvite: vi.fn(),
  updateProjectMemberRole: vi.fn(),
  removeProjectMember: vi.fn(),
  resendProjectInvite: vi.fn(),
  revokeProjectInvite: vi.fn(),
}));

describe('Phase 18: Collaboration UI Components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('PresenceBar shows connection status and active collaborators excluding self', () => {
    const onOpen = vi.fn();
    render(
      <PresenceBar
        currentUserId="u-self"
        activeDocumentId="doc-1"
        connectionStatus="connected"
        onOpenCollaborators={onOpen}
        collaborators={[
          {
            userId: 'u-self',
            displayName: 'Me',
            status: 'online',
            activity: 'editing',
            lastActiveAt: new Date().toISOString(),
          },
          {
            userId: 'u-other',
            displayName: 'Bob Smith',
            documentId: 'doc-1',
            status: 'online',
            activity: 'viewing',
            lastActiveAt: new Date().toISOString(),
          },
        ]}
      />,
    );

    expect(screen.getByTestId('realtime-connection-status')).toHaveTextContent('Live');
    expect(screen.getByTestId('presence-avatar-u-other')).toHaveTextContent('BS');
    expect(screen.queryByTestId('presence-avatar-u-self')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('open-collaborators-button'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('CollaboratorsModal lists members and allows OWNER to invite collaborators', async () => {
    vi.mocked(collabLib.fetchProjectMembers).mockResolvedValue([
      {
        userId: 'u-owner',
        name: 'Alice Owner',
        email: 'alice@texly.app',
        role: 'OWNER',
        since: new Date().toISOString(),
      },
    ]);
    vi.mocked(collabLib.fetchProjectInvites).mockResolvedValue([]);
    vi.mocked(collabLib.createProjectInvite).mockResolvedValue({
      id: 'inv-1',
      projectId: 'proj-1',
      email: 'bob@texly.app',
      role: 'EDITOR',
      status: 'PENDING',
      expiresAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });

    render(
      <CollaboratorsModal
        isOpen={true}
        projectId="proj-1"
        projectName="Thesis"
        currentUserId="u-owner"
        currentUserRole="OWNER"
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Alice Owner')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByTestId('invite-email-input'), {
      target: { value: 'bob@texly.app' },
    });
    fireEvent.click(screen.getByTestId('send-invite-button'));

    await waitFor(() => {
      expect(collabLib.createProjectInvite).toHaveBeenCalledWith('proj-1', {
        email: 'bob@texly.app',
        role: 'EDITOR',
      });
      expect(screen.getByText('bob@texly.app')).toBeInTheDocument();
    });
  });
});
