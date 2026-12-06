import {
  resolveLocalEndpoint,
  type ProviderSettingsSnapshot,
} from '../api/chat-client';
import { settingsStore } from '../stores/settings.svelte';

export function studioProvider(): string {
  return String((settingsStore as any)?.apiProviders?.activeProvider || 'Local LLM');
}

export function buildStudioSnapshot(activeProvider = studioProvider()): ProviderSettingsSnapshot {
  const api: any = (settingsStore as any).apiProviders;
  const llm: any = (settingsStore as any).localLlm;
  return {
    activeProvider,
    apiKeys: api?.apiKeys || {},
    baseUrls: api?.baseUrls || {},
    models: api?.models || {},
    localEndpoint: resolveLocalEndpoint(llm?.serverEndpoint),
    temperature: Number(llm?.temperature ?? 0.8),
    topP: Number(llm?.topP ?? 0.9),
    maxTokens: Number(llm?.maxTokens ?? 4096),
    frequencyPenalty: Number(llm?.frequencyPenalty ?? 0),
    presencePenalty: Number(llm?.presencePenalty ?? 0),
    stopStrings: llm?.stopStrings || '',
    reasoningEffort: llm?.reasoningEffort || 'medium',
    enableReasoningMode: llm?.enableReasoningMode ?? false,
    enableAdvancedSampling: llm?.enableAdvancedSampling ?? false,
  };
}
