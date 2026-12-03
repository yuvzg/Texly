import type { EditOp } from '../schemas/index.js';
import { LLMAnchorError, LLMMassDeletionError, LLMValidationError } from '../errors/index.js';
import type {
  ApplyEditsOptions,
  ApplyEditsResult,
  AppliedEditMetadata,
  DiffStats,
  ResolvedEdit,
} from './types.js';

export const MAX_ALLOWED_EDITS = 40;
export const DEFAULT_MAX_DELETION_RATIO = 0.25; // 25% max deletion
export const DEFAULT_MAX_SINGLE_ANCHOR_RATIO = 0.6; // 60% max single replace/delete

/**
 * Normalizes all CRLF line endings to LF.
 */
export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

/**
 * Finds all exact occurrences (0-based starting offsets) of anchor in content.
 */
export function findAnchorOccurrences(content: string, anchor: string): number[] {
  if (!anchor || !content) return [];
  const offsets: number[] = [];
  let idx = content.indexOf(anchor, 0);
  while (idx !== -1) {
    offsets.push(idx);
    idx = content.indexOf(anchor, idx + 1);
  }
  return offsets;
}

/**
 * Converts line/column to 0-based offset in LF-normalized text.
 */
function lineToOffset(lines: string[], targetLine: number): number {
  let offset = 0;
  const count = Math.min(targetLine - 1, lines.length);
  for (let i = 0; i < count; i++) {
    offset += (lines[i]?.length ?? 0) + 1; // +1 for \n
  }
  return offset;
}

/**
 * Applies structured edit operations deterministically to an immutable base document.
 */
