export type StageChoiceType =
  | 'encounter'
  | 'discovery'
  | 'visitor'
  | 'twist'
  | 'romance'
  | 'none';
export interface ParsedChoice {
  text: string;
  type: StageChoiceType;
}
export interface DiceTag {
  notation: string;
  dc?: number;
  label: string;
}
export interface ClockTag {
  name: string;
  delta: number;
}
export type QuestStatus = 'active' | 'completed' | 'failed';
export interface QuestTag {
  title: string;
  status: QuestStatus;
}
const CHOICE_TYPE_ALIASES: Array<[RegExp, StageChoiceType]> = [
  [/encounter|бой|сражение|атака|удар|враг|tactical|тактик/i, 'encounter'],
  [/discovery|находк|открытие|поиск|исследовать|осмотр|examine|investigate/i, 'discovery'],
  [/visitor|встреча|ответ|реакция|переговор|диалог|беседа|social|социал/i, 'visitor'],
  [/twist|твист|поворот|сюрприз|риск|gambit|гамбит|danger|опасн/i, 'twist'],
  [/romance|роман|интим|момент|нежн|флирт/i, 'romance'],
];
export function choiceTypeFromHint(hint: string): StageChoiceType {
  const h = (hint || '').trim();
  if (!h) return 'none';
  for (const [re, type] of CHOICE_TYPE_ALIASES) {
    if (re.test(h)) return type;
  }
  return 'none';
}
export function parseChoicesBlock(text: string): { clean: string; choices: ParsedChoice[] } {
  const src = text || '';
  const m = src.match(/\[(VARIANTS|CHOICES|OPTIONS|BRANCHES)\]([\s\S]*?)(?:\[\/\1\]|\[STATE\]|$)/i);
  if (!m) return { clean: src, choices: [] };
  const body = m[2] || '';
  const choices: ParsedChoice[] = [];
  for (const rawLine of body.split('\n')) {
    let line = rawLine.trim().replace(/^[-*•\d]+[.)\]]?\s*/, '').trim();
    if (!line || /^\[\/?(VARIANTS|CHOICES|OPTIONS|BRANCHES)\]$/i.test(line)) continue;
    const typeMatch = line.match(/[\(\[]\s*([A-Za-zА-Яа-яЁё\s]+)\s*[\)\]]/);
    let type: StageChoiceType = 'none';
    if (typeMatch) {
      const detected = choiceTypeFromHint(typeMatch[1]);
      if (detected !== 'none') {
        type = detected;
        const at = typeMatch.index ?? 0;
        line = (line.slice(0, at) + line.slice(at + typeMatch[0].length)).replace(/\s{2,}/g, ' ').trim();
      }
    }
    choices.push({ text: line, type });
  }
  const at = m.index ?? 0;
  const endIdx = at + m[0].length;
  const clean = (src.slice(0, at) + src.slice(endIdx)).trim();
  return { clean, choices: choices.slice(0, 4) };
}
export function parseDiceTags(text: string): { clean: string; rolls: DiceTag[] } {
  const src = text || '';
  const rolls: DiceTag[] = [];
  const clean = src
    .replace(/\[DICE\s*:([^\]]*)\]/gi, (_full, body: string) => {
      const parts = body.trim().split(/\s+/).filter(Boolean);
      const notation = parts.shift() || '';
      if (!/^\d{1,2}d{1,3}\d{1,4}([+-]\d{1,4})?$/i.test(notation)) return '';
      const match = notation.match(/^(\d{1,2})d(\d{1,4})([+-]\d{1,4})?$/i);
      if (!match) return '';
      const numDice = parseInt(match[1], 10);
      const numSides = parseInt(match[2], 10);
      if (numDice < 1 || numDice > 20 || numSides < 2 || numSides > 1000) return '';
      let dc: number | undefined;
      const labelParts: string[] = [];
      for (const p of parts) {
        const dcMatch = dc === undefined && p.match(/^(?:vs|dc|сл)?[:=]?(\d{1,2})$/i);
        const n = dcMatch ? parseInt(dcMatch[1], 10) : NaN;
        if (dcMatch && n >= 1 && n <= 40 && !/[A-Za-zА-Яа-яЁё]/.test(p)) {
          dc = n;
          continue;
        }
        if (/^(vs|сл|dc)$/i.test(p)) continue;
        labelParts.push(p);
      }
      rolls.push({ notation, dc, label: labelParts.join(' ') });
      return '';
    })
    .trim();
  return { clean, rolls };
}
export function parseClockTags(text: string): { clean: string; updates: ClockTag[] } {
  const src = text || '';
  const updates: ClockTag[] = [];
  const clean = src
    .replace(/\[CLOCK\s*:([^\]]*)\]/gi, (_full, body: string) => {
      const m = body.trim().match(/^(.*?)([+-]\d{1,2})\s*$/);
      if (!m) return '';
      const name = m[1].trim();
      const delta = parseInt(m[2], 10);
      if (!name || !Number.isFinite(delta) || delta === 0) return '';
      updates.push({ name, delta: Math.max(-12, Math.min(12, delta)) });
      return '';
    })
    .trim();
  return { clean, updates };
}
export function parseQuestTags(text: string): { clean: string; updates: QuestTag[] } {
  const src = text || '';
  const updates: QuestTag[] = [];
  const clean = src
    .replace(/\[QUEST\s*:([^\]]*)\]/gi, (_full, body: string) => {
      const m = body.trim().match(/^(.*?)=(.+)$/);
      if (!m) return '';
      const title = m[1].trim();
      const raw = m[2].trim().toLowerCase();
      const status: QuestStatus | null =
        /^(done|complete|completed|выполн|готов|сделан)/.test(raw) ? 'completed'
        : /^(fail|failed|провал|неудач)/.test(raw) ? 'failed'
        : /^(active|актив|текущ|продолж)/.test(raw) ? 'active'
        : null;
      if (!title || !status) return '';
      updates.push({ title, status });
      return '';
    })
    .trim();
  return { clean, updates };
}
const TIME_ALIASES: Array<[RegExp, string]> = [
  [/^(morning|утр)/i, 'Morning'],
  [/^(day|день|дня|днём|днем)/i, 'Day'],
  [/^(evening|dusk|вечер|сумерк)/i, 'Evening'],
  [/^(night|ночь|ночью)/i, 'Night'],
];
export function normalizeTimeOfDay(raw: string): string | null {
  const t = (raw || '').trim();
  if (!t) return null;
  for (const [re, canonical] of TIME_ALIASES) {
    if (re.test(t)) return canonical;
  }
  return null;
}
export function parsePlaceTags(text: string): {
  clean: string;
  location?: string;
  timeOfDay?: string;
} {
  const src = text || '';
  let location: string | undefined;
  let timeOfDay: string | undefined;
  let clean = src.replace(/\[LOCATION\s*:([^\]]*)\]/gi, (_full, body: string) => {
    const v = body.trim();
    if (v) location = v.slice(0, 120);
    return '';
  });
  clean = clean
    .replace(/\[TIME\s*:([^\]]*)\]/gi, (_full, body: string) => {
      const v = normalizeTimeOfDay(body);
      if (v) timeOfDay = v;
      return '';
    })
    .trim();
  return { clean, location, timeOfDay };
}
export function stripStageTags(text: string): string {
  return (text || '')
    .replace(/\[(VARIANTS|CHOICES|OPTIONS|BRANCHES)\][\s\S]*?(\[\/\1\]|\[STATE\]|$)/gi, '')
    .replace(/\[STATE\][\s\S]*?(\[\/STATE\]|$)/gi, '')
    .replace(/\[(DICE|CLOCK|QUEST|LOCATION|TIME|WEATHER|MOVE|ENTER|EXIT|NPC|NPC-LEAVE|ITEM|STATUS|STATUS-CLEAR|HP|GOLD|SKILL|VAR|RELATION)\s*:[^\]]*\]/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
function fuzzyNameMatch(candidate: string, known: string[]): string | null {
  const c = (candidate || '').trim().toLowerCase();
  if (!c) return null;
  const exact = known.filter((n) => (n || '').trim().toLowerCase() === c);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;
  const prefix = known.filter((n) => {
    const k = (n || '').trim().toLowerCase();
    return k && (k.startsWith(c) || c.startsWith(k));
  });
  if (prefix.length === 1) return prefix[0];
  return null;
}
export function splitActor(body: string, names: string[]): { actor: string | null; rest: string } {
  const src = (body || '').trim();
  const dot = src.match(/^([^.:]+)[.:]\s*(.+)$/);
  if (dot) {
    const hit = fuzzyNameMatch(dot[1], names);
    if (hit) return { actor: hit, rest: dot[2].trim() };
  }
  const sp = src.match(/^(\S+)\s+([+-].*|=.*)$/);
  if (sp) {
    const hit = fuzzyNameMatch(sp[1], names);
    if (hit) return { actor: hit, rest: sp[2].trim() };
  }
  return { actor: null, rest: src };
}
export interface HpTag {
  actor: string | null;
  delta: number;
}
function parseSignedInt(s: string): number | null {
  const m = s.trim().match(/^([+-])\s*(\d{1,4})$/);
  if (!m) return null;
  const n = parseInt(m[2], 10) * (m[1] === '-' ? -1 : 1);
  return Number.isFinite(n) ? n : null;
}
export function parseHpTags(
  text: string,
  names: string[]
): { clean: string; hp: HpTag[]; gold: number[] } {
  const src = text || '';
  const hp: HpTag[] = [];
  const gold: number[] = [];
  const clean = src
    .replace(/\[(HP|GOLD)\s*:([^\]]*)\]/gi, (_full, kind: string, body: string) => {
      const upper = kind.toUpperCase();
      if (upper === 'GOLD') {
        const n = parseSignedInt(body);
        if (n !== null && n !== 0) gold.push(Math.max(-500, Math.min(500, n)));
        return '';
      }
      const { actor, rest } = splitActor(body, names);
      const n = parseSignedInt(rest);
      if (n === null || n === 0) return '';
      hp.push({ actor, delta: Math.max(-50, Math.min(50, n)) });
      return '';
    })
    .trim();
  return { clean, hp, gold };
}
export interface StatusTag {
  actor: string | null;
  name: string;
  turns: number | null;
  clear: boolean;
}
export function parseStatusTags(
  text: string,
  names: string[]
): { clean: string; updates: StatusTag[] } {
  const src = text || '';
  const updates: StatusTag[] = [];
  const clean = src
    .replace(/\[(STATUS(?:-CLEAR)?)\s*:([^\]]*)\]/gi, (_full, kind: string, body: string) => {
      const clear = /clear/i.test(kind);
      const { actor, rest } = splitActor(body, names);
      const m = rest.match(/^(.*?)(?:\s+(\d{1,2}))?\s*$/);
      const name = (m?.[1] || '').trim().slice(0, 60);
      if (!name) return '';
      const turns = m?.[2] ? Math.max(1, Math.min(99, parseInt(m[2], 10))) : null;
      updates.push({ actor, name, turns, clear });
      return '';
    })
    .trim();
  return { clean, updates };
}
export interface SkillTag {
  actor: string | null;
  skill: string;
  delta: number;
}
export function parseSkillTags(
  text: string,
  names: string[]
): { clean: string; updates: SkillTag[] } {
  const src = text || '';
  const updates: SkillTag[] = [];
  const clean = src
    .replace(/\[SKILL\s*:([^\]]*)\]/gi, (_full, body: string) => {
      const { actor, rest } = splitActor(body, names);
      const m = rest.match(/^(.*?)([+-]\s*\d{1,2})\s*$/);
      if (!m) return '';
      const skill = m[1].trim().toLowerCase().slice(0, 40);
      const delta = parseSignedInt(m[2]);
      if (!skill || delta === null || delta === 0) return '';
      updates.push({ actor, skill, delta: Math.max(-10, Math.min(10, delta)) });
      return '';
    })
    .trim();
  return { clean, updates };
}
export type ItemCategory = 'weapon' | 'armor' | 'tool' | 'consumable' | 'key' | 'treasure' | 'quest' | 'misc';
export interface ItemTag {
  actor: string | null;
  name: string;
  qty: number;
  take: boolean;
  category?: ItemCategory;
}
const ITEM_CATEGORIES: ItemCategory[] = ['weapon', 'armor', 'tool', 'consumable', 'key', 'treasure', 'quest', 'misc'];
export function parseItemTags(
  text: string,
  names: string[]
): { clean: string; updates: ItemTag[] } {
  const src = text || '';
  const updates: ItemTag[] = [];
  const clean = src
    .replace(/\[ITEM\s*:([^\]]*)\]/gi, (_full, body: string) => {
      let rest = body.trim();
      let actor: string | null = null;
      const sp = splitActor(rest, names);
      actor = sp.actor;
      rest = sp.rest;
      let category: ItemCategory | undefined;
      const catMatch = rest.match(/\[([A-Za-z]+)\]\s*$/);
      if (catMatch) {
        const c = catMatch[1].toLowerCase() as ItemCategory;
        if ((ITEM_CATEGORIES as string[]).includes(c)) category = c;
        rest = rest.slice(0, catMatch.index).trim();
      }
      const m = rest.match(/^([+-])\s*(.+?)(?:\s+[x×]\s*(\d{1,3}))?\s*$/i);
      if (!m) return '';
      const name = m[2].trim().slice(0, 80);
      if (!name) return '';
      const qty = m[3] ? Math.max(1, Math.min(99, parseInt(m[3], 10))) : 1;
      updates.push({ actor, name, qty, take: m[1] === '-', category });
      return '';
    })
    .trim();
  return { clean, updates };
}
export interface MoveTag {
  actor: string;
  zone: string;
  mode: 'move' | 'enter' | 'exit';
}
export function parseMoveTags(
  text: string,
  names: string[]
): { clean: string; moves: MoveTag[] } {
  const src = text || '';
  const moves: MoveTag[] = [];
  const clean = src
    .replace(/\[(MOVE|ENTER|EXIT)\s*:([^\]]*)\]/gi, (_full, kind: string, body: string) => {
      const mode = /^enter/i.test(kind) ? 'enter' : /^exit/i.test(kind) ? 'exit' : 'move';
      const parts = body.split(/→|->/).map((s) => s.trim());
      const actorHit = fuzzyNameMatch(parts[0] || '', names);
      if (!actorHit) return '';
      const zone = mode === 'exit' ? '' : (parts[1] || '').slice(0, 120);
      if (mode !== 'exit' && !zone) return '';
      moves.push({ actor: actorHit, zone, mode });
      return '';
    })
    .trim();
  return { clean, moves };
}
export interface RelationTag {
  from: string;
  to: string;
  delta: number;
}
export function parseRelationTags(
  text: string,
  names: string[]
): { clean: string; updates: RelationTag[] } {
  const src = text || '';
  const updates: RelationTag[] = [];
  const clean = src
    .replace(/\[RELATION\s*:([^\]]*)\]/gi, (_full, body: string) => {
      const m = body.match(/^(.*?)(?:→|->)(.*?)([+-]\s*\d{1,2})\s*$/);
      if (!m) return '';
      const from = fuzzyNameMatch(m[1], names);
      const to = fuzzyNameMatch(m[2], names);
      const delta = parseSignedInt(m[3]);
      if (!from || !to || delta === null || delta === 0) return '';
      updates.push({ from, to, delta: Math.max(-5, Math.min(5, delta)) });
      return '';
    })
    .trim();
  return { clean, updates };
}
export interface VarTag {
  actor: string;
  variable: string;
  mode: 'delta' | 'set';
  value: string | number;
}
export function parseVarTags(
  text: string,
  names: string[]
): { clean: string; updates: VarTag[] } {
  const src = text || '';
  const updates: VarTag[] = [];
  const clean = src
    .replace(/\[VAR\s*:([^\]]*)\]/gi, (_full, body: string) => {
      const { actor, rest } = splitActor(body, names);
      if (!actor) return '';
      const m = rest.match(/^([A-Za-zА-Яа-яЁё_][\w]*)\s*([+-]\s*\d+|=)\s*(.*)$/);
      if (!m) return '';
      const variable = m[1];
      if (/^[+-]/.test(m[2])) {
        const n = parseSignedInt(m[2] + (m[3] || ''));
        if (n === null) return '';
        updates.push({ actor, variable, mode: 'delta', value: n });
      } else {
        updates.push({ actor, variable, mode: 'set', value: (m[3] || '').trim().slice(0, 200) });
      }
      return '';
    })
    .trim();
  return { clean, updates };
}
export interface NpcTag {
  name: string;
  archetype: string;
  personality: string;
}
export function parseNpcTags(text: string): {
  clean: string;
  spawns: NpcTag[];
  leaves: string[];
} {
  const src = text || '';
  const spawns: NpcTag[] = [];
  const leaves: string[] = [];
  let clean = src.replace(/\[NPC\s*:([^\]]*)\]/gi, (_full, body: string) => {
    const parts = body.split('|').map((s) => s.trim());
    const name = (parts[0] || '').slice(0, 60);
    if (!name) return '';
    spawns.push({ name, archetype: (parts[1] || '').slice(0, 80), personality: (parts[2] || '').slice(0, 300) });
    return '';
  });
  clean = clean
    .replace(/\[NPC-LEAVE\s*:([^\]]*)\]/gi, (_full, body: string) => {
      const name = body.trim().slice(0, 60);
      if (name) leaves.push(name);
      return '';
    })
    .trim();
  return { clean, spawns, leaves };
}
export function parseWeatherTag(text: string): { clean: string; weather?: string } {
  const src = text || '';
  let weather: string | undefined;
  const clean = src
    .replace(/\[WEATHER\s*:([^\]]*)\]/gi, (_full, body: string) => {
      const v = body.trim().slice(0, 60);
      if (v) weather = v;
      return '';
    })
    .trim();
  return { clean, weather };
}
export type DiagLevel = 'info' | 'warn' | 'error';
export type DiagCode =
  | 'PARSE_UNKNOWN_VERB'
  | 'PARSE_BAD_ARGS'
  | 'VERB_DISABLED'
  | 'TRUNCATED_OUTPUT'
  | 'CLOCK_NOT_FOUND'
  | 'QUEST_NOT_FOUND'
  | 'ITEM_NOT_FOUND'
  | 'ACTOR_NOT_FOUND'
  | 'STAT_UNKNOWN'
  | 'AMBIGUOUS'
  | 'CLAMPED'
  | 'NPC_CAP_REACHED'
  | 'CLOCK_ARCHIVED'
  | 'CLOCK_CAP_REACHED'
  | 'QUEST_ARCHIVED'
  | 'QUEST_CAP_REACHED'
  | 'EFFECT_TRACKER_UNKNOWN'
  | 'EFFECT_CATEGORY_INVALID'
  | 'EFFECT_STEP_CONFLICT'
  | 'QUEST_GATE_LOCKED'
  | 'QUEST_ITEM_PROTECTED'
  | 'NPC_ARCHIVED'
  | 'NPC_ROSTER_CAP'
  | 'THREAT_NOT_FOUND'
  | 'THREAT_CAP_REACHED'
  | 'MODULE_DISABLED'
  | 'SPINE_BEAT_BLOCKED'
  | 'SPINE_CONDITION_INVALID'
  | 'BEAT_NONE'
  | 'FACT_ARCHIVED'
  | 'GOLD_INSUFFICIENT'
  | 'EFFECT_ALREADY_APPLIED'
  | 'ITEM_GATE_LOCKED'
  | 'ITEM_NO_CHARGES'
  | 'ITEM_NAME_INVALID'
  | 'VARIANTS_TRIMMED'
  | 'CHECK_IGNORED'
  | 'MIGRATION_LOSSY'
  | 'VAR_NOT_FOUND'
  | 'CLOCK_STEP_FAILED'
  | 'CLOCK_FILLED_FAILFORWARD'
  | 'QUEST_STATUS_NORMALIZED'
  | 'QUEST_STATUS_INVALID'
  | 'QUEST_OBJECTIVE_NOT_FOUND'
  | 'COMMAND_FAILED'
  | 'ACTOR_TURN_FAILED'
  | 'ARBITER_JSON_INVALID'
  | 'ARBITER_CMD_SKIPPED'
  | 'ARBITER_TOP_LEVEL_CHECK_IGNORED';
