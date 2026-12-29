import { inspectRequest, type RequestView } from '../utils/request-inspector';
import type { LlmMessage } from '../utils/prompt-engine';
import {
  resolveEnabledTools,
  parseToolCalls,
  stripToolCalls,
  toOpenAIFunctions,
  toAnthropicTools,
  toOpenAIFunctionsWithExternal,
  toAnthropicToolsWithExternal,
  executeTool,
  callNeedsApproval,
  isToolAdvertised,
  hasEnabledExternalTools, getExternalTools,
} from '../tools/registry';
import {
  stripReasoningBlocks,
  splitThinkStream,
  flushThinkStream,
  extractDeltaReasoning,
  type ThinkStreamState,
} from '../utils/reasoning-tags';
import { appLogger } from '../utils/logger';
import { estimateTokenCount } from '../utils/chat-parsers';
import { countNativeChatTokens, type NativeChatTokenOptions } from '../utils/tokens';
import { tryTauriFetch, describeNetworkTarget } from './transport';
import { normalizeLocalBase, probeLocalServerSlots, runBackgroundSlotTask } from './local-llama';
import { genSpeedStore } from '../stores/gen-speed.svelte';
import {
  getBrainResponseFormat,
  buildAnthropicBrainOutputConfig,
  looksLikeFormatRejection,
} from './structured-output';
const IMAGE_PROMPT_TOKEN_ESTIMATE = 300;
export function estimatePromptTokens(
  messages: ChatCompletionMessage[] | LlmMessage[] | undefined,
): number {
  let total = 0;
  for (const m of (messages || []) as any[]) {
    const content = m?.content;
    if (typeof content === 'string') {
      total += estimateTokenCount(content);
      continue;
    }
    if (Array.isArray(content)) {
      for (const p of content) {
        if (p?.type === 'text') total += estimateTokenCount(p.text || '');
        else total += IMAGE_PROMPT_TOKEN_ESTIMATE;
      }
      continue;
    }
    total += estimateTokenCount(String(content ?? ''));
  }
  return total;
}
export const EMPTY_TURN_PLACEHOLDER = '...';
export function combineFetchSignals(a: AbortSignal, b: AbortSignal): AbortSignal {
  const anyFn = (AbortSignal as any)?.any;
  if (typeof anyFn === 'function') return anyFn.call(AbortSignal, [a, b]);
  if (a.aborted) return a;
  if (b.aborted) return b;
  const ctrl = new AbortController();
  const onAbort = () => {
    try { ctrl.abort(); } catch {}
  };
  a.addEventListener('abort', onAbort, { once: true });
  b.addEventListener('abort', onAbort, { once: true });
  return ctrl.signal;
}
export type ChatRole = 'system' | 'user' | 'assistant' | 'tool';
export interface ChatCompletionMessage {
  role: ChatRole;
  content: string | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;
  tool_calls?: Array<{ id: string; type?: string; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
  name?: string;
}
export type ConversationMethod = 'Open AI' | 'OpenRouter' | 'Mistral AI' | 'Anthropic' | 'Google Gemini' | 'DeepSeek' | 'Grok' | 'Qwen' | 'Z.AI' | 'Player2' | 'Local LLM' | string;
export function normalizeProviderName(raw: string | undefined | null): string | null {
  const v = (raw || '').trim().toLowerCase();
  if (!v) return null;
  if (['local llm', 'local gguf', 'local', 'local model', 'llama.cpp', 'llama-cpp'].includes(v)) return 'Local LLM';
  if (['open ai', 'openai', 'openai / custom', 'openai/custom', 'openai / api', 'custom', 'openai-compatible'].includes(v)) return 'Open AI';
  if (v === 'openrouter') return 'OpenRouter';
  if (['mistral ai', 'mistral'].includes(v)) return 'Mistral AI';
  if (['anthropic', 'anthropic claude', 'claude'].includes(v)) return 'Anthropic';
  if (['google gemini', 'gemini'].includes(v)) return 'Google Gemini';
  if (v === 'deepseek') return 'DeepSeek';
  if (['grok', 'xai grok', 'xai', 'x-ai'].includes(v)) return 'Grok';
  if (v === 'qwen') return 'Qwen';
  if (['z.ai', 'zai', 'z-ai'].includes(v)) return 'Z.AI';
  if (['player2', 'player 2', 'player-2'].includes(v)) return 'Player2';
  return null;
}
export function resolveChatProvider(
  charProvider: string | undefined | null,
  globalProvider: string | undefined | null,
): string {
  return normalizeProviderName(charProvider)
    ?? normalizeProviderName(globalProvider)
    ?? 'Local LLM';
}
export interface StreamCallbacks {
  onRequest?: (view: RequestView) => void;
  onFinish?: (reason: string) => void;
  onUsage?: (usage: { output: number; speed: number; server: boolean }) => void;
  onText: (delta: string, full: string) => void;
  onThought?: (delta: string, full: string) => void;
  signal?: AbortSignal;
  sessionId?: string;
}
export function sanitizeFetchHeaders(headers: HeadersInit | undefined): HeadersInit | undefined {
  if (!headers) return headers;
  const clean = (v: string): string => String(v).replace(/[^\x20-\x7E]/g, '?');
  if (headers instanceof Headers) {
    const out = new Headers();
    headers.forEach((v, k) => out.set(k, clean(v)));
    return out;
  }
  if (Array.isArray(headers)) {
    return headers.map(([k, v]) => [k, clean(v)] as [string, string]);
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) out[k] = clean(v as string);
  return out;
}
async function providerFetch(input: string, init?: RequestInit): Promise<Response> {
  const safeInit: RequestInit | undefined = init
    ? { ...init, headers: sanitizeFetchHeaders(init.headers) }
    : init;
  try {
    const viaPlugin = await tryTauriFetch(input, safeInit);
    if (viaPlugin) return viaPlugin;
    return await fetch(input, safeInit);
  } catch (err: any) {
    if (err?.name === 'AbortError' || /aborted|abort/i.test(String(err?.message || ''))) {
      throw err;
    }
    throw new Error(
      `Network request failed for ${describeNetworkTarget(input)}: ${String(err?.message || err)}`,
      { cause: err },
    );
  }
}
export interface OverflowRecovery {
  rebuild: (level: number) => (ChatCompletionMessage[] | LlmMessage[]) | null;
  maxAttempts?: number;
}
export interface ChatRequestOpts {
  temperature?: number; topP?: number; maxTokens?: number;
  frequencyPenalty?: number; presencePenalty?: number;
  stop?: string[];
  reasoningEffort?: 'none' | 'low' | 'medium' | 'high' | 'xhigh';
  disableTools?: boolean;
  enabledTools?: string[];
  allowToolImages?: () => boolean;
  approveTool?: (call: { id: string; name: string; args: unknown }) => Promise<boolean>;
  onToolCall?: (call: { id: string; name: string; args: unknown }) => void;
  onToolResult?: (rec: ToolExecutionRecord) => void;
  onLongToolLoop?: (info: { billedCalls: number; toolCalls: number }) => Promise<boolean>;
  promptTokens?: number;
  overflowRecovery?: OverflowRecovery;
  background?: boolean;
  cachePrompt?: boolean;
}
export function clampGenerationTokens(
  maxTokens: number,
  promptTokens: number | undefined,
  contextSize: number | undefined,
): number {
  if (!promptTokens || !contextSize || contextSize <= 0) return maxTokens;
  const room = Math.floor(contextSize - promptTokens);
  if (room <= 0) return 1;
  return Math.max(1, Math.min(maxTokens, room));
}
export interface ResolvedProvider {
  method: string;
  endpoint: string;
  model: string;
  headers: Record<string, string>;
  extraBody?: Record<string, unknown>;
  kind: 'openai-sse' | 'anthropic-sse';
}
export interface ProviderSettingsSnapshot extends LocalAdvancedSampling {
  activeProvider: string;
  apiKeys: Record<string, string>;
  baseUrls: Record<string, string>;
  models: Record<string, string>;
  useEndpointSamplers?: boolean;
  localEndpoint: string;
  temperature: number; topP: number; maxTokens: number;
  frequencyPenalty: number; presencePenalty: number;
  stopStrings: string;
  sessionIdHack?: string;
  slotIsolation?: boolean;
  slotIsolationActive?: boolean;
  managedLocalPort?: number;
}
export const REASONING_EFFORT_TO_BUDGET: Record<string, number> = {
  low: 1000,
  medium: 4000,
  high: 10000,
  xhigh: 20000,
};
export interface LocalAdvancedSampling {
  enableAdvancedSampling?: boolean;
  adaptivePEnabled?: boolean;
  adaptiveTarget?: number;
  adaptiveDecay?: number;
  topNSigmaEnabled?: boolean;
  topNSigma?: number;
  minPEnabled?: boolean;
  dynamicTempEnabled?: boolean;
  xtcEnabled?: boolean;
  topKEnabled?: boolean;
  topK?: number;
  repeatEnabled?: boolean;
  repeatPenalty?: number;
  repeatLastN?: number;
  dryPenaltyLastN?: number;
  dryEnabled?: boolean;
  minP?: number;
  dynamicTempMin?: number; dynamicTempMax?: number;
  xtcProbability?: number; xtcThreshold?: number;
  dryMultiplier?: number; dryBase?: number; dryAllowedLength?: number;
  enableReasoningMode?: boolean;
  reasoningEffort?: 'none' | 'low' | 'medium' | 'high' | 'xhigh';
  contextSize?: number;
}
export const DRY_PENALTY_LAST_N_MAX = 2147483647;
export function resolveDryPenaltyLastN(contextSize: unknown): number | undefined {
  const n = typeof contextSize === 'number' ? Math.floor(contextSize) : NaN;
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.min(n, DRY_PENALTY_LAST_N_MAX);
}
function boundedSamplingValue(value: number | undefined, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : fallback;
}
export function buildLocalExtraBody(
  s: LocalAdvancedSampling,
  maxTokens: number,
): { extra: Record<string, unknown>; maxTokens: number } {
  const extra: Record<string, unknown> = {
    sse_ping_interval: 10,
  };
  if (s.enableAdvancedSampling) {
    const windowSize = resolveDryPenaltyLastN(s.contextSize);
    if (s.topKEnabled) extra.top_k = Math.floor(boundedSamplingValue(s.topK, 0, 512, 64));
    if (s.repeatEnabled) {
      extra.repeat_penalty = boundedSamplingValue(s.repeatPenalty, 1, 2, 1.05);
      extra.repeat_last_n = Math.floor(boundedSamplingValue(s.repeatLastN, 1, Math.min(windowSize ?? 32768, 32768), 256));
    }
    if (s.adaptivePEnabled) {
      extra.adaptive_target = boundedSamplingValue(s.adaptiveTarget, 0, 1, 0.55);
      extra.adaptive_decay = boundedSamplingValue(s.adaptiveDecay, 0, 0.99, 0.9);
      extra.samplers = [
        'penalties', 'dry', 'top_n_sigma', 'top_k', 'typ_p', 'top_p',
        'min_p', 'xtc', 'temperature', 'adaptive_p',
      ];
    }
    if (s.topNSigmaEnabled) {
      extra.top_n_sigma = boundedSamplingValue(s.topNSigma, 0.1, 10, 2.5);
    }
    if (s.minPEnabled === false) extra.min_p = 0;
    else if (s.minP !== undefined) extra.min_p = s.minP;
    if (s.xtcEnabled === false) extra.xtc_probability = 0;
    else if (s.xtcProbability !== undefined) extra.xtc_probability = s.xtcProbability;
    if (s.xtcEnabled !== false && s.xtcThreshold !== undefined) extra.xtc_threshold = s.xtcThreshold;
    if (s.dryEnabled === false) extra.dry_multiplier = 0;
    else if (s.dryMultiplier !== undefined) {
      extra.dry_multiplier = s.dryMultiplier;
      if (s.dryMultiplier > 0) {
        if (s.dryBase !== undefined) extra.dry_base = s.dryBase;
        if (s.dryAllowedLength !== undefined) extra.dry_allowed_length = s.dryAllowedLength;
        const requested = resolveDryPenaltyLastN(s.dryPenaltyLastN);
        const dryLastN = requested ? Math.min(requested, windowSize ?? 32768, 32768) : windowSize;
        if (dryLastN !== undefined) extra.dry_penalty_last_n = dryLastN;
        extra.dry_sequence_breakers = ['\n', ':', '"', '*'];
      }
    }
    const lo = s.dynamicTempMin ?? 0;
    const hi = s.dynamicTempMax ?? 0;
    if (s.dynamicTempEnabled !== false && lo && hi && hi > lo) {
      const range = (hi - lo) / 2;
      if (range > 0) {
        extra.dynatemp_range = range;
        extra.temperature = (lo + hi) / 2;
      }
    }
  }
  let max = maxTokens;
  if (s.enableReasoningMode === false || !s.reasoningEffort || s.reasoningEffort === 'none') {
    extra.chat_template_kwargs = { enable_thinking: false };
  } else {
    const effort = s.reasoningEffort;
    extra.chat_template_kwargs = { enable_thinking: true, reasoning_effort: effort };
    extra.reasoning_format = 'auto';
    const budget = REASONING_EFFORT_TO_BUDGET[effort];
    if (budget) {
      max = Math.max(max, budget + 1024);
    }
  }
  return { extra, maxTokens: max };
}
function normBase(url: string, fallback: string): string {
  const raw = (url || '').trim() || fallback;
  return raw.replace(/\/+$/, '');
}
function parseStopStrings(raw: string | undefined): string[] | undefined {
  if (!raw) return undefined;
  const unescape = (s: string): string =>
    s
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .replace(/\\r/g, '\r')
      .replace(/\\\\/g, '\\');
  const parts = raw.split(',').map((s) => unescape(s.trim())).filter(Boolean).slice(0, 4);
  return parts.length ? parts : undefined;
}
function pickKey(keys: Record<string, string> | undefined, names: string[]): string {
  if (!keys) return '';
  for (const n of names) {
    if (keys[n]) return keys[n];
  }
  const low: Record<string, string> = {};
  for (const [k, v] of Object.entries(keys)) low[k.toLowerCase()] = v;
  for (const n of names) {
    if (low[n.toLowerCase()]) return low[n.toLowerCase()];
  }
  return '';
}
function pickModel(models: Record<string, string> | undefined, key: string, fallback: string): string {
  return models?.[key] || fallback;
}
const OPENAI_COMPAT_TABLE: Array<{
  method: string; keyNames: string[]; baseKey: string; fallbackBase: string;
  modelKey: string; fallbackModel: string; suffix: string;
}> = [
  { method: 'Mistral AI', keyNames: ['Mistral AI', 'mistral', 'MISTRAL_AI_API_TOKEN'], baseKey: 'Mistral AI', fallbackBase: 'https://api.mistral.ai/v1', modelKey: 'mistral', fallbackModel: 'mistral-small-latest', suffix: '/chat/completions' },
  { method: 'DeepSeek', keyNames: ['DeepSeek', 'deepseek', 'DEEPSEEK_API_TOKEN'], baseKey: 'DeepSeek', fallbackBase: 'https://api.deepseek.com', modelKey: 'deepseek', fallbackModel: 'deepseek-flash', suffix: '/chat/completions' },
  { method: 'Grok', keyNames: ['Grok', 'grok', 'GROK_API_TOKEN'], baseKey: 'Grok', fallbackBase: 'https://api.x.ai/v1', modelKey: 'grok', fallbackModel: 'grok-4.3', suffix: '/chat/completions' },
  { method: 'Qwen', keyNames: ['Qwen', 'qwen', 'QWEN_API_TOKEN'], baseKey: 'Qwen', fallbackBase: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', modelKey: 'qwen', fallbackModel: 'qwen3.8-flash', suffix: '/chat/completions' },
  { method: 'Z.AI', keyNames: ['Z.AI', 'zai', 'ZAI_API_TOKEN'], baseKey: 'Z.AI', fallbackBase: 'https://api.z.ai/api/paas/v4', modelKey: 'zai', fallbackModel: 'glm-5.3-flash', suffix: '/chat/completions' },
  { method: 'Google Gemini', keyNames: ['Google Gemini', 'gemini', 'GEMINI_API_TOKEN'], baseKey: 'Google Gemini', fallbackBase: 'https://generativelanguage.googleapis.com/v1beta/openai', modelKey: 'gemini', fallbackModel: 'gemini-3.8-flash', suffix: '/chat/completions' },
  { method: 'Player2', keyNames: [], baseKey: 'Player2', fallbackBase: 'http://127.0.0.1:4315/v1', modelKey: 'player2', fallbackModel: 'default', suffix: '/chat/completions' },
];
export const DEEPSEEK_EFFORT_TO_BUDGET: Record<string, number> = {
  low: 2000, medium: 6000, high: 16000, xhigh: 32000,
};
export const QWEN_EFFORT_TO_BUDGET: Record<string, number> = {
  low: 1000, medium: 4000, high: 10000, xhigh: 20000,
};
const QWEN_ALWAYS_THINKING_RE = /qwen3.*-thinking|qvq/i;
export const ANTHROPIC_EFFORT_TO_BUDGET: Record<string, number> = {
  low: 2000, medium: 6000, high: 16000, xhigh: 32000,
};
const GEMINI_NO_DISABLE_RE = /gemini-3|gemini.*-pro/i;
export function grokReasoningKind(model: string): 'none' | 'fixed' | 'effort' {
  const low = (model || '').toLowerCase();
  const isReasoning = (low.includes('grok-4') || low.includes('reasoning')) && !low.includes('non-reasoning');
  if (!isReasoning) return 'none';
  return low.trim() === 'grok-4' || low.trim() === 'grok-code-fast-1' ? 'fixed' : 'effort';
}
export function isDeepSeekThinkingModel(model: string): boolean {
  const low = (model || '').trim().toLowerCase();
  if (!low) return false;
  if (low.includes('pro') || low.includes('reasoner') || low.includes('thinking')) return true;
  return low.includes('deepseek');
}
export function resolveActiveProvider(s: ProviderSettingsSnapshot): ResolvedProvider {
  const method = s.activeProvider || 'Local LLM';
  const stop = parseStopStrings(s.stopStrings);
  const base: Record<string, unknown> = {
    temperature: s.temperature ?? 0.7,
    top_p: s.topP ?? 0.9,
    max_tokens: s.maxTokens ?? 4096,
  };
  if (s.frequencyPenalty) base.frequency_penalty = s.frequencyPenalty;
  if (s.presencePenalty) base.presence_penalty = s.presencePenalty;
  if (stop) base.stop = stop;
  if (method === 'OpenRouter') {
    const key = pickKey(s.apiKeys, ['OpenRouter', 'openrouter', 'OPENROUTER_API_TOKEN']);
    if (!key) throw new Error('NEEDS_KEY:OpenRouter');
    const extra: Record<string, unknown> = { ...base };
    if (s.enableAdvancedSampling && s.minPEnabled !== false && s.minP !== undefined) {
      extra.min_p = s.minP;
    }
    const effort = s.reasoningEffort || 'none';
    extra.reasoning = effort === 'none' ? { enabled: false } : { effort };
    return {
      method, endpoint: `${normBase(s.baseUrls?.['OpenRouter'] || '', 'https://openrouter.ai/api/v1')}/chat/completions`,
      model: pickModel(s.models, 'openrouter', 'openrouter/free'),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
        'HTTP-Referer': 'https://github.com/jofizcd/Soul-of-Waifu',
        'X-Title': 'Soul of Waifu',
      },
      extraBody: extra,
      kind: 'openai-sse',
    };
  }

  if (method === 'Open AI') {
    const key = pickKey(s.apiKeys, ['Open AI', 'openai', 'OPEN_AI_API_TOKEN']).trim();
    let ep = normBase(s.baseUrls?.['Open AI'] || '', 'https://api.openai.com/v1');
    if (!/\/v1$/.test(ep) && !/\/chat\/completions$/.test(ep)) ep = `${ep}/v1`;
    const { hostname } = new URL(ep);
    if (!key && hostname.toLowerCase().replace(/\.$/, '') === 'api.openai.com') {
      throw new Error('NEEDS_KEY:Open AI');
    }
    const model = pickModel(s.models, 'openai', 'gpt-6-luna');
    const extra: Record<string, unknown> = { ...base };
    if (/^(o\d|gpt-[56])/i.test(model)) {
      if (extra.max_tokens !== undefined) { extra.max_completion_tokens = extra.max_tokens; delete extra.max_tokens; }
      delete extra.temperature; delete extra.top_p; delete extra.stop;
      delete extra.frequency_penalty; delete extra.presence_penalty;
      if ((s.reasoningEffort || 'none') !== 'none') extra.reasoning_effort = s.reasoningEffort;
    }
    return {
      method, endpoint: /\/chat\/completions$/.test(ep) ? ep : `${ep}/chat/completions`,
      model,
      headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      extraBody: extra,
      kind: 'openai-sse',
    };
  }

  if (method === 'Anthropic') {
    const key = pickKey(s.apiKeys, ['Anthropic', 'anthropic', 'ANTHROPIC_API_TOKEN']);
    if (!key) throw new Error('NEEDS_KEY:Anthropic');
    const effort = s.reasoningEffort || 'none';
    const extra: Record<string, unknown> = { ...base };
    if (effort !== 'none') {
      const budget = ANTHROPIC_EFFORT_TO_BUDGET[effort] ?? 6000;
      (extra as any).thinking = { type: 'enabled', budget_tokens: budget };
      extra.temperature = 1.0;
      extra.max_tokens = Math.max((base.max_tokens as number) ?? 1000, budget + 1024);
    }
    return {
      method,
      endpoint: `${normBase(s.baseUrls?.['Anthropic'] || '', 'https://api.anthropic.com/v1')}/messages`,
      model: pickModel(s.models, 'anthropic', 'claude-haiku-4-5'),
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      extraBody: extra,
      kind: 'anthropic-sse',
    };
  }

  const compat = OPENAI_COMPAT_TABLE.find((r) => r.method === method);
  if (compat) {
    const needsKey = method !== 'Player2' && method !== 'Local LLM';
    const key = pickKey(s.apiKeys, compat.keyNames);
    if (needsKey && !key) throw new Error(`NEEDS_KEY:${method}`);
    const model = pickModel(s.models, compat.modelKey, compat.fallbackModel);
    const effort = s.reasoningEffort || 'none';
    const extra: Record<string, unknown> = { ...base };
    if (method === 'DeepSeek') {
      const thinking = isDeepSeekThinkingModel(model) && effort !== 'none';
      if (thinking) {
        const budget = DEEPSEEK_EFFORT_TO_BUDGET[effort] ?? 6000;
        extra.max_tokens = Math.max((base.max_tokens as number) ?? 1000, budget + 1024);
        (extra as any).reasoning_effort = DEEPSEEK_EFFORT_TO_BUDGET[effort] ? effort : 'medium';
        (extra as any).thinking = { type: 'enabled' };
        delete extra.temperature; delete extra.top_p;
        delete extra.frequency_penalty; delete extra.presence_penalty;
      }
    } else if (method === 'Grok') {
      const kind = grokReasoningKind(model);
      if (kind !== 'none') {
        delete extra.frequency_penalty; delete extra.presence_penalty;
        if (kind === 'effort' && effort !== 'none') (extra as any).reasoning_effort = effort;
      }
    } else if (method === 'Qwen') {
      const alwaysThinking = QWEN_ALWAYS_THINKING_RE.test(model);
      const enableThinking = alwaysThinking || effort !== 'none';
      (extra as any).enable_thinking = enableThinking;
      if (enableThinking) (extra as any).thinking_budget = QWEN_EFFORT_TO_BUDGET[effort] ?? 4000;
    } else if (method === 'Google Gemini') {
      delete extra.frequency_penalty; delete extra.presence_penalty;
      if (effort === 'none' && GEMINI_NO_DISABLE_RE.test(model)) {} else if (effort !== 'none') {
        (extra as any).reasoning_effort = effort;
      }
    } else if (method === 'Z.AI') {
      (extra as any).thinking = { type: effort === 'none' ? 'disabled' : 'enabled' };
    } else if (method === 'Player2') {




      (extra as any).reasoning_effort = 'none';
      (extra as any).reasoning = { enabled: false };
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = `Bearer ${key}`;
    if (method === 'Player2') headers['player2-game-key'] = '019fa00a-5a28-72c5-b7c1-8eff39c20f8f';
    return {
      method,
      endpoint: `${normBase(s.baseUrls?.[compat.baseKey] || '', compat.fallbackBase)}${compat.suffix}`,
      model,
      headers,
      extraBody: extra,
      kind: 'openai-sse',
    };
  }

  const localBase = normBase(s.localEndpoint || 'http://127.0.0.1:48596', 'http://127.0.0.1:48596');
  const local = buildLocalExtraBody(s, (base.max_tokens as number) ?? 1000);
  return {
    method: 'Local LLM', endpoint: `${localBase}/v1/chat/completions`,
    model: 'local-model',
    headers: { 'Content-Type': 'application/json' },
    extraBody: { ...base, ...local.extra, max_tokens: local.maxTokens },
    kind: 'openai-sse',
  };
}

export function resolveLocalEndpoint(configured: string | undefined, statusPort?: number): string {
  const raw = (configured || '').trim().replace(/\/+$/, '');
  if (raw) return raw;
  if (statusPort && Number.isFinite(statusPort) && statusPort > 0) return `http://127.0.0.1:${statusPort}`;
  return 'http://127.0.0.1:48596';
}
function isManagedLocalEndpoint(endpoint: string, managedPort: number | undefined): boolean {
  if (!managedPort || !Number.isFinite(managedPort)) return false;
  try {
    const url = new URL(endpoint);
    const host = url.hostname.toLowerCase();
    if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) return false;
    const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
    return port === managedPort;
  } catch {
    return false;
  }
}
function canUseLocalSlotIsolation(snapshot: ProviderSettingsSnapshot, endpoint: string): boolean {
  return snapshot.slotIsolation === true &&
    snapshot.slotIsolationActive === true &&
    isManagedLocalEndpoint(endpoint, snapshot.managedLocalPort);
}
export function localChatFormattingOptions(
  snapshot: ProviderSettingsSnapshot,
  disableTools = false,
  enabledToolIds?: string[],
): NativeChatTokenOptions {
  let chat_template_kwargs: Record<string, unknown> | undefined;
  try {
    const resolved = resolveActiveProvider(snapshot);
    if (resolved.method === 'Local LLM') {
      const candidate = (resolved.extraBody as any)?.chat_template_kwargs;
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        chat_template_kwargs = { ...candidate };
      }
    }
  } catch {}
  const ids = disableTools ? [] : (enabledToolIds ?? safeEnabledToolIds());
  const fns = ids.length > 0 ? toOpenAIFunctionsWithExternal(ids) : [];
  const tools = fns.length > 0 ? fns.map((fn) => ({ type: 'function', function: fn })) : undefined;
  return {
    tools,
    ...(tools ? { tool_choice: 'auto' } : {}),
    ...(chat_template_kwargs ? { chat_template_kwargs } : {}),
  };
}
function conservativeFormattingTokens(options: NativeChatTokenOptions | undefined): number {
  if (!options) return 0;
  let total = 0;
  if (Array.isArray(options.tools) && options.tools.length > 0) {
    total += estimateTokenCount(JSON.stringify(options.tools));
  }
  if (options.chat_template_kwargs && Object.keys(options.chat_template_kwargs).length > 0) {
    total += estimateTokenCount(JSON.stringify(options.chat_template_kwargs));
  }
  return total;
}
function isNearContextLimit(promptTokens: number, contextSize: number | undefined): boolean {
  if (!contextSize || contextSize <= 0) return false;
  return promptTokens >= contextSize * 0.7;
}


