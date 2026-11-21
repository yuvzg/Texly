import type { PromptBuilderOptions, BuiltPrompt } from './types.js';
import { getSystemPrompt } from './system-prompts.js';

/**
 * Builds versioned, deterministic prompts for structured LaTeX edits.
 */
export function buildPrompt(options: PromptBuilderOptions): BuiltPrompt {
  const version = options.version ?? 'v1';
  const systemPrompt = getSystemPrompt(version);

  const parts: string[] = [];

  // 1. Document Context with clear XML delimiters
  const doc = options.document;
  let docHeader = `<document path="${doc.path}" revision="${doc.revision}"`;
  if (doc.scope) {
    docHeader += ` scope="${doc.scope}"`;
  }
  if (doc.selectionRange) {
    docHeader += ` lines="${doc.selectionRange.startLine}-${doc.selectionRange.endLine}"`;
  }
  docHeader += '>';

  parts.push(`${docHeader}\n${doc.content}\n</document>`);

  // 2. Supplemental context
  const ctx = options.context;
  if (ctx) {
    if (ctx.preamble) {
      parts.push(`<preamble>\n${ctx.preamble}\n</preamble>`);
    }

    if (ctx.diagnostics && ctx.diagnostics.length > 0) {
      parts.push(`<diagnostics>\n${ctx.diagnostics.join('\n')}\n</diagnostics>`);
    }

    if (ctx.outline && ctx.outline.length > 0) {
      parts.push(`<outline>\n${ctx.outline.join('\n')}\n</outline>`);
    }

    if (ctx.bibKeys && ctx.bibKeys.length > 0) {
      parts.push(`<bibliography>\n${ctx.bibKeys.join('\n')}\n</bibliography>`);
    }

    if (ctx.history && ctx.history.length > 0) {
      const historyStr = ctx.history
        .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content}`)
        .join('\n\n');
      parts.push(`<history>\n${historyStr}\n</history>`);
    }

    if (ctx.attachments && ctx.attachments.length > 0) {
      const attachStr = ctx.attachments
        .map((a) => `<attachment name="${a.name}">\n${a.content}\n</attachment>`)
        .join('\n\n');
      parts.push(`<attachments>\n${attachStr}\n</attachments>`);
    }
  }

  // 3. User instruction
  parts.push(`<instruction>\n${options.userPrompt.trim()}\n</instruction>`);

  const userPrompt = parts.join('\n\n');

  return {
    version,
    systemPrompt,
    userPrompt,
  };
}

