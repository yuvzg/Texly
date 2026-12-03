import type { ValidationIssue, ValidatorFn } from '../types/validators.js';
import { tokenizeLatex } from '../tokenizer/scanner.js';

const VERBATIM_ENVS = new Set([
  'verbatim',
  'verbatim*',
  'Verbatim',
  'lstlisting',
  'minted',
  'comment',
]);

function checkEnvironmentMatching(content: string): {
  balanced: boolean;
  unclosed?: string | undefined;
  mismatched?: string | undefined;
} {
  const tokens = tokenizeLatex(content);
  const stack: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token) continue;

    if (token.type === 'command' && (token.value === '\\begin' || token.value === '\\end')) {
      const isBegin = token.value === '\\begin';

      let j = i + 1;
      while (j < tokens.length) {
        const t = tokens[j];
        if (t && t.type === 'whitespace') {
          j++;
        } else {
          break;
        }
      }

      const braceToken = tokens[j];
      if (braceToken && braceToken.type === 'open_brace') {
        let envName = '';
        let k = j + 1;
        while (k < tokens.length) {
          const envToken = tokens[k];
          if (!envToken || envToken.type === 'close_brace') break;
          envName += envToken.value;
          k++;
        }
        const trimmed = envName.trim();
        if (trimmed && !VERBATIM_ENVS.has(trimmed)) {
          if (isBegin) {
            stack.push(trimmed);
          } else {
            if (stack.length === 0) {
              return { balanced: false, mismatched: `\\end{${trimmed}} without matching \\begin` };
            }
            const expected = stack.pop();
            if (expected !== trimmed) {
              return {
                balanced: false,
                mismatched: `\\end{${trimmed}} does not match open \\begin{${expected ?? ''}}`,
              };
            }
          }
        }
      }
    }
  }

  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1];
    return { balanced: false, ...(unclosed !== undefined ? { unclosed } : {}) };
  }

  return { balanced: true };
}

/**
 * V2: Environment matching: every \begin{x} has \end{x} in correct nesting; verbatim-like envs skipped.
 * Error if introduced.
 */
export const validateEnvironmentMatching: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];
  const baseResult = checkEnvironmentMatching(input.baseContent);
  const propResult = checkEnvironmentMatching(input.proposedContent);

  if (baseResult.balanced && !propResult.balanced) {
    issues.push({
      code: 'V2_ENV_MATCHING',
      severity: 'error',
      message: propResult.mismatched
        ? `Mismatched LaTeX environment: ${propResult.mismatched}.`
        : `Unclosed LaTeX environment: \\begin{${propResult.unclosed ?? 'unknown'}} is missing \\end{${propResult.unclosed ?? 'unknown'}}.`,
    });
  }

  return issues;
};