function splitThink(
  token: string,
  inThink: boolean,
  cb: StreamCallbacks,
  state: ThinkStreamState,
): boolean {
  return splitThinkStream(token, inThink, cb, state);
}

async function readSseLines(
  response: Response,
  onData: (data: string) => boolean,
  signal?: AbortSignal,
  onActivity?: () => void,
): Promise<void> {
  if (!response.body) throw new Error('HTTP_EMPTY_BODY');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let done = false;
  const handleLine = (line: string): void => {
    if (done) return;
    if (signal?.aborted) throw new Error('ABORTED');
    const t = line.trim();
    if (!t.startsWith('data:')) return;
    const data = t.slice(5).trim();
    if (data === '[DONE]') { done = true; return; }
    if (!data) return;
    if (onData(data)) done = true;
  };
  try {
    while (!done) {
      const { value, done: rDone } = await reader.read();
      if (rDone) break;



      if (value && value.length > 0) onActivity?.();
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        handleLine(line);
        if (done) break;
      }
    }
    buffer += decoder.decode();
    if (!done && buffer.trim()) handleLine(buffer);
  } finally {
    try { await reader.cancel(); } catch {}
  }
}


export function sseTimeoutsFor(method: string): { ttfbMs: number; idleMs: number } {
  if (method === 'Local LLM' || method === 'Player2') {



    return { ttfbMs: 600_000, idleMs: 120_000 };
  }
  return { ttfbMs: 60_000, idleMs: 90_000 };
}

