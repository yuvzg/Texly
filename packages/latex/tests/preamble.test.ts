import { describe, it, expect } from 'vitest';
import { parsePreamble } from '../src/preamble/preamble-parser.js';

describe('LaTeX Preamble Parser', () => {
  it('extracts documentclass, packages, macros, and metadata', () => {
    const latex = `
\\documentclass[12pt, letterpaper]{report}
\\usepackage[utf8]{inputenc}
\\usepackage[margin=1in]{geometry}
\\usepackage{amsmath}
\\title{Deep Learning Survey}
\\author{Jane Doe}
\\date{\\today}
\\newcommand{\\vect}[1]{\\mathbf{#1}}
\\begin{document}
Body
\\end{document}
`;
    const res = parsePreamble(latex);

    expect(res.documentClass).toEqual({
      name: 'report',
      options: ['12pt', 'letterpaper'],
      line: 2,
    });

    expect(res.packages.map((p) => p.name)).toEqual(['inputenc', 'geometry', 'amsmath']);
    expect(res.metadata.title).toBe('Deep Learning Survey');
    expect(res.metadata.author).toBe('Jane Doe');
    expect(res.macros[0]?.name).toBe('\\vect');
    expect(res.issues.length).toBe(0);
  });

  it('detects duplicate packages as errors', () => {
    const latex = `
\\documentclass{article}
\\usepackage{graphicx}
\\usepackage{graphicx}
\\begin{document}
\\end{document}
`;
    const res = parsePreamble(latex);
    const dupIssue = res.issues.find((i) => i.code === 'DUPLICATE_PACKAGE');
    expect(dupIssue).toBeDefined();
    expect(dupIssue?.severity).toBe('error');
    expect(dupIssue?.package).toBe('graphicx');
  });

  it('detects package option clashes as warnings', () => {
    const latex = `
\\documentclass{article}
\\usepackage[dvips]{color}
\\usepackage[pdftex]{color}
\\begin{document}
\\end{document}
`;
    const res = parsePreamble(latex);
    const clashIssue = res.issues.find((i) => i.code === 'PACKAGE_OPTION_CLASH');
    expect(clashIssue).toBeDefined();
    expect(clashIssue?.severity).toBe('warning');
    expect(clashIssue?.package).toBe('color');
  });
});

