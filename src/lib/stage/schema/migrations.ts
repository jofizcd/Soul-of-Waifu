import type {
  SoulStageScene,
  StageSessionState,
  StagePartyMember,
  StageModulesConfig,
  StageResourceDefinition,
  StageSessionMessage,
  DangerClock,
  QuestItem,
  QuestReward,
  InventoryItem,
  LocationMapEntry,
  StageThreat,
  StageTitle,
  CompanionDiaryEntry,
} from './contracts';
import {
  STAGE_SCHEMA_VERSION_SCENE,
  STAGE_SCHEMA_VERSION_SESSION,
  MAX_NPC_CAP,
  MIN_NPC_CAP,
  DEFAULT_NPC_CAP,
  CLOCK_SEGMENTS_MIN,
  CLOCK_SEGMENTS_MAX,
  GOLD_MIN,
  GOLD_MAX,
  HP_MIN,
  HP_MAX,
  MAX_NPC_NOTES_LIMIT,
  MAX_NPCS_ROSTER,
  MAX_ACTIVE_QUESTS,
  MAX_ACTIVE_CLOCKS,
  MAX_OBJECTIVES_LIMIT,
  MAX_FACTS_LIMIT,
  BEAT_CHRONICLE_LIMIT,
} from './constants';
import { MAX_TRACKERS, TRACKER_VALUE_MAX } from './constants';
import { normalizeTrackerTokens } from '../ui/tracker-tokens';
import { normalizeItemTags, migrateBeatStatus, normalizeClockList, normalizeQuestList } from '../engine/manual';
import { normalizeWorldFacts } from './world-facts';
import { normalizeEpistemicBeliefs } from './epistemic';
import { normalizeHeldState } from '../engine/equipment';
import { normalizeZoneGraph } from '../engine/world-zones';
import { normalizeFactionList } from '../engine/factions';
import { normalizeAbilityList } from '../engine/abilities';
import type { Arc, Beat, StageNpc } from './contracts';
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const GENERIC_ITEM_PLACEHOLDERS = new Set<string>([
  'item',
  'items',
  'object',
  'objects',
  'thing',
  'things',
  'item 1',
  'item 2',
  'item a',
  'item b',
  'item name',
  'an item',
  'a item',
  'some item',
  'unknown',
  'unknown item',
  'unknown_item',
  'unnamed item',
  'none',
  'null',
  'undefined',
  'n/a',
  'безымянный предмет',
  'неизвестный предмет',
  'предмет',
  'название предмета',
  'неизвестно',
  'неизвестный',
]);
function migrateBeat(b: any, idx: number): Beat | null {
  const text = String(b?.text || b?.title || '').trim();
  if (!text) return null;
  return {
    id: String(b?.id || `beat_${idx}`).trim().slice(0, 80) || `beat_${idx}`,
    text: text.slice(0, 500),
    title: typeof b?.title === 'string' && b.title.trim() ? b.title.trim().slice(0, 200) : undefined,
    trigger: typeof b?.trigger === 'string' && b.trigger.trim() ? b.trigger.trim().slice(0, 500) : undefined,
    kind: b?.kind,
    condition: b?.condition,
    status: migrateBeatStatus(b?.status),
    auto: !!b?.auto,
    act: b?.act,
    reachedAt: b?.reachedAt,
  };
}

function normalizeCustomResources(
  raw: unknown,
  sceneDefs: unknown,
  sceneInitial: unknown,
): StageResourceDefinition[] {
  const source = Array.isArray(raw) && raw.length > 0
    ? raw
    : Array.isArray(sceneDefs) && sceneDefs.length > 0
      ? sceneDefs
      : [];
  if (!Array.isArray(source)) return [];
  const out: StageResourceDefinition[] = [];
  const seen = new Set<string>();
  for (const item of source) {
    if (!item || typeof item !== 'object') continue;
    const def = item as Record<string, unknown>;
    const name = String(def.name || '').trim().slice(0, 60);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const minRaw = Number(def.min);
    const min = Number.isFinite(minRaw) ? minRaw : 0;
    const maxIsNull = def.max === null || def.max === undefined;
    const maxRaw = Number(def.max);
    const max = maxIsNull || !Number.isFinite(maxRaw) ? null : maxRaw;
    if (max !== null && max < min) continue;
    const initialRaw = Number(def.initialValue ?? def.value ?? min);
    const value = Number.isFinite(initialRaw)
      ? Math.max(min, max === null ? initialRaw : Math.min(max, initialRaw))
      : min;
    out.push({
      id: typeof def.id === 'string' && def.id.trim() ? def.id.trim().slice(0, 80) : `res_${out.length}`,
      name,
      value,
      min,
      max,
      initialValue: Number.isFinite(Number(def.initialValue)) ? Number(def.initialValue) : value,
      unit: typeof def.unit === 'string' && def.unit.trim() ? def.unit.trim().slice(0, 20) : undefined,
      icon: typeof def.icon === 'string' ? def.icon : undefined,
      color: typeof def.color === 'string' ? def.color : undefined,
      hidden: def.hidden === true,
    });
    if (out.length >= 32) break;
  }
  return out;
}

