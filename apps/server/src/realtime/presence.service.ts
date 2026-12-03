import type { Redis } from 'ioredis';
import type { PresenceActivity, PresenceUser } from '@texly/shared';
import { logger } from '../logging/logger.js';

const PRESENCE_TTL_SECONDS = 90;
const PRESENCE_TTL_MS = PRESENCE_TTL_SECONDS * 1000;

interface SocketPresenceRecord {
  userId: string;
  displayName: string;
  documentId: string | null;
  activity: PresenceActivity;
  lastActiveAt: string;
}

interface LocalSocketTrack {
  userId: string;
  displayName: string;
  projectIds: Set<string>;
  documentId: string | null;
  activity: PresenceActivity;
}

export interface PresenceMetrics {
  activeConnections: number;
  activeUsers: number;
  activeProjectSubscriptions: number;
  presenceCleanups: number;
  redisFailures: number;
}

export class PresenceService {
  private readonly memoryProjects = new Map<string, Map<string, SocketPresenceRecord>>();
  private readonly localSockets = new Map<string, LocalSocketTrack>();
  private presenceCleanups = 0;
  private redisFailures = 0;

  constructor(private readonly redis?: Redis | undefined) {}

  private projectKey(projectId: string): string {
    return `presence:project:${projectId}`;
  }

  public registerConnection(socketId: string, userId: string, displayName: string): void {
    this.localSockets.set(socketId, {
      userId,
      displayName,
      projectIds: new Set(),
      documentId: null,
      activity: 'viewing',
    });
  }

  public async joinProject(
    socketId: string,
    projectId: string,
    userId: string,
    displayName: string,
  ): Promise<{ user: PresenceUser; isFirstTabForUser: boolean }> {
    const now = new Date().toISOString();
    const track = this.localSockets.get(socketId) ?? {
      userId,
      displayName,
      projectIds: new Set<string>(),
      documentId: null,
      activity: 'viewing' as PresenceActivity,
    };
    track.projectIds.add(projectId);
    this.localSockets.set(socketId, track);

    const existingBefore = await this.listProjectPresence(projectId);
    const wasAlreadyPresent = existingBefore.some((u) => u.userId === userId);

    const record: SocketPresenceRecord = {
      userId,
      displayName,
      documentId: track.documentId,
      activity: track.activity,
      lastActiveAt: now,
    };

    await this.upsertSocketRecord(projectId, socketId, record);

    return {
      user: {
        userId,
        displayName,
        projectId,
        documentId: track.documentId,
        status: 'online',
        activity: track.activity,
        lastActiveAt: now,
      },
      isFirstTabForUser: !wasAlreadyPresent,
    };
  }

  public async updateDocumentActivity(
    socketId: string,
    projectId: string,
    documentId: string | null,
    activity: PresenceActivity,
  ): Promise<PresenceUser | null> {
    const track = this.localSockets.get(socketId);
    if (!track) return null;

    track.documentId = documentId;
    track.activity = activity;
    const now = new Date().toISOString();

    if (track.projectIds.has(projectId)) {
      await this.upsertSocketRecord(projectId, socketId, {
        userId: track.userId,
        displayName: track.displayName,
        documentId,
        activity,
        lastActiveAt: now,
      });
    }

    return {
      userId: track.userId,
      displayName: track.displayName,
      projectId,
      documentId,
      status: 'online',
      activity,
      lastActiveAt: now,
    };
  }

  public async heartbeat(
    socketId: string,
    projectId?: string,
    documentId?: string | null,
    activity?: PresenceActivity,
  ): Promise<PresenceUser[]> {
    const track = this.localSockets.get(socketId);
    if (!track) return [];

    if (documentId !== undefined) {
      track.documentId = documentId;
    }
    if (activity !== undefined) {
      track.activity = activity;
    }

    const now = new Date().toISOString();
    const targetProjects = projectId ? [projectId] : Array.from(track.projectIds);
    const updated: PresenceUser[] = [];

    for (const pid of targetProjects) {
      if (!track.projectIds.has(pid)) continue;
      await this.upsertSocketRecord(pid, socketId, {
        userId: track.userId,
        displayName: track.displayName,
        documentId: track.documentId,
        activity: track.activity,
        lastActiveAt: now,
      });
      updated.push({
        userId: track.userId,
        displayName: track.displayName,
        projectId: pid,
        documentId: track.documentId,
        status: 'online',
        activity: track.activity,
        lastActiveAt: now,
      });
    }

    return updated;
  }

  public async leaveProject(
    socketId: string,
    projectId: string,
  ): Promise<{ userId: string; isLastTabForUser: boolean } | null> {
    const track = this.localSockets.get(socketId);
    if (!track) return null;
    track.projectIds.delete(projectId);

    await this.removeSocketRecord(projectId, socketId);
    const remaining = await this.listProjectPresence(projectId);
    const stillPresent = remaining.some((u) => u.userId === track.userId);

    return {
      userId: track.userId,
      isLastTabForUser: !stillPresent,
    };
  }

