'use client';

import { useEffect, useRef, useState, useCallback, type RefObject } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { CompilationDiagnostic } from '@texly/shared';
import {
  buildEditorExtensions,
  calculateDocumentStats,
  type DocumentStats,
} from '../services/editor-service';
import { dispatchDiagnostics } from '../extensions/diagnostics';
import {
  transactionOriginAnnotation,
  getTransactionOrigin,
  type TransactionOrigin,
} from '../extensions/transaction-annotations';
import { useEditorStore } from '../stores/editor-slice';

export interface UseEditorControllerOptions {
  fileId?: string | null | undefined;
  initialValue?: string | undefined;
  readOnly?: boolean | undefined;
  lineWrapping?: boolean | undefined;
  diagnostics?: CompilationDiagnostic[] | undefined;
  onChange?: ((content: string, origin: TransactionOrigin) => void) | undefined;
  onSave?: (() => void) | undefined;
  onCompile?: (() => void) | undefined;
  onCursorChange?: ((pos: { line: number; ch: number }) => void) | undefined;
  onStatsChange?: ((stats: DocumentStats) => void) | undefined;
}

export interface EditorControllerHandle {
  goToLine: (line: number, column?: number) => void;
  focus: () => void;
  getView: () => EditorView | null;
  cursorPos: { line: number; ch: number };
  stats: DocumentStats;
  setContent: (newContent: string, origin?: TransactionOrigin) => void;
}