export interface Diagnostic {
  id: string;
  turn: number;
  level: DiagLevel;
  code: DiagCode;
  message: string;
  raw?: string;
  toast: boolean;
}
let diagCounter = 0;
export function makeDiagnostic(
  turn: number,
  level: DiagLevel,
  code: DiagCode,
  message: string,
  raw?: string,
  toast = false,
): Diagnostic {
  diagCounter += 1;
  return { id: `diag_${Date.now()}_${diagCounter}_${Math.random().toString(36).slice(2, 6)}`, turn, level, code, message, raw, toast };
}

import {
  stageDiagTable,
  fillDiagTemplate,
  type StageDiagTemplates,
} from '../i18n/stage_diag';
import type { EquipmentSlot } from '../stage/schema/contracts';


const EXPECTED: Record<string, string> = {
  line: 'verb <args>',
  hp: 'hp ±N',
  gold: 'gold ±N',
  item: 'item +/-Name [xN] [category]',
  clock: 'clock "Name" ±N',
  newclock: 'new clock "Name" segments | finisher',
  resolveclock: 'resolve clock "Exact Clock Name"',
  beat: 'beat reach|skip ["Exact Milestone Text"]',
  quest: 'quest "Title = done|fail|active"',
  newquest: 'new quest "Title | description"',
  loc: 'loc <place>',
  time: 'time <morning|day|evening|night>',
  fact: 'fact key = value',
  factdel: 'fact- key',
  check: 'check Stat DC | reason',
  status: 'status [Name.]effect [turns]',
  skill: 'skill [Name.]skill ±N',
  rel: 'rel A→B ±N',
  npc: 'npc Name | archetype | personality',
  npcdel: 'npc- Name',
  move: 'move Name = zone',
  weather: 'weather <text>',
  var: 'var Name.variable ±N',
  fate: 'fate <event text>',
};


