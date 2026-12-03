import type {
  LLMProvider,
  LLMStructuredRequest,
  LLMStructuredResponse,
} from '../providers/types.js';
import type { LLMModelInfo } from '../models/index.js';
import type { LLMError } from '../errors/index.js';
import {
  LLMCancellationError,
  LLMProviderError,
  LLMTimeoutError,
  normalizeLLMError,
} from '../errors/index.js';
import { createTokenUsage } from '../usage/index.js';

export interface MockProviderOptions {
  id?: string | undefined;
  name?: string | undefined;
  models?: LLMModelInfo[] | undefined;
  delayMs?: number | undefined;
  throwError?: Error | undefined;
  rateLimitNext?: boolean | undefined;
}

export class MockLLMProvider implements LLMProvider {
  public readonly id: string;
  public readonly name: string;
  public readonly models: readonly LLMModelInfo[];

  private defaultResponse?: unknown | undefined;
  private delayMs: number;
  private throwError?: Error | undefined;
  private rateLimitNext: boolean;

  public requestHistory: Array<LLMStructuredRequest<unknown>> = [];

  constructor(options?: MockProviderOptions) {
    this.id = options?.id ?? 'mock-provider';
    this.name = options?.name ?? 'Mock LLM Provider';
    this.models = options?.models ?? [
      {
        id: 'mock-model-1',
        name: 'Mock Model 1',
        provider: 'mock',
        contextWindow: 128_000,
        maxOutputTokens: 8_192,
        supportsStructuredOutput: true,
        pricing: {
          inputMicroUsdPerMillion: 1_000_000,
          outputMicroUsdPerMillion: 2_000_000,
        },
      },
    ];
    this.delayMs = options?.delayMs ?? 0;
    this.throwError = options?.throwError;
    this.rateLimitNext = options?.rateLimitNext ?? false;
  }

  public setResponse<T>(response: T): void {
    this.defaultResponse = response;
  }

  public setDelay(delayMs: number): void {
    this.delayMs = delayMs;
  }

  public setThrowError(err: Error | undefined): void {
    this.throwError = err;
  }

  public setRateLimitNext(val: boolean): void {
    this.rateLimitNext = val;
  }

  public async generateStructured<T>(
    request: LLMStructuredRequest<T>,
  ): Promise<LLMStructuredResponse<T>> {
    this.requestHistory.push(request as LLMStructuredRequest<unknown>);

    if (request.signal?.aborted) {
      throw new LLMCancellationError();
    }

    if (this.delayMs > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          request.signal?.removeEventListener('abort', onAbort);
          resolve();
        }, this.delayMs);

        function onAbort() {
          clearTimeout(timer);
          reject(new LLMCancellationError());
        }

        request.signal?.addEventListener('abort', onAbort, { once: true });
      });
    }

    if (request.timeoutMs && request.timeoutMs < this.delayMs) {
      throw new LLMTimeoutError('Mock provider request timed out', request.timeoutMs);
    }

    if (this.rateLimitNext) {
      this.rateLimitNext = false;
      throw new LLMProviderError('Rate limit exceeded', {
        code: 'PROVIDER_RATE_LIMITED',
        isRetryable: true,
        retryAfterMs: 50,
      });
    }

    if (this.throwError) {
      const err = this.throwError;
      this.throwError = undefined;
      throw err;
    }

    const data = (this.defaultResponse ?? {}) as T;
    const validated = request.schema.parse(data);
    const rawText = JSON.stringify(validated);

    return {
      data: validated,
      rawText,
      usage: createTokenUsage(100, 50, this.models[0]?.pricing),
      modelId: request.modelId,
    };
  }

  public normalizeError(error: unknown): LLMError {
    return normalizeLLMError(error);
  }
}
