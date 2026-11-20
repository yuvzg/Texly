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

// Extensions
export { latexLanguage } from './extensions/latex-language';
export { syntaxHighlightingExtension, darkEmeraldTheme, texlyHighlightStyle } from './extensions/syntax-highlighting';
export { lineNumbersExtension } from './extensions/line-numbers';
export { foldingExtension } from './extensions/folding';
export { bracketMatchingExtension } from './extensions/bracket-matching';
export { autocompleteExtension, latexSnippets } from './extensions/autocomplete';
export { searchExtension } from './extensions/search';
export { createKeymapExtension, toggleLatexComment, type KeymapConfig } from './extensions/keymaps';
export { diagnosticsExtension, dispatchDiagnostics, convertCompilationDiagnostics } from './extensions/diagnostics';

