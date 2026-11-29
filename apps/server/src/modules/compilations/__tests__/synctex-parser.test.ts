import { describe, it, expect } from 'vitest';
import zlib from 'node:zlib';
import {
  sanitizeSyncTexPath,
  decompressSyncTex,
  parseSyncTex,
  querySyncTexForward,
  querySyncTexInverse,
} from '../synctex-parser.js';

const SAMPLE_SYNCTEX = [
  'SyncTeX Version:1',
  'Input:1:/work/src/main.tex',
  'Input:2:/work/src/chapters/intro.tex',
  'Input:3:/usr/share/texlive/texmf-dist/tex/latex/base/article.cls',
  'Input:4:../../etc/passwd',
  'Unit:1',
  'Magnification:1000',
  '{1',
  'h1,12,1:4718592,9437184:19660800,786432,196608',
  'h2,42,5:4718592,15728640:19660800,786432,196608',
  '}1',
  '{2',
  'h2,88,3:4718592,6578176:19660800,786432,196608',
  '}2',
].join('\n');

describe('SyncTeX Parser & Query Engine', () => {
  it('sanitizes workdir prefixes and rejects traversal or absolute system paths', () => {
    expect(sanitizeSyncTexPath('/work/src/main.tex')).toBe('main.tex');
    expect(sanitizeSyncTexPath('/work/src/chapters/intro.tex')).toBe('chapters/intro.tex');
    expect(sanitizeSyncTexPath('./sections/methods.tex')).toBe('sections/methods.tex');
    expect(sanitizeSyncTexPath('../../etc/passwd')).toBeNull();
    expect(sanitizeSyncTexPath('/usr/share/texlive/article.cls')).toBeNull();
    expect(sanitizeSyncTexPath('/etc/passwd')).toBeNull();
  });

  it('decompresses gzipped synctex buffers and parses valid inputs only', () => {
    const gz = zlib.gzipSync(Buffer.from(SAMPLE_SYNCTEX, 'utf8'));
    const text = decompressSyncTex(gz);
    expect(text).not.toBeNull();

    const parsed = parseSyncTex(text!);
    expect(parsed).not.toBeNull();
    expect(parsed!.inputs.get(1)).toBe('main.tex');
    expect(parsed!.inputs.get(2)).toBe('chapters/intro.tex');
    expect(parsed!.inputs.has(3)).toBe(false);
    expect(parsed!.inputs.has(4)).toBe(false);
    expect(parsed!.nodes.length).toBe(3);
  });

  it('resolves forward SyncTeX queries for root and nested files', () => {
    const parsed = parseSyncTex(SAMPLE_SYNCTEX)!;

    const mainMatches = querySyncTexForward(parsed, 'main.tex', 12);
    expect(mainMatches).toHaveLength(1);
    expect(mainMatches[0]!.page).toBe(1);
    expect(mainMatches[0]!.x).toBeGreaterThan(60);
    expect(mainMatches[0]!.y).toBeGreaterThan(120);

    const nestedMatches = querySyncTexForward(parsed, 'chapters/intro.tex', 88);
    expect(nestedMatches).toHaveLength(1);
    expect(nestedMatches[0]!.page).toBe(2);
  });

  it('resolves inverse SyncTeX queries from PDF page coordinates to source file and line', () => {
    const parsed = parseSyncTex(SAMPLE_SYNCTEX)!;

    // Coordinates near page 2 node (y ≈ 100pt)
    const invPage2 = querySyncTexInverse(parsed, 2, 100, 100);
    expect(invPage2).toEqual({
      file: 'chapters/intro.tex',
      line: 88,
      column: 3,
    });

    // Coordinates near page 1 line 12 (y ≈ 143pt)
    const invPage1 = querySyncTexInverse(parsed, 1, 100, 143);
    expect(invPage1).toEqual({
      file: 'main.tex',
      line: 12,
      column: 1,
    });
  });

  it('returns empty/null gracefully for unknown files or pages', () => {
    const parsed = parseSyncTex(SAMPLE_SYNCTEX)!;
    expect(querySyncTexForward(parsed, '../secret.tex', 1)).toEqual([]);
    expect(querySyncTexForward(parsed, 'nonexistent.tex', 1)).toEqual([]);
    expect(querySyncTexInverse(parsed, 99, 100, 100)).toBeNull();
  });
});
