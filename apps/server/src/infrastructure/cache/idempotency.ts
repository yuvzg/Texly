import type { Redis } from 'ioredis';
import { logger } from '../../logging/logger.js';

export interface IdempotencyRecord {
  statusCode: number;
  body: unknown;
}

export interface IdempotencyStore {
  get(key: string): Promise<IdempotencyRecord | null>;
  set(key: string, record: IdempotencyRecord, ttlSeconds?: number): Promise<void>;
}

const DEFAULT_TTL_SECONDS = 86400; // 24 hours

export class MemoryIdempotencyStore implements IdempotencyStore {
  private readonly store = new Map<string, { record: IdempotencyRecord; expiresAt: number }>();

  async get(key: string): Promise<IdempotencyRecord | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry.record;
  }

  async set(
    key: string,
    record: IdempotencyRecord,
    ttlSeconds = DEFAULT_TTL_SECONDS,
  ): Promise<void> {
    this.store.set(key, {
      record,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }
}

export class RedisIdempotencyStore implements IdempotencyStore {
  constructor(private readonly redis: Redis) {}

  async get(key: string): Promise<IdempotencyRecord | null> {
    try {
      const raw = await this.redis.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as IdempotencyRecord;
    } catch (err) {
      logger.warn({ err }, 'Failed to read idempotency key from Redis');
      return null;
    }
  }

  async set(
    key: string,
    record: IdempotencyRecord,
    ttlSeconds = DEFAULT_TTL_SECONDS,
  ): Promise<void> {
    try {
      await this.redis.set(key, JSON.stringify(record), 'EX', ttlSeconds);
    } catch (err) {
      logger.warn({ err }, 'Failed to persist idempotency key in Redis');
    }
  }
}
