import {
  KNOWN_MODELS,
  LLMCancellationError,
  LLMError,
  LLMInvalidStructuredOutputError,
  LLMProviderError,
  LLMTimeoutError,
  LLMValidationError,
  createTokenUsage,
  normalizeLLMError,
  type LLMModelInfo,
  type LLMProvider,
  type LLMStructuredRequest,
  type LLMStructuredResponse,
} from '@texly/llm';
import { createChildLogger } from '../../logging/logger.js';
import {
  getModelRegistryEntry,
  listApprovedModels,
  toLLMModelInfo,
  toPricingConfig,
} from './ai-model-registry.js';

const DEFAULT_OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_TIMEOUT_MS = 45_000;

const logger = createChildLogger('openrouter-provider');

export interface OpenRouterProviderConfig {
  apiKey: string;
  baseUrl?: string | undefined;
  httpReferer?: string | undefined;
  appTitle?: string | undefined;
  defaultTimeoutMs?: number | undefined;
  models?: readonly LLMModelInfo[] | undefined;
}

interface OpenRouterChoice {
  finish_reason?: string | null;
  message?: {
    content?: string | null;
    refusal?: string | null;
  };
}

interface OpenRouterUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  cost?: number;
}

interface OpenRouterResponseBody {
  id?: string;
  model?: string;
  choices?: OpenRouterChoice[];
  usage?: OpenRouterUsage;
  error?: {
    message?: string;
    code?: string | number;
  };
}

function parseRetryAfterMs(headerValue: string | null): number | undefined {
  if (!headerValue) {
    return undefined;
  }
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const dateMs = Date.parse(headerValue);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return undefined;
}

export class OpenRouterProvider implements LLMProvider {
  public readonly id = 'openrouter';
  public readonly name = 'OpenRouter';
  public readonly models: readonly LLMModelInfo[];

  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly httpReferer?: string | undefined;
  private readonly appTitle?: string | undefined;
  private readonly defaultTimeoutMs: number;

