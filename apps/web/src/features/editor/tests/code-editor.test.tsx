import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CodeEditor, type CodeEditorHandle } from '../components/CodeEditor';

describe('CodeEditor Component', () => {
  it('renders container with dark emerald styling', () => {
    render(
      <CodeEditor
        value="\documentclass{article}\n\begin{document}\nHello World\n\end{document}"
      />,
    );

    const container = screen.getByTestId('codemirror-editor-container');
    expect(container).toBeInTheDocument();
    expect(container).toHaveClass('bg-[#050505]');
  });

  it('exposes imperative handle methods for navigation and cursor tracking', () => {
    const ref = React.createRef<CodeEditorHandle>();
    render(
      <CodeEditor
        ref={ref}
        value="\documentclass{article}\n\begin{document}\nLine 3\n\end{document}"
      />,
    );

    expect(ref.current).toBeDefined();
    expect(typeof ref.current?.goToLine).toBe('function');
    expect(typeof ref.current?.focus).toBe('function');
    expect(typeof ref.current?.getView).toBe('function');
    expect(typeof ref.current?.getCursorPos).toBe('function');
    expect(typeof ref.current?.getStats).toBe('function');

    expect(() => {
      ref.current?.goToLine(2);
      ref.current?.focus();
    }).not.toThrow();
  });
});

