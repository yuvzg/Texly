/**
 * Editor service utilities for document statistics, state creation, and formatting.
 */

import { EditorState, type Compartment, type Extension } from '@codemirror/state';
import { EditorView, drawSelection, dropCursor } from '@codemirror/view';
import { latexLanguage } from '../extensions/latex-language';
import { syntaxHighlightingExtension } from '../extensions/syntax-highlighting';
import { lineNumbersExtension } from '../extensions/line-numbers';
import { foldingExtension } from '../extensions/folding';
import { bracketMatchingExtension } from '../extensions/bracket-matching';
import { autocompleteExtension } from '../extensions/autocomplete';
import { searchExtension } from '../extensions/search';
import { createKeymapExtension, type KeymapConfig } from '../extensions/keymaps';
import { diagnosticsExtension } from '../extensions/diagnostics';

export interface DocumentStats {
  lines: number;
  words: number;
  characters: number;
  selectedChars: number;
}

/**
 * Calculates document word count, line count, and character statistics.
 */
export function calculateDocumentStats(docText: string, selectedText = ''): DocumentStats {
  const characters = docText.length;
  const lines = docText === '' ? 1 : docText.split('\n').length;

  // Split on whitespace to count words (excluding empty tokens)
  const words = docText.trim() === '' ? 0 : docText.trim().split(/\s+/).length;
  const selectedChars = selectedText.length;

  return {
    lines,
    words,
    characters,
    selectedChars,
  };
}

export interface BuildEditorExtensionsOptions {
  readOnlyCompartment: Compartment;
  lineWrappingCompartment: Compartment;
  readOnly?: boolean | undefined;
  lineWrapping?: boolean | undefined;
  keymapConfig?: KeymapConfig | undefined;
  extraExtensions?: Extension[] | undefined;
}

/**
 * Builds the complete suite of CodeMirror 6 extensions for LaTeX editing.
 */
export function buildEditorExtensions(options: BuildEditorExtensionsOptions): Extension[] {
  const {
    readOnlyCompartment,
    lineWrappingCompartment,
    readOnly = false,
    lineWrapping = true,
    keymapConfig,
    extraExtensions = [],
  } = options;

  return [
    // LaTeX Language Support
    latexLanguage(),

    // Syntax Highlighting and Theme
    ...syntaxHighlightingExtension(),

    // Navigation and Visual Aids
    ...lineNumbersExtension(),
    drawSelection(),
    dropCursor(),

    // Code Folding
    ...foldingExtension(),

    // Bracket & Brace Matching + Auto-closing
    ...bracketMatchingExtension(),

    // LaTeX Autocompletion & Snippets
    autocompleteExtension(),

    // Search and Replace
    ...searchExtension(),

    // Diagnostics / Lint
    ...diagnosticsExtension(),

    // Keymaps (Undo, Redo, Save, Compile, Comments)
    ...createKeymapExtension(keymapConfig),

    // Compartments for dynamic reconfiguration
    readOnlyCompartment.of(EditorState.readOnly.of(readOnly)),
    lineWrappingCompartment.of(lineWrapping ? EditorView.lineWrapping : []),

    ...extraExtensions,
  ];
}
