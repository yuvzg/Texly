import { describe, it, expect } from 'vitest';
import { tokenizeLatex } from '../src/tokenizer/scanner.js';
import { parseOutline } from '../src/outline/outline-parser.js';
import { sanitizeLatexTitle } from '../src/sanitizers/title-sanitizer.js';
import { validateProposal } from '../src/validators/validator-runner.js';

describe('Performance & ReDoS Safety', () => {
  it('tokenizes 10,000 lines of LaTeX quickly without lag', () => {
    const lines: string[] = [];
    for (let i = 1; i <= 2000; i++) {
      lines.push(`\\section{Section ${i}}`);
      lines.push(`This is line ${i} with text, \\textbf{bold}, and math $x_{${i}} = ${i}$.`);
      lines.push(`% Comment on line ${i}`);
    }
    const content = lines.join('\n');

    const start = performance.now();
    const tokens = tokenizeLatex(content);
    const duration = performance.now() - start;

    expect(tokens.length).toBeGreaterThan(10000);
    expect(duration).toBeLessThan(2000);
  });

  it('parses outlines on deep document structure efficiently', () => {
    const sections: string[] = [];
    for (let i = 1; i <= 500; i++) {
      sections.push(`\\section{Chapter ${i}: Title with \\textbf{Bold} and $math$}`);
      sections.push(`\\subsection{Sub ${i}}`);
    }
    const content = sections.join('\n');

    const start = performance.now();
    const outline = parseOutline(content);
    const duration = performance.now() - start;

    expect(outline.length).toBe(1000);
    expect(duration).toBeLessThan(2000);
  });

  it('safely handles pathological regex patterns without ReDoS', () => {
    const evilTitle = '\\textbf{' + '{'.repeat(100) + 'A' + '}'.repeat(100) + '}';
    const start = performance.now();
    const sanitized = sanitizeLatexTitle(evilTitle);
    const duration = performance.now() - start;

    expect(sanitized).toBe('A');
    expect(duration).toBeLessThan(100);
  });

  it('runs all 13 validators on multi-page document in milliseconds', () => {
    const base =
      `\\documentclass{article}\n\\begin{document}\n` +
      `\\section{Sec}\\label{s1}\n\\cite{k1}\n\\ref{s1}\n`.repeat(50) +
      `\\end{document}`;
    const proposed = base.replace('Sec', 'Modified Sec');

    const start = performance.now();
    const report = validateProposal({
      baseContent: base,
      proposedContent: proposed,
    });
    const duration = performance.now() - start;

    expect(report.isValid).toBe(true);
    expect(duration).toBeLessThan(1000);
  });
});