const RECOVERABLE_STREAM_END_RE =
  /network error|failed to fetch|networkerror|load failed|network request failed|econnreset|econnaborted|terminated|socket hang up|incomplete chunked|body stream|other side closed|unexpected end/i;

function isRecoverableStreamEnd(err: unknown): boolean {
  const message = String((err as any)?.message || err || '');
  return RECOVERABLE_STREAM_END_RE.test(message);
}


export interface CollectedToolCall {
  id: string;
  name: string;

  args_json: string;

  args: unknown;
}

function safeParseToolArgs(raw: string): unknown {
  const t = (raw || '').trim();
  if (!t) return {};
  try {
    return JSON.parse(t);
  } catch {
    return {};
  }
}

export function createToolCallCollector(): {
  feed: (deltaToolCalls: unknown) => void;
  hasCalls: () => boolean;
  finish: () => CollectedToolCall[];
} {
  const slots: Array<{ id: string; name: string; args: string }> = [];
  const feed = (deltaToolCalls: unknown): void => {
    if (!Array.isArray(deltaToolCalls)) return;
    for (const frag of deltaToolCalls as any[]) {
      if (!frag || typeof frag !== 'object') continue;
      const idx = typeof frag.index === 'number' ? frag.index : slots.length;
      while (slots.length <= idx) slots.push({ id: '', name: '', args: '' });
      const slot = slots[idx];
      if (typeof frag.id === 'string' && frag.id) slot.id = frag.id;
      const fn = frag.function as any;
      if (fn && typeof fn === 'object') {
        if (typeof fn.name === 'string' && fn.name) slot.name = fn.name;
        if (typeof fn.arguments === 'string' && fn.arguments) slot.args += fn.arguments;
      }
    }
  };
  const finish = (): CollectedToolCall[] =>
    slots
      .filter((s) => s.id || s.name)
      .map((s, i) => ({
        id: s.id || `call_${i}`,
        name: s.name,
        args_json: s.args,
        args: safeParseToolArgs(s.args),
      }))
      .filter((c) => !!c.name);
  const hasCalls = (): boolean => slots.some((s) => !!s.id || !!s.name);
  return { feed, hasCalls, finish };
}


export function extractToolCallsFromMessage(msg: unknown): CollectedToolCall[] {
  const tc = (msg as any)?.tool_calls;
  if (!Array.isArray(tc)) return [];
  const out: CollectedToolCall[] = [];
  for (const c of tc as any[]) {
    const name = c?.function?.name;
    if (typeof name !== 'string' || !name) continue;
    const argsJson = typeof c?.function?.arguments === 'string' ? c.function.arguments : '';
    out.push({
      id: typeof c?.id === 'string' && c.id ? c.id : `call_${out.length}`,
      name,
      args_json: argsJson,
      args: safeParseToolArgs(argsJson),
    });
  }
  return out;
}


function safeEnabledToolIds(): string[] {
  try {
    return [...resolveEnabledTools(), ...(hasEnabledExternalTools() ? getExternalTools().map(t => t.name) : [])];
  } catch {
    return [];
  }
}









function completionParts(content: unknown): { text: string; thought: string } {
  if (typeof content === 'string') return { text: content, thought: '' };
  let text = '', thought = '';
  if (Array.isArray(content)) {
    for (const part of content) {
      if (typeof part === 'string') text += part;
      else if (/^(?:thinking|thought|reasoning|reasoning_text)$/.test(part?.type)) {
        thought += part.thinking ?? part.reasoning ?? part.text ?? '';
      } else if (typeof part?.text === 'string') text += part.text;
    }
  }
  return { text, thought };
}

