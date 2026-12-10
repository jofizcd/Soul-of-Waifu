import type { DiceRollResult } from '../../utils/chat-parsers';
import type { OptionalVerb, Diagnostic } from '../../utils/stage-tags';
import type { EpistemicBelief, EpistemicSource, EpistemicStance } from './epistemic';
export type { EpistemicBelief, EpistemicSource, EpistemicStance };
export type StageViewMode = 'lobby' | 'editor' | 'session';
export type TurnMode = 'say' | 'do' | 'think' | 'director';
export type QuestStatus = 'active' | 'completed' | 'failed';
export interface QuestReward {
  title?: string;
  titleDescription?: string;
  bonusStat?: string;
  bonusValue?: number;
  gold?: number;
  itemName?: string;
}
export interface StageTitle {
  id: string;
  name: string;
  description?: string;
  bonusStat?: string;
  bonusValue?: number;
  fromQuest?: string;
}
export interface StageThreat {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  note?: string;
  statuses?: Array<{ name: string; turns: number | null }>;
}
export type BeatStatus = 'active' | 'reached' | 'skipped';
export type BeatKind = 'discovery' | 'encounter' | 'revelation' | 'turn' | 'climax' | 'quiet';
export type StageDifficulty = 'easy' | 'normal' | 'hard' | 'deadly';
export type StageGenre =
  | 'fantasy'
  | 'dark_fantasy'
  | 'cyberpunk'
  | 'scifi'
  | 'mystery'
  | 'horror'
  | 'modern'
  | 'post_apoc'
  | 'romance'
  | 'survival'
  | 'detective'
  | 'custom';
export type StageRuleset = 'd20' | 'pbta' | 'd100' | 'narrative';
export type ItemCategory = 'weapon' | 'armor' | 'tool' | 'consumable' | 'key' | 'treasure' | 'quest' | 'misc';
export type EquipmentSlot = 'head' | 'armor' | 'main_hand' | 'off_hand' | 'accessory' | 'ring';
export type FactionStanding = 'hostile' | 'unfriendly' | 'neutral' | 'friendly' | 'allied';
export type InterFactionDiplomacy = 'war' | 'rivalry' | 'neutral' | 'alliance';
export interface StageFaction {
  id: string;
  name: string;
  reputation: number;
  description?: string;
  standing?: FactionStanding;
  color?: string;
  icon?: string;
  leader?: string;
  headquarters?: string;
  ideology?: string;
  controlledZones?: string[];
  relations?: Record<string, InterFactionDiplomacy>;
  perks?: string[];
  penalties?: string[];
}
export interface StageFactionLedgerEntry {
  id: string;
  turn: number;
  factionId: string;
  factionName: string;
  delta: number;
  newReputation: number;
  reason: string;
}
export type AbilityCategory =
  | 'combat'
  | 'magic'
  | 'tech'
  | 'social'
  | 'stealth'
  | 'survival'
  | 'perk'
  | 'custom';
