import { sendViaActiveProvider } from './api/chat-client';
import { providerStyleFor } from './chat-attachments';
import type { LlmMessage } from './utils/prompt-engine';
import { buildLoungePrompt, buildRelationLine, type LoungeTurnFrame } from './lounge-prompt';
import { pickStopFor, sanitizeLoungeReply, LOUNGE_PASS_TOKEN } from './lounge-sanitizer';
import { extractEmotionTag } from './utils/chat-parsers';
import { peekLoungeSummaryMeta } from './lounge-summary';
import { resolveParticipantProvider } from './lounge-provider';
import { loungeSession } from './lounge-session';
import { readWhitelistedMemory } from './lounge-memory';
import type { LoungeMessage, SoulLoungeRoom } from './lounge-contracts';
import { chatStore, shrinkMessagesForContext } from './stores/chat.svelte';
import { charactersStore } from './stores/characters.svelte';
import { settingsStore } from './stores/settings.svelte';
import { getCharacterShard } from './ipc';
import { tokenStore } from './stores/tokens.svelte';
import { configureNativeTokenizer } from './utils/tokens';
export interface LoungeTurnParams {
  room: SoulLoungeRoom;
  participantId: string;
  selfAlias: string;
  messages: LoungeMessage[];
  pendingUserText?: string;
  summaryText?: string;
  turn?: LoungeTurnFrame;
  maxChars?: number;
  signal: AbortSignal;
  abortCtrl?: AbortController;
  epoch: number;
  isCurrent: (epoch: number) => boolean;
  onToken: (alias: string, full: string) => void;
  allowPass?: boolean;
}
export function resolveProviderForParticipant(
  room: SoulLoungeRoom,
  participant: { characterId: string; providerOverride?: string; providerAtInvite?: string; snapshot?: { name: string } } | undefined,
  cardProvider: string | undefined,
): { provider: string; source?: 'override' | 'card' | 'invite' | 'global'; blocked?: string } {
  const globalProvider = (settingsStore as any).apiProviders?.activeProvider || 'Local LLM';
  return resolveParticipantProvider(
    participant?.providerOverride,
    cardProvider,
    participant?.providerAtInvite,
    globalProvider,
    room.settings.localOnly,
  );
}
export function buildLoungeSnapshot(room: SoulLoungeRoom, participantId: string): { snapshot: any; provider: string; source?: 'override' | 'card' | 'invite' | 'global' } {
  const participant = room.participants.find((p) => p.characterId === participantId);
  const card = getCardTextFor(participant?.characterId || participantId, {
    name: participant?.snapshot?.name,
    blurb: participant?.publicBlurb,
  });
  const resolved = resolveProviderForParticipant(room, participant, (card as any).provider as string | undefined);
  const snapshot: any = chatStore.buildChatSnapshot(resolved.provider);
  snapshot.activeProvider = resolved.provider;
  return { snapshot, provider: resolved.provider, source: resolved.source };
}
export function getCardTextFor(characterId: string, fallback?: { name?: string; blurb?: string }): { cardText: string; provider?: string; avatarUrl?: string; name: string } {
  try {
    const list: any[] = (charactersStore as any).characters || (charactersStore as any).list || [];
    const eq = (a: any, b: any) => String(a ?? '') === String(b ?? '');
    let found = list.find((c: any) => eq(c.id, characterId) || eq(c.name, characterId) || eq(c.characterId, characterId));
    if (!found && fallback?.name) {
      found = list.find((c: any) => eq(c.id, fallback.name) || eq(c.name, fallback.name));
    }
    if (found) {
      const desc = found.description || found.descriptionSnippet || '';
      const pers = found.personality || '';
      const scenario = String((found as any).scenario || '').trim();
      const card = [desc, pers, scenario ? `Scenario: ${scenario}` : ''].filter(Boolean).join('\n\n');
      if (card.trim()) return { cardText: card, provider: found.provider, avatarUrl: found.avatar, name: found.name };
      return { cardText: [fallback?.name ? `Name: ${fallback.name}` : '', fallback?.blurb ? `Public presentation: ${fallback.blurb}` : ''].filter(Boolean).join('\n'), provider: found.provider, avatarUrl: found.avatar, name: found.name };
    }
  } catch {}
  const fb = [fallback?.name ? `Name: ${fallback.name}` : '', fallback?.blurb ? `Public presentation: ${fallback.blurb}` : ''].filter(Boolean).join('\n');
  return { cardText: fb, name: fallback?.name || characterId };
}

