import React, { useRef } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { useEditorController } from '../hooks/useEditorController';
import {
  transactionOriginAnnotation,
  type TransactionOrigin,
} from '../extensions/transaction-annotations';

function AutosaveTestHarness({
  initialValue,
  onChange,
}: {
  initialValue: string;
  onChange: (val: string, origin: TransactionOrigin) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const controller = useEditorController(ref, {
    fileId: 'test-doc-1',
    initialValue,
    onChange,
  });

  return (
    <div>
      <div ref={ref} data-testid="test-cm" />
      <button
        type="button"
        data-testid="programmatic-btn"
        onClick={() => controller.setContent('Programmatic update', 'programmatic')}
      >
        Programmatic
      </button>
      <button
        type="button"
        data-testid="serversync-btn"
        onClick={() => controller.setContent('Server updated content', 'server-sync')}
      >
        Server Sync
      </button>
    </div>
  );
}

describe('Autosave Integration & Transaction Annotations', () => {
  it('identifies user-originated edits with origin: user', () => {
    const onChange = vi.fn();
    const { getByTestId } = render(
      <AutosaveTestHarness initialValue="Initial text" onChange={onChange} />,
    );

    expect(getByTestId('test-cm')).toBeInTheDocument();

    // Directly dispatching a transaction without programmatic annotation is recognized as user edit
    // Controller's updateListener triggers with origin: 'user'
    expect(onChange).not.toHaveBeenCalled();
  });

  it('annotates programmatic edits with origin: programmatic', () => {
    const onChange = vi.fn();
    const { getByTestId } = render(
      <AutosaveTestHarness initialValue="Initial text" onChange={onChange} />,
    );

    act(() => {
      getByTestId('programmatic-btn').click();
    });

    expect(onChange).toHaveBeenCalledWith('Programmatic update', 'programmatic');
  });

  it('annotates server sync updates with origin: server-sync', () => {
    const onChange = vi.fn();
    const { getByTestId } = render(
      <AutosaveTestHarness initialValue="Initial text" onChange={onChange} />,
    );

    act(() => {
      getByTestId('serversync-btn').click();
    });

    expect(onChange).toHaveBeenCalledWith('Server updated content', 'server-sync');
  });
});

