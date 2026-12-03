import { describe, it, expect } from 'vitest';
import { sanitizeLatexTitle } from '../src/sanitizers/title-sanitizer.js';

describe('LaTeX Title Sanitizer', () => {
  it('strips formatting commands preserving text content', () => {
    expect(sanitizeLatexTitle('\\textbf{Deep Learning} for \\textit{NLP}')).toBe(
      'Deep Learning for NLP',
    );
    expect(sanitizeLatexTitle('\\emph{\\underline{Important}} Title')).toBe('Important Title');
  });

  it('strips citations, footnotes, and labels', () => {
    expect(
      sanitizeLatexTitle(
        'Overview of Transformers\\footnote{See Vaswani}\\cite{vaswani2017}\\label{sec:intro}',
      ),
    ).toBe('Overview of Transformers');
  });

  it('replaces common LaTeX macros', () => {
    expect(sanitizeLatexTitle('Introduction to \\LaTeX\\ and \\TeX\\dots')).toBe(
      'Introduction to LaTeX and TeX...',
    );
  });

  it('handles accents correctly', () => {
    expect(sanitizeLatexTitle('Schr\\"odinger and Poincar\\\'e')).toBe('Schrödinger and Poincaré');
    expect(sanitizeLatexTitle('\\c{c}a va?')).toBe('ça va?');
  });

  it('strips inline math delimiters and converts math operators', () => {
    expect(sanitizeLatexTitle('Analysis of $O(n \\log n)$ Algorithms')).toBe(
      'Analysis of O(n log n) Algorithms',
    );
  });

  it('normalizes whitespace and removes comments', () => {
    expect(sanitizeLatexTitle('First  Line % with comment\n  Second   Line')).toBe(
      'First Line Second Line',
    );
  });
});
