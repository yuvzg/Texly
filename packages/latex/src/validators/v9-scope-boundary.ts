import type { ValidationIssue, ValidatorFn } from '../types/validators.js';

/**
 * V9: Unrelated modification: edits outside declared scope.
 * Severity: ERROR.
 */
export const validateScopeBoundary: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];

  if (input.scope !== 'selection' || !input.selectionRange) {
    return issues;
  }

  const { startLine, endLine } = input.selectionRange;
  const baseLines = input.baseContent.split('\n');
  const propLines = input.proposedContent.split('\n');

  // 1. Check lines before startLine (1-based: index 0 to startLine - 2)
  const beforeBaseCount = Math.max(0, startLine - 1);
  for (let i = 0; i < beforeBaseCount; i++) {
    const baseLine = baseLines[i];
    const propLine = propLines[i];
    if (baseLine !== propLine) {
      issues.push({
        code: 'V9_SCOPE_BOUNDARY',
        severity: 'error',
        message: `Modification detected outside selection range before line ${startLine} (at line ${i + 1}).`,
        line: i + 1,
      });
      break;
    }
  }

  // 2. Check lines after endLine from bottom up
  const baseAfterCount = Math.max(0, baseLines.length - endLine);
  for (let i = 0; i < baseAfterCount; i++) {
    const baseIdx = baseLines.length - 1 - i;
    const propIdx = propLines.length - 1 - i;
    if (propIdx < 0 || baseLines[baseIdx] !== propLines[propIdx]) {
      issues.push({
        code: 'V9_SCOPE_BOUNDARY',
        severity: 'error',
        message: `Modification detected outside selection range after line ${endLine} (at base line ${baseIdx + 1}).`,
        line: baseIdx + 1,
      });
      break;
    }
  }

  return issues;
};

