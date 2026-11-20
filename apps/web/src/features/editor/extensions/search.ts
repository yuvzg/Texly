/**
 * Search and replace extension for CodeMirror 6.
 * Provides search panel, selection matching, and search keymap.
 */

import { search, highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { keymap } from '@codemirror/view';
import type { Extension } from '@codemirror/state';

export function searchExtension(): Extension[] {
  return [
    search({ top: true }),
    highlightSelectionMatches({ minSelectionLength: 2 }),
    keymap.of(searchKeymap),
  ];
}

