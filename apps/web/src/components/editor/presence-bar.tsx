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
            ? 'border-[#003D30] bg-[#003D30]/40 text-[#00D69A]'
            : connectionStatus === 'connecting'
              ? 'border-amber-700/50 bg-amber-950/40 text-amber-300'
              : 'border-zinc-700 bg-zinc-900 text-zinc-400',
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
                    ? 'border-[#00D69A] bg-[#003D30] text-[#00D69A]'
                    : 'border-zinc-700 bg-zinc-800 text-zinc-200',
                )}
              >
                {initialsFor(user.displayName)}
                <span
                  className={cn(
                    'absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-[#050807]',
                    user.status === 'online' ? 'bg-[#00D69A]' : 'bg-amber-400',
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
        className="h-7 border-[#003D30] bg-[#0A120E] px-2.5 text-xs text-zinc-200 hover:border-[#00D69A]/50 hover:bg-[#003D30]/40 hover:text-[#00D69A]"
      >
        <Users className="mr-1.5 h-3.5 w-3.5" />
        <span className="hidden sm:inline">Share</span>
        {others.length > 0 && (
          <span className="ml-1 rounded-full bg-[#003D30] px-1.5 text-[10px] text-[#00D69A]">
            {others.length}
          </span>
        )}
      </Button>
    </div>
  );
}
