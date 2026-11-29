import { logger } from '../../logging/logger.js';
import type { AIRepository } from './ai.repository.js';
import type { RealtimeEmitter } from '../../realtime/realtime-emitter.js';

export class AIReconciler {
  private timer?: NodeJS.Timeout | undefined;
  private isRunning = false;

  constructor(
    private readonly aiRepo: AIRepository,
    private readonly realtimeEmitter: RealtimeEmitter,
    private readonly intervalMs = 60_000,
    private readonly generatingTimeoutMs = 5 * 60_000,
  ) {}

  public start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.reconcile();
    }, this.intervalMs);
    logger.info({ intervalMs: this.intervalMs }, 'AIReconciler started');
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  public async reconcile(): Promise<{ abandonedRecovered: number; expiredCount: number }> {
    if (this.isRunning) return { abandonedRecovered: 0, expiredCount: 0 };
    this.isRunning = true;

    try {
      const cutoff = new Date(Date.now() - this.generatingTimeoutMs);
      const abandoned = await this.aiRepo.recoverAbandonedGeneratingProposals(cutoff);

      for (const prop of abandoned) {
        const full = await this.aiRepo.findProposalWithContext(prop.id);
        if (full) {
          void this.realtimeEmitter.emitAIProposalUpdated({
            projectId: full.document.projectId,
            documentId: full.documentId,
            proposalId: full.id,
            status: 'FAILED',
            errorCode: 'ABANDONED_GENERATING_JOB',
            timestamp: new Date().toISOString(),
          });
        }
      }

      const expiredCount = await this.aiRepo.expireStalePendingProposals();
      return { abandonedRecovered: abandoned.length, expiredCount };
    } catch (err) {
      logger.error({ err }, 'Error during AIReconciler run');
      return { abandonedRecovered: 0, expiredCount: 0 };
    } finally {
      this.isRunning = false;
    }
  }
}
