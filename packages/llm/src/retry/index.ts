import {
  LLMCancellationError,
  LLMError,
  LLMRetryExhaustedError,
} from '../errors/index.js';

export interface RetryOptions {
  maxAttempts?: number | undefined; // Default 3
  initialDelayMs?: number | undefined; // Default 200 ms
  maxDelayMs?: number | undefined; // Default 5000 ms
  backoffMultiplier?: number | undefined; // Default 2
  jitter?: boolean | undefined; // Default true
  signal?: AbortSignal | undefined;
  isRetryable?: ((err: unknown) => boolean) | undefined;
}

export const DEFAULT_MAX_ATTEMPTS = 3;
export const DEFAULT_INITIAL_DELAY_MS = 200;
export const DEFAULT_MAX_DELAY_MS = 5000;
export const DEFAULT_BACKOFF_MULTIPLIER = 2;

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      return reject(new LLMCancellationError('Operation was aborted during retry wait'));
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(new LLMCancellationError('Operation was aborted during retry wait'));
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function calculateDelay(
  attempt: number,
  initialDelayMs: number,
  maxDelayMs: number,
  multiplier: number,
  useJitter: boolean
): number {
  const exp = Math.min(maxDelayMs, initialDelayMs * Math.pow(multiplier, attempt - 1));
  if (!useJitter) {
    return exp;
  }
  // Full jitter: between 0.5 * exp and 1.5 * exp
  const factor = 0.5 + Math.random();
  return Math.min(maxDelayMs, Math.floor(exp * factor));
}

/**
 * Executes an async function with exponential backoff and jitter.
 */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  options?: RetryOptions
): Promise<T> {
  const maxAttempts = options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const initialDelay = options?.initialDelayMs ?? DEFAULT_INITIAL_DELAY_MS;
  const maxDelay = options?.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
  const multiplier = options?.backoffMultiplier ?? DEFAULT_BACKOFF_MULTIPLIER;
  const jitter = options?.jitter ?? true;
  const signal = options?.signal;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) {
      throw new LLMCancellationError();
    }

    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;

      if (signal?.aborted) {
        throw new LLMCancellationError();
      }

      // If user supplied custom check, or check LLMError.isRetryable
      let canRetry = false;
      if (options?.isRetryable) {
        canRetry = options.isRetryable(err);
      } else if (err instanceof LLMError) {
        canRetry = err.isRetryable;
      }

      if (!canRetry || attempt >= maxAttempts) {
        if (attempt >= maxAttempts && canRetry) {
          throw new LLMRetryExhaustedError(
            `Operation failed after ${maxAttempts} retry attempts: ${err instanceof Error ? err.message : String(err)}`,
            maxAttempts,
            err
          );
        }
        throw err;
      }

      // Check if error provided Retry-After in ms
      let delayMs: number;
      if (err instanceof LLMError && err.retryAfterMs && err.retryAfterMs > 0) {
        delayMs = Math.min(maxDelay, err.retryAfterMs);
      } else {
        delayMs = calculateDelay(attempt, initialDelay, maxDelay, multiplier, jitter);
      }

      await sleep(delayMs, signal);
    }
  }

  throw new LLMRetryExhaustedError(
    `Retry attempts exhausted (${maxAttempts} attempts)`,
    maxAttempts,
    lastError
  );
}

