import {
  KNOWN_MODELS,
  LLMError,
  LLMProviderError,
  LLMTimeoutError,
  LLMValidationError,
  createTokenUsage,
  normalizeLLMError,
  type CircuitBreakerState,
  type LLMModelInfo,
  type LLMProvider,
  type LLMStructuredRequest,
  type LLMStructuredResponse,
} from '@texly/llm';
import { formatModelSpec, getModelRegistryEntry, parseModelSpec } from './ai-model-registry.js';
import { OpenRouterProvider } from './openrouter.provider.js';

export interface ProviderKeysConfig {
  openaiApiKey?: string | undefined;
  anthropicApiKey?: string | undefined;
  geminiApiKey?: string | undefined;
  openrouterApiKey?: string | undefined;
  openrouterBaseUrl?: string | undefined;
  openrouterHttpReferer?: string | undefined;
  openrouterAppTitle?: string | undefined;
}

export interface ProviderHealthMetrics {
  providerId: string;
  requestCount: number;
  successCount: number;
  failureCount: number;
  rateLimitCount: number;
  timeoutCount: number;
  totalLatencyMs: number;
  totalTokens: number;
  totalCostMicroUsd: number;
  circuitBreakerState: CircuitBreakerState;
}

export interface ResolvedProvider {
  provider: LLMProvider;
  providerId: string;
  modelId: string;
}

export interface ResolvedProviderWithFallback extends ResolvedProvider {
  isFallback: boolean;
  originalModelSpec: string;
}

class HttpOpenAIProvider implements LLMProvider {
  public readonly id = 'openai';
  public readonly name = 'OpenAI';
  public readonly models: readonly LLMModelInfo[] = [KNOWN_MODELS['gpt-4o']!];

  constructor(private readonly apiKey: string) {}

  public async generateStructured<T>(
    request: LLMStructuredRequest<T>,
  ): Promise<LLMStructuredResponse<T>> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), request.timeoutMs ?? 45_000);
    const onAbort = () => controller.abort();
    request.signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: request.modelId,
          temperature: request.temperature ?? 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: request.systemPrompt },
            { role: 'user', content: request.userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      if (res.status === 429) {
        throw new LLMProviderError('OpenAI rate limit exceeded', {
          code: 'PROVIDER_RATE_LIMITED',
          isRetryable: true,
        });
      }
      if (!res.ok) {
        throw new LLMProviderError(`OpenAI request failed with status ${res.status}`, {
          code: 'PROVIDER_ERROR',
          isRetryable: res.status >= 500,
        });
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const rawText = json.choices?.[0]?.message?.content ?? '';
      const parsedJson: unknown = JSON.parse(rawText);
      const parsed = request.schema.safeParse(parsedJson);
      if (!parsed.success) {
        throw new LLMValidationError(
          `Structured output validation failed: ${parsed.error.message}`,
        );
      }

      const modelInfo = KNOWN_MODELS[request.modelId];
      const usage = createTokenUsage(
        json.usage?.prompt_tokens ?? 0,
        json.usage?.completion_tokens ?? 0,
        modelInfo?.pricing,
      );

      return {
        data: parsed.data,
        rawText,
        usage,
        modelId: request.modelId,
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new LLMTimeoutError('OpenAI request timed out', request.timeoutMs ?? 45_000);
      }
      throw this.normalizeError(err);
    } finally {
      clearTimeout(timeout);
      request.signal?.removeEventListener('abort', onAbort);
    }
  }

  public normalizeError(error: unknown): LLMError {
    return normalizeLLMError(error);
  }
}

class HttpAnthropicProvider implements LLMProvider {
  public readonly id = 'anthropic';
  public readonly name = 'Anthropic';
  public readonly models: readonly LLMModelInfo[] = [KNOWN_MODELS['claude-3-7-sonnet']!];

  constructor(private readonly apiKey: string) {}

  public async generateStructured<T>(
    request: LLMStructuredRequest<T>,
  ): Promise<LLMStructuredResponse<T>> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), request.timeoutMs ?? 45_000);
    const onAbort = () => controller.abort();
    request.signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: request.modelId,
          max_tokens: 4096,
          temperature: request.temperature ?? 0.1,
          system: request.systemPrompt,
          messages: [{ role: 'user', content: request.userPrompt }],
        }),
        signal: controller.signal,
      });

      if (res.status === 429) {
        throw new LLMProviderError('Anthropic rate limit exceeded', {
          code: 'PROVIDER_RATE_LIMITED',
          isRetryable: true,
        });
      }
      if (!res.ok) {
        throw new LLMProviderError(`Anthropic request failed with status ${res.status}`, {
          code: 'PROVIDER_ERROR',
          isRetryable: res.status >= 500,
        });
      }

      const json = (await res.json()) as {
        content?: Array<{ text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const rawText = json.content?.[0]?.text ?? '';
      const parsedJson: unknown = JSON.parse(rawText);
      const parsed = request.schema.safeParse(parsedJson);
      if (!parsed.success) {
        throw new LLMValidationError(
          `Structured output validation failed: ${parsed.error.message}`,
        );
      }

      const modelInfo = KNOWN_MODELS[request.modelId];
      const usage = createTokenUsage(
        json.usage?.input_tokens ?? 0,
        json.usage?.output_tokens ?? 0,
        modelInfo?.pricing,
      );

      return {
        data: parsed.data,
        rawText,
        usage,
        modelId: request.modelId,
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new LLMTimeoutError('Anthropic request timed out', request.timeoutMs ?? 45_000);
      }
      throw this.normalizeError(err);
    } finally {
      clearTimeout(timeout);
      request.signal?.removeEventListener('abort', onAbort);
    }
  }

  public normalizeError(error: unknown): LLMError {
    return normalizeLLMError(error);
  }
}

