'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Paperclip,
  Mic,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Bot,
  Check,
  HelpCircle,
  Code,
  FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface AiPanelProps {
  isExpanded: boolean;
  onToggleExpand: () => void;
  onCollapse?: (() => void) | undefined;
  className?: string | undefined;
  onSendMessage?: ((text: string) => void) | undefined;
}

const AI_MODELS = [
  { id: 'claude-3-5-sonnet', name: 'Claude 3.5 Sonnet', tag: 'Fast & Precise' },
  { id: 'gpt-4o', name: 'GPT-4o', tag: 'Balanced' },
  { id: 'gemini-1-5-pro', name: 'Gemini 1.5 Pro', tag: 'Long Context' },
] as const;

type AiModel = (typeof AI_MODELS)[number];
const DEFAULT_MODEL: AiModel = AI_MODELS[0];

export function AiPanel({
  isExpanded,
  onToggleExpand,
  onCollapse,
  className = '',
  onSendMessage,
}: AiPanelProps) {
  const [selectedModel, setSelectedModel] = useState<AiModel>(DEFAULT_MODEL);
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [inputPrompt, setInputPrompt] = useState('');
  const [isMicActive, setIsMicActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Shortcut Mod-J to toggle AI panel
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'j' || e.key === 'J')) {
        e.preventDefault();
        onToggleExpand();
        if (!isExpanded) {
          setTimeout(() => inputRef.current?.focus(), 100);
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExpanded, onToggleExpand]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputPrompt.trim()) return;
    onSendMessage?.(inputPrompt);
    setInputPrompt('');
    if (!isExpanded) {
      onToggleExpand();
    }
  };

  const handleQuickPrompt = (prompt: string) => {
    setInputPrompt(prompt);
    inputRef.current?.focus();
    if (!isExpanded) {
      onToggleExpand();
    }
  };

  return (
    <div
      className={cn(
        'flex flex-col bg-[#070D0B] border-t border-[#003D30]/50 select-none overflow-hidden transition-all',
        className,
      )}
      data-testid="ai-panel"
    >
      {/* Expanded Header */}
      {isExpanded && (
        <div
          className="h-10 px-3 bg-[#0A120E] border-b border-[#003D30]/40 flex items-center justify-between text-xs shrink-0"
          data-testid="ai-panel-header"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#00D69A]" />
            <span className="font-semibold text-zinc-200">Texly AI Assistant</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#003D30] text-[#00D69A] border border-[#00D69A]/20 font-mono">
              {selectedModel.name}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-[10px] text-zinc-500 font-mono mr-2 hidden sm:inline">
              Mod-J to close
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={onCollapse || onToggleExpand}
              className="h-7 w-7 p-0 text-zinc-400 hover:text-zinc-200 hover:bg-[#003D30]/40"
              title="Collapse AI Panel (Mod-J)"
              aria-label="Collapse AI panel"
              data-testid="collapse-ai-panel-button"
            >
              <ChevronDown className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Expanded Thread Body */}
      {isExpanded && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs scrollbar-thin">
          {/* Welcome / System Card */}
          <div className="p-3 rounded-lg bg-[#0D1915] border border-[#003D30]/60 space-y-2">
            <div className="flex items-center gap-2 text-[#00D69A] font-medium">
              <Bot className="h-4 w-4" />
              <span>How can I assist your LaTeX project today?</span>
            </div>
            <p className="text-zinc-400 text-[11px] leading-relaxed">
              Ask questions about LaTeX syntax, request mathematical equation derivations, generate
              formatted tables, or let me diagnose compilation errors.
            </p>

            {/* Quick Action Chips */}
            <div className="pt-1 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleQuickPrompt('Explain any errors in my latest compilation')}
                className="px-2 py-1 rounded-md bg-[#003D30]/40 hover:bg-[#003D30] text-[#00D69A] border border-[#00D69A]/20 transition-colors text-[10px] cursor-pointer flex items-center gap-1"
              >
                <HelpCircle className="h-3 w-3" /> Explain Errors
              </button>
              <button
                type="button"
                onClick={() => handleQuickPrompt('Generate a clean LaTeX tabularx layout')}
                className="px-2 py-1 rounded-md bg-[#003D30]/40 hover:bg-[#003D30] text-[#00D69A] border border-[#00D69A]/20 transition-colors text-[10px] cursor-pointer flex items-center gap-1"
              >
                <Code className="h-3 w-3" /> Generate Table
              </button>
              <button
                type="button"
                onClick={() => handleQuickPrompt('Add bibliography BibTeX entry')}
                className="px-2 py-1 rounded-md bg-[#003D30]/40 hover:bg-[#003D30] text-[#00D69A] border border-[#00D69A]/20 transition-colors text-[10px] cursor-pointer flex items-center gap-1"
              >
                <FileText className="h-3 w-3" /> BibTeX Template
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Composer Bar (~56px high) */}
      <div
        className={cn(
          'p-2 bg-[#0A120E] flex items-center gap-2 shrink-0 border-t border-[#003D30]/30',
          !isExpanded && 'h-14',
        )}
        data-testid="ai-composer-bar"
      >
        <form onSubmit={handleSubmit} className="flex-1 flex items-center gap-1.5">
          {/* Attachments / Context (+) button */}
          <button
            type="button"
            className="h-8 w-8 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-200 hover:bg-[#003D30]/40 transition-colors cursor-pointer shrink-0"
            title="Attach Document Context / Reference Files"
            aria-label="Add context"
            data-testid="ai-add-context-button"
          >
            <Paperclip className="h-4 w-4" />
          </button>

          {/* Model Selector Dropdown Trigger */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsModelMenuOpen((prev) => !prev)}
              className="h-8 px-2 rounded-md bg-[#0D1915] border border-[#003D30] hover:border-[#00D69A]/40 text-zinc-300 text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer"
              title="Select AI Model"
              data-testid="ai-model-selector"
            >
              <span className="truncate max-w-[85px] sm:max-w-[120px]">{selectedModel.name}</span>
              <ChevronDown className="h-3 w-3 text-zinc-400" />
            </button>

            {isModelMenuOpen && (
              <div
                className="absolute bottom-full left-0 mb-1 w-48 bg-[#0A120E] border border-[#003D30] rounded-md shadow-2xl py-1 z-40 text-xs animate-in fade-in"
                data-testid="ai-model-dropdown"
              >
                {AI_MODELS.map((model) => (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => {
                      setSelectedModel(model);
                      setIsModelMenuOpen(false);
                    }}
                    className="w-full px-2.5 py-1.5 flex items-center justify-between text-left hover:bg-[#003D30]/40 transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="font-medium text-zinc-200">{model.name}</div>
                      <div className="text-[10px] text-zinc-500">{model.tag}</div>
                    </div>
                    {selectedModel.id === model.id && (
                      <Check className="h-3.5 w-3.5 text-[#00D69A]" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Prompt Input Field */}
          <div className="relative flex-1">
            <input
              ref={inputRef}
              type="text"
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              placeholder={
                isExpanded
                  ? 'Ask anything about this document...'
                  : 'Ask anything... (Mod-J to expand)'
              }
              className="w-full h-8 px-3 rounded-md bg-[#050807] border border-[#003D30] focus:border-[#00D69A] focus:outline-none text-xs text-zinc-200 placeholder:text-zinc-500 transition-colors"
              data-testid="ai-prompt-input"
            />
          </div>

          {/* Voice Input Button */}
          <button
            type="button"
            onClick={() => setIsMicActive((prev) => !prev)}
            className={cn(
              'h-8 w-8 rounded-md flex items-center justify-center transition-colors cursor-pointer shrink-0',
              isMicActive
                ? 'bg-red-500/20 text-red-400'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#003D30]/40',
            )}
            title="Voice Input (Dictation)"
            aria-label="Voice input"
            data-testid="ai-voice-button"
          >
            <Mic className="h-4 w-4" />
          </button>

          {/* Send Button */}
          <button
            type="submit"
            disabled={!inputPrompt.trim()}
            className={cn(
              'h-8 w-8 rounded-md flex items-center justify-center transition-colors cursor-pointer shrink-0',
              inputPrompt.trim()
                ? 'bg-[#00D69A] text-[#050807] hover:bg-[#00BF89] shadow-[0_0_10px_rgba(0,214,154,0.3)]'
                : 'bg-[#0D1915] text-zinc-600 cursor-not-allowed',
            )}
            title="Send prompt"
            aria-label="Send prompt"
            data-testid="ai-send-button"
          >
            <ArrowUp className="h-4 w-4" />
          </button>

          {/* Toggle Expand Button (in collapsed bar) */}
          {!isExpanded && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="h-8 w-8 rounded-md flex items-center justify-center text-zinc-400 hover:text-[#00D69A] hover:bg-[#003D30]/40 transition-colors cursor-pointer shrink-0"
              title="Expand AI Assistant (Mod-J)"
              aria-label="Expand AI assistant"
              data-testid="expand-ai-panel-button"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
