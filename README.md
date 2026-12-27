# Kie.ai JavaScript / TypeScript SDKs

Official JavaScript & TypeScript client packages for [Kie.ai](https://kie.ai) ([API Documentation](https://docs.kie.ai)):

| Package | Path | Description |
|---|---|---|
| **`@kie-ai/sdk`** | [`packages/sdk`](./packages/sdk) | Zero-dependency Node.js 18+ / Edge ESM client for async multimodal tasks (`submit`, `status`, `poll`, `run`), live catalog pricing, HMAC webhook verification, and native Anthropic / OpenAI chat endpoints |
| **`@kie-ai/ai-sdk-provider`** | [`packages/ai-sdk-provider`](./packages/ai-sdk-provider) | [Vercel AI SDK v4](https://sdk.vercel.ai) (`ProviderV1` & `ImageModelV1`) provider routing `claude-*` through native `/anthropic/v1`, chat models through `/v1`, and async image generation through `/api/v1/jobs/createTask` |

---

## Quickstart (`@kie-ai/sdk`)

```js
import { kie } from '@kie-ai/sdk';

// 1. Run an async image or video generation job
const job = await kie.run('nano-banana-3', {
  input: {
    prompt: 'Minimalist matte ceramic coffee dripper on travertine plinth, soft morning rim light',
    resolution: '2K',
    aspect_ratio: '1:1',
  },
});
console.log('Generated asset URL:', job.urls[0]);

// 2. Call native Anthropic Messages API on the same KIE_API_KEY
const msg = await kie.anthropic.messages.create({
  model: 'claude-sonnet-5-6',
  max_tokens: 2048,
  messages: [{ role: 'user', content: 'Draft an idempotent webhook handler in TypeScript.' }],
});
```

## Quickstart (`@kie-ai/ai-sdk-provider`)

```ts
import { generateText, experimental_generateImage as generateImage } from 'ai';
import { kie } from '@kie-ai/ai-sdk-provider';

const { text } = await generateText({
  model: kie('claude-sonnet-5-6'),
  prompt: 'Design an idempotent job queue schema in PostgreSQL.',
});

const { image } = await generateImage({
  model: kie.image('nano-banana-3'),
  prompt: 'Brushed aluminum espresso machine on dark basalt counter',
  aspectRatio: '16:9',
});
```

## License

MIT — see [LICENSE](./LICENSE).
