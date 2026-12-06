import type { StageSessionState, InventoryItem, ItemCategory, DangerClock, QuestItem, QuestReward, QuestStatus, StageRuleset, BeatStatus, StageActorState } from '../schema/contracts';
import { MAX_LEDGER_LIMIT, MAX_STATUSES_LIMIT, CLOCK_SEGMENTS_MIN, CLOCK_SEGMENTS_MAX, MAX_OBJECTIVES_LIMIT } from '../schema/constants';
import { fuzzyFindName } from '../../utils/stage-tags';
import { normalizeHeldState, soakFor } from './equipment';
import { readWorldFacts, factKey } from '../schema/world-facts';
import { getFactionByIdOrName, getFactionStanding, isStandingAtLeast } from './factions';
import type { FactionStanding } from '../schema/contracts';
export function applyHpDelta(
  session: StageSessionState,
  owner: string | null | undefined,
  delta: number,
): { before: number; after: number; applied: number; absorbed: number } | null {
  const heroic = !owner || owner === 'hero';
  const step = Math.trunc(Number.isFinite(delta) ? delta : 0);
  if (step === 0) {
    const current = heroic ? (session.resources.hp ?? 20) : (session.actors?.[owner as string]?.hp ?? 0);
    return { before: current, after: current, applied: 0, absorbed: 0 };
  }
  const max = heroic ? (session.resources.maxHp ?? 20) : (session.actors?.[owner as string]?.maxHp ?? 0);
  if (!heroic && !session.actors?.[owner as string]) return null;
  const before = heroic ? (session.resources.hp ?? max) : (session.actors[owner as string]!.hp ?? 0);
  let absorbed = 0;
  if (step < 0) {
    const gear = heroic ? session.playerInventory : (session.actors[owner as string]!.inventory || []);
    const shield = soakFor(gear);
    if (shield > 0) {
      absorbed = Math.min(shield, Math.abs(step));
      absorbed = Math.min(absorbed, Math.abs(step) - (before > 0 ? 1 : 0));
    }
  }
  const effective = step + absorbed;
  const after = Math.max(0, Math.min(max, before + effective));
  if (heroic) {
    session.resources.hp = after;
  } else {
    const actor = session.actors[owner as string]!;
    actor.hp = after;
    if (before > 0 && after === 0) actor.down = true;
    else if (before === 0 && after > 0) actor.down = false;
  }
  session.revision += 1;
  return { before, after, applied: after - before, absorbed };
}
export function adjustPlayerHp(session: StageSessionState, delta: number): number {
  const res = applyHpDelta(session, 'hero', delta);
  const next = res ? res.after : (session.resources.hp ?? 20);
  const current = res ? res.before : next;
  if (next !== current) {
    session.ledger = [
      ...(session.ledger || []),
      {
        id: `led_hp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        turn: session.turnNumber ?? session.turnCounter,
        kind: 'hp',
        text: `HP ${current} → ${next}`,
      },
    ].slice(-MAX_LEDGER_LIMIT);
  }
  return next;
}


function adjustPlayerGold(session: StageSessionState, delta: number): number {
  const current = session.resources.gold ?? 0;
  const next = Math.max(0, Math.min(999999, current + delta));
  session.resources.gold = next;
  session.revision += 1;
  return next;
}


export function adjustCustomResource(
  session: StageSessionState,
  trackerId: string,
  delta: number,
  setValue?: number,
): number | null {
  if (!session.customResources) session.customResources = [];
  const res = session.customResources.find((r) => r.id === trackerId);
  if (!res) {
    if (session.resources && typeof (session.resources as any)[trackerId] === 'number') {
      const cur = (session.resources as any)[trackerId];
      const next = setValue !== undefined ? setValue : cur + delta;
      (session.resources as any)[trackerId] = next;
      session.revision += 1;
      return next;
    }
    return null;
  }

  const current = res.value ?? res.initialValue ?? res.min ?? 0;
  let next = setValue !== undefined ? setValue : current + delta;
  const min = res.min ?? 0;
  if (res.max != null) {
    next = Math.max(min, Math.min(res.max, next));
  } else {
    next = Math.max(min, next);
  }
  res.value = next;
  if (!session.trackers) session.trackers = {};
  session.trackers[res.id] = next;
  session.revision += 1;
  return next;
}


export function adjustActorHp(session: StageSessionState, characterId: string, delta: number): number | null {
  if (!session.actors[characterId]) return null;
  return applyHpDelta(session, characterId, delta)?.after ?? null;
}


export function transferItem(
  session: StageSessionState,
  itemId: string,
  fromOwner: string,
  toOwner: string,
): boolean {
  if (fromOwner === toOwner) return false;

  let sourceList: InventoryItem[];
  if (fromOwner === 'hero') {
    sourceList = session.playerInventory;
  } else {
    const actor = session.actors[fromOwner];
    if (!actor) return false;
    sourceList = actor.inventory;
  }

  const idx = sourceList.findIndex((i) => i.id === itemId);
  if (idx < 0) return false;
  const [item] = sourceList.splice(idx, 1);

  let targetList: InventoryItem[];
  if (toOwner === 'hero') {
    targetList = session.playerInventory;
  } else {
    const actor = session.actors[toOwner];
    if (!actor) {
      sourceList.splice(idx, 0, item);
      return false;
    }
    targetList = actor.inventory;
  }

  const existing = targetList.find((i) => i.name.toLowerCase() === item.name.toLowerCase() && i.category === item.category);
  if (existing) {
    existing.quantity = Math.min(99, existing.quantity + item.quantity);
    if (!existing.description && item.description) existing.description = item.description;
    if (!existing.note && item.note) existing.note = item.note;
    if (!existing.slot && item.slot) existing.slot = item.slot;
    if (!existing.useEffect && item.useEffect) existing.useEffect = item.useEffect;
    if (existing.charges == null && item.charges != null) existing.charges = item.charges;
    if (existing.rechargeTurns == null && item.rechargeTurns != null) existing.rechargeTurns = item.rechargeTurns;
    if (existing.rechargeIn == null && item.rechargeIn != null) existing.rechargeIn = item.rechargeIn;
    if (existing.soak == null && item.soak != null) existing.soak = item.soak;
    if (!existing.grants && item.grants) existing.grants = item.grants;
    if (!existing.damage && item.damage) existing.damage = item.damage;
    if (!existing.requiresItem && item.requiresItem) existing.requiresItem = item.requiresItem;
    if (Array.isArray(item.tags) && item.tags.length > 0) {
      existing.tags = [...new Set([...(existing.tags || []), ...item.tags])];
    }
    existing.equipped = false;
  } else {
    targetList.push(item);
  }

  item.equipped = false;
  normalizeHeldState(sourceList);
  normalizeHeldState(targetList);

  session.revision += 1;
  return true;
}


export function setItemCategory(
  session: StageSessionState,
  itemId: string,
  owner: string,
  category: ItemCategory,
): boolean {
  let list: InventoryItem[];
  if (owner === 'hero') {
    list = session.playerInventory;
  } else {
    const actor = session.actors[owner];
    if (!actor) return false;
    list = actor.inventory;
  }

  const item = list.find((i) => i.id === itemId);
  if (!item) return false;
  item.category = category;
  session.revision += 1;
  return true;
}


function skillKeyOf(name: string): string {
  return String(name || '').trim().toLowerCase().slice(0, 40);
}


export function findSkillKey(skills: Record<string, number>, name: string): string | null {
  const want = skillKeyOf(name);
  if (!want) return null;
  const keys = Object.keys(skills);
  for (const k of keys) {
    if (skillKeyOf(k) === want) return k;
  }


  for (const k of keys) {
    const kk = skillKeyOf(k);
    if (kk && (kk.includes(want) || want.includes(kk))) return k;
  }
  return null;
}


export const DEFAULT_STAGE_ATTRIBUTES = ['Might', 'Agility', 'Wits', 'Presence', 'Spirit'] as const;






export function defaultSkillsForRuleset(ruleset: StageRuleset = 'd20'): Record<string, number> {
  const base = ruleset === 'd100' ? 50 : ruleset === 'pbta' ? 0 : 2;
  const out: Record<string, number> = {};
  for (const name of DEFAULT_STAGE_ATTRIBUTES) out[name] = base;
  return out;
}


export function applySkillDelta(
  skills: Record<string, number>,
  name: string,
  delta: number,
  ruleset: StageRuleset = 'd20',
): number {
  const existingKey = findSkillKey(skills, name);
  const key = existingKey || skillKeyOf(name);
  if (!key) return 0;
  const next = (skills[key] ?? 0) + (Number.isFinite(delta) ? Math.trunc(delta) : 0);
  const clamped = ruleset === 'd100' ? clampStat(next, 1, 100) : clampStat(next, -5, 10);
  skills[key] = clamped;
  return clamped;
}

function clampStat(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, Math.round(v)));
}


export function statValueFor(skills: Record<string, number>, stat: string, ruleset: StageRuleset = 'd20'): number {
  const key = findSkillKey(skills, stat);
  let raw = Number(key ? skills[key] : NaN);
  if (!Number.isFinite(raw)) {


    const baseline = defaultSkillsForRuleset(ruleset);
    const baselineKey = findSkillKey(baseline, stat);
    raw = baselineKey ? Number(baseline[baselineKey]) : 0;
  }
  if (!Number.isFinite(raw)) return 0;
  const v = Math.trunc(raw);
  if (ruleset === 'd100') return Math.max(0, Math.min(100, v));
  if (ruleset === 'pbta') return Math.max(-2, Math.min(2, Math.trunc(v / 2)));
  return Math.max(-20, Math.min(20, v));
}


export function sanitizeClockName(raw: string): string {
  const clean = String(raw || '')
    .replace(/[«»"'`\[\]{}()]/g, '')
    .replace(/^\s*(?:clock|час|часы)\s*[:\-]\s*/i, '')
    .replace(/\s*[+-]\s*\d+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  if (!clean) return '';
  if (/^(item|clock|quest|unknown|name|n\/?a|new|object|thing|предмет|час(?:ы)?|квест|неизвестно|имя)$/i.test(clean)) return '';
  return clean;
}


const GENERIC_ITEM_WORDS = new Set([
  'key', 'item', 'object', 'thing', 'door', 'gate', 'ring', 'map', 'note', 'letter',
  'token', 'coin', 'card', 'seal', 'tool', 'ключ', 'предмет', 'дверь', 'врата', 'кольцо',
]);


const ITEM_STOPWORDS = new Set([
  'the', 'and', 'of', 'a', 'an', 'to', 'for', 'in', 'on', 'at', 'by', 'with',
  'от', 'и', 'из', 'на', 'для', 'к', 'у', 'с', 'по', 'не', 'тот', 'этот', 'эта', 'эти',
]);


export function gateSatisfiedBy(held: string[], gate: string): boolean | null {
  const tokens = gate
    .toLowerCase()
    .split(/[^a-z0-9_а-яё]+/i)
    .filter((t) => t.length >= 3 && !GENERIC_ITEM_WORDS.has(t) && !ITEM_STOPWORDS.has(t));
  if (tokens.length === 0) return null;
  const containsWord = (haystack: string, needle: string): boolean => {
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, 'u').test(haystack);
  };
  const matches = held.filter((n) => {
    const t = n.toLowerCase();
    return tokens.every((tok) => containsWord(t, tok));
  });
  if (matches.length === 0) return false;
  if (matches.length === 1) return true;
  const best = matches.reduce((acc, n) =>
    levenshteinDistance(gate.toLowerCase(), n.toLowerCase()) < levenshteinDistance(gate.toLowerCase(), acc.toLowerCase()) ? n : acc,
  );
  return matches.filter((n) => n === best).length === 1;
}


function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}


