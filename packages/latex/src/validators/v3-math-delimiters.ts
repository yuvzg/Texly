import type { ValidationIssue, ValidatorFn } from '../types/validators.js';
import { tokenizeLatex } from '../tokenizer/scanner.js';

function checkMathDelimiters(content: string): boolean {
  const tokens = tokenizeLatex(content);
  let inlineDollarCount = 0;
  let displayDollarCount = 0;
  let bracketDepth = 0;
  let parenDepth = 0;

  for (const token of tokens) {
    if (token.type === 'math_inline_delimiter') {
      if (token.value === '$') {
        inlineDollarCount++;
      } else if (token.value === '\\(') {
        parenDepth++;
      } else if (token.value === '\\)') {
        parenDepth--;
        if (parenDepth < 0) return false;
      }
    } else if (token.type === 'math_display_delimiter') {
      if (token.value === '$$') {
        displayDollarCount++;
      } else if (token.value === '\\[') {
        bracketDepth++;
      } else if (token.value === '\\]') {
        bracketDepth--;
        if (bracketDepth < 0) return false;
      }
    }
  }

  return (
    inlineDollarCount % 2 === 0 &&
    displayDollarCount % 2 === 0 &&
    bracketDepth === 0 &&
    parenDepth === 0
  );
}

/**
 * V3: Math delimiters $…$, $$…$$, \[ \], \( \) balanced.
 * Error if introduced.
 */
export const validateMathDelimiters: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];
  const baseBalanced = checkMathDelimiters(input.baseContent);
  const propBalanced = checkMathDelimiters(input.proposedContent);

  if (baseBalanced && !propBalanced) {
    issues.push({
      code: 'V3_MATH_DELIMITERS',
      severity: 'error',
      message:
        'Unbalanced math delimiters ($...$, $$...$$, \\[...\\], or \\(...\\)) in proposed code.',
    });
  }

  return issues;
};
