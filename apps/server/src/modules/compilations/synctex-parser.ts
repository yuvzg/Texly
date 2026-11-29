import zlib from 'node:zlib';

export interface SyncTexNode {
  tag: number;
  page: number;
  line: number;
  column: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SyncTexForwardMatch {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SyncTexInverseMatch {
  file: string;
  line: number;
  column: number;
}

export interface ParsedSyncTex {
  inputs: Map<number, string>;
  nodes: SyncTexNode[];
}

const DEFAULT_SCALE_PT = 1 / 65781.76;
const MAX_SYNCTEX_DECOMPRESSED_BYTES = 32 * 1024 * 1024; // 32 MiB safety cap

/**
 * Normalizes a SyncTeX input path to a relative project path and rejects
 * path traversal or system library paths (e.g. /usr/share/texlive/...).
 */
export function sanitizeSyncTexPath(rawPath: string): string | null {
  let normalized = rawPath.trim().replace(/\\/g, '/');

  // Strip sandbox container workdir prefixes
  for (const prefix of ['/work/src/', '/work/out/', '/work/aux/', '/work/']) {
    if (normalized.startsWith(prefix)) {
      normalized = normalized.slice(prefix.length);
      break;
    }
  }

  // Strip leading ./
  while (normalized.startsWith('./')) {
    normalized = normalized.slice(2);
  }

  if (!normalized || normalized.startsWith('/')) {
    return null;
  }

  const segments = normalized.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..' || seg.includes('\0'))) {
    return null;
  }

  return segments.join('/');
}

/**
 * Decompresses a `.synctex.gz` buffer (or reads plain SyncTeX text) with a safety size limit.
 */
export function decompressSyncTex(buffer: Buffer): string | null {
  if (buffer.length === 0) return null;

  // Check gzip magic bytes 0x1f 0x8b
  if (buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b) {
    try {
      const inflated = zlib.gunzipSync(buffer, {
        maxOutputLength: MAX_SYNCTEX_DECOMPRESSED_BYTES,
      });
      return inflated.toString('utf8');
    } catch {
      return null;
    }
  }

  const text = buffer.toString('utf8');
  return text.includes('SyncTeX Version:') ? text : null;
}

/**
 * Parses decompressed SyncTeX text into input file mappings and positioned nodes (in PDF points).
 */
export function parseSyncTex(text: string): ParsedSyncTex | null {
  if (!text.includes('SyncTeX Version:')) {
    return null;
  }

  const inputs = new Map<number, string>();
  const nodes: SyncTexNode[] = [];

  let unit = 1;
  let magnification = 1000;
  let currentPage = 0;

  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    if (!rawLine) continue;

    if (rawLine.startsWith('Input:')) {
      const firstColon = rawLine.indexOf(':', 6);
      if (firstColon !== -1) {
        const tag = Number.parseInt(rawLine.slice(6, firstColon), 10);
        const sanitized = sanitizeSyncTexPath(rawLine.slice(firstColon + 1));
        if (!Number.isNaN(tag) && sanitized) {
          inputs.set(tag, sanitized);
        }
      }
      continue;
    }

    if (rawLine.startsWith('Unit:')) {
      const parsed = Number.parseFloat(rawLine.slice(5));
      if (Number.isFinite(parsed) && parsed > 0) unit = parsed;
      continue;
    }

    if (rawLine.startsWith('Magnification:')) {
      const parsed = Number.parseFloat(rawLine.slice(14));
      if (Number.isFinite(parsed) && parsed > 0) magnification = parsed;
      continue;
    }

    if (rawLine.startsWith('{')) {
      const page = Number.parseInt(rawLine.slice(1), 10);
      if (!Number.isNaN(page) && page > 0) currentPage = page;
      continue;
    }

    if (rawLine.startsWith('}')) {
      currentPage = 0;
      continue;
    }

    if (currentPage <= 0) continue;

    const kind = rawLine[0];
    if (
      kind !== '[' &&
      kind !== '(' &&
      kind !== 'x' &&
      kind !== 'h' &&
      kind !== 'v' &&
      kind !== 'k' &&
      kind !== 'g' &&
      kind !== '$'
    ) {
      continue;
    }

    const colonIdx = rawLine.indexOf(':', 1);
    if (colonIdx === -1) continue;

    const lhs = rawLine.slice(1, colonIdx).split(',');
    if (lhs.length < 2) continue;

    const tag = Number.parseInt(lhs[0] ?? '', 10);
    const line = Number.parseInt(lhs[1] ?? '', 10);
    const column = lhs.length >= 3 ? Math.max(1, Number.parseInt(lhs[2] ?? '1', 10) || 1) : 1;

    if (Number.isNaN(tag) || Number.isNaN(line) || line <= 0 || !inputs.has(tag)) {
      continue;
    }

    const rhs = rawLine.slice(colonIdx + 1);
    const secondColon = rhs.indexOf(':');
    const posStr = secondColon === -1 ? rhs : rhs.slice(0, secondColon);
    const sizeStr = secondColon === -1 ? '' : rhs.slice(secondColon + 1);

    const posParts = posStr.split(',');
    const rawX = Number.parseFloat(posParts[0] ?? '0');
    const rawY = Number.parseFloat(posParts[1] ?? '0');
    if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) continue;