export function isQuestGateLocked(
  session: StageSessionState,
  quest: QuestItem | null | undefined,
  opts: { inventoryEnabled?: boolean } = {},
): boolean {
  if (opts.inventoryEnabled === false) return false;
  const gate = (quest?.requiresItem || '').trim();
  if (!gate) return false;
  const held = partyHeldItemNames(session);
  if (held.some((n) => n.trim().toLowerCase() === gate.toLowerCase())) return false;
  const byToken = gateSatisfiedBy(held, gate);
  if (byToken !== null) return !byToken;
  const { name } = fuzzyFindName(gate, held);
  return !name;
}


export function normalizeClockList(list: unknown): DangerClock[] {
  if (!Array.isArray(list)) return [];
  const out: DangerClock[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const c = raw as Partial<DangerClock>;
    const name = sanitizeClockName(String(c.name ?? ''));
    if (!name) continue;
    const nameKey = name.toLowerCase();
    if (seenNames.has(nameKey)) continue;
    seenNames.add(nameKey);

    const rawSegments = Number(c.segments);
    const segments = Math.max(
      CLOCK_SEGMENTS_MIN,
      Math.min(CLOCK_SEGMENTS_MAX, Number.isFinite(rawSegments) ? Math.trunc(rawSegments) : 4),
    );
    const rawFilled = Number(c.filled);
    const filled = Math.max(0, Math.min(segments, Number.isFinite(rawFilled) ? Math.trunc(rawFilled) : 0));
    const spent = filled >= segments;

    let id = typeof c.id === 'string' && c.id.trim() ? c.id.trim() : `clock_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    if (seenIds.has(id)) id = `${id}_${Math.random().toString(36).slice(2, 6)}`;
    seenIds.add(id);

    out.push({
      id,
      name,
      segments,
      filled,
      description: typeof c.description === 'string' && c.description.trim() ? c.description.trim() : undefined,
      finisher: typeof c.finisher === 'string' && c.finisher.trim() ? c.finisher.trim() : undefined,
      hidden: !!c.hidden,
      resolved: spent || !!c.resolved,
      is_active: spent ? false : c.is_active !== false,
    });
  }
  return out;
}


export function normalizeQuestList(list: unknown): QuestItem[] {
  if (!Array.isArray(list)) return [];
  const out: QuestItem[] = [];
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const q = raw as Partial<QuestItem>;
    const title = String(q.title ?? '').trim();
    if (!title) continue;
    const titleKey = title.toLowerCase();
    if (seenTitles.has(titleKey)) continue;
    seenTitles.add(titleKey);

    let id = typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `quest_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (seenIds.has(id)) id = `${id}_${Math.random().toString(36).slice(2, 6)}`;
    seenIds.add(id);

    const rawRw = q.reward && typeof q.reward === 'object' ? q.reward : undefined;
    const cleanedReward = rawRw
      ? {
          title: typeof rawRw.title === 'string' && rawRw.title.trim() ? rawRw.title.trim().slice(0, 80) : undefined,
          titleDescription: typeof rawRw.titleDescription === 'string' && rawRw.titleDescription.trim() ? rawRw.titleDescription.trim().slice(0, 200) : undefined,
          bonusStat: typeof rawRw.bonusStat === 'string' && rawRw.bonusStat.trim() ? rawRw.bonusStat.trim().slice(0, 40) : undefined,
          bonusValue: typeof rawRw.bonusValue === 'number' ? Math.max(0, Math.min(5, Math.trunc(rawRw.bonusValue))) : undefined,
          gold: typeof rawRw.gold === 'number' ? Math.max(0, Math.min(99999, Math.trunc(rawRw.gold))) : undefined,
          itemName: typeof rawRw.itemName === 'string' && rawRw.itemName.trim() ? rawRw.itemName.trim().slice(0, 80) : undefined,
        }
      : undefined;
    const hasReward = !!cleanedReward && Object.values(cleanedReward).some((v) => v !== undefined);

    const rawStatus = String(q.status || '').trim().toLowerCase();
    const status: QuestStatus =
      rawStatus === 'done' || rawStatus === 'complete' || rawStatus === 'completed'
        ? 'completed'
        : rawStatus === 'fail' || rawStatus === 'failed'
          ? 'failed'
          : 'active';
    out.push({
      id,
      title,
      status,
      description: typeof q.description === 'string' ? q.description : '',
      objectives: Array.isArray(q.objectives)
        ? q.objectives
            .filter((o) => o && typeof o.text === 'string' && o.text.trim())
            .map((o) => ({ text: o.text.trim(), completed: !!o.completed }))
            .slice(0, MAX_OBJECTIVES_LIMIT)
        : undefined,
      requiresItem: typeof q.requiresItem === 'string' && q.requiresItem.trim() ? q.requiresItem.trim() : undefined,
      reward: hasReward ? (cleanedReward as QuestReward) : undefined,
      rewardGranted: q.rewardGranted === true,
    });
  }
  return out;
}

