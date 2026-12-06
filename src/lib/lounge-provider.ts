import { normalizeProviderName, resolveChatProvider } from './api/chat-client';
export interface LoungeProviderRef {
  provider: string;
  model?: string;
  localOnly: boolean;
  blocked?: string;
  source?: 'override' | 'card' | 'invite' | 'global';
}
function pickNorm(v: string | undefined | null): string | null {
  return normalizeProviderName(v);
}
export function resolveLoungeProvider(
  charProvider: string | undefined | null,
  participantOverride: string | undefined | null,
  globalProvider: string | undefined | null,
  localOnly: boolean,
): LoungeProviderRef {
  const fromOverride = pickNorm(participantOverride);
  if (fromOverride) {
    if (localOnly && fromOverride !== 'Local LLM') {
      return { provider: 'Local LLM', localOnly, blocked: fromOverride, source: 'override' };
    }
    return { provider: fromOverride, localOnly, source: 'override' };
  }
  const fromCard = pickNorm(charProvider);
  const fromGlobal = pickNorm(globalProvider) ?? 'Local LLM';
  const effective = fromCard ?? fromGlobal;
  const source = fromCard ? 'card' as const : 'global' as const;
  if (localOnly && effective !== 'Local LLM') {
    return { provider: 'Local LLM', localOnly, blocked: effective, source };
  }
  return { provider: effective, localOnly, source };
}
export function resolveParticipantProvider(
  participantOverride: string | undefined | null,
  cardProvider: string | undefined | null,
  inviteProvider: string | undefined | null,
  globalProvider: string | undefined | null,
  localOnly: boolean,
): LoungeProviderRef {
  const fromOverride = pickNorm(participantOverride);
  if (fromOverride) {
    if (localOnly && fromOverride !== 'Local LLM') {
      return { provider: 'Local LLM', localOnly, blocked: fromOverride, source: 'override' };
    }
    return { provider: fromOverride, localOnly, source: 'override' };
  }
  const fromCard = pickNorm(cardProvider);
  if (fromCard) {
    if (localOnly && fromCard !== 'Local LLM') {
      return { provider: 'Local LLM', localOnly, blocked: fromCard, source: 'card' };
    }
    return { provider: fromCard, localOnly, source: 'card' };
  }
  const fromInvite = pickNorm(inviteProvider);
  if (fromInvite) {
    if (localOnly && fromInvite !== 'Local LLM') {
      return { provider: 'Local LLM', localOnly, blocked: fromInvite, source: 'invite' };
    }
    return { provider: fromInvite, localOnly, source: 'invite' };
  }
  const fromGlobal = pickNorm(globalProvider) ?? 'Local LLM';
  if (localOnly && fromGlobal !== 'Local LLM') {
    return { provider: 'Local LLM', localOnly, blocked: fromGlobal, source: 'global' };
  }
  return { provider: fromGlobal, localOnly, source: 'global' };
}
export const LOUNGE_PROVIDERS = [
  'Local LLM',
  'Open AI',
  'OpenRouter',
  'Mistral AI',
  'Anthropic',
  'Google Gemini',
  'DeepSeek',
  'Grok',
  'Qwen',
  'Z.AI',
  'Player2',
] as const;
const CLOUD_PROVIDERS = new Set([
  'Open AI', 'OpenRouter', 'Mistral AI', 'Anthropic', 'Google Gemini',
  'DeepSeek', 'Grok', 'Qwen', 'Z.AI', 'Player2',
]);
export function isCloudProvider(provider: string): boolean {
  return CLOUD_PROVIDERS.has(provider);
}
export function describeWhereTextGoes(participants: { alias: string; provider: string }[]): string {
  return participants.map((p) => `${p.alias} → ${p.provider}`).join(', ');
}
