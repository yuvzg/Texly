/**
 * LaTeX Language Support for CodeMirror 6.
 * Uses StreamLanguage with stex mode and sets up comment / bracket / indentation conventions.
 */

import { StreamLanguage, LanguageSupport } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';

/**
 * StreamLanguage definition for LaTeX/TeX.
 */
export const latexStreamLanguage = StreamLanguage.define(stex);

/**
 * Returns the CodeMirror 6 LanguageSupport for LaTeX.
 */
export function latexLanguage(): LanguageSupport {
  return new LanguageSupport(latexStreamLanguage, [
    latexStreamLanguage.data.of({
      commentTokens: { line: '%' },
      closeBrackets: { brackets: ['(', '[', '{', "'", '"', '$'] },
      indentOnInput: /^\s*\\end\{[^}]*\}$/,
    }),
  ]);
}

