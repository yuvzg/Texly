import type { ValidationIssue, ValidatorFn } from '../types/validators.js';
import { tokenizeLatex } from '../tokenizer/scanner.js';

function checkBraceBalance(content: string): boolean {
  const tokens = tokenizeLatex(content);
  let depth = 0;
  for (const token of tokens) {
    if (token.type === 'open_brace') {
      depth++;
    } else if (token.type === 'close_brace') {
      depth--;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

/**
 * V1: Brace balance ({}) ignoring \{ \}, comments, and verbatim.
 * Error if introduced (base was balanced, but proposed is unbalanced).
 */
export const validateBraceBalance: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];
  const baseBalanced = checkBraceBalance(input.baseContent);
  const proposedBalanced = checkBraceBalance(input.proposedContent);

  if (baseBalanced && !proposedBalanced) {
    issues.push({
      code: 'V1_BRACE_BALANCE',
      severity: 'error',
      message: 'Unbalanced curly braces {} introduced in proposed LaTeX code.',
    });
  }

  return issues;
};

