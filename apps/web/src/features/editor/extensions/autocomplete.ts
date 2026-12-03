/**
 * Autocompletion extension with context-aware static suggestions and dynamic provider interface.
 * Complies with UI_UX_SPECIFICATION.md and Phase 09B requirements.
 */

import {
  autocompletion,
  snippetCompletion,
  type CompletionContext,
  type CompletionResult,
  type Completion,
} from '@codemirror/autocomplete';
import type { Extension } from '@codemirror/state';
import { autocompleteRegistry } from './autocomplete-registry';

// Standard LaTeX environments for \begin{...} and \end{...}
export const LATEX_ENVIRONMENTS: Completion[] = [
  { label: 'equation', detail: 'Numbered equation block', type: 'class' },
  { label: 'align', detail: 'Multi-line aligned math', type: 'class' },
  { label: 'gather', detail: 'Consecutive unaligned equations', type: 'class' },
  { label: 'multline', detail: 'Single long equation split across lines', type: 'class' },
  { label: 'figure', detail: 'Floating figure block', type: 'class' },
  { label: 'table', detail: 'Floating table block', type: 'class' },
  { label: 'tabular', detail: 'Tabular array environment', type: 'class' },
  { label: 'itemize', detail: 'Unordered bulleted list', type: 'class' },
  { label: 'enumerate', detail: 'Ordered numbered list', type: 'class' },
  { label: 'description', detail: 'Descriptive term list', type: 'class' },
  { label: 'document', detail: 'Main document body', type: 'class' },
  { label: 'verbatim', detail: 'Unformatted verbatim text', type: 'class' },
  { label: 'center', detail: 'Centered text paragraph', type: 'class' },
  { label: 'flushleft', detail: 'Left-aligned text', type: 'class' },
  { label: 'flushright', detail: 'Right-aligned text', type: 'class' },
  { label: 'quote', detail: 'Short block quotation', type: 'class' },
  { label: 'quotation', detail: 'Multi-paragraph block quotation', type: 'class' },
  { label: 'abstract', detail: 'Article abstract block', type: 'class' },
  { label: 'proof', detail: 'Mathematical proof block', type: 'class' },
  { label: 'theorem', detail: 'Theorem statement environment', type: 'class' },
  { label: 'lemma', detail: 'Lemma statement environment', type: 'class' },
];

// Common LaTeX packages for \usepackage{...}
export const LATEX_PACKAGES: Completion[] = [
  { label: 'amsmath', detail: 'AMS mathematical facilities', type: 'module' },
  { label: 'amssymb', detail: 'AMS mathematical symbols', type: 'module' },
  { label: 'graphicx', detail: 'Enhanced image support', type: 'module' },
  { label: 'hyperref', detail: 'Hypertext and cross-referencing', type: 'module' },
  { label: 'geometry', detail: 'Page margin and layout control', type: 'module' },
  { label: 'biblatex', detail: 'Modern bibliography management', type: 'module' },
  { label: 'tikz', detail: 'High-quality graphics creation', type: 'module' },
  { label: 'xcolor', detail: 'Driver-independent color extensions', type: 'module' },
  { label: 'booktabs', detail: 'Publication-quality tables', type: 'module' },
  { label: 'microtype', detail: 'Subtle typographic enhancements', type: 'module' },
  { label: 'cleveref', detail: 'Intelligent cross-referencing', type: 'module' },
  { label: 'caption', detail: 'Customizing floating captions', type: 'module' },
  { label: 'subcaption', detail: 'Subfigures and subtables', type: 'module' },
  { label: 'listings', detail: 'Source code listing syntax', type: 'module' },
  { label: 'algorithm2e', detail: 'Algorithm floating formatting', type: 'module' },
  { label: 'float', detail: 'Precise float placement control', type: 'module' },
];

