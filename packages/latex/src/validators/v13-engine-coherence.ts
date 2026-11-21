import type { ValidationIssue, ValidatorFn } from '../types/validators.js';
import { parsePreamble } from '../preamble/preamble-parser.js';

/**
 * V13: Encoding/engine coherence: introduces fontspec/unicode-math under pdfLaTeX,
 * or inputenc under XeLaTeX/LuaLaTeX.
 * Severity: WARNING.
 */
export const validateEngineCoherence: ValidatorFn = (input) => {
  const issues: ValidationIssue[] = [];
  const engine = input.engine ?? 'pdflatex';

  const basePreamble = parsePreamble(input.baseContent);
  const propPreamble = parsePreamble(input.proposedContent);

  const basePkgs = new Set(basePreamble.packages.map((p) => p.name));
  const propPkgs = new Set(propPreamble.packages.map((p) => p.name));

  if (engine === 'pdflatex') {
    if (propPkgs.has('fontspec') && !basePkgs.has('fontspec')) {
      issues.push({
        code: 'V13_ENGINE_COHERENCE',
        severity: 'warning',
        message:
          "Package 'fontspec' is not compatible with pdfLaTeX engine; XeLaTeX or LuaLaTeX is recommended.",
        details: { engine, package: 'fontspec' },
      });
    }
    if (propPkgs.has('unicode-math') && !basePkgs.has('unicode-math')) {
      issues.push({
        code: 'V13_ENGINE_COHERENCE',
        severity: 'warning',
        message:
          "Package 'unicode-math' is not compatible with pdfLaTeX engine; XeLaTeX or LuaLaTeX is recommended.",
        details: { engine, package: 'unicode-math' },
      });
    }
  } else if (engine === 'xelatex' || engine === 'lualatex') {
    if (propPkgs.has('inputenc') && !basePkgs.has('inputenc')) {
      issues.push({
        code: 'V13_ENGINE_COHERENCE',
        severity: 'warning',
        message: `Package 'inputenc' is redundant and often problematic with Unicode engine '${engine}'.`,
        details: { engine, package: 'inputenc' },
      });
    }
  }

  return issues;
};

