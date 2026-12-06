import type { LoungeMessage, SoulLoungeRoom } from './lounge-contracts';
import { sanitizeLoungeReply, LOUNGE_PASS_TOKEN } from './lounge-sanitizer';

export interface TurnDecision {
  participantId: string;
  alias: string;
  reason: 'mention' | 'reply-to' | 'natural' | 'cue' | 'continue' | 'auto';
  gated?: string[];
}

export interface PickResult {
  decisions: TurnDecision[];
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normMention(s: string): string {
  return (s || '').toLowerCase().replace(/ё/g, 'е').trim();
}

export function extractMentions(text: string, aliases: string[]): string[] {
  const found: string[] = [];
  const src = ` ${(text || '').replace(/ё/gi, 'е')} `;
  const ordered = [...aliases].sort((a, b) => b.length - a.length);
  for (const a of ordered) {
    const al = normMention(a);
    if (!al) continue;
    const esc = escapeRegExp(al);
    const re = new RegExp(`@${esc}(?=[\\s\\p{P}]|$)|(?<![\\p{L}\\p{N}_@])${esc}(?=\\s*[:,!?.]|\\s)`, 'iu');
    if (re.test(src) && !found.includes(a)) found.push(a);
  }
  const exact = found.filter((a) => {
    const low = a.toLowerCase();
    return !found.some((b) => b !== a && b.toLowerCase().startsWith(`${low} `));
  });
  exact.sort((x, y) => normMention(src).indexOf(normMention(x)) - normMention(src).indexOf(normMention(y)));
  return exact;
}

function activeParticipants(room: SoulLoungeRoom, visibleTo?: string[]) {
  let active = room.participants.filter((p) => !p.muted);
  if (visibleTo?.length) {
    const visible = new Set(visibleTo.map((v) => v.toLowerCase()));
    active = active.filter((p) => visible.has(p.alias.toLowerCase()) || visible.has(p.characterId.toLowerCase()));
  }
  return active;
}

function words(text: string): Set<string> {
  return new Set(
    (text || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3),
  );
}

export function pickResponders(
  room: SoulLoungeRoom,
  messages: LoungeMessage[],
  inputText: string,
  replyToAlias?: string,
  opts?: {
    cueAlias?: string;
    max?: number;
    lastSpeakerByAlias?: Record<string, number>;
    visibleTo?: string[];
  },
): PickResult {
  const active = activeParticipants(room, opts?.visibleTo);
  if (!active.length) return { decisions: [] };

  if (opts?.cueAlias) {
    const hit = active.find((p) => p.alias === opts.cueAlias);
    return hit
      ? { decisions: [{ participantId: hit.characterId, alias: hit.alias, reason: 'cue' }] }
      : { decisions: [] };
  }

  const tokenToParticipant = new Map<string, (typeof active)[number]>();
  const tokens: string[] = [];
  for (const p of active) {
    tokenToParticipant.set(p.alias, p);
    tokens.push(p.alias);
    for (const extra of p.aliases || []) {
      const clean = (extra || '').trim();
      if (clean && !tokenToParticipant.has(clean)) {
        tokenToParticipant.set(clean, p);
        tokens.push(clean);
      }
    }
  }

  const mentions = extractMentions(inputText, tokens);
  if (mentions.length) {
    const seen = new Set<string>();
    const ordered: (typeof active)[number][] = [];
    for (const mention of mentions) {
      const participant = tokenToParticipant.get(mention);
      if (participant && !seen.has(participant.characterId)) {
        seen.add(participant.characterId);
        ordered.push(participant);
      }
    }
    const max = Math.max(1, Math.min(opts?.max ?? 5, 5));
    if (ordered.length) {
      return {
        decisions: ordered.slice(0, max).map((p) => ({
          participantId: p.characterId,
          alias: p.alias,
          reason: 'mention' as const,
        })),
      };
    }
  }

  if (replyToAlias) {
    const hit = active.find((p) => p.alias === replyToAlias);
    if (hit) {
      return { decisions: [{ participantId: hit.characterId, alias: hit.alias, reason: 'reply-to' }] };
    }
  }

  const lastSpeaker = opts?.lastSpeakerByAlias || {};
  const latest = [...messages].reverse().find((m) => m.kind === 'say' && !m.stale && !m.error);
  const inputWords = words(inputText);

  const scored = active.map((p, index) => {
    let score = 0;
    const spokenAt = Number(lastSpeaker[p.alias] || 0);
    score += spokenAt > 0 ? Math.min(3, (Date.now() - spokenAt) / 60_000) : 2;
    if (latest?.senderAlias === p.alias) score -= 5;
    if (inputWords.size && words(`${p.publicBlurb || ''} ${p.alias}`).size) {
      let overlap = 0;
      for (const w of inputWords) if (words(`${p.publicBlurb || ''} ${p.alias}`).has(w)) overlap += 1;
      score += Math.min(3, overlap);
    }
    if (opts?.visibleTo?.length && opts.visibleTo.includes(p.alias)) score += 1;
    return { p, score, index };
  });

  scored.sort((a, b) => (b.score - a.score) || (a.index - b.index));
  const next = scored[0]?.p;
  return next
    ? { decisions: [{ participantId: next.characterId, alias: next.alias, reason: 'natural' }] }
    : { decisions: [] };
}

export function applySanitizeToReply(raw: string, selfAlias: string, allAliases: string[]): { text: string; pass: boolean } {
  const t = sanitizeLoungeReply(raw, selfAlias, allAliases);
  if (!t || t === LOUNGE_PASS_TOKEN) return { text: LOUNGE_PASS_TOKEN, pass: true };
  return { text: t, pass: false };
}

export function passStopsAuto(passStreak: number): boolean {
  return passStreak >= 3;
}