export function useEditorController(
  containerRef: RefObject<HTMLDivElement | null>,
  options: UseEditorControllerOptions,
): EditorControllerHandle {
  const {
    fileId,
    initialValue = '',
    readOnly = false,
    lineWrapping = true,
    diagnostics = [],
    onChange,
    onSave,
    onCompile,
  } = options;

  const viewRef = useRef<EditorView | null>(null);
  const activeFileIdRef = useRef<string | null>(fileId ?? null);
  const lastEmittedValueRef = useRef<string>(initialValue);
  const statesCache = useRef<Map<string, EditorState>>(new Map());

  // Compartments for dynamic reconfiguration
  const readOnlyCompartmentRef = useRef<Compartment>(new Compartment());
  const lineWrappingCompartmentRef = useRef<Compartment>(new Compartment());

  // Cursor & document statistics
  const [cursorPos, setCursorPos] = useState<{ line: number; ch: number }>({ line: 1, ch: 1 });
  const [stats, setStats] = useState<DocumentStats>(() => calculateDocumentStats(initialValue));

  // Keep callback refs fresh
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const onCompileRef = useRef(onCompile);
  onCompileRef.current = onCompile;
  const onCursorChangeRef = useRef(options.onCursorChange);
  onCursorChangeRef.current = options.onCursorChange;
  const onStatsChangeRef = useRef(options.onStatsChange);
  onStatsChangeRef.current = options.onStatsChange;

  // Save current view state before changing file
  const persistCurrentState = useCallback(() => {
    const view = viewRef.current;
    const currentId = activeFileIdRef.current;
    if (!view || !currentId) return;

    // Cache CodeMirror EditorState
    statesCache.current.set(currentId, view.state);

    // Persist view state in zustand store
    const line = view.state.doc.lineAt(view.state.selection.main.head);
    useEditorStore.getState().saveViewState(currentId, {
      cursor: { line: line.number, ch: view.state.selection.main.head - line.from + 1 },
      scrollTop: view.scrollDOM.scrollTop,
    });
  }, []);

  // Initialize CodeMirror instance once
  useEffect(() => {
    if (!containerRef.current) return;

    const readOnlyComp = readOnlyCompartmentRef.current;
    const lineWrappingComp = lineWrappingCompartmentRef.current;

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        const text = update.state.doc.toString();
        const origin = getTransactionOrigin(update.transactions);
        if (origin !== 'server-sync') {
          lastEmittedValueRef.current = text;
        }
        onChangeRef.current?.(text, origin);

        // Recalculate stats
        const sel = update.state.sliceDoc(
          update.state.selection.main.from,
          update.state.selection.main.to,
        );
        const updatedStats = calculateDocumentStats(text, sel);
        setStats(updatedStats);
        onStatsChangeRef.current?.(updatedStats);
      }

      if (update.selectionSet || update.docChanged) {
        const head = update.state.selection.main.head;
        const line = update.state.doc.lineAt(head);
        const newPos = {
          line: line.number,
          ch: head - line.from + 1,
        };
        setCursorPos(newPos);
        onCursorChangeRef.current?.(newPos);

        const sel = update.state.sliceDoc(
          update.state.selection.main.from,
          update.state.selection.main.to,
        );
        if (!update.docChanged) {
          const updatedStats = calculateDocumentStats(update.state.doc.toString(), sel);
          setStats(updatedStats);
          onStatsChangeRef.current?.(updatedStats);
        }
      }
    });

    const extensions = buildEditorExtensions({
      readOnlyCompartment: readOnlyComp,
      lineWrappingCompartment: lineWrappingComp,
      readOnly,
      lineWrapping,
      keymapConfig: {
        onSave: () => onSaveRef.current?.(),
        onCompile: () => onCompileRef.current?.(),
      },
      extraExtensions: [updateListener],
    });

    const state = EditorState.create({
      doc: initialValue,
      extensions,
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });

    viewRef.current = view;

    if (fileId) {
      statesCache.current.set(fileId, state);
    }

    return () => {
      persistCurrentState();
      view.destroy();
      viewRef.current = null;
    };
  }, []); // Run once on mount

  // Handle switching active file or content updates
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const prevFileId = activeFileIdRef.current;
    if (fileId !== prevFileId) {
      // 1. Persist previous file's state
      if (prevFileId) {
        statesCache.current.set(prevFileId, view.state);
        const line = view.state.doc.lineAt(view.state.selection.main.head);
        useEditorStore.getState().saveViewState(prevFileId, {
          cursor: { line: line.number, ch: view.state.selection.main.head - line.from + 1 },
          scrollTop: view.scrollDOM.scrollTop,
        });
      }

      // 2. Load or create target file's state
      activeFileIdRef.current = fileId ?? null;

      if (fileId && statesCache.current.has(fileId)) {
        const cached = statesCache.current.get(fileId)!;
        view.setState(cached);

        // Restore scroll position
        const storeCached = useEditorStore.getState().cachedStates[fileId];
        if (storeCached?.scrollTop !== undefined) {
          view.scrollDOM.scrollTop = storeCached.scrollTop;
        }
      } else {
        // Create new state for target document
        const extensions = buildEditorExtensions({
          readOnlyCompartment: readOnlyCompartmentRef.current,
          lineWrappingCompartment: lineWrappingCompartmentRef.current,
          readOnly,
          lineWrapping,
          keymapConfig: {
            onSave: () => onSaveRef.current?.(),
            onCompile: () => onCompileRef.current?.(),
          },
          extraExtensions: [
            EditorView.updateListener.of((update) => {
              if (update.docChanged) {
                const origin =
                  update.transactions
                    .map((tr) => tr.annotation(transactionOriginAnnotation))
                    .find((o) => o !== undefined) ?? 'user';
                const text = update.state.doc.toString();
                if (origin !== 'server-sync') {
                  lastEmittedValueRef.current = text;
                }
                onChangeRef.current?.(text, origin);
                const sel = update.state.sliceDoc(
                  update.state.selection.main.from,
                  update.state.selection.main.to,
                );
                const updatedStats = calculateDocumentStats(text, sel);
                setStats(updatedStats);
                onStatsChangeRef.current?.(updatedStats);
              }
              if (update.selectionSet || update.docChanged) {
                const head = update.state.selection.main.head;
                const line = update.state.doc.lineAt(head);
                const newPos = { line: line.number, ch: head - line.from + 1 };
                setCursorPos(newPos);
                onCursorChangeRef.current?.(newPos);
                const sel = update.state.sliceDoc(
                  update.state.selection.main.from,
                  update.state.selection.main.to,
                );
                if (!update.docChanged) {
                  const updatedStats = calculateDocumentStats(update.state.doc.toString(), sel);
                  setStats(updatedStats);
                  onStatsChangeRef.current?.(updatedStats);
                }
              }
            }),
          ],
        });

        const newState = EditorState.create({
          doc: initialValue,
          extensions,
        });

        view.setState(newState);
        if (fileId) {
          statesCache.current.set(fileId, newState);
        }
      }

      // Update cursor position & stats for new file
      const docText = view.state.doc.toString();
      lastEmittedValueRef.current = docText;
      const head = view.state.selection.main.head;
      const line = view.state.doc.lineAt(head);
      setCursorPos({
        line: line.number,
        ch: head - line.from + 1,
      });
      setStats(calculateDocumentStats(docText));
    } else {
      // Same file, check if external content changed without user typing (e.g. initial fetch or reload)
      const currentDoc = view.state.doc.toString();
      if (
        initialValue !== lastEmittedValueRef.current &&
        initialValue !== currentDoc &&
        !view.state.readOnly
      ) {
        lastEmittedValueRef.current = initialValue;
        // Replace document while preserving cursor position where possible
        view.dispatch({
          changes: { from: 0, to: currentDoc.length, insert: initialValue },
          annotations: transactionOriginAnnotation.of('server-sync'),
        });
        setStats(calculateDocumentStats(initialValue));
      }
    }
  }, [fileId, initialValue, readOnly, lineWrapping, persistCurrentState]);

  // Update readOnly compartment dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompartmentRef.current.reconfigure(EditorState.readOnly.of(readOnly)),
    });
  }, [readOnly]);

  // Update lineWrapping compartment dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: lineWrappingCompartmentRef.current.reconfigure(
        lineWrapping ? EditorView.lineWrapping : [],
      ),
    });
  }, [lineWrapping]);

  // Synchronize compilation diagnostics
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    dispatchDiagnostics(view, diagnostics);
  }, [diagnostics]);

  // Imperative goToLine implementation
  const goToLine = useCallback((line: number, column = 1) => {
    const view = viewRef.current;
    if (!view) return;

    const docLines = view.state.doc.lines;
    const targetLine = Math.min(Math.max(1, line), docLines);
    const lineObj = view.state.doc.line(targetLine);
    const col = Math.max(1, column);
    const pos = Math.min(lineObj.from + col - 1, lineObj.to);

    view.dispatch({
      selection: { anchor: pos, head: pos },
      scrollIntoView: true,
    });
    view.focus();
  }, []);

  const focus = useCallback(() => {
    viewRef.current?.focus();
  }, []);

  const setContent = useCallback(
    (newContent: string, origin: TransactionOrigin = 'programmatic') => {
      const view = viewRef.current;
      if (!view) return;
      const currentDoc = view.state.doc.toString();
      if (newContent !== currentDoc) {
        view.dispatch({
          changes: { from: 0, to: currentDoc.length, insert: newContent },
          annotations: transactionOriginAnnotation.of(origin),
        });
        setStats(calculateDocumentStats(newContent));
      }
    },
    [],
  );

  const getView = useCallback(() => viewRef.current, []);

  return {
    goToLine,
    focus,
    getView,
    cursorPos,
    stats,
    setContent,
  };
}
