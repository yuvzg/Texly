import { describe, it, expect } from 'vitest';
import {
  extractNearbyContext,
  buildAnchorDiagnostic,
  buildAnchorRepairRequest,
  MAX_REPAIR_ATTEMPTS,
} from '../src/edits/anchor-repair.js';
import { LLMAnchorError } from '../src/errors/index.js';

describe('Anchor Repair Utilities', () => {
  const document = `\\documentclass{article}
\\begin{document}
\\section{Introduction}
First line of intro.
Second line of intro.
\\section{Methodology}
First line of methods.
Second line of methods.
\\end{document}`;

  it('extracts nearby line context around anchor matches or prefix matches', () => {
    const res = extractNearbyContext(document, '\\section{Methodology}', 2);
    expect(res.line).toBe(6);
    expect(res.context).toContain('6: \\section{Methodology}');
    expect(res.context).toContain('Second line of intro.');
  });

  it('builds anchor failure diagnostics with line and context', () => {
    const error = new LLMAnchorError('Anchor not found', {
      code: 'ANCHOR_NOT_FOUND',
      editId: 'e2',
      anchor: '\\section{Methdology}', // Typo
    });

    const diag = buildAnchorDiagnostic(document, error, 'replace');
    expect(diag.editId).toBe('e2');
    expect(diag.errorReason).toBe('ANCHOR_NOT_FOUND');
    expect(diag.anchor).toBe('\\section{Methdology}');
    expect(diag.approximateLine).toBeDefined();
    expect(diag.nearbyContext).toBeDefined();
  });

  it('builds a structured repair prompt request for the model', () => {
    const diag = {
      editId: 'e1',
      op: 'insert_before' as const,
      anchor: '\\section{Introdution}',
      errorReason: 'ANCHOR_NOT_FOUND' as const,
      approximateLine: 3,
      nearbyContext: '3: \\section{Introduction}',
    };

    const repairReq = buildAnchorRepairRequest('Add abstract before intro', [diag], 1);
    expect(repairReq.attempt).toBe(1);
    expect(repairReq.systemPrompt).toContain(
      'Fix the anchors so they match the document text exactly',
    );
    expect(repairReq.userPrompt).toContain("Edit 'e1' (insert_before): ANCHOR_NOT_FOUND");
    expect(repairReq.userPrompt).toContain('Add abstract before intro');
  });

  it('enforces maximum 1 repair attempt policy constant', () => {
    expect(MAX_REPAIR_ATTEMPTS).toBe(1);
  });
});
