/**
 * Sanitizes and cleans LaTeX section titles according to UI/UX specifications:
 * - Strips comments (%...)
 * - Unwraps text formatting commands (\textbf, \textit, \emph, \underline, \texttt, etc.)
 * - Strips layout and spacing commands (\hfill, \vfill, \quad, \qquad, \noindent, \\, etc.)
 * - Strips font sizing macros (\large, \Large, \huge, \small, etc.)
 * - Normalizes math markers ($...$ or \(...\))
 * - Replaces non-breaking space (~) with regular space
 * - Collapses extra whitespace
 * - Leaves underlying document text completely intact
 */

export function sanitizeLatexTitle(raw: string): string {
  if (!raw) return '';

  let sanitized = raw;

  // 1. Remove comments (% to end of line)
  sanitized = sanitized.replace(/%.*$/gm, '');

  // 2. Unfold command wrappers like \textbf{Text} -> Text, \textit{Text} -> Text, \emph{Text} -> Text
  // Loop up to 4 times to handle deeply nested wrappers like \textbf{\emph{\underline{...}}}
  for (let i = 0; i < 4; i++) {
    sanitized = sanitized.replace(
      /\\(?:text(?:bf|it|sf|tt|rm|md|up|sl|sc)|emph|underline|math(?:bf|it|sf|tt|cal|bb|frak)|textsc)\{([^}]*)\}/g,
      '$1',
    );
  }

  // 3. Strip standalone formatting, layout, alignment, and spacing macros
  sanitized = sanitized.replace(
    /\\(?:hfill|vfill|hrule|quad|qquad|noindent|smallskip|medskip|bigskip|centering|raggedright|raggedleft|large|Large|LARGE|huge|Huge|small|footnotesize|tiny|normalsize|bfseries|itshape|scshape|mdseries|upshape|slshape)\b/g,
    '',
  );

  // 4. Strip linebreaks \\ and optional vertical adjustments like \\[0.5em]
  sanitized = sanitized.replace(/\\\\(?:\[[^\]]*\])?/g, ' ');

  // 5. Strip inline math delimiters $...$ or \( ... \) while retaining the inner math expression
  sanitized = sanitized.replace(/\$([^$]+)\$/g, '$1');
  sanitized = sanitized.replace(/\\\((.*?)\\\)/g, '$1');

  // 6. Replace non-breaking space (~) with regular space
  sanitized = sanitized.replace(/~/g, ' ');

  // 7. Remove any remaining unknown standalone backslash commands
  sanitized = sanitized.replace(/\\[a-zA-Z]+\b/g, '');

  // 8. Remove stray braces
  sanitized = sanitized.replace(/[{}]/g, '');

  // 9. Normalize whitespace and trim
  sanitized = sanitized.replace(/\s+/g, ' ').trim();

  return sanitized;
}

