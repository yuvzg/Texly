import { describe, it, expect } from 'vitest';
import { sanitizeLatexTitle, parseLatexOutline } from '@/lib/latex-outline';

describe('LaTeX Outline Parser & Sanitizer', () => {
  describe('sanitizeLatexTitle', () => {
    it('returns empty string for empty input', () => {
      expect(sanitizeLatexTitle('')).toBe('');
    });

    it('removes LaTeX comments', () => {
      expect(sanitizeLatexTitle('Introduction % this is a comment')).toBe('Introduction');
    });

    it('strips font formatting macros (textbf, textit, emph, underline)', () => {
      expect(sanitizeLatexTitle('\\textbf{Deep Learning} in \\textit{Physics}')).toBe(
        'Deep Learning in Physics',
      );
      expect(sanitizeLatexTitle('\\emph{Quantum} \\underline{Computing}')).toBe(
        'Quantum Computing',
      );
    });

    it('strips spacing macros and linebreaks (hfill, vfill, quad, \\\\)', () => {
      expect(sanitizeLatexTitle('Results \\hfill [Updated] \\\\ Part 2')).toBe(
        'Results [Updated] Part 2',
      );
      expect(sanitizeLatexTitle('Analysis \\quad and \\qquad Discussion')).toBe(
        'Analysis and Discussion',
      );
    });

    it('normalizes tildes to spaces and cleans math markers', () => {
      expect(sanitizeLatexTitle('Theorem~1: Convergence of $O(n)$')).toBe(
        'Theorem 1: Convergence of O(n)',
      );
    });

    it('strips stray braces and normalizes multiple spaces', () => {
      expect(sanitizeLatexTitle('{Methodology}   and   {Validation}')).toBe(
        'Methodology and Validation',
      );
    });
  });

  describe('parseLatexOutline', () => {
    it('returns empty array for empty document', () => {
      expect(parseLatexOutline('')).toEqual([]);
    });

    it('parses hierarchy levels correctly', () => {
      const latex = `
\\documentclass{article}
\\begin{document}
\\part{Part One: Fundamentals}
\\chapter{Foundations}
\\section{Introduction}
Some text here.
\\subsection{Motivation and Goals}
More text here.
\\subsubsection{Prior Art}
Even more text.
\\paragraph{A small detail}
Details.
\\end{document}
`;

      const outline = parseLatexOutline(latex);
      expect(outline).toHaveLength(6);

      expect(outline[0]).toMatchObject({
        title: 'Part One: Fundamentals',
        command: 'part',
        level: 0,
        line: 4,
      });

      expect(outline[1]).toMatchObject({
        title: 'Foundations',
        command: 'chapter',
        level: 0,
        line: 5,
      });

      expect(outline[2]).toMatchObject({
        title: 'Introduction',
        command: 'section',
        level: 1,
        line: 6,
      });

      expect(outline[3]).toMatchObject({
        title: 'Motivation and Goals',
        command: 'subsection',
        level: 2,
        line: 8,
      });

      expect(outline[4]).toMatchObject({
        title: 'Prior Art',
        command: 'subsubsection',
        level: 3,
        line: 10,
      });

      expect(outline[5]).toMatchObject({
        title: 'A small detail',
        command: 'paragraph',
        level: 4,
        line: 12,
      });
    });

    it('handles starred sections without showing raw TeX', () => {
      const latex = `
\\section*{Acknowledgements}
\\subsection*{Funding}
`;
      const outline = parseLatexOutline(latex);
      expect(outline).toHaveLength(2);
      expect(outline[0]?.title).toBe('Acknowledgements');
      expect(outline[1]?.title).toBe('Funding');
    });

    it('ignores commented-out headings', () => {
      const latex = `
% \\section{Old Draft}
\\section{Current Work}
`;
      const outline = parseLatexOutline(latex);
      expect(outline).toHaveLength(1);
      expect(outline[0]?.title).toBe('Current Work');
    });

    it('sanitizes formatted titles within headings', () => {
      const latex = `\\section{\\textbf{Experimental} \\emph{Results} \\hfill [Draft]}`;
      const outline = parseLatexOutline(latex);
      expect(outline).toHaveLength(1);
      expect(outline[0]?.title).toBe('Experimental Results [Draft]');
    });
  });
});
