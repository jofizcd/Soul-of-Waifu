import { invoke } from '@tauri-apps/api/core';
import { appLogger } from '../utils/logger';
import { clipTextSafe } from '../utils/bytes';
import { CHAT_CONTEXT_FALLBACK_TOKENS, CHAT_DEFAULT_MAX_TOKENS, CHAT_MEMORY_TRUNC_CHARS, CHAT_USER_TRUNC_CHARS, CHAT_TOPIC_PREVIEW_CHARS, CHAT_TOPIC_TRUNC_CHARS, CHAT_RAG_QUERY_CHARS } from '../chat-constants';
import type { CharacterItem } from './characters.svelte';
import { charactersStore, compareShardMessages, isUsableShardName } from './characters.svelte';
import { chatStore } from './chat.svelte';
import { settingsStore } from './settings.svelte';
import { ttsStore } from './tts.svelte';
import { stripReasoningForPrompt } from '../utils/reasoning-tags';
import { i18n } from '../i18n/translations.svelte';
import { platformUnsupportedMessage, isPlatformUnsupported } from '../utils/platform-errors';
import { ruCompanion, enCompanion } from '../i18n/companion';
export function reactiveLine(key: string): string {
  try {
    const t = i18n.pick(ruCompanion, enCompanion);
    const lines = t.overlay?.reactiveLines as unknown as Record<string, string | string[]> | undefined;
    if (!lines) return '';
    const bare = key.replace(/^reactive\./, '');
    const hit = lines[bare] ?? lines[key];
    return typeof hit === 'string' ? hit : '';
  } catch {
    return '';
  }
}
export function overlayStatus(
  key: 'statusTakingScreenshot' | 'statusLookingAtScreen' | 'statusReadingClipboard' | 'statusClipboardEmpty',
): string {
  try {
    const t = i18n.pick(ruCompanion, enCompanion);
    return t.overlay?.[key] ?? '';
  } catch {
    return '';
  }
}
export { detectOrderedToolDirective } from '../i18n/companion-directives';
import { detectOrderedToolDirective } from '../i18n/companion-directives';
import type { ProviderSettingsSnapshot } from '../api/chat-client';
import {
  chatSendWithTools,
  resolveChatProvider as resolveChatProviderFromNames,
  resetVisionCapability,
  looksLikeVisionRejection,
  markVisionRejected,
  stripImagesFromMessages,
  sendSummary,
} from '../api/chat-client';
import { buildAssembledPrompt, type ImageAttachment } from '../utils/prompt-engine';
import { computeResponseReserve, resolveContextSize } from '../core/context';
import { providerStyleFor } from '../chat-attachments';
import { evaluateVariableTurn } from '../agents/variable-agent';
import { stripStateUpdateTags, extractThinkingBlock, stripPartialStateTag, extractEmotionTag } from '../utils/chat-parsers';


function companionPromptTokens(assembled: { breakdown?: any } | null | undefined): number {
  const bd = assembled?.breakdown;
  if (!bd) return 0;
  const reserve = bd.reserve || 0;
  return Math.max(0, bd.content_fitted ?? (bd.total_fitted - reserve));
}

export const CANONICAL_TO_MOOD: Record<string, CompanionMood> = {  joy: 'playful',
  amusement: 'amused',
  love: 'warm',
  caring: 'warm',
  curiosity: 'curious',
  surprise: 'curious',
  confusion: 'concerned',
  anger: 'concerned',
  annoyance: 'concerned',
  sadness: 'melancholy',
  grief: 'melancholy',
  relief: 'relaxed',
  excitement: 'excited',
  neutral: 'neutral',
  fear: 'concerned',
  nervousness: 'concerned',
  disappointment: 'melancholy',
  remorse: 'melancholy',
  optimism: 'playful',
  pride: 'excited',
  admiration: 'warm',
  approval: 'warm',
  gratitude: 'warm',
  desire: 'warm',
  disapproval: 'concerned',
  disgust: 'concerned',
  embarrassment: 'playful',
  realization: 'curious',
};
import { updateAfterResponse as soulMemoryUpdateAfterResponse } from '../soul-memory-agent';
import { memoryStore } from './memory.svelte';
import { modelsStore } from './models.svelte';
import { isTauri, checkLocalServerHealth, invokeSafe } from '../ipc';
import { isTransientNetworkError } from '../api/transport';
import { describeToolCall } from '../tools/registry';
import {
  decideCompanionAction,
  buildCompanionDayEntry,
  buildDreamPrompt,
  DREAM_MATERIAL_BUDGET,
  shortenForSpeech,
  COMPANION_MAX_TOOL_STEPS,
  COMPANION_MOODS,
  type CompanionBrainResult,
  type CompanionToolChain,
} from '../agents/companion-brain';
import type { ToolCall } from '../tools/registry';
import { resolveVisualMode, normalizeVisualMode } from '../utils/visual-mode';
import { cursorInsidePetBox, type PetBox } from '../utils/pet-click-through';
import {
  companionEventBus,
  persistEventHistory,
  flushEventHistory,
  restoreEventHistory,
  type CompanionEvent,
  type CompanionEventType,
} from './companion-events.svelte';
import { companionReminders } from './companion-reminders.svelte';
import { companionDreams } from './companion-dreams.svelte';
import { companionScenarios } from './companion-scenarios.svelte';
import { companionWake } from './companion-wake.svelte';
import { companionFocus } from './companion-focus.svelte';
import {
  companionScratchpad,
  type ThoughtEntry,
} from './companion-scratchpad.svelte';
import {
  visionEpisodeStore,
  type VisionEpisode,
} from './companion-vision-episodes.svelte';
import { planReactiveEffects, type ReactiveSnapshot } from '../agents/companion-reactive';
import { hasAssignedTts } from '../utils/tts-model-registry';
import {
  AudioRingBuffer,
  DEFAULT_CAPACITY_SAMPLES,
  attachCapture,
  encodeFloat32Base64,
  type CaptureTap,
} from '../utils/audio-capture';
import { normalizeSttEngine, isLocalSttEngine } from '../utils/system-ext-settings-io';


export type CompanionOpenResult =
  | 'ok'
  | 'no_character'
  | 'no_tts'
  | 'not_3d_mode'
  | 'missing_asset'
  | 'open_failed';











export type CompanionLifecycleState =
  | 'UNLOADED'
  | 'INITIALIZING'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'TEARDOWN';


export const COMPANION_CHAR_STASH_KEY = 'sow_companion_char_v3';


const PET_PREFS_KEY = 'sow_companion_prefs_v1';
const PET_GEOM_KEY = 'sow_companion_geom_v1';

const PET_VOICE_FLAG_KEY = 'sow_companion_voice_v1';


export const PET_DEFAULT_SIZE = { w: 440, h: 660 } as const;

export const PET_MIN_SIZE = { w: 280, h: 420 } as const;
export const PET_MAX_SIZE = { w: 720, h: 1080 } as const;

export interface PetSize {
  w: number;
  h: number;
}

export interface PetPosition {
  x: number;
  y: number;
}

export interface PetPrefs {
  alwaysOnTop: boolean;
  clickThrough: boolean;
  width: number;
  height: number;

  speakGapMin: number;

  sleepAfterMin: number;

  eyeTracking: boolean;








  telemetryEnabled: boolean;
  passiveVisionEnabled: boolean;
  visionOnboarded: boolean;

  visionIntervalSec: number;
  visionThreshold: number;

  proactivityPreset: 'quiet' | 'normal' | 'talkative';

  opacity: number;
}

export type ProactivityPreset = 'quiet' | 'normal' | 'talkative';
export const PROACTIVITY_PRESETS: Record<ProactivityPreset, { speakGapMin: number }> = {
  quiet: { speakGapMin: 15 },
  normal: { speakGapMin: 5 },
  talkative: { speakGapMin: 3 },
};






export interface CompanionDecisionTrace {
  ts: number;
  trigger: string;
  gate: string;
  relevance: number;
  driveMatched: boolean;
  action: string;
  spoke: boolean;
}

export const PET_SPEAK_GAP_OPTIONS = [3, 5, 10, 15, 30, 60] as const;
export const PET_SLEEP_AFTER_OPTIONS = [10, 15, 20, 30, 60] as const;
export const PET_DEFAULT_SPEAK_GAP_MIN = 5;
export const PET_DEFAULT_SLEEP_AFTER_MIN = 15;

export const PET_DROWSY_AFTER_MIN = 10;


export type CompanionLookResult = 'ok' | 'unavailable' | 'failed' | 'no-model';


export type CompanionQuickActionResult = 'ok' | 'unavailable' | 'failed' | 'empty';

export const DEFAULT_PET_PREFS: PetPrefs = {
  alwaysOnTop: true,
  clickThrough: false,
  width: PET_DEFAULT_SIZE.w,
  height: PET_DEFAULT_SIZE.h,
  speakGapMin: PET_DEFAULT_SPEAK_GAP_MIN,
  sleepAfterMin: PET_DEFAULT_SLEEP_AFTER_MIN,
  eyeTracking: true,
  telemetryEnabled: true,
  passiveVisionEnabled: false,
  visionOnboarded: false,
  visionIntervalSec: 120,
  visionThreshold: 8,
  proactivityPreset: 'normal',
  opacity: 1,
};

export const VISION_INTERVAL_OPTIONS = [60, 120, 180, 300] as const;
export const VISION_THRESHOLD_OPTIONS = [4, 8, 12, 16] as const;







export function mapScreenshotToScreen(
  shotX: number,
  shotY: number,
  shot: { width?: number; height?: number; scale?: number; monitor_x?: number; monitor_y?: number },
  dpiScale = 1,
): { x: number; y: number } {
  const scale = typeof shot.scale === 'number' && Number.isFinite(shot.scale) && shot.scale > 0 ? shot.scale : 1;
  const ox = typeof shot.monitor_x === 'number' ? shot.monitor_x : 0;
  const oy = typeof shot.monitor_y === 'number' ? shot.monitor_y : 0;
  return {
    x: Math.round((ox + shotX * scale) * dpiScale),
    y: Math.round((oy + shotY * scale) * dpiScale),
  };
}


const MAX_TOOL_RESULT_CHARS = 2000;


const SECRET_SHAPED_RE = /(?<![A-Za-z0-9_\-+=])[A-Za-z0-9_\-+=]{24,}(?![A-Za-z0-9_\-+=])/g;

export function redactSecretShapedTokens(text: string): string {
  return text.replace(SECRET_SHAPED_RE, (token) => {
    const hasLetter = /[A-Za-z]/.test(token);
    const hasDigit = /\d/.test(token);
    if (!hasLetter || !hasDigit) return token;
    return `[REDACTED_TOKEN:${token.length}]`;
  });
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function oneOf<T extends number>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}


function screenshotFromToolResult(result: unknown): { dataUrl: string; width?: number; height?: number; scale?: number; monitor_x?: number; monitor_y?: number; original_width?: number; original_height?: number } | null {
  if (!result || typeof result !== 'object') return null;
  const inner = (result as { result?: unknown }).result;
  const src = (inner && typeof inner === 'object' ? inner : result) as {
    data_url?: unknown;
    width?: unknown;
    height?: unknown;
    scale?: unknown;
    monitor_x?: unknown;
    monitor_y?: unknown;
    original_width?: unknown;
    original_height?: unknown;
  };
  const url = src.data_url;
  if (typeof url !== 'string' || !url.startsWith('data:image/')) return null;
  const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  return {
    dataUrl: url,
    width: num(src.width),
    height: num(src.height),
    scale: num(src.scale),
    monitor_x: num(src.monitor_x),
    monitor_y: num(src.monitor_y),
    original_width: num(src.original_width),
    original_height: num(src.original_height),
  };
}


export function normalizePetSize(width: unknown, height: unknown): PetSize {
  return {
    w: Math.min(PET_MAX_SIZE.w, Math.max(PET_MIN_SIZE.w, finiteOr(width, PET_DEFAULT_SIZE.w))),
    h: Math.min(PET_MAX_SIZE.h, Math.max(PET_MIN_SIZE.h, finiteOr(height, PET_DEFAULT_SIZE.h))),
  };
}


export function normalizePetPosition(x: unknown, y: unknown): PetPosition | null {
  if (typeof x !== 'number' || typeof y !== 'number') return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}







export interface EphemeralAffect {
  valence: number;
  arousal: number;
  updatedAt: number;
}

export const AFFECT_DECAY_PER_MIN = 0.12;
export const AFFECT_MAX = 1;
export const LONELY_AFTER_MS = 10 * 60_000;
export const MOOD_HYSTERESIS_MS = 45_000;

export type CompanionMood =
  | 'neutral'
  | 'curious'
  | 'warm'
  | 'amused'
  | 'concerned'
  | 'playful'
  | 'relaxed'
  | 'sleepy'
  | 'melancholy'
  | 'excited';

export type CompanionAction = 'speak' | 'idle' | 'micro_react' | 'inner_thought' | 'use_tool';

export interface CompanionDecisionPayload {
  thought: string;
  action: CompanionAction;
  tool_name?: string | null;
  tool_args?: Record<string, any>;
  emotion?: CompanionMood;
  inner_thought_text?: string;
  spoken_response?: string;
}

export interface SystemMetrics {
  cpu_usage_percent: number;
  ram_used_mb: number;
  ram_total_mb: number;
  os_platform: string;
  timestamp: string;
}

export interface ToolApprovalRequest {
  id: string;
  toolName: string;
  toolArgs: Record<string, any>;
  summary: string;
  timeoutSeconds: number;




  resolve: (approved: boolean, silent?: boolean) => void;
}


import { companionStorage } from './companion-storage.svelte';
import { PRIVACY_KEYWORDS } from '../i18n/lexicon';
import { companionRuntimeRu, companionRuntimeEn, companionPrompts } from '../i18n/companion-runtime';
export { companionStorage };
export { PRIVACY_KEYWORDS };


export function describeForegroundApp(title: string): string {
  const t = String(title || '').trim();
  if (!t) return 'unknown app';
  const l = t.toLowerCase();
  const table: Array<[RegExp, string]> = [
    [/\b(visual studio code|code - |code\.exe)\b/, 'a code editor'],
    [/\b(chrome|firefox|edge|opera|brave)\b/, 'a web browser'],
    [/\b(explorer)\b/, 'the file manager'],
    [/\b(word|excel|powerpoint|outlook)\b/, 'an office app'],
    [/\b(photos|photoshop|gimp|paint)\b/, 'an image editor'],
    [/\b(spotify|music|foobar)\b/, 'a music player'],
    [/\b(steam|game)\b/, 'a game'],
    [/\b(terminal|powershell|cmd|windows terminal|kitty|alacritty|gnome-terminal|konsole|finder|dolphin|nautilus|bash|zsh)\b/, 'a terminal'],
    [/\b(soul of waifu)\b/, 'this app'],
    [/\b(blender|unity|unreal)\b/, 'a 3D tool'],
  ];
  for (const [re, label] of table) {
    if (re.test(l)) return `user switched to ${label}`;
  }
  return 'user switched to another app';
}

export class CompanionStore {
  scenarioProposal = <any>(null);
  acceptScenarioProposal() { this.scenarioProposal = null; }
  dismissScenarioProposal() { this.scenarioProposal = null; }


  energy = $state<number>(0.85);

  isSleeping = $state<boolean>(false);

  isDrowsy = $state<boolean>(false);






  private sleepSessionId = 0;
  private sleepStartedAt = 0;

  private dreaming = false;

  private dreamPending = false;
  mood = $state<CompanionMood>('neutral');
  lastSpokeTimestamp = $state<number>(0);
  lastUserInteraction = $state<number>(Date.now());
  activeCharacter = $state<CharacterItem | null>(null);

  clickThrough = $state<boolean>(false);

  private clickThroughLiftedForHover = false;


  private lastEventType: CompanionEventType = 'heartbeat';

  private seenFirstOsEvent = false;

  thoughts = $state<ThoughtEntry[]>([]);


  private syncThoughts(): void {
    this.thoughts = companionScratchpad.list();
  }


  rememberThought(text: string, origin: ThoughtEntry['origin'] = 'inner_thought'): ThoughtEntry | null {
    const screened = this.filterPrivacy(String(text || '')).sanitizedText || String(text || '');
    const entry = companionScratchpad.add(screened, origin);
    this.syncThoughts();
    return entry;
  }


  pinThought(id: string, pinned = true): void {
    companionScratchpad.pin(id, pinned);
    this.syncThoughts();
  }

  removeThought(id: string): void {
    companionScratchpad.remove(id);
    this.syncThoughts();
  }

  clearThoughts(): void {
    companionScratchpad.clearUnpinned();
    this.syncThoughts();
  }


  get droppedEvents(): number {
    return companionEventBus.droppedCount;
  }


  eventHistory(): CompanionEvent[] {
    return companionEventBus.history_().map((e) => ({ ...e }));
  }
  alwaysOnTop = $state<boolean>(true);
  speechBubbleText = $state<string>('');

  voiceLine = $state<string>('');

  voiceSeq = $state<number>(0);







  private speechQueue: Array<{ text: string; emotion?: CompanionMood | string; energyCost: number; noDedup?: boolean }> = [];
  private speechPumpTimer: ReturnType<typeof setTimeout> | null = null;
  private speechBubbleTimer: ReturnType<typeof setTimeout> | null = null;

  private speechActiveLine = false;
  private lastSpokenText = '';
  private lastSpokenAt = 0;
  private static readonly SPEECH_DEDUP_MS = 30_000;
  currentEmotion = $state<string>('neutral');
  thoughtBubbleText = $state<string>('');
  approvalRequest = $state<ToolApprovalRequest | null>(null);


  affectValence = $state<number>(0);
  affectArousal = $state<number>(0);
  private affectUpdatedAt = 0;
  private lastMoodChangeAt = 0;
  private pendingMood: CompanionMood | null = null;
  private pendingMoodVotes = 0;

  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private approvalTimer: ReturnType<typeof setTimeout> | null = null;


  private mindTimer: ReturnType<typeof setInterval> | null = null;
  private static readonly MIND_TICK_MS = 7 * 60_000;
  private static readonly MIND_IDLE_MIN = 5;


  private lastPetLineAt = 0;
  private static readonly PET_LINE_COOLDOWN_MS = 8_000;






  private static readonly MIN_SLEEP_FOR_DREAM_RETELL_MS = 5 * 60_000;

  private static readonly DREAM_SHORT_SLEEP_MIN = 60;


  private visionTimer: ReturnType<typeof setInterval> | null = null;
  private reminderScheduler: ReturnType<typeof setInterval> | null = null;


  lifecycleState = $state<CompanionLifecycleState>('UNLOADED');

  sessionGeneration = $state<number>(0);

  private rootAbort: AbortController | null = null;

  private afk = false;

  private static readonly IDLE_AWAY_MIN = 5;


  userName = $state<string>('Friend');

  get playerName(): string {
    try {
      const name = (chatStore as any)?.activePersona?.name;
      if (typeof name === 'string' && name.trim()) return name.trim();
    } catch {}
    return this.userName?.trim() || 'User';
  }

  eventLog = $state<string[]>([]);
  thinking = $state<boolean>(false);
  brainCalls = $state<number>(0);
  brainFallbacks = $state<number>(0);
  brainLastError = $state<string>('');

  decisionTrace = $state<CompanionDecisionTrace | null>(null);





