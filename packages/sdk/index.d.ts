export declare const SDK_VERSION: string;
export declare const DEFAULT_USER_AGENT: string;
export declare const DEFAULT_API_BASE: string;

export interface KieClientOptions {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  userAgent?: string;
  fetch?: typeof globalThis.fetch;
}

export interface KieSubmitParams {
  model: string;
  input: Record<string, unknown>;
  callBackUrl?: string;
}

export interface KieTaskStatus {
  taskId: string;
  state: 'waiting' | 'queuing' | 'generating' | 'success' | 'fail' | string;
  creditsConsumed: number | null;
  urls: string[];
  result: Record<string, unknown> | null;
  failCode: string | null;
  failMsg: string | null;
  raw: Record<string, unknown>;
}

export interface KiePollOptions {
  timeoutMs?: number;
  intervalMs?: number;
  onProgress?: (status: KieTaskStatus) => void;
  signal?: AbortSignal;
}

export interface KieRunOptions extends KiePollOptions {
  input: Record<string, unknown>;
  callBackUrl?: string;
}

export interface KiePricingRow {
  modelDescription: string;
  interfaceType: string;
  provider: string;
  creditPrice: string;
  creditUnit: string;
  usdPrice: string;
  anchor?: string;
}

export interface KieChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool' | 'developer';
  content: string | Array<Record<string, unknown>>;
  name?: string;
  tool_call_id?: string;
}

export interface KieChatCompletionParams {
  model: string;
  messages: KieChatMessage[];
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
  tools?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface KieAnthropicMessageParams {
  model: string;
  max_tokens: number;
  messages: Array<{ role: 'user' | 'assistant'; content: unknown }>;
  system?: string | Array<Record<string, unknown>>;
  thinking?: { type: 'adaptive' | 'enabled'; budget_tokens?: number };
  tools?: Array<Record<string, unknown>>;
  stream?: boolean;
  [key: string]: unknown;
}

export declare class KieApiError extends Error {
  status: number;
  code: string | number | null;
  taskId: string | null;
  details: unknown;
  constructor(
    message: string,
    opts?: { status?: number; code?: string | number | null; taskId?: string | null; details?: unknown }
  );
}

export declare function extractResultUrls(taskData: Record<string, unknown>): string[];
export declare function verifyWebhookHmac(opts: {
  rawBody: string | Buffer;
  signature: string;
  secret: string;
}): boolean;

export declare class KieClient {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
  userAgent: string;
  chat: {
    completions: {
      create(
        params: KieChatCompletionParams,
        reqOpts?: { timeoutMs?: number; headers?: Record<string, string> }
      ): Promise<Record<string, unknown> | AsyncGenerator<Record<string, unknown>>>;
    };
  };
  anthropic: {
    messages: {
      create(
        params: KieAnthropicMessageParams,
        reqOpts?: { timeoutMs?: number; headers?: Record<string, string> }
      ): Promise<Record<string, unknown> | AsyncGenerator<Record<string, unknown>>>;
    };
  };
  responses: {
    create(
      params: Record<string, unknown>,
      reqOpts?: { timeoutMs?: number; headers?: Record<string, string> }
    ): Promise<Record<string, unknown>>;
  };
  constructor(options?: KieClientOptions);
  submit(params: KieSubmitParams): Promise<{ taskId: string }>;
  submit(model: string, opts: Omit<KieSubmitParams, 'model'>): Promise<{ taskId: string }>;
  status(taskId: string): Promise<KieTaskStatus>;
  poll(taskId: string, opts?: KiePollOptions): Promise<KieTaskStatus>;
  run(model: string, opts: KieRunOptions): Promise<KieTaskStatus>;
  balance(): Promise<{ credits: number }>;
  pricing(keyword?: string): Promise<KiePricingRow[]>;
}

export declare const kie: KieClient;
export default KieClient;
