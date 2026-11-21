import { describe, it, expect } from 'vitest';
import { parseBibtex } from '../src/bibliography/bib-parser.js';

describe('BibTeX Parser', () => {
  const bib = `
@article{vaswani2017attention,
  author = {Vaswani, Ashish and Shazeer, Noam},
  title = {Attention Is All You Need},
  journal = {Advances in Neural Information Processing Systems},
  year = {2017},
  pages = {5998--6008}
}

@book{knuth1984texbook,
  author = "Donald E. Knuth",
  title = "The \\TeX{}book",
  publisher = "Addison-Wesley",
  year = 1984
}

@misc{openai2023gpt4,
  title = {GPT-4 Technical Report},
  author = {OpenAI},
  year = 2023
}
`;

  it('parses multiple entries and fields', () => {
    const entries = parseBibtex(bib);
    expect(entries.length).toBe(3);

    expect(entries[0]).toMatchObject({
      type: 'article',
      key: 'vaswani2017attention',
    });
    expect(entries[0]?.fields['title']).toBe('Attention Is All You Need');
    expect(entries[0]?.fields['year']).toBe('2017');

    expect(entries[1]).toMatchObject({
      type: 'book',
      key: 'knuth1984texbook',
    });
    expect(entries[1]?.fields['publisher']).toBe('Addison-Wesley');

    expect(entries[2]).toMatchObject({
      type: 'misc',
      key: 'openai2023gpt4',
    });
  });

  it('ignores comments and empty input', () => {
    expect(parseBibtex('')).toEqual([]);
    const withComment = `@comment{This is ignored}\n@article{test, title={Test}}`;
    const entries = parseBibtex(withComment);
    expect(entries.length).toBe(1);
    expect(entries[0]?.key).toBe('test');
  });
});

