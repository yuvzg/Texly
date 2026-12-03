import { LLMContextBudgetExceededError } from '../errors/index.js';
import { estimateTokens as defaultEstimator } from './token-estimator.js';
import type {
  ContextBudgetInput,
  ContextBudgetAllocationResult,
  ContextItem,
  TruncationDecision,
} from './types.js';

export const DEFAULT_RESERVED_OUTPUT_TOKENS = 4096;

/**
 * Priority-based context budget manager.
 * Strict priority order:
 * 1. System prompt
 * 2. User prompt
 * 3. Active document scope (NEVER truncated)
 * 4. Preamble
 * 5. Compilation diagnostics
 * 6. Project outline
 * 7. Bibliography keys
 * 8. Conversation history
 * 9. Attachments
 */
export function allocateContextBudget(input: ContextBudgetInput): ContextBudgetAllocationResult {
  const estimator = input.estimateTokens ?? defaultEstimator;
  const reservedOutput = input.reservedOutputTokens ?? DEFAULT_RESERVED_OUTPUT_TOKENS;
  const maxInputTokens = Math.max(100, input.maxContextTokens - reservedOutput);

  let remainingTokens = maxInputTokens;
  const truncations: TruncationDecision[] = [];

  // Helper for slicing text to fit token budget
  function fitContent(
    item: ContextItem,
    available: number,
  ): { content: string; decision: TruncationDecision } {
    const originalTokens = estimator(item.content);
    if (originalTokens <= available) {
      return {
        content: item.content,
        decision: {
          itemId: item.id,
          itemName: item.name,
          originalTokens,
          allocatedTokens: originalTokens,
          truncated: false,
          dropped: false,
        },
      };
    }

    if (available <= 10) {
      return {
        content: '',
        decision: {
          itemId: item.id,
          itemName: item.name,
          originalTokens,
          allocatedTokens: 0,
          truncated: true,
          dropped: true,
        },
      };
    }

    // Proportional character slice estimate
    const allowedChars = Math.floor(available * 3.0);
    const sliced = item.content.slice(0, allowedChars) + '\n... [truncated]';
    const allocatedTokens = estimator(sliced);

    return {
      content: sliced,
      decision: {
        itemId: item.id,
        itemName: item.name,
        originalTokens,
        allocatedTokens,
        truncated: true,
        dropped: false,
      },
    };
  }

  // 1. System Prompt (Priority 1)
  const systemTokens = estimator(input.systemPrompt);
  remainingTokens -= systemTokens;

  // 2. User Prompt (Priority 2)
  const userTokens = estimator(input.userPrompt);
  remainingTokens -= userTokens;

  // 3. Active Document Scope (Priority 3 - Non-negotiable, never truncated!)
  const docTokens = estimator(input.activeDocument.content);
  if (docTokens > remainingTokens) {
    const requiredTokens = systemTokens + userTokens + docTokens;
    throw new LLMContextBudgetExceededError(
      `Active document scope exceeds available context budget (${docTokens} tokens for document, ${remainingTokens} available out of ${maxInputTokens} total input budget). Please select a smaller section or region.`,
      {
        requiredTokens,
        availableTokens: maxInputTokens,
        scope: input.activeDocument.name,
        details: {
          documentTokens: docTokens,
          systemTokens,
          userTokens,
          maxInputTokens,
          maxContextTokens: input.maxContextTokens,
        },
      },
    );
  }

  remainingTokens -= docTokens;

  // 4. Preamble (Priority 4)
  let preambleItem: ContextItem | undefined;
  if (input.preamble && remainingTokens > 0) {
    const { content, decision } = fitContent(input.preamble, remainingTokens);
    truncations.push(decision);
    if (!decision.dropped) {
      preambleItem = { ...input.preamble, content };
      remainingTokens -= decision.allocatedTokens;
    }
  }

  // 5. Diagnostics (Priority 5)
  let diagnosticsItem: ContextItem | undefined;
  if (input.diagnostics && remainingTokens > 0) {
    const { content, decision } = fitContent(input.diagnostics, remainingTokens);
    truncations.push(decision);
    if (!decision.dropped) {
      diagnosticsItem = { ...input.diagnostics, content };
      remainingTokens -= decision.allocatedTokens;
    }
  }

  // 6. Project Outline (Priority 6)
  let outlineItem: ContextItem | undefined;
  if (input.outline && remainingTokens > 0) {
    const { content, decision } = fitContent(input.outline, remainingTokens);
    truncations.push(decision);
    if (!decision.dropped) {
      outlineItem = { ...input.outline, content };
      remainingTokens -= decision.allocatedTokens;
    }
  }

  // 7. Bibliography Keys (Priority 7)
  let bibKeysItem: ContextItem | undefined;
  if (input.bibKeys && remainingTokens > 0) {
    const { content, decision } = fitContent(input.bibKeys, remainingTokens);
    truncations.push(decision);
    if (!decision.dropped) {
      bibKeysItem = { ...input.bibKeys, content };
      remainingTokens -= decision.allocatedTokens;
    }
  }

  // 8. Conversation History (Priority 8)
  let historyItem: ContextItem | undefined;
  if (input.history && remainingTokens > 0) {
    const { content, decision } = fitContent(input.history, remainingTokens);
    truncations.push(decision);
    if (!decision.dropped) {
      historyItem = { ...input.history, content };
      remainingTokens -= decision.allocatedTokens;
    }
  }

  // 9. User-selected attachments (Priority 9)
  const attachments: ContextItem[] = [];
  if (input.attachments && input.attachments.length > 0) {
    for (const att of input.attachments) {
      if (remainingTokens <= 0) {
        truncations.push({
          itemId: att.id,
          itemName: att.name,
          originalTokens: estimator(att.content),
          allocatedTokens: 0,
          truncated: true,
          dropped: true,
        });
        continue;
      }
      const { content, decision } = fitContent(att, remainingTokens);
      truncations.push(decision);
      if (!decision.dropped) {
        attachments.push({ ...att, content });
        remainingTokens -= decision.allocatedTokens;
      }
    }
  }

  const totalAllocated = maxInputTokens - remainingTokens;

  return {
    maxInputTokens,
    totalAllocatedTokens: totalAllocated,
    remainingTokens,
    systemPrompt: input.systemPrompt,
    userPrompt: input.userPrompt,
    activeDocument: input.activeDocument,
    ...(preambleItem ? { preamble: preambleItem } : {}),
    ...(diagnosticsItem ? { diagnostics: diagnosticsItem } : {}),
    ...(outlineItem ? { outline: outlineItem } : {}),
    ...(bibKeysItem ? { bibKeys: bibKeysItem } : {}),
    ...(historyItem ? { history: historyItem } : {}),
    ...(attachments.length > 0 ? { attachments } : {}),
    truncations,
  };
}
