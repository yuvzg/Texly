/**
 * Typed error hierarchy for @texly/llm operations.
 */

export type LLMErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_STRUCTURED_OUTPUT'
  | 'ANCHOR_NOT_FOUND'
  | 'ANCHOR_AMBIGUOUS'
  | 'ANCHOR_OUT_OF_SCOPE'
  | 'ANCHOR_OVERLAP'
  | 'MASS_DELETION'
  | 'CONTEXT_BUDGET_EXCEEDED'
  | 'PROVIDER_ERROR'
  | 'PROVIDER_RATE_LIMITED'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'RETRY_EXHAUSTED'
  | 'CIRCUIT_BREAKER_OPEN'
  | 'UNKNOWN_ERROR';

export interface LLMErrorDetails {
  [key: string]: unknown;
}

export class LLMError extends Error {
  public readonly code: LLMErrorCode;
  public readonly isRetryable: boolean;
  public readonly details?: LLMErrorDetails | undefined;
  public readonly retryAfterMs?: number | undefined;

  constructor(
    message: string,
    options: {
      code: LLMErrorCode;
      isRetryable?: boolean | undefined;
      details?: LLMErrorDetails | undefined;
      retryAfterMs?: number | undefined;
      cause?: unknown | undefined;
    },
  ) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = 'LLMError';
    this.code = options.code;
    this.isRetryable = options.isRetryable ?? false;
    this.details = options.details;
    this.retryAfterMs = options.retryAfterMs;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class LLMValidationError extends LLMError {
  constructor(message: string, details?: LLMErrorDetails) {
    super(message, { code: 'VALIDATION_ERROR', isRetryable: false, details });
    this.name = 'LLMValidationError';
  }
}

export class LLMInvalidStructuredOutputError extends LLMError {
  constructor(message: string, details?: LLMErrorDetails) {
    super(message, { code: 'INVALID_STRUCTURED_OUTPUT', isRetryable: false, details });
    this.name = 'LLMInvalidStructuredOutputError';
  }
}

export class LLMAnchorError extends LLMError {
  public readonly editId: string;
  public readonly anchor: string;
  public readonly occurrence?: number | undefined;

  constructor(
    message: string,
    options: {
      code: 'ANCHOR_NOT_FOUND' | 'ANCHOR_AMBIGUOUS' | 'ANCHOR_OUT_OF_SCOPE' | 'ANCHOR_OVERLAP';
      editId: string;
      anchor: string;
      occurrence?: number | undefined;
      details?: LLMErrorDetails | undefined;
    },
  ) {
    super(message, {
      code: options.code,
      isRetryable: false,
      details: {
        editId: options.editId,
        anchor: options.anchor,
        ...(options.occurrence !== undefined ? { occurrence: options.occurrence } : {}),
        ...options.details,
      },
    });
    this.name = 'LLMAnchorError';
    this.editId = options.editId;
    this.anchor = options.anchor;
    this.occurrence = options.occurrence;
  }
}

export class LLMMassDeletionError extends LLMError {
  constructor(message: string, details?: LLMErrorDetails) {
    super(message, { code: 'MASS_DELETION', isRetryable: false, details });
    this.name = 'LLMMassDeletionError';
  }
}

export class LLMContextBudgetExceededError extends LLMError {
  public readonly requiredTokens: number;
  public readonly availableTokens: number;
  public readonly scope: string;

  constructor(
    message: string,
    options: {
      requiredTokens: number;
      availableTokens: number;
      scope: string;
      details?: LLMErrorDetails | undefined;
    },
  ) {
    super(message, {
      code: 'CONTEXT_BUDGET_EXCEEDED',
      isRetryable: false,
      details: {
        requiredTokens: options.requiredTokens,
        availableTokens: options.availableTokens,
        scope: options.scope,
        ...options.details,
      },
    });
    this.name = 'LLMContextBudgetExceededError';
    this.requiredTokens = options.requiredTokens;
    this.availableTokens = options.availableTokens;
    this.scope = options.scope;
  }
}

export class LLMProviderError extends LLMError {
  constructor(
    message: string,
    options?: {
      code?: 'PROVIDER_ERROR' | 'PROVIDER_RATE_LIMITED' | undefined;
      isRetryable?: boolean | undefined;
      retryAfterMs?: number | undefined;
      details?: LLMErrorDetails | undefined;
      cause?: unknown | undefined;
    },
  ) {
    super(message, {
      code: options?.code ?? 'PROVIDER_ERROR',
      isRetryable: options?.isRetryable ?? false,
      retryAfterMs: options?.retryAfterMs,
      details: options?.details,
      cause: options?.cause,
    });
    this.name = 'LLMProviderError';
  }
}

export class LLMTimeoutError extends LLMError {
  public readonly timeoutMs: number;

  constructor(message: string, timeoutMs: number) {
    super(message, {
      code: 'TIMEOUT',
      isRetryable: true,
      details: { timeoutMs },
    });
    this.name = 'LLMTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

export class LLMCancellationError extends LLMError {
  constructor(message = 'LLM operation was cancelled') {
    super(message, {
      code: 'CANCELLED',
      isRetryable: false,
    });
    this.name = 'LLMCancellationError';
  }
}

export class LLMRetryExhaustedError extends LLMError {
  public readonly attempts: number;

  constructor(message: string, attempts: number, lastError?: unknown) {
    super(message, {
      code: 'RETRY_EXHAUSTED',
      isRetryable: false,
      details: { attempts },
      cause: lastError,
    });
    this.name = 'LLMRetryExhaustedError';
    this.attempts = attempts;
  }
}

export class LLMCircuitBreakerError extends LLMError {
  public readonly resetAfterMs: number;

  constructor(message: string, resetAfterMs: number) {
    super(message, {
      code: 'CIRCUIT_BREAKER_OPEN',
      isRetryable: false,
      retryAfterMs: resetAfterMs,
      details: { resetAfterMs },
    });
    this.name = 'LLMCircuitBreakerError';
    this.resetAfterMs = resetAfterMs;
  }
}

/**
 * Normalizes an unknown error into a typed LLMError.
 */
export function normalizeLLMError(err: unknown): LLMError {
  if (err instanceof LLMError) {
    return err;
  }

  if (err instanceof Error) {
    if (err.name === 'AbortError' || err.message.toLowerCase().includes('aborted')) {
      return new LLMCancellationError(err.message);
    }
    if (err.name === 'TimeoutError' || err.message.toLowerCase().includes('timed out')) {
      return new LLMTimeoutError(err.message, 0);
    }
    return new LLMProviderError(err.message, {
      code: 'PROVIDER_ERROR',
      isRetryable: false,
      cause: err,
    });
  }

  return new LLMError(typeof err === 'string' ? err : 'Unknown error occurred in LLM subsystem', {
    code: 'UNKNOWN_ERROR',
    isRetryable: false,
    details: { raw: err },
  });
}