export function normalizeName(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/["'«»„“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const cur = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = cur;
    }
  }
  return dp[n];
}


export function fuzzyFindName(
  query: string,
  known: string[],
): { name: string | null; ambiguous: boolean } {
  const q = normalizeName(query);
  if (!q) return { name: null, ambiguous: false };
  const normKnown = known
    .map((n) => ({ raw: n, norm: normalizeName(n) }))
    .filter((k) => k.norm);
  if (normKnown.length === 0) return { name: null, ambiguous: false };
  const exact = normKnown.filter((k) => k.norm === q);
  if (exact.length === 1) return { name: exact[0].raw, ambiguous: false };
  if (exact.length > 1) return { name: null, ambiguous: true };
  const prefix = normKnown.filter((k) => k.norm.startsWith(q) || q.startsWith(k.norm));
  if (prefix.length === 1) return { name: prefix[0].raw, ambiguous: false };
  if (prefix.length > 1) return { name: null, ambiguous: true };
  const qTokens = q.split(' ').filter(Boolean);
  const tokenHits = normKnown.filter((k) => qTokens.some((t) => t.length >= 3 && k.norm.includes(t)));
  if (tokenHits.length === 1) return { name: tokenHits[0].raw, ambiguous: false };
  if (tokenHits.length > 1) return { name: null, ambiguous: true };
  let best: { raw: string; d: number } | null = null;
  let bestCount = 0;
  for (const k of normKnown) {
    const d = levenshtein(q, k.norm);
    if (d <= 2 && (best === null || d < best.d)) {
      best = { raw: k.raw, d };
      bestCount = 1;
    } else if (best !== null && d === best.d && d <= 2) {
      bestCount += 1;
    }
  }
  if (best && bestCount === 1) return { name: best.raw, ambiguous: false };
  if (best) return { name: null, ambiguous: true };
  const legacy = fuzzyNameMatch(query, known);
  return { name: legacy, ambiguous: false };
}

