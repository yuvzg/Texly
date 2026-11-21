import type { ValidationIssue, ValidatorFn } from '../types/validators.js';
import { parsePreamble } from '../preamble/preamble-parser.js';

/**
 * V5: Duplicate / conflicting packages: same package loaded twice (error); option clash with existing \usepackage (warning).
 */
export const validatePackageCoherence: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];
  const preamble = parsePreamble(input.proposedContent);

  for (const issue of preamble.issues) {
    if (issue.code === 'DUPLICATE_PACKAGE') {
      issues.push({
        code: 'V5_PACKAGE_COHERENCE',
        severity: 'error',
        message: issue.message,
        ...(issue.line !== undefined ? { line: issue.line } : {}),
      });
    } else if (issue.code === 'PACKAGE_OPTION_CLASH') {
      issues.push({
        code: 'V5_PACKAGE_COHERENCE',
        severity: 'warning',
        message: issue.message,
        ...(issue.line !== undefined ? { line: issue.line } : {}),
      });
    }
  }

  return issues;
};
