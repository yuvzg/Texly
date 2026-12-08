import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import type { Redis } from 'ioredis';
import type { DatabaseInstance, PrismaClient } from '@texly/db';
import { createApp } from '../http/app.js';
import type { ContainerDependencies } from '../container.js';
import { MockEmailSender } from '../modules/email/email.service.js';
import { MemoryRateLimitStore } from '../http/middleware/rate-limiter.js';
import { MemoryStorageService } from '../infrastructure/storage/memory-storage.service.js';
import type { CompileQueueService } from '../infrastructure/queues/compile-queue.service.js';
import type { AIQueueService } from '../infrastructure/queues/ai-queue.service.js';

function createHealthTestApp(overrides: Partial<ContainerDependencies> = {}) {
  return createApp({
    dependencies: {
      db: { client: {} as PrismaClient } as DatabaseInstance,
      redisClient: { ping: vi.fn().mockResolvedValue('PONG') } as unknown as Redis,
      emailSender: new MockEmailSender(),
      rateLimitStore: new MemoryRateLimitStore(),
      storageService: new MemoryStorageService(),
      compileQueueService: {
        close: vi.fn().mockResolvedValue(undefined),
      } as unknown as CompileQueueService,
      aiQueueService: { close: vi.fn().mockResolvedValue(undefined) } as unknown as AIQueueService,
      envOverrides: { NODE_ENV: 'test' },
      ...overrides,
    },
  });
}

describe('Server HTTP Probes', () => {
  const app = createHealthTestApp();

  it('GET /healthz returns 200 OK', async () => {
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('status', 'ok');
    expect(res.headers).toHaveProperty('x-request-id');
  });

  it('GET /readyz returns 200 ready when all dependencies are healthy', async () => {
    const res = await request(app).get('/readyz');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('status', 'ready');
    expect(res.body.checks).toMatchObject({
      database: { connected: true },
      redis: { connected: true },
      storage: { connected: true },
    });
  });

  it('GET /readyz returns 503 not_ready when Redis is unhealthy', async () => {
    const unhealthyApp = createHealthTestApp({
      redisClient: {
        ping: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      } as unknown as Redis,
    });

    const res = await request(unhealthyApp).get('/readyz');
    expect(res.status).toBe(503);
    expect(res.body).toHaveProperty('status', 'not_ready');
    expect(res.body.checks.redis).toEqual({ connected: false });
  });

  it('GET /readyz returns 503 not_ready when storage is unhealthy', async () => {
    const failingStorage = new MemoryStorageService();
    vi.spyOn(failingStorage, 'head').mockRejectedValue(new Error('Storage unavailable'));

    const unhealthyApp = createHealthTestApp({
      storageService: failingStorage,
    });

    const res = await request(unhealthyApp).get('/readyz');
    expect(res.status).toBe(503);
    expect(res.body).toHaveProperty('status', 'not_ready');
    expect(res.body.checks.storage).toEqual({ connected: false });
  });

  it('GET /api/v1/health returns envelope with data', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('status', 'ok');
    expect(res.body.meta).toHaveProperty('requestId');
  });
});
