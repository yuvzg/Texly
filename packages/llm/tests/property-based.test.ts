import { describe, it, expect } from 'vitest';
import { applyEdits } from '../src/edits/apply-edits.js';
import type { EditOp } from '../src/schemas/index.js';

describe('Property-Based & Invariant Tests for applyEdits', () => {
  it('Invariant 1: Determinism — applying identical edits to identical base yields identical result', () => {
    const base = `\\documentclass{article}
\\begin{document}
Section A content.
Section B content.
Section C content.
\\end{document}`;

    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: 'Section A content.',
        content: 'Modified Section A.',
      },
      {
        id: 'e2',
        op: 'insert_after',
        anchor: 'Section C content.',
        content: '\nSection D content.',
      },
    ];

    const run1 = applyEdits(base, edits);
    const run2 = applyEdits(base, edits);

    expect(run1.proposedContent).toBe(run2.proposedContent);
    expect(run1.appliedEdits).toEqual(run2.appliedEdits);
    expect(run1.diffStats).toEqual(run2.diffStats);
  });

  it('Invariant 2: Unrelated content preservation — text outside edit anchors is strictly untouched', () => {
    // Generate a document with 50 distinct paragraphs
    const paragraphs = Array.from(
      { length: 50 },
      (_, i) => `Paragraph ${i + 1}: Content for section ${i + 1}.`,
    );
    const doc = paragraphs.join('\n\n');

    // Edit only paragraphs 10, 25, 40
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: paragraphs[9]!,
        content: 'Updated Paragraph 10 content.',
      },
      {
        id: 'e2',
        op: 'replace',
        anchor: paragraphs[24]!,
        content: 'Updated Paragraph 25 content.',
      },
      {
        id: 'e3',
        op: 'replace',
        anchor: paragraphs[39]!,
        content: 'Updated Paragraph 40 content.',
      },
    ];

    const result = applyEdits(doc, edits);
    expect(result.success).toBe(true);

    // Verify all other 47 paragraphs remain strictly unchanged in the result
    for (let i = 0; i < 50; i++) {
      if (i !== 9 && i !== 24 && i !== 39) {
        expect(result.proposedContent).toContain(paragraphs[i]!);
      }
    }
  });

  it('Invariant 3: Overlapping edit rejection — any partial or complete range collision is rejected', () => {
    const doc = '1234567890ABCDEFGHIJ';

    // Randomized test cases of overlapping slices
    for (let i = 0; i < 20; i++) {
      const startA = Math.floor(Math.random() * 8);
      const lenA = Math.floor(Math.random() * 6) + 3;
      const sliceA = doc.slice(startA, startA + lenA);

      // Create sliceB that overlaps with sliceA
      const startB = startA + Math.floor(lenA / 2);
      const lenB = 5;
      const sliceB = doc.slice(startB, startB + lenB);

      if (sliceA && sliceB && sliceA !== sliceB) {
        const edits: EditOp[] = [
          { id: 'e1', op: 'replace', anchor: sliceA, content: 'X' },
          { id: 'e2', op: 'replace', anchor: sliceB, content: 'Y' },
        ];

        const result = applyEdits(doc, edits);
        expect(result.success).toBe(false);
        expect(result.errors?.some((e) => e.code === 'ANCHOR_OVERLAP')).toBe(true);
      }
    }
  });

  it('Invariant 4: Line ending normalization does not corrupt document structure or math', () => {
    const crlfDoc =
      '\\documentclass{article}\r\n\\begin{document}\r\n$E = mc^2$\r\n\\end{document}\r\n';
    const edits: EditOp[] = [
      {
        id: 'e1',
        op: 'replace',
        anchor: '$E = mc^2$',
        content: '$E^2 = (mc^2)^2 + (pc)^2$',
      },
    ];

    const result = applyEdits(crlfDoc, edits);
    expect(result.success).toBe(true);
    expect(result.proposedContent).not.toContain('\r');
    expect(result.proposedContent).toContain('$E^2 = (mc^2)^2 + (pc)^2$');
  });
});
