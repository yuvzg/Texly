import { describe, it, expect } from 'vitest';
import { calculateDocumentStats, buildEditorExtensions } from '../services/editor-service';
import { Compartment } from '@codemirror/state';

describe('editor-service', () => {
  describe('calculateDocumentStats', () => {
    it('returns 1 line, 0 words, 0 characters for empty text', () => {
      const stats = calculateDocumentStats('');
      expect(stats).toEqual({
        lines: 1,
        words: 0,
        characters: 0,
        selectedChars: 0,
      });
    });

    it('calculates line count, word count, and character count correctly', () => {
      const text =
        '\\documentclass{article}\n\\begin{document}\nHello World from Texly!\n\\end{document}';
      const stats = calculateDocumentStats(text);

      expect(stats.lines).toBe(4);
      expect(stats.words).toBe(7);
      expect(stats.characters).toBe(text.length);
      expect(stats.selectedChars).toBe(0);
    });

    it('tracks selected characters count when selection is present', () => {
      const text = 'Hello world';
      const selected = 'world';
      const stats = calculateDocumentStats(text, selected);

      expect(stats.selectedChars).toBe(5);
      expect(stats.words).toBe(2);
      expect(stats.lines).toBe(1);
    });
  });

  describe('buildEditorExtensions', () => {
    it('builds a complete extension array with language, theme, and compartments', () => {
      const readOnlyCompartment = new Compartment();
      const lineWrappingCompartment = new Compartment();

      const extensions = buildEditorExtensions({
        readOnlyCompartment,
        lineWrappingCompartment,
        readOnly: false,
        lineWrapping: true,
      });

      expect(Array.isArray(extensions)).toBe(true);
      expect(extensions.length).toBeGreaterThan(5);
    });
  });
});