let _manualIdSeq = 0;
function uniqueSuffix(): string {
  _manualIdSeq = (_manualIdSeq + 1) % 2147483647;
  return `${Math.random().toString(36).slice(2, 8)}${_manualIdSeq.toString(36)}`;
}

export function addClockState(
  session: StageSessionState,
  name: string,
  segments = 4,
  finisher?: string,
  description?: string,
  filled = 0,
): DangerClock | null {
  const clean = name.trim();
  if (!clean) return null;
  const rawSegments = Number.isFinite(segments) ? Math.trunc(segments) : 4;
  const segs = Math.max(CLOCK_SEGMENTS_MIN, Math.min(CLOCK_SEGMENTS_MAX, rawSegments));
  const rawFilled = Number.isFinite(filled) ? Math.trunc(filled) : 0;
  const clock: DangerClock = {
    id: `clock_${Date.now()}_${uniqueSuffix()}`,
    name: clean.slice(0, 80),
    segments: segs,
    filled: Math.max(0, Math.min(segs, rawFilled)),
    description: (description ?? '').trim() || undefined,
    finisher: (finisher ?? '').trim() || undefined,
    hidden: false,
    resolved: false,
    is_active: true,
  };
  session.activeClocks.push(clock);
  session.revision += 1;
  return clock;
}


