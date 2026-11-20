/**
 * Utilities for parsing and sanitizing LaTeX document outlines.
 * Complies with UI_UX_SPECIFICATION.md Section 3.A.
 */

export interface OutlineItem {
  id: string;
  title: string;
  rawTitle: string;
  level: number;
  line: number;
  command: 'part' | 'chapter' | 'section' | 'subsection' | 'subsubsection' | 'paragraph';
}

const COMMAND_LEVELS: Record<OutlineItem['command'], number> = {
  part: 0,
  chapter: 0,
  section: 1,
  subsection: 2,
  subsubsection: 3,
  paragraph: 4,
};

/**
 * Sanitizes LaTeX section titles according to UI/UX specification:
 * - Extracts first brace-balanced text
 * - Strips common styling macros (\textbf, \textit, \emph, \underline, etc.)
 * - Strips spacing / layout commands (\hfill, \\, \quad, \qquad, \noindent)
 * - Replaces non-breaking space (~) with normal space
 * - Strips inline math markers ($...$ or \(...\))
 * - Strips LaTeX comments (%...)
 * - Normalizes and collapses whitespace
 */
export function sanitizeLatexTitle(raw: string): string {
  if (!raw) return '';

  let sanitized = raw;

  // 1. Remove comments (% to end of line)
  sanitized = sanitized.replace(/%.*$/gm, '');

  // 2. Unfold command wrappers like \textbf{Text} -> Text, \textit{Text} -> Text, \emph{Text} -> Text
  // Loop up to 3 times to handle nested wrappers like \textbf{\emph{...}}
  for (let i = 0; i < 3; i++) {
    sanitized = sanitized.replace(/\\(?:text(?:bf|it|sf|tt|rm|md|up|sl|sc)|emph|underline)\{([^}]*)\}/g, '$1');
  }

  // 3. Strip standalone formatting / spacing macros without args
  sanitized = sanitized.replace(/\\(?:hfill|vfill|quad|qquad|noindent|smallskip|medskip|bigskip|centering|large|Large|LARGE|huge|Huge|small|footnotesize|tiny|bfseries|itshape)\b/g, '');

  // 4. Strip linebreaks \\ and \\[0.5em]
  sanitized = sanitized.replace(/\\\\(?:\[[^\]]*\])?/g, ' ');

  // 5. Strip math delimiters $...$ or \( ... \) while retaining inner symbols if readable
  sanitized = sanitized.replace(/\$([^$]+)\$/g, '$1');
  sanitized = sanitized.replace(/\\\((.*?)\\\)/g, '$1');

  // 6. Replace ~ with normal space
  sanitized = sanitized.replace(/~/g, ' ');

  // 7. Remove remaining standalone backslash commands
  sanitized = sanitized.replace(/\\[a-zA-Z]+\b/g, '');

  // 8. Remove stray braces
  sanitized = sanitized.replace(/[{}]/g, '');

  // 9. Normalize whitespace
  sanitized = sanitized.replace(/\s+/g, ' ').trim();

  return sanitized;
}

/**
 * Extracts balanced curly braces content from a string starting at openBraceIndex.
 */
function extractBraceContent(str: string, openBraceIndex: number): string | null {
  let depth = 0;
  let start = -1;

  for (let i = openBraceIndex; i < str.length; i++) {
    const char = str[i];
    if (char === '{') {
      if (depth === 0) start = i + 1;
      depth++;
    } else if (char === '}') {
      depth--;
      if (depth === 0) {
        return str.slice(start, i);
      }
    }
  }

  return null;
}

/**
 * Parses LaTeX content line by line to extract document outline headings.
 */
export function parseLatexOutline(content: string): OutlineItem[] {
  if (!content) return [];

  const items: OutlineItem[] = [];
  const lines = content.split('\n');

  // Regex to detect heading command start
  // Matches \section{, \section*{, \subsection{, etc.
  const headingRegex = /\\(part|chapter|section|subsection|subsubsection|paragraph)\*?\s*\{/;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    if (line === undefined) continue;

    const lineNumber = lineIndex + 1;

    // Skip comment lines
    const trimmed = line.trim();
    if (trimmed.startsWith('%')) continue;

    const match = line.match(headingRegex);
    if (!match || match.index === undefined) continue;

    const command = match[1] as OutlineItem['command'];
    const braceIndex = line.indexOf('{', match.index);

    if (braceIndex === -1) continue;

    // Extract brace-balanced title
    let rawTitle = extractBraceContent(line, braceIndex);

    // If multi-line title, look ahead up to 5 lines
    if (rawTitle === null) {
      const combined = lines.slice(lineIndex, Math.min(lineIndex + 5, lines.length)).join('\n');
      const multiBraceIndex = combined.indexOf('{');
      rawTitle = extractBraceContent(combined, multiBraceIndex) || '';
    }

    const cleanTitle = sanitizeLatexTitle(rawTitle);

    items.push({
      id: `${command}-${lineNumber}-${items.length}`,
      title: cleanTitle || `Untitled ${command}`,
      rawTitle,
      level: COMMAND_LEVELS[command] ?? 1,
      line: lineNumber,
      command,
    });
  }

  return items;
}
