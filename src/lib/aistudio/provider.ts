import {
  resolveLocalEndpoint,
  type ProviderSettingsSnapshot,
} from '../api/chat-client';
import { settingsStore } from '../stores/settings.svelte';
import { modelsStore } from '../stores/models.svelte';
import { configureNativeTokenizer } from '../utils/tokens';

export function studioProvider(): string {
  return String((settingsStore as any)?.apiProviders?.activeProvider || 'Local LLM');
}

export function buildStudioSnapshot(activeProvider = studioProvider()): ProviderSettingsSnapshot {
  const api: any = (settingsStore as any).apiProviders;
  const llm: any = (settingsStore as any).localLlm;
  const serverStatus: any = modelsStore.serverStatus;
  configureNativeTokenizer(llm?.serverEndpoint, activeProvider === 'Local LLM');
  return {
    activeProvider,
    apiKeys: api?.apiKeys || {},
    baseUrls: api?.baseUrls || {},
    models: api?.models || {},
    useEndpointSamplers: llm?.useEndpointSamplers === true,
    localEndpoint: resolveLocalEndpoint(llm?.serverEndpoint),
    slotIsolation: llm?.isolateBackgroundSlots === true,
    slotIsolationActive: serverStatus?.status === 'running' && serverStatus?.slotIsolationActive === true,
    managedLocalPort: serverStatus?.status === 'running' ? serverStatus.port : undefined,
    temperature: Number(llm?.temperature ?? 0.8),
    topP: Number(llm?.topP ?? 0.9),
    maxTokens: Number(llm?.maxTokens ?? 4096),
    frequencyPenalty: Number(llm?.frequencyPenalty ?? 0),
    presencePenalty: Number(llm?.presencePenalty ?? 0),
    stopStrings: llm?.stopStrings || '',
    reasoningEffort: llm?.reasoningEffort || 'medium',
    enableReasoningMode: llm?.enableReasoningMode ?? false,
    enableAdvancedSampling: llm?.enableAdvancedSampling ?? false,
    minPEnabled: llm?.minPEnabled,
    dynamicTempEnabled: llm?.dynamicTempEnabled,
    xtcEnabled: llm?.xtcEnabled,
    topKEnabled: llm?.topKEnabled,
    topK: llm?.topK,
    repeatEnabled: llm?.repeatEnabled,
    repeatPenalty: llm?.repeatPenalty,
    repeatLastN: llm?.repeatLastN,
    dryPenaltyLastN: llm?.dryPenaltyLastN,
    dryEnabled: llm?.dryEnabled,
    adaptivePEnabled: llm?.adaptivePEnabled,
    adaptiveTarget: llm?.adaptiveTarget,
    adaptiveDecay: llm?.adaptiveDecay,
    topNSigmaEnabled: llm?.topNSigmaEnabled,
    topNSigma: llm?.topNSigma,
    minP: llm?.minP,
    dynamicTempMin: llm?.dynamicTempMin,
    dynamicTempMax: llm?.dynamicTempMax,
    xtcProbability: llm?.xtcProbability,
    xtcThreshold: llm?.xtcThreshold,
    dryMultiplier: llm?.dryMultiplier,
    dryBase: llm?.dryBase,
    dryAllowedLength: llm?.dryAllowedLength,
    contextSize: llm?.contextSize,
  };
}