export interface ClockStepResult {
  clock: DangerClock;
  triggered: boolean;
}

export function stepClockState(
  session: StageSessionState,
  clockId: string,
  delta: number,
  onAnnounce?: (line: string) => void,
): ClockStepResult {
  const clock = session.activeClocks.find((c) => c.id === clockId);
  if (!clock) throw new Error(`Clock ${clockId} not found`);
  if (!clock.is_active) return { clock, triggered: false };

  const prev = clock.filled;
  clock.filled = Math.max(0, Math.min(clock.segments, clock.filled + delta));
  const triggered = clock.filled >= clock.segments && delta > 0 && prev < clock.segments;
  if (triggered) {
    clock.finisher = clock.finisher?.trim() || undefined;
    clock.is_active = false;
    clock.resolved = true;
    onAnnounce?.(clock.finisher ? `CLOCK COMPLETED: "${clock.name}" — ${clock.finisher}` : `CLOCK COMPLETED: "${clock.name}"`);
  }
  session.revision += 1;
  return { clock, triggered };
}


export function resolveClockState(session: StageSessionState, clockId: string): boolean {
  const clock = session.activeClocks.find((c) => c.id === clockId);
  if (!clock || !clock.is_active) return false;
  clock.is_active = false;
  clock.resolved = true;
  session.revision += 1;
  return true;
}


export function addQuestState(session: StageSessionState, title: string, description = ''): QuestItem | null {
  const clean = title.trim();
  if (!clean) return null;
  const existing = session.activeQuests.find((q) => q.title.toLowerCase() === clean.toLowerCase());
  if (existing) return existing;
  const quest: QuestItem = {
    id: `quest_${Date.now()}_${uniqueSuffix()}`,
    title: clean.slice(0, 120),
    description: (description || '').trim(),
    status: 'active',
  };
  session.activeQuests.push(quest);
  session.revision += 1;
  return quest;
}

