/**
 * Syntax Highlighting and Dark Emerald Theme for CodeMirror 6.
 * Complies with UI_UX_SPECIFICATION.md and Texly Dark Emerald tokens.
 */

import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import type { Extension } from '@codemirror/state';

/**
 * Custom LaTeX syntax highlighting style.
 */
export const texlyHighlightStyle = HighlightStyle.define([
  // LaTeX Commands (e.g. \section, \textbf, \begin, \usepackage)
  { tag: tags.keyword, color: '#60A5FA', fontWeight: '600' },
  // Environments (e.g. {document}, {equation}, {align})
  { tag: tags.atom, color: '#93C5FD', fontWeight: '500' },
  // Comments (e.g. % ...)
  { tag: tags.comment, color: '#71717A', fontStyle: 'italic' },
  // Strings and arguments
  { tag: tags.string, color: '#22C55E' },
  // Math expressions and math delimiters ($...$, \[...\])
  { tag: tags.special(tags.string), color: '#F59E0B' },
  // Numbers
  { tag: tags.number, color: '#FB923C' },
  // Operators (&, ^, _, =, +, -)
  { tag: tags.operator, color: '#38BDF8' },
  // Punctuation and brackets ({}, [])
  { tag: tags.bracket, color: '#A1A1AA' },
  { tag: tags.punctuation, color: '#A1A1AA' },
  // Escapes (\\, \%, \$)
  { tag: tags.escape, color: '#EF4444' },
  // Meta tags and document preamble
  { tag: tags.meta, color: '#C084FC' },
]);

/**
 * Pure-Black Research IDE Editor Theme
 */
export const darkEmeraldTheme = EditorView.theme(
  {
    '&': {
      color: '#F5F5F5',
      backgroundColor: '#050505',
      height: '100%',
      fontFamily:
        'var(--font-mono), "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: '13.5px',
      lineHeight: '1.65',
    },
    '.cm-scroller': {
      overflow: 'auto',
      fontFamily: 'inherit',
    },
    '.cm-content': {
      caretColor: '#F5F5F5',
      padding: '16px 0',
      minHeight: '100%',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#F5F5F5',
      borderLeftWidth: '2px',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: '#172554 !important',
    },
    '.cm-gutters': {
      backgroundColor: '#050505',
      color: '#71717A',
      borderRight: '1px solid #202024',
      paddingRight: '8px',
      minWidth: '44px',
      userSelect: 'none',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#0A0A0C',
      color: '#F5F5F5',
      fontWeight: '600',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(255, 255, 255, 0.03)',
    },
    '.cm-line': {
      paddingLeft: '14px',
      paddingRight: '14px',
    },
    // Search match highlights
    '.cm-searchMatch': {
      backgroundColor: 'rgba(20, 88, 222, 0.25)',
      outline: '1px solid #1458DE',
      borderRadius: '2px',
    },
    '.cm-searchMatch.cm-searchMatch-selected': {
      backgroundColor: 'rgba(20, 88, 222, 0.45)',
      outline: '1px solid #60A5FA',
    },
    // Code folding markers
    '.cm-foldPlaceholder': {
      backgroundColor: '#111114',
      border: '1px solid #29282D',
      color: '#A1A1AA',
      borderRadius: '4px',
      padding: '0 4px',
      margin: '0 2px',
      cursor: 'pointer',
    },
    // Lint Gutters & Markers
    '.cm-gutter-lint': {
      width: '16px',
    },
    '.cm-lint-marker': {
      width: '12px',
      height: '12px',
    },
    '.cm-lint-marker-error': {
      color: '#EF4444',
    },
    '.cm-lint-marker-warning': {
      color: '#F59E0B',
    },
    '.cm-lint-marker-info': {
      color: '#60A5FA',
    },
    // Squiggly Underlines
    '.cm-lintRange-error': {
      backgroundImage: 'none',
      borderBottom: '2px wavy #FF5D65',
      paddingBottom: '1px',
    },
    '.cm-lintRange-warning': {
      backgroundImage: 'none',
      borderBottom: '2px wavy #F0B45C',
      paddingBottom: '1px',
    },
    '.cm-lintRange-info': {
      backgroundImage: 'none',
      borderBottom: '2px wavy #60A5FA',
      paddingBottom: '1px',
    },
    // Tooltips
    '.cm-tooltip': {
      backgroundColor: '#1B1A1F !important',
      border: '1px solid #29282D !important',
      borderRadius: '6px',
      color: '#F5F5F5',
      padding: '6px 10px',
      boxShadow: '0 8px 24px -4px rgba(0, 0, 0, 0.7)',
      fontSize: '12px',
    },
    '.cm-tooltip-autocomplete': {
      '& > ul': {
        fontFamily: 'inherit',
        maxHeight: '220px',
      },
      '& > ul > li[aria-selected]': {
        backgroundColor: '#172554 !important',
        color: '#FFFFFF !important',
      },
    },
  },
  { dark: true },
);

/**
 * Returns the complete syntax highlighting and theme extensions.
 */
export function syntaxHighlightingExtension(): Extension[] {
  return [darkEmeraldTheme, syntaxHighlighting(texlyHighlightStyle, { fallback: true })];
}

