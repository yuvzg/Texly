export interface ModelPricingConfig {
  inputMicroUsdPerMillion: number;
  outputMicroUsdPerMillion: number;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costMicroUsd?: number | undefined;
}

/**
 * Calculates exact token cost represented as integer micro-USD (1 USD = 1,000,000 micro-USD)
 * to avoid floating-point inaccuracies.
 */
export function calculateCostMicroUsd(
  promptTokens: number,
  completionTokens: number,
  pricing: ModelPricingConfig,
): number {
  const inputCost = Math.round((promptTokens * pricing.inputMicroUsdPerMillion) / 1_000_000);
  const outputCost = Math.round((completionTokens * pricing.outputMicroUsdPerMillion) / 1_000_000);
  return inputCost + outputCost;
}

/**
 * Creates structured token usage object with integer micro-USD pricing.
 */
export function createTokenUsage(
  promptTokens: number,
  completionTokens: number,
  pricing?: ModelPricingConfig,
): TokenUsage {
  const totalTokens = promptTokens + completionTokens;
  const costMicroUsd = pricing
    ? calculateCostMicroUsd(promptTokens, completionTokens, pricing)
    : undefined;

  return {
    promptTokens,
    completionTokens,
    totalTokens,
    ...(costMicroUsd !== undefined ? { costMicroUsd } : {}),
  };
}
