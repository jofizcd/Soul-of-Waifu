import { evaluateDiceRoll, DangerClockManager, type DiceRollResult } from '../utils/chat-parsers';
import { parseModelOutput } from '../utils/chat-parsers';
import { stripReasoningForPrompt } from '../utils/reasoning-tags';
import {
  filterStageStream,
  fuzzyFindName,
  makeDiagnostic,
  type QuestStatus as StageQuestStatus,
  type StateCommand,
  type Diagnostic as StageDiagnostic,
  stripStageTags,
} from '../utils/stage-tags';
import { detectDirectAddress, pickNextActor, visibleHistoryFor, buildFullCharacterActorPrompt, audiblePlayerActionFor, type ActorWorldDigest } from '../stage/engine/actors';
import {
  buildActorKnowledgeBlock,
  computePresentActors,
  removeEpistemicBelief,
  toggleEpistemicBeliefPin,
  upsertEpistemicBelief,
  type EpistemicBelief,
} from '../stage/schema/epistemic';
import { bondValueFor, bondValueBetween, evaluateCriticalStageConditions, bondLabel, getStagePersona, resolveStagePersonaKey } from '../stage/prompt/sections';
import {
  stagePromptTable,
  type StagePromptStrings,
} from '../i18n/stage_prompt';
import { stageDiagTable, fillDiagTemplate } from '../i18n/stage_diag';
import { RU_GENERIC_ITEM_PLACEHOLDERS } from '../i18n/stage_placeholders';
import { isTauri, importSoulStage, exportSoulStage, getCharacterShard, saveCharacterShard, stageAddNpcMemoryIpc, stageRecallNpcMemoryIpc, ensureSoulMemoryIpc, loadAllStageSessions, loadStageUi, saveStageUi } from '../ipc';
import { sendViaActiveProvider, resolveLocalEndpoint, type ProviderSettingsSnapshot } from '../api/chat-client';
import { settingsStore } from './settings.svelte';
import { modelsStore } from './models.svelte';
import { charactersStore, getMirrorShard } from './characters.svelte';
import { ambientStore } from './ambient.svelte';
import { sow_toast } from './toast.svelte';
import { appLogger } from '../utils/logger';
import { i18n } from '../i18n/translations.svelte';
import { STAGE_PLAYER_ALIASES, STAGE_SPEECH_VERBS, STAGE_SPEECH_TAIL, stripNarratorCharacterSentences } from '../i18n/lexicon';
import type {
  SoulStageScene,
  StagePartyMember,
  DangerClock,
  QuestItem,
  QuestStatus,
  StageResourceDefinition,
  InventoryItem,
  StageChoice,
  StageActorState,
  StageNpc,
  StageRelation,
  StageLedgerEntry,
  StageSnapshot,
  StageSessionState,
  StageSessionMessage,
  PendingCheck,
  RollRecord,
  StageViewMode,
  TurnMode,
  Beat,
  Arc,
  LocationMapEntry,
  StageStartState,
  ItemCategory,
  EquipmentSlot,
  StageFaction,
  StageAbility,
  QuestReward,
} from '../stage/schema/contracts';
import {
  STORAGE_KEY_STAGE_SCENES,
  STORAGE_KEY_STAGE_FOLDERS,
  STORAGE_KEY_STAGE_SESSION,
  STORAGE_KEY_STAGE_PINNED,
  STAGE_SCHEMA_VERSION_SESSION,
  MAX_FACTS_LIMIT,
  MAX_LEDGER_LIMIT,
  MAX_DIAGNOSTICS_LIMIT,
  MAX_RAW_GM_LOG_LIMIT,
  MAX_SNAPSHOTS_LIMIT,
  MAX_NPC_NOTES_LIMIT,
  STAGE_LLM_TEMPERATURE,
  STAGE_LLM_TOP_P,
  STAGE_LLM_MAX_TOKENS,
  GOLD_MIN,
  GOLD_MAX,
  HP_MIN,
  HP_MAX,
  ITEM_CATEGORIES,
  TRACKER_VALUE_MAX,
  MAX_TRACKERS,
  MAX_STATUSES_LIMIT,
  difficultyLadder,
  isDiceActive,
} from '../stage/schema/constants';
import { migrateSceneV1toV2, migrateSessionV3toV5, normalizeNpcList } from '../stage/schema/migrations';
import { STAGE_PRESETS, instantiatePresetScene } from '../stage/schema/presets';
import { normalizeWorldFact, normalizeWorldFacts, readWorldFacts } from '../stage/schema/world-facts';
import { normalizeTrackerTokens } from '../stage/ui/tracker-tokens';
import { stageStorage, slimSessionForStorage } from '../stage/io/storage';
import { exportScenePackage, importScenePackage, exportSessionToMarkdown, saveSessionMarkdown } from '../stage/io/export';
import { countTokensHeuristic } from '../stage/prompt/budget';
import { tokenStore } from './tokens.svelte';
import { configureNativeTokenizer } from '../utils/tokens';
import { resolveContextSize, computeResponseReserve } from '../core/context';
import { CHAT_CONTEXT_FALLBACK_TOKENS } from '../chat-constants';
import {
  assembleStagePrompt,
  buildGmPrompt,
  buildStagePromptSections,
  buildNarratorPrompt,
  buildArbiterPrompt,
  buildAbilityEchoPrompt,
  stagePromptBudget,
} from '../stage/prompt/builder';
import { parseArbiterOutput } from '../stage/agents/arbiter-agent';
import { buildIntentCheckPrompt, parseIntentCheck, type IntentCheck } from '../stage/agents/intent-agent';
import {
  transferItem,
  setItemCategory,
  addManualLedgerEntry,
  applyItemEffect,
  parseItemEffect,
  normalizeItemTags,
  itemMayCarryEffect,
  isQuestGateLocked,
  isItemGateLocked,
  spendItemCharge,
  tickItemCharges,
  statValueFor,
  migrateBeatStatus,
  normalizeClockList,
  normalizeQuestList,
  stepClockState,
} from '../stage/engine/manual';
import { pushCheckpoint } from '../stage/engine/checkpoints';
import { normalizeHeldState, slotForCategory, isEquippableCategory, isValidSlot, effectiveSkills, claimSlot } from '../stage/engine/equipment';
import { companionAidHints } from '../stage/engine/companion-aid';
import { evaluateSpineConditions, beatChronicle } from '../stage/engine/spine';
import { applyStateCommands } from '../stage/engine/apply';
import { applyFactionDelta, setFactionReputation, getFactionByIdOrName, getFactionStanding, factionCheckBonus, normalizeFactionList } from '../stage/engine/factions';
import { canUseAbility, useAbility, tickAbilityCooldowns, unlockAbility, normalizeAbilityList, createAbilityFull } from '../stage/engine/abilities';
import { computeTension, applyRestTurn } from '../stage/engine/tension';
import { tickThreatStatuses } from '../stage/engine/threats';
import { grantTitle, titleCheckBonus } from '../stage/engine/titles';
import {
  resolveRulesetCheck,
  resolveDcFromDifficulty,
  rollRecordToResult,
  type RulesetCheckResult,
} from '../stage/engine/dice';
import { runStageMemoryAgent } from '../stage/memory/stage-memory-agent';
import { syncPartyMemory } from '../stage/memory/sync-party';
import { normalizeZoneGraph, currentZoneNode, canTravelTo, travelToZone, getVisibleExits, matchLocationEntry, isConfidentLocationMatch } from '../stage/engine/world-zones';
import { buildDirectorPrompt, parseDirectorOutput } from '../stage/agents/director-agent';
import { appendDirectorArc, spineBeats, currentBeat } from '../stage/engine/spine';
import { buildCompanionDiaryPrompt, parseDiaryOutput, addCompanionDiaryEntry } from '../stage/memory/companion-diary';
export type {
  StagePartyMember,
  StageViewMode,
  TurnMode,
  StageSessionMessage,
  InventoryItem,
  StageChoice,
  StageActorState,
  StageNpc,
  StageRelation,
  StageLedgerEntry,
  StageSnapshot,
  StageSessionState,
  SoulStageScene,
  DangerClock,
  QuestItem,
  QuestStatus,
  Beat,
  LocationMapEntry,
  StageStartState,
  PendingCheck,
  RollRecord,
  ItemCategory,
  EquipmentSlot,
};
export {
  buildGmPrompt,
  buildStagePromptSections,
  assembleStagePrompt,
  countTokensHeuristic,
  difficultyLadder,
  isDiceActive,
  syncPartyMemory,
  STAGE_PRESETS,
  stagePromptBudget,
};
function evictStaleSessionMirrors(_exceptKey: string): boolean {
  return false;
}

function safeSet(key: string, value: string): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err: any) {
    const quota =
      err?.name === 'QuotaExceededError' ||
      err?.code === 22 ||
      /quota/i.test(String(err?.message || ''));
    appLogger.warn('Soul Stage', `Failed to persist ${key}: ${String(err?.message || err).slice(0, 200)}`);
    if (quota) {
      if (evictStaleSessionMirrors(key)) {
        try {
          localStorage.setItem(key, value);
          return true;
        } catch {}
      }
      sow_toast(i18n.t.stage.quotaFull, 'Soul Stage', 'warning', 4000);
    }
    return false;
  }
}

const MAX_LIVE_CHATLOG = 500;









function stripNarratorVoiceLines(text: string, names: string[]): { text: string; removed: number } {
  if (!text) return { text, removed: 0 };
  const escaped = names
    .map((n) => (n || '').trim())
    .filter((n) => n.length >= 2)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (escaped.length === 0) return { text, removed: 0 };
  const who = `(?:${escaped.join('|')}|${STAGE_PLAYER_ALIASES})`;
  const speechVerbs = STAGE_SPEECH_VERBS;
  const patterns = [

    new RegExp(`^\\s*${who}\\s*:\\s*["“«]`, 'iu'),

    new RegExp(`^\\s*${who}\\s+${speechVerbs}\\b[^\\n]*["“«]`, 'iu'),

    /^\s*[-—–]\s*[^-—–\n]*["“«]/u,
    new RegExp(`^\\s*${who}\\s+${speechVerbs}\\s+${STAGE_SPEECH_TAIL}`, 'iu'),
  ];
  let removed = 0;
  const kept = text.split('\n').filter((line) => {
    if (patterns.some((re) => re.test(line))) {
      removed++;
      return false;
    }
    return true;
  });
  if (removed === 0) return { text, removed: 0 };
  return { text: kept.join('\n').replace(/\n{3,}/g, '\n\n').trim(), removed };
}

let _stageEntropyCounter = 0;
function stageEntropy(): string {
  _stageEntropyCounter = (_stageEntropyCounter + 1) % 10000000;
  return `${Math.random().toString(36).slice(2, 8)}${_stageEntropyCounter.toString(36)}`;
}

const DEFAULT_ACTOR_HP = 20;


function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}


function startStateForActor(
  startState: Record<string, any> | undefined | null,
  characterId: string,
  displayName: string
): Record<string, any> {
  const table = startState?.actors;
  if (!table || typeof table !== 'object' || Array.isArray(table)) return {};
  const entry = table[characterId] ?? table[displayName];
  return entry && typeof entry === 'object' && !Array.isArray(entry) ? entry : {};
}


function sanitizeSkillMap(skills: unknown): Record<string, number> {
  if (!skills || typeof skills !== 'object' || Array.isArray(skills)) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(skills as Record<string, unknown>)) {
    const name = key.trim();
    const n = Number(value);
    if (name && Number.isFinite(n)) out[name] = Math.round(n);
  }
  return out;
}

const GENERIC_ITEM_PLACEHOLDERS = new Set<string>([
  'item',
  'item name',
  'unknown',
  'unknown item',
  'unknown_item',
  'none',
  'null',
  'undefined',
  'n/a',
  ...RU_GENERIC_ITEM_PLACEHOLDERS,
]);

function normalizeInventory(items: unknown): InventoryItem[] {
  if (!Array.isArray(items)) return [];
  const mapped = items
    .filter((raw: any) => {
      if (!raw || typeof raw !== 'object') return false;
      const n = String(raw.name || '').trim();
      return n && !GENERIC_ITEM_PLACEHOLDERS.has(n.toLowerCase());
    })
    .slice(0, 200)
    .map((raw: any, idx: number) => {
      const category = typeof raw.category === 'string' && (ITEM_CATEGORIES as readonly string[]).includes(raw.category) ? raw.category : 'misc';
      return {
        id: String(raw.id || `item_start_${idx}_${Date.now()}`),
        name: String(raw.name).trim().slice(0, 80),
        quantity: clampInt(raw.quantity ?? 1, 1, 99, 1),
        category: category as InventoryItem['category'],
        description: raw.description ? String(raw.description).slice(0, 500) : undefined,
        note: raw.note ? String(raw.note).slice(0, 200) : undefined,
        slot: isValidSlot(raw.slot) ? raw.slot : undefined,
        equipped: !!raw.equipped,
        useEffect: raw.useEffect ? String(raw.useEffect).slice(0, 120) : undefined,
        tags: normalizeItemTags(raw.tags),
        requiresItem: raw.requiresItem ? String(raw.requiresItem).trim().slice(0, 80) : undefined,
        charges: Number.isFinite(Number(raw.charges)) ? Math.max(0, Math.min(99, Math.trunc(Number(raw.charges)))) : undefined,
        rechargeTurns: Number.isFinite(Number(raw.rechargeTurns)) ? Math.max(0, Math.min(99, Math.trunc(Number(raw.rechargeTurns)))) : undefined,
        rechargeIn: Number.isFinite(Number(raw.rechargeIn)) ? Math.max(0, Math.min(99, Math.trunc(Number(raw.rechargeIn)))) : undefined,
        soak: Number.isFinite(Number(raw.soak)) ? Math.max(0, Math.min(20, Math.trunc(Number(raw.soak)))) : undefined,
        grants: raw.grants ? String(raw.grants).trim().slice(0, 40) : undefined,
        damage: raw.damage ? String(raw.damage).trim().slice(0, 40) : undefined,
        lockedHint: raw.lockedHint ? String(raw.lockedHint).slice(0, 200) : undefined,
      };
    });
  return normalizeHeldState(mapped);
}


function normalizeStatusList(statuses: unknown): Array<{ name: string; turns: number | null }> {
  if (!Array.isArray(statuses)) return [];
  const out: Array<{ name: string; turns: number | null }> = [];
  for (const raw of statuses) {
    const name = typeof raw === 'string' ? raw.trim() : String(raw?.name || '').trim();
    if (!name) continue;
    const turnsRaw = typeof raw === 'string' ? null : raw?.turns;
    const turns = turnsRaw === null || turnsRaw === undefined ? null : clampInt(turnsRaw, 0, 999, 0);
    out.push({ name, turns });
    if (out.length >= MAX_STATUSES_LIMIT) break;
  }
  return out;
}

export class StageStore {
  viewMode = $state<StageViewMode>('lobby');
  private editorReturnView: StageViewMode = 'lobby';
  ready = $state(false);
  initError = $state<string | null>(null);
  scenes = $state<Record<string, SoulStageScene>>({});
  sceneFolders = $state<Record<string, string[]>>({});
  pinnedSceneId = $state<string | null>(null);
  activeSceneId = $state<string | null>(null);
  editingSceneId = $state<string | null>(null);

  editorOpenToken = $state(0);
  session = $state<StageSessionState | null>(null);
  gmThinking = $state(false);
  currentActorThinking = $state<string | null>(null);
  streamingText = $state('');

  streamingActorName = $state<string | null>(null);
  streamingActorText = $state('');
  diceHistory = $state<DiceRollResult[]>([]);
  turnAbort = $state<AbortController | null>(null);

  private turnSeq = 0;
  private sessionGeneration = 0;
  autoPlayCount = $state(0);
  autoPlayActive = $state(false);

  private pendingCheckAction = $state('');

  private pendingFreeRoll = $state<DiceRollResult | null>(null);

  directorThinking = $state(false);
  private lastDirectorRefillTurn = 0;
  private directorSeq = 0;

  diaryThinking = $state(false);
  private lastDiaryTurn = 0;

  private saveSessionTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingSessionFlush: Promise<void> | null = null;
  private lastSessionReadError: string | null = null;
  private lastSessionRaw: string | null = null;
  private playerTurnInProgress = false;




