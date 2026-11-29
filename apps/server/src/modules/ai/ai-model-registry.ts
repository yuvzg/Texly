import type { LLMModelInfo, ModelPricingConfig } from '@texly/llm';

export interface ModelRegistryEntry {
  providerId: string;
  modelId: string;
  displayName: string;
  contextWindow: number;
  maxOutputTokens: number;
  inputMicroUsdPerMillion: number;
  outputMicroUsdPerMillion: number;
  supportsStructuredOutput: boolean;
  supportsJsonMode: boolean;
  enabled: boolean;
  fallbackModel?: string | undefined;
}

export const DEFAULT_OPENROUTER_MODEL_ID = 'nvidia/nemotron-3-ultra:free';
export const DEFAULT_OPENROUTER_MODEL_SPEC = `openrouter:${DEFAULT_OPENROUTER_MODEL_ID}`;

export const APPROVED_MODEL_REGISTRY: readonly ModelRegistryEntry[] = [
  // OpenRouter models
  {
    providerId: 'openrouter',
    modelId: DEFAULT_OPENROUTER_MODEL_ID,
    displayName: 'NVIDIA Nemotron 3 Ultra (Free, OpenRouter)',
    contextWindow: 131_072,
    maxOutputTokens: 8_192,
    inputMicroUsdPerMillion: 0,
    outputMicroUsdPerMillion: 0,
    supportsStructuredOutput: false,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free',
  },
  {
    providerId: 'openrouter',
    modelId: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    displayName: 'NVIDIA Nemotron 3 Ultra 550B (Free, OpenRouter)',
    contextWindow: 131_072,
    maxOutputTokens: 8_192,
    inputMicroUsdPerMillion: 0,
    outputMicroUsdPerMillion: 0,
    supportsStructuredOutput: false,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:openai/gpt-4o-mini',
  },
  {
    providerId: 'openrouter',
    modelId: 'openai/gpt-4o',
    displayName: 'GPT-4o (OpenRouter)',
    contextWindow: 128_000,
    maxOutputTokens: 16_384,
    inputMicroUsdPerMillion: 2_500_000,
    outputMicroUsdPerMillion: 10_000_000,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:openai/gpt-4o-mini',
  },
  {
    providerId: 'openrouter',
    modelId: 'openai/gpt-4o-mini',
    displayName: 'GPT-4o Mini (OpenRouter)',
    contextWindow: 128_000,
    maxOutputTokens: 16_384,
    inputMicroUsdPerMillion: 150_000,
    outputMicroUsdPerMillion: 600_000,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:google/gemini-2.0-flash-001',
  },
  {
    providerId: 'openrouter',
    modelId: 'anthropic/claude-3.7-sonnet',
    displayName: 'Claude 3.7 Sonnet (OpenRouter)',
    contextWindow: 200_000,
    maxOutputTokens: 16_000,
    inputMicroUsdPerMillion: 3_000_000,
    outputMicroUsdPerMillion: 15_000_000,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:openai/gpt-4o',
  },
  {
    providerId: 'openrouter',
    modelId: 'anthropic/claude-3.5-haiku',
    displayName: 'Claude 3.5 Haiku (OpenRouter)',
    contextWindow: 200_000,
    maxOutputTokens: 8_192,
    inputMicroUsdPerMillion: 800_000,
    outputMicroUsdPerMillion: 4_000_000,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:openai/gpt-4o-mini',
  },
  {
    providerId: 'openrouter',
    modelId: 'google/gemini-2.0-flash-001',
    displayName: 'Gemini 2.0 Flash (OpenRouter)',
    contextWindow: 1_000_000,
    maxOutputTokens: 8_192,
    inputMicroUsdPerMillion: 100_000,
    outputMicroUsdPerMillion: 400_000,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:openai/gpt-4o-mini',
  },
  {
    providerId: 'openrouter',
    modelId: 'google/gemini-2.5-pro-preview',
    displayName: 'Gemini 2.5 Pro (OpenRouter)',
    contextWindow: 1_000_000,
    maxOutputTokens: 65_536,
    inputMicroUsdPerMillion: 1_250_000,
    outputMicroUsdPerMillion: 10_000_000,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:anthropic/claude-3.7-sonnet',
  },
  {
    providerId: 'openrouter',
    modelId: 'deepseek/deepseek-chat-v3-0324',
    displayName: 'DeepSeek V3 (OpenRouter)',
    contextWindow: 128_000,
    maxOutputTokens: 8_192,
    inputMicroUsdPerMillion: 270_000,
    outputMicroUsdPerMillion: 1_100_000,
    supportsStructuredOutput: false,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:openai/gpt-4o-mini',
  },
  {
    providerId: 'openrouter',
    modelId: 'meta-llama/llama-3.3-70b-instruct',
    displayName: 'Llama 3.3 70B Instruct (OpenRouter)',
    contextWindow: 131_072,
    maxOutputTokens: 8_192,
    inputMicroUsdPerMillion: 120_000,
    outputMicroUsdPerMillion: 300_000,
    supportsStructuredOutput: false,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:openai/gpt-4o-mini',
  },

  // Direct provider entries
  {
    providerId: 'openai',
    modelId: 'gpt-4o',
    displayName: 'GPT-4o (OpenAI)',
    contextWindow: 128_000,
    maxOutputTokens: 16_384,
    inputMicroUsdPerMillion: 2_500_000,
    outputMicroUsdPerMillion: 10_000_000,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:openai/gpt-4o',
  },
  {
    providerId: 'openai',
    modelId: 'gpt-4o-mini',
    displayName: 'GPT-4o Mini (OpenAI)',
    contextWindow: 128_000,
    maxOutputTokens: 16_384,
    inputMicroUsdPerMillion: 150_000,
    outputMicroUsdPerMillion: 600_000,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:openai/gpt-4o-mini',
  },
  {
    providerId: 'anthropic',
    modelId: 'claude-3-7-sonnet',
    displayName: 'Claude 3.7 Sonnet (Anthropic)',
    contextWindow: 200_000,
    maxOutputTokens: 16_000,
    inputMicroUsdPerMillion: 3_000_000,
    outputMicroUsdPerMillion: 15_000_000,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:anthropic/claude-3.7-sonnet',
  },
  {
    providerId: 'google',
    modelId: 'gemini-2.0-flash',
    displayName: 'Gemini 2.0 Flash (Google)',
    contextWindow: 1_000_000,
    maxOutputTokens: 8_192,
    inputMicroUsdPerMillion: 100_000,
    outputMicroUsdPerMillion: 400_000,
    supportsStructuredOutput: true,
    supportsJsonMode: true,
    enabled: true,
    fallbackModel: 'openrouter:google/gemini-2.0-flash-001',
  },
];

