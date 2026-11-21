import type { ValidationIssue, ValidatorFn } from '../types/validators.js';

function countSkeletonElements(content: string) {
  const docClassMatches = content.match(/\\documentclass\*?(?:\[[^\]]*\])?\{[^}]+\}/g) || [];
  const beginDocMatches = content.match(/\\begin\{document\}/g) || [];
  const endDocMatches = content.match(/\\end\{document\}/g) || [];

  return {
    docClass: docClassMatches.length,
    beginDoc: beginDocMatches.length,
    endDoc: endDocMatches.length,
  };
}

/**
 * V4: Document skeleton unchanged: exactly one \documentclass, one \begin{document} / \end{document}
 * where base had them. Error if removed or duplicated.
 */
export const validateDocumentSkeleton: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];
  const baseCounts = countSkeletonElements(input.baseContent);
  const propCounts = countSkeletonElements(input.proposedContent);

  if (baseCounts.docClass === 1 && propCounts.docClass !== 1) {
    issues.push({
      code: 'V4_DOCUMENT_SKELETON',
      severity: 'error',
      message:
        propCounts.docClass === 0
          ? 'Required \\documentclass declaration was removed.'
          : `Multiple \\documentclass declarations found (${propCounts.docClass}).`,
    });
  }

  if (baseCounts.beginDoc === 1 && propCounts.beginDoc !== 1) {
    issues.push({
      code: 'V4_DOCUMENT_SKELETON',
      severity: 'error',
      message:
        propCounts.beginDoc === 0
          ? 'Required \\begin{document} declaration was removed.'
          : `Multiple \\begin{document} declarations found (${propCounts.beginDoc}).`,
    });
  }

  if (baseCounts.endDoc === 1 && propCounts.endDoc !== 1) {
    issues.push({
      code: 'V4_DOCUMENT_SKELETON',
      severity: 'error',
      message:
        propCounts.endDoc === 0
          ? 'Required \\end{document} declaration was removed.'
          : `Multiple \\end{document} declarations found (${propCounts.endDoc}).`,
    });
  }

  return issues;
};

