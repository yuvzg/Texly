import type {
  ValidationInput,
  ValidationReport,
  ValidationIssue,
  ValidatorFn,
} from '../types/validators.js';

import { validateBraceBalance } from './v1-brace-balance.js';
import { validateEnvironmentMatching } from './v2-env-matching.js';
import { validateMathDelimiters } from './v3-math-delimiters.js';
import { validateDocumentSkeleton } from './v4-document-skeleton.js';
import { validatePackageCoherence } from './v5-package-coherence.js';
import { validateRemovedLabels } from './v6-removed-labels.js';
import { validateRemovedCitations } from './v7-removed-citations.js';
import { validateUnresolvedRefs } from './v8-unresolved-refs.js';
import { validateScopeBoundary } from './v9-scope-boundary.js';
import { validateMassDeletion } from './v10-mass-deletion.js';
import { validateDangerousPrimitives } from './v11-dangerous-primitives.js';
import { validateFormatOversize } from './v12-format-oversize.js';
import { validateEngineCoherence } from './v13-engine-coherence.js';

export const ALL_VALIDATORS: ValidatorFn[] = [
  validateBraceBalance, // V1
  validateEnvironmentMatching, // V2
  validateMathDelimiters, // V3
  validateDocumentSkeleton, // V4
  validatePackageCoherence, // V5
  validateRemovedLabels, // V6
  validateRemovedCitations, // V7
  validateUnresolvedRefs, // V8
  validateScopeBoundary, // V9
  validateMassDeletion, // V10
  validateDangerousPrimitives, // V11
  validateFormatOversize, // V12
  validateEngineCoherence, // V13
];

/**
 * Validates a proposed LaTeX modification against the original base content
 * by executing all safety validators V1–V13 deterministically.
 */
export function validateProposal(input: ValidationInput): ValidationReport {
  const issues: ValidationIssue[] = [];

  for (const validator of ALL_VALIDATORS) {
    try {
      const validatorIssues = validator(input);
      if (validatorIssues && validatorIssues.length > 0) {
        issues.push(...validatorIssues);
      }
    } catch (err) {
      issues.push({
        code: 'V12_FORMAT_OVERSIZE',
        severity: 'error',
        message: `Internal error running validation: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  let errorCount = 0;
  let warningCount = 0;
  let infoCount = 0;

  for (const issue of issues) {
    if (issue.severity === 'error') {
      errorCount++;
    } else if (issue.severity === 'warning') {
      warningCount++;
    } else {
      infoCount++;
    }
  }

  return {
    isValid: errorCount === 0,
    issues,
    errorCount,
    warningCount,
    infoCount,
  };
}

