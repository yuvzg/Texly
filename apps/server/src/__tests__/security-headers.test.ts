import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../http/app.js';
import { S3StorageService } from '../infrastructure/storage/s3-storage.service.js';

describe('HTTP Security Headers & Presigned Storage Key Validation', () => {
  it('sets restrictive security headers and Cache-Control: no-store on /api/v1 responses', async () => {
    const app = createApp();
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