function parseOneShotChatCompletion(raw: unknown): {
  text: string;
  thought: string;
  toolCalls: unknown[];
} | null {
  let parsed: any;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  } else if (raw && typeof raw === 'object') {
    parsed = raw;
  } else {
    return null;
  }
  const choice = parsed?.choices?.[0];
  if (!choice || typeof choice !== 'object') return null;
  const msg = choice.message && typeof choice.message === 'object' ? choice.message : {};
  const parts = completionParts(msg.content ?? choice.text);
  let structured = false;
  if (/^\s*[{[]/.test(parts.text)) {
    try {
      JSON.parse(parts.text);
      structured = true;
    } catch {}
  }
  const { clean: text, thought: inline } = structured
    ? { clean: parts.text, thought: '' }
    : stripReasoningBlocks(parts.text);
  const thought = [extractDeltaReasoning(msg) || extractDeltaReasoning(choice.delta) || parts.thought, inline]
    .filter(Boolean).join('\n');
  const toolCalls = extractToolCallsFromMessage(msg);
  if (!text.trim() && !thought.trim() && toolCalls.length === 0) return null;
  return { text: text.trim(), thought: thought.trim(), toolCalls };
}

async function verifyLocalVision(endpoint: string, signal?: AbortSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  let vision: unknown;
  try {
    const response = await providerFetch(endpoint.replace(/\/v1\/chat\/completions$/, '/props'), {
      method: 'GET',
      signal: signal ? combineFetchSignals(signal, controller.signal) : controller.signal,
    });
    if (response.ok) vision = (await response.json())?.modalities?.vision;
  } catch {
    if (signal?.aborted) throw new Error('ABORTED');
  } finally {
    clearTimeout(timer);
  }
  if (signal?.aborted) throw new Error('ABORTED');
  if (vision === false) throw new Error('VISION_UNAVAILABLE');
}

function requestSampling(payload: Record<string, unknown>, provider: string, useEndpoint?: boolean) {
  if (!useEndpoint || (provider !== 'Local LLM' && provider !== 'Open AI')) return payload;
  const body = { ...payload };
  for (const key of Object.keys(body)) {
    if (/^(?:temperature|top_p|top_k|min_p|typ_p|frequency_penalty|presence_penalty|repeat_penalty|repeat_last_n|samplers|top_n_sigma|dynatemp_.*|dry_.*|xtc_.*|adaptive_.*)$/.test(key)) delete body[key];
  }
  return body;
}

export async function fetchOpenAiSse(
  endpoint: string, headers: Record<string, string>, payload: Record<string, unknown>,
  cb: StreamCallbacks,
  timeouts?: { ttfbMs?: number; idleMs?: number; method?: string },
): Promise<{ text: string; thought: string; toolCalls?: CollectedToolCall[] }> {
  if (timeouts?.method === 'Local LLM' && Array.isArray(payload.messages) && payload.messages.some(hasImagePart)) {
    await verifyLocalVision(endpoint, cb.signal);
  }
  const dflt = sseTimeoutsFor(typeof timeouts?.method === 'string' ? timeouts.method : '');
  const ttfbMs = timeouts?.ttfbMs ?? dflt.ttfbMs;
  const idleMs = timeouts?.idleMs ?? dflt.idleMs;
  const ctrl = new AbortController();
  let ttfbExpired = false;
  let idleExpired = false;
  let userAborted = false;

  let localTimings: unknown;
  let firstToken = false;
  let activeTimer: ReturnType<typeof setTimeout> | null = null;
  const clearTimer = () => {
    if (activeTimer) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }
  };



  const armForPhase = () => {
    clearTimer();
    if (firstToken) {
      activeTimer = setTimeout(() => { idleExpired = true; try { ctrl.abort(); } catch {} }, idleMs);
    } else {
      activeTimer = setTimeout(() => { ttfbExpired = true; try { ctrl.abort(); } catch {} }, ttfbMs);
    }
  };
  const onActivity = () => armForPhase();
  armForPhase();
  const provider = typeof timeouts?.method === 'string' ? timeouts.method : 'Local LLM';
  const meter = genSpeedStore.measure(provider);
  const onAbort = () => { userAborted = true; try { ctrl.abort(); } catch {} };
  cb.signal?.addEventListener('abort', onAbort, { once: true });

  let streamText = '';
  let streamThought = '';
  let sawTerminal = false;
  const finishRequest = genSpeedStore.beginRequest(provider);
  try {
    let response: Response | null = null;
    let lastNetErr: unknown = null;
    let includeUsage = ['Open AI', 'DeepSeek', 'OpenRouter'].includes(provider) && !payload.stream_options;
    for (let attempt = 1; ; attempt++) {
      lastNetErr = null;
      try {
        cb.onRequest?.(inspectRequest(payload));
        response = await providerFetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...headers },
          body: JSON.stringify(includeUsage ? { ...payload, stream_options: { include_usage: true } } : payload),
          signal: cb.signal ? combineFetchSignals(cb.signal, ctrl.signal) : ctrl.signal,
        });
      } catch (err) {
        if (userAborted || cb.signal?.aborted) throw new Error('ABORTED');
        lastNetErr = err;
        response = null;
      }
      const status = response?.status ?? 0;
      if (includeUsage && response && (status === 400 || status === 422) &&
          /stream_options|include_usage/i.test(await response.clone().text())) {
        includeUsage = false;
        continue;
      }
      const retryable = response === null || status === 429 || (status >= 500 && status <= 599);
      if (!retryable || attempt > 1 || userAborted || cb.signal?.aborted) break;
      if (response === null) continue;
      clearTimer();
      const rawAfter = response.headers.get('retry-after');
      const secs = rawAfter ? Number(rawAfter) : NaN;
      const waitMs = Number.isFinite(secs) && secs > 0 ? Math.min(secs * 1000, 20000) : 2000;
      try { await response.text(); } catch {}
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, waitMs);
        if (cb.signal?.aborted) {
          clearTimeout(t);
          reject(new Error('ABORTED'));
          return;
        }
        cb.signal?.addEventListener('abort', () => { clearTimeout(t); reject(new Error('ABORTED')); }, { once: true });
      });
      armForPhase();
    }
    if (response === null) throw lastNetErr instanceof Error ? lastNetErr : new Error(String(lastNetErr ?? 'Network request failed'));
    if (!response.ok || !response.body) {
      let detail = '';
      try { detail = (await response.text()).slice(0, 500); } catch {}
      const hint = detail ? ` :: ${detail}` : '';
      throw new Error(`HTTP_${response.status}${hint}`);
    }
    const state = { thought: '', speech: '' };
    let inThink = false;
    const toolCollector = createToolCallCollector();
    const handleData = (data: string): boolean => {
      let token = '';
      let reason = '';
      try {
        const parsed = JSON.parse(data);
        meter.usage(parsed.usage);
        if (provider === 'Local LLM' && parsed.timings?.predicted_per_second) localTimings = parsed.timings;
        const errObj = (parsed as any)?.error;
        if (errObj) {
          const msg = typeof errObj === 'string' ? errObj : (errObj.message || JSON.stringify(errObj)).slice(0, 300);
          throw new Error(`LLAMA_${msg}`);
        }
        const finish = (parsed as any)?.choices?.[0]?.finish_reason;
        if (finish) cb.onFinish?.(finish);
        if (
          finish === 'stop' ||
          finish === 'length' ||
          finish === 'tool_calls' ||
          finish === 'function_call' ||
          finish === 'tool_call' ||
          finish === 'eos' ||
          finish === 'end_turn' ||
          finish === 'stop_sequence' ||
          finish === 'content_filter'
        ) {
          sawTerminal = true;
        }
        if (
          finish &&
          finish !== 'stop' &&
          finish !== 'length' &&
          finish !== 'tool_calls' &&
          finish !== 'function_call' &&
          finish !== 'tool_call' &&
          finish !== 'eos' &&
          finish !== 'end_turn' &&
          finish !== 'stop_sequence' &&
          finish !== 'content_filter'
        ) {
          appLogger.warn('chat-client', `Unhandled finish_reason: ${finish}`);
        }
        const delta = parsed.choices?.[0]?.delta ?? parsed.choices?.[0]?.message ?? {};
        const parts = completionParts(delta.content ?? parsed.choices?.[0]?.text);
        token = parts.text;
        if (delta.tool_calls !== undefined) {
          toolCollector.feed(delta.tool_calls);
        } else if (delta.function_call !== undefined) {
          toolCollector.feed([{ index: 0, id: 'call_0', type: 'function', function: delta.function_call }]);
        }
        reason = extractDeltaReasoning(delta) || parts.thought;
      } catch (e: any) {
        if (e && typeof e.message === 'string' && /^(LLAMA_)/.test(e.message)) throw e;
        return false;
      }
      if (!token && !reason && !toolCollector.hasCalls()) return false;
      if (!firstToken) {
        firstToken = true;

        armForPhase();
      }
      meter.add(token + reason);
      if (reason) {
        state.thought += reason;
        cb.onThought?.(reason, state.thought);
      }
      if (token) {
        inThink = splitThink(token, inThink, cb, state);
      }
      streamText = state.speech;
      streamThought = state.thought;
      return false;
    };
    const contentType = response.headers.get('content-type') || '';
    if (!/text\/event-stream/.test(contentType)) {




      const raw = await response.text();
      clearTimer();
      const oneShot = parseOneShotChatCompletion(raw);
      if (oneShot) {
        const meta = JSON.parse(raw);
        meter.usage(meta.usage);
        if (provider === 'Local LLM' && meta.timings?.predicted_per_second) localTimings = meta.timings;
        if (!firstToken) firstToken = true;
        meter.add(oneShot.text + oneShot.thought);
        if (oneShot.thought) cb.onThought?.(oneShot.thought, oneShot.thought);
        if (oneShot.text) cb.onText(oneShot.text, oneShot.text);
        state.thought = oneShot.thought;
        state.speech = oneShot.text;
        streamText = oneShot.text;
        streamThought = oneShot.thought;
        sawTerminal = true;
        if (oneShot.toolCalls.length > 0) {
          toolCollector.feed(
            (oneShot.toolCalls as any[]).map((c, i) => ({ index: i, ...(c as object) })),
          );
        }
      } else {
        appLogger.warn(
          'chat-client',
          `Non-SSE completion body (content-type: ${contentType || 'missing'}, ${raw.length} chars) — trying SSE line parse.`,
        );
        for (const line of raw.split('\n')) {
          const t = line.trim();
          if (!t.startsWith('data:')) continue;
          const data = t.slice(5).trim();
          if (!data || data === '[DONE]') continue;
          handleData(data);
        }
      }
    } else {
      await readSseLines(response, handleData, cb.signal, onActivity);
      clearTimer();
    }
    const usage = meter.finish(localTimings);
    if (usage) cb.onUsage?.(usage);
    flushThinkStream(inThink, cb, state);
    let toolCalls = toolCollector.finish();
    if (toolCalls.length === 0) {
      const rawCombined = state.speech;
      const textCalls = parseToolCalls(rawCombined);
      if (textCalls.length > 0) {
        toolCalls = textCalls.map((c, i) => ({
          id: c.id || `call_${i}`,
          name: c.name,
          args_json: JSON.stringify(c.args || {}),
          args: c.args || {},
        }));
        state.speech = stripToolCalls(rawCombined);
      }
    }
    return {
      text: state.speech,
      thought: state.thought,
      ...(toolCalls.length ? { toolCalls } : {}),
    };
  } catch (err: any) {
    clearTimer();
    if (userAborted || cb.signal?.aborted) throw new Error('ABORTED');
    const partialText = streamText.trim();
    const partialThought = streamThought.trim();
    if (
      (partialText || partialThought) &&
      (sawTerminal || isRecoverableStreamEnd(err))
    ) {
      appLogger.warn(
        'chat-client',
        `Stream ended with "${String(err?.message || err)}" after ${partialText.length} chars` +
          `${sawTerminal ? ' (terminal finish received)' : ''}; keeping the received answer.`,
      );
      return { text: streamText, thought: streamThought };
    }
    if (idleExpired) throw new Error('IDLE_TIMEOUT');
    if (ttfbExpired) throw new Error('TTFB_TIMEOUT');
    if (err && err.name === 'AbortError' && ctrl.signal.aborted && !cb.signal?.aborted) {
      throw new Error('TTFB_TIMEOUT');
    }
    if (err && ctrl.signal.aborted && !cb.signal?.aborted && /abort/i.test(String(err.message || ''))) {
      throw new Error('TTFB_TIMEOUT');
    }
    if (err && (err.name === 'AbortError')) throw new Error('ABORTED');
    throw err;
  } finally {
    finishRequest();
    cb.signal?.removeEventListener('abort', onAbort);
  }
}

export interface AnthropicMessage { role: 'user' | 'assistant'; content: string | unknown[] }


const TEXT_ONLY_MODEL_RE = [
  /^gpt-3\.5/,
  /^gpt-4-(0613|0314|32k|1106)/,
  /(text-embedding|whisper|tts-|dall-e|gpt-image|moderation|omni-moderation)/,
  /^deepseek-(chat|reasoner)/,
];


export function visionPolicy(method: string | undefined | null, model: string | undefined | null): 'send' | 'skip' {
  const m = (model || '').trim().toLowerCase();
  if (!m) return 'skip';
  if ((model || '').includes('text-only')) return 'skip';
  return TEXT_ONLY_MODEL_RE.some((re) => re.test(m)) ? 'skip' : 'send';
}


const visionRejected = new Map<string, number>();

const visionKey = (method: string | undefined, model: string | undefined): string =>
  `${(method || '').toLowerCase()} ${(model || '').toLowerCase()}`;


export function isVisionRejected(method: string | undefined, model: string | undefined): boolean {
  return (visionRejected.get(visionKey(method, model)) ?? 0) > Date.now();
}


export function markVisionRejected(method: string | undefined, model: string | undefined): void {
  if (method !== 'Local LLM' && method !== 'Player2') visionRejected.set(visionKey(method, model), Date.now() + 60_000);
}


export function resetVisionCapability(): void {
  visionRejected.clear();
}


export function looksLikeVisionRejection(err: unknown): boolean {
  const text = String((err as { message?: unknown })?.message ?? err ?? '');
  if (looksLikeContextOverflow(err) || /ABORTED|HTTP_(401|403|429)/i.test(text)) return false;
  return /mmproj|multimodal projector|image[_ -]?url|(?:images?|vision|multimodal|multi-modal).{0,80}(?:unsupported|not supported|not allowed|not enabled|not available|not loaded|invalid)|(?:does not support|doesn't support|cannot process|unsupported|invalid|only supports text).{0,80}(?:images?|vision|multimodal|multi-modal)|VISION_UNAVAILABLE/i.test(text);
}

export function looksLikeContextOverflow(err: unknown): boolean {
  const text = String((err as { message?: unknown })?.message || err || '').toLowerCase();
  if (!text.includes('400') && !text.includes('llama_') && !text.includes('context')) return false;
  return (
    text.includes('context') && (text.includes('overflow') || text.includes('exceed') || text.includes('length') || text.includes('window') || text.includes('maximum') || text.includes('too long')) ||
    text.includes('too many tokens') ||
    text.includes('prompt is too long') ||
    text.includes('prompt length') ||
    text.includes('max_tokens') ||
    text.includes('context_length_exceeded') ||



    text.includes('context_shift') ||
    text.includes('context shift') ||
    text.includes('n_ctx') ||
    text.includes('kv cache') ||
    text.includes('kv_cache')
  );
}


const DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;


function hasImagePart(message: { content: unknown }): boolean {
  return (
    Array.isArray(message.content) &&
    (message.content as Array<{ type?: string }>).some((p) => p?.type === 'image_url' || p?.type === 'image')
  );
}


export function stripImagesFromMessages<T extends { content: unknown }>(msgs: T[]): T[] {
  return msgs.map((m) => {
    if (!Array.isArray(m.content)) return m;
    const parts = m.content as Array<{ type?: string; text?: string }>;
    const hasImg = parts.some((p) => p?.type === 'image_url' || p?.type === 'image');
    if (!hasImg) return m;
    const textPieces: string[] = [];
    for (const p of parts) {
      if (p?.type === 'text' && typeof p.text === 'string') {
        textPieces.push(p.text);
      } else if (p?.type === 'image_url' || p?.type === 'image') {
        textPieces.push('[image omitted: this model cannot process images]');
      }
    }
    return { ...m, content: textPieces.join('\n') };
  });
}


const IMAGE_MARKER = '[image attached to the next message]';


export function imageResultDataUrl(result: unknown): string | null {
  if (!result || typeof result !== 'object') return null;
  const outer = result as { data_url?: unknown; result?: unknown };
  const inner =
    outer.result && typeof outer.result === 'object'
      ? (outer.result as { data_url?: unknown })
      : null;
  for (const url of [outer.data_url, inner?.data_url]) {
    if (typeof url === 'string' && DATA_IMAGE_RE.test(url)) return url;
  }
  return null;
}


export function stripImageDataUrl(result: unknown): unknown {
  if (!result || typeof result !== 'object') return result;
  const outer = result as Record<string, unknown>;
  if (typeof outer.data_url === 'string') return { ...outer, data_url: IMAGE_MARKER };
  if (outer.result && typeof outer.result === 'object') {
    return { ...outer, result: { ...(outer.result as Record<string, unknown>), data_url: IMAGE_MARKER } };
  }
  return result;
}


function toAnthropicImageBlock(url: string): unknown | null {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(url || '');
  if (!m) return null;
  return {
    type: 'image',
    source: { type: 'base64', media_type: m[1] || 'image/jpeg', data: m[3] },
  };
}

export function toAnthropicPayload(
  messages: ChatCompletionMessage[] | LlmMessage[],
  model: string,
  base: Record<string, unknown>,
  anthropicTools?: Array<{ name: string; description: string; input_schema: unknown }>,
): Record<string, unknown> {
  let system = '';
  const conv: AnthropicMessage[] = [];
  for (const m of messages as Array<{ role: string; content: any; tool_calls?: any[]; tool_call_id?: string; name?: string }>) {
    if (m.role === 'tool') {
      const toolUseId = m.tool_call_id || m.name || 'tool_0';
      const text = typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? '');
      conv.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: toolUseId, content: text }] });
      continue;
    }
    if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length > 0) {
      const blocks: unknown[] = [];
      if (typeof m.content === 'string' && m.content) blocks.push({ type: 'text', text: m.content });
      for (const tc of m.tool_calls) {
        let input: unknown = {};
        try {
          input = JSON.parse(tc?.function?.arguments || '{}');
        } catch {
          input = {};
        }
        blocks.push({ type: 'tool_use', id: tc?.id || `call_${blocks.length}`, name: tc?.function?.name || '', input });
      }
      conv.push({ role: 'assistant', content: blocks });
      continue;
    }
    if (typeof m.content === 'string') {
      if (m.role === 'system') system = system ? `${system}\n\n${m.content}` : m.content;
      else conv.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content });
      continue;
    }
    const blocks: unknown[] = [];
    let textBuf = '';
    const flushText = () => {
      if (textBuf) { blocks.push({ type: 'text', text: textBuf }); textBuf = ''; }
    };
    for (const p of m.content as any[]) {
      if (!p || typeof p !== 'object') continue;
      if (p.type === 'text' && typeof p.text === 'string') {
        textBuf += (textBuf ? '\n' : '') + p.text;
      } else if (p.type === 'image_url' && p.image_url?.url) {
        flushText();
        const img = toAnthropicImageBlock(String(p.image_url.url));
        if (img) blocks.push(img);
      } else if (p.type === 'image' && p.source) {
        flushText();
        blocks.push(p);
      }
    }
    flushText();
    const content: unknown[] | string = blocks.length === 1 && (blocks[0] as any)?.type === 'text'
      ? String((blocks[0] as any).text)
      : blocks;
    if (m.role === 'system') {
      const sysText = typeof content === 'string' ? content : JSON.stringify(content);
      system = system ? `${system}\n\n${sysText}` : sysText;
    } else {
      conv.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content });
    }
  }
  const merged: AnthropicMessage[] = [];
  const asBlocks = (c: unknown): unknown[] =>
    Array.isArray(c) ? c : [{ type: 'text', text: typeof c === 'string' ? c : JSON.stringify(c ?? '') }];
  for (const m of conv) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === m.role) {
      if (typeof prev.content === 'string' && typeof m.content === 'string') {
        prev.content += `\n\n${m.content}`;
      } else {
        prev.content = [...asBlocks(prev.content), ...asBlocks(m.content)];
      }
    } else merged.push({ role: m.role, content: m.content });
  }
  const payload: Record<string, unknown> = {
    model,
    max_tokens: (base.max_tokens as number) || 1000,
    stream: true,
    messages: merged.length ? merged : [{ role: 'user', content: EMPTY_TURN_PLACEHOLDER }],
  };
  if (system) payload.system = system;
  if (anthropicTools && anthropicTools.length > 0) {
    payload.tools = anthropicTools;
    payload.tool_choice = { type: 'auto' };
  }
  if (base.temperature !== undefined) payload.temperature = base.temperature;
  if (base.top_p !== undefined) payload.top_p = base.top_p;
  if (base.stop !== undefined) payload.stop_sequences = base.stop;
  if ((base as any).thinking !== undefined) payload.thinking = (base as any).thinking;
  return payload;
}

