import { describe, it, expect } from 'vitest';
import {
  parseStructuredLLMResponse,
} from '../src/schemas/index.js';
import { LLMInvalidStructuredOutputError } from '../src/errors/index.js';

describe('Structured LLM Response Schemas', () => {
  it('parses valid structured LLM responses', () => {
    const validJson = JSON.stringify({
      summary: 'Added abstract section',
      edits: [
        {
          id: 'e1',
          op: 'insert_before',
          anchor: '\\section{Introduction}',
          content: '\\begin{abstract}Text\\end{abstract}',
          rationale: 'Abstract goes before intro',
        },
        {
          id: 'e2',
          op: 'delete',
          anchor: 'Old text',
          confirmDeletion: true,
        },
      ],
      warnings: ['Check references'],
    });

    const res = parseStructuredLLMResponse(validJson);
    expect(res.summary).toBe('Added abstract section');
    expect(res.edits.length).toBe(2);
    expect(res.warnings).toEqual(['Check references']);
  });

  it('throws on malformed JSON', () => {
    expect(() => parseStructuredLLMResponse('{ invalid json')).toThrow(
      LLMInvalidStructuredOutputError
    );
  });

  it('throws when required fields are missing', () => {
    const missingSummary = {
      edits: [],
    };
    expect(() => parseStructuredLLMResponse(missingSummary)).toThrow(
      LLMInvalidStructuredOutputError
    );
  });

  it('throws on unknown edit operation type', () => {
    const unknownOp = {
      summary: 'Test',
      edits: [
        {
          id: 'e1',
          op: 'magic_modify',
          anchor: 'test',
        },
      ],
    };
    expect(() => parseStructuredLLMResponse(unknownOp)).toThrow(
      LLMInvalidStructuredOutputError
    );
  });

  it('rejects delete operation without confirmDeletion: true', () => {
    const deleteWithoutConfirm = {
      summary: 'Test delete',
      edits: [
        {
          id: 'e1',
          op: 'delete',
          anchor: 'test',
        },
      ],
    };
    expect(() => parseStructuredLLMResponse(deleteWithoutConfirm)).toThrow(
      LLMInvalidStructuredOutputError
    );
  });

  it('rejects more than 40 edits in response', () => {
    const excessiveEdits = {
      summary: 'Too many edits',
      edits: Array.from({ length: 41 }, (_, i) => ({
        id: `e${i}`,
        op: 'insert_before',
        anchor: 'anchor',
        content: 'content',
      })),
    };
    expect(() => parseStructuredLLMResponse(excessiveEdits)).toThrow(
      LLMInvalidStructuredOutputError
    );
  });
});
