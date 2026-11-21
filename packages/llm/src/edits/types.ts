import type { EditOp } from '../schemas/index.js';
import type { LLMAnchorError } from '../errors/index.js';

export interface ScopeRange {
  startOffset?: number | undefined;
  endOffset?: number | undefined;
  startLine?: number | undefined;
  endLine?: number | undefined;
}

export interface ApplyEditsOptions {
  scope?: 'file' | 'selection' | 'section' | undefined;
  scopeRange?: ScopeRange | undefined;
  maxDeletionRatio?: number | undefined; // Default 0.25 (25%)
  maxSingleAnchorRatio?: number | undefined; // Default 0.60 (60%)
  normalizeCrlf?: boolean | undefined; // Default true
}

export interface ResolvedEdit {
  op: EditOp;
  startOffset: number;
  endOffset: number;
  anchor: string;
  replacementText: string;
}

export interface AppliedEditMetadata {
  id: string;
  op: EditOp['op'];
  startOffset: number;
  endOffset: number;
  anchor: string;
  charactersAdded: number;
  charactersRemoved: number;
}

export interface DiffStats {
  added: number;
  removed: number;
  hunks: number;
}

export interface ApplyEditsResult {
  success: boolean;
  proposedContent: string;
  appliedEdits: AppliedEditMetadata[];
  diffStats: DiffStats;
  errors?: LLMAnchorError[] | undefined;
}

