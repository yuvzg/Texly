/**
 * Provider registry for pluggable dynamic autocomplete sources.
 * Allows Phase 10 providers (labels, citations, project commands) to register without rewriting autocomplete logic.
 */

import type { AutocompleteProvider } from './autocomplete-types';

class AutocompleteRegistry {
  private providers: Map<string, AutocompleteProvider> = new Map();

  /**
   * Registers a new autocomplete provider. Returns an unregister function.
   */
  registerProvider(provider: AutocompleteProvider): () => void {
    this.providers.set(provider.id, provider);
    return () => {
      this.providers.delete(provider.id);
    };
  }

  /**
   * Returns all currently registered autocomplete providers.
   */
  getProviders(): AutocompleteProvider[] {
    return Array.from(this.providers.values());
  }

  /**
   * Clears all registered providers (useful in test teardown).
   */
  clear(): void {
    this.providers.clear();
  }
}

export const autocompleteRegistry = new AutocompleteRegistry();

