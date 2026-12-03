import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { AiPanel } from '@/components/editor/ai-panel';

describe('AiPanel Component', () => {
  it('renders collapsed composer bar by default (~56px)', () => {
    render(<AiPanel isExpanded={false} onToggleExpand={vi.fn()} />);

    expect(screen.getByTestId('ai-panel')).toBeInTheDocument();
    expect(screen.getByTestId('ai-composer-bar')).toBeInTheDocument();
    expect(screen.getByTestId('ai-prompt-input')).toBeInTheDocument();
    expect(screen.getByTestId('ai-add-context-button')).toBeInTheDocument();
    expect(screen.getByTestId('ai-model-selector')).toBeInTheDocument();
    expect(screen.getByTestId('ai-voice-button')).toBeInTheDocument();
    expect(screen.getByTestId('ai-send-button')).toBeInTheDocument();
    expect(screen.getByTestId('expand-ai-panel-button')).toBeInTheDocument();

    // Expanded header should not be present
    expect(screen.queryByTestId('ai-panel-header')).not.toBeInTheDocument();
  });

  it('renders expanded thread header and quick chips when isExpanded is true', () => {
    render(<AiPanel isExpanded={true} onToggleExpand={vi.fn()} />);

    expect(screen.getByTestId('ai-panel-header')).toBeInTheDocument();
    expect(screen.getByText('Texly AI Assistant')).toBeInTheDocument();
    expect(screen.getByText('Explain Errors')).toBeInTheDocument();
    expect(screen.getByText('Generate Table')).toBeInTheDocument();
    expect(screen.getByText('BibTeX Template')).toBeInTheDocument();
    expect(screen.getByTestId('collapse-ai-panel-button')).toBeInTheDocument();
  });

  it('allows model selection via dropdown', () => {
    render(<AiPanel isExpanded={false} onToggleExpand={vi.fn()} />);

    const modelSelector = screen.getByTestId('ai-model-selector');
    fireEvent.click(modelSelector);

    const dropdown = screen.getByTestId('ai-model-dropdown');
    expect(dropdown).toBeInTheDocument();
    expect(within(dropdown).getByText('NVIDIA Nemotron 3.5 Super VL (Free)')).toBeInTheDocument();
    expect(within(dropdown).getByText('NVIDIA Nemotron 3 Ultra 550B (Free)')).toBeInTheDocument();

    // Select Nemotron 3 Ultra 550B
    fireEvent.click(within(dropdown).getByText('NVIDIA Nemotron 3 Ultra 550B (Free)'));
    expect(modelSelector).toHaveTextContent('NVIDIA Nemotron 3 Ultra 550B (Free)');
  });

  it('submits prompt and triggers onSendMessage', () => {
    const onSendMessage = vi.fn();
    render(<AiPanel isExpanded={true} onToggleExpand={vi.fn()} onSendMessage={onSendMessage} />);

    const input = screen.getByTestId('ai-prompt-input');
    fireEvent.change(input, { target: { value: 'How do I add a matrix in LaTeX?' } });

    const sendBtn = screen.getByTestId('ai-send-button');
    fireEvent.click(sendBtn);

    expect(onSendMessage).toHaveBeenCalledWith('How do I add a matrix in LaTeX?');
    expect(input).toHaveValue('');
  });

  it('handles Mod-J keyboard shortcut to toggle expand', () => {
    const onToggleExpand = vi.fn();
    render(<AiPanel isExpanded={false} onToggleExpand={onToggleExpand} />);

    fireEvent.keyDown(window, { key: 'j', ctrlKey: true });
    expect(onToggleExpand).toHaveBeenCalled();
  });
});

