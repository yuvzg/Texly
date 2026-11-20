/**
 * Code folding extension for CodeMirror 6.
 */

import { foldGutter, foldKeymap, codeFolding } from '@codemirror/language';
import { keymap } from '@codemirror/view';
import type { Extension } from '@codemirror/state';

export function foldingExtension(): Extension[] {
  return [
    codeFolding(),
    foldGutter(),
    keymap.of(foldKeymap),
  ];
}

