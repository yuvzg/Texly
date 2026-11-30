import { describe, it, expect } from 'vitest';
import { PresenceService } from '../presence.service.js';

describe('PresenceService Unit Tests', () => {
  it('tracks multi-tab connections and only marks last-tab on final disconnect', async () => {
    const svc = new PresenceService();
    svc.registerConnection('sock-1', 'user-1', 'Alice');
    svc.registerConnection('sock-2', 'user-1', 'Alice');

    const join1 = await svc.joinProject('sock-1', 'proj-1', 'user-1', 'Alice');
    expect(join1.isFirstTabForUser).toBe(true);

    const join2 = await svc.joinProject('sock-2', 'proj-1', 'user-1', 'Alice');
    expect(join2.isFirstTabForUser).toBe(false);

    const list1 = await svc.listProjectPresence('proj-1');
    expect(list1).toHaveLength(1);
    expect(list1[0]!.userId).toBe('user-1');

    const disc1 = await svc.disconnectSocket('sock-1');
    expect(disc1[0]!.isLastTabForUser).toBe(false);

    const listAfterOneClose = await svc.listProjectPresence('proj-1');
    expect(listAfterOneClose).toHaveLength(1);

    const disc2 = await svc.disconnectSocket('sock-2');
    expect(disc2[0]!.isLastTabForUser).toBe(true);

    const listAfterAllClosed = await svc.listProjectPresence('proj-1');
    expect(listAfterAllClosed).toHaveLength(0);
  });

  it('falls back gracefully to in-memory store when Redis throws', async () => {
    const failingRedis = {
      multi: () => {
        throw new Error('Redis down');
      },
      hdel: async () => {
        throw new Error('Redis down');
      },
      hgetall: async () => {
        throw new Error('Redis down');
      },
    } as never;

    const svc = new PresenceService(failingRedis);
    svc.registerConnection('sock-1', 'user-1', 'Alice');
    await svc.joinProject('sock-1', 'proj-1', 'user-1', 'Alice');

    const metrics = svc.getMetrics();
    expect(metrics.redisFailures).toBeGreaterThan(0);
    expect(metrics.activeConnections).toBe(1);
  });
});