export type StateVerb =
  | 'hp' | 'item' | 'clock' | 'newclock' | 'resolveclock'
  | 'quest' | 'newquest'
  | 'loc' | 'time' | 'fact' | 'factdel' | 'check'
  | 'gold' | 'status' | 'skill' | 'rel' | 'npc' | 'npcdel'
  | 'move' | 'weather' | 'var' | 'fate'
  | 'beat'
  | 'faction' | 'ability' | 'zone_alert'
  | 'threat' | 'strike' | 'fell'
  | 'newzone';

export type OptionalVerb = 'gold' | 'status' | 'skill' | 'rel' | 'npc' | 'npcdel' | 'move' | 'weather' | 'var' | 'faction' | 'ability' | 'zone_alert';

export interface StateCommand {
  verb: StateVerb;
  raw: string;
  actor?: string | null;
  name?: string;
  delta?: number;
  qty?: number;
  take?: boolean;
  category?: ItemCategory;
  status?: QuestStatus;
  title?: string;
  description?: string;
  useEffect?: string;
  tags?: string[];
  slot?: EquipmentSlot;
  requiresItem?: string;
  charges?: number;
  rechargeTurns?: number;
  soak?: number;
  grants?: string;
  damage?: string;
  segments?: number;
  finisher?: string;
  key?: string;
  value?: string;
  stat?: string;
  dc?: number;
  dcWord?: 'easy' | 'normal' | 'hard';
  reason?: string;
  zone?: string;
  mode?: 'move' | 'exit' | 'unlock';
  variable?: string;
  varMode?: 'delta' | 'set';
  turns?: number | null;
  clear?: boolean;
  beatAction?: 'reach' | 'skip';
  factionId?: string;
  factionDelta?: number;
  factionSet?: string | number;
  factionReason?: string;
  factionA?: string;
  factionB?: string;
  diplomacyStatus?: string;
  abilityId?: string;
  abilityAction?: 'use' | 'unlock' | 'cooldown' | 'create';
  abilityDescription?: string;
  abilityCategory?: string;
  abilityCooldown?: number;
  abilityEffect?: string;
  abilityEffectType?: string;
  abilityEffectValue?: number | string;
  abilityCostHp?: number;
  abilityCostGold?: number;
  zoneAlert?: string;
  zoneType?: string;
  zoneFrom?: string;
  zoneBg?: string;
  zoneThreat?: string;
  threatHp?: number;
  threatNote?: string;
  rewardTitle?: string;
  rewardTitleDescription?: string;
  rewardBonusStat?: string;
  rewardBonusValue?: number;
  rewardGold?: number;
  rewardItem?: string;

  objective?: string;
  objectives?: Array<string | { text?: string; completed?: boolean }>;
  objectiveIndex?: number;
}

export function normalizeQuestStatus(raw: unknown): QuestStatus | null {
  const t = String(raw ?? '').trim().toLowerCase();
  if (!t) return null;
  if (/^(completed|complete|done|finish|finished|close|closed|resolved|выполн|готов|сделан|заверш|закрыт)/.test(t)) return 'completed';
  if (/^(failed|fail|fell|lost|провал|неудач|проигр|провален)/.test(t)) return 'failed';
  if (/^(active|act|progress|continue|ongoing|открыт|актив|текущ|продолж)/.test(t)) return 'active';
  return null;
}

const VERB_ALIASES: Array<{ verbs: StateVerb[]; re: RegExp }> = [
  { verbs: ['beat'], re: /^(beat|бит|веха|этап)$/i },
  { verbs: ['newclock'], re: /^(new[\s_-]?clock|новая?\s*часы|новые?\s*часы|часы[\s_-]?new)$/i },
  { verbs: ['resolveclock'], re: /^(resolve[\s_-]?clock|resolve[\s_-]?danger|закрыть[\s_-]?час|час[\s_-]?закрыт)$/i },
  { verbs: ['newquest'], re: /^(new[\s_-]?quest|новый?\s*квест)$/i },
  { verbs: ['hp'], re: /^(hp|хп|здоровье)$/i },
  { verbs: ['item'], re: /^(item|предмет|инвентарь)$/i },
  { verbs: ['clock'], re: /^(clock|часы)$/i },
  { verbs: ['quest'], re: /^(quest|квест)$/i },
  { verbs: ['loc'], re: /^(loc|location|локация|место)$/i },
  { verbs: ['time'], re: /^(time|время)$/i },
  { verbs: ['fact'], re: /^(fact|факт)$/i },
  { verbs: ['factdel'], re: /^(fact[\s_-]?del|fact-|факт-)$/i },
  { verbs: ['check'], re: /^(check|проверка|бросок)$/i },
  { verbs: ['gold'], re: /^(gold|золото)$/i },
  { verbs: ['status'], re: /^(status|статус)$/i },
  { verbs: ['skill'], re: /^(skill|навык)$/i },
  { verbs: ['rel'], re: /^(rel|relation|отношение|отнош)$/i },
  { verbs: ['npc'], re: /^(npc|нпс|нпц|персонаж)$/i },
  { verbs: ['npcdel'], re: /^(npc[\s_-]?del|npc-|нпс-)$/i },
  { verbs: ['move'], re: /^(move|переместить|движение)$/i },
  { verbs: ['weather'], re: /^(weather|погода)$/i },
  { verbs: ['var'], re: /^(var|переменная)$/i },
  { verbs: ['fate'], re: /^(fate|судьба)$/i },
  { verbs: ['newzone'], re: /^(new[\s_-]?zone|новая?\s*локация|новые?\s*локации|зона[\s_-]?new)$/i },
  { verbs: ['threat'], re: /^(threat|угроза)$/i },
  { verbs: ['strike'], re: /^(strike|удар|ударить|урон)$/i },
  { verbs: ['fell'], re: /^(fell|повержен\w*|добить)$/i },
];

function resolveVerb(word: string): StateVerb | null {
  const w = (word || '').trim();
  if (!w) return null;
  for (const { verbs, re } of VERB_ALIASES) {
    if (re.test(w)) return verbs[0];
  }
  return null;
}

const CORE_VERBS: StateVerb[] = ['hp', 'item', 'clock', 'newclock', 'resolveclock', 'quest', 'newquest', 'loc', 'time', 'fact', 'factdel', 'check'];
const ADV_VERB_OF: Record<string, OptionalVerb> = {
  gold: 'gold', status: 'status', skill: 'skill', rel: 'rel',
  npc: 'npc', npcdel: 'npc', move: 'move', weather: 'weather', var: 'var',
  faction: 'faction', ability: 'ability', zone_alert: 'zone_alert',
};

export interface StateParseOptions {
  turn?: number;
  actorNames?: string[];
  optionalVerbs?: OptionalVerb[];
  diceEnabled?: boolean;
}


const MAX_STATE_BLOCK_LINES = 50;

export function parseStateBlock(text: string): { clean: string; block: string | null; truncated: boolean } {
  const src = text || '';
  const open = src.search(/\[STATE\]/i);
  if (open === -1) return { clean: src, block: null, truncated: false };
  const afterOpen = open + '[STATE]'.length;
  const closeMatch = src.slice(afterOpen).search(/\[\/STATE\]/i);
  const variantsAt = src.slice(afterOpen).search(/\[VARIANTS\]/i);
  if (closeMatch !== -1 && (variantsAt === -1 || closeMatch < variantsAt)) {
    const block = src.slice(afterOpen, afterOpen + closeMatch);
    const clean = (src.slice(0, open) + src.slice(afterOpen + closeMatch + '[/STATE]'.length)).trim();
    return { clean, block, truncated: false };
  }
  let end = variantsAt !== -1 ? afterOpen + variantsAt : src.length;
  let block = src.slice(afterOpen, end);
  const lines = block.split('\n');
  if (lines.length > MAX_STATE_BLOCK_LINES) {
    block = lines.slice(0, MAX_STATE_BLOCK_LINES).join('\n');
    end = afterOpen + block.length;
  }
  const clean = (src.slice(0, open) + src.slice(end)).trim();
  return { clean, block, truncated: true };
}