export async function fetchAnthropicSse(
  endpoint: string, headers: Record<string, string>, payload: Record<string, unknown>,
  cb: StreamCallbacks,
  timeouts?: { ttfbMs?: number; idleMs?: number; method?: string },
): Promise<{ text: string; thought: string; toolCalls?: CollectedToolCall[] }> {
  const dflt = sseTimeoutsFor(typeof timeouts?.method === 'string' ? timeouts.method : 'Anthropic');
  const ttfbMs = timeouts?.ttfbMs ?? dflt.ttfbMs;
  const idleMs = timeouts?.idleMs ?? dflt.idleMs;
  const ctrl = new AbortController();
  let ttfbExpired = false;
  let idleExpired = false;
  const arm = (ms: number, onFire: () => void): ReturnType<typeof setTimeout> =>
    setTimeout(() => { onFire(); try { ctrl.abort(); } catch {} }, ms);
  let timer = arm(ttfbMs, () => { ttfbExpired = true; });
  const poke = () => {
    clearTimeout(timer);
    timer = arm(idleMs, () => { idleExpired = true; });
  };
  let userAborted = false;
  const onAbort = () => { userAborted = true; try { ctrl.abort(); } catch {} };
  cb.signal?.addEventListener('abort', onAbort, { once: true });
  const toolSlots: Array<{ id: string; name: string; args: string }> = [];
  const provider = typeof timeouts?.method === 'string' ? timeouts.method : 'Anthropic';
  const meter = genSpeedStore.measure(provider);
  const finishRequest = genSpeedStore.beginRequest(provider);
  try {
    cb.onRequest?.(inspectRequest(payload));
    const response = await providerFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...headers },
      body: JSON.stringify(payload),
      signal: cb.signal ? combineFetchSignals(cb.signal, ctrl.signal) : ctrl.signal,
    });
    if (!response.ok) {
      let detail = '';
      try { detail = await response.text(); } catch {}
      appLogger.warn('chat-client', `Anthropic error: ${response.status} ${detail.slice(0, 300)}`);
      throw new Error(`HTTP_${response.status}${looksLikeVisionRejection(detail) ? ' VISION_UNAVAILABLE' : ''}`);
    }
    const state = { thought: '', speech: '' };
    let inThink = false;
    let firstToken = false;
    await readSseLines(response, (data) => {
      let evt: any;
      try { evt = JSON.parse(data); } catch { return false; }
      if (evt.type === 'message_start') meter.usage(evt.message?.usage);
      if (evt.type === 'message_delta') { meter.usage(evt.usage); if (evt.delta?.stop_reason) cb.onFinish?.(evt.delta.stop_reason); }
      if (evt.type === 'content_block_start' && evt.content_block?.type === 'tool_use') {
        const idx = typeof evt.index === 'number' ? evt.index : toolSlots.length;
        while (toolSlots.length <= idx) toolSlots.push({ id: '', name: '', args: '' });
        const slot = toolSlots[idx];
        if (typeof evt.content_block.id === 'string') slot.id = evt.content_block.id;
        if (typeof evt.content_block.name === 'string') slot.name = evt.content_block.name;
        return false;
      }
      if (evt.type === 'content_block_delta' && evt.delta?.type === 'input_json_delta') {
        const idx = typeof evt.index === 'number' ? evt.index : 0;
        while (toolSlots.length <= idx) toolSlots.push({ id: '', name: '', args: '' });
        if (typeof evt.delta.partial_json === 'string') {
          meter.add('');
          toolSlots[idx].args += evt.delta.partial_json;
        }
        return false;
      }
      if (evt.type === 'content_block_delta' && evt.delta?.type === 'text_delta' && evt.delta.text) {
        if (!firstToken) { firstToken = true; }
        poke();
        meter.add(evt.delta.text);
        inThink = splitThink(evt.delta.text, inThink, cb, state);
      } else if (
        evt.type === 'content_block_delta' &&
        (evt.delta?.type === 'thinking_delta' || evt.delta?.type === 'signature_delta') &&
        typeof evt.delta.thinking === 'string' &&
        evt.delta.thinking
      ) {
        if (!firstToken) { firstToken = true; }
        poke();
        meter.add(evt.delta.thinking);
        state.thought += evt.delta.thinking;
        cb.onThought?.(evt.delta.thinking, state.thought);
      } else if (evt.type === 'message_stop') {
        return true;
      } else if (evt.type === 'error') {
        throw new Error(`ANTHROPIC_${evt.error?.message || 'error'}`);
      }
      return false;
    }, cb.signal);
    clearTimeout(timer);
    flushThinkStream(inThink, cb, state);
    const usage = meter.finish();
    if (usage) cb.onUsage?.(usage);
    let toolCalls = toolSlots
      .filter((s) => s.name)
      .map((s, i) => ({
        id: s.id || `call_${i}`,
        name: s.name,
        args_json: s.args,
        args: safeParseToolArgs(s.args),
      }));
    if (toolCalls.length === 0 && state.speech) {
      const textCalls = parseToolCalls(state.speech);
      if (textCalls.length > 0) {
        toolCalls = textCalls.map((c, i) => ({
          id: c.id || `call_${i}`,
          name: c.name,
          args_json: JSON.stringify(c.args || {}),
          args: c.args || {},
        }));
        state.speech = stripToolCalls(state.speech);
      }
    }
    return {
      text: state.speech,
      thought: state.thought,
      ...(toolCalls.length ? { toolCalls } : {}),
    };
  } catch (err: any) {
    clearTimeout(timer);
    if (userAborted || (err && (err.name === 'AbortError' || cb.signal?.aborted))) {
      if (idleExpired) throw new Error('IDLE_TIMEOUT');
      if (ttfbExpired) throw new Error('TTFB_TIMEOUT');
      throw new Error('ABORTED');
    }
    throw err;
  } finally {
    finishRequest();
    cb.signal?.removeEventListener('abort', onAbort);
  }
}

