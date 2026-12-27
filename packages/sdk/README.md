# `@kie-ai/sdk` — Official Zero-Dependency JS/TS SDK for Kie.ai

Lightweight, zero-dependency Node 18+ and Edge TypeScript/ESM client for [Kie.ai](https://kie.ai/):

- **Async Multimodal Tasks (`submit` / `status` / `poll` / `run`)**: Run 120+ video ([Kling 4.5](https://kie.ai/kling-4-5), [Google Veo 3.1](https://kie.ai/veo-3-1), [Wan 3.0](https://kie.ai/wan3.0-video)), image ([Nano Banana 3](https://kie.ai/nano-banana-3), [GPT Image 2.6](https://kie.ai/gpt-image-2-6), [Seedream 5.5](https://kie.ai/seedream-5-5)), avatar ([OmniHuman 2.0](https://kie.ai/omnihuman-2-0)), speech ([Nemotron 3.5 Transcribe](https://kie.ai/nemotron-3-5-transcribe)), and [Music API](https://kie.ai/music-api) endpoints with zero charge on failed tasks.
- **Three Native LLM Wire Protocols**: OpenAI `/v1/chat/completions`, native Anthropic `/anthropic/v1/messages` ([Claude Opus 5.6](https://kie.ai/claude-opus-5-6)), and OpenAI Codex `/openai/v1/responses` ([GPT-6.3 Astra](https://kie.ai/gpt-6-3-astra)).
- **Built-in Telemetry Attribution**: Automatically sends `User-Agent: kie-sdk-js/0.1.0`.

## Install & Authenticate

```bash
npm install @kie-ai/sdk
export KIE_API_KEY="your_api_key" # Get 80 free test credits: https://kie.ai/api-key
```

## 1. One-Call Async Media Generation (`kie.run`)

```js
import { kie } from '@kie-ai/sdk';

// Generate a 2K transparent e-commerce product asset on Nano Banana 3 ($0.030)
const imageJob = await kie.run('nano-banana-3', {
  input: {
    prompt: 'Minimalist matte ceramic coffee dripper on travertine plinth, soft morning rim light',
    resolution: '2K',
    aspect_ratio: '1:1',
    background: 'transparent',
  },
  onProgress: (s) => console.log(`[${s.taskId}] state=${s.state}`),
});

console.log('Output PNG URL:', imageJob.urls[0]);
```

## 2. Non-Blocking Queue (`submit` + Webhook / `poll`) for Long Video Renders

```js
import { KieClient, verifyWebhookHmac } from '@kie-ai/sdk';

const client = new KieClient({ apiKey: process.env.KIE_API_KEY });

// Submit a 20-second 1080p synced-audio clip on Kling 4.5 Preview
const { taskId } = await client.submit('kling-4.5-preview/text-to-video', {
  callBackUrl: 'https://api.yourapp.com/webhooks/kie',
  input: {
    prompt: '20-second tracking shot through a sunlit robotics lab with stereo ambient servos and crisp narration.',
    resolution: '1080p',
    duration: 20,
    aspect_ratio: '16:9',
  },
});

// Or poll explicitly when webhooks are unavailable
const video = await client.poll(taskId, { timeoutMs: 540_000, intervalMs: 3000 });
console.log('Finished MP4:', video.urls[0]);
```

## 3. Native Anthropic & OpenAI Chat Wrappers on the Same Key

```js
// Native Anthropic Messages API (Claude Sonnet 5.6 at $0.80 / $4.00 per 1M tokens)
const msg = await kie.anthropic.messages.create({
  model: 'claude-sonnet-5-6',
  max_tokens: 4096,
  thinking: { type: 'adaptive' },
  messages: [{ role: 'user', content: 'Draft 3 JSON storyboard shots for a skincare product launch.' }],
});

// OpenAI-compatible Chat Completions (GPT-6.3 Astra or Gemini 4 Carbon)
const chat = await kie.chat.completions.create({
  model: 'gpt-6-3-astra',
  messages: [{ role: 'user', content: 'Convert the storyboard into strict JSON schema.' }],
});
```
