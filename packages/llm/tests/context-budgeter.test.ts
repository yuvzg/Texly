import { describe, it, expect } from 'vitest';
import { allocateContextBudget, estimateTokens } from '../src/context/index.js';
import { LLMContextBudgetExceededError } from '../src/errors/index.js';

describe('Context Budgeter', () => {
  it('estimates tokens using conservative chars / 3.2 heuristic', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('1234567890')).toBe(4); // ceil(10 / 3.2) = 4
  });

  it('allocates budget adhering to priority order', () => {
    const res = allocateContextBudget({
      maxContextTokens: 10_000,
      reservedOutputTokens: 2_000,
      systemPrompt: 'System prompt instructions',
      userPrompt: 'User prompt instructions',
      activeDocument: {
        id: 'doc-1',
        name: 'main.tex',
        content: '\\section{Intro}\n' + 'Body text '.repeat(100),
      },
      preamble: {
        id: 'preamble',
        name: 'preamble',
        content: '\\usepackage{amsmath}\n\\usepackage{graphicx}',
      },
      diagnostics: {
        id: 'diag',
        name: 'diagnostics',
        content: 'Error: line 12: missing package',
      },
      outline: {
        id: 'outline',
        name: 'outline',
        content: '1. Introduction\n2. Methods\n3. Results',
      },
    });

    expect(res.maxInputTokens).toBe(8_000);
    expect(res.remainingTokens).toBeGreaterThan(0);
    expect(res.activeDocument.content).toContain('\\section{Intro}');
    expect(res.preamble?.content).toContain('\\usepackage{amsmath}');
    expect(res.diagnostics?.content).toContain('missing package');
    expect(res.outline?.content).toContain('1. Introduction');
    expect(res.truncations.every((t) => !t.truncated)).toBe(true);
  });

  it('throws LLMContextBudgetExceededError if active document alone exceeds budget', () => {
    const hugeDocument = 'Very long text content '.repeat(2000);

    expect(() =>
      allocateContextBudget({
        maxContextTokens: 1000,
        reservedOutputTokens: 500, // Available input = 500 tokens
        systemPrompt: 'System',
        userPrompt: 'User',
        activeDocument: {
          id: 'doc-1',
          name: 'main.tex',
          content: hugeDocument,
        },
      }),
    ).toThrow(LLMContextBudgetExceededError);
  });

  it('explicitly truncates lower priority items when budget is constrained', () => {
    const res = allocateContextBudget({
      maxContextTokens: 1000,
      reservedOutputTokens: 200, // Available = 800 tokens
      systemPrompt: 'System',
      userPrompt: 'User',
      activeDocument: {
        id: 'doc-1',
        name: 'main.tex',
        content: 'Short doc content',
      },
      attachments: [
        {
          id: 'att-1',
          name: 'large_data.csv',
          content: 'row,col,val\n'.repeat(500), // ~6000 chars, ~1875 tokens
        },
      ],
    });

    expect(res.truncations.some((t) => t.itemId === 'att-1' && (t.truncated || t.dropped))).toBe(
      true,
    );
  });
});
