/**
 * @kie-ai/ai-sdk-provider v0.1.0 — Vercel AI SDK v4 (`ProviderV1`) compatible provider for Kie.ai.
 *
 * - Routes `claude-*` models through `@ai-sdk/anthropic` pointed at `https://api.kie.ai/anthropic/v1`
 *   so adaptive thinking and Anthropic prompt-cache breakpoints work with zero translation loss.
 * - Routes `gpt-*`, `gemini-*`, `grok-*`, `deepseek-*`, and other chat models through
 *   `@ai-sdk/openai-compatible` pointed at `https://api.kie.ai/v1`.
 * - Exposes `kie.image('<model>')` implementing Vercel AI SDK v4 `ImageModelV1` (`doGenerate`)
 *   backed by Kie.ai's async `/api/v1/jobs/createTask` + `recordInfo` pipeline (e.g. `nano-banana-3`,
 *   `seedream/5-5-text-to-image`).
 * - Attaches `User-Agent: kie-ai-sdk-provider/0.1.0` on all outbound calls.
 */

import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { NoSuchModelError } from '@ai-sdk/provider';
import { loadApiKey } from '@ai-sdk/provider-utils';

export const PROVIDER_VERSION = '0.1.0';
export const PROVIDER_USER_AGENT = `kie-ai-sdk-provider/${PROVIDER_VERSION}`;

class KieAsyncImageModelV1 {
  constructor(modelId, settings = {}) {
    this.specificationVersion = 'v1';
    this.provider = 'kie.image';
    this.modelId = modelId;
    this.maxImagesPerCall = 1;
    this.settings = settings;
  }

  async doGenerate({ prompt, n = 1, size, aspectRatio, providerOptions, abortSignal, headers }) {
    const apiKey = loadApiKey({
      apiKey: this.settings.apiKey,
      environmentVariableName: 'KIE_API_KEY',
      description: 'Kie.ai API Key (https://kie.ai/api-key)',
    });
    const baseUrl = (this.settings.apiBaseUrl || 'https://api.kie.ai').replace(/\/+$/, '');
    const fetchFn = this.settings.fetch || globalThis.fetch;
    const kieOpts = providerOptions?.kie || {};

    const reqHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'User-Agent': PROVIDER_USER_AGENT,
      ...this.settings.headers,
      ...headers,
    };

    const images = [];
    const warnings = [];
    if (size) {
      warnings.push({
        type: 'unsupported-setting',
        setting: 'size',
        details: 'Pass resolution ("1K"|"2K"|"4K"|"8K") or size via providerOptions.kie instead.',
      });
    }

    for (let i = 0; i < Math.max(1, n); i += 1) {
      const input = {
        prompt,
        ...(aspectRatio ? { aspect_ratio: aspectRatio } : {}),
        ...kieOpts,
      };

      const createRes = await fetchFn(`${baseUrl}/api/v1/jobs/createTask`, {
        method: 'POST',
        headers: reqHeaders,
        body: JSON.stringify({ model: this.modelId, input }),
        signal: abortSignal,
      });
      const createJson = await createRes.json();
      if (!createRes.ok || createJson?.code !== 200 || !createJson?.data?.taskId) {
        throw new Error(
          `Kie createTask failed (${createJson?.code ?? createRes.status}): ${createJson?.msg || JSON.stringify(createJson)}`
        );
      }

      const taskId = createJson.data.taskId;
      const deadline = Date.now() + (Number(this.settings.pollTimeoutMs) || 240000);
      let imageUrl = null;

      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 2200));
        const pollRes = await fetchFn(
          `${baseUrl}/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`,
          { headers: reqHeaders, signal: abortSignal }
        );
        const pollJson = await pollRes.json();
        const state = String(pollJson?.data?.state || '').toLowerCase();
        if (state === 'success') {
          const rj =
            typeof pollJson.data.resultJson === 'string'
              ? JSON.parse(pollJson.data.resultJson)
              : pollJson.data.resultJson;
          const urls = rj?.resultUrls || rj?.result_urls || [];
          imageUrl = urls[0];
          break;
        }
        if (state === 'fail' || state === 'failed') {
          throw new Error(`Kie image task ${taskId} failed: ${pollJson?.data?.failMsg || 'upstream error'}`);
        }
      }

      if (!imageUrl) {
        throw new Error(`Kie image task ${taskId} timed out waiting for result URL`);
      }

      const imgRes = await fetchFn(imageUrl, { signal: abortSignal });
      if (!imgRes.ok) throw new Error(`Failed downloading generated image ${imageUrl}: HTTP ${imgRes.status}`);
      images.push(new Uint8Array(await imgRes.arrayBuffer()));
    }

    return {
      images,
      warnings,
      response: {
        timestamp: new Date(),
        modelId: this.modelId,
        headers: undefined,
      },
    };
  }
}

export function createKie(options = {}) {
  const apiBase = (options.apiBaseUrl || process.env.KIE_API_BASE || 'https://api.kie.ai').replace(/\/+$/, '');
  const getKey = () =>
    loadApiKey({
      apiKey: options.apiKey,
      environmentVariableName: 'KIE_API_KEY',
      description: 'Kie.ai API Key (https://kie.ai/api-key)',
    });

  const mergedHeaders = {
    'User-Agent': PROVIDER_USER_AGENT,
    ...options.headers,
  };

  let openaiCompat = null;
  let anthropicNative = null;

  const getOpenAIProvider = () => {
    if (!openaiCompat) {
      openaiCompat = createOpenAICompatible({
        name: 'kie',
        baseURL: options.openaiBaseURL || `${apiBase}/v1`,
        apiKey: getKey(),
        headers: mergedHeaders,
        fetch: options.fetch,
      });
    }
    return openaiCompat;
  };

  const getAnthropicProvider = () => {
    if (!anthropicNative) {
      const key = getKey();
      anthropicNative = createAnthropic({
        baseURL: options.anthropicBaseURL || `${apiBase}/anthropic/v1`,
        apiKey: `Bearer ${key}`,
        headers: {
          Authorization: `Bearer ${key}`,
          ...mergedHeaders,
        },
        fetch: options.fetch,
      });
    }
    return anthropicNative;
  };

  const createLanguageModel = (modelId, modelSettings = {}) => {
    const cleanId = String(modelId || '').replace(/^kie_ai\//, '');
    const forceOpenAI = modelSettings.wire === 'openai' || options.useAnthropicWire === false;
    if (!forceOpenAI && cleanId.toLowerCase().startsWith('claude-')) {
      return getAnthropicProvider().languageModel(cleanId, modelSettings);
    }
    return getOpenAIProvider().chatModel(cleanId, modelSettings);
  };

  const createImageModel = (modelId, imageSettings = {}) =>
    new KieAsyncImageModelV1(modelId, { ...options, ...imageSettings, apiBaseUrl: apiBase });

  const provider = function kieModel(modelId, modelSettings) {
    if (new.target) {
      throw new Error('The Kie provider function cannot be called with the new keyword.');
    }
    return createLanguageModel(modelId, modelSettings);
  };

  provider.languageModel = createLanguageModel;
  provider.chat = (modelId, settings) => getOpenAIProvider().chatModel(modelId, settings);
  provider.anthropic = (modelId, settings) => getAnthropicProvider().languageModel(modelId, settings);
  provider.image = createImageModel;
  provider.imageModel = createImageModel;
  provider.textEmbeddingModel = (modelId) => {
    throw new NoSuchModelError({ modelId, modelType: 'textEmbeddingModel' });
  };

  return provider;
}

export const kie = createKie();
export default kie;
