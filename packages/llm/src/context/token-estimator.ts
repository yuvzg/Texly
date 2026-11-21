/**
 * Token estimation utilities.
 * Default conservative heuristic: chars / 3.2 (as defined in AI_ARCHITECTURE.md).
 */
export const CHARS_PER_TOKEN_HEURISTIC = 3.2;

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN_HEURISTIC);
}

