'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import type {
  CollaborationMemberUpdatedEvent,
  PresenceActivity,
  PresenceJoinedEvent,
  PresenceLeftEvent,
  PresenceStateEvent,
  PresenceUpdatedEvent,
  PresenceUser,
} from '@texly/shared';
import { socketClient, type SocketConnectionStatus } from '@/lib/socket-client';
import { useAuthStore } from '@/stores/auth.store';

export interface UseCollaborationOptions {
  projectId: string;
  workspaceId?: string | undefined;
  activeDocumentId?: string | undefined;
  activity?: PresenceActivity | undefined;
  onMembershipChanged?: (() => void) | undefined;
}

const HEARTBEAT_INTERVAL_MS = 30_000;

export function useCollaboration({
  projectId,
  workspaceId,
  activeDocumentId,
  activity = 'viewing',
  onMembershipChanged,
}: UseCollaborationOptions) {
  const currentUserId = useAuthStore((s) => s.user?.id);
  const [collaborators, setCollaborators] = useState<PresenceUser[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<SocketConnectionStatus>(
    socketClient.getStatus(),
  );
  const [accessRevoked, setAccessRevoked] = useState(false);

  const seenEventsRef = useRef<Set<string>>(new Set());

  const markEventSeen = useCallback((eventId: string): boolean => {
    if (seenEventsRef.current.has(eventId)) return false;
    seenEventsRef.current.add(eventId);
    if (seenEventsRef.current.size > 200) {
      const first = seenEventsRef.current.values().next().value;
      if (first) seenEventsRef.current.delete(first);
    }
    return true;
  }, []);

  useEffect(() => {
    setAccessRevoked(false);
    setCollaborators([]);
  }, [projectId]);

  useEffect(() => {
    const unsubStatus = socketClient.subscribeStatus((status) => {
      setConnectionStatus(status);
      if (status === 'connected' && workspaceId) {
        socketClient.joinWorkspace(workspaceId);
      }
    });
    return unsubStatus;
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    socketClient.joinWorkspace(workspaceId);
    return () => {
      socketClient.leaveWorkspace(workspaceId);
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!projectId) return;

    const unsubState = socketClient.onPresenceState((ev: PresenceStateEvent) => {
      if (ev.projectId !== projectId || !markEventSeen(ev.eventId)) return;
      setCollaborators(ev.users);
    });

    const unsubJoined = socketClient.onPresenceJoined((ev: PresenceJoinedEvent) => {
      if (ev.projectId !== projectId || !markEventSeen(ev.eventId)) return;
      setCollaborators((prev) => {
        const filtered = prev.filter((u) => u.userId !== ev.user.userId);
        return [...filtered, ev.user];
      });
    });

    const unsubUpdated = socketClient.onPresenceUpdated((ev: PresenceUpdatedEvent) => {
      if (ev.projectId !== projectId || !markEventSeen(ev.eventId)) return;
      setCollaborators((prev) => {
        const filtered = prev.filter((u) => u.userId !== ev.user.userId);
        return [...filtered, ev.user];
      });
    });

    const unsubLeft = socketClient.onPresenceLeft((ev: PresenceLeftEvent) => {
      if (ev.projectId !== projectId || !markEventSeen(ev.eventId)) return;
      setCollaborators((prev) => prev.filter((u) => u.userId !== ev.userId));
    });

    const unsubMemberUpdated = socketClient.onMemberUpdated(
      (ev: CollaborationMemberUpdatedEvent) => {
        if (!markEventSeen(ev.eventId)) return;
        if (ev.projectId === projectId || (workspaceId && ev.workspaceId === workspaceId)) {
          onMembershipChanged?.();
        }
      },
    );

    const unsubMemberRemoved = socketClient.onMemberRemoved(
      (ev: CollaborationMemberUpdatedEvent) => {
        if (!markEventSeen(ev.eventId)) return;
        if (
          ev.userId === currentUserId &&
          (ev.projectId === projectId || (workspaceId && ev.workspaceId === workspaceId))
        ) {
          setAccessRevoked(true);
        } else if (ev.projectId === projectId) {
          setCollaborators((prev) => prev.filter((u) => u.userId !== ev.userId));
          onMembershipChanged?.();
        }
      },
    );

    return () => {
      unsubState();
      unsubJoined();
      unsubUpdated();
      unsubLeft();
      unsubMemberUpdated();
      unsubMemberRemoved();
    };
  }, [projectId, workspaceId, currentUserId, markEventSeen, onMembershipChanged]);

  // Periodic presence heartbeat
  useEffect(() => {
    if (!projectId) return;
    socketClient.sendPresenceHeartbeat({
      projectId,
      documentId: activeDocumentId ?? null,
      activity,
    });

    const timer = setInterval(() => {
      socketClient.sendPresenceHeartbeat({
        projectId,
        documentId: activeDocumentId ?? null,
        activity,
      });
    }, HEARTBEAT_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [projectId, activeDocumentId, activity]);

  return {
    collaborators,
    connectionStatus,
    accessRevoked,
    currentUserId,
  };
}
