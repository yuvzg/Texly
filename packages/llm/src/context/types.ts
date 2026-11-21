export interface ContextItem {
  id: string;
  name: string;
  content: string;
}

export interface ContextBudgetInput {
  maxContextTokens: number;
  reservedOutputTokens?: number | undefined; // Default 4096 (up to 16k)
  systemPrompt: string;
  userPrompt: string;
  activeDocument: ContextItem;
  preamble?: ContextItem | undefined;
  diagnostics?: ContextItem | undefined;
  outline?: ContextItem | undefined;
  bibKeys?: ContextItem | undefined;
  history?: ContextItem | undefined;
  attachments?: ContextItem[] | undefined;
  estimateTokens?: ((text: string) => number) | undefined;
}

export interface TruncationDecision {
  itemId: string;
  itemName: string;
  originalTokens: number;
  allocatedTokens: number;
  truncated: boolean;
  dropped: boolean;
}

export interface ContextBudgetAllocationResult {
  maxInputTokens: number;
  totalAllocatedTokens: number;
  remainingTokens: number;
  systemPrompt: string;
  userPrompt: string;
  activeDocument: ContextItem;
  preamble?: ContextItem | undefined;
  diagnostics?: ContextItem | undefined;
  outline?: ContextItem | undefined;
  bibKeys?: ContextItem | undefined;
  history?: ContextItem | undefined;
  attachments?: ContextItem[] | undefined;
  truncations: TruncationDecision[];
}

