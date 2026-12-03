import type { ValidationIssue, ValidatorFn } from '../types/validators.js';
import { extractSymbols } from '../symbols/symbol-extractor.js';

/**
 * V6: Removed labels still referenced (project-wide).
 * Error if a label defined in base is removed in proposed, but still referenced anywhere.
 */
export const validateRemovedLabels: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];

  const baseSymbols = extractSymbols(input.baseContent);
  const propSymbols = extractSymbols(input.proposedContent);

  const baseLabels = new Set(baseSymbols.filter((s) => s.kind === 'label').map((s) => s.name));
  const propLabels = new Set(propSymbols.filter((s) => s.kind === 'label').map((s) => s.name));

  const deletedLabels: string[] = [];
  for (const label of baseLabels) {
    if (!propLabels.has(label)) {
      deletedLabels.push(label);
    }
  }

  if (deletedLabels.length === 0) {
    return issues;
  }

  const referencedLabels = new Set(
    propSymbols.filter((s) => s.kind === 'reference').map((s) => s.name),
  );

  if (input.projectFiles) {
    for (const [_, content] of Object.entries(input.projectFiles)) {
      const projSyms = extractSymbols(content);
      for (const s of projSyms) {
        if (s.kind === 'reference') {
          referencedLabels.add(s.name);
        }
      }
    }
  }

  for (const label of deletedLabels) {
    if (referencedLabels.has(label)) {
      issues.push({
        code: 'V6_REMOVED_LABELS',
        severity: 'error',
        message: `Label '${label}' was removed, but is still referenced in the document or project.`,
        details: { label },
      });
    }
  }

  return issues;
};