// Core LaTeX snippet completions
export const latexSnippets: Completion[] = [
  // Document Structure
  snippetCompletion('\\documentclass[${1:12pt}]{${2:article}}', {
    label: '\\documentclass',
    detail: 'Document class declaration',
    type: 'keyword',
  }),
  snippetCompletion('\\usepackage{${1:package}}', {
    label: '\\usepackage',
    detail: 'Import LaTeX package',
    type: 'keyword',
  }),
  snippetCompletion('\\begin{${1:document}}\n\t${2}\n\\end{${1:document}}', {
    label: '\\begin{document}',
    detail: 'Document body environment',
    type: 'class',
  }),
  snippetCompletion('\\title{${1:Title}}\n\\author{${2:Author}}\n\\date{\\today}\n\\maketitle', {
    label: '\\maketitle',
    detail: 'Generate title block',
    type: 'function',
  }),
  snippetCompletion('\\tableofcontents', {
    label: '\\tableofcontents',
    detail: 'Generate table of contents',
    type: 'function',
  }),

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
  snippetCompletion(
    '\\begin{figure}[${1:htbp}]\n\t\\centering\n\t\\includegraphics[width=${2:0.8}\\linewidth]{${3:filename}}\n\t\\caption{${4:caption}}\n\t\\label{fig:${5:label}}\n\\end{figure}',
    {
      label: '\\begin{figure}',
      detail: 'Figure environment with caption',
      type: 'class',
    },
  ),
  snippetCompletion(
    '\\begin{table}[${1:htbp}]\n\t\\centering\n\t\\caption{${2:caption}}\n\t\\label{tab:${3:label}}\n\t\\begin{tabular}{${4:c c}}\n\t\t${5}\n\t\\end{tabular}\n\\end{table}',
    {
      label: '\\begin{table}',
      detail: 'Table environment with tabular',
      type: 'class',
    },
  ),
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
  snippetCompletion('\\part{${1:title}}', {
    label: '\\part',
    detail: 'Part division',
    type: 'keyword',
  }),
  snippetCompletion('\\chapter{${1:title}}', {
    label: '\\chapter',
    detail: 'Chapter heading',
    type: 'keyword',
  }),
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
  snippetCompletion('\\paragraph{${1:heading}}', {
    label: '\\paragraph',
    detail: 'Paragraph heading',
    type: 'keyword',
  }),

  // Text Formatting Macros
  snippetCompletion('\\textbf{${1:text}}', {
    label: '\\textbf',
    detail: 'Bold text',
    type: 'function',
  }),
  snippetCompletion('\\textit{${1:text}}', {
    label: '\\textit',
    detail: 'Italic text',
    type: 'function',
  }),
  snippetCompletion('\\emph{${1:text}}', {
    label: '\\emph',
    detail: 'Emphasized text',
    type: 'function',
  }),
  snippetCompletion('\\underline{${1:text}}', {
    label: '\\underline',
    detail: 'Underlined text',
    type: 'function',
  }),
  snippetCompletion('\\texttt{${1:text}}', {
    label: '\\texttt',
    detail: 'Monospace text',
    type: 'function',
  }),

  // References and Citations
  snippetCompletion('\\cite{${1:key}}', {
    label: '\\cite',
    detail: 'Citation reference',
    type: 'function',
  }),
  snippetCompletion('\\ref{${1:label}}', {
    label: '\\ref',
    detail: 'Cross-reference',
    type: 'function',
  }),
  snippetCompletion('\\eqref{${1:eq:label}}', {
    label: '\\eqref',
    detail: 'Equation reference',
    type: 'function',
  }),
  snippetCompletion('\\label{${1:key}}', {
    label: '\\label',
    detail: 'Cross-reference target',
    type: 'function',
  }),
  snippetCompletion('\\includegraphics[width=${1:0.8}\\linewidth]{${2:image}}', {
    label: '\\includegraphics',
    detail: 'Include graphics image',
    type: 'function',
  }),
  snippetCompletion('\\caption{${1:caption}}', {
    label: '\\caption',
    detail: 'Figure/Table caption',
    type: 'function',
  }),
  snippetCompletion('\\bibliography{${1:references}}', {
    label: '\\bibliography',
    detail: 'BibTeX database file',
    type: 'function',
  }),
  snippetCompletion('\\bibliographystyle{${1:plain}}', {
    label: '\\bibliographystyle',
    detail: 'Bibliography style',
    type: 'function',
  }),

  // Mathematical Commands & Symbols
  snippetCompletion('\\frac{${1:numerator}}{${2:denominator}}', {
    label: '\\frac',
    detail: 'Math fraction',
    type: 'function',
  }),
  snippetCompletion('\\sqrt{${1:x}}', { label: '\\sqrt', detail: 'Square root', type: 'function' }),
  snippetCompletion('\\sum_{${1:i=1}}^{${2:n}}', {
    label: '\\sum',
    detail: 'Summation with limits',
    type: 'function',
  }),
  snippetCompletion('\\int_{${1:a}}^{${2:b}}', {
    label: '\\int',
    detail: 'Definite integral',
    type: 'function',
  }),
  snippetCompletion('\\alpha', {
    label: '\\alpha',
    detail: 'Greek letter alpha',
    type: 'variable',
  }),
  snippetCompletion('\\beta', { label: '\\beta', detail: 'Greek letter beta', type: 'variable' }),
  snippetCompletion('\\gamma', {
    label: '\\gamma',
    detail: 'Greek letter gamma',
    type: 'variable',
  }),
  snippetCompletion('\\delta', {
    label: '\\delta',
    detail: 'Greek letter delta',
    type: 'variable',
  }),
  snippetCompletion('\\epsilon', {
    label: '\\epsilon',
    detail: 'Greek letter epsilon',
    type: 'variable',
  }),
  snippetCompletion('\\theta', {
    label: '\\theta',
    detail: 'Greek letter theta',
    type: 'variable',
  }),
  snippetCompletion('\\lambda', {
    label: '\\lambda',
    detail: 'Greek letter lambda',
    type: 'variable',
  }),
  snippetCompletion('\\mu', { label: '\\mu', detail: 'Greek letter mu', type: 'variable' }),
  snippetCompletion('\\pi', { label: '\\pi', detail: 'Greek letter pi', type: 'variable' }),
  snippetCompletion('\\sigma', {
    label: '\\sigma',
    detail: 'Greek letter sigma',
    type: 'variable',
  }),
  snippetCompletion('\\omega', {
    label: '\\omega',
    detail: 'Greek letter omega',
    type: 'variable',
  }),
  snippetCompletion('\\partial', {
    label: '\\partial',
    detail: 'Partial derivative symbol',
    type: 'variable',
  }),
  snippetCompletion('\\nabla', {
    label: '\\nabla',
    detail: 'Del/Nabla operator',
    type: 'variable',
  }),
  snippetCompletion('\\infty', { label: '\\infty', detail: 'Infinity symbol', type: 'variable' }),
  snippetCompletion('\\cdot', { label: '\\cdot', detail: 'Multiplication dot', type: 'variable' }),
  snippetCompletion('\\times', {
    label: '\\times',
    detail: 'Multiplication cross',
    type: 'variable',
  }),
  snippetCompletion('\\leq', { label: '\\leq', detail: 'Less than or equal', type: 'variable' }),
  snippetCompletion('\\geq', { label: '\\geq', detail: 'Greater than or equal', type: 'variable' }),
  snippetCompletion('\\neq', { label: '\\neq', detail: 'Not equal', type: 'variable' }),
  snippetCompletion('\\in', { label: '\\in', detail: 'Set membership', type: 'variable' }),
  snippetCompletion('\\to', { label: '\\to', detail: 'Right arrow', type: 'variable' }),
  snippetCompletion('\\Rightarrow', {
    label: '\\Rightarrow',
    detail: 'Implication arrow',
    type: 'variable',
  }),
];

