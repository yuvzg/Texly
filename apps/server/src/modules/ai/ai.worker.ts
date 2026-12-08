import crypto from 'node:crypto';
import { Worker, type Job, type ConnectionOptions } from 'bullmq';
import {
  AI_GENERATE_QUEUE,
  AIGenerateJobV1Schema,
  StructuredLLMResponseSchema,
  type AIGenerateJobV1,
} from '@texly/shared';
import type { PrismaClient, Prisma } from '@texly/db';
import {
  CircuitBreaker,
  LLMAnchorError,
  LLMCancellationError,
  LLMCircuitBreakerError,
  LLMContextBudgetExceededError,
  LLMError,
  LLMInvalidStructuredOutputError,
  LLMMassDeletionError,
  LLMValidationError,
  MAX_REPAIR_ATTEMPTS,
  KNOWN_MODELS,
  allocateContextBudget,
  applyEdits,
  buildAnchorDiagnostic,
  buildPrompt,
  buildAnchorRepairRequest,
  calculateCostMicroUsd,
  getSystemPrompt,
  withRetry,
  type FailedEditDiagnostic,
} from '@texly/llm';
import { parseBibtex, parseOutline, parsePreamble } from '@texly/latex';
import { applyAndValidateEdits, toLLMEdits } from './ai-validation.helper.js';
import { logger } from '../../logging/logger.js';
import type { AIRepository } from './ai.repository.js';
import type { AIProviderRegistry, ResolvedProviderWithFallback } from './ai-provider.registry.js';
import { formatModelSpec, getModelRegistryEntry, toPricingConfig } from './ai-model-registry.js';
import type { RealtimeEmitter } from '../../realtime/realtime-emitter.js';

export interface AIWorkerConfig {
  defaultProvider?: string | undefined;
  fallbackModel?: string | undefined;
  timeoutMs?: number | undefined;
  maxRetries?: number | undefined;
  maxOutputTokens?: number | undefined;
}

function isNonFallbackError(err: unknown): boolean {
  if (
    err instanceof LLMValidationError ||
    err instanceof LLMInvalidStructuredOutputError ||
    err instanceof LLMAnchorError ||
    err instanceof LLMMassDeletionError ||
    err instanceof LLMContextBudgetExceededError ||
    err instanceof LLMCancellationError
  ) {
    return true;
  }

  if (err instanceof LLMError) {
    const status = typeof err.details?.['status'] === 'number' ? err.details['status'] : undefined;
    if (status !== undefined && status >= 400 && status < 500 && status !== 429) {
      return true;
    }
    if (
      err.code === 'VALIDATION_ERROR' ||
      err.code === 'INVALID_STRUCTURED_OUTPUT' ||
      err.code === 'CANCELLED' ||
      err.code === 'CONTEXT_BUDGET_EXCEEDED'
    ) {
      return true;
    }
  }

  return false;
}

interface ContextManifestSnapshot {
  documentPath?: string;
  baseContent?: string;
  baseRevision?: number;
  baseContentHash?: string;
  attachmentIds?: string[];
  includeCompileErrors?: boolean;
}

export class AIWorker {
  private worker?: Worker | undefined;
  private readonly circuitBreakers = new Map<string, CircuitBreaker>();
  private readonly config: {
    defaultProvider: string;
    fallbackModel?: string | undefined;
    timeoutMs: number;
    maxRetries: number;
    maxOutputTokens: number;
  };

  constructor(
    private readonly prisma: PrismaClient,
    private readonly aiRepo: AIRepository,
    private readonly providerRegistry: AIProviderRegistry,
    private readonly realtimeEmitter: RealtimeEmitter,
    private readonly redisConnection: unknown,
    config: AIWorkerConfig = {},
  ) {
    this.config = {
      defaultProvider: config.defaultProvider ?? 'openrouter',
      fallbackModel: config.fallbackModel,
      timeoutMs: config.timeoutMs ?? 60_000,
      maxRetries: config.maxRetries ?? 2,
      maxOutputTokens: config.maxOutputTokens ?? 4096,
    };
  }

  private getCircuitBreaker(providerId: string): CircuitBreaker {
    let cb = this.circuitBreakers.get(providerId);
    if (!cb) {
      cb = new CircuitBreaker();
      this.circuitBreakers.set(providerId, cb);
    }
    return cb;
  }

