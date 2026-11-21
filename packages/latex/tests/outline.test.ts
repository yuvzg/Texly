import { describe, it, expect } from 'vitest';
import { parseOutline, buildOutlineTree } from '../src/outline/index.js';

describe('Document Outline Parser', () => {
  const doc = `
\\documentclass{article}
\\begin{document}
\\section{Introduction}
Some text here.
\\subsection{Motivation}
More text.
\\subsubsection{Problem Statement}
Details.
\\section*{Unnumbered Section}
Text.
\\section[Short Methods]{Methodology and Experimental Design}
Methods text.
\\end{document}
`;

  it('extracts all sectioning items with line numbers and levels', () => {
    const items = parseOutline(doc);
    expect(items.length).toBe(5);

    expect(items[0]).toMatchObject({
      command: 'section',
      title: 'Introduction',
      level: 2,
      isStarred: false,
    });

    expect(items[1]).toMatchObject({
      command: 'subsection',
      title: 'Motivation',
      level: 3,
      isStarred: false,
    });

    expect(items[2]).toMatchObject({
      command: 'subsubsection',
      title: 'Problem Statement',
      level: 4,
      isStarred: false,
    });

    expect(items[3]).toMatchObject({
      command: 'section',
      title: 'Unnumbered Section',
      level: 2,
      isStarred: true,
    });

    expect(items[4]).toMatchObject({
      command: 'section',
      title: 'Methodology and Experimental Design',
      level: 2,
      isStarred: false,
    });
  });

  it('builds a hierarchical tree from flat outline items', () => {
    const items = parseOutline(doc);
    const tree = buildOutlineTree(items);

    expect(tree.length).toBe(3); // Introduction, Unnumbered Section, Methodology
    expect(tree[0]?.title).toBe('Introduction');
    expect(tree[0]?.children?.length).toBe(1); // Motivation
    expect(tree[0]?.children?.[0]?.title).toBe('Motivation');
    expect(tree[0]?.children?.[0]?.children?.length).toBe(1); // Problem Statement
    expect(tree[0]?.children?.[0]?.children?.[0]?.title).toBe('Problem Statement');
  });

  it('ignores section commands inside comments', () => {
    const docWithComment = `
% \\section{Hidden Section}
\\section{Visible Section}
`;
    const items = parseOutline(docWithComment);
    expect(items.length).toBe(1);
    expect(items[0]?.title).toBe('Visible Section');
  });
});