export async function runLoungeTurn(
  params: LoungeTurnParams,
): Promise<{ text: string; thought?: string; emotion?: string; pass: boolean; provider: string; providerSource?: 'override' | 'card' | 'invite' | 'global'; trace: string; capped?: boolean; breakdown?: any; assembled?: any; inputTokens?: number; outputTokens?: number }> {
  const { room, participantId, selfAlias, messages, pendingUserText, summaryText, signal, epoch } = params;
  const participant = room.participants.find((p) => p.characterId === participantId);
  if (!participant) throw new Error('LOUNGE_NO_PARTICIPANT');

  const card = getCardTextFor(participant.characterId, {
    name: participant.snapshot?.name,
    blurb: participant.publicBlurb,
  });

  const withCap = <T>(p: Promise<T>, ms: number): Promise<T | null> =>
    Promise.race([p.catch(() => null), new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]) as Promise<T | null>;
  let shard: any = null;
  try {
    shard =
      (await withCap(getCharacterShard(participant.snapshot?.name || participant.characterId).catch(() => null), 15_000)) ||
      (await withCap(getCharacterShard(participant.characterId).catch(() => null), 15_000));
  } catch {
    shard = null;
  }

  const resolved = resolveProviderForParticipant(room, participant, (card as any).provider as string | undefined);
  if (resolved.blocked && !room.settings?.localOnly) {
    throw new Error(`NEEDS_KEY:${resolved.blocked}`);
  }
  const loungeLocal = resolved.provider === 'Local LLM';
  configureNativeTokenizer((settingsStore as any).localLlm?.serverEndpoint, loungeLocal);
  const loungeCounter = loungeLocal ? (text: string) => tokenStore.count(text) : undefined;

  const personaName: string = (() => {
    try {
      const n = (chatStore as any)?.activePersona?.name;
      if (typeof n === 'string' && n.trim()) return n.trim();
    } catch {}
    return 'Player';
  })();
  const userData: any = (settingsStore as any).userData || {};
  let personasMap: Record<string, any> = {};
  let selectedPersonaId = 'default';
  try {
    const ep = (chatStore as any).resolveEnginePersonas?.(shard, userData);
    if (ep) {
      personasMap = ep.personasMap || {};
      selectedPersonaId = ep.selectedPersonaId || 'default';
    } else {
      personasMap = userData?.personas && typeof userData.personas === 'object' ? { ...userData.personas } : {};
    }
  } catch {
    personasMap = {};
  }
  const personaText: string = (() => {
    try {
      const d = (chatStore as any)?.activePersona?.description;
      if (typeof d === 'string') return d;
    } catch {}
    return '';
  })();
  const aliasList = room.participants.map((p) => p.alias).concat([personaName]);

  const [memoryText] = await Promise.all([
    withCap(readWhitelistedMemory(shard?.character_name || participant.snapshot?.name || '').catch(() => ''), 10_000).then((v) => v || ''),
  ]);

  const relationLine = (() => {
    try {
      const explicit = (room.relations || [])
        .filter((r) => r.fromAlias === selfAlias)
        .map((r) => ({
          target: r.toAlias,
          sentiment: r.sentiment,
          notes: r.note ? [{ text: r.note }] : [],
        }));
      if (explicit.length > 0) {
        return buildRelationLine(selfAlias, explicit);
      }
      const counts = new Map<string, number>();
      const say = messages.filter((m) => m.kind === 'say' && !(m as any).stale && !(m as any).error);
      for (let i = 1; i < say.length; i++) {
        const a = say[i - 1].senderAlias;
        const b = say[i].senderAlias;
        if (!a || !b || a === b) continue;
        if (a !== selfAlias && b !== selfAlias) continue;
        const other = a === selfAlias ? b : a;
        counts.set(other, (counts.get(other) || 0) + 1);
      }
      const top = [...counts.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3);
      if (!top.length) return '';
      return top.map(([alias, n]) => `${selfAlias} <-> ${alias}: ${n} adjacent exchanges`).join('\n');
    } catch { return ''; }
  })();

  const summaryMeta = peekLoungeSummaryMeta(room.id, participant.characterId);
  const rawCtx = (chatStore as any)?.contextMaxTokens;
  const contextSize = typeof rawCtx === 'number' ? rawCtx : 8192;
  const responseReserve = (() => {
    try { return (chatStore as any)?.chatResponseReserve; } catch { return undefined; }
  })();
  const maxOutputTokens = (() => {
    try { return (chatStore as any)?.chatMaxOutputTokens; } catch { return undefined; }
  })();
  const assembled = buildLoungePrompt({
    room,
    selfCharacterId: participant.characterId,
    selfAlias,
    allAliases: aliasList,
    cardText: card.cardText,
    characterTitle: shard?.character_title || '',
    systemPrompt: String((shard as any)?.system_prompt || shard?.selected_system_prompt_preset || ''),
    loungeSystemPrompt: String(userData?.prompt_lounge || ''),
    scenario: room.topic || '',
    selectedPresetId: settingsStore.resolveSystemPromptPreset(shard?.selected_system_prompt_preset),
    selectedPersonaId,
    selectedLorebooks:
      shard?.selected_lorebooks?.length > 0
        ? shard.selected_lorebooks
        : shard?.selected_lorebook
          ? [shard.selected_lorebook]
          : [],
    legacySelectedLorebook: shard?.selected_lorebook,
    personas: personasMap,
    presets: userData?.presets && typeof userData.presets === 'object' ? userData.presets : {},
    personaName,
    personaText,
    memoryText,
    relationLine,
    lorebooks: userData?.lorebooks && typeof userData.lorebooks === 'object' ? userData.lorebooks : {},
    summaryText: summaryText || summaryMeta.text || '',
    messages,
    pendingUserText,
    contextSize,
    responseReserve,
    maxOutputTokens,
    loreMaxTokens: settingsStore.modules.loreMaxTokens,
      summaryCoverageSeq: summaryMeta.coveredCount || 0,
    providerStyle: providerStyleFor(resolved.provider),
    allowPass: params.allowPass,
    turn: params.turn,
    contextOrderOptimization: loungeLocal && !!(settingsStore as any).localLlm?.contextOrderOptimization,
    tokenCounter: loungeCounter,
  });

  const llm: any = (settingsStore as any).localLlm || {};
  const snapshot: any = chatStore.buildChatSnapshot(resolved.provider);
  snapshot.activeProvider = resolved.provider;

  const recentFirst = [...messages]
    .slice(-12)
    .reverse()
    .map((m) => m.senderAlias)
    .filter(Boolean);
  const stop = pickStopFor(resolved.provider, aliasList, llm.stopStrings || '', selfAlias, recentFirst);
  const llmMessages: LlmMessage[] = assembled.messages.map((m) => ({ role: m.role as any, content: m.content }));

  let full = '';
  let capped = false;
  const snapshotMax = Number((snapshot as any)?.maxTokens) || 0;
  const hardCap = params.maxChars && params.maxChars > 0
    ? params.maxChars
    : snapshotMax > 0 ? snapshotMax * 4 : 12000;
  const promptTokensForClamp =
    (assembled.breakdown as any)?.content_fitted ?? assembled.breakdown?.total_fitted;
  const res = await sendViaActiveProvider(
    llmMessages,
    snapshot,
    {
      signal,
      onText: (delta, f) => {
        full = f;
        if (!capped && f.length > hardCap) {
          capped = true;
          try { params.abortCtrl?.abort(); } catch {}
          try { loungeSession.abortTurn(); } catch {}
        }
        if (params.isCurrent(epoch)) params.onToken(selfAlias, f);
      },
    },
    {
      disableTools: true,
      stop,
      temperature: (() => {
        const t = Number((room.settings as any)?.temperature);
        return Number.isFinite(t) ? t : undefined;
      })(),
      promptTokens: promptTokensForClamp,
      overflowRecovery: {
        maxAttempts: 3,
        rebuild: (level: number) => {
          try {
            return shrinkMessagesForContext(assembled.messages as any, level) as any;
          } catch { return null; }
        },
      },
    },
  ).catch((e: any) => {
    if (String(e?.message || e).includes('ABORT') || e?.name === 'AbortError') {
      if (capped && full.trim()) return { text: full, thought: '' as string };
      throw e;
    }
    throw e;
  });

  const thought = ((res as any).thought || '').trim();
  const raw = ((res as any).text || full || '').trim();
  const emo = (() => {
    try { return extractEmotionTag(raw); } catch { return { text: raw, emotion: null }; }
  })();
  const clean = sanitizeLoungeReply(emo.text || raw, selfAlias, aliasList);
  const inputTokens = Number(promptTokensForClamp) || 0;
  if (!clean || clean === LOUNGE_PASS_TOKEN) {
    if (params.allowPass === false) {
      throw new Error(`${selfAlias}: returned [PASS] on direct cue. Press Retry.`);
    }
    return { text: LOUNGE_PASS_TOKEN, pass: true, provider: resolved.provider, providerSource: resolved.source, trace: 'pass', breakdown: (assembled as any)?.breakdown, inputTokens, outputTokens: 0 };
  }
  const outputTokens = Math.ceil(clean.length / 4);
  return { text: clean, thought: thought || undefined, emotion: emo.emotion || undefined, pass: false, provider: resolved.provider, providerSource: resolved.source, trace: 'say', capped: capped || undefined, breakdown: (assembled as any)?.breakdown, assembled, inputTokens, outputTokens };
}

