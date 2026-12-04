import { io, type Socket } from 'socket.io-client';
import { getAccessToken } from './api-client';
import type {
  AIProposalUpdatedEvent,
  CollaborationMemberUpdatedEvent,
  CompilationQueuedEvent,
  CompilationStartedEvent,
  CompilationFinishedEvent,
  DocumentRevisionChangedEvent,
  FileTreeChangedEvent,
  PresenceHeartbeatRequest,
  PresenceJoinedEvent,
  PresenceLeftEvent,
  PresenceStateEvent,
  PresenceUpdatedEvent,
  ProjectSyncResponse,
} from '@texly/shared';

export type SocketConnectionStatus = 'connected' | 'connecting' | 'disconnected';

class SocketClientManager {
  private socket: Socket | null = null;
  private joinedProjects = new Set<string>();
  private joinedDocuments = new Map<string, string>(); // documentId -> projectId
  private statusListeners = new Set<(status: SocketConnectionStatus) => void>();
  private currentStatus: SocketConnectionStatus = 'disconnected';

  private setStatus(status: SocketConnectionStatus) {
    if (this.currentStatus !== status) {
      this.currentStatus = status;
      for (const listener of this.statusListeners) {
        try {
          listener(status);
        } catch {
          // Ignore listener errors
        }
      }
    }
  }

  public getStatus(): SocketConnectionStatus {
    return this.currentStatus;
  }

  public subscribeStatus(listener: (status: SocketConnectionStatus) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.currentStatus);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public connect(): Socket | null {
    if (typeof window === 'undefined') {
      return null;
    }

    if (this.socket && this.socket.connected) {
      return this.socket;
    }

    if (this.socket && !this.socket.connected) {
      this.setStatus('connecting');
      this.socket.connect();
      return this.socket;
    }

    this.setStatus('connecting');

    const token = getAccessToken();
    const socketUrl =
      process.env.NEXT_PUBLIC_SOCKET_URL ||
      (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000');

    this.socket = io(socketUrl, {
      path: '/socket.io',
      auth: {
        token: token ?? '',
      },
      ...(token
        ? {
            extraHeaders: {
              Authorization: `Bearer ${token}`,
            },
          }
        : {}),
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      transports: ['websocket', 'polling'],
    });

    this.socket.on('connect', () => {
      this.setStatus('connected');
      // Re-join any previously tracked project rooms
      for (const projectId of this.joinedProjects) {
        this.socket?.emit('project.join', { projectId });
      }
      // Re-join any previously tracked document rooms
      for (const [docId, projId] of this.joinedDocuments.entries()) {
        this.socket?.emit('document.join', { projectId: projId, documentId: docId });
      }
    });

    this.socket.on('disconnect', () => {
      this.setStatus('disconnected');
    });

    this.socket.on('connect_error', () => {
      this.setStatus('disconnected');
    });

    return this.socket;
  }

  public disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.setStatus('disconnected');
  }

  public joinProject(projectId: string): void {
    if (!projectId) return;
    this.joinedProjects.add(projectId);

    const socket = this.connect();
    if (socket && socket.connected) {
      socket.emit('project.join', { projectId });
    }
  }

  public leaveProject(projectId: string): void {
    if (!projectId) return;
    this.joinedProjects.delete(projectId);

    if (this.socket && this.socket.connected) {
      this.socket.emit('project.leave', { projectId });
    }
  }

  public joinDocument(projectId: string, documentId: string): void {
    if (!projectId || !documentId) return;
    this.joinedDocuments.set(documentId, projectId);

    const socket = this.connect();
    if (socket && socket.connected) {
      socket.emit('document.join', { projectId, documentId });
    }
  }

  public leaveDocument(documentId: string): void {
    if (!documentId) return;
    this.joinedDocuments.delete(documentId);

    if (this.socket && this.socket.connected) {
      this.socket.emit('document.leave', { documentId });
    }
  }

