import { describe, it, expect } from 'vitest';
import { buildPrompt, getSystemPrompt } from '../src/prompts/index.js';

describe('Versioned Prompt Builder', () => {
  it('retrieves versioned system prompts with mandatory rules', () => {
    const sysPrompt = getSystemPrompt('v1');
    expect(sysPrompt).toContain('Preserve unrelated source content');
    expect(sysPrompt).toContain('Use exact source anchors');
    expect(sysPrompt).toContain('Respect the requested edit scope');
    expect(sysPrompt).toContain('Avoid duplicate package declarations');
    expect(sysPrompt).toContain('Preserve labels, references, and citations');
    expect(sysPrompt).toContain('NEVER generate dangerous execution primitives');
    expect(sysPrompt).toContain('confirmDeletion: true');
    expect(sysPrompt).toContain('Maximum of 40 edit operations');
  });

  it('builds prompts with XML delimiters and scope metadata', () => {
    const prompt = buildPrompt({
      version: 'v1',
      userPrompt: 'Add an abstract before the introduction.',
      document: {
        path: 'main.tex',
        revision: 4,
        content: '\\section{Introduction}\nContent',
        scope: 'selection',
        selectionRange: { startLine: 1, endLine: 2 },
      },
      context: {
        preamble: '\\usepackage{amsmath}',
        diagnostics: ['line 1: Reference undefined'],
        outline: ['1. Introduction'],
        bibKeys: ['vaswani2017'],
        history: [{ role: 'user', content: 'Earlier request' }],
        attachments: [{ name: 'notes.txt', content: 'Some notes' }],
      },
    });

    expect(prompt.version).toBe('v1');
    expect(prompt.userPrompt).toContain(
      '<document path="main.tex" revision="4" scope="selection" lines="1-2">',
    );
    expect(prompt.userPrompt).toContain('\\section{Introduction}');
    expect(prompt.userPrompt).toContain('</document>');
    expect(prompt.userPrompt).toContain('<preamble>\n\\usepackage{amsmath}\n</preamble>');
    expect(prompt.userPrompt).toContain(
      '<diagnostics>\nline 1: Reference undefined\n</diagnostics>',
    );
    expect(prompt.userPrompt).toContain('<outline>\n1. Introduction\n</outline>');
    expect(prompt.userPrompt).toContain('<bibliography>\nvaswani2017\n</bibliography>');
    expect(prompt.userPrompt).toContain('<history>\nUser: Earlier request\n</history>');
    expect(prompt.userPrompt).toContain(
      '<attachments>\n<attachment name="notes.txt">\nSome notes\n</attachment>\n</attachments>',
    );
    expect(prompt.userPrompt).toContain(
      '<instruction>\nAdd an abstract before the introduction.\n</instruction>',
    );
  });
});