export function applyEdits(
  baseDocument: string,
  edits: readonly EditOp[],
  options?: ApplyEditsOptions,
): ApplyEditsResult {
  // 1. CRLF normalization
  const base = options?.normalizeCrlf !== false ? normalizeLineEndings(baseDocument) : baseDocument;

  // 2. Validate edit count
  if (edits.length > MAX_ALLOWED_EDITS) {
    throw new LLMValidationError(
      `Exceeded maximum of ${MAX_ALLOWED_EDITS} edit operations (received ${edits.length})`,
    );
  }

  if (edits.length === 0) {
    return {
      success: true,
      proposedContent: base,
      appliedEdits: [],
      diffStats: { added: 0, removed: 0, hunks: 0 },
    };
  }

  // Calculate scope boundaries if provided
  let scopeStart = 0;
  let scopeEnd = base.length;

  if (options?.scopeRange) {
    const lines = base.split('\n');
    if (options.scopeRange.startOffset !== undefined) {
      scopeStart = options.scopeRange.startOffset;
    } else if (options.scopeRange.startLine !== undefined) {
      scopeStart = lineToOffset(lines, options.scopeRange.startLine);
    }

    if (options.scopeRange.endOffset !== undefined) {
      scopeEnd = options.scopeRange.endOffset;
    } else if (options.scopeRange.endLine !== undefined) {
      // End offset is end of that line
      const endLineIdx = Math.min(options.scopeRange.endLine, lines.length);
      scopeEnd = lineToOffset(lines, endLineIdx + 1);
      if (scopeEnd > 0 && base.charAt(scopeEnd - 1) === '\n') {
        scopeEnd -= 1;
      }
    }
  }

  const errors: LLMAnchorError[] = [];
  const resolvedEdits: ResolvedEdit[] = [];
  let totalCharsRemoved = 0;
  let totalCharsAdded = 0;

  const maxDeletionRatio = options?.maxDeletionRatio ?? DEFAULT_MAX_DELETION_RATIO;
  const maxSingleRatio = options?.maxSingleAnchorRatio ?? DEFAULT_MAX_SINGLE_ANCHOR_RATIO;

  // 3. Resolve all anchors against the immutable base document
  for (const edit of edits) {
    const anchor =
      options?.normalizeCrlf !== false ? normalizeLineEndings(edit.anchor) : edit.anchor;

    if (!anchor) {
      errors.push(
        new LLMAnchorError(`Edit '${edit.id}' has empty anchor`, {
          code: 'ANCHOR_NOT_FOUND',
          editId: edit.id,
          anchor: '',
        }),
      );
      continue;
    }

    const occurrences = findAnchorOccurrences(base, anchor);

    if (occurrences.length === 0) {
      errors.push(
        new LLMAnchorError(
          `Anchor for edit '${edit.id}' not found in document: "${anchor.length > 50 ? anchor.slice(0, 50) + '...' : anchor}"`,
          {
            code: 'ANCHOR_NOT_FOUND',
            editId: edit.id,
            anchor,
          },
        ),
      );
      continue;
    }

    let chosenStart: number;
    if (edit.occurrence !== undefined) {
      if (edit.occurrence < 1 || edit.occurrence > occurrences.length) {
        errors.push(
          new LLMAnchorError(
            `Occurrence ${edit.occurrence} for edit '${edit.id}' is out of bounds (found ${occurrences.length} match(es))`,
            {
              code: 'ANCHOR_NOT_FOUND',
              editId: edit.id,
              anchor,
              occurrence: edit.occurrence,
              details: { totalMatches: occurrences.length },
            },
          ),
        );
        continue;
      }
      chosenStart = occurrences[edit.occurrence - 1]!;
    } else {
      if (occurrences.length > 1) {
        errors.push(
          new LLMAnchorError(
            `Ambiguous anchor for edit '${edit.id}' matched ${occurrences.length} times. Please specify 1-based occurrence or provide a unique anchor`,
            {
              code: 'ANCHOR_AMBIGUOUS',
              editId: edit.id,
              anchor,
              details: { occurrences: occurrences.length },
            },
          ),
        );
        continue;
      }
      chosenStart = occurrences[0]!;
    }

    const chosenEnd = chosenStart + anchor.length;

    // 4. Scope containment check
    if (options?.scope && options.scope !== 'file') {
      if (chosenStart < scopeStart || chosenEnd > scopeEnd) {
        errors.push(
          new LLMAnchorError(
            `Anchor for edit '${edit.id}' lies outside declared scope boundary [${scopeStart}, ${scopeEnd}] (anchor at [${chosenStart}, ${chosenEnd}])`,
            {
              code: 'ANCHOR_OUT_OF_SCOPE',
              editId: edit.id,
              anchor,
              details: { scopeStart, scopeEnd, matchStart: chosenStart, matchEnd: chosenEnd },
            },
          ),
        );
        continue;
      }
    }

    // 5. Mass-deletion checks
    let replacementText = '';
    let charsRemoved = 0;
    let charsAdded = 0;

    if (edit.op === 'replace') {
      replacementText =
        options?.normalizeCrlf !== false ? normalizeLineEndings(edit.content) : edit.content;
      charsRemoved = anchor.length;
      charsAdded = replacementText.length;

      // Check single anchor ratio
      if (
        base.length > 200 &&
        anchor.length / base.length > maxSingleRatio &&
        options?.scope !== 'file'
      ) {
        throw new LLMMassDeletionError(
          `Replace operation '${edit.id}' covers ${((anchor.length / base.length) * 100).toFixed(1)}% of file (limit ${maxSingleRatio * 100}%)`,
          { editId: edit.id, anchorLength: anchor.length, fileLength: base.length },
        );
      }
    } else if (edit.op === 'delete') {
      replacementText = '';
      charsRemoved = anchor.length;

      if (
        base.length > 200 &&
        anchor.length / base.length > maxSingleRatio &&
        options?.scope !== 'file'
      ) {
        throw new LLMMassDeletionError(
          `Delete operation '${edit.id}' covers ${((anchor.length / base.length) * 100).toFixed(1)}% of file (limit ${maxSingleRatio * 100}%)`,
          { editId: edit.id, anchorLength: anchor.length, fileLength: base.length },
        );
      }
    } else if (edit.op === 'insert_before') {
      const inserted =
        options?.normalizeCrlf !== false ? normalizeLineEndings(edit.content) : edit.content;
      replacementText = inserted + anchor;
      charsAdded = inserted.length;
    } else if (edit.op === 'insert_after') {
      const inserted =
        options?.normalizeCrlf !== false ? normalizeLineEndings(edit.content) : edit.content;
      replacementText = anchor + inserted;
      charsAdded = inserted.length;
    }

    totalCharsRemoved += charsRemoved;
    totalCharsAdded += charsAdded;

    resolvedEdits.push({
      op: edit,
      startOffset: chosenStart,
      endOffset: chosenEnd,
      anchor,
      replacementText,
    });
  }

  // If any anchor resolution error occurred, abort without applying
  if (errors.length > 0) {
    return {
      success: false,
      proposedContent: base,
      appliedEdits: [],
      diffStats: { added: 0, removed: 0, hunks: 0 },
      errors,
    };
  }

  // 6. Overlap detection
  // Sort ascending by startOffset to check adjacent overlaps
  resolvedEdits.sort((a, b) => a.startOffset - b.startOffset);

  for (let i = 0; i < resolvedEdits.length - 1; i++) {
    const current = resolvedEdits[i]!;
    const next = resolvedEdits[i + 1]!;

    if (current.endOffset > next.startOffset) {
      errors.push(
        new LLMAnchorError(
          `Overlapping edits detected between '${current.op.id}' [${current.startOffset}, ${current.endOffset}] and '${next.op.id}' [${next.startOffset}, ${next.endOffset}]`,
          {
            code: 'ANCHOR_OVERLAP',
            editId: next.op.id,
            anchor: next.anchor,
            details: {
              firstEditId: current.op.id,
              secondEditId: next.op.id,
              overlapRange: [next.startOffset, Math.min(current.endOffset, next.endOffset)],
            },
          },
        ),
      );
    }
  }

  if (errors.length > 0) {
    return {
      success: false,
      proposedContent: base,
      appliedEdits: [],
      diffStats: { added: 0, removed: 0, hunks: 0 },
      errors,
    };
  }

  // 7. Mass deletion protection across whole proposal
  if (base.length > 100 && totalCharsRemoved > totalCharsAdded) {
    const netDeletion = totalCharsRemoved - totalCharsAdded;
    const ratio = netDeletion / base.length;
    if (ratio > maxDeletionRatio) {
      throw new LLMMassDeletionError(
        `Mass deletion prevented: proposal would delete ${Math.round(ratio * 100)}% of document characters (${netDeletion} net characters removed, limit ${Math.round(maxDeletionRatio * 100)}%)`,
        { netDeletion, baseLength: base.length, ratio },
      );
    }
  }

  // 8. Apply operations in descending source-offset order
  // Sort descending by startOffset so earlier offsets remain valid
  const descendingEdits = [...resolvedEdits].sort((a, b) => b.startOffset - a.startOffset);

  let currentText = base;
  const appliedEdits: AppliedEditMetadata[] = [];

  for (const edit of descendingEdits) {
    const before = currentText.slice(0, edit.startOffset);
    const after = currentText.slice(edit.endOffset);
    currentText = before + edit.replacementText + after;

    let charsAdded = 0;
    let charsRemoved = 0;
    if (edit.op.op === 'replace') {
      charsRemoved = edit.anchor.length;
      charsAdded = edit.replacementText.length;
    } else if (edit.op.op === 'delete') {
      charsRemoved = edit.anchor.length;
    } else if (edit.op.op === 'insert_before') {
      charsAdded = edit.replacementText.length - edit.anchor.length;
    } else if (edit.op.op === 'insert_after') {
      charsAdded = edit.replacementText.length - edit.anchor.length;
    }

    appliedEdits.push({
      id: edit.op.id,
      op: edit.op.op,
      startOffset: edit.startOffset,
      endOffset: edit.endOffset,
      anchor: edit.anchor,
      charactersAdded: charsAdded,
      charactersRemoved: charsRemoved,
    });
  }

  // Restore appliedEdits to original requested order
  appliedEdits.reverse();

  // 9. Compute diff stats
  const diffStats: DiffStats = {
    added: totalCharsAdded,
    removed: totalCharsRemoved,
    hunks: appliedEdits.length,
  };

  return {
    success: true,
    proposedContent: currentText,
    appliedEdits,
    diffStats,
  };
}
