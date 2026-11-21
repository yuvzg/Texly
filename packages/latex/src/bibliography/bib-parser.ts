import type { BibEntry } from '../types/bibliography.js';

export function parseBibtex(content: string): BibEntry[] {
  if (!content || typeof content !== 'string') return [];

  const entries: BibEntry[] = [];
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

  let idx = 0;
  const len = content.length;

  while (idx < len) {
    const atIdx = content.indexOf('@', idx);
    if (atIdx === -1) break;

    idx = atIdx + 1;

    let type = '';
    while (idx < len && /[a-zA-Z]/.test(content.charAt(idx))) {
      type += content.charAt(idx);
      idx++;
    }

    const lowerType = type.toLowerCase();
    if (!lowerType || lowerType === 'comment' || lowerType === 'preamble') {
      continue;
    }

    while (idx < len && /\s/.test(content.charAt(idx))) idx++;

    const openDelim = content.charAt(idx);
    if (openDelim !== '{' && openDelim !== '(') {
      continue;
    }

    const closeDelim = openDelim === '{' ? '}' : ')';
    idx++;

    while (idx < len && /\s/.test(content.charAt(idx))) idx++;

    let key = '';
    while (
      idx < len &&
      content.charAt(idx) !== ',' &&
      content.charAt(idx) !== closeDelim &&
      !/\s/.test(content.charAt(idx))
    ) {
      key += content.charAt(idx);
      idx++;
    }

    key = key.trim();
    if (!key) {
      continue;
    }

    while (idx < len && /\s/.test(content.charAt(idx))) idx++;
    if (idx < len && content.charAt(idx) === ',') {
      idx++;
    }

    const fields: Record<string, string> = {};
    let depth = 1;

    while (idx < len && depth > 0) {
      const c = content.charAt(idx);
      if (c === openDelim) {
        depth++;
        idx++;
        continue;
      }
      if (c === closeDelim) {
        depth--;
        if (depth === 0) {
          idx++;
          break;
        }
        idx++;
        continue;
      }

      if (/\s/.test(c) || c === ',') {
        idx++;
        continue;
      }

      let fieldName = '';
      while (idx < len && /[a-zA-Z0-9_\-]/.test(content.charAt(idx))) {
        fieldName += content.charAt(idx);
        idx++;
      }

      if (!fieldName) {
        idx++;
        continue;
      }

      while (idx < len && /\s/.test(content.charAt(idx))) idx++;

      if (idx < len && content.charAt(idx) === '=') {
        idx++;
        while (idx < len && /\s/.test(content.charAt(idx))) idx++;

        let fieldValue = '';

        if (idx < len && content.charAt(idx) === '{') {
          idx++;
          let braceDepth = 1;
          while (idx < len && braceDepth > 0) {
            const bc = content.charAt(idx);
            if (bc === '{') braceDepth++;
            else if (bc === '}') {
              braceDepth--;
              if (braceDepth === 0) {
                idx++;
                break;
              }
            }
            fieldValue += bc;
            idx++;
          }
        } else if (idx < len && content.charAt(idx) === '"') {
          idx++;
          while (idx < len && content.charAt(idx) !== '"') {
            if (content.charAt(idx) === '\\' && idx + 1 < len) {
              fieldValue += content.charAt(idx) + content.charAt(idx + 1);
              idx += 2;
            } else {
              fieldValue += content.charAt(idx);
              idx++;
            }
          }
          if (idx < len && content.charAt(idx) === '"') idx++;
        } else {
          while (
            idx < len &&
            content.charAt(idx) !== ',' &&
            content.charAt(idx) !== closeDelim &&
            content.charAt(idx) !== '\n'
          ) {
            fieldValue += content.charAt(idx);
            idx++;
          }
        }

        fields[fieldName.toLowerCase().trim()] = fieldValue.trim();
      }
    }

    const raw = content.slice(atIdx, idx);
    const line = getLine(atIdx);

    entries.push({
      type: lowerType,
      key,
      fields,
      raw,
      line,
    });
  }

  return entries;
}
