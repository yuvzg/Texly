/**
 * Types and interfaces for the CodeMirror autocomplete extension in Texly.
 * Establishes the dynamic provider interface for Phase 10 symbol extraction.
 */

import type { CompletionContext, CompletionResult, Completion } from '@codemirror/autocomplete';

export interface AutocompleteProvider {
  id: string;
  name: string;
  getCompletions(
    context: CompletionContext,
  ): CompletionResult | Promise<CompletionResult | null> | null;
}

export type { Completion };

