import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { EditorTabs } from '../components/EditorTabs';
import { useEditorStore } from '../stores/editor-slice';

describe('EditorTabs Component', () => {
  beforeEach(() => {
    useEditorStore.setState({
      tabs: [
        { fileId: 'f1', name: 'main.tex', path: 'main.tex' },
        { fileId: 'f2', name: 'intro.tex', path: 'chapters/intro.tex' },
      ],
      activeFileId: 'f1',
      cachedStates: {
        f1: { isDirty: false, cursor: { line: 1, ch: 1 }, scrollTop: 0 },
        f2: { isDirty: true, cursor: { line: 5, ch: 2 }, scrollTop: 10 },
      },
    });
  });

  it('renders all open tabs with active styling and main indicator', () => {
    render(<EditorTabs mainFileId="f1" />);

    expect(screen.getByText('main.tex')).toBeInTheDocument();
    expect(screen.getByText('intro.tex')).toBeInTheDocument();
    expect(screen.getByText('main')).toBeInTheDocument();
    expect(screen.getByTestId('dirty-indicator-f2')).toBeInTheDocument();
  });

  it('switches active tab when clicked', () => {
    render(<EditorTabs mainFileId="f1" />);

    const introTab = screen.getByTestId('tab-f2');
    fireEvent.click(introTab);

    expect(useEditorStore.getState().activeFileId).toBe('f2');
  });

  it('closes non-dirty tab directly on close button click', () => {
    render(<EditorTabs mainFileId="f1" />);

    const closeBtn = screen.getByTestId('close-tab-f1');
    fireEvent.click(closeBtn);

    const remainingTabs = useEditorStore.getState().tabs;
    expect(remainingTabs.find((t) => t.fileId === 'f1')).toBeUndefined();
  });

  it('prompts confirmation modal when closing dirty tab and discards on confirm', () => {
    render(<EditorTabs mainFileId="f1" />);

    const closeBtn = screen.getByTestId('close-tab-f2');
    fireEvent.click(closeBtn);

    // Confirmation dialog should appear
    expect(screen.getByTestId('unsaved-close-modal')).toBeInTheDocument();

    // Confirm discard
    fireEvent.click(screen.getByTestId('confirm-discard-button'));

    const remainingTabs = useEditorStore.getState().tabs;
    expect(remainingTabs.find((t) => t.fileId === 'f2')).toBeUndefined();
  });
});

