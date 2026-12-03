'use client';

import React from 'react';
import { Users, Wifi, WifiOff, RefreshCw } from 'lucide-react';
import type { PresenceUser } from '@texly/shared';
import type { SocketConnectionStatus } from '@/lib/socket-client';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface PresenceBarProps {
  collaborators: PresenceUser[];
  currentUserId?: string | undefined;
  activeDocumentId?: string | undefined;
  connectionStatus: SocketConnectionStatus;
  onOpenCollaborators: () => void;
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'U';
}

export function PresenceBar({
  collaborators,
  currentUserId,
  activeDocumentId,
  connectionStatus,
  onOpenCollaborators,
}: PresenceBarProps) {
  const others = collaborators.filter((c) => c.userId !== currentUserId);
  const visible = others.slice(0, 4);
  const overflow = Math.max(0, others.length - visible.length);

  return (
    <div
      data-testid="presence-bar"
      className="flex items-center gap-2"
      aria-label="Collaboration presence"
    >
      {/* Connection status indicator */}
      <span
        data-testid="realtime-connection-status"
        className={cn(
          'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium',
          connectionStatus === 'connected'
            ? 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--status-success)]'
            : connectionStatus === 'connecting'
              ? 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--status-warning)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-muted)]',
        )}
        title={`Realtime connection: ${connectionStatus}`}
      >
        {connectionStatus === 'connected' ? (
          <Wifi className="h-3 w-3" />
        ) : connectionStatus === 'connecting' ? (
          <RefreshCw className="h-3 w-3 animate-spin" />
        ) : (
          <WifiOff className="h-3 w-3" />
        )}
        <span className="hidden md:inline">
          {connectionStatus === 'connected'
            ? 'Live'
            : connectionStatus === 'connecting'
              ? 'Reconnecting'
              : 'Offline'}
        </span>
      </span>

      {/* Active collaborator avatars */}
      {others.length > 0 && (
        <div
          className="flex items-center -space-x-1.5"
          data-testid="presence-avatars"
          aria-label={`${others.length} active collaborator${others.length === 1 ? '' : 's'}`}
        >
          {visible.map((user) => {
            const sameDoc = activeDocumentId && user.documentId === activeDocumentId;
            return (
              <div
                key={user.userId}
                data-testid={`presence-avatar-${user.userId}`}
                title={`${user.displayName} (${user.activity}${sameDoc ? ' · same file' : ''})`}
                className={cn(
                  'relative flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-semibold',
                  sameDoc
                    ? 'border-[var(--accent-blue)] bg-[var(--accent-blue-subtle)] text-white'
                    : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
                )}
              >
                {initialsFor(user.displayName)}
                <span
                  className={cn(
                    'absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-[var(--bg-main)]',
                    user.status === 'online'
                      ? 'bg-[var(--status-success)]'
                      : 'bg-[var(--status-warning)]',
                  )}
                />
              </div>
            );
          })}
          {overflow > 0 && (
            <div className="flex h-6 w-6 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 text-[10px] font-medium text-zinc-300">
              +{overflow}
            </div>
          )}
        </div>
      )}

      {/* Share / Collaborators button */}
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid="open-collaborators-button"
        onClick={onOpenCollaborators}
        className="h-7 border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
      >
        <Users className="mr-1.5 h-3.5 w-3.5" />
        <span className="hidden sm:inline">Share</span>
        {others.length > 0 && (
          <span className="ml-1 rounded-full bg-[var(--accent-blue-subtle)] px-1.5 text-[10px] text-white">
            {others.length}
          </span>
        )}
      </Button>
    </div>
  );
}
