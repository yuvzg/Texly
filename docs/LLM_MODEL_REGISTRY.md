# LLM Model Registry

The centralized model and capability registry in [ai-model-registry.ts](file:///home/yuv/projects/Texly/apps/server/src/modules/ai/ai-model-registry.ts) defines the approved models, context/output limits, integer micro-USD pricing, structured-output capabilities, and fallback targets used by `AIService`, `AIWorker`, `OpenRouterProvider`, and `AIProviderRegistry`.

---

## 1. Registry Schema & Helpers

### `ModelRegistryEntry`
| Field | Type | Description |
|---|---|---|
| `providerId` | `string` | Provider identifier (`openrouter`, `openai`, `anthropic`, `google`). |
| `modelId` | `string` | Provider-specific model identifier (e.g. `openai/gpt-4o-mini`). |
| `displayName` | `string` | Human-readable label returned by `GET /api/v1/ai/models`. |
| `contextWindow` | `number` | Maximum context tokens used for `allocateContextBudget`. |
| `maxOutputTokens` | `number` | Maximum output tokens (clamped by `LLM_MAX_OUTPUT_TOKENS` in `AIWorker`). |
| `inputMicroUsdPerMillion` | `number` | Input token price in integer micro-USD per 1M tokens. |
| `outputMicroUsdPerMillion` | `number` | Output token price in integer micro-USD per 1M tokens. |
| `supportsStructuredOutput` | `boolean` | Whether the model supports strict structured output. |
| `supportsJsonMode` | `boolean` | Whether `response_format: { type: 'json_object' }` is sent. |
| `enabled` | `boolean` | Whether the model is active for selection. |
| `fallbackModel` | `string \| undefined` | Optional `providerId:modelId` fallback spec. |

### Exported Functions
- `parseModelSpec(modelSpec, defaultProviderId = 'openai')`: Splits `providerId:modelId` on the first `:`, falling back to `defaultProviderId` when no `:` is present.
- `formatModelSpec(providerId, modelId)`: Formats `${providerId}:${modelId}`.
- `toPricingConfig(entry)`: Maps to `@texly/llm` `ModelPricingConfig`.
- `toLLMModelInfo(entry)`: Maps to `@texly/llm` `LLMModelInfo`.
- `getModelRegistryEntry(modelSpecOrId, providerId?)`: Looks up by `(providerId, modelId)`, full `providerId:modelId` spec, or bare `modelId`.
- `listApprovedModels(options?)`: Filters `APPROVED_MODEL_REGISTRY` by `providerId` and `enabledOnly` (defaults to `true`).
- `isModelApproved(modelSpecOrId, providerId?)`: Returns `true` if a matching enabled entry exists.

---

## 2. Approved Models (`APPROVED_MODEL_REGISTRY`)

| Provider | Model ID | Context Window | Max Output | Input ($/1M) | Output ($/1M) | Structured | JSON Mode | Fallback |
|---|---|---:|---:|---:|---:|:---:|:---:|---|
| `openrouter` | `openai/gpt-4o` | 128,000 | 16,384 | $2.50 (`2,500,000`) | $10.00 (`10,000,000`) | Yes | Yes | `openrouter:openai/gpt-4o-mini` |
| `openrouter` | `openai/gpt-4o-mini` | 128,000 | 16,384 | $0.15 (`150,000`) | $0.60 (`600,000`) | Yes | Yes | `openrouter:google/gemini-2.0-flash-001` |
| `openrouter` | `anthropic/claude-3.7-sonnet` | 200,000 | 16,000 | $3.00 (`3,000,000`) | $15.00 (`15,000,000`) | Yes | Yes | `openrouter:openai/gpt-4o` |
| `openrouter` | `anthropic/claude-3.5-haiku` | 200,000 | 8,192 | $0.80 (`800,000`) | $4.00 (`4,000,000`) | Yes | Yes | `openrouter:openai/gpt-4o-mini` |
| `openrouter` | `google/gemini-2.0-flash-001` | 1,000,000 | 8,192 | $0.10 (`100,000`) | $0.40 (`400,000`) | Yes | Yes | `openrouter:openai/gpt-4o-mini` |
| `openrouter` | `google/gemini-2.5-pro-preview` | 1,000,000 | 65,536 | $1.25 (`1,250,000`) | $10.00 (`10,000,000`) | Yes | Yes | `openrouter:anthropic/claude-3.7-sonnet` |
| `openrouter` | `deepseek/deepseek-chat-v3-0324` | 128,000 | 8,192 | $0.27 (`270,000`) | $1.10 (`1,100,000`) | No | Yes | `openrouter:openai/gpt-4o-mini` |
| `openrouter` | `meta-llama/llama-3.3-70b-instruct` | 131,072 | 8,192 | $0.12 (`120,000`) | $0.30 (`300,000`) | No | Yes | `openrouter:openai/gpt-4o-mini` |
| `openai` | `gpt-4o` | 128,000 | 16,384 | $2.50 (`2,500,000`) | $10.00 (`10,000,000`) | Yes | Yes | `openrouter:openai/gpt-4o` |
| `openai` | `gpt-4o-mini` | 128,000 | 16,384 | $0.15 (`150,000`) | $0.60 (`600,000`) | Yes | Yes | `openrouter:openai/gpt-4o-mini` |
| `anthropic` | `claude-3-7-sonnet` | 200,000 | 16,000 | $3.00 (`3,000,000`) | $15.00 (`15,000,000`) | Yes | Yes | `openrouter:anthropic/claude-3.7-sonnet` |
| `google` | `gemini-2.0-flash` | 1,000,000 | 8,192 | $0.10 (`100,000`) | $0.40 (`400,000`) | Yes | Yes | `openrouter:google/gemini-2.0-flash-001` |

*(Integer values in parentheses are `inputMicroUsdPerMillion` / `outputMicroUsdPerMillion`.)*

---

## 3. Model Validation & Discovery API

- **Validation (`AIService`):** When creating a proposal (`createDocumentProposal` / `sendMessage`), `AIService` resolves the requested model (or `LLM_DEFAULT_MODEL`, defaulting to `${LLM_DEFAULT_PROVIDER}:openai/gpt-4o-mini`). Requests for models not in `APPROVED_MODEL_REGISTRY` (and not registered as a custom provider model) are rejected with HTTP `422` (`VALIDATION_FAILED`). If no configured provider or fallback can serve an approved model, `AIService` returns HTTP `503` (`AI_UNAVAILABLE`).
- **Discovery (`GET /api/v1/ai/models`):** Authenticated endpoint returning `AvailableModelDTO[]` with `providerId`, `modelId`, `spec`, `displayName`, `contextWindow`, `maxOutputTokens`, `supportsStructuredOutput`, `supportsJsonMode`, `available` (`providerRegistry.hasProvider(entry.providerId)`), and optional `fallbackModel`.
