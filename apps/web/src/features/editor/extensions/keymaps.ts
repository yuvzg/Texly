/**
 * Comprehensive keymaps configuration for CodeMirror 6.
 * Binds shortcuts for saving, compiling, diagnostics, comments, undo/redo, and search.
 */

import { keymap, type Command } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { nextDiagnostic, previousDiagnostic } from '@codemirror/lint';
import type { Extension } from '@codemirror/state';

export interface KeymapConfig {
  onSave?: (() => void) | undefined;
  onCompile?: (() => void) | undefined;
}

/**
 * Custom line comment toggling command for LaTeX (% prefix).
 */
export const toggleLatexComment: Command = (view) => {
  const { state } = view;
  const changes = [];
  const lineSet = new Set<number>();

  for (const range of state.selection.ranges) {
    const startLine = state.doc.lineAt(range.from).number;
    const endLine = state.doc.lineAt(range.to).number;
    for (let l = startLine; l <= endLine; l++) {
      lineSet.add(l);
    }
  }

  // Check if all lines are already commented
  let allCommented = true;
  for (const lineNum of lineSet) {
    const line = state.doc.line(lineNum);
    if (!line.text.trim().startsWith('%')) {
      allCommented = false;
      break;
    }
  }

  for (const lineNum of lineSet) {
    const line = state.doc.line(lineNum);
    if (allCommented) {
      // Remove comment '%'
      const match = line.text.match(/^(\s*)%\s?/);
      if (match) {
        changes.push({
          from: line.from + match[1]!.length,
          to: line.from + match[0].length,
          insert: '',
        });
      }
    } else {
      // Add comment '%'
      changes.push({
        from: line.from,
        insert: '% ',
      });
    }
  }

  if (changes.length > 0) {
    view.dispatch({ changes });
    return true;
  }

  return false;
};

export function createKeymapExtension(config?: KeymapConfig): Extension[] {
  const customBindings = [
    {
      key: 'Mod-s',
      run: () => {
        if (config?.onSave) {
          config.onSave();
          return true;
        }
        return false;
      },
    },
    {
      key: 'Mod-Enter',
      run: () => {
        if (config?.onCompile) {
          config.onCompile();
          return true;
        }
        return false;
      },
    },
    {
      key: 'Mod-/',
      run: toggleLatexComment,
    },
    {
      key: 'F8',
      run: nextDiagnostic,
    },
    {
      key: 'Shift-F8',
      run: previousDiagnostic,
    },
    indentWithTab,
  ];

  return [
    history(),
    keymap.of([
      ...customBindings,
      ...defaultKeymap,
      ...historyKeymap,
    ]),
  ];
}