export function completeQuestObjective(
  session: StageSessionState,
  quest: QuestItem,
  objectiveRef?: string,
  objectiveIndex?: number,
): { completed: boolean; allDone: boolean } {
  if (!quest) return { completed: false, allDone: false };
  const list = quest.objectives || [];
  if (list.length === 0) return { completed: false, allDone: false };
  let idx = -1;
  if (typeof objectiveIndex === 'number' && Number.isFinite(objectiveIndex)) {
    if (objectiveIndex >= 0 && objectiveIndex < list.length) idx = objectiveIndex;
  }
  if (idx === -1 && objectiveRef && objectiveRef.trim()) {
    const needle = objectiveRef.trim().toLowerCase();
    idx = list.findIndex((o) => (o.text || '').trim().toLowerCase() === needle);
    if (idx === -1) {
      const { name } = fuzzyFindName(objectiveRef, list.map((o) => o.text));
      if (name) idx = list.findIndex((o) => o.text === name);
      if (idx === -1) {

        idx = list.findIndex((o) => {
          const t = (o.text || '').toLowerCase();
          return t.includes(needle) || needle.includes(t);
        });
      }
    }
  }
  if (idx === -1) return { completed: false, allDone: false };
  if (!list[idx].completed) {
    list[idx].completed = true;
    session.revision += 1;
  }
  const allDone = list.every((o) => o.completed);
  return { completed: true, allDone };
}


