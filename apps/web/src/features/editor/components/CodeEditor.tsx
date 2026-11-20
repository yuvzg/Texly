'use client';

import React, { useRef, useImperativeHandle, forwardRef } from 'react';
import type { EditorView } from '@codemirror/view';
import type { CompilationDiagnostic } from '@texly/shared';
import {
  useEditorController,
  type EditorControllerHandle,
} from '../hooks/useEditorController';
import type { TransactionOrigin } from '../extensions/transaction-annotations';
import type { DocumentStats } from '../services/editor-service';
import { cn } from '@/lib/utils';

export interface CodeEditorProps {
  fileId?: string | null | undefined;
  value: string;
  onChange?: ((val: string, origin: TransactionOrigin) => void) | undefined;
  diagnostics?: CompilationDiagnostic[] | undefined;
  readOnly?: boolean | undefined;
  lineWrapping?: boolean | undefined;
  onSave?: (() => void) | undefined;
  onCompile?: (() => void) | undefined;
  onCursorChange?: ((pos: { line: number; ch: number }) => void) | undefined;
  onStatsChange?: ((stats: DocumentStats) => void) | undefined;
  className?: string | undefined;
  placeholder?: string | undefined;
}

export interface CodeEditorHandle {
  goToLine: (line: number, column?: number) => void;
  focus: () => void;
  getView: () => EditorView | null;
  getCursorPos: () => { line: number; ch: number };
  getStats: () => DocumentStats;
  setContent: (newContent: string, origin?: TransactionOrigin) => void;
}

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  function CodeEditor(props, ref) {
    const {
      fileId,
      value,
      onChange,
      diagnostics = [],
      readOnly = false,
      lineWrapping = true,
      onSave,
      onCompile,
      onCursorChange,
      onStatsChange,
      className,
    } = props;

    const containerRef = useRef<HTMLDivElement>(null);

    const controller: EditorControllerHandle = useEditorController(containerRef, {
      fileId,
      initialValue: value,
      readOnly,
      lineWrapping,
      diagnostics,
      onChange,
      onSave,
      onCompile,
      onCursorChange,
      onStatsChange,
    });

    useImperativeHandle(
      ref,
      () => ({
        goToLine: controller.goToLine,
        focus: controller.focus,
        getView: controller.getView,
        getCursorPos: () => controller.cursorPos,
        getStats: () => controller.stats,
        setContent: controller.setContent,
      }),
      [controller],
    );

    return (
      <div
        ref={containerRef}
        data-testid="codemirror-editor-container"
        className={cn(
          'w-full h-full relative overflow-hidden bg-[#050807]',
          className,
        )}
      />
    );
  },
);