function migrateStoryArcs(raw: any[]): Arc[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  return raw
    .filter((a) => a && typeof a === 'object')
    .map((a, index) => {
      let id = String(a.id || `arc_${index}`).trim().slice(0, 80) || `arc_${index}`;
      if (seenIds.has(id)) id = `${id}_${index}`;
      seenIds.add(id);
      return {
        id,
        title: a.title || '',
        description: a.description || '',
        beats: Array.isArray(a.beats)
          ? a.beats.map((b: any, i: number) => migrateBeat(b, i)).filter((b: Beat | null): b is Beat => !!b)
          : [],
      };
    });
}

function migrateBeatChronicle(raw: any[]): Beat[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((b) => b && typeof b === 'object')
    .map((b: any, i: number) => migrateBeat(b, i))
    .filter((b): b is Beat => !!b)
    .slice(-60);
}


function normalizeReward(raw: unknown): QuestReward | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, max: number): string | undefined =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
  const num = (v: unknown, min: number, max: number): number | undefined =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.trunc(v))) : undefined;
  const cleaned: QuestReward = {
    title: str(r.title, 80),
    titleDescription: str(r.titleDescription, 200),
    bonusStat: str(r.bonusStat, 40),
    bonusValue: num(r.bonusValue, 0, 5),
    gold: num(r.gold, 0, 99999),
    itemName: str(r.itemName, 80),
  };
  return Object.values(cleaned).some((v) => v !== undefined) ? cleaned : undefined;
}


const LEGACY_BACKGROUNDS: Record<string, string> = {
  'horizontal tavern.png': 'tavern_hall.png',
  'horizontal throne.png': 'throne_hall.png',
  'horizontal square.jpg': 'city_square.png',
  'horizontal night.jpg': 'rainy_night_street.png',
  'horizontal evening.jpg': 'park_day.png',
  'horizontal palace.jpg': 'palace_hall.png',
  'horizontal forest.jpg': 'elven_forest.png',
  'horizontal docks.jpg': 'rainy_night_street.png',
  'horizontal field.jpg': 'park_day.png',
  'horizontal beach.jpg': 'beach.png',
  'horizontal bedroom.jpg': 'bedroom.jpg',
  'horizontal rainy day.jpg': 'rainy_night_street.png',
  'horizontal road.jpg': 'rainy_night_street.png',
  'horizontal bus stop.jpg': 'city_square.png',
  'horizontal canteen.jpg': 'cafe.png',
  'horizontal empty room.jpg': 'empty_room.jpg',
  'horizontal room.jpg': 'tavern_room.png',
  'horizontal soul of waifu system.jpg': 'sow_system_interface.jpg',
};

export function normalizeLegacyBackgroundPath(raw: string): string {
  const value = String(raw || '').trim();
  if (!value) return value;
  const base = value.replace(/\\/g, '/').split('/').pop()?.toLowerCase() || '';
  const mapped = LEGACY_BACKGROUNDS[base];
  return mapped ? `assets/backgrounds/${mapped}` : value;
}

function normalizeDifficulty(raw: unknown): SoulStageScene['difficulty'] {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === 'standard') return 'normal';
  if (v === 'easy' || v === 'normal' || v === 'hard' || v === 'deadly') return v;
  return 'normal';
}


