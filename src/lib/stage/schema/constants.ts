export const STAGE_SCHEMA_VERSION_SCENE = 3;
export const STAGE_SCHEMA_VERSION_SESSION = 6;
export const STORAGE_KEY_STAGE_SCENES = 'sow_stage_scenes_v4';
export const STORAGE_KEY_STAGE_FOLDERS = 'sow_stage_folders_v4';
export const STORAGE_KEY_STAGE_SESSION = 'sow_stage_session_v4';
export const STORAGE_KEY_STAGE_PINNED = 'sow_stage_pinned_v1';
export const STORAGE_KEY_STAGE_PANELS = 'sow_stage_panels_v3';
export const MAX_FACTS_LIMIT = 40;
export const MAX_PROMPT_FACTS = 20;
export const MAX_LEDGER_LIMIT = 60;
export const MAX_PROMPT_LEDGER = 8;
export const MAX_DIAGNOSTICS_LIMIT = 100;
export const MAX_RAW_GM_LOG_LIMIT = 10;
export const MAX_SNAPSHOTS_LIMIT = 20;
export const MAX_CHECKPOINTS_RING = 8;
export const MAX_NPC_NOTES_LIMIT = 12;
export const SPINE_WINDOW = 4;
export const BEAT_CHRONICLE_LIMIT = 60;
export const MAX_ACTIVE_CLOCKS = 4;
export const MAX_ACTIVE_QUESTS = 12;
export const MAX_OBJECTIVES_LIMIT = 8;
export const MAX_NPCS_ROSTER = 32;
export const MAX_NPC_CAP = 8;
export const MIN_NPC_CAP = 1;
export const DEFAULT_NPC_CAP = 3;
export const MAX_FACTIONS_LIMIT = 24;
export const MAX_PROMPT_FACTIONS = 8;
export const MAX_ABILITIES_LIMIT = 32;
export const MAX_PROMPT_ABILITIES = 12;
export const MAX_FACTION_LEDGER_LIMIT = 30;
export const FACTION_REPUTATION_MIN = -100;
export const FACTION_REPUTATION_MAX = 100;
export const FACTION_STANDING_THRESHOLDS = {
  hostile: { min: -100, max: -50, label: 'Hostile' },
  unfriendly: { min: -49, max: -15, label: 'Unfriendly' },
  neutral: { min: -14, max: 24, label: 'Neutral' },
  friendly: { min: 25, max: 64, label: 'Friendly' },
  allied: { min: 65, max: 100, label: 'Allied' },
} as const;
export const MAX_LORE_TOKENS_BUDGET = 1500;
export const MAX_SUMMARY_CHARS = 900;
export const MAX_RECENT_MESSAGES = 30;
export const DEFAULT_MAX_ACTOR_DEPTH = 3;
export const DC_LADDERS: Record<string, [number, number, number]> = {
  easy: [8, 11, 14],
  normal: [10, 14, 17],
  hard: [12, 16, 19],
  deadly: [14, 18, 21],
};
export const STAGE_LLM_TEMPERATURE = 0.8;
export const STAGE_LLM_TOP_P = 0.95;
export const STAGE_LLM_MAX_TOKENS = 1500;
export const CLOCK_SEGMENTS_MIN = 2;
export const CLOCK_SEGMENTS_MAX = 20;
export const GOLD_MIN = 0;
export const GOLD_MAX = 999999;
export const HP_MIN = 0;
export const HP_MAX = 9999;
export const TRACKER_VALUE_MAX = 999999;
export const MAX_TRACKERS = 32;
export const MAX_STATUSES_LIMIT = 24;
export const MAX_RELATIONS_LIMIT = 24;
export function difficultyLadder(diff?: string): [number, number, number] {
  const k = (diff || '').toLowerCase();
  return DC_LADDERS[k] || DC_LADDERS.normal;
}
export function isDiceActive(
  scene:
    | {
        ruleset?: string;
        dice_rolls_enabled?: boolean;
        enabled_modules?: { dice?: boolean } | null;
      }
    | null
    | undefined,
): boolean {
  if (!scene) return true;
  if ((scene.ruleset || 'd20') === 'narrative') return false;
  if (scene.dice_rolls_enabled === false) return false;
  if (scene.enabled_modules?.dice === false) return false;
  return true;
}
export const ITEM_CATEGORIES = [
  'weapon',
  'armor',
  'tool',
  'consumable',
  'key',
  'treasure',
  'quest',
  'misc',
] as const;
export const ABILITY_CATEGORIES = [
  'combat',
  'magic',
  'tech',
  'social',
  'stealth',
  'survival',
  'perk',
  'custom',
] as const;
