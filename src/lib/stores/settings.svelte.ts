import { i18n, type Language } from '../i18n/translations.svelte';
import { getSettings, saveSettings, getApiKeys, saveApiKeys, isTauri, invokeSafe, toggleWebServerIpc, getWebServerStatusIpc, regenerateWebServerTokenIpc, detectSystemGpuInfo, getSystemHardwareInfo, broadcastWebBridgeEvent, ambientSetOutput, normalizeCudaVariant, type CudaVariant } from '../ipc';
import type { WebServerStatus } from '../types/contracts';
import { inferSamplerSwitches, serializeLocalLlmForDisk, applyLocalLlmFromDisk } from '../utils/llm-settings-io';
import { serializeTranslatorForDisk, applyTranslatorFromDisk } from '../utils/translation-settings-io';
import { serializeToolsForDisk, applyToolsFromDisk } from '../utils/tool-settings-io';
import { serializeModulesForDisk, applyModulesFromDisk, normalizeSoulMemoryParts } from '../utils/module-settings-io';
import type { SoulMemoryParts } from '../utils/module-settings-io';
import { serializeApiProvidersExtForDisk, applyApiProvidersExtFromDisk } from '../utils/api-ext-settings-io';
import { defaultVoiceConfig } from '../utils/voice-config';
import { serializeSystemExtForDisk, applySystemExtFromDisk, normalizeSttEngine, STT_ENGINE_DEFAULT, type SttEngine } from '../utils/system-ext-settings-io';
import {
  serializeLlmPresetsForDisk, applyLlmPresetsFromDisk,
  serializeUiStateForDisk, applyUiStateFromDisk,
  DEFAULT_UI_STATE, type UiStateShape,
} from '../utils/preset-ui-settings-io';
import { STANDARD_RP_EN_TEMPLATE, STANDARD_RP_RU_TEMPLATE, resolvePresetSelection } from '../utils/prompt-engine';
import { isMainWindow } from '../window-role';
import { requestToolState } from '../settings-bridge';
import {
  mergeAudioDeviceLists,
  migrateAudioSelection,
  isOpenableDeviceId,
  probeAudioLabels,
  type NativeAudioDevice, type BrowserAudioDevice,
} from '../utils/audio-devices';
import {
  DEFAULT_IMAGEGEN_SETTINGS,
  normalizeImageGenSettings,
  normalizeImageProvider,
  type ImageGenSettings,
} from '../utils/imagegen-settings';
import type { UserPersona, SystemPromptPreset, LorebookEntry, SettingsData } from '../types/contracts';
export { DEFAULT_IMAGEGEN_SETTINGS } from '../utils/imagegen-settings';
export interface UserDataSettings {
  default_persona: string;
  default_preset: string;
  personas: Record<string, UserPersona>;
  presets: Record<string, SystemPromptPreset>;
  current_character_image?: string;
  lorebooks?: Record<string, any>;
  author_notes?: string;
  prompt_summary?: string;
  prompt_lounge?: string;
}
export interface SystemSettings {
  programLanguage: 'English' | 'Russian';
  translatorEngine: 'None' | 'Google' | 'AI Translator (Current Model)';
  translatorTargetLang: string;
  autoTranslateNewMessages: boolean;
  audioInputDevice: string;
  audioOutputDevice: string;
  ttsVoicingMode: 'Voice Everything' | 'Voice Only Quotes' | 'Voice Dialogue Lines' | 'Ignore Asterisks' | 'Voice Outside Quotes' | 'Custom Regex' | 'Custom Regex (Keep)';
  ttsCustomRegex: string;
  voiceConfig: import('../utils/voice-config').VoiceConfig;
  ttsAutoSpeak: boolean;
  sttEngine: SttEngine;
  discordRpcEnabled: boolean;
  hardware: {
    ramGb: number;
    gpuName: string;
    vramGb: number;
  };
}
export interface ApiProviderSettings {
  activeProvider: 'Mistral AI' | 'Open AI' | 'OpenRouter' | 'Anthropic' | 'Google Gemini' | 'DeepSeek' | 'Grok' | 'Qwen' | 'Z.AI' | 'Local LLM' | 'Player2';
  apiKeys: Record<string, string>;
  baseUrls: Record<string, string>;
  models: {
    openai: string;
    mistral: string;
    anthropic: string;
    gemini: string;
    deepseek: string;
    grok: string;
    qwen: string;
    zai: string;
    openrouter: string;
  };
  openrouterSearch: string;
}
export interface LocalLlmSettings {
  activePreset: string;
  contextSize: number;
  maxTokens: number;
  reasoningEffort: 'none' | 'low' | 'medium' | 'high';
  temperature: number;
  topP: number;
  frequencyPenalty: number;
  presencePenalty: number;
  serverEndpoint: string;
  autoStartLocal?: boolean;
  computeDevice: 'CPU' | 'GPU';
  gpuBackend: 'Vulkan' | 'CUDA (NVIDIA)' | 'HIP (AMD)' | 'SYCL (Intel)';
  cudaVariant?: CudaVariant;
  kvCacheType: 'f16' | 'q8_0' | 'q4_1' | 'q4_0';
  enableMlock: boolean;
  enableFlashAttention: boolean;
  enableReasoningMode: boolean;
  gpuLayers: number;
  cpuMoeLayers: number; moeCacheMib:number; moeCacheCpuShare:number;
  promptBatchSize: number;
  cpuThreads: number;
  customArgs: string;
  mainGpu: number;
  tensorSplit: string;
  chatTemplate: 'Auto' | 'ChatML' | 'Llama-3' | 'DeepSeek' | 'Qwen' | 'Mistral' | 'Alpaca';
  stopStrings: string;
  draftEnabled: boolean;
  draftFile: string;
  draftMax: number;
  mmprojEnabled: boolean;
  mmprojFile: string;
  enableAdvancedSampling: boolean;
  adaptivePEnabled: boolean;
  adaptiveTarget: number;
  adaptiveDecay: number;
  topNSigmaEnabled: boolean;
  topNSigma: number;
  minPEnabled: boolean;
  dynamicTempEnabled: boolean;
  xtcEnabled: boolean;
  topKEnabled: boolean;
  topK: number;
  repeatEnabled: boolean;
  repeatPenalty: number;
  repeatLastN: number;
  dryPenaltyLastN: number;
  dryEnabled: boolean;
  minP: number;
  dynamicTempMin: number;
  dynamicTempMax: number;
  xtcProbability: number;
  xtcThreshold: number;
  dryMultiplier: number;
  dryBase: number;
  dryAllowedLength: number;
}
export interface OpenRouterModelItem {
  id: string;
  name: string;
  context_length?: number;
}
export interface ToolCallingSettings {
  enableToolCalling: boolean;
  enabledTools: Record<string, boolean>;
  enableMcp: boolean;
  mcpServerUrl: string;
  companion_require_approval: boolean;
  toolPermissions: Record<string, ToolPermissionLevel>;
  actionPermissions: Record<string, boolean>;
  appAliases: Record<string, string>;
  appPinned: string[];
  appPinnedNames: Record<string, string>;
  appBlocked: string[];
  searxng_url: string;
  searxng_public: boolean;
}
export type ToolPermissionLevel = 'auto' | 'ask' | 'deny';
export interface CompanionSettings {
  requireApprovalForEveryAction: boolean;
}
export interface SowModulesSettings {
  enableSowSystem: boolean;
  targetFps: '30 FPS' | '60 FPS' | '120 FPS';
  backgroundType: 'Solid Color' | 'Image';
  backgroundColor: 'Black' | 'Deep Blue' | 'Vinous' | 'Dark Green' | 'Soft Purple' | 'Warm Coal Grey';
  backgroundImage: string;
  isWebServerRunning: boolean;
  webServerPort: number;
  enableAmbient: boolean;
  defaultAmbientTrack: string;
  ambientVolume: number;
  enableSoulMemory: boolean;
  soulMemoryMode: string;
  soulMemoryParts: SoulMemoryParts;
  soulMemoryBatchSize: number;
  soulMemoryDiaryMode: string;
  enableSummary: boolean;
  summaryInterval: number;
  enableLounge: boolean;
  loungeVoice: boolean;
  emotionBodyEnabled: boolean;
  emotionBodyStrength: number;
}
export interface AudioDeviceOption {
  deviceId: string;
  label: string;
  openId?: string;
  nativeKey?: string;
}
const STORAGE_KEY_SYSTEM = 'sow_system_settings';
const STORAGE_KEY_API = 'sow_api_provider_settings';
const STORAGE_KEY_LLM = 'sow_local_llm_settings';
const STORAGE_KEY_PRESETS = 'sow_llm_presets';
  const STORAGE_KEY_TOOLS = 'sow_tool_calling_settings';
  const STORAGE_KEY_MODULES = 'sow_modules_settings';
  const STORAGE_KEY_USERDATA = 'sow_userdata_settings';
  const STORAGE_KEY_IMAGEGEN = 'sow_imagegen_settings';