export function previewLoungePrompt(room: SoulLoungeRoom, messages: LoungeMessage[], participantId?: string) {
  const participant =
    (participantId ? room.participants.find((p) => p.characterId === participantId) : undefined) ||
    room.participants.find((p) => !p.muted) ||
    room.participants[0];
  if (!participant) return null;
  const selfAlias = participant.alias;
  const card = getCardTextFor(participant.characterId, {
    name: participant.snapshot?.name,
    blurb: participant.publicBlurb,
  });
  const resolved = resolveProviderForParticipant(room, participant, (card as any).provider as string | undefined);
  const loungeLocal = resolved.provider === 'Local LLM';
  configureNativeTokenizer((settingsStore as any).localLlm?.serverEndpoint, loungeLocal);
  const loungeCounter = loungeLocal ? (text: string) => tokenStore.count(text) : undefined;
  const personaName: string = (() => {
    try {
      const n = (chatStore as any)?.activePersona?.name;
      if (typeof n === 'string' && n.trim()) return n.trim();
    } catch {}
    return 'Player';
  })();
  const userData: any = (settingsStore as any).userData || {};
  const personaText: string = (() => {
    try {
      const d = (chatStore as any)?.activePersona?.description;
      if (typeof d === 'string') return d;
    } catch {}
    return '';
  })();
  const aliasList = room.participants.map((p) => p.alias).concat([personaName]);
  const rawCtx = (chatStore as any)?.contextMaxTokens;
  const contextSize = typeof rawCtx === 'number' ? rawCtx : 8192;
  return buildLoungePrompt({
    room,
    selfCharacterId: participant.characterId,
    selfAlias,
    allAliases: aliasList,
    cardText: card.cardText,
    loungeSystemPrompt: String(userData?.prompt_lounge || ''),
    scenario: room.topic || '',
    personas: userData?.personas && typeof userData.personas === 'object' ? userData.personas : {},
    presets: userData?.presets && typeof userData.presets === 'object' ? userData.presets : {},
    personaName,
    personaText,
    memoryText: '',
    relationLine: '',
    lorebooks: userData?.lorebooks && typeof userData.lorebooks === 'object' ? userData.lorebooks : {},
    summaryText: peekLoungeSummaryMeta(room.id, participant.characterId).text || '',
    messages,
    pendingUserText: '',
    contextSize,
    loreMaxTokens: settingsStore.modules.loreMaxTokens,
      summaryCoverageSeq: Number(peekLoungeSummaryMeta(room.id, participant.characterId).coveredCount) || 0,
    providerStyle: providerStyleFor(resolved.provider),
    turn: { reason: 'natural', newPlayerInput: false, allowPass: true },
    contextOrderOptimization: loungeLocal && !!(settingsStore as any).localLlm?.contextOrderOptimization,
    tokenCounter: loungeCounter,
  });
}
