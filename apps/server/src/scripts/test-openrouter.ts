import { z } from 'zod';
import { env } from '../config/env.js';
import { OpenRouterProvider } from '../modules/ai/openrouter.provider.js';
import {
  DEFAULT_OPENROUTER_MODEL_ID,
  parseModelSpec,
} from '../modules/ai/ai-model-registry.js';

const ConnectivitySchema = z.object({
  status: z.string().min(1),
  reply: z.string().min(1),
});

async function main() {
  if (!env.OPENROUTER_API_KEY) {
    console.error('OPENROUTER_API_KEY is not configured in environment.');
    process.exit(1);
  }

  const parsed = parseModelSpec(
    env.LLM_DEFAULT_MODEL ?? DEFAULT_OPENROUTER_MODEL_ID,
    'openrouter',
  );
  const modelId = process.argv[2]?.trim() || parsed.modelId;

  const provider = new OpenRouterProvider({
    apiKey: env.OPENROUTER_API_KEY,
    baseUrl: env.OPENROUTER_BASE_URL,
    defaultTimeoutMs: env.LLM_TIMEOUT_MS,
  });

  console.log(`Testing OpenRouter connectivity...`);
  console.log(`- Base URL: ${env.OPENROUTER_BASE_URL}`);
  console.log(`- Model:    ${modelId}`);

  const startedAt = Date.now();
  const res = await provider.generateStructured({
    modelId,
    systemPrompt:
      'Respond ONLY with a valid JSON object matching {"status":"ok","reply":"<short confirmation>"}.',
    userPrompt: 'Confirm OpenRouter connectivity and state that you are ready to assist with LaTeX.',
    schema: ConnectivitySchema,
    temperature: 0,
    timeoutMs: 30_000,
  });

  console.log(`Success in ${Date.now() - startedAt}ms!`);
  console.log('Response:', JSON.stringify(res.data, null, 2));
  console.log('Usage:', JSON.stringify(res.usage, null, 2));
}

main().catch((err) => {
  console.error('OpenRouter connectivity test failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
