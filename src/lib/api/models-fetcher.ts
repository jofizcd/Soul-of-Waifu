import { tryTauriFetch } from './transport';
export interface ModelOption {
  id: string;
  name: string;
  description?: string;
  context_length?: number;
}
export const CURATED_PROVIDER_MODELS: Record<string, ModelOption[]> = {
  'Open AI': [
    { id: 'gpt-6-astra', name: 'GPT-6 Astra', description: 'Флагман для сложного reasoning, креатива и длинных историй в RP' },
    { id: 'gpt-6.1-sol', name: 'GPT-6.1 Sol', description: 'Сбалансированный вариант для качественных ролевых историй' },
    { id: 'gpt-6-luna', name: 'GPT-6 Luna', description: 'Дешёвая версия для массовых RP-чатов' },
  ],
  'Anthropic': [
    { id: 'claude-fable-5-1', name: 'Claude Fable 5.1', description: 'Лучший для требовательного storytelling и long-horizon историй' },
    { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', description: 'Топ для очень длинных и сложных RP' },
    { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', description: 'Самый популярный баланс скорости и интеллекта для RP' },
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', description: 'Дешёвый и быстрый для лёгких ролевых чатов' },
  ],
  'Google Gemini': [
    { id: 'gemini-4-argon', name: 'Gemini 4 Argon', description: 'Флагманский reasoning-модель (1M контекст)' },
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', description: 'Умный Flash для динамичных ролевых историй' },
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', description: 'Лёгкая версия для простых ролевых сценариев' },
  ],
  'Mistral AI': [
    { id: 'mistral-large-4', name: 'Mistral Large 4', description: 'Самый мощный для креатива и длинных сюжетов' },
    { id: 'mistral-medium-latest', name: 'Mistral Medium Latest', description: 'Отличный баланс качества и скорости' },
    { id: 'mistral-small-latest', name: 'Mistral Small Latest', description: 'Быстрый и дешёвый для лёгкого RP' },
    { id: 'ministral-14b-latest', name: 'Ministral 14B Latest', description: 'Компактная модель для быстрых локальных сцен' },
  ],
  'DeepSeek': [
    { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', description: 'Флагман для комплексных ролевых сюжетов' },
    { id: 'deepseek-flash', name: 'DeepSeek V4.1 Flash', description: 'Быстрый универсальный вариант для повседневного RP' },
  ],
  'Grok': [
    { id: 'grok-4.7', name: 'Grok 4.7', description: 'Мощная флагманская модель для глубоких и креативных RP' },
    { id: 'grok-4.3', name: 'Grok 4.3', description: 'Быстрая версия для динамичных диалогов' },
  ],
  'Qwen': [
    { id: 'qwen3.8-max', name: 'Qwen 3.8 Max', description: 'Флагманская мощь для глубокого отыгрыша и длинных историй' },
    { id: 'qwen3.8-flash', name: 'Qwen 3.8 Flash', description: 'Оптимальный баланс интеллекта и скорости для ролевых сессий' },
  ],
  'Z.AI': [
    { id: 'glm-5.3', name: 'GLM-5.3', description: 'Мощная универсальная модель для творческого storytelling' },
    { id: 'glm-5.3-flash', name: 'GLM-5.3 Flash', description: 'Быстрая модель для динамичного RP' },
  ],
  'OpenRouter': [
    { id: 'anthropic/claude-fable-5-1', name: 'Claude Fable 5.1' },
    { id: 'anthropic/claude-opus-5-5', name: 'Claude Opus 5.5' },
    { id: 'anthropic/claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
    { id: 'anthropic/claude-haiku-5-5', name: 'Claude Haiku 5.5' },
    { id: 'openai/gpt-6-astra', name: 'OpenAI GPT-6 Astra' },
    { id: 'openai/gpt-6.1-sol', name: 'OpenAI GPT-6.1 Sol' },
    { id: 'openai/gpt-6-luna', name: 'OpenAI GPT-6 Luna' },
    { id: 'google/gemini-4-argon', name: 'Google Gemini 4 Argon' },
    { id: 'google/gemini-3.8-flash', name: 'Google Gemini 3.8 Flash' },
    { id: 'google/gemini-3.5-flash-lite', name: 'Google Gemini 3.5 Flash-Lite' },
    { id: 'deepseek/deepseek-v4-pro', name: 'DeepSeek V4 Pro' },
    { id: 'deepseek/deepseek-flash', name: 'DeepSeek V4.1 Flash' },
    { id: 'x-ai/grok-4.7', name: 'xAI Grok 4.7' },
    { id: 'x-ai/grok-4.3', name: 'xAI Grok 4.3' },
    { id: 'qwen/qwen3.8-max', name: 'Qwen 3.8 Max' },
    { id: 'qwen/qwen3.8-flash', name: 'Qwen 3.8 Flash' },
    { id: 'z-ai/glm-5.3', name: 'Z.ai GLM-5.3' },
    { id: 'mistralai/mistral-large-4', name: 'Mistral Large 4' },
  ],
};
const STORAGE_KEY_API_MODELS_CACHE = 'sow_api_models_cache';
async function transportFetch(input: string, init?: RequestInit): Promise<Response> {
  const viaPlugin = await tryTauriFetch(input, init);
  if (viaPlugin) return viaPlugin;
  return fetch(input, init);
}
function describeFetchError(err: unknown, provider: string, url: string): Error {
  if (err instanceof Error && /^HTTP \d+/.test(err.message)) return err;
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const host = (() => {
    try {
      return new URL(url).host;
    } catch {
      return url;
    }
  })();
  if (err instanceof Error && (err.name === 'AbortError' || /aborted|timeout/i.test(raw))) {
    return new Error(`Request to ${host} timed out after 6s (provider: ${provider}).`);
  }
  return new Error(`Network/CORS failure reaching ${host} (provider: ${provider}): ${raw || 'unknown error'}.`);
}

export function getCachedModels(provider: string): ModelOption[] {
  if (typeof localStorage === 'undefined') {
    return CURATED_PROVIDER_MODELS[provider] || [];
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_API_MODELS_CACHE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed[provider]) && parsed[provider].length > 0) {
        return parsed[provider];
      }
    }
  } catch {}
  return CURATED_PROVIDER_MODELS[provider] || [];
}

export function saveCachedModels(provider: string, models: ModelOption[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_API_MODELS_CACHE);
    const parsed = raw ? JSON.parse(raw) : {};
    parsed[provider] = models;
    localStorage.setItem(STORAGE_KEY_API_MODELS_CACHE, JSON.stringify(parsed));
  } catch {}
}