const LOCAL_TEMPLATE_CAPS = new Map<string, { supported: boolean; expiresAt: number }>();
const LOCAL_TEMPLATE_PROBE_TTL = 30_000;
function extraSystemMessageIndices(messages: ChatCompletionMessage[] | LlmMessage[]): number[] {
  const indices: number[] = [];
  for (let i = 1; i < messages.length; i++) {
    if ((messages[i] as any)?.role === 'system') indices.push(i);
  }
  return indices;
}
async function applyLocalTemplateProbe(
  base: string,
  messages: Array<{ role: string; content: string }>,
  signal?: AbortSignal,
): Promise<string | null> {
  if (signal?.aborted) return null;
  const controller = new AbortController();
  const onAbort = () => {
    try { controller.abort(); } catch {}
  };
  const timer = setTimeout(() => {
    try { controller.abort(); } catch {}
  }, 1800);
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetch(`${base}/apply-template`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    return typeof data?.prompt === 'string' ? data.prompt : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
async function supportsTrailingSystemMessages(endpoint: string, model: string, signal?: AbortSignal): Promise<boolean> {
  const base = normalizeLocalBase(endpoint);
  if (!base) return false;
  const key = `${base}|${model}`;
  const now = Date.now();
  const cached = LOCAL_TEMPLATE_CAPS.get(key);
  if (cached && cached.expiresAt > now) return cached.supported;
  const probe = [
    { role: 'system', content: 'SYS_STATIC' },
    { role: 'user', content: 'USER_ONE' },
    { role: 'assistant', content: 'ASSISTANT_ONE' },
    { role: 'system', content: 'SYS_DYNAMIC_PROBE' },
    { role: 'user', content: 'USER_TWO' },
  ];
  const control = probe.map((m) => (m.content === 'SYS_DYNAMIC_PROBE' ? { ...m, role: 'user' } : m));
  const [rendered, controlRendered] = await Promise.all([
    applyLocalTemplateProbe(base, probe, signal),
    applyLocalTemplateProbe(base, control, signal),
  ]);
  const sentinelIndex = rendered === null ? -1 : rendered.indexOf('SYS_DYNAMIC_PROBE');
  const assistantIndex = rendered === null ? -1 : rendered.indexOf('ASSISTANT_ONE');
  const finalUserIndex = rendered === null ? -1 : rendered.indexOf('USER_TWO');
  const keptInPlace = sentinelIndex >= 0 && assistantIndex >= 0 && finalUserIndex >= 0 && sentinelIndex > assistantIndex && sentinelIndex < finalUserIndex;
  const supported =
    rendered !== null &&
    controlRendered !== null &&
    rendered !== controlRendered &&
    keptInPlace;
  if (LOCAL_TEMPLATE_CAPS.size >= 32) LOCAL_TEMPLATE_CAPS.clear();
  LOCAL_TEMPLATE_CAPS.set(key, { supported, expiresAt: now + LOCAL_TEMPLATE_PROBE_TTL });
  return supported;
}
function mergeTrailingSystemIntoUser(messages: ChatCompletionMessage[] | LlmMessage[]): ChatCompletionMessage[] | LlmMessage[] {
  const extra: string[] = [];
  const kept: any[] = [];
  for (let i = 0; i < messages.length; i++) {
    const m: any = messages[i];
    if (i > 0 && m?.role === 'system') {
      if (typeof m.content === 'string') extra.push(m.content);
      else if (Array.isArray(m.content)) {
        const text = m.content.map((part: any) => (part?.type === 'text' && typeof part.text === 'string' ? part.text : '')).filter(Boolean).join('\n');
        if (text) extra.push(text);
      } else if (m.content != null) extra.push(String(m.content));
    } else {
      kept.push(m);
    }
  }
  if (extra.length === 0) return messages;
  const contextText = extra.join('\n\n');
  let lastUser = -1;
  for (let i = kept.length - 1; i >= 0; i--) {
    if (kept[i]?.role === 'user') {
      lastUser = i;
      break;
    }
  }
  if (lastUser < 0) {
    kept.push({ role: 'user', content: contextText });
    return kept as any;
  }
  const target = kept[lastUser];
  if (typeof target.content === 'string') {
    kept[lastUser] = { ...target, content: target.content ? `${contextText}\n\n${target.content}` : contextText };
  } else if (Array.isArray(target.content)) {
    let merged = false;
    const content = target.content.map((part: any) => {
      if (!merged && part?.type === 'text' && typeof part.text === 'string') {
        merged = true;
        return { ...part, text: part.text ? `${contextText}\n\n${part.text}` : contextText };
      }
      return part;
    });
    if (!merged) content.unshift({ type: 'text', text: contextText });
    kept[lastUser] = { ...target, content };
  } else {
    kept[lastUser] = { ...target, content: contextText };
  }
  return kept as any;
}
async function prepareOutgoingMessagesForProvider(
  messages: ChatCompletionMessage[] | LlmMessage[],
  resolved: ReturnType<typeof resolveActiveProvider>,
  signal?: AbortSignal,
): Promise<ChatCompletionMessage[] | LlmMessage[]> {
  if (extraSystemMessageIndices(messages).length === 0) return messages;
  if (resolved.method === 'Local LLM') {
    const supported = await supportsTrailingSystemMessages(resolved.endpoint, resolved.model, signal);
    return supported ? messages : mergeTrailingSystemIntoUser(messages);
  }
  if (resolved.kind === 'anthropic-sse') return messages;
  return mergeTrailingSystemIntoUser(messages);
}
export function __resetLocalPromptFormatCacheForTests(): void {
  LOCAL_TEMPLATE_CAPS.clear();
}

export async function sendViaActiveProvider(
  messages: ChatCompletionMessage[] | LlmMessage[],
  snapshot: ProviderSettingsSnapshot,
  cb: StreamCallbacks,
  opts?: ChatRequestOpts,
): Promise<{ text: string; thought: string; fallback: boolean; toolCalls?: CollectedToolCall[] }> {
  const recovery = opts?.overflowRecovery;
  const maxAttempts = recovery ? Math.max(1, Math.min(recovery.maxAttempts ?? 3, 4)) : 1;
  let attempt = 0;





  for (;;) {
    try {
      return await sendViaActiveProviderOnce(messages, snapshot, cb, opts);
    } catch (err) {
      if (!recovery || attempt >= maxAttempts || !looksLikeContextOverflow(err)) throw err;
      const next = recovery.rebuild(attempt + 1);
      if (!next || next.length === 0) throw err;
      attempt++;
      messages = next;
      appLogger.warn(
        'chat-client',
        `Context overflow detected — retrying with a smaller prompt (attempt ${attempt}/${maxAttempts})`,
      );
    }
  }
}

async function sendViaActiveProviderOnce(
  messages: ChatCompletionMessage[] | LlmMessage[],
  snapshot: ProviderSettingsSnapshot,
  cb: StreamCallbacks,
  opts?: ChatRequestOpts,
): Promise<{ text: string; thought: string; fallback: boolean; toolCalls?: CollectedToolCall[] }> {
  const resolved = resolveActiveProvider(snapshot);
  messages = await prepareOutgoingMessagesForProvider(messages, resolved, cb.signal);
  const localIsolation = resolved.method === 'Local LLM' && canUseLocalSlotIsolation(snapshot, resolved.endpoint);
  const localSlots = localIsolation ? await probeLocalServerSlots(resolved.endpoint) : 1;
  const useSlotIsolation = localIsolation && localSlots >= 2;
  const backgroundRequest = opts?.background === true;
  const useBackgroundSlot = useSlotIsolation && backgroundRequest;


  if (messages.some(hasImagePart) && visionPolicy(resolved.method, resolved.model) === 'skip') throw new Error('VISION_UNAVAILABLE');
  const providerMaxTokens =
    opts?.maxTokens !== undefined
      ? opts.maxTokens
      : (Number(resolved.extraBody?.max_tokens) || Number(snapshot.maxTokens) || 4096);
  const enabledIds = opts?.disableTools ? [] : safeEnabledToolIds();
  const toolFns = enabledIds.length > 0 ? toOpenAIFunctionsWithExternal(enabledIds) : [];
  const toolDefinitions = toolFns.length > 0
    ? toolFns.map((fn) => ({ type: 'function', function: fn }))
    : undefined;
  const localFormatting: NativeChatTokenOptions | undefined = resolved.method === 'Local LLM'
    ? {
        ...(toolDefinitions ? { tools: toolDefinitions, tool_choice: 'auto' } : {}),
        ...((resolved.extraBody as any)?.chat_template_kwargs
          ? { chat_template_kwargs: { ...(resolved.extraBody as any).chat_template_kwargs } }
          : {}),
      }
    : undefined;
  let promptTokens = opts?.promptTokens ?? (estimatePromptTokens(messages) + 4 * messages.length);
  if (opts?.promptTokens === undefined) {
    promptTokens += conservativeFormattingTokens(localFormatting);
  }
  if (
    resolved.method === 'Local LLM' &&
    isNearContextLimit(promptTokens, snapshot.contextSize) &&
    !messages.some(hasImagePart)
  ) {
    const refined = await countNativeChatTokens(
      messages as Array<{ role: string; content: unknown }>,
      { ...localFormatting, signal: cb.signal },
    );
    if (refined !== null && refined > 0) {
      if ((snapshot.contextSize ?? 0) > 0 && refined > (snapshot.contextSize as number)) {
        throw new Error(`HTTP_400 context overflow: prompt exceeds context window (${refined}/${snapshot.contextSize})`);
      }
      promptTokens = refined;
    }
  }
  const maxTokens = clampGenerationTokens(
    providerMaxTokens,
    promptTokens,
    snapshot.contextSize,
  );

  if (resolved.kind === 'anthropic-sse') {
    const payload = toAnthropicPayload(messages, resolved.model, {
      ...(resolved.extraBody || {}),
      ...(opts?.temperature !== undefined ? { temperature: opts.temperature } : {}),
      ...(opts?.topP !== undefined ? { top_p: opts.topP } : {}),
      max_tokens: maxTokens,
    }, opts?.disableTools ? [] : toAnthropicToolsWithExternal(safeEnabledToolIds()));
    const { text, thought } = await fetchAnthropicSse(resolved.endpoint, resolved.headers, payload, cb, {
      method: resolved.method,
    });
    return { text, thought, fallback: false };
  }
  const payload: Record<string, unknown> = {
    model: resolved.model,
    messages,
    stream: true,
    ...(resolved.extraBody || {}),
    ...(opts?.temperature !== undefined ? { temperature: opts.temperature } : {}),
    ...(opts?.topP !== undefined ? { top_p: opts.topP } : {}),
    [resolved.extraBody?.max_completion_tokens !== undefined ? 'max_completion_tokens' : 'max_tokens']: maxTokens,
    ...(opts?.frequencyPenalty !== undefined ? { frequency_penalty: opts.frequencyPenalty } : {}),
    ...(opts?.presencePenalty !== undefined ? { presence_penalty: opts.presencePenalty } : {}),
    ...(opts?.stop ? { stop: opts.stop } : {}),
    ...(opts?.reasoningEffort && opts.reasoningEffort !== 'none' && resolved.method === 'OpenRouter'
      ? { reasoning: { effort: opts.reasoningEffort } } : {}),
  };

  if (resolved.method === 'Local LLM') {
    (payload as any).n_predict = maxTokens;
    if (useSlotIsolation) {
      (payload as any).id_slot = backgroundRequest ? 1 : 0;
      (payload as any).cache_prompt = backgroundRequest ? opts?.cachePrompt === true : true;
    }
  }
  if (snapshot.sessionIdHack) payload.session_id = snapshot.sessionIdHack;
  if (toolDefinitions) {
    payload.tools = toolDefinitions;
    payload.tool_choice = 'auto';
  }
  if (cb.sessionId && (resolved.method === 'OpenRouter' || resolved.method === 'Local LLM')) {
    resolved.headers = { ...resolved.headers, 'x-session-id': String(cb.sessionId).slice(0, 256) };
    payload.session_id = String(cb.sessionId).slice(0, 256);
  }
  const runRequest = () => fetchOpenAiSse(resolved.endpoint, resolved.headers, requestSampling(payload, resolved.method, snapshot.useEndpointSamplers), cb, {
    method: resolved.method,
  });
  const { text, thought, toolCalls } = useBackgroundSlot
    ? await runBackgroundSlotTask(cb.signal, runRequest)
    : await runRequest();
  return { text, thought, fallback: false, ...(toolCalls?.length ? { toolCalls } : {}) };
}


export interface SummaryCallOpts {
  cachePrompt?: boolean;
  strictMaxTokens?: boolean;
  frequencyPenalty?: number;
  presencePenalty?: number;
  maxTokens?: number;
  temperature?: number;
  topP?: number;

  stop?: string[];








  jsonSchema?: { name: string; schema: Record<string, unknown> };

  jsonObject?: boolean;
}

export type SummaryFailureReason = 'empty' | 'http' | 'network' | 'length' | 'context';

export interface SummaryCallResult {
  ok: boolean;
  text: string;
  reason?: SummaryFailureReason;
  status?: number;
  error?: string;
}


export function resolveAgentMaxTokens(configured: unknown, floor = 1024, fallback = 4096): number {
  const n = typeof configured === 'number' ? configured : Number(configured);
  if (Number.isFinite(n) && (n as number) > 0) return Math.max(Math.floor(n as number), floor);
  return Math.max(fallback, floor);
}









async function sendSummaryDetailedInner(
  messages: ChatCompletionMessage[] | LlmMessage[],
  snapshot: ProviderSettingsSnapshot,
  signal?: AbortSignal,
  opts?: SummaryCallOpts,
): Promise<SummaryCallResult> {
  let finishRequest: (() => void) | undefined;
  try {
    const resolved = resolveActiveProvider(snapshot);
    const summarySlotCount = resolved.method === 'Local LLM' && canUseLocalSlotIsolation(snapshot, resolved.endpoint)
      ? await probeLocalServerSlots(resolved.endpoint)
      : 1;
    const useSummarySlot = resolved.method === 'Local LLM' && summarySlotCount >= 2;
    finishRequest = genSpeedStore.beginRequest(resolved.method);


    const defaultTimeout = resolved.method === 'Local LLM' ? 600_000 : 120_000;
    const base = (resolved.extraBody || {}) as Record<string, unknown>;
    const desiredMaxTokens =
      opts?.maxTokens ??
      (typeof base.max_tokens === 'number' ? base.max_tokens : undefined) ??
      snapshot.maxTokens ??
      4096;


    let summaryPromptTokens = estimatePromptTokens(messages);
    const summaryFormatting: NativeChatTokenOptions | undefined = resolved.method === 'Local LLM'
      ? { chat_template_kwargs: { enable_thinking: false } }
      : undefined;
    if (
      resolved.method === 'Local LLM' &&
      isNearContextLimit(summaryPromptTokens, snapshot.contextSize) &&
      !messages.some(hasImagePart)
    ) {
      const refined = await countNativeChatTokens(
        messages as Array<{ role: string; content: unknown }>,
        { ...summaryFormatting, signal },
      );
      if (refined !== null && refined > 0) {
        if ((snapshot.contextSize ?? 0) > 0 && refined > (snapshot.contextSize as number)) {
          return {
            ok: false,
            text: '',
            reason: 'context',
            error: `prompt exceeds context window (${refined}/${snapshot.contextSize})`,
          };
        }
        summaryPromptTokens = refined;
      }
    }
    const maxTokens = clampGenerationTokens(
      desiredMaxTokens,
      summaryPromptTokens,
      snapshot.contextSize,
    );
    const temperature = opts?.temperature ?? 0.5;
    const topP = opts?.topP ?? (typeof base.top_p === 'number' ? base.top_p : 0.9);
    const stop: string[] | undefined = opts?.stop ?? (Array.isArray(base.stop) ? (base.stop as string[]) : undefined);
    const frequencyPenalty = opts?.frequencyPenalty ??
      (typeof base.frequency_penalty === 'number' ? base.frequency_penalty : undefined);
    const presencePenalty = opts?.presencePenalty ??
      (typeof base.presence_penalty === 'number' ? base.presence_penalty : undefined);

    if (resolved.kind === 'anthropic-sse') {
      const payload = toAnthropicPayload(messages, resolved.model, {
        temperature,
        max_tokens: maxTokens,
        ...(topP !== undefined ? { top_p: topP } : {}),
        ...(stop?.length ? { stop_sequences: stop } : {}),
      });


      let formatSent = false;
      if (opts?.jsonSchema) {
        Object.assign(payload, buildAnthropicBrainOutputConfig(opts.jsonSchema.schema));
        formatSent = true;
      }
      const postAnthropic = (body: Record<string, unknown>): Promise<Response> =>
        providerFetch(resolved.endpoint.replace(/\/messages$/, '/messages'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...resolved.headers, Accept: 'application/json' },
          body: JSON.stringify({ ...body, stream: false }),
          signal: signal ?? AbortSignal.timeout(defaultTimeout),
        });
      let anthropicResponse = await postAnthropic(payload);
      if (!anthropicResponse.ok) {
        let anthropicBody = await anthropicResponse.text().catch(() => '');
        if (formatSent && looksLikeFormatRejection(anthropicBody)) {
          appLogger.warn(
            'chat-client',
            `sendSummary: ${resolved.method} rejected output_config — retrying once without it.`,
          );
          delete (payload as any).output_config;
          formatSent = false;
          anthropicResponse = await postAnthropic(payload);
          if (!anthropicResponse.ok) anthropicBody = await anthropicResponse.text().catch(() => '');
          else anthropicBody = '';
        }
        if (!anthropicResponse.ok) {
          const reason: SummaryFailureReason = looksLikeContextOverflow(anthropicBody || `HTTP ${anthropicResponse.status}`)
            ? 'context'
            : 'http';
          return {
            ok: false,
            text: '',
            reason,
            status: anthropicResponse.status,
            error: anthropicBody.slice(0, 300) || `HTTP ${anthropicResponse.status}`,
          };
        }
      }
      const response = anthropicResponse;
      const data: any = await response.json();
      if (data?.stop_reason === 'max_tokens') {
        appLogger.warn('chat-client', `sendSummary truncated (Anthropic max_tokens=${maxTokens}). Bump maxTokens.`);
        const blocks = data?.content || [];
        return {
          ok: false,
          text: blocks.map((b: any) => b?.text || '').join('\n').trim(),
          reason: 'length',
          error: 'max_tokens reached',
        };
      }
      const blocks = data?.content || [];
      const text = blocks.map((b: any) => b?.text || '').join('\n').trim();
      return text ? { ok: true, text } : { ok: false, text: '', reason: 'empty', error: 'empty response' };
    }
    const payload: Record<string, unknown> = {
      model: resolved.model,
      messages,
      stream: false,
      temperature,
      max_tokens: maxTokens,
    };
    if (topP !== undefined) payload.top_p = topP;
    if (frequencyPenalty !== undefined) payload.frequency_penalty = frequencyPenalty;
    if (presencePenalty !== undefined) payload.presence_penalty = presencePenalty;
    if (stop?.length) payload.stop = stop;
    if (resolved.method === 'OpenRouter') payload.reasoning = { enabled: false };
    if (resolved.method === 'Qwen') (payload as any).enable_thinking = QWEN_ALWAYS_THINKING_RE.test(resolved.model);
    if (resolved.method === 'Z.AI') (payload as any).thinking = { type: 'disabled' };
    if (resolved.method === 'Player2') {
      (payload as any).reasoning_effort = 'none';
      (payload as any).reasoning = { enabled: false };
    }
    if (resolved.method === 'Local LLM') {
      if (frequencyPenalty === undefined) (payload as any).frequency_penalty = 0.8;
      if (presencePenalty === undefined) (payload as any).presence_penalty = 0.3;
      (payload as any).chat_template_kwargs = { enable_thinking: false };
      (payload as any).n_predict = maxTokens;
      if (useSummarySlot) {
        (payload as any).id_slot = 1;
        (payload as any).cache_prompt = opts?.cachePrompt === true;
      }
    }




    let formatSent = false;
    if (opts?.jsonSchema || opts?.jsonObject) {


      const mapped = getBrainResponseFormat(resolved.method);
      payload.response_format = opts.jsonSchema && mapped?.type === 'json_schema'
        ? { type: 'json_schema', json_schema: opts.jsonSchema }
        : { type: 'json_object' };
      formatSent = true;
    }
    const postOnce = async (mt: number): Promise<Response> =>
      providerFetch(resolved.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...resolved.headers },
        body: JSON.stringify(requestSampling({ ...payload, max_tokens: mt }, resolved.method, snapshot.useEndpointSamplers)),
        signal: signal ?? AbortSignal.timeout(defaultTimeout),
      });
    const failNotOk = async (resp: Response, body: string): Promise<SummaryCallResult> => {
      const reason: SummaryFailureReason = looksLikeContextOverflow(body || `HTTP ${resp.status}`)
        ? 'context'
        : 'http';
      return {
        ok: false,
        text: '',
        reason,
        status: resp.status,
        error: body.slice(0, 300) || `HTTP ${resp.status}`,
      };
    };
    let response = await postOnce(maxTokens);
    if (!response.ok) {
      let body = await response.text().catch(() => '');
      if (formatSent && looksLikeFormatRejection(body)) {
        appLogger.warn(
          'chat-client',
          `sendSummary: ${resolved.method} ${resolved.model} rejected response_format — retrying once without it.`,
        );
        delete (payload as any).response_format;
        formatSent = false;
        response = await postOnce(maxTokens);
        if (!response.ok) body = await response.text().catch(() => '');
        else body = '';
      }
      if (!response.ok) return failNotOk(response, body);
    }
    let data: any = await response.json();
    const readAnswer = (): { finish: unknown; text: string; used: number } => {
      const finish = data?.choices?.[0]?.finish_reason;




      const oneShot = parseOneShotChatCompletion(data);
      return {
        finish,
        text: oneShot?.text || '',
        used: Number(data?.usage?.completion_tokens ?? NaN),
      };
    };
    let answer = readAnswer();
    if (!opts?.strictMaxTokens && !answer.text && answer.finish !== 'length' && Number.isFinite(answer.used) &&
        answer.used >= Math.max(1, Math.floor(maxTokens * 0.9))) {




      const retryMax = clampGenerationTokens(
        Math.min(maxTokens * 2, 8192),
        estimatePromptTokens(messages),
        snapshot.contextSize,
      );
      if (retryMax > maxTokens) {
        appLogger.warn(
          'chat-client',
          `sendSummary invisible burn (${resolved.method}): spent ${answer.used}/${maxTokens} tokens with no text — retrying once with max_tokens=${retryMax}.`,
        );
        response = await postOnce(retryMax);
        if (!response.ok) return failNotOk(response, await response.text().catch(() => ''));
        data = await response.json();
        answer = readAnswer();
      }
    }
    const finish = answer.finish;
    const text = answer.text;
    if (finish === 'length' || finish === 'max_tokens') {
      appLogger.warn(
        'chat-client',
        `sendSummary truncated (finish_reason=length, max_tokens=${maxTokens}). ` +
          'Check generation limits and context size.',
      );
      return { ok: false, text, reason: 'length', error: 'max_tokens reached' };
    }
    if (!text) {
      const usedNote = Number.isFinite(answer.used) ? ` (spent ${answer.used}/${maxTokens} tokens, likely hidden reasoning — raise maxTokens or use a non-reasoning model)` : '';
      appLogger.warn(
        'chat-client',
        `sendSummary empty body (${resolved.method}): finish=${String(finish ?? 'n/a')}, ` +
          `topKeys=${Object.keys(data || {}).join(',') || 'n/a'}, ` +
          `preview=${JSON.stringify(data).slice(0, 300)}`,
      );
      return { ok: false, text: '', reason: 'empty', error: `empty response${usedNote}` };
    }
    return { ok: true, text };
  } catch (err) {
    const message = String((err as any)?.message || err || 'request failed');
    const reason: SummaryFailureReason = looksLikeContextOverflow(message) ? 'context' : 'network';
    return { ok: false, text: '', reason, error: message.slice(0, 300) };
  } finally {
    finishRequest?.();
  }
}

