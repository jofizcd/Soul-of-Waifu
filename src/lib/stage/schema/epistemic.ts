import type { StageSessionState, TurnMode } from './contracts';
import type { WorldFact } from './world-facts';

export type EpistemicSource = 'witnessed' | 'told' | 'overheard' | 'deduced' | 'rumor';
export type EpistemicStance = 'knows' | 'believes' | 'suspects' | 'false_belief';

export interface EpistemicBelief {
  id: string;
  holder: string;
  subject: string;
  factKey?: string;
  claim: string;
  source: EpistemicSource;
  sourceActor?: string;
  stance: EpistemicStance;
  turn: number;
  confidence: number;
  pinned?: boolean;
  manual?: boolean;
}

const VALID_SOURCES = new Set<EpistemicSource>(['witnessed', 'told', 'overheard', 'deduced', 'rumor']);
const VALID_STANCES = new Set<EpistemicStance>(['knows', 'believes', 'suspects', 'false_belief']);
const MAX_BELIEFS = 120;

export function normalizeBeliefFactKey(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

export function normalizeEpistemicBeliefs(entries: unknown): EpistemicBelief[] {
  if (!Array.isArray(entries)) return [];
  const byKey = new Map<string, EpistemicBelief>();
  for (const raw of entries) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const holder = String(r.holder || '').trim().slice(0, 80);
    const subject = String(r.subject || '').trim().slice(0, 60);
    const factKey = normalizeBeliefFactKey(r.factKey || subject) || 'general';
    const claim = String(r.claim || '').trim().slice(0, 240);
    if (!holder || !claim) continue;
    const source: EpistemicSource = VALID_SOURCES.has(r.source as EpistemicSource)
      ? (r.source as EpistemicSource)
      : 'witnessed';
    const stance: EpistemicStance = VALID_STANCES.has(r.stance as EpistemicStance)
      ? (r.stance as EpistemicStance)
      : 'knows';
    const sourceActor = typeof r.sourceActor === 'string' && r.sourceActor.trim()
      ? r.sourceActor.trim().slice(0, 80)
      : undefined;
    const turn = Number.isFinite(Number(r.turn)) ? Math.max(0, Math.round(Number(r.turn))) : 0;
    const confRaw = Number(r.confidence);
    const confidence = Number.isFinite(confRaw) ? Math.max(0.1, Math.min(1, confRaw)) : stance === 'suspects' ? 0.5 : 0.9;
    const pinned = r.pinned === true;
    const manual = r.manual === true;
    const key = `${holder.toLowerCase()}::${factKey}`;
    const prev = byKey.get(key);
    if (prev?.pinned && !pinned) continue;
    const idBase = typeof r.id === 'string' && r.id.trim()
      ? r.id.trim().slice(0, 120)
      : `${holder.toLowerCase()}::${factKey}`;
    byKey.set(key, {
      id: idBase,
      holder,
      subject: subject || factKey,
      factKey,
      claim,
      source,
      sourceActor,
      stance,
      turn,
      confidence,
      pinned,
      manual,
    });
  }

  const list = Array.from(byKey.values());
  const seenIds = new Set<string>();
  for (const belief of list) {
    if (!seenIds.has(belief.id)) {
      seenIds.add(belief.id);
      continue;
    }
    let n = 2;
    let candidate = `${belief.id}_${n}`;
    while (seenIds.has(candidate)) {
      n += 1;
      candidate = `${belief.id}_${n}`;
    }
    belief.id = candidate;
    seenIds.add(candidate);
  }
  return list.length > MAX_BELIEFS ? list.slice(-MAX_BELIEFS) : list;
}

export function upsertEpistemicBelief(
  list: EpistemicBelief[] | undefined | null,
  next: Omit<EpistemicBelief, 'id'> & { id?: string; manual?: boolean },
): EpistemicBelief[] {
  const nextHolder = String(next.holder || '').trim().toLowerCase();
  const nextKey = normalizeBeliefFactKey(next.factKey || next.subject) || 'general';
  const existing = (list || []).find(
    (b) => b.holder.trim().toLowerCase() === nextHolder &&
      normalizeBeliefFactKey(b.factKey || b.subject) === nextKey,
  );
  if (existing && (existing.pinned || existing.manual) && next.manual !== true) {
    return normalizeEpistemicBeliefs(list);
  }
  return normalizeEpistemicBeliefs([...(list || []), next]);
}

