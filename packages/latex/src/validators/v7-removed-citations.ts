import type { ValidationIssue, ValidatorFn } from '../types/validators.js';
import { extractSymbols } from '../symbols/symbol-extractor.js';

const DELETION_INTENT_REGEX = /\b(delete|remove|strip|clean|drop|cut|omit|purge|discard|erase)\b/i;

/**
 * V7: Removed citation usage / .bib entries: \cite* keys present in base but absent in proposed.
 * Warning (error if user didn't request deletion — heuristic: prompt lacks delete/remove).
 */
export const validateRemovedCitations: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];

  const baseCitations = new Set(
    extractSymbols(input.baseContent)
      .filter((s) => s.kind === 'citation')
      .map((s) => s.name),
  );

  const propCitations = new Set(
    extractSymbols(input.proposedContent)
      .filter((s) => s.kind === 'citation')
      .map((s) => s.name),
  );

  const deletedCitations: string[] = [];
  for (const key of baseCitations) {
    if (!propCitations.has(key)) {
      deletedCitations.push(key);
    }
  }

  if (deletedCitations.length === 0) {
    return issues;
  }

  const hasDeleteIntent = input.promptIntent
    ? DELETION_INTENT_REGEX.test(input.promptIntent)
    : false;
  const severity = hasDeleteIntent ? 'warning' : 'error';

  for (const key of deletedCitations) {
    issues.push({
      code: 'V7_REMOVED_CITATIONS',
      severity,
      message: hasDeleteIntent
        ? `Citation key '${key}' was removed as requested.`
        : `Citation key '${key}' was removed from the document without explicit deletion request in prompt.`,
      details: { key, hasDeleteIntent },
    });
  }

  return issues;
};
