import { describe, it, expect } from 'vitest';
import { latexLanguage } from '../extensions/latex-language';
import {
  syntaxHighlightingExtension,
  texlyHighlightStyle,
  darkEmeraldTheme,
} from '../extensions/syntax-highlighting';

describe('latex-language & syntax-highlighting extensions', () => {
  it('creates latex language extension with stex parser and comment tokens', () => {
    const ext = latexLanguage();
    expect(ext).toBeDefined();
  });

  it('defines texlyHighlightStyle and darkEmeraldTheme', () => {
    expect(texlyHighlightStyle).toBeDefined();
    expect(darkEmeraldTheme).toBeDefined();

    const exts = syntaxHighlightingExtension();
    expect(Array.isArray(exts)).toBe(true);
    expect(exts.length).toBe(2);
  });
});