export async function fetchProviderModels(
  provider: string,
  apiKey: string,
  baseUrl?: string,
): Promise<ModelOption[]> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    let url = '';
    const headers: Record<string, string> = {
      'Accept': 'application/json',
    };

    const trimmedKey = (apiKey || '').trim();
    const cleanBase = (baseUrl || '').trim().replace(/\/+$/, '');

    switch (provider) {
      case 'Open AI': {
        url = cleanBase ? `${cleanBase}/models` : 'https://api.openai.com/v1/models';
        if (trimmedKey) headers['Authorization'] = `Bearer ${trimmedKey}`;
        break;
      }
      case 'OpenRouter': {
        url = cleanBase ? `${cleanBase}/models` : 'https://openrouter.ai/api/v1/models';
        if (trimmedKey) headers['Authorization'] = `Bearer ${trimmedKey}`;
        headers['HTTP-Referer'] = 'https://github.com/jofizcd/Soul-of-Waifu';
        break;
      }
      case 'Mistral AI': {
        url = cleanBase ? `${cleanBase}/models` : 'https://api.mistral.ai/v1/models';
        if (trimmedKey) headers['Authorization'] = `Bearer ${trimmedKey}`;
        break;
      }
      case 'Anthropic': {
        url = cleanBase ? `${cleanBase}/models?limit=1000` : 'https://api.anthropic.com/v1/models?limit=1000';
        if (trimmedKey) {
          headers['x-api-key'] = trimmedKey;
          headers['anthropic-version'] = '2023-06-01';
          headers['anthropic-dangerous-direct-browser-access'] = 'true';
        }
        break;
      }
      case 'Google Gemini': {
        if (!trimmedKey) throw new Error('API Key is required to fetch Gemini models.');
        url = `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000&key=${encodeURIComponent(trimmedKey)}`;
        break;
      }
      case 'DeepSeek': {
        url = cleanBase ? `${cleanBase}/models` : 'https://api.deepseek.com/models';
        if (trimmedKey) headers['Authorization'] = `Bearer ${trimmedKey}`;
        break;
      }
      case 'Grok': {
        url = cleanBase ? `${cleanBase}/models` : 'https://api.x.ai/v1/models';
        if (trimmedKey) headers['Authorization'] = `Bearer ${trimmedKey}`;
        break;
      }
      case 'Qwen': {
        url = cleanBase ? `${cleanBase}/models` : 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/models';
        if (trimmedKey) headers['Authorization'] = `Bearer ${trimmedKey}`;
        break;
      }
      case 'Z.AI': {
        url = cleanBase ? `${cleanBase}/models` : 'https://api.z.ai/api/paas/v4/models';
        if (trimmedKey) headers['Authorization'] = `Bearer ${trimmedKey}`;
        break;
      }
      default:
        return CURATED_PROVIDER_MODELS[provider] || [];
    }

    const resp = await transportFetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
    }).catch((err: unknown) => {
      throw describeFetchError(err, provider, url);
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      const hint =
        resp.status === 401 || resp.status === 403
          ? ' Check the API key (missing, invalid or revoked).'
          : resp.status === 404
            ? ' The provider has no list-models route at this URL.'
            : '';
      throw new Error(`HTTP ${resp.status} from ${provider}: ${(errText.slice(0, 150) || resp.statusText).trim()}.${hint}`);
    }

    const data = await resp.json();
    let models: ModelOption[] = [];

    if (provider === 'Anthropic') {
      const list = Array.isArray(data?.data) ? data.data : [];
      models = list
        .map((m: any) => {
          const id = String(m.id || '');
          const name = String(m.display_name || m.name || id);
          return { id, name: name === id ? id : `${name} (${id})` };
        })
        .filter((m: ModelOption) => m.id.length > 0);
    } else if (provider === 'Google Gemini') {
      const list = Array.isArray(data?.models) ? data.models : [];
      const NON_CHAT = /tts|live|transcribe|image|embedding|veo|lyria|aqa|robotics/i;
      models = list
        .map((m: any) => {
          const rawId = String(m.name || '');
          const id = rawId.replace(/^models\//, '');
          const name = m.displayName || id;
          const actions: string[] = Array.isArray(m.supportedActions) ? m.supportedActions : [];
          return { id, name, chat: actions.length === 0 || actions.includes('generateContent') };
        })
        .filter((m: any) => m.id.includes('gemini') && m.chat && !NON_CHAT.test(m.id))
        .map(({ id, name }: any) => ({ id, name }));
    } else {
      const rawList = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
      models = rawList.map((m: any) => {
        const id = String(m.id || m.name || '');
        const name = String(m.name || m.id || id);
        return {
          id,
          name: name === id ? id : `${name} (${id})`,
          context_length: m.context_length,
        };
      });
    }

    if (models.length > 0) {
      models.sort((a, b) => a.id.localeCompare(b.id));
      saveCachedModels(provider, models);
      return models;
    }

    return getCachedModels(provider);
  } finally {
    clearTimeout(timeoutId);
  }
}