export function migrateSceneV1toV2(raw: any, resolveCharacterIdByName?: (name: string) => string | undefined): SoulStageScene {
  if (!raw || typeof raw !== 'object') {
    return {
      id: `scene_${Date.now()}`,
      schema_version: STAGE_SCHEMA_VERSION_SCENE,
      title: 'Untitled Scene',
      description: '',
      starting_bg: 'assets/backgrounds/tavern_hall.png',
      party: [],
      gm_directive: 'Act as the tabletop Game Master.',
      clocks: [],
      quests: [],
      dice_rolls_enabled: true,
      created_at: new Date().toISOString(),
    };
  }

  const party: StagePartyMember[] = [];
  const seenParty = new Set<string>();

  if (Array.isArray(raw.party)) {
    for (const m of raw.party) {
      if (typeof m === 'string' && m.trim()) {
        const id = resolveCharacterIdByName ? resolveCharacterIdByName(m) || m : m;
        if (!seenParty.has(id)) {
          seenParty.add(id);
          party.push({ characterId: id });
        }
      } else if (m && typeof m === 'object' && m.characterId) {
        if (!seenParty.has(m.characterId)) {
          seenParty.add(m.characterId);
          party.push({ characterId: m.characterId, role: m.role, brief: m.brief });
        }
      }
    }
  } else if (Array.isArray(raw.party_characters)) {
    for (const name of raw.party_characters) {
      if (typeof name === 'string' && name.trim()) {
        const id = resolveCharacterIdByName ? resolveCharacterIdByName(name) || name : name;
        if (!seenParty.has(id)) {
          seenParty.add(id);
          party.push({ characterId: id });
        }
      }
    }
  }

  const clocks: DangerClock[] = (Array.isArray(raw.clocks) ? raw.clocks : []).map((c: any, idx: number) => {
    const segments = Math.max(CLOCK_SEGMENTS_MIN, Math.min(CLOCK_SEGMENTS_MAX, Number(c?.segments) || 4));
    return {
      id: c?.id || `clock_${Date.now()}_${idx}`,
      name: String(c?.name || `Clock ${idx + 1}`),
      segments,
      filled: Math.max(0, Math.min(segments, Number(c?.filled) || 0)),
      description: c?.description ? String(c.description) : undefined,
      finisher: c?.finisher ? String(c.finisher) : undefined,
      hidden: !!c?.hidden,
      resolved: !!c?.resolved,
      is_active: c?.is_active !== false,
    };
  });

  const quests: QuestItem[] = (Array.isArray(raw.quests) ? raw.quests : []).map((q: any, idx: number) => {
    const rawStatus = String(q?.status || '').toLowerCase();
    const status: QuestItem['status'] =
      rawStatus === 'completed' || rawStatus === 'done'
        ? 'completed'
        : rawStatus === 'failed' || rawStatus === 'fail'
        ? 'failed'
        : 'active';
    return {
      id: q?.id || `quest_${Date.now()}_${idx}`,
      title: String(q?.title || `Quest ${idx + 1}`),
      description: String(q?.description || ''),
      status,
      objectives: Array.isArray(q?.objectives)
        ? q.objectives
            .filter((o: any) => o && String(o.text || '').trim())
            .slice(0, 12)
            .map((o: any) => ({ text: String(o.text).trim().slice(0, 200), completed: !!o.completed }))
        : undefined,
      requiresItem: q?.requiresItem ? String(q.requiresItem).trim().slice(0, 80) : undefined,
      reward: normalizeReward(q?.reward),
    };
  });

  const npcCapRaw = Number(raw.npc_cap ?? raw.extra?.npc_cap);
  const npcCap = Number.isFinite(npcCapRaw)
    ? Math.max(MIN_NPC_CAP, Math.min(MAX_NPC_CAP, npcCapRaw))
    : DEFAULT_NPC_CAP;

  const scene: SoulStageScene = {
    id: String(raw.id || `scene_${Date.now()}`),
    schema_version: STAGE_SCHEMA_VERSION_SCENE,
    title: String(raw.title || 'Untitled Story'),
    description: String(raw.description || ''),
    starting_bg: normalizeLegacyBackgroundPath(String(raw.starting_bg || 'assets/backgrounds/tavern_hall.png')),
    party,
    party_characters: Array.isArray(raw.party_characters)
      ? raw.party_characters.filter((x: unknown): x is string => typeof x === 'string')
      : Array.isArray(raw.extra?.party_characters)
        ? raw.extra.party_characters.filter((x: unknown): x is string => typeof x === 'string')
        : undefined,
    goal: typeof raw.goal === 'string' ? raw.goal : typeof raw.extra?.goal === 'string' ? raw.extra.goal : undefined,
    mainQuestId: typeof raw.mainQuestId === 'string'
      ? raw.mainQuestId
      : typeof raw.main_quest_id === 'string'
        ? raw.main_quest_id
        : typeof raw.extra?.mainQuestId === 'string'
          ? raw.extra.mainQuestId
          : undefined,
    win: typeof raw.win === 'string' ? raw.win : typeof raw.extra?.win === 'string' ? raw.extra.win : undefined,
    lose: typeof raw.lose === 'string' ? raw.lose : typeof raw.extra?.lose === 'string' ? raw.extra.lose : undefined,
    gm_directive: String(raw.gm_directive || raw.world_context || 'Act as the tabletop Game Master.'),
    clocks,
    quests,
    dice_rolls_enabled: raw.dice_rolls_enabled !== false,
    created_at: String(raw.created_at || new Date().toISOString()),
    last_played: raw.last_played ? String(raw.last_played) : undefined,

    npcs: normalizeNpcList(raw.npcs ?? raw.extra?.npcs),
    factions: normalizeFactionList(raw.factions ?? raw.extra?.factions ?? raw.start_state?.factions),
    abilities: normalizeAbilityList(raw.abilities ?? raw.extra?.abilities ?? raw.start_state?.abilities),

    genre: (raw.genre ?? raw.extra?.genre) as SoulStageScene['genre'],
    ruleset: normalizeRuleset(raw.ruleset ?? raw.extra?.ruleset),
    resource_definitions: normalizeResourceDefinitions(raw.resource_definitions ?? raw.extra?.resource_definitions),
    enabled_modules: normalizeModules(raw.enabled_modules ?? raw.extra?.enabled_modules),

    world_context: raw.world_context || raw.extra?.world_context,
    starting_location: raw.starting_location || raw.extra?.starting_location || 'The Citadel Gate',
    time_of_day: raw.time_of_day || raw.extra?.time_of_day || 'Day',
    gm_tone: raw.gm_tone || raw.extra?.gm_tone || 'Epic Fantasy',
    narrator_style: raw.narrator_style || raw.extra?.narrator_style || 'Standard evocative present-tense prose',
    starting_ambient: raw.starting_ambient || raw.extra?.starting_ambient || '',
    disable_ambient: !!(raw.disable_ambient ?? raw.extra?.disable_ambient),
    lorebooks: Array.isArray(raw.lorebooks) ? raw.lorebooks : raw.extra?.lorebooks ? [raw.extra.lorebooks] : [],
    location_map: normalizeLocationMap(raw.location_map ?? raw.extra?.location_map),

    opening_narration: raw.opening_narration || raw.extra?.opening_narration || '',
    first_message: raw.first_message || raw.extra?.first_message || '',
    backdrop_prompt:
      typeof raw.backdrop_prompt === 'string' && raw.backdrop_prompt.trim()
        ? raw.backdrop_prompt.trim().slice(0, 2000)
        : typeof raw.extra?.backdrop_prompt === 'string' && raw.extra.backdrop_prompt.trim()
          ? raw.extra.backdrop_prompt.trim().slice(0, 2000)
          : undefined,
    solo_mode: !!(raw.solo_mode ?? raw.extra?.solo_mode),
    conversation_method: raw.conversation_method || raw.extra?.conversation_method || 'Local LLM',
    persona: raw.persona || raw.extra?.persona || 'default',
    max_actor_depth: clampNumber(raw.max_actor_depth ?? raw.extra?.max_actor_depth, 1, 6, 3),
    npc_cap: npcCap,
    lock_bg: !!(raw.lock_bg ?? raw.extra?.lock_bg),
    difficulty: normalizeDifficulty(raw.difficulty ?? raw.extra?.difficulty),
    optional_verbs: (() => {
      const list = Array.isArray(raw.optional_verbs)
        ? [...raw.optional_verbs]
        : Array.isArray(raw.extra?.optional_verbs)
          ? [...raw.extra.optional_verbs]
          : undefined;


      if (Array.isArray(list)) {
        for (const v of ['faction', 'ability', 'zone_alert']) {
          if (!list.includes(v)) list.push(v);
        }
      }
      return list;
    })(),

    start_state: raw.start_state || raw.extra?.start_state,
    beats: Array.isArray(raw.beats)
      ? raw.beats.map((b: any, i: number) => migrateBeat(b, i))
      : Array.isArray(raw.extra?.beats)
        ? raw.extra.beats.map((b: any, i: number) => migrateBeat(b, i))
        : undefined,
    arcs: Array.isArray(raw.arcs) ? migrateStoryArcs(raw.arcs) : Array.isArray(raw.extra?.arcs) ? migrateStoryArcs(raw.extra.arcs) : undefined,
    atmosphere: raw.atmosphere || raw.extra?.atmosphere,
    announce_queue: Array.isArray(raw.announce_queue) ? raw.announce_queue : raw.extra?.announce_queue,
    legacy_extra: raw.extra || raw.legacy_extra,
  };

  return scene;
}


