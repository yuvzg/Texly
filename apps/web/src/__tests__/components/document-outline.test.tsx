import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DocumentOutline } from '@/components/sidebar/document-outline';

describe('DocumentOutline Component', () => {
  const sampleLatex = `
\\section{Introduction}
Text
\\subsection{Related Work}
Text
\\section{Methodology}
Text
`;

  it('renders outline container and parsed sections', () => {
    render(<DocumentOutline content={sampleLatex} />);

    expect(screen.getByTestId('document-outline')).toBeInTheDocument();
    expect(screen.getByText('Introduction')).toBeInTheDocument();
    expect(screen.getByText('Related Work')).toBeInTheDocument();
    expect(screen.getByText('Methodology')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument(); // Count badge
  });

  it('shows empty state when no sections exist', () => {
    render(<DocumentOutline content="No headings here, just raw paragraphs." />);

    expect(screen.getByText('No sections found in active document')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('triggers onSelectSection when an outline item is clicked', () => {
    const onSelectSection = vi.fn();
    render(<DocumentOutline content={sampleLatex} onSelectSection={onSelectSection} />);

    const item = screen.getByTestId('outline-item-2'); // Line 2 is \section{Introduction}
    fireEvent.click(item);

    expect(onSelectSection).toHaveBeenCalledWith(2);
  });

  it('collapses and expands when header is clicked', () => {
    render(<DocumentOutline content={sampleLatex} />);

    const headerBtn = screen.getByRole('button', { name: /document outline/i });
    expect(screen.getByText('Introduction')).toBeInTheDocument();

    // Click to collapse
    fireEvent.click(headerBtn);
    expect(screen.queryByText('Introduction')).not.toBeInTheDocument();

    // Click to expand again
    fireEvent.click(headerBtn);
    expect(screen.getByText('Introduction')).toBeInTheDocument();
  });
});

