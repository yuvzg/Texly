import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EditorStatusBar } from '../components/EditorStatusBar';

describe('EditorStatusBar Component', () => {
  it('renders document path and revision', () => {
    render(
      <EditorStatusBar
        path="chapters/introduction.tex"
        revision={3}
        cursorPos={{ line: 12, ch: 5 }}
        stats={{ lines: 45, words: 320, characters: 2100, selectedChars: 0 }}
      />,
    );

    expect(screen.getByText('chapters/introduction.tex')).toBeInTheDocument();
    expect(screen.getByText('• Rev 3')).toBeInTheDocument();
    expect(screen.getByTestId('cursor-position')).toHaveTextContent('Ln 12, Col 5');
    expect(screen.getByTestId('document-stats')).toHaveTextContent('320 words • 45 lines');
    expect(screen.getByText('LaTeX • UTF-8')).toBeInTheDocument();
  });

  it('displays selected characters count when selection is active', () => {
    render(
      <EditorStatusBar
        path="main.tex"
        cursorPos={{ line: 1, ch: 10 }}
        stats={{ lines: 10, words: 50, characters: 300, selectedChars: 15 }}
      />,
    );

    expect(screen.getByTestId('cursor-position')).toHaveTextContent('Ln 1, Col 10 (15 selected)');
  });
});

