import type {
  CatalogCategory,
  CommandCatalogEntry,
  EnvironmentCatalogEntry,
} from '../types/catalog.js';

export const COMMAND_CATALOG: CommandCatalogEntry[] = [
  // Document Structure
  {
    name: 'documentclass',
    category: 'preamble',
    description: 'Defines the document class (e.g. article, report, book)',
    snippet: '\\documentclass[${1:options}]{${2:article}}',
    parameters: [
      { name: 'options', optional: true, description: '11pt, a4paper, etc.' },
      { name: 'class', optional: false, description: 'Document class name' },
    ],
  },
  {
    name: 'usepackage',
    category: 'preamble',
    description: 'Loads an external LaTeX package',
    snippet: '\\usepackage[${1:options}]{${2:package}}',
    parameters: [
      { name: 'options', optional: true, description: 'Package options' },
      { name: 'package', optional: false, description: 'Package name' },
    ],
  },
  {
    name: 'part',
    category: 'structure',
    description: 'Creates a top-level document part',
    snippet: '\\part{${1:Part Title}}',
  },
  {
    name: 'chapter',
    category: 'structure',
    description: 'Creates a book/report chapter',
    snippet: '\\chapter{${1:Chapter Title}}',
  },
  {
    name: 'section',
    category: 'structure',
    description: 'Creates a major section',
    snippet: '\\section{${1:Section Title}}',
  },
  {
    name: 'subsection',
    category: 'structure',
    description: 'Creates a subsection',
    snippet: '\\subsection{${1:Subsection Title}}',
  },
  {
    name: 'subsubsection',
    category: 'structure',
    description: 'Creates a sub-subsection',
    snippet: '\\subsubsection{${1:Subsubsection Title}}',
  },
  {
    name: 'paragraph',
    category: 'structure',
    description: 'Creates a paragraph heading',
    snippet: '\\paragraph{${1:Paragraph Title}}',
  },
  // Text Formatting
  {
    name: 'textbf',
    category: 'formatting',
    description: 'Applies bold weight to text',
    snippet: '\\textbf{${1:text}}',
  },
  {
    name: 'textit',
    category: 'formatting',
    description: 'Applies italic font style to text',
    snippet: '\\textit{${1:text}}',
  },
  {
    name: 'emph',
    category: 'formatting',
    description: 'Emphasizes text (context-dependent italics)',
    snippet: '\\emph{${1:text}}',
  },
  {
    name: 'underline',
    category: 'formatting',
    description: 'Underlines text',
    snippet: '\\underline{${1:text}}',
  },
  {
    name: 'texttt',
    category: 'formatting',
    description: 'Applies monospaced typewriter font to text',
    snippet: '\\texttt{${1:text}}',
  },
  {
    name: 'textsc',
    category: 'formatting',
    description: 'Small caps text',
    snippet: '\\textsc{${1:text}}',
  },
  // Cross-referencing & Citations
  {
    name: 'label',
    category: 'cross-reference',
    description: 'Assigns an anchor key for cross-referencing',
    snippet: '\\label{${1:sec:name}}',
  },
  {
    name: 'ref',
    category: 'cross-reference',
    description: 'References a numbered label',
    snippet: '\\ref{${1:sec:name}}',
  },
  {
    name: 'eqref',
    category: 'cross-reference',
    description: 'References an equation with surrounding parentheses',
    snippet: '\\eqref{${1:eq:name}}',
    package: 'amsmath',
  },
  {
    name: 'cite',
    category: 'bibliography',
    description: 'Inserts a citation reference key',
    snippet: '\\cite{${1:key}}',
  },
  {
    name: 'citep',
    category: 'bibliography',
    description: 'Parenthetical citation (natbib)',
    snippet: '\\citep{${1:key}}',
    package: 'natbib',
  },
  {
    name: 'citet',
    category: 'bibliography',
    description: 'Textual citation (natbib)',
    snippet: '\\citet{${1:key}}',
    package: 'natbib',
  },
  // Figures & Tables
  {
    name: 'includegraphics',
    category: 'figures',
    description: 'Includes an external raster or vector graphic',
    snippet: '\\includegraphics[width=${1:0.8\\linewidth}]{${2:filename}}',
    package: 'graphicx',
  },
  {
    name: 'caption',
    category: 'figures',
    description: 'Sets the caption of a figure or table',
    snippet: '\\caption{${1:Caption text}}',
  },
  // Math Symbols & Functions
  {
    name: 'frac',
    category: 'math',
    description: 'Typesets a fraction numerator / denominator',
    snippet: '\\frac{${1:numerator}}{${2:denominator}}',
  },
  {
    name: 'sqrt',
    category: 'math',
    description: 'Square or n-th root',
    snippet: '\\sqrt[${1:n}]{${2:radicand}}',
  },
  {
    name: 'sum',
    category: 'math',
    description: 'Summation operator',
    snippet: '\\sum_{${1:i=1}}^{${2:n}}',
  },
  {
    name: 'int',
    category: 'math',
    description: 'Integral operator',
    snippet: '\\int_{${1:a}}^{${2:b}}',
  },
  {
    name: 'alpha',
    category: 'symbols',
    description: 'Greek letter alpha (α)',
    snippet: '\\alpha',
  },
  {
    name: 'beta',
    category: 'symbols',
    description: 'Greek letter beta (β)',
    snippet: '\\beta',
  },
  {
    name: 'gamma',
    category: 'symbols',
    description: 'Greek letter gamma (γ)',
    snippet: '\\gamma',
  },
];