export function normalizeStateLine(line: string): string {
  return (line || '')
    .replace(/[“”„«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[−–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function clampNum(n: number, lo: number, hi: number): { v: number; clamped: boolean } {
  if (n < lo) return { v: lo, clamped: true };
  if (n > hi) return { v: hi, clamped: true };
  return { v: n, clamped: false };
}


export function parseStateLine(
  input: string,
  opts: StateParseOptions = {},
): { cmd: StateCommand | null; diagnostics: Diagnostic[] } {
  const turn = opts.turn ?? 0;
  const D: StageDiagTemplates = stageDiagTable();
  const bad = (verb: string, got: string): string =>
    fillDiagTemplate(D.badArgs, { expected: EXPECTED[verb] || EXPECTED.line, got });
  const diagnostics: Diagnostic[] = [];
  const line = normalizeStateLine(input.replace(/^[-*•\d]+[.)\]]?\s*/, ''));
  if (!line) return { cmd: null, diagnostics };
  const sp = line.match(/^(\S+)\s*(.*)$/);
  if (!sp) {
    diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', `Не понял строку состояния: ${line}`, line));
    return { cmd: null, diagnostics };
  }
  let verbWord = sp[1];
  let args = (sp[2] || '').trim();
  const twoWord = args.match(/^(\S+)\s*(.*)$/);
  if (/^(new|resolve|закрыть|новая?|новый|новые)$/i.test(verbWord) && twoWord) {
    const joined = `${verbWord} ${twoWord[1]}`;
    const resolved = resolveVerb(joined);
    if (resolved) {
      verbWord = joined;
      args = (twoWord[2] || '').trim();
    }
  }
  const verb = resolveVerb(verbWord);
  if (!verb) {
    diagnostics.push(makeDiagnostic(turn, 'info', 'PARSE_UNKNOWN_VERB', fillDiagTemplate(D.unknownVerb, { verb: sp[1] }), line));
    return { cmd: null, diagnostics };
  }
  const adv = ADV_VERB_OF[verb];
  if (adv && opts.optionalVerbs && !opts.optionalVerbs.includes(adv)) {
    diagnostics.push(makeDiagnostic(turn, 'info', 'VERB_DISABLED', fillDiagTemplate(D.disabled, { verb }), line));
    return { cmd: null, diagnostics };
  }
  const names = opts.actorNames || [];

  const actorDelta = (body: string): { actor: string | null; delta: number | null; ambiguous: boolean } => {
    const m = body.match(/^(.*?)([+-]\s*\d{1,3})\s*$/);
    if (!m) return { actor: null, delta: null, ambiguous: false };
    const left = m[1].trim();
    const delta = parseSignedInt(m[2]);
    if (!left) return { actor: null, delta, ambiguous: false };
    const found = fuzzyFindName(left, names);
    if (found.ambiguous) return { actor: null, delta: null, ambiguous: true };
    return { actor: found.name, delta, ambiguous: false };
  };

  switch (verb) {
    case 'hp': {
      const { actor, delta, ambiguous } = actorDelta(args);
      if (ambiguous) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'AMBIGUOUS', fillDiagTemplate(D.ambiguous, { detail: args }), line, true));
        return { cmd: null, diagnostics };
      }
      if (delta === null || delta === 0) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('hp', args), line));
        return { cmd: null, diagnostics };
      }
      const { v, clamped } = clampNum(delta, -50, 50);
      if (clamped) diagnostics.push(makeDiagnostic(turn, 'info', 'CLAMPED', fillDiagTemplate(D.clamped, { detail: `${delta} → ${v}` }), line));
      return { cmd: { verb, raw: line, actor, delta: v }, diagnostics };
    }
    case 'gold': {
      const delta = parseSignedInt(args);
      if (delta === null || delta === 0) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('gold', args), line));
        return { cmd: null, diagnostics };
      }
      const { v, clamped } = clampNum(delta, -500, 500);
      if (clamped) diagnostics.push(makeDiagnostic(turn, 'info', 'CLAMPED', fillDiagTemplate(D.clamped, { detail: `${delta} → ${v}` }), line));
      return { cmd: { verb, raw: line, delta: v }, diagnostics };
    }
    case 'item': {
      const m = args.match(/^([+-])\s*(.+?)(?:\s+[x×]\s*(\d{1,3}))?(?:\s*\[([A-Za-z]+)\])?\s*$/i);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('item', args), line));
        return { cmd: null, diagnostics };
      }
      let name = m[2].trim();
      let actor: string | null = null;
      const first = name.split(/\s+/)[0];
      if (first && names.length > 0) {
        const found = fuzzyFindName(first, names);
        if (!found.ambiguous && found.name) {
          const rest = name.slice(first.length).trim();
          if (/^[+-]/.test(rest)) {
            actor = found.name;
            const m2 = rest.match(/^([+-])\s*(.+?)(?:\s+[x×]\s*(\d{1,3}))?\s*$/);
            if (!m2) {
              diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', `item: ${args}`, line));
              return { cmd: null, diagnostics };
            }
            return finishItem(m2[1] === '-', m2[2], m2[3], m[4]);
          }
        } else if (found.ambiguous) {
          diagnostics.push(makeDiagnostic(turn, 'warn', 'AMBIGUOUS', fillDiagTemplate(D.ambiguous, { detail: args }), line, true));
          return { cmd: null, diagnostics };
        }
      }
      return finishItem(m[1] === '-', name, m[3], m[4]);
      function finishItem(take: boolean, rawName: string, qtyRaw: string | undefined, catRaw: string | undefined) {
        const cleanName = rawName.trim().slice(0, 80);
        if (!cleanName) {
          diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('item', args), line));
          return { cmd: null as StateCommand | null, diagnostics };
        }
        const qty = qtyRaw ? Math.max(1, Math.min(99, parseInt(qtyRaw, 10))) : 1;
        let category: ItemCategory | undefined;
        if (catRaw) {
          const c = catRaw.toLowerCase() as ItemCategory;
          if ((ITEM_CATEGORIES as string[]).includes(c)) category = c;
        }
        return { cmd: { verb, raw: line, actor, name: cleanName, qty, take, category } as StateCommand, diagnostics };
      }
    }
    case 'clock': {
      const m = args.match(/^(.*?)([+-]\s*\d{1,2})\s*$/);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('clock', args), line));
        return { cmd: null, diagnostics };
      }
      const delta = parseSignedInt(m[2]);
      if (delta === null || delta === 0) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', `clock: ${args}`, line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, name: m[1].trim().slice(0, 80), delta }, diagnostics };
    }
    case 'resolveclock': {
      const name = args.split('|')[0].trim();
      if (!name) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('resolveclock', args), line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, name: name.slice(0, 80) }, diagnostics };
    }
    case 'beat': {
      const m = args.match(/^(reach|skip|done|complete|пройден|достигнут|пропустить)\s*(.*)$/i);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('beat', args), line));
        return { cmd: null, diagnostics };
      }
      const action: 'reach' | 'skip' = /^(skip|пропустить)$/i.test(m[1]) ? 'skip' : 'reach';
      const raw = m[2].trim().replace(/^["'«](.*)["'»]$/s, '$1').trim();
      return { cmd: { verb, raw: line, beatAction: action, name: raw ? raw.slice(0, 200) : undefined }, diagnostics };
    }
    case 'newclock': {
      const parts = args.split('|').map((s) => s.trim());
      const head = parts[0] || '';
      const m = head.match(/^(.*?)\s+(\d{1,2})\s*$/);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('newclock', args), line));
        return { cmd: null, diagnostics };
      }
      const segments = Math.max(2, Math.min(12, parseInt(m[2], 10)));
      return {
        cmd: { verb, raw: line, name: m[1].trim().slice(0, 80), segments, finisher: (parts[1] || '').slice(0, 300) || undefined },
        diagnostics,
      };
    }
    case 'quest': {
      const m = args.match(/^(.*?)=(.*)$/);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('quest', args), line));
        return { cmd: null, diagnostics };
      }
      const raw = m[2].trim().toLowerCase();
      const status: QuestStatus | null =
        /^(done|complete|completed|выполн|готов|сделан)/.test(raw) ? 'completed'
        : /^(fail|failed|провал|неудач)/.test(raw) ? 'failed'
        : /^(active|актив|текущ|продолж)/.test(raw) ? 'active'
        : null;
      if (!status) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('quest', args), line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, title: m[1].trim().slice(0, 120), status }, diagnostics };
    }
    case 'newquest': {
      const parts = args.split('|').map((s) => s.trim());
      if (!parts[0]) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('newquest', args), line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, title: parts[0].slice(0, 120), description: (parts[1] || '').slice(0, 500) }, diagnostics };
    }
    case 'loc': {
      if (!args) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('loc', args), line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, zone: args.slice(0, 120) }, diagnostics };
    }
    case 'time': {
      const t = normalizeTimeOfDay(args);
      if (!t) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('time', args), line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, zone: t }, diagnostics };
    }
    case 'newzone': {

      const parts = args.split('|').map((s) => s.trim()).filter(Boolean);
      const head = (parts.shift() || '').replace(/^["'«»]+|["'«»]+$/g, '').trim();
      if (!head) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('newzone', args), line));
        return { cmd: null, diagnostics };
      }
      const kv: Record<string, string> = {};
      for (const p of parts) {
        const m = p.match(/^(\w+)\s*=\s*(.+)$/);
        if (m) kv[m[1].toLowerCase()] = m[2].trim();
      }
      return {
        cmd: {
          verb, raw: line, name: head.slice(0, 80),
          zoneType: kv.type || undefined,
          zoneFrom: kv.from || undefined,
          zoneBg: kv.bg || undefined,
          zoneThreat: kv.threat || undefined,
        },
        diagnostics,
      };
    }
    case 'fact': {
      const m = args.match(/^(.*?)=(.*)$/);
      if (!m || !m[1].trim()) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('fact', args), line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, key: m[1].trim().slice(0, 80), value: m[2].trim().slice(0, 300) }, diagnostics };
    }
    case 'factdel': {
      if (!args) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('factdel', args), line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, key: args.slice(0, 80) }, diagnostics };
    }
    case 'check': {
      if (opts.diceEnabled === false) {
        diagnostics.push(makeDiagnostic(turn, 'info', 'CHECK_IGNORED', D.checkIgnored, line));
        return { cmd: null, diagnostics };
      }
      const parts = args.split('|').map((s) => s.trim());
      const head = parts[0] || '';
      const m = head.match(/^(.*?)\s+(\d{1,3}|easy|normal|hard|легко|норма|сложно|рутина|стандарт|трудно)\s*$/i);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('check', args), line));
        return { cmd: null, diagnostics };
      }
      const dcRaw = m[2].toLowerCase();
      const dcWord = /easy|легко|рутина/.test(dcRaw) ? 'easy' : /hard|сложно|трудно/.test(dcRaw) ? 'hard' : /normal|норма|стандарт/.test(dcRaw) ? 'normal' : undefined;
      const dc = dcWord ? undefined : Math.max(1, Math.min(100, parseInt(dcRaw, 10)));
      return { cmd: { verb, raw: line, stat: m[1].trim().slice(0, 40), dc, dcWord, reason: (parts[1] || '').slice(0, 200) }, diagnostics };
    }
    case 'status': {
      const clearM = args.match(/^[-−]\s*(.+)$/);
      if (clearM) {
        const { actor, rest } = splitActorStateArg(clearM[1], names);
        return { cmd: { verb, raw: line, actor, name: rest.slice(0, 60), clear: true }, diagnostics };
      }
      const m = args.match(/^(.*?)(?:\s+(\d{1,2}))?\s*$/);
      const { actor, rest } = splitActorStateArg(m?.[1] || '', names);
      if (!rest) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', `status: ${args}`, line));
        return { cmd: null, diagnostics };
      }
      const turns = m?.[2] ? Math.max(1, Math.min(99, parseInt(m[2], 10))) : null;
      return { cmd: { verb, raw: line, actor, name: rest.slice(0, 60), turns }, diagnostics };
    }
    case 'skill': {
      const m = args.match(/^(.*?)([+-]\s*\d{1,2})\s*$/);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('skill', args), line));
        return { cmd: null, diagnostics };
      }
      const { actor, rest } = splitActorStateArg(m[1], names);
      const delta = parseSignedInt(m[2]);
      if (!rest || delta === null || delta === 0) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', `skill: ${args}`, line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, actor, name: rest.toLowerCase().slice(0, 40), delta: Math.max(-10, Math.min(10, delta)) }, diagnostics };
    }
    case 'rel': {
      const m = args.match(/^(.*?)([+-]\s*\d{1,2})\s*$/);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('rel', args), line));
        return { cmd: null, diagnostics };
      }
      const delta = parseSignedInt(m[2]);
      if (delta === null || delta === 0) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', `rel: ${args}`, line));
        return { cmd: null, diagnostics };
      }
      const pair = m[1].split(/(?:→|->)/).map((s) => s.trim());
      if (pair.length === 2) {
        const from = fuzzyFindName(pair[0], names);
        const to = fuzzyFindName(pair[1], names);
        if (from.ambiguous || to.ambiguous || !from.name || !to.name) {
          diagnostics.push(makeDiagnostic(turn, 'warn', (from.ambiguous || to.ambiguous) ? 'AMBIGUOUS' : 'ACTOR_NOT_FOUND', fillDiagTemplate(D.notFound, { entity: D.entityActor, name: args }), line, true));
          return { cmd: null, diagnostics };
        }
        return { cmd: { verb, raw: line, actor: from.name, name: to.name, delta: Math.max(-5, Math.min(5, delta)) }, diagnostics };
      }
      const found = fuzzyFindName(m[1], names);
      if (found.ambiguous || !found.name) {
        diagnostics.push(makeDiagnostic(turn, 'warn', found.ambiguous ? 'AMBIGUOUS' : 'ACTOR_NOT_FOUND', fillDiagTemplate(D.notFound, { entity: D.entityActor, name: args }), line, true));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, name: found.name, delta: Math.max(-5, Math.min(5, delta)) }, diagnostics };
    }
    case 'npc': {
      const parts = args.split('|').map((s) => s.trim());
      if (!parts[0]) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('npc', args), line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, name: parts[0].slice(0, 60), description: parts[1] || '', value: parts[2] || '' }, diagnostics };
    }
    case 'npcdel': {
      if (!args) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('npcdel', args), line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, name: args.slice(0, 60) }, diagnostics };
    }
    case 'move': {
      const parts = args.split('=').map((s) => s.trim());
      if (parts.length < 2) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('move', args), line));
        return { cmd: null, diagnostics };
      }
      const found = fuzzyFindName(parts[0], names);
      if (found.ambiguous || !found.name) {
        diagnostics.push(makeDiagnostic(turn, 'warn', found.ambiguous ? 'AMBIGUOUS' : 'ACTOR_NOT_FOUND', fillDiagTemplate(D.notFound, { entity: D.entityActor, name: args }), line, true));
        return { cmd: null, diagnostics };
      }
      if (/^exit$/i.test(parts[1])) return { cmd: { verb, raw: line, name: found.name, mode: 'exit' }, diagnostics };
      return { cmd: { verb, raw: line, name: found.name, zone: parts[1].slice(0, 120) }, diagnostics };
    }
    case 'weather': {
      if (!args) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('weather', args), line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, zone: args.slice(0, 60) }, diagnostics };
    }
    case 'var': {
      const m = args.match(/^(\S+)[.:]\s*([A-Za-zА-Яа-яЁё_][\w]*)\s*([+-]\s*\d+|=)?\s*(.*)$/);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('var', args), line));
        return { cmd: null, diagnostics };
      }
      const found = fuzzyFindName(m[1], names);
      if (found.ambiguous || !found.name) {
        diagnostics.push(makeDiagnostic(turn, 'warn', found.ambiguous ? 'AMBIGUOUS' : 'ACTOR_NOT_FOUND', fillDiagTemplate(D.notFound, { entity: D.entityActor, name: args }), line, true));
        return { cmd: null, diagnostics };
      }
      const op = (m[3] || '').trim();
      if (/^[+-]/.test(op)) {
        const n = parseSignedInt(op + (m[4] || ''));
        if (n === null) {
          diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', `var: ${args}`, line));
          return { cmd: null, diagnostics };
        }
        return { cmd: { verb, raw: line, actor: found.name, variable: m[2], varMode: 'delta', delta: n }, diagnostics };
      }
      return { cmd: { verb, raw: line, actor: found.name, variable: m[2], varMode: 'set', value: (m[4] || '').trim().slice(0, 200) }, diagnostics };
    }
    case 'faction': {
      const parts = args.split('|').map((s) => s.trim());
      const head = parts[0] || '';
      const m = head.match(/^(.*?)([+-]\s*\d{1,3})\s*$/);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('faction', args), line));
        return { cmd: null, diagnostics };
      }
      const factionName = m[1].replace(/^["'«»]+|["'«»]+$/g, '').trim();
      const delta = parseSignedInt(m[2]);
      if (!factionName || delta === null) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('faction', args), line));
        return { cmd: null, diagnostics };
      }
      if (delta === 0) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', 'faction delta cannot be 0', line));
        return { cmd: null, diagnostics };
      }
      return {
        cmd: {
          verb,
          raw: line,
          name: factionName,
          delta,
          reason: parts[1] || 'Faction reputation change',
        },
        diagnostics,
      };
    }
    case 'ability': {
      const m = args.match(/^(unlock|use|ready|create|разблокировать|использовать|создать)\s+(.+)$/i);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('ability', args), line));
        return { cmd: null, diagnostics };
      }
      const actionRaw = m[1].toLowerCase();
      const action = /unlock|разблокировать/.test(actionRaw) ? 'unlock' : /ready/.test(actionRaw) ? 'ready' : /create|создать/.test(actionRaw) ? 'create' : 'use';
      const abilityName = m[2].replace(/^["'«»]+|["'«»]+$/g, '').trim();
      return {
        cmd: {
          verb,
          raw: line,
          name: abilityName,
          abilityAction: action as any,
        },
        diagnostics,
      };
    }
    case 'threat': {
      const parts = args.split('|').map((s) => s.trim());
      const head = parts[0] || '';
      const hm = head.match(/^(.*?)(?:\s+hp\s+(\d{1,3}))?\s*$/i);
      const threatName = (hm ? hm[1] : head).replace(/^["'«»]+|["'«»]+$/g, '').trim();
      if (!threatName) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('threat', args), line));
        return { cmd: null, diagnostics };
      }
      return {
        cmd: {
          verb,
          raw: line,
          name: threatName,
          threatHp: hm && hm[2] ? Math.max(1, Math.min(999, parseInt(hm[2], 10))) : undefined,
          threatNote: parts[1] || undefined,
        },
        diagnostics,
      };
    }
    case 'strike': {
      const m = args.match(/^(.*?)([+-]?\s*\d{1,3})\s*$/);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('strike', args), line));
        return { cmd: null, diagnostics };
      }
      const targetName = m[1].replace(/^["'«»]+|["'«»]+$/g, '').trim();
      const dmg = parseSignedInt(m[2]);
      if (!targetName || dmg === null) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('strike', args), line));
        return { cmd: null, diagnostics };
      }
      return {
        cmd: { verb, raw: line, name: targetName, delta: Math.abs(dmg) },
        diagnostics,
      };
    }
    case 'fell': {
      const targetName = args.replace(/^["'«»]+|["'«»]+$/g, '').trim();
      if (!targetName) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('fell', args), line));
        return { cmd: null, diagnostics };
      }
      return {
        cmd: { verb, raw: line, name: targetName },
        diagnostics,
      };
    }
    case 'zone_alert': {
      const m = args.match(/^(.*?)\s+(normal|heightened|lockdown|hostile|тревога|блок|норма|вражда)\s*$/i);
      if (!m) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('zone_alert', args), line));
        return { cmd: null, diagnostics };
      }
      const zoneName = m[1].replace(/^["'«»]+|["'«»]+$/g, '').trim();
      const alertRaw = m[2].toLowerCase();
      const alert = /lockdown|блок/.test(alertRaw)
        ? 'lockdown'
        : /heightened|тревога/.test(alertRaw)
        ? 'heightened'
        : /hostile|вражда/.test(alertRaw)
        ? 'hostile'
        : 'normal';
      return {
        cmd: {
          verb,
          raw: line,
          zone: zoneName,
          zoneAlert: alert as any,
        },
        diagnostics,
      };
    }
    case 'fate': {
      if (!args) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'PARSE_BAD_ARGS', bad('fate', args), line));
        return { cmd: null, diagnostics };
      }
      return { cmd: { verb, raw: line, value: args.slice(0, 240) }, diagnostics };
    }
  }
}

