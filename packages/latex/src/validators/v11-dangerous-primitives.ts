import type { ValidationIssue, ValidatorFn } from '../types/validators.js';

const DANGEROUS_PATTERNS: Array<{ regex: RegExp; name: string }> = [
  { regex: /\\write18(?![a-zA-Z])/, name: '\\write18 (shell execution)' },
  { regex: /\\immediate\s*\\write(?![a-zA-Z])/, name: '\\immediate\\write' },
  { regex: /\\openin(?![a-zA-Z])/, name: '\\openin' },
  { regex: /\\openout(?![a-zA-Z])/, name: '\\openout' },
  { regex: /\\directlua(?![a-zA-Z])/, name: '\\directlua (Lua execution)' },
  { regex: /\\luadirect(?![a-zA-Z])/, name: '\\luadirect (Lua execution)' },
  { regex: /\\usepackage(?:\s*\[[^\]]*\])?\s*\{shellesc\}/, name: '\\usepackage{shellesc}' },
  { regex: /\\catcode(?![a-zA-Z])/, name: '\\catcode (syntax alteration)' },
  { regex: /\\special\s*\{/, name: '\\special (driver escape)' },
  {
    regex: /\\(?:input|include|verbatiminput|lstinputlisting)\s*\{(?:\/|\\|\.\.(?:\/|\\))/,
    name: '\\input or \\include with absolute or parent directory path',
  },
];

/**
 * V11: Dangerous primitives introduced: \write18, \immediate\write, \input|\include of absolute/parent paths,
 * \openin/\openout, \directlua, \usepackage{shellesc}, \catcode — when not already in base.
 * Severity: ERROR.
 */
export const validateDangerousPrimitives: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];

  for (const { regex, name } of DANGEROUS_PATTERNS) {
    const inProposed = regex.test(input.proposedContent);
    const inBase = regex.test(input.baseContent);

    if (inProposed && !inBase) {
      issues.push({
        code: 'V11_DANGEROUS_PRIMITIVES',
        severity: 'error',
        message: `Potentially dangerous LaTeX primitive or path introduced: ${name}.`,
        details: { primitive: name },
      });
    }
  }

  return issues;
};
