import type { OutlineItem, SectionCommand } from '../types/outline.js';
import { sanitizeLatexTitle } from '../sanitizers/title-sanitizer.js';

const SECTION_LEVELS: Record<SectionCommand, number> = {
  part: 0,
  chapter: 1,
  section: 2,
  subsection: 3,
  subsubsection: 4,
  paragraph: 5,
  subparagraph: 6,
};

function extractBracedArgument(
  input: string,
  startIndex: number,
): { content: string; endIndex: number } | null {
  let idx = startIndex;
  while (idx < input.length && /\s/.test(input.charAt(idx))) {
    idx++;
  }

  if (idx >= input.length || input.charAt(idx) !== '{') {
    return null;
  }

  idx++; // skip open brace
  let depth = 1;
  let content = '';

  while (idx < input.length && depth > 0) {
    const char = input.charAt(idx);

    if (char === '\\' && idx + 1 < input.length) {
      content += char + input.charAt(idx + 1);
      idx += 2;
      continue;
    }

    if (char === '{') {
      depth++;
      content += char;
    } else if (char === '}') {
      depth--;
      if (depth > 0) {
        content += char;
      }
    } else {
      content += char;
    }
    idx++;
  }

  if (depth !== 0) {
    return null;
  }

  return { content, endIndex: idx };
}

function extractOptionalArgument(
  input: string,
  startIndex: number,
): { content: string; endIndex: number } | null {
  let idx = startIndex;
  while (idx < input.length && /\s/.test(input.charAt(idx))) {
    idx++;
  }

  if (idx >= input.length || input.charAt(idx) !== '[') {
    return null;
  }

  idx++;
  let content = '';
  while (idx < input.length && input.charAt(idx) !== ']') {
    content += input.charAt(idx);
    idx++;
  }

  if (idx >= input.length || input.charAt(idx) !== ']') {
    return null;
  }

  return { content, endIndex: idx + 1 };
}

export function parseOutline(content: string): OutlineItem[] {
  if (!content) return [];

  const items: OutlineItem[] = [];
  const lines = content.split('\n');

  const lineOffsets: number[] = [0];
  for (let i = 0; i < lines.length - 1; i++) {
    const prev = lineOffsets[i] ?? 0;
    const lineStr = lines[i] ?? '';
    lineOffsets.push(prev + lineStr.length + 1);
  }

  function getLineCol(offset: number): { line: number; col: number } {
    let low = 0;
    let high = lineOffsets.length - 1;
    let lineIdx = 0;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const val = lineOffsets[mid] ?? 0;
      if (val <= offset) {
        lineIdx = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    const line = lineIdx + 1;
    const baseOffset = lineOffsets[lineIdx] ?? 0;
    const col = offset - baseOffset + 1;
    return { line, col };
  }

  const regex = /\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)(\*?)/g;
  let match: RegExpExecArray | null;

  let counter = 0;
  while ((match = regex.exec(content)) !== null) {
    const cmdOffset = match.index;
    const lastNewline = content.lastIndexOf('\n', cmdOffset);
    const linePrefix = content.slice(lastNewline + 1, cmdOffset);

    let inComment = false;
    for (let i = 0; i < linePrefix.length; i++) {
      if (linePrefix.charAt(i) === '%' && (i === 0 || linePrefix.charAt(i - 1) !== '\\')) {
        inComment = true;
        break;
      }
    }
    if (inComment) continue;

    const commandName = (match[1] ?? 'section') as SectionCommand;
    const isStarred = match[2] === '*';
    const level = SECTION_LEVELS[commandName] ?? 2;

    let currentIdx = cmdOffset + match[0].length;

    const optArg = extractOptionalArgument(content, currentIdx);
    if (optArg) {
      currentIdx = optArg.endIndex;
    }

    const reqArg = extractBracedArgument(content, currentIdx);
    if (!reqArg) {
      continue;
    }

    const rawTitle = reqArg.content;
    const title = sanitizeLatexTitle(rawTitle);
    const pos = getLineCol(cmdOffset);
    counter++;

    items.push({
      id: `outline-${counter}-${pos.line}`,
      command: commandName,
      title: title || '(Untitled)',
      rawTitle,
      level,
      isStarred,
      line: pos.line,
      column: pos.col,
    });
  }

  return items;
}
