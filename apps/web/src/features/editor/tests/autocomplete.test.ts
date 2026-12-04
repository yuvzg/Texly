import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EditorState } from '@codemirror/state';
import {
  latexCompletionSource,
  latexSnippets,
  LATEX_ENVIRONMENTS,
  LATEX_PACKAGES,
  autocompleteRegistry,
  type AutocompleteProvider,
} from '../index';

type CompletionCtx = Parameters<typeof latexCompletionSource>[0];

describe('LaTeX Autocomplete Extension', () => {
  beforeEach(() => {
    autocompleteRegistry.clear();
  });

  afterEach(() => {
    autocompleteRegistry.clear();
  });

  it('suggests standard LaTeX commands when typing a backslash', async () => {
    const doc = '\\sec';
    const state = EditorState.create({ doc });
    const context = {
      state,
      pos: 4,
      explicit: false,
      matchBefore: (r: RegExp) => {
        const m = doc.match(r);
        return m ? { from: 0, to: 4, text: doc } : null;
      },
    } as unknown as CompletionCtx;

    const res = await latexCompletionSource(context);
    expect(res).not.toBeNull();
    expect(res?.options).toEqual(latexSnippets);
    const sectionSnippet = res?.options.find((o) => o.label === '\\section');
    expect(sectionSnippet).toBeDefined();
  });

  it('suggests environments inside \\begin{ context', async () => {
    const doc = '\\begin{eq';
    const state = EditorState.create({ doc });
    const context = {
      state,
      pos: doc.length,
      explicit: false,
      matchBefore: () => null,
    } as unknown as CompletionCtx;

    const res = await latexCompletionSource(context);
    expect(res).not.toBeNull();
    expect(res?.options).toEqual(LATEX_ENVIRONMENTS);
    const eqEnv = res?.options.find((o) => o.label === 'equation');
    expect(eqEnv).toBeDefined();
  });

  it('suggests packages inside \\usepackage{ context', async () => {
    const doc = '\\usepackage{ams';
    const state = EditorState.create({ doc });
    const context = {
      state,
      pos: doc.length,
      explicit: false,
      matchBefore: () => null,
    } as unknown as CompletionCtx;

    const res = await latexCompletionSource(context);
    expect(res).not.toBeNull();
    expect(res?.options).toEqual(LATEX_PACKAGES);
    const amsmath = res?.options.find((o) => o.label === 'amsmath');
    expect(amsmath).toBeDefined();
  });

  it('integrates dynamic providers from autocompleteRegistry for Phase 10', async () => {
    const customProvider: AutocompleteProvider = {
      id: 'phase10-citations',
      name: 'Phase 10 Citation Provider',
      getCompletions: (ctx) => {
        const line = ctx.state.doc.lineAt(ctx.pos);
        if (line.text.includes('\\cite{')) {
          return {
            from: ctx.pos,
            options: [
              { label: 'einstein1905', detail: 'Einstein (1905) Special Relativity', type: 'text' },
              { label: 'knuth1984', detail: 'Knuth (1984) The TeXbook', type: 'text' },
            ],
          };
        }
        return null;
      },
    };

    const unregister = autocompleteRegistry.registerProvider(customProvider);
    expect(autocompleteRegistry.getProviders().length).toBe(1);

    const doc = '\\cite{';
    const state = EditorState.create({ doc });
    const context = {
      state,
      pos: doc.length,
      explicit: false,
      matchBefore: () => null,
    } as unknown as CompletionCtx;

    const res = await latexCompletionSource(context);
    expect(res).not.toBeNull();
    expect(res?.options.some((o) => o.label === 'einstein1905')).toBe(true);

    unregister();
    expect(autocompleteRegistry.getProviders().length).toBe(0);
  });
});
