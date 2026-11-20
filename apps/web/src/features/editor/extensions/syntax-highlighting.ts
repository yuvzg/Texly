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
  { tag: tags.keyword, color: '#00D69A', fontWeight: '600' },
  // Environments (e.g. {document}, {equation}, {align})
  { tag: tags.atom, color: '#60A5FA', fontWeight: '500' },
  // Comments (e.g. % ...)
  { tag: tags.comment, color: '#6B8076', fontStyle: 'italic' },
  // Strings and arguments
  { tag: tags.string, color: '#FDE047' },
  // Math expressions and math delimiters ($...$, \[...\])
  { tag: tags.special(tags.string), color: '#F472B6' },
  // Numbers
  { tag: tags.number, color: '#FB923C' },
  // Operators (&, ^, _, =, +, -)
  { tag: tags.operator, color: '#38BDF8' },
  // Punctuation and brackets ({}, [])
  { tag: tags.bracket, color: '#94A3B8' },
  { tag: tags.punctuation, color: '#94A3B8' },
  // Escapes (\\, \%, \$)
  { tag: tags.escape, color: '#F87171' },
  // Meta tags and document preamble
  { tag: tags.meta, color: '#A78BFA' },
]);

/**
 * Dark Emerald Editor Theme
 */
export const darkEmeraldTheme = EditorView.theme(
  {
    '&': {
      color: '#E0E7E4',
      backgroundColor: '#050807',
      height: '100%',
      fontFamily:
        'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
      fontSize: '13.5px',
      lineHeight: '1.6',
    },
    '.cm-scroller': {
      overflow: 'auto',
      fontFamily: 'inherit',
    },
    '.cm-content': {
      caretColor: '#00D69A',
      padding: '16px 0',
      minHeight: '100%',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#00D69A',
      borderLeftWidth: '2px',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: '#003D30 !important',
    },
    '.cm-gutters': {
      backgroundColor: '#050807',
      color: '#4B6B5E',
      borderRight: '1px solid rgba(0, 214, 154, 0.12)',
      paddingRight: '6px',
      minWidth: '42px',
      userSelect: 'none',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(0, 61, 48, 0.4)',
      color: '#00D69A',
      fontWeight: '600',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(0, 61, 48, 0.15)',
    },
    '.cm-line': {
      paddingLeft: '12px',
      paddingRight: '12px',
    },
    // Search match highlights
    '.cm-searchMatch': {
      backgroundColor: 'rgba(0, 214, 154, 0.25)',
      outline: '1px solid #00D69A',
      borderRadius: '2px',
    },
    '.cm-searchMatch.cm-searchMatch-selected': {
      backgroundColor: 'rgba(0, 214, 154, 0.45)',
      outline: '1px solid #00FFB8',
    },
    // Code folding markers
    '.cm-foldPlaceholder': {
      backgroundColor: '#003D30',
      border: '1px solid rgba(0, 214, 154, 0.3)',
      color: '#00D69A',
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
      color: '#F43F5E',
    },
    '.cm-lint-marker-warning': {
      color: '#F59E0B',
    },
    '.cm-lint-marker-info': {
      color: '#38BDF8',
    },
    // Squiggly Underlines
    '.cm-lintRange-error': {
      backgroundImage: 'none',
      borderBottom: '2px wavy #F43F5E',
      paddingBottom: '1px',
    },
    '.cm-lintRange-warning': {
      backgroundImage: 'none',
      borderBottom: '2px wavy #F59E0B',
      paddingBottom: '1px',
    },
    '.cm-lintRange-info': {
      backgroundImage: 'none',
      borderBottom: '2px wavy #38BDF8',
      paddingBottom: '1px',
    },
    // Tooltips
    '.cm-tooltip': {
      backgroundColor: '#0A120E !important',
      border: '1px solid rgba(0, 214, 154, 0.25) !important',
      borderRadius: '8px',
      color: '#E0E7E4',
      padding: '6px 10px',
      boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.7), 0 0 15px rgba(0, 214, 154, 0.08)',
      fontSize: '12px',
    },
    '.cm-tooltip-autocomplete': {
      '& > ul': {
        fontFamily: 'inherit',
        maxHeight: '220px',
      },
      '& > ul > li[aria-selected]': {
        backgroundColor: '#003D30 !important',
        color: '#00D69A !important',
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

