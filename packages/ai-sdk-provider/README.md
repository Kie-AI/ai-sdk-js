# `@kie-ai/ai-sdk-provider` — Vercel AI SDK v4 Provider for Kie.ai

Unified [Vercel AI SDK v4](https://sdk.vercel.ai) (`ProviderV1`) integration for [Kie.ai](https://kie.ai/market/chat):

- **Automatic Native Protocol Routing**:
  - `kie('claude-opus-5-6')` and `kie('claude-sonnet-5-6')` route natively through `https://api.kie.ai/anthropic/v1` (`@ai-sdk/anthropic`) with full adaptive thinking & `cacheControl` support.
  - `kie('gpt-6-3-astra')`, `kie('gpt-6-1-terra')`, `kie('gemini-4-carbon')`, and `kie('gemini-4-neon')` route through `https://api.kie.ai/v1` (`@ai-sdk/openai-compatible`).
- **Async Commercial Image Models (`ImageModelV1`)**: Use `experimental_generateImage` with `kie.image('nano-banana-3')` (`$0.020–$0.090`, 1K–8K) or `kie.image('seedream/5-5-text-to-image')` (`21s` P50) on the exact same `KIE_API_KEY`.
- **Attribution**: Sends `User-Agent: kie-ai-sdk-provider/0.1.0`.

## Installation

```bash
npm install ai @kie-ai/ai-sdk-provider
export KIE_API_KEY="your_api_key" # 80 free test credits: https://kie.ai/api-key
```

## 1. Text, Streaming & Tool Calling (`generateText` / `streamText`)

```ts
import { generateText, streamText } from 'ai';
import { kie } from '@kie-ai/ai-sdk-provider';

// Native Anthropic wire: Claude Sonnet 5.6 ($0.80 / $4.00 per 1M tokens)
const { text } = await generateText({
  model: kie('claude-sonnet-5-6'),
  prompt: 'Design an idempotent webhook table schema in PostgreSQL.',
  providerOptions: {
    anthropic: {
      thinking: { type: 'adaptive' },
    },
  },
});

// OpenAI-compatible wire: GPT-6.3 Astra ($2.40 / $12.00 per 1M tokens)
const result = streamText({
  model: kie('gpt-6-3-astra'),
  prompt: 'Write a Next.js App Router SSE handler with backpressure safety.',
});
```

## 2. Commercial Image Generation (`experimental_generateImage`)

```ts
import { experimental_generateImage as generateImage } from 'ai';
import { kie } from '@kie-ai/ai-sdk-provider';

const { image } = await generateImage({
  model: kie.image('nano-banana-3'),
  prompt: 'Brushed aluminum espresso machine on dark basalt counter, warm morning light',
  aspectRatio: '16:9',
  providerOptions: {
    kie: {
      resolution: '2K',
      background: 'opaque',
    },
  },
});
```