  declinedCount = $state<number>(0);
  interruptCount = $state<number>(0);
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  private static readonly PERSIST_KEY = 'sow_companion_state_v1';


  persist(): void {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => this.persistNow(), 1_000);
  }


  persistNow(): void {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = null;



    if (!this.isPetContext()) return;
    try {
      companionStorage.set(
        CompanionStore.PERSIST_KEY,
        JSON.stringify({
          energy: this.energy,
          mood: this.mood,
          userName: this.userName,
          lastUserInteraction: this.lastUserInteraction,
          lastSpokeTimestamp: this.lastSpokeTimestamp,
          eventLog: this.eventLog.slice(-12),
          declinedCount: this.declinedCount,
          interruptCount: this.interruptCount,
          savedAt: Date.now(),
        }),
      );
    } catch (e) {
      console.warn('[Companion] state persist failed:', e);
    }
  }


  loadPersistedState(): boolean {
    restoreEventHistory();
    this.syncThoughts();
    try {
      const raw = companionStorage.get(CompanionStore.PERSIST_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return false;
      const clamp = (v: unknown, fb: number) =>
        typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fb;


      this.energy = clamp(data.energy, this.energy);
      if (typeof data.mood === 'string' && data.mood) this.mood = data.mood as CompanionMood;
      if (typeof data.userName === 'string' && data.userName.trim()) {
        this.userName = data.userName.slice(0, 40);
      }
      if (typeof data.lastUserInteraction === 'number' && Number.isFinite(data.lastUserInteraction)) {
        this.lastUserInteraction = data.lastUserInteraction;
      }
      if (typeof data.lastSpokeTimestamp === 'number' && Number.isFinite(data.lastSpokeTimestamp)) {
        this.lastSpokeTimestamp = data.lastSpokeTimestamp;
      }
      if (Array.isArray(data.eventLog)) {
        this.eventLog = data.eventLog
          .filter((e: unknown): e is string => typeof e === 'string')
          .slice(-24)
          .map((e: string) => e.slice(0, 120));
      }
      if (typeof data.declinedCount === 'number' && Number.isFinite(data.declinedCount)) {
        this.declinedCount = Math.max(0, Math.min(8, Math.trunc(data.declinedCount)));
      }
      if (typeof data.interruptCount === 'number' && Number.isFinite(data.interruptCount)) {
        this.interruptCount = Math.max(0, Math.min(8, Math.trunc(data.interruptCount)));
      }
      this.isSleeping = this.energy <= 0.05;
      this.recalculateMood();
      return true;
    } catch (e) {
      console.warn('[Companion] state restore failed:', e);
      return false;
    }
  }

  resetState(): void {
    this.energy = 0.85;
    this.affectValence = 0;
    this.affectArousal = 0;
    this.eventLog = [];
    this.lastSpokeTimestamp = 0;
    this.lastUserInteraction = Date.now();
    this.brainCalls = 0;
    this.brainFallbacks = 0;
    this.brainLastError = '';
    this.declinedCount = 0;
    this.interruptCount = 0;
    this.decisionTrace = null;
    this.isSleeping = false;
    this.recalculateMood();
    this.persist();
  }





  get isLonely(): boolean {
    try {
      return Date.now() - this.lastUserInteraction > LONELY_AFTER_MS;
    } catch {
      return false;
    }
  }


  nudgeAffect(dValence: number, dArousal: number): void {
    const cl = (v: number) => Math.max(-AFFECT_MAX, Math.min(AFFECT_MAX, v));
    this.affectValence = cl(this.affectValence + dValence);
    this.affectArousal = cl(this.affectArousal + dArousal);
    this.affectUpdatedAt = Date.now();
  }


  decayAffect(elapsedMin: number): void {
    if (elapsedMin <= 0) return;
    const k = Math.max(0, 1 - AFFECT_DECAY_PER_MIN * elapsedMin);
    this.affectValence *= k;
    this.affectArousal *= k;
    if (Math.abs(this.affectValence) < 0.01) this.affectValence = 0;
    if (Math.abs(this.affectArousal) < 0.01) this.affectArousal = 0;
  }


  private setMoodHysteresis(next: CompanionMood): void {
    if (this.isSleeping) {
      this.mood = 'sleepy';
      this.pendingMood = null;
      this.pendingMoodVotes = 0;
      return;
    }

    if (next === 'sleepy' || this.mood === 'sleepy') {
      this.mood = next;
      this.lastMoodChangeAt = Date.now();
      this.pendingMood = null;
      this.pendingMoodVotes = 0;
      return;
    }
    if (next === this.mood) {
      this.pendingMood = null;
      this.pendingMoodVotes = 0;
      return;
    }
    const now = Date.now();
    if (now - this.lastMoodChangeAt < MOOD_HYSTERESIS_MS) {
      if (this.pendingMood === next) {
        this.pendingMoodVotes += 1;
        if (this.pendingMoodVotes >= 2) {
          this.mood = next;
          this.lastMoodChangeAt = now;
          this.pendingMood = null;
          this.pendingMoodVotes = 0;
        }
      } else {
        this.pendingMood = next;
        this.pendingMoodVotes = 1;
      }
      return;
    }
    this.mood = next;
    this.lastMoodChangeAt = now;
    this.pendingMood = null;
    this.pendingMoodVotes = 0;
  }


  private memoryBaseMood(): CompanionMood | null {
    try {
      const st: any = (memoryStore as any)?.charState;
      const mood = st?.mood as { warmth?: number; energy?: number } | undefined;
      if (!mood || typeof mood.warmth !== 'number') return null;
      if (!memoryStore.memoryMd?.trim() && !memoryStore.charName) return null;
      const wRaw = typeof mood.warmth === 'number' ? mood.warmth : 5;
      const eRaw = typeof mood.energy === 'number' ? mood.energy : 5;
      const w = Math.max(0, Math.min(10, wRaw)) / 10;
      const e = Math.max(0, Math.min(10, eRaw)) / 10;
      const emo = String(st?.internal_state?.primary_emotion || '').toLowerCase();
      if (/sad|grief|lonel|melanch/.test(emo) && w < 0.45) return 'melancholy';
      if (/fear|anx|nerv|anger|tens/.test(emo)) return 'concerned';
      if (/joy|excit|elat/.test(emo) && e > 0.55) return 'excited';
      if (/curio|interest/.test(emo)) return 'curious';
      if (/calm|relax|content|peace/.test(emo)) return 'relaxed';
      if (/play|amuse|fun/.test(emo)) return 'playful';
      if (w >= 0.6 && e >= 0.35) return 'warm';
      if (e >= 0.65) return 'excited';
      if (w <= 0.3 && this.isLonely) return 'melancholy';
      if (w >= 0.5) return 'warm';
      if (e <= 0.3) return 'relaxed';
      return 'neutral';
    } catch {
      return null;
    }
  }
  constructor() {
    this.recalculateMood();



    if (this.isPetContext()) {
      this.initSession();
    } else {




      try { this.loadPersistedState(); } catch {}
    }
  }

  private ensureRootAbort(): AbortSignal {
    if (!this.rootAbort || this.rootAbort.signal.aborted) {
      this.rootAbort = new AbortController();
    }
    return this.rootAbort.signal;
  }


  initSession(): void {
    if (this.lifecycleState === 'ACTIVE' || this.lifecycleState === 'INITIALIZING') return;

    this.lifecycleState = 'INITIALIZING';
    this.sessionGeneration += 1;
    this.ensureRootAbort();
    this.ensureFocusWiring();

    try { companionFocus.resumeIfPending(); } catch {}
    this.startHeartbeat();
    this.startOsWatch();
    this.startMindTick();
    this.startVisionTick();
    this.startReminderScheduler();


    try {
      if (this.isPetContext()) this.tellDreamIfDue();
    } catch {}
    if (this.lifecycleState === 'INITIALIZING') this.lifecycleState = 'ACTIVE';
  }


  suspendSession(reason = 'hidden'): void {
    if (this.lifecycleState !== 'ACTIVE') return;
    this.lifecycleState = 'SUSPENDED';
    this.stopHeartbeat();
    this.stopOsWatch();
    this.stopMindTick();
    this.stopVisionTick();

    this.voiceTurn += 1;

    try { this.stopVoice(); } catch {}
    try { this.clearSpeechQueue(); } catch {}

    try { companionFocus.pauseTimer(); } catch {}
    this.turnAbortController?.abort();
    this.pushEvent(`suspended (${reason})`);
  }


  resumeSession(): void {
    if (this.lifecycleState !== 'SUSPENDED') {

      if (this.lifecycleState === 'ACTIVE') return;
      this.initSession();
      return;
    }
    this.lifecycleState = 'ACTIVE';
    this.ensureRootAbort();
    try { companionFocus.resumeIfPending(); } catch {}
    this.startHeartbeat();
    this.startOsWatch();
    this.startMindTick();
    this.startVisionTick();
    this.lastUserInteraction = Date.now();
    this.pushEvent('resumed');
  }





  async handleCharacterDeleted(name: string): Promise<void> {
    if (!name || this.activeCharacter?.name !== name) return;
    this.teardownSession('character deleted');
    this.activeCharacter = null;
    try {
      localStorage.removeItem(COMPANION_CHAR_STASH_KEY);
    } catch {}
    try {
      await invoke('close_companion_window');
    } catch {}
    appLogger.info('companion', `Companion closed: character "${name}" was deleted.`);
  }

  teardownSession(reason = 'overlay closed'): void {
    if (this.lifecycleState === 'TEARDOWN' || this.lifecycleState === 'UNLOADED') {

      this.stopHeartbeat();
      this.stopOsWatch();
      this.stopMindTick();
      this.stopVisionTick();
      this.stopReminderScheduler();
      this.stopVoice();
      return;
    }
    this.lifecycleState = 'TEARDOWN';
    this.sessionGeneration += 1;

    this.voiceTurn += 1;
    this.turnSeq += 1;
    try {
      this.rootAbort?.abort();
    } catch {}
    this.rootAbort = null;
    try {
      this.turnAbortController?.abort();
    } catch {}
    this.turnAbortController = null;
    this.stopHeartbeat();
    this.stopOsWatch();
    this.stopMindTick();
    this.stopVisionTick();
    this.stopReminderScheduler();
    this.stopVoice();

    try { companionFocus.pauseTimer(); } catch {}
    try {
      void ttsStore.stop();
    } catch {}
    if (this.approvalTimer) clearTimeout(this.approvalTimer);
    this.approvalTimer = null;
    if (this.approvalRequest) {
      try {

        this.approvalRequest.resolve(false, true);
      } catch {}
      this.approvalRequest = null;
    }
    this.endToolChain();
    this.thinking = false;
    this.clearSpeechQueue();
    this.speechBubbleText = '';
    this.thoughtBubbleText = '';


    try { companionScratchpad.saveNow(); } catch {}
    try { companionReminders.saveNow(); } catch {}
    try { companionScenarios.saveNow(); } catch {}
    try { visionEpisodeStore.saveNow(); } catch {}
    try { flushEventHistory(); } catch {}
    try {
      this.persistNow();
    } catch {}
    this.pushEvent(`teardown (${reason})`);
    this.lifecycleState = 'UNLOADED';
  }


  async openOverlay(
    charName?: string,
    known?: CharacterItem | null,
  ): Promise<CompanionOpenResult> {
    const targetName = charName || known?.name || this.activeCharacter?.name;
    if (!targetName) return 'no_character';
    const character =
      known ??
      (charName
        ? (charactersStore.characters.find((c) => c.name === charName) as CharacterItem | undefined)
        : this.activeCharacter);
    if (character) {
      if (!hasAssignedTts(character as any)) {
        return 'no_tts';
      }
      const mode = normalizeVisualMode((character as any)?.current_sow_system_mode);
      if (mode !== 'SoW Live' && mode !== 'VRM') {
        return 'not_3d_mode';
      }
      const visual = resolveVisualMode(character as any);
      if (visual.kind !== 'sowlive' && visual.kind !== 'vrm') {
        return 'missing_asset';
      }
    }
    if (character) this.activeCharacter = character;
    try {
      if (typeof localStorage !== 'undefined' && character) {
        localStorage.setItem(COMPANION_CHAR_STASH_KEY, JSON.stringify(character));
      }
    } catch (err) {
      console.warn('[CompanionStore] char stash failed:', err);
    }
    try {
      await invoke('open_companion_window', {
        charName: targetName,
        character: character ? JSON.parse(JSON.stringify(character)) : null,
      });
    } catch (err) {
      console.warn('open_companion_window failed:', err);
      appLogger.warn('companion', `overlay failed to open: ${err}`);
      return 'open_failed';
    }
    return 'ok';
  }


  async closeOverlay() {

    this.teardownSession('closeOverlay');
    try {
      await invoke('close_companion_window');
    } catch (err) {
      console.warn('close_companion_window fallback:', err);
    }
  }

  async setClickThrough(on: boolean): Promise<void> {
    this.clickThrough = on;
    this.savePetPrefs({ clickThrough: on });
    this.clickThroughLiftedForHover = false;
    await this.applyClickThroughFlag(on);
  }


  async applyClickThroughFlag(ignore: boolean): Promise<void> {
    try {
      await invoke('set_companion_click_through', { clickThrough: ignore });
    } catch (err) {
      if (isPlatformUnsupported(err)) {
        const msg = platformUnsupportedMessage(err);
        if (msg) appLogger.warn('platform', msg);
        return;
      }
      console.warn('set_companion_click_through fallback:', err);
    }
  }


  async syncClickThroughWithCursor(
    cursor: { x: number; y: number } | null,
    box: PetBox | null,
  ): Promise<void> {
    if (!this.clickThrough) {
      if (this.clickThroughLiftedForHover) {
        this.clickThroughLiftedForHover = false;
        await this.applyClickThroughFlag(false);
      }
      return;
    }
    if (!cursor || !box) return;
    const inside = cursorInsidePetBox(cursor.x, cursor.y, box);
    if (inside === this.clickThroughLiftedForHover) return;
    this.clickThroughLiftedForHover = inside;
    await this.applyClickThroughFlag(!inside);
  }


  async setAlwaysOnTop(onTop: boolean): Promise<void> {
    this.alwaysOnTop = onTop;
    this.savePetPrefs({ alwaysOnTop: onTop });
    try {
      await invoke('set_companion_always_on_top', { onTop });
    } catch (err) {
      console.warn('set_companion_always_on_top fallback:', err);
    }
  }


  async setPetSize(width: number, height: number): Promise<void> {
    const size = normalizePetSize(width, height);
    this.savePetPrefs({ width: size.w, height: size.h });
    try {
      await invoke('set_companion_window_size', { width: size.w, height: size.h });
    } catch (err) {
      console.warn('set_companion_window_size fallback:', err);
    }
  }



  setPetOpacity(opacity: number): void {
    const v = Math.min(1, Math.max(0.2, Math.round(opacity * 100) / 100));
    this.savePetPrefs({ opacity: v });
    this.persist();
  }


  loadPetPrefs(): PetPrefs {
    try {
      const raw = companionStorage.get(PET_PREFS_KEY);
      if (!raw) return { ...DEFAULT_PET_PREFS };
      const data = JSON.parse(raw) as Partial<PetPrefs>;
      if (!data || typeof data !== 'object') return { ...DEFAULT_PET_PREFS };
      const size = normalizePetSize(data.width, data.height);
      const oneOfNum = (v: unknown, options: readonly number[], fb: number): number =>
        options.includes(v as number) ? (v as number) : fb;
      const opacityRaw = typeof data.opacity === 'number' ? data.opacity : 1;
      const opacity = Number.isFinite(opacityRaw)
        ? Math.min(1, Math.max(0.2, Math.round(opacityRaw * 100) / 100))
        : 1;
      return {
        alwaysOnTop: data.alwaysOnTop !== false,
        clickThrough: data.clickThrough === true,
        width: size.w,
        height: size.h,
        speakGapMin: oneOf(data.speakGapMin, PET_SPEAK_GAP_OPTIONS, PET_DEFAULT_SPEAK_GAP_MIN),
        sleepAfterMin: oneOf(data.sleepAfterMin, PET_SLEEP_AFTER_OPTIONS, PET_DEFAULT_SLEEP_AFTER_MIN),
        eyeTracking: data.eyeTracking !== false,
        telemetryEnabled: data.telemetryEnabled !== false,
        passiveVisionEnabled: data.passiveVisionEnabled === true,
        visionOnboarded: data.visionOnboarded === true,
        visionIntervalSec: oneOfNum(data.visionIntervalSec, VISION_INTERVAL_OPTIONS, 120),
        visionThreshold: oneOfNum(data.visionThreshold, VISION_THRESHOLD_OPTIONS, 8),
        proactivityPreset:
          data.proactivityPreset === 'quiet' || data.proactivityPreset === 'talkative'
            ? data.proactivityPreset
            : 'normal',
        opacity,
      };
    } catch {
      return { ...DEFAULT_PET_PREFS };
    }
  }


  savePetPrefs(patch: Partial<PetPrefs>): void {
    try {
      const current = this.loadPetPrefs();
      const size = normalizePetSize(
        patch.width ?? current.width,
        patch.height ?? current.height,
      );
      const merged: PetPrefs = {
        alwaysOnTop: patch.alwaysOnTop ?? current.alwaysOnTop,
        clickThrough: patch.clickThrough ?? current.clickThrough,
        width: size.w,
        height: size.h,
        speakGapMin: oneOf(
          patch.speakGapMin ?? current.speakGapMin,
          PET_SPEAK_GAP_OPTIONS,
          PET_DEFAULT_SPEAK_GAP_MIN,
        ),
        sleepAfterMin: oneOf(
          patch.sleepAfterMin ?? current.sleepAfterMin,
          PET_SLEEP_AFTER_OPTIONS,
          PET_DEFAULT_SLEEP_AFTER_MIN,
        ),
        eyeTracking: patch.eyeTracking ?? current.eyeTracking,
        telemetryEnabled: patch.telemetryEnabled ?? current.telemetryEnabled,
        passiveVisionEnabled: patch.passiveVisionEnabled ?? current.passiveVisionEnabled,
        visionOnboarded: patch.visionOnboarded ?? current.visionOnboarded,
        visionIntervalSec: (VISION_INTERVAL_OPTIONS as readonly number[]).includes(patch.visionIntervalSec ?? current.visionIntervalSec)
          ? (patch.visionIntervalSec ?? current.visionIntervalSec)
          : current.visionIntervalSec,
        visionThreshold: (VISION_THRESHOLD_OPTIONS as readonly number[]).includes(patch.visionThreshold ?? current.visionThreshold)
          ? (patch.visionThreshold ?? current.visionThreshold)
          : current.visionThreshold,
        proactivityPreset: patch.proactivityPreset ?? current.proactivityPreset,
        opacity: typeof patch.opacity === 'number' && Number.isFinite(patch.opacity)
          ? Math.min(1, Math.max(0.2, Math.round(patch.opacity * 100) / 100))
          : current.opacity,
      };
      companionStorage.set(PET_PREFS_KEY, JSON.stringify(merged));
      if (
        patch.visionIntervalSec !== undefined ||
        patch.passiveVisionEnabled !== undefined ||
        patch.visionOnboarded !== undefined
      ) {
        try { this.restartVisionTick(); } catch {}
      }
    } catch (err) {
      console.warn('[Companion] pet prefs persist failed:', err);
    }
  }


  loadPetPosition(): PetPosition | null {
    try {
      const raw = companionStorage.get(PET_GEOM_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw) as { x?: unknown; y?: unknown };
      if (!data || typeof data !== 'object') return null;
      return normalizePetPosition(data.x, data.y);
    } catch {
      return null;
    }
  }


  savePetPosition(x: number, y: number): void {
    const pos = normalizePetPosition(x, y);
    if (!pos) return;
    try {
      companionStorage.set(PET_GEOM_KEY, JSON.stringify(pos));
    } catch {}
  }


  clearPetPosition(): void {
    companionStorage.remove(PET_GEOM_KEY);
  }


  async refreshSettings(): Promise<void> {
    try {
      await settingsStore.initFromDisk();
    } catch (err) {
      appLogger.warn('companion', `settings refresh failed: ${String((err as Error)?.message || err)}`);
    }
  }





  syncSleepState(): void {
    const was = this.isSleeping;
    if (this.energy <= 0.05) {
      this.isSleeping = true;
    }


    if (!was && this.isSleeping) {
      try {
        this.enterSleep('auto');
      } catch {}
    }
    this.recalculateMood();
  }

  onNewOsEvent(detail?: string) {
    this.nudgeAffect(0.02, 0.10);
    this.emitEvent('os.window', detail ? `os: ${detail}` : 'os event');
    this.recalculateMood();
    this.persist();
  }

  onUserSpoke() {
    this.lastUserInteraction = Date.now();
    this.noteEngaged();
    this.nudgeAffect(0.22, 0.12);
    this.emitEvent('user.spoke', 'user spoke to me');
    this.recalculateMood();
    this.persist();
  }

  onUserClick() {
    this.lastUserInteraction = Date.now();
    this.nudgeAffect(0.16, 0.14);





    const now = Date.now();
    const lines = this.petLines(this.isSleeping);
    if (!this.isSleeping) {
      const clickEmotions: CompanionMood[] = ['amused', 'excited', 'playful', 'warm', 'curious'];
      const petChoice = clickEmotions[Math.floor(Math.random() * clickEmotions.length)];
      this.setMoodHysteresis(petChoice);
    }
    if (lines.length > 0 && now - this.lastPetLineAt >= CompanionStore.PET_LINE_COOLDOWN_MS) {
      this.lastPetLineAt = now;
      this.speakLine(lines[Math.floor(Math.random() * lines.length)], 'warm');
    }
    this.emitEvent('user.clicked', 'user clicked me');
    this.persist();
  }


  private petLines(asleep: boolean): string[] {
    try {
      const dict = i18n.pick(ruCompanion, enCompanion).overlay?.reactiveLines as any;
      const v = asleep ? dict?.pettedAsleep : dict?.petted;
      return Array.isArray(v) ? v.filter((s) => typeof s === 'string' && s.trim()) : [];
    } catch {
      return [];
    }
  }

  onInterruptedByUser() {


    this.noteInterrupted();
    this.voiceTurn++;
    try {
      this.turnAbortController?.abort();
    } catch {}
    try {
      void ttsStore.stop();
    } catch {}
    if (this.speechBubbleText) this.speechBubbleText = '';
    try {
      this.clearSpeechQueue();
    } catch {}


    if (this.approvalRequest) {
      try {
        this.approvalRequest.resolve(false, true);
      } catch {}
    }
    this.nudgeAffect(-0.12, 0.06);
    this.emitEvent('user.interrupted', 'user interrupted me');
    this.recalculateMood();
    this.persist();
  }


  private osWatchTimer: ReturnType<typeof setInterval> | null = null;
  private lastForegroundTitle = '';
  private foregroundUnsupportedLogged = false;

  private osPendingTitle: string | null = null;
  private osPendingTimer: ReturnType<typeof setTimeout> | null = null;

  private fgHookUnlisten: (() => void) | null = null;
  osWatchActive = $state<boolean>(false);

  private static readonly OS_WATCH_INTERVAL_MS = 20_000;
  private static readonly OS_DEBOUNCE_MS = 4_000;

  startOsWatch(): void {
    if (this.osWatchTimer) return;

    if (!this.isPetContext()) return;
    if (this.lifecycleState === 'TEARDOWN') return;
    try {
      if (typeof document !== 'undefined' && document.hidden) return;
    } catch {}
    this.osWatchActive = true;
    this.osWatchTimer = setInterval(() => {
      void this.pollForegroundWindow();
    }, CompanionStore.OS_WATCH_INTERVAL_MS);
    void this.pollForegroundWindow();
    void this.bindForegroundHook();
  }

  stopOsWatch(): void {
    if (this.osWatchTimer) clearInterval(this.osWatchTimer);
    this.osWatchTimer = null;
    this.osWatchActive = false;
    try {
      this.fgHookUnlisten?.();
    } catch {}
    this.fgHookUnlisten = null;
    this.clearOsPending();
  }


  private async bindForegroundHook(): Promise<void> {
    if (this.fgHookUnlisten) return;
    const genAtEntry = this.sessionGeneration;
    try {
      const { listen } = await import('@tauri-apps/api/event');
      const un = await listen<{ title?: string }>('foreground_changed', (e) => {
        const title = String((e?.payload as any)?.title || '').trim();
        if (!title || !this.isTelemetryAllowed()) return;
        this.handleForegroundTitle(title);
      });


      if (genAtEntry !== this.sessionGeneration || this.lifecycleState === 'TEARDOWN' || this.lifecycleState === 'UNLOADED') {
        try { un(); } catch {}
        return;
      }
      this.fgHookUnlisten = un;
    } catch {

      this.fgHookUnlisten = null;
    }
  }


  private handleForegroundTitle(clean: string): void {
    if (!clean || clean === this.lastForegroundTitle) {
      this.clearOsPending();
      return;
    }
    if (clean === this.osPendingTitle) return;
    this.clearOsPending();
    this.osPendingTitle = clean;
    this.osPendingTimer = setTimeout(() => {
      this.osPendingTimer = null;
      const settled = this.osPendingTitle;
      this.osPendingTitle = null;
      if (!settled || settled === this.lastForegroundTitle) return;
      this.lastForegroundTitle = settled;
      this.lastUserInteraction = Date.now();
      this.onNewOsEvent(describeForegroundApp(settled));
    }, CompanionStore.OS_DEBOUNCE_MS);
  }

  private clearOsPending(): void {
    if (this.osPendingTimer) clearTimeout(this.osPendingTimer);
    this.osPendingTimer = null;
    this.osPendingTitle = null;
  }

  private async pollForegroundWindow(): Promise<void> {

    if (!this.isTelemetryAllowed()) return;
    let title = '';
    try {
      title = await invoke<string>('get_foreground_window_title');
    } catch (err) {
      if (!this.foregroundUnsupportedLogged) {
        this.foregroundUnsupportedLogged = true;
        const msg = platformUnsupportedMessage(err);
        if (msg) appLogger.warn('platform', msg);
      }
      return;
    }
    this.handleForegroundTitle(String(title || '').trim());
  }

  recalculateMood() {
    if (this.isSleeping) {
      this.mood = 'sleepy';
      return;
    }



    const base = this.memoryBaseMood() ?? 'neutral';
    const v = this.affectValence;
    const a = this.affectArousal;
    let candidate: CompanionMood;
    if (v <= -0.45 && this.isLonely) candidate = 'melancholy';
    else if (v <= -0.35) candidate = 'concerned';
    else if (v >= 0.45 && a >= 0.35) candidate = 'excited';
    else if (v >= 0.4) candidate = 'warm';
    else if (a >= 0.5) candidate = 'playful';
    else if (a <= -0.3 && v >= 0) candidate = 'relaxed';
    else candidate = base;
    this.setMoodHysteresis(candidate);
  }


  private static readonly SECRET_PATTERNS: Array<{ re: RegExp; label: string }> = [
    { re: /\b(?:bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, label: 'auth-header' },
    { re: /\bsk-[A-Za-z0-9_-]{16,}/g, label: 'api-key' },
    { re: /\b(?:ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}/g, label: 'github-token' },
    { re: /\bglpat-[A-Za-z0-9_-]{16,}/g, label: 'gitlab-token' },
    { re: /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/g, label: 'stripe-key' },
    { re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, label: 'jwt' },
    { re: /\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b/g, label: 'card-number' },
    { re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, label: 'email' },
    { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, label: 'private-key' },
  ];


  filterPrivacy(text: string): { isSensitive: boolean; matchedKeywords: string[]; sanitizedText: string } {
    const source = String(text || '');
    const matched: string[] = [];
    let sanitized = source;

    for (const { re, label } of CompanionStore.SECRET_PATTERNS) {
      re.lastIndex = 0;
      if (re.test(sanitized)) {
        matched.push(label);
        re.lastIndex = 0;
        sanitized = sanitized.replace(re, '[REDACTED_PRIVACY]');
      }
      re.lastIndex = 0;
    }

    const lower = sanitized.toLowerCase();
    for (const kw of PRIVACY_KEYWORDS) {
      if (!lower.includes(kw)) continue;
      matched.push(kw);
      const safe = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(${safe}\\s*[:=]?\\s*)([^\\s,;\\]\\)]+)`, 'gi');
      sanitized = sanitized.replace(re, `$1[REDACTED_PRIVACY]`);
    }

    if (matched.length === 0) {
      return { isSensitive: false, matchedKeywords: [], sanitizedText: source };
    }
    return {
      isSensitive: true,
      matchedKeywords: Array.from(new Set(matched)),
      sanitizedText: sanitized,
    };
  }


  voiceOn = $state<boolean>(false);
  voiceState = $state<'stopped' | 'listening' | 'processing'>('stopped');


  private voiceTurn = 0;

  private turnSeq = 0;
  private turnAbortController: AbortController | null = null;


  private toolChainSteps = 0;


  toolChainStep = $state(0);







  private toolCallSignatures: string[] = [];


  private chainCorrected = false;








  private chainPreApprovedTurnId: number | null = null;


  private pendingScreenshot: { dataUrl: string; width?: number; height?: number; scale?: number; monitor_x?: number; monitor_y?: number; original_width?: number; original_height?: number; at: number } | null = null;


  private lastVisionHash = '';
  private lastVisionAt = 0;


  private lastToolOutcome: 'ran' | 'refused' | 'declined' | 'failed' = 'ran';


  private pendingToolResult: { tool: string; text: string; at?: number } | null = null;


  private toolOutcome(): 'ran' | 'refused' | 'declined' | 'failed' {
    return this.lastToolOutcome;
  }


  private screenToolResultText(summary: string): string {
    const screened = this.filterPrivacy(summary).sanitizedText || summary;
    const redacted = redactSecretShapedTokens(screened);
    return redacted.length > MAX_TOOL_RESULT_CHARS
      ? `${redacted.slice(0, MAX_TOOL_RESULT_CHARS)}… [truncated]`
      : redacted;
  }

  private micStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private vadInterval: ReturnType<typeof setInterval> | null = null;
  private recognition: any = null;
  private speechFrames = 0;
  private recogRestarts = 0;
  private recogFatal = false;
  private pcmRing: AudioRingBuffer | null = null;
  private captureTap: CaptureTap | null = null;
  private micSampleRate = 48000;
  private segmentStartSample: number | null = null;
  private sttBusy = false;
  private pendingVoiceSegments: Float32Array[] = [];

  private micGeneration = 0;
  private noiseFloor = 0.01;
  private silentFrames = 0;
  private speechActive = false;
  private bargeFrames = 0;
  private sttErrorNotified = false;

  private static readonly VAD_SPEECH_RMS = 0.02;
  private static readonly VAD_SILENCE_RMS = 0.012;
  private static readonly VAD_SPEECH_FRAMES = 3;
  private static readonly VAD_SILENCE_FRAMES = 15;
  private static readonly VAD_PREROLL_MS = 300;
  private static readonly STT_MIN_SEGMENT_MS = 400;
  private static readonly STT_MAX_SEGMENT_MS = 20000;

  private get sttEngineChoice() {
    return normalizeSttEngine((settingsStore as any)?.system?.sttEngine);
  }

  private get sttUsesLocalModel(): boolean {
    try {
      const raw = (settingsStore as any)?.system?.sttEngine;
      return isLocalSttEngine(String(raw ?? ''));
    } catch {
      return true;
    }
  }

  get hasNoVoicePath(): boolean {
    try {
      const hasMic =
        typeof navigator !== 'undefined' &&
        !!navigator.mediaDevices?.getUserMedia;
      const hasWebSpeech =
        typeof window !== 'undefined' &&
        !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);


      if (!hasMic && !hasWebSpeech) return true;
      if (!hasMic) return true;
      return false;
    } catch {
      return false;
    }
  }

  private voiceStarting = false;

  async startVoice(): Promise<'ok' | 'busy' | 'mic-denied' | 'no-recognition' | 'no-model'> {
    if (this.voiceOn) return 'ok';
    if (this.voiceStarting) return 'ok';
    if (this.hasNoVoicePath) return 'no-recognition';
    this.voiceStarting = true;
    try {
      await this.refreshSettings();
      if (isTauri()) {
        try {
          const { sttListModels } = await import('../ipc');
          const packs = await sttListModels();
          if (!packs.some((p) => p.ready)) return 'no-model';
          const current = packs.find((p) => p.id === this.sttEngineChoice);
          if (!current?.ready) {
            const ready = packs.find((p) => p.ready);
            if (ready) settingsStore.setSttEngine(ready.id as any);
          }
        } catch (err) {
          appLogger.warn('companion', `STT model check failed: ${String((err as Error)?.message || err)}`);
        }
      }
      const micOk = await this.enablePetMic();
      if (!micOk) return 'mic-denied';
      let owned = true;
      try {
        owned = await invoke<boolean>('acquire_voice_owner', { owner: 'pet' });
      } catch (err) {


        appLogger.warn('companion', `voice owner acquire failed: ${String((err as Error)?.message || err)}`);
        owned = false;
      }
      if (!owned) {
        this.teardownPetMic();
        return 'busy';
      }
      this.voiceOn = true;
      this.voiceState = 'listening';
      companionStorage.set(PET_VOICE_FLAG_KEY, 'on');
      appLogger.info('companion', 'Pet voice listening started.');
      return 'ok';
    } finally {
      this.voiceStarting = false;
    }
  }


  private teardownPetMic(): void {
    this.micGeneration++;
    if (this.vadInterval) {
      clearInterval(this.vadInterval);
      this.vadInterval = null;
    }
    try {
      this.captureTap?.dispose();
    } catch (err) {
      console.warn('[CompanionStore] capture dispose failed:', err);
    }
    this.captureTap = null;
    this.pcmRing?.clear();
    this.segmentStartSample = null;
    this.pendingVoiceSegments = [];
    this.sttBusy = false;
    this.speechActive = false;
    this.silentFrames = 0;
    this.speechFrames = 0;
    try {
      this.micStream?.getTracks().forEach((t) => t.stop());
    } catch {}
    this.micStream = null;
    try {
      void this.audioCtx?.close();
    } catch {}
    this.audioCtx = null;
    this.analyser = null;
  }


  stopVoice(): void {
    this.teardownPetMic();
    void ttsStore.stop();
    this.voiceOn = false;
    this.voiceState = 'stopped';
    companionStorage.remove(PET_VOICE_FLAG_KEY);
    void invoke('release_voice_owner', { owner: 'pet' }).catch(() => {});
    appLogger.info('companion', 'Pet voice stopped.');
  }


  isVoiceFlagOn(): boolean {
    try {
      return companionStorage.get(PET_VOICE_FLAG_KEY) === 'on';
    } catch {
      return false;
    }
  }


  bargeInVoice(): void {
    if (!this.voiceOn) return;
    this.voiceTurn++;
    this.onInterruptedByUser();
    void ttsStore.stop();
    if (this.speechBubbleText) this.speechBubbleText = '';

    this.clearSpeechQueue();
    this.voiceState = 'listening';
    this.speechActive = false;
    this.silentFrames = 0;
  }

  private async enablePetMic(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return false;
    }
    try {
      if (this.micStream && this.voiceOn) return true;
      const gen = ++this.micGeneration;
      const openId = settingsStore.resolveAudioOpenId('input');
      const audio: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };
      let stream: MediaStream;
      try {
        if (openId) audio.deviceId = { exact: openId };
        stream = await navigator.mediaDevices.getUserMedia({ audio });
      } catch (err) {
        if (openId && audio.deviceId) {
          delete audio.deviceId;
          stream = await navigator.mediaDevices.getUserMedia({ audio });
        } else {
          throw err;
        }
      }
      if (gen !== this.micGeneration) {
        for (const t of stream.getTracks()) {
          try {
            t.stop();
          } catch {}
        }
        return false;
      }
      this.micStream = stream;
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new Ctx();



      if (this.audioCtx.state === 'suspended') {
        try { await this.audioCtx.resume(); } catch {}
      }
      this.micSampleRate = this.audioCtx.sampleRate || 48000;
      await this.attachPetPcmTap(stream);
      const src = this.audioCtx.createMediaStreamSource(stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      this.analyser = analyser;
      this.startPetVadLoop();


      try { await settingsStore.refreshAudioDevices(); } catch {}
      return true;
    } catch (err) {
      console.warn('[CompanionStore] mic denied:', err);
      return false;
    }
  }

  private async attachPetPcmTap(stream: MediaStream): Promise<void> {
    if (!this.audioCtx) return;
    if (!this.pcmRing) this.pcmRing = new AudioRingBuffer(DEFAULT_CAPACITY_SAMPLES);
    if (this.captureTap) return;
    try {
      this.captureTap = await attachCapture(this.audioCtx, stream, this.pcmRing);
      if (!this.captureTap) {
        console.warn('[CompanionStore] no PCM tap available; local STT will not work.');
      }
    } catch (err) {
      console.warn('[CompanionStore] PCM tap failed:', err);
    }
  }

  private startPetVadLoop() {
    if (this.vadInterval) clearInterval(this.vadInterval);
    if (!this.analyser) return;
    const buf = new Uint8Array(this.analyser.fftSize);
    this.vadInterval = setInterval(() => {
      if (!this.analyser || !this.voiceOn) return;
      this.analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / buf.length);

      if (!!ttsStore.speakingMessageId) {
        const bargeGate = Math.max(CompanionStore.VAD_SPEECH_RMS * 1.8, this.noiseFloor * 2.5);
        if (rms > bargeGate) {
          this.bargeFrames++;
          if (this.bargeFrames >= 4) {
            this.bargeFrames = 0;
            this.bargeInVoice();
          }
        } else {
          this.bargeFrames = 0;
        }
        this.speechActive = false;
        this.silentFrames = 0;
        return;
      }
      this.bargeFrames = 0;
      if (this.voiceState !== 'listening') return;

      this.noiseFloor = this.noiseFloor * 0.98 + rms * 0.02;
      const speechGate = Math.max(
        CompanionStore.VAD_SPEECH_RMS,
        this.noiseFloor * 2.5,
      );
      const silenceGate = Math.min(
        speechGate,
        Math.max(CompanionStore.VAD_SILENCE_RMS, this.noiseFloor * 1.8),
      );

      if (rms > speechGate) {
        this.silentFrames = 0;
        if (!this.speechActive) {
          this.speechFrames++;
          if (this.speechFrames >= CompanionStore.VAD_SPEECH_FRAMES) {
            this.speechActive = true;
            this.markVoiceSegmentStart();
          }
        } else if (this.segmentStartSample !== null) {
          const spoken = (this.pcmRing?.totalWritten ?? 0) - this.segmentStartSample;
          if (spoken >= (CompanionStore.STT_MAX_SEGMENT_MS * this.micSampleRate) / 1000) {
            void this.finalizeVoiceSegment();
            if (this.speechActive) this.markVoiceSegmentStart();
          }
        }
      } else if (rms < silenceGate) {
        this.speechFrames = 0;
        if (this.speechActive) {
          this.silentFrames++;
          if (this.silentFrames >= CompanionStore.VAD_SILENCE_FRAMES) {
            this.speechActive = false;
            this.silentFrames = 0;
            void this.finalizeVoiceSegment();
          }
        }
      } else {
        this.silentFrames = 0;
      }
    }, 100);
  }


  private markVoiceSegmentStart() {
    const ring = this.pcmRing;
    if (!ring) return;
    const preroll = (CompanionStore.VAD_PREROLL_MS * this.micSampleRate) / 1000;
    this.segmentStartSample = Math.max(0, ring.totalWritten - preroll);
  }

  private async finalizeVoiceSegment(): Promise<void> {
    const ring = this.pcmRing;
    const start = this.segmentStartSample;
    this.segmentStartSample = null;
    if (ttsStore.speakingMessageId || ttsStore.synthesizingMessageId) return;
    if (!ring || start === null) return;
    if (!this.voiceOn) return;

    const silenceDurationMs = CompanionStore.VAD_SILENCE_FRAMES * 100;
    const keepTrailingMs = 300;
    const trimTailMs = Math.max(0, silenceDurationMs - keepTrailingMs);
    const trimTail = (trimTailMs * this.micSampleRate) / 1000;
    const end = Math.max(start, ring.totalWritten - trimTail);
    const minLen = (CompanionStore.STT_MIN_SEGMENT_MS * this.micSampleRate) / 1000;
    if (end - start < minLen) return;

    const samples = ring.slice(start, end);
    if (samples.length === 0) return;
    if (this.sttBusy) {
      this.pendingVoiceSegments.push(samples);
      if (this.pendingVoiceSegments.length > 4) this.pendingVoiceSegments.shift();
      return;
    }
    await this.transcribeVoiceSamples(samples);
  }

  private async transcribeVoiceSamples(samples: Float32Array): Promise<void> {
    this.sttBusy = true;
    try {
      const { sttTranscribePcm } = await import('../ipc');
      const result = await sttTranscribePcm(
        encodeFloat32Base64(samples),
        this.micSampleRate,
        this.sttEngineChoice,
      );
      if (result?.engine && result.engine !== this.sttEngineChoice) {
        settingsStore.setSttEngine(result.engine as any);
      }
      if (result && !result.hasSpeech) return;
      const text = (result?.text || '').trim();
      if (!text || !this.voiceOn) return;
      this.sttErrorNotified = false;
      await this.onVoiceTranscript(text);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      appLogger.warn('companion', `local STT failed: ${msg}`);
      const notInstalled =
        msg.startsWith('STT_NO_ENGINE') || msg.startsWith('STT_WEIGHTS_MISSING');
      if (notInstalled && !this.sttErrorNotified) {
        this.sttErrorNotified = true;
        const { sow_toast } = await import('./toast.svelte');
        sow_toast(i18n.t.companion.view.toastNoSttModel, i18n.t.companion.view.toastCompanionTitle, 'warning', 7000);
        this.stopVoice();
      }
    } finally {
      this.sttBusy = false;
      const next = this.pendingVoiceSegments.shift();
      if (next && this.voiceOn) void this.transcribeVoiceSamples(next);
    }
  }


  private async onVoiceTranscript(text: string): Promise<void> {
    if (!this.voiceOn) return;
    if (!!ttsStore.speakingMessageId) this.bargeInVoice();
    this.voiceState = 'processing';
    await this.userSaid(text, { fromVoice: true });
    if (this.voiceOn) this.voiceState = 'listening';
  }

  private async approveScenario(summary: string): Promise<boolean> {
    return await this.requestToolApproval('scenario', {}, summary);
  }

  async requestToolApproval(toolName: string, toolArgs: Record<string, any>, summary: string): Promise<boolean> {


    try {
      if (isTauri() && !(await this.isPetWindowOpen())) return false;
    } catch {}
    return new Promise((resolve) => {
      if (this.approvalTimer) clearTimeout(this.approvalTimer);


      const prev = this.approvalRequest;
      if (prev) {
        try { prev.resolve(false, true); } catch {}
      }

      const reqId = `approval_${Date.now()}`;
      this.approvalRequest = {
        id: reqId,
        toolName,
        toolArgs,
        summary,
        timeoutSeconds: 27,
        resolve: (approved: boolean, silent?: boolean) => {
          if (this.approvalTimer) clearTimeout(this.approvalTimer);
          this.approvalRequest = null;
          if (!approved && !silent) this.noteDeclined();
          resolve(approved);
        },
      };

      this.approvalTimer = setTimeout(() => {
        if (this.approvalRequest && this.approvalRequest.id === reqId) {
          this.approvalRequest.resolve(false);
        }
      }, 27_000);
    });
  }

  approveCurrentTool(approved: boolean) {
    if (this.approvalRequest) {
      this.approvalRequest.resolve(approved);
    }
  }


  private async runApprovedTool(call: ToolCall, opts?: { internalPassive?: boolean }): Promise<boolean> {
    const { isCompanionToolAllowed, executeTool, describeToolCall, callNeedsApproval, validateToolArgs } = await import('../tools/registry');
    if (!isCompanionToolAllowed(call.name)) {
      this.lastToolOutcome = 'refused';
      this.pushEvent(`refused ${call.name} (unknown, denied, or off in Settings)`);
      this.persist();
      return false;
    }






    const args = (call.args ?? {}) as Record<string, unknown>;
    const wantsPassive = (args as any)._passiveVision === true;
    const isPassiveCapture = call.name === 'take_screenshot' && wantsPassive && opts?.internalPassive === true;
    if (isPassiveCapture) {
      if (!this.isPassiveVisionAllowed()) {
        this.lastToolOutcome = 'declined';
        this.pushEvent('passive vision is off (opt-in required)');
        return false;
      }
      try {
        const { monitor, max_edge, prev_hash, threshold } = args as Record<string, unknown>;
        const tick = await invoke('sys_vision_tick', {
          monitor: typeof monitor === 'number' ? monitor : 0,
          maxEdge: typeof max_edge === 'number' ? max_edge : 768,
          prevHash: typeof prev_hash === 'string' ? prev_hash : null,
          threshold: typeof threshold === 'number' ? threshold : this.loadPetPrefs().visionThreshold,
        }) as { changed: boolean; hash: string; distance: number; data_url?: string; width?: number; height?: number };
        if (!tick?.changed || !tick?.data_url) {
          this.lastVisionHash = typeof tick?.hash === 'string' ? tick.hash : this.lastVisionHash;
          return false;
        }
        this.lastVisionHash = tick.hash;
        this.lastVisionAt = Date.now();
        this.lastToolOutcome = 'ran';
        this.pendingScreenshot = { dataUrl: tick.data_url, width: tick.width, height: tick.height, at: Date.now() };
        this.pendingToolResult = { tool: 'take_screenshot', text: `passive vision: screen changed (hash ${tick.hash.slice(0, 12)}…)`, at: Date.now() };
        return true;
      } catch (err) {

        try {
          const { executeTool: exec2 } = await import('../tools/registry');
          const result = await exec2('take_screenshot', {}, { approved: true });
          const shot = screenshotFromToolResult(result);
          if (!shot) return false;
          this.pendingScreenshot = { ...shot, at: Date.now() };
          return true;
        } catch {
          return false;
        }
      }
    }




    const argError = validateToolArgs(call.name, call.args);
    if (argError) {
      this.lastToolOutcome = 'failed';
      const text = `${call.name}: invalid arguments — ${argError}. Fix them and try once more, or answer without tools.`;
      this.pendingToolResult = { tool: call.name, text: this.screenToolResultText(text), at: Date.now() };
      this.pushEvent(`rejected ${call.name} before approval (${argError.slice(0, 80)})`);
      this.rememberThought(`${call.name} → needs better arguments`, 'tool');
      this.persist();
      return true;
    }












    const isVisionTool = call.name === 'take_screenshot' || call.name === 'capture_screen_region';
    const chainPreApproved = this.chainPreApprovedTurnId != null && !isVisionTool;
    const alwaysAsk = !chainPreApproved && this.requireApprovalForEveryAction();
    const gatedCall = !chainPreApproved && callNeedsApproval(call.name, call.args);

    const visionNeedsAsk = isVisionTool && this.chainPreApprovedTurnId != null;
    if (alwaysAsk || gatedCall || visionNeedsAsk) {
      const approved = await this.requestToolApproval(
        call.name,
        call.args,
        describeToolCall(call.name, call.args),
      );
      if (!approved) {
        this.lastToolOutcome = 'declined';
        this.pushEvent(`declined ${call.name}`);
        this.persist();
        return false;
      }
    }

    try {
      const result = await executeTool(call.name, call.args, { approved: chainPreApproved || alwaysAsk || gatedCall });
      this.lastToolOutcome = 'ran';
      const shot = call.name === 'take_screenshot' || call.name === 'capture_screen_region'
        ? screenshotFromToolResult(result)
        : null;
      const summary = shot
        ? JSON.stringify({
            ok: true,
            screenshot: `${shot.width ?? '?'}x${shot.height ?? '?'}`,
            scale: shot.scale ?? 1,
            monitor_x: shot.monitor_x ?? 0,
            monitor_y: shot.monitor_y ?? 0,
            original: `${shot.original_width ?? '?'}x${shot.original_height ?? '?'}`,
            map: 'x_abs = monitor_x + img_x * scale; y_abs = monitor_y + img_y * scale',
            note: 'image attached to the next decision',
          })
        : typeof result === 'string'
          ? result
          : JSON.stringify(result ?? null);
      this.speechBubbleText = `${call.name}: ${summary.slice(0, 280)}`;
      this.lastSpokeTimestamp = Date.now();
      this.energy = Math.max(0.0, this.energy - 0.01);
      const how = chainPreApproved ? 'under chain approval' : alwaysAsk || gatedCall ? 'after approval' : 'without asking';
      this.emitEvent('tool.result', `ran ${call.name} ${how}: ${summary.slice(0, 64)}`);
      if (shot) {
        this.pendingScreenshot = { ...shot, at: Date.now() };
        this.pushEvent(`can see the screen now (${shot.width ?? '?'}x${shot.height ?? '?'})`);
      }
      this.pendingToolResult = {
        tool: call.name,
        text: this.screenToolResultText(summary),
        at: Date.now(),
      };
      this.rememberThought(
        `${call.name} → ${this.screenToolResultText(summary).slice(0, 160)}`,
        'tool',
      );
      this.persist();
      setTimeout(() => {
        this.speechBubbleText = '';
      }, 8000);
      return true;
    } catch (err) {
      this.lastToolOutcome = 'failed';
      this.emitEvent('tool.result', `${call.name} failed`);
      this.persist();
      return false;
    }
  }


  async lookAtScreen(opts?: { forceApproved?: boolean }): Promise<CompanionLookResult> {
    const rt = i18n.pick(companionRuntimeRu, companionRuntimeEn);
    this.wakeUp();
    resetVisionCapability();

    if (!this.providerSnapshot()) {
      this.thinking = false;
      this.speechBubbleText = rt.visionNoModel;
      return 'no-model';
    }

    this.thinking = true;
    this.speechBubbleText = overlayStatus('statusTakingScreenshot');

    let shot: { dataUrl: string; width?: number; height?: number; scale?: number; monitor_x?: number; monitor_y?: number; original_width?: number; original_height?: number } | null = null;

    if (opts?.forceApproved) {
      const { executeTool, isCompanionToolAllowed, validateToolArgs } = await import('../tools/registry');


      if (!isCompanionToolAllowed('take_screenshot')) {
        this.thinking = false;
        this.speechBubbleText = rt.screenshotOff;
        return 'failed';
      }
      const argError = validateToolArgs('take_screenshot', {});
      if (argError) {
        this.thinking = false;
        this.speechBubbleText = `take_screenshot: ${argError}`;
        return 'failed';
      }
      try {
        const result = await executeTool('take_screenshot', {}, { approved: true });
        if (result.error) {
          this.lastToolOutcome = 'failed';
          this.thinking = false;
          this.speechBubbleText = rt.screenshotFailed;
          return 'failed';
        }
        shot = screenshotFromToolResult(result);
        if (!shot) {
          this.lastToolOutcome = 'failed';
          this.thinking = false;
          this.speechBubbleText = rt.screenshotProcessFailed;
          return 'failed';
        }
        this.lastToolOutcome = 'ran';
        this.pendingScreenshot = { ...shot, at: Date.now() };
        this.pushEvent(`can see the screen now (${shot.width ?? '?'}x${shot.height ?? '?'})`);
      } catch {
        this.lastToolOutcome = 'failed';
        this.thinking = false;
        this.speechBubbleText = rt.screenshotFailed;
        return 'failed';
      }
    } else {
      this.lastToolOutcome = 'ran';
      const ran = await this.runApprovedTool({ name: 'take_screenshot', args: {} });
      if (!ran) {
        this.thinking = false;
        const outcome = this.toolOutcome();
        const isUnavailable = outcome === 'refused' || outcome === 'declined';
        this.speechBubbleText = isUnavailable
          ? rt.screenshotDeclined
          : rt.screenshotFailed;
        return isUnavailable ? 'unavailable' : 'failed';
      }
      shot = this.takePendingScreenshot() ?? null;
      if (!shot) {
        this.thinking = false;
        return 'failed';
      }
    }

    this.speechBubbleText = overlayStatus('statusLookingAtScreen');
    this.thinking = true;

    try {
      await Promise.race([
        decideCompanionAction(
          {
          characterName: this.activeCharacter?.name || 'Companion',
          userName: this.playerName,
          energy: this.energy,
          mood: this.mood,
          isSleeping: this.isSleeping,
            lang: i18n.localeCode,
            minutesSinceLastSpeech: 0,
            minutesSinceLastInteraction: 5,
            recentEvents: this.eventLog,
            trigger: 'the user asked what is on the screen',
            allowedTools: await this.allowedToolNames(),
            screenshot: shot,
          },
          this.providerSnapshot(),



          undefined,
          { maxAttempts: 1 },
        ),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000)),
      ]);
    } catch {}

    resetVisionCapability();

    const directive = companionPrompts.visionDirective;
    const prompt = companionPrompts.visionPrompt;

    await this.runCompanionTurn(prompt, {
      screenshot: shot,
      systemDirective: directive,
      ephemeralTurn: true,
    });
    return 'ok';
  }


  private async runToolChain(call: ToolCall, turnAtEntry = this.voiceTurn): Promise<void> {
    if (this.toolChainSteps >= COMPANION_MAX_TOOL_STEPS) {
      this.pushEvent(`stopped: step budget (${COMPANION_MAX_TOOL_STEPS} tool steps)`);
      this.endToolChain();
      this.persist();
      return;
    }




    const { toolCallSignature } = await import('../api/structured-output');
    const sig = toolCallSignature(call.name, call.args ?? {});
    const hist = this.toolCallSignatures;
    if (hist.length >= 2 && hist[hist.length - 1] === sig && hist[hist.length - 2] === sig) {
      this.pushEvent(
        `repeating ${call.name} — already ran twice with the same arguments, stopping instead of burning the budget`,
      );
      this.endToolChain();
      this.persist();
      return;
    }
    if (
      hist.length >= 3 &&
      sig === hist[hist.length - 2] &&
      hist[hist.length - 1] === hist[hist.length - 3] &&
      sig !== hist[hist.length - 1]
    ) {
      this.pushEvent(
        `alternating ${hist[hist.length - 1]} / ${sig} — loop detected, stopping instead of burning the budget`,
      );
      this.endToolChain();
      this.persist();
      return;
    }
    hist.push(sig);
    if (hist.length > 10) hist.splice(0, hist.length - 10);

    this.toolChainSteps += 1;
    const step = this.toolChainSteps;
    this.toolChainStep = step;
    this.emitEvent('chain.step', `step ${step}/${COMPANION_MAX_TOOL_STEPS}: ${call.name}`);
    const ran = await this.runApprovedTool(call);
    if (!ran) {




      if (!this.chainCorrected && this.toolOutcome() === 'refused') {
        this.chainCorrected = true;
        const allowed = await this.allowedToolNames();
        const fix = await this.think(
          `TOOL_NOT_ADVERTISED: "${call.name}" is not enabled. Do not retry it; ` +
          `pick a different tool from [${allowed.join(', ') || '(none available)'}] or answer without tools`,
        );
        if (fix.fellBackToHeuristic) {
          this.endToolChain();
          this.noteBrainFallback(fix.modelError || 'unknown');
          this.persist();
          return;
        }
        if (turnAtEntry !== this.voiceTurn) {
          this.endToolChain();
          return;
        }


        await this.triggerProactiveAction(fix.decision);
        return;
      }

      if (this.toolOutcome() === 'declined') {
        this.pushEvent(`chain stopped by user decline at ${call.name}`);
        this.endToolChain();
        return;
      }




      this.pushEvent(`chain step failed (${call.name}) — continuing with error as result`);
      this.pendingToolResult = {
        tool: call.name,
        text: this.screenToolResultText(`${call.name} failed; fix the arguments or continue with the next action and report the failure honestly at the end.`),
        at: Date.now(),
      };
      const cont = await this.think(
        `tool result of ${call.name} (step ${step}/${COMPANION_MAX_TOOL_STEPS}) — it FAILED, take the next step, answer, or go idle`,
      );
      if (cont.fellBackToHeuristic) {
        this.endToolChain();
        this.noteBrainFallback(cont.modelError || 'unknown');
        this.persist();
        return;
      }
      if (turnAtEntry !== this.voiceTurn) {
        this.endToolChain();
        return;
      }
      if (cont.decision.action !== 'use_tool') this.endToolChain();
      await this.triggerProactiveAction(cont.decision);
      return;
    }
    if (turnAtEntry !== this.voiceTurn) {
      this.endToolChain();
      return;
    }

    const result = await this.think(
      `tool result of ${call.name} (step ${step}/${COMPANION_MAX_TOOL_STEPS}) — take the next step, answer, or go idle`,
    );
    if (result.fellBackToHeuristic) {
      this.endToolChain();
      this.noteBrainFallback(result.modelError || 'unknown');
      this.persist();
      return;
    }
    if (turnAtEntry !== this.voiceTurn) {
      this.endToolChain();
      return;
    }
    if (result.decision.action !== 'use_tool') this.endToolChain();
    await this.triggerProactiveAction(result.decision);
  }


  private endToolChain(): void {
    this.toolChainSteps = 0;
    this.toolChainStep = 0;
    this.pendingToolResult = null;
    this.toolCallSignatures = [];
    this.chainCorrected = false;
  }


  get hasBrainProvider(): boolean {
    try {
      return !!((settingsStore as any)?.apiProviders?.activeProvider || '').trim();
    } catch {
      return false;
    }
  }

   requireApprovalForEveryAction(): boolean {
    try {
      const v = (settingsStore.tools as any).companion_require_approval;
      return v !== false;
    } catch {
      return true;
    }
  }


  isTelemetryAllowed(): boolean {
    try {
      return this.loadPetPrefs().telemetryEnabled !== false;
    } catch {
      return true;
    }
  }


  isPassiveVisionAllowed(): boolean {
    try {
      const p = this.loadPetPrefs();
      return p.passiveVisionEnabled === true && p.visionOnboarded === true;
    } catch {
      return false;
    }
  }


  private async allowedToolNames(): Promise<string[]> {
    try {
      const { resolveEnabledTools, isCompanionToolAllowed, getExternalTools } = await import('../tools/registry');
      const native = resolveEnabledTools().filter((id) => isCompanionToolAllowed(id));


      const seen = new Set(native);
      const external: string[] = [];
      for (const t of getExternalTools()) {
        if (t?.name && !seen.has(t.name) && isCompanionToolAllowed(t.name)) {
          seen.add(t.name);
          external.push(t.name);
        }
      }
      return [...native, ...external];
    } catch {
      return [];
    }
  }

  private async startHeartbeat() {

    if (!this.isPetContext()) return;
    if (this.lifecycleState === 'TEARDOWN') return;
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(() => {

      void this.tick().catch((err) =>
        appLogger.warn('companion', `heartbeat tick failed: ${String((err as Error)?.message || err).slice(0, 200)}`),
      );
    }, 30_000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }


  pauseBackground(): void {



    if (this.lifecycleState === 'ACTIVE') {
      this.suspendSession('pauseBackground');
    } else {
      this.stopHeartbeat();
      this.stopOsWatch();
      this.stopMindTick();
      this.stopVisionTick();
    }
    this.stopVoice();
    void ttsStore.stop();

    this.clearSpeechQueue();
  }

  resumeBackground(): void {

    if (this.lifecycleState === 'SUSPENDED' || this.lifecycleState === 'UNLOADED') {
      this.resumeSession();
      return;
    }
    this.startHeartbeat();
    this.startOsWatch();
    this.startMindTick();
    this.startVisionTick();
  }


  private startMindTick(): void {
    if (this.mindTimer) return;
    if (!this.isPetContext()) return;
    if (this.lifecycleState === 'TEARDOWN') return;
    this.mindTimer = setInterval(() => {
      void this.wanderingMindTick().catch((err) =>
        appLogger.warn('companion', `mind tick failed: ${String((err as Error)?.message || err).slice(0, 200)}`),
      );
    }, CompanionStore.MIND_TICK_MS);
  }

  private stopMindTick(): void {
    if (this.mindTimer) clearInterval(this.mindTimer);
    this.mindTimer = null;
  }


  private startVisionTick(): void {
    if (this.visionTimer) return;
    if (!this.isPetContext()) return;
    if (this.lifecycleState === 'TEARDOWN') return;
    let intervalSec = 120;
    try {
      intervalSec = this.loadPetPrefs().visionIntervalSec || 120;
    } catch {}
    this.visionTimer = setInterval(() => {
      void this.passiveVisionTick().catch((err) =>
        appLogger.warn('companion', `vision tick failed: ${String((err as Error)?.message || err).slice(0, 200)}`),
      );
    }, Math.max(60, intervalSec) * 1000);
  }

  private stopVisionTick(): void {
    if (this.visionTimer) clearInterval(this.visionTimer);
    this.visionTimer = null;
  }

  private startReminderScheduler(): void {
    if (this.reminderScheduler) return;
    this.reminderScheduler = setInterval(() => {
      void this.checkReminders().catch((err) =>
        appLogger.warn('companion', `reminder scheduler failed: ${String((err as Error)?.message || err).slice(0, 160)}`),
      );
    }, 30_000);
  }

  private stopReminderScheduler(): void {
    if (this.reminderScheduler) clearInterval(this.reminderScheduler);
    this.reminderScheduler = null;
  }


  restartVisionTick(): void {
    this.stopVisionTick();
    if (this.lifecycleState === 'ACTIVE') this.startVisionTick();
  }

  private async passiveVisionTick(): Promise<void> {
    if (this.lifecycleState !== 'ACTIVE') return;
    if (!this.isPassiveVisionAllowed()) return;
    if (this.isSleeping || this.thinking || this.toolChainSteps > 0) return;
    if (!this.isTelemetryAllowed()) return;
    const prefs = this.loadPetPrefs();
    const genAtEntry = this.sessionGeneration;
    const ran = await this.runApprovedTool({
      name: 'take_screenshot',
      args: {
        _passiveVision: true,
        prev_hash: this.lastVisionHash || null,
        threshold: prefs.visionThreshold,
      },
    }, { internalPassive: true });


    if (genAtEntry !== this.sessionGeneration || this.lifecycleState !== 'ACTIVE') return;
    if (ran) {
      this.lastVisionAt = Date.now();
      this.pushEvent('passive vision: screen changed');
      const shot = this.takePendingScreenshot();
      if (shot) {
        try {
          await this.runCompanionTurn(
            'You just glanced at the screen on your own. If something is genuinely interesting or relevant to your current mood/focus, comment on it briefly. If not, stay silent.',
            {
              screenshot: shot,
              ephemeralTurn: true,
              systemDirective:
                'Passive vision: you noticed the screen changed. React only if it matters; do not narrate the screenshot mechanically.',
            },
          );
        } catch (err) {
          appLogger.warn('companion', `passive vision reaction failed: ${String((err as Error)?.message || err).slice(0, 200)}`);
        }
      }
    }
  }


  private driveRelevance(): { score: number; matched: boolean } {
    try {
      const drive: any = (memoryStore as any)?.charState?.cognitive_drive;
      const focus = `${drive?.active_agenda || ''} ${drive?.immediate_focus || ''}`.toLowerCase();
      const title = (this.lastForegroundTitle || '').toLowerCase();
      if (!focus.trim() || !title.trim()) return { score: 0, matched: false };
      if (focus.includes(title.slice(0, 24)) || title.includes(focus.slice(0, 24))) {
        return { score: 3, matched: true };
      }
      const words = (s: string) =>
        s.split(/[^\p{L}\p{N}]+/iu).filter((w) => w.length >= 4);
      const fw = new Set(words(focus));
      let score = 0;
      for (const w of words(title)) {
        if (fw.has(w)) score += 1;
      }
      return { score, matched: score >= 2 };
    } catch {
      return { score: 0, matched: false };
    }
  }






  private withDriveMatch(trigger: string): string {
    try {
      const { score, matched } = this.driveRelevance();
      if (matched) return `${trigger} + DRIVE match (relevance ${score} with the active window)`;
    } catch {}
    return trigger;
  }






  async wanderingMindTick(): Promise<void> {
    const genAtEntry = this.sessionGeneration;
    if (this.lifecycleState !== 'ACTIVE') return;
    if (this.isSleeping || this.thinking || this.toolChainSteps > 0) return;

    if (this.isFocusQuiet()) return;
    const now = Date.now();
    const idleMin = (now - this.lastUserInteraction) / 60_000;
    if (idleMin < CompanionStore.MIND_IDLE_MIN) return;
    if (this.energy <= 0.3) return;
    const { matched } = this.driveRelevance();
    const quietMin = this.lastSpokeTimestamp ? (now - this.lastSpokeTimestamp) / 60_000 : 999;
    const maySpeak = matched && quietMin * 60_000 >= this.effectiveSpeakGapMs();

    const drive: any = (() => {
      try {
        return (memoryStore as any)?.charState?.cognitive_drive;
      } catch {
        return null;
      }
    })();
    const agenda = drive?.active_agenda || '';
    const focus = drive?.immediate_focus || '';
    const prompt = `Quiet reflection (do NOT speak aloud): in one short sentence, note what is on your mind right now${agenda ? ` given your agenda: ${agenda}` : ''}${focus ? ` (focus: ${focus})` : ''}. Reply with [INNER] your thought. Only if this feels genuinely worth saying to the user, add [SPEAK] one sentence.`;
    const directive = 'WANDERING_MIND_LIGHT: Produce a brief inner thought. Default to silence; speak only when relevance is high.';
    const myTurn = ++this.voiceTurn;
    try {


      if (genAtEntry !== this.sessionGeneration || this.isSleeping || this.thinking || this.toolChainSteps > 0) return;
      await this.runCompanionTurn(prompt, {
        systemDirective: directive,
        ephemeralTurn: true,
        light: true,


        suppressSpeech: !maySpeak,
      });
      if (genAtEntry !== this.sessionGeneration || myTurn !== this.voiceTurn) return;


      if (!maySpeak) {
        this.pushEvent('mind: stayed quiet');
      } else {
        this.pushEvent('mind: spoke on DRIVE match');
      }
    } catch (err) {
      appLogger.warn('companion', `wandering mind failed: ${String((err as Error)?.message || err).slice(0, 200)}`);
    }
  }


  rememberVisionEpisode(caption: string, windowTitle?: string): VisionEpisode | null {
    const entry = visionEpisodeStore.add(caption, windowTitle ?? this.lastForegroundTitle);
    return entry;
  }

  clearVisionEpisodes(): number {
    return visionEpisodeStore.clear();
  }


  async tick(): Promise<void> {
    const genAtEntry = this.sessionGeneration;


    if (this.lifecycleState === 'UNLOADED' && this.isPetContext()) {
      this.initSession();
    }

    if (this.lifecycleState === 'TEARDOWN' || this.lifecycleState === 'UNLOADED') return;
    if (this.lifecycleState === 'SUSPENDED') return;

    this.energy = Math.min(1, this.energy + (this.isSleeping ? 0.01 : 0.04));
    this.decayAffect(0.5);
    this.syncSleepState();
    if (genAtEntry !== this.sessionGeneration) return;

    const idleMin = (Date.now() - this.lastUserInteraction) / 60_000;
    if (!this.afk && idleMin >= CompanionStore.IDLE_AWAY_MIN) {
      this.afk = true;
      this.emitEvent('idle.away', `idle away ${Math.round(idleMin)}m`);
    } else if (this.afk && idleMin < CompanionStore.IDLE_AWAY_MIN) {
      this.afk = false;
      this.emitEvent('idle.return', 'idle return');
    }



    if (this.isPetContext()) {
      try {
        const fired = await this.checkReminders();
        if (fired) return;
      } catch {}

      try {
        if (await this.checkMilestones()) return;
      } catch {}
    }




    if (this.afk) {
      this.traceDecision({
        trigger: 'idle heartbeat',
        gate: `away (${Math.round(idleMin)}m idle)`,
        relevance: 0,
        driveMatched: false,
        action: 'idle',
        spoke: false,
      });
      return;
    }



    if (this.isFocusQuiet()) {
      this.traceDecision({
        trigger: 'idle heartbeat',
        gate: 'focus mode (quiet until the session ends)',
        relevance: 0,
        driveMatched: false,
        action: 'idle',
        spoke: false,
      });
      return;
    }

    if (this.isSleeping) return;
    const now = Date.now();
    if (now - this.lastSpokeTimestamp < this.effectiveSpeakGapMs()) {
      this.traceDecision({
        trigger: 'idle heartbeat',
        gate: `speak-gap (effective ${Math.round(this.effectiveSpeakGapMs() / 60_000)}m)`,
        relevance: 0,
        driveMatched: false,
        action: 'idle',
        spoke: false,
      });
      return;
    }

    const petOpen = await this.isPetWindowOpen();
    if (this.isPetContext()) {
      if (!petOpen) return;
    } else {



      return;
    }

    const trigger = this.isLonely ? 'idle heartbeat (lonely)' : 'idle heartbeat';
    this.emitEvent('heartbeat', trigger);
    await this.thinkAndAct(trigger);
  }


  private isPetContext(): boolean {
    try {
      const h = window.location?.hash || '';




      return h === '#companion' || h.startsWith('#companion?') || h.startsWith('#companion&');
    } catch {
      return false;
    }
  }


  private async isPetWindowOpen(): Promise<boolean> {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      return Boolean(await invoke<boolean>('companion_is_open'));
    } catch {
      return false;
    }
  }


  private speakGapMs(): number {
    try {
      return this.loadPetPrefs().speakGapMin * 60_000;
    } catch {
      return PET_DEFAULT_SPEAK_GAP_MIN * 60_000;
    }
  }





  effectiveSpeakGapMs(): number {
    const base = this.speakGapMs();
    const mult = 1 + Math.min(2, 0.25 * this.declinedCount + 0.15 * this.interruptCount);
    return Math.round(base * mult);
  }


  applyProactivityPreset(preset: ProactivityPreset): void {
    const gap = PROACTIVITY_PRESETS[preset]?.speakGapMin ?? PET_DEFAULT_SPEAK_GAP_MIN;
    this.savePetPrefs({ proactivityPreset: preset, speakGapMin: gap as 3 | 5 | 10 | 15 | 30 | 60 });
    this.pushEvent(`proactivity preset: ${preset}`);
    this.persist();
  }

  private noteDeclined(): void {
    this.declinedCount = Math.min(8, this.declinedCount + 1);
    this.persist();
  }

  private noteInterrupted(): void {
    this.interruptCount = Math.min(8, this.interruptCount + 1);
    this.persist();
  }

  private noteEngaged(): void {
    if (this.declinedCount > 0) this.declinedCount = Math.floor(this.declinedCount / 2);
    if (this.interruptCount > 0) this.interruptCount = Math.floor(this.interruptCount / 2);
  }

  private traceDecision(t: Omit<CompanionDecisionTrace, 'ts'>): void {
    this.decisionTrace = { ...t, ts: Date.now() };
  }

  private static readonly MILESTONES_KEY = 'sow_companion_celebrated_v1';
  private static readonly MILESTONES_CAP = 100;

  private milestoneKey(text: string, date?: string): string {
    return `${String(text || '').replace(/\s+/g, ' ').trim().toLowerCase()}|${String(date || '').trim()}`;
  }

  private loadCelebrated(): Set<string> {
    try {
      const raw = companionStorage.get(CompanionStore.MILESTONES_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : []);
    } catch {
      return new Set();
    }
  }

  private saveCelebrated(set: Set<string>): void {
    try {
      companionStorage.set(
        CompanionStore.MILESTONES_KEY,
        JSON.stringify([...set].slice(-CompanionStore.MILESTONES_CAP)),
      );
    } catch {}
  }







  async checkMilestones(): Promise<boolean> {
    if (this.isSleeping) return false;
    let items: Array<{ text?: string; date?: string }>;
    try {
      items = (memoryStore as any)?.userState?.shared_milestones_promises || [];
    } catch {
      return false;
    }
    if (!Array.isArray(items) || items.length === 0) return false;
    const celebrated = this.loadCelebrated();
    const fresh = items.filter((m) => {
      const t = String(m?.text || '').trim();
      return t.length > 0 && !celebrated.has(this.milestoneKey(t, (m as any)?.date));
    });
    if (fresh.length === 0) return false;
    if (Date.now() - this.lastSpokeTimestamp < this.effectiveSpeakGapMs()) return false;
    const first = fresh[0];
    const text = String(first.text || '').trim().slice(0, 200);
    celebrated.add(this.milestoneKey(text, (first as any)?.date));
    this.saveCelebrated(celebrated);
    this.speakLine(i18n.t.companion.view.milestoneCheer.replace('{m}', text), 'warm');
    this.pushEvent('milestone celebrated');
    this.persist();
    return true;
  }





  async reviewDay(): Promise<void> {
    this.wakeUp();
    const entry = await this.summarizeDayToDiary();
    if (!entry || !String(entry).trim()) {
      this.speakLine(i18n.t.companion.view.diaryEmpty, 'neutral');
      return;
    }
    this.speakLine(shortenForSpeech(String(entry).trim()));
    try {
      const { sow_toast } = await import('./toast.svelte');
      sow_toast(i18n.t.companion.view.diaryDone, i18n.t.companion.view.toastCompanionTitle, 'success');
    } catch {}
  }






  async summarizeDayToDiary(): Promise<string | null> {
    const char: any = this.activeCharacter || chatStore.activeCharacter || charactersStore.activeCharacter;


    if (!isUsableShardName(char?.name)) return null;
    const built = buildCompanionDayEntry({
      userName: this.playerName,
      charName: char.name,
      dialogue: this.recentDialogueLines(14),
      episodes: visionEpisodeStore.list().slice(-12).map((e) => ({
        windowTitle: e.windowTitle,
        caption: e.caption,
      })),
      thoughts: companionScratchpad.list().slice(-8).map((t: any) => String(t?.text || '')),
    });
    if (!built) return null;
    try {
      const shard: any = charactersStore.activeShard;
      const cid = (chatStore.activeCharacter?.name === char.name && chatStore.activeChatId)
        ? chatStore.activeChatId
        : (shard?.current_chat || 'default');
      const out = await invoke<string>('generate_diary_entry', {
        charName: char.name,
        chatId: cid,
        entryText: built.text,
      });
      this.pushEvent('diary: day summarized (dialogue + seen + thoughts)');
      this.persist();
      return out;
    } catch (err) {
      console.warn('[Companion] diary link failed:', err);
      return null;
    }
  }


  private async thinkAndAct(trigger: string): Promise<void> {
    const myTurn = ++this.voiceTurn;
    const genAtEntry = this.sessionGeneration;
    const result = await this.think(trigger);
    if (genAtEntry !== this.sessionGeneration) return;
    if (myTurn !== this.voiceTurn) return;
    if (result.fellBackToHeuristic) {
      this.noteBrainFallback(result.modelError || 'unknown');
      this.traceDecision({
        trigger,
        gate: `heuristic-fallback (${result.modelError || 'unknown'})`,
        relevance: 0,
        driveMatched: false,
        action: result.decision.action,
        spoke: false,
      });
    }
    this.triggerProactiveAction(result.decision);
  }


  async runCompanionTurn(
    userText: string,
    opts?: {
      screenshot?: { dataUrl: string; width?: number; height?: number };
      fromVoice?: boolean;
      systemDirective?: string;
      ephemeralTurn?: boolean;





      suppressSpeech?: boolean;





      light?: boolean;





      chainPreApproved?: boolean;
    },
  ): Promise<void> {
    if (this.thinking) {
      this.turnAbortController?.abort();
    }
    const turnId = ++this.turnSeq;
    const genAtEntry = this.sessionGeneration;
    this.turnAbortController = new AbortController();
    const signal = this.turnAbortController.signal;
    if (opts?.chainPreApproved) this.chainPreApprovedTurnId = turnId;

    this.wakeUp();
    this.thinking = true;
    this.lastUserInteraction = Date.now();
    const clean = String(userText || '').trim();

    try {
      const char: any = this.activeCharacter || chatStore.activeCharacter || charactersStore.activeCharacter;
      if (!isUsableShardName(char?.name)) {
        this.thinking = false;
        return;
      }
      const shard: any = charactersStore.activeShard;
      const cid = (chatStore.activeCharacter?.name === char.name && chatStore.activeChatId)
        ? chatStore.activeChatId
        : (shard?.current_chat || 'default');
      const session = shard?.chats?.[cid];

      const personaName = chatStore.activePersona?.name || this.playerName;
      const userMsgId = `msg-${Date.now()}-user`;
      const ts = Date.now();

      if (clean && !opts?.ephemeralTurn) {
        this.onUserSpoke();
        this.pushEvent(`user: ${clean.slice(0, 100)}`);
        void charactersStore.appendMessageToActiveShard({
          messageId: userMsgId,
          authorName: personaName,
          isUser: true,
          text: clean,
          timestamp: ts,
          charName: char.name,
          chatId: cid,
          extra: { source: 'companion', from_voice: !!opts?.fromVoice },
        }).catch((err) => console.warn('[CompanionStore] append user msg error:', err));
        try {
          chatStore.appendExternalMessage({
            messageId: userMsgId,
            authorName: personaName,
            isUser: true,
            text: clean,
            timestamp: ts,
            charName: char.name,
            chatId: cid,
          });
        } catch {}
      }

      const activeProvider = resolveChatProviderFromNames(char?.provider, (settingsStore as any).apiProviders?.activeProvider);
      const snapshot = chatStore.buildChatSnapshot(activeProvider) as ProviderSettingsSnapshot;


      if (activeProvider === 'Local LLM') {
        let healthy = modelsStore.serverStatus.status === 'running';
        if (healthy && isTauri()) {
          try {
            healthy = await checkLocalServerHealth(modelsStore.serverStatus.port);
          } catch {
            healthy = false;
          }
        }
        if (!healthy) {
          this.speechBubbleText = i18n.t.chat.startingLocalServer;
          const ready = await modelsStore.ensureServerRunning();
          if (!ready) {
            this.speechBubbleText = '';
            this.pushEvent('Local LLM server unavailable');
            return;
          }
          this.speechBubbleText = '';
        }
      }


      const modules: any = (settingsStore as any).modules;
      const enableMemory = Boolean(modules?.enableSoulMemory);
      const memoryBlocks: string[] = [];
      if (enableMemory && char?.name) {
        if (memoryStore.charName !== char.name || memoryStore.chatId !== cid || !memoryStore.memoryMd) {
          await memoryStore.loadMemory(char.name, cid);
        }
        const memMd = (memoryStore.charName === char.name ? memoryStore.memoryMd : '') || '';
        const usrMd = (memoryStore.charName === char.name ? memoryStore.userMd : '') || '';
        const memCapped = memMd.trim().length > CHAT_MEMORY_TRUNC_CHARS ? clipTextSafe(memMd.trim(), CHAT_MEMORY_TRUNC_CHARS) + '\n…[MEMORY TRUNCATED]' : memMd.trim();
        const usrCapped = usrMd.trim().length > CHAT_USER_TRUNC_CHARS ? clipTextSafe(usrMd.trim(), CHAT_USER_TRUNC_CHARS) + '\n…[USER TRUNCATED]' : usrMd.trim();
        if (memCapped) memoryBlocks.push(`[CHARACTER PSYCHOLOGY & COGNITIVE CACHE]\n${memCapped}`);
        if (usrCapped) memoryBlocks.push(`[USER PROFILE & RELATIONSHIP HISTORIC METADATA]\n${usrCapped}`);

        try {

          if (!opts?.light) {
          const ragQuery = clean.slice(-CHAT_RAG_QUERY_CHARS);
          const hits = await invokeSafe<any[]>('search_memory_episodes', {
            charName: char.name,
            chatId: cid,
            query: ragQuery,
            limit: 3,
          }, []);
          if (hits && hits.length > 0) {
            const topicBlocks = hits.map((h) => {
              const degradedTag = h.degraded ? ' [lexical-fallback]' : '';
              if (String(h.id || '').toLowerCase().startsWith('diary_')) {
                const preview = h.content.length > CHAT_TOPIC_PREVIEW_CHARS ? '... ' + h.content.slice(-CHAT_TOPIC_PREVIEW_CHARS) : h.content;
                return `--- [DIARY ENTRY: ${h.title}]${degradedTag} ---\n${preview.trim()}`;
              }
              const body = h.content.length > CHAT_TOPIC_TRUNC_CHARS ? h.content.slice(0, CHAT_TOPIC_TRUNC_CHARS) + '\n…[TOPIC TRUNCATED]' : h.content;
              return `--- [DEEP MEMORY: ${h.title}]${degradedTag} ---\n${body.trim()}`;
            });
            memoryBlocks.push(`[RELEVANT DEEP MEMORY TOPICS]\n${topicBlocks.join('\n\n')}`);
          }
          }
        } catch {}
      }




      const { buildCompanionEnvironmentBlock, buildOsContextBlock } = await import('../agents/companion-brain');
      const nowMs = Date.now();
      const envBlock = buildCompanionEnvironmentBlock({
        idleMinutes: (nowMs - this.lastUserInteraction) / 60_000,
        quietMinutes: this.lastSpokeTimestamp ? (nowMs - this.lastSpokeTimestamp) / 60_000 : -1,
        isSleeping: this.isSleeping,
        isDrowsy: this.isDrowsy,
        mood: this.mood,
        energy: this.energy,
        valence: this.affectValence,
        arousal: this.affectArousal,
        lonely: this.isLonely,
      });
      const osBlock = buildOsContextBlock({
        foregroundTitle: this.lastForegroundTitle,
        foregroundLabel: this.lastForegroundTitle ? describeForegroundApp(this.lastForegroundTitle) : '',
      });
      const directiveBlock = opts?.systemDirective ? `[DIRECTIVE]\n${opts.systemDirective}` : '';
      const presenceHead = [
        '[DESKTOP COMPANION PRESENCE]',
        `You are living on ${personaName}'s desktop as their companion (Soul Companion).`,
        'You are physically visible and present beside the user on their screen. Speak and react in first-person as your character. You have agency and can use tools whenever helpful or requested.',
      ].join('\n');

      memoryBlocks.unshift(presenceHead);
      memoryBlocks.push(envBlock, osBlock);
      const visionBlock = visionEpisodeStore.toPromptBlock();
      if (visionBlock) memoryBlocks.push(visionBlock);
      if (directiveBlock) memoryBlocks.push(directiveBlock);

      try {
        const scBlock = companionScenarios.toPromptBlock();
        if (scBlock) memoryBlocks.push(scBlock);
        const { isCreationModeEnabled } = await import('../tools/registry');
        if (isCreationModeEnabled()) {
          memoryBlocks.push('[CREATION MODE] You may propose new user scenarios when you notice a repeated routine: reply with a "scenario_proposal" JSON {name, trigger, steps} in your text and the UI will offer to save it. Never invent trigger words that collide with existing ones.');
        }
      } catch {}


      try {
        if (settingsStore.tools?.enableToolCalling) {
          memoryBlocks.push(
            companionPrompts.toolObligation,
          );
        }
      } catch {}

      let companionToolBlock = '';
      if (settingsStore.tools?.enableToolCalling) {
        const { resolveEnabledTools, isCompanionToolAllowed, buildToolCapabilitiesPrompt } = await import('../tools/registry');
        const allowedIds = resolveEnabledTools().filter((id) => isCompanionToolAllowed(id));
        companionToolBlock = buildToolCapabilitiesPrompt(allowedIds) || '';
      }


      let turns = chatStore.buildPromptHistory();
      if (opts?.light && turns.length > 4) turns = turns.slice(-4);
      if (turns.length === 0 && session?.chat_content) {
        const sorted = (Object.values(session.chat_content) as any[]).sort(compareShardMessages);
        for (const m of sorted) {
          const text = stripReasoningForPrompt(
            m.variants?.find((v: any) => v.variant_id === m.current_variant_id)?.text ??
            m.variants?.[0]?.text ??
            m.text ??
            ''
          ).trim();
          if (!text) continue;
          turns.push({
            role: m.is_user ? 'user' : 'assistant',
            content: text,
            seq: Number(m.sequence_number) || undefined,
          });
        }
      }


      const userData: any = (settingsStore as any).userData;
      const llm: any = (settingsStore as any).localLlm;
      const companionContext = resolveContextSize({
        configured: llm?.contextSize,
        modelMaxContext: llm?.breakdown?.max_context ?? llm?.max_context,
        fallback: CHAT_CONTEXT_FALLBACK_TOKENS,
      });
      const companionMaxOutput =
        Number(llm?.maxTokens) > 0 ? Number(llm.maxTokens) : CHAT_DEFAULT_MAX_TOKENS;
      const enginePersonas = chatStore.resolveEnginePersonas(shard, userData);
      const imageAttachments: ImageAttachment[] | undefined = opts?.screenshot ? [{
        mime: opts.screenshot.dataUrl.startsWith('data:')
          ? (opts.screenshot.dataUrl.match(/^data:([^;]+);/)?.[1] || 'image/jpeg')
          : 'image/jpeg',
        b64: opts.screenshot.dataUrl.includes('base64,')
          ? opts.screenshot.dataUrl.split('base64,')[1]
          : opts.screenshot.dataUrl,
      }] : undefined;

      const assembled = buildAssembledPrompt({
        characterName: char.name,
        userName: personaName,
        userDescription: chatStore.activePersona?.description || '',
        characterInformation: shard?.character_information || `${char.personality || ''}\n${char.scenario || ''}`,
        characterTitle: shard?.character_title || '',
        systemPrompt: String((shard as any)?.system_prompt || shard?.selected_system_prompt_preset || ''),
        scenario: char.scenario || '',
        selectedPresetId: settingsStore.resolveSystemPromptPreset(shard?.selected_system_prompt_preset),
        selectedPersonaId: enginePersonas.selectedPersonaId,
        selectedLorebooks: opts?.light
          ? []
          : (shard?.selected_lorebooks?.length
            ? shard.selected_lorebooks
            : (shard?.selected_lorebook ? [shard.selected_lorebook] : [])),
        legacySelectedLorebook: opts?.light ? undefined : shard?.selected_lorebook,
        personas: enginePersonas.personasMap,
        presets: userData?.presets || {},
        globalAuthorNotes: userData?.author_notes || '',
        chatAuthorNote: session?.author_notes && typeof session.author_notes === 'object'
          ? { content: session.author_notes.content || '', depth: session.author_notes.depth ?? 3 }
          : null,
        sowVariables: shard?.sow_variables || [],
        variablesState: session?.variables_state || {},
        summaryText: session?.summary_text || '',
        summaryCoverageSeq: Number(session?.last_summarized_sequence) || 0,
        history: turns,
        pendingUserText: clean,
        imageAttachments,
        lorebooks: userData?.lorebooks || {},
        directorNote: '',
        extraSystemBlocks: memoryBlocks,
        toolSystemBlock: companionToolBlock,
        contextSize: companionContext.tokens,
        responseReserve: computeResponseReserve(
          companionContext.tokens,
          companionMaxOutput,
          chatStore.observedReplyTokens,
        ),
        maxOutputTokens: companionMaxOutput,
        providerStyle: providerStyleFor(activeProvider),
      });

      try {
        await Promise.race([
          chatStore.rerankActivatedLore(assembled, clean),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 15000)),
        ]);
      } catch {}

      this.speechBubbleText = '';
      this.thoughtBubbleText = '';
      let fullText = '';
      let fullThought = '';

      const result = await (async () => {
        try {
          return await chatSendWithTools(
            assembled.messages as any,
            snapshot,
            {
              sessionId: `sow_${char.name}_${cid}`,
              signal,
              onText: (_delta, full) => {
                fullText = full;
                const display = stripPartialStateTag(full);
                this.speechBubbleText = display;
                this.voiceLine = display;
                const earlyEmo = extractEmotionTag(display);
                if (earlyEmo.emotion && earlyEmo.emotion !== this.currentEmotion) {
                  const emoStr = earlyEmo.emotion.toLowerCase();
                  this.currentEmotion = emoStr;
                  const mapped = CANONICAL_TO_MOOD[emoStr];
                  if (mapped) this.setMoodHysteresis(mapped);
                  else if ((COMPANION_MOODS as readonly string[]).includes(emoStr as CompanionMood)) {
                    this.setMoodHysteresis(emoStr as CompanionMood);
                  }
                }
              },
              onThought: (_delta, full) => {
                fullThought = full;
                this.thoughtBubbleText = full;
              },
            },
            {
              approveTool: async (call) => {


                if (this.chainPreApprovedTurnId != null) return true;
                const args = (call.args as Record<string, any>) || {};
                const summary = describeToolCall(call.name, args);
                return await this.requestToolApproval(call.name, args, summary);
              },
              onToolCall: (call) => {
                this.toolChainSteps += 1;
                this.toolChainStep = this.toolChainSteps;
                const args = (call.args as Record<string, any>) || {};
                const summary = describeToolCall(call.name, args);
                this.pushEvent(`tool: ${call.name} (step ${this.toolChainSteps})`);
                this.speechBubbleText = `${summary}...`;
              },
              onToolResult: (rec) => {
                const ok = (rec.result as any)?.ok !== false && !(rec.result as any)?.error;
                this.pushEvent(ok ? `tool ran: ${rec.name}` : `tool error: ${rec.name}`);
              },


              onLongToolLoop: async ({ billedCalls, toolCalls }) => {
                this.pushEvent(
                  `tool loop paused after ${billedCalls} billed calls (${toolCalls} tool calls) — summarizing instead`,
                );
                return false;
              },


              promptTokens: companionPromptTokens(assembled),
            },
          );
        } catch (err) {


          if (opts?.screenshot && looksLikeVisionRejection(err)) {
            try {
              markVisionRejected(activeProvider, (snapshot as any)?.model);
            } catch {}
            this.pushEvent('vision unsupported by this model — retried without image');
            const stripped = stripImagesFromMessages(assembled.messages as any);
            return await chatSendWithTools(
              stripped as any,
              snapshot,
              {
                sessionId: `sow_${char.name}_${cid}`,
                signal,
                onText: (_d, full) => {
                  fullText = full;
                  this.speechBubbleText = stripPartialStateTag(full);
                  this.voiceLine = this.speechBubbleText;
                },
                onThought: (_d, full) => {
                  fullThought = full;
                  this.thoughtBubbleText = full;
                },
              },
              {
                approveTool: async (call) => {


                  if (this.chainPreApprovedTurnId != null) return true;
                  const args = (call.args as Record<string, any>) || {};
                  return await this.requestToolApproval(call.name, args, describeToolCall(call.name, args));
                },
                promptTokens: companionPromptTokens(assembled),
                onLongToolLoop: async ({ billedCalls, toolCalls }) => {
                  this.pushEvent(
                    `tool loop paused after ${billedCalls} billed calls (${toolCalls} tool calls) — summarizing instead`,
                  );
                  return false;
                },
              },
            );
          }
          throw err;
        }
      })();



      if (genAtEntry !== this.sessionGeneration) return;

      const speech = result.text || fullText;
      let thought = result.thought || fullThought;
      let cleanSpeech = stripStateUpdateTags(speech);
      try {
        const reparsed = extractThinkingBlock(cleanSpeech);
        if (reparsed.thought && !thought.includes(reparsed.thought)) {
          thought = thought ? `${thought}\n\n${reparsed.thought}` : reparsed.thought;
        }
        cleanSpeech = reparsed.cleanText;
      } catch {}

      if (cleanSpeech.trim()) {


        if (opts?.suppressSpeech) {
          this.rememberThought(cleanSpeech.slice(0, 400), 'inner_thought');
          this.thoughtBubbleText = cleanSpeech.slice(0, 400);
          this.pushEvent('mind: stayed quiet (gated)');
          setTimeout(() => {
            this.thoughtBubbleText = '';
          }, 6000);
        } else {
        const emoResolved = await chatStore.resolveEmotion(cleanSpeech);
        const emotionToSet = (emoResolved.emotion || 'neutral').toLowerCase();
        this.currentEmotion = emotionToSet;
        const mappedMood = CANONICAL_TO_MOOD[emotionToSet];
        if (mappedMood) {
          this.setMoodHysteresis(mappedMood);
        } else if ((COMPANION_MOODS as readonly string[]).includes(emotionToSet as CompanionMood)) {
          this.setMoodHysteresis(emotionToSet as CompanionMood);
        }


        this.enqueueTurnSpeech(cleanSpeech, emotionToSet);
        this.nudgeAffect(0.10, 0.05);
        this.syncSleepState();
        this.pushEvent(`spoke: ${cleanSpeech.slice(0, 80)}`);


        if (opts?.screenshot) {
          this.rememberVisionEpisode(cleanSpeech.slice(0, 240));
        }



        if (Array.isArray(shard?.sow_variables) && shard.sow_variables.length > 0) {
          try {
            const evalResult = await evaluateVariableTurn({
              characterName: char.name,
              userName: personaName,
              sowVariables: shard.sow_variables,
              currentState: session?.variables_state || {},
              userMessage: clean,
              characterResponse: cleanSpeech,
              recentHistory: '',
              activeProviderSnapshot: snapshot,
              signal,
            });
            if (evalResult.updates && Object.keys(evalResult.updates).length > 0 && session) {
              session.variables_state = { ...(session.variables_state || {}), ...evalResult.updates };
              await charactersStore.saveActiveShard();
            }
          } catch (err) {
            console.warn('[CompanionStore] variable eval error:', err);
          }
        }





        }
      }
    } catch (err: any) {
      const message = String(err?.message || err || 'unknown error');
      if (message !== 'ABORTED') {
        if (isTransientNetworkError(err)) {
          appLogger.warn(
            'companion',
            `runCompanionTurn: provider unreachable${opts?.ephemeralTurn ? ' (background turn skipped)' : ''}: ${message.slice(0, 300)}`,
          );
        } else {
          console.warn('[CompanionStore] runCompanionTurn error:', err);
        }
        this.pushEvent(`error: ${message.slice(0, 80)}`);
      }
    } finally {



      if (this.turnSeq === turnId) {
        this.endToolChain();
        this.thinking = false;
        this.turnAbortController = null;
        if (this.chainPreApprovedTurnId === turnId) this.chainPreApprovedTurnId = null;
      }
    }
  }

  async speakNow(): Promise<void> {
    this.wakeUp();
    const prompt = companionPrompts.proactivePrompt;
    const directive = companionPrompts.proactiveDirective;
    await this.runCompanionTurn(prompt, {
      systemDirective: directive,
      ephemeralTurn: true,
    });
  }

  async recallMind(): Promise<void> {
    this.wakeUp();
    const thoughts = companionScratchpad.toPromptBlock();
    const prompt = companionPrompts.wanderingPrompt(thoughts);
    const directive = companionPrompts.wanderingDirective;
    await this.runCompanionTurn(prompt, {
      systemDirective: directive,
      ephemeralTurn: true,
    });
  }

  async analyzeClipboard(): Promise<CompanionQuickActionResult> {
    const rt = i18n.pick(companionRuntimeRu, companionRuntimeEn);
    this.wakeUp();
    this.thinking = true;
    this.speechBubbleText = overlayStatus('statusReadingClipboard');

    const { executeTool, isCompanionToolAllowed, describeToolCall } = await import('../tools/registry');
    if (!isCompanionToolAllowed('read_clipboard')) {
      this.thinking = false;
      this.speechBubbleText = rt.clipboardOff;
      return 'failed';
    }
    const approved = await this.requestToolApproval(
      'read_clipboard',
      {},
      describeToolCall('read_clipboard', {}),
    );
    if (!approved) {
      this.thinking = false;
      this.speechBubbleText = rt.clipboardDeclined;
      return 'failed';
    }
    let result: any;
    try {

      result = await executeTool('read_clipboard', {}, { approved: true });
    } catch {
      this.thinking = false;
      this.speechBubbleText = rt.clipboardReadFailed;
      this.emitEvent('tool.result', 'read_clipboard failed');
      return 'failed';
    }
    if (result?.error) {
      this.thinking = false;
      const code = String(result.error || '');
      if (code.includes('APPROVAL') || code.includes('PERMISSION_DENIED')) {
        this.speechBubbleText = rt.clipboardApproval;
        this.emitEvent('tool.result', 'read_clipboard denied/approval');
        return 'failed';
      }
      if (code.includes('INVALID_ARGS')) {
        this.speechBubbleText = rt.clipboardReadFailed;
        this.emitEvent('tool.result', 'read_clipboard failed');
        return 'failed';
      }

      this.speechBubbleText = rt.clipboardBusy;
      this.emitEvent('tool.result', `read_clipboard failed: ${code}`);
      return 'failed';
    }
    const raw = typeof result?.result === 'string' ? result.result : String(result?.result ?? '');
    if (!raw.trim()) {
      this.thinking = false;
      this.speechBubbleText = overlayStatus('statusClipboardEmpty');
      this.emitEvent('tool.result', 'clipboard was empty');
      return 'empty';
    }

    const screenedFull = this.filterPrivacy(raw);
    let screened = redactSecretShapedTokens(screenedFull.sanitizedText);
    const TRUNC = 800;
    let truncatedNote = '';
    if (screened.length > TRUNC) {
      screened = screened.slice(0, TRUNC);
      truncatedNote = rt.truncatedNote;
    }
    const prompt = companionPrompts.clipboardPrompt(screened, truncatedNote);
    const directive = companionPrompts.clipboardDirective;
    await this.runCompanionTurn(prompt, {
      systemDirective: directive,
      ephemeralTurn: true,
    });
    return 'ok';
  }

  async greet(): Promise<void> {
    if (this.isSleeping) return;
    if (Date.now() - this.lastSpokeTimestamp < 120_000) return;


    try {
      if (!(await this.isPetWindowOpen())) return;
    } catch {
      return;
    }
    const hour = new Date().getHours();
    const period =
      hour >= 5 && hour < 12
        ? 'morning'
        : hour >= 12 && hour < 18
          ? 'afternoon'
          : hour >= 18 && hour < 23
            ? 'evening'
            : 'late night';
    const prompt = companionPrompts.greetingPrompt(period);
    await this.runCompanionTurn(prompt);
  }

  private userSaidQueue: Promise<void> = Promise.resolve();






  async userSaid(text: string, opts?: { fromVoice?: boolean }): Promise<void> {
    const run = this.userSaidQueue.then(() => this.userSaidInner(text, opts));
    this.userSaidQueue = run.catch(() => {});
    await run;
  }

  private async userSaidInner(text: string, opts?: { fromVoice?: boolean }): Promise<void> {
    const clean = String(text || '').trim().slice(0, 500);
    if (!clean) return;



    let voiceAddressChecked = false;
    if (opts?.fromVoice) {
      try {
        const charName: string = (this.activeCharacter as any)?.name || '';
        if (charName) {
          const cfg = companionWake.get(charName);
          if (cfg.mode === 'wake-word' && cfg.phrases.length > 0) {
            let aliases: string[] = [];
            try {
              const a = (settingsStore as any)?.tools?.appAliases;
              if (a && typeof a === 'object') aliases = Object.keys(a as Record<string, string>).slice(0, 20);
            } catch {}
            const check = companionWake.check(clean, charName, aliases);
            if (!check.addressed) {
              this.pushEvent(`wake: ignored voice (not addressed, mode=${cfg.mode})`);
              return;
            }
            this.pushEvent(`wake: voice addressed via "${check.matched}"`);
            voiceAddressChecked = true;
          }
        }
      } catch {}
    }
    this.onUserSpoke();
    this.pushEvent(`user said: ${clean.slice(0, 120)}`);

    try {
      const hit = companionScenarios.match(clean);
      if (hit) {
        this.brainCalls += 1;
        const cv = i18n.pick(ruCompanion, enCompanion).view;
        const startLine = cv.scenarioRunning.replace('{name}', hit.name);
        this.pushEvent(`scenario matched: ${hit.name} (${hit.trigger})`);
        this.speakLine(startLine, 'curious');
        const res = await companionScenarios.run(hit, { speak: (t) => this.speakLine(t, 'warm'), approve: (s) => this.approveScenario(s) });
        let doneLine = res.stepsFailed === 0
          ? cv.scenarioDone.replace('{name}', hit.name).replace('{ok}', String(res.stepsOk)).replace('{total}', String(hit.steps.length))
          : cv.scenarioPartial.replace('{ok}', String(res.stepsOk)).replace('{total}', String(hit.steps.length)).replace('{err}', res.details[0] || '-');
        if (res.stepsFailed === 0 && res.pending.length > 0) {
          doneLine += cv.scPendingNote;
        }
        if (hit.steps.some((s) => s.kind === 'say') && !hasAssignedTts(this.activeCharacter as any)) {
          doneLine += cv.scNoTtsNote;
        }
        this.pushEvent(`scenario done: ${hit.name} ok=${res.stepsOk} fail=${res.stepsFailed}`);
        this.emitEvent('tool.result', `${hit.name}: ${res.stepsOk}/${hit.steps.length}`.slice(0, 120));
        this.speakLine(doneLine, res.stepsFailed === 0 ? 'warm' : 'concerned');
        this.noteEngaged();
        return;
      }
    } catch {}




    if (!voiceAddressChecked) try {
      const charName: string = (this.activeCharacter as any)?.name || '';
      if (charName) {
        const cfg = companionWake.get(charName);
        if (cfg.mode === 'wake-word' && cfg.phrases.length > 0) {
          let aliases: string[] = [];
          try {
            const a = (settingsStore as any)?.tools?.appAliases;
            if (a && typeof a === 'object') aliases = Object.keys(a as Record<string, string>).slice(0, 20);
          } catch {}
          const check = companionWake.check(clean, charName, aliases);
          if (!check.addressed) {
            this.pushEvent(`wake: ignored (not addressed, mode=${cfg.mode})`);
            return;
          }
          this.pushEvent(`wake: addressed via "${check.matched}"`);
        }
      }
    } catch {}

    try {
      const entry = companionReminders.addParsed(clean, {
        source: opts?.fromVoice ? 'voice' : 'chat',
      });
      if (entry) {
        this.brainCalls += 1;
        const dueDate = new Date(entry.dueAt);
        const sameYear = dueDate.getFullYear() === new Date().getFullYear();
        const when = dueDate.toLocaleString(
          i18n.localeTag,
          sameYear
            ? { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }
            : { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short', year: 'numeric' },
        );
        const rt = i18n.pick(companionRuntimeRu, companionRuntimeEn);
        const confirm = rt.reminderConfirm(entry.text, when, entry.repeat === 'daily');
        this.pushEvent(`reminder set: ${entry.text} @${new Date(entry.dueAt).toISOString()}`);
        this.speakLine(confirm, 'warm');
        this.noteEngaged();
        return;
      }
    } catch {}
    this.brainCalls += 1;




    const orderedDirective = detectOrderedToolDirective(clean);
    if (!orderedDirective) {
      await this.runCompanionTurn(clean, opts);
      return;
    }
    let chainApproved = false;





    if (!this.requireApprovalForEveryAction()) {
      this.pushEvent('chain auto (approval switch off) — per-step gates remain');
    } else {
      try {
        chainApproved = await this.requestToolApproval(
          'chain',
          { request: clean.slice(0, 200) },
          clean.slice(0, 200),
        );
      } catch {
        chainApproved = false;
      }
      this.pushEvent(chainApproved ? 'chain approved once for ordered turn' : 'chain approval declined — per-step modals remain');
    }
    await this.runCompanionTurn(clean, {
      ...opts,
      systemDirective: [orderedDirective, chainApproved ? 'Chain approval for this request is already granted — execute all needed steps without pausing for approval.' : null].filter(Boolean).join(' '),
      chainPreApproved: chainApproved,
    });
  }


  listScenarios() {
    try { return companionScenarios.list(); } catch { return []; }
  }


  syncScenarios() {
    try { companionScenarios.sync(); } catch {}
  }



  private async broadcastScenariosChanged(): Promise<void> {
    try {
      if (!isTauri()) return;
      const { emit } = await import('@tauri-apps/api/event');
      await emit('sow_scenarios_changed', { at: Date.now(), scenarios: companionScenarios.list() });
    } catch {}
  }


  applyExternalScenarios(raw: unknown): number {
    try {
      return companionScenarios.replaceAll(raw);
    } catch {
      return 0;
    }
  }

  addScenario(input: { name: string; trigger: string; steps: Array<{ kind: string; value: string; ms?: number }> }) {
    try {
      const entry = companionScenarios.add(input as any);
      this.pushEvent(`scenario added: ${entry.name}`);
      void this.broadcastScenariosChanged();
      return entry;
    } catch { return null; }
  }

  updateScenario(id: string, patch: any): boolean {
    try {
      const ok = companionScenarios.update(id, patch);
      if (ok) void this.broadcastScenariosChanged();
      return ok;
    } catch { return false; }
  }

  removeScenario(id: string): boolean {
    try {
      const ok = companionScenarios.remove(id);
      if (ok) {


        try {
          for (const r of companionReminders.list()) {
            if ((r as any).scenarioId === id) companionReminders.update(r.id, { scenarioId: '' });
          }
        } catch {}
        void this.broadcastScenariosChanged();
      }
      return ok;
    } catch { return false; }
  }

  async runScenario(id: string): Promise<{ ok: boolean; text: string }> {
    const cv = i18n.pick(ruCompanion, enCompanion).view;
    const fail = (text: string) => ({ ok: false, text });
    try {


      this.syncScenarios();
      const found = companionScenarios.list().find((s) => s.id === id);
      if (!found || !found.enabled || found.steps.length === 0) return fail(cv.scNotRunnable);
      this.pushEvent(`scenario manual run: ${found.name}`);
      const needsVoice = found.steps.some((s) => s.kind === 'say');
      const canVoice = hasAssignedTts(this.activeCharacter as any);
      const res = await companionScenarios.run(found, { speak: (t) => this.speakLine(t, 'warm'), approve: (s) => this.approveScenario(s) });
      let text =
        res.stepsFailed === 0
          ? cv.scenarioDone.replace('{name}', found.name).replace('{ok}', String(res.stepsOk)).replace('{total}', String(found.steps.length))
          : cv.scenarioPartial.replace('{ok}', String(res.stepsOk)).replace('{total}', String(found.steps.length)).replace('{err}', res.details[0] || '-');
      if (res.stepsFailed === 0 && res.pending.length > 0) {
        text += cv.scPendingNote;
      }
      if (needsVoice && !canVoice) {
        text += cv.scNoTtsNote;
      }
      this.speakLine(text, res.stepsFailed === 0 ? 'warm' : 'concerned');
      return { ok: res.stepsFailed === 0, text };
    } catch {
      return fail('-');
    }
  }

  exportScenarios(): string {
    try { return companionScenarios.exportJson(); } catch { return '[]'; }
  }

  importScenarios(raw: string) {
    try { return companionScenarios.importJson(raw); } catch { return { imported: 0, skipped: 0 }; }
  }

  getWake(character?: string) {
    try {
      const name = character || (this.activeCharacter as any)?.name || 'default';
      return companionWake.get(name);
    } catch { return { character: 'default', phrases: [], mode: 'name-only' as const }; }
  }

  setWake(character: string, patch: { phrases?: string[]; mode?: 'name-only' | 'wake-word' | 'always' }) {
    try {
      const res = companionWake.set(character, patch);


      void this.broadcastWakeChanged();
      return res;
    } catch { return null; }
  }


  syncWake() {
    try { companionWake.sync(); } catch {}
  }


  private async broadcastWakeChanged(): Promise<void> {
    try {
      if (!isTauri()) return;
      const { emit } = await import('@tauri-apps/api/event');
      await emit('sow_wake_changed', { at: Date.now(), wake: companionWake.snapshot() });
    } catch {}
  }


  applyExternalWake(raw: unknown): number {
    try {
      return companionWake.replaceAll(raw);
    } catch {
      return 0;
    }
  }


  listReminders() {
    try { return companionReminders.list(); } catch { return []; }
  }

  editReminder(id: string, patch: { text?: string; dueAt?: number; scenarioId?: string }): boolean {
    try {
      const ok = companionReminders.update(id, patch);
      if (ok) this.pushEvent('reminder edited');
      return ok;
    } catch { return false; }
  }

  addHudReminder(text: string, dueAt: number, repeat: 'once' | 'daily' = 'once', scenarioId?: string) {
    const entry = companionReminders.add(text, dueAt, { repeat, source: 'hud', scenarioId });
    this.pushEvent(`reminder set: ${entry.text}`);
    return entry;
  }

  cancelReminder(id: string): boolean {
    const ok = companionReminders.cancel(id);
    if (ok) this.pushEvent('reminder cancelled');
    return ok;
  }

  private notifySystem(title: string, body: string): void {
    try {
      if (typeof Notification === 'undefined') return;
      if (Notification.permission === 'granted') {
        new Notification(title, { body: body.slice(0, 180) });
      } else if (Notification.permission === 'default') {
        void Notification.requestPermission();
      }
    } catch {}
  }

  private async checkReminders(): Promise<boolean> {
    let due: ReturnType<typeof companionReminders.due> = [];
    try { due = companionReminders.due(); } catch { return false; }
    if (due.length === 0) return false;



    let firedAny = false;
    for (const first of due.sort((a, b) => a.dueAt - b.dueAt)) {
      try { companionReminders.markFired(first.id); } catch {}

      this.wakeUp({ silent: true });

      const cvr = i18n.pick(ruCompanion, enCompanion).view;
      let handled = false;
      if (first.scenarioId) {
        try {
          const sc = companionScenarios.list().find((s) => s.id === first.scenarioId);
          if (sc && sc.enabled && sc.steps.length > 0) {
            this.pushEvent(`reminder fired with scenario: ${first.text} → ${sc.name}`);
            const res = await companionScenarios.run(sc, { speak: (t) => this.speakLine(t, 'warm'), approve: (s) => this.approveScenario(s) });
            const needsVoice = sc.steps.some((s) => s.kind === 'say');
            const canVoice = hasAssignedTts(this.activeCharacter as any);
            let text = cvr.reminderFiredScenario.replace('{text}', first.text).replace('{name}', sc.name).replace('{ok}', String(res.stepsOk)).replace('{total}', String(sc.steps.length));
            if (needsVoice && !canVoice) text += cvr.scNoTtsNote;
            this.speakLine(text, 'warm');
            if (typeof document !== 'undefined' && document.hidden) {
              this.notifySystem(this.activeCharacter?.name || 'Companion', text);
            }
            this.emitEvent('reminder.fired', first.text.slice(0, 120));
            this.noteEngaged();
            handled = true;
          } else if (sc) {


            try { companionReminders.update(first.id, { scenarioId: '' }); } catch {}
            this.pushEvent(`reminder scenario link dropped: ${first.text}`);
          }
        } catch {}
      }
      if (!handled) {
        const line = cvr.reminderFired.replace('{text}', first.text);
        this.pushEvent(`reminder fired: ${first.text}`);
        this.emitEvent('reminder.fired', first.text.slice(0, 120));
        this.speakLine(line, 'warm');
        if (typeof document !== 'undefined' && document.hidden) {
          this.notifySystem(this.activeCharacter?.name || 'Companion', line);
        }
        this.noteEngaged();
      }
      firedAny = true;
    }
    return firedAny;
  }


  private focusWired = false;

  private ensureFocusWiring(): void {
    if (this.focusWired) return;
    this.focusWired = true;
    try {
      companionFocus.onFinish((kind, cycles) => {
        void this.onFocusPhaseDone(kind, cycles);
      });
    } catch {}
  }

  startFocusSession(minutes = 25, label = ''): void {
    this.ensureFocusWiring();
    this.wakeUp();
    companionFocus.startFocus(minutes, label);
    const rt = i18n.pick(companionRuntimeRu, companionRuntimeEn);
    const msg = rt.focusStart(minutes, label);
    this.pushEvent(`focus started: ${minutes}m ${label}`.slice(0, 120));
    this.setMoodHysteresis('curious');
    this.speakLine(msg, 'curious');
  }

  stopFocusSession(): void {
    const was = companionFocus.phase;
    companionFocus.stop();
    if (was !== 'idle') {
      this.pushEvent('focus stopped');
      const msg = i18n.pick(companionRuntimeRu, companionRuntimeEn).focusOff;
      this.speakLine(msg, 'neutral');
    }
  }

  private async onFocusPhaseDone(kind: 'focus-done' | 'break-done', cycles: number): Promise<void> {    if (kind === 'focus-done') {
      this.wakeUp();
      this.nudgeAffect(0.18, 0.06);
      this.energy = Math.max(0, this.energy - 0.05);
      try {
        companionScratchpad.add(`Finished focus session #${cycles}${companionFocus.label ? ` (${companionFocus.label})` : ''} — user stayed focused.`, 'inner_thought');
      } catch {}
      const msg = i18n.pick(companionRuntimeRu, companionRuntimeEn).focusDone(cycles);
      this.pushEvent(`focus done #${cycles}`);
      this.speakLine(msg, 'playful');

      try { companionFocus.startBreak(5); } catch {}
    } else {
      this.wakeUp();
      const msg = i18n.pick(companionRuntimeRu, companionRuntimeEn).breakOver;
      this.pushEvent('break done');
      this.speakLine(msg, 'warm');
    }
    this.persist();
  }


  wakeUp(opts?: { silent?: boolean }): void {
    if (!this.isSleeping && !this.isDrowsy) return;
    const wasAsleep = this.isSleeping;
    const sleptMs = this.sleepStartedAt > 0 ? Date.now() - this.sleepStartedAt : 0;
    this.lastUserInteraction = Date.now();
    this.isDrowsy = false;
    this.isSleeping = false;
    this.energy = Math.min(1, this.energy + 0.25);
    this.nudgeAffect(0.10, 0.05);
    this.syncSleepState();
    this.pushEvent('woke up');



    if (wasAsleep && !opts?.silent && sleptMs >= CompanionStore.MIN_SLEEP_FOR_DREAM_RETELL_MS) {
      this.tellDreamIfDue();
    }
    this.persist();
  }


  async userReturned(): Promise<void> {
    const wasAsleep = this.isSleeping;
    this.wakeUp();
    if (wasAsleep) {
      await this.thinkAndAct('user returned from away');
    }
  }


  goToSleep(): void {
    if (this.isSleeping) return;

    if (this.thinking || this.toolChainSteps > 0 || this.approvalRequest) return;
    this.isSleeping = true;
    this.isDrowsy = false;
    this.energy = 0;
    this.pushEvent('fell asleep');
    this.recalculateMood();
    this.enterSleep('manual');
    this.persist();
  }






  private enterSleep(origin: 'manual' | 'auto'): void {
    this.sleepSessionId += 1;
    this.sleepStartedAt = Date.now();
    this.pushEvent(`fell asleep (${origin})`);
    this.persist();



    if (this.thinking || this.toolChainSteps > 0 || this.approvalRequest) return;
    this.kickDreamJob();
  }


  private kickDreamJob(): void {
    if (this.dreaming) {
      this.dreamPending = true;
      return;
    }
    this.dreaming = true;
    const sessionId = this.sleepSessionId;
    void this.dreamJob(sessionId).finally(() => {
      this.dreaming = false;
      if (this.dreamPending) {
        this.dreamPending = false;


        if (this.sleepSessionId !== sessionId) this.kickDreamJob();
      }
    });
  }






  private async dreamJob(sessionId: number): Promise<void> {
    const genAtEntry = this.sessionGeneration;
    try {
      if (!this.isPetContext()) return;
      const snapshot = this.providerSnapshot();
      if (!snapshot) return;
      const char: any = this.activeCharacter || chatStore.activeCharacter || charactersStore.activeCharacter;
      if (!isUsableShardName(char?.name)) return;
      const charName: string = char.name;
      const shard: any = charactersStore.activeShard;
      const chatId = (chatStore.activeCharacter?.name === charName && chatStore.activeChatId)
        ? chatStore.activeChatId
        : (shard?.current_chat || 'default');
      const lang = i18n.localeCode === 'ru' ? 'Russian' : 'English';



      const built = buildCompanionDayEntry({
        userName: this.playerName,
        charName,
        dialogue: this.recentDialogueLines(20),
        episodes: visionEpisodeStore.list().slice(-16).map((e) => ({
          windowTitle: e.windowTitle,
          caption: e.caption,
        })),
        thoughts: companionScratchpad.list().slice(-12).map((t: any) => String(t?.text || '')),
        budget: { ...DREAM_MATERIAL_BUDGET },
      });




      const consolidate = (async () => {
        try {
          await soulMemoryUpdateAfterResponse(charName, chatId, { force: true });
        } catch (err) {
          console.warn('[Companion] dream consolidation failed:', err);
        }
      })();

      const dream = (async (): Promise<string> => {
        try {
          if (!built) return '';
          const text = await sendSummary(
            [
              { role: 'system', content: buildDreamPrompt(charName, lang as 'Russian' | 'English') },
              { role: 'user', content: built.text },
            ],
            snapshot,
            undefined,
            { maxTokens: 220, temperature: 0.7 },
          );
          return shortenForSpeech(String(text || '').trim(), 300);
        } catch (err) {
          console.warn('[Companion] dream generation failed:', err);
          return '';
        }
      })();

      const [, dreamRes] = await Promise.allSettled([consolidate, dream]);
      const dreamText = dreamRes.status === 'fulfilled' ? dreamRes.value : '';
      if (!dreamText) {
        if (sessionId === this.sleepSessionId && genAtEntry === this.sessionGeneration) {
          this.pushEvent('dream skipped (empty day or no model answer)');
        }
        return;
      }
      if (sessionId !== this.sleepSessionId || genAtEntry !== this.sessionGeneration) return;
      const sleepMinutes = this.sleepStartedAt > 0
        ? Math.max(0, Math.round((Date.now() - this.sleepStartedAt) / 60_000))
        : 0;
      companionDreams.save(dreamText, sleepMinutes);
      this.pushEvent('dream dreamt');
      this.emitEvent('dream.dreamt', dreamText.slice(0, 120));
      this.persist();


      if (!this.isSleeping && !this.isDrowsy) {
        this.tellDreamIfDue();
      }
    } catch (err) {
      console.warn('[Companion] dream job failed:', err);
    }
  }





  private tellDreamIfDue(): void {
    let entry: { text: string; at: number; told: boolean; sleepMinutes: number } | null = null;
    try {
      entry = companionDreams.untold();
    } catch { return; }
    if (!entry) return;
    try {
      companionDreams.markTold();
    } catch {}
    const cv = i18n.pick(ruCompanion, enCompanion).view;
    const sleptMin = this.sleepStartedAt > 0
      ? Math.max(1, Math.round((Date.now() - this.sleepStartedAt) / 60_000))
      : Math.max(1, entry.sleepMinutes || 1);
    const line = sleptMin < CompanionStore.DREAM_SHORT_SLEEP_MIN
      ? cv.dreamRetellShort.replace('{m}', String(sleptMin)).replace('{dream}', entry.text)
      : cv.dreamRetellLong.replace('{dream}', entry.text);
    this.speakLine(line, 'warm');
    this.pushEvent('dream told');
    this.emitEvent('dream.told', entry.text.slice(0, 120));
  }


  becomeDrowsy(): void {
    if (this.isSleeping || this.isDrowsy) return;
    if (this.thinking || this.toolChainSteps > 0 || this.approvalRequest) return;
    this.isDrowsy = true;
  }


  clearDrowsy(): void {
    this.isDrowsy = false;
  }

  private recentDialogueLines(limit = 10): string[] {
    const shard: any = charactersStore.activeShard;
    const cid = (chatStore.activeCharacter?.name === this.activeCharacter?.name && chatStore.activeChatId)
      ? chatStore.activeChatId
      : (shard?.current_chat || 'default');
    const session = shard?.chats?.[cid];
    const content = session?.chat_content;
    if (!content || typeof content !== 'object') return [];
    const sorted = Object.values(content).sort(
      (a: any, b: any) => (a.sequence_number || 0) - (b.sequence_number || 0),
    );
    return sorted
      .slice(-limit)
      .map((m: any) => {
        const author =
          m.author_name ||
          (m.is_user ? this.playerName : this.activeCharacter?.name || 'Companion');
        const text =
          m.variants?.find((v: any) => v.variant_id === m.current_variant_id)?.text ??
          m.variants?.[0]?.text ??
          '';
        return `${author}: ${stripReasoningForPrompt(text).slice(0, 160)}`;
      })
      .filter((s) => s.trim().length > 0);
  }

  async think(trigger: string): Promise<CompanionBrainResult> {
    if (this.thinking) {
      return { decision: { thought: '', action: 'idle' }, fellBackToHeuristic: true, modelError: 'BUSY' };
    }
    this.thinking = true;
    try {
      const now = Date.now();
      let ownThoughts = companionScratchpad.toPromptBlock() || '';
      try {
        const remBlock = companionReminders.toPromptBlock(now);
        if (remBlock) ownThoughts = ownThoughts ? `${ownThoughts}\n${remBlock}` : remBlock;
      } catch {}
      const result = await decideCompanionAction(
        {
          characterName: this.activeCharacter?.name || 'Companion',
          userName: this.playerName,
          characterDescription: this.activeCharacter?.personality,
          energy: this.energy,
          mood: this.mood,
          isSleeping: this.isSleeping,
          lang: i18n.localeCode,
          valence: this.affectValence,
          arousal: this.affectArousal,
          lonely: this.isLonely,
          minutesSinceLastSpeech: this.lastSpokeTimestamp
            ? (now - this.lastSpokeTimestamp) / 60_000
            : Number.POSITIVE_INFINITY,
          minutesSinceLastInteraction: (now - this.lastUserInteraction) / 60_000,



          speakGapMin: this.effectiveSpeakGapMs() / 60_000,
          recentEvents: this.eventLog,
          recentDialogue: this.recentDialogueLines(8),


          trigger: this.withDriveMatch(trigger),
          allowedTools: await this.allowedToolNames(),
          screenshot: this.takePendingScreenshot(),
          toolChain: this.takePendingToolChain(),
          ownThoughts: ownThoughts || undefined,
        },
        this.providerSnapshot(),
        undefined,
      );
      this.brainFallbacks += result.fellBackToHeuristic ? 1 : 0;
      this.brainCalls += 1;
      if (result.fellBackToHeuristic) {
        this.brainLastError = result.modelError || 'unknown';
      } else {
        this.brainLastError = '';
        this.pushEvent(`decided: ${result.decision.action}`);
      }
      return result;
    } finally {
      this.thinking = false;
    }
  }


  private takePendingScreenshot(maxAgeMs = 60_000): { dataUrl: string; width?: number; height?: number; scale?: number; monitor_x?: number; monitor_y?: number; original_width?: number; original_height?: number } | undefined {
    const shot = this.pendingScreenshot;
    if (!shot) return undefined;
    this.pendingScreenshot = null;
    if (Date.now() - shot.at > maxAgeMs) return undefined;
    return { dataUrl: shot.dataUrl, width: shot.width, height: shot.height, scale: shot.scale, monitor_x: shot.monitor_x, monitor_y: shot.monitor_y, original_width: shot.original_width, original_height: shot.original_height };
  }


  private takePendingToolChain(maxAgeMs = 60_000): CompanionToolChain | undefined {
    const pending = this.pendingToolResult;
    if (!pending) return undefined;
    this.pendingToolResult = null;


    if (pending.at && Date.now() - pending.at > maxAgeMs) return undefined;
    return {
      step: this.toolChainSteps,
      maxSteps: COMPANION_MAX_TOOL_STEPS,
      lastTool: pending.tool,
      lastResult: pending.text,
    };
  }


  private providerSnapshot(): ProviderSettingsSnapshot | null {
    try {
      const char: any = this.activeCharacter || chatStore.activeCharacter || charactersStore.activeCharacter;
      const api: any = (settingsStore as any).apiProviders;
      const active = resolveChatProviderFromNames(char?.provider, api?.activeProvider);
      if (!active) return null;
      return chatStore.buildChatSnapshot(active) as ProviderSettingsSnapshot;
    } catch {
      return null;
    }
  }


  pushEvent(text: string): void {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    this.appendEventLog(clean);
    companionEventBus.push({
      type: this.lastEventType,
      detail: clean,
      ts: Date.now(),
      turn: this.voiceTurn,
    });
    persistEventHistory();
  }


  private appendEventLog(clean: string): void {
    this.eventLog.push(clean.slice(0, 120));
    if (this.eventLog.length > 24) this.eventLog.splice(0, this.eventLog.length - 24);
  }


  emitEvent(type: CompanionEventType, detail: string, turn = this.voiceTurn): void {
    this.lastEventType = type;
    const clean = String(detail || '').replace(/\s+/g, ' ').trim();
    if (clean) this.appendEventLog(clean);
    const event: CompanionEvent = { type, detail: clean, ts: Date.now(), turn };
    companionEventBus.push(event);
    persistEventHistory();
    void this.runReactiveRules(event);
  }


  private async runReactiveRules(event: CompanionEvent): Promise<void> {
    try {
      const now = Date.now();
      const snapshot: ReactiveSnapshot = {
        now,
        idleMinutes: (now - this.lastUserInteraction) / 60_000,
        quietMinutes: (now - this.lastSpokeTimestamp) / 60_000,
        energy: this.energy,
        valence: this.affectValence,
        arousal: this.affectArousal,
        lonely: this.isLonely,
        isSleeping: this.isSleeping,
        isDrowsy: this.isDrowsy,
        busy: this.thinking || this.toolChainSteps > 0,
        seenFirstOsEvent: this.seenFirstOsEvent,
        inToolChain: this.toolChainSteps > 0,
      };
      const { effects, fired } = planReactiveEffects(event, snapshot, now);
      if (fired.length === 0) return;
      if (fired.includes('first-look')) this.seenFirstOsEvent = true;

      for (const effect of effects) {
        switch (effect.kind) {
          case 'mood':
            if (!this.isSleeping) this.setMoodHysteresis(effect.mood);
            break;
          case 'affect':
            this.nudgeAffect(effect.delta.valence ?? 0, effect.delta.arousal ?? 0);
            this.recalculateMood();
            break;
          case 'motion':
            await this.playIdleMotion(effect.group);
            break;
          case 'speak':
            await this.speakReactive(effect.line);
            break;
          case 'note':
            this.eventLog.push(`* ${effect.detail}`.slice(0, 120));
            if (this.eventLog.length > 24) this.eventLog.splice(0, this.eventLog.length - 24);
            break;
        }
      }
      this.persist();
    } catch (err) {
      console.warn('[Companion] reactive rules failed:', err);
    }
  }


  private async speakReactive(lineKey: string): Promise<void> {
    if (this.isSleeping || !hasAssignedTts(this.activeCharacter as any)) return;

    if (this.isFocusQuiet()) return;
    if (Date.now() - this.lastSpokeTimestamp < 60_000) return;
    const line = reactiveLine(lineKey);
    if (!line) return;
    this.speakLine(line);
  }


  private isFocusQuiet(): boolean {
    try {
      return companionFocus.isFocusActive();
    } catch {
      return false;
    }
  }


  private motionPlayer: ((group: string, index: number) => Promise<boolean>) | null = null;

  setMotionPlayer(player: ((group: string, index: number) => Promise<boolean>) | null): void {
    this.motionPlayer = player;
  }


  async runMotion(group: string, index = 0): Promise<boolean> {
    try {
      return (await this.motionPlayer?.(group, index)) ?? false;
    } catch {
      return false;
    }
  }


  private async playIdleMotion(group: string): Promise<void> {
    try {
      await this.motionPlayer?.(group, 0);
    } catch {}
  }

  private noteBrainFallback(reason: string): void {
    this.brainFallbacks += 1;
    this.brainLastError = reason;
    this.pushEvent(`model unavailable (${reason})`);
  }


  speakLine(text: string, emotion?: CompanionMood | string): void {
    const normalized = String(text || '').replace(/\s+/g, ' ').trim();
    if (!normalized) return;
    const now = Date.now();

    if (
      (normalized === this.lastSpokenText && now - this.lastSpokenAt < CompanionStore.SPEECH_DEDUP_MS) ||
      this.speechQueue.some((q) => q.text === normalized)
    ) {
      this.pushEvent('speech deduped (repeat)');
      return;
    }
    this.speechQueue.push({ text: normalized, emotion, energyCost: 0.02 });
    this.pumpSpeech();
  }







  private enqueueTurnSpeech(text: string, emotion?: CompanionMood | string): void {
    const normalized = String(text || '').replace(/\s+/g, ' ').trim();
    if (!normalized) return;
    const now = Date.now();
    if (
      (normalized === this.lastSpokenText && now - this.lastSpokenAt < CompanionStore.SPEECH_DEDUP_MS) ||
      this.speechQueue.some((q) => q.text === normalized)
    ) {
      this.pushEvent('speech deduped (repeat turn line)');
      return;
    }
    this.speechQueue.push({ text: normalized, emotion, energyCost: 0.015, noDedup: true });
    this.pumpSpeech();
  }


  private speechDisplayMs(text: string): number {
    return Math.max(4500, Math.min(8500, text.length * 80));
  }

  private pumpSpeech(): void {


    if (this.speechActiveLine) {
      this.armSpeechPump(this.speechDisplayMs(this.lastSpokenText));
      return;
    }
    const next = this.speechQueue.shift();
    if (!next) return;
    this.speechActiveLine = true;
    this.emitSpeech(next.text, next.emotion, next.energyCost);
    this.armSpeechPump(this.speechDisplayMs(next.text));
  }

  private armSpeechPump(ms: number): void {
    if (this.speechPumpTimer) return;
    this.speechPumpTimer = setTimeout(() => {
      this.speechPumpTimer = null;
      this.speechActiveLine = false;
      this.pumpSpeech();
    }, ms);
  }

  private clearSpeechQueue(): void {
    this.speechQueue = [];
    this.speechActiveLine = false;
    if (this.speechPumpTimer) clearTimeout(this.speechPumpTimer);
    this.speechPumpTimer = null;
    if (this.speechBubbleTimer) clearTimeout(this.speechBubbleTimer);
    this.speechBubbleTimer = null;
  }

  private emitSpeech(text: string, emotion?: CompanionMood | string, energyCost = 0.02): void {
    const raw = String(text || '').trim();
    if (!raw) return;
    const screened = this.filterPrivacy(raw);
    if (!screened.sanitizedText) return;
    this.speechBubbleText = screened.sanitizedText;
    this.voiceLine = screened.sanitizedText;
    this.voiceSeq++;
    this.lastSpokenText = screened.sanitizedText;
    this.lastSpokenAt = Date.now();
    this.lastSpokeTimestamp = Date.now();
    this.energy = Math.max(0.0, this.energy - energyCost);
    if (emotion) {
      const emoStr = String(emotion).toLowerCase();
      this.currentEmotion = emoStr;
      const mapped = CANONICAL_TO_MOOD[emoStr];
      if (mapped) this.setMoodHysteresis(mapped);
      else if ((COMPANION_MOODS as readonly string[]).includes(emotion as CompanionMood)) {
        this.setMoodHysteresis(emotion as CompanionMood);
      }
    }
    this.pushEvent(`spoke${screened.isSensitive ? ' (privacy-filtered)' : ''}`);
    const char: any = this.activeCharacter;
    const msgId = `msg-${Date.now()}-ai`;
    const charName = isUsableShardName(char?.name) ? char.name : 'Waifu';
    const ts = Date.now();
    if (isUsableShardName(char?.name)) {
      const cid = (chatStore.activeCharacter?.name === char.name && chatStore.activeChatId)
        ? chatStore.activeChatId
        : (charactersStore.activeShard?.current_chat || 'default');
      void charactersStore
        .appendMessageToActiveShard({
          messageId: msgId,
          authorName: charName,
          isUser: false,
          text: screened.sanitizedText,
          emotion: (emotion as string) || undefined,
          timestamp: ts,
          charName: char.name,
          chatId: cid,
          extra: { source: 'companion' },
        })
        .catch((err) => console.warn('[CompanionStore] append companion speech failed:', err));
      try {
        chatStore.appendExternalMessage({
          messageId: msgId,
          authorName: charName,
          isUser: false,
          text: screened.sanitizedText,
          emotion: (emotion as string) || undefined,
          timestamp: ts,
          charName: char.name,
          chatId: cid,
        });
      } catch {}
    }
    this.persist();

    if (this.speechBubbleTimer) clearTimeout(this.speechBubbleTimer);
    this.speechBubbleTimer = setTimeout(() => {
      this.speechBubbleText = '';
    }, 8000);
  }


  triggerProactiveAction(payload: CompanionDecisionPayload): void | Promise<void> {
    const { score, matched } = this.driveRelevance();
    if (payload.action === 'speak' && payload.spoken_response) {
      this.traceDecision({
        trigger: 'proactive',
        gate: 'llm-decision',
        relevance: score,
        driveMatched: matched,
        action: 'speak',
        spoke: true,
      });
      this.speakLine(payload.spoken_response, payload.emotion);
    } else if (payload.action === 'inner_thought' && payload.inner_thought_text) {
      const screened = this.filterPrivacy(payload.inner_thought_text);
      this.thoughtBubbleText = screened.sanitizedText;
      this.energy = Math.max(0.0, this.energy - 0.01);
      this.rememberThought(screened.sanitizedText, 'inner_thought');
      this.emitEvent('reactive.echo', 'thought');
      this.persist();
      setTimeout(() => {
        this.thoughtBubbleText = '';
      }, 6000);
    } else if (payload.action === 'micro_react' && payload.emotion) {
      this.setMoodHysteresis(payload.emotion);
      this.pushEvent(`reacted: ${payload.emotion}`);
      this.persist();
    } else if (payload.action === 'idle') {
      this.traceDecision({
        trigger: 'proactive',
        gate: 'llm-decision',
        relevance: score,
        driveMatched: matched,
        action: 'idle',
        spoke: false,
      });
      this.pushEvent('stayed quiet');
    } else if (payload.action === 'use_tool' && payload.tool_name) {
      return this.runToolChain({
        name: payload.tool_name,
        args: payload.tool_args || {},
      });
    }
  }
}

export const companionStore = new CompanionStore();
