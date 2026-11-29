# LLM Provider Integration

This document describes how `apps/server` integrates with OpenRouter and direct LLM providers using the `@texly/llm` `LLMProvider` contract.

---

## 1. Architecture Overview

- **Provider Contract (`@texly/llm`):** All server-side adapters implement `LLMProvider` (`id`, `name`, `models`, `generateStructured<T>(request)`, `normalizeError(error)`).
- **Provider Registry (`apps/server/src/modules/ai/ai-provider.registry.ts`):** `AIProviderRegistry` registers configured providers at startup from `ProviderKeysConfig` and optional custom providers:
  - `openrouter` (`OpenRouterProvider`) — registered when `OPENROUTER_API_KEY` is non-empty.
  - `openai` (`HttpOpenAIProvider`) — registered when `OPENAI_API_KEY` is set.
  - `anthropic` (`HttpAnthropicProvider`) — registered when `ANTHROPIC_API_KEY` is set.
- **Dependency Wiring (`apps/server/src/container.ts`):** `createContainer()` constructs `AIProviderRegistry` using server-only environment variables (`currentEnv`) and passes it to `AIService` and `AIWorker`.

---

## 2. OpenRouter Adapter (`OpenRouterProvider`)

Implemented in [openrouter.provider.ts](file:///home/yuv/projects/Texly/apps/server/src/modules/ai/openrouter.provider.ts).

### 2.1 Request Format
- **Endpoint:** `POST ${baseUrl}/chat/completions` (default `https://openrouter.ai/api/v1`).
- **Headers:**
  - `Content-Type: application/json`
  - `Authorization: Bearer ${apiKey}`
  - `HTTP-Referer`: optional (wired to `APP_URL` in `container.ts`)
  - `X-Title`: optional (wired to `'Texly'` in `container.ts`)
- **Payload:**
  - `model`: `request.modelId`
  - `temperature`: `request.temperature ?? 0.1`
  - `messages`: `[{ role: 'system', content: request.systemPrompt }, { role: 'user', content: request.userPrompt }]`
  - `response_format: { type: 'json_object' }` when the model's `supportsJsonMode` flag is `true` (defaults to `true` if not in registry).

### 2.2 Timeouts, Cancellation & Structured Output Validation
- **Pre-cancelled / External Abort:** Checks `request.signal?.aborted` before fetching and listens to `request.signal` `'abort'` events; throws `LLMCancellationError`.
- **Timeout:** Aborts the underlying `fetch` call after `request.timeoutMs ?? defaultTimeoutMs` (`45_000` ms default in `OpenRouterProvider`, `60_000` ms via `LLM_TIMEOUT_MS` in `AIWorker`); throws `LLMTimeoutError`.
- **Truncation & Refusal Guards:**
  - `finish_reason === 'length'` throws `LLMInvalidStructuredOutputError` (`reason: 'truncation'`).
  - `choice.message.refusal` or `finish_reason === 'content_filter'` throws non-retryable `LLMProviderError` (`reason: 'refusal'`).
- **JSON & Schema Validation:** Parses `choice.message.content` with `JSON.parse` (`LLMInvalidStructuredOutputError` on empty/invalid JSON) and validates against `request.schema` via `safeParse` (`LLMValidationError` on schema mismatch).

### 2.3 Error Normalization & Safe Logging
- HTTP status mapping in `throwHttpError`:
  - `401` → `LLMProviderError` (`code: 'PROVIDER_ERROR'`, `isRetryable: false`)
  - `402` → `LLMProviderError` (`code: 'PROVIDER_ERROR'`, `isRetryable: false`)
  - `404` → `LLMProviderError` (`code: 'PROVIDER_ERROR'`, `isRetryable: false`)
  - `429` → `LLMProviderError` (`code: 'PROVIDER_RATE_LIMITED'`, `isRetryable: true`, parses `Retry-After` seconds or HTTP date into `retryAfterMs`)
  - `>= 500` → `LLMProviderError` (`code: 'PROVIDER_ERROR'`, `isRetryable: true`)
- Network `TypeError` from `fetch` → `LLMProviderError` (`code: 'PROVIDER_ERROR'`, `isRetryable: true`).
- Debug/warn logs record `modelId`, `latencyMs`, token counts, `costMicroUsd`, `errorCode`, and `isRetryable` only—API keys, headers, and prompt contents are never logged.

---

## 3. Fallback Routing

Fallback resolution occurs in two places:
1. **Registry Resolution (`AIProviderRegistry.resolveWithFallback`):** Walks `entry.fallbackModel` links (with cycle detection via a `visited` set) when a provider is not configured or its `circuitBreakerState === 'OPEN'`.
2. **Worker Execution (`AIWorker.processJob`):** If the primary `withRetry` call fails, `AIWorker` checks `isNonFallbackError(err)`. It **never** falls back on:
   - `LLMValidationError`, `LLMInvalidStructuredOutputError`, `LLMAnchorError`, `LLMMassDeletionError`, `LLMContextBudgetExceededError`, `LLMCancellationError`
   - Any `LLMError` with HTTP `4xx` status (excluding `429`), or codes `VALIDATION_ERROR`, `INVALID_STRUCTURED_OUTPUT`, `CANCELLED`, `CONTEXT_BUDGET_EXCEEDED`.
   For fallback-eligible errors (e.g., `429`, `5xx`, timeouts, open circuit), it resolves `candidateEntry?.fallbackModel ?? this.config.fallbackModel` and executes against the fallback candidate.
