import type { ValidationIssue, ValidatorFn } from '../types/validators.js';

/**
 * V10: Mass deletion: removed chars > 25% of base (whole-file scope) or any major delete op.
 * Severity: WARNING.
 */
export const validateMassDeletion: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];

  const baseLen = input.baseContent.length;
  const propLen = input.proposedContent.length;

  if (baseLen > 100 && propLen < baseLen) {
    const deletedChars = baseLen - propLen;
    const ratio = deletedChars / baseLen;

    if (ratio > 0.25) {
      const percent = Math.round(ratio * 100);
      issues.push({
        code: 'V10_MASS_DELETION',
        severity: 'warning',
        message: `Mass deletion detected: proposed content is ${percent}% smaller than original (${deletedChars} characters removed).`,
        details: { deletedChars, ratio, percent },
      });
    }
  }

  return issues;
};

