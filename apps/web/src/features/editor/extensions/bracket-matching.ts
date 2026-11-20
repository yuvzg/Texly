/**
 * Bracket matching and auto-closing brackets extension for CodeMirror 6.
 */

import { bracketMatching } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { keymap } from '@codemirror/view';
import type { Extension } from '@codemirror/state';

export function bracketMatchingExtension(): Extension[] {
  return [
    bracketMatching(),
    closeBrackets(),
    keymap.of(closeBracketsKeymap),
  ];
}

