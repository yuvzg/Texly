import type { Server as SocketIOServer } from 'socket.io';
import type { Redis } from 'ioredis';
import type {
  CompilationQueuedEvent,
  CompilationStartedEvent,
  CompilationFinishedEvent,
  DocumentRevisionChangedEvent,
  FileTreeChangedEvent,
  AIProposalUpdatedEvent,
  PresenceJoinedEvent,
  PresenceLeftEvent,
  PresenceUpdatedEvent,
  CollaborationMemberUpdatedEvent,
} from '@texly/shared';
import { logger } from '../logging/logger.js';

export interface RealtimeEmitterOptions {
  io?: SocketIOServer | undefined;
  redisPublisher?: Redis | undefined;
}

export class RealtimeEmitter {
  private io?: SocketIOServer | undefined;
  private redisPublisher?: Redis | undefined;

  constructor(options: RealtimeEmitterOptions = {}) {
    this.io = options.io;
    this.redisPublisher = options.redisPublisher;
  }

  public setSocketServer(io: SocketIOServer): void {
    this.io = io;
  }

  public setRedisPublisher(redis: Redis): void {
    this.redisPublisher = redis;
  }

  public async emitCompilationQueued(event: CompilationQueuedEvent): Promise<void> {
    const room = `project:${event.projectId}`;
    const eventName = 'compilation.queued';

    if (this.io) {
      this.io.to(room).emit(eventName, event);
    }

    if (this.redisPublisher) {
      try {
        await this.redisPublisher.publish(
          'realtime:events',
          JSON.stringify({ room, eventName, payload: event }),
        );
      } catch (err) {
        logger.warn({ err, event }, 'Failed to publish realtime event to Redis');
      }
    }
  }

  public async emitCompilationStarted(event: CompilationStartedEvent): Promise<void> {
    const room = `project:${event.projectId}`;
    const eventName = 'compilation.started';

    if (this.io) {
      this.io.to(room).emit(eventName, event);
    }

    if (this.redisPublisher) {
      try {
        await this.redisPublisher.publish(
          'realtime:events',
          JSON.stringify({ room, eventName, payload: event }),
        );
      } catch (err) {
        logger.warn({ err, event }, 'Failed to publish realtime event to Redis');
      }
    }
  }

  public async emitCompilationFinished(event: CompilationFinishedEvent): Promise<void> {
    const room = `project:${event.projectId}`;
    const eventName = 'compilation.finished';

    if (this.io) {
      this.io.to(room).emit(eventName, event);
    }

    if (this.redisPublisher) {
      try {
        await this.redisPublisher.publish(
          'realtime:events',
          JSON.stringify({ room, eventName, payload: event }),
        );
      } catch (err) {
        logger.warn({ err, event }, 'Failed to publish realtime event to Redis');
      }
    }
  }

  public async emitDocumentRevisionChanged(event: DocumentRevisionChangedEvent): Promise<void> {
    const room = `project:${event.projectId}`;
    const docRoom = `document:${event.documentId}`;
    const eventName = 'document.revision.changed';

    if (this.io) {
      this.io.to(room).to(docRoom).emit(eventName, event);
    }

    if (this.redisPublisher) {
      try {
        await this.redisPublisher.publish(
          'realtime:events',
          JSON.stringify({ room, eventName, payload: event }),
        );
      } catch (err) {
        logger.warn({ err, event }, 'Failed to publish realtime event to Redis');
      }
    }
  }

  public async emitFileTreeChanged(event: FileTreeChangedEvent): Promise<void> {
    const room = `project:${event.projectId}`;
    const eventName = 'file.tree.changed';

    if (this.io) {
      this.io.to(room).emit(eventName, event);
    }

    if (this.redisPublisher) {
      try {
        await this.redisPublisher.publish(
          'realtime:events',
          JSON.stringify({ room, eventName, payload: event }),
        );
      } catch (err) {
        logger.warn({ err, event }, 'Failed to publish realtime event to Redis');
      }
    }
  }

  public async emitAIProposalUpdated(event: AIProposalUpdatedEvent): Promise<void> {
    const room = `project:${event.projectId}`;
    const eventName = 'ai.proposal.updated';

    if (this.io) {
      this.io.to(room).emit(eventName, event);
    }

    if (this.redisPublisher) {
      try {
        await this.redisPublisher.publish(
          'realtime:events',
          JSON.stringify({ room, eventName, payload: event }),
        );
      } catch (err) {
        logger.warn({ err, event }, 'Failed to publish AI proposal realtime event to Redis');
      }
    }
  }

  public emitPresenceEvent(
    event: PresenceJoinedEvent | PresenceLeftEvent | PresenceUpdatedEvent,
  ): void {
    const room = `project:${event.projectId}`;
    if (this.io) {
      this.io.to(room).emit(event.type, event);
    }
  }

  public async emitMemberUpdated(event: CollaborationMemberUpdatedEvent): Promise<void> {
    const rooms: string[] = [];
    if (event.projectId) rooms.push(`project:${event.projectId}`);
    if (event.workspaceId) rooms.push(`workspace:${event.workspaceId}`);

    for (const room of rooms) {
      if (this.io) {
        this.io.to(room).emit(event.type, event);
      }
      if (this.redisPublisher) {
        try {
          await this.redisPublisher.publish(
            'realtime:events',
            JSON.stringify({ room, eventName: event.type, payload: event }),
          );
        } catch (err) {
          logger.warn({ err, event }, 'Failed to publish member update event to Redis');
        }
      }
    }
  }

  public async revokeUserProjectAccess(userId: string, projectId: string): Promise<void> {
    const event: CollaborationMemberUpdatedEvent = {
      eventId: crypto.randomUUID(),
      type: 'workspace:member_removed',
      projectId,
      userId,
      timestamp: new Date().toISOString(),
    };

    if (this.io) {
      const sockets = await this.io.in(`project:${projectId}`).fetchSockets();
      for (const s of sockets) {
        if (s.data['user']?.id === userId) {
          s.emit(event.type, event);
          void s.leave(`project:${projectId}`);
          for (const room of s.rooms) {
            if (room.startsWith('document:')) {
              void s.leave(room);
            }
          }
        }
      }
    }
  }

  public async revokeUserWorkspaceAccess(userId: string, workspaceId: string): Promise<void> {
    const event: CollaborationMemberUpdatedEvent = {
      eventId: crypto.randomUUID(),
      type: 'workspace:member_removed',
      workspaceId,
      userId,
      timestamp: new Date().toISOString(),
    };

    if (this.io) {
      const sockets = await this.io.in(`workspace:${workspaceId}`).fetchSockets();
      for (const s of sockets) {
        if (s.data['user']?.id === userId) {
          s.emit(event.type, event);
          void s.leave(`workspace:${workspaceId}`);
        }
      }
    }
  }
}