export const DEFAULT_MODULES_SETTINGS: SowModulesSettings = {
  enableSowSystem: true,
  targetFps: '60 FPS',
  backgroundType: 'Solid Color',
  backgroundColor: 'Black',
  backgroundImage: 'Cyberpunk Room',
  isWebServerRunning: false,
  webServerPort: 8000,
    enableAmbient: false,
    defaultAmbientTrack: 'Light Rain',
    ambientVolume: 50,
  enableSoulMemory: true,
  soulMemoryMode: 'Full synchronization (Mode 0: memory + topics + diary)',
  soulMemoryParts: { character: true, user: true, topics: true, reflection: true, diary: true },
  soulMemoryBatchSize: 5,
  soulMemoryDiaryMode: 'always',
  enableSummary: true,
  summaryInterval: 20,
  enableLounge: true,
  loungeVoice: true,
  emotionBodyEnabled: true,
  emotionBodyStrength: 1
};
export function sanitizePermissionMap(
  raw: unknown,
): Record<string, ToolPermissionLevel> {
  const out: Record<string, ToolPermissionLevel> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (v === 'auto' || v === 'ask' || v === 'deny') out[k] = v;
    }
  }
  return out;
}
export function sanitizeAppAliases(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const phrase = String(k ?? '').trim().toLowerCase();
      const entryId = String(v ?? '').trim();
      if (phrase && entryId) out[phrase] = entryId;
    }
  }
  return out;
}
export const DEFAULT_TOOL_CALLING_SETTINGS: ToolCallingSettings = {
  enableToolCalling: true,
  enabledTools: {
    web_search: true,
    browse_web: true,
    gui_action: false,
    file_organizer: true,
    app_control: false,
    get_environment_snapshot: false,
    get_hardware_specs: false,
    read_clipboard: false,
    open_url: true,
    get_system_info: true,
    media_control: true,
    take_screenshot: false,
    capture_screen_region: false
  },
  enableMcp: false,
  mcpServerUrl: 'http://127.0.0.1:8000',
  companion_require_approval: true,
  toolPermissions: {
    web_search: 'auto',
    browse_web: 'ask',
    gui_action: 'ask',
    file_organizer: 'auto',
    app_control: 'auto',
    get_environment_snapshot: 'auto',
    get_hardware_specs: 'auto',
    read_clipboard: 'ask',
    open_url: 'ask',
    get_system_info: 'auto',
    media_control: 'auto',
    take_screenshot: 'ask',
    capture_screen_region: 'ask'
  },
  actionPermissions: {
    'file_organizer.apply': true,
    'app_control.terminate': true,
    'app_control.launch': true
  },
  appAliases: {},
  appPinned: [],
  appPinnedNames: {},
  appBlocked: [],
  searxng_url: '',
  searxng_public: true
};
export const CONTEXT_VALUES = [
  512, 1024, 2048, 4096, 8192, 16384, 32768, 49152, 65536, 98304, 131072,
  262144, 524288, 1048576, 2097152, -1
];
const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  programLanguage: 'English',
  translatorEngine: 'None',
  translatorTargetLang: 'English',
  autoTranslateNewMessages: true,
  audioInputDevice: 'default',
  audioOutputDevice: 'default',
  ttsVoicingMode: 'Voice Everything',
  ttsCustomRegex: '',
  voiceConfig: { ...defaultVoiceConfig },
  ttsAutoSpeak: true,
  sttEngine: STT_ENGINE_DEFAULT,
  discordRpcEnabled: true,
  hardware: {
    ramGb: 0,
    gpuName: '',
    vramGb: 0,
  }
};
export const DEFAULT_OPENROUTER_MODELS: OpenRouterModelItem[] = [
  { id: 'anthropic/claude-3.5-sonnet', name: 'Claude 3.5 Sonnet' },
  { id: 'anthropic/claude-3.5-haiku', name: 'Claude 3.5 Haiku' },
  { id: 'deepseek/deepseek-chat', name: 'DeepSeek V3 (671B)' },
  { id: 'deepseek/deepseek-r1', name: 'DeepSeek R1 (Reasoning)' },
  { id: 'openai/gpt-4o', name: 'OpenAI GPT-4o' },
  { id: 'openai/gpt-4o-mini', name: 'OpenAI GPT-4o mini' },
  { id: 'openai/o1-mini', name: 'OpenAI o1-mini' },
  { id: 'google/gemini-2.0-flash-exp:free', name: 'Google Gemini 2.0 Flash (Free)' },
  { id: 'google/gemini-pro-1.5', name: 'Google Gemini 1.5 Pro' },
  { id: 'meta-llama/llama-3.3-70b-instruct', name: 'Llama 3.3 70B Instruct' },
  { id: 'mistralai/mistral-large-2411', name: 'Mistral Large 2411' },
  { id: 'qwen/qwen-2.5-72b-instruct', name: 'Qwen 2.5 72B Instruct' },
  { id: 'x-ai/grok-2-1212', name: 'xAI Grok 2' },
  { id: 'gryphe/mythomax-l2-13b', name: 'MythoMax L2 13B (Roleplay Classic)' },
  { id: 'sao10k/l3-euryale-70b', name: 'Euryale L3 70B (RP Specialist)' },
  { id: 'cognitivecomputations/dolphin-2.9.2-qwen2-72b', name: 'Dolphin 2.9.2 Qwen2 72B' }
];
const DEFAULT_API_SETTINGS: ApiProviderSettings = {
  activeProvider: 'Open AI',
  apiKeys: {
    'Mistral AI': '',
    'Open AI': '',
    'OpenRouter': '',
    'Anthropic': '',
    'Google Gemini': '',
    'DeepSeek': '',
    'Grok': '',
    'Qwen': '',
    'Z.AI': ''
  },
  baseUrls: {
    'Mistral AI': '',
    'Open AI': '',
    'OpenRouter': '',
    'Anthropic': '',
    'Google Gemini': '',
    'DeepSeek': '',
    'Grok': '',
    'Qwen': '',
    'Z.AI': ''
  },
  models: {
    openai: 'gpt-6-luna',
    mistral: 'mistral-small-latest',
    anthropic: 'claude-sonnet-5-5',
    gemini: 'gemini-3.8-flash',
    deepseek: 'deepseek-flash',
    grok: 'grok-4.3',
    qwen: 'qwen3.8-flash',
    zai: 'glm-5.3-flash',
    openrouter: 'anthropic/claude-sonnet-5-5'
  },
  openrouterSearch: ''
};
const OPTIONAL_SAMPLER_DEFAULTS = {
  topKEnabled: false,
  topK: 64,
  repeatEnabled: false,
  repeatPenalty: 1.05,
  repeatLastN: 256,
  dryPenaltyLastN: 0,
  adaptivePEnabled: false,
  adaptiveTarget: 0.55,
  adaptiveDecay: 0.9,
  topNSigmaEnabled: false,
  topNSigma: 2.5,
} as const;
export const REFERENCE_ADVANCED_SAMPLING = {
  ...OPTIONAL_SAMPLER_DEFAULTS,
  minPEnabled: true,
  dynamicTempEnabled: false,
  xtcEnabled: false,
  dryEnabled: false,
  minP: 0.05,
  dynamicTempMin: 0,
  dynamicTempMax: 0,
  xtcProbability: 0,
  xtcThreshold: 0.1,
  dryMultiplier: 0,
  dryBase: 1.75,
  dryAllowedLength: 2,
} as const;
export const DEFAULT_LLM_SETTINGS: LocalLlmSettings = {
  activePreset: 'Default',
  contextSize: 8192,
  maxTokens: 4096,
  reasoningEffort: 'medium',
  temperature: 0.7,
  topP: 0.9,
  frequencyPenalty: 0.0,
  presencePenalty: 0.0,
  serverEndpoint: 'http://127.0.0.1:48596',
  autoStartLocal: true,
  computeDevice: 'GPU',
  gpuBackend: 'Vulkan',
  cudaVariant: '12.4',
  kvCacheType: 'f16',
  enableMlock: false,
  enableFlashAttention: true,
  enableReasoningMode: true,
  gpuLayers: 99,
  cpuMoeLayers: 0, moeCacheMib:0, moeCacheCpuShare:0,
  promptBatchSize: 2048,
  cpuThreads: 0,
  customArgs: '',
  mainGpu: -1,
  tensorSplit: '',
  chatTemplate: 'Auto',
  stopStrings: '',
  draftEnabled: false,
  draftFile: '',
  draftMax: 16,
  mmprojEnabled: false,
  mmprojFile: '',
  enableAdvancedSampling: false,
  ...REFERENCE_ADVANCED_SAMPLING,
};
const ORIGINAL_PRESET_DEFAULTS = {
  ...DEFAULT_LLM_SETTINGS,
  dynamicTempEnabled: true,
  xtcEnabled: true,
  dryEnabled: true,
  adaptiveTarget: 0.6,
  dynamicTempMin: 0.75,
  dynamicTempMax: 1.25,
  xtcProbability: 0.5,
  dryMultiplier: 0.8,
};
const ROLEPLAY_SAMPLING = {
  ...REFERENCE_ADVANCED_SAMPLING,
  enableAdvancedSampling: true,
  adaptivePEnabled: true,
  topNSigmaEnabled: true,
  temperature: 1,
  topP: 1,
  frequencyPenalty: 0,
  presencePenalty: 0,
};
const INITIAL_PRESETS: Record<string, Partial<LocalLlmSettings>> = {
  'Default': { ...ORIGINAL_PRESET_DEFAULTS },
  'Roleplay Classic': {
    ...ORIGINAL_PRESET_DEFAULTS,
    contextSize: 16384,
    maxTokens: 4096,
    temperature: 0.85,
    topP: 0.95,
    enableAdvancedSampling: true,
    minP: 0.08,
    dryMultiplier: 0.8,
    dryBase: 1.75,
    dryAllowedLength: 2
  },
  'Creative Storyteller': {
    ...ORIGINAL_PRESET_DEFAULTS,
    contextSize: 32768,
    maxTokens: 4096,
    temperature: 1.05,
    topP: 0.92,
    enableAdvancedSampling: true,
    minP: 0.05,
    dynamicTempMin: 0.7,
    dynamicTempMax: 1.3,
    xtcProbability: 0.35,
    xtcThreshold: 0.1,
    dryMultiplier: 0.7,
    dryBase: 1.75,
    dryAllowedLength: 2
  },
  'Roleplay Natural': {
    ...ROLEPLAY_SAMPLING,
    adaptivePEnabled: false,
    topNSigmaEnabled: false,
    minPEnabled: true,
    minP: 0.05,
  },
  'Roleplay Balanced': {
    ...ROLEPLAY_SAMPLING,
    temperature: 0.9,
    topKEnabled: true,
    topK: 64,
    adaptiveTarget: 0.55,
    topNSigma: 3,
    minP: 0.05,
  },
  'Roleplay Creative': {
    ...ROLEPLAY_SAMPLING,
    adaptiveTarget: 0.5,
    topNSigma: 3.5,
    minP: 0.03,
  },
  'Roleplay Restrained': {
    ...ROLEPLAY_SAMPLING,
    temperature: 0.85,
    topKEnabled: true,
    topK: 20,
    adaptiveTarget: 0.65,
    topNSigma: 2.5,
    minP: 0.03,
  },
};
function refreshStockSampling(presets: Record<string, Partial<LocalLlmSettings>>) {
  for (const [name, minP, adaptiveTarget] of [
    ['Roleplay Balanced', 0.02, 0.55],
    ['Roleplay Balanced', 0.05, 0.55],
    ['Roleplay Restrained', 0.03, 0.65],
    ['Roleplay Creative', 0.01, 0.45],
  ] as const) {
    const saved = presets[name];
    if (!saved || saved.minP !== minP || saved.adaptiveTarget !== adaptiveTarget) continue;
    const previous: Partial<LocalLlmSettings> = {
      ...ROLEPLAY_SAMPLING,
      topNSigma: INITIAL_PRESETS[name].topNSigma,
      minP,
      adaptiveTarget,
    };
    if (Object.entries(saved).every(([key, value]) => Object.hasOwn(previous, key) && previous[key as keyof LocalLlmSettings] === value)) {
      presets[name] = { ...INITIAL_PRESETS[name] };
    }
  }
}
export function cleanGpuName(raw: string): string {
  return (raw || '')
    .replace(/^ANGLE\s*\(/, '')
    .replace(/\)$/, '')
    .replace(/^(NVIDIA|AMD|Intel)\s*,\s*/i, '')
    .replace(/\s*\(0x[0-9a-fA-F]+\)?/g, '')
    .replace(/,\s*(Direct3D\d*|D3D\d*|OpenGL|Vulkan|Metal).*$/i, '')
    .replace(/\s+(Direct3D\d*|vs_\d+_\d+|ps_\d+_\d+|D3D\d*|OpenGL|Vulkan|Metal).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}
function detectGpu(): string {
  if (typeof window === 'undefined') return 'GPU / CPU';
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (gl) {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
        if (renderer && typeof renderer === 'string') {
          const m = renderer.match(/(NVIDIA GeForce[^\,\)]+|NVIDIA[^\,\)]+|AMD Radeon[^\,\)]+|Radeon[^\,\)]+|Intel\(R\)\s+Arc[^\,\)]+|Intel[^\,\)]+|Apple M\d[^\,\)]*)/i);
          if (m && m[1]) {
            return cleanGpuName(m[1]) || cleanGpuName(renderer) || 'GPU / CPU';
          }
          return cleanGpuName(renderer) || 'GPU / CPU';
        }
      }
    }
  } catch {}
  return 'GPU / CPU';
}
function detectRam(): number {
  if (typeof navigator !== 'undefined' && 'deviceMemory' in navigator) {
    const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
    if (typeof mem === 'number' && mem > 0) {
      return mem;
    }
  }
  return 16;
}
export function normalizePersona(key: string, raw: any): UserPersona {
  if (!raw || typeof raw !== 'object') {
    return {
      id: key,
      name: key,
      user_name: key,
      avatar: '',
      user_avatar: '',
      description: '',
      user_description: '',
    };
  }
  const name = raw.name || raw.user_name || key;
  const description = raw.description || raw.user_description || '';
  const avatar = raw.avatar || raw.user_avatar || '';
  return {
    ...raw,
    id: raw.id || key,
    name,
    user_name: name,
    description,
    user_description: description,
    avatar,
    user_avatar: avatar,
  };
}
export function upgradePresets(presets: Record<string, SystemPromptPreset>): Record<string, SystemPromptPreset> {
  const isLegacy = (p?: SystemPromptPreset) => {
    if (!p) return true;
    const txt = p.prompt || p.content || '';
    return !txt || txt.length < 150 || txt.includes('neverending story');
  };
  const res = { ...presets };
  const standardEn = res['Standard RP'] || res['Standart RP'];
  if (isLegacy(standardEn)) {
    const updated: SystemPromptPreset = {
      id: 'Standard RP',
      name: 'Standard RP',
      content: STANDARD_RP_EN_TEMPLATE,
      prompt: STANDARD_RP_EN_TEMPLATE,
      order: ['System prompt', "Character's information", 'Persona information', 'Lorebook', 'Story Summary', "Author's notes"],
    };
    res['Standard RP'] = updated;
    res['Standart RP'] = { ...updated, id: 'Standart RP', name: 'Standart RP' };
  }
  const standardRu = res['Standard RP RU'] || res['Standart RP RU'];
  if (isLegacy(standardRu)) {
    const updatedRu: SystemPromptPreset = {
      id: 'Standard RP RU',
      name: 'Standard RP RU',
      content: STANDARD_RP_RU_TEMPLATE,
      prompt: STANDARD_RP_RU_TEMPLATE,
      order: ['System prompt', "Character's information", 'Persona information', 'Lorebook', 'Story Summary', "Author's notes"],
    };
    res['Standard RP RU'] = updatedRu;
    res['Standart RP RU'] = { ...updatedRu, id: 'Standart RP RU', name: 'Standart RP RU' };
  }
  return res;
}
class SettingsStore {
  system = $state<SystemSettings>({ ...DEFAULT_SYSTEM_SETTINGS });
  apiProviders = $state<ApiProviderSettings>({ ...DEFAULT_API_SETTINGS });
  localLlm = $state<LocalLlmSettings>({ ...DEFAULT_LLM_SETTINGS });
  presets = $state<Record<string, Partial<LocalLlmSettings>>>({ ...INITIAL_PRESETS });
  tools = $state<ToolCallingSettings>(JSON.parse(JSON.stringify(DEFAULT_TOOL_CALLING_SETTINGS)));
  modules = $state<SowModulesSettings>(JSON.parse(JSON.stringify(DEFAULT_MODULES_SETTINGS)));
  webServerStatus = $state<WebServerStatus>({
    is_running: false,
    host: '0.0.0.0',
    port: 8000,
    token: '',
    local_ip: '127.0.0.1',
    url: ''
  });
  imageGen = $state<ImageGenSettings>(JSON.parse(JSON.stringify(DEFAULT_IMAGEGEN_SETTINGS)));
  userData = $state<UserDataSettings>({
    default_persona: 'persona_default',
    default_preset: '',
    personas: {
      persona_default: {
        id: 'persona_default',
        name: 'User',
        avatar: '',
        description: 'An ordinary traveler seeking answers to their questions.',
        created_at: new Date().toISOString(),
      },
    },
    presets: {
      'Standard RP': {
        id: 'Standard RP',
        name: 'Standard RP',
        content: STANDARD_RP_EN_TEMPLATE,
        prompt: STANDARD_RP_EN_TEMPLATE,
        order: [
          'System prompt',
          "Character's information",
          'Persona information',
          'Lorebook',
          'Story Summary',
          "Author's notes",
        ],
      },
      'Standard RP RU': {
        id: 'Standard RP RU',
        name: 'Standard RP RU',
        content: STANDARD_RP_RU_TEMPLATE,
        prompt: STANDARD_RP_RU_TEMPLATE,
        order: [
          'System prompt',
          "Character's information",
          'Persona information',
          'Lorebook',
          'Story Summary',
          "Author's notes",
        ],
      },
      'Standart RP': {
        id: 'Standart RP',
        name: 'Standart RP',
        content: STANDARD_RP_EN_TEMPLATE,
        prompt: STANDARD_RP_EN_TEMPLATE,
        order: [
          'System prompt',
          "Character's information",
          'Persona information',
          'Lorebook',
          'Story Summary',
          "Author's notes",
        ],
      },
      'Standart RP RU': {
        id: 'Standart RP RU',
        name: 'Standart RP RU',
        content: STANDARD_RP_RU_TEMPLATE,
        prompt: STANDARD_RP_RU_TEMPLATE,
        order: [
          'System prompt',
          "Character's information",
          'Persona information',
          'Lorebook',
          'Story Summary',
          "Author's notes",
        ],
      },
      preset_rp: {
        id: 'preset_rp',
        name: 'Standard RP',
        content: STANDARD_RP_EN_TEMPLATE,
        prompt: STANDARD_RP_EN_TEMPLATE,
        order: [
          'System prompt',
          "Character's information",
          'Persona information',
          'Lorebook',
          'Story Summary',
          "Author's notes",
        ],
      },
    },
    current_character_image: '',
    lorebooks: {},
    prompt_lounge: '',
  });
  openrouterModels = $state<OpenRouterModelItem[]>([...DEFAULT_OPENROUTER_MODELS]);
  inputDevices = $state<AudioDeviceOption[]>([]);
  outputDevices = $state<AudioDeviceOption[]>([]);
  isDetectingDevices = $state(false);
  isLoadingOpenrouterModels = $state(false);
  uiState = $state<UiStateShape>({ ...DEFAULT_UI_STATE });
  hasDiskUiState = $state<boolean>(false);
  filteredOpenrouterModels = $derived<OpenRouterModelItem[]>(
    this.openrouterModels.filter(m => {
      const q = this.apiProviders.openrouterSearch.trim().toLowerCase();
      if (!q) return true;
      return m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q);
    })
  );
  presetNames = $derived<string[]>(Object.keys(this.presets));
  private canWriteToDisk = true;
  private diskReady: Promise<void> = Promise.resolve();
  private apiKeysLoaded = false;
  private crossWindowBound = false;
  private crossWindowTimer: ReturnType<typeof setTimeout> | null = null;
  constructor() {
    this.loadSystem();
    this.syncInterfaceLanguage();
    this.loadApi();
    this.loadLocalLlm();
    this.loadTools();
    this.loadModules();
    this.bindCrossWindowSync();
    void import('../ipc')
      .then((m) => m.setBlockedApps([...(this.tools.appBlocked || [])]))
      .catch(() => {});
    this.loadUserData();
    this.loadImageGen();
    this.loadUiCache();
    this.canWriteToDisk = isMainWindow();
    this.diskReady = Promise.race([
      this.initFromDisk(),
      new Promise<void>((resolve) => setTimeout(resolve, 10000)),
    ]);
    this.initHardware();
    this.refreshAudioDevices();
    this.fetchOpenRouterModels();
    this.syncWebServerStatus();
    if (typeof window !== 'undefined' && navigator?.mediaDevices?.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', () => {
        this.refreshAudioDevices();
      });
    }
  }
  private loadSystem() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SYSTEM);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.system = {
          ...DEFAULT_SYSTEM_SETTINGS,
          ...parsed,
          hardware: {
            ...DEFAULT_SYSTEM_SETTINGS.hardware,
            ...(parsed.hardware || {})
          }
        };
      } else {
        const currentLang = localStorage.getItem('sow_lang') as Language | null;
        if (currentLang === 'ru') {
          this.system.programLanguage = 'Russian';
        } else {
          this.system.programLanguage = 'English';
        }
      }
    } catch (e) {
      console.warn('Failed to load system settings from localStorage', e);
    }
  }
  private loadApi() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY_API);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.apiProviders = {
          ...DEFAULT_API_SETTINGS,
          ...parsed,
          apiKeys: {
            ...DEFAULT_API_SETTINGS.apiKeys,
            ...(parsed.apiKeys || {})
          },
          baseUrls: {
            ...DEFAULT_API_SETTINGS.baseUrls,
            ...(parsed.baseUrls || {})
          },
          models: {
            ...DEFAULT_API_SETTINGS.models,
            ...(parsed.models || {})
          }
        };
      }
    } catch (e) {
      console.warn('Failed to load API settings from localStorage', e);
    }
  }
  private loadLocalLlm() {
    if (typeof localStorage === 'undefined') return;
    try {
      const rawPresets = localStorage.getItem(STORAGE_KEY_PRESETS);
      if (rawPresets) {
        this.presets = { ...INITIAL_PRESETS, ...JSON.parse(rawPresets) };
        refreshStockSampling(this.presets);
      }
      const rawLlm = localStorage.getItem(STORAGE_KEY_LLM);
      if (rawLlm) {
        const saved = JSON.parse(rawLlm) ?? {};
        this.localLlm = { ...DEFAULT_LLM_SETTINGS, ...inferSamplerSwitches(saved), ...saved };
        this.localLlm.cudaVariant = normalizeCudaVariant(this.localLlm.cudaVariant);
      }
    } catch (e) {
      console.warn('Failed to load local LLM settings from localStorage', e);
    }
  }
  private loadTools() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY_TOOLS);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.tools = {
          ...DEFAULT_TOOL_CALLING_SETTINGS,
          ...parsed,
          enabledTools: {
            ...DEFAULT_TOOL_CALLING_SETTINGS.enabledTools,
            ...(parsed.enabledTools || {})
          },
          toolPermissions: sanitizePermissionMap(
            { ...DEFAULT_TOOL_CALLING_SETTINGS.toolPermissions, ...(parsed.toolPermissions || {}) },
          ),
actionPermissions: {
          ...DEFAULT_TOOL_CALLING_SETTINGS.actionPermissions,
          ...(parsed.actionPermissions && typeof parsed.actionPermissions === 'object'
            ? parsed.actionPermissions
            : {}),
        },
        appAliases: sanitizeAppAliases(parsed.appAliases),
        appPinned: Array.isArray(parsed.appPinned)
          ? parsed.appPinned.filter((x: unknown): x is string => typeof x === 'string' && !!x)
          : [],
        appPinnedNames:
          parsed.appPinnedNames && typeof parsed.appPinnedNames === 'object' && !Array.isArray(parsed.appPinnedNames)
            ? Object.fromEntries(
                Object.entries(parsed.appPinnedNames as Record<string, unknown>).filter(
                  (e): e is [string, string] => typeof e[0] === 'string' && typeof e[1] === 'string' && !!e[0] && !!e[1]
                )
              )
            : {},
        appBlocked: Array.isArray(parsed.appBlocked)
          ? parsed.appBlocked.filter((x: unknown): x is string => typeof x === 'string' && !!x)
          : [],
          searxng_url:
            typeof parsed.searxng_url === 'string'
              ? parsed.searxng_url
              : DEFAULT_TOOL_CALLING_SETTINGS.searxng_url,
          searxng_public:
            parsed.searxng_public === undefined
              ? DEFAULT_TOOL_CALLING_SETTINGS.searxng_public
              : parsed.searxng_public !== false,
          companion_require_approval:
            parsed.companion_require_approval !== false,
        };
      }
    } catch (e) {
      console.warn('Failed to load tool calling settings from localStorage', e);
    }
  }
  private loadModules() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY_MODULES);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.modules = {
          ...DEFAULT_MODULES_SETTINGS,
          ...parsed,
          isWebServerRunning: false
        };
        this.modules.emotionBodyEnabled = parsed.emotionBodyEnabled !== false;
        {
          const strength = Number(parsed.emotionBodyStrength ?? 1);
          this.modules.emotionBodyStrength = Number.isFinite(strength) ? Math.max(0, Math.min(1.5, strength)) : 1;
        }
        this.modules.soulMemoryParts = normalizeSoulMemoryParts(
          (parsed as Record<string, unknown>).soulMemoryParts,
          (parsed as Record<string, unknown>).soulMemoryMode,
        );
      }
    } catch (e) {
      console.warn('Failed to load modules settings from localStorage', e);
    }
  }
  private loadUserData() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY_USERDATA);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.default_persona) {
          this.userData.default_persona = parsed.default_persona;
        }
        if (typeof parsed.default_preset === 'string') {
          this.userData.default_preset = parsed.default_preset;
        }
        if (parsed.personas && typeof parsed.personas === 'object') {
          const normalized: Record<string, UserPersona> = {};
          for (const [k, p] of Object.entries(parsed.personas)) {
            normalized[k] = normalizePersona(k, p);
          }
          this.userData.personas = normalized;
        }
        if (parsed.presets && typeof parsed.presets === 'object') {
          this.userData.presets = upgradePresets({ ...this.userData.presets, ...parsed.presets });
        } else {
          this.userData.presets = upgradePresets(this.userData.presets);
        }
        if (parsed.current_character_image) {
          this.userData.current_character_image = parsed.current_character_image;
        }
        if (parsed.lorebooks && typeof parsed.lorebooks === 'object') {
          this.userData.lorebooks = { ...(this.userData.lorebooks || {}), ...parsed.lorebooks };
        }
        if (typeof parsed.author_notes === 'string') {
          this.userData.author_notes = parsed.author_notes;
        }
        if (typeof parsed.prompt_summary === 'string') {
          this.userData.prompt_summary = parsed.prompt_summary;
        }
        if (typeof parsed.prompt_lounge === 'string') {
          this.userData.prompt_lounge = parsed.prompt_lounge;
        }
      }
    } catch (e) {
      console.warn('Failed to load userData settings from localStorage', e);
    }
  }
  private saveUserData() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY_USERDATA, JSON.stringify(this.userData));
    } catch (e) {
      console.warn('Failed to save userData settings to localStorage', e);
    }
  }
  private loadImageGen() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY_IMAGEGEN);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.imageGen = normalizeImageGenSettings(parsed);
        if (JSON.stringify(parsed) !== JSON.stringify(this.imageGen)) {
          localStorage.setItem(STORAGE_KEY_IMAGEGEN, JSON.stringify(this.imageGen));
        }
      }
    } catch (e) {
      console.warn('Failed to load imagegen settings from localStorage', e);
    }
  }
  saveImageGen() {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY_IMAGEGEN, JSON.stringify(this.imageGen));
      } catch (e) {
        console.warn('Failed to save imagegen settings to localStorage', e);
      }
    }
    this.saveSoon();
  }
  private loadUiCache() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw: Record<string, unknown> = {};
      const folders = localStorage.getItem('sow_folders_v3');
      const charFolders = localStorage.getItem('sow_char_folders_v3');
      const chatWp = localStorage.getItem('sow_chat_wallpaper_v3');
      const chatWpOp = localStorage.getItem('sow_chat_wallpaper_opacity_v3');
      const stageBg = localStorage.getItem('sow_stage_bg_v3');
      const stageBgOp = localStorage.getItem('sow_stage_bg_opacity_v3');
      if (folders) {
        try { raw.folders = JSON.parse(folders); } catch {}
      }
      if (charFolders) {
        try { raw.charFolders = JSON.parse(charFolders); } catch {}
      }
      if (typeof chatWp === 'string') raw.chatWallpaper = chatWp;
      if (chatWpOp !== null) raw.chatWallpaperOpacity = Number(chatWpOp);
      if (typeof stageBg === 'string') raw.stageBackground = stageBg;
      if (stageBgOp !== null) raw.stageBackgroundOpacity = Number(stageBgOp);
      applyUiStateFromDisk(this.uiState as UiStateShape, { ui_state: raw });
    } catch (e) {
      console.warn('Failed to load UI state cache from localStorage', e);
    }
  }
  setLoungeSystemPrompt(value: string): void {
    const clean = (value || '').trim().slice(0, 20000);
    this.userData.prompt_lounge = clean;
    this.saveSoon();
  }

  setUiState(patch: Partial<UiStateShape>) {
    if (!patch || typeof patch !== 'object') return;
    try {
      Object.assign(this.uiState, patch);
    } catch {
      return;
    }
    this.saveSoon();
  }
  private readonly syncId = crypto.randomUUID();
  private revision = 0;
  saveSoon(): void {
    this.revision++;
    if (typeof window !== 'undefined' && typeof setTimeout !== 'undefined') {
      if (this.diskTimer) clearTimeout(this.diskTimer);
      this.diskTimer = setTimeout(() => {
        this.diskTimer = null;
        void this.flushDisk().catch(() => {});
      }, 250);
    } else {
      void this.flushDisk().catch(() => {});
    }
  }
  async flushNow(): Promise<void> {
    if (this.diskTimer) {
      clearTimeout(this.diskTimer);
      this.diskTimer = null;
    }
    await this.flushDisk();
  }
  private diskQueue: Promise<void> = Promise.resolve();
  private diskTimer: ReturnType<typeof setTimeout> | null = null;
  private flushDisk(): Promise<void> {
    const run = this.diskQueue
      .then(() => this.diskReady)
      .catch(() => {})
      .then(() => this.saveNow());
    this.diskQueue = run.catch(() => {});
    return run;
  }
  async init() {
    return await this.initFromDisk();
  }
  async initFromDisk() {
    if (!isTauri()) return;
    try {
      const revision = this.revision;
      const diskSettings = await getSettings();
      if (revision !== this.revision) return;
      if (diskSettings) {
        if (diskSettings.main_settings) {
          const ms: any = diskSettings.main_settings;
          if (ms.conversation_method) this.apiProviders.activeProvider = ms.conversation_method;
          applyLocalLlmFromDisk(this.localLlm as any, ms);
          this.localLlm.cudaVariant = normalizeCudaVariant(this.localLlm.cudaVariant);
          if (ms.ambient !== undefined) this.modules.enableAmbient = Boolean(ms.ambient);
          applyTranslatorFromDisk(this.system as any, ms);
          if (ms.ambient_sound) this.modules.defaultAmbientTrack = String(ms.ambient_sound);
          if (ms.ambient_volume !== undefined) this.modules.ambientVolume = Number(ms.ambient_volume);
          if (ms.soul_memory !== undefined) this.modules.enableSoulMemory = Boolean(ms.soul_memory);
          applyModulesFromDisk(this.modules as any, ms);
          applyApiProvidersExtFromDisk(this.apiProviders as any, ms);
          applySystemExtFromDisk(this.system as any, ms);
          if (isTauri()) void invokeSafe('voice_configure', {options:this.system.voiceConfig}, null);
          applyToolsFromDisk(this.tools as any, ms);
          const diskPresets: Record<string, Partial<LocalLlmSettings>> = {};
          applyLlmPresetsFromDisk(diskPresets, ms);
          refreshStockSampling(diskPresets);
          for (const [name, preset] of Object.entries(diskPresets)) {
            this.presets[name] = { ...this.presets[name], ...preset };
          }
          const before = this.hasDiskUiState;
          const { applied } = applyUiStateFromDisk(this.uiState as UiStateShape, ms);
          this.hasDiskUiState = before || applied > 0;
          if (ms.program_language !== undefined) {
            const pl = ms.program_language;
            if (pl === 0 || pl === '0' || pl === 'Russian') this.system.programLanguage = 'Russian';
            else if (pl === 1 || pl === '1' || pl === 'English') this.system.programLanguage = 'English';
          }
          this.imageGen = normalizeImageGenSettings({
            provider: ms.image_provider !== undefined ? String(ms.image_provider) : this.imageGen.provider,
            enabled: ms.image_gen_enabled !== undefined ? Boolean(ms.image_gen_enabled) : this.imageGen.enabled,
            apiUrl: ms.image_api_url !== undefined ? String(ms.image_api_url) : undefined,
            automatic1111ApiUrl: ms.image_a1111_api_url !== undefined ? String(ms.image_a1111_api_url) : undefined,
            comfyUiApiUrl: ms.image_comfyui_api_url !== undefined ? String(ms.image_comfyui_api_url) : undefined,
            reviewPrompt: ms.image_review_prompt ?? this.imageGen.reviewPrompt,
          autoGenerateAfterReply: ms.image_auto_generate_after_reply !== undefined
              ? Boolean(ms.image_auto_generate_after_reply)
              : undefined,
            checkpoint: ms.image_checkpoint !== undefined ? String(ms.image_checkpoint) : undefined,
            workflowPath: ms.comfyui_custom_workflow_path !== undefined
              ? String(ms.comfyui_custom_workflow_path)
              : undefined,
            apiKey: ms.image_api_key !== undefined ? String(ms.image_api_key) : undefined,
            prefixPrompt: ms.image_prefix_prompt !== undefined ? String(ms.image_prefix_prompt) : undefined,
            negativePrompt: ms.image_negative_prompt !== undefined ? String(ms.image_negative_prompt) : undefined,
            width: ms.image_width !== undefined ? Number(ms.image_width) : undefined,
            height: ms.image_height !== undefined ? Number(ms.image_height) : undefined,
            steps: ms.image_steps !== undefined ? Number(ms.image_steps) : undefined,
            sampler: ms.image_sampler !== undefined ? String(ms.image_sampler) : undefined,
            cfgScale: ms.image_cfg_scale !== undefined ? Number(ms.image_cfg_scale) : undefined,
          }, this.imageGen);
        }
        if (diskSettings.user_data) {
          const ud: any = diskSettings.user_data;
          if (ud.default_persona) this.userData.default_persona = ud.default_persona;
          if (typeof ud.default_preset === 'string') this.userData.default_preset = ud.default_preset;
          if (ud.personas && typeof ud.personas === 'object') {
            const normalized: Record<string, UserPersona> = {};
            for (const [k, p] of Object.entries(ud.personas)) {
              normalized[k] = normalizePersona(k, p);
            }
            this.userData.personas = normalized;
          }
          if (ud.presets && typeof ud.presets === 'object') {
            this.userData.presets = upgradePresets({ ...this.userData.presets, ...ud.presets });
          } else {
            this.userData.presets = upgradePresets(this.userData.presets);
          }
          if (ud.current_character_image) {
            this.userData.current_character_image = ud.current_character_image;
          }
          if (ud.lorebooks && typeof ud.lorebooks === 'object') {
            this.userData.lorebooks = { ...ud.lorebooks };
          }
          if (typeof ud.author_notes === 'string') {
            this.userData.author_notes = ud.author_notes;
          }
          if (typeof ud.prompt_summary === 'string') {
            this.userData.prompt_summary = ud.prompt_summary;
          }
          if (typeof ud.prompt_lounge === 'string') {
            this.userData.prompt_lounge = ud.prompt_lounge;
          }
        }
      }
      const diskApi = await getApiKeys();
      if (revision !== this.revision) return;
      if (diskApi) {
        for (const [key, val] of Object.entries(diskApi)) {
          if (typeof val === 'string') {
            const cleanKey = key.replace(/_api$/, '');
            this.apiProviders.apiKeys[cleanKey] = val;
          }
        }
      }
      this.apiKeysLoaded = true;
      this.syncInterfaceLanguage();
    } catch (e) {
      console.warn('Failed to load settings from desktop disk:', e);
    }
  }
  private bindCrossWindowSync(): void {
    if (this.crossWindowBound || !isTauri()) return;
    this.crossWindowBound = true;
    void import('@tauri-apps/api/event')
      .then(({ listen }) =>
        listen<{source?:string}>('sow_settings_changed', ({payload}) => {
          if (payload?.source === this.syncId) return;
          if (this.crossWindowTimer) clearTimeout(this.crossWindowTimer);
          this.crossWindowTimer = setTimeout(() => {
            this.crossWindowTimer = null;
            void (async () => {
              await this.diskQueue;
                if(this.diskTimer) return;
                await this.initFromDisk();
              await this.syncWebServerStatus();
            })();
          }, 250);
        }),
      )
      .catch(() => {});
  }

  private async notifySettingsChanged(): Promise<void> {
    if (!isTauri()) return;
    try {
      const { emit } = await import('@tauri-apps/api/event');
      await emit('sow_settings_changed', { source:this.syncId, at: Date.now() });
    } catch {}
  }

  async saveNow(): Promise<void> {
    if (!this.canWriteToDisk) return;
    if (isTauri()) {
      try {
        await saveSettings({
          main_settings: {
            conversation_method: this.apiProviders.activeProvider,
            ...serializeLocalLlmForDisk(this.localLlm as any),
            ...serializeTranslatorForDisk(this.system as any),
            ...serializeModulesForDisk(this.modules as any),
            ...serializeToolsForDisk(this.tools as any),
            ...serializeApiProvidersExtForDisk(this.apiProviders as any),
            ...serializeSystemExtForDisk(this.system as any),
            ...serializeLlmPresetsForDisk(this.presets as any),
            ...serializeUiStateForDisk(this.uiState as UiStateShape),
            program_language: this.system.programLanguage === 'Russian' ? 0 : 1,
            image_gen_enabled: this.imageGen.enabled,
            image_provider: this.imageGen.provider,
            image_api_url: normalizeImageProvider(this.imageGen.provider) === 'ComfyUI'
              ? this.imageGen.comfyUiApiUrl
              : this.imageGen.automatic1111ApiUrl,
            image_a1111_api_url: this.imageGen.automatic1111ApiUrl,
            image_comfyui_api_url: this.imageGen.comfyUiApiUrl,
            image_review_prompt:this.imageGen.reviewPrompt,
          image_auto_generate_after_reply: this.imageGen.autoGenerateAfterReply,
            image_checkpoint: this.imageGen.checkpoint,
            comfyui_custom_workflow_path: this.imageGen.workflowPath,
            image_api_key: this.imageGen.apiKey,
            image_prefix_prompt: this.imageGen.prefixPrompt,
            image_negative_prompt: this.imageGen.negativePrompt,
            image_width: this.imageGen.width,
            image_height: this.imageGen.height,
            image_steps: this.imageGen.steps,
            image_sampler: this.imageGen.sampler,
            image_cfg_scale: this.imageGen.cfgScale,
          } as any,
          user_data: {
            default_persona: this.userData.default_persona || 'default',
            default_preset: this.userData.default_preset || '',
            personas: this.userData.personas || {},
            presets: this.userData.presets || {},
            current_character_image: this.userData.current_character_image || '',
            lorebooks: this.userData.lorebooks || {},
            author_notes: this.userData.author_notes || '',
            prompt_summary: this.userData.prompt_summary || '',
            prompt_lounge: this.userData.prompt_lounge || '',
          },
        });
      } catch (e) {
        console.warn('Failed to save settings via IPC:', e);
      }
      await this.persistApiKeys();
      await this.notifySettingsChanged();
    }
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY_SYSTEM, JSON.stringify(this.system));
    } catch (e) {
      console.warn('Failed to save system settings to localStorage', e);
    }
    this.saveUserData();
  }
  save(): void {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY_SYSTEM, JSON.stringify(this.system));
      } catch (e) {
        console.warn('Failed to save system settings to localStorage', e);
      }
      this.saveUserData();
    }
    this.saveSoon();
  }
  private async persistApiKeys(): Promise<void> {
    if (!isTauri()) return;
    try {
      const out: Record<string, string> = {};
      try {
        const disk = await getApiKeys();
        if (disk) {
          for (const [k, v] of Object.entries(disk)) {
            if (typeof v !== 'string') continue;
            out[k] = v;
          }
        }
      } catch {}
      for (const [provider, key] of Object.entries(this.apiProviders.apiKeys)) {
        const canonical = `${provider}_api`;
        if (typeof key === 'string' && key) {
          out[canonical] = key;

          delete out[provider];
          continue;
        }
        if (this.apiKeysLoaded) {

          delete out[canonical];
          delete out[provider];
          continue;
        }


        if (out[canonical] === undefined && out[provider] !== undefined) {
          out[canonical] = out[provider];
        }
      }
      await saveApiKeys(out as any);
    } catch (e) {
      console.warn('Failed to save API keys via IPC:', e);
    }
  }

  private notifyPersonaChanged(id: string) {
    const persona = this.userData?.personas?.[id];
    void broadcastWebBridgeEvent('persona_changed', {
      id,
      name: persona?.name || persona?.user_name || '',
      has_avatar: Boolean(persona?.avatar || persona?.user_avatar),
    });
  }

  savePersona(idOrPersona: string | UserPersona, maybePersona?: UserPersona) {
    let id: string;
    let persona: UserPersona;
    if (typeof idOrPersona === 'string' && maybePersona) {
      id = idOrPersona;
      persona = { ...maybePersona, id };
    } else {
      persona = idOrPersona as UserPersona;
      id = persona.id || `persona_${Date.now()}`;
      persona.id = id;
    }
    const normalized = normalizePersona(id, persona);
    this.userData.personas = { ...this.userData.personas, [id]: normalized };
    if (!this.userData.default_persona) {
      this.userData.default_persona = id;
    }
    this.save();
    this.notifyPersonaChanged(id);
  }

  deletePersona(id: string) {
    const next = { ...this.userData.personas };
    delete next[id];
    this.userData.personas = next;
    if (this.userData.default_persona === id) {
      const remaining = Object.keys(this.userData.personas);
      this.userData.default_persona = remaining[0] || 'default';
    }
    this.save();
    this.notifyPersonaChanged(id);
  }

  setDefaultPersona(id: string) {
    this.userData.default_persona = id;
    this.save();
    this.notifyPersonaChanged(id);
  }

  savePreset(preset: SystemPromptPreset) {
    const id = preset.id || `preset_${Date.now()}`;
    preset.id = id;
    this.userData.presets[id] = { ...preset };
    this.save();
  }

  setDefaultPreset(id: string) {
    this.userData.default_preset = id;
    this.save();
  }





  resolveDefaultSystemPreset(): string {
    const presets = this.userData?.presets || {};
    const def = (this.userData?.default_preset || '').trim();
    if (
      def &&
      (presets[def] ||
        def === 'Standard RP' ||
        def === 'Standart RP' ||
        def === 'Standard RP RU' ||
        def === 'Standart RP RU')
    ) {
      return def;
    }
    if (presets['Standard RP']) return 'Standard RP';
    if (presets['Standart RP']) return 'Standart RP';
    return Object.keys(presets)[0] || 'Standard RP';
  }

  resolveSystemPromptPreset(id?: string | null): string {
    return resolvePresetSelection(id, this.resolveDefaultSystemPreset());
  }

  deletePromptPreset(id: string) {
    if (this.userData?.presets) {
      delete this.userData.presets[id];
      const fallback = (this.userData.default_preset || '').trim();
      if (this.userData.default_preset === id) this.userData.default_preset = '';
      this.save();
      void (async () => {
        try {
          const { getCharacterShard, saveCharacterShard } = await import('../ipc');
          const { charactersStore } = await import('./characters.svelte');
          for (const character of charactersStore.characters) {
            const name = character.name || character.id;
            if (!name) continue;
            try {
              const shard: any = await getCharacterShard(name);
              if (shard?.selected_system_prompt_preset !== id) continue;
              shard.selected_system_prompt_preset = fallback && fallback !== id ? fallback : '';
              await saveCharacterShard(name, shard);
            } catch {}
          }
        } catch {}
      })();
    }
  }

  saveLorebook(idOrName: string, bookOrEntries: any) {
    if (!this.userData.lorebooks) this.userData.lorebooks = {};
    this.userData.lorebooks[idOrName] = { ...bookOrEntries };
    this.save();
  }

    deleteLorebook(idOrName: string) {
      if (this.userData.lorebooks) {
        delete this.userData.lorebooks[idOrName];
        this.save();
      }
    }










    async renameLorebook(
      oldName: string,
      newName: string,
      newBookData: any
    ): Promise<{ touched: number }> {
      if (!oldName || !newName || oldName === newName) return { touched: 0 };
      if (!this.userData.lorebooks) this.userData.lorebooks = {};

      const next: Record<string, any> = {};
      for (const [k, v] of Object.entries(this.userData.lorebooks)) {
        if (k === oldName) {
          next[newName] = { ...newBookData, name: newName };
        } else {
          next[k] = v;
        }
      }
      if (!(oldName in this.userData.lorebooks)) next[newName] = { ...newBookData, name: newName };
      this.userData.lorebooks = next;
      this.save();



      const { getCharacterShard, saveCharacterShard } = await import('../ipc');
      const { charactersStore } = await import('./characters.svelte');
      const names = charactersStore.characters.map((c) => c.name || c.id);
      let touched = 0;
      for (const name of names) {
        try {
          const shard: any = await getCharacterShard(name);
          if (!shard) continue;





          let list: string[];
          if (Array.isArray(shard.selected_lorebooks)) {
            list = shard.selected_lorebooks.filter((n: unknown): n is string => typeof n === 'string' && !!n);
          } else if (typeof shard.selected_lorebook === 'string' && shard.selected_lorebook) {
            list = [shard.selected_lorebook];
          } else if (typeof shard.selected_lorebooks === 'string' && shard.selected_lorebooks) {


            list = [shard.selected_lorebooks];
          } else {
            list = [];
          }
          const legacy: string = typeof shard.selected_lorebook === 'string' ? shard.selected_lorebook : '';
          let changed = false;
          const remapped = list.map((n) => {
            if (n === oldName) { changed = true; return newName; }
            return n;
          });
          if (legacy === oldName) {
            shard.selected_lorebook = newName;
            changed = true;
          }
          if (!changed) continue;


          if (remapped.length === 0 && typeof shard.selected_lorebook === 'string' && shard.selected_lorebook) {
            remapped.push(shard.selected_lorebook);
          }
          shard.selected_lorebooks = Array.from(new Set(remapped));
          await saveCharacterShard(name, shard);
          touched += 1;
        } catch (err) {
          console.warn(`[SettingsStore] lorebook rename: shard "${name}" failed:`, err);
        }
      }
      return { touched };
    }

  saveAllLorebooks(lorebooks: Record<string, any>) {
    this.userData.lorebooks = { ...lorebooks };
    this.save();
  }

  saveSystem() {
    this.saveSoon();
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem('sow_system_settings', JSON.stringify(this.system));
    } catch {}
  }

  saveApi() {


    this.saveSoon();
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY_API, JSON.stringify(this.apiProviders));
    } catch (e) {
      console.warn('Failed to save API settings to localStorage', e);
    }
  }

  saveLocalLlm() {
    this.localLlm.cudaVariant = normalizeCudaVariant(this.localLlm.cudaVariant);
    this.saveSoon();
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY_LLM, JSON.stringify(this.localLlm));
      localStorage.setItem(STORAGE_KEY_PRESETS, JSON.stringify(this.presets));
    } catch (e) {
      console.warn('Failed to save Local LLM settings to localStorage', e);
    }
  }






  setSamplerEnabled(key: 'minPEnabled' | 'adaptivePEnabled' | 'topNSigmaEnabled' | 'dynamicTempEnabled' | 'xtcEnabled' | 'dryEnabled' | 'repeatEnabled' | 'topKEnabled', enabled: boolean) {
    const llm = this.localLlm;
    llm[key] = enabled;
    if (enabled) {
      if (key === 'minPEnabled' && !llm.minP) llm.minP = 0.05;
      if (key === 'xtcEnabled' && !llm.xtcProbability) llm.xtcProbability = 0.1;
      if (key === 'dryEnabled' && !llm.dryMultiplier) llm.dryMultiplier = 0.8;
      if (key === 'dynamicTempEnabled' && !(llm.dynamicTempMin > 0 && llm.dynamicTempMax > llm.dynamicTempMin)) {
        llm.dynamicTempMin = 0.75;
        llm.dynamicTempMax = 1.25;
      }
    }
    this.saveLocalLlm();
  }

  resetAdvancedSampling() {
    Object.assign(this.localLlm, { ...REFERENCE_ADVANCED_SAMPLING });
    this.saveLocalLlm();
  }


  saveToolCalling() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY_TOOLS, JSON.stringify(this.tools));
    } catch (e) {
      console.warn('Failed to save tool calling settings to localStorage', e);
    }
    this.saveSoon();
  }

  toggleTool(toolId: string) {
    this.tools.enabledTools[toolId] = !this.tools.enabledTools[toolId];
    this.saveToolCalling();
  }

  setToolState(toolId: string, enabled: boolean) {
    this.tools.enabledTools[toolId] = enabled;
    if (this.canWriteToDisk) {
      this.saveToolCalling();
      return;
    }


    void requestToolState(toolId, enabled);
  }

  setAllTools(enabled: boolean) {
    for (const key of Object.keys(this.tools.enabledTools)) {
      this.tools.enabledTools[key] = enabled;
    }
    this.saveToolCalling();
  }


  setToolPermission(toolId: string, level: ToolPermissionLevel) {
    if (!toolId) return;
    this.tools.toolPermissions = {
      ...this.tools.toolPermissions,
      [toolId]: level,
    };
    this.saveToolCalling();
  }






  setActionPermission(key: string, requireApproval: boolean) {
    if (!key) return;
    this.tools.actionPermissions = {
      ...this.tools.actionPermissions,
      [key]: requireApproval,
    };
    this.saveToolCalling();
  }





  setAppAlias(phrase: string, entryId: string) {
    const key = phrase.trim().toLowerCase();
    if (!key || !entryId) return;


    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.tools.appAliases)) {
      if (v !== entryId) next[k] = v;
    }
    next[key] = entryId;
    this.tools.appAliases = next;
    this.saveToolCalling();
  }

  removeAppAlias(phrase: string) {
    const key = phrase.trim().toLowerCase();
    if (!key || !(key in this.tools.appAliases)) return;
    const next = { ...this.tools.appAliases };
    delete next[key];
    this.tools.appAliases = next;
    this.saveToolCalling();
  }


  toggleAppPinned(entryId: string, name?: string) {
    if (!entryId) return;
    const cur = this.tools.appPinned;
    if (cur.includes(entryId)) {
      this.tools.appPinned = cur.filter((x) => x !== entryId);
      const names = { ...(this.tools.appPinnedNames || {}) };
      delete names[entryId];
      this.tools.appPinnedNames = names;
    } else {
      this.tools.appPinned = [...cur, entryId];
      if (name && name.trim()) {
        this.tools.appPinnedNames = { ...(this.tools.appPinnedNames || {}), [entryId]: name.trim() };
      }
    }
    this.saveToolCalling();
  }


  toggleAppBlocked(entryId: string, name?: string) {
    if (!entryId) return;
    const cur = this.tools.appBlocked;
    if (cur.includes(entryId)) {
      this.tools.appBlocked = cur.filter((x) => x !== entryId);
    } else {
      this.tools.appBlocked = [...cur, entryId];
      if (name && name.trim()) {
        this.tools.appPinnedNames = { ...(this.tools.appPinnedNames || {}), [entryId]: name.trim() };
      }
    }
    this.saveToolCalling();


    try {
      const ids = [...this.tools.appBlocked];
      import('../ipc').then((m) => (m as any).setBlockedApps?.(ids)).catch(() => {});
    } catch {}
  }

  isAppPinned(entryId: string): boolean {
    return this.tools.appPinned.includes(entryId);
  }

  isAppBlocked(entryId: string): boolean {
    return this.tools.appBlocked.includes(entryId);
  }

  resetDefaultTools() {
    this.tools.enabledTools = { ...DEFAULT_TOOL_CALLING_SETTINGS.enabledTools };
    this.tools.toolPermissions = { ...DEFAULT_TOOL_CALLING_SETTINGS.toolPermissions };
    this.tools.actionPermissions = { ...DEFAULT_TOOL_CALLING_SETTINGS.actionPermissions };
    this.saveToolCalling();
  }

  saveModules() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY_MODULES, JSON.stringify(this.modules));
    } catch (e) {
      console.warn('Failed to save modules settings to localStorage', e);
    }
    this.saveSoon();
  }

  private webServerBusy = false;

  async toggleWebServer(port?: number) {
    if (this.webServerBusy) return this.webServerStatus;
    this.webServerBusy = true;
    const targetState = !this.modules.isWebServerRunning;
    try {
      const status = await toggleWebServerIpc(targetState, port ?? this.modules.webServerPort ?? 8000);
      this.webServerStatus = status;
      this.modules.isWebServerRunning = status.is_running;
      this.modules.webServerPort = status.port;
      this.saveModules();
      return status;
    } catch (e) {
      await this.syncWebServerStatus();
      console.error('Failed to toggle web server:', e);
      throw e;
    } finally {
      this.webServerBusy = false;
    }
  }

  async syncWebServerStatus() {
    try {
      const status = await getWebServerStatusIpc();
      this.webServerStatus = status;
      this.modules.isWebServerRunning = status.is_running;
      this.modules.webServerPort = status.port;
    } catch (e) {
      console.warn('Failed to sync web server status:', e);
    }
  }

  async regenerateWebServerToken() {
    try {
      const status = await regenerateWebServerTokenIpc();
      this.webServerStatus = status;
      this.modules.isWebServerRunning = status.is_running;
      this.modules.webServerPort = status.port;
      return status;
    } catch (e) {
      console.error('Failed to regenerate web server token:', e);
      throw e;
    }
  }

  applyPreset(presetName: string) {
    if (this.presets[presetName]) {
      this.localLlm = {
        ...this.localLlm,
        ...OPTIONAL_SAMPLER_DEFAULTS,
        ...inferSamplerSwitches(this.presets[presetName]),
        ...this.presets[presetName],
        activePreset: presetName
      };
      this.localLlm.cudaVariant = normalizeCudaVariant(this.localLlm.cudaVariant);
      this.saveLocalLlm();
    }
  }

  saveCurrentPreset() {
    const currentName = this.localLlm.activePreset || 'Default';
    this.presets[currentName] = { ...this.localLlm };
    this.saveLocalLlm();
  }

  createPreset(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    this.presets[trimmed] = { ...this.localLlm, activePreset: trimmed };
    this.localLlm.activePreset = trimmed;
    this.saveLocalLlm();
  }

  renamePreset(oldName: string, newName: string) {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return;
    if (oldName === 'Default') return;
    const existing = this.presets[oldName] || { ...this.localLlm };
    delete this.presets[oldName];
    this.presets[trimmed] = { ...existing, activePreset: trimmed };
    if (this.localLlm.activePreset === oldName) {
      this.localLlm.activePreset = trimmed;
    }
    this.saveLocalLlm();
  }








  deletePreset(name: string) {
    if (name === 'Default') return;
    if (this.presets[name]) {
      delete this.presets[name];
      if (this.localLlm.activePreset === name) {
        this.applyPreset('Default');
      } else {
        this.saveLocalLlm();
      }
    }
  }

  private async initHardware() {
    const detectedGpu = detectGpu();
    const detectedRam = detectRam();
    if (detectedGpu && detectedGpu !== 'GPU / CPU') {
      this.system.hardware.gpuName = detectedGpu;
    }
    this.system.hardware.ramGb = detectedRam || this.system.hardware.ramGb;


    try {
      const hw = await getSystemHardwareInfo();
      if (hw) {
        if (hw.ramTotalGb > 0) {
          this.system.hardware.ramGb = hw.ramTotalGb;
        }
        if (hw.primaryGpuName) {
          this.system.hardware.gpuName = hw.primaryGpuName;
        }
        if (hw.primaryVramGb > 0) {
          this.system.hardware.vramGb = hw.primaryVramGb;
        }
        const hasAmd = hw.gpus?.some((g) => g.vendor === 'AMD');
        const hasNvidia = hw.gpus?.some((g) => g.vendor === 'NVIDIA');
        const hasRealGpu = hw.gpus?.some((g) => g.vendor !== 'CPU' && g.isSupported !== false) ?? false;
        if (!hasRealGpu && this.localLlm.computeDevice === 'GPU') {


          this.localLlm.computeDevice = 'CPU';
          this.saveLocalLlm();
        }
        if (hasAmd && !hasNvidia && this.localLlm.gpuBackend.includes('CUDA')) {
          this.localLlm.gpuBackend = 'Vulkan';
          this.saveLocalLlm();
        }
      } else {
        const sys = await detectSystemGpuInfo();
        if (sys && sys.gpuName) {
          this.system.hardware.gpuName = sys.gpuName;
          if (sys.vramGb > 0) {
            this.system.hardware.vramGb = sys.vramGb;
          }
          if (sys.vendor === 'AMD' && this.localLlm.gpuBackend.includes('CUDA')) {
            this.localLlm.gpuBackend = 'Vulkan';
            this.saveLocalLlm();
          }
        }
      }
    } catch (e) {
      console.warn('[SettingsStore] hardware detection failed:', e);
    }
  }











  async refreshAudioDevices(unlockLabels = false) {
    this.isDetectingDevices = true;






    const a = i18n.t.settings.system.audio;
    const fallbackInputs: AudioDeviceOption[] = [
      { deviceId: 'default', label: a.defaultMic }
    ];
    const fallbackOutputs: AudioDeviceOption[] = [
      { deviceId: 'default', label: a.defaultSpeaker }
    ];

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      this.inputDevices = fallbackInputs;
      this.outputDevices = fallbackOutputs;
      this.isDetectingDevices = false;
      return;
    }

    if (unlockLabels) {



      await probeAudioLabels();
    }

    try {



      const native = await invokeSafe<NativeAudioDevice[] | null>('list_audio_devices', {}, null);




      let browser: BrowserAudioDevice[] = [];
      try {
        const listed = navigator.mediaDevices.enumerateDevices();
        const devices = await Promise.race([
          listed,
          new Promise<MediaDeviceInfo[]>((resolve) => setTimeout(() => resolve([]), 8000)),
        ]);
        browser = devices.map((d) => ({ kind: d.kind, label: d.label || '', deviceId: d.deviceId || '' }));
      } catch {
        browser = [];
      }

      const merged = mergeAudioDeviceLists(native, browser, (kind, n) =>
        kind === 'input'
          ? a.unnamedMic.replace('{n}', String(n))
          : a.unnamedSpeaker.replace('{n}', String(n)),
      );


      this.inputDevices = [{ deviceId: 'default', label: a.defaultMic }, ...merged.inputs];
      this.outputDevices = [{ deviceId: 'default', label: a.defaultSpeaker }, ...merged.outputs];




      await this.diskReady.catch(() => {});
      const beforeInput = this.system.audioInputDevice;
      const beforeOutput = this.system.audioOutputDevice;
      this.system.audioInputDevice = migrateAudioSelection(this.system.audioInputDevice, this.inputDevices);
      this.system.audioOutputDevice = migrateAudioSelection(this.system.audioOutputDevice, this.outputDevices);


      if (
        beforeInput !== this.system.audioInputDevice ||
        beforeOutput !== this.system.audioOutputDevice
      ) {
        this.saveSystem();
      }
    } catch {
      this.inputDevices = fallbackInputs;
      this.outputDevices = fallbackOutputs;
    } finally {
      this.isDetectingDevices = false;
    }
  }

  setProgramLanguage(lang: 'English' | 'Russian') {
    this.system.programLanguage = lang;
    this.save();
    this.syncInterfaceLanguage();


    void (async () => {
      try {
        if (!isTauri()) return;
        const { emit } = await import('@tauri-apps/api/event');
        await emit('sow_lang_changed', { lang: lang === 'Russian' ? 'ru' : 'en' });
      } catch {}
    })();
  }






  private syncInterfaceLanguage() {
    const target: Language = this.system.programLanguage === 'Russian' ? 'ru' : 'en';
    if (i18n.currentLanguage !== target) {
      i18n.setLanguage(target);
    }
  }

  setTranslatorEngine(engine: SystemSettings['translatorEngine']) {
    this.system.translatorEngine = engine;
    this.save();
  }

  setTranslatorTargetLang(lang: string) {
    this.system.translatorTargetLang = lang;
    this.save();
  }

  setAutoTranslateNewMessages(val: boolean) {
    this.system.autoTranslateNewMessages = val;
    this.save();
  }






  resolveAudioOpenId(kind: 'input' | 'output'): string | undefined {
    const list = kind === 'input' ? this.inputDevices : this.outputDevices;
    const stored = kind === 'input' ? this.system.audioInputDevice : this.system.audioOutputDevice;
    const opt = list.find((d) => d.deviceId === stored);
    if (!opt || opt.deviceId === 'default') return undefined;
    const candidate = opt.openId ?? opt.deviceId;
    return isOpenableDeviceId(candidate) ? candidate : undefined;
  }


  async applyAudioOutput(el: HTMLMediaElement): Promise<void> {
    try {
      const id = this.resolveAudioOpenId('output');
      const setter = (el as unknown as { setSinkId?: unknown }).setSinkId;
      if (!id || typeof setter !== 'function') return;
      await (setter as (id: string) => Promise<void>).call(el, id);
    } catch {}
  }

  setAudioInputDevice(deviceId: string) {
    this.system.audioInputDevice = deviceId;
    this.save();
  }

  setAudioOutputDevice(deviceId: string) {
    if (this.system.audioOutputDevice === deviceId) return;
    this.system.audioOutputDevice = deviceId;
    this.save();


    void ambientSetOutput(deviceId).catch((err) =>
      console.warn('[SettingsStore] ambient output reroute failed:', err),
    );
  }

  setTtsVoicingMode(mode: SystemSettings['ttsVoicingMode']) {
    this.system.ttsVoicingMode = mode;
    this.save();
  }

  setTtsCustomRegex(regex: string) {
    this.system.ttsCustomRegex = regex;
    this.save();
  }

  setSttEngine(engine: SttEngine) {
    this.system.sttEngine = normalizeSttEngine(engine);
    this.save();
  }

  setTtsAutoSpeak(enabled: boolean) {
    this.system.ttsAutoSpeak = !!enabled;
    this.save();
  }

  setActiveProvider(provider: ApiProviderSettings['activeProvider']) {
    this.apiProviders.activeProvider = provider;
    this.saveApi();
  }

  setApiKey(provider: string, key: string) {
    this.apiProviders.apiKeys[provider] = key;
    this.saveApi();
  }

  setBaseUrl(provider: string, url: string) {
    this.apiProviders.baseUrls[provider] = url;
    this.saveApi();
  }

  setModel(providerKey: keyof ApiProviderSettings['models'], model: string) {
    this.apiProviders.models[providerKey] = model;
    this.saveApi();
  }

  setOpenrouterSearch(query: string) {
    this.apiProviders.openrouterSearch = query;
    this.saveApi();
  }

  setOpenrouterModel(modelId: string) {
    this.apiProviders.models.openrouter = modelId;
    this.saveApi();
  }

  async fetchOpenRouterModels() {
    this.isLoadingOpenrouterModels = true;
    try {
      const res = await fetch('https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(3500) });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.data)) {
          const list: OpenRouterModelItem[] = data.data.map((m: any) => ({
            id: m.id,
            name: m.name || m.id,
            context_length: m.context_length
          }));
          if (list.length > 0) {
            this.openrouterModels = list;
          }
        }
      }
    } catch {} finally {
      this.isLoadingOpenrouterModels = false;
    }
  }
}

export const settingsStore = new SettingsStore();
