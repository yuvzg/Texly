import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { z } from 'zod';
import {
  LLMCancellationError,
  LLMInvalidStructuredOutputError,
  LLMProviderError,
  LLMTimeoutError,
  LLMValidationError,
} from '@texly/llm';
import { OpenRouterProvider } from '../openrouter.provider.js';
import {
  APPROVED_MODEL_REGISTRY,
  getModelRegistryEntry,
  isModelApproved,
  listApprovedModels,
  parseModelSpec,
} from '../ai-model-registry.js';
import { AIProviderRegistry } from '../ai-provider.registry.js';

const ResponseSchema = z.object({
  summary: z.string(),
  edits: z.array(z.string()),
});

function makeJsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  });
}

describe('OpenRouterProvider & Model Registry', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
  });

  it('sends OpenRouter headers, baseUrl, and parses valid structured output with usage & cost', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      makeJsonResponse({
        model: 'openai/gpt-4o',
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({ summary: 'Updated intro', edits: ['edit-1'] }),
            },
          },
        ],
        usage: {
          prompt_tokens: 1000,
          completion_tokens: 500,
          total_tokens: 1500,
        },
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const provider = new OpenRouterProvider({
      apiKey: 'sk-or-test-secret-key',
      baseUrl: 'https://custom.openrouter.test/api/v1/',
      httpReferer: 'https://texly.app',
      appTitle: 'Texly',
    });

    const result = await provider.generateStructured({
      modelId: 'openai/gpt-4o',
      systemPrompt: 'You are a LaTeX assistant.',
      userPrompt: 'Improve the introduction.',
      schema: ResponseSchema,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://custom.openrouter.test/api/v1/chat/completions');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      'Content-Type': 'application/json',
      Authorization: 'Bearer sk-or-test-secret-key',
      'HTTP-Referer': 'https://texly.app',
      'X-Title': 'Texly',
    });

    expect(result.data).toEqual({ summary: 'Updated intro', edits: ['edit-1'] });
    expect(result.modelId).toBe('openai/gpt-4o');
    expect(result.usage.promptTokens).toBe(1000);
    expect(result.usage.completionTokens).toBe(500);
    expect(result.usage.totalTokens).toBe(1500);
    // 1000 * 2_500_000 / 1_000_000 + 500 * 10_000_000 / 1_000_000 = 2500 + 5000 = 7500 micro-USD
    expect(result.usage.costMicroUsd).toBe(7500);
  });

  it('handles missing usage gracefully by defaulting token counts to 0', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      makeJsonResponse({
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({ summary: 'No usage field', edits: [] }),
            },
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const provider = new OpenRouterProvider({ apiKey: 'sk-or-test' });
    const result = await provider.generateStructured({
      modelId: 'openai/gpt-4o',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      schema: ResponseSchema,
    });

    expect(result.usage.promptTokens).toBe(0);
    expect(result.usage.completionTokens).toBe(0);
    expect(result.usage.totalTokens).toBe(0);
    expect(result.usage.costMicroUsd).toBe(0);
  });

  it('throws LLMInvalidStructuredOutputError on invalid JSON', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      makeJsonResponse({
        choices: [{ finish_reason: 'stop', message: { content: '{not-valid-json' } }],
      }),
    ) as unknown as typeof fetch;

    const provider = new OpenRouterProvider({ apiKey: 'sk-or-test' });
    await expect(
      provider.generateStructured({
        modelId: 'openai/gpt-4o',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        schema: ResponseSchema,
      }),
    ).rejects.toBeInstanceOf(LLMInvalidStructuredOutputError);
  });

  it('throws LLMValidationError when JSON fails Zod schema validation', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      makeJsonResponse({
        choices: [
          {
            finish_reason: 'stop',
            message: { content: JSON.stringify({ wrongField: 123 }) },
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const provider = new OpenRouterProvider({ apiKey: 'sk-or-test' });
    await expect(
      provider.generateStructured({
        modelId: 'openai/gpt-4o',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        schema: ResponseSchema,
      }),
    ).rejects.toBeInstanceOf(LLMValidationError);
  });

  it('normalizes 429 rate limit with Retry-After header as retryable PROVIDER_RATE_LIMITED', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        makeJsonResponse({ error: { message: 'Rate limit exceeded' } }, 429, {
          'retry-after': '12',
        }),
      ) as unknown as typeof fetch;

    const provider = new OpenRouterProvider({ apiKey: 'sk-or-test' });
    try {
      await provider.generateStructured({
        modelId: 'openai/gpt-4o',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        schema: ResponseSchema,
      });
      expect.unreachable('Expected 429 error');
    } catch (err) {
      expect(err).toBeInstanceOf(LLMProviderError);
      const llmErr = err as LLMProviderError;
      expect(llmErr.code).toBe('PROVIDER_RATE_LIMITED');
      expect(llmErr.isRetryable).toBe(true);
      expect(llmErr.retryAfterMs).toBe(12_000);
    }
  });

  it('normalizes 401 invalid API key as non-retryable PROVIDER_ERROR', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        makeJsonResponse({ error: { message: 'Invalid auth credentials' } }, 401),
      ) as unknown as typeof fetch;

    const provider = new OpenRouterProvider({ apiKey: 'sk-or-bad' });
    try {
      await provider.generateStructured({
        modelId: 'openai/gpt-4o',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        schema: ResponseSchema,
      });
      expect.unreachable('Expected 401 error');
    } catch (err) {
      expect(err).toBeInstanceOf(LLMProviderError);
      const llmErr = err as LLMProviderError;
      expect(llmErr.code).toBe('PROVIDER_ERROR');
      expect(llmErr.isRetryable).toBe(false);
      expect(llmErr.details?.['status']).toBe(401);
    }
  });

  it('normalizes 402 insufficient credits as non-retryable PROVIDER_ERROR', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        makeJsonResponse({ error: { message: 'Insufficient credits' } }, 402),
      ) as unknown as typeof fetch;

    const provider = new OpenRouterProvider({ apiKey: 'sk-or-test' });
    try {
      await provider.generateStructured({
        modelId: 'openai/gpt-4o',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        schema: ResponseSchema,
      });
      expect.unreachable('Expected 402 error');
    } catch (err) {
      expect(err).toBeInstanceOf(LLMProviderError);
      const llmErr = err as LLMProviderError;
      expect(llmErr.code).toBe('PROVIDER_ERROR');
      expect(llmErr.isRetryable).toBe(false);
      expect(llmErr.details?.['status']).toBe(402);
    }
  });

  it('normalizes 404 model unavailable as non-retryable PROVIDER_ERROR', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        makeJsonResponse({ error: { message: 'No endpoints found' } }, 404),
      ) as unknown as typeof fetch;

    const provider = new OpenRouterProvider({ apiKey: 'sk-or-test' });
    try {
      await provider.generateStructured({
        modelId: 'nonexistent/model',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        schema: ResponseSchema,
      });
      expect.unreachable('Expected 404 error');
    } catch (err) {
      expect(err).toBeInstanceOf(LLMProviderError);
      const llmErr = err as LLMProviderError;
      expect(llmErr.code).toBe('PROVIDER_ERROR');
      expect(llmErr.isRetryable).toBe(false);
      expect(llmErr.details?.['status']).toBe(404);
    }
  });

  it('throws LLMTimeoutError when request exceeds timeoutMs', async () => {
    vi.useFakeTimers();
    globalThis.fetch = vi.fn((_url, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortErr = new Error('The operation was aborted.');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });
    }) as unknown as typeof fetch;

    const provider = new OpenRouterProvider({ apiKey: 'sk-or-test' });
    const promise = provider.generateStructured({
      modelId: 'openai/gpt-4o',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      schema: ResponseSchema,
      timeoutMs: 250,
    });
    const assertion = expect(promise).rejects.toBeInstanceOf(LLMTimeoutError);

    await vi.advanceTimersByTimeAsync(250);
    await assertion;
  });

  it('throws retryable LLMProviderError on network failure', async () => {
    globalThis.fetch = vi
      .fn()
      .mockRejectedValue(new TypeError('fetch failed: ECONNREFUSED')) as unknown as typeof fetch;

    const provider = new OpenRouterProvider({ apiKey: 'sk-or-test' });
    try {
      await provider.generateStructured({
        modelId: 'openai/gpt-4o',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        schema: ResponseSchema,
      });
      expect.unreachable('Expected network error');
    } catch (err) {
      expect(err).toBeInstanceOf(LLMProviderError);
      const llmErr = err as LLMProviderError;
      expect(llmErr.code).toBe('PROVIDER_ERROR');
      expect(llmErr.isRetryable).toBe(true);
    }
  });

  it('throws LLMCancellationError when AbortSignal is aborted', async () => {
    const externalController = new AbortController();
    globalThis.fetch = vi.fn((_url, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortErr = new Error('Aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });
    }) as unknown as typeof fetch;

    const provider = new OpenRouterProvider({ apiKey: 'sk-or-test' });
    const promise = provider.generateStructured({
      modelId: 'openai/gpt-4o',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      schema: ResponseSchema,
      signal: externalController.signal,
    });

    externalController.abort();
    await expect(promise).rejects.toBeInstanceOf(LLMCancellationError);
  });

  it('throws LLMInvalidStructuredOutputError on output truncation (finish_reason=length)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      makeJsonResponse({
        choices: [
          {
            finish_reason: 'length',
            message: { content: '{"summary": "partial' },
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const provider = new OpenRouterProvider({ apiKey: 'sk-or-test' });
    try {
      await provider.generateStructured({
        modelId: 'openai/gpt-4o',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        schema: ResponseSchema,
      });
      expect.unreachable('Expected truncation error');
    } catch (err) {
      expect(err).toBeInstanceOf(LLMInvalidStructuredOutputError);
      expect((err as LLMInvalidStructuredOutputError).details?.['reason']).toBe('truncation');
    }
  });

  it('throws LLMProviderError on provider refusal or content_filter', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      makeJsonResponse({
        choices: [
          {
            finish_reason: 'content_filter',
            message: { content: null, refusal: 'Request violates policy' },
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const provider = new OpenRouterProvider({ apiKey: 'sk-or-test' });
    try {
      await provider.generateStructured({
        modelId: 'openai/gpt-4o',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        schema: ResponseSchema,
      });
      expect.unreachable('Expected refusal error');
    } catch (err) {
      expect(err).toBeInstanceOf(LLMProviderError);
      const llmErr = err as LLMProviderError;
      expect(llmErr.isRetryable).toBe(false);
      expect(llmErr.details?.['reason']).toBe('refusal');
    }
  });

  it('validates model registry entries and integer micro-USD pricing', () => {
    expect(APPROVED_MODEL_REGISTRY.length).toBeGreaterThanOrEqual(8);
    for (const entry of APPROVED_MODEL_REGISTRY) {
      expect(Number.isInteger(entry.inputMicroUsdPerMillion)).toBe(true);
      expect(Number.isInteger(entry.outputMicroUsdPerMillion)).toBe(true);
    }
    expect(isModelApproved('openrouter:nvidia/nemotron-3.5-super-vl:free')).toBe(true);
    expect(isModelApproved('nvidia/nemotron-3.5-super-vl:free', 'openrouter')).toBe(true);
    expect(isModelApproved('unknown:model')).toBe(false);
    expect(
      getModelRegistryEntry('nvidia/nemotron-3.5-super-vl:free', 'openrouter')?.fallbackModel,
    ).toBe('openrouter:nvidia/nemotron-3.5-super-vl:free');
    expect(listApprovedModels({ providerId: 'openrouter' }).length).toBeGreaterThan(0);
    expect(parseModelSpec('openrouter:openai/gpt-4o')).toEqual({
      providerId: 'openrouter',
      modelId: 'openai/gpt-4o',
    });
  });

  it('registers OpenRouterProvider in AIProviderRegistry, tracks metrics, and resolves fallback', () => {
    const registry = new AIProviderRegistry({
      openrouterApiKey: 'sk-or-test',
    });

    expect(registry.hasProvider('openrouter')).toBe(true);
    expect(registry.hasProvider('openai')).toBe(false);

    const primary = registry.resolveWithFallback('openrouter:openai/gpt-4o');
    expect(primary.providerId).toBe('openrouter');
    expect(primary.modelId).toBe('openai/gpt-4o');
    expect(primary.isFallback).toBe(false);

    // openai:gpt-4o is not configured directly, so resolveWithFallback falls back to openrouter:openai/gpt-4o
    const fallback = registry.resolveWithFallback('openai:gpt-4o');
    expect(fallback.providerId).toBe('openrouter');
    expect(fallback.modelId).toBe('nvidia/nemotron-3.5-super-vl:free');
    expect(fallback.isFallback).toBe(true);
    expect(fallback.originalModelSpec).toBe('openai:gpt-4o');

    // Record metrics
    registry.recordSuccess('openrouter', {
      latencyMs: 320,
      totalTokens: 1500,
      costMicroUsd: 7500,
    });
    registry.recordFailure('openrouter', {
      latencyMs: 100,
      error: new LLMProviderError('rate limited', {
        code: 'PROVIDER_RATE_LIMITED',
        isRetryable: true,
      }),
    });
    registry.recordFailure('openrouter', {
      latencyMs: 5000,
      error: new LLMTimeoutError('timed out', 5000),
    });
    registry.setCircuitBreakerState('openrouter', 'OPEN');

    const metrics = registry.getProviderMetrics('openrouter');
    expect(metrics).toEqual({
      providerId: 'openrouter',
      requestCount: 3,
      successCount: 1,
      failureCount: 2,
      rateLimitCount: 1,
      timeoutCount: 1,
      totalLatencyMs: 5420,
      totalTokens: 1500,
      totalCostMicroUsd: 7500,
      circuitBreakerState: 'OPEN',
    });

    // When openrouter circuit breaker is OPEN and no healthy fallback exists, resolveWithFallback throws
    expect(() => registry.resolveWithFallback('openrouter:openai/gpt-4o')).toThrow(
      LLMProviderError,
    );
  });
});
