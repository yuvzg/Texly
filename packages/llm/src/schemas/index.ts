import { z } from 'zod';
import { LLMInvalidStructuredOutputError } from '../errors/index.js';

export const InsertBeforeOpSchema = z
  .object({
    id: z.string().min(1, { message: 'Edit id must not be empty' }),
    op: z.literal('insert_before'),
    anchor: z.string().min(1, { message: 'Anchor must not be empty' }),
    content: z.string(),
    occurrence: z.number().int().positive().optional(),
    rationale: z.string().optional(),
  })
  .strict();

export const InsertAfterOpSchema = z
  .object({
    id: z.string().min(1, { message: 'Edit id must not be empty' }),
    op: z.literal('insert_after'),
    anchor: z.string().min(1, { message: 'Anchor must not be empty' }),
    content: z.string(),
    occurrence: z.number().int().positive().optional(),
    rationale: z.string().optional(),
  })
  .strict();

export const ReplaceOpSchema = z
  .object({
    id: z.string().min(1, { message: 'Edit id must not be empty' }),
    op: z.literal('replace'),
    anchor: z.string().min(1, { message: 'Anchor must not be empty' }),
    content: z.string(),
    occurrence: z.number().int().positive().optional(),
    rationale: z.string().optional(),
  })
  .strict();

export const DeleteOpSchema = z
  .object({
    id: z.string().min(1, { message: 'Edit id must not be empty' }),
    op: z.literal('delete'),
    anchor: z.string().min(1, { message: 'Anchor must not be empty' }),
    occurrence: z.number().int().positive().optional(),
    confirmDeletion: z.literal(true, {
      errorMap: () => ({ message: 'Explicit confirmDeletion: true is required for delete op' }),
    }),
    rationale: z.string().optional(),
  })
  .strict();

export const EditOpSchema = z.discriminatedUnion('op', [
  InsertBeforeOpSchema,
  InsertAfterOpSchema,
  ReplaceOpSchema,
  DeleteOpSchema,
]);

export type InsertBeforeOp = z.infer<typeof InsertBeforeOpSchema>;
export type InsertAfterOp = z.infer<typeof InsertAfterOpSchema>;
export type ReplaceOp = z.infer<typeof ReplaceOpSchema>;
export type DeleteOp = z.infer<typeof DeleteOpSchema>;
export type EditOp = z.infer<typeof EditOpSchema>;

export const MAX_EDITS_PER_PROPOSAL = 40;

export const StructuredLLMResponseSchema = z
  .object({
    summary: z.string().min(1, { message: 'Summary must not be empty' }),
    edits: z
      .array(EditOpSchema)
      .max(MAX_EDITS_PER_PROPOSAL, {
        message: `Maximum of ${MAX_EDITS_PER_PROPOSAL} edit operations allowed per proposal`,
      }),
    warnings: z.array(z.string()).default([]),
  })
  .strict();

export type StructuredLLMResponse = z.infer<typeof StructuredLLMResponseSchema>;

/**
 * Validates raw JSON string or object against StructuredLLMResponseSchema.
 * Throws LLMInvalidStructuredOutputError if validation fails.
 */
export function parseStructuredLLMResponse(input: unknown): StructuredLLMResponse {
  let parsedJson = input;

  if (typeof input === 'string') {
    try {
      parsedJson = JSON.parse(input);
    } catch (err) {
      throw new LLMInvalidStructuredOutputError('Failed to parse model output as valid JSON', {
        raw: input,
        parseError: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const result = StructuredLLMResponseSchema.safeParse(parsedJson);
  if (!result.success) {
    const formattedErrors = result.error.errors.map((e) => ({
      path: e.path.join('.'),
      message: e.message,
    }));
    throw new LLMInvalidStructuredOutputError(
      `Structured output validation failed: ${formattedErrors.map((e) => `${e.path}: ${e.message}`).join(', ')}`,
      { errors: formattedErrors, raw: parsedJson }
    );
  }

  return result.data;
}