export async function sendSummaryDetailed(
  messages: ChatCompletionMessage[] | LlmMessage[],
  snapshot: ProviderSettingsSnapshot,
  signal?: AbortSignal,
  opts?: SummaryCallOpts,
): Promise<SummaryCallResult> {
  let useBackgroundSlot = false;
  try {
    const resolved = resolveActiveProvider(snapshot);
    if (resolved.method === 'Local LLM' && canUseLocalSlotIsolation(snapshot, resolved.endpoint)) {
      useBackgroundSlot = (await probeLocalServerSlots(resolved.endpoint)) >= 2;
    }
  } catch {}
  if (useBackgroundSlot) {
    try {
      return await runBackgroundSlotTask(signal, () => sendSummaryDetailedInner(messages, snapshot, signal, opts));
    } catch (err) {
      const message = String((err as any)?.message || err || 'request failed');
      return {
        ok: false,
        text: '',
        reason: looksLikeContextOverflow(message) ? 'context' : 'network',
        error: message.slice(0, 300),
      };
    }
  }
  return sendSummaryDetailedInner(messages, snapshot, signal, opts);
}


export async function sendSummary(
  messages: ChatCompletionMessage[] | LlmMessage[],
  snapshot: ProviderSettingsSnapshot,
  signal?: AbortSignal,
  opts?: SummaryCallOpts,
): Promise<string> {
  const result = await sendSummaryDetailed(messages, snapshot, signal, opts);
  return result.text;
}


export const MAX_TOOL_LOOP_ITERATIONS = 5;








export const TOOL_LOOP_PAUSE_AFTER_CALLS = 8;

export interface ToolExecutionRecord {
  id: string;
  name: string;
  args: unknown;
  result: unknown;
}

export interface ToolLoopEvents {
  onRequest?: (view: RequestView) => void;
  onFinish?: (reason: string) => void;
  onText?: (delta: string, full: string) => void;
  onThought?: (delta: string, full: string) => void;
  onToolCall?: (call: { id: string; name: string; args: unknown }) => void;
  onToolResult?: (record: ToolExecutionRecord) => void;
  signal?: AbortSignal;
  sessionId?: string;
}

export interface ToolLoopOptions {
  overflowRecovery?: OverflowRecovery;

  maxIterations?: number;

  enabledTools?: string[];
  allowToolImages?: () => boolean;

  execute?: (id: string, args: Record<string, unknown>, opts?: { approved?: boolean }) => Promise<unknown>;

  approve?: (call: { id: string; name: string; args: unknown }) => Promise<boolean>;






  onLongLoop?: (info: { billedCalls: number; toolCalls: number }) => Promise<boolean>;

  fetchFn?: (input: string, init?: RequestInit) => Promise<Response>;

  onText?: (delta: string, full: string) => void;
  onThought?: (delta: string, full: string) => void;
}

export interface ToolLoopResult {
  text: string;
  thought: string;
  fallback: boolean;
  toolResults: ToolExecutionRecord[];
  iterations: number;
  toolCalls?: CollectedToolCall[];
}


export function estimateToolSchemaTokens(anthropic: boolean, ids = safeEnabledToolIds()) {
  const definitions = anthropic ? toAnthropicToolsWithExternal(ids) : toOpenAIFunctionsWithExternal(ids);
  return definitions.length ? estimateTokenCount(JSON.stringify(definitions)) : 0;
}

export function shouldUseToolLoop(snapshot: ProviderSettingsSnapshot): boolean {
  try {
    const kind = resolveActiveProvider(snapshot).kind;
    if (kind !== 'openai-sse' && kind !== 'anthropic-sse') return false;
    return safeEnabledToolIds().length > 0 || hasEnabledExternalTools();
  } catch {
    return false;
  }
}

function toolResultText(result: unknown): string {
  if (typeof result === 'string') return result;
  try {
    return JSON.stringify(result);
  } catch {
    return String(result);
  }
}


function deniedResult(name: string, callId: string) {
  return {
    ok: false,
    tool: name,
    error: 'USER_DENIED',
    detail: `The user declined to run "${name}" (call ${callId}). Do not retry it; answer without it or explain what you would have done.`,
  };
}