function normalizeRuleset(raw: unknown): 'd20' | 'pbta' | 'd100' | 'narrative' | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = String(raw).toLowerCase();
  return (['d20', 'pbta', 'd100', 'narrative'] as const).find((r) => r === value);
}


export function normalizeResourceDefinitions(raw: unknown): StageResourceDefinition[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: StageResourceDefinition[] = [];
  for (const [idx, def] of raw.entries()) {
    if (!def || typeof def !== 'object') continue;
    const name = String((def as any).name || '').trim();
    if (!name) continue;
    const min = clampNumber((def as any).min, 0, TRACKER_VALUE_MAX, 0);
    const max = Math.max(min, clampNumber((def as any).max, min, TRACKER_VALUE_MAX, 100));
    const value = clampNumber((def as any).value, min, max, clampNumber((def as any).initialValue, min, max, min));
    out.push(normalizeTrackerTokens({
      id: String((def as any).id || `res_${idx}_${Date.now()}`),
      name,
      value,
      min,
      max,
      icon: (def as any).icon,
      color: (def as any).color,
      unit: (def as any).unit,
      initialValue: value,
      hidden: !!(def as any).hidden,
    } as StageResourceDefinition));
    if (out.length >= MAX_TRACKERS) break;
  }
  return out;
}


function normalizeModules(raw: unknown): StageModulesConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: StageModulesConfig = {};
  for (const key of ['clocks', 'quests', 'inventory', 'dice', 'custom_trackers', 'resources', 'factions', 'abilities'] as const) {
    if (typeof src[key] === 'boolean') out[key] = src[key] as boolean;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}


