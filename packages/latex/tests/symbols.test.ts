import { describe, it, expect } from 'vitest';
import { extractSymbols, extractProjectSymbols } from '../src/symbols/index.js';

describe('LaTeX Symbol Extractor', () => {
  const doc = `
\\documentclass{article}
\\usepackage[utf8]{inputenc}
\\usepackage{amsmath, amssymb}
\\newcommand{\\R}{\\mathbb{R}}
\\begin{document}
\\section{Intro}\\label{sec:intro}
See Section~\\ref{sec:intro} and equation~\\eqref{eq:one}.
As shown in \\cite{vaswani2017, devlin2018}.
\\includegraphics[width=0.5\\textwidth]{figures/model.png}
\\input{sections/methods}
\\bibliography{references}
\\bibitem{local2020}
\\end{document}
`;

  it('extracts all symbol kinds from a document', () => {
    const symbols = extractSymbols(doc, 'main.tex');

    const labels = symbols.filter((s) => s.kind === 'label');
    expect(labels.map((s) => s.name)).toEqual(['sec:intro']);

    const refs = symbols.filter((s) => s.kind === 'reference');
    expect(refs.map((s) => s.name)).toEqual(['sec:intro', 'eq:one']);

    const cites = symbols.filter((s) => s.kind === 'citation');
    expect(cites.map((s) => s.name)).toEqual(['vaswani2017', 'devlin2018']);

    const pkgs = symbols.filter((s) => s.kind === 'package');
    expect(pkgs.map((s) => s.name)).toEqual(['inputenc', 'amsmath', 'amssymb']);

    const macros = symbols.filter((s) => s.kind === 'macro_definition');
    expect(macros.map((s) => s.name)).toEqual(['\\R']);

    const figures = symbols.filter((s) => s.kind === 'figure');
    expect(figures.map((s) => s.name)).toEqual(['figures/model.png']);

    const fileInputs = symbols.filter((s) => s.kind === 'file_input');
    expect(fileInputs.map((s) => s.name)).toEqual(['sections/methods']);

    const bibs = symbols.filter((s) => s.kind === 'bibliography_resource');
    expect(bibs.map((s) => s.name)).toEqual(['references', 'local2020']);
  });

  it('aggregates symbols across a multi-file project', () => {
    const files = {
      'main.tex': `\\section{Intro}\\label{sec:intro} \\input{sub.tex}`,
      'sub.tex': `\\subsection{Details}\\label{sec:sub} See \\ref{sec:intro} and \\cite{brown2020}`,
    };
    const bibFiles = {
      'refs.bib': `@article{brown2020, title={Language Models}, year={2020}}`,
    };

    const projectSymbols = extractProjectSymbols(files, bibFiles);

    expect(projectSymbols.labels.has('sec:intro')).toBe(true);
    expect(projectSymbols.labels.has('sec:sub')).toBe(true);
    expect(projectSymbols.references.map((r) => r.name)).toContain('sec:intro');
    expect(projectSymbols.citations.map((c) => c.name)).toContain('brown2020');
    expect(projectSymbols.bibKeys.has('brown2020')).toBe(true);
  });
});