  public start(): Worker {
    if (this.worker) return this.worker;

    this.worker = new Worker(
      AI_GENERATE_QUEUE,
      async (job: Job) => {
        await this.processJob(job);
      },
      {
        connection: this.redisConnection as ConnectionOptions,
        concurrency: 5,
      },
    );

    this.worker.on('error', (err) => {
      logger.error({ err }, 'Error in AI proposal worker');
    });

    this.worker.on('failed', (job, err) => {
      logger.error({ err, jobId: job?.id }, 'Job failed in AI proposal worker');
    });

    logger.info('AIWorker started listening to ai-generate queue');
    return this.worker;
  }

  public async processJob(job: Job<AIGenerateJobV1>): Promise<void> {
    const startMs = Date.now();
    const parsedJob = AIGenerateJobV1Schema.safeParse(job.data);
    if (!parsedJob.success) {
      logger.error({ jobId: job.id, errors: parsedJob.error.flatten() }, 'Invalid AI job payload');
      return;
    }

    const payload = parsedJob.data;
    const proposal = await this.aiRepo.findProposalWithContext(payload.proposalId);
    if (!proposal) {
      logger.warn({ proposalId: payload.proposalId }, 'AI proposal not found for job');
      return;
    }

    // Verify ownership/binding matches persisted proposal
    if (
      proposal.documentId !== payload.documentId ||
      proposal.conversationId !== payload.conversationId ||
      proposal.document.projectId !== payload.projectId
    ) {
      logger.error(
        { proposalId: payload.proposalId },
        'AI job payload mismatch with persisted proposal',
      );
      return;
    }

    // Idempotent guard: only process QUEUED proposals
    const transitioned = await this.aiRepo.markGenerating(proposal.id);
    if (!transitioned) {
      logger.debug(
        { proposalId: proposal.id, status: proposal.status },
        'Skipping AI job because proposal is not in QUEUED state',
      );
      return;
    }

    void this.realtimeEmitter.emitAIProposalUpdated({
      projectId: payload.projectId,
      documentId: payload.documentId,
      proposalId: proposal.id,
      status: 'GENERATING',
      timestamp: new Date().toISOString(),
    });

    const manifest = (proposal.contextManifest ?? {}) as ContextManifestSnapshot;
    const baseContent = (manifest.baseContent ?? proposal.document.content).replace(/\r\n/g, '\n');
    const documentPath = manifest.documentPath ?? proposal.document.file.path;

    try {
      const initialResolved = this.providerRegistry.resolveWithFallback(payload.model);
      let activeProviderId = initialResolved.providerId;
      let activeModelId = initialResolved.modelId;
      const initialCircuitBreaker = this.getCircuitBreaker(activeProviderId);

      if (!initialCircuitBreaker.isAllowed()) {
        this.providerRegistry.setCircuitBreakerState(
          activeProviderId,
          initialCircuitBreaker.getState(),
        );
        throw new LLMCircuitBreakerError(
          `Circuit breaker OPEN for provider '${activeProviderId}'`,
          30_000,
        );
      }

      // Build supplemental context safely within project boundary
      const outlineItems = parseOutline(baseContent).map(
        (o) => `L${o.line}: ${o.command} ${o.title}`,
      );
      const preamble = parsePreamble(baseContent);
      const preambleText = preamble.packages
        .map(
          (p) => `\\usepackage${p.options.length > 0 ? `[${p.options.join(',')}]` : ''}{${p.name}}`,
        )
        .join('\n');

      // Bibliography keys from project .bib files
      const bibFiles = await this.prisma.projectFile.findMany({
        where: {
          projectId: payload.projectId,
          deletedAt: null,
          name: { endsWith: '.bib' },
          document: { isNot: null },
        },
        include: { document: { select: { content: true } } },
        take: 5,
      });
      const bibKeys: string[] = [];
      for (const bf of bibFiles) {
        if (bf.document?.content) {
          for (const entry of parseBibtex(bf.document.content)) {
            bibKeys.push(`${entry.key} (${entry.type})`);
          }
        }
      }

      // Optional compilation diagnostics
      const diagnosticLines: string[] = [];
      if (payload.includeCompileErrors) {
        const latestComp = await this.prisma.compilation.findFirst({
          where: { projectId: payload.projectId },
          orderBy: { queuedAt: 'desc' },
          select: { status: true, errorCode: true, errorCount: true, warningCount: true },
        });
        if (latestComp && (latestComp.errorCount > 0 || latestComp.errorCode)) {
          diagnosticLines.push(
            `Latest compile status=${latestComp.status} errors=${latestComp.errorCount} warnings=${latestComp.warningCount}${latestComp.errorCode ? ` code=${latestComp.errorCode}` : ''}`,
          );
        }
      }

      // Optional authorized attachments (text documents and binary assets)
      const attachments: Array<{ name: string; content: string }> = [];
      if (payload.attachments.length > 0) {
        const attachedFiles = await this.prisma.projectFile.findMany({
          where: {
            id: { in: payload.attachments },
            projectId: payload.projectId,
            deletedAt: null,
          },
          include: {
            document: { select: { content: true } },
            asset: {
              select: {
                mimeType: true,
                sizeBytes: true,
                originalName: true,
                width: true,
                height: true,
              },
            },
          },
        });
        for (const af of attachedFiles) {
          if (af.document?.content !== undefined) {
            attachments.push({ name: af.path, content: af.document.content });
          } else if (af.asset) {
            const dims =
              af.asset.width && af.asset.height ? `, ${af.asset.width}x${af.asset.height}px` : '';
            attachments.push({
              name: af.path,
              content: `[Binary project asset at "${af.path}" (${af.asset.mimeType}, ${af.asset.sizeBytes} bytes${dims}). You can reference this file in LaTeX using its project path "${af.path}".]`,
            });
          }
        }
      }

      // Conversation history
      const recentMsgs = await this.aiRepo.listConversationHistory(payload.conversationId, 8);
      const history = recentMsgs
        .filter((m) => m.id !== proposal.requestMessageId)
        .reverse()
        .map((m) => ({
          role: (m.role === 'USER' ? 'user' : 'assistant') as 'user' | 'assistant',
          content: m.content,
        }));

      const registryEntry = getModelRegistryEntry(activeModelId, activeProviderId);
      const modelInfo = KNOWN_MODELS[activeModelId];
      const maxContextTokens = registryEntry?.contextWindow ?? modelInfo?.contextWindow ?? 128_000;
      const reservedOutputTokens = Math.min(
        registryEntry?.maxOutputTokens ?? modelInfo?.maxOutputTokens ?? this.config.maxOutputTokens,
        this.config.maxOutputTokens,
      );

      // Context budgeting (active document scope is NEVER truncated)
      const historyText = history
        .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content}`)
        .join('\n\n');

      const budgetResult = allocateContextBudget({
        maxContextTokens,
        reservedOutputTokens,
        systemPrompt: getSystemPrompt('v1'),
        userPrompt: payload.prompt,
        activeDocument: {
          id: proposal.documentId,
          name: documentPath,
          content: baseContent,
        },
        ...(preambleText
          ? {
              preamble: {
                id: 'preamble',
                name: 'preamble',
                content: preambleText,
              },
            }
          : {}),
        ...(diagnosticLines.length > 0
          ? {
              diagnostics: {
                id: 'diagnostics',
                name: 'diagnostics',
                content: diagnosticLines.join('\n'),
              },
            }
          : {}),
        ...(outlineItems.length > 0
          ? {
              outline: {
                id: 'outline',
                name: 'outline',
                content: outlineItems.join('\n'),
              },
            }
          : {}),
        ...(bibKeys.length > 0
          ? {
              bibKeys: {
                id: 'bibliography',
                name: 'bibliography',
                content: bibKeys.join('\n'),
              },
            }
          : {}),
        ...(historyText
          ? {
              history: {
                id: 'history',
                name: 'history',
                content: historyText,
              },
            }
          : {}),
        attachments: attachments.map((a, i) => ({
          id: `att-${i}`,
          name: a.name,
          content: a.content,
        })),
      });

      const builtPrompt = buildPrompt({
        version: 'v1',
        userPrompt: payload.prompt,
        document: {
          path: documentPath,
          content: baseContent,
          revision: payload.baseRevision,
          scope: payload.scope.kind,
        },
        context: {
          ...(budgetResult.preamble ? { preamble: budgetResult.preamble.content } : {}),
          ...(budgetResult.diagnostics
            ? { diagnostics: budgetResult.diagnostics.content.split('\n') }
            : {}),
          ...(budgetResult.outline ? { outline: budgetResult.outline.content.split('\n') } : {}),
          ...(budgetResult.bibKeys ? { bibKeys: budgetResult.bibKeys.content.split('\n') } : {}),
          ...(history.length > 0 ? { history } : {}),
          ...(attachments.length > 0 ? { attachments } : {}),
        },
      });

      const executeWithCandidate = async (
        candidate: ResolvedProviderWithFallback,
        systemPrompt: string,
        userPrompt: string,
      ) => {
        const cb = this.getCircuitBreaker(candidate.providerId);
        if (!cb.isAllowed()) {
          this.providerRegistry.setCircuitBreakerState(candidate.providerId, cb.getState());
          throw new LLMCircuitBreakerError(
            `Circuit breaker OPEN for provider '${candidate.providerId}'`,
            30_000,
          );
        }

        const callStartMs = Date.now();
        try {
          const res = await withRetry(
            () =>
              candidate.provider.generateStructured({
                modelId: candidate.modelId,
                systemPrompt,
                userPrompt,
                schema: StructuredLLMResponseSchema,
                timeoutMs: this.config.timeoutMs,
              }),
            { maxAttempts: 1 + this.config.maxRetries },
          );
          cb.recordSuccess();
          this.providerRegistry.setCircuitBreakerState(candidate.providerId, cb.getState());
          this.providerRegistry.recordSuccess(candidate.providerId, {
            latencyMs: Date.now() - callStartMs,
            totalTokens: res.usage.totalTokens,
            costMicroUsd: res.usage.costMicroUsd,
          });
          return res;
        } catch (err) {
          cb.recordFailure();
          this.providerRegistry.setCircuitBreakerState(candidate.providerId, cb.getState());
          this.providerRegistry.recordFailure(candidate.providerId, {
            latencyMs: Date.now() - callStartMs,
            error: err,
          });
          throw err;
        }
      };

      let activeCandidate: ResolvedProviderWithFallback = initialResolved;

      const callLLM = async (systemPrompt: string, userPrompt: string) => {
        try {
          return await executeWithCandidate(activeCandidate, systemPrompt, userPrompt);
        } catch (primaryErr) {
          if (isNonFallbackError(primaryErr)) {
            throw primaryErr;
          }

          const currentSpec = formatModelSpec(activeCandidate.providerId, activeCandidate.modelId);
          const candidateEntry = getModelRegistryEntry(
            activeCandidate.modelId,
            activeCandidate.providerId,
          );
          const fallbackSpec = candidateEntry?.fallbackModel ?? this.config.fallbackModel;

          if (!fallbackSpec || fallbackSpec === currentSpec) {
            throw primaryErr;
          }

          let fallbackCandidate: ResolvedProviderWithFallback;
          try {
            fallbackCandidate = this.providerRegistry.resolveWithFallback(fallbackSpec);
          } catch {
            throw primaryErr;
          }

          if (
            fallbackCandidate.providerId === activeCandidate.providerId &&
            fallbackCandidate.modelId === activeCandidate.modelId
          ) {
            throw primaryErr;
          }

          logger.warn(
            {
              proposalId: proposal.id,
              primaryModel: currentSpec,
              fallbackModel: formatModelSpec(
                fallbackCandidate.providerId,
                fallbackCandidate.modelId,
              ),
              err: primaryErr instanceof Error ? primaryErr.message : String(primaryErr),
            },
            'Primary LLM call failed with fallback-eligible error; routing to fallback model',
          );

          const res = await executeWithCandidate(fallbackCandidate, systemPrompt, userPrompt);
          activeCandidate = fallbackCandidate;
          activeProviderId = fallbackCandidate.providerId;
          activeModelId = fallbackCandidate.modelId;
          return res;
        }
      };

      let llmResponse = await callLLM(builtPrompt.systemPrompt, builtPrompt.userPrompt);
      let totalTokensIn = llmResponse.usage.promptTokens;
      let totalTokensOut = llmResponse.usage.completionTokens;

      // Apply deterministic edits with bounded anchor repair (MAX_REPAIR_ATTEMPTS = 1)
      const scopeRange =
        payload.scope.kind === 'selection'
          ? { startOffset: payload.scope.from, endOffset: payload.scope.to }
          : undefined;
      const editOptions = scopeRange ? { scope: 'selection' as const, scopeRange } : undefined;

      let editResult;
      try {
        editResult = applyEdits(baseContent, toLLMEdits(llmResponse.data.edits), editOptions);
      } catch (err) {
        if (err instanceof LLMAnchorError && MAX_REPAIR_ATTEMPTS >= 1) {
          const diagnostics: FailedEditDiagnostic[] = [
            buildAnchorDiagnostic(baseContent, err, llmResponse.data.edits[0]?.op ?? 'replace'),
          ];
          const repairReq = buildAnchorRepairRequest(builtPrompt.userPrompt, diagnostics, 1);
          const repaired = await callLLM(repairReq.systemPrompt, repairReq.userPrompt);
          totalTokensIn += repaired.usage.promptTokens;
          totalTokensOut += repaired.usage.completionTokens;
          llmResponse = repaired;
        } else {
          throw err;
        }
      }

      // Run deterministic edit application + V1–V13 LaTeX safety validators
      const engineName = proposal.document.project.engine.toLowerCase() as
        'pdflatex' | 'xelatex' | 'lualatex';
      const validated = applyAndValidateEdits({
        baseContent,
        edits: llmResponse.data.edits,
        scope: payload.scope,
        engine: engineName,
      });
      editResult = validated.editResult;
      const validationReport = validated.validationReport;
      const validationResults = validated.validationResults;

      const latencyMs = Date.now() - startMs;
      const activeRegistryEntry = getModelRegistryEntry(activeModelId, activeProviderId);
      const activeKnownModel = KNOWN_MODELS[activeModelId];
      const pricingConfig = activeRegistryEntry
        ? toPricingConfig(activeRegistryEntry)
        : activeKnownModel?.pricing;
      const costMicros = BigInt(
        pricingConfig
          ? calculateCostMicroUsd(totalTokensIn, totalTokensOut, pricingConfig)
          : (llmResponse.usage.costMicroUsd ?? 0),
      );

      // Idempotent usage accounting (at most one usage event per proposal)
      const existingUsage = await this.prisma.lLMUsageEvent?.findFirst({
        where: { proposalId: proposal.id },
        select: { id: true },
      });
      if (!existingUsage) {
        await this.aiRepo.recordUsageEvent({
          workspaceId: proposal.document.project.workspaceId,
          userId: proposal.conversation.userId,
          proposalId: proposal.id,
          provider: activeProviderId,
          model: activeModelId,
          tokensIn: totalTokensIn,
          tokensOut: totalTokensOut,
          costMicros,
          latencyMs,
          success: validationReport.isValid,
        });
      }

      if (!validationReport.isValid) {
        const firstErr = validationResults.find((v) => v.severity === 'error');
        await this.aiRepo.failProposal({
          proposalId: proposal.id,
          errorCode: firstErr?.code ?? 'VALIDATION_FAILED',
          errorMessage: firstErr?.message ?? 'Proposed edits failed LaTeX safety validation.',
          validation: validationResults as Prisma.InputJsonValue,
          latencyMs,
        });

        void this.realtimeEmitter.emitAIProposalUpdated({
          projectId: payload.projectId,
          documentId: payload.documentId,
          proposalId: proposal.id,
          status: 'FAILED',
          errorCode: firstErr?.code ?? 'VALIDATION_FAILED',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // Stale revision detection against authoritative current document
      const latestDoc = await this.prisma.document.findUnique({
        where: { id: proposal.documentId },
        select: { revision: true, contentHash: true },
      });

      const isStale =
        !latestDoc ||
        latestDoc.revision !== proposal.baseRevision ||
        latestDoc.contentHash !== proposal.baseContentHash;

      const finalStatus: 'PENDING' | 'STALE' = isStale ? 'STALE' : 'PENDING';
      const proposedContentHash = crypto
        .createHash('sha256')
        .update(editResult.proposedContent, 'utf8')
        .digest('hex');

      const completed = await this.aiRepo.completeProposalGeneration({
        proposalId: proposal.id,
        conversationId: proposal.conversationId,
        provider: activeProviderId,
        model: activeModelId,
        status: finalStatus,
        editOps: llmResponse.data.edits as unknown as Prisma.InputJsonValue,
        proposedContent: editResult.proposedContent,
        proposedContentHash,
        summary: llmResponse.data.summary.slice(0, 2000),
        diffStats: editResult.diffStats as unknown as Prisma.InputJsonValue,
        validation: validationResults as unknown as Prisma.InputJsonValue,
        tokensIn: totalTokensIn,
        tokensOut: totalTokensOut,
        costMicros,
        latencyMs,
      });

      if (completed) {
        void this.realtimeEmitter.emitAIProposalUpdated({
          projectId: payload.projectId,
          documentId: payload.documentId,
          proposalId: proposal.id,
          status: finalStatus,
          summary: llmResponse.data.summary.slice(0, 2000),
          diffStats: editResult.diffStats,
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err: unknown) {
      const latencyMs = Date.now() - startMs;
      const errorCode =
        err instanceof LLMError
          ? err.code
          : ((err as { code?: string })?.code ?? 'AI_GENERATION_FAILED');
      const errorMessage = err instanceof Error ? err.message : 'AI proposal generation failed.';

      logger.error({ err, proposalId: proposal.id, errorCode }, 'AI proposal generation failed');

      await this.aiRepo.failProposal({
        proposalId: proposal.id,
        errorCode: String(errorCode),
        errorMessage,
        latencyMs,
      });

      void this.realtimeEmitter.emitAIProposalUpdated({
        projectId: payload.projectId,
        documentId: payload.documentId,
        proposalId: proposal.id,
        status: 'FAILED',
        errorCode: String(errorCode),
        timestamp: new Date().toISOString(),
      });
    }
  }

  public async close(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
      this.worker = undefined;
    }
  }
}