const MODEL_INDEX = new Map<string, ModelRegistryEntry>(
  APPROVED_MODEL_REGISTRY.map((entry) => [`${entry.providerId}:${entry.modelId}`, entry]),
);

export function parseModelSpec(
  modelSpec: string,
  defaultProviderId = 'openai',
): { providerId: string; modelId: string } {
  const colonIdx = modelSpec.indexOf(':');
  // Model IDs like "nvidia/nemotron-3-ultra:free" contain "/" before ":"; provider IDs never contain "/".
  if (colonIdx === -1 || modelSpec.slice(0, colonIdx).includes('/')) {
    return { providerId: defaultProviderId, modelId: modelSpec };
  }
  return {
    providerId: modelSpec.slice(0, colonIdx),
    modelId: modelSpec.slice(colonIdx + 1),
  };
}

export function formatModelSpec(providerId: string, modelId: string): string {
  return `${providerId}:${modelId}`;
}

export function toPricingConfig(entry: ModelRegistryEntry): ModelPricingConfig {
  return {
    inputMicroUsdPerMillion: entry.inputMicroUsdPerMillion,
    outputMicroUsdPerMillion: entry.outputMicroUsdPerMillion,
  };
}

export function toLLMModelInfo(entry: ModelRegistryEntry): LLMModelInfo {
  return {
    id: entry.modelId,
    name: entry.displayName,
    provider: entry.providerId,
    contextWindow: entry.contextWindow,
    maxOutputTokens: entry.maxOutputTokens,
    supportsStructuredOutput: entry.supportsStructuredOutput,
    pricing: toPricingConfig(entry),
  };
}

export function getModelRegistryEntry(
  modelSpecOrId: string,
  providerId?: string,
): ModelRegistryEntry | undefined {
  if (providerId) {
    return MODEL_INDEX.get(`${providerId}:${modelSpecOrId}`);
  }
  if (modelSpecOrId.includes(':')) {
    const exact = MODEL_INDEX.get(modelSpecOrId);
    if (exact) {
      return exact;
    }
  }
  return APPROVED_MODEL_REGISTRY.find((entry) => entry.modelId === modelSpecOrId);
}

export function listApprovedModels(options?: {
  providerId?: string | undefined;
  enabledOnly?: boolean | undefined;
}): ModelRegistryEntry[] {
  const enabledOnly = options?.enabledOnly ?? true;
  return APPROVED_MODEL_REGISTRY.filter((entry) => {
    if (enabledOnly && !entry.enabled) {
      return false;
    }
    if (options?.providerId && entry.providerId !== options.providerId) {
      return false;
    }
    return true;
  });
}

export function isModelApproved(modelSpecOrId: string, providerId?: string): boolean {
  const entry = getModelRegistryEntry(modelSpecOrId, providerId);
  return entry !== undefined && entry.enabled;
}
