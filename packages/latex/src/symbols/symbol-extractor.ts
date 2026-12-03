import type { DocumentSymbol } from '../types/symbols.js';

function splitKeys(raw: string): string[] {
  return raw
    .split(',')
    .map((k) => k.trim())
    .filter((k) => k.length > 0);
}

function extractBracedArg(
  content: string,
  startIdx: number,
): { value: string; endIndex: number } | null {
  let idx = startIdx;
  while (idx < content.length && /\s/.test(content.charAt(idx))) idx++;
  if (idx >= content.length || content.charAt(idx) !== '{') return null;

  idx++;
  let depth = 1;
  let value = '';

  while (idx < content.length && depth > 0) {
    const char = content.charAt(idx);
    if (char === '\\' && idx + 1 < content.length) {
      value += char + content.charAt(idx + 1);
      idx += 2;
      continue;
    }
    if (char === '{') {
      depth++;
      value += char;
    } else if (char === '}') {
      depth--;
      if (depth > 0) value += char;
    } else {
      value += char;
    }
    idx++;
  }

  if (depth !== 0) return null;
  return { value, endIndex: idx };
}

function extractBracketArg(
  content: string,
  startIdx: number,
): { value: string; endIndex: number } | null {
  let idx = startIdx;
  while (idx < content.length && /\s/.test(content.charAt(idx))) idx++;
  if (idx >= content.length || content.charAt(idx) !== '[') return null;

  idx++;
  let value = '';
  while (idx < content.length && content.charAt(idx) !== ']') {
    value += content.charAt(idx);
    idx++;
  }
  if (idx >= content.length || content.charAt(idx) !== ']') return null;

  return { value, endIndex: idx + 1 };
}

export function extractSymbols(content: string, filePath?: string): DocumentSymbol[] {
  if (!content) return [];

  const symbols: DocumentSymbol[] = [];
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
    const baseOffset = lineOffsets[lineIdx] ?? 0;
    return { line: lineIdx + 1, col: offset - baseOffset + 1 };
  }

  // Note: longer command names (includegraphics) must precede substrings (include)
  const regex =
    /\\(label|ref|pageref|eqref|autoref|cref|Cref|cite[a-z]*|usepackage|newcommand|renewcommand|DeclareRobustCommand|includegraphics|include|input|bibliography|addbibresource)\*?(?![a-zA-Z])/g;

  let match: RegExpExecArray | null;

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

    const fullCmd = match[0];
    const baseCmd = match[1] ?? '';
    let curIdx = cmdOffset + fullCmd.length;

    let options: string[] | undefined;
    const optArg = extractBracketArg(content, curIdx);
    if (optArg) {
      curIdx = optArg.endIndex;
      options = optArg.value
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    }

    const reqArg = extractBracedArg(content, curIdx);
    if (!reqArg) continue;

    const rawValue = reqArg.value.trim();
    const pos = getLineCol(cmdOffset);

    if (baseCmd === 'label') {
      symbols.push({
        kind: 'label',
        name: rawValue,
        line: pos.line,
        column: pos.col,
        ...(filePath ? { file: filePath } : {}),
      });
    } else if (
      baseCmd === 'ref' ||
      baseCmd === 'pageref' ||
      baseCmd === 'eqref' ||
      baseCmd === 'autoref' ||
      baseCmd === 'cref' ||
      baseCmd === 'Cref'
    ) {
      const keys = splitKeys(rawValue);
      for (const k of keys) {
        symbols.push({
          kind: 'reference',
          name: k,
          line: pos.line,
          column: pos.col,
          ...(filePath ? { file: filePath } : {}),
        });
      }
    } else if (baseCmd.startsWith('cite')) {
      const keys = splitKeys(rawValue);
      for (const k of keys) {
        symbols.push({
          kind: 'citation',
          name: k,
          ...(options ? { options } : {}),
          line: pos.line,
          column: pos.col,
          ...(filePath ? { file: filePath } : {}),
        });
      }
    } else if (baseCmd === 'usepackage') {
      const pkgs = splitKeys(rawValue);
      for (const p of pkgs) {
        symbols.push({
          kind: 'package',
          name: p,
          ...(options ? { options } : {}),
          line: pos.line,
          column: pos.col,
          ...(filePath ? { file: filePath } : {}),
        });
      }
    } else if (
      baseCmd === 'newcommand' ||
      baseCmd === 'renewcommand' ||
      baseCmd === 'DeclareRobustCommand'
    ) {
      const cmdName = rawValue.startsWith('\\') ? rawValue : `\\${rawValue}`;
      symbols.push({
        kind: 'macro_definition',
        name: cmdName,
        ...(options ? { options } : {}),
        line: pos.line,
        column: pos.col,
        ...(filePath ? { file: filePath } : {}),
      });
    } else if (baseCmd === 'input' || baseCmd === 'include') {
      symbols.push({
        kind: 'file_input',
        name: rawValue,
        line: pos.line,
        column: pos.col,
        ...(filePath ? { file: filePath } : {}),
      });
    } else if (baseCmd === 'includegraphics') {
      symbols.push({
        kind: 'figure',
        name: rawValue,
        ...(options ? { options } : {}),
        line: pos.line,
        column: pos.col,
        ...(filePath ? { file: filePath } : {}),
      });
    } else if (baseCmd === 'bibliography' || baseCmd === 'addbibresource') {
      const bibs = splitKeys(rawValue);
      for (const b of bibs) {
        symbols.push({
          kind: 'bibliography_resource',
          name: b,
          line: pos.line,
          column: pos.col,
          ...(filePath ? { file: filePath } : {}),
        });
      }
    }
  }

  // Also extract \bibitem{key}
  const bibitemRegex = /\\bibitem\*?(?:\[[^\]]*\])?\{([^}]+)\}/g;
  while ((match = bibitemRegex.exec(content)) !== null) {
    const cmdOffset = match.index;
    const pos = getLineCol(cmdOffset);
    const key = match[1]?.trim() ?? '';
    if (key) {
      symbols.push({
        kind: 'bibliography_resource',
        name: key,
        line: pos.line,
        column: pos.col,
        ...(filePath ? { file: filePath } : {}),
      });
    }
  }

  return symbols;
}