    const sizeParts = sizeStr ? sizeStr.split(',') : [];
    const rawW = Number.parseFloat(sizeParts[0] ?? '0') || 0;
    const rawH = Number.parseFloat(sizeParts[1] ?? '0') || 0;
    const rawD = Number.parseFloat(sizeParts[2] ?? '0') || 0;

    const scale = (unit * magnification * DEFAULT_SCALE_PT) / 1000;
    nodes.push({
      tag,
      page: currentPage,
      line,
      column,
      x: Math.max(0, rawX * scale),
      y: Math.max(0, rawY * scale),
      width: Math.max(24, rawW * scale),
      height: Math.max(12, (rawH + rawD) * scale),
    });
  }

  return { inputs, nodes };
}

/**
 * Resolves a source (file, line) to PDF page coordinates.
 */
export function querySyncTexForward(
  parsed: ParsedSyncTex,
  file: string,
  line: number,
): SyncTexForwardMatch[] {
  const targetPath = sanitizeSyncTexPath(file);
  if (!targetPath) return [];

  const matchingTags = new Set<number>();
  for (const [tag, inputPath] of parsed.inputs.entries()) {
    if (
      inputPath === targetPath ||
      inputPath.toLowerCase() === targetPath.toLowerCase()
    ) {
      matchingTags.add(tag);
    }
  }

  if (matchingTags.size === 0) return [];

  const candidates = parsed.nodes.filter((n) => matchingTags.has(n.tag));
  if (candidates.length === 0) return [];

  // Prefer exact line matches; otherwise pick closest line
  let minLineDist = Infinity;
  for (const node of candidates) {
    const dist = Math.abs(node.line - line);
    if (dist < minLineDist) {
      minLineDist = dist;
    }
  }

  const best = candidates
    .filter((n) => Math.abs(n.line - line) === minLineDist)
    .slice(0, 5)
    .map((n) => ({
      page: n.page,
      x: Math.round(n.x * 100) / 100,
      y: Math.round(n.y * 100) / 100,
      width: Math.round(n.width * 100) / 100,
      height: Math.round(n.height * 100) / 100,
    }));

  return best;
}

/**
 * Resolves a PDF click (page, x, y in PDF points) to the closest source (file, line, column).
 */
export function querySyncTexInverse(
  parsed: ParsedSyncTex,
  page: number,
  x: number,
  y: number,
): SyncTexInverseMatch | null {
  const pageNodes = parsed.nodes.filter((n) => n.page === page);
  if (pageNodes.length === 0) return null;

  let bestNode: SyncTexNode | null = null;
  let bestScore = Infinity;

  for (const node of pageNodes) {
    // Distance from point (x, y) to node bounding box
    const dx = x < node.x ? node.x - x : x > node.x + node.width ? x - (node.x + node.width) : 0;
    const dy = y < node.y ? node.y - y : y > node.y + node.height ? y - (node.y + node.height) : 0;
    const dist = dx * dx + dy * dy;

    if (dist < bestScore) {
      bestScore = dist;
      bestNode = node;
    }
  }

  if (!bestNode) return null;
  const file = parsed.inputs.get(bestNode.tag);
  if (!file) return null;

  return {
    file,
    line: bestNode.line,
    column: bestNode.column,
  };
}