export const ENVIRONMENT_CATALOG: EnvironmentCatalogEntry[] = [
  {
    name: 'document',
    category: 'preamble',
    description: 'Main document body container',
    snippet: '\\begin{document}\n${1}\n\\end{document}',
  },
  {
    name: 'itemize',
    category: 'environments',
    description: 'Unordered bulleted list',
    snippet: '\\begin{itemize}\n  \\item ${1}\n\\end{itemize}',
  },
  {
    name: 'enumerate',
    category: 'environments',
    description: 'Numbered ordered list',
    snippet: '\\begin{enumerate}\n  \\item ${1}\n\\end{enumerate}',
  },
  {
    name: 'equation',
    category: 'math',
    description: 'Numbered display equation',
    snippet: '\\begin{equation}\n  ${1:E = mc^2}\n\\end{equation}',
    mathMode: true,
  },
  {
    name: 'equation*',
    category: 'math',
    description: 'Unnumbered display equation',
    snippet: '\\begin{equation*}\n  ${1:E = mc^2}\n\\end{equation*}',
    package: 'amsmath',
    mathMode: true,
  },
  {
    name: 'align',
    category: 'math',
    description: 'Multi-line aligned display equations',
    snippet: '\\begin{align}\n  ${1:a} &= ${2:b} \\\\\n\\end{align}',
    package: 'amsmath',
    mathMode: true,
  },
  {
    name: 'figure',
    category: 'figures',
    description: 'Floating figure container',
    snippet:
      '\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{${1:file}}\n  \\caption{${2:Caption}}\n  \\label{fig:${3:label}}\n\\end{figure}',
  },
  {
    name: 'table',
    category: 'tables',
    description: 'Floating table container',
    snippet:
      '\\begin{table}[htbp]\n  \\centering\n  \\begin{tabular}{${1:llr}}\n    \\hline\n    ${2:A} & ${3:B} & ${4:C} \\\\\n    \\hline\n  \\end{tabular}\n  \\caption{${5:Caption}}\n  \\label{tab:${6:label}}\n\\end{table}',
  },
  {
    name: 'tabular',
    category: 'tables',
    description: 'Tabular array alignment',
    snippet: '\\begin{tabular}{${1:cc}}\n  ${2:a} & ${3:b} \\\\\n\\end{tabular}',
  },
  {
    name: 'verbatim',
    category: 'environments',
    description: 'Unformatted monospaced text environment',
    snippet: '\\begin{verbatim}\n${1:code}\n\\end{verbatim}',
  },
  {
    name: 'lstlisting',
    category: 'environments',
    description: 'Source code listing with syntax highlighting',
    snippet: '\\begin{lstlisting}[language=${1:Python}]\n${2:code}\n\\end{lstlisting}',
    package: 'listings',
  },
];

const commandsMap = new Map<string, CommandCatalogEntry>(COMMAND_CATALOG.map((c) => [c.name, c]));
const envsMap = new Map<string, EnvironmentCatalogEntry>(
  ENVIRONMENT_CATALOG.map((e) => [e.name, e]),
);

export function findCommand(name: string): CommandCatalogEntry | undefined {
  const clean = name.startsWith('\\') ? name.slice(1) : name;
  return commandsMap.get(clean);
}

export function findEnvironment(name: string): EnvironmentCatalogEntry | undefined {
  return envsMap.get(name);
}

export function getKnownCommands(): CommandCatalogEntry[] {
  return COMMAND_CATALOG;
}

export function getKnownEnvironments(): EnvironmentCatalogEntry[] {
  return ENVIRONMENT_CATALOG;
}

export function searchCatalog(
  query: string,
  options?: { category?: CatalogCategory },
): Array<CommandCatalogEntry | EnvironmentCatalogEntry> {
  const q = query.toLowerCase().trim();
  const category = options?.category;

  const matches: Array<CommandCatalogEntry | EnvironmentCatalogEntry> = [];

  for (const cmd of COMMAND_CATALOG) {
    if (category && cmd.category !== category) continue;
    if (!q || cmd.name.toLowerCase().includes(q) || cmd.description.toLowerCase().includes(q)) {
      matches.push(cmd);
    }
  }

  for (const env of ENVIRONMENT_CATALOG) {
    if (category && env.category !== category) continue;
    if (!q || env.name.toLowerCase().includes(q) || env.description.toLowerCase().includes(q)) {
      matches.push(env);
    }
  }

  return matches;
}
