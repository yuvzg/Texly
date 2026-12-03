import { describe, it, expect } from 'vitest';
import {
  RegexOutlineParser,
  sanitizeLatexTitle,
  buildOutlineTree,
  getLatexOutline,
  type OutlineParser,
  type OutlineItem,
} from '../index';

describe('Document Outline & Title Cleaning', () => {
  describe('sanitizeLatexTitle', () => {
    it('removes \\hfill and layout spacing commands', () => {
      const raw = 'Chapter Title \\hfill (Draft)';
      const clean = sanitizeLatexTitle(raw);
      expect(clean).toBe('Chapter Title (Draft)');
    });

    it('unwraps text formatting macros (\\textbf, \\textit, \\emph, etc.)', () => {
      const raw = '\\textbf{Bold} and \\textit{\\emph{Italic Emph}} Title';
      const clean = sanitizeLatexTitle(raw);
      expect(clean).toBe('Bold and Italic Emph Title');
    });

    it('removes linebreaks, font sizes, and comments', () => {
      const raw = 'First Line \\\\ \\Large Second Line % this is a comment';
      const clean = sanitizeLatexTitle(raw);
      expect(clean).toBe('First Line Second Line');
    });

    it('strips inline math delimiters while preserving content', () => {
      const raw = 'The Theory of $E = mc^2$ and \\( \\alpha + \\beta \\)';
      const clean = sanitizeLatexTitle(raw);
      expect(clean).toContain('E = mc^2');
    });

    it('handles empty and whitespace strings gracefully', () => {
      expect(sanitizeLatexTitle('')).toBe('');
      expect(sanitizeLatexTitle('   ')).toBe('');
    });
  });

  describe('RegexOutlineParser', () => {
    const parser = new RegexOutlineParser();

    it('parses standard section commands', () => {
      const doc = `
\\part{Part One}
\\chapter{First Chapter}
\\section{Introduction}
Some body text
\\subsection{Background}
More text
\\subsubsection{Details}
`;
      const outline = parser.parse(doc);
      expect(outline.length).toBe(5);

      expect(outline[0]).toMatchObject({ command: 'part', title: 'Part One', level: 0, line: 2 });
      expect(outline[1]).toMatchObject({
        command: 'chapter',
        title: 'First Chapter',
        level: 0,
        line: 3,
      });
      expect(outline[2]).toMatchObject({
        command: 'section',
        title: 'Introduction',
        level: 1,
        line: 4,
      });
      expect(outline[3]).toMatchObject({
        command: 'subsection',
        title: 'Background',
        level: 2,
        line: 6,
      });
      expect(outline[4]).toMatchObject({
        command: 'subsubsection',
        title: 'Details',
        level: 3,
        line: 8,
      });
    });

    it('parses starred section variants', () => {
      const doc = `
\\section*{Acknowledgments}
\\subsection*{Funding}
`;
      const outline = parser.parse(doc);
      expect(outline.length).toBe(2);
      expect(outline[0]).toMatchObject({
        command: 'section',
        isStarred: true,
        title: 'Acknowledgments',
      });
      expect(outline[1]).toMatchObject({
        command: 'subsection',
        isStarred: true,
        title: 'Funding',
      });
    });

    it('ignores commented out sections', () => {
      const doc = `
% \\section{Old Section}
\\section{Active Section}
`;
      const outline = parser.parse(doc);
      expect(outline.length).toBe(1);
      expect(outline[0]?.title).toBe('Active Section');
    });

    it('handles empty titles with fallback', () => {
      const doc = '\\section{}';
      const outline = parser.parse(doc);
      expect(outline.length).toBe(1);
      expect(outline[0]?.title).toBe('Untitled section');
    });

    it('handles malformed / unclosed section commands without throwing', () => {
      const doc = `
\\section{Unclosed section
\\subsection{Next section}
`;
      expect(() => parser.parse(doc)).not.toThrow();
      const outline = parser.parse(doc);
      expect(outline.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('buildOutlineTree', () => {
    it('constructs a nested hierarchy tree based on section levels', () => {
      const parser = new RegexOutlineParser();
      const doc = `
\\section{Section 1}
\\subsection{Sub 1.1}
\\subsection{Sub 1.2}
\\subsubsection{SubSub 1.2.1}
\\section{Section 2}
`;
      const flat = parser.parse(doc);
      const tree = buildOutlineTree(flat);

      expect(tree.length).toBe(2); // Two root sections
      expect(tree[0]?.title).toBe('Section 1');
      expect(tree[0]?.children?.length).toBe(2); // Sub 1.1 and Sub 1.2
      expect(tree[0]?.children?.[1]?.children?.length).toBe(1); // SubSub 1.2.1
      expect(tree[1]?.title).toBe('Section 2');
    });
  });

  describe('Phase 10 Parser Pluggability Boundary', () => {
    it('accepts custom OutlineParser implementations adhering to the interface', () => {
      const mockCustomParser: OutlineParser = {
        name: 'MockASTParser',
        parse: (_content: string): OutlineItem[] => [
          {
            id: 'mock-1',
            title: 'AST Extracted Section',
            rawTitle: 'AST Extracted Section',
            level: 1,
            line: 10,
            command: 'section',
            isStarred: false,
          },
        ],
      };

      const result = getLatexOutline('dummy text', mockCustomParser);
      expect(result.length).toBe(1);
      expect(result[0]?.title).toBe('AST Extracted Section');
    });
  });
});
