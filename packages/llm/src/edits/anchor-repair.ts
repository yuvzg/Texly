import type { EditOp } from '../schemas/index.js';
import type { LLMAnchorError } from '../errors/index.js';

export interface FailedEditDiagnostic {
  editId: string;
  op: EditOp['op'];
  anchor: string;
  errorReason: 'ANCHOR_NOT_FOUND' | 'ANCHOR_AMBIGUOUS' | 'ANCHOR_OUT_OF_SCOPE' | 'ANCHOR_OVERLAP';
  approximateLine?: number | undefined;
  nearbyContext?: string | undefined;
}

export interface AnchorRepairRequest {
  systemPrompt: string;
  userPrompt: string;
  diagnostics: FailedEditDiagnostic[];
  attempt: number;
}

export const MAX_REPAIR_ATTEMPTS = 1;

/**
 * Extracts nearby context (lines around approximate location or nearest match).
 */
export function extractNearbyContext(
  content: string,
  anchor: string,
  contextRadiusLines = 3,
): { line: number; context: string } {
  const lines = content.split('\n');

  // Attempt partial prefix match (first 10 chars)
  const prefix = anchor.trim().slice(0, 15);
  let bestLine = 1;

  if (prefix) {
    for (let i = 0; i < lines.length; i++) {
      if (lines[i]?.includes(prefix)) {
        bestLine = i + 1;
        break;
      }
    }
  }

  const startLineIdx = Math.max(0, bestLine - 1 - contextRadiusLines);
  const endLineIdx = Math.min(lines.length, bestLine + contextRadiusLines);

  const snippet = lines
    .slice(startLineIdx, endLineIdx)
    .map((l, idx) => `${startLineIdx + idx + 1}: ${l}`)
    .join('\n');

  return {
    line: bestLine,
    context: snippet,
  };
}

/**
 * Builds diagnostic metadata for a failed anchor.
 */
export function buildAnchorDiagnostic(
  content: string,
  error: LLMAnchorError,
  op: EditOp['op'],
): FailedEditDiagnostic {
  const { line, context } = extractNearbyContext(content, error.anchor);

  return {
    editId: error.editId,
    op,
    anchor: error.anchor,
    errorReason: error.code as FailedEditDiagnostic['errorReason'],
    approximateLine: line,
    nearbyContext: context,
  };
}

/**
 * Constructs a structured repair prompt request for an LLM to correct failed anchors.
 */
export function buildAnchorRepairRequest(
  originalUserPrompt: string,
  failedDiagnostics: FailedEditDiagnostic[],
  attempt = 1,
): AnchorRepairRequest {
  const systemPrompt = `You are a precise LaTeX document editing assistant.
Some of the edit operations you previously proposed could not be applied because their anchors failed matching.
Fix the anchors so they match the document text exactly.
Do not change the intent or content of the edits; only repair the anchors and occurrences.
Return your response in the standard JSON edit-operations format.`;

  const diagList = failedDiagnostics
    .map((d) => {
      let desc = `- Edit '${d.editId}' (${d.op}): ${d.errorReason}.\n  Anchor attempted: "${d.anchor}"`;
      if (d.approximateLine && d.nearbyContext) {
        desc += `\n  Nearby source context around line ${d.approximateLine}:\n${d.nearbyContext}`;
      }
      return desc;
    })
    .join('\n\n');

  const userPrompt = `The following edit anchors could not be resolved against the document:

${diagList}

Original user request:
"${originalUserPrompt}"

Please provide corrected edit operations with exact, unique anchors matching the document.`;

  return {
    systemPrompt,
    userPrompt,
    diagnostics: failedDiagnostics,
    attempt,
  };
}
