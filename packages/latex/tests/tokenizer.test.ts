import { describe, it, expect } from 'vitest';
import { tokenizeLatex } from '../src/tokenizer/scanner.js';

describe('LaTeX Tokenizer / Scanner', () => {
  it('tokenizes commands and arguments', () => {
    const tokens = tokenizeLatex('\\section{Introduction}');
    const types = tokens.map((t) => t.type);
    expect(types).toEqual(['command', 'open_brace', 'text', 'close_brace']);
    expect(tokens[0]?.value).toBe('\\section');
    expect(tokens[2]?.value).toBe('Introduction');
  });

  it('handles starred commands', () => {
    const tokens = tokenizeLatex('\\section*{Abstract}');
    expect(tokens[0]?.value).toBe('\\section*');
    expect(tokens[0]?.type).toBe('command');
  });

  it('handles escaped characters without treating them as syntax', () => {
    const tokens = tokenizeLatex('100\\% and \\{curly\\} and \\$5');
    const escaped = tokens.filter((t) => t.type === 'escaped_char');
    expect(escaped.map((t) => t.value)).toEqual(['\\%', '\\{', '\\}', '\\$']);
  });

  it('handles comments properly', () => {
    const tokens = tokenizeLatex('Text % this is a comment\nNext line');
    const comments = tokens.filter((t) => t.type === 'comment');
    expect(comments.length).toBe(1);
    expect(comments[0]?.value).toBe('% this is a comment');
  });

  it('handles inline and display math delimiters', () => {
    const tokens = tokenizeLatex('$x + y$ and $$E = mc^2$$ and \\[ a^2 \\] and \\( b \\)');
    const mathTokens = tokens.filter(
      (t) => t.type === 'math_inline_delimiter' || t.type === 'math_display_delimiter',
    );
    expect(mathTokens.map((t) => t.value)).toEqual([
      '$',
      '$',
      '$$',
      '$$',
      '\\[',
      '\\]',
      '\\(',
      '\\)',
    ]);
  });

  it('preserves verbatim content raw without parsing commands or braces inside', () => {
    const latex = `
\\begin{verbatim}
\\section{This is not a real section}
\\textbf{nor bold} % not a comment { [ ] }
\\end{verbatim}
`;
    const tokens = tokenizeLatex(latex);
    const verbatim = tokens.find((t) => t.type === 'verbatim');
    expect(verbatim).toBeDefined();
    expect(verbatim?.value).toContain('\\section{This is not a real section}');
    expect(verbatim?.value).toContain('% not a comment');
  });

  it('accurately tracks line and column numbers', () => {
    const tokens = tokenizeLatex('Line 1\n\\alpha');
    const alphaToken = tokens.find((t) => t.value === '\\alpha');
    expect(alphaToken?.line).toBe(2);
    expect(alphaToken?.column).toBe(1);
  });
});
