import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'node:crypto';
import type { Job } from 'bullmq';
import type { AIGenerateJobV1, StructuredLLMResponse } from '@texly/shared';
import {
  LLMProviderError,
  LLMValidationError,
  MockLLMProvider,
  type LLMProvider,
} from '@texly/llm';
import { AIProviderRegistry } from '../ai-provider.registry.js';
import { AIService } from '../ai.service.js';
import { AIWorker } from '../ai.worker.js';
import type { AIRepository } from '../ai.repository.js';
import { DEFAULT_OPENROUTER_MODEL_SPEC } from '../ai-model-registry.js';
import type { AIQueueService } from '../../../infrastructure/queues/ai-queue.service.js';
import type { RealtimeEmitter } from '../../../realtime/realtime-emitter.js';

const BASE_LATEX = [
  '\\documentclass{article}',
  '\\begin{document}',
  '\\section{Introduction}',
  'Hello world.',
  '\\end{document}',
].join('\n');

const BASE_HASH = crypto.createHash('sha256').update(BASE_LATEX, 'utf8').digest('hex');

function makeJob(overrides: Partial<AIGenerateJobV1> = {}): Job<AIGenerateJobV1> {
  return {
    id: '01931a00-0000-7000-8000-000000000101',
    data: {
      version: 1,
      proposalId: '01931a00-0000-7000-8000-000000000101',
      projectId: '01931a00-0000-7000-8000-000000000102',
      conversationId: '01931a00-0000-7000-8000-000000000103',
      documentId: '01931a00-0000-7000-8000-000000000104',
      baseRevision: 1,
      baseContentHash: BASE_HASH,
      prompt: 'Expand the introduction.',
      model: 'mock-provider:mock-model-1',
      reasoningEffort: 'medium',
      scope: { kind: 'file' },
      attachments: [],
      includeCompileErrors: false,
      createdAt: new Date().toISOString(),
      ...overrides,
    },
  } as unknown as Job<AIGenerateJobV1>;
}

