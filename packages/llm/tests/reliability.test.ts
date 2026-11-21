import { describe, it, expect } from 'vitest';
import { withRetry } from '../src/retry/index.js';
import { CircuitBreaker } from '../src/circuit-breaker/index.js';
import { calculateCostMicroUsd, createTokenUsage } from '../src/usage/index.js';
import {
  LLMCancellationError,
  LLMCircuitBreakerError,
  LLMProviderError,
  normalizeLLMError,
} from '../src/errors/index.js';

describe('Reliability Utilities', () => {
  describe('Retry with Exponential Backoff', () => {
    it('retries on retryable errors and succeeds when resolved', async () => {
      let attempts = 0;
      const result = await withRetry(
        async (att) => {
          attempts = att;
          if (att < 3) {
            throw new LLMProviderError('Temporary rate limit', {
              code: 'PROVIDER_RATE_LIMITED',
              isRetryable: true,
            });
          }
          return 'Success';
        },
        { initialDelayMs: 10, maxDelayMs: 50, maxAttempts: 4, jitter: false }
      );

      expect(result).toBe('Success');
      expect(attempts).toBe(3);
    });

    it('immediately aborts and does not retry non-retryable errors', async () => {
      let attempts = 0;
      await expect(
        withRetry(
          async () => {
            attempts++;
            throw new LLMProviderError('Invalid API key', {
              code: 'PROVIDER_ERROR',
              isRetryable: false,
            });
          },
          { maxAttempts: 3, initialDelayMs: 10 }
        )
      ).rejects.toThrow(LLMProviderError);

      expect(attempts).toBe(1);
    });

    it('supports cancellation via AbortSignal', async () => {
      const controller = new AbortController();
      controller.abort();

      await expect(
        withRetry(
          async () => 'Never reached',
          { signal: controller.signal }
        )
      ).rejects.toThrow(LLMCancellationError);
    });
  });

  describe('Circuit Breaker', () => {
    it('transitions from CLOSED to OPEN after failureThreshold is reached', async () => {
      const breaker = new CircuitBreaker({
        failureThreshold: 2,
        resetTimeoutMs: 100,
        halfOpenSuccessThreshold: 1,
      });

      expect(breaker.getState()).toBe('CLOSED');

      // Failure 1
      await expect(
        breaker.execute(async () => {
          throw new Error('Failure 1');
        })
      ).rejects.toThrow('Failure 1');
      expect(breaker.getState()).toBe('CLOSED');

      // Failure 2 -> triggers OPEN
      await expect(
        breaker.execute(async () => {
          throw new Error('Failure 2');
        })
      ).rejects.toThrow('Failure 2');
      expect(breaker.getState()).toBe('OPEN');

      // Subsequent call while OPEN fails with LLMCircuitBreakerError immediately
      await expect(breaker.execute(async () => 'Should not run')).rejects.toThrow(
        LLMCircuitBreakerError
      );
    });

    it('recovers from OPEN to HALF_OPEN to CLOSED after timeout and successful executions', async () => {
      const breaker = new CircuitBreaker({
        failureThreshold: 1,
        resetTimeoutMs: 30,
        halfOpenSuccessThreshold: 1,
      });

      await expect(
        breaker.execute(async () => {
          throw new Error('Fail');
        })
      ).rejects.toThrow('Fail');
      expect(breaker.getState()).toBe('OPEN');

      // Wait for resetTimeoutMs
      await new Promise((r) => setTimeout(r, 40));
      expect(breaker.getState()).toBe('HALF_OPEN');

      // Successful call in HALF_OPEN resets to CLOSED
      const res = await breaker.execute(async () => 'Recovered');
      expect(res).toBe('Recovered');
      expect(breaker.getState()).toBe('CLOSED');
    });
  });

  describe('Usage & Pricing Calculations', () => {
    it('calculates integer micro-USD token costs without floating point errors', () => {
      // Pricing: $3.00 / 1M input ($3,000,000 micro-USD), $15.00 / 1M output ($15,000,000 micro-USD)
      const pricing = {
        inputMicroUsdPerMillion: 3_000_000,
        outputMicroUsdPerMillion: 15_000_000,
      };

      // 10,000 input tokens = (10,000 * 3,000,000) / 1,000,000 = 30,000 micro-USD ($0.03)
      // 1,000 output tokens = (1,000 * 15,000,000) / 1,000,000 = 15,000 micro-USD ($0.015)
      // Total = 45,000 micro-USD ($0.045)
      const cost = calculateCostMicroUsd(10_000, 1_000, pricing);
      expect(cost).toBe(45_000);
      expect(Number.isInteger(cost)).toBe(true);

      const usage = createTokenUsage(10_000, 1_000, pricing);
      expect(usage.totalTokens).toBe(11_000);
      expect(usage.costMicroUsd).toBe(45_000);
    });
  });

  describe('Error Normalization', () => {
    it('normalizes abort and timeout errors accurately', () => {
      const abortError = new Error('The operation was aborted');
      abortError.name = 'AbortError';
      const norm1 = normalizeLLMError(abortError);
      expect(norm1.code).toBe('CANCELLED');

      const timeoutError = new Error('Request timed out after 30000ms');
      timeoutError.name = 'TimeoutError';
      const norm2 = normalizeLLMError(timeoutError);
      expect(norm2.code).toBe('TIMEOUT');
    });
  });
});