export function normalizeLocationMap(raw: unknown): LocationMapEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: LocationMapEntry[] = [];
  for (const loc of raw) {
    if (!loc || typeof loc !== 'object') continue;
    const name = String((loc as any).name || '').trim();
    const rawKeys = Array.isArray((loc as any).keys)
      ? (loc as any).keys.map((k: any) => String(k || '').trim()).filter(Boolean)
      : name
      ? [name.toLowerCase()]
      : [];
    if (!name && rawKeys.length === 0) continue;

    out.push({
      ...(loc as object),
      name,
      keys: rawKeys,
      description: (loc as any).description ? String((loc as any).description).trim().slice(0, 500) : undefined,
      bg: (loc as any).bg ? normalizeLegacyBackgroundPath(String((loc as any).bg).trim()) : undefined,
      ambient: (loc as any).ambient ? String((loc as any).ambient).trim() : undefined,
      type: (loc as any).type ? String((loc as any).type).trim() : undefined,
      threatLevel: (loc as any).threatLevel ? String((loc as any).threatLevel).trim() : undefined,
      connections: Array.isArray((loc as any).connections) ? (loc as any).connections : undefined,
      connectedZoneIds: Array.isArray((loc as any).connectedZoneIds)
        ? (loc as any).connectedZoneIds.map((z: any) => String(z).trim()).filter(Boolean)
        : undefined,
      x: Number.isFinite(Number((loc as any).x)) ? Number((loc as any).x) : undefined,
      y: Number.isFinite(Number((loc as any).y)) ? Number((loc as any).y) : undefined,
      parentId: (loc as any).parentId ? String((loc as any).parentId).trim() : undefined,
      tier: typeof (loc as any).tier === 'number' ? Number((loc as any).tier) : undefined,
      controllingFaction: (loc as any).controllingFaction ? String((loc as any).controllingFaction).trim() : undefined,
      alertLevel: (loc as any).alertLevel,
      requiresReputation: (loc as any).requiresReputation,
    });
  }
  return out.length > 0 ? out : undefined;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}


function normalizeChatLog(raw: unknown): StageSessionMessage[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.map((m: any, idx: number) => {
    let id = typeof m?.id === 'string' && m.id.trim() ? m.id.trim() : '';
    if (!id || seen.has(id)) id = `msg_migrated_${idx}_${id || 'x'}`;
    seen.add(id);
    return {
      ...m,
      id,
      turn: Number(m?.turn) || 0,
      author: String(m?.author || 'Game Master'),
      is_user: !!m?.is_user,
      text: String(m?.text ?? ''),
      timestamp: String(m?.timestamp || ''),
    } as StageSessionMessage;
  });
}


function normalizeResources(s: any, scene: SoulStageScene): StageSessionState['resources'] {
  const raw: Record<string, unknown> =
    s.resources && typeof s.resources === 'object' && !Array.isArray(s.resources) ? s.resources : {};
  const start = (scene.start_state || {}) as Record<string, unknown>;

  const num = (...candidates: unknown[]): number | undefined => {
    for (const c of candidates) {
      if (typeof c === 'number' && Number.isFinite(c)) return c;
    }
    return undefined;
  };
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)));

  const maxHp = clamp(
    num(raw.maxHp, s.playerMaxHp, start.playerMaxHp) ?? 20,
    1,
    HP_MAX
  );
  const hp = clamp(num(raw.hp, s.playerHp, start.playerHp) ?? maxHp, HP_MIN, maxHp);
  const gold = clamp(num(raw.gold, s.playerGold, start.playerGold) ?? 50, GOLD_MIN, GOLD_MAX);

  return { ...(raw as object), hp, maxHp, gold } as StageSessionState['resources'];
}


function normalizeMigratedItem(raw: any, idPrefix: string, idx: number): InventoryItem {
  const n = String(raw?.name ?? '').trim();
  const soak = Number(raw?.soak);
  return {
    ...(raw as object),
    id: raw?.id || `${idPrefix}_${Date.now()}_${idx}`,
    name: n,
    quantity: clamp(Math.trunc(Number(raw?.quantity)) || 1, 1, 99),
    category: (raw?.category || 'misc') as InventoryItem['category'],
    description: raw?.description ? String(raw.description).slice(0, 400) : undefined,
    note: raw?.note ? String(raw.note).slice(0, 400) : undefined,
    useEffect: raw?.useEffect ? String(raw.useEffect).slice(0, 120) : undefined,
    tags: normalizeItemTags(raw?.tags),
    requiresItem: raw?.requiresItem ? String(raw.requiresItem).trim().slice(0, 80) : undefined,
    charges: Number.isFinite(Number(raw?.charges)) ? clamp(Math.trunc(Number(raw.charges)), 0, 99) : undefined,
    rechargeTurns: Number.isFinite(Number(raw?.rechargeTurns)) ? clamp(Math.trunc(Number(raw.rechargeTurns)), 0, 99) : undefined,
    rechargeIn: Number.isFinite(Number(raw?.rechargeIn)) ? clamp(Math.trunc(Number(raw.rechargeIn)), 0, 99) : undefined,
    soak: Number.isFinite(soak) ? clamp(Math.trunc(soak), 0, 20) : undefined,
    grants: raw?.grants ? String(raw.grants).trim().slice(0, 40) : undefined,
    damage: raw?.damage ? String(raw.damage).trim().slice(0, 40) : undefined,
    lockedHint: raw?.lockedHint ? String(raw.lockedHint).slice(0, 200) : undefined,
    equipped: !!raw?.equipped,
  } as InventoryItem;
}

function isRealItem(raw: any): boolean {
  const n = String(raw?.name || '').trim();
  return !!n && !GENERIC_ITEM_PLACEHOLDERS.has(n.toLowerCase());
}


