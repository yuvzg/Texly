/**
 * Diagnostics extension for CodeMirror 6.
 * Bridges compilation diagnostics to CodeMirror lint markers and tooltips.
 */

import {
  lintGutter,
  setDiagnostics,
  nextDiagnostic,
  previousDiagnostic,
  type Diagnostic as CMDiagnostic,
} from '@codemirror/lint';
import type { EditorState, Extension } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import type { CompilationDiagnostic } from '@texly/shared';

/**
 * Converts backend CompilationDiagnostic array to CodeMirror Diagnostic objects.
 */
export function convertCompilationDiagnostics(
  diagnostics: CompilationDiagnostic[],
  state: EditorState,
): CMDiagnostic[] {
  const docLines = state.doc.lines;
  if (docLines === 0) return [];

  return diagnostics
    .filter((d) => d && typeof d.line === 'number')
    .map((d) => {
      const targetLine = Math.min(Math.max(1, d.line), docLines);
      const lineObj = state.doc.line(targetLine);
      const from = lineObj.from;
      const to = lineObj.to > from ? lineObj.to : Math.min(from + 1, state.doc.length);

      const severity: CMDiagnostic['severity'] =
        d.level === 'error' ? 'error' : d.level === 'warning' ? 'warning' : 'info';

      const message = d.context ? `${d.message}\n${d.context}` : d.message;

      return {
        from,
        to,
        severity,
        message,
      };
    });
}

/**
 * Dispatches compilation diagnostics to the editor view.
 */
export function dispatchDiagnostics(view: EditorView, diagnostics: CompilationDiagnostic[]): void {
  const cmDiagnostics = convertCompilationDiagnostics(diagnostics, view.state);
  view.dispatch(setDiagnostics(view.state, cmDiagnostics));
}

/**
 * Returns the diagnostics extension including the lint gutter.
 */
export function diagnosticsExtension(): Extension[] {
  return [lintGutter()];
}

export { nextDiagnostic, previousDiagnostic };

