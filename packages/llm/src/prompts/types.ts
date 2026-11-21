export type PromptVersion = 'v1';

export interface PromptDocumentContext {
  path: string;
  revision: number;
  content: string;
  scope?: 'file' | 'selection' | 'section' | undefined;
  selectionRange?: { startLine: number; endLine: number } | undefined;
}

export interface PromptSupplementalContext {
  preamble?: string | undefined;
  diagnostics?: string[] | undefined;
  outline?: string[] | undefined;
  bibKeys?: string[] | undefined;
  history?: Array<{ role: 'user' | 'assistant'; content: string }> | undefined;
  attachments?: Array<{ name: string; content: string }> | undefined;
}

export interface PromptBuilderOptions {
  version?: PromptVersion | undefined;
  userPrompt: string;
  document: PromptDocumentContext;
  context?: PromptSupplementalContext | undefined;
}

export interface BuiltPrompt {
  version: PromptVersion;
  systemPrompt: string;
  userPrompt: string;
}

