import { z } from 'zod';
import { EditOpSchema, type AIScope, type AIValidationResult, type EditOp } from '@texly/shared';
import { applyEdits, type EditOp as LLMEditOp } from '@texly/llm';
import { validateProposal, type SelectionRange } from '@texly/latex';

export function offsetsToSelectionRange(
  content: string,
  from: number,
  to: number,
): SelectionRange {
  const clampedFrom = Math.max(0, Math.min(from, content.length));
  const clampedTo = Math.max(clampedFrom, Math.min(to, content.length));

  const beforeFrom = content.slice(0, clampedFrom).split('\n');
  const beforeTo = content.slice(0, clampedTo).split('\n');

  return {
    startLine: beforeFrom.length,
    startCol: (beforeFrom[beforeFrom.length - 1]?.length ?? 0) + 1,
    endLine: beforeTo.length,
    endCol: (beforeTo[beforeTo.length - 1]?.length ?? 0) + 1,
  };
}

export function validateStoredEditOps(rawOps: unknown): EditOp[] {
  const parsed = z.array(EditOpSchema).max(40).safeParse(rawOps);
  if (!parsed.success) {
    throw new Error(`Stored edit operations failed schema validation: ${parsed.error.message}`);
  }
  return parsed.data;
}

export type FlexibleEditOp<T = EditOp> = T extends unknown
  ? Omit<T, 'id'> & { id?: string | undefined }
  : never;

export function toLLMEdits(edits: readonly FlexibleEditOp[]): LLMEditOp[] {
  return edits.map((e, i) => ({
    ...e,
    id: e.id ?? `op-${i + 1}`,
  })) as LLMEditOp[];
}

export function applyAndValidateEdits(params: {
  baseContent: string;
  edits: readonly FlexibleEditOp[];
  scope: AIScope;
  engine: 'pdflatex' | 'xelatex' | 'lualatex';
}) {
  const scopeRange =
    params.scope.kind === 'selection'
      ? { startOffset: params.scope.from, endOffset: params.scope.to }
      : undefined;

  const editOptions = scopeRange
    ? { scope: 'selection' as const, scopeRange }
    : undefined;

  const editResult = applyEdits(params.baseContent, toLLMEdits(params.edits), editOptions);

  const selectionRange =
    params.scope.kind === 'selection'
      ? offsetsToSelectionRange(params.baseContent, params.scope.from, params.scope.to)
      : undefined;

  const validationReport = validateProposal({
    baseContent: params.baseContent,
    proposedContent: editResult.proposedContent,
    engine: params.engine,
    scope: params.scope.kind === 'selection' ? 'selection' : 'file',
    ...(selectionRange ? { selectionRange } : {}),
  });

  const validationResults: AIValidationResult[] = validationReport.issues.map((issue) => ({
    severity: issue.severity,
    code: issue.code,
    message: issue.message,
  }));

  return {
    editResult,
    validationReport,
    validationResults,
  };
}
