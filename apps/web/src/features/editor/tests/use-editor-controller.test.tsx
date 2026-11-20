import React, { useRef } from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { useEditorController } from '../hooks/useEditorController';
import { useEditorStore } from '../stores/editor-slice';
import type { CompilationDiagnostic } from '@texly/shared';

function TestEditorComponent({
  fileId,
  initialValue,
  diagnostics,
}: {
  fileId: string;
  initialValue: string;
  diagnostics?: CompilationDiagnostic[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controller = useEditorController(containerRef, {
    fileId,
    initialValue,
    diagnostics,
  });

  return (
    <div>
      <div ref={containerRef} data-testid="cm-container" />
      <span data-testid="pos-display">
        {controller.cursorPos.line}:{controller.cursorPos.ch}
      </span>
      <span data-testid="words-display">{controller.stats.words}</span>
      <button
        type="button"
        data-testid="goto-btn"
        onClick={() => controller.goToLine(2, 3)}
      >
        Go
      </button>
    </div>
  );
}

describe('useEditorController', () => {
  beforeEach(() => {
    useEditorStore.setState({
      tabs: [{ fileId: 'doc1', name: 'main.tex', path: 'main.tex' }],
      activeFileId: 'doc1',
      cachedStates: {},
    });
  });

  it('initializes EditorView and calculates document stats', () => {
    render(<TestEditorComponent fileId="doc1" initialValue={'Hello World\nSecond line'} />);

    expect(screen.getByTestId('cm-container')).toBeInTheDocument();
    expect(screen.getByTestId('words-display')).toHaveTextContent('4');
    expect(screen.getByTestId('pos-display')).toHaveTextContent('1:1');
  });

  it('navigates line and column via goToLine', () => {
    render(<TestEditorComponent fileId="doc1" initialValue={'Line 1\nLine 2 content\nLine 3'} />);

    const btn = screen.getByTestId('goto-btn');
    act(() => {
      btn.click();
    });

    expect(screen.getByTestId('pos-display')).toHaveTextContent('2:3');
  });

  it('switches document state cleanly when fileId changes', () => {
    const { rerender } = render(
      <TestEditorComponent fileId="doc1" initialValue="Content in doc 1" />,
    );
    expect(screen.getByTestId('words-display')).toHaveTextContent('4');

    // Switch to doc2
    rerender(<TestEditorComponent fileId="doc2" initialValue="Different content in second document" />);
    expect(screen.getByTestId('words-display')).toHaveTextContent('5');

    // Switch back to doc1 (cached state)
    rerender(<TestEditorComponent fileId="doc1" initialValue="Content in doc 1" />);
    expect(screen.getByTestId('words-display')).toHaveTextContent('4');
  });
});