export function toggleEpistemicBeliefPin(
  list: EpistemicBelief[] | undefined | null,
  id: string,
  pinned?: boolean,
): EpistemicBelief[] {
  const target = (list || []).find((b) => b.id === id);
  if (!target) return normalizeEpistemicBeliefs(list);
  target.pinned = pinned ?? !target.pinned;
  return (list || []).slice();
}

export function removeEpistemicBelief(
  list: EpistemicBelief[] | undefined | null,
  idOrSubject: string,
  holder?: string,
): EpistemicBelief[] {
  const key = (idOrSubject || '').trim().toLowerCase();
  const holderKey = (holder || '').trim().toLowerCase();
  return (list || []).filter((b) => {
    const matchId = b.id.toLowerCase() === key || b.subject.toLowerCase() === key;
    if (!matchId) return true;
    if (holderKey) return b.holder.toLowerCase() !== holderKey;
    return false;
  });
}

export function beliefsForActor(
  list: EpistemicBelief[] | undefined | null,
  actorName: string,
): EpistemicBelief[] {
  const key = (actorName || '').trim().toLowerCase();
  if (!key) return [];
  return (list || []).filter((b) => b.holder.trim().toLowerCase() === key);
}

export function computePresentActors(
  session: StageSessionState,
  options?: { turnMode?: TurnMode; whisperTo?: string; author?: string },
): string[] {
  if (options?.turnMode === 'think') {
    return ['PLAYER'];
  }
  const whisper = (options?.whisperTo || '').trim();
  if (whisper) {
    const set = new Set<string>(['PLAYER', whisper]);
    const author = (options?.author || '').trim();
    if (author && author !== 'Game Master' && author !== 'SYSTEM') set.add(author);
    return Array.from(set);
  }
  const present = new Set<string>(['PLAYER']);
  const loc = (session.worldState?.location || '').trim().toLowerCase();
  for (const a of Object.values(session.actors || {})) {
    if (!a || a.down || a.left) continue;
    const pos = (a.position || '').trim().toLowerCase();
    if (pos && (pos.includes('away') || pos.includes('absent') || (loc && pos.startsWith('loc:') && pos !== `loc:${loc}`))) {
      continue;
    }
    if (a.displayName) present.add(a.displayName);
  }
  for (const n of session.npcs || []) {
    if (!n || !n.active) continue;
    const pos = (n.position || '').trim().toLowerCase();
    if (pos && (pos.includes('away') || pos.includes('absent') || (loc && pos.startsWith('loc:') && pos !== `loc:${loc}`))) {
      continue;
    }
    if (n.name) present.add(n.name);
  }
  return Array.from(present);
}

export function buildActorKnowledgeBlock(
  list: EpistemicBelief[] | undefined | null,
  actorName: string,
): string {
  const mine = beliefsForActor(list, actorName);
  if (mine.length === 0) return '';
  const known = mine.filter((b) => b.stance === 'knows');
  const held = mine.filter((b) => b.stance !== 'knows');
  const lines: string[] = [];
  for (const b of known.slice(-10)) {
    const src = b.sourceActor ? ` (from ${b.sourceActor})` : b.source === 'witnessed' ? ' (witnessed)' : '';
    lines.push(`- [Known${src}] ${b.claim}`);
  }
  for (const b of held.slice(-10)) {
    const label = b.stance === 'suspects' ? 'Suspects' : 'Believes';
    const src = b.sourceActor ? ` (told by ${b.sourceActor})` : '';
    lines.push(`- [${label}${src}] ${b.claim}`);
  }
  return (
    `[What You Personally Know & Believe]\n` +
    `${lines.join('\n')}\n` +
    `Rely ONLY on events you witnessed and facts in this block. If you hold a belief here, treat it as true from your perspective even if others disagree.`
  );
}

export function buildGmEpistemicContrastBlock(
  list: EpistemicBelief[] | undefined | null,
  worldFacts: WorldFact[],
): string {
  const falseOrSuspect = (list || []).filter(
    (b) => b.stance === 'false_belief' || b.stance === 'suspects',
  );
  if (falseOrSuspect.length === 0) return '';
  const factByKey = new Map(worldFacts.map((f) => [f.key.toLowerCase(), f.value]));
  const lines = falseOrSuspect.slice(-12).map((b) => {
    const truth = factByKey.get(b.subject.toLowerCase());
    const truthHint = truth ? ` (Truth: ${truth})` : '';
    return `- ${b.holder} [${b.stance}]: "${b.claim}"${truthHint}`;
  });
  return (
    `### Epistemic Asymmetry (Do NOT leak hidden truth through unknowing characters):\n` +
    lines.join('\n')
  );
}
