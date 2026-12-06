export interface ProviderMeta {
  icon: string;
  label: string;
}
export function getProviderMeta(provider?: string | null): ProviderMeta {
  const p = (provider || '').trim();
  const lower = p.toLowerCase().replace(/[\s._-]+/g, '');
  if (lower.includes('mistral')) {
    return { icon: '/icons/mistralai.png', label: 'Mistral AI' };
  }
  if (lower.includes('openai') || lower.includes('gpt')) {
    return { icon: '/icons/openai.png', label: 'Open AI' };
  }
  if (lower.includes('openrouter')) {
    return { icon: '/icons/openrouter.png', label: 'OpenRouter' };
  }
  if (lower.includes('anthropic') || lower.includes('claude')) {
    return { icon: '/icons/anthropic.png', label: 'Anthropic' };
  }
  if (lower.includes('gemini') || lower.includes('google')) {
    return { icon: '/icons/gemini.png', label: 'Google Gemini' };
  }
  if (lower.includes('deepseek')) {
    return { icon: '/icons/deepseek.png', label: 'DeepSeek' };
  }
  if (lower.includes('grok') || lower.includes('xai')) {
    return { icon: '/icons/grok.png', label: 'Grok' };
  }
  if (lower.includes('qwen')) {
    return { icon: '/icons/qwen.png', label: 'Qwen' };
  }
  if (lower.includes('z.ai') || lower.includes('zai') || lower.includes('zhipu') || lower.includes('glm')) {
    return { icon: '/icons/zai.png', label: 'Z.AI' };
  }
  if (lower.includes('player2') || lower.includes('player 2')) {
    return { icon: '/icons/player2.png', label: 'Player2' };
  }
  return { icon: '/icons/local_llm.png', label: p || 'Local LLM' };
}
export const LLM_PROVIDERS = [
  { id: 'Local LLM', label: 'Local LLM' },
  { id: 'Open AI', label: 'OpenAI / API' },
  { id: 'Anthropic', label: 'Anthropic' },
  { id: 'Google Gemini', label: 'Gemini' },
  { id: 'DeepSeek', label: 'DeepSeek' },
  { id: 'Grok', label: 'Grok' },
  { id: 'Qwen', label: 'Qwen' },
  { id: 'Z.AI', label: 'Z.AI' },
  { id: 'Mistral AI', label: 'Mistral' },
  { id: 'OpenRouter', label: 'OpenRouter' },
  { id: 'Player2', label: 'Player2' },
];
