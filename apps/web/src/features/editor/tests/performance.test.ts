import { describe, it, expect } from 'vitest';
import { EditorState } from '@codemirror/state';
import { buildEditorExtensions } from '../services/editor-service';
import { Compartment } from '@codemirror/state';
import { RegexOutlineParser } from '../outline/outline-parser';
import { latexCompletionSource } from '../extensions/autocomplete';

/**
 * Generates an authentic LaTeX document of approximately targetSizeBytes.
 */
function generateLargeLatexDocument(targetSizeBytes: number): string {
  const preamble = `\\documentclass{article}
\\usepackage{amsmath}
\\usepackage{graphicx}
\\title{Large Scale Performance Benchmark}
\\author{Texly Performance Suite}
\\date{\\today}
\\begin{document}
\\maketitle
`;

  const sectionTemplate = (idx: number) => `
\\section{Section Number ${idx}}
\\label{sec:${idx}}
This is section ${idx} containing realistic mathematical content.
\\begin{equation}
\\sum_{i=1}^{n} i^2 = \\frac{n(n+1)(2n+1)}{6}
\\end{equation}
More body text describing the results of experimental evaluation.
\\subsection{Subsection ${idx}.1}
Discussion on the numerical stability and error analysis for experiment ${idx}.
\\begin{align}
f(x) &= \\int_{0}^{x} t^2 \\, dt \\\\
g(x) &= \\frac{d}{dx} f(x)
\\end{align}
`;

  let doc = preamble;
  let sectionIndex = 1;
  while (doc.length < targetSizeBytes) {
    doc += sectionTemplate(sectionIndex++);
  }
  doc += '\n\\end{document}\n';
  return doc;
}

describe('Editor Performance Benchmark (1 MB Document)', () => {
  const ONE_MB = 1024 * 1024; // 1,048,576 bytes
  const largeDoc = generateLargeLatexDocument(ONE_MB);

  it('verifies generated document exceeds 1 MB', () => {
    expect(largeDoc.length).toBeGreaterThanOrEqual(ONE_MB);
  });

  it('loads 1 MB document into CodeMirror EditorState within performance budget (< 150ms)', () => {
    const readOnlyComp = new Compartment();
    const lineWrappingComp = new Compartment();
    const extensions = buildEditorExtensions({
      readOnlyCompartment: readOnlyComp,
      lineWrappingCompartment: lineWrappingComp,
    });

    const start = performance.now();
    const state = EditorState.create({
      doc: largeDoc,
      extensions,
    });
    const duration = performance.now() - start;

    console.info(
      `[PERFORMANCE] 1 MB CodeMirror EditorState initialization: ${duration.toFixed(2)} ms`,
    );
    expect(state.doc.length).toBeGreaterThanOrEqual(ONE_MB);
    expect(duration).toBeLessThan(150);
  });

  it('dispatches typing transactions in 1 MB document within performance budget (< 15ms)', () => {
    const readOnlyComp = new Compartment();
    const lineWrappingComp = new Compartment();
    const state = EditorState.create({
      doc: largeDoc,
      extensions: buildEditorExtensions({
        readOnlyCompartment: readOnlyComp,
        lineWrappingCompartment: lineWrappingComp,
      }),
    });

    const start = performance.now();
    const tr = state.update({
      changes: { from: 500, insert: 'Hello Texly Typing! ' },
    });
    const duration = performance.now() - start;

    console.info(`[PERFORMANCE] 1 MB transaction update: ${duration.toFixed(2)} ms`);
    expect(tr.newDoc.length).toBe(state.doc.length + 'Hello Texly Typing! '.length);
    expect(duration).toBeLessThan(15);
  });

  it('parses document outline on 1 MB document within performance budget (< 200ms)', () => {
    const parser = new RegexOutlineParser();

    const start = performance.now();
    const outline = parser.parse(largeDoc);
    const duration = performance.now() - start;

    console.info(
      `[PERFORMANCE] 1 MB Outline parsing: ${duration.toFixed(2)} ms (${outline.length} sections found)`,
    );
    expect(outline.length).toBeGreaterThan(50);
    expect(duration).toBeLessThan(200);
  });

  it('evaluates autocomplete context in 1 MB document within performance budget (< 15ms)', async () => {
    const state = EditorState.create({ doc: largeDoc });
    const context = {
      state,
      pos: 100,
      explicit: false,
      matchBefore: () => ({ from: 95, to: 100, text: '\\sect' }),
    } as unknown as Parameters<typeof latexCompletionSource>[0];

    const start = performance.now();
    const res = await latexCompletionSource(context);
    const duration = performance.now() - start;

    console.info(`[PERFORMANCE] 1 MB Autocomplete completion: ${duration.toFixed(2)} ms`);
    expect(res).not.toBeNull();
    expect(duration).toBeLessThan(15);
  });
});