describe('Phase 14 AI Proposal Worker & Provider Registry', () => {
  let mockProvider: MockLLMProvider;
  let registry: AIProviderRegistry;
  let mockRepo: Record<string, ReturnType<typeof vi.fn>>;
  let mockPrisma: Record<string, unknown>;
  let mockEmitter: { emitAIProposalUpdated: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    mockProvider = new MockLLMProvider();
    registry = new AIProviderRegistry({}, [mockProvider]);

    mockRepo = {
      findProposalWithContext: vi.fn().mockResolvedValue({
        id: '01931a00-0000-7000-8000-000000000101',
        conversationId: '01931a00-0000-7000-8000-000000000103',
        requestMessageId: '01931a00-0000-7000-8000-000000000105',
        documentId: '01931a00-0000-7000-8000-000000000104',
        status: 'QUEUED',
        baseRevision: 1,
        baseContentHash: BASE_HASH,
        contextManifest: {
          documentPath: 'main.tex',
          baseContent: BASE_LATEX,
          baseRevision: 1,
          baseContentHash: BASE_HASH,
        },
        conversation: { userId: '01931a00-0000-7000-8000-000000000106' },
        document: {
          id: '01931a00-0000-7000-8000-000000000104',
          projectId: '01931a00-0000-7000-8000-000000000102',
          content: BASE_LATEX,
          file: { path: 'main.tex' },
          project: {
            id: '01931a00-0000-7000-8000-000000000102',
            workspaceId: '01931a00-0000-7000-8000-000000000107',
            engine: 'PDFLATEX',
          },
        },
      }),
      markGenerating: vi.fn().mockResolvedValue(true),
      listConversationHistory: vi.fn().mockResolvedValue([]),
      recordUsageEvent: vi.fn().mockResolvedValue(undefined),
      completeProposalGeneration: vi.fn().mockResolvedValue(true),
      failProposal: vi.fn().mockResolvedValue(true),
    };

    mockPrisma = {
      projectFile: { findMany: vi.fn().mockResolvedValue([]) },
      compilation: { findFirst: vi.fn().mockResolvedValue(null) },
      document: {
        findUnique: vi.fn().mockResolvedValue({ revision: 1, contentHash: BASE_HASH }),
      },
    };

    mockEmitter = {
      emitAIProposalUpdated: vi.fn().mockResolvedValue(undefined),
    };
  });

  it('resolves configured providers and rejects unconfigured providers', () => {
    const resolved = registry.resolve('mock-provider:mock-model-1');
    expect(resolved.providerId).toBe('mock-provider');
    expect(resolved.modelId).toBe('mock-model-1');
    expect(() => registry.resolve('unknown:model')).toThrow(/not configured/i);
  });

  it('generates PENDING proposal, runs V1-V13 validators, records integer micro-USD usage, and leaves document untouched', async () => {
    const validResponse: StructuredLLMResponse = {
      summary: 'Expanded the introduction paragraph.',
      edits: [
        {
          id: 'op-1',
          op: 'replace',
          anchor: 'Hello world.',
          content: 'Hello world! This paper introduces Texly.',
        },
      ],
      warnings: [],
    };
    mockProvider.setResponse(validResponse);

    const worker = new AIWorker(
      mockPrisma as never,
      mockRepo as unknown as AIRepository,
      registry,
      mockEmitter as unknown as RealtimeEmitter,
      {},
    );

    await worker.processJob(makeJob());

    expect(mockRepo.completeProposalGeneration).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'PENDING',
        summary: 'Expanded the introduction paragraph.',
        proposedContent: expect.stringContaining('This paper introduces Texly.'),
      }),
    );
    expect(mockRepo.recordUsageEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        costMicros: expect.any(BigInt),
      }),
    );
    expect(mockEmitter.emitAIProposalUpdated).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PENDING' }),
    );
  });

  it('rejects proposals introducing dangerous TeX primitives (V11)', async () => {
    const unsafeResponse: StructuredLLMResponse = {
      summary: 'Unsafe shell escape.',
      edits: [
        {
          id: 'op-1',
          op: 'replace',
          anchor: 'Hello world.',
          content: '\\immediate\\write18{rm -rf /}',
        },
      ],
      warnings: [],
    };
    mockProvider.setResponse(unsafeResponse);

    const worker = new AIWorker(
      mockPrisma as never,
      mockRepo as unknown as AIRepository,
      registry,
      mockEmitter as unknown as RealtimeEmitter,
      {},
    );

    await worker.processJob(makeJob());

    expect(mockRepo.completeProposalGeneration).not.toHaveBeenCalled();
    expect(mockRepo.failProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: expect.stringMatching(/V11/i),
      }),
    );
    expect(mockEmitter.emitAIProposalUpdated).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'FAILED' }),
    );
  });

  it('marks proposal STALE if document revision changed during generation', async () => {
    mockProvider.setResponse({
      summary: 'Valid edit on old revision.',
      edits: [
        {
          id: 'op-1',
          op: 'replace',
          anchor: 'Hello world.',
          content: 'Updated intro.',
        },
      ],
      warnings: [],
    } satisfies StructuredLLMResponse);

    (mockPrisma.document as { findUnique: ReturnType<typeof vi.fn> }).findUnique.mockResolvedValue({
      revision: 2,
      contentHash: '0'.repeat(64),
    });

    const worker = new AIWorker(
      mockPrisma as never,
      mockRepo as unknown as AIRepository,
      registry,
      mockEmitter as unknown as RealtimeEmitter,
      {},
    );

    await worker.processJob(makeJob());

    expect(mockRepo.completeProposalGeneration).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'STALE' }),
    );
    expect(mockEmitter.emitAIProposalUpdated).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'STALE' }),
    );
  });

  it('is idempotent when proposal is not in QUEUED state', async () => {
    mockRepo.markGenerating!.mockResolvedValue(false);

    const worker = new AIWorker(
      mockPrisma as never,
      mockRepo as unknown as AIRepository,
      registry,
      mockEmitter as unknown as RealtimeEmitter,
      {},
    );

    await worker.processJob(makeJob());

    expect(mockProvider.requestHistory).toHaveLength(0);
    expect(mockRepo.completeProposalGeneration).not.toHaveBeenCalled();
  });

  it('falls back to configured fallbackModel on 5xx error and updates provider health metrics', async () => {
    const failingPrimary: LLMProvider = {
      id: 'primary-provider',
      name: 'Primary',
      models: [
        {
          id: 'primary-model',
          name: 'Primary',
          provider: 'primary-provider',
          contextWindow: 128_000,
          maxOutputTokens: 4096,
          supportsStructuredOutput: true,
        },
      ],
      generateStructured: vi.fn().mockRejectedValue(
        new LLMProviderError('Upstream 503', {
          code: 'PROVIDER_ERROR',
          isRetryable: false,
          details: { status: 503 },
        }),
      ),
      normalizeError: (e) => e as never,
    };

    const fallbackProvider = new MockLLMProvider();
    fallbackProvider.setResponse({
      summary: 'Fallback succeeded.',
      edits: [{ id: 'op-1', op: 'replace', anchor: 'Hello world.', content: 'Fallback intro.' }],
      warnings: [],
    });

    const fallbackRegistry = new AIProviderRegistry({}, [failingPrimary, fallbackProvider]);

    const worker = new AIWorker(
      mockPrisma as never,
      mockRepo as unknown as AIRepository,
      fallbackRegistry,
      mockEmitter as unknown as RealtimeEmitter,
      {},
      { fallbackModel: 'mock-provider:mock-model-1', maxRetries: 0 },
    );

    await worker.processJob(makeJob({ model: 'primary-provider:primary-model' }));

    expect(mockRepo.completeProposalGeneration).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'PENDING',
        provider: 'mock-provider',
        model: 'mock-model-1',
      }),
    );
    expect(fallbackRegistry.getProviderMetrics('primary-provider').failureCount).toBe(1);
    expect(fallbackRegistry.getProviderMetrics('mock-provider').successCount).toBe(1);
  });

  it('never falls back on 4xx auth/user errors', async () => {
    const authFailPrimary: LLMProvider = {
      id: 'primary-provider',
      name: 'Primary',
      models: [
        {
          id: 'primary-model',
          name: 'Primary',
          provider: 'primary-provider',
          contextWindow: 128_000,
          maxOutputTokens: 4096,
          supportsStructuredOutput: true,
        },
      ],
      generateStructured: vi.fn().mockRejectedValue(
        new LLMProviderError('Unauthorized (401)', {
          code: 'PROVIDER_ERROR',
          isRetryable: false,
          details: { status: 401 },
        }),
      ),
      normalizeError: (e) => e as never,
    };

    const fallbackProvider = new MockLLMProvider();
    const fallbackRegistry = new AIProviderRegistry({}, [authFailPrimary, fallbackProvider]);

    const worker = new AIWorker(
      mockPrisma as never,
      mockRepo as unknown as AIRepository,
      fallbackRegistry,
      mockEmitter as unknown as RealtimeEmitter,
      {},
      { fallbackModel: 'mock-provider:mock-model-1', maxRetries: 0 },
    );

    await worker.processJob(makeJob({ model: 'primary-provider:primary-model' }));

    expect(fallbackProvider.requestHistory).toHaveLength(0);
    expect(mockRepo.failProposal).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'PROVIDER_ERROR' }),
    );
  });

  it('never falls back on validation errors', async () => {
    const validationFailPrimary: LLMProvider = {
      id: 'primary-provider',
      name: 'Primary',
      models: [
        {
          id: 'primary-model',
          name: 'Primary',
          provider: 'primary-provider',
          contextWindow: 128_000,
          maxOutputTokens: 4096,
          supportsStructuredOutput: true,
        },
      ],
      generateStructured: vi.fn().mockRejectedValue(new LLMValidationError('Invalid schema')),
      normalizeError: (e) => e as never,
    };

    const fallbackProvider = new MockLLMProvider();
    const fallbackRegistry = new AIProviderRegistry({}, [validationFailPrimary, fallbackProvider]);

    const worker = new AIWorker(
      mockPrisma as never,
      mockRepo as unknown as AIRepository,
      fallbackRegistry,
      mockEmitter as unknown as RealtimeEmitter,
      {},
      { fallbackModel: 'mock-provider:mock-model-1', maxRetries: 0 },
    );

    await worker.processJob(makeJob({ model: 'primary-provider:primary-model' }));

    expect(fallbackProvider.requestHistory).toHaveLength(0);
    expect(mockRepo.failProposal).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'VALIDATION_ERROR' }),
    );
  });

  it('skips duplicate usage event recording when usage event already exists for proposalId', async () => {
    mockProvider.setResponse({
      summary: 'Idempotent usage check.',
      edits: [{ id: 'op-1', op: 'replace', anchor: 'Hello world.', content: 'Updated.' }],
      warnings: [],
    });
    (mockPrisma as Record<string, unknown>)['lLMUsageEvent'] = {
      findFirst: vi.fn().mockResolvedValue({ id: 'existing-usage-id' }),
    };

    const worker = new AIWorker(
      mockPrisma as never,
      mockRepo as unknown as AIRepository,
      registry,
      mockEmitter as unknown as RealtimeEmitter,
      {},
    );

    await worker.processJob(makeJob());

    expect(mockRepo.completeProposalGeneration).toHaveBeenCalled();
    expect(mockRepo.recordUsageEvent).not.toHaveBeenCalled();
  });

  it('enforces approved models, env daily quotas, and exposes non-secret models/health in AIService', async () => {
    const mockQueue = { addGenerateJob: vi.fn().mockResolvedValue(undefined) };
    const serviceRepo = {
      getProjectAccess: vi.fn().mockResolvedValue({
        hasAccess: true,
        isEditor: true,
        workspaceId: 'ws-1',
        projectRole: 'OWNER',
        workspaceRole: 'OWNER',
      }),
      countUserRequestsSince: vi.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(5),
      sumWorkspaceCostSince: vi.fn().mockResolvedValue(0n),
      findOrCreateDefaultConversation: vi.fn().mockResolvedValue({ id: 'conv-1' }),
    };

    const aiService = new AIService(
      mockPrisma as never,
      serviceRepo as unknown as AIRepository,
      mockQueue as unknown as AIQueueService,
      mockEmitter as unknown as RealtimeEmitter,
      registry,
      {
        defaultProvider: 'openrouter',
        defaultModel: 'openrouter:openai/gpt-4o-mini',
        dailyUserQuota: 5,
        dailyWorkspaceQuotaMicros: 1_000_000n,
      },
    );

    await expect(
      aiService.createDocumentProposal('user-1', 'proj-1', 'doc-1', {
        content: 'Fix typo',
        mode: 'edit',
        baseRevision: 1,
        scope: { kind: 'file' },
        model: 'mock-provider:mock-model-1',
        reasoningEffort: 'medium',
        include: { compileErrors: false, attachments: [], supersede: false },
      }),
    ).rejects.toThrow(/daily AI request quota exceeded/i);

    serviceRepo.countUserRequestsSince = vi.fn().mockResolvedValue(0);
    await expect(
      aiService.createDocumentProposal('user-1', 'proj-1', 'doc-1', {
        content: 'Fix typo',
        mode: 'edit',
        baseRevision: 1,
        scope: { kind: 'file' },
        model: 'openrouter:unapproved/evil-model',
        reasoningEffort: 'medium',
        include: { compileErrors: false, attachments: [], supersede: false },
      }),
    ).rejects.toThrow(/not an approved model/i);

    const models = aiService.listAvailableModels();
    expect(models.length).toBeGreaterThan(0);
    expect(models.some((m) => m.spec === DEFAULT_OPENROUTER_MODEL_SPEC)).toBe(true);

    const health = aiService.getHealthStats();
    expect(health.defaultProvider).toBe('openrouter');
    expect(health.defaultModel).toBe('openrouter:openai/gpt-4o-mini');
    expect(JSON.stringify(health)).not.toContain('apiKey');
  });
});