export async function runToolLoop(
  messages: ChatCompletionMessage[] | LlmMessage[],
  snapshot: ProviderSettingsSnapshot,
  onEvent?: ToolLoopEvents,
  opts?: ToolLoopOptions,
): Promise<ToolLoopResult> {
  const resolved = resolveActiveProvider(snapshot);
  const localIsolation = resolved.method === 'Local LLM' && canUseLocalSlotIsolation(snapshot, resolved.endpoint);
  const localSlots = localIsolation ? await probeLocalServerSlots(resolved.endpoint) : 1;
  const useMainSlot = localIsolation && localSlots >= 2;
  const runTool = opts?.execute
    ?? ((id: string, args: Record<string, unknown>, o?: { approved?: boolean }) => executeTool(id, args, o));
  const toolIds = opts?.enabledTools ?? safeEnabledToolIds();  const maxIter = Math.min(Math.max(opts?.maxIterations ?? MAX_TOOL_LOOP_ITERATIONS, 1), 10);
  const signal = onEvent?.signal;
  const localToolFns = toolIds.length > 0 ? toOpenAIFunctionsWithExternal(toolIds) : [];
  const localToolDefinitions = localToolFns.length > 0
    ? localToolFns.map((fn) => ({ type: 'function', function: fn }))
    : undefined;
  const localFormatting: NativeChatTokenOptions | undefined = resolved.method === 'Local LLM'
    ? {
        ...(localToolDefinitions ? { tools: localToolDefinitions, tool_choice: 'auto' } : {}),
        ...((resolved.extraBody as any)?.chat_template_kwargs
          ? { chat_template_kwargs: { ...(resolved.extraBody as any).chat_template_kwargs } }
          : {}),
      }
    : undefined;
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...resolved.headers };
  const emitText = opts?.onText ?? onEvent?.onText;
  const emitThought = opts?.onThought ?? onEvent?.onThought;

  const working: ChatCompletionMessage[] = [...(messages as ChatCompletionMessage[])];
  let originalLength = working.length;
  const schemaTokens = estimateToolSchemaTokens(resolved.kind === 'anthropic-sse', toolIds);
  const toolResults: ToolExecutionRecord[] = [];
  let focusedWindow:string|undefined;
  const allCalls: CollectedToolCall[] = [];
  let finalText = '';
  let finalThought = '';
  let iterations = 0;
  let roundText = '';
  let roundEmitted = false;
  const pendingImages: string[] = [];
  let billedCalls = 0;
  let longLoopStopped = false;

  for (let iter = 1; iter <= maxIter; iter++) {
    if (signal?.aborted) throw new Error('ABORTED');
    iterations = iter;
    roundEmitted = false;

    const roundCb: StreamCallbacks = {
      onRequest: onEvent?.onRequest, onFinish: onEvent?.onFinish,
      sessionId: onEvent?.sessionId,
      signal,
      onText: (delta: string, full: string) => {
        roundText = full;
        roundEmitted = true;
        emitText?.(delta, full);
      },
      onThought: (delta: string, full: string) => {
        finalThought = full;
        emitThought?.(delta, full);
      },
    };

    let calls: CollectedToolCall[] = [];
    let roundOut = '';

    for (let attempt = 0; attempt < 4; attempt++) {
      const roundMessages = [...working];
      if (pendingImages.length) {
        if (opts?.allowToolImages?.() === false) throw new Error('VISION_PERMISSION_REVOKED');
        roundMessages.push({
          role: 'user',
          content: [
            { type: 'text', text: "Screenshot of the user's screen, captured a moment ago:" },
            ...pendingImages.map(url => ({ type: 'image_url' as const, image_url: { url } })),
          ],
        });
      }
      if (roundMessages.some(hasImagePart) && visionPolicy(resolved.method, resolved.model) === 'skip') {
        throw new Error('VISION_UNAVAILABLE');
      }

      let roundPromptTokens = estimatePromptTokens(roundMessages) + schemaTokens + 4 * roundMessages.length;
      let refinedOverflowMessage: string | null = null;
      if (
        resolved.method === 'Local LLM' &&
        isNearContextLimit(roundPromptTokens, snapshot.contextSize) &&
        !roundMessages.some(hasImagePart)
      ) {
        const refined = await countNativeChatTokens(
          roundMessages as Array<{ role: string; content: unknown }>,
          { ...localFormatting, signal },
        );
        if (refined !== null && refined > 0) {
          if ((snapshot.contextSize ?? 0) > 0 && refined > (snapshot.contextSize as number)) {
            refinedOverflowMessage = `HTTP_400 context overflow: prompt exceeds context window (${refined}/${snapshot.contextSize})`;
          } else {
            roundPromptTokens = refined;
          }
        }
      }
      const roundMaxTokens = clampGenerationTokens(
        Number(resolved.extraBody?.max_tokens) || Number(snapshot.maxTokens) || 4096,
        roundPromptTokens,
        snapshot.contextSize,
      );

      billedCalls++;



      if (
        opts?.onLongLoop &&
        billedCalls > TOOL_LOOP_PAUSE_AFTER_CALLS &&
        (billedCalls - 1) % TOOL_LOOP_PAUSE_AFTER_CALLS === 0
      ) {
        let goOn = false;
        try {
          goOn = await opts.onLongLoop({ billedCalls: billedCalls - 1, toolCalls: allCalls.length });
        } catch {
          goOn = false;
        }
        if (signal?.aborted) throw new Error('ABORTED');
        if (!goOn) {
          longLoopStopped = true;
          break;
        }
      }

      try {
        if (refinedOverflowMessage) throw new Error(refinedOverflowMessage);
        if (resolved.kind === 'anthropic-sse') {
          const payload = toAnthropicPayload(
            roundMessages as ChatCompletionMessage[],
            resolved.model,
            { ...(resolved.extraBody || {}), max_tokens: roundMaxTokens },
            toAnthropicToolsWithExternal(toolIds),
          );
          (payload as any).stream = true;
          const r = await fetchAnthropicSse(resolved.endpoint, headers, payload, roundCb);
          roundOut = r.text;
          finalThought = r.thought || finalThought;
          calls = r.toolCalls ?? [];
        } else {
          const payload: Record<string, unknown> = {
            model: resolved.model,
            messages: roundMessages,
            stream: true,
            ...(resolved.extraBody || {}),
            [resolved.extraBody?.max_completion_tokens !== undefined ? 'max_completion_tokens' : 'max_tokens']: roundMaxTokens,
          };
          if (resolved.method === 'Local LLM') {
            (payload as any).n_predict = roundMaxTokens;
            if (useMainSlot) {
              (payload as any).id_slot = 0;
              (payload as any).cache_prompt = true;
            }
          }
          {
            const fns = toOpenAIFunctionsWithExternal(toolIds);
            if (fns.length > 0) {
              payload.tools = fns.map((fn) => ({ type: 'function', function: fn }));
              payload.tool_choice = 'auto';
            }
          }
          const r = await fetchOpenAiSse(resolved.endpoint, headers, requestSampling(payload, resolved.method, snapshot.useEndpointSamplers), roundCb, { method: resolved.method });
          roundOut = r.text;
          finalThought = r.thought || finalThought;
          calls = r.toolCalls ?? [];
        }
        break;
      } catch (err) {
        if (looksLikeContextOverflow(err) && opts?.overflowRecovery && attempt < 3) {
          const smaller = opts.overflowRecovery.rebuild(attempt + 1);
          if (!smaller?.length) throw err;
          working.splice(0, originalLength, ...smaller as ChatCompletionMessage[]);
          originalLength = smaller.length;
          continue;
        }
        if (looksLikeContextOverflow(err) && attempt < 3 && working.length > 2) {


          const dropCount = Math.max(1, Math.ceil(working.length * 0.25));
          appLogger.warn(
            'chat-client',
            `Context overflow detected (${String(err)}). Pruning ${dropCount} oldest history turn(s) to continue chat infinitely (attempt ${attempt + 1})...`
          );
          const removeIdx = working.findIndex((m, idx) => idx > 0 && m.role !== 'system');
          if (removeIdx !== -1 && removeIdx < working.length - 1) {
            working.splice(removeIdx, Math.min(dropCount, working.length - removeIdx - 1));
            if (removeIdx < working.length - 1 && working[removeIdx].role === 'assistant') {
              working.splice(removeIdx, 1);
            }
            continue;
          }
        }
        throw err;
      }
    }

    pendingImages.length = 0;
    if (longLoopStopped) break;

    if (calls.length === 0) {
      finalText = roundOut || roundText;
      if (finalText && !roundEmitted) emitText?.(finalText, finalText);
      break;
    }

    working.push({
      role: 'assistant',
      content: roundOut,
      tool_calls: calls.map((c) => ({
        id: c.id,
        type: 'function',
        function: { name: c.name, arguments: c.args_json },
      })),
    });

    for (const c of calls) {
      allCalls.push(c);
      onEvent?.onToolCall?.({ id: c.id, name: c.name, args: c.args });

      if (!isToolAdvertised(c.name, toolIds)) {
        const refused = {
          ok: false,
          tool: c.name,
          error: 'TOOL_NOT_ADVERTISED',
          detail: `Tool "${c.name}" is not enabled. Do not retry it; answer without it or explain what you would have done.`,
        };
        const rec: ToolExecutionRecord = { id: c.id, name: c.name, args: c.args, result: refused };
        toolResults.push(rec);
        onEvent?.onToolResult?.(rec);
        working.push({ role: 'tool', content: toolResultText(refused), tool_call_id: c.id });
        continue;
      }

      let approved: boolean | undefined;
      if (toolNeedsApproval(c.name, (c.args ?? {}) as Record<string, unknown>)) {
        approved = opts?.approve ? await opts.approve({ id: c.id, name: c.name, args: c.args }) : false;
        if (signal?.aborted) throw new Error('ABORTED');
      }

      const callArgs={...(c.args as Record<string,unknown>)};
      if(c.name==='gui_action' && focusedWindow)callArgs.expectedWindow=focusedWindow;
      const result = approved === false
        ? deniedResult(c.name, c.id)
        : await runTool(c.name, callArgs, approved ? { approved: true } : undefined);
      if(c.name==='app_control' && String(callArgs.action).trim().toLowerCase()==='focus'){
        focusedWindow=(result as any)?.error?'FAILED':(result as any)?.result?.window_id;
      }
      const rec: ToolExecutionRecord = { id: c.id, name: c.name, args: c.args, result };
      toolResults.push(rec);
      onEvent?.onToolResult?.(rec);
      const shot = imageResultDataUrl(result);
      if (shot) {
        if (opts?.allowToolImages?.() === false) throw new Error('VISION_PERMISSION_REVOKED');
        pendingImages.push(shot);
        working.push({ role: 'tool', content: toolResultText(stripImageDataUrl(result)), tool_call_id: c.id });
        continue;
      }
      working.push({ role: 'tool', content: toolResultText(result), tool_call_id: c.id });
    }
  }

  if (!finalText) {
    const pending = working.filter((m) => m.role === 'tool').length;
    finalText = pending
      ? longLoopStopped
        ? `[Tool loop paused by the user after ${billedCalls} billed requests without a final answer. The last tool results are in context — summarise them honestly instead of guessing.]`
        : `[Tool loop stopped after ${maxIter} rounds without a final answer. The last tool results are in context — summarise them honestly instead of guessing.]`
      : '';
    if (finalText) emitText?.(finalText, finalText);
  }

  return {
    text: finalText,
    thought: finalThought,
    fallback: false,
    toolResults,
    iterations,
    ...(allCalls.length ? { toolCalls: allCalls } : {}),
  };
}


function toolNeedsApproval(id: string, args?: Record<string, unknown>): boolean {
  try {
    return callNeedsApproval(id, args);
  } catch {
    return true;
  }
}


export async function chatSendWithTools(
  messages: ChatCompletionMessage[] | LlmMessage[],
  snapshot: ProviderSettingsSnapshot,
  cb: StreamCallbacks,
  opts?: ChatRequestOpts,
): Promise<{ text: string; thought: string; fallback: boolean; toolCalls?: CollectedToolCall[]; toolResults?: ToolExecutionRecord[] }> {
  if (opts?.disableTools || !shouldUseToolLoop(snapshot)) {
    return sendViaActiveProvider(messages, snapshot, cb, opts);
  }
  const loop = await runToolLoop(
    messages,
    snapshot,
    {
      onRequest: cb.onRequest, onFinish: cb.onFinish,
      onText: cb.onText,
      onThought: cb.onThought,
      signal: cb.signal,
      sessionId: cb.sessionId,
      onToolCall: opts?.onToolCall,
      onToolResult: opts?.onToolResult,
    },
    {
      overflowRecovery: opts?.overflowRecovery,
      enabledTools: opts?.enabledTools,
      allowToolImages: opts?.allowToolImages,
      approve: opts?.approveTool as ToolLoopOptions['approve'],
      onLongLoop: opts?.onLongToolLoop,
    },
  );
  return {
    text: loop.text,
    thought: loop.thought,
    fallback: false,
    ...(loop.toolCalls ? { toolCalls: loop.toolCalls } : {}),
    toolResults: loop.toolResults,
  };
}
