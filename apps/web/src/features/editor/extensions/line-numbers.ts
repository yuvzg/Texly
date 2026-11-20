/**
 * Line numbers and active line gutter extension for CodeMirror 6.
 */

import { lineNumbers, highlightActiveLineGutter, highlightActiveLine } from '@codemirror/view';
import type { Extension } from '@codemirror/state';

export function lineNumbersExtension(): Extension[] {
  return [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
  ];
}