  constructor(config: OpenRouterProviderConfig) {
    if (!config.apiKey || config.apiKey.trim().length === 0) {
      throw new LLMProviderError('OpenRouter API key is required', {
        code: 'PROVIDER_ERROR',
        isRetryable: false,
      });
    }
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl ?? DEFAULT_OPENROUTER_BASE_URL).replace(/\/+$/, '');
    this.httpReferer = config.httpReferer;
    this.appTitle = config.appTitle;
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.models =
      config.models ?? listApprovedModels({ providerId: 'openrouter' }).map(toLLMModelInfo);
  }

  public async generateStructured<T>(
    request: LLMStructuredRequest<T>,
  ): Promise<LLMStructuredResponse<T>> {
    if (request.signal?.aborted) {
      throw new LLMCancellationError('OpenRouter request was cancelled');
    }

    const timeoutMs = request.timeoutMs ?? this.defaultTimeoutMs;
    const controller = new AbortController();
    let timedOut = false;
    let externallyAborted = false;

    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onAbort = () => {
      externallyAborted = true;
      controller.abort();
    };
    request.signal?.addEventListener('abort', onAbort, { once: true });

    const startedAt = Date.now();
    const registryEntry = getModelRegistryEntry(request.modelId, this.id);
    const useJsonMode = registryEntry?.supportsJsonMode ?? true;

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      };
      if (this.httpReferer) {
        headers['HTTP-Referer'] = this.httpReferer;
      }
      if (this.appTitle) {
        headers['X-Title'] = this.appTitle;
      }

      const payload: Record<string, unknown> = {
        model: request.modelId,
        temperature: request.temperature ?? 0.1,
        messages: [
          { role: 'system', content: request.systemPrompt },
          { role: 'user', content: request.userPrompt },
        ],
      };
      if (useJsonMode) {
        payload['response_format'] = { type: 'json_object' };
      }

      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!res.ok) {
        await this.throwHttpError(res, request.modelId);
      }

      const json = (await res.json()) as OpenRouterResponseBody;
      const choice = json.choices?.[0];

      if (choice?.finish_reason === 'length') {
        throw new LLMInvalidStructuredOutputError(
          `OpenRouter response truncated for model '${request.modelId}' (finish_reason=length)`,
          { reason: 'truncation', finishReason: 'length', modelId: request.modelId },
        );
      }

      if (choice?.message?.refusal || choice?.finish_reason === 'content_filter') {
        throw new LLMProviderError(
          `OpenRouter refused the request for model '${request.modelId}'`,
          {
            code: 'PROVIDER_ERROR',
            isRetryable: false,
            details: {
              reason: 'refusal',
              finishReason: choice.finish_reason ?? null,
              refusal: choice.message?.refusal ?? null,
              modelId: request.modelId,
            },
          },
        );
      }

      const rawText = choice?.message?.content ?? '';
      if (rawText.trim().length === 0) {
        throw new LLMInvalidStructuredOutputError(
          `OpenRouter returned empty content for model '${request.modelId}'`,
          { modelId: request.modelId },
        );
      }

      const trimmed = rawText.trim();
      const fenceMatch = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(trimmed);
      const jsonCandidate = fenceMatch?.[1]?.trim() ?? trimmed;

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(jsonCandidate);
      } catch (parseErr) {
        throw new LLMInvalidStructuredOutputError(
          `OpenRouter returned invalid JSON for model '${request.modelId}': ${
            parseErr instanceof Error ? parseErr.message : 'parse error'
          }`,
          { modelId: request.modelId },
        );
      }

      // Normalize common open-weight model field aliases (e.g. type->op, text->content) before strict Zod validation
      if (parsedJson && typeof parsedJson === 'object' && !Array.isArray(parsedJson)) {
        const obj = parsedJson as Record<string, unknown>;
        if (Array.isArray(obj['edits'])) {
          obj['edits'] = obj['edits'].map((item, idx) => {
            if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
            const rawEdit = { ...(item as Record<string, unknown>) };
            if (rawEdit['op'] === undefined && typeof rawEdit['type'] === 'string') {
              rawEdit['op'] = rawEdit['type'];
              delete rawEdit['type'];
            }
            if (rawEdit['content'] === undefined && typeof rawEdit['text'] === 'string') {
              rawEdit['content'] = rawEdit['text'];
              delete rawEdit['text'];
            }
            if (rawEdit['id'] === undefined) {
              rawEdit['id'] = `op-${idx + 1}`;
            }
            return rawEdit;
          });
        }
        if (obj['warnings'] === undefined) {
          obj['warnings'] = [];
        }
      }

      const parsed = request.schema.safeParse(parsedJson);
      if (!parsed.success) {
        throw new LLMValidationError(
          `Structured output validation failed: ${parsed.error.message}`,
          { modelId: request.modelId },
        );
      }

      const promptTokens = json.usage?.prompt_tokens ?? 0;
      const completionTokens = json.usage?.completion_tokens ?? 0;
      const pricing = registryEntry
        ? toPricingConfig(registryEntry)
        : KNOWN_MODELS[request.modelId]?.pricing;

      let usage = createTokenUsage(promptTokens, completionTokens, pricing);
      if (
        usage.costMicroUsd === undefined &&
        typeof json.usage?.cost === 'number' &&
        Number.isFinite(json.usage.cost)
      ) {
        usage = {
          ...usage,
          costMicroUsd: Math.round(json.usage.cost * 1_000_000),
        };
      }

      logger.debug(
        {
          modelId: request.modelId,
          latencyMs: Date.now() - startedAt,
          promptTokens: usage.promptTokens,
          completionTokens: usage.completionTokens,
          costMicroUsd: usage.costMicroUsd,
        },
        'OpenRouter structured generation succeeded',
      );

      return {
        data: parsed.data,
        rawText,
        usage,
        modelId: json.model ?? request.modelId,
      };
    } catch (err) {
      if (externallyAborted) {
        throw new LLMCancellationError('OpenRouter request was cancelled');
      }
      if (timedOut) {
        throw new LLMTimeoutError('OpenRouter request timed out', timeoutMs);
      }
      const normalized = this.normalizeError(err);
      logger.warn(
        {
          modelId: request.modelId,
          latencyMs: Date.now() - startedAt,
          errorCode: normalized.code,
          isRetryable: normalized.isRetryable,
        },
        'OpenRouter structured generation failed',
      );
      throw normalized;
    } finally {
      clearTimeout(timeout);
      request.signal?.removeEventListener('abort', onAbort);
    }
  }

  public normalizeError(error: unknown): LLMError {
    if (error instanceof LLMError) {
      return error;
    }
    if (error instanceof Error && error.name === 'TypeError') {
      return new LLMProviderError(`OpenRouter network error: ${error.message}`, {
        code: 'PROVIDER_ERROR',
        isRetryable: true,
        cause: error,
      });
    }
    return normalizeLLMError(error);
  }

  private async throwHttpError(res: Response, modelId: string): Promise<never> {
    let errorMessage: string | undefined;
    try {
      const body = (await res.json()) as OpenRouterResponseBody;
      errorMessage = body?.error?.message;
    } catch {
      // Ignore non-JSON error bodies
    }

    const suffix = errorMessage ? `: ${errorMessage}` : '';

    if (res.status === 401) {
      throw new LLMProviderError(`OpenRouter authentication failed (401)${suffix}`, {
        code: 'PROVIDER_ERROR',
        isRetryable: false,
        details: { status: 401, provider: this.id, modelId },
      });
    }

    if (res.status === 402) {
      throw new LLMProviderError(`OpenRouter insufficient credits (402)${suffix}`, {
        code: 'PROVIDER_ERROR',
        isRetryable: false,
        details: { status: 402, provider: this.id, modelId },
      });
    }

    if (res.status === 404) {
      throw new LLMProviderError(
        `OpenRouter model unavailable (404) for '${modelId}'${suffix}`,
        {
          code: 'PROVIDER_ERROR',
          isRetryable: false,
          details: { status: 404, provider: this.id, modelId },
        },
      );
    }

    if (res.status === 429) {
      const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'));
      throw new LLMProviderError(`OpenRouter rate limit exceeded (429)${suffix}`, {
        code: 'PROVIDER_RATE_LIMITED',
        isRetryable: true,
        retryAfterMs,
        details: { status: 429, provider: this.id, modelId },
      });
    }

    throw new LLMProviderError(`OpenRouter request failed with status ${res.status}${suffix}`, {
      code: 'PROVIDER_ERROR',
      isRetryable: res.status >= 500,
      details: { status: res.status, provider: this.id, modelId },
    });
  }
}
