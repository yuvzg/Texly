import type { ValidationIssue, ValidatorFn } from '../types/validators.js';

const DEFAULT_MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2 MiB (2,097,152 bytes)

// Unpaired surrogate pattern
const UNPAIRED_SURROGATE_REGEX =
  /(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])/;

/**
 * V12: Non-UTF-8 / NUL / oversize (> 2 MiB result).
 * Severity: ERROR.
 */
export const validateFormatOversize: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];
  const content = input.proposedContent;
  const maxBytes = input.maxSizeBytes ?? DEFAULT_MAX_SIZE_BYTES;

  // 1. Check for NUL byte
  if (content.includes('\0') || content.includes('\u0000')) {
    issues.push({
      code: 'V12_FORMAT_OVERSIZE',
      severity: 'error',
      message: 'Proposed content contains invalid NUL byte (\\0).',
    });
  }

  // 2. Check for unpaired UTF-16 surrogates (invalid UTF-8 encoding)
  if (UNPAIRED_SURROGATE_REGEX.test(content)) {
    issues.push({
      code: 'V12_FORMAT_OVERSIZE',
      severity: 'error',
      message: 'Proposed content contains invalid Unicode surrogate halves (non-UTF-8 character).',
    });
  }

  // 3. Check byte length
  const byteLength = new TextEncoder().encode(content).length;
  if (byteLength > maxBytes) {
    issues.push({
      code: 'V12_FORMAT_OVERSIZE',
      severity: 'error',
      message: `Proposed document exceeds maximum allowed size (${byteLength} bytes > ${maxBytes} bytes limit).`,
      details: { byteLength, maxBytes },
    });
  }

  return issues;
};