export class AIProviderRegistry {
  private readonly providers = new Map<string, LLMProvider>();
  private readonly metrics = new Map<string, ProviderHealthMetrics>();

  constructor(keys: ProviderKeysConfig = {}, customProviders: LLMProvider[] = []) {
    if (keys.openaiApiKey) {
      this.register(new HttpOpenAIProvider(keys.openaiApiKey));
    }
    if (keys.anthropicApiKey) {
      this.register(new HttpAnthropicProvider(keys.anthropicApiKey));
    }
    if (keys.openrouterApiKey) {
      this.register(
        new OpenRouterProvider({
          apiKey: keys.openrouterApiKey,
          baseUrl: keys.openrouterBaseUrl,
          httpReferer: keys.openrouterHttpReferer,
          appTitle: keys.openrouterAppTitle,
        }),
      );
    }
    for (const provider of customProviders) {
      this.register(provider);
    }
  }

  public register(provider: LLMProvider): void {
    this.providers.set(provider.id, provider);
    this.ensureMetrics(provider.id);
  }

  public resolve(modelSpec: string): ResolvedProvider {
    const { providerId, modelId } = parseModelSpec(modelSpec);

    const provider = this.providers.get(providerId);
    if (!provider) {
      throw new LLMProviderError(`LLM provider '${providerId}' is not configured on this server.`, {
        code: 'PROVIDER_ERROR',
        isRetryable: false,
      });
    }

    return { provider, providerId, modelId };
  }

  public resolveWithFallback(modelSpec: string): ResolvedProviderWithFallback {
    const visited = new Set<string>();
    let currentSpec = modelSpec;
    let isFallback = false;

    while (currentSpec && !visited.has(currentSpec)) {
      visited.add(currentSpec);
      const { providerId, modelId } = parseModelSpec(currentSpec);
      const provider = this.providers.get(providerId);
      const metrics = this.metrics.get(providerId);

      if (provider && metrics?.circuitBreakerState !== 'OPEN') {
        return {
          provider,
          providerId,
          modelId,
          isFallback,
          originalModelSpec: modelSpec,
        };
      }

      const entry =
        getModelRegistryEntry(modelId, providerId) ??
        getModelRegistryEntry(formatModelSpec(providerId, modelId));
      if (!entry?.fallbackModel) {
        break;
      }

      currentSpec = entry.fallbackModel;
      isFallback = true;
    }

    const { providerId } = parseModelSpec(modelSpec);
    const reason = this.providers.has(providerId)
      ? `LLM provider '${providerId}' circuit breaker is OPEN and no healthy fallback is available.`
      : `LLM provider '${providerId}' is not configured on this server and no fallback is available.`;

    throw new LLMProviderError(reason, {
      code: 'PROVIDER_ERROR',
      isRetryable: false,
    });
  }

  public hasProvider(providerId: string): boolean {
    return this.providers.has(providerId);
  }

  public recordSuccess(
    providerId: string,
    info: {
      latencyMs: number;
      totalTokens?: number | undefined;
      costMicroUsd?: number | undefined;
    },
  ): void {
    const m = this.ensureMetrics(providerId);
    m.requestCount += 1;
    m.successCount += 1;
    m.totalLatencyMs += Math.max(0, info.latencyMs);
    m.totalTokens += Math.max(0, info.totalTokens ?? 0);
    m.totalCostMicroUsd += Math.max(0, info.costMicroUsd ?? 0);
  }

  public recordFailure(
    providerId: string,
    info: { latencyMs: number; error?: unknown | undefined },
  ): void {
    const m = this.ensureMetrics(providerId);
    m.requestCount += 1;
    m.failureCount += 1;
    m.totalLatencyMs += Math.max(0, info.latencyMs);

    if (info.error instanceof LLMError) {
      if (info.error.code === 'PROVIDER_RATE_LIMITED') {
        m.rateLimitCount += 1;
      } else if (info.error.code === 'TIMEOUT') {
        m.timeoutCount += 1;
      }
    }
  }

  public setCircuitBreakerState(providerId: string, state: CircuitBreakerState): void {
    const m = this.ensureMetrics(providerId);
    m.circuitBreakerState = state;
  }

  public getProviderMetrics(providerId: string): ProviderHealthMetrics {
    return { ...this.ensureMetrics(providerId) };
  }

  public getAllProviderMetrics(): Record<string, ProviderHealthMetrics> {
    const result: Record<string, ProviderHealthMetrics> = {};
    for (const [id, m] of this.metrics.entries()) {
      result[id] = { ...m };
    }
    return result;
  }

  private ensureMetrics(providerId: string): ProviderHealthMetrics {
    let existing = this.metrics.get(providerId);
    if (!existing) {
      existing = {
        providerId,
        requestCount: 0,
        successCount: 0,
        failureCount: 0,
        rateLimitCount: 0,
        timeoutCount: 0,
        totalLatencyMs: 0,
        totalTokens: 0,
        totalCostMicroUsd: 0,
        circuitBreakerState: 'CLOSED',
      };
      this.metrics.set(providerId, existing);
    }
    return existing;
  }
}
