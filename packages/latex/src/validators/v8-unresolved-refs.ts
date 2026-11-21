import type { ValidationIssue, ValidatorFn } from '../types/validators.js';
import { extractSymbols } from '../symbols/symbol-extractor.js';
import { parseBibtex } from '../bibliography/bib-parser.js';

/**
 * V8: New \cite/\ref to non-existent keys/labels.
 * Severity: WARNING.
 */
export const validateUnresolvedRefs: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];

  const baseSymbols = extractSymbols(input.baseContent);
  const propSymbols = extractSymbols(input.proposedContent);

  const baseRefs = new Set(
    baseSymbols.filter((s) => s.kind === 'reference').map((s) => s.name)
  );
  const baseCites = new Set(
    baseSymbols.filter((s) => s.kind === 'citation').map((s) => s.name)
  );

  const definedLabels = new Set(
    propSymbols.filter((s) => s.kind === 'label').map((s) => s.name)
  );
  const definedCitations = new Set(
    propSymbols.filter((s) => s.kind === 'bibliography_resource').map((s) => s.name)
  );

  if (input.projectFiles) {
    for (const [_, content] of Object.entries(input.projectFiles)) {
      const syms = extractSymbols(content);
      for (const s of syms) {
        if (s.kind === 'label') definedLabels.add(s.name);
        if (s.kind === 'bibliography_resource') definedCitations.add(s.name);
      }
    }
  }

  if (input.bibFiles) {
    for (const [_, bibContent] of Object.entries(input.bibFiles)) {
      const bibEntries = parseBibtex(bibContent);
      for (const entry of bibEntries) {
        definedCitations.add(entry.key);
      }
    }
  }

  for (const sym of propSymbols) {
    if (sym.kind === 'reference' && !baseRefs.has(sym.name)) {
      if (!definedLabels.has(sym.name)) {
        issues.push({
          code: 'V8_UNRESOLVED_REFS',
          severity: 'warning',
          message: `Reference to undefined label '\\ref{${sym.name}}'.`,
          line: sym.line,
          col: sym.column,
          details: { name: sym.name, kind: 'label' },
        });
      }
    }

    if (sym.kind === 'citation' && !baseCites.has(sym.name)) {
      if (definedCitations.size > 0 && !definedCitations.has(sym.name)) {
        issues.push({
          code: 'V8_UNRESOLVED_REFS',
          severity: 'warning',
          message: `Citation of undefined key '\\cite{${sym.name}}'.`,
          line: sym.line,
          col: sym.column,
          details: { name: sym.name, kind: 'citation' },
        });
      }
    }
  }

  return issues;
};
