import { describe, it, expect } from 'vitest';
import { applyEdits, normalizeLineEndings } from '../src/edits/apply-edits.js';
import type { EditOp } from '../src/schemas/index.js';
import { LLMMassDeletionError, LLMValidationError } from '../src/errors/index.js';

describe('Deterministic Edit Operation Engine', () => {
  const baseDocument = `\\documentclass{article}
\\usepackage{amsmath}
\\begin{document}
\\section{Introduction}
This is the intro paragraph.
\\section{Background}
Background text here.
\\section{Conclusion}
Final thoughts.
\\end{document}`;

  it('preserves unmodified content byte-for-byte', () => {
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: 'This is the intro paragraph.',
        content: 'This is the updated introduction.',
      },
    ];

    const result = applyEdits(baseDocument, edits);
    expect(result.success).toBe(true);
    expect(result.proposedContent).toContain('This is the updated introduction.');
    expect(result.proposedContent).toContain('\\section{Introduction}');
    expect(result.proposedContent).toContain('\\section{Background}');
    expect(result.proposedContent).toContain('Final thoughts.');
  });

  it('handles insert_before without modifying the anchor itself', () => {
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'insert_before',
        anchor: '\\section{Introduction}',
        content: '\\begin{abstract}\nAbstract text.\n\\end{abstract}\n\n',
      },
    ];

    const result = applyEdits(baseDocument, edits);
    expect(result.success).toBe(true);
    expect(result.proposedContent).toContain(
      '\\begin{abstract}\nAbstract text.\n\\end{abstract}\n\n\\section{Introduction}',
    );
  });

  it('handles insert_after without modifying the anchor itself', () => {
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'insert_after',
        anchor: '\\section{Introduction}',
        content: '\n\\label{sec:intro}',
      },
    ];

    const result = applyEdits(baseDocument, edits);
    expect(result.success).toBe(true);
    expect(result.proposedContent).toContain('\\section{Introduction}\n\\label{sec:intro}');
  });

  it('handles delete operation with explicit confirmDeletion: true', () => {
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'delete',
        anchor: 'Background text here.\n',
        confirmDeletion: true,
      },
    ];

    const result = applyEdits(baseDocument, edits);
    expect(result.success).toBe(true);
    expect(result.proposedContent).not.toContain('Background text here.');
    expect(result.proposedContent).toContain('\\section{Background}');
  });

  it('handles multiple edits applied in descending offset order', () => {
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: 'This is the intro paragraph.',
        content: 'New intro.',
      },
      {
        id: 'e2',
        op: 'replace',
        anchor: 'Final thoughts.',
        content: 'New conclusion.',
      },
    ];

    const result = applyEdits(baseDocument, edits);
    expect(result.success).toBe(true);
    expect(result.proposedContent).toContain('New intro.');
    expect(result.proposedContent).toContain('New conclusion.');
    expect(result.appliedEdits.length).toBe(2);
  });

  it('fails with typed error on missing anchor', () => {
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: 'Nonexistent text that is nowhere to be found',
        content: 'Replacement',
      },
    ];

    const result = applyEdits(baseDocument, edits);
    expect(result.success).toBe(false);
    expect(result.errors?.length).toBe(1);
    expect(result.errors?.[0]?.code).toBe('ANCHOR_NOT_FOUND');
    expect(result.errors?.[0]?.editId).toBe('e1');
  });

  it('fails with typed error on ambiguous anchor without occurrence', () => {
    const docWithDuplicates = `Item\nItem\nItem`;
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: 'Item',
        content: 'Replaced',
      },
    ];

    const result = applyEdits(docWithDuplicates, edits);
    expect(result.success).toBe(false);
    expect(result.errors?.length).toBe(1);
    expect(result.errors?.[0]?.code).toBe('ANCHOR_AMBIGUOUS');
  });

  it('disambiguates repeated anchor when 1-based occurrence is specified', () => {
    const docWithDuplicates = `Item\nItem\nItem`;
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: 'Item',
        occurrence: 2,
        content: 'SecondItem',
      },
    ];

    const result = applyEdits(docWithDuplicates, edits);
    expect(result.success).toBe(true);
    expect(result.proposedContent).toBe(`Item\nSecondItem\nItem`);
  });

  it('fails if occurrence is out of bounds', () => {
    const docWithDuplicates = `Item\nItem`;
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: 'Item',
        occurrence: 5,
        content: 'FifthItem',
      },
    ];

    const result = applyEdits(docWithDuplicates, edits);
    expect(result.success).toBe(false);
    expect(result.errors?.[0]?.code).toBe('ANCHOR_NOT_FOUND');
  });

  it('rejects overlapping edits', () => {
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: '\\section{Introduction}\nThis is',
        content: 'A',
      },
      {
        id: 'e2',
        op: 'replace',
        anchor: 'This is the intro paragraph.',
        content: 'B',
      },
    ];

    const result = applyEdits(baseDocument, edits);
    expect(result.success).toBe(false);
    expect(result.errors?.some((e) => e.code === 'ANCHOR_OVERLAP')).toBe(true);
  });

  it('enforces scope containment boundaries', () => {
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: 'Final thoughts.',
        content: 'Tampered conclusion.',
      },
    ];

    // Restrict scope to lines 4-6 (Intro only)
    const result = applyEdits(baseDocument, edits, {
      scope: 'selection',
      scopeRange: { startLine: 4, endLine: 6 },
    });

    expect(result.success).toBe(false);
    expect(result.errors?.some((e) => e.code === 'ANCHOR_OUT_OF_SCOPE')).toBe(true);
  });

  it('rejects proposals exceeding MAX_ALLOWED_EDITS (40)', () => {
    const excessiveEdits: EditOp[] = Array.from({ length: 41 }, (_, i) => ({
      id: `e${i}`,
      op: 'insert_after',
      anchor: '\\section{Introduction}',
      content: `Extra ${i}`,
    }));

    expect(() => applyEdits(baseDocument, excessiveEdits)).toThrow(LLMValidationError);
  });

  it('prevents mass deletion (> 25% net removal)', () => {
    const lines = Array.from({ length: 50 }, (_, i) => `Line ${i + 1} of unique content.\n`);
    const largeDoc = 'Header\n' + lines.join('') + 'Footer\n';
    const toDelete = lines.slice(0, 30).join('');
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: toDelete,
        content: '',
      },
    ];

    expect(() => applyEdits(largeDoc, edits, { maxDeletionRatio: 0.25 })).toThrow(
      LLMMassDeletionError,
    );
  });

  it('normalizes CRLF to LF transparently', () => {
    const crlfDoc = '\\section{Title}\r\nBody text\r\n';
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: 'Body text',
        content: 'Updated body',
      },
    ];

    const result = applyEdits(crlfDoc, edits);
    expect(result.success).toBe(true);
    expect(result.proposedContent).toBe('\\section{Title}\nUpdated body\n');
  });

  it('correctly handles Unicode accents and symbols', () => {
    const unicodeDoc = `Schrödinger equation: $\\psi(x, t) = e^{i(kx - \\omega t)}$ — résumé & café.`;
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: 'résumé & café',
        content: 'CV & bistro',
      },
    ];

    const result = applyEdits(unicodeDoc, edits);
    expect(result.success).toBe(true);
    expect(result.proposedContent).toBe(
      `Schrödinger equation: $\\psi(x, t) = e^{i(kx - \\omega t)}$ — CV & bistro.`,
    );
  });

  it('handles empty document or empty edits list cleanly', () => {
    const emptyResult = applyEdits(baseDocument, []);
    expect(emptyResult.success).toBe(true);
    expect(emptyResult.proposedContent).toBe(normalizeLineEndings(baseDocument));
    expect(emptyResult.appliedEdits).toEqual([]);
    expect(emptyResult.diffStats).toEqual({ added: 0, removed: 0, hunks: 0 });
  });
});