  public async disconnectSocket(
    socketId: string,
  ): Promise<Array<{ projectId: string; userId: string; isLastTabForUser: boolean }>> {
    const track = this.localSockets.get(socketId);
    if (!track) return [];
    this.localSockets.delete(socketId);

    const results: Array<{ projectId: string; userId: string; isLastTabForUser: boolean }> = [];
    for (const projectId of track.projectIds) {
      await this.removeSocketRecord(projectId, socketId);
      const remaining = await this.listProjectPresence(projectId);
      const stillPresent = remaining.some((u) => u.userId === track.userId);
      results.push({
        projectId,
        userId: track.userId,
        isLastTabForUser: !stillPresent,
      });
    }
    return results;
  }

  public async listProjectPresence(projectId: string): Promise<PresenceUser[]> {
    const records = await this.readProjectRecords(projectId);
    const cutoff = Date.now() - PRESENCE_TTL_MS;
    const byUser = new Map<string, PresenceUser>();
    const staleSocketIds: string[] = [];

    for (const [socketId, rec] of records.entries()) {
      const ts = Date.parse(rec.lastActiveAt);
      if (Number.isNaN(ts) || ts < cutoff) {
        staleSocketIds.push(socketId);
        continue;
      }

      const existing = byUser.get(rec.userId);
      if (!existing || rec.lastActiveAt > existing.lastActiveAt) {
        byUser.set(rec.userId, {
          userId: rec.userId,
          displayName: rec.displayName,
          projectId,
          documentId: rec.documentId ?? existing?.documentId ?? null,
          status: 'online',
          activity:
            rec.activity === 'editing' || existing?.activity === 'editing' ? 'editing' : 'viewing',
          lastActiveAt: rec.lastActiveAt,
        });
      }
    }

    if (staleSocketIds.length > 0) {
      this.presenceCleanups += staleSocketIds.length;
      for (const sid of staleSocketIds) {
        await this.removeSocketRecord(projectId, sid);
      }
    }

    return Array.from(byUser.values());
  }

  public getMetrics(): PresenceMetrics {
    const uniqueUsers = new Set<string>();
    let projectSubs = 0;
    for (const track of this.localSockets.values()) {
      uniqueUsers.add(track.userId);
      projectSubs += track.projectIds.size;
    }

    return {
      activeConnections: this.localSockets.size,
      activeUsers: uniqueUsers.size,
      activeProjectSubscriptions: projectSubs,
      presenceCleanups: this.presenceCleanups,
      redisFailures: this.redisFailures,
    };
  }

  private async upsertSocketRecord(
    projectId: string,
    socketId: string,
    record: SocketPresenceRecord,
  ): Promise<void> {
    let projectMap = this.memoryProjects.get(projectId);
    if (!projectMap) {
      projectMap = new Map();
      this.memoryProjects.set(projectId, projectMap);
    }
    projectMap.set(socketId, record);

    if (this.redis) {
      try {
        const key = this.projectKey(projectId);
        await this.redis
          .multi()
          .hset(key, socketId, JSON.stringify(record))
          .expire(key, PRESENCE_TTL_SECONDS)
          .exec();
      } catch (err) {
        this.redisFailures += 1;
        logger.warn({ err, projectId }, 'Redis presence upsert failed; using memory fallback');
      }
    }
  }

  private async removeSocketRecord(projectId: string, socketId: string): Promise<void> {
    const projectMap = this.memoryProjects.get(projectId);
    if (projectMap) {
      projectMap.delete(socketId);
      if (projectMap.size === 0) {
        this.memoryProjects.delete(projectId);
      }
    }

    if (this.redis) {
      try {
        await this.redis.hdel(this.projectKey(projectId), socketId);
      } catch (err) {
        this.redisFailures += 1;
        logger.warn({ err, projectId }, 'Redis presence delete failed');
      }
    }
  }

  private async readProjectRecords(projectId: string): Promise<Map<string, SocketPresenceRecord>> {
    if (this.redis) {
      try {
        const raw = await this.redis.hgetall(this.projectKey(projectId));
        const result = new Map<string, SocketPresenceRecord>();
        for (const [socketId, json] of Object.entries(raw)) {
          try {
            result.set(socketId, JSON.parse(json) as SocketPresenceRecord);
          } catch {
            // Ignore malformed entry
          }
        }
        return result;
      } catch (err) {
        this.redisFailures += 1;
        logger.warn({ err, projectId }, 'Redis presence read failed; using memory fallback');
      }
    }

    return new Map(this.memoryProjects.get(projectId) ?? []);
  }
}
