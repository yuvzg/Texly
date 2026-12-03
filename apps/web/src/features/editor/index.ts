/**
 * Public exports for the editor feature module.
 */

// Components
export { CodeEditor, type CodeEditorProps, type CodeEditorHandle } from './components/CodeEditor';
export { EditorTabs, type EditorTabsProps } from './components/EditorTabs';
export { EditorStatusBar, type EditorStatusBarProps } from './components/EditorStatusBar';

// Hooks
export {
  useEditorController,
  type UseEditorControllerOptions,
  type EditorControllerHandle,
} from './hooks/useEditorController';

// Services
export {
  calculateDocumentStats,
  buildEditorExtensions,
  type DocumentStats,
  type BuildEditorExtensionsOptions,
} from './services/editor-service';

// Store
export { useEditorStore } from './stores/editor-slice';

// Transaction Annotations
export {
  transactionOriginAnnotation,
  getTransactionOrigin,
  type TransactionOrigin,
} from './extensions/transaction-annotations';

// Extensions
export { latexLanguage } from './extensions/latex-language';
export {
  syntaxHighlightingExtension,
  darkEmeraldTheme,
  texlyHighlightStyle,
} from './extensions/syntax-highlighting';
export { lineNumbersExtension } from './extensions/line-numbers';
export { foldingExtension } from './extensions/folding';
export { bracketMatchingExtension } from './extensions/bracket-matching';
export {
  autocompleteExtension,
  latexSnippets,
  LATEX_ENVIRONMENTS,
  LATEX_PACKAGES,
  latexCompletionSource,
} from './extensions/autocomplete';
export { autocompleteRegistry } from './extensions/autocomplete-registry';
export { type AutocompleteProvider, type Completion } from './extensions/autocomplete-types';
export { searchExtension } from './extensions/search';
export { createKeymapExtension, toggleLatexComment, type KeymapConfig } from './extensions/keymaps';
export {
  diagnosticsExtension,
  dispatchDiagnostics,
  convertCompilationDiagnostics,
} from './extensions/diagnostics';

// Outline (Phase 09B & Phase 10 boundary)
export { type SectionCommand, type OutlineItem, type OutlineParser } from './outline/types';
export { sanitizeLatexTitle } from './outline/title-cleaner';
export {
  RegexOutlineParser,
  defaultOutlineParser,
  extractBraceContent,
  COMMAND_LEVELS,
} from './outline/outline-parser';
export { buildOutlineTree, getLatexOutline } from './outline/outline-service';
export { useDocumentOutline, type UseDocumentOutlineOptions } from './outline/use-document-outline';
