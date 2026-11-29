# LLM Provider Operations

This guide covers environment configuration, security boundaries, health/model endpoints, and operational behavior for `apps/server` LLM providers.

---

## 1. Environment Variables (`apps/server/src/config/env.ts`)

| Variable | Default | Description |
|---|---|---|
| `OPENROUTER_API_KEY` | `undefined` | Server-side OpenRouter API key. Empty strings are normalized to `undefined`. |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | OpenRouter API base URL (validated as URL). |
| `OPENAI_API_KEY` | `undefined` | Optional direct OpenAI API key. |
| `ANTHROPIC_API_KEY` | `undefined` | Optional direct Anthropic API key. |
| `GEMINI_API_KEY` | `undefined` | Optional Gemini API key config slot. |
| `LLM_DEFAULT_PROVIDER` | `openrouter` | Default provider ID when a model spec omits `provider:`. |
| `LLM_DEFAULT_MODEL` | `undefined` | Optional default model spec; if unset, `AIService` uses `${LLM_DEFAULT_PROVIDER}:openai/gpt-4o-mini`. |
| `LLM_FALLBACK_MODEL` | `undefined` | Optional global fallback model spec used when a model has no entry-level `fallbackModel`. |
| `LLM_TIMEOUT_MS` | `60000` | Per-attempt LLM request timeout in milliseconds (`AIWorker`). |
| `LLM_MAX_RETRIES` | `2` | Maximum retries per attempt (`withRetry`, `0`–`5`; total attempts = `1 + LLM_MAX_RETRIES`). |
| `LLM_MAX_OUTPUT_TOKENS` | `4096` | Upper bound for reserved output tokens in context budgeting. |
| `LLM_DAILY_USER_QUOTA` | `100` | Maximum AI proposal requests per user in a rolling 24-hour window. |
| `LLM_DAILY_WORKSPACE_QUOTA` | `5000000` | Maximum workspace AI spend in micro-USD (`$5.00`) in a rolling 24-hour window. |

`.env.example` contains empty `""` placeholders for all secret keys.

---

## 2. Security Boundaries

- **Server-Only Keys:** All provider API keys (`OPENROUTER_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`) live exclusively in `apps/server/src/config/env.ts`. They are never present in `apps/web`, `NEXT_PUBLIC_*` variables, or compile-runner containers.
- **Log Redaction:** `OpenRouterProvider` and `AIWorker` log only operational metadata (`modelId`, `latencyMs`, token counts, `costMicroUsd`, `errorCode`, `isRetryable`) and never log API keys, `Authorization` headers, or user/document prompts.

---

## 3. Operational Endpoints

Both endpoints are mounted under `/api/v1/ai` in [ai.routes.ts](file:///home/yuv/projects/Texly/apps/server/src/modules/ai/ai.routes.ts) and require authentication (`authMiddleware`):

### `GET /api/v1/ai/models`
Returns all enabled models from `APPROVED_MODEL_REGISTRY` with an `available` boolean indicating whether the model's `providerId` is currently registered on the server.

### `GET /api/v1/ai/health`
Returns non-secret operational stats (`AIHealthStatsDTO`):
- `defaultProvider`: configured `LLM_DEFAULT_PROVIDER`
- `defaultModel`: configured `LLM_DEFAULT_MODEL` (or `null`)
- `fallbackModel`: configured `LLM_FALLBACK_MODEL` (or `null`)
- `providers`: map of `providerId` → `ProviderHealthMetrics`:
  - `requestCount`, `successCount`, `failureCount`, `rateLimitCount`, `timeoutCount`
  - `totalLatencyMs`, `totalTokens`, `totalCostMicroUsd`
  - `circuitBreakerState` (`CLOSED` | `OPEN` | `HALF_OPEN`)

---

## 4. Circuit Breaker & Failure Handling

- `AIWorker` maintains a per-provider `CircuitBreaker` from `@texly/llm` and synchronizes its state (`CLOSED`, `OPEN`, `HALF_OPEN`) into `AIProviderRegistry`.
- When a provider's circuit breaker is `OPEN`, `resolveWithFallback(modelSpec)` skips it and routes to `entry.fallbackModel` if healthy.
- `401` (invalid key), `402` (insufficient credits), `404` (model unavailable), `422`/schema validation errors, and cancellations are treated as non-retryable and non-fallback-eligible.
- `429` (rate limit, respecting `Retry-After`), `5xx`, timeouts, and network errors are retryable and eligible for fallback routing.
