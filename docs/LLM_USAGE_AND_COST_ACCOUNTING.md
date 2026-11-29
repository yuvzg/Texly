# LLM Usage and Cost Accounting

Texly tracks all LLM token usage and cost in integer micro-USD (`1 USD = 1,000,000 micro-USD`) to avoid floating-point rounding drift across quotas, worker accounting, and database persistence.

---

## 1. Cost Calculation

1. **Registry Pricing (`ai-model-registry.ts`):** Every `ModelRegistryEntry` stores `inputMicroUsdPerMillion` and `outputMicroUsdPerMillion` as integers.
2. **Provider Usage Extraction (`OpenRouterProvider`):**
   - Reads `usage.prompt_tokens` and `usage.completion_tokens` (defaulting to `0` if missing).
   - Computes `costMicroUsd` via `createTokenUsage(promptTokens, completionTokens, pricing)` using registry pricing (or `KNOWN_MODELS`).
   - If registry/known pricing is unavailable and OpenRouter returns numeric `usage.cost` (in USD), converts it via `Math.round(json.usage.cost * 1_000_000)`.
3. **Worker Total Cost (`AIWorker`):**
   - Aggregates `totalTokensIn` and `totalTokensOut` across the initial generation and any bounded anchor-repair attempt (`MAX_REPAIR_ATTEMPTS = 1`).
   - Computes `costMicros` as `BigInt(calculateCostMicroUsd(totalTokensIn, totalTokensOut, pricingConfig))` (falling back to `llmResponse.usage.costMicroUsd ?? 0`), using the **active** provider/model (including if routed to a fallback model).

---

## 2. Idempotent Persistence (`LLMUsageEvent` & `AIProposal`)

In [ai.worker.ts](file:///home/yuv/projects/Texly/apps/server/src/modules/ai/ai.worker.ts) and [ai.repository.ts](file:///home/yuv/projects/Texly/apps/server/src/modules/ai/ai.repository.ts):

- **Idempotency Guard:** Before creating an `LLMUsageEvent`, `AIWorker` checks `prisma.lLMUsageEvent.findFirst({ where: { proposalId: proposal.id } })`. At most one `LLMUsageEvent` is recorded per `proposalId`, preventing duplicate billing on BullMQ job retries or redelivery.
- **Recorded Fields:**
  - `workspaceId`, `userId`, `proposalId`
  - `provider` (active provider ID), `model` (active model ID)
  - `tokensIn`, `tokensOut`, `costMicros` (`BigInt`), `latencyMs`, `success` (`validationReport.isValid`)
- **Proposal Record:** `AIProposal` also stores `tokensIn`, `tokensOut`, `costMicros`, and `latencyMs` upon completion (`completeProposalGeneration`).

---

## 3. Rate Limits & Daily Quotas (`AIService`)

Enforced in [ai.service.ts](file:///home/yuv/projects/Texly/apps/server/src/modules/ai/ai.service.ts) before enqueuing a proposal job:

| Limit | Window | Default | Config Source | Error on Exceed |
|---|---|---:|---|---|
| Per-user request rate limit | Rolling 1 hour | `60` requests | `USER_RATE_LIMIT_PER_HOUR` constant | HTTP `429` (`AI_RATE_LIMITED`) |
| Per-user daily quota | Rolling 24 hours | `100` requests | `LLM_DAILY_USER_QUOTA` | HTTP `429` (`AI_QUOTA_EXCEEDED`) |
| Workspace daily spend cap | Rolling 24 hours | `5,000,000` micro-USD (`$5.00`) | `LLM_DAILY_WORKSPACE_QUOTA` | HTTP `429` (`AI_QUOTA_EXCEEDED`) |

---

## 4. In-Memory Provider Observability

`AIProviderRegistry` also accumulates in-memory `ProviderHealthMetrics` per provider (`totalTokens`, `totalCostMicroUsd`, `requestCount`, `successCount`, `failureCount`, `rateLimitCount`, `timeoutCount`, `totalLatencyMs`, `circuitBreakerState`), exposed via `GET /api/v1/ai/health`.