function splitActorStateArg(body: string, names: string[]): { actor: string | null; rest: string } {
  const src = (body || '').trim();
  const dot = src.match(/^([^.:]+)[.:]\s*(.+)$/);
  if (dot) {
    const found = fuzzyFindName(dot[1], names);
    if (!found.ambiguous && found.name) return { actor: found.name, rest: dot[2].trim() };
  }
  const first = src.split(/\s+/)[0];
  if (first) {
    const found = fuzzyFindName(first, names);
    if (!found.ambiguous && found.name) return { actor: found.name, rest: src.slice(first.length).trim() };
  }
  return { actor: null, rest: src };
}

export interface VariantRequest {
  text: string;
  check?: { stat: string; dc?: number; dcWord?: 'easy' | 'normal' | 'hard' };
}

export interface GmOutput {
  narration: string;
  commands: StateCommand[];
  variants: ParsedChoice[];
  variantChecks: VariantRequest[];
  check?: { stat: string; dc?: number; dcWord?: 'easy' | 'normal' | 'hard'; reason?: string };
  diagnostics: Diagnostic[];
  stateTruncated: boolean;
}


export function parseGmOutput(raw: string, opts: StateParseOptions = {}): GmOutput {
  const turn = opts.turn ?? 0;
  const D: StageDiagTemplates = stageDiagTable();
  const diagnostics: Diagnostic[] = [];
  const commands: StateCommand[] = [];
  let text = raw || '';

  const choices = parseChoicesBlock(text);
  text = choices.clean;
  if (choices.choices.length === 4 && /\[VARIANTS\]/i.test(raw || '')) {
    const variantLines = (raw.match(/\[VARIANTS\]([\s\S]*?)(?:\[\/VARIANTS\]|$)/i)?.[1] || '').split('\n').filter((l) => l.trim());
    if (variantLines.length > 4) {
      diagnostics.push(makeDiagnostic(turn, 'info', 'VARIANTS_TRIMMED', fillDiagTemplate(D.variantsTrimmed, { n: variantLines.length }), undefined));
    }
  }

  const st = parseStateBlock(text);
  text = st.clean;
  if (st.truncated) {
    diagnostics.push(makeDiagnostic(turn, 'warn', 'TRUNCATED_OUTPUT', D.truncated, undefined));
  }
  if (st.block !== null) {
    for (const rawLine of st.block.split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;
      const { cmd, diagnostics: d } = parseStateLine(line, opts);
      diagnostics.push(...d);
      if (cmd) commands.push(cmd);
    }
  }

  const variantChecks: VariantRequest[] = choices.choices.map((c) => {
    const pipeMatch = c.text.match(/^(.*?)\|\s*check\s*:(.*)$/i);
    const inlineCheckMatch = !pipeMatch ? c.text.match(/(?:^|\s)(?:check|проверка)\s*[:=]\s*([A-Za-zА-Яа-яЁё]+)(?:,|\s+)?\s*(\d{1,3}|easy|normal|hard|легко|норма|сложно|рутина|стандарт|трудно)?(?:\s+.*)?$/i) : null;

    if (!pipeMatch && !inlineCheckMatch) return { text: c.text };

    const statDc = pipeMatch ? pipeMatch[2].trim() : `${inlineCheckMatch![1]} ${inlineCheckMatch![2] || ''}`.trim();
    const cleanText = pipeMatch
      ? pipeMatch[1].trim()
      : c.text.replace(/(?:^|\s)(?:check|проверка)\s*[:=].*$/i, '').trim();

    const dm = statDc.match(/^(.*?)(?:,|\s+)\s*(\d{1,3}|easy|normal|hard|легко|норма|сложно|рутина|стандарт|трудно)?\s*$/i);
    const stat = (dm?.[1] || statDc).trim().slice(0, 40);
    const dcRaw = (dm?.[2] || '').toLowerCase();
    const dcWord = /easy|легко|рутина/.test(dcRaw) ? 'easy' : /hard|сложно|трудно/.test(dcRaw) ? 'hard' : /normal|норма|стандарт/.test(dcRaw) ? 'normal' : undefined;
    const dc = dcWord || !dcRaw ? undefined : Math.max(1, Math.min(100, parseInt(dcRaw, 10)));
    if (opts.diceEnabled === false) {
      diagnostics.push(makeDiagnostic(turn, 'info', 'CHECK_IGNORED', D.checkIgnored, c.text));
      return { text: cleanText };
    }
    return { text: cleanText, check: { stat, dc, dcWord } };
  });

  const legacy = adaptLegacyTags(text, opts, turn);
  text = legacy.clean;
  commands.push(...legacy.commands);
  diagnostics.push(...legacy.diagnostics);

  const checkCmd = commands.find((c) => c.verb === 'check');
  const check = checkCmd ? { stat: checkCmd.stat || '', dc: checkCmd.dc, dcWord: checkCmd.dcWord, reason: checkCmd.reason } : legacy.diceCheck;

  return {
    narration: stripStageTags(text).trim(),
    commands,
    variants: choices.choices.map((c, i) => ({ text: variantChecks[i]?.text || c.text, type: c.type })),
    variantChecks,
    check: check || undefined,
    diagnostics,
    stateTruncated: st.truncated,
  };
}

