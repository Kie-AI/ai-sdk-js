/**
 * @kie-ai/sdk v0.1.0 — Zero-dependency Node 18+ / Edge ESM client for Kie.ai
 * Supports async media tasks (`submit`, `status`, `poll`, `run`), catalog pricing & credit balance,
 * HMAC webhook signature verification, and native OpenAI / Anthropic / Codex chat wrappers.
 */

import crypto from 'node:crypto';

export const SDK_VERSION = '0.1.0';
export const DEFAULT_USER_AGENT = `kie-sdk-js/${SDK_VERSION}`;
export const DEFAULT_API_BASE = 'https://api.kie.ai';

export class KieApiError extends Error {
  constructor(message, { status = 0, code = null, taskId = null, details = null } = {}) {
    super(message);
    this.name = 'KieApiError';
    this.status = status;
    this.code = code;
    this.taskId = taskId;
    this.details = details;
  }
}

export function extractResultUrls(taskData) {
  const rj = taskData?.resultJson;
  if (!rj) return [];
  const obj = typeof rj === 'string' ? JSON.parse(rj) : rj;
  if (Array.isArray(obj?.resultUrls)) return obj.resultUrls;
  if (Array.isArray(obj?.result_urls)) return obj.result_urls;
  if (Array.isArray(obj?.data?.resultUrls)) return obj.data.resultUrls;
  if (Array.isArray(obj?.data?.result_urls)) return obj.data.result_urls;
  if (Array.isArray(obj?.data?.origin_urls)) return obj.data.origin_urls;
  if (typeof obj?.resultUrl === 'string') return [obj.resultUrl];
  if (typeof obj?.video_url === 'string') return [obj.video_url];
  if (typeof obj?.audio_url === 'string') return [obj.audio_url];
  return [];
}

async function* parseSseStream(response) {
  if (!response.body) return;
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    let nlIndex;
    while ((nlIndex = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, nlIndex).trim();
      buffer = buffer.slice(nlIndex + 1);
      if (!line || !line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return;
      try {
        yield JSON.parse(payload);
      } catch {
        // Ignore non-JSON keepalive comments
      }
    }
  }
}

export class KieClient {
  constructor({
    apiKey = process.env.KIE_API_KEY || '',
    baseUrl = process.env.KIE_API_BASE || DEFAULT_API_BASE,
    timeoutMs = 60000,
    userAgent = DEFAULT_USER_AGENT,
    fetch: customFetch = globalThis.fetch,
  } = {}) {
    this.apiKey = String(apiKey || '').trim();
    this.baseUrl = String(baseUrl || DEFAULT_API_BASE).replace(/\/+$/, '');
    this.timeoutMs = timeoutMs;
    this.userAgent = userAgent || DEFAULT_USER_AGENT;
    this._fetch = customFetch;

    this.chat = {
      completions: {
        create: (params, reqOpts) => this._chatCompletion(params, reqOpts),
      },
    };

    this.anthropic = {
      messages: {
        create: (params, reqOpts) => this._anthropicMessages(params, reqOpts),
      },
    };

    this.responses = {
      create: (params, reqOpts) => this._codexResponses(params, reqOpts),
    };
  }

  _requireKey() {
    const key = this.apiKey || String(process.env.KIE_API_KEY || '').trim();
    if (!key) {
      throw new KieApiError(
        'Missing KIE_API_KEY. Create an API key with 80 free credits at https://kie.ai/api-key',
        { status: 401 }
      );
    }
    return key;
  }

  _headers(extra = {}, { auth = true, anthropicWire = false } = {}) {
    const h = {
      'Content-Type': 'application/json',
      'User-Agent': this.userAgent,
      ...extra,
    };
    if (auth) {
      const key = this._requireKey();
      h.Authorization = `Bearer ${key}`;
      if (anthropicWire) {
        h['x-api-key'] = `Bearer ${key}`;
        if (!h['anthropic-version']) h['anthropic-version'] = '2023-06-01';
      }
    }
    return h;
  }

