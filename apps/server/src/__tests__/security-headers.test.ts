import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import type { DatabaseInstance, PrismaClient } from '@texly/db';
import { createApp } from '../http/app.js';
import { S3StorageService } from '../infrastructure/storage/s3-storage.service.js';
import { MockEmailSender } from '../modules/email/email.service.js';
import { MemoryRateLimitStore } from '../http/middleware/rate-limiter.js';
import { MemoryStorageService } from '../infrastructure/storage/memory-storage.service.js';
import type { CompileQueueService } from '../infrastructure/queues/compile-queue.service.js';
import type { AIQueueService } from '../infrastructure/queues/ai-queue.service.js';

describe('HTTP Security Headers & Presigned Storage Key Validation', () => {
  it('sets restrictive security headers and Cache-Control: no-store on /api/v1 responses', async () => {
    const app = createApp({
      dependencies: {
        db: { client: {} as PrismaClient } as DatabaseInstance,
        emailSender: new MockEmailSender(),
        rateLimitStore: new MemoryRateLimitStore(),
        storageService: new MemoryStorageService(),
        compileQueueService: {
          close: vi.fn().mockResolvedValue(undefined),
        } as unknown as CompileQueueService,
        aiQueueService: {
          close: vi.fn().mockResolvedValue(undefined),
        } as unknown as AIQueueService,
        envOverrides: { NODE_ENV: 'test' },
      },
    });
    const res = await request(app).get('/api/v1/health');

    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('rejects path traversal in S3StorageService.buildKey and presign methods', async () => {
    const storage = new S3StorageService({
      endpoint: 'http://localhost:9000',
      region: 'us-east-1',
      accessKeyId: 'test',
      secretAccessKey: 'test',
      bucket: 'texly-test',
    });

    expect(() => storage.buildKey.compilation('../evil', 'p1', 'c1', 'out.pdf')).toThrow(
      /Invalid storage/,
    );
    expect(() => storage.buildKey.compilation('w1', 'p1', 'c1', '../etc/passwd')).toThrow(
      /Invalid storage/,
    );
    await expect(storage.presignPut('/abs/key.pdf')).rejects.toThrow(/Invalid storage object key/);
    await expect(storage.presignGet('ws/w1/../secret')).rejects.toThrow(
      /Invalid storage object key/,
    );
  });
});