function adaptLegacyTags(
  text: string,
  opts: StateParseOptions,
  turn: number,
): { clean: string; commands: StateCommand[]; diagnostics: Diagnostic[]; diceCheck?: { stat: string; dc?: number; reason?: string } } {
  let out = text || '';
  const commands: StateCommand[] = [];
  const diagnostics: Diagnostic[] = [];
  let diceCheck: { stat: string; dc?: number; reason?: string } | undefined;
  const D: StageDiagTemplates = stageDiagTable();

  const dice = parseDiceTags(out);
  out = dice.clean;
  for (const r of dice.rolls) {
    if (opts.diceEnabled === false) {
      diagnostics.push(makeDiagnostic(turn, 'info', 'CHECK_IGNORED', D.checkIgnored, r.notation));
      continue;
    }
    if (!diceCheck) {
      diceCheck = { stat: r.label || D.defaultStat, dc: r.dc, reason: r.notation };
      commands.push({ verb: 'check', raw: `[DICE: ${r.notation}]`, stat: r.label || D.defaultStat, dc: r.dc, reason: r.notation });
    }
  }
  const clocks = parseClockTags(out);
  out = clocks.clean;
  for (const u of clocks.updates) commands.push({ verb: 'clock', raw: `[CLOCK: ${u.name}]`, name: u.name, delta: u.delta });
  const quests = parseQuestTags(out);
  out = quests.clean;
  for (const u of quests.updates) commands.push({ verb: 'quest', raw: `[QUEST: ${u.title}]`, title: u.title, status: u.status });
  const place = parsePlaceTags(out);
  out = place.clean;
  if (place.location) commands.push({ verb: 'loc', raw: `[LOCATION]`, zone: place.location });
  if (place.timeOfDay) commands.push({ verb: 'time', raw: `[TIME]`, zone: place.timeOfDay });
  const names = opts.actorNames || [];
  const hp = parseHpTags(out, names);
  out = hp.clean;
  for (const u of hp.hp) commands.push({ verb: 'hp', raw: '[HP]', actor: u.actor, delta: u.delta });
  for (const g of hp.gold) commands.push({ verb: 'gold', raw: '[GOLD]', delta: g });
  const status = parseStatusTags(out, names);
  out = status.clean;
  for (const u of status.updates) commands.push({ verb: 'status', raw: '[STATUS]', actor: u.actor, name: u.name, turns: u.turns, clear: u.clear });
  const skill = parseSkillTags(out, names);
  out = skill.clean;
  for (const u of skill.updates) commands.push({ verb: 'skill', raw: '[SKILL]', actor: u.actor, name: u.skill, delta: u.delta });
  const item = parseItemTags(out, names);
  out = item.clean;
  for (const u of item.updates) commands.push({ verb: 'item', raw: '[ITEM]', actor: u.actor, name: u.name, qty: u.qty, take: u.take, category: u.category });
  const move = parseMoveTags(out, names);
  out = move.clean;
  for (const m of move.moves) {
    if (m.mode === 'exit') commands.push({ verb: 'move', raw: '[EXIT]', name: m.actor, mode: 'exit' });
    else commands.push({ verb: 'move', raw: '[MOVE]', name: m.actor, zone: m.zone });
  }
  const rel = parseRelationTags(out, names);
  out = rel.clean;
  for (const u of rel.updates) commands.push({ verb: 'rel', raw: '[RELATION]', actor: u.from, name: u.to, delta: u.delta });
  const vr = parseVarTags(out, names);
  out = vr.clean;
  for (const u of vr.updates) {
    commands.push(u.mode === 'delta'
      ? { verb: 'var', raw: '[VAR]', actor: u.actor, variable: u.variable, varMode: 'delta', delta: u.value as number }
      : { verb: 'var', raw: '[VAR]', actor: u.actor, variable: u.variable, varMode: 'set', value: u.value as string });
  }
  const npc = parseNpcTags(out);
  out = npc.clean;
  for (const s of npc.spawns) commands.push({ verb: 'npc', raw: '[NPC]', name: s.name, description: s.archetype, value: s.personality });
  for (const name of npc.leaves) commands.push({ verb: 'npcdel', raw: '[NPC-LEAVE]', name });
  const wth = parseWeatherTag(out);
  out = wth.clean;
  if (wth.weather) commands.push({ verb: 'weather', raw: '[WEATHER]', zone: wth.weather });
  return { clean: out, commands, diagnostics, diceCheck };
}


