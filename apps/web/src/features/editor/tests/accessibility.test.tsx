import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EditorStatusBar } from '../components/EditorStatusBar';
import { DocumentOutline } from '@/components/sidebar/document-outline';

describe('Editor Accessibility (WCAG 2.2 AA)', () => {
  it('provides accessible role and status announcements in EditorStatusBar', () => {
    render(
      <EditorStatusBar
        path="main.tex"
        revision={2}
        cursorPos={{ line: 10, ch: 4 }}
        stats={{ lines: 25, words: 180, characters: 1200, selectedChars: 0 }}
        status="saved"
      />,
    );

    const statusBar = screen.getByRole('status');
    expect(statusBar).toBeInTheDocument();
    expect(statusBar).toHaveAttribute('aria-label', 'Editor status and statistics');
  });

  it('provides accessible buttons with aria-expanded in DocumentOutline', () => {
    const sampleContent = '\\section{Accessible Section}\nSome text';
    render(<DocumentOutline content={sampleContent} defaultExpanded={true} />);

    const outlineToggle = screen.getByRole('button', { name: /document outline/i });
    expect(outlineToggle).toBeInTheDocument();
    expect(outlineToggle).toHaveAttribute('aria-expanded', 'true');

    const sectionBtn = screen.getByText('Accessible Section');
    expect(sectionBtn).toBeInTheDocument();
  });
});

