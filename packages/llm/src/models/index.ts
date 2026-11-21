import type { ModelPricingConfig } from '../usage/index.js';

export interface LLMModelInfo {
  id: string;
  name: string;
  provider: string;
  contextWindow: number;
  maxOutputTokens: number;
  supportsStructuredOutput: boolean;
  pricing?: ModelPricingConfig | undefined;
}

export const KNOWN_MODELS: Record<string, LLMModelInfo> = {
  'claude-3-7-sonnet': {
    id: 'claude-3-7-sonnet',
    name: 'Claude 3.7 Sonnet',
    provider: 'anthropic',
    contextWindow: 200_000,
    maxOutputTokens: 16_000,
    supportsStructuredOutput: true,
    pricing: {
      inputMicroUsdPerMillion: 3_000_000, // $3.00
      outputMicroUsdPerMillion: 15_000_000, // $15.00
    },
  },
  'gpt-4o': {
    id: 'gpt-4o',
    name: 'GPT-4o',
    provider: 'openai',
    contextWindow: 128_000,
    maxOutputTokens: 16_000,
    supportsStructuredOutput: true,
    pricing: {
      inputMicroUsdPerMillion: 2_500_000, // $2.50
      outputMicroUsdPerMillion: 10_000_000, // $10.00
    },
  },
  'gemini-2.0-flash': {
    id: 'gemini-2.0-flash',
    name: 'Gemini 2.0 Flash',
    provider: 'google',
    contextWindow: 1_000_000,
    maxOutputTokens: 8_192,
    supportsStructuredOutput: true,
    pricing: {
      inputMicroUsdPerMillion: 100_000, // $0.10
      outputMicroUsdPerMillion: 400_000, // $0.40
    },
  },
};