export function filterStageStream(fullText: string): string {
  const lines = (fullText || '').split('\n');
  const out: string[] = [];
  let hiding: 'state' | 'variants' | null = null;
  for (const line of lines) {
    const t = line.trim();
    if (hiding === 'state') {
      if (/\[\/STATE\]/i.test(t)) hiding = null;
      continue;
    }
    if (hiding === 'variants') {
      if (/\[\/(VARIANTS|CHOICES|OPTIONS|BRANCHES)\]/i.test(t)) hiding = null;
      continue;
    }
    if (/^\[STATE\]/i.test(t)) {
      if (!/\[\/STATE\]/i.test(t)) hiding = 'state';
      continue;
    }
    if (/^\[(VARIANTS|CHOICES|OPTIONS|BRANCHES)\]/i.test(t)) {
      if (!/\[\/(VARIANTS|CHOICES|OPTIONS|BRANCHES)\]/i.test(t)) hiding = 'variants';
      continue;
    }
    if (/^\[(DICE|CLOCK|QUEST|LOCATION|TIME|WEATHER|MOVE|ENTER|EXIT|NPC|NPC-LEAVE|ITEM|STATUS|STATUS-CLEAR|HP|GOLD|SKILL|VAR|RELATION)\s*:/i.test(t)) continue;
    out.push(line);
  }
  return out.join('\n');
}