  private desktopSessionCache = new Map<string, any>();
  private stageUiState: { activeSceneId: string | null; pinnedSceneId: string | null } = {
    activeSceneId: null,
    pinnedSceneId: null,
  };
  private desktopSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private desktopUiSaveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.init();
  }

  activeScene = $derived(this.activeSceneId ? this.scenes[this.activeSceneId] : null);
  editingScene = $derived(this.editingSceneId ? this.scenes[this.editingSceneId] : null);
  canAutoPlay = $derived(!this.gmThinking && !!this.session && !this.session.pendingCheck);

  private canMutateCampaign(): boolean {
    if (!this.session) return false;
    const outcome = this.gameOutcome;
    if (!outcome) return true;
    sow_toast(
      outcome === 'defeat' ? i18n.t.stage.defeatText : i18n.t.stage.victoryText,
      'Soul Stage',
      'warning',
      3500,
    );
    return false;
  }

  private deriveCampaignOutcome(): 'victory' | 'defeat' | null {
    if (!this.session) return null;
    const hp = this.session.resources?.hp;
    if (typeof hp === 'number' && hp <= 0) return 'defeat';
    const scene = this.activeScene?.id === this.session.sceneId
      ? this.activeScene
      : this.scenes[this.session.sceneId];
    const mainId = scene?.mainQuestId;
    if (mainId) {
      const quests: any[] = (this.session as any).activeQuests || (this.session as any).quests || [];
      const quest = quests.find((q) => q.id === mainId || q.title === mainId);
      if (quest?.status === 'completed') return 'victory';
    }
    return null;
  }

  private syncCampaignState(): void {
    if (!this.session) return;
    if (this.session.campaignState === 'victory' || this.session.campaignState === 'defeat') return;
    const outcome = this.deriveCampaignOutcome();
    this.session.campaignState = outcome || 'active';
  }

  get gameOutcome(): 'victory' | 'defeat' | null {
    if (!this.session) return null;
    if (this.session.campaignState === 'victory' || this.session.campaignState === 'defeat') {
      return this.session.campaignState;
    }
    return this.deriveCampaignOutcome();
  }


  openEditor(sceneId: string): void {
    if (!this.scenes[sceneId]) return;
    this.editorReturnView = this.viewMode === 'session' ? 'session' : 'lobby';
    this.editingSceneId = sceneId;
    this.editorOpenToken += 1;
    this.viewMode = 'editor';
  }


  closeEditor(): void {
    this.editingSceneId = null;
    this.viewMode = this.editorReturnView === 'session' && this.session ? 'session' : 'lobby';
    this.editorReturnView = 'lobby';
  }



  isNpcPartyId(characterId: string | null | undefined): boolean {
    const id = String(characterId || '').trim().toLowerCase();
    return id.startsWith('npc_');
  }


  isMissingCharacterId(characterId: string | null | undefined): boolean {
    if (!characterId) return false;
    if (this.isNpcPartyId(characterId)) return false;
    if (!charactersStore.initialized) return false;
    return !this.findCharacter(characterId);
  }

  private brokenKeySet(ids: Array<string | null | undefined>): Set<string> {
    const out = new Set<string>();
    for (const raw of ids) {
      const s = String(raw || '').trim();
      if (!s) continue;
      out.add(s);
      out.add(s.toLowerCase());
      const found = this.findCharacter(s);


      if (found) {
        out.add(found.id);
        out.add(found.id.toLowerCase());
        out.add(found.name);
        out.add(found.name.toLowerCase());
      }
    }
    return out;
  }

  private pruneActorsInSession(session: StageSessionState, broken: Set<string>): string[] {
    if (!session?.actors) return [];
    const removed: string[] = [];
    for (const key of Object.keys(session.actors)) {
      const actor = (session.actors as Record<string, StageActorState>)[key];
      const cid = actor?.characterId || key;
      const display = actor?.displayName || '';
      const hit =
        broken.has(cid) ||
        broken.has(key) ||
        broken.has(display) ||
        broken.has(String(cid || '').toLowerCase()) ||
        broken.has(String(key || '').toLowerCase()) ||
        broken.has(String(display || '').toLowerCase()) ||
        this.isMissingCharacterId(cid);
      if (hit) {
        removed.push(display || cid || key);
        delete (session.actors as Record<string, StageActorState>)[key];
      }
    }
    if (removed.length > 0) {
      const lowered = new Set(removed.map((n) => String(n || '').toLowerCase()));
      if (session.targetActor && lowered.has(String(session.targetActor).toLowerCase())) {
        session.targetActor = '';
      }
      if (session.whisperTo && lowered.has(String(session.whisperTo).toLowerCase())) {
        session.whisperTo = '';
      }
      if (Array.isArray(session.pendingChoices) && session.pendingChoices.length > 0) {
        for (const c of session.pendingChoices) {
          if (c?.companion && lowered.has(String(c.companion).toLowerCase())) {
            delete (c as any).companion;
          }
          if (c.recipient && lowered.has(c.recipient.toLowerCase())) c.recipient = null;
        }
      }
      if (Array.isArray(session.relations) && session.relations.length > 0) {
        session.relations = session.relations.filter(
          (r) => !lowered.has(String(r?.from || '').toLowerCase()) && !lowered.has(String(r?.to || '').toLowerCase()),
        );
      }
    }
    return removed;
  }


  purgeMissingSessionActors(session: StageSessionState | null | undefined): string[] {
    if (!session?.actors) return [];
    const ghosts: string[] = [];
    for (const key of Object.keys(session.actors)) {
      const actor = (session.actors as Record<string, StageActorState>)[key];
      const cid = actor?.characterId || key;
      if (this.isMissingCharacterId(cid) && !this.findCharacter(key)) ghosts.push(cid || key);
    }
    if (ghosts.length === 0) return [];
    return this.pruneActorsInSession(session, this.brokenKeySet(ghosts));
  }

  partyNames(scene: SoulStageScene | null | undefined): string[] {
    if (!scene) return [];
    return this.partyOf(scene)
      .filter((m) => {
        if (this.isMissingCharacterId(m.characterId)) return false;
        const a = this.session?.actors?.[m.characterId];
        return !a?.down && !a?.left;
      })
      .map((m) => {
        const found = this.findCharacter(m.characterId);
        return found?.name || (this.session?.actors?.[m.characterId]?.displayName) || m.characterId;
      })
      .filter((name, idx, arr) => {

        if (!name || !name.trim()) return false;
        if (arr.indexOf(name) !== idx) return false;
        if (!this.findCharacter(name) && !Object.values(this.session?.actors || {}).some((a) => a.displayName === name && this.isNpcPartyId(a.characterId))) {
          const member = this.partyOf(scene).find((m) => {
            const f = this.findCharacter(m.characterId);
            return (f?.name || (this.session?.actors?.[m.characterId]?.displayName) || m.characterId) === name;
          });
          if (member && this.isMissingCharacterId(member.characterId)) return false;
        }
        return true;
      });
  }


  private buildActorState(
    member: StagePartyMember,
    startState: StageStartState | undefined,
    scene: SoulStageScene,
  ): StageActorState {
    const char = this.findCharacter(member.characterId);
    const name = char?.name || member.characterId;
    const actorStart = startStateForActor(startState, member.characterId, name);
    const maxHp = clampInt(actorStart.maxHp ?? startState?.maxHp, 1, HP_MAX, DEFAULT_ACTOR_HP);
    const hp = clampInt(actorStart.hp, HP_MIN, maxHp, maxHp);
    return {
      characterId: member.characterId,
      displayName: name,
      hp,
      maxHp,
      statuses: normalizeStatusList(actorStart.statuses),
      skills: sanitizeSkillMap(actorStart.skills ?? startState?.skills),
      position: String(actorStart.position || scene.starting_location || '').trim(),
      inventory: normalizeInventory(actorStart.inventory),
      varsSnapshot: {},
      brief: String(actorStart.brief || ''),
      summary: '',
      lorebooks: [],
      dirty: false,
    };
  }


  private ensureActorStates(
    actors: Record<string, StageActorState>,
    startState: StageStartState | undefined,
    scene: SoulStageScene,
  ): string[] {
    const missing: string[] = [];
    for (const m of this.partyOf(scene)) {
      if (!m?.characterId || actors[m.characterId]) continue;

      if (this.isMissingCharacterId(m.characterId)) {
        missing.push(m.characterId);
        continue;
      }
      missing.push(m.characterId);
      actors[m.characterId] = this.buildActorState(m, startState, scene);
    }
    return missing;
  }

  partyOf(scene: SoulStageScene | null | undefined): StagePartyMember[] {
    if (!scene) return [];
    const base: StagePartyMember[] = [];
    if (Array.isArray(scene.party) && scene.party.length > 0) {
      base.push(...scene.party);
    } else if (Array.isArray(scene.party_characters)) {
      base.push(
        ...scene.party_characters.map((name) => {
          const found = charactersStore.characters.find((c) => c.name === name);
          return { characterId: found?.id || name };
        }),
      );
    }

    if (this.session && this.session.sceneId === scene.id && this.session.actors) {
      const knownIds = new Set(base.map((m) => m.characterId.toLowerCase()));
      for (const actor of Object.values(this.session.actors)) {
        if (!actor.characterId) continue;

        if (this.isMissingCharacterId(actor.characterId)) continue;
        const lowerId = actor.characterId.toLowerCase();
        const lowerName = (actor.displayName || '').toLowerCase();
        if (!knownIds.has(lowerId) && !knownIds.has(lowerName)) {
          knownIds.add(lowerId);
          base.push({
            characterId: actor.characterId,
            brief: actor.brief,
          });
        }
      }
    }

    return base;
  }


  cleanPartyOf(scene: SoulStageScene | null | undefined): StagePartyMember[] {
    if (!scene) return [];
    const out: StagePartyMember[] = [];
    if (Array.isArray(scene.party) && scene.party.length > 0) {
      for (const m of scene.party) {
        if (!m?.characterId || this.isMissingCharacterId(m.characterId)) continue;
        out.push(m);
      }
    } else if (Array.isArray(scene.party_characters)) {
      for (const name of scene.party_characters) {
        const found = charactersStore.characters.find((c) => c.name === name);
        const id = found?.id || name;
        if (this.isMissingCharacterId(id)) continue;
        out.push({ characterId: id });
      }
    }
    return out;
  }

  findCharacter(characterId: string) {
    if (!characterId) return undefined;
    return (
      charactersStore.characters.find((c) => c.id === characterId) ||
      charactersStore.characters.find((c) => c.name === characterId)
    );
  }

  canStartScene(sceneId: string): boolean {
    const s = this.scenes[sceneId];
    if (!s) return false;
    if (s.solo_mode) return true;
    return this.cleanPartyOf(s).length > 0;
  }

  validateParty(sceneId: string): { ok: boolean; broken: string[] } {
    const s = this.scenes[sceneId];
    if (!s) return { ok: true, broken: [] };
    const broken: string[] = [];
    const seen = new Set<string>();
    const pushBroken = (id: string) => {
      const key = String(id || '').toLowerCase();
      if (!id || seen.has(key)) return;
      seen.add(key);
      broken.push(id);
    };

    for (const m of (s.party || [])) {
      if (m?.characterId && this.isMissingCharacterId(m.characterId)) pushBroken(m.characterId);
    }
    if (Array.isArray((s as any).party_characters)) {
      for (const n of (s as any).party_characters) {
        const found = this.findCharacter(n);
        if (!found && !this.isNpcPartyId(n)) pushBroken(n);
      }
    }


    const collectActors = (actors: Record<string, StageActorState> | undefined) => {
      if (!actors) return;
      for (const [key, a] of Object.entries(actors)) {
        const cid = a?.characterId || key;
        if (cid && this.isMissingCharacterId(cid) && !this.findCharacter(key)) pushBroken(cid);
      }
    };
    if (this.session && this.session.sceneId === sceneId) collectActors(this.session.actors);
    const persisted = this.readSessionMirror(sceneId);
    if (persisted?.actors) collectActors(persisted.actors as Record<string, StageActorState>);
    return { ok: broken.length === 0, broken };
  }

  stripBrokenMembers(sceneId: string) {
    const scene = this.scenes[sceneId];
    if (!scene) return;
    const check = this.validateParty(sceneId);
    if (check.broken.length === 0) {


      let touched = false;
      if (this.session && this.session.sceneId === sceneId) {
        touched = this.purgeMissingSessionActors(this.session).length > 0 || touched;
      }
      const persisted = this.readSessionMirror(sceneId);
      if (persisted?.actors) {
        const before = Object.keys(persisted.actors).length;
        this.purgeMissingSessionActors(persisted as any);
        if (Object.keys((persisted as any).actors || {}).length !== before) {
          this.writeSessionMirror(sceneId, persisted);
          touched = true;
        }
      }
      if (touched) {
        this.saveToStorage();
        this.persistSession();
      }
      return;
    }
    const broken = this.brokenKeySet(check.broken);
    scene.party = (scene.party || []).filter((m) => {
      const id = String(m?.characterId || '');
      return !broken.has(id) && !broken.has(id.toLowerCase()) && !this.isMissingCharacterId(m?.characterId);
    });
    if ((scene as any).party_characters) {
      (scene as any).party_characters = ((scene as any).party_characters as string[]).filter((n) => {
        const sname = String(n || '');
        if (broken.has(sname) || broken.has(sname.toLowerCase())) return false;
        const found = charactersStore.characters.find((c) => c.name === n);
        const id = found?.id || n;
        return !this.isMissingCharacterId(id);
      });
    }
    if (this.session && this.session.sceneId === sceneId) {
      this.pruneActorsInSession(this.session, broken);
      this.purgeMissingSessionActors(this.session);
    }
    const persisted = this.readSessionMirror(sceneId);
    if (persisted) {
      let dirty = false;
      if (Array.isArray(persisted?.session?.actors) || persisted?.actors) {
        const target = (persisted as any).actors || (persisted as any).session?.actors;
        if (target) {
          const fake = { actors: target } as any;
          if (this.pruneActorsInSession(fake, broken).length > 0) dirty = true;
          if (this.purgeMissingSessionActors(fake).length > 0) dirty = true;
        }
      } else if (persisted?.actors) {
        if (this.pruneActorsInSession(persisted as any, broken).length > 0) dirty = true;
        if (this.purgeMissingSessionActors(persisted as any).length > 0) dirty = true;
      }
      if (dirty) this.writeSessionMirror(sceneId, persisted);
    }
    this.saveToStorage();
    this.persistSession();
  }


  pruneDeletedCharacterEverywhere(characterIdOrName: string): string[] {
    const target = String(characterIdOrName || '').trim();
    if (!target) return [];
    const broken = this.brokenKeySet([target]);


    const touchedScenes: string[] = [];
    for (const [id, scene] of Object.entries(this.scenes)) {
      const beforeParty = (scene.party || []).length;
      const beforeLegacy = Array.isArray((scene as any).party_characters) ? ((scene as any).party_characters as string[]).length : 0;
      scene.party = (scene.party || []).filter((m) => {
        const mid = String(m?.characterId || '');
        return !broken.has(mid) && !broken.has(mid.toLowerCase());
      });
      if (Array.isArray((scene as any).party_characters)) {
        (scene as any).party_characters = ((scene as any).party_characters as string[]).filter(
          (n) => !broken.has(String(n || '')) && !broken.has(String(n || '').toLowerCase()),
        );
      }
      if ((scene.party || []).length !== beforeParty || ((scene as any).party_characters?.length || 0) !== beforeLegacy) {
        touchedScenes.push(id);
      }
      if (this.session && this.session.sceneId === id) {
        this.pruneActorsInSession(this.session, broken);
      }
      const persisted = this.readSessionMirror(id);
      if (persisted?.actors || persisted?.session?.actors) {
        const holder: any = persisted?.actors ? persisted : persisted?.session;
        if (holder?.actors && this.pruneActorsInSession(holder, broken).length > 0) {
          this.writeSessionMirror(id, persisted);
        }
      }
    }
    if (touchedScenes.length > 0) this.saveToStorage();
    if (this.session) this.persistSession();
    return touchedScenes;
  }

  async renameCharacterEverywhere(oldName: string, newName: string): Promise<string[]> {
    const oldTarget = String(oldName || '').trim();
    const newTarget = String(newName || '').trim();
    if (!oldTarget || !newTarget || oldTarget === newTarget) return [];
    const same = (a: unknown, b: string) => String(a || '').trim().toLowerCase() === b.toLowerCase();
    const oldLower = oldTarget.toLowerCase();
    const touchedScenes: string[] = [];

    const renameState = (state: any, seen: Set<any>): boolean => {
      if (!state || typeof state !== 'object' || seen.has(state)) return false;
      seen.add(state);
      let touched = false;

      if (state.actors && typeof state.actors === 'object') {
        for (const [key, rawActor] of Object.entries<any>(state.actors)) {
          const actor = rawActor as any;
          if (!actor) continue;
          const hit = same(key, oldTarget) || same(actor.characterId, oldTarget) || same(actor.displayName, oldTarget);
          if (!hit) continue;
          delete state.actors[key];
          actor.characterId = newTarget;
          actor.displayName = newTarget;
          state.actors[newTarget] = actor;
          touched = true;
        }
      }
      if (same(state.targetActor, oldTarget)) { state.targetActor = newTarget; touched = true; }
      if (same(state.whisperTo, oldTarget)) { state.whisperTo = newTarget; touched = true; }

      if (Array.isArray(state.relations)) {
        for (const r of state.relations) {
          if (same(r?.from, oldTarget)) { r.from = newTarget; touched = true; }
          if (same(r?.to, oldTarget)) { r.to = newTarget; touched = true; }
        }
      }
      if (Array.isArray(state.beliefs)) {
        for (const b of state.beliefs) {
          if (same(b?.holder, oldTarget)) { b.holder = newTarget; touched = true; }
        }
      }
      if (Array.isArray(state.pendingChoices)) {
        for (const c of state.pendingChoices) {
          if (same(c?.companion, oldTarget)) { c.companion = newTarget; touched = true; }
          if (same(c?.recipient, oldTarget)) { c.recipient = newTarget; touched = true; }
        }
      }
      if (Array.isArray(state.chatLog)) {
        for (const m of state.chatLog) {
          if (same(m?.author, oldTarget)) { m.author = newTarget; touched = true; }
          if (same(m?.whisper_to, oldTarget)) { m.whisper_to = newTarget; touched = true; }
          if (Array.isArray(m?.present_actors)) {
            for (let i = 0; i < m.present_actors.length; i++) {
              if (same(m.present_actors[i], oldTarget)) { m.present_actors[i] = newTarget; touched = true; }
            }
          }
        }
      }
      if (Array.isArray(state.companionDiaries)) {
        for (const d of state.companionDiaries) {
          if (same(d?.characterId, oldTarget)) { d.characterId = newTarget; touched = true; }
          if (same(d?.authorName, oldTarget)) { d.authorName = newTarget; touched = true; }
        }
      }
      if (Array.isArray(state.snapshots)) {
        for (const snap of state.snapshots) if (renameState(snap?.state, seen)) touched = true;
      }
      if (Array.isArray(state.checkpoints)) {
        for (const cp of state.checkpoints) if (renameState(cp?.snapshot, seen)) touched = true;
      }
      return touched;
    };

    for (const [id, scene] of Object.entries(this.scenes)) {
      let touched = false;
      if (Array.isArray(scene.party)) {
        for (const m of scene.party) {
          if (same(m?.characterId, oldTarget)) {
            m.characterId = newTarget;
            touched = true;
          }
        }
      }
      if (Array.isArray((scene as any).party_characters)) {
        const arr = (scene as any).party_characters as string[];
        for (let i = 0; i < arr.length; i++) {
          if (same(arr[i], oldTarget)) {
            arr[i] = newTarget;
            touched = true;
          }
        }
      }
      if (touched) touchedScenes.push(id);
    }

    if (this.session) {
      this.session.actors = this.session.actors || {};
      if (renameState(this.session, new Set())) {
        this.persistSession();
        await this.flushSession();
      }
    }

    for (const [sceneId, stored] of Array.from(this.desktopSessionCache.entries())) {
      const session = (stored as any)?.session ?? stored;
      if (session && typeof session === 'object' && renameState(session, new Set())) {
        this.writeSessionMirror(sceneId, session);
        await stageStorage.saveSession(session as StageSessionState).catch(() => undefined);
      }
    }

    if (typeof localStorage !== 'undefined') {
      const prefix = `${STORAGE_KEY_STAGE_SESSION}_`;
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(prefix)) keys.push(key);
      }
      for (const key of keys) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          const session = parsed?.session ?? parsed;
          if (session && typeof session === 'object' && renameState(session, new Set())) {
            safeSet(key, JSON.stringify(session));
          }
        } catch {}
      }
    }

    if (touchedScenes.length > 0) this.saveToStorage();
    return touchedScenes;
  }

  private writeSessionMirror(sceneId: string, stored: any): void {
    if (!sceneId || !stored) return;
    try {
      if (isTauri()) {
        const session = (stored as any)?.session ?? stored;
        if (session && typeof session === 'object') {
          this.desktopSessionCache.set(sceneId, session);
          void stageStorage.saveSession(session as StageSessionState).catch(() => {});
        }
        return;
      }
      if (typeof localStorage === 'undefined') return;

      const session = (stored as any)?.session ?? stored;
      safeSet(`${STORAGE_KEY_STAGE_SESSION}_${sceneId}`, JSON.stringify(session));
    } catch {}
  }

  removeSceneFromFolders(sceneId: string) {
    for (const f of Object.keys(this.sceneFolders)) {
      this.sceneFolders[f] = this.sceneFolders[f].filter((id) => id !== sceneId);
    }
    this.saveToStorage();
  }

  setPinnedScene(id: string | null) {
    if (id && !this.scenes[id]) return;
    this.pinnedSceneId = id;
    if (isTauri()) {
      this.stageUiState.pinnedSceneId = id;
      this.persistStageUi();
      return;
    }
    if (typeof localStorage !== 'undefined') {
      try {
        if (id) localStorage.setItem(STORAGE_KEY_STAGE_PINNED, id);
        else localStorage.removeItem(STORAGE_KEY_STAGE_PINNED);
      } catch {}
    }
  }

  togglePinnedScene(id: string) {
    this.setPinnedScene(this.pinnedSceneId === id ? null : id);
  }


  persistedTurn(sceneId: string): number | null {
    if (!sceneId) return null;
    const readTurn = (stored: any): number | null => {
      if (typeof stored?.turnNumber === 'number' && stored.turnNumber > 0) return stored.turnNumber;
      if (typeof stored?.turnCounter === 'number') return stored.turnCounter;
      return null;
    };
    if (this.session?.sceneId === sceneId) {
      const t = readTurn(this.session);
      if (t !== null) return t;
    }
    const stored = this.readStoredSession(sceneId);
    return stored ? readTurn(stored) : null;
  }

  init() {
    if (isTauri()) {

      void this.initDesktop();
      return;
    }
    if (typeof localStorage === 'undefined') {
      this.ready = true;
      return;
    }
    this.initError = null;
    try {
      const savedScenes = localStorage.getItem(STORAGE_KEY_STAGE_SCENES);
      if (savedScenes) {
        const raw = JSON.parse(savedScenes);
        const migrated: Record<string, SoulStageScene> = {};
        for (const [id, sc] of Object.entries<any>(raw)) {
          migrated[id] = migrateSceneV1toV2(sc);
        }
        this.scenes = migrated;
      }
      const savedFolders = localStorage.getItem(STORAGE_KEY_STAGE_FOLDERS);
      if (savedFolders) {
        this.sceneFolders = JSON.parse(savedFolders);
      }
      try {
        const pinned = localStorage.getItem(STORAGE_KEY_STAGE_PINNED);
        if (pinned && (this.scenes as Record<string, unknown>)[pinned]) {
          this.pinnedSceneId = pinned;
        }
      } catch {}
      this.restorePersistedSession();
    } catch (e) {
      this.initError = String((e as Error)?.message || e).slice(0, 300);
      appLogger.error('Soul Stage', `Failed to load Soul Stage data from localStorage: ${this.initError}`);
    } finally {
      this.ready = true;
    }
  }

  private async initDesktop(): Promise<void> {
    this.initError = null;
    try {
      await stageStorage.init();

      const scenes = await stageStorage.listScenes();
      if (scenes && Object.keys(scenes).length > 0) {
        this.scenes = scenes;
      }
      const folders = await stageStorage.loadFolders();
      if (folders && Object.keys(folders).length > 0) {
        this.sceneFolders = folders;
      }

      try {
        const rawUi = await loadStageUi();
        const parsed = rawUi ? JSON.parse(rawUi) : {};
        this.stageUiState = {
          activeSceneId: typeof parsed?.activeSceneId === 'string' ? parsed.activeSceneId : null,
          pinnedSceneId: typeof parsed?.pinnedSceneId === 'string' ? parsed.pinnedSceneId : null,
        };
      } catch {}




      if (Object.keys(this.scenes).length === 0 && typeof localStorage !== 'undefined') {
        await this.migrateStageDataFromKv();
      }

      if (this.stageUiState.pinnedSceneId && this.scenes[this.stageUiState.pinnedSceneId]) {
        this.pinnedSceneId = this.stageUiState.pinnedSceneId;
      }



      try {
        const rawSessions = await loadAllStageSessions();
        for (const [sceneId, raw] of Object.entries(rawSessions || {})) {
          if (!raw || !raw.trim()) continue;
          try {
            this.desktopSessionCache.set(sceneId, JSON.parse(raw));
          } catch {}
        }
      } catch (e) {
        appLogger.warn('Soul Stage', `failed to preload stage sessions: ${String((e as Error)?.message || e).slice(0, 200)}`);
      }

      const activeId = this.stageUiState.activeSceneId;
      if (activeId && this.scenes[activeId]) {
        try {
          this.restorePersistedSession();
        } catch (err) {
          appLogger.warn('Soul Stage', `saved session unreadable: ${String((err as Error)?.message || err).slice(0, 200)}`);
        }
      }
    } catch (e) {
      this.initError = String((e as Error)?.message || e).slice(0, 300);
      appLogger.error('Soul Stage', `Failed to load Soul Stage data from disk: ${this.initError}`);
    } finally {
      this.ready = true;
    }
  }

  private async migrateStageDataFromKv(): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    try {
      const rawScenes = localStorage.getItem(STORAGE_KEY_STAGE_SCENES);
      const migratedScenes: Record<string, SoulStageScene> = {};
      if (rawScenes) {
        const parsed = JSON.parse(rawScenes);
        for (const [id, sc] of Object.entries<any>(parsed || {})) {
          migratedScenes[id] = migrateSceneV1toV2(sc);
        }
      }
      if (Object.keys(migratedScenes).length === 0) return;

      this.scenes = migratedScenes;
      await stageStorage.saveAllScenes(migratedScenes);

      const rawFolders = localStorage.getItem(STORAGE_KEY_STAGE_FOLDERS);
      if (rawFolders) {
        const folders = JSON.parse(rawFolders);
        if (folders && typeof folders === 'object') {
          this.sceneFolders = folders;
          await stageStorage.saveFolders(folders);
        }
      }

      const pinned = localStorage.getItem(STORAGE_KEY_STAGE_PINNED);
      if (pinned) this.stageUiState.pinnedSceneId = pinned;

      const globalRaw = localStorage.getItem(STORAGE_KEY_STAGE_SESSION);
      if (globalRaw) {
        try {
          const p = JSON.parse(globalRaw);
          const sid = p?.sceneId ?? p?.session?.sceneId ?? null;
          if (sid) this.stageUiState.activeSceneId = String(sid);
        } catch {}
      }

      for (const id of Object.keys(migratedScenes)) {
        const key = `${STORAGE_KEY_STAGE_SESSION}_${id}`;
        const raw = localStorage.getItem(key);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            const stored = parsed?.session ?? parsed;
            if (stored?.sceneId === id) {
              this.desktopSessionCache.set(id, stored);
              await stageStorage.saveSession(stored);
            }
          } catch {}
        }
        localStorage.removeItem(key);
      }

      await saveStageUi(JSON.stringify(this.stageUiState));
      localStorage.removeItem(STORAGE_KEY_STAGE_SCENES);
      localStorage.removeItem(STORAGE_KEY_STAGE_FOLDERS);
      localStorage.removeItem(STORAGE_KEY_STAGE_PINNED);
      localStorage.removeItem(STORAGE_KEY_STAGE_SESSION);
      appLogger.info('Soul Stage', `Migrated ${Object.keys(migratedScenes).length} scene(s) from the KV store into app/data/soul_stage.`);
    } catch (e) {
      appLogger.warn('Soul Stage', `stage KV migration failed: ${String((e as Error)?.message || e).slice(0, 200)}`);
    }
  }

  private scheduleDesktopPersist(): void {
    if (this.desktopSaveTimer) clearTimeout(this.desktopSaveTimer);
    this.desktopSaveTimer = setTimeout(() => {
      this.desktopSaveTimer = null;
      void stageStorage
        .saveAllScenes(this.scenes)
        .catch((e) => appLogger.warn('Soul Stage', `saveAllScenes failed: ${String((e as Error)?.message || e).slice(0, 200)}`));
      void stageStorage
        .saveFolders(this.sceneFolders)
        .catch((e) => appLogger.warn('Soul Stage', `saveFolders failed: ${String((e as Error)?.message || e).slice(0, 200)}`));
    }, 300);
  }

  private persistStageUi(): void {
    if (!isTauri()) return;
    if (this.desktopUiSaveTimer) clearTimeout(this.desktopUiSaveTimer);
    this.desktopUiSaveTimer = setTimeout(() => {
      this.desktopUiSaveTimer = null;
      void saveStageUi(JSON.stringify(this.stageUiState));
    }, 300);
  }

  saveToStorage() {
    if (isTauri()) {
      this.scheduleDesktopPersist();
      return;
    }
    safeSet(STORAGE_KEY_STAGE_SCENES, JSON.stringify(this.scenes));
    safeSet(STORAGE_KEY_STAGE_FOLDERS, JSON.stringify(this.sceneFolders));
  }

  createFolder(name: string): boolean {
    const trimmed = (name || '').trim();
    if (!trimmed || this.sceneFolders[trimmed]) return false;
    this.sceneFolders[trimmed] = [];
    this.saveToStorage();
    return true;
  }

  renameFolder(oldName: string, newName: string): boolean {
    const from = (oldName || '').trim();
    const to = (newName || '').trim();
    if (!from || !to || from === to || !this.sceneFolders[from] || this.sceneFolders[to]) {
      return false;
    }
    const contents = this.sceneFolders[from];
    delete this.sceneFolders[from];
    this.sceneFolders[to] = contents;
    this.saveToStorage();
    return true;
  }

  deleteFolder(name: string): boolean {
    const trimmed = (name || '').trim();
    if (!trimmed || !this.sceneFolders[trimmed]) return false;
    delete this.sceneFolders[trimmed];
    this.saveToStorage();
    return true;
  }

  addSceneToFolder(folderName: string, sceneId: string) {
    if (!this.sceneFolders[folderName]) this.sceneFolders[folderName] = [];
    if (!this.sceneFolders[folderName].includes(sceneId)) {
      this.sceneFolders[folderName].push(sceneId);
      this.saveToStorage();
    }
  }

  removeSceneFromFolder(folderName: string, sceneId: string) {
    if (!this.sceneFolders[folderName]) return;
    this.sceneFolders[folderName] = this.sceneFolders[folderName].filter((id) => id !== sceneId);
    this.saveToStorage();
  }

  moveSceneToFolder(sceneId: string, folderName: string) {
    for (const f of Object.keys(this.sceneFolders)) {
      this.sceneFolders[f] = this.sceneFolders[f].filter((id) => id !== sceneId);
    }
    if (folderName) {
      this.addSceneToFolder(folderName, sceneId);
    } else {
      this.saveToStorage();
    }
  }

  createScene(draft?: Partial<SoulStageScene>): SoulStageScene {
    const id = draft?.id || `scene_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const defaultParty = charactersStore.characters.length > 0
      ? [{ characterId: charactersStore.characters[0].id }]
      : [];
    const baseScene: SoulStageScene = {
      id,
      schema_version: 3,
      title: i18n.t.stage.newStoryName,
      description: '',
      starting_bg: 'assets/backgrounds/tavern_hall.png',
      party: defaultParty,
      gm_directive: 'Act as the tabletop Game Master.',
      clocks: [],
      quests: [],
      factions: [],
      abilities: [],
      location_map: [],
      resource_definitions: [],
      dice_rolls_enabled: true,
      genre: 'fantasy',
      ruleset: 'd20',
      enabled_modules: {
        clocks: true,
        quests: true,
        inventory: true,
        dice: true,
        custom_trackers: true,
        factions: true,
        abilities: true,
      },
      created_at: new Date().toISOString(),
      world_context: '',
      starting_location: 'The Citadel Gate',
      time_of_day: 'Day',
      gm_tone: 'Epic Fantasy',
      narrator_style: 'Standard evocative present-tense prose',
      starting_ambient: '',
      disable_ambient: false,
      lorebooks: [],
      opening_narration: '',
      first_message: '',
      solo_mode: defaultParty.length === 0,
      conversation_method: draft?.conversation_method || (settingsStore.apiProviders as any)?.activeProvider || 'Local LLM',
      persona: 'default',
      max_actor_depth: 3,
      npc_cap: 3,
      lock_bg: false,
      difficulty: 'normal',
      start_state: {
        hp: 20,
        maxHp: 20,
        gold: 50,
        clocks: [],
        quests: [],
        inventory: [],
        facts: [],
        factions: [],
        abilities: [],
        customResources: [],
      },
      ...draft,
    };
    const newScene = migrateSceneV1toV2(baseScene);
    this.scenes[id] = newScene;
    this.saveToStorage();
    return newScene;
  }

  loadPresetScene(presetKey: string): SoulStageScene {
    const preset = STAGE_PRESETS.find((p) => p.presetKey === presetKey) || STAGE_PRESETS[0];
    const newScene = migrateSceneV1toV2(instantiatePresetScene(preset, i18n.currentLanguage === 'ru'));

    newScene.persona = resolveStagePersonaKey((newScene as any).persona);
    this.scenes[newScene.id] = newScene;
    this.saveToStorage();
    return newScene;
  }

  updateScene(id: string, patch: Partial<SoulStageScene>) {
    if (!this.scenes[id]) return;



    let removedKeys: Set<string> | null = null;
    if (Array.isArray((patch as any)?.party)) {
      const oldIds = new Set(
        this.cleanPartyOf(this.scenes[id])
          .map((m) => String(m?.characterId || '').trim().toLowerCase())
          .filter(Boolean),
      );
      const newIds = new Set(
        ((patch as any).party as any[])
          .map((m) => String(m?.characterId || '').trim().toLowerCase())
          .filter(Boolean),
      );
      const removed = [...oldIds].filter((x) => !newIds.has(x));
      if (removed.length > 0) removedKeys = this.brokenKeySet(removed);
    }
    this.scenes[id] = migrateSceneV1toV2({ ...this.scenes[id], ...patch });
    this.saveToStorage();
    if (this.session?.sceneId === id && this.reconcileInitialOpening(this.session, this.scenes[id])) {
      this.persistSession();
      void this.flushSession();
    }
    if (removedKeys && removedKeys.size > 0) {
      if (this.session && this.session.sceneId === id) {
        this.pruneActorsInSession(this.session, removedKeys);
      }
      const persisted = this.readSessionMirror(id);
      if (persisted) {
        const holder: any = (persisted as any).actors
          ? persisted
          : (persisted as any)?.session?.actors
            ? (persisted as any).session
            : null;
        if (holder && this.pruneActorsInSession(holder, removedKeys).length > 0) {
          this.writeSessionMirror(id, persisted);
        }
      }
      this.persistSession();
    }
  }

  deleteScene(id: string) {
    if (this.activeSceneId === id) this.endSession();
    if (this.editingSceneId === id) this.editingSceneId = null;
    if (this.pinnedSceneId === id) this.setPinnedScene(null);
    delete this.scenes[id];
    for (const folder of Object.keys(this.sceneFolders)) {
      this.sceneFolders[folder] = this.sceneFolders[folder].filter((sId) => sId !== id);
    }
    this.saveToStorage();
    void stageStorage
      .deleteScene(id)
      .catch((err) => appLogger.warn('Soul Stage', `deleteScene(${id}) storage cleanup failed: ${String((err as Error)?.message || err).slice(0, 200)}`));
    if (isTauri()) {
      this.desktopSessionCache.delete(id);
      if (this.stageUiState.activeSceneId === id) {
        this.stageUiState.activeSceneId = null;
        this.persistStageUi();
      }
    } else if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`${STORAGE_KEY_STAGE_SESSION}_${id}`);
    }
  }

  private isInitialOnlySession(session: StageSessionState): boolean {
    if (!session) return false;
    if ((session.turnNumber || 0) > 0) return false;
    return (session.chatLog || []).every((m) => (m.turn || 0) === 0);
  }

  private reconcileInitialOpening(session: StageSessionState, scene: SoulStageScene): boolean {
    if (!session || !this.isInitialOnlySession(session)) return false;
    const opening = String(scene.opening_narration || '').trim();
    const log = session.chatLog || (session.chatLog = []);
    const idx = log.findIndex(
      (m) => String(m.id || '').startsWith('msg_open_') || (m.turn === 0 && m.kind === 'gm' && !String(m.id || '').startsWith('msg_first_')),
    );
    if (!opening) {
      if (idx >= 0) {
        log.splice(idx, 1);
        return true;
      }
      return false;
    }
    if (idx >= 0) {
      if (log[idx].text === opening) return false;
      log[idx].text = opening;
      log[idx].author = 'Game Master';
      log[idx].kind = 'gm';
      return true;
    }
    log.unshift({
      id: `msg_open_${Date.now()}`,
      turn: 0,
      author: 'Game Master',
      is_user: false,
      text: opening,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      kind: 'gm',
    });
    return true;
  }

  async startSession(sceneId: string, resume = true): Promise<boolean> {
    const scene = this.scenes[sceneId];
    if (!scene) return false;
    this.sessionGeneration += 1;
    try { this.turnAbort?.abort(); } catch {}
    this.turnAbort = null;
    this.directorSeq += 1;
    this.directorThinking = false;
    this.diaryThinking = false;
    this.lastDirectorRefillTurn = 0;
    this.lastDiaryTurn = 0;
    this.diceHistory = [];
    this.pendingFreeRoll = null;
    this.lastSessionReadError = null;
    this.lastSessionRaw = null;
    if (this.session && this.session.sceneId !== sceneId) void this.flushSession();
    scene.last_played = new Date().toISOString();
    this.saveToStorage();

    if (resume) {
      if (this.session && this.session.sceneId === sceneId) {
        this.activeSceneId = sceneId;
        this.viewMode = 'session';
        this.turnSeq += 1;
        this.gmThinking = false;
        this.streamingText = '';
        this.currentActorThinking = null;
        this.streamingActorName = null;
        this.streamingActorText = '';
        this.turnAbort = null;
        this.stopAutoPlay();
        const purgedLive = this.purgeMissingSessionActors(this.session);
        if (purgedLive.length > 0) {
          appLogger.warn('Soul Stage', `resumed scene ${sceneId}: removed ${purgedLive.length} deleted companion(s): ${purgedLive.join(', ')}`);
        }
        const orphans = this.ensureActorStates(this.session.actors, scene.start_state, scene);
        if (orphans.length > 0) {
          appLogger.warn('Soul Stage', `resumed scene ${sceneId}: created state for ${orphans.length} party member(s) that had none: ${orphans.join(', ')}`);
        }
        this.session.zoneGraph = normalizeZoneGraph(this.session, scene);
        if (this.reconcileInitialOpening(this.session, scene)) {
          await this.flushSession();
        }
        this.persistSession();
        pushCheckpoint(this.session);
        void this.enrichActorSnapshots();
        return true;
      }
      let persisted = this.loadPersistedSession(sceneId);
      if (!persisted) {
        try {
          persisted = await stageStorage.loadSession(sceneId);
          if (!persisted && stageStorage.lastSessionReadError) {
            this.lastSessionReadError = stageStorage.lastSessionReadError;
            this.lastSessionRaw = stageStorage.lastSessionRaw || this.lastSessionRaw;
          }
        } catch (err) {
          this.lastSessionReadError = String((err as Error)?.message || err).slice(0, 200);
          appLogger.warn('Soul Stage', `direct session load failed for ${sceneId}: ${this.lastSessionReadError}`);
        }
      }
      if (!persisted && resume && this.lastSessionReadError) {
        const raw = this.lastSessionRaw || stageStorage.lastSessionRaw;
        let backup: string | null = null;
        if (raw) {
          backup = await stageStorage.backupCorruptSession(sceneId, raw);
          if (backup) appLogger.warn('Soul Stage', `corrupt session backed up as ${backup}`);
        }
        sow_toast(
          backup ? i18n.t.stage.sessionCorruptBackup : i18n.t.stage.sessionCorrupt,
          'Soul Stage',
          'warning',
          6000,
        );
        return false;
      }
      if (persisted) {
        this.session = persisted;
        const purgedPersisted = this.purgeMissingSessionActors(this.session);
        if (purgedPersisted.length > 0) {
          appLogger.warn('Soul Stage', `resumed scene ${sceneId}: removed ${purgedPersisted.length} deleted companion(s): ${purgedPersisted.join(', ')}`);
        }
        this.session.zoneGraph = normalizeZoneGraph(this.session, scene);
        this.activeSceneId = sceneId;
        this.viewMode = 'session';
        this.gmThinking = false;
        this.streamingText = '';
        this.currentActorThinking = null;
        this.streamingActorName = null;
        this.streamingActorText = '';
        this.turnAbort = null;
        this.stopAutoPlay();
        if (this.reconcileInitialOpening(this.session, scene)) {
          await this.flushSession();
        }
        this.persistSession();
        pushCheckpoint(this.session);
        void this.enrichActorSnapshots();
        return true;
      }
    } else {
      this.gmThinking = false;
      this.streamingText = '';
      this.currentActorThinking = null;
      this.streamingActorName = null;
      this.streamingActorText = '';
      this.stopAutoPlay();
      this.session = null;
      if (isTauri()) {
        this.desktopSessionCache.delete(sceneId);
      } else if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(`${STORAGE_KEY_STAGE_SESSION}_${sceneId}`);
      }
      try {
        await stageStorage.deleteSession(sceneId);
      } catch (err) {
        appLogger.warn('Soul Stage', `deleteSession before restart failed: ${String((err as Error)?.message || err).slice(0, 200)}`);
      }
    }

    const startState = scene.start_state;
    const actors: Record<string, StageActorState> = {};
    for (const m of this.cleanPartyOf(scene)) {
      actors[m.characterId] = this.buildActorState(m, startState, scene);
    }
    this.ensureActorStates(actors, startState, scene);

    const initialClocks: DangerClock[] = startState?.clocks && startState.clocks.length > 0
      ? normalizeClockList(startState.clocks)
      : normalizeClockList(scene.clocks || []);

    const initialQuests: QuestItem[] = startState?.quests && startState.quests.length > 0
      ? normalizeQuestList(startState.quests)
      : normalizeQuestList(scene.quests || []);

    const initialArcs: Arc[] = (scene.beats || []).length > 0
      ? [{
          id: 'arc_beats',
          title: i18n.t.stage.storyBeats,
          description: '',
          beats: (scene.beats || []).map((b, idx) => ({
            id: b.id || `beat_${idx}_${Date.now()}`,
            text: b.text || (b as any).title || '',
            act: b.act,
            kind: b.kind,
            condition: (b as any).condition,
            status: migrateBeatStatus(b.status),
            auto: !!(b as any).auto,
          })),
        }]
      : [];

    const sceneNpcsRaw: any[] =
      Array.isArray((scene as any).npcs) && (scene as any).npcs.length > 0
        ? (scene as any).npcs
        : Array.isArray(startState?.npcs) && startState.npcs.length > 0
        ? startState.npcs
        : Array.isArray(scene.legacy_extra?.npcs) && scene.legacy_extra.npcs.length > 0
        ? scene.legacy_extra.npcs
        : [];

    const initialNpcs: StageNpc[] = normalizeNpcList(sceneNpcsRaw);

    const initialInventory: InventoryItem[] = normalizeInventory(startState?.inventory);

    let initialFacts: unknown[] = [];
    try {
      initialFacts = startState?.facts && startState.facts.length > 0
        ? JSON.parse(JSON.stringify(startState.facts))
        : [];
    } catch (e) {
      appLogger.warn('Soul Stage', `startState.facts unreadable, starting with no facts: ${String((e as Error)?.message || e).slice(0, 200)}`);
      initialFacts = [];
    }

    const initialMaxHp = clampInt(startState?.maxHp, 1, HP_MAX, DEFAULT_ACTOR_HP);
    const initialHp = clampInt(startState?.hp, HP_MIN, initialMaxHp, initialMaxHp);
    const initialGold = clampInt(startState?.gold, GOLD_MIN, GOLD_MAX, 50);

    const buildTracker = (raw: any): StageResourceDefinition => {
      const min = clampInt(raw?.min, 0, TRACKER_VALUE_MAX, 0);
      const max = Math.max(min, clampInt(raw?.max, min, TRACKER_VALUE_MAX, 100));
      const seed = clampInt(raw?.value, min, max, clampInt(raw?.initialValue, min, max, min));
      return normalizeTrackerTokens({
        id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : `tr_${Math.random().toString(36).slice(2, 8)}`,
        name: typeof raw?.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 40) : 'Tracker',
        value: seed,
        min,
        max,
        icon: raw?.icon,
        color: raw?.color,
        hidden: !!raw?.hidden,
      });
    };

    const initialCustomResources: StageResourceDefinition[] = (
      startState?.customResources && startState.customResources.length > 0
        ? JSON.parse(JSON.stringify(startState.customResources))
        : (scene.resource_definitions || [])
    )
      .filter((d: any) => d && typeof d === 'object')
      .slice(0, MAX_TRACKERS)
      .map(buildTracker);

    let targetActor = '';
    const initialLog: StageSessionMessage[] = [];
    const openNarration = (scene.opening_narration || '').trim();
    const firstMsg = (scene.first_message || '').trim();

    if (openNarration) {
      initialLog.push({
        id: `msg_open_${Date.now()}`,
        turn: 0,
        author: 'Game Master',
        is_user: false,
        text: openNarration,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        kind: 'gm',
      });
    }

    if (firstMsg && firstMsg.toLowerCase() !== openNarration.toLowerCase()) {
      const parts = firstMsg.split(':');
      let author = 'Game Master';
      let text = firstMsg;
      if (parts.length > 1) {
        const rawCandidate = parts[0].trim();
        const candidateClean = rawCandidate.replace(/\s*\([^)]*\)/g, '').trim();
        const remainder = parts.slice(1).join(':').trim();
        const partyNameList = this.partyNames(scene);
        const npcNameList = (scene.npcs || []).map((n) => n?.name).filter((n): n is string => Boolean(n));
        const allKnown = [...partyNameList, ...npcNameList];

        const exact =
          allKnown.find((n) => n.toLowerCase() === rawCandidate.toLowerCase()) ||
          allKnown.find((n) => n.toLowerCase() === candidateClean.toLowerCase()) ||
          this.findCharacter(rawCandidate)?.name ||
          this.findCharacter(candidateClean)?.name ||
          allKnown.find((n) => rawCandidate.toLowerCase().includes(n.toLowerCase()) || n.toLowerCase().includes(rawCandidate.toLowerCase())) ||
          allKnown.find((n) => candidateClean.toLowerCase().includes(n.toLowerCase()) || n.toLowerCase().includes(candidateClean.toLowerCase()));

        const isValidName = /^[\p{L}\p{M}\d][\p{L}\p{M}\d'’ -]{0,40}$/u.test(candidateClean);

        const onlyMember = partyNameList.length === 1 ? partyNameList[0] : '';
        const resolvedOnlyMember = onlyMember && this.findCharacter(onlyMember) ? (this.findCharacter(onlyMember)?.name || onlyMember) : '';
        const activeNpcList = (scene.npcs || []).filter((n) => n && n.active !== false && n.name);
        const singleNpc = activeNpcList.length === 1 ? activeNpcList[0].name : '';

        const singleMemberFallback =
          (resolvedOnlyMember && isValidName && remainder.length > 0 ? resolvedOnlyMember : '') ||
          (singleNpc && isValidName && remainder.length > 0 ? singleNpc : '');

        const matched = exact || singleMemberFallback;

        if (matched) {
          author = matched;
          text = remainder;
          targetActor = matched;
        }
      } else {
        const partyNameList = this.partyNames(scene);
        const activeNpcs = (scene.npcs || []).filter((n) => n && n.active !== false && n.name);
        if (partyNameList.length === 1 && this.findCharacter(partyNameList[0])) {
          author = this.findCharacter(partyNameList[0])?.name || partyNameList[0];
          targetActor = author;
        } else if (partyNameList.length === 0 && activeNpcs.length === 1) {
          author = activeNpcs[0].name;
          targetActor = activeNpcs[0].name;
        }
      }
      if (text) {
        initialLog.push({
          id: `msg_first_${Date.now() + 1}`,
          turn: 0,
          author,
          is_user: false,
          text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          kind: author === 'Game Master' ? 'gm' : 'actor',
        });
      }
    }

    if (initialLog.length === 0) {
      initialLog.push({
        id: `msg_open_${Date.now()}`,
        turn: 0,
        author: 'SYSTEM',
        is_user: false,
        text: i18n.t.stage.sceneStartLine.replace('{name}', scene.title),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        kind: 'system',
      });
    }

    const sessionState: StageSessionState = {
      schema_version: STAGE_SCHEMA_VERSION_SESSION,
      sceneId,
      revision: 1,
      turnCounter: 0,
      turnNumber: 0,
      turnMode: 'say',
      targetActor,
      whisperTo: '',
      chatLog: initialLog,
      summary: { text: '', covered_until: 0 },
      worldState: {
        location: startState?.location || scene.starting_location || 'The Citadel Gate',
        timeOfDay: startState?.timeOfDay || scene.time_of_day || 'Day',
        weather: startState?.weather || 'Clear',
        atmosphere: scene.atmosphere || '',
      },
      worldFacts: normalizeWorldFacts(initialFacts).slice(-40),
      playerInventory: initialInventory,
      resources: { hp: initialHp, maxHp: initialMaxHp, gold: initialGold },
      customResources: initialCustomResources,
      playerStatuses: normalizeStatusList(startState?.statuses),
      playerSkills: sanitizeSkillMap(startState?.skills),
      activeClocks: initialClocks,
      activeQuests: initialQuests,
      storyArcs: initialArcs,
      abilities: normalizeAbilityList((scene as any)?.abilities ?? (startState as any)?.abilities ?? []),
      factions: normalizeFactionList((scene as any)?.factions ?? (startState as any)?.factions ?? []),
      threats: [],
      titles: [],
      actors,
      npcs: initialNpcs,
      relations: [],
      pendingChoices: [],
      pendingCheck: null,
      campaignState: 'active',
      announce_queue: [],
      ledger: [],
      snapshots: [],
      checkpoints: [],
      diagnostics: [],
      rawGmLog: [],
      metrics: {},
    };

    this.session = sessionState;
    this.session.zoneGraph = normalizeZoneGraph(this.session, scene);
    this.activeSceneId = sceneId;
    this.viewMode = 'session';
    this.persistSession();
    await this.flushSession();
    pushCheckpoint(this.session);
    void this.enrichActorSnapshots();
    return true;
  }

  exitToLobby() {
    try {
      this.turnAbort?.abort();
    } catch {}
    this.turnAbort = null;
    this.gmThinking = false;
    this.streamingText = '';
    this.currentActorThinking = null;
    this.streamingActorName = null;
    this.streamingActorText = '';
    this.stopAutoPlay();
    this.playerTurnInProgress = false;

    if (this.saveSessionTimer) {
      clearTimeout(this.saveSessionTimer);
      this.saveSessionTimer = null;
    }

    if (this.session) {
      this.persistSession();
      void this.flushSession();
      const endedScene = this.activeScene;
      const endedSession = this.session;
      if (endedScene) {
        void syncPartyMemory(endedScene, endedSession).catch((err) =>
          appLogger.warn('Soul Stage', `party memory sync failed: ${String((err as Error)?.message || err).slice(0, 200)}`),
        );
      }
    }

    this.viewMode = 'lobby';
    appLogger.info('Soul Stage', 'Returned to Soul Stage lobby; session preserved.');
  }

  endSession(wipe = false) {
    this.sessionGeneration += 1;
    try {
      this.turnAbort?.abort();
    } catch {}
    this.turnAbort = null;
    this.gmThinking = false;
    this.streamingText = '';
    this.currentActorThinking = null;
    this.streamingActorName = null;
    this.streamingActorText = '';
    if (this.saveSessionTimer) {
      clearTimeout(this.saveSessionTimer);
      this.saveSessionTimer = null;
    }
    if (this.session) {
      const endedSceneId = this.session.sceneId;
      const endedScene = this.activeScene;
      const endedSession = this.session;
      if (endedScene) {
        void syncPartyMemory(endedScene, endedSession).catch((err) =>
          appLogger.warn('Soul Stage', `party memory sync failed: ${String((err as Error)?.message || err).slice(0, 200)}`),
        );
      }
      if (wipe) {
        this.desktopSessionCache.delete(endedSceneId);
        if (isTauri() && this.stageUiState.activeSceneId === endedSceneId) {
          this.stageUiState.activeSceneId = null;
          this.persistStageUi();
        }
        if (!isTauri() && typeof localStorage !== 'undefined') {
          localStorage.removeItem(`${STORAGE_KEY_STAGE_SESSION}_${endedSceneId}`);
          localStorage.removeItem(STORAGE_KEY_STAGE_SESSION);
        }
        void stageStorage
          .deleteSession(endedSceneId)
          .catch((err) =>
            appLogger.warn(
              'Soul Stage',
              `deleteSession(${endedSceneId}) storage cleanup failed: ${String((err as Error)?.message || err).slice(0, 200)}`
            )
          );
      } else {
        this.persistSession();
        void this.flushSession();
      }
    }
    this.session = null;
    this.activeSceneId = null;
    this.viewMode = 'lobby';
    this.diceHistory = [];
    this.stopAutoPlay();
    appLogger.info('Soul Stage', wipe ? 'Soul Stage session wiped and ended.' : 'Soul Stage session ended (persisted).');
  }

  continueSession(sceneId: string): Promise<boolean> {
    return this.startSession(sceneId, true);
  }

  persistSession() {
    if (!this.session) return;
    this.syncCampaignState();
    this.session.revision += 1;
    const s = this.session;

    if (isTauri()) {
      this.desktopSessionCache.set(s.sceneId, s);
      if (this.stageUiState.activeSceneId !== s.sceneId) {
        this.stageUiState.activeSceneId = s.sceneId;
        this.persistStageUi();
      }
    } else if (typeof localStorage !== 'undefined') {
      const slim = slimSessionForStorage(s);
      safeSet(`${STORAGE_KEY_STAGE_SESSION}_${s.sceneId}`, JSON.stringify(slim));


      safeSet(STORAGE_KEY_STAGE_SESSION, JSON.stringify({ sceneId: s.sceneId, revision: s.revision }));
    }

    if (this.saveSessionTimer) clearTimeout(this.saveSessionTimer);
    this.saveSessionTimer = setTimeout(() => {
      if (this.session === s) void stageStorage.saveSession(s);
    }, 400);
  }

  async flushSession(): Promise<void> {
    if (this.saveSessionTimer) {
      clearTimeout(this.saveSessionTimer);
      this.saveSessionTimer = null;
    }
    const s = this.session;
    if (!s) {
      if (this.pendingSessionFlush) await this.pendingSessionFlush;
      return;
    }
    const write = (async () => {
      if (isTauri()) {
        this.desktopSessionCache.set(s.sceneId, s);
        await stageStorage.saveSession(s);
        return;
      }
      if (typeof localStorage === 'undefined') return;
      const slim = slimSessionForStorage(s);
      safeSet(`${STORAGE_KEY_STAGE_SESSION}_${s.sceneId}`, JSON.stringify(slim));
      safeSet(STORAGE_KEY_STAGE_SESSION, JSON.stringify({ sceneId: s.sceneId, revision: s.revision }));
    })();
    this.pendingSessionFlush = write;
    try {
      await write;
    } finally {
      if (this.pendingSessionFlush === write) this.pendingSessionFlush = null;
    }
  }


  hasPersistedSession(sceneId: string): boolean {
    if (!sceneId) return false;
    return !!this.readStoredSession(sceneId);
  }

  private activeSessionSceneId(): string | null {
    if (isTauri()) return this.stageUiState.activeSceneId;
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY_STAGE_SESSION);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const stored = parsed?.session ?? parsed;
      const sceneId = parsed?.sceneId ?? stored?.sceneId;
      return sceneId ? String(sceneId) : null;
    } catch {
      return null;
    }
  }

  private readStoredSession(sceneId: string): any | null {
    if (!sceneId) return null;
    if (isTauri()) {
      const stored = this.desktopSessionCache.get(sceneId);
      return stored && stored.sceneId === sceneId ? stored : null;
    }
    if (typeof localStorage === 'undefined') return null;
    const keys = [
      `${STORAGE_KEY_STAGE_SESSION}_${sceneId}`,
      STORAGE_KEY_STAGE_SESSION,
    ];
    for (const key of keys) {
      let raw: string | null = null;
      try {
        raw = localStorage.getItem(key);
      } catch {
        continue;
      }
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        const stored = parsed?.session ?? parsed;
        if (stored?.sceneId === sceneId) return stored;
      } catch (err) {
        if (key === keys[0]) {
          this.lastSessionReadError = String((err as Error)?.message || err).slice(0, 200);
          this.lastSessionRaw = raw;
        }
      }
    }
    return null;
  }

  private readSessionMirror(sceneId: string): any | null {
    return this.readStoredSession(sceneId);
  }

  private loadPersistedSession(sceneId: string): StageSessionState | null {
    if (!sceneId) return null;
    try {
      const stored = this.readSessionMirror(sceneId);
      if (!stored) return null;
      const scene = this.scenes[sceneId];
      if (!scene) return null;
      const session = migrateSessionV3toV5(stored, scene);
      this.purgeMissingSessionActors(session);
      const missing = this.ensureActorStates(session.actors, scene.start_state, scene);
      if (missing.length > 0) {
        appLogger.warn('Soul Stage', `session ${sceneId}: created state for ${missing.length} party member(s) that had none: ${missing.join(', ')}`);
      }
      return session;
    } catch (err) {
      this.lastSessionReadError = String((err as Error)?.message || err).slice(0, 200);
      try {
        this.lastSessionRaw = this.lastSessionRaw || (typeof localStorage !== 'undefined'
          ? localStorage.getItem(`${STORAGE_KEY_STAGE_SESSION}_${sceneId}`)
          : null);
      } catch {}
      appLogger.warn('Soul Stage', `saved session unreadable: ${this.lastSessionReadError}`);
      sow_toast(i18n.t.stage.sessionCorrupt, 'Soul Stage', 'warning', 5000);
      return null;
    }
  }

  async restoreCorruptBackup(backupId: string): Promise<boolean> {
    const raw = await stageStorage.readCorruptBackup(backupId);
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw);
      const stored = parsed?.session ?? parsed;
      const indexedSceneId = stageStorage.listCorruptBackups().find((b) => b.id === backupId)?.sceneId;
      const sceneId = String(stored?.sceneId || indexedSceneId || '');
      if (!sceneId || !this.scenes[sceneId]) return false;
      const scene = this.scenes[sceneId];
      const session = migrateSessionV3toV5(stored, scene);
      this.purgeMissingSessionActors(session);
      this.ensureActorStates(session.actors, scene.start_state, scene);
      session.zoneGraph = normalizeZoneGraph(session, scene);
      this.reconcileInitialOpening(session, scene);

      this.sessionGeneration += 1;
      this.session = session;
      this.activeSceneId = sceneId;
      this.viewMode = 'session';
      this.turnSeq += 1;
      this.gmThinking = false;
      this.streamingText = '';
      this.currentActorThinking = null;
      this.streamingActorName = null;
      this.streamingActorText = '';
      this.turnAbort = null;
      this.pendingCheckAction = '';
      this.diceHistory = [];
      this.lastSessionReadError = null;
      this.lastSessionRaw = null;
      this.stopAutoPlay();
      this.persistSession();
      void this.flushSession();
      return true;
    } catch (err) {
      appLogger.warn('Soul Stage', `corrupt backup restore failed: ${String((err as Error)?.message || err).slice(0, 200)}`);
      return false;
    }
  }

  restorePersistedSession(): boolean {
    this.sessionGeneration += 1;
    try {
      const sceneId = this.activeSessionSceneId();
      if (!sceneId || !this.scenes[sceneId]) return false;
      const stored = this.readSessionMirror(sceneId);
      if (!stored) return false;
      const scene = this.scenes[sceneId];
      const session = migrateSessionV3toV5(stored, scene);
      this.purgeMissingSessionActors(session);
      const missing = this.ensureActorStates(session.actors, scene.start_state, scene);
      if (missing.length > 0) {
        appLogger.warn('Soul Stage', `restored session: created state for ${missing.length} party member(s) that had none: ${missing.join(', ')}`);
      }
      session.zoneGraph = normalizeZoneGraph(session, scene);
      const repairedOpening = this.reconcileInitialOpening(session, scene);
      this.session = session;
      this.activeSceneId = sceneId;
      this.viewMode = 'session';
      this.turnSeq += 1;
      this.gmThinking = false;
      this.streamingText = '';
      this.currentActorThinking = null;
      this.streamingActorName = null;
      this.streamingActorText = '';
      this.turnAbort = null;
      this.stopAutoPlay();
      if (repairedOpening) void this.flushSession();
      return true;
    } catch (err) {
      appLogger.warn('Soul Stage', `saved session unreadable: ${String((err as Error)?.message || err).slice(0, 200)}`);
      return false;
    }
  }

  private pushLog(entry: {
    idPrefix: string;
    author: string;
    is_user: boolean;
    text: string;
    turn_mode?: TurnMode;
    dice_roll?: DiceRollResult;
    whisper_to?: string;
    kind?: 'gm' | 'actor' | 'player' | 'system' | 'roll';
  }): StageSessionMessage | null {
    if (!this.session) return null;
    this.session.turnCounter += 1;
    const msg: StageSessionMessage = {
      id: `${entry.idPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      turn: this.session.turnNumber,
      author: entry.author,
      is_user: entry.is_user,
      text: entry.text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      turn_mode: entry.turn_mode,
      dice_roll: entry.dice_roll,
      whisper_to: entry.whisper_to,
      present_actors: computePresentActors(this.session, {
        turnMode: entry.turn_mode,
        whisperTo: entry.whisper_to,
        author: entry.author,
      }),
      location: this.session.worldState?.location || undefined,
      kind: entry.kind || (entry.is_user ? 'player' : entry.author === 'Game Master' ? 'gm' : 'actor'),
    };
    const nextLog = [...this.session.chatLog, msg];
    const droppedCount = nextLog.length - MAX_LIVE_CHATLOG;
    if (droppedCount > 0) {
      this.session.chatLog = nextLog.slice(-MAX_LIVE_CHATLOG);
      if (this.session.summary) {
        this.session.summary.covered_until = Math.max(0, (this.session.summary.covered_until || 0) - droppedCount);
      }
      if (this.session.soulMirrorCursor != null) {
        this.session.soulMirrorCursor = Math.max(0, this.session.soulMirrorCursor - droppedCount);
      }
    } else {
      this.session.chatLog = nextLog;
    }
    this.persistSession();
    return msg;
  }


  private gateLoadBearing(item: InventoryItem | undefined): string | null {
    if (!item || !this.session) return null;
    if (item.category === 'quest') return `"${item.name}" is a quest item`;
    const withoutItem = this.session.playerInventory.filter((i) => i.id !== item.id);
    const breaks = (this.session.activeQuests || []).filter((quest) => {
      if (!(quest.requiresItem || '').trim()) return false;
      const holdsNow = !isQuestGateLocked(this.session!, quest);
      const holdsAfter = !isQuestGateLocked({ ...this.session!, playerInventory: withoutItem } as StageSessionState, quest);
      return holdsNow && !holdsAfter;
    });
    if (breaks.length > 0) return `"${item.name}" is required by ${breaks.length} active quest(s)`;
    return null;
  }


  async useCompanionAid(characterId: string, itemId: string): Promise<boolean> {
    if (!this.session || this.gmThinking) return false;
    const hint = companionAidHints(this.session).find((h) => h.characterId === characterId && h.item.id === itemId);
    if (!hint) return false;

    const action = i18n.t.stage.aidAction.replace('{name}', hint.name).replace('{item}', hint.item.name);
    const fromHero = hint.sourceOwner === 'hero';
    if (!this.useItem(itemId, fromHero ? 'hero' : characterId, { actionPrompt: action, healTarget: characterId })) {
      sow_toast(i18n.t.stage.aidFailed, 'Soul Stage', 'warning', 3000);
      return false;
    }
    this.logLedger('item', i18n.t.stage.ledAidUsed.replace('{name}', hint.name).replace('{item}', hint.item.name));
    return true;
  }

  private async assessIntentCheck(
    scene: SoulStageScene,
    session: StageSessionState,
    action: string,
  ): Promise<IntentCheck | null> {
    if (!isDiceActive(scene)) return null;
    try {
      const prompt = buildIntentCheckPrompt(scene, session, action);
      const response = await sendViaActiveProvider(
        prompt.messages as any,
        {
          ...this.providerSnapshot(scene),
          temperature: 0.1,
          maxTokens: 240,
        },
        {
          sessionId: `sow_stage_${scene.id}_intent_${Date.now()}`,
          onText: () => {},
          onThought: () => {},
        },
        { background: true, disableTools: true },
      );
      return parseIntentCheck(response?.text || '');
    } catch (err) {
      appLogger.warn('Soul Stage', `intent check failed: ${String((err as Error)?.message || err).slice(0, 200)}`);
      return null;
    }
  }

  async sendPlayerTurn(text: string, mode: TurnMode = 'say') {
    if (!this.session) return;
    if (this.gameOutcome) {
      sow_toast(
        this.gameOutcome === 'defeat' ? i18n.t.stage.defeatText : i18n.t.stage.victoryText,
        i18n.t.stage.outcomeTitle,
        'info',
        3500,
      );
      return;
    }
    if (this.gmThinking || this.playerTurnInProgress) {
      sow_toast(i18n.t.stage.turnBusy, 'Soul Stage', 'info', 2500);
      return;
    }
    const clean = text.trim();
    if (!clean) return;

    if (this.session.pendingCheck) {
      sow_toast(i18n.t.stage.inputBlockedCheck, 'Soul Stage', 'warning', 2500);
      return;
    }

    this.playerTurnInProgress = true;
    const rollbackState = JSON.parse(JSON.stringify(this.session)) as StageSessionState;
    try {
      pushCheckpoint(this.session);

      const whisperTarget = this.session.whisperTo || undefined;
      if (whisperTarget && isTauri()) {
        const scope = this.activeScene?.id || 'global';
        void stageAddNpcMemoryIpc(whisperTarget, scope, `[Private whisper] ${clean}`, this.session.turnCounter).catch(
          (err) =>
            appLogger.warn(
              'Soul Stage',
              `whisper memory write failed for ${whisperTarget}: ${String((err as Error)?.message || err).slice(0, 200)}`
            )
        );
      }

      let intent: IntentCheck | null = null;
      const intentScene = this.activeScene;
      if (
        intentScene &&
        mode !== 'think' &&
        mode !== 'director' &&
        !whisperTarget &&
        isDiceActive(intentScene)
      ) {
        this.gmThinking = true;
        try {
          intent = await this.assessIntentCheck(intentScene, this.session, clean);
        } finally {
          this.gmThinking = false;
        }
      }

      const freeRollLine = mode === 'think' ? '' : this.takeFreeRollLine();
      const actionWithRoll = freeRollLine ? `${clean}\n${freeRollLine}` : clean;

      this.pushLog({
        idPrefix: 'msg_player',
        author: 'Player',
        is_user: true,
        text: actionWithRoll,
        turn_mode: mode,
        whisper_to: this.session.whisperTo || undefined,
        kind: 'player',
      });
      if (mode === 'think') {
        this.persistSession();
        return;
      }
      if (intent) {
        this.pendingCheckAction = actionWithRoll;
        this.requestCheck(intent.stat, intent.dc, intent.dcWord, intent.reason, 'intent', intent.stakes);
        this.persistSession();
        return;
      }
      if (mode === 'director' && clean) {



        const facts = readWorldFacts(this.session);
        facts.push({ key: `director_decree_t${this.session.turnNumber}`, value: clean.slice(0, 300), gmOnly: true } as any);
        this.session.worldFacts = facts;
        this.logLedger('director', clean.slice(0, 200));
        this.persistSession();
      }
      this.advanceTurnClock();
      await this.requestGmTurn(actionWithRoll, undefined, mode, rollbackState);
    } finally {
      this.playerTurnInProgress = false;
    }
  }

  async requestGmTurn(
    playerActionPrompt: string,
    _diceResult?: DiceRollResult,
    mode: TurnMode = 'say',
    rollbackState?: StageSessionState,
  ) {
    if (!this.session || !this.activeScene) return;
    if (this.gameOutcome) return;
    if (this.session.pendingCheck) return;
    this.gmThinking = true;
    this.streamingText = '';
    this.streamingActorName = null;
    this.streamingActorText = '';

    this.setPendingChoices([]);

    const scene = this.activeScene;
    const session = this.session;

    const ctrl = new AbortController();
    const turnSeq = ++this.turnSeq;
    const sessionGeneration = this.sessionGeneration;
    if (this.turnAbort) {
      try { this.turnAbort.abort(); } catch {}
    }
    this.turnAbort = ctrl;

    const stillMine = (): boolean =>
      this.turnSeq === turnSeq &&
      this.sessionGeneration === sessionGeneration &&
      this.session === session &&
      this.activeSceneId === scene?.id &&
      !ctrl.signal.aborted;

    if (session.announce_queue && session.announce_queue.length > 0) {
      const drained = session.announce_queue;
      session.ledger = [
        ...(session.ledger || []),
        ...drained.map((line) => ({
          id: `announce_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          turn: session.turnCounter,
          kind: 'announce',
          text: line,
        })),
      ].slice(-60);
      session.announce_queue = [];
    }

    try {
      const startTime = Date.now();
      let rawAccumulated = '';
      const promptAction = session.whisperTo
        ? `[Private whisper to ${session.whisperTo}; content withheld from the narrator.]`
        : playerActionPrompt;

      const narratorPrompt = buildNarratorPrompt(scene, session, promptAction, mode, this.stageBudget);




      const narratorSnapshot = this.providerSnapshot(scene);
      narratorSnapshot.temperature = narratorSnapshot.temperature ?? 0.85;
      const sendNarrator = () =>
        sendViaActiveProvider(
          narratorPrompt.messages as any,
          narratorSnapshot,
          {
            sessionId: `sow_stage_${scene.id}_narrator`,
            signal: ctrl.signal,
            onText: (chunk: string, full?: string) => {
              rawAccumulated = full || (rawAccumulated + chunk);
              if (stillMine()) this.streamingText = filterStageStream(rawAccumulated);
            },
            onThought: () => {},
          },
          {

            overflowRecovery: this.stageOverflowRecovery((budget) =>
              buildNarratorPrompt(scene, session, promptAction, mode, budget).messages as any,
            ),
            promptTokens: this.stagePromptTokens(narratorPrompt.messages),

            disableTools: true,
          },
        );
      let narratorResponse;
      try {
        narratorResponse = await sendNarrator();
      } catch (firstErr) {
        const aborted =
          ctrl.signal.aborted ||
          (firstErr as any)?.name === 'AbortError' ||
          String((firstErr as any)?.message || firstErr).toLowerCase().includes('abort');
        if (aborted) throw firstErr;
        appLogger.warn(
          'Soul Stage',
          `Narrator pass failed, retrying once: ${String((firstErr as any)?.message || firstErr).slice(0, 200)}`,
        );
        rawAccumulated = '';
        this.streamingText = '';
        await new Promise((resolve) => setTimeout(resolve, 450));
        narratorResponse = await sendNarrator();
      }

      if (!stillMine()) return;

      const fullRaw = rawAccumulated || narratorResponse?.text || '';
      const narratorClean = parseModelOutput(fullRaw).cleanText.trim() || fullRaw.trim();
      const rawNarration = stripStageTags(stripReasoningForPrompt(narratorClean));
      const guardNames = [
        getStagePersona(scene.persona)?.name || '',
        ...this.partyNames(scene),
        ...Object.values(session.actors || {}).map((a) => a.displayName),
        ...(session.npcs || []).map((n) => n.name),
        ...(session.threats || []).map((t) => t.name),
      ].filter(Boolean);
      const lineGuarded = stripNarratorVoiceLines(rawNarration, guardNames);
      const sentenceGuarded = stripNarratorCharacterSentences(lineGuarded.text, guardNames);
      const cleanedNarration = sentenceGuarded.text.trim();
      const narration = cleanedNarration || i18n.t.stage.narratorSafeFallback;
      const removed = lineGuarded.removed + sentenceGuarded.removed;
      if (removed > 0) {
        appLogger.warn(
          'Soul Stage',
          `Narrator emitted ${removed} character beat(s) — stripped so dialogue/action stays with its character.`,
        );
      }

      this.streamingText = '';

      this.pushLog({
        idPrefix: 'msg_gm',
        author: 'Game Master',
        is_user: false,
        text: narration,
        kind: 'gm',
      });

      if (!session.metrics) session.metrics = {};
      session.metrics.lastTurnDurationMs = Date.now() - startTime;


      await this.runActorTurnCycle(narration, playerActionPrompt, stillMine, mode);
      if (!stillMine()) return;

      try {
        const arbiterPrompt = buildArbiterPrompt(scene, session, promptAction, narration, mode, this.stageBudget);
        const arbiterSnapshot: ProviderSettingsSnapshot = {
          ...this.providerSnapshot(scene),
          temperature: 0.1,
        };

        const sendArbiter = () =>
          sendViaActiveProvider(
            arbiterPrompt.messages as any,
            arbiterSnapshot,
            {
              sessionId: `sow_stage_${scene.id}_arbiter`,
              signal: ctrl.signal,
              onText: () => {},
              onThought: () => {},
            },
            {
              overflowRecovery: this.stageOverflowRecovery((budget) =>
                buildArbiterPrompt(scene, session, promptAction, narration, mode, budget).messages as any,
              ),
              promptTokens: this.stagePromptTokens(arbiterPrompt.messages),

              disableTools: true,
            },
          );
        let arbiterResponse;
        try {
          arbiterResponse = await sendArbiter();
        } catch (firstArbiterErr) {
          const aborted =
            ctrl.signal.aborted ||
            (firstArbiterErr as any)?.name === 'AbortError' ||
            String((firstArbiterErr as any)?.message || firstArbiterErr).toLowerCase().includes('abort');
          if (aborted) throw firstArbiterErr;
          appLogger.warn(
            'Soul Stage',
            `Arbiter pass failed, retrying once: ${String((firstArbiterErr as any)?.message || firstArbiterErr).slice(0, 200)}`,
          );
          await new Promise((resolve) => setTimeout(resolve, 350));
          arbiterResponse = await sendArbiter();
        }

        if (!stillMine()) return;
        const arbiterRaw = arbiterResponse?.text || '';
        const activeNpcIds = new Set((session.npcs || []).filter((npc) => npc.active).map((npc) => npc.id));
        this.applyArbiterJson(arbiterRaw);
        if (!session.whisperTo && mode !== 'think') {
          const arrivals = (session.npcs || []).filter((npc) => npc.active && !activeNpcIds.has(npc.id));
          const names = arrivals.map((npc) => npc.name);
          const arrival = detectDirectAddress(playerActionPrompt, names) || names[0];
          if (arrival) await this.runActorTurnCycle(narration, playerActionPrompt, stillMine, mode, arrival);
        }
      } catch (arbiterErr) {
        appLogger.warn('Soul Stage', `Arbiter pass encountered issue: ${String(arbiterErr)}`);
      }
      if (!stillMine()) return;
      void runStageMemoryAgent(scene, session, this.providerSnapshot(scene), {
        onApplied: () => {
          if (this.session === session && this.sessionGeneration === sessionGeneration) this.persistSession();
        },
      });
      if (!(this.autoPlayActive && this.autoPlayCount > 0)) {
        void this.triggerDirectorRefillIfNeeded(scene, session);
        void this.triggerCompanionDiaryDraftIfNeeded(scene, session);



        void (async () => {
          try {
            const { mirrorStageChatToSoulMemory, runStageSoulMemoryAuto } = await import(
              '../stage/memory/stage-soul-bridge'
            );
            const from = (session as any).soulMirrorCursor ?? 0;
            (session as any).soulMirrorCursor = await mirrorStageChatToSoulMemory(scene, session, from);
            this.persistSession();
            await runStageSoulMemoryAuto(scene, session);
          } catch (err) {
            appLogger.warn('Soul Stage', `soul memory bridge failed: ${String((err as any)?.message || err).slice(0, 200)}`);
          }
        })();
      }

      if (this.autoPlayActive && this.autoPlayCount > 0) {
        if (session.pendingCheck) {
          this.autoPlayActive = false;
        } else {
          this.autoPlayCount -= 1;
          if (this.autoPlayCount <= 0) {
            this.stopAutoPlay();
          } else {
            const autoSceneId = this.activeSceneId;
            const autoSession = this.session;
            setTimeout(() => {
              if (this.autoPlayActive && this.session === autoSession && this.activeSceneId === autoSceneId && !this.session?.pendingCheck) {
                void this.continuePlot();
              }
            }, 1200);
          }
        }
      }
    } catch (err: any) {
      const isAborted =
        err?.name === 'AbortError' ||
        err?.message === 'ABORTED' ||
        String(err?.message || err).toLowerCase().includes('abort') ||
        ctrl.signal.aborted;
      if (!isAborted) {
        this.stopAutoPlay();
        appLogger.error('Soul Stage', `GM turn failed: ${String(err?.message || err).slice(0, 300)}`);
        if (rollbackState && this.session === session && stillMine()) {
          Object.assign(session, rollbackState);
          appLogger.warn('Soul Stage', 'Turn rolled back to the pre-action state after a failed pass.');
        }
        sow_toast(i18n.t.stage.gmError, 'Soul Stage', 'error', 3000);
      }
    } finally {
      if (this.turnSeq !== turnSeq || this.sessionGeneration !== sessionGeneration) return;
      this.gmThinking = false;
      this.streamingText = '';
      this.currentActorThinking = null;
      this.streamingActorName = null;


      if (this.session) this.session.whisperTo = '';
      this.streamingActorText = '';
      this.turnAbort = null;
      if (this.session) this.session.appliedItemEffect = null;
      if (this.session && this.session.turnNumber > 0 && this.session.turnNumber % 10 === 0) {
        try {
          this.takeSnapshot(i18n.t.stage.autoSnap.replace('{n}', String(this.session.turnNumber)));
        } catch (err) {
          appLogger.warn('Soul Stage', `autosnapshot failed: ${String((err as Error)?.message || err).slice(0, 200)}`);
        }
      }
      this.persistSession();
    }
  }

  private async runActorTurnCycle(
    lastNarration: string,
    playerActionPrompt?: string,
    isCurrent?: () => boolean,
    mode: TurnMode = 'say',
    arrivingNpc?: string,
  ) {
    const scene = this.activeScene;
    const session = this.session;
    if (!scene || !session) return;
    if (session.pendingCheck) return;
    const owns = isCurrent ?? (() => true);

    const isCheckOutcome = /^\s*\[check (?:result|skipped)/i.test(playerActionPrompt || '');
    const isMeta = mode === 'director' || /^\s*\[(director|scene event)/i.test(playerActionPrompt || '');
    const isThought = mode === 'think';


    const actionForActors = isMeta || isThought || (isCheckOutcome && !session.targetActor)
      ? undefined
      : playerActionPrompt;

    const party = this.partyNames(scene);
    const activeNpcs = (session.npcs || []).filter((n) => n.active).map((n) => n.name);
    const whisperTarget = (session.whisperTo || '').trim().toLowerCase();
    const isWhisperTurn = whisperTarget.length > 0;
    const allCast = [...party, ...activeNpcs];
    const cast = arrivingNpc ? [arrivingNpc] : isWhisperTurn
      ? allCast.filter((c) => c.trim().toLowerCase() === whisperTarget)
      : allCast;
    if (cast.length === 0) return;

    let depth = 0;
    const maxDepth = arrivingNpc ? Math.min(scene.max_actor_depth ?? 3, 1) : scene.max_actor_depth ?? 3;
    const recentSpeakers: string[] = [];

    const zoneNode = session.zoneGraph ? currentZoneNode(session, scene) : null;
    const isPeacefulZone = zoneNode ? (zoneNode.type === 'safe' || zoneNode.type === 'settlement') : false;
    const criticalAlerts = evaluateCriticalStageConditions(session);
    const isPeril = criticalAlerts.length > 0 || (session.activeClocks || []).some((c) => c.is_active !== false && c.filled >= c.segments - 1);
    const bonds = session.relations || [];

    while (depth < maxDepth) {
      const nextSpeaker = pickNextActor({
        manual: arrivingNpc || (isWhisperTurn ? cast[0] : session.targetActor),
        cast,
        lastText: lastNarration,
        playerAction: actionForActors,
        recentSpeakers,
        depth,
        maxDepth,
        isPeril,
        isPeacefulZone,
        bonds,
        criticalAlerts,
      });

      if (nextSpeaker === 'PLAYER' || !nextSpeaker) break;
      if (session.targetActor === nextSpeaker && !arrivingNpc) session.targetActor = '';

      this.currentActorThinking = nextSpeaker;
      this.streamingActorName = nextSpeaker;
      this.streamingActorText = '';
      const reply = await this.generateActorReply(
        nextSpeaker,
        lastNarration,
        actionForActors,
        this.turnAbort?.signal,
        owns,
        (delta: string) => {
          if (owns()) this.streamingActorText = delta;
        },
      );
      this.currentActorThinking = null;
      this.streamingActorName = null;
      this.streamingActorText = '';
      if (!owns() || !reply) break;

      const replyIsWhisper = isWhisperTurn && nextSpeaker.trim().toLowerCase() === whisperTarget;
      this.pushLog({
        idPrefix: 'msg_actor',
        author: nextSpeaker,
        is_user: false,
        text: reply,
        kind: 'actor',
        whisper_to: replyIsWhisper ? session.whisperTo : undefined,
      });


      recentSpeakers.push(nextSpeaker);
      lastNarration = reply;
      depth++;

    }
  }


  private noteActorMemory(actor: StageActorState, line: string) {
    const prev = (actor.stageMemory || '').split('\n').filter(Boolean);
    const next = [...prev, `T${this.session?.turnNumber ?? 0}: ${line.slice(0, 200)}`].slice(-6);
    actor.stageMemory = next.join('\n');
    actor.summary = next[next.length - 1] || '';
    actor.dirty = true;
  }

  private async generateActorReply(
    actorName: string,
    lastText: string,
    playerAction?: string,
    signal?: AbortSignal,

    owns?: () => boolean,

    onDelta?: (visible: string) => void,
  ): Promise<string | null> {
    const scene = this.activeScene;
    const session = this.session;
    if (!scene || !session) return null;

    const actor = Object.values(session.actors || {}).find(
      (a) => a.displayName.toLowerCase() === actorName.toLowerCase()
    );
    const npc = (session.npcs || []).find(
      (n) => n.name.toLowerCase() === actorName.toLowerCase() && n.active
    );
    if (!actor && !npc) return null;


    if (actor && !npc && this.isMissingCharacterId(actor.characterId)) return null;

    let charCard: any = null;
    const foundChar = actor ? this.findCharacter(actor.characterId) : undefined;
    if (foundChar) {
      const shard =
        getMirrorShard(foundChar.name) ||
        (isTauri() ? await getCharacterShard(foundChar.name) : null);
      charCard = {
        name: foundChar.name,
        description: (shard as any)?.character_description || foundChar.tagline,
        personality: (shard as any)?.character_personality || foundChar.personality,
        system_prompt: (shard as any)?.system_prompt,
        mes_example: (shard as any)?.example_messages || (shard as any)?.mes_example,
        scenario: (shard as any)?.scenario,
        brief: actor?.brief,
      };
    } else if (npc) {
      charCard = {
        name: npc.name,
        description: npc.archetype,
        personality: npc.personality,
        brief: npc.notes?.join('; '),
      };
    }

    const stageMem = actor ? (actor.stageMemory || actor.summary || '') : (npc?.notes?.join('; ') || '');
    let npcRecallBlock = '';
    try {
      const scope = (scene as any)?.id || 'global';
      const recallQuery = `${lastText}`.trim().slice(-500);
      if (recallQuery && isTauri()) {
        const hits = await stageRecallNpcMemoryIpc(actorName, scope, recallQuery, 2);
        const budgeted = (Array.isArray(hits) ? hits : [])
          .map((h) => String(h || '').trim())
          .filter(Boolean)
          .map((h) => (h.length > 400 ? h.slice(0, 400) + ' …' : h))
          .slice(0, 2);
        if (budgeted.length > 0) {
          npcRecallBlock = `\n[NPC EPISODIC MEMORIES]\n${budgeted.map((h) => `- ${h}`).join('\n')}`;
        }
      }
    } catch (recallErr) {
      appLogger.warn('Soul Stage', `NPC memory recall failed for ${actorName}: ${String((recallErr as Error)?.message || recallErr).slice(0, 200)}`);
    }

    const sceneContext = {
      title: scene.title,
      location: session.worldState.location,
      timeOfDay: session.worldState.timeOfDay,
      atmosphere: session.worldState.atmosphere || scene.atmosphere,
    };

    const actorCondition = {
      hp: actor?.hp,
      maxHp: actor?.maxHp,
      statuses: actor?.statuses,

      inventory: actor?.inventory ?? (npc as any)?.inventory,
    };

    const modules = (scene as any).enabled_modules || {};
    const heroPersona = getStagePersona(scene.persona);
    const party = this.partyNames(scene);
    const bondsWithCompanions = party
      .filter((name) => name.trim().toLowerCase() !== actorName.trim().toLowerCase())
      .map((name) => {
        const val = bondValueBetween(session, actorName, name);
        return { name, score: val, label: bondLabel(val) };
      });
    const criticalAlerts = evaluateCriticalStageConditions(session);

    const partyTools: string[] = [];
    if (modules.inventory !== false) {
      for (const i of session.playerInventory || []) {
        if (i?.category === 'tool' || i?.category === 'key' || i?.category === 'quest' || i?.useEffect || i?.charges) {
          const chg = typeof i.charges === 'number' ? ` (${i.charges} chg)` : '';
          partyTools.push(`Hero has ${i.name}${chg}`);
        }
      }
      for (const [id, a] of Object.entries(session.actors || {})) {
        const dName = a?.displayName || id;
        if (dName.trim().toLowerCase() === actorName.trim().toLowerCase()) continue;
        for (const i of a?.inventory || []) {
          if (i?.category === 'tool' || i?.category === 'key' || i?.category === 'quest' || i?.useEffect || i?.charges) {
            const chg = typeof i.charges === 'number' ? ` (${i.charges} chg)` : '';
            partyTools.push(`${dName} has ${i.name}${chg}`);
          }
        }
      }

      for (const np of session.npcs || []) {
        if (!np || !np.active) continue;
        if (String(np.name || '').trim().toLowerCase() === actorName.trim().toLowerCase()) continue;
        for (const i of (np as any)?.inventory || []) {
          if (!i?.name) continue;
          if (i?.category === 'tool' || i?.category === 'key' || i?.category === 'quest' || i?.useEffect || i?.charges) {
            const chg = typeof i.charges === 'number' ? ` (${i.charges} chg)` : '';
            partyTools.push(`${np.name} carries ${i.name}${chg}`);
          }
        }
      }
    }

    const readyAbilities = (session.abilities || [])
      .filter((a) => a && a.unlocked !== false && !(typeof a.currentCooldown === 'number' && a.currentCooldown > 0))
      .map((a) => a.name)
      .filter(Boolean)
      .slice(0, 6);
    const worldDigest: ActorWorldDigest = {
      hero: heroPersona ? { name: heroPersona.name, description: heroPersona.description } : undefined,
      partyMembers: party,
      abilities: readyAbilities.length > 0 ? readyAbilities : undefined,
      bondsWithCompanions: bondsWithCompanions.length > 0 ? bondsWithCompanions : undefined,
      criticalAlerts: criticalAlerts.length > 0 ? criticalAlerts : undefined,
      partyTools: partyTools.length > 0 ? partyTools.slice(0, 8) : undefined,
      quests:
        modules.quests === false
          ? []
          : (session.activeQuests || [])
              .filter((q) => q.status === 'active')
              .map((q) => q.title)
              .slice(0, 4),
      clocks:
        modules.clocks === false
          ? []
          : (session.activeClocks || [])
              .filter((c) => c.is_active !== false && c.filled > 0)
              .map((c) => `${c.name} (${c.filled}/${c.segments})`)
              .slice(0, 3),
      facts: readWorldFacts(session)
        .filter((f) => !f.gmOnly)
        .slice(-5)
        .map((f) => `${f.key}: ${f.value}`),
      knowledgeBlock: buildActorKnowledgeBlock(session.beliefs, actorName) || undefined,
      campaignSummary: session.summary?.text || undefined,
      currentBeat: currentBeat(session)?.text,
      bond: bondValueFor(session, actorName),
      isPeacefulZone: session.zoneGraph ? (() => {
        const zn = currentZoneNode(session, scene);
        return zn ? (zn.type === 'safe' || zn.type === 'settlement') : false;
      })() : false,
    };




    const audibleActionEarly = audiblePlayerActionFor(session, actorName, playerAction);
    const promptObj = buildFullCharacterActorPrompt(
      actorName,
      charCard,
      sceneContext,
      actorCondition,
      stageMem ? `${stageMem}${npcRecallBlock}` : npcRecallBlock.trim(),
      worldDigest,
      { playerSpoke: !!audibleActionEarly?.trim() },
    );

    const promptTables = stagePromptTable();

    const coveredUntil = session.summary?.covered_until || 0;
    const safeCoveredUntil = Math.min(coveredUntil, session.chatLog.length);
    const actorHistory = safeCoveredUntil < session.chatLog.length
      ? session.chatLog.slice(safeCoveredUntil)
      : (session.chatLog.length > 0 ? session.chatLog.slice(-10) : session.chatLog);
    const historyForActor = (() => {
      let end = actorHistory.length;
      if (end > 0 && actorHistory[end - 1]?.author === 'Game Master') end -= 1;
      if (end > 0 && actorHistory[end - 1]?.is_user) end -= 1;
      return actorHistory.slice(0, end);
    })();

    const heroName = heroPersona?.name || 'Player';
    const lastActorTurn = String(actor?.stageMemory || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(-1)[0] || '';



    const playerTurnPrompt = audibleActionEarly && audibleActionEarly.trim()
      ? `\n\n[Immediate Player Words & Action — You MUST Hear & Respond To This!]\n${heroName}: "${audibleActionEarly.trim()}"`
      : '';

    const buildActorMessages = (historyLimit: number) => {
      const vis = visibleHistoryFor(historyForActor, actorName, promptTables.veilWhisper, promptTables.veilThought)
        .slice(-historyLimit)
        .map((m) => `${m.author}: ${stripReasoningForPrompt(m.text)}`)
        .join('\n');
      const lastTurn = lastActorTurn
        ? `\n\n[Your Last Turn]\n${lastActorTurn}\nDo not repeat it.`
        : '';
      return [
        { role: 'system', content: promptObj.system },
        { role: 'user', content: `${vis}${playerTurnPrompt}${lastTurn}\n\n[GM NARRATION — ALREADY HAPPENED; do not repeat or re-enact it]\n${lastText}\n\n${promptObj.userContext}` },
      ] as any;
    };

    try {
      let rawAccumulated = '';
      const res = await sendViaActiveProvider(
        buildActorMessages(10),
        this.providerSnapshot(scene),
        {
          sessionId: `sow_stage_${scene.id}_actor_${actorName}`,
          signal: signal ?? this.turnAbort?.signal,
          onText: (chunk: string, full?: string) => {
            rawAccumulated = full || (rawAccumulated + chunk);
            if (!onDelta) return;
            const visibleText = stripStageTags(filterStageStream(rawAccumulated));
            if (owns && !owns()) return;
            onDelta(visibleText);
          },
          onThought: () => {},
        },
        {
          overflowRecovery: {
            maxAttempts: 2,
            rebuild: (level: number) => buildActorMessages(level <= 1 ? 4 : 1),
          },

          disableTools: true,
        }
      );
      const clean = parseModelOutput(res?.text || '').cleanText.trim() || (res?.text || '').trim();
      const reply = stripStageTags(clean) || null;
      if (reply && actor && (!owns || owns())) {
        this.noteActorMemory(actor, reply);
      } else if (reply && npc && (!owns || owns())) {
        npc.notes = [...(npc.notes || []), `T${this.session?.turnNumber ?? 0}: ${reply.slice(0, 150)}`].slice(-MAX_NPC_NOTES_LIMIT);
        this.persistSession();
      }
      return reply;
    } catch (err) {
      const isAborted =
        (err as any)?.name === 'AbortError' ||
        (err as any)?.message === 'ABORTED' ||
        String((err as any)?.message || err).toLowerCase().includes('abort') ||
        this.turnAbort?.signal?.aborted;
      if (isAborted) return null;

      const message = String((err as Error)?.message || err).slice(0, 200);
      appLogger.warn('Soul Stage', `actor turn failed for ${actorName}: ${message}`);
      if (this.session) {
        this.session.diagnostics = [
          ...(this.session.diagnostics || []).slice(-(MAX_DIAGNOSTICS_LIMIT - 1)),
          makeDiagnostic(this.session.turnCounter, 'warn', 'ACTOR_TURN_FAILED', `${actorName}: ${message}`),
        ];
        this.persistSession();
      }
      return null;
    }
  }

  applyArbiterJson(rawJson: string) {
    if (!this.session || !this.activeScene) return;
    const s = this.session;
    const turn = s.turnNumber;
    const scene = this.activeScene;

    const parsed = parseArbiterOutput(rawJson, {
      turn,
      scene,
    });

    try {
      s.rawGmLog = [...(s.rawGmLog || []), { turn, raw: (rawJson || '').slice(0, 8000) }].slice(-MAX_RAW_GM_LOG_LIMIT);
    } catch {}


    const npcIdsBefore = new Set((s.npcs || []).map((n) => n.id));
    const liveThreatsBefore = (s.threats || []).filter((t) => t && Number(t.hp) > 0).length;
    const diags = applyStateCommands(s, parsed.commands.filter((c) => c.verb !== 'check'), {
      turn,
      scene,
      findActorByName: (name) => this.findActorByName(name),
      logLedger: (kind, text) => this.logLedger(kind, text),
      announce: (line) => { s.announce_queue.push(line); },
      setQuestStatus: (questId, status) => { this.setQuestStatus(questId, status); },
    });

    for (const n of s.npcs || []) {
      if (n.active && !npcIdsBefore.has(n.id)) void ensureSoulMemoryIpc(n.name);
    }
    if (parsed.choices.length > 0) {
      this.setPendingChoices(this.ensureNextStepChoices(scene, s, parsed.choices));
    }

    this.advanceSpine();





    try {
      const peakReached = (s.beatChronicle || []).some(
        (b: any) => Number(b.reachedAt) === turn && (b.kind === 'climax' || (b.kind as string) === 'encounter' || (b.kind as string) === 'confrontation'),
      );
      const bigClockResolved = parsed.commands.some((c: any) => {
        if (c.verb !== 'resolveclock') return false;
        const nm = String(c.name || '').toLowerCase();
        const clk = (s.activeClocks || []).find((x) => String(x.name || '').toLowerCase() === nm);
        return !!clk && Number(clk.segments || 0) > 1;
      });
      const liveThreatsAfter = (s.threats || []).filter((t) => t && Number(t.hp) > 0).length;
      const threatsCleared = liveThreatsBefore > 0 && liveThreatsAfter === 0;
      if (peakReached || bigClockResolved || threatsCleared) {
        s.lastCrisisResolvedTurn = turn;
      }
    } catch {}

    if (parsed.bg && !scene?.lock_bg) {
      const map = (scene?.location_map || []) as any[];
      const normBg = String(parsed.bg).trim().toLowerCase();
      const pathHit = normBg ? map.find((m) => (m?.bg || '').trim().toLowerCase() === normBg) : null;
      const match = !pathHit ? matchLocationEntry(map, parsed.bg) : null;
      const matchingLoc = pathHit || (match && isConfidentLocationMatch(match) ? map[match.index] : null);
      if (matchingLoc?.bg) {
        s.worldState.location = matchingLoc.name || s.worldState.location;
        const loc = s.worldState.location;
        for (const actor of Object.values(s.actors || {})) {
          if (actor && !actor.down && !actor.left) actor.position = `loc:${loc}`;
        }
      } else {
        appLogger.info('Soul Stage', `arbiter bg "${String(parsed.bg).slice(0, 80)}" matched no known location confidently; keeping "${s.worldState.location}"`);
      }
    }

    const ambientWant = (parsed.ambient || '').trim();
    if (ambientWant && !scene?.disable_ambient) {
      const wanted = ambientWant.toLowerCase();
      const match = (scene?.location_map || []).find((m: any) =>
        (m.keys || []).some((k: string) => wanted.includes(k.toLowerCase())) ||
        (m.ambient || '').toLowerCase() === wanted,
      );
      const track = match?.ambient || ambientWant;
      s.worldState.ambientTrack = track;
    }

    this.pushDiagnostics([...parsed.diagnostics, ...diags]);
    this.persistSession();
  }

private pushDiagnostics(list: StageDiagnostic[]) {
    const s = this.session;
    if (!s || !list || list.length === 0) return;
    try {
      s.diagnostics = [...(s.diagnostics || []), ...list.map((d) => ({
        id: d.id, turn: d.turn, level: d.level, code: d.code, message: d.message, raw: d.raw, toast: d.toast,
      }))].slice(-MAX_DIAGNOSTICS_LIMIT);
    } catch {}
    const toastable = list.filter((d) => d.toast);
    if (toastable.length > 0) {
      const first = toastable[0];
      const more = toastable.length > 1 ? ` (+${toastable.length - 1})` : '';
      const tpl = stageDiagTable().toastPrefix;
      sow_toast(fillDiagTemplate(tpl, { message: `${first.message}${more}` }), 'Soul Stage', 'warning', 4000);
    }
  }

  findActorByName(name: string): StageActorState | null {
    const s = this.session;
    if (!s || !name) return null;
    const key = name.trim().toLowerCase();
    const actors = Object.values(s.actors || {});
    const exact = actors.find((a) => a.displayName.toLowerCase() === key);
    if (exact) return exact;
    for (const a of actors) {
      if (a.displayName.toLowerCase().includes(key) || key.includes(a.displayName.toLowerCase())) {
        return a;
      }
    }
    return null;
  }


  private advanceSpine() {
    const s = this.session;
    if (!s) return;
    const passed = evaluateSpineConditions(s);
    if (passed > 0) {
      const recent = beatChronicle(s).slice(-1)[0];
      if (recent) this.logLedger('beat', `${recent.text} (milestone)`);
    }
  }


  private advanceTurnClock() {
    const s = this.session;
    if (!s) return;
    s.turnNumber += 1;
    tickItemCharges(s.playerInventory);
    for (const a of Object.values(s.actors || {})) tickItemCharges(a.inventory);
    tickAbilityCooldowns(s);
    tickThreatStatuses(s);
    this.tickStatuses();
    this.tickDangerClocks();
  }







  private tickDangerClocks() {
    const s = this.session;
    if (!s) return;
    try {
      const scene: any = this.activeScene;
      if (scene?.enabled_modules?.clocks === false) return;
      const t = computeTension(s);
      if (t.resting) return;
      if (t.turnsSinceCrisis != null && t.turnsSinceCrisis <= 2) return;
      const live = (s.activeClocks || []).filter((c) => c && c.is_active !== false);
      if (live.length === 0) return;
      if ((s.turnNumber ?? 0) % 2 !== 0) return;
      const target = [...live].sort((a, b) => (b.filled / Math.max(1, b.segments)) - (a.filled / Math.max(1, a.segments)))[0];
      if (!target) return;
      const before = target.filled;
      const res = stepClockState(s, target.id, 1, (line) => s.announce_queue.push(line));
      if (res && (target.filled ?? before) !== before) {
        this.logLedger('clock', `Pressure: "${target.name}" ticks to ${target.filled}/${target.segments}`);
        if (res.triggered) {
          this.logLedger('fate', `CLOCK FILLED: "${target.name}" — ${target.finisher || 'the world changes'}. Fail forward: pay a cost, open a new path.`);
        }
      }
    } catch {}
  }

  private tickStatuses() {
    if (this.session) {
      for (const st of this.session.playerStatuses || []) {
        if (st.turns !== null && st.turns > 0) st.turns -= 1;
      }
      this.session.playerStatuses = (this.session.playerStatuses || []).filter((s) => s.turns === null || s.turns > 0);
      for (const a of Object.values(this.session.actors || {})) {
        for (const st of a.statuses || []) {
          if (st.turns !== null && st.turns > 0) st.turns -= 1;
        }
        a.statuses = (a.statuses || []).filter((s) => s.turns === null || s.turns > 0);
      }
    }
  }

  async enrichActorSnapshots(): Promise<void> {
    const s = this.session;
    if (!s) return;
    for (const actor of Object.values(s.actors || {})) {
      if (this.session !== s) return;
      try {
        const shard =
          getMirrorShard(actor.displayName) ||
          (isTauri() ? await getCharacterShard(actor.displayName) : null);
        if (!shard) continue;
        const desc = String((shard as any).character_description || '');
        const pers = String((shard as any).character_personality || '');
        const brief = `${desc}\n${pers}`.trim();
        if (brief && !actor.brief) actor.brief = brief.slice(0, 600);
      } catch (err) {
        appLogger.warn(
          'Soul Stage',
          `character card unreadable for ${actor.displayName}: ${String((err as Error)?.message || err).slice(0, 200)}`
        );
      }
    }
    if (this.session === s) this.persistSession();
  }


  transferItem(
    itemId: string,
    fromOwner?: string | null,
    toOwner?: string | null,
    options: { silent?: boolean } = {},
  ): boolean {
    if (!this.session) return false;
    if (!this.canMutateCampaign()) return false;
    const from = !fromOwner || fromOwner === 'hero' ? 'hero' : fromOwner;
    const to = !toOwner || toOwner === 'hero' ? 'hero' : toOwner;
    if (from === to) return false;

    const sourceList = from === 'hero' ? this.session.playerInventory : this.session.actors[from]?.inventory;
    const item = sourceList?.find((i) => i.id === itemId);
    if (!item) return false;

    if (from === 'hero' && to !== 'hero') {
      if (item && this.isQuestItemLocked(item)) {
        this.pushDiagnostics([
          {
            id: `diag_qi_x_${Date.now()}`,
            turn: this.session.turnNumber,
            level: 'warn',
            code: 'QUEST_ITEM_PROTECTED',
            message: `Quest item "${item.name}" cannot be handed over`,
            toast: true,
          },
        ]);
        return false;
      }
      const reason = this.gateLoadBearing(item);
      if (reason) {
        this.pushDiagnostics([
          {
            id: `diag_qi_g_${Date.now()}`,
            turn: this.session.turnNumber,
            level: 'warn',
            code: 'QUEST_ITEM_PROTECTED',
            message: `${reason} and cannot be handed over`,
            toast: true,
          },
        ]);
        return false;
      }
    }

    const itemName = item.name;
    const itemCategory = item.category || 'misc';
    const itemGrants = item.grants;
    const itemSoak = item.soak;
    const itemDamage = item.damage;

    const moved = transferItem(this.session, itemId, from, to);
    if (moved) {
      this.persistSession();

      if (!options.silent && !this.gmThinking && this.activeScene) {
        const fromDisplayName = from === 'hero' ? 'Player' : (this.session.actors[from]?.displayName || from);
        const toDisplayName = to === 'hero' ? 'Player' : (this.session.actors[to]?.displayName || to);

        const mechBits = [
          itemCategory,
          itemGrants ? `grants ${itemGrants}` : '',
          itemSoak ? `soak ${itemSoak}` : '',
          itemDamage ? `damage ${itemDamage}` : '',
        ].filter(Boolean).join(', ');

        const tStage = i18n.t.stage;
        const playerLog = from === 'hero'
          ? tStage.transferGiveItem.replace('{item}', itemName).replace('{to}', toDisplayName)
          : to === 'hero'
            ? tStage.transferTakeItem.replace('{item}', itemName).replace('{from}', fromDisplayName)
            : tStage.transferPassItem.replace('{from}', fromDisplayName).replace('{item}', itemName).replace('{to}', toDisplayName);

        this.pushLog({
          idPrefix: 'msg_transfer',
          author: from === 'hero' ? 'Player' : fromDisplayName,
          is_user: from === 'hero',
          text: playerLog,
          turn_mode: 'do',
          kind: 'player',
        });

        const prompt = from === 'hero'
          ? `*Hands ${itemName} over to ${toDisplayName}* [Transferred Item: ${itemName} (${mechBits})]`
          : to === 'hero'
            ? `*Takes ${itemName} back from ${fromDisplayName}* [Transferred Item: ${itemName}]`
            : `*${fromDisplayName} hands ${itemName} over to ${toDisplayName}* [Transferred Item: ${itemName} (${mechBits})]`;

        void this.requestGmTurn(prompt);
      }
    }
    return moved;
  }

  setItemCategory(itemId: string, owner: string | null | undefined, category: ItemCategory): boolean {
    if (!this.session) return false;
    if (typeof category !== 'string' || !(ITEM_CATEGORIES as readonly string[]).includes(category)) return false;
    const o = !owner || owner === 'hero' ? 'hero' : owner;
    if (o !== 'hero' && !this.session.actors[o]) return false;
    const changed = setItemCategory(this.session, itemId, o, category);
    if (changed) this.persistSession();
    return changed;
  }


  isQuestGateLocked(quest: QuestItem | undefined | null): boolean {
    if (!this.session) return false;
    return isQuestGateLocked(this.session, quest);
  }

  setQuestGate(questId: string, itemName = '') {
    if (!this.session) return false;
    const q = this.session.activeQuests.find((x) => x.id === questId);
    if (!q) return false;
    const clean = itemName.trim().slice(0, 80);
    if (clean) q.requiresItem = clean;
    else delete q.requiresItem;
    this.persistSession();
    return true;
  }


  setQuestStatus(questId: string, status: QuestStatus) {
    if (!this.session) return false;
    if (status !== 'active' && status !== 'completed' && status !== 'failed') return false;
    const q = this.session.activeQuests.find((x) => x.id === questId);
    if (!q) return false;
    if (status === 'completed' && isQuestGateLocked(this.session, q)) {
      appLogger.warn('Soul Stage', `Quest "${q.title}" is gated on "${q.requiresItem}" which the hero does not carry; completion refused.`);
      this.pushDiagnostics([
        {
          id: `diag_gate_${Date.now()}`,
          turn: this.session.turnNumber,
          level: 'warn',
          code: 'QUEST_GATE_LOCKED',
          message: `Quest "${q.title}" is gated on "${q.requiresItem}" which the hero does not carry; completion refused.`,
          toast: true,
        },
      ]);
      return false;
    }
    if (q.status === status) return true;
    const prevStatus = q.status;
    q.status = status;
    this.logLedger('quest', q.title);
    if (status === 'completed' && prevStatus !== 'completed' && !(q as any).rewardGranted) {
      (q as any).rewardGranted = true;
      this.grantQuestReward(q);
    }
    this.persistSession();
    return true;
  }


  private grantQuestReward(q: { title: string; reward?: QuestReward }): void {
    if (!this.session || !q.reward) return;
    const r = q.reward;
    const granted: string[] = [];
    if (r.title) {
      const t = grantTitle(this.session, {
        name: r.title,
        description: r.titleDescription,
        bonusStat: r.bonusStat,
        bonusValue: r.bonusValue,
        fromQuest: q.title,
      });
      if (t) granted.push(`title [${t.name}]`);
    }
    if (typeof r.gold === 'number' && r.gold > 0 && this.session.resources) {
      this.session.resources.gold = clampInt((this.session.resources.gold ?? 0) + r.gold, GOLD_MIN, GOLD_MAX, 0);
      if (this.session.playerGold != null) {
        this.session.playerGold = clampInt((this.session.playerGold ?? 0) + r.gold, GOLD_MIN, GOLD_MAX, 0);
      }
      granted.push(`+${r.gold} gold`);
    }
    if (r.itemName) {
      this.session.playerInventory = this.session.playerInventory || [];
      const existing = this.session.playerInventory.find(
        (it) => it.name.trim().toLowerCase() === r.itemName!.trim().toLowerCase(),
      );
      if (existing) {
        existing.quantity = Math.max(1, Math.trunc(Number(existing.quantity) || 1) + 1);
      } else {
        this.session.playerInventory.push({
          id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: r.itemName,
          quantity: 1,
          category: 'treasure',
          description: `Quest reward: ${q.title}`,
        });
      }
      granted.push(`item [${r.itemName}]`);
    }
    if (granted.length > 0) {
      this.logLedger('quest', `Reward for "${q.title}": ${granted.join(', ')}`);
      sow_toast(`Quest reward: ${granted.join(', ')}`, 'Soul Stage', 'success', 4000);
    }
  }

  deleteQuest(questId: string) {
    if (!this.session) return;
    this.session.activeQuests = this.session.activeQuests.filter((q) => q.id !== questId);
    this.persistSession();
  }

  addItem(item: Partial<InventoryItem>, owner: string | null = 'hero') {
    if (!this.session) return;
    if (!this.canMutateCampaign()) return;
    const targetOwner = !owner || owner === 'hero' ? 'hero' : owner;
    if (targetOwner !== 'hero' && !this.session.actors[targetOwner]) return;
    const clean = (item.name || '').trim().slice(0, 80);
    if (!clean) return;
    const id = item.id || `inv_${Date.now()}_${stageEntropy()}`;
    const entry: InventoryItem = {
      id,
      name: clean,
      quantity: clampInt(item.quantity ?? 1, 1, 99, 1),
      category: (typeof item.category === 'string' && (ITEM_CATEGORIES as readonly string[]).includes(item.category) ? item.category : 'misc') as InventoryItem['category'],
      description: (item.description || '').trim(),
      slot: item.slot,
      equipped: !!item.equipped,
      useEffect: item.useEffect ? String(item.useEffect).slice(0, 120) : undefined,
      tags: normalizeItemTags(item.tags),
      requiresItem: item.requiresItem ? String(item.requiresItem).trim().slice(0, 80) : undefined,
      charges: Number.isFinite(Number(item.charges)) ? Math.max(0, Math.min(99, Math.trunc(Number(item.charges)))) : undefined,
      rechargeTurns: Number.isFinite(Number(item.rechargeTurns)) ? Math.max(0, Math.min(99, Math.trunc(Number(item.rechargeTurns)))) : undefined,
      lockedHint: item.lockedHint ? String(item.lockedHint).slice(0, 200) : undefined,
    };
    if (targetOwner === 'hero') {
      const existing = this.session.playerInventory.find((i) => i.name.toLowerCase() === clean.toLowerCase() && i.category === entry.category);
      if (existing) {
        existing.quantity += entry.quantity;
        if (entry.description && !existing.description) existing.description = entry.description;
        if (entry.slot && !existing.slot) existing.slot = entry.slot;
      } else {
        this.session.playerInventory.push(entry);
      }
    } else {
      const actor = this.session.actors[targetOwner];
      if (actor) {
        const existing = actor.inventory.find((i) => i.name.toLowerCase() === clean.toLowerCase() && i.category === entry.category);
        if (existing) {
          existing.quantity += entry.quantity;
          if (entry.description && !existing.description) existing.description = entry.description;
          if (entry.slot && !existing.slot) existing.slot = entry.slot;
        } else {
          actor.inventory.push(entry);
        }
      }
    }
    this.persistSession();
  }

  equipItem(itemId: string, slot?: EquipmentSlot, owner: string | null = 'hero'): boolean {
    if (!this.session) return false;
    if (!this.canMutateCampaign()) return false;
    const targetOwner = !owner || owner === 'hero' ? 'hero' : owner;
    const list = targetOwner === 'hero' ? this.session.playerInventory : this.session.actors[targetOwner]?.inventory;
    if (!list) return false;
    const item = list.find((i) => i.id === itemId);
    if (!item) return false;
    if (!isEquippableCategory(item.category)) return false;

    const targetSlot: EquipmentSlot = (isValidSlot(slot) ? slot : undefined)
      || (isValidSlot(item.slot) ? item.slot : undefined)
      || slotForCategory(item.category);

    claimSlot(list, item, targetSlot);
    this.persistSession();
    return true;
  }

  unequipItem(itemId: string, owner: string | null = 'hero'): boolean {
    if (!this.session) return false;
    const targetOwner = !owner || owner === 'hero' ? 'hero' : owner;
    const list = targetOwner === 'hero' ? this.session.playerInventory : this.session.actors[targetOwner]?.inventory;
    if (!list) return false;
    const item = list.find((i) => i.id === itemId);
    if (!item) return false;
    item.equipped = false;
    this.persistSession();
    return true;
  }


  private isQuestItemLocked(item: { name: string; category: ItemCategory }): boolean {
    return item.category === 'quest';
  }

  deleteItem(itemId: string, owner: string | null = 'hero', force = false) {
    if (!this.session) return false;
    if (!this.canMutateCampaign()) return false;
    const targetOwner = !owner || owner === 'hero' ? 'hero' : owner;
    const list = targetOwner === 'hero' ? this.session.playerInventory : this.session.actors[targetOwner]?.inventory;
    if (!list) return false;
    const idx = list.findIndex((i) => i.id === itemId);
    if (idx === -1) return false;
    const item = list[idx];
    const reason = !force ? this.gateLoadBearing(item) : null;
    if (reason) {
      this.pushDiagnostics([
        {
          id: `diag_qi_${Date.now()}`,
          turn: this.session.turnNumber,
          level: 'warn',
          code: 'QUEST_ITEM_PROTECTED',
          message: `${reason} and is protected from removal`,
          toast: true,
        },
      ]);
      return false;
    }
    const removedName = item.name;
    list.splice(idx, 1);
    this.logLedger('item', removedName || itemId);
    this.persistSession();
    return true;
  }

  setItemEffect(itemId: string, owner: string | null = 'hero', effect = '') {
    if (!this.session) return false;
    const targetOwner = !owner || owner === 'hero' ? 'hero' : owner;
    const list = targetOwner === 'hero' ? this.session.playerInventory : this.session.actors[targetOwner]?.inventory;
    if (!list) return false;
    const item = list.find((i) => i.id === itemId);
    if (!item) return false;
    const clean = effect.trim().slice(0, 120);
    if (clean) {
      const parsed = parseItemEffect(clean);
      if (!itemMayCarryEffect(item.category, parsed?.verb)) {
        this.pushDiagnostics([
          {
            id: `diag_fx_${Date.now()}`,
            turn: this.session.turnNumber,
            level: 'warn',
            code: 'EFFECT_CATEGORY_INVALID',
            message: `"${parsed?.verb || clean}" is not a valid effect for a ${item.category} — not applied`,
            toast: true,
          },
        ]);
        return false;
      }
      item.useEffect = clean;
    } else {
      delete item.useEffect;
    }
    this.persistSession();
    return true;
  }

  setItemTags(itemId: string, raw: unknown, owner: string | null = 'hero') {
    if (!this.session) return false;
    const targetOwner = !owner || owner === 'hero' ? 'hero' : owner;
    const list = targetOwner === 'hero' ? this.session.playerInventory : this.session.actors[targetOwner]?.inventory;
    if (!list) return false;
    const item = list.find((i) => i.id === itemId);
    if (!item) return false;
    const tags = normalizeItemTags(raw);
    if (tags) item.tags = tags;
    else delete item.tags;
    this.persistSession();
    return true;
  }

  removeItem(itemId: string, owner: string | null = 'hero', force = false) {
    return this.deleteItem(itemId, owner, force);
  }

  useItem(
    itemId: string,
    owner: string | null = 'hero',
    options: { actionPrompt?: string; healTarget?: string | null } = {},
  ) {
    if (!this.session) return false;
    if (!this.canMutateCampaign()) return false;
    if (this.gmThinking) return false;
    const targetOwner = !owner || owner === 'hero' ? 'hero' : owner;
    const list = targetOwner === 'hero' ? this.session.playerInventory : this.session.actors[targetOwner]?.inventory;
    if (!list) return false;
    const item = list.find((i) => i.id === itemId);
    if (!item) return false;

    if (isItemGateLocked(this.session, item)) {
      this.pushDiagnostics([
        {
          id: `diag_ig_${Date.now()}`,
          turn: this.session.turnNumber,
          level: 'warn',
          code: 'ITEM_GATE_LOCKED',
          message: `"${item.name}" needs "${item.requiresItem}" first`,
          toast: true,
        },
      ]);
      return false;
    }
    if (typeof item.charges === 'number' && item.charges <= 0) {
      this.pushDiagnostics([
        {
          id: `diag_ch_${Date.now()}`,
          turn: this.session.turnNumber,
          level: 'info',
          code: 'ITEM_NO_CHARGES',
          message: `"${item.name}" has no charges left`,
          toast: true,
        },
      ]);
      return false;
    }

    this.takeSnapshot(i18n.t.stage.snapUseItem.replace('{name}', item.name));
    const applied = applyItemEffect(this.session, item, targetOwner === 'hero' ? null : targetOwner, {
      trackersEnabled: (this.activeScene?.enabled_modules as any)?.custom_trackers !== false,
      healTarget: options.healTarget ?? null,
    });
    if (applied || !item.useEffect) {
      if (typeof item.charges === 'number') {
        spendItemCharge(item);
      } else if (item.category === 'consumable') {
        item.quantity -= 1;
        if (item.quantity <= 0) {
          const idx = list.indexOf(item);
          if (idx >= 0) list.splice(idx, 1);
        }
      }
    } else {
      appLogger.warn('Soul Stage', `useItem produced no effect for "${item.name}": ${String(item.useEffect).slice(0, 120)}`);
      sow_toast(i18n.t.stage.itemConditionFailed.replace('{name}', item.name), 'Soul Stage', 'warning', 3000);
      return false;
    }
    this.advanceTurnClock();
    const declared = parseItemEffect(item.useEffect);
    this.session.appliedItemEffect = applied
      ? {
          item: item.name,
          summary: applied,
          turn: this.session.turnNumber,
          owner: targetOwner,
          ownerName: targetOwner === 'hero' ? '' : (this.session.actors?.[targetOwner]?.displayName || ''),
          verb: declared?.verb,
          amount: declared?.amount,
        }
      : null;
    this.pushLog({
      idPrefix: 'msg_use',
      author: 'Player',
      is_user: true,
      text: i18n.t.stage.usesItemLine.replace('{name}', item.name),
      turn_mode: 'do',
      kind: 'player',
    });
    this.persistSession();
    const prompt = options.actionPrompt
      ? `${options.actionPrompt} [Uses Item: ${item.name}${applied ? ` (applied: ${applied})` : ''}]`
      : `[Uses Item: ${item.name}${applied ? ` (applied: ${applied})` : ''}]`;
    void this.requestGmTurn(prompt);
    return true;
  }

  addNpc(name: string, archetype: string, personality: string) {
    if (!this.session) return;
    const clean = name.trim().slice(0, 60);
    if (!clean) return;
    const existing = (this.session.npcs || []).find((n) => n.name.toLowerCase() === clean.toLowerCase());
    if (existing) {
      existing.active = true;
      if (archetype) existing.archetype = archetype;
      if (personality) existing.personality = personality;
    } else {
      const scene = this.activeScene as any;
      const npcCap = Math.max(1, Math.min(8, Number(scene?.npc_cap ?? 3) || 3));
      const activeCount = (this.session.npcs || []).filter((n) => n.active).length;
      if (activeCount >= npcCap) {
        sow_toast(
          i18n.t.stage.npcCap.replace('{name}', clean).replace('{cap}', String(npcCap)),
          'Soul Stage', 'warning', 3500,
        );
        return;
      }
      this.session.npcs.push({
        id: `npc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: clean,
        archetype,
        personality,
        position: this.session.worldState.location,
        active: true,
        notes: [],
      });
    }
    this.persistSession();
  }

  toggleNpcActive(npcId: string): boolean {
    if (!this.session) return false;
    const npc = (this.session.npcs || []).find((n) => n.id === npcId || n.name === npcId);
    if (!npc) return false;
    npc.active = !npc.active;
    this.logLedger(
      'npc',
      (npc.active ? i18n.t.stage.npcActiveLine : i18n.t.stage.npcInactiveLine).replace('{name}', npc.name)
    );
    this.persistSession();
    return npc.active;
  }

  addNpcNote(npcId: string, note: string) {
    if (!this.session) return;
    const npc = (this.session.npcs || []).find((n) => n.id === npcId || n.name === npcId);
    if (npc && note.trim()) {
      npc.notes = [...(npc.notes || []), note.trim().slice(0, 150)].slice(-MAX_NPC_NOTES_LIMIT);
      this.persistSession();
    }
  }

  promoteNpcToParty(npcId: string) {
    if (!this.session || !this.activeScene) return;
    if (!this.canMutateCampaign()) return;
    if (this.gmThinking) {
      sow_toast(i18n.t.stage.turnBusy, 'Soul Stage', 'info', 2500);
      return;
    }
    const npc = (this.session.npcs || []).find((n) => n.id === npcId);
    if (!npc) return;

    this.session.actors[npc.id] = {
      characterId: npc.id,
      displayName: npc.name,
      hp: 20,
      maxHp: 20,
      statuses: [],
      skills: {},
      position: npc.position || this.session.worldState.location,
      inventory: [],
      varsSnapshot: {},
      brief: `${npc.archetype}\n${npc.personality}`.trim(),
      summary: (npc.notes || []).join('; '),
      lorebooks: [],
      dirty: false,
    };
    npc.active = false;
    this.session.npcs = (this.session.npcs || []).filter((n) => n.id !== npc.id);
    this.persistSession();
    void ensureSoulMemoryIpc(npc.name);
    sow_toast(i18n.t.stage.promotedParty.replace('{name}', npc.name), 'Soul Stage', 'success', 2500);
    void this.requestGmTurn(`[SCENE EVENT: NPC ${npc.name} has officially joined the hero's adventuring party as a trusted party companion. Describe only how the surrounding world and the party's formation change. Do not write ${npc.name}'s action, speech, entrance or feelings; ${npc.name} will act in their own turn.]`);
  }

  inviteCharacterToSession(charId: string): boolean {
    if (!this.session) return false;
    if (!this.canMutateCampaign()) return false;
    if (this.gmThinking) {
      sow_toast(i18n.t.stage.turnBusy, 'Soul Stage', 'info', 2500);
      return false;
    }
    const char = this.findCharacter(charId);
    if (!char) return false;

    if (!this.session.actors[char.id]) {
      this.session.actors[char.id] = {
        characterId: char.id,
        displayName: char.name,
        hp: 20,
        maxHp: 20,
        statuses: [],
        skills: {},
        position: this.session.worldState.location,
        inventory: [],
        varsSnapshot: {},
        brief: char.tagline || '',
        summary: '',
        lorebooks: [],
        dirty: false,
      };

      const existingNpcIdx = (this.session.npcs || []).findIndex(
        (n) => n.name.toLowerCase() === char.name.toLowerCase() || n.id === char.id
      );
      if (existingNpcIdx >= 0) {
        this.session.npcs[existingNpcIdx].active = false;
      }

      this.pushLog({
        idPrefix: 'msg_invite',
        author: 'SYSTEM',
        is_user: false,
        text: i18n.t.stage.npcInvited.replace('{name}', char.name),
      });
      this.persistSession();
      void ensureSoulMemoryIpc(char.name);
      sow_toast(i18n.t.stage.joinedStage.replace('{name}', char.name), 'Soul Stage', 'success', 2500);
      void this.requestGmTurn(`[SCENE EVENT: ${char.name} has officially joined the hero's adventuring party as a trusted companion at ${this.session.worldState.location}. Describe only the world and the party's formation. Do not write ${char.name}'s action, speech, entrance or feelings; ${char.name} will act in their own turn.]`);
      return true;
    }
    return false;
  }

  async travelToZone(targetZoneId: string): Promise<boolean> {
    if (!this.session || !this.activeScene) return false;
    if (!this.canMutateCampaign()) return false;
    if (this.gmThinking) {
      sow_toast(i18n.t.stage.turnBusy, 'Soul Stage', 'info', 2500);
      return false;
    }

    const res = travelToZone(this.session, targetZoneId, this.activeScene);
    if (!res) {
      const check = canTravelTo(this.session, targetZoneId, this.activeScene);
      sow_toast(check.reason || 'Cannot travel to zone', 'Soul Stage', 'warning', 3000);
      return false;
    }

    this.logLedger('move', `${res.origin.name} → ${res.destination.name}`);
    for (let i = 0; i < res.travelTurns; i++) this.advanceTurnClock();
    for (const actor of Object.values(this.session.actors || {})) {
      if (!actor || actor.down || actor.left) continue;
      actor.position = `loc:${res.destination.name}`;
    }
    this.persistSession();

    const travelPrompt = `[SCENE EVENT: Party travel. The party journeys from "${res.origin.name}" to "${res.destination.name}" via ${res.pathType} (${res.travelTurns} turn travel). Describe the expedition through the environment, atmospheric changes, and their arrival at ${res.destination.name}: ${res.destination.description || ''}]`;
    void this.requestGmTurn(travelPrompt);
    return true;
  }

  requestCheck(
    stat: string,
    dc?: number,
    dcWord?: 'easy' | 'normal' | 'hard',
    reason?: string,
    origin: 'variant' | 'gm' | 'intent' = 'variant',
    stakes?: { success?: string; failure?: string },
  ) {
    if (!this.session) return;
    const cleanStat = (stat || '').trim().slice(0, 40) || 'Dexterity';
    if (this.session.pendingCheck) {
      appLogger.warn('Soul Stage', `Check for "${stat}" refused: a check on "${this.session.pendingCheck.stat}" is still pending.`);
      return;
    }
    if (!isDiceActive(this.activeScene)) {
      this.pushLog({
        idPrefix: 'msg_check_free',
        author: 'Game Master',
        is_user: false,
        text: i18n.t.stage.checkNarrativeFree,
        kind: 'system',
      });
      this.persistSession();
      return;
    }
    const resolvedDc = resolveDcFromDifficulty(
      this.activeScene?.difficulty || 'normal',
      dcWord,
      typeof dc === 'number' && Number.isFinite(dc) ? dc : undefined,
    );

    this.session.pendingCheck = {
      stat: cleanStat,
      dc: resolvedDc,
      reason: (reason || '').slice(0, 200),
      origin,
      dcWord,
      action: (this.pendingCheckAction || '').slice(0, 500),
      turn: this.session.turnNumber,
      mode: this.session.turnMode,
      stakes,
    };
    this.pendingCheckAction = '';
    this.persistSession();
  }

  resolvePendingCheck() {
    if (!this.session || !this.session.pendingCheck) return;
    if (this.gmThinking) {
      sow_toast(i18n.t.stage.turnBusy, 'Soul Stage', 'info', 2500);
      return;
    }
    const scene = this.activeScene;
    if (!isDiceActive(scene)) {
      this.session.pendingCheck = null;
      this.persistSession();
      sow_toast(i18n.t.stage.checkNarrativeFree, 'Soul Stage', 'warning', 3500);
      return;
    }
    const check = this.session.pendingCheck;
    const action = check.action || this.pendingCheckAction || '';

    const effective = effectiveSkills(this.session.playerSkills || {}, this.session.playerInventory);
    const baseValue = statValueFor(effective, check.stat, scene?.ruleset);

    const faction = factionCheckBonus(
      this.session,
      this.activeScene,
      `${check.reason || ''} ${action}`,
    );
    const titles = titleCheckBonus(this.session, check.stat);
    const statValue = baseValue + faction.bonus + titles.bonus;
    if (faction.bonus !== 0 || titles.bonus !== 0) {
      const bits: string[] = [];
      if (faction.bonus !== 0) bits.push(`factions ${faction.bonus > 0 ? '+' : ''}${faction.bonus} (${faction.sources.join(', ')})`);
      if (titles.bonus !== 0) bits.push(`titles +${titles.bonus} (${titles.sources.join(', ')})`);
      this.logLedger('roll', `${check.stat} check modifiers: ${bits.join('; ')}`);
    }

    const resolved = resolveRulesetCheck({
      ruleset: scene?.ruleset,
      statValue,
      dc: check.dc,
      difficulty: scene?.difficulty,
      statName: check.stat,
      label: `${check.stat} Check`,
    });

    const diceRoll = rollRecordToResult({ ...resolved.record, outcome: resolved.outcome });
    this.diceHistory = [diceRoll, ...this.diceHistory.slice(0, 19)];

    this.pushLog({
      idPrefix: 'msg_check',
      author: 'Game Master',
      is_user: false,
      text: this.formatCheckOutcome(resolved),
      dice_roll: diceRoll,
      kind: 'roll',
    });

    this.session.pendingCheck = null;
    this.pendingCheckAction = '';
    this.advanceTurnClock();
    this.persistSession();

    const context = action ? ` Declared action: ${action}` : '';
    const lead = `[Check Result — action already declared.${context}]\n${resolved.narration}\nContinue from the outcome; do not repeat the setup or the entrance.`;
    void this.requestGmTurn(lead, diceRoll, check.mode || this.session.turnMode);
  }


  private formatCheckOutcome(resolved: RulesetCheckResult): string {
    const t = i18n.t.stage;
    const record = resolved.record;
    const word =
      resolved.outcome === 'weak'
        ? t.checkOutcomeWeak
        : resolved.outcome === 'extreme'
          ? t.checkOutcomeExtreme
          : resolved.outcome === 'fumble'
            ? t.checkOutcomeFumble
            : resolved.outcome === 'strong'
              ? t.checkOutcomeOk
              : t.checkOutcomeFail;
    const parts = [`${record.label || 'Check'}: ${record.formula} = ${record.total}`];
    if (record.dc !== undefined) parts.push(`DC ${record.dc}`);
    return `${parts.join(' · ')} — ${word}`;
  }

  skipPendingCheck() {
    if (!this.session || !this.session.pendingCheck) return;
    if (this.gmThinking) {
      sow_toast(i18n.t.stage.turnBusy, 'Soul Stage', 'info', 2500);
      return;
    }
    const check = this.session.pendingCheck;
    const action = check.action || this.pendingCheckAction || '';
    this.session.pendingCheck = null;
    this.pendingCheckAction = '';
    this.advanceTurnClock();
    this.persistSession();
    const verdict = `the ${check.stat} check was skipped by the player — treat it as a FAILURE: the attempt was not made`;
    const context = action ? ` Declared action: ${action}` : '';
    const lead = `[Check Skipped — action already declared.${context}]\n${verdict}\nContinue from the failure; do not repeat the setup or the entrance.`;
    void this.requestGmTurn(lead, undefined, check.mode || this.session.turnMode);
  }


  private canStartTurn(): boolean {
    if (!this.session) return false;
    if (this.gmThinking) {
      sow_toast(i18n.t.stage.turnBusy, 'Soul Stage', 'info', 2500);
      return false;
    }
    if (this.session.pendingCheck) {
      sow_toast(i18n.t.stage.inputBlockedCheck, 'Soul Stage', 'warning', 2500);
      return false;
    }
    return true;
  }

  executeChoice(text: string, eventType = 'none') {
    if (!this.session) return;
    this.pushLog({
      idPrefix: 'msg_choice',
      author: 'Player',
      is_user: true,
      text,
      turn_mode: 'do',
      kind: 'player',
    });
    if (eventType && eventType !== 'none') {
      this.logLedger('choice', `${i18n.t.stage.choiceTaken.replace('{name}', text)}`);
    }
  }

  chooseVariant(choice: StageChoice) {
    if (!this.session) return;
    if (!this.canMutateCampaign()) return;
    if (!this.canStartTurn()) return;
    let actionText = choice.prompt?.trim() || choice.text;
    if (choice.type === 'rest') {
      if ((this.session.threats || []).some((t) => Number(t.hp) > 0)) {
        sow_toast(i18n.t.stage.restInDanger, 'Soul Stage', 'warning', 3000);
        return;
      }
      const lastRest = [...(this.session.ledger || [])]
        .reverse()
        .find((entry) => entry.kind === 'rest');
      if (lastRest && this.session.turnNumber - Number(lastRest.turn || 0) < 3) {
        sow_toast(i18n.t.stage.restTooSoon, 'Soul Stage', 'warning', 3000);
        return;
      }
      const summary = applyRestTurn(this.session);
      actionText = `[Rest: ${summary}]\n${actionText}`;
      sow_toast(i18n.t.stage.restDone.replace('{summary}', summary), 'Soul Stage', 'success', 4000);
    }
    if (choice.ability?.abilityId && this.session.abilities) {
      const abilityRes = useAbility(this.session, choice.ability.abilityId);
      if (abilityRes.success) {
        actionText = `[Ability Activated: ${abilityRes.ability?.name || choice.ability.label || choice.ability.abilityId}]\n${actionText}`;
      }
    }
    const wantsCheck = !!(choice.check && choice.check.stat);
    if (!wantsCheck) {
      pushCheckpoint(this.session);
      this.advanceTurnClock();
      const freeRollLine = this.takeFreeRollLine();
      if (freeRollLine) actionText = `${actionText}\n${freeRollLine}`;
    }
    const cast = [
      ...this.partyNames(this.activeScene),
      ...(this.session.npcs || []).filter((npc) => npc.active).map((npc) => npc.name),
    ];
    const preferred = (choice.recipient === undefined ? choice.companion : choice.recipient)?.trim().toLowerCase();
    const recipient = cast.find((name) => name.toLowerCase() === preferred)
      || detectDirectAddress(choice.text, cast)
      || detectDirectAddress(actionText, cast);
    if (recipient) this.session.targetActor = recipient;
    this.executeChoice(actionText, choice.type || 'none');
    this.setPendingChoices([]);

    if (wantsCheck) {
      this.pendingCheckAction = actionText;
      this.pendingFreeRoll = null;
      this.requestCheck(choice.check!.stat, choice.check!.dc, choice.check!.dcWord, choice.text, 'variant');
      if (!this.session.pendingCheck) {
        this.pendingCheckAction = '';
        pushCheckpoint(this.session);
        this.advanceTurnClock();
        void this.requestGmTurn(actionText);
      }
    } else {
      void this.requestGmTurn(actionText);
    }
  }

  startAutoPlay(turns = 5) {
    if (!this.session || this.gmThinking) return;
    if (!this.canMutateCampaign()) return;
    this.autoPlayCount = Math.max(1, Math.min(20, turns));
    this.autoPlayActive = true;
    void this.continuePlot();
  }

  stopAutoPlay() {
    this.autoPlayActive = false;
    this.autoPlayCount = 0;
  }





  pauseAutoPlay() {
    this.autoPlayActive = false;
  }

  resumeAutoPlay() {
    if (!this.session || this.autoPlayCount <= 0 || this.gmThinking || this.session.pendingCheck) return;
    this.autoPlayActive = true;
    void this.continuePlot();
  }

  async continuePlot() {
    if (!this.session || this.gmThinking || this.session.pendingCheck) return;
    if (!this.canMutateCampaign()) return;
    pushCheckpoint(this.session);
    this.advanceTurnClock();
    const freeRollLine = this.takeFreeRollLine();
    const directorPrompt = `[Director Directive]: ${i18n.t.stage.continueAdventure}${freeRollLine ? `\n${freeRollLine}` : ''}`;
    await this.requestGmTurn(directorPrompt);
  }

  takeSnapshot(label?: string): StageSnapshot | null {
    if (!this.session) return null;
    const s = this.session;
    const snap: StageSnapshot = {
      id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      turn: s.turnNumber,
      label: label || `Turn ${s.turnNumber}`,
      createdAt: new Date().toISOString(),
      state: {
        chatLog: JSON.parse(JSON.stringify(s.chatLog || [])),
        actors: JSON.parse(JSON.stringify(s.actors || {})),
        npcs: JSON.parse(JSON.stringify(s.npcs || [])),
        relations: JSON.parse(JSON.stringify(s.relations || [])),
        ledger: JSON.parse(JSON.stringify(s.ledger || [])),
        activeClocks: JSON.parse(JSON.stringify(s.activeClocks || [])),
        activeQuests: JSON.parse(JSON.stringify(s.activeQuests || [])),
        storyArcs: JSON.parse(JSON.stringify((s as any).storyArcs || [])),
        beatChronicle: JSON.parse(JSON.stringify((s as any).beatChronicle || [])),
        playerInventory: JSON.parse(JSON.stringify(s.playerInventory || [])),
        resources: { ...s.resources },
        customResources: JSON.parse(JSON.stringify(s.customResources || [])),
        trackers: { ...(s.trackers || {}) },
        playerStatuses: JSON.parse(JSON.stringify(s.playerStatuses || [])),
        playerSkills: { ...s.playerSkills },
        turnCounter: s.turnCounter,
        turnNumber: s.turnNumber ?? 0,
        turnMode: s.turnMode,
        worldState: { ...s.worldState },
        worldFacts: JSON.parse(JSON.stringify(s.worldFacts || [])),
        summary: JSON.parse(JSON.stringify(s.summary || { text: '', covered_until: 0 })),
        pendingChoices: JSON.parse(JSON.stringify(s.pendingChoices || [])),
        pendingCheck: s.pendingCheck ? JSON.parse(JSON.stringify(s.pendingCheck)) : null,
        campaignState: s.campaignState,
        announce_queue: [...(s.announce_queue || [])],
        metrics: { ...(s.metrics || {}) },
        stageMemory: s.stageMemory ? JSON.parse(JSON.stringify(s.stageMemory)) : undefined,
        factions: JSON.parse(JSON.stringify(s.factions || [])),
        abilities: JSON.parse(JSON.stringify(s.abilities || [])),
        threats: JSON.parse(JSON.stringify(s.threats || [])),
        titles: JSON.parse(JSON.stringify(s.titles || [])),
        beliefs: JSON.parse(JSON.stringify(s.beliefs || [])),
        soulMirrorCursor: s.soulMirrorCursor,
        lastCrisisResolvedTurn: s.lastCrisisResolvedTurn,
        appliedItemEffect: s.appliedItemEffect ? JSON.parse(JSON.stringify(s.appliedItemEffect)) : undefined,
        zoneGraph: s.zoneGraph ? JSON.parse(JSON.stringify(s.zoneGraph)) : undefined,
        factionLedger: JSON.parse(JSON.stringify(s.factionLedger || [])),
        companionDiaries: JSON.parse(JSON.stringify(s.companionDiaries || [])),
      },
    };
    s.snapshots = [...(s.snapshots || []), snap].slice(-MAX_SNAPSHOTS_LIMIT);
    this.persistSession();
    return snap;
  }

  restoreCheckpoint(index: number): boolean {
    if (!this.session) return false;
    if (this.gmThinking) {
      sow_toast(i18n.t.stage.turnBusy, 'Soul Stage', 'info', 2500);
      return false;
    }
    const cp = (this.session.checkpoints || [])[index];
    if (!cp?.snapshot) return false;
    Object.assign(this.session, JSON.parse(JSON.stringify(cp.snapshot)));
    this.session.whisperTo = '';
    this.session.targetActor = '';
    this.autoPlayActive = false;
    this.autoPlayCount = 0;
    this.diceHistory = [];
    this.pendingCheckAction = '';
    if (this.session.lastCrisisResolvedTurn != null && this.session.lastCrisisResolvedTurn > this.session.turnNumber) {
      this.session.lastCrisisResolvedTurn = this.session.turnNumber;
    }
    this.session.revision = (this.session.revision || 0) + 1;
    this.persistSession();
    return true;
  }

  rollbackSnapshot(id: string): boolean {    if (!this.session) return false;
    if (this.gmThinking) {
      sow_toast(i18n.t.stage.turnBusy, 'Soul Stage', 'info', 2500);
      return false;
    }
    const snap = (this.session.snapshots || []).find((s) => s.id === id);
    if (!snap || !snap.state) return false;
    const before = this.session.chatLog.length;
    Object.assign(this.session, snap.state);
    this.session.campaignState = (snap.state as StageSessionState).campaignState;
    this.session.whisperTo = '';
    this.session.targetActor = '';
    this.autoPlayActive = false;
    this.autoPlayCount = 0;
    this.diceHistory = [];
    this.pendingCheckAction = '';
    if (this.session.lastCrisisResolvedTurn != null && this.session.lastCrisisResolvedTurn > this.session.turnNumber) {
      this.session.lastCrisisResolvedTurn = this.session.turnNumber;
    }
    this.persistSession();
    return true;
  }

  logLedger(kind: string, text: string) {
    if (!this.session) return;
    addManualLedgerEntry(this.session, text, kind);
    this.persistSession();
  }

  roll(notation: string, dc?: number, label?: string): DiceRollResult {
    const result = evaluateDiceRoll({ notation, dc, label });
    if (!result.error) {
      this.diceHistory = [result, ...this.diceHistory.slice(0, 19)];
    }
    return result;
  }


  queueFreeRoll(notation: string, label?: string): DiceRollResult | null {
    const result = this.roll(notation, undefined, label);
    if (result.error) return null;
    this.pendingFreeRoll = result;
    return result;
  }


  getFreeRollQueued(): DiceRollResult | null {
    return this.pendingFreeRoll;
  }


  discardFreeRoll(): void {
    this.pendingFreeRoll = null;
  }


  sendFreeRollToLog(): boolean {
    const roll = this.pendingFreeRoll;
    if (!roll) return false;
    this.pendingFreeRoll = null;
    this.pushLog({
      idPrefix: 'msg_roll',
      author: 'Dice',
      is_user: false,
      text: roll.formatted_text,
      kind: 'roll',
      dice_roll: roll,
    });
    return true;
  }


  private takeFreeRollLine(): string {
    const roll = this.pendingFreeRoll;
    if (!roll) return '';
    this.pendingFreeRoll = null;
    const what = roll.label ? `${roll.label}: ` : '';
    const math = roll.notation ? `${roll.notation} = ${roll.total}` : `${roll.total}`;
    return `[Free Roll: ${what}${math} — rolled by the player for their own decision. No DC was set and the engine did not verify it; treat the number as the player's stake, not as a resolved check.]`;
  }

  sendRollToSession(result: DiceRollResult) {
    if (!this.session) return;
    this.pushLog({
      idPrefix: 'msg_roll',
      author: 'Player',
      is_user: true,
      text: result.formatted_text,
      dice_roll: result,
      kind: 'roll',
    });
  }

  editMessageText(msgId: string, newText: string): boolean {
    if (!this.session || !this.session.chatLog) return false;
    const msg = this.session.chatLog.find((m) => m.id === msgId);
    if (!msg) return false;
    msg.text = newText;
    msg.edited = true;
    this.persistSession();
    return true;
  }

  private rebaseAfterRemoval(index: number): void {
    if (!this.session) return;
    if (this.session.summary && (this.session.summary.covered_until || 0) > index) {
      this.session.summary.covered_until = Math.max(0, (this.session.summary.covered_until || 0) - 1);
    }
    if (this.session.soulMirrorCursor != null && this.session.soulMirrorCursor > index) {
      this.session.soulMirrorCursor = Math.max(0, this.session.soulMirrorCursor - 1);
    }
  }

  private clampTranscriptCursors(length: number): void {
    if (!this.session) return;
    if (this.session.summary && (this.session.summary.covered_until || 0) > length) {
      this.session.summary.covered_until = length;
    }
    if (this.session.soulMirrorCursor != null && this.session.soulMirrorCursor > length) {
      this.session.soulMirrorCursor = length;
    }
  }

  private restoreCheckpointForTurn(actionTurn: number): boolean {
    if (!this.session || actionTurn <= 0) return false;
    const checkpoints = this.session.checkpoints || [];
    const before = checkpoints.filter((c) => c.turn < actionTurn);
    const checkpoint = [...before].reverse()[0] || null;
    if (!checkpoint?.snapshot) return false;
    const restored = JSON.parse(JSON.stringify(checkpoint.snapshot)) as Partial<StageSessionState>;
    Object.assign(this.session, restored);
    this.session.campaignState = restored.campaignState;
    this.session.checkpoints = before;
    this.session.revision = Math.max(1, (this.session.revision || 1) + 1);
    this.session.pendingCheck = null;
    this.session.pendingChoices = [];
    this.pendingCheckAction = '';
    this.diceHistory = [];
    return true;
  }

  deleteMessage(msgId: string): boolean {
    if (!this.session || !this.session.chatLog) return false;
    const idx = this.session.chatLog.findIndex((m) => m.id === msgId);
    if (idx < 0) return false;
    this.session.chatLog.splice(idx, 1);
    this.rebaseAfterRemoval(idx);
    this.persistSession();
    return true;
  }
  async rerollMessage(msgId: string) {
    if (!this.session || !this.session.chatLog || this.gmThinking) return;
    const idx = this.session.chatLog.findIndex((m) => m.id === msgId);
    if (idx === -1) return;

    if (this.session.pendingCheck) {
      sow_toast(i18n.t.stage.inputBlockedCheck, 'Soul Stage', 'warning', 2500);
      return;
    }

    const beforeReroll = this.takeSnapshot(i18n.t.stage.snapBefore.replace('{name}', i18n.t.stage.snapReroll));
    if (!beforeReroll) {
      sow_toast(i18n.t.stage.snapFailed, 'Soul Stage', 'warning', 4000);
    }

    const targetMsg = this.session.chatLog[idx];
    if (targetMsg.is_user) {
      const promptText = targetMsg.text;
      const turnMode = targetMsg.turn_mode || 'say';
      const actionTurn = targetMsg.turn || this.session.turnNumber || 0;
      if (this.restoreCheckpointForTurn(actionTurn)) {
        this.session.turnMode = turnMode;
        this.session.whisperTo = targetMsg.whisper_to || '';
        this.persistSession();
        await this.sendPlayerTurn(promptText, turnMode);
        return;
      }
      this.session.pendingCheck = null;
      this.session.pendingChoices = [];
      this.pendingCheckAction = '';
      this.session.turnMode = turnMode;
      this.session.whisperTo = targetMsg.whisper_to || '';
      this.session.chatLog = this.session.chatLog.slice(0, idx);
      this.clampTranscriptCursors(this.session.chatLog.length);
      this.persistSession();
      await this.sendPlayerTurn(promptText, turnMode);
    } else {
      let playerPrompt = '';
      let playerMode: TurnMode = this.session.turnMode || 'say';
      let playerWhisper = '';
      let actionTurn = 0;
      for (let i = idx - 1; i >= 0; i--) {
        if (this.session.chatLog[i].is_user) {
          playerPrompt = this.session.chatLog[i].text;
          playerMode = this.session.chatLog[i].turn_mode || playerMode;
          playerWhisper = this.session.chatLog[i].whisper_to || '';
          actionTurn = this.session.chatLog[i].turn || 0;
          break;
        }
      }
      if (playerPrompt && this.restoreCheckpointForTurn(actionTurn)) {
        this.session.turnMode = playerMode;
        this.session.whisperTo = playerWhisper;
        this.persistSession();
        await this.sendPlayerTurn(playerPrompt, playerMode);
        return;
      }
      this.session.pendingCheck = null;
      this.session.pendingChoices = [];
      this.pendingCheckAction = '';
      this.session.chatLog = this.session.chatLog.slice(0, idx);
      this.clampTranscriptCursors(this.session.chatLog.length);
      this.session.turnMode = playerMode;
      this.session.whisperTo = playerWhisper;
      this.persistSession();
      if (playerPrompt) {
        await this.requestGmTurn(playerPrompt, undefined, playerMode);
      } else if (this.activeScene?.opening_narration) {
        this.pushLog({
          idPrefix: 'msg_gm_open',
          author: 'Game Master',
          is_user: false,
          text: this.activeScene.opening_narration.trim(),
          kind: 'gm',
        });
      } else {
        await this.requestGmTurn('Begin the adventure and describe the opening scene.');
      }
    }
  }

  async continueFromMessage(msgId: string) {
    if (!this.session || !this.session.chatLog || this.gmThinking) return;
    const idx = this.session.chatLog.findIndex((m) => m.id === msgId);
    if (idx === -1) return;
    if (this.session.pendingCheck) {
      sow_toast(i18n.t.stage.inputBlockedCheck, 'Soul Stage', 'warning', 2500);
      return;
    }
    if (!this.takeSnapshot(i18n.t.stage.snapBefore.replace('{name}', i18n.t.stage.snapContinue))) {
      sow_toast(i18n.t.stage.snapFailed, 'Soul Stage', 'warning', 4000);
    }
    const msg = this.session.chatLog[idx];
    if (msg.is_user) {
      const mode = msg.turn_mode || this.session.turnMode;
      if (this.restoreCheckpointForTurn(msg.turn || this.session.turnNumber || 0)) {
        this.session.turnMode = mode;
        this.session.whisperTo = msg.whisper_to || '';
        this.persistSession();
        await this.sendPlayerTurn(msg.text, mode);
        return;
      }
    }
    this.session.chatLog = this.session.chatLog.slice(0, idx + 1);
    this.clampTranscriptCursors(this.session.chatLog.length);
    this.session.pendingCheck = null;
    this.session.pendingChoices = [];
    this.pendingCheckAction = '';
    this.persistSession();
    if (msg.is_user) {
      this.session.turnMode = msg.turn_mode || this.session.turnMode;
      this.session.whisperTo = msg.whisper_to || '';
      this.advanceTurnClock();
      await this.requestGmTurn(msg.text, undefined, this.session.turnMode);
    }
  }

  setConversationMethod(sceneId: string, method: string) {
    const scene = this.scenes[sceneId];
    if (scene) {
      scene.conversation_method = method;
      this.saveToStorage();
    }
  }

  get gmStreamingText(): string {
    return this.streamingText;
  }

  get autoPlaying(): boolean {
    return this.autoPlayActive;
  }

  get autoTurnsLeft(): number {
    return this.autoPlayCount;
  }

  stopGmTurn() {
    this.abortGmTurn();
    this.autoPlayActive = false;
    this.autoPlayCount = 0;
  }





  abortGmTurn() {
    if (this.turnAbort) {
      this.turnAbort.abort();
      this.turnAbort = null;
    }
    this.gmThinking = false;
    this.streamingText = '';
    this.currentActorThinking = null;
    this.streamingActorName = null;
    this.streamingActorText = '';
  }

  addFact(fact: string, gmOnly = false) {
    if (!this.session) return;
    const clean = fact.trim();
    if (!clean) return;
    const normalized = normalizeWorldFact(clean);
    if (!normalized) return;
    if (gmOnly) normalized.gmOnly = true;
    const facts = readWorldFacts(this.session);
    const idx = facts.findIndex((f) => f.key === normalized.key);
    if (idx >= 0) facts[idx] = normalized;
    else facts.push(normalized);
    this.session.worldFacts = facts.slice(-40);
    this.persistSession();
  }

  removeFact(index: number) {
    if (!this.session) return;
    const facts = readWorldFacts(this.session);
    if (index < 0 || index >= facts.length) return;
    facts.splice(index, 1);
    this.session.worldFacts = facts;
    this.persistSession();
  }

  upsertBelief(next: Omit<EpistemicBelief, 'id'> & { id?: string; manual?: boolean }) {
    if (!this.session) return;
    this.session.beliefs = upsertEpistemicBelief(this.session.beliefs, { ...next, manual: true });
    this.persistSession();
  }

  updateSummaryText(text: string) {
    if (!this.session) return;
    const existing = this.session.summary && typeof this.session.summary === 'object'
      ? this.session.summary
      : { covered_until: 0 };
    const clean = String(text || '').trim().slice(0, 8000);
    this.session.summary = {
      ...existing,
      text: clean,
      manualText: clean || undefined,
    };
    this.persistSession();
  }

  toggleBeliefPin(id: string, pinned?: boolean) {
    if (!this.session) return;
    this.session.beliefs = toggleEpistemicBeliefPin(this.session.beliefs, id, pinned);
    this.persistSession();
  }

  removeBelief(idOrSubject: string, holder?: string) {
    if (!this.session) return;
    this.session.beliefs = removeEpistemicBelief(this.session.beliefs, idOrSubject, holder);
    this.persistSession();
  }

  async exportScenePackage(sceneId: string, targetPath?: string, withSession = true): Promise<string | null> {
    const scene = this.scenes[sceneId];
    if (!scene) throw new Error(`Scene ${sceneId} not found`);
    const session = withSession && this.session?.sceneId === sceneId ? this.session : null;
    return await exportScenePackage(scene, session, targetPath);
  }


  async importScenePackage(filePathOrJson: string | File): Promise<SoulStageScene> {
    const { scene, session } = await importScenePackage(filePathOrJson);


    scene.persona = resolveStagePersonaKey((scene as any).persona);
    const collision = this.scenes[scene.id];
    let backupId: string | null = null;
    if (collision && JSON.stringify(collision) !== JSON.stringify(scene)) {
      backupId = `${scene.id}_previous_${Date.now().toString(36)}`;
      this.scenes[backupId] = { ...collision, id: backupId, title: `${collision.title} (previous)` };
      appLogger.warn('Soul Stage', `import: scene id "${scene.id}" already existed; previous copy kept as "${backupId}"`);
    }
    this.scenes[scene.id] = scene;
    this.saveToStorage();

    if (session) {
      if (backupId) {
        const existing =
          this.readSessionMirror(scene.id) ||
          (isTauri() ? await stageStorage.loadSession(scene.id).catch(() => null) : null);
        if (existing) {
          await stageStorage.saveSession({ ...existing, sceneId: backupId } as StageSessionState);
        }
      }
      const adopted = this.viewMode === 'session' && this.activeSceneId === scene.id;
      if (adopted) this.session = session;
      const storable = adopted ? session : { ...session, sceneId: scene.id };
      await stageStorage.saveSession(storable as StageSessionState);
      if (!adopted) {
        appLogger.info?.('Soul Stage', `import: session saved for "${scene.id}" and available via Continue`);
      }
      this.persistSession();
    }
    return scene;
  }

  exportSessionMarkdown(): string {
    if (!this.session || !this.activeScene) return '';
    return exportSessionToMarkdown(this.activeScene, this.session);
  }


  async saveSessionMarkdownFile(): Promise<string | null> {
    if (!this.session || !this.activeScene) {
      sow_toast(i18n.t.stage.noActiveSession, 'Soul Stage', 'warning', 3000);
      return null;
    }
    return await saveSessionMarkdown(this.activeScene, this.session);
  }

  async exportActiveScene(targetPath?: string): Promise<string | null> {
    if (!this.activeScene) return '';
    return await exportScenePackage(this.activeScene, this.session, targetPath);
  }

  setPendingChoices(choices: StageChoice[]) {
    if (this.session) {
      this.session.pendingChoices = choices.slice(0, 4);
    }
  }








  private ensureNextStepChoices(scene: SoulStageScene, session: StageSessionState, incoming: StageChoice[]): StageChoice[] {
    try {
      const list = [...(incoming || [])].slice(0, 4);
      if (list.length === 0) return incoming;
      const t = computeTension(session);
      const isCalm = t.band === 'calm' || t.resting || (t.turnsSinceCrisis != null && t.turnsSinceCrisis <= 2);
      if (!isCalm) return list;
      const hasForward = list.some((c) => ['encounter', 'discovery', 'visitor', 'twist'].includes(c.type as string));

      if (hasForward) return list;
      const hasRest = list.some((c) => (c.type as string) === 'rest');
      const hasTalk = list.some((c) => !!c.recipient || /talk|ask|tell/i.test(`${c.text} ${c.prompt || ''}`));
      const mkId = () => `choice_ensured_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const out = [...list];
      const openQuests = (session.activeQuests || []).filter((q) => q.status === 'active');
      const liveClocks = (session.activeClocks || []).filter((c) => c.is_active !== false);
      let exitName = '';
      try {
        const cur = session.zoneGraph ? currentZoneNode(session, scene) : null;
        const exits = cur ? getVisibleExits(session, scene) : [];
        exitName = exits?.[0]?.targetNode?.name || '';
      } catch {}
      const companions = Object.values(session.actors || {}).map((a) => a.displayName).filter(Boolean);
      if (!hasTalk && companions.length > 0) {
        const who = companions[0];
        const about = openQuests[0]?.title || liveClocks[0]?.name || exitName || i18n.t.stage.whatComesNext;
        out.push({
          id: mkId(),
          text: i18n.t.stage.choiceTalkTo.replace('{who}', who).replace('{about}', String(about).slice(0, 40)),
          prompt: i18n.t.stage.choiceTalkPrompt.replace('{who}', who).replace('{about}', about),
          type: 'none',
          recipient: who,
        } as StageChoice);
      }
      if (!hasForward) {
        const target = exitName || openQuests[0]?.title || liveClocks[0]?.name;
        if (target) {
          out.push({
            id: mkId(),
            text: exitName
              ? i18n.t.stage.choiceScout.replace('{target}', String(exitName).slice(0, 40))
              : i18n.t.stage.choiceFollowUp.replace('{target}', String(target).slice(0, 40)),
            prompt: exitName
              ? i18n.t.stage.choiceScoutPrompt.replace('{target}', exitName)
              : i18n.t.stage.choiceFollowUpPrompt.replace('{target}', target),
            type: 'discovery',
          } as StageChoice);
        } else {
          out.push({
            id: mkId(),
            text: i18n.t.stage.choiceListenRumors,
            prompt: i18n.t.stage.choiceListenRumorsPrompt,
            type: 'discovery',
          } as StageChoice);
        }
      }
      if (!hasRest) {
        out.push({
          id: mkId(),
          text: 'Make camp and tend wounds',
          prompt: '*Set a small camp, tend wounds, and take stock of supplies:* "Breathe. Then we move."',
          type: 'rest',
        } as StageChoice);
      }

      const seen = new Set<string>();
      const deduped: StageChoice[] = [];
      for (const c of [...list, ...out.slice(list.length)]) {
        const k = `${c.type}:${(c.text || '').toLowerCase()}`;
        if (seen.has(k)) continue;
        seen.add(k);
        deduped.push(c);
        if (deduped.length >= 4) break;
      }
      return deduped;
    } catch {
      return incoming;
    }
  }

  setTurnMode(mode: TurnMode) {
    if (this.session) {
      this.session.turnMode = mode;
      this.persistSession();
    }
  }


  useAbility(abilityId: string): boolean {
    if (!this.session) return false;
    if (!this.canMutateCampaign()) return false;
    if (this.gmThinking || this.session.pendingCheck) return false;
    const res = useAbility(this.session, abilityId);
    if (!res.success) {
      if (res.reason) {
        sow_toast(res.reason, 'Soul Stage', 'warning', 3000);
      }
      return false;
    }
    if (res.effectSummary) {
      sow_toast(res.effectSummary, 'Soul Stage', 'success', 3500);
    }
    this.advanceTurnClock();
    this.persistSession();
    void this.echoAbilityWorld(res.ability?.name || abilityId, res.effectSummary || '');
    return true;
  }


  private async echoAbilityWorld(abilityName: string, effectSummary: string): Promise<void> {
    const scene = this.activeScene;
    const session = this.session;
    if (!scene || !session) return;
    let text = '';
    try {
      const response = await sendViaActiveProvider(
        buildAbilityEchoPrompt(scene, session, abilityName, effectSummary) as any,
        { ...this.providerSnapshot(scene), temperature: 0.7, maxTokens: 150 },
        {
          sessionId: `sow_stage_${scene.id}_echo_${Date.now()}`,
          onText: () => {},
          onThought: () => {},
        },
        {

          disableTools: true,
        },
      );
      text = stripStageTags(String(response?.text || '').trim());
    } catch {}
    if (!text) {

      text = `[${abilityName}] — ${effectSummary || 'activated'}.`;
    }
    if (this.session !== session) return;
    this.pushLog({
      idPrefix: 'msg_echo',
      author: 'Game Master',
      is_user: false,
      text,
      kind: 'gm',
    });
    this.persistSession();
  }

  unlockAbility(abilityId: string): boolean {
    if (!this.session) return false;
    const success = unlockAbility(this.session, abilityId);
    if (success) {
      const ability = this.session.abilities?.find((a) => a.id === abilityId);
      sow_toast(i18n.t.stage.abilityUnlocked || `Unlocked: ${ability?.name || abilityId}`, 'Soul Stage', 'success', 3000);
      this.persistSession();
    }
    return success;
  }

  applyFactionDelta(factionIdOrName: string, delta: number, reason?: string) {
    if (!this.session) return null;
    const res = applyFactionDelta(this.session, factionIdOrName, delta, reason);
    if (res) {
      this.logLedger('faction', `${res.faction.name} ${res.delta >= 0 ? '+' : ''}${res.delta} (${res.newRep})`);
      this.persistSession();
    }
    return res;
  }

  setFactionReputation(factionIdOrName: string, reputation: number, reason?: string) {
    if (!this.session) return null;
    const res = setFactionReputation(this.session, factionIdOrName, reputation, reason);
    if (res) {
      this.persistSession();
    }
    return res;
  }

  createFaction(faction: Partial<StageFaction>): StageFaction | null {
    if (!this.session) return null;
    if (!this.session.factions) this.session.factions = [];
    const name = String(faction.name || '').trim();
    if (!name) return null;
    const rep = typeof faction.reputation === 'number' ? Math.max(-100, Math.min(100, faction.reputation)) : 0;
    const newFaction: StageFaction = {
      id: faction.id || `fac_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      reputation: rep,
      standing: faction.standing || getFactionStanding(rep),
      description: faction.description,
      leader: faction.leader,
      headquarters: faction.headquarters,
      color: faction.color,
      icon: faction.icon,
      controlledZones: faction.controlledZones,
      relations: faction.relations,
      perks: faction.perks,
      penalties: faction.penalties,
    };
    this.session.factions.push(newFaction);
    this.persistSession();
    return newFaction;
  }

  deleteFaction(factionId: string): boolean {
    if (!this.session || !this.session.factions) return false;
    const initialLen = this.session.factions.length;
    this.session.factions = this.session.factions.filter((f) => f.id !== factionId);
    if (this.session.factions.length !== initialLen) {
      this.persistSession();
      return true;
    }
    return false;
  }

  createAbility(ability: Partial<StageAbility>): StageAbility | null {
    if (!this.session) return null;
    if (!this.canMutateCampaign()) return null;
    const { ability: created, notes } = createAbilityFull(this.session, {
      name: String(ability.name || ''),
      description: ability.description,
      category: ability.category,
      cooldownTurns: ability.cooldownTurns,
      effect: ability.effect || undefined,
      effectType: ability.effectType,
      effectValue: ability.effectValue,
      effectTarget: ability.effectTarget,
      effectTrackerId: ability.effectTrackerId,
      effectStatusName: ability.effectStatusName,
      costHp: ability.cost?.hp,
      costGold: ability.cost?.gold,
    });
    if (!created) {
      if (notes.length > 0) sow_toast(notes.join('; '), 'Soul Stage', 'warning', 3000);
      return null;
    }
    if (notes.length > 0) appLogger.info('Soul Stage', `ability created with adjustments: ${notes.join('; ')}`);
    this.persistSession();
    return created;
  }

  deleteAbility(abilityId: string): boolean {
    if (!this.session || !this.session.abilities) return false;
    const initialLen = this.session.abilities.length;
    this.session.abilities = this.session.abilities.filter((a) => a.id !== abilityId);
    if (this.session.abilities.length !== initialLen) {
      this.persistSession();
      return true;
    }
    return false;
  }

  setTargetActor(name: string) {
    if (this.session) {
      this.session.targetActor = name;
      this.persistSession();
    }
  }

  setWhisperTo(name: string) {
    if (this.session) {
      this.session.whisperTo = name;
      this.persistSession();
    }
  }

  async triggerDirectorRefillIfNeeded(scene: SoulStageScene, session: StageSessionState): Promise<void> {
    if (!scene || !session) return;
    if (this.directorThinking) return;

    const turn = session.turnNumber || 0;
    if (turn - this.lastDirectorRefillTurn < 3) return;

    const activeBeats = spineBeats(session).filter((b) => b.status === 'active');
    if (activeBeats.length > 1) return;




    try {
      const tension = computeTension(session);
      if (tension.band === 'high' || tension.band === 'critical') return;
    } catch {}

    const seq = ++this.directorSeq;
    const generation = this.sessionGeneration;
    this.directorThinking = true;

    try {
      const prompt = buildDirectorPrompt(scene, session);
      const snapshot: ProviderSettingsSnapshot = {
        ...this.providerSnapshot(scene),
        temperature: 0.5,
        maxTokens: 1000,
      };

      const response = await sendViaActiveProvider(
        prompt.messages as any,
        snapshot,
        {
          sessionId: `sow_stage_${scene.id}_director`,
          onText: () => {},
          onThought: () => {},
        },
        {

          disableTools: true,
        },
      );

      if (this.directorSeq !== seq || this.sessionGeneration !== generation || this.session !== session) return;

      const raw = response?.text || '';
      const existingArcsCount = (session.storyArcs || []).length;
      const arc = parseDirectorOutput(raw, existingArcsCount);

      if (arc && arc.beats.length > 0) {
        appendDirectorArc(session, arc);
        this.lastDirectorRefillTurn = turn;
        this.persistSession();
        this.pushDiagnostics([
          {
            id: `diag_director_${Date.now()}`,
            turn,
            level: 'info',
            code: 'DIRECTOR_ARC_REFILLED' as any,
            message: `Story Director synthesized new arc: "${arc.title}" (${arc.beats.length} beats)`,
            toast: false,
          },
        ]);
      }
    } catch (err) {
      appLogger.warn('Soul Stage', `Director refill failed: ${String(err)}`);
    } finally {
      if (this.directorSeq === seq) {
        this.directorThinking = false;
      }
    }
  }

  async triggerCompanionDiaryDraftIfNeeded(
    scene: SoulStageScene,
    session: StageSessionState,
    forceCompanionId?: string,
    reason?: string,
  ): Promise<void> {
    if (!scene || !session) return;
    if (this.diaryThinking) return;

    const turn = session.turnNumber || 0;
    if (!forceCompanionId && turn - this.lastDiaryTurn < 4) return;

    const party = this.partyOf(scene).filter((m) => {
      const actor = session.actors?.[m.characterId];
      return !actor?.down && !actor?.left;
    });
    if (party.length === 0) return;

    let target = party.find((m) => m.characterId === forceCompanionId);
    if (!target) {
      const existing = session.companionDiaries || [];
      const counts: Record<string, number> = {};
      for (const d of existing) {
        counts[d.characterId] = (counts[d.characterId] || 0) + 1;
      }
      target = [...party].sort((a, b) => (counts[a.characterId] || 0) - (counts[b.characterId] || 0))[0];
    }
    if (!target) return;

    const companionName = (target as any).name || session.actors?.[target.characterId]?.displayName || target.characterId;
    const char = this.findCharacter(target.characterId);
    const cardContext = char
      ? {
          name: char.name,
          tagline: char.tagline,
          description: char.description,
          personality: char.personality,
          brief: char.tagline || (session.actors?.[target.characterId]?.brief ?? ''),
        }
      : null;

    const generation = this.sessionGeneration;
    this.diaryThinking = true;
    try {
      const prompt = buildCompanionDiaryPrompt(
        companionName,
        target.characterId,
        cardContext as any,
        session,
        scene,
        reason || 'Reflecting on recent trials and journey with the party',
      );

      const snapshot: ProviderSettingsSnapshot = {
        ...this.providerSnapshot(scene),
        temperature: 0.7,
        maxTokens: 800,
      };

      const response = await sendViaActiveProvider(
        prompt.messages as any,
        snapshot,
        {
          sessionId: `sow_stage_${scene.id}_diary_${target.characterId}`,
          onText: () => {},
          onThought: () => {},
        },
        {

          disableTools: true,
        },
      );

      if (this.sessionGeneration !== generation || this.session !== session) return;

      const raw = response?.text || '';
      const entry = parseDiaryOutput(raw, {
        turn,
        characterId: target.characterId,
        authorName: companionName,
        location: session.worldState?.location || scene.starting_location || 'Camp',
        timeOfDay: session.worldState?.timeOfDay || 'Night',
      });

      if (entry) {
        addCompanionDiaryEntry(session, entry);
        this.lastDiaryTurn = turn;
        this.persistSession();
      }
    } catch (err) {
      appLogger.warn('Soul Stage', `Companion diary draft failed: ${String(err)}`);
    } finally {
      this.diaryThinking = false;
    }
  }

  private providerSnapshot(scene: SoulStageScene): ProviderSettingsSnapshot {
    const method = scene.conversation_method;
    const activeProv = method && method !== 'Global' ? method : ((settingsStore.apiProviders as any)?.activeProvider || 'Local LLM');
    const api: any = (settingsStore.apiProviders as any);
    const llm: any = (settingsStore.localLlm as any);
    const serverStatus: any = modelsStore.serverStatus;
    configureNativeTokenizer(llm?.serverEndpoint, activeProv === 'Local LLM');
    return {
      activeProvider: activeProv,
      apiKeys: api?.apiKeys || {},
      baseUrls: api?.baseUrls || {},
      models: api?.models || {},
      useEndpointSamplers: llm?.useEndpointSamplers === true,
      localEndpoint: resolveLocalEndpoint(llm?.serverEndpoint),
      slotIsolation: llm?.isolateBackgroundSlots === true,
      slotIsolationActive: serverStatus?.status === 'running' && serverStatus?.slotIsolationActive === true,
      managedLocalPort: serverStatus?.status === 'running' ? serverStatus.port : undefined,
      temperature: llm?.temperature ?? STAGE_LLM_TEMPERATURE,
      topP: llm?.topP ?? STAGE_LLM_TOP_P,
      maxTokens: llm?.maxTokens ?? STAGE_LLM_MAX_TOKENS,
      frequencyPenalty: llm?.frequencyPenalty ?? 0,
      presencePenalty: llm?.presencePenalty ?? 0,
      stopStrings: llm?.stopStrings || '',
      reasoningEffort: llm?.reasoningEffort || 'none',
      enableReasoningMode: llm?.enableReasoningMode ?? false,

      contextSize: this.contextResolution.tokens,
    };
  }

  private stagePromptTokens(messages: { role: string; content: unknown }[]): number {
    let total = 0;
    for (const m of messages || []) {
      total += countTokensHeuristic(typeof m.content === 'string' ? m.content : '');
    }
    return total;
  }







  private stageOverflowRecovery(
    rebuild: (budget: { maxContext: number; reserve: number; counter?: (s: string) => number }) => any,
  ): { maxAttempts: number; rebuild: (level: number) => any } {
    const base = this.stageBudget;
    return {
      maxAttempts: 3,
      rebuild: (level: number) => {
        const factor = [1, 0.75, 0.5, 0.3][Math.min(Math.max(level, 1), 3)];
        const maxContext = base.maxContext > 0 ? Math.max(512, Math.floor(base.maxContext * factor)) : 0;
        try {
          return rebuild({ maxContext, reserve: base.reserve, counter: base.counter });
        } catch (err) {
          appLogger.warn('Soul Stage', `overflow recovery failed: ${String(err)}`);
          return null;
        }
      },
    };
  }








  contextResolution = $derived.by(() => {
    const llm: any = (settingsStore.localLlm as any);
    const bd: any = llm?.breakdown || llm;
    return resolveContextSize({
      configured: llm?.contextSize,
      modelMaxContext: bd?.max_context,
      fallback: CHAT_CONTEXT_FALLBACK_TOKENS,
    });
  });






  observedNarrationTokens = $derived.by(() => {
    const log = this.session?.chatLog || [];
    const out: number[] = [];
    for (let i = log.length - 1; i >= 0; i--) {
      const m = log[i];
      if (!m || m.author !== 'Game Master') continue;
      const text = String(m.text || '').trim();
      if (!text) continue;
      out.push(countTokensHeuristic(text));
      if (out.length >= 24) break;
    }
    return out;
  });


  contextPreview = $derived.by(() => {
    if (!this.activeScene || !this.session) return null;
    try {
      return assembleStagePrompt(this.activeScene, this.session, '', 'say', this.stageBudget);
    } catch {
      return null;
    }
  });

  previewSystemTokens = $derived(tokenStore.count(this.contextPreview?.system));
  previewUserTokens = $derived(tokenStore.count(this.contextPreview?.user));

  stageBudget = $derived.by(() => {
    const llm: any = (settingsStore.localLlm as any);
    const maxTokens = Number(llm?.maxTokens);
    const outputTokens =
      Number.isFinite(maxTokens) && maxTokens > 0 ? Math.floor(maxTokens) : STAGE_LLM_MAX_TOKENS;
    const budget = stagePromptBudget(this.contextResolution.tokens, outputTokens);
    return {
      ...budget,
      reserve: computeResponseReserve(
        this.contextResolution.tokens,
        outputTokens,
        this.observedNarrationTokens,
      ),
    };
  });
}

export const stageStore = new StageStore();