  async _requestJson(pathname, { method = 'GET', body, headers, auth = true, timeoutMs, unwrapData = true } = {}) {
    const url = pathname.startsWith('http') ? pathname : `${this.baseUrl}${pathname}`;
    const res = await this._fetch(url, {
      method,
      headers: this._headers(headers, { auth }),
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs || this.timeoutMs),
    });
    const text = await res.text();
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      throw new KieApiError(`HTTP ${res.status} non-JSON response from ${url}: ${text.slice(0, 200)}`, {
        status: res.status,
      });
    }
    if (!res.ok || (unwrapData && parsed?.code !== undefined && parsed.code !== 200)) {
      throw new KieApiError(
        parsed?.msg || parsed?.error?.message || `Kie API error (${parsed?.code ?? res.status})`,
        {
          status: res.status,
          code: parsed?.code ?? parsed?.error?.code ?? null,
          details: parsed,
        }
      );
    }
    return unwrapData && parsed?.data !== undefined ? parsed.data : parsed;
  }

  /**
   * Submit an asynchronous media generation task (`POST /api/v1/jobs/createTask`).
   * @returns {Promise<{ taskId: string }>}
   */
  async submit(modelOrParams, maybeOptions = {}) {
    const params =
      typeof modelOrParams === 'string'
        ? { model: modelOrParams, ...maybeOptions }
        : modelOrParams || {};
    const { model, input = {}, callBackUrl } = params;
    if (!model) throw new KieApiError('submit() requires a `model` identifier');

    const payload = { model, input };
    if (callBackUrl) payload.callBackUrl = callBackUrl;

    const data = await this._requestJson('/api/v1/jobs/createTask', {
      method: 'POST',
      body: payload,
      unwrapData: true,
    });
    if (!data?.taskId) {
      throw new KieApiError(`Unexpected createTask response: ${JSON.stringify(data)}`, { details: data });
    }
    return { taskId: data.taskId };
  }

  /**
   * Fetch current status and result payload for an existing taskId (`GET /api/v1/jobs/recordInfo`).
   */
  async status(taskId) {
    if (!taskId) throw new KieApiError('status() requires a `taskId`');
    const data = await this._requestJson(`/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`, {
      method: 'GET',
      unwrapData: true,
    });
    const state = String(data?.state || '').toLowerCase();
    const urls = state === 'success' ? extractResultUrls(data) : [];
    const parsedResult =
      typeof data?.resultJson === 'string' && data.resultJson
        ? JSON.parse(data.resultJson)
        : data?.resultJson ?? null;
    return {
      taskId,
      state,
      creditsConsumed: data?.creditsConsumed ?? null,
      urls,
      result: parsedResult,
      failCode: data?.failCode ?? null,
      failMsg: data?.failMsg ?? null,
      raw: data,
    };
  }

  /**
   * Poll an asynchronous `taskId` until `state === 'success'` or `'fail'`.
   */
  async poll(taskId, { timeoutMs = 600000, intervalMs = 2500, onProgress, signal } = {}) {
    const deadline = Date.now() + Math.max(1000, timeoutMs);
    while (true) {
      if (signal?.aborted) {
        throw new KieApiError(`Polling aborted for task ${taskId}`, { taskId });
      }
      const info = await this.status(taskId);
      if (typeof onProgress === 'function') onProgress(info);

      if (info.state === 'success') return info;
      if (info.state === 'fail' || info.state === 'failed') {
        throw new KieApiError(
          `Task ${taskId} failed: ${info.failMsg || info.failCode || 'upstream failure (0 credits charged)'}`,
          { code: info.failCode, taskId, details: info.raw }
        );
      }
      if (Date.now() >= deadline) {
        throw new KieApiError(`Timed out polling task ${taskId} after ${timeoutMs}ms`, {
          status: 408,
          taskId,
          details: info,
        });
      }
      const sleepMs = Math.min(intervalMs, Math.max(250, deadline - Date.now()));
      await new Promise((resolve) => setTimeout(resolve, sleepMs));
    }
  }

  /**
   * Submit a task and wait for completion in one call (`fal.subscribe` equivalent).
   */
  async run(model, { input = {}, callBackUrl, timeoutMs = 600000, intervalMs = 2500, onProgress, signal } = {}) {
    const { taskId } = await this.submit({ model, input, callBackUrl });
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return this.poll(taskId, { timeoutMs, intervalMs, onProgress, signal });
  }

  /**
   * Query remaining account credits (`GET /api/v1/chat/credit`).
   */
  async balance() {
    const credits = await this._requestJson('/api/v1/chat/credit', { method: 'GET', unwrapData: true });
    return { credits: Number(credits) };
  }

  /**
   * Query public catalog pricing rows (`POST /client/v1/model-pricing/page`).
   */
  async pricing(keyword = '') {
    const data = await this._requestJson('/client/v1/model-pricing/page', {
      method: 'POST',
      auth: false,
      body: {
        pageNum: 1,
        pageSize: 100,
        modelDescription: String(keyword || '').trim(),
        interfaceType: '',
      },
      unwrapData: true,
    });
    return data?.records || data?.list || [];
  }

  /**
   * OpenAI-compatible Chat Completions (`POST /v1/chat/completions`).
   */
  async _chatCompletion(params, { timeoutMs, headers } = {}) {
    const url = `${this.baseUrl}/v1/chat/completions`;
    if (params?.stream) {
      const res = await this._fetch(url, {
        method: 'POST',
        headers: this._headers(headers, { auth: true }),
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(timeoutMs || 180000),
      });
      if (!res.ok) {
        throw new KieApiError(`Chat stream HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`, {
          status: res.status,
        });
      }
      return parseSseStream(res);
    }
    return this._requestJson('/v1/chat/completions', {
      method: 'POST',
      body: params,
      headers,
      timeoutMs: timeoutMs || 120000,
      unwrapData: false,
    });
  }

  /**
   * Native Anthropic Messages API (`POST /anthropic/v1/messages`) for Claude Opus 5.6 & Sonnet 5.6.
   */
  async _anthropicMessages(params, { timeoutMs, headers } = {}) {
    const url = `${this.baseUrl}/anthropic/v1/messages`;
    const reqHeaders = this._headers(headers, { auth: true, anthropicWire: true });
    const res = await this._fetch(url, {
      method: 'POST',
      headers: reqHeaders,
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(timeoutMs || 180000),
    });
    if (params?.stream) {
      if (!res.ok) {
        throw new KieApiError(`Anthropic stream HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`, {
          status: res.status,
        });
      }
      return parseSseStream(res);
    }
    const data = await res.json();
    if (!res.ok) {
      throw new KieApiError(data?.error?.message || `Anthropic HTTP ${res.status}`, {
        status: res.status,
        details: data,
      });
    }
    return data;
  }

  /**
   * Native OpenAI Codex Responses API (`POST /codex/v1/responses`) for GPT-6.3 Astra.
   */
  async _codexResponses(params, { timeoutMs, headers, endpoint = '/openai/v1/responses' } = {}) {
    return this._requestJson(endpoint, {
      method: 'POST',
      body: params,
      headers,
      timeoutMs: timeoutMs || 180000,
      unwrapData: false,
    });
  }
}

export function verifyWebhookHmac({ rawBody, signature, secret }) {
  if (!rawBody || !signature || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const cleanSig = String(signature).replace(/^sha256=/i, '').trim();
  if (expected.length !== cleanSig.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(cleanSig, 'utf8'));
}

export const kie = new KieClient();
export default KieClient;
