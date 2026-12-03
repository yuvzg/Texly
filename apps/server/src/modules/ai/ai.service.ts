import crypto from 'node:crypto';
import { z } from 'zod';
import type { PrismaClient, AIConversation, AIMessage, AIProposal, Prisma } from '@texly/db';
import { LLMError } from '@texly/llm';
import type {
  AIConversationDTO,
  AIMessageDTO,
  CreateAIMessageRequest,
  CreateConversationRequest,
  ProposalDTO,
  AIScope,
} from '@texly/shared';
import {
  AIScopeSchema,
  ErrorCodeEnum,
  type AcceptProposalResponseData,
  type RejectProposalResponseData,
} from '@texly/shared';
import { AppError } from '../../http/middleware/error-handler.js';
import type { AIRepository } from './ai.repository.js';
import type { AIQueueService } from '../../infrastructure/queues/ai-queue.service.js';
import type { RealtimeEmitter } from '../../realtime/realtime-emitter.js';
import type { AIProviderRegistry, ProviderHealthMetrics } from './ai-provider.registry.js';
import {
  DEFAULT_OPENROUTER_MODEL_ID,
  formatModelSpec,
  isModelApproved,
  listApprovedModels,
  parseModelSpec,
} from './ai-model-registry.js';
import { applyAndValidateEdits, validateStoredEditOps } from './ai-validation.helper.js';

const PROPOSAL_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const USER_RATE_LIMIT_PER_HOUR = 60;
const DEFAULT_DAILY_USER_QUOTA = 100;
const WORKSPACE_DAILY_CAP_MICROS = 5_000_000n; // $5.00/day default cap

export interface AIServiceConfig {
  defaultProvider?: string | undefined;
  defaultModel?: string | undefined;
  fallbackModel?: string | undefined;
  dailyUserQuota?: number | undefined;
  dailyWorkspaceQuotaMicros?: bigint | undefined;
}

export interface AvailableModelDTO {
  providerId: string;
  modelId: string;
  spec: string;
  displayName: string;
  contextWindow: number;
  maxOutputTokens: number;
  supportsStructuredOutput: boolean;
  supportsJsonMode: boolean;
  available: boolean;
  fallbackModel?: string | undefined;
}

export interface AIHealthStatsDTO {
  defaultProvider: string;
  defaultModel: string | null;
  fallbackModel: string | null;
  providers: Record<string, ProviderHealthMetrics>;
}

export class AIService {
  private readonly config: {
    defaultProvider: string;
    defaultModel?: string | undefined;
    fallbackModel?: string | undefined;
    dailyUserQuota: number;
    dailyWorkspaceQuotaMicros: bigint;
  };

  constructor(
    private readonly prisma: PrismaClient,
    private readonly aiRepo: AIRepository,
    private readonly aiQueueService: AIQueueService,
    private readonly realtimeEmitter: RealtimeEmitter,
    private readonly providerRegistry: AIProviderRegistry,
    config: AIServiceConfig = {},
  ) {
    this.config = {
      defaultProvider: config.defaultProvider ?? 'openrouter',
      defaultModel: config.defaultModel,
      fallbackModel: config.fallbackModel,
      dailyUserQuota: config.dailyUserQuota ?? DEFAULT_DAILY_USER_QUOTA,
      dailyWorkspaceQuotaMicros: config.dailyWorkspaceQuotaMicros ?? WORKSPACE_DAILY_CAP_MICROS,
    };
  }

  public listAvailableModels(): AvailableModelDTO[] {
    return listApprovedModels({ enabledOnly: true }).map((entry) => ({
      providerId: entry.providerId,
      modelId: entry.modelId,
      spec: formatModelSpec(entry.providerId, entry.modelId),
      displayName: entry.displayName,
      contextWindow: entry.contextWindow,
      maxOutputTokens: entry.maxOutputTokens,
      supportsStructuredOutput: entry.supportsStructuredOutput,
      supportsJsonMode: entry.supportsJsonMode,
      available: this.providerRegistry.hasProvider(entry.providerId),
      ...(entry.fallbackModel ? { fallbackModel: entry.fallbackModel } : {}),
    }));
  }