export function addManualLedgerEntry(session: StageSessionState, text: string, kind = 'manual'): void {
  const clean = (text || '').trim().slice(0, 300);
  if (!clean) return;
  const entry = {
    id: `ledger_man_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    turn: session.turnNumber ?? session.turnCounter,
    kind,
    text: clean,
  };
  session.ledger = [...(session.ledger || []), entry].slice(-MAX_LEDGER_LIMIT);
  session.revision += 1;
}

export type ItemEffectVerb = 'heal' | 'damage' | 'gold' | 'tracker' | 'status';

export interface ParsedItemEffect {
  verb: ItemEffectVerb;

  amount: number;

  name?: string;

  turns?: number | null;

  condition?: ParsedItemCondition;
}

function toInt(raw: string, min: number, max: number): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export const MAX_ITEM_TAGS = 8;
export const MAX_ITEM_TAG_LENGTH = 24;


export function migrateBeatStatus(status: string | undefined): BeatStatus {
  const value = String(status || '').trim().toLowerCase();
  if (value === 'reached' || value === 'done' || value === 'complete' || value === 'completed') return 'reached';
  if (value === 'skipped' || value === 'skip') return 'skipped';
  return 'active';
}


export function normalizeItemTags(raw: unknown): string[] | undefined {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,;]/)
      : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    const tag = String(entry ?? '').trim().toLowerCase().slice(0, MAX_ITEM_TAG_LENGTH);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length >= MAX_ITEM_TAGS) break;
  }
  return out.length > 0 ? out : undefined;
}


export interface ParsedItemCondition {
  kind:
    | 'status' | 'not-status' | 'tracker' | 'not-tracker'
    | 'hp-below' | 'hp-above' | 'gold-at-least'
    | 'tracker-above' | 'tracker-below' | 'tracker-zero'
    | 'quest-done' | 'quest-active' | 'quest-failed'
    | 'clock-filled' | 'clock-resolved' | 'clock-active'
    | 'fact-exists' | 'fact-missing'
    | 'turn-above'
    | 'faction-standing' | 'faction-rep-above'
    | 'ability-ready' | 'ability-unlocked'
    | 'always';
  name?: string;
  value?: number;
  standing?: FactionStanding;
}

export function parseItemCondition(raw: string): ParsedItemCondition | null {
  const t = raw.trim().toLowerCase();
  if (!t) return null;
  if (t === 'always') return { kind: 'always' };

  const hpBelow = t.match(/^(?:if|when)\s+hp\s*(?:below|under|<)\s*(-?\d+)$/);
  if (hpBelow) return { kind: 'hp-below', value: toInt(hpBelow[1], 0, 9999)! };
  const hpAbove = t.match(/^(?:if|when)\s+hp\s*(?:above|over|>)\s*(-?\d+)$/);
  if (hpAbove) return { kind: 'hp-above', value: toInt(hpAbove[1], 0, 9999)! };
  const gold = t.match(/^(?:if|when)\s+gold\s*(?:>=|at least)\s*(\d+)$/);
  if (gold) return { kind: 'gold-at-least', value: toInt(gold[1], 0, 999999)! };

  const turnAbove = t.match(/^(?:if|when)\s+turn\s+above\s+(\d+)$/);
  if (turnAbove) return { kind: 'turn-above', value: toInt(turnAbove[1], 0, 999999)! };

  const tkZero = t.match(/^(?:if|when)\s+([\w-]+)\s*(?:is\s+)?(?:zero|0)$/);
  if (tkZero) return { kind: 'tracker-zero', name: tkZero[1] };
  const tkAbove = t.match(/^(?:if|when)\s+([\w-]+)\s*(?:above|over|>=|at least)\s*(-?\d+)$/);
  if (tkAbove) return { kind: 'tracker-above', name: tkAbove[1], value: toInt(tkAbove[2], -999999, 999999)! };
  const tkBelow = t.match(/^(?:if|when)\s+([\w-]+)\s*(?:below|under|<)\s*(-?\d+)$/);
  if (tkBelow) return { kind: 'tracker-below', name: tkBelow[1], value: toInt(tkBelow[2], -999999, 999999)! };

  const facStanding = t.match(/^(?:if|when)\s+faction\s+(?:"([^"]+)"|(\S+))\s+(?:standing\s+)?(hostile|unfriendly|neutral|friendly|allied)$/);
  if (facStanding) {
    const name = (facStanding[1] || facStanding[2]).trim();
    if (name) return { kind: 'faction-standing', name, standing: facStanding[3] as FactionStanding };
  }

  const facRep = t.match(/^(?:if|when)\s+faction\s+(?:"([^"]+)"|(\S+))\s+(?:rep(?:utation)?\s*)?(?:>=|at least|>)\s*(-?\d+)$/);
  if (facRep) {
    const name = (facRep[1] || facRep[2]).trim();
    if (name) return { kind: 'faction-rep-above', name, value: toInt(facRep[3], -100, 100)! };
  }

  const abilCond = t.match(/^(?:if|when)\s+ability\s+(?:"([^"]+)"|(\S+))\s+(?:is\s+)?(ready|unlocked)$/);
  if (abilCond) {
    const name = (abilCond[1] || abilCond[2]).trim();
    if (name) return { kind: abilCond[3] === 'ready' ? 'ability-ready' : 'ability-unlocked', name };
  }

  const questCond = t.match(/^(?:if|when)\s+quest\s+(?:"([^"]+)"|(\S+))\s+(?:is\s+)?(done|completed|active|failed)$/);
  if (questCond) {
    const name = (questCond[1] || questCond[2]).trim();
    if (name) {
      return questCond[3] === 'done' || questCond[3] === 'completed'
        ? { kind: 'quest-done', name }
        : questCond[3] === 'active'
          ? { kind: 'quest-active', name }
          : { kind: 'quest-failed', name };
    }
  }
  const clockCond = t.match(/^(?:if|when)\s+clock\s+(?:"([^"]+)"|(\S+))\s+(filled|resolved|active)$/);
  if (clockCond) {
    const name = (clockCond[1] || clockCond[2]).trim();
    if (name) {
      return clockCond[3] === 'filled'
        ? { kind: 'clock-filled', name }
        : clockCond[3] === 'resolved'
          ? { kind: 'clock-resolved', name }
          : { kind: 'clock-active', name };
    }
  }
  const factCond = t.match(/^(?:if|when)\s+fact\s+(?:"([^"]+)"|(\S+))\s+(exists|missing)$/);
  if (factCond) {
    const name = (factCond[1] || factCond[2]).trim();
    if (name) return { kind: factCond[3] === 'exists' ? 'fact-exists' : 'fact-missing', name };
  }

  const tracker = t.match(/^(?:if|when)\s+(not\s+|no\s+)?(?:has\s+)?(.+?)(?:\s+tracker|\s+counter)$/);
  if (tracker) {
    const name = tracker[2].trim();
    if (name) return { kind: tracker[1] ? 'not-tracker' : 'tracker', name };
  }

  const statusTail = t.match(/^if\s+(not\s+|no\s+)?(?:has\s+|the\s+)?(.+?)(?:\s+status|\s+effect)?$/);
  if (statusTail && !/tracker|counter|hp|gold/.test(statusTail[2])) {
    const name = statusTail[2].trim();
    if (name) return { kind: statusTail[1] ? 'not-status' : 'status', name };
  }
  return null;
}


function findQuestByTitle(session: StageSessionState, title: string) {
  const quests = session.activeQuests || [];
  const { name, ambiguous } = fuzzyFindName(title, quests.map((q) => q.title));
  if (!name || ambiguous) return null;
  return quests.find((q) => q.title === name) || null;
}


function findClockByName(session: StageSessionState, name: string) {
  const clocks = session.activeClocks || [];
  const { name: found, ambiguous } = fuzzyFindName(name, clocks.map((c) => c.name));
  if (!found || ambiguous) return null;
  return clocks.find((c) => c.name === found) || null;
}


export function evaluateCondition(session: StageSessionState, cond: ParsedItemCondition | null, owner?: string | null): boolean {
  if (!cond || cond.kind === 'always') return true;
  const heroic = !owner || owner === 'hero';
  const statuses = heroic ? session.playerStatuses : session.actors?.[owner as string]?.statuses;
  const names = (statuses || []).map((s) => s.name.toLowerCase());
  const isTrackerName = (name: string): boolean => {
    const probe = name.toLowerCase();
    return (session.customResources || []).some((r) => r.id.toLowerCase() === probe || r.name.toLowerCase() === probe);
  };
  const isStatusName = (name: string): boolean => {
    const probe = name.toLowerCase().trim();
    if (!probe) return false;
    const escaped = probe.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return names.some((n) => n === probe || new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, 'u').test(n));
  };

  switch (cond.kind) {
    case 'status':
      return isTrackerName(cond.name!) ? true : isStatusName(cond.name!);
    case 'not-status':
      return isTrackerName(cond.name!) ? false : !isStatusName(cond.name!);
    case 'tracker':
      return isTrackerName(cond.name!);
    case 'not-tracker':
      return !isTrackerName(cond.name!);
    case 'hp-below': {
      const hp = heroic ? (session.resources.hp ?? 20) : session.actors?.[owner as string]?.hp ?? 0;
      return hp < (cond.value ?? 0);
    }
    case 'hp-above': {
      const hp = heroic ? (session.resources.hp ?? 20) : session.actors?.[owner as string]?.hp ?? 0;
      return hp > (cond.value ?? 0);
    }
    case 'gold-at-least':
      return (session.resources.gold ?? 0) >= (cond.value ?? 0);
    case 'tracker-zero': {
      const hit = (session.customResources || []).find(
        (r) => r.id.toLowerCase() === cond.name || r.name.toLowerCase() === cond.name,
      );
      const v = hit ? Number(hit.value ?? hit.initialValue ?? 0) : 0;
      return v === 0;
    }
    case 'tracker-above':
    case 'tracker-below': {
      const hit = (session.customResources || []).find(
        (r) => r.id.toLowerCase() === cond.name || r.name.toLowerCase() === cond.name,
      );
      const v = hit ? Number(hit.value ?? hit.initialValue ?? 0) : 0;
      return cond.kind === 'tracker-above' ? v > (cond.value ?? 0) : v < (cond.value ?? 0);
    }
    case 'quest-done':
    case 'quest-active':
    case 'quest-failed': {
      const q = findQuestByTitle(session, cond.name!);
      if (!q) return false;
      const st = q.status.toLowerCase();
      if (cond.kind === 'quest-done') return st === 'completed';
      if (cond.kind === 'quest-active') return st === 'active';
      return st === 'failed';
    }
    case 'clock-filled':
    case 'clock-resolved':
    case 'clock-active': {
      const c = findClockByName(session, cond.name!);
      if (!c) return false;
      if (cond.kind === 'clock-filled') return c.filled >= c.segments;
      if (cond.kind === 'clock-resolved') return c.resolved === true;
      return c.is_active !== false;
    }
    case 'fact-exists':
    case 'fact-missing': {
      const needle = factKey(cond.name!);
      const exists = readWorldFacts(session).some((f) => f.key === needle);
      return cond.kind === 'fact-exists' ? exists : !exists;
    }
    case 'faction-standing': {
      const faction = getFactionByIdOrName(session, cond.name!);
      const current = faction ? getFactionStanding(faction.reputation) : 'neutral';
      return isStandingAtLeast(current, cond.standing || 'neutral');
    }
    case 'faction-rep-above': {
      const faction = getFactionByIdOrName(session, cond.name!);
      const rep = faction ? (faction.reputation ?? 0) : 0;
      return rep >= (cond.value ?? 0);
    }
    case 'ability-ready': {
      const target = (cond.name || '').trim().toLowerCase();
      const ability = (session.abilities || []).find((a) => a.id.toLowerCase() === target || a.name.toLowerCase() === target);
      return !!ability && ability.unlocked !== false && (ability.currentCooldown ?? 0) <= 0;
    }
    case 'ability-unlocked': {
      const target = (cond.name || '').trim().toLowerCase();
      const ability = (session.abilities || []).find((a) => a.id.toLowerCase() === target || a.name.toLowerCase() === target);
      return !!ability && ability.unlocked !== false;
    }
    case 'turn-above':
      return (session.turnNumber ?? session.turnCounter ?? 0) > (cond.value ?? 0);
  }
}


export function itemConditionMet(session: StageSessionState, cond: ParsedItemCondition | null, owner?: string | null): boolean {
  return evaluateCondition(session, cond, owner);
}


export function itemMayCarryEffect(category: string | undefined, verb: string | undefined): boolean {
  if (!verb) return false;
  if (['consumable', 'tool', 'treasure'].includes(category || 'misc')) return true;
  return ['tracker', 'status', 'gold'].includes(verb);
}


export function parseItemEffect(raw: unknown): ParsedItemEffect | null {
  if (typeof raw !== 'string') return null;
  const text = raw.replace(/[\u2212\u2013\u2014]/g, '-').trim();
  if (!text) return null;

  const trimmed = text.replace(/\s+(?:if|when)\s*$/i, '');
  const condMatch = trimmed.match(/\s+((?:if|when)\s+.+)$/i);
  let body = trimmed;
  let condition: ParsedItemCondition | null = null;
  if (condMatch) {
    const parsedCond = parseItemCondition(condMatch[1]);
    if (parsedCond) {
      body = trimmed.slice(0, condMatch.index).trim();
      condition = parsedCond;
    }
  }

  const parts = body.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  const verb = parts[0].toLowerCase() as ItemEffectVerb;
  if (verb === 'heal' || verb === 'damage' || verb === 'gold') {
    if (parts.length !== 2) return null;
    const amount = verb === 'gold' ? toInt(parts[1], -999999, 999999) : toInt(parts[1], 0, 9999);
    if (amount === null) return null;
    return { verb, amount, condition: condition ?? undefined };
  }
  if (verb === 'tracker') {
    if (parts.length !== 3) return null;
    const amount = toInt(parts[2], -999999, 999999);
    if (amount === null || !parts[1]) return null;
    return { verb, amount, name: parts[1], condition: condition ?? undefined };
  }
  if (verb === 'status') {
    if (parts.length < 2 || parts.length > 3) return null;
    const turns = parts.length === 3 ? toInt(parts[2], 0, 999) : null;
    if (parts.length === 3 && turns === null) return null;
    return { verb, amount: 0, name: parts[1], turns, condition: condition ?? undefined };
  }
  return null;
}


export function partyHeldItemNames(session: StageSessionState): string[] {
  const names: string[] = [];
  for (const i of session.playerInventory || []) {
    if (i?.name) names.push(i.name);
  }
  for (const a of Object.values(session.actors || {})) {
    if (!a || (a as StageActorState).down || (a as StageActorState).left) continue;
    for (const i of (a as StageActorState)?.inventory || []) {
      if (i?.name) names.push(i.name);
    }
  }
  return names;
}


export function isItemGateLocked(
  session: StageSessionState,
  item: Pick<InventoryItem, 'requiresItem'> | null | undefined,
): boolean {
  const gate = (item?.requiresItem || '').trim();
  if (!gate) return false;
  const held = partyHeldItemNames(session);
  if (held.some((n) => n.trim().toLowerCase() === gate.toLowerCase())) return false;
  const byToken = gateSatisfiedBy(held, gate);
  if (byToken !== null) return !byToken;
  const { name } = fuzzyFindName(gate, held);
  return !name;
}


export function spendItemCharge(item: InventoryItem): boolean {
  if (typeof item.charges !== 'number') return true;
  if (item.charges <= 0) return false;
  item.charges -= 1;
  if (item.charges === 0 && typeof item.rechargeTurns === 'number' && item.rechargeTurns > 0) {
    item.rechargeIn = item.rechargeTurns;
  }
  return true;
}


export function tickItemCharges(list: InventoryItem[] | undefined): void {
  if (!Array.isArray(list)) return;
  for (const item of list) {
    if (typeof item.rechargeIn !== 'number' || item.rechargeIn <= 0) continue;
    item.rechargeIn -= 1;
    if (item.rechargeIn <= 0) {
      item.rechargeIn = undefined;
      if (typeof item.rechargeTurns === 'number' && item.rechargeTurns > 0) {
        item.charges = Math.min(99, (item.charges ?? 0) + 1);
      }
    }
  }
}

export function applyItemEffect(
  session: StageSessionState,
  item: Pick<InventoryItem, 'useEffect' | 'charges' | 'requiresItem'>,
  owner?: string | null,
  opts: { trackersEnabled?: boolean; healTarget?: string | null } = {},
): string | null {
  try {
    if (isItemGateLocked(session, item)) return null;
    if (typeof item?.charges === 'number' && item.charges <= 0) return null;

    const parsed = parseItemEffect(item?.useEffect);
    if (!parsed) return null;
    if (!itemConditionMet(session, parsed.condition ?? null, owner)) return null;

    const heroic = !owner || owner === 'hero';

    if (parsed.verb === 'heal' || parsed.verb === 'damage') {
      const delta = parsed.verb === 'heal' ? parsed.amount : -parsed.amount;



      const recipient = parsed.verb === 'heal' && opts.healTarget ? opts.healTarget : owner;
      const recipientHeroic = !recipient || recipient === 'hero';
      const before = recipientHeroic
        ? (session.resources.hp ?? 20)
        : session.actors?.[recipient as string]?.hp;
      const next = recipientHeroic
        ? adjustPlayerHp(session, delta)
        : adjustActorHp(session, recipient as string, delta);
      if (next === null || next === undefined || before === undefined) return null;
      const real = next - before;
      return `${real >= 0 ? '+' : ''}${real} HP`;
    }

    if (parsed.verb === 'gold') {
      const before = session.resources.gold ?? 0;
      adjustPlayerGold(session, parsed.amount);
      const real = (session.resources.gold ?? 0) - before;
      return `${real >= 0 ? '+' : ''}${real} gold`;
    }

    if (parsed.verb === 'tracker') {
      if (opts.trackersEnabled === false) return null;
      const needle = (parsed.name || '').toLowerCase();
      const hit = (session.customResources || []).find(
        (r) => r.id.toLowerCase() === needle || r.name.toLowerCase() === needle,
      );
      const targetId = hit ? hit.id : parsed.name!;
      const before = hit ? (hit.value ?? hit.initialValue ?? hit.min ?? 0) : null;
      const next = adjustCustomResource(session, targetId, parsed.amount);
      if (next === null || next === undefined) return null;
      const real = before === null ? parsed.amount : next - before;
      return `${hit ? hit.name : parsed.name} ${real >= 0 ? '+' : ''}${real}`;
    }

    if (parsed.verb === 'status') {
      const list = heroic ? session.playerStatuses : session.actors?.[owner as string]?.statuses;
      if (!Array.isArray(list)) return null;
      list.push({ name: parsed.name!, turns: parsed.turns ?? null });
      while (list.length > MAX_STATUSES_LIMIT) list.shift();
      return `status: ${parsed.name}${parsed.turns != null ? ` (${parsed.turns})` : ''}`;
    }

    return null;
  } catch {
    return null;
  }
}
