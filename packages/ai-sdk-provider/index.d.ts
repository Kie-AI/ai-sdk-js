import type { ImageModelV1, LanguageModelV1, ProviderV1 } from '@ai-sdk/provider';

export declare const PROVIDER_VERSION: string;
export declare const PROVIDER_USER_AGENT: string;

export interface KieProviderSettings {
  apiKey?: string;
  apiBaseUrl?: string;
  openaiBaseURL?: string;
  anthropicBaseURL?: string;
  useAnthropicWire?: boolean;
  pollTimeoutMs?: number;
  headers?: Record<string, string>;
  fetch?: typeof globalThis.fetch;
}

export interface KieModelSettings {
  wire?: 'anthropic' | 'openai';
  [key: string]: unknown;
}

export interface KieProvider extends ProviderV1 {
  (modelId: string, settings?: KieModelSettings): LanguageModelV1;
  languageModel(modelId: string, settings?: KieModelSettings): LanguageModelV1;
  chat(modelId: string, settings?: Record<string, unknown>): LanguageModelV1;
  anthropic(modelId: string, settings?: Record<string, unknown>): LanguageModelV1;
  image(modelId: string, settings?: KieProviderSettings): ImageModelV1;
  imageModel(modelId: string, settings?: KieProviderSettings): ImageModelV1;
}

export declare function createKie(options?: KieProviderSettings): KieProvider;
export declare const kie: KieProvider;
export default kie;
