import type {
  PreambleAnalysis,
  DocumentClassDeclaration,
  PackageDeclaration,
  MacroDefinition,
  PreambleIssue,
  DocumentMetadata,
} from '../types/preamble.js';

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

export function parsePreamble(content: string): PreambleAnalysis {
  if (!content) {
    return {
      packages: [],
      macros: [],
      metadata: {},
      issues: [],
      rawPreamble: '',
    };
  }

  const beginDocIdx = content.indexOf('\\begin{document}');
  const preambleContent = beginDocIdx !== -1 ? content.slice(0, beginDocIdx) : content;

  let documentClass: DocumentClassDeclaration | undefined;
  const packages: PackageDeclaration[] = [];
  const macros: MacroDefinition[] = [];
  const issues: PreambleIssue[] = [];
  const metadata: DocumentMetadata = {};

  const lines = content.split('\n');
  const lineOffsets: number[] = [0];
  for (let i = 0; i < lines.length - 1; i++) {
    const prev = lineOffsets[i] ?? 0;
    const lineStr = lines[i] ?? '';
    lineOffsets.push(prev + lineStr.length + 1);
  }

  function getLine(offset: number): number {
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
    return lineIdx + 1;
  }

  // 1. Find \documentclass
  const docClassRegex = /\\documentclass\*?(?:\[([^\]]*)\])?\{([^}]+)\}/;
  const docClassMatch = docClassRegex.exec(preambleContent);
  if (docClassMatch && docClassMatch[2]) {
    const options = docClassMatch[1]
      ? docClassMatch[1]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    documentClass = {
      name: docClassMatch[2].trim(),
      options,
      line: getLine(docClassMatch.index),
    };
  }

  // 2. Find metadata: \title{...}, \author{...}, \date{...}
  const titleMatch = /\\title\*?\{([^}]+)\}/.exec(preambleContent);
  if (titleMatch && titleMatch[1]) {
    metadata.title = titleMatch[1].trim();
  }
  const authorMatch = /\\author\*?\{([^}]+)\}/.exec(preambleContent);
  if (authorMatch && authorMatch[1]) {
    metadata.author = authorMatch[1].trim();
  }
  const dateMatch = /\\date\*?\{([^}]+)\}/.exec(preambleContent);
  if (dateMatch && dateMatch[1]) {
    metadata.date = dateMatch[1].trim();
  }

  // 3. Find all \usepackage
  const pkgRegex = /\\usepackage\*?/g;
  let match: RegExpExecArray | null;

  while ((match = pkgRegex.exec(preambleContent)) !== null) {
    const cmdOffset = match.index;
    const lastNewline = preambleContent.lastIndexOf('\n', cmdOffset);
    const linePrefix = preambleContent.slice(lastNewline + 1, cmdOffset);

    let inComment = false;
    for (let i = 0; i < linePrefix.length; i++) {
      if (linePrefix.charAt(i) === '%' && (i === 0 || linePrefix.charAt(i - 1) !== '\\')) {
        inComment = true;
        break;
      }
    }
    if (inComment) continue;

    let curIdx = cmdOffset + match[0].length;
    let options: string[] = [];

    const optArg = extractBracketArg(preambleContent, curIdx);
    if (optArg) {
      curIdx = optArg.endIndex;
      options = optArg.value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }

    const reqArg = extractBracedArg(preambleContent, curIdx);
    if (!reqArg) continue;

    const line = getLine(cmdOffset);
    const pkgNames = reqArg.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    for (const name of pkgNames) {
      packages.push({
        name,
        options,
        line,
      });
    }
  }

  // 4. Find macros
  const macroRegex =
    /\\(newcommand|renewcommand|def|DeclareRobustCommand)\*?\s*(\\[a-zA-Z]+|\{[^}]+\})(?:\[(\d+)\])?/g;
  while ((match = macroRegex.exec(preambleContent)) !== null) {
    const cmdOffset = match.index;
    const lastNewline = preambleContent.lastIndexOf('\n', cmdOffset);
    const linePrefix = preambleContent.slice(lastNewline + 1, cmdOffset);

    let inComment = false;
    for (let i = 0; i < linePrefix.length; i++) {
      if (linePrefix.charAt(i) === '%' && (i === 0 || linePrefix.charAt(i - 1) !== '\\')) {
        inComment = true;
        break;
      }
    }
    if (inComment) continue;

    const cmdType = (match[1] ?? 'newcommand') as
      'newcommand' | 'renewcommand' | 'def' | 'DeclareRobustCommand';

    let macroName = match[2]?.trim() ?? '';
    if (macroName.startsWith('{') && macroName.endsWith('}')) {
      macroName = macroName.slice(1, -1).trim();
    }
    if (!macroName.startsWith('\\')) {
      macroName = `\\${macroName}`;
    }

    const paramCount = match[3] ? parseInt(match[3], 10) : 0;

    macros.push({
      name: macroName,
      paramCount,
      line: getLine(cmdOffset),
      commandType: cmdType,
    });
  }

  // 5. Duplicate package detection
  const seenPackages = new Map<string, PackageDeclaration>();

  for (const pkg of packages) {
    const existing = seenPackages.get(pkg.name);
    if (existing) {
      const optA = [...existing.options].sort().join(',');
      const optB = [...pkg.options].sort().join(',');

      if (optA !== optB && (optA.length > 0 || optB.length > 0)) {
        issues.push({
          code: 'PACKAGE_OPTION_CLASH',
          severity: 'warning',
          message: `Package '${pkg.name}' loaded with conflicting options: [${optA}] vs [${optB}]`,
          package: pkg.name,
          line: pkg.line,
        });
      } else {
        issues.push({
          code: 'DUPLICATE_PACKAGE',
          severity: 'error',
          message: `Package '${pkg.name}' is loaded multiple times (lines ${existing.line} and ${pkg.line})`,
          package: pkg.name,
          line: pkg.line,
        });
      }
    } else {
      seenPackages.set(pkg.name, pkg);
    }
  }

  return {
    ...(documentClass ? { documentClass } : {}),
    packages,
    macros,
    metadata,
    issues,
    rawPreamble: preambleContent,
  };
}
