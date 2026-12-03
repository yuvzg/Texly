import { LLMCircuitBreakerError } from '../errors/index.js';

export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerOptions {
  failureThreshold?: number | undefined; // Default 5
  resetTimeoutMs?: number | undefined; // Default 30,000 ms (30s)
  halfOpenSuccessThreshold?: number | undefined; // Default 2
}

export const DEFAULT_CIRCUIT_FAILURE_THRESHOLD = 5;
export const DEFAULT_CIRCUIT_RESET_TIMEOUT_MS = 30000;
export const DEFAULT_CIRCUIT_HALF_OPEN_SUCCESS = 2;

/**
 * Explicit, instance-managed circuit breaker for provider calls.
 * No hidden global mutable state.
 */
export class CircuitBreaker {
  private state: CircuitBreakerState = 'CLOSED';
  private failureCount = 0;
  private successCount = 0;
  private lastFailureTime = 0;

  private readonly failureThreshold: number;
  private readonly resetTimeoutMs: number;
  private readonly halfOpenSuccessThreshold: number;

  constructor(options?: CircuitBreakerOptions) {
    this.failureThreshold = options?.failureThreshold ?? DEFAULT_CIRCUIT_FAILURE_THRESHOLD;
    this.resetTimeoutMs = options?.resetTimeoutMs ?? DEFAULT_CIRCUIT_RESET_TIMEOUT_MS;
    this.halfOpenSuccessThreshold =
      options?.halfOpenSuccessThreshold ?? DEFAULT_CIRCUIT_HALF_OPEN_SUCCESS;
  }

  public getState(): CircuitBreakerState {
    this.checkStateTransition();
    return this.state;
  }

  public isAllowed(): boolean {
    const currentState = this.getState();
    return currentState === 'CLOSED' || currentState === 'HALF_OPEN';
  }

  private checkStateTransition(): void {
    if (this.state === 'OPEN') {
      const now = Date.now();
      if (now - this.lastFailureTime >= this.resetTimeoutMs) {
        this.state = 'HALF_OPEN';
        this.successCount = 0;
      }
    }
  }

  public recordSuccess(): void {
    if (this.state === 'HALF_OPEN') {
      this.successCount++;
      if (this.successCount >= this.halfOpenSuccessThreshold) {
        this.state = 'CLOSED';
        this.failureCount = 0;
        this.successCount = 0;
      }
    } else if (this.state === 'CLOSED') {
      this.failureCount = 0;
    }
  }

  public recordFailure(): void {
    this.lastFailureTime = Date.now();

    if (this.state === 'HALF_OPEN' || this.state === 'CLOSED') {
      this.failureCount++;
      if (this.failureCount >= this.failureThreshold || this.state === 'HALF_OPEN') {
        this.state = 'OPEN';
      }
    }
  }

  public reset(): void {
    this.state = 'CLOSED';
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = 0;
  }

  /**
   * Executes an async operation protected by this circuit breaker instance.
   */
  public async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (!this.isAllowed()) {
      const remainingMs = Math.max(0, this.resetTimeoutMs - (Date.now() - this.lastFailureTime));
      throw new LLMCircuitBreakerError(
        `Circuit breaker is OPEN. Requests blocked for ${Math.ceil(remainingMs / 1000)}s`,
        remainingMs,
      );
    }

    try {
      const result = await fn();
      this.recordSuccess();
      return result;
    } catch (err) {
      this.recordFailure();
      throw err;
    }
  }
}
