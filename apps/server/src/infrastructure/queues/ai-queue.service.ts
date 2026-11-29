import { Queue } from 'bullmq';
import type { ConnectionOptions } from 'bullmq';
import type { Redis } from 'ioredis';
import { AI_GENERATE_QUEUE, AIGenerateJobV1Schema, type AIGenerateJobV1 } from '@texly/shared';
import { logger } from '../../logging/logger.js';

export const AI_CANCEL_CHANNEL = 'ai:cancel';

export interface AIQueueServiceOptions {
  connection?: ConnectionOptions;
  queueInstance?: Queue<AIGenerateJobV1>;
  redisPublisher?: Redis | undefined;
}

export class AIQueueService {
  private readonly queue: Queue<AIGenerateJobV1>;
  private readonly redisPublisher: Redis | undefined;

  constructor(options: AIQueueServiceOptions) {
    this.redisPublisher = options.redisPublisher;
    if (options.queueInstance) {
      this.queue = options.queueInstance;
    } else {
      this.queue = new Queue<AIGenerateJobV1>(AI_GENERATE_QUEUE, {
        connection: options.connection ?? { host: '127.0.0.1', port: 6379 },
      });
    }
  }

  public get rawQueue(): Queue<AIGenerateJobV1> {
    return this.queue;
  }

  public async addGenerateJob(job: AIGenerateJobV1, priority?: number): Promise<void> {
    const validated = AIGenerateJobV1Schema.parse(job);
    await this.queue.add('ai-generate-job', validated, {
      jobId: validated.proposalId,
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
      removeOnComplete: { age: 3600 },
      removeOnFail: { age: 86400 },
      ...(priority !== undefined ? { priority } : {}),
    });
    logger.info(
      {
        proposalId: validated.proposalId,
        projectId: validated.projectId,
        documentId: validated.documentId,
      },
      'Enqueued AI proposal generation job',
    );
  }

  public async publishCancellation(proposalId: string): Promise<void> {
    if (!this.redisPublisher) return;
    try {
      await this.redisPublisher.publish(
        AI_CANCEL_CHANNEL,
        JSON.stringify({ proposalId, timestamp: new Date().toISOString() }),
      );
    } catch (err) {
      logger.warn({ err, proposalId }, 'Failed to publish AI proposal cancellation signal');
    }
  }

  public async removeJob(proposalId: string): Promise<boolean> {
    try {
      const job = await this.queue.getJob(proposalId);
      if (!job) return false;
      const state = await job.getState();
      if (state === 'waiting' || state === 'delayed' || state === 'prioritized') {
        await job.remove();
        return true;
      }
      return false;
    } catch (err) {
      logger.warn({ err, proposalId }, 'Failed to remove AI proposal job from queue');
      return false;
    }
  }

  public async close(): Promise<void> {
    await this.queue.close();
  }
}