  public requestProjectSync(projectId: string): Promise<ProjectSyncResponse> {
    return new Promise((resolve, reject) => {
      const socket = this.connect();
      if (!socket) {
        reject(new Error('Socket not available'));
        return;
      }

      socket.emit(
        'project.sync',
        { projectId },
        (response: { ok?: boolean; data?: ProjectSyncResponse; error?: string } | undefined) => {
          if (response && response.ok) {
            resolve(response.data as ProjectSyncResponse);
          } else {
            reject(new Error(response?.error || 'Failed to sync project'));
          }
        },
      );
    });
  }

  public onCompilationQueued(handler: (event: CompilationQueuedEvent) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};

    const eventName = 'compilation.queued';
    socket.on(eventName, handler);
    return () => {
      socket.off(eventName, handler);
    };
  }

  public onCompilationStarted(handler: (event: CompilationStartedEvent) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};

    const eventName = 'compilation.started';
    socket.on(eventName, handler);
    return () => {
      socket.off(eventName, handler);
    };
  }

  public onCompilationFinished(handler: (event: CompilationFinishedEvent) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};

    const eventName = 'compilation.finished';
    socket.on(eventName, handler);
    return () => {
      socket.off(eventName, handler);
    };
  }

  public onDocumentRevisionChanged(
    handler: (event: DocumentRevisionChangedEvent) => void,
  ): () => void {
    const socket = this.connect();
    if (!socket) return () => {};

    const eventName = 'document.revision.changed';
    socket.on(eventName, handler);
    return () => {
      socket.off(eventName, handler);
    };
  }

  public onFileTreeChanged(handler: (event: FileTreeChangedEvent) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};

    const eventName = 'file.tree.changed';
    socket.on(eventName, handler);
    return () => {
      socket.off(eventName, handler);
    };
  }

  public onAIProposalUpdated(handler: (event: AIProposalUpdatedEvent) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};

    const eventName = 'ai.proposal.updated';
    socket.on(eventName, handler);
    return () => {
      socket.off(eventName, handler);
    };
  }

  public joinWorkspace(workspaceId: string): void {
    const socket = this.connect();
    if (socket?.connected) {
      socket.emit('workspace.join', { workspaceId });
    }
  }

  public leaveWorkspace(workspaceId: string): void {
    if (this.socket?.connected) {
      this.socket.emit('workspace.leave', { workspaceId });
    }
  }

  public sendPresenceHeartbeat(payload: PresenceHeartbeatRequest): void {
    if (this.socket?.connected) {
      this.socket.emit('presence.heartbeat', payload);
    }
  }

  public onPresenceState(handler: (event: PresenceStateEvent) => void): () => void {
    return this.on<PresenceStateEvent>('presence:state', handler);
  }

  public onPresenceJoined(handler: (event: PresenceJoinedEvent) => void): () => void {
    return this.on<PresenceJoinedEvent>('presence:joined', handler);
  }

  public onPresenceLeft(handler: (event: PresenceLeftEvent) => void): () => void {
    return this.on<PresenceLeftEvent>('presence:left', handler);
  }

  public onPresenceUpdated(handler: (event: PresenceUpdatedEvent) => void): () => void {
    return this.on<PresenceUpdatedEvent>('presence:updated', handler);
  }

  public onMemberUpdated(handler: (event: CollaborationMemberUpdatedEvent) => void): () => void {
    return this.on<CollaborationMemberUpdatedEvent>('workspace:member_updated', handler);
  }

  public onMemberRemoved(handler: (event: CollaborationMemberUpdatedEvent) => void): () => void {
    return this.on<CollaborationMemberUpdatedEvent>('workspace:member_removed', handler);
  }

  public on<T = unknown>(eventName: string, handler: (data: T) => void): () => void {
    const socket = this.connect();
    if (!socket) return () => {};

    socket.on(eventName, handler as (...args: unknown[]) => void);
    return () => {
      socket.off(eventName, handler as (...args: unknown[]) => void);
    };
  }

  public getRawSocket(): Socket | null {
    return this.socket;
  }
}

export const socketClient = new SocketClientManager();