export function normalizeNpcList(raw: unknown): StageNpc[] {
  if (!Array.isArray(raw)) return [];
  const out: StageNpc[] = [];
  for (const [idx, n] of raw.entries()) {
    if (!n || typeof n !== 'object') continue;
    let name = String((n as any).name || (n as any).displayName || '').trim();
    if (!name || /^npc_\d+_[a-z0-9]+$/i.test(name)) {
      name = String((n as any).archetype || (n as any).role || `NPC ${idx + 1}`).trim();
    }
    if (!name) continue;
    const notes = Array.isArray((n as any).notes)
      ? (n as any).notes.map((x: any) => String(x).slice(0, 400))
      : (n as any).brief ? [String((n as any).brief).slice(0, 400)] : [];
    const rawInv = Array.isArray((n as any).inventory) ? (n as any).inventory : [];
    const inventory = rawInv
      .filter((i: any) => i && typeof i.name === 'string' && i.name.trim())
      .map((i: any) => ({
        id: typeof i.id === 'string' && i.id ? i.id : `npc_item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: String(i.name).trim().slice(0, 80),
        quantity: Math.max(1, Math.min(99, Math.trunc(Number(i.quantity) || 1))),
        category: typeof i.category === 'string' ? i.category : 'misc',
        description: typeof i.description === 'string' ? i.description.slice(0, 300) : undefined,
      }));
    out.push({
      ...(n as object),
      id: (n as any).id || `npc_${Date.now()}_${idx}`,
      inventory: inventory.length > 0 ? inventory : undefined,
      name,
      archetype: String((n as any).archetype || (n as any).role || '').slice(0, 80),
      personality: String((n as any).personality || '').slice(0, 2000),
      position: String((n as any).position || '').slice(0, 120),
      brief: typeof (n as any).brief === 'string' && (n as any).brief.trim() ? (n as any).brief.trim().slice(0, 2000) : undefined,
      active: (n as any).active !== false,
      notes: notes.slice(-MAX_NPC_NOTES_LIMIT),
    });
  }
  return out;
}


export function migrateSessionV3toV5(raw: any, scene: SoulStageScene): StageSessionState {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid raw session data for migration');
  }

  const s = raw;
  const rawTurn = Number(s.turnCounter);
  const turnCounter = Number.isFinite(rawTurn) ? rawTurn : (Array.isArray(s.chatLog) ? s.chatLog.length : 0);
  const rawRev = Number(s.revision);
  const revision = Number.isFinite(rawRev) && rawRev > 0 ? Math.floor(rawRev) : 1;

  const playerInventory: InventoryItem[] = normalizeHeldState(
    (Array.isArray(s.playerInventory) ? s.playerInventory : [])
      .filter(isRealItem)
      .map((i: any, idx: number) => normalizeMigratedItem(i, 'item', idx)),
  );

  const actors: Record<string, any> = {};
  if (s.actors && typeof s.actors === 'object') {
    for (const [id, a] of Object.entries<any>(s.actors)) {
      if (!a) continue;
      actors[id] = {
        ...(a as object),
        characterId: a.characterId || id,
        displayName: a.displayName || a.name || id,
        hp: typeof a.hp === 'number' ? a.hp : 20,
        maxHp: typeof a.maxHp === 'number' ? a.maxHp : 20,
        statuses: Array.isArray(a.statuses) ? a.statuses : [],
        skills: a.skills && typeof a.skills === 'object' ? a.skills : {},
        position: String(a.position || ''),
        inventory: normalizeHeldState(
          Array.isArray(a.inventory)
            ? a.inventory.filter(isRealItem).map((inv: any, idx: number) => normalizeMigratedItem(inv, 'item_actor', idx))
            : [],
        ),
        varsSnapshot: a.varsSnapshot || {},
        brief: String(a.brief || ''),
        summary: String(a.summary || ''),
        lorebooks: Array.isArray(a.lorebooks) ? a.lorebooks : [],
        dirty: !!a.dirty,
        down: !!a.down,
        stageMemory: typeof a.stageMemory === 'string' ? a.stageMemory.slice(0, 2000) : undefined,
      };
    }
  }

  const rawNpcs =
    Array.isArray(s.npcs) && s.npcs.length > 0
      ? s.npcs
      : Array.isArray((scene as any).npcs) && (scene as any).npcs.length > 0
      ? (scene as any).npcs
      : Array.isArray(scene.start_state?.npcs) && scene.start_state.npcs.length > 0
      ? scene.start_state.npcs
      : Array.isArray(scene.legacy_extra?.npcs) && scene.legacy_extra.npcs.length > 0
      ? scene.legacy_extra.npcs
      : [];

  const npcs = normalizeNpcList(rawNpcs);


  const threats: StageThreat[] = (Array.isArray(s.threats) ? s.threats : [])
    .filter((t: any) => t && typeof t === 'object' && String(t.name || '').trim())
    .slice(0, 6)
    .map((t: any, idx: number) => {
      const maxHp = Math.max(1, Math.min(9999, Math.trunc(Number(t.maxHp ?? t.hp)) || 10));
      return {
        id: String(t.id || `threat_${idx}`).trim().slice(0, 80) || `threat_${idx}`,
        name: String(t.name).trim().slice(0, 120),
        hp: Math.max(0, Math.min(maxHp, Math.trunc(Number(t.hp)) || 0)),
        maxHp,
        note: typeof t.note === 'string' && t.note.trim() ? t.note.trim().slice(0, 300) : undefined,
        statuses: Array.isArray(t.statuses)
          ? t.statuses
              .filter((x: any) => x && typeof x.name === 'string' && x.name.trim())
              .slice(0, 12)
              .map((x: any) => ({
                name: String(x.name).trim().slice(0, 60),
                turns: x.turns === null ? null : Math.max(0, Math.trunc(Number(x.turns)) || 0),
              }))
          : undefined,
      };
    });

  const titles: StageTitle[] = (Array.isArray(s.titles) ? s.titles : [])
    .filter((t: any) => t && typeof t === 'object' && String(t.name || '').trim())
    .slice(0, 24)
    .map((t: any, idx: number) => ({
      id: String(t.id || `title_${idx}`).trim().slice(0, 80) || `title_${idx}`,
      name: String(t.name).trim().slice(0, 80),
      description: typeof t.description === 'string' && t.description.trim() ? t.description.trim().slice(0, 300) : undefined,
      bonusStat: typeof t.bonusStat === 'string' && t.bonusStat.trim() ? t.bonusStat.trim().slice(0, 40) : undefined,
      bonusValue: typeof t.bonusValue === 'number' && Number.isFinite(t.bonusValue)
        ? Math.max(0, Math.min(5, Math.trunc(t.bonusValue)))
        : undefined,
      fromQuest: typeof t.fromQuest === 'string' && t.fromQuest.trim() ? t.fromQuest.trim().slice(0, 80) : undefined,
    }));

  const mirrorRaw = Number(s.soulMirrorCursor);
  const soulMirrorCursor = Number.isFinite(mirrorRaw) ? Math.max(0, Math.trunc(mirrorRaw)) : undefined;
  const crisisRaw = Number(s.lastCrisisResolvedTurn);
  const lastCrisisResolvedTurn = Number.isFinite(crisisRaw) ? Math.max(0, Math.trunc(crisisRaw)) : undefined;

  const companionDiaries: CompanionDiaryEntry[] | undefined = Array.isArray(s.companionDiaries)
    ? s.companionDiaries
        .filter((d: any) => d && typeof d === 'object' && String(d.text || '').trim() && String(d.characterId || '').trim())
        .slice(-100)
        .map((d: any, idx: number) => ({
          id: String(d.id || `diary_${idx}`).trim().slice(0, 80) || `diary_${idx}`,
          turn: Math.max(0, Math.trunc(Number(d.turn)) || 0),
          characterId: String(d.characterId).trim().slice(0, 80),
          authorName: String(d.authorName || '').trim().slice(0, 80),
          location: String(d.location || '').trim().slice(0, 120),
          timeOfDay: String(d.timeOfDay || '').trim().slice(0, 20),
          title: String(d.title || '').trim().slice(0, 120),
          text: String(d.text).trim().slice(0, 4000),
          mood: (['hopeful', 'tense', 'exhausted', 'intrigued', 'affectionate', 'cautious'] as const).includes(d.mood)
            ? d.mood
            : 'tense',
          createdAt: Number.isFinite(Number(d.createdAt)) ? Number(d.createdAt) : Date.now(),
        }))
    : undefined;


  const session: StageSessionState = {    schema_version: STAGE_SCHEMA_VERSION_SESSION,
    sceneId: String(s.sceneId || scene.id),
    revision,
    turnCounter,
    appliedItemEffect: s.appliedItemEffect
      ? {
          item: String(s.appliedItemEffect.item || '').slice(0, 80),
          summary: String(s.appliedItemEffect.summary || '').slice(0, 80),
          turn: Number(s.appliedItemEffect.turn) || 0,
          owner: s.appliedItemEffect.owner ? String(s.appliedItemEffect.owner).slice(0, 80) : undefined,
          verb: s.appliedItemEffect.verb ? String(s.appliedItemEffect.verb) : undefined,
          amount: Number.isFinite(Number(s.appliedItemEffect.amount)) ? Number(s.appliedItemEffect.amount) : undefined,
        }
      : null,
    turnNumber: Number.isFinite(Number(s.turnNumber))
      ? Math.max(0, Math.trunc(Number(s.turnNumber)))
      : Math.max(0, Math.floor((Array.isArray(s.chatLog) ? s.chatLog.length : 0) / 3)),
    turnMode: s.turnMode || 'say',
    targetActor: s.targetActor || '',
    whisperTo: s.whisperTo || '',
    chatLog: normalizeChatLog(s.chatLog),
    summary: typeof s.summary === 'string'
      ? { text: s.summary, covered_until: 0 }
      : s.summary && typeof s.summary === 'object'
        ? {
            text: String(s.summary.text || ''),
            covered_until: Number(s.summary.covered_until) || 0,
            ...(typeof s.summary.manualText === 'string' && s.summary.manualText.trim()
              ? { manualText: String(s.summary.manualText).slice(0, 8000) }
              : {}),
          }
        : { text: '', covered_until: 0 },
    worldState: {
      ...(s.worldState && typeof s.worldState === 'object' ? s.worldState : {}),
      location: s.worldState?.location || scene.starting_location || 'The Citadel Gate',
      timeOfDay: s.worldState?.timeOfDay || scene.time_of_day || 'Day',
      weather: s.worldState?.weather || 'Clear',
      atmosphere: s.worldState?.atmosphere || scene.atmosphere || '',
    },
    worldFacts: normalizeWorldFacts(s.worldFacts).slice(-MAX_FACTS_LIMIT),
    beliefs: normalizeEpistemicBeliefs(s.beliefs),
    activeClocks: normalizeClockList(Array.isArray(s.activeClocks) && s.activeClocks.length > 0 ? s.activeClocks : scene.clocks),
    activeQuests: normalizeQuestList(
      (Array.isArray(s.activeQuests) && s.activeQuests.length > 0 ? s.activeQuests : scene.quests || []).map((q: any) => ({
        ...q,
        status: q?.status === 'done' ? 'completed' : q?.status === 'fail' ? 'failed' : q?.status,
      })),
    ).slice(0, MAX_ACTIVE_QUESTS),
    storyArcs: migrateStoryArcs(s.storyArcs || scene.arcs || []),
    beatChronicle: migrateBeatChronicle(s.beatChronicle),
    playerInventory,
    resources: normalizeResources(s, scene),
    playerStatuses: Array.isArray(s.playerStatuses) ? s.playerStatuses : [],
    playerSkills: s.playerSkills && typeof s.playerSkills === 'object' ? s.playerSkills : {},
    customResources: normalizeCustomResources(
      s.customResources,
      scene.resource_definitions,
      (scene.start_state as any)?.customResources,
    ),
    trackers: s.trackers && typeof s.trackers === 'object' ? s.trackers : {},
    actors,
    npcs,
    relations: Array.isArray(s.relations) ? s.relations : [],
    pendingChoices: Array.isArray(s.pendingChoices) ? s.pendingChoices.slice(0, 4) : [],
    pendingCheck: s.pendingCheck || null,
    campaignState: s.campaignState === 'victory' || s.campaignState === 'defeat' || s.campaignState === 'active'
      ? s.campaignState
      : undefined,
    threats: threats.length > 0 ? threats : undefined,
    titles: titles.length > 0 ? titles : undefined,
    soulMirrorCursor,
    lastCrisisResolvedTurn,
    companionDiaries,
    announce_queue: Array.isArray(s.announce_queue) ? s.announce_queue : [],
    ledger: Array.isArray(s.ledger) ? s.ledger.slice(-60) : [],
    snapshots: Array.isArray(s.snapshots) ? s.snapshots.slice(-20) : [],
    checkpoints: Array.isArray(s.checkpoints) ? s.checkpoints.slice(-8) : [],
    diagnostics: Array.isArray(s.diagnostics) ? s.diagnostics.slice(-100) : [],
    rawGmLog: Array.isArray(s.rawGmLog) ? s.rawGmLog.slice(-10) : [],
    metrics: s.metrics || {},
    zoneGraph: s.zoneGraph && typeof s.zoneGraph === 'object' && s.zoneGraph.nodes ? s.zoneGraph : undefined,
    stageMemory: s.stageMemory || undefined,
    factions: normalizeFactionList(s.factions ?? scene.factions ?? scene.start_state?.factions),
    abilities: normalizeAbilityList(s.abilities ?? scene.abilities ?? scene.start_state?.abilities),
    factionLedger: Array.isArray(s.factionLedger) ? s.factionLedger.slice(-30) : [],
  };

  session.zoneGraph = normalizeZoneGraph(session, scene);
  return session;
}






export function migrateSceneV2toV3(raw: any, resolveCharacterIdByName?: (name: string) => string | undefined): SoulStageScene {
  const scene = migrateSceneV1toV2(raw, resolveCharacterIdByName);
  scene.schema_version = STAGE_SCHEMA_VERSION_SCENE;
  if (scene.difficulty) scene.difficulty = normalizeDifficulty(scene.difficulty);
  return scene;
}

function migrateSessionV5toV6Impl(raw: any, scene: SoulStageScene): StageSessionState {
  const session = migrateSessionV3toV5(raw, scene);
  session.schema_version = STAGE_SCHEMA_VERSION_SESSION;
  return session;
}

export const migrateSessionV5toV6 = migrateSessionV5toV6Impl;


export function migrateScene(raw: any, resolveCharacterIdByName?: (name: string) => string | undefined): SoulStageScene {
  const v = Number((raw as any)?.schema_version);
  if (v === 2) return migrateSceneV2toV3(raw, resolveCharacterIdByName);
  return migrateSceneV1toV2(raw, resolveCharacterIdByName);
}

export function migrateSession(raw: any, scene: SoulStageScene): StageSessionState {
  const v = Number((raw as any)?.schema_version);
  if (v === 5) return migrateSessionV5toV6Impl(raw, scene);
  return migrateSessionV3toV5(raw, scene);
}