  public getHealthStats(): AIHealthStatsDTO {
    return {
      defaultProvider: this.config.defaultProvider,
      defaultModel: this.config.defaultModel ?? null,
      fallbackModel: this.config.fallbackModel ?? null,
      providers: this.providerRegistry.getAllProviderMetrics(),
    };
  }

  public async testConnectivity(options?: {
    model?: string | undefined;
    prompt?: string | undefined;
  }): Promise<{
    ok: boolean;
    providerId: string;
    modelId: string;
    latencyMs: number;
    reply: string;
    usage: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      costMicroUsd: number;
    };
  }> {
    const requestedSpec = options?.model?.trim()
      ? options.model.trim()
      : (this.config.defaultModel ??
        formatModelSpec(this.config.defaultProvider, DEFAULT_OPENROUTER_MODEL_ID));
    const parsedSpec = parseModelSpec(requestedSpec, this.config.defaultProvider);
    const normalizedSpec = formatModelSpec(parsedSpec.providerId, parsedSpec.modelId);

    let resolved;
    try {
      resolved = this.providerRegistry.resolve(normalizedSpec);
    } catch (err) {
      throw new AppError(
        ErrorCodeEnum.CONFLICT,
        503,
        err instanceof Error ? err.message : 'Configured AI provider is unavailable.',
      );
    }

    const ConnectivitySchema = z.object({
      status: z.string().min(1),
      reply: z.string().min(1),
    });

    const startedAt = Date.now();
    try {
      const response = await resolved.provider.generateStructured({
        modelId: resolved.modelId,
        systemPrompt:
          'You are a connectivity check endpoint. Respond ONLY with a valid JSON object matching {"status":"ok","reply":"<short confirmation>"}.',
        userPrompt: options?.prompt?.trim() || 'Confirm API connectivity in one short sentence.',
        schema: ConnectivitySchema,
        temperature: 0,
        timeoutMs: 30_000,
      });

      const latencyMs = Date.now() - startedAt;
      this.providerRegistry.recordSuccess(resolved.providerId, {
        latencyMs,
        totalTokens: response.usage.totalTokens,
        costMicroUsd: response.usage.costMicroUsd,
      });

      return {
        ok: true,
        providerId: resolved.providerId,
        modelId: response.modelId,
        latencyMs,
        reply: response.data.reply,
        usage: {
          promptTokens: response.usage.promptTokens,
          completionTokens: response.usage.completionTokens,
          totalTokens: response.usage.totalTokens,
          costMicroUsd: response.usage.costMicroUsd ?? 0,
        },
      };
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      if (err instanceof LLMError) {
        this.providerRegistry.recordFailure(resolved.providerId, { latencyMs, error: err });
        const status =
          err.code === 'PROVIDER_RATE_LIMITED' ? 429 : err.code === 'TIMEOUT' ? 504 : 502;
        throw new AppError(
          ErrorCodeEnum.CONFLICT,
          status,
          `OpenRouter connectivity check failed: ${err.message}`,
          {
            code: err.code,
            providerId: resolved.providerId,
            modelId: resolved.modelId,
          },
        );
      }
      throw err;
    }
  }

  public toConversationDTO(conv: AIConversation): AIConversationDTO {
    return {
      id: conv.id,
      projectId: conv.projectId,
      title: conv.title,
      archived: conv.archivedAt !== null,
      createdAt: conv.createdAt.toISOString(),
      updatedAt: conv.updatedAt.toISOString(),
    };
  }

  public toMessageDTO(msg: AIMessage): AIMessageDTO {
    return {
      id: msg.id,
      conversationId: msg.conversationId,
      role: msg.role.toLowerCase() as AIMessageDTO['role'],
      content: msg.content,
      ...(msg.model ? { model: msg.model } : {}),
      createdAt: msg.createdAt.toISOString(),
    };
  }

  public toProposalDTO(proposal: AIProposal): ProposalDTO {
    const diffStats = (proposal.diffStats as ProposalDTO['diffStats'] | null) ?? {
      added: 0,
      removed: 0,
      hunks: 0,
    };
    const validation = (proposal.validation as ProposalDTO['validation'] | null) ?? [];
    const editOps = (proposal.editOps as ProposalDTO['editOps'] | null) ?? undefined;

    return {
      id: proposal.id,
      conversationId: proposal.conversationId,
      documentId: proposal.documentId,
      status: proposal.status,
      baseRevision: proposal.baseRevision,
      baseContentHash: proposal.baseContentHash,
      model: proposal.model,
      provider: proposal.provider,
      summary: proposal.summary ?? '',
      diffStats,
      validation,
      ...(proposal.proposedContent !== null ? { proposedContent: proposal.proposedContent } : {}),
      ...(editOps ? { editOps } : {}),
      errorCode: proposal.errorCode ?? null,
      errorMessage: proposal.errorMessage ?? null,
      ...(proposal.tokensIn !== null ? { tokensIn: proposal.tokensIn } : {}),
      ...(proposal.tokensOut !== null ? { tokensOut: proposal.tokensOut } : {}),
      createdAt: proposal.createdAt.toISOString(),
      expiresAt: (
        proposal.expiresAt ?? new Date(proposal.createdAt.getTime() + PROPOSAL_TTL_MS)
      ).toISOString(),
      resolvedAt: proposal.resolvedAt ? proposal.resolvedAt.toISOString() : null,
      resultRevision: proposal.resultRevision ?? null,
    };
  }

  public async createConversation(
    userId: string,
    projectId: string,
    input: CreateConversationRequest,
  ): Promise<AIConversationDTO> {
    const access = await this.aiRepo.getProjectAccess(projectId, userId);
    if (!access.hasAccess) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project not found.');
    }
    if (!access.isEditor) {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project editors and owners can start AI conversations.',
      );
    }

    const conv = await this.aiRepo.createConversation(projectId, userId, input.title);
    return this.toConversationDTO(conv);
  }

  public async listConversations(userId: string, projectId: string): Promise<AIConversationDTO[]> {
    const access = await this.aiRepo.getProjectAccess(projectId, userId);
    if (!access.hasAccess) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project not found.');
    }

    const items = await this.aiRepo.listConversations(projectId, userId);
    return items.map((c) => this.toConversationDTO(c));
  }

  public async sendMessage(
    userId: string,
    conversationId: string,
    input: CreateAIMessageRequest,
  ): Promise<{ message: AIMessageDTO; proposal: ProposalDTO }> {
    const conv = await this.aiRepo.findConversationById(conversationId);
    if (!conv || conv.archivedAt !== null) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Conversation not found.');
    }
    if (conv.userId !== userId) {
      throw new AppError(ErrorCodeEnum.FORBIDDEN, 403, 'You do not own this conversation.');
    }

    return this.enqueueProposal({
      userId,
      projectId: conv.projectId,
      conversationId: conv.id,
      input,
    });
  }

  public async createDocumentProposal(
    userId: string,
    projectId: string,
    documentId: string,
    input: Omit<CreateAIMessageRequest, 'documentId'>,
  ): Promise<{ message: AIMessageDTO; proposal: ProposalDTO }> {
    const conv = await this.aiRepo.findOrCreateDefaultConversation(projectId, userId);
    return this.enqueueProposal({
      userId,
      projectId,
      conversationId: conv.id,
      input: {
        ...input,
        documentId,
      },
    });
  }

  private validateScopeBounds(scope: AIScope, content: string): void {
    if (scope.kind === 'selection') {
      if (scope.to <= scope.from || scope.to > content.length) {
        throw new AppError(
          ErrorCodeEnum.VALIDATION_FAILED,
          422,
          'Selection scope offsets are out of bounds for the current document.',
        );
      }
    }
  }

  private async enqueueProposal(params: {
    userId: string;
    projectId: string;
    conversationId: string;
    input: CreateAIMessageRequest;
  }): Promise<{ message: AIMessageDTO; proposal: ProposalDTO }> {
    const { userId, projectId, conversationId, input } = params;

    const access = await this.aiRepo.getProjectAccess(projectId, userId);
    if (!access.hasAccess) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project not found.');
    }
    if (!access.isEditor) {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project editors and owners can generate AI proposals.',
      );
    }

    // Rate limit & daily user/workspace quota enforcement
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentCount = await this.aiRepo.countUserRequestsSince(userId, oneHourAgo);
    if (recentCount >= USER_RATE_LIMIT_PER_HOUR) {
      throw new AppError(
        ErrorCodeEnum.AI_RATE_LIMITED,
        429,
        'Hourly AI request limit exceeded. Please wait before submitting another request.',
      );
    }

    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const dailyUserCount = await this.aiRepo.countUserRequestsSince(userId, oneDayAgo);
    if (dailyUserCount >= this.config.dailyUserQuota) {
      throw new AppError(
        ErrorCodeEnum.AI_QUOTA_EXCEEDED,
        429,
        'User daily AI request quota exceeded.',
      );
    }

    const dailySpend = await this.aiRepo.sumWorkspaceCostSince(access.workspaceId, oneDayAgo);
    if (dailySpend >= this.config.dailyWorkspaceQuotaMicros) {
      throw new AppError(
        ErrorCodeEnum.AI_QUOTA_EXCEEDED,
        429,
        'Workspace daily AI usage quota exceeded.',
      );
    }

    // Validate approved model & resolve configured provider (with fallback)
    const requestedSpec = input.model?.trim()
      ? input.model.trim()
      : (this.config.defaultModel ??
        formatModelSpec(this.config.defaultProvider, DEFAULT_OPENROUTER_MODEL_ID));
    const parsedSpec = parseModelSpec(requestedSpec, this.config.defaultProvider);
    const normalizedSpec = formatModelSpec(parsedSpec.providerId, parsedSpec.modelId);

    const isCustomRegisteredModel = (() => {
      try {
        const direct = this.providerRegistry.resolve(normalizedSpec);
        return direct.provider.models.some((m) => m.id === parsedSpec.modelId);
      } catch {
        return false;
      }
    })();

    if (!isModelApproved(parsedSpec.modelId, parsedSpec.providerId) && !isCustomRegisteredModel) {
      throw new AppError(
        ErrorCodeEnum.VALIDATION_FAILED,
        422,
        `Requested AI model '${requestedSpec}' is not an approved model.`,
      );
    }

    let providerId = parsedSpec.providerId;
    let modelId = parsedSpec.modelId;
    try {
      const resolved = this.providerRegistry.resolveWithFallback(normalizedSpec);
      providerId = resolved.providerId;
      modelId = resolved.modelId;
    } catch {
      if (this.config.fallbackModel) {
        try {
          const fallbackResolved = this.providerRegistry.resolveWithFallback(
            this.config.fallbackModel,
          );
          providerId = fallbackResolved.providerId;
          modelId = fallbackResolved.modelId;
        } catch {
          throw new AppError(
            ErrorCodeEnum.AI_UNAVAILABLE,
            503,
            `Requested AI model '${requestedSpec}' is not available on this server.`,
          );
        }
      } else {
        throw new AppError(
          ErrorCodeEnum.AI_UNAVAILABLE,
          503,
          `Requested AI model '${requestedSpec}' is not available on this server.`,
        );
      }
    }

    // Capture authoritative immutable document snapshot
    const doc = await this.prisma.document.findFirst({
      where: {
        id: input.documentId,
        projectId,
        file: { deletedAt: null },
      },
      include: { file: true },
    });

    if (!doc) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Document not found in project.');
    }

    if (doc.revision !== input.baseRevision) {
      throw new AppError(
        ErrorCodeEnum.REVISION_CONFLICT,
        409,
        'Document has changed since your request was prepared. Refresh and try again.',
        { serverRevision: doc.revision, serverHash: doc.contentHash },
      );
    }

    this.validateScopeBounds(input.scope, doc.content);

    // Validate attachment ownership if provided
    if (input.include.attachments.length > 0) {
      const attachedFiles = await this.prisma.projectFile.findMany({
        where: {
          id: { in: input.include.attachments },
          projectId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (attachedFiles.length !== input.include.attachments.length) {
        throw new AppError(
          ErrorCodeEnum.VALIDATION_FAILED,
          422,
          'One or more attachment files do not belong to this project.',
        );
      }
    }

    // Capture immutable base snapshot inside contextManifest so worker never relies on mutable state
    const normalizedContent = doc.content.replace(/\r\n/g, '\n');
    const baseContentHash =
      doc.contentHash ||
      crypto.createHash('sha256').update(normalizedContent, 'utf8').digest('hex');

    const contextManifest: Prisma.InputJsonValue = {
      documentPath: doc.file.path,
      baseContent: normalizedContent,
      baseRevision: doc.revision,
      baseContentHash,
      attachmentIds: input.include.attachments,
      includeCompileErrors: input.include.compileErrors,
    };

    const expiresAt = new Date(Date.now() + PROPOSAL_TTL_MS);

    const { message, proposal } = await this.aiRepo.createProposalRequest({
      conversationId,
      documentId: doc.id,
      userContent: input.content,
      mode: input.mode,
      provider: providerId,
      model: modelId,
      promptVersion: 'v1',
      baseRevision: doc.revision,
      baseContentHash,
      scope: input.scope as Prisma.InputJsonValue,
      contextManifest,
      supersede: input.include.supersede,
      expiresAt,
    });

    // Enqueue BullMQ job; clean up active proposal if enqueue fails
    try {
      await this.aiQueueService.addGenerateJob({
        version: 1,
        proposalId: proposal.id,
        projectId,
        conversationId,
        documentId: doc.id,
        baseRevision: doc.revision,
        baseContentHash,
        prompt: input.content,
        model: formatModelSpec(providerId, modelId),
        reasoningEffort: input.reasoningEffort,
        scope: input.scope,
        attachments: input.include.attachments,
        includeCompileErrors: input.include.compileErrors,
        createdAt: proposal.createdAt.toISOString(),
      });
    } catch (err) {
      await this.aiRepo.failProposal({
        proposalId: proposal.id,
        errorCode: 'QUEUE_ENQUEUE_FAILED',
        errorMessage: 'Failed to enqueue AI proposal job.',
      });
      throw new AppError(
        ErrorCodeEnum.INTERNAL,
        500,
        'Failed to enqueue AI proposal generation job.',
        { cause: err instanceof Error ? err.message : String(err) },
      );
    }

    void this.realtimeEmitter.emitAIProposalUpdated({
      projectId,
      documentId: doc.id,
      proposalId: proposal.id,
      status: 'QUEUED',
      timestamp: new Date().toISOString(),
    });

    return {
      message: this.toMessageDTO(message),
      proposal: this.toProposalDTO(proposal),
    };
  }

  public async getProposal(userId: string, proposalId: string): Promise<ProposalDTO> {
    const proposal = await this.aiRepo.findProposalWithContext(proposalId);
    if (!proposal) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'AI proposal not found.');
    }

    const access = await this.aiRepo.getProjectAccess(proposal.document.projectId, userId);
    if (!access.hasAccess) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'AI proposal not found.');
    }

    return this.toProposalDTO(proposal);
  }

  public async listDocumentProposals(
    userId: string,
    projectId: string,
    documentId: string,
    options: { limit?: number | undefined; cursor?: string | undefined } = {},
  ): Promise<ProposalDTO[]> {
    const access = await this.aiRepo.getProjectAccess(projectId, userId);
    if (!access.hasAccess) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project not found.');
    }

    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, projectId },
      select: { id: true },
    });
    if (!doc) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Document not found.');
    }

    const proposals = await this.aiRepo.listProposalsForDocument({
      documentId,
      limit: Math.min(Math.max(options.limit ?? 20, 1), 100),
      cursor: options.cursor,
    });

    return proposals.map((p) => this.toProposalDTO(p));
  }

  public async cancelProposal(userId: string, proposalId: string): Promise<{ cancelled: boolean }> {
    const proposal = await this.aiRepo.findProposalWithContext(proposalId);
    if (!proposal) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'AI proposal not found.');
    }

    const access = await this.aiRepo.getProjectAccess(proposal.document.projectId, userId);
    if (!access.hasAccess) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'AI proposal not found.');
    }
    if (!access.isEditor) {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project editors and owners can cancel AI proposals.',
      );
    }

    const cancelled = await this.aiRepo.cancelProposal(proposalId, userId);
    if (!cancelled) {
      throw new AppError(
        ErrorCodeEnum.CONFLICT,
        409,
        `Cannot cancel proposal in terminal status '${proposal.status}'.`,
      );
    }

    await this.aiQueueService.removeJob(proposalId);
    await this.aiQueueService.publishCancellation(proposalId);

    void this.realtimeEmitter.emitAIProposalUpdated({
      projectId: proposal.document.projectId,
      documentId: proposal.documentId,
      proposalId,
      status: 'CANCELLED',
      timestamp: new Date().toISOString(),
    });

    return { cancelled: true };
  }

  public async acceptProposal(
    userId: string,
    proposalId: string,
    expectedBaseRevision: number,
  ): Promise<AcceptProposalResponseData> {
    const proposal = await this.aiRepo.findProposalWithContext(proposalId);
    if (!proposal) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'AI proposal not found.');
    }

    const access = await this.aiRepo.getProjectAccess(proposal.document.projectId, userId);
    if (!access.hasAccess) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'AI proposal not found.');
    }
    if (!access.isEditor) {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project editors and owners can accept AI proposals.',
      );
    }

    const result = await this.aiRepo.acceptProposalAtomically({
      proposalId,
      userId,
      expectedBaseRevision,
      recomputeProposedContent: ({ baseContent, editOps, scope, engine }) => {
        const parsedEdits = validateStoredEditOps(editOps);
        const parsedScope = AIScopeSchema.safeParse(scope);
        if (!parsedScope.success) {
          throw new AppError(ErrorCodeEnum.CONFLICT, 409, 'Stored AI proposal scope is invalid.');
        }

        const { editResult, validationReport } = applyAndValidateEdits({
          baseContent,
          edits: parsedEdits,
          scope: parsedScope.data,
          engine,
        });

        if (validationReport.errorCount > 0) {
          throw new AppError(
            ErrorCodeEnum.CONFLICT,
            409,
            'Proposal failed safety validation and cannot be accepted.',
            { issues: validationReport.issues },
          );
        }

        const contentHash = crypto
          .createHash('sha256')
          .update(editResult.proposedContent, 'utf8')
          .digest('hex');

        return {
          proposedContent: editResult.proposedContent,
          contentHash,
        };
      },
    });

    void this.realtimeEmitter.emitDocumentRevisionChanged({
      projectId: result.projectId,
      documentId: result.documentId,
      revision: result.revision,
      contentHash: result.contentHash,
      byUserId: userId,
      timestamp: result.updatedAt,
    });

    void this.realtimeEmitter.emitAIProposalUpdated({
      projectId: result.projectId,
      documentId: result.documentId,
      proposalId,
      status: 'ACCEPTED',
      timestamp: result.updatedAt,
    });

    return {
      documentId: result.documentId,
      revision: result.revision,
      contentHash: result.contentHash,
      proposalId,
      status: 'ACCEPTED',
    };
  }

  public async rejectProposal(
    userId: string,
    proposalId: string,
  ): Promise<RejectProposalResponseData> {
    const proposal = await this.aiRepo.findProposalWithContext(proposalId);
    if (!proposal) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'AI proposal not found.');
    }

    const access = await this.aiRepo.getProjectAccess(proposal.document.projectId, userId);
    if (!access.hasAccess) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'AI proposal not found.');
    }
    if (!access.isEditor) {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project editors and owners can reject AI proposals.',
      );
    }

    const outcome = await this.aiRepo.rejectProposal(proposalId, userId);
    if (outcome === 'not_found') {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'AI proposal not found.');
    }
    if (outcome === 'conflict') {
      throw new AppError(
        ErrorCodeEnum.CONFLICT,
        409,
        `Cannot reject proposal in status '${proposal.status}'.`,
        { status: proposal.status },
      );
    }

    if (outcome === 'rejected') {
      void this.realtimeEmitter.emitAIProposalUpdated({
        projectId: proposal.document.projectId,
        documentId: proposal.documentId,
        proposalId,
        status: 'REJECTED',
        timestamp: new Date().toISOString(),
      });
    }

    return { status: 'REJECTED' };
  }
}
