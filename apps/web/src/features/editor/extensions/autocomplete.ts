/**
 * Autocompletion extension with core LaTeX templates and snippets.
 */

import { autocompletion, snippetCompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import type { Extension } from '@codemirror/state';

export const latexSnippets = [
  // Environments
  snippetCompletion('\\begin{${1:equation}}\n\t${2}\n\\end{${1:equation}}', {
    label: '\\begin{equation}',
    detail: 'Numbered equation block',
    type: 'class',
  }),
  snippetCompletion('\\begin{${1:align}}\n\t${2}\n\\end{${1:align}}', {
    label: '\\begin{align}',
    detail: 'Multi-line aligned math',
    type: 'class',
  }),
  snippetCompletion('\\begin{figure}[${1:htbp}]\n\t\\centering\n\t\\includegraphics[width=${2:0.8}\\linewidth]{${3:filename}}\n\t\\caption{${4:caption}}\n\t\\label{fig:${5:label}}\n\\end{figure}', {
    label: '\\begin{figure}',
    detail: 'Figure environment with caption',
    type: 'class',
  }),
  snippetCompletion('\\begin{table}[${1:htbp}]\n\t\\centering\n\t\\caption{${2:caption}}\n\t\\label{tab:${3:label}}\n\t\\begin{tabular}{${4:c c}}\n\t\t${5}\n\t\\end{tabular}\n\\end{table}', {
    label: '\\begin{table}',
    detail: 'Table environment with tabular',
    type: 'class',
  }),
  snippetCompletion('\\begin{itemize}\n\t\\item ${1}\n\\end{itemize}', {
    label: '\\begin{itemize}',
    detail: 'Bulleted list',
    type: 'class',
  }),
  snippetCompletion('\\begin{enumerate}\n\t\\item ${1}\n\\end{enumerate}', {
    label: '\\begin{enumerate}',
    detail: 'Numbered list',
    type: 'class',
  }),

  // Headings
  snippetCompletion('\\section{${1:title}}\n\\label{sec:${2:label}}', {
    label: '\\section',
    detail: 'Section heading with label',
    type: 'keyword',
  }),
  snippetCompletion('\\subsection{${1:title}}\n\\label{subsec:${2:label}}', {
    label: '\\subsection',
    detail: 'Subsection heading with label',
    type: 'keyword',
  }),
  snippetCompletion('\\subsubsection{${1:title}}', {
    label: '\\subsubsection',
    detail: 'Subsubsection heading',
    type: 'keyword',
  }),

  // Common Macros
  snippetCompletion('\\textbf{${1:text}}', { label: '\\textbf', detail: 'Bold text', type: 'function' }),
  snippetCompletion('\\textit{${1:text}}', { label: '\\textit', detail: 'Italic text', type: 'function' }),
  snippetCompletion('\\emph{${1:text}}', { label: '\\emph', detail: 'Emphasized text', type: 'function' }),
  snippetCompletion('\\cite{${1:key}}', { label: '\\cite', detail: 'Citation reference', type: 'function' }),
  snippetCompletion('\\ref{${1:label}}', { label: '\\ref', detail: 'Cross reference', type: 'function' }),
  snippetCompletion('\\label{${1:key}}', { label: '\\label', detail: 'Cross reference target', type: 'function' }),
  snippetCompletion('\\usepackage{${1:package}}', { label: '\\usepackage', detail: 'Import LaTeX package', type: 'function' }),
];

function latexCompletionSource(context: CompletionContext): CompletionResult | null {
  const word = context.matchBefore(/\\?[a-zA-Z]*/);
  if (!word || (word.from === word.to && !context.explicit)) return null;

  return {
    from: word.from,
    options: latexSnippets,
  };
}

export function autocompleteExtension(): Extension {
  return autocompletion({
    override: [latexCompletionSource],
    defaultKeymap: true,
  });
}