export interface AbilityCost {
  hp?: number;
  gold?: number;
  tracker?: { id: string; amount: number };
}
export type AbilityEffectType = 'heal_hp' | 'damage' | 'mod_tracker' | 'apply_status' | 'custom';
export type AbilityTargetType = 'self' | 'ally' | 'enemy' | 'all_enemies' | 'area';
export type AbilityCostType = 'none' | 'hp' | 'gold' | 'tracker';
export interface StageAbility {
  id: string;
  name: string;
  description: string;
  category: AbilityCategory;
  cooldownTurns: number;
  currentCooldown?: number;
  cost?: AbilityCost;
  costType?: AbilityCostType;
  costTrackerId?: string;
  effect?: string;
  effectType?: AbilityEffectType;
  effectValue?: number | string;
  effectTarget?: AbilityTargetType;
  effectTrackerId?: string;
  effectStatusName?: string;
  effectStatusTurns?: number;
  unlocked?: boolean;
  requiredFactionStanding?: { factionId: string; minStanding: FactionStanding };
  tags?: string[];
  icon?: string;
}
export interface StageResourceDefinition {
  id: string;
  name: string;
  value?: number;
  min?: number | null;
  max?: number | null;
  initialValue?: number | null;
  unit?: string;
  icon?: string;
  color?: string;
  hidden?: boolean;
}
export interface StageModulesConfig {
  clocks?: boolean;
  quests?: boolean;
  inventory?: boolean;
  dice?: boolean;
  resources?: boolean;
  custom_trackers?: boolean;
  factions?: boolean;
  abilities?: boolean;
}
export interface StagePartyMember {
  characterId: string;
  role?: string;
  brief?: string;
}
export interface DangerClock {
  id: string;
  name: string;
  segments: number;
  filled: number;
  description?: string;
  finisher?: string;
  hidden?: boolean;
  resolved?: boolean;
  is_active: boolean;
}
export interface QuestItem {
  id: string;
  title: string;
  description: string;
  status: QuestStatus;
  objectives?: Array<{ text: string; completed?: boolean }>;
  requiresItem?: string;
  reward?: QuestReward;
  rewardGranted?: boolean;
}
export interface InventoryItem {
  id: string;
  name: string;
  quantity: number;
  category: ItemCategory;
  description?: string;
  note?: string;
  slot?: EquipmentSlot;
  equipped?: boolean;
  useEffect?: string;
  tags?: string[];
  requiresItem?: string;
  charges?: number;
  rechargeTurns?: number;
  rechargeIn?: number;
  soak?: number;
  grants?: string;
  damage?: string;
  lockedHint?: string;
}
export interface LocationMapEntry {
  name?: string;
  keys: string[];
  description?: string;
  bg?: string;
  ambient?: string;
  [key: string]: any;
}
export type ZoneType = 'safe' | 'settlement' | 'wilderness' | 'dungeon' | 'hazardous';
export type TravelPathType = 'road' | 'trail' | 'climb' | 'water' | 'locked_gate' | 'portal';
export interface WorldZoneConnection {
  targetZoneId: string;
  pathType: TravelPathType;
  travelTurns?: number;
  requiresItem?: string;
  requiresSkill?: { stat: string; min: number };
  hidden?: boolean;
}
export type ZoneAlertLevel = 'normal' | 'heightened' | 'lockdown' | 'hostile';
export interface WorldZoneNode {
  id: string;
  name: string;
  description: string;
  type: ZoneType;
  discovered: boolean;
  visited: boolean;
  connections: WorldZoneConnection[];
  bg?: string;
  ambient?: string;
  atmosphere?: string;
  threatLevel: 'peaceful' | 'moderate' | 'dangerous' | 'deadly';
  tags?: string[];
  x?: number;
  y?: number;
  parentId?: string;
  tier?: number;
  controllingFaction?: string;
  alertLevel?: ZoneAlertLevel;
  requiresReputation?: { factionId: string; minStanding: FactionStanding };
}
export interface WorldZoneGraph {
  currentZoneId: string;
  nodes: Record<string, WorldZoneNode>;
}
export interface CompanionDiaryEntry {
  id: string;
  turn: number;
  characterId: string;
  authorName: string;
  location: string;
  timeOfDay: string;
  title: string;
  text: string;
  mood: 'hopeful' | 'tense' | 'exhausted' | 'intrigued' | 'affectionate' | 'cautious';
  createdAt: number;
}
export interface Beat {
  id: string;
  text: string;
  title?: string;
  trigger?: string;
  kind?: BeatKind;
  condition?: string;
  status: BeatStatus;
  auto?: boolean;
  act?: number;
  reachedAt?: number;
}
export interface Arc {
  id: string;
  title: string;
  description?: string;
  beats: Beat[];
}
export interface StageStartState {
  hp?: number;
  maxHp?: number;
  gold?: number;
  skills?: Record<string, number>;
  inventory?: any[];
  clocks?: DangerClock[];
  quests?: QuestItem[];
  facts?: any[];
  customResources?: StageResourceDefinition[];
  location?: string;
  timeOfDay?: string;
  weather?: string;
  factions?: StageFaction[];
  abilities?: StageAbility[];
  [key: string]: any;
}
export interface SoulStageScene {
  id: string;
  schema_version?: 2 | 3;
  title: string;
  description: string;
  goal?: string;
  mainQuestId?: string;
  win?: string;
  lose?: string;
  starting_bg: string;
  party: StagePartyMember[];
  party_characters?: string[];
  gm_directive: string;
  clocks: DangerClock[];
  quests: QuestItem[];
  npcs?: StageNpc[];
  dice_rolls_enabled: boolean;
  created_at: string;
  last_played?: string;
  genre?: StageGenre;
  ruleset?: StageRuleset;
  resource_definitions?: StageResourceDefinition[];
  enabled_modules?: StageModulesConfig;
  factions?: StageFaction[];
  abilities?: StageAbility[];
  world_context?: string;
  starting_location?: string;
  time_of_day?: 'Morning' | 'Day' | 'Evening' | 'Night';
  gm_tone?: string;
  narrator_style?: string;
  starting_ambient?: string;
  disable_ambient?: boolean;
  lorebooks?: string[];
  location_map?: LocationMapEntry[];
  opening_narration?: string;
  first_message?: string;
  backdrop_prompt?: string;
  solo_mode?: boolean;
  conversation_method?: string;
  persona?: string;
  max_actor_depth?: number;
  npc_cap?: number;
  lock_bg?: boolean;
  difficulty?: StageDifficulty;
  optional_verbs?: OptionalVerb[];
  start_state?: StageStartState;
  beats?: Beat[];
  arcs?: Arc[];
  atmosphere?: string;
  announce_queue?: string[];
  legacy_extra?: Record<string, any>;
}
export interface StageChoice {
  id: string;
  text: string;
  prompt?: string;
  type: 'encounter' | 'discovery' | 'visitor' | 'twist' | 'romance' | 'rest' | 'none';
  companion?: string;
  recipient?: string | null;
  check?: { stat: string; dc?: number; dcWord?: 'easy' | 'normal' | 'hard' };
  faction?: { factionId: string; label?: string };
  ability?: { abilityId: string; label?: string };
}
export interface PendingCheck {
  stat: string;
  dc: number;
  reason: string;
  origin: 'variant' | 'gm' | 'intent';
  dcWord?: 'easy' | 'normal' | 'hard';
  action?: string;
  turn?: number;
  mode?: TurnMode;
  stakes?: { success?: string; failure?: string };
}
export type CheckOutcomeKind = 'strong' | 'weak' | 'failure' | 'extreme' | 'fumble';
export interface RollRecord {
  id: string;
  timestamp: number;
  formula: string;
  statName?: string;
  statBonus: number;
  diceRoll: number;
  total: number;
  dc?: number;
  success?: boolean;
  isCritSuccess?: boolean;
  isCritFail?: boolean;
  label?: string;
  outcome?: CheckOutcomeKind;
}
export interface StageSessionMessage {
  id: string;
  turn: number;
  author: string;
  is_user: boolean;
  text: string;
  timestamp: string;
  kind?: 'gm' | 'actor' | 'player' | 'system' | 'roll';
  turn_mode?: TurnMode;
  dice_roll?: DiceRollResult;
  whisper_to?: string;
  present_actors?: string[];
  overheard_by?: string[];
  location?: string;
  edited?: boolean;
}
export interface StageActorState {
  characterId: string;
  displayName: string;
  hp: number;
  maxHp: number;
  statuses: Array<{ name: string; turns: number | null }>;
  skills: Record<string, number>;
  position: string;
  inventory: InventoryItem[];
  varsSnapshot: Record<string, { name: string; value: string | number }>;
  brief: string;
  summary: string;
  stageMemory?: string;
  lorebooks?: string[];
  dirty: boolean;
  down?: boolean;
  left?: boolean;
}
export interface StageNpc {
  id: string;
  name: string;
  archetype: string;
  personality: string;
  position: string;
  brief?: string;
  role?: string;
  description?: string;
  active: boolean;
  notes: string[];
  inventory?: InventoryItem[];
}
export interface StageRelation {
  from: string;
  to: string;
  value: number;
}
export interface StageLedgerEntry {
  id: string;
  turn: number;
  kind: string;
  text: string;
}
export interface StageSnapshot {
  id: string;
  turn: number;
  label: string;
  createdAt: string;
  state: Pick<
    StageSessionState,
    | 'chatLog'
    | 'actors'
    | 'npcs'
    | 'relations'
    | 'ledger'
    | 'activeClocks'
    | 'activeQuests'
    | 'storyArcs'
    | 'beatChronicle'
    | 'playerInventory'
    | 'resources'
    | 'customResources'
    | 'trackers'
    | 'playerStatuses'
    | 'playerSkills'
    | 'turnCounter'
    | 'turnNumber'
    | 'turnMode'
    | 'worldState'
    | 'worldFacts'
    | 'summary'
    | 'pendingChoices'
    | 'pendingCheck'
    | 'campaignState'
    | 'threats'
    | 'titles'
    | 'beliefs'
    | 'soulMirrorCursor'
    | 'lastCrisisResolvedTurn'
    | 'appliedItemEffect'
    | 'announce_queue'
    | 'metrics'
    | 'stageMemory'
    | 'zoneGraph'
    | 'companionDiaries'
    | 'factions'
    | 'abilities'
    | 'factionLedger'
  >;
}
export interface StageCheckpoint {
  turn: number;
  timestamp: number;
  snapshot: StageSnapshot['state'];
}
export interface StageMemoryInfo {
  summary: string;
  atmosphere: string;
}
export interface StageSessionState {
  schema_version?: 5 | 6;
  sceneId: string;
  revision: number;
  turnCounter: number;
  turnNumber: number;
  turnMode: TurnMode;
  targetActor: string;
  whisperTo: string;
  chatLog: StageSessionMessage[];
  summary: any;
  worldState: {
    location: string;
    timeOfDay: string;
    weather?: string;
    atmosphere?: string;
    ambientTrack?: string | null;
    customVars?: Record<string, string | number>;
  };
  worldFacts: any[];
  beliefs?: EpistemicBelief[];
  activeClocks: DangerClock[];
  activeQuests: QuestItem[];
  storyArcs?: Arc[];
  beatChronicle?: Beat[];
  playerInventory: InventoryItem[];
  playerHp?: number;
  playerMaxHp?: number;
  playerGold?: number;
  customResources?: StageResourceDefinition[];
  trackers?: Record<string, number>;
  resources: {
    hp: number;
    maxHp: number;
    gold: number;
  } & Record<string, number>;
  appliedItemEffect?: {
    item: string;
    summary: string;
    turn: number;
    owner?: string;
    ownerName?: string;
    verb?: string;
    amount?: number;
  } | null;
  playerStatuses: Array<{ name: string; turns: number | null }>;
  playerSkills: Record<string, number>;
  actors: Record<string, StageActorState>;
  npcs: StageNpc[];
  relations: StageRelation[];
  pendingChoices: StageChoice[];
  pendingCheck?: PendingCheck | null;
  campaignState?: 'active' | 'victory' | 'defeat';
  threats?: StageThreat[];
  titles?: StageTitle[];
  soulMirrorCursor?: number;
  lastCrisisResolvedTurn?: number;
  announce_queue: string[];
  ledger: StageLedgerEntry[];
  snapshots: StageSnapshot[];
  checkpoints: StageCheckpoint[];
  diagnostics: Diagnostic[];
  rawGmLog?: Array<{ turn: number; raw: string }>;
  metrics?: {
    totalPromptTokens?: number;
    lastTurnDurationMs?: number;
  };
  stageMemory?: StageMemoryInfo;
  zoneGraph?: WorldZoneGraph;
  companionDiaries?: CompanionDiaryEntry[];
  factions?: StageFaction[];
  abilities?: StageAbility[];
  factionLedger?: StageFactionLedgerEntry[];
}