/**
 * Context-aware completion source for LaTeX editing.
 */
export async function latexCompletionSource(
  context: CompletionContext,
): Promise<CompletionResult | null> {
  const line = context.state.doc.lineAt(context.pos);
  const textBefore = line.text.slice(0, context.pos - line.from);

  // 1. Context: Inside \begin{...} or \end{...}
  const envMatch = textBefore.match(/\\(?:begin|end)\{([a-zA-Z*]*)$/);
  if (envMatch && envMatch[1] !== undefined) {
    const from = context.pos - envMatch[1].length;
    return {
      from,
      options: LATEX_ENVIRONMENTS,
    };
  }

  // 2. Context: Inside \usepackage{...}
  const pkgMatch = textBefore.match(/\\usepackage(?:\[[^\]]*\])?\{([a-zA-Z0-9_-]*)$/);
  if (pkgMatch && pkgMatch[1] !== undefined) {
    const from = context.pos - pkgMatch[1].length;
    return {
      from,
      options: LATEX_PACKAGES,
    };
  }

  // 3. Check registered dynamic providers from registry (e.g. Phase 10 labels, bib keys)
  const providers = autocompleteRegistry.getProviders();
  for (const provider of providers) {
    try {
      const result = await provider.getCompletions(context);
      if (result) {
        return result;
      }
    } catch {
      // Continue to next provider if one throws
    }
  }

  // 4. Context: General LaTeX command starting with backslash (e.g. \sec, \text, \al)
  const word = context.matchBefore(/\\[a-zA-Z*]*/);
  if (word && (word.from < word.to || context.explicit)) {
    return {
      from: word.from,
      options: latexSnippets,
    };
  }

  return null;
}

/**
 * Builds the CodeMirror autocompletion extension.
 */
export function autocompleteExtension(): Extension {
  return autocompletion({
    override: [latexCompletionSource],
    defaultKeymap: true,
  });
}
