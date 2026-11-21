import type { z } from 'zod';
import type { TokenUsage } from '../usage/index.js';
import type { LLMModelInfo } from '../models/index.js';
import type { LLMError } from '../errors/index.js';

export interface LLMStructuredRequest<T> {
  modelId: string;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  signal?: AbortSignal | undefined;
  timeoutMs?: number | undefined;
  temperature?: number | undefined;
}

export interface LLMStructuredResponse<T> {
  data: T;
  rawText: string;
  usage: TokenUsage;
  modelId: string;
}

export interface LLMProvider {
  readonly id: string;
  readonly name: string;
  readonly models: readonly LLMModelInfo[];

  generateStructured<T>(
    request: LLMStructuredRequest<T>
  ): Promise<LLMStructuredResponse<T>>;

  normalizeError(error: unknown): LLMError;
}

