/**
 * Regex-based LaTeX outline parser implementing the OutlineParser interface.
 * Safely parses sections, starred variants, and nested structures.
 */

import type { OutlineItem, OutlineParser, SectionCommand } from './types';
import { sanitizeLatexTitle } from './title-cleaner';

export const COMMAND_LEVELS: Record<SectionCommand, number> = {
  part: 0,
  chapter: 0,
  section: 1,
  subsection: 2,
  subsubsection: 3,
  paragraph: 4,
};

/**
 * Extracts balanced curly braces content starting at openBraceIndex.
 * Caps parsing depth and distance to prevent stalling on malformed input.
 */
export function extractBraceContent(str: string, openBraceIndex: number): string | null {
  let depth = 0;
  let start = -1;
  const maxSearchLength = Math.min(str.length, openBraceIndex + 2000);

  for (let i = openBraceIndex; i < maxSearchLength; i++) {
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

  // If unclosed brace was reached, return whatever text exists after opening brace
  if (depth > 0 && start !== -1) {
    return str.slice(start, maxSearchLength).trim();
  }

  return null;
}

export class RegexOutlineParser implements OutlineParser {
  readonly name = 'RegexOutlineParser';

  parse(content: string): OutlineItem[] {
    if (!content) return [];

    const items: OutlineItem[] = [];

    // Precompute line starts for fast O(log N) line number lookup without splitting entire document into 50k strings
    const lineStarts: number[] = [0];
    for (let i = 0; i < content.length; i++) {
      if (content.charCodeAt(i) === 10 /* '\n' */) {
        lineStarts.push(i + 1);
      }
    }

    const getLineAndCol = (index: number): { line: number; col: number } => {
      let low = 0;
      let high = lineStarts.length - 1;
      while (low <= high) {
        const mid = (low + high) >> 1;
        const start = lineStarts[mid]!;
        if (start <= index) {
          if (mid === lineStarts.length - 1 || lineStarts[mid + 1]! > index) {
            return { line: mid + 1, col: index - start + 1 };
          }
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }
      return { line: 1, col: index + 1 };
    };

    // Regex matching section commands with optional '*' and '{'
    // Matches when command is at line start or preceded by whitespace, not commented out with '%'
    const headingRegex =
      /^[ \t]*\\(part|chapter|section|subsection|subsubsection|paragraph)(\*)?\s*\{/gm;
    let match: RegExpExecArray | null;

    while ((match = headingRegex.exec(content)) !== null) {
      const matchIndex = match.index;

      // Verify that this line does not start with a comment before the command
      const lineStart = content.lastIndexOf('\n', matchIndex) + 1;
      const leadingLineText = content.slice(lineStart, matchIndex);
      if (leadingLineText.includes('%')) {
        continue;
      }

      const command = match[1] as SectionCommand;
      const isStarred = match[2] === '*';
      const braceIndex = content.indexOf('{', matchIndex + match[0].length - 1);

      if (braceIndex === -1) continue;

      // Extract title between balanced curly braces
      const rawTitle = extractBraceContent(content, braceIndex);
      if (rawTitle === null) continue;

      const { line, col } = getLineAndCol(matchIndex);
      const cleanTitle = sanitizeLatexTitle(rawTitle);

      items.push({
        id: `${command}-${line}-${items.length}`,
        title: cleanTitle || `Untitled ${command}${isStarred ? '*' : ''}`,
        rawTitle,
        level: COMMAND_LEVELS[command] ?? 1,
        line,
        column: col,
        command,
        isStarred,
      });
    }

    return items;
  }
}

export const defaultOutlineParser: OutlineParser = new RegexOutlineParser();
