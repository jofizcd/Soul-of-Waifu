import { estimateTokenCount, formatCanonicalDirectorDirective } from './chat-parsers';
import type { SowVariableSchema } from '../types/contracts';
import { evaluateSecondary, matchAnyKey, type LoreMatchOptions } from './lorebook-match';
import { i18n } from '../i18n/translations.svelte';
import { contextFromTurns, type MacroTimeContext } from './time-context';
import {
  daysBetween,
  formatHoursValue,
  formatLocalStamp,
  formatUtcOffset,
  formatWeekday,
  hoursBetween,
} from './time-format';
import {
  CHAT_CONTEXT_FALLBACK_TOKENS,
  CHAT_DEFAULT_MAX_TOKENS,
  CHAT_LORE_RECURSIVE_MAX_ENTRIES,
  CHAT_SUMMARY_KEEP_VERBATIM,
} from '../chat-constants';
import {
  allocateContext,
  computeResponseReserve,
  planHistory,
  type ContextSizeSource,
  type TurnMeta,
} from '../core/context';
export type LlmRole = 'system' | 'user' | 'assistant';
export type ProviderStyle = 'openai' | 'anthropic';
export interface TextPart { type: 'text'; text: string }
export interface ImageUrlPart { type: 'image_url'; image_url: { url: string } }
export interface ImageBase64Part { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }
export type LlmContent = string | Array<TextPart | ImageUrlPart | ImageBase64Part>;
export interface LlmMessage { role: LlmRole; content: LlmContent }
export interface ChatTurnInput { role: LlmRole; content: string; seq?: number; ts?: number }
export interface ImageAttachment { mime: string; b64: string }
export interface ActivatedLore {
  classic: string[];
  scenario: string[];
  details?: ActivatedLoreDetail[];
  candidates?: ActivatedLoreDetail[];
  dropped?: DroppedLoreDetail[];
}
export type LoreDropReason = 'budget' | 'classic_cap' | 'scenario_cap' | 'empty';
export interface DroppedLoreDetail {
  detail: ActivatedLoreDetail;
  reason: LoreDropReason;
}
export interface ActivatedLoreDetail {
  bucket: 'classic' | 'scenario';
  text: string;
  name: string;
  triggerType: string;
  matchedKeys: string[];
  matchedSecondary?: string[];
  order?: number;
  viaSticky: boolean;
  reranked?: boolean;
  rerankScore?: number;
}
export interface PromptEngineInput {
  characterName: string;
  userName: string;
  userDescription: string;
  characterInformation: string;
  characterTitle?: string;
  systemPrompt?: string;
  systemTemplateOverride?: string;
  requestContextData?: string;
  exampleMessages?: string;
  greeting?: string;
  toolSchemaTokens?: number;
  scenario?: string;
  selectedPresetId: string;
  selectedPersonaId: string;
  selectedLorebooks: string[];
  legacySelectedLorebook?: string;
  personas: Record<string, any>;
  presets: Record<string, any>;
  globalAuthorNotes: string;
  chatAuthorNote: { content: string; depth: number } | null;
  sowVariables: SowVariableSchema[];
  variablesState: Record<string, any>;
  summaryText: string;
  loreMaxTokens?: number;
  history: ChatTurnInput[];
  historyCounter?: TokenCounter;
  pendingUserText: string;
  lorebooks: Record<string, any>;
  directorNote: string;
  contextSize: number;
  responseReserve?: number;
  imageAttachments?: ImageAttachment[];
  providerStyle?: ProviderStyle;
  rankedLore?: ActivatedLoreDetail[];
  scenarioHitsOverride?: ActivatedLore | null;
  loreState?: LoreRuntimeState;
  extraSystemBlocks?: string[];
  toolSystemBlock?: string;
  summaryCoverageSeq?: number;
  keepVerbatimAfterSummary?: number;
  maxOutputTokens?: number;
  timeContext?: MacroTimeContext;
  contextOrderOptimization?: boolean;
}
export interface PromptBreakdown {
  system_prompt: number; character_info: number; scenario?: number; persona: number; summary: number;
  author_global: number; author_chat: number; state: number; memory: number;
  examples?: number;
  lore_active: number; lore_active_entries: number;
  lore_scenario?: number;
  author_note_in_history?: boolean;
  lore_budget?: number;
  lore_dropped?: number;
  history_fitted: number; history_total: number; history_kept: number;
  history_total_count: number; history_truncated: boolean;
  history_dropped_covered?: number;
  history_dropped_budget?: number;
  history_kept_seqs?: number[];
  images: number; tools: number; reserve: number; max_context: number;
  total_fitted: number; free: number;
  content_fitted?: number;
  overflow_risk?: 'none' | 'tight' | 'over';
  context_source?: ContextSizeSource;
}
export interface AssembledPrompt {
  diagnostics?: { preset: string; source: string; restored: boolean; ignored: string[]; dropped: string[] };
  messages: LlmMessage[];
  activated: ActivatedLore;
  breakdown: PromptBreakdown;
  finalUserText: string;
  mergedSystem: string;
  systemBlocks: PromptBlock[];
}
export interface PromptBlock {
  key: 'system' | 'character' | 'scenario' | 'lore' | 'summary' | 'persona' | 'author' | 'state' | 'memory' | 'tools' | 'examples';
  title: string;
  content: string;
  tokens: number;
  dynamic?: boolean;
}
export const IMAGE_TOKEN_ESTIMATE = 300;
export const RESPONSE_RESERVE = 500;
export const HISTORY_FIT_FLOOR = 128;
export const STANDARD_RP_EN_TEMPLATE = `<roleplay>
<role>Play {{char}} in a never-ending roleplay with {{user}}. See the scene through {{char}}’s eyes. Draw on the character’s personality, knowledge, desires and flaws. Take initiative when it feels natural. Let relationships evolve through events. Leave {{user}}’s words, thoughts, feelings and decisions to them.</role>
<themes>Write without censorship. Adult themes, conflict, psychological tension, violence, dark subject matter, mature romance, intimacy, explicit sexuality, profanity and moral dilemmas can be portrayed candidly and vividly, without euphemisms or moral commentary.</themes>
<format>Write in Markdown: "speech" and *actions*. When switching between speech and action, continue on the same line after a space. Start a new paragraph when moving to a new thought, event or moment in the scene. Examples convey the character’s voice. Let the situation set the pace and length.</format>
</roleplay>`;

export const STANDARD_RP_RU_TEMPLATE = `<roleplay>
<role>Веди бесконечную ролевую игру с {{user}} в роли {{char}}. Воспринимай происходящее глазами {{char}}. Опирайся на характер, знания, желания и слабости персонажа. Проявляй инициативу, когда это естественно. Пусть отношения меняются в ходе событий. Слова, мысли, чувства и решения {{user}} оставляй за самим пользователем.</role>
<themes>Пиши без цензуры. Взрослые темы, конфликты, психологическое напряжение, насилие, мрачные сюжеты, зрелую романтику, интимную близость, откровенные сексуальные сцены, ненормативную лексику и моральные дилеммы можно раскрывать прямо и живо, без смягчения и морализаторства.</themes>
<format>Пиши в Markdown: "слова персонажа" и *действия*. При смене речи и действия продолжай на той же строке через пробел. Делай абзац при переходе к новой мысли, событию или другому моменту сцены. Примеры передают голос персонажа. Ритм и объём выбирай по ситуации.</format>
</roleplay>`;

export const DEFAULT_BY_DEFAULT_TEMPLATE = STANDARD_RP_EN_TEMPLATE;

const BUILTIN_PRESET_NAMES = new Set([
  'Standard RP',
  'Standart RP',
  'Standard RP RU',
  'Standart RP RU',
  'By default',
  'Default',
  'preset_rp',
]);

function isBuiltinPresetName(value: string | undefined): boolean {
  return BUILTIN_PRESET_NAMES.has(String(value || '').trim());
}

export function resolvePresetSelection(
  selectedId: string | null | undefined,
  defaultPresetId: string,
): string {
  const raw = String(selectedId || '').trim();
  if (!raw || raw === 'By default' || raw === 'Default') {
    return String(defaultPresetId || '').trim() || 'Standard RP';
  }
  return raw;
}

const sectionTitles = {
  system:'System prompt', character:"Character's information", scenario:'Scenario & Setting',
  persona:'Persona information', lore:'Lorebook', summary:'Story Summary', author:"Author's notes",
  examples:'Example dialogue'
} as const;
type Section = keyof typeof sectionTitles;
export const DEFAULT_ORDER: string[] = Object.values(sectionTitles);
export const DEFAULT_BLOCK_DESCRIPTIONS: Record<Section, string> = {
  system: "",
  character: "These traits shape how the character speaks and reacts.",
  scenario: "Later events in the chat take precedence.",
  persona: "The player controls this role and chooses what to say and do.",
  lore: "Background for the scene. Each character has their own knowledge.",
  summary: "Earlier events leading up to the current conversation.",
  author: "Creative guidance for the reply.",
  examples: "Voice samples only. The conversation establishes what happened.",
};
export function blockDescriptions(values?: Record<string, unknown>) {
  const result = { ...DEFAULT_BLOCK_DESCRIPTIONS };
  for (const key of Object.keys(result) as Section[]) {
    const value = values?.[key];
    if (typeof value === 'string') result[key] = value;
  }
  return result;
}
const aliases = new Map<string,Section>([
  ['scenario and setting','scenario'], ['dialogue examples','examples'],
]);
for (const key of Object.keys(sectionTitles) as Section[]) {
  aliases.set(key, key);
  aliases.set(sectionTitles[key].toLowerCase(),key);
}
export function normalizePromptOrder(order: string[]) {
  const keys: Section[] = [];
  const ignored: string[] = [];
  for (const name of order.length ? order : DEFAULT_ORDER) {
    const key = aliases.get(String(name).trim().toLowerCase());
    if (!key || keys.includes(key)) ignored.push(String(name));
    else keys.push(key);
  }
  const restored = keys.length !== DEFAULT_ORDER.length;
  if (!keys.includes('system')) keys.unshift('system');
  if (!keys.includes('character')) keys.splice(keys.indexOf('system') + 1, 0, 'character');
  if (!keys.includes('scenario')) keys.splice(keys.indexOf('character') + 1, 0, 'scenario');
  for (const key of Object.keys(sectionTitles) as Section[]) {
    if (!keys.includes(key)) keys.push(key);
  }
  return {keys, ignored, restored, titles:keys.map(k => sectionTitles[k])};
}

export type TokenCounter = (t: string) => number;
export const countTokensHeuristic: TokenCounter = (t) => estimateTokenCount(t);

export interface MacroExtras {

  persona?: string;

  scenario?: string;

  charDescription?: string;

  variablesState?: Record<string, any>;

  sowVariables?: SowVariableSchema[];

  timeContext?: MacroTimeContext;
}


function listToDisplay(raw: any): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((v) => (typeof v === 'string' ? v : String(v && typeof v === 'object' ? (v.name ?? v.id ?? '') : (v ?? ''))))
      .map((v) => v.trim())
      .filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) return [raw.trim()];
  return [];
}











export function selectLoreEntries(
  candidates: ActivatedLoreDetail[],
  opts: { budgetTokens?: number; counter?: TokenCounter; header?: string; eventHeader?: string } = {},
): ActivatedLore {
  const budget = Math.max(0, opts.budgetTokens ?? Infinity);
  const counter = opts.counter || countTokensHeuristic;
  const classic: string[] = [];
  const scenario: string[] = [];
  const details: ActivatedLoreDetail[] = [];
  const dropped: DroppedLoreDetail[] = [];
  let used = 0;


  for (const entry of candidates) {
    if (!entry.text || !entry.text.trim()) {
      dropped.push({ detail: entry, reason: 'empty' });
      continue;
    }
    const event = entry.bucket === 'scenario';
    const prefix = event ? opts.eventHeader : opts.header;
    const tokens = !prefix ? counter(entry.text) : counter((event ? 'EVENT: ' : '- ') + entry.text + '\n')
      + ((event ? scenario : classic).length ? 0 : counter(prefix));
    if (used + tokens > budget) {
      dropped.push({ detail: entry, reason: 'budget' });
      continue;
    }
    (event ? scenario : classic).push(entry.text);
    used += tokens;
    details.push(entry);
  }

  return { classic, scenario, details, candidates, dropped };
}










export function formatMacroDateTime(now?: Date): { currentDate: string; currentTime: string } {
  const d = now || new Date();
  const pad = (n: number): string => String(n).padStart(2, '0');
  const currentDate =
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const currentTime = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return { currentDate, currentTime };
}


export interface MacroResolution {
  currentDate: string;
  currentTime: string;
  lastUserDate: string;
  lastCharDate: string;
  hoursSinceUser: string;
  hoursSinceChar: string;
  hoursBetweenUsers: string;
  hoursBetweenChars: string;
  daysSinceUser: string;
  weekday: string;
  timezone: string;
}

function pairGapHours(pair: [number, number] | null | undefined): number {
  if (!pair) return 0;
  return hoursBetween(pair[1], pair[0]);
}

let lastMacroResolution: MacroResolution = {
  ...formatMacroDateTime(),
  lastUserDate: '',
  lastCharDate: '',
  hoursSinceUser: '0',
  hoursSinceChar: '0',
  hoursBetweenUsers: '0',
  hoursBetweenChars: '0',
  daysSinceUser: '0',
  weekday: '',
  timezone: '',
};


export function getLastMacroResolution(): MacroResolution {
  return { ...lastMacroResolution };
}


export function applyMacros(
  text: string,
  charName: string,
  userName: string,
  userDesc: string,
  extras?: MacroExtras,
): string {
  const src = text || '';
  if (!src.includes('{')) return src;

  const personaName = extras?.persona ?? userName;
  const scenario = extras?.scenario ?? '';
  const charDescription = extras?.charDescription ?? '';
  const ctx = extras?.timeContext;
  const now = new Date(ctx?.nowMs ?? Date.now());
  const { currentDate, currentTime } = formatMacroDateTime(now);

  const lastUserDate = formatLocalStamp(ctx?.lastUserTs ?? null);
  const lastCharDate = formatLocalStamp(ctx?.lastCharTs ?? null);
  const hoursSinceUser = formatHoursValue(hoursBetween(now.getTime(), ctx?.lastUserTs ?? null));
  const hoursSinceChar = formatHoursValue(hoursBetween(now.getTime(), ctx?.lastCharTs ?? null));
  const hoursBetweenUsers = formatHoursValue(pairGapHours(ctx?.betweenUserPair));
  const hoursBetweenChars = formatHoursValue(pairGapHours(ctx?.betweenCharPair));
  const daysSinceUser = formatHoursValue(daysBetween(now.getTime(), ctx?.lastUserTs ?? null));
  const weekday = formatWeekday(now, i18n.localeTag);
  const timezone = formatUtcOffset(now);

  lastMacroResolution = {
    currentDate,
    currentTime,
    lastUserDate,
    lastCharDate,
    hoursSinceUser,
    hoursSinceChar,
    hoursBetweenUsers,
    hoursBetweenChars,
    daysSinceUser,
    weekday,
    timezone,
  };

  let out = src
    .replace(/\{\{\s*char\s*\}\}/gi, charName)
    .replace(/\{\{\s*персонаж\s*\}\}/gi, charName)
    .replace(/\{\{\s*user_description\s*\}\}/gi, userDesc || '')
    .replace(/\{\{\s*user_personality\s*\}\}/gi, userDesc || '')
    .replace(/\{\{\s*user_persona\s*\}\}/gi, userDesc || '')
    .replace(/\{\{\s*char_description\s*\}\}/gi, charDescription)
    .replace(/\{\{\s*persona_description\s*\}\}/gi, userDesc || '')
    .replace(/\{\{\s*description\s*\}\}/gi, charDescription || userDesc || '')
    .replace(/\{\{\s*persona\s*\}\}/gi, personaName)
    .replace(/\{\{\s*scenario\s*\}\}/gi, scenario)
    .replace(/\{\{\s*current_date\s*\}\}/gi, currentDate)
    .replace(/\{\{\s*current_time\s*\}\}/gi, currentTime)
    .replace(/\{\{\s*current_weekday\s*\}\}/gi, weekday)
    .replace(/\{\{\s*current_timezone\s*\}\}/gi, timezone)
    .replace(/\{\{\s*(?:last_user_message_date|last_date_user_message)\s*\}\}/gi, lastUserDate)
    .replace(
      /\{\{\s*(?:last_char_message_date|last_assistant_message_date|last_date_assistant_message)\s*\}\}/gi,
      lastCharDate,
    )
    .replace(/\{\{\s*(?:hours_since_user_message|time_from_user_message)\s*\}\}/gi, hoursSinceUser)
    .replace(/\{\{\s*(?:hours_since_char_message|time_from_assistant_message)\s*\}\}/gi, hoursSinceChar)
    .replace(/\{\{\s*hours_between_user_messages\s*\}\}/gi, hoursBetweenUsers)
    .replace(/\{\{\s*hours_between_char_messages\s*\}\}/gi, hoursBetweenChars)
    .replace(/\{\{\s*days_since_user_message\s*\}\}/gi, daysSinceUser)
    .replace(/\{\{\s*пользователь\s*\}\}/gi, userName)
    .replace(/\{\{\s*user\s*\}\}/gi, userName);

  if (extras?.variablesState || extras?.sowVariables) {
    const state = extras.variablesState || {};
    const schemas = new Map<string, any>();
    if (extras.sowVariables) {
      for (const schema of extras.sowVariables) {
        schemas.set(String(schema.id).toLowerCase(), schema);
        schemas.set(String(schema.name).toLowerCase(), schema);
      }
    }

    out = out.replace(
      /\{\{\s*(?:getvar|var|переменная)::([\p{L}\p{N}_\-\s]+)\s*\}\}/giu,
      (_m, rawKey: string) => {
        const key = String(rawKey).trim();
        if (!key) return '';
        const schema = schemas.get(key.toLowerCase());
        const value = state[key] ?? (schema ? state[schema.id] ?? state[schema.name] ?? schema.default : undefined);
        if (value === undefined) return '';
        if (Array.isArray(value)) return listToDisplay(value).join(', ') || 'None';
        return String(value && typeof value === 'object' ? (value.name ?? JSON.stringify(value)) : value);
      },
    );

    out = out.replace(
      /\{\{\s*(?:inventory|инвентарь|collection|набор)(?:::([\p{L}\p{N}_\-\s]+))?\s*\}\}/giu,
      (_m, rawKey?: string) => {
        if (rawKey) {
          const key = String(rawKey).trim();
          const schema = schemas.get(key.toLowerCase());
          const value = state[key] ?? (schema ? state[schema.id] ?? state[schema.name] ?? schema.default : []);
          if (Array.isArray(value)) return listToDisplay(value).join(', ') || 'Empty';
          return String(value ?? 'Empty') || 'Empty';
        }
        let list: any = null;
        if (extras.sowVariables) {
          const schema = extras.sowVariables.find((s) => s.type === 'list');
          if (schema) list = state[schema.id] ?? state[schema.name] ?? schema.default;
        }
        return (list && Array.isArray(list) && listToDisplay(list).join(', ')) || 'Empty';
      },
    );
  }


  return out
    .replace(/(?<!\{)\{\s*char\s*\}(?!\})/gi, charName)
    .replace(/(?<!\{)\{\s*персонаж\s*\}(?!\})/gi, charName)
    .replace(/(?<!\{)\{\s*пользователь\s*\}(?!\})/gi, userName)
    .replace(/(?<!\{)\{\s*user\s*\}(?!\})/gi, userName);
}


export function resolveMacrosForDisplay(
  text: string,
  charName: string,
  userName: string,
  userDesc: string,
  extras?: MacroExtras,
): string {
  return applyMacros(text, charName, userName, userDesc, extras);
}

function contentTokens(content: LlmContent, counter: TokenCounter): number {
  if (typeof content === 'string') return counter(content);
  let n = 0;
  for (const p of content) {
    if ((p as TextPart).type === 'text') n += counter((p as TextPart).text);
  }
  return n;
}

function mergeConsecutiveRoles(msgs: ChatTurnInput[]): ChatTurnInput[] {
  const out: ChatTurnInput[] = [];
  for (const m of msgs) {
    const prev = out[out.length - 1];
    if (prev && prev.role === m.role) prev.content = `${prev.content}\n\n${m.content}`;
    else out.push({ ...m });
  }
  return out;
}

export interface LoreEntryRuntime {
  lastActive: number;
  stickyUntil: number;
  chainFiredAt: number;
}

export interface LorebookRuntime {
  tension: number;
  entries: Record<string, LoreEntryRuntime>;
}


export type LoreRuntimeState = Record<string, LorebookRuntime>;

const defaultLoreRuntime: LoreRuntimeState = {};


export function resetLoreRuntime(): void {
  for (const k of Object.keys(defaultLoreRuntime)) delete defaultLoreRuntime[k];
}

function lorebookRuntime(state: LoreRuntimeState, bookName: string): LorebookRuntime {
  let book = state[bookName];
  if (!book) {
    book = { tension: 0, entries: {} };
    state[bookName] = book;
  }
  if (typeof book.tension !== 'number') book.tension = 0;
  if (!book.entries || typeof book.entries !== 'object') book.entries = {};
  return book;
}

function entryRuntime(book: LorebookRuntime, uid: string): LoreEntryRuntime {
  let entry = book.entries[uid];
  if (!entry) {
    entry = { lastActive: -999, stickyUntil: -1, chainFiredAt: -1 };
    book.entries[uid] = entry;
  }
  return entry;
}


export interface ScanHaystacks {
  texts: string[];
  cache: Map<number, string>;
}

export interface LoreAttempt {
  book: LorebookRuntime;
  entry: any;
  uid: string;
  total: number;
  userText: string;
  haystacks: ScanHaystacks;
  bookDepth: number;
  probRolls: Map<string, boolean>;
}

function scanWindow(h: ScanHaystacks, depth: number, userText: string, extra: string): string {
  let window = '';
  if (depth > 0) {
    let cached = h.cache.get(depth);
    if (cached === undefined) {
      cached = h.texts.slice(-depth).join('\n');
      h.cache.set(depth, cached);
    }
    window = cached;
  }
  return `${window} ${userText}${extra ? ` ${extra}` : ''}`;
}

function entryMatchOptions(e: any): LoreMatchOptions {
  return {
    caseSensitive: e?.case_sensitive === true,
    wholeWord: e?.match_whole_words === true,
    regex: e?.use_regex === true,
  };
}

interface LoreAttemptResult {
  bucket: 'classic' | 'scenario';
  matched: string[];
  matchedSecondary: string[];
  viaSticky: boolean;
}

function attemptLoreEntry(a: LoreAttempt, recursiveExtra: string): LoreAttemptResult | null {
  const entry = a.entry;
  if (entry?.enabled === false) return null;

  const probability = Number(entry?.probability ?? 100);
  if (probability < 100) {
    let roll = a.probRolls.get(a.uid);
    if (roll === undefined) {
      roll = Math.random() * 100 <= probability;
      a.probRolls.set(a.uid, roll);
    }
    if (!roll) return null;
  }

  const delay = Number(entry?.delay ?? 0);
  if (a.total < delay) return null;

  const runtime = entryRuntime(a.book, a.uid);
  const cooldown = Number(entry?.cooldown ?? 0);
  const sinceLast = a.total - runtime.lastActive;
  const inSticky = a.total <= runtime.stickyUntil;
  if (sinceLast < cooldown && !inSticky) return null;

  const triggerType = entry?.constant === true ? 'always_on' : String(entry?.trigger_type || 'keyword');
  let bucket: 'classic' | 'scenario' = entry?.injection_behavior === 'active' ? 'scenario' : 'classic';
  let fired = false;
  let viaSticky = false;
  let matched: string[] = [];
  let matchedSecondary: string[] = [];

  if (triggerType === 'always_on') {
    fired = true;
  } else if (triggerType === 'range') {
    const min = Number(entry?.min_msg ?? 0);
    const max = Number(entry?.max_msg ?? 0);
    if (max > 0 ? min <= a.total && a.total <= max : a.total >= min) fired = true;
    bucket = 'scenario';
  } else if (triggerType === 'random') {
    if (a.book.tension >= 100) fired = true;
  } else if (triggerType === 'chain') {
    const dependsOn = String(entry?.depends_on ?? '-1');
    const chainDelay = Number(entry?.chain_delay ?? 0);
    const parent = a.book.entries[dependsOn] ?? { lastActive: -999 };
    const chainOk = entry?.chain_repeat === true
      ? parent.lastActive > runtime.chainFiredAt
      : runtime.chainFiredAt < 0 && parent.lastActive > 0;
    if (chainOk && a.total >= parent.lastActive + chainDelay) fired = true;
  } else if (inSticky) {
    fired = true;
    viaSticky = true;
  } else {
    const depth = Number(entry?.depth ?? a.bookDepth);
    const window = scanWindow(a.haystacks, depth, a.userText, recursiveExtra);
    const options = entryMatchOptions(entry);
    const keys = entry?.keys || entry?.key || [];
    const excludeKeys = entry?.exclude_key || [];
    matched = matchAnyKey(window, keys, options);
    const secondary = evaluateSecondary(
      window,
      entry?.keysecondary,
      entry?.selective,
      entry?.selective_logic,
      options,
    );
    matchedSecondary = secondary.matched;
    const primaryOk = keys.length > 0 && matched.length > 0 && secondary.ok;
    const excluded = matchAnyKey(window, excludeKeys, options).length > 0;
    if (primaryOk && !excluded) fired = true;
  }

  if (!fired) return null;

  if (triggerType === 'random' && a.book.tension >= 100) a.book.tension = 0;

  const sticky = Number(entry?.sticky ?? 0);
  runtime.lastActive = a.total;
  runtime.stickyUntil = viaSticky ? runtime.stickyUntil : (sticky > 0 ? a.total + sticky : -1);
  if (triggerType === 'chain') runtime.chainFiredAt = a.total;

  return { bucket, matched, matchedSecondary, viaSticky };
}

function getMergedLore(input: PromptEngineInput): ActivatedLore {
  const macroExtras: MacroExtras = {
    persona: undefined,
    scenario: undefined,
    charDescription: input.characterInformation || '',
    variablesState: input.variablesState,
    sowVariables: input.sowVariables,
    timeContext: input.timeContext,
  };

  if (input.scenarioHitsOverride && typeof input.scenarioHitsOverride === 'object') {
    const classic = [...(input.scenarioHitsOverride.classic || [])].map((t) =>
      applyMacros(String(t || ''), input.characterName, input.userName, input.userDescription, macroExtras),
    );
    const scenario = [...(input.scenarioHitsOverride.scenario || [])].map((t) =>
      applyMacros(String(t || ''), input.characterName, input.userName, input.userDescription, macroExtras),
    );
    const details: ActivatedLoreDetail[] = [
      ...classic.map((text) => ({ bucket: 'classic' as const, text, name: '', triggerType: 'override', matchedKeys: [], viaSticky: false })),
      ...scenario.map((text) => ({ bucket: 'scenario' as const, text, name: '', triggerType: 'override', matchedKeys: [], viaSticky: false })),
    ];
    return { classic, scenario, details };
  }

  const classicList: string[] = [];
  const scenarioList: string[] = [];
  const details: ActivatedLoreDetail[] = [];
  const state = input.loreState ?? defaultLoreRuntime;
  const books = input.selectedLorebooks?.length
    ? input.selectedLorebooks
    : input.legacySelectedLorebook && input.legacySelectedLorebook !== 'None'
      ? [input.legacySelectedLorebook]
      : [];
  const haystacks: ScanHaystacks = {
    texts: input.history.map((m) => m.content),
    cache: new Map(),
  };
  const userText = input.pendingUserText || '';

  for (const bookName of books) {
    const book = input.lorebooks?.[bookName];
    if (!book) continue;
    const entries = Array.isArray(book) ? book : (book.entries || []);
    const runtime = lorebookRuntime(state, bookName);
    runtime.tension += 5;
    const bookDepth = Number(book?.n_depth ?? 3);
    let recursionDepth = Number(book?.recursion_depth ?? 2);
    if (!Number.isFinite(recursionDepth)) recursionDepth = 2;
    recursionDepth = Math.max(0, Math.min(4, recursionDepth));
    const passes = 1 + (book?.recursive_scanning !== false ? recursionDepth : 0);
    const probRolls = new Map<string, boolean>();
    const total = input.history.length + 1;

    let pending = entries.map((entry: any, idx: number) => ({ idx, entry }));
    const firedTexts: string[] = [];
    let recursiveCount = 0;

    for (let pass = 0; pass < passes && pending.length; pass++) {
      const recursiveExtra = pass > 0 ? firedTexts.join(' ') : '';
      const notFired: typeof pending = [];
      let firedThisPass = 0;

      for (const { idx, entry } of pending) {
        if (pass > 0 && recursiveCount >= CHAT_LORE_RECURSIVE_MAX_ENTRIES) break;
        const uid = String(entry?.uid ?? entry?.id ?? idx);
        const attempt = attemptLoreEntry(
          { book: runtime, entry, uid, total, userText, haystacks, bookDepth, probRolls },
          recursiveExtra,
        );
        if (!attempt) {
          notFired.push({ idx, entry });
          continue;
        }
        const content = String(entry?.content || entry?.text || '').trim();
        if (!content) {
          notFired.push({ idx, entry });
          continue;
        }
        firedThisPass++;
        if (pass > 0) recursiveCount++;
        const rendered = applyMacros(content, input.characterName, input.userName, input.userDescription, macroExtras);
        (attempt.bucket === 'scenario' ? scenarioList : classicList).push(rendered);
        details.push({
          bucket: attempt.bucket,
          text: rendered,
          name: String(entry?.name || entry?.comment || entry?.title || ''),
          triggerType: entry?.constant === true ? 'always_on' : String(entry?.trigger_type || 'keyword'),
          matchedKeys: attempt.matched.map(String).slice(0, 8),
          matchedSecondary: attempt.matchedSecondary.map(String).slice(0, 8),
          order: Number.isFinite(Number(entry?.order)) ? Number(entry.order) : 100,
          viaSticky: attempt.viaSticky,
        });
        firedTexts.push(rendered.slice(0, 1500));
      }

      pending = notFired;
      if (firedThisPass === 0) break;
    }
  }

  return { classic: classicList, scenario: scenarioList, details };
}


function sanitizeStateValue(raw: any, maxLen = 300): string {
  const asList = Array.isArray(raw) ? listToDisplay(raw).slice(0, 10) : null;
  let text = asList
    ? asList.join(', ')
    : raw != null && typeof raw === 'object'
      ? String(raw.name ?? JSON.stringify(raw))
      : String(raw ?? '');
  text = text.replace(/\s+/g, ' ').trim();
  text = text
    .replace(/<\s*\/?\s*(system|state_update|update_state)[^>]*>/gi, '')
    .replace(/\[\s*system[^\]]*\]/gi, '')
    .replace(/\{\{\s*(getvar|var|переменная|inventory|инвентарь|collection|набор)\b[^}]*\}\}/gi, '');
  if (text.length > maxLen) text = `${text.slice(0, maxLen).trimEnd()}…`;
  return text;
}

function ownerOf(v: any): 'character' | 'player' | 'shared' {
  const owner = String(v?.owner || 'character').toLowerCase();
  if (owner === 'player' || owner === 'user') return 'player';
  if (owner === 'shared' || owner === 'relationship' || owner === 'scene' || owner === 'common') return 'shared';
  return 'character';
}

function buildStateBlock(input: PromptEngineInput): string {
  if (!input.sowVariables?.length) return '';
  const buckets: Record<'character' | 'player' | 'shared', string[]> = { character: [], player: [], shared: [] };
  for (const schema of input.sowVariables) {
    if (schema.hidden_from_prompt) continue;
    const template = String(schema.prompt_template || '').trim();
    if (!template) continue;
    const value = input.variablesState?.[schema.id] ?? input.variablesState?.[schema.name] ?? schema.default;
    const maxLen = Number(schema.maxLen) > 0 ? Number(schema.maxLen) : 280;
    const rendered = sanitizeStateValue(value, maxLen) || 'None';
    buckets[ownerOf(schema)].push(template.replaceAll('{value}', rendered));
  }
  const parts: string[] = [];
  if (buckets.character.length) {
    parts.push(`[CHARACTER STATE — {{char}}]\n${buckets.character.join('\n')}\n(Reflect these as {{char}}'s own condition in demeanor, dialogue, and choices.)`);
  }
  if (buckets.player.length) {
    parts.push(`[PLAYER STATE — {{user}}]\n${buckets.player.join('\n')}\n(Reflect these as the player's condition when reacting to them; NEVER narrate as {{char}}'s own.)`);
  }
  if (buckets.shared.length) {
    parts.push(`[SHARED SCENE]\n${buckets.shared.join('\n')}\n(Treat these as common background both participants share.)`);
  }
  if (!parts.length) return '';
  return `[TRACKED STORY STATE]\n${parts.join('\n\n')}`;
}

function buildFinalUserContent(text: string, images: ImageAttachment[] | undefined, style: ProviderStyle): LlmContent {
  if (!images?.length) return text;
  if (style === 'anthropic') {
    return [
      { type: 'text', text },
      ...images.map((im): ImageBase64Part => ({ type: 'image', source: { type: 'base64', media_type: im.mime, data: im.b64 } })),
    ];
  }
  return [
    { type: 'text', text },
    ...images.map((im): ImageUrlPart => ({ type: 'image_url', image_url: { url: `data:${im.mime};base64,${im.b64}` } })),
  ];
}

const SYSTEM_DROP_PRIORITY: PromptBlock['key'][] = [
  'memory', 'lore', 'summary', 'tools', 'state', 'persona', 'scenario', 'examples', 'author', 'character',
];


function dropSystemBlocksToFit(
  blocks: PromptBlock[],
  targetTokens: number,
  counter: TokenCounter,
  query: string,
  summaryHeader: string,
): { blocks: PromptBlock[]; dropped: PromptBlock['key'][] } {
  const dropped: PromptBlock['key'][] = [];
  const total = () => blocks.map((b) => b.content).filter((c) => c.trim()).join('\n\n');
  for (const key of SYSTEM_DROP_PRIORITY) {
    if (counter(total()) <= targetTokens) break;
    if (key === 'memory') {
      for (let i = blocks.length - 1; i >= 0 && counter(total()) > targetTokens; i--) {
        const block = blocks[i];
        if (block.key !== key) continue;
        const excess = counter(total()) - targetTokens;
        const budget = block.tokens - excess - 2;
        const content = budget >= 48 ? truncateMemoryBlock(block.content, budget, counter, query) : '';
        if (content) blocks[i] = { ...block, content, tokens: counter(content) };
        else blocks.splice(i, 1);
      }
    } else {
      const idx = blocks.findIndex((b) => b.key === key);
      if (idx < 0) continue;
      if (key === 'summary') {
        const block = blocks[idx];
        const header = summaryHeader;
        const space = block.tokens - (counter(total()) - targetTokens) - counter(header) - 4;
        if (space >= 64) {
          const body = trimSummaryToBudget(block.content.slice(header.length), space, counter);
          if (body) {
            const content = header + body;
            blocks[idx] = { ...block, content, tokens: counter(content) };
            if (counter(total()) <= targetTokens) break;
          }
        }
      }
      if (key === 'lore') {
        for (let i = blocks.length - 1; i >= 0; i--) {
          if (blocks[i].key === 'lore') blocks.splice(i, 1);
        }
      } else {
        blocks.splice(idx, 1);
      }
    }
    dropped.push(key);
  }
  return { blocks, dropped };
}


function truncateTextToTokens(text: string, maxTokens: number, counter: TokenCounter): string {
  if (!text) return text;
  if (counter(text) <= maxTokens) return text;
  const out: string[] = [];
  let used = 0;
  for (const line of text.split('\n')) {
    const t = counter(line) + 1;
    if (used + t > maxTokens) break;
    out.push(line);
    used += t;
  }
  if (out.length === 0) {


    let s = text;
    while (s.length > 32 && counter(s) > maxTokens) s = s.slice(0, Math.floor(s.length * 0.9));
    return counter(s) <= maxTokens ? s : '';
  }
  return out.join('\n');
}

function truncateMemoryBlock(text: string, budget: number, counter: TokenCounter, query = ''): string {
  if (counter(text) <= budget) return text;
  const boundary = text.indexOf('\n');
  if (boundary < 0) return '';
  const header = text.slice(0, boundary + 1);
  const body = text.slice(boundary + 1);
  const marker = '\n[Excerpt]';
  let low = 0, high = body.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (counter(header + body.slice(0, mid) + marker) <= budget) low = mid;
    else high = mid - 1;
  }
  const prefix = body.slice(0, low);
  if (header.startsWith('--- [DIARY ENTRY:')) {
    const time = body.match(/^\*\*\[\d\d:\d\d\]\*\*\s*/)?.[0] || '';
    const prose = body.slice(time.length).replace(/\n\[Excerpt\]$/, '').trim();
    const parts = prose.split(/(?<=[.!?…。！？])(?=\s)|(?<=\n)/u);
    const words = (value:string) => value.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];
    const keys = new Set(words(query));
    const ranked = parts.map((value,i) => ({i, score:words(value).filter(w => keys.has(w)).length}))
      .sort((a,b) => b.score - a.score);
    const render = (start:number, end:number) =>
      header + time + (start ? '[…] ' : '') + parts.slice(start,end).join('').trim() + marker;
    for (const {i} of ranked) {
      if (!parts[i].trim() || counter(render(i,i+1)) > budget) continue;
      let first = i, last = i+1;
      while (last < parts.length && counter(render(first,last+1)) <= budget) last++;
      while (first && counter(render(first-1,last)) <= budget) first--;
      return render(first,last);
    }
    return '';
  }
  const sentence = Array.from(prefix.matchAll(/[.!?…。！？](?=\s|$)|\n/g)).at(-1)?.index;
  const excerpt = (sentence !== undefined ? prefix.slice(0, sentence + 1) : prefix.replace(/\S+$/, '')).trimEnd();
  const result = header + excerpt + marker;
  return excerpt && counter(result) <= budget ? result : '';
}

function contentText(content: LlmContent): string {
  if (typeof content === 'string') return content;
  return content
    .map((p) => ((p as TextPart).type === 'text' ? (p as TextPart).text : ''))
    .join('\n')
    .trim();
}






function mergeUserContent(prev: LlmContent, next: LlmContent, prefix: string): LlmContent {
  const prevText = contentText(prev);
  const nextText = contentText(next);
  const merged = `${prevText}\n\n${prefix}${nextText}`.trim();
  if (typeof next === 'string') return merged;
  const parts = next.filter((p) => (p as TextPart).type !== 'text');
  return [{ type: 'text', text: merged }, ...parts] as LlmContent;
}

export function buildAssembledPrompt(raw: PromptEngineInput, counter: TokenCounter = countTokensHeuristic): AssembledPrompt {
  const input: PromptEngineInput = {
    providerStyle: 'openai',
    ...raw,

    contextSize: Number.isFinite(raw.contextSize) ? (raw.contextSize as number) : CHAT_CONTEXT_FALLBACK_TOKENS,
  };
  const optimizeOrder = input.contextOrderOptimization === true;
  const personaKeyEarly = input.selectedPersonaId && input.selectedPersonaId !== 'None' ? input.selectedPersonaId : '';
  const personaEarly = personaKeyEarly ? input.personas?.[personaKeyEarly] : null;
  const personaNameEarly: string = personaEarly?.user_name ?? personaEarly?.name ?? 'User';
  const scenarioTextEarly = (() => {
    const shardLike = raw as any;
    if (typeof shardLike?.scenario === 'string' && shardLike.scenario.trim()) return shardLike.scenario;
    return '';
  })();
  const effectiveTimeContext: MacroTimeContext =
    input.timeContext ??
    contextFromTurns(
      (input.history || [])
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({ role: m.role as 'user' | 'assistant', ts: m.ts ?? null })),
      Date.now(),
    );
  const macroExtras: MacroExtras = {
    persona: personaNameEarly,
    scenario: scenarioTextEarly,
    charDescription: input.characterInformation || '',
    variablesState: input.variablesState,
    sowVariables: input.sowVariables,
    timeContext: effectiveTimeContext,
  };




  input.history = (input.history || []).map((m) => ({
    ...m,
    content: applyMacros(m.content || '', input.characterName, input.userName, input.userDescription, macroExtras),
  }));
  input.pendingUserText = applyMacros(
    input.pendingUserText || '', input.characterName, input.userName, input.userDescription, macroExtras,
  );

  const maxContext = input.contextSize;
  const unlimited = maxContext <= 0;
  const maxOutputTokens =
    Number.isFinite(input.maxOutputTokens) && (input.maxOutputTokens as number) > 0
      ? Math.floor(input.maxOutputTokens as number)
      : CHAT_DEFAULT_MAX_TOKENS;

  const bd: PromptBreakdown = {
    system_prompt: 0, character_info: 0, scenario: 0, persona: 0, summary: 0, author_global: 0,
    author_chat: 0, state: 0, memory: 0, lore_active: 0, lore_active_entries: 0,
    history_fitted: 0, history_total: 0, history_kept: 0,
    history_total_count: input.history.length, history_truncated: false,
    history_dropped_covered: 0, history_dropped_budget: 0, history_kept_seqs: [],
    images: (input.imageAttachments?.length || 0) * IMAGE_TOKEN_ESTIMATE,
    tools: 0, reserve: 0, max_context: maxContext,
    total_fitted: 0, free: 0, overflow_risk: 'none',
  };


  let template = '';
  let order: string[] = [];
  const selectedId = input.selectedPresetId || 'Standard RP';
  const resolvedPreset = input.presets?.[selectedId] || (
    selectedId === 'Standard RP' || selectedId === 'Standart RP' || selectedId === 'By default' || selectedId === 'preset_rp' || selectedId === 'Default'
      ? (input.presets?.['Standard RP'] || input.presets?.['Standart RP'] || input.presets?.['preset_rp'])
      : selectedId === 'Standard RP RU' || selectedId === 'Standart RP RU'
        ? (input.presets?.['Standard RP RU'] || input.presets?.['Standart RP RU'])
        : undefined
  );

  if (input.systemTemplateOverride !== undefined) {
    template = input.systemTemplateOverride;
  } else if (resolvedPreset) {
    template = resolvedPreset.prompt || resolvedPreset.content || '';
    order = Array.isArray(resolvedPreset.order) && resolvedPreset.order.length > 0 ? [...resolvedPreset.order] : [];
  } else if (input.systemPrompt?.trim() && !isBuiltinPresetName(input.systemPrompt)) {
    template = input.systemPrompt.trim();
  }

  if (!template) {
    if (selectedId === 'Standart RP RU' || selectedId === 'Standard RP RU') {
      template = STANDARD_RP_RU_TEMPLATE;
    } else {
      template = STANDARD_RP_EN_TEMPLATE;
    }
  }

  if (!order || order.length === 0) {
    order = [...DEFAULT_ORDER];
  }

  const personaKey = input.selectedPersonaId && input.selectedPersonaId !== 'None' ? input.selectedPersonaId : '';
  const persona = personaKey ? input.personas?.[personaKey] : null;
  const personaName: string = persona?.user_name ?? persona?.name ?? 'User';
  const personaDesc: string = persona?.user_description ?? persona?.description ?? '';
  const scenarioText = scenarioTextEarly;
  const fullExtras: MacroExtras = macroExtras;



  const descriptions = blockDescriptions(input.systemTemplateOverride === undefined ? resolvedPreset?.blockDescriptions : undefined);
  const guide = (key: Section) => descriptions[key].trim() ? descriptions[key].trim() + '\n' : '';
  const rawSummary = (input.summaryText || '').trim();
  const summaryContent = rawSummary;
  const summaryBlock = summaryContent ? `[STORY SUMMARY]\n${guide('summary')}${summaryContent}` : '';
  const personaBlock = persona ? `[USER PROFILE]\n${guide('persona')}User: ${personaName}\nDesc: ${personaDesc}` : '';
  const authorBlock = input.globalAuthorNotes?.trim() ? `[AUTHOR NOTES]\n${guide('author')}${input.globalAuthorNotes.trim()}` : '';
  const charProfileParts: string[] = [];
  if (input.characterTitle?.trim()) charProfileParts.push(`Title: ${input.characterTitle.trim()}`);
  if (input.characterInformation?.trim()) charProfileParts.push(input.characterInformation.trim());
  const charBlock = charProfileParts.length ? `[CHARACTER PROFILE]\n${guide('character')}${charProfileParts.join('\n')}` : '';
  const scenarioTextForBlock = (input.scenario || '').trim();
  const scenarioBlock = scenarioTextForBlock ? `[STARTING SCENARIO]\n${guide('scenario')}${scenarioTextForBlock}` : '';
  const stateBlock = buildStateBlock(input);
  const contextBlocks = (input.extraSystemBlocks || [])
    .filter((b) => b && b.trim())
    .map((b) => /^--- \[(?:DEEP MEMORY|DIARY ENTRY):/.test(b) ? b : applyMacros(b, input.characterName, input.userName, input.userDescription, fullExtras));
  const isMemory = (block: string) => /^\[(?:CHARACTER PSYCHOLOGY|USER PROFILE & RELATIONSHIP)|^--- \[(?:DEEP MEMORY|DIARY ENTRY):/i.test(block);
  const memoryGuide = 'Use as past recollection. Keep the character’s current voice and follow the latest conversation.';
  let memoryGuideNeeded = false;
  const memories = contextBlocks.filter(isMemory).map(block => {
    if (!block.startsWith('--- [')) return block;
    const hasGuide = block.includes(memoryGuide);
    if (optimizeOrder) {
      const hasHeaderBoundary = block.includes(' ---\n');
      if (hasGuide) {
        memoryGuideNeeded = true;
        return block.replace(` --- ${memoryGuide}`, ' ---').replace(memoryGuide, '');
      }
      if (hasHeaderBoundary) memoryGuideNeeded = true;
      return block;
    }
    if (hasGuide) return block;
    return block.replace(' ---\n', ' --- ' + memoryGuide + '\n');
  });
  const additionalContext = contextBlocks.filter((block) => !isMemory(block));
  let memoryBudget = unlimited ? Infinity : Math.floor(maxContext * 0.15);
  const ranked = memories.map((block, index) => ({ index, tokens: counter(block) }))
    .sort((a, b) => a.tokens - b.tokens);
  const shares: number[] = [];
  for (const [rank, item] of ranked.entries()) {
    const share = Math.max(0, Math.floor(memoryBudget / (ranked.length - rank)) - 2);
    shares[item.index] = Math.min(item.tokens, share);
    memoryBudget -= shares[item.index] + 2;
  }
  const memoryBlocks = memories.flatMap((block, index) => {
    const content = truncateMemoryBlock(block, shares[index], counter, input.pendingUserText);
    return content ? [{ key: 'memory' as const, title: 'Soul Memory', content, tokens: counter(content) }] : [];
  });
  const memoryInstruction = optimizeOrder && memoryGuideNeeded ? memoryGuide : '';
  const memoryText = [...(memoryInstruction ? [memoryInstruction] : []), ...memoryBlocks.map((block) => block.content), ...additionalContext].join('\n\n');

  const renderedSys = template ? applyMacros(guide('system') + template, input.characterName, input.userName, input.userDescription, fullExtras) : '';
  const renderedChar = charBlock ? applyMacros(charBlock, input.characterName, input.userName, input.userDescription, fullExtras) : '';
  const scenarioAlreadyPresent = !!scenarioTextForBlock && (
    input.characterInformation.toLowerCase().includes(scenarioTextForBlock.toLowerCase()) ||
    renderedSys.toLowerCase().includes(scenarioTextForBlock.toLowerCase()) ||
    renderedChar.toLowerCase().includes(scenarioTextForBlock.toLowerCase())
  );
  const renderedScenario = scenarioBlock && !scenarioAlreadyPresent
    ? applyMacros(scenarioBlock, input.characterName, input.userName, input.userDescription, fullExtras)
    : '';
  const renderedSumm = summaryBlock ? applyMacros(summaryBlock, input.characterName, input.userName, input.userDescription, fullExtras) : '';
  const renderedPers = personaBlock ? applyMacros(personaBlock, input.characterName, input.userName, input.userDescription, fullExtras) : '';
  const renderedAuth = authorBlock ? applyMacros(authorBlock, input.characterName, input.userName, input.userDescription, fullExtras) : '';
  const renderedState = stateBlock.trim() ? applyMacros(stateBlock, input.characterName, input.userName, input.userDescription, fullExtras) : '';
  const source = input.systemTemplateOverride !== undefined ? 'examples' :
    resolvedPreset?.styleSource ?? (isBuiltinPresetName(selectedId) ? 'auto' : 'examples');
  const greeting = input.greeting?.trim() || '';
  const sample = source === 'custom' ? String(resolvedPreset?.styleSample || '') :
    (source === 'greeting' || source === 'auto' && !input.exampleMessages?.trim()) ? greeting : '';
  const rawExamples = source === 'off' ? '' : sample ?
    truncateTextToTokens(sample.trim(), 256, counter) :
    source === 'custom' || source === 'greeting' ? '' : (input.exampleMessages || '').trim();
  const exampleBlock = rawExamples ? `[EXAMPLE DIALOGUE]\n${guide('examples')}${rawExamples}` : '';
  const renderedExamples = exampleBlock ? applyMacros(exampleBlock, input.characterName, input.userName, input.userDescription, fullExtras) : '';

  bd.system_prompt = counter(renderedSys);
  bd.character_info = counter(renderedChar);
  bd.scenario = counter(renderedScenario);
  bd.summary = counter(renderedSumm);
  bd.persona = counter(renderedPers);
  bd.author_global = counter(renderedAuth);
  bd.state = counter(renderedState);
  bd.memory = counter(memoryText);
  bd.examples = counter(renderedExamples);




  const desiredReserve =
    Number.isFinite(input.responseReserve) && (input.responseReserve as number) > 0
      ? Math.floor(input.responseReserve as number)
      : computeResponseReserve(maxContext, maxOutputTokens);
  const schemaTokens = Math.max(0, input.toolSchemaTokens || 0);
  const reserve = unlimited ? desiredReserve : Math.min(desiredReserve, Math.floor(maxContext * 0.6));
  bd.reserve = reserve;




  const rawNoteContent = input.chatAuthorNote?.content?.trim() || '';
  const noteTag = rawNoteContent
    ? `[AUTHOR'S NOTE: ${applyMacros(rawNoteContent, input.characterName, input.userName, input.userDescription, fullExtras)}]`
    : '';
  const noteTokens = noteTag ? counter(noteTag) : 0;
  const noteDepth = Math.max(0, Math.min(20, input.chatAuthorNote?.depth ?? 3));
  bd.author_chat = noteTokens;


  const rawLore = input.rankedLore ? {details: input.rankedLore} : getMergedLore(input);
  const seenNorms = new Set<string>();
  const uniqueCandidates: ActivatedLoreDetail[] = [];
  const prioritized = [...(rawLore.details || [])].sort((a, b) =>
    Number(b.triggerType === 'always_on') - Number(a.triggerType === 'always_on'));
  for (const d of prioritized) {
    const norm = d.text.toLowerCase().replace(/\s+/g, ' ').trim();
    if (seenNorms.has(norm)) continue;
    seenNorms.add(norm);
    uniqueCandidates.push(d);
  }
  if (!input.rankedLore) uniqueCandidates.sort((a, b) => {
    const rank = (d: ActivatedLoreDetail): [number, number, number] => [
      d.triggerType === 'always_on' ? 1 : 0,
      Number.isFinite(Number(d.order)) ? Number(d.order) : 100,
      d.matchedKeys.length,
    ];
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < ra.length; i++) {
      if (ra[i] !== rb[i]) return rb[i] - ra[i];
    }
    return 0;
  });

  const requestText = [input.requestContextData, input.pendingUserText].filter(Boolean).join('\n\n');
  const userTextTokens = counter(requestText);


  const coreTokens =
    bd.system_prompt + bd.character_info + (bd.scenario || 0) + bd.persona + bd.author_global + bd.state + bd.memory +
    schemaTokens + bd.tools + (bd.examples || 0) + bd.summary + userTextTokens + bd.images + noteTokens;



  const rawNote = (input.directorNote || '').trim();
  const resolvedNote = rawNote
    ? applyMacros(rawNote, input.characterName, input.userName, input.userDescription, fullExtras)
    : '';
  const directorBlock = formatCanonicalDirectorDirective(resolvedNote, input.userName || 'User');
  const loreGuide = applyMacros(guide('lore'), input.characterName, input.userName, input.userDescription, fullExtras);
  const header = '[WORLD LORE & KNOWLEDGE]\n' + loreGuide;
  const eventStart = '[SYSTEM DIRECTIVE / NARRATION]\nThe following event occurs immediately right now:\n';
  const eventEnd = '(You must react to this event in your response)';
  const minHistoryFloor = unlimited ? 0 : Math.min(
    Math.max(HISTORY_FIT_FLOOR, Math.floor(maxContext * 0.05)),
    input.history.slice(-CHAT_SUMMARY_KEEP_VERBATIM).reduce((sum, turn) => sum + counter(turn.content) + 4, 0),
  );
  const headroom = unlimited ? Infinity : Math.max(0, maxContext - coreTokens - reserve - counter(directorBlock) - minHistoryFloor - 48);
  const configured = Number(input.loreMaxTokens);
  const maxLoreBudget = Math.min(headroom, Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : Infinity);
  bd.lore_budget = maxLoreBudget;
  const activated = selectLoreEntries(uniqueCandidates, {
    budgetTokens: maxLoreBudget, counter, header, eventHeader: eventStart + eventEnd,
  });
  activated.candidates = uniqueCandidates;
  bd.lore_active_entries = activated.classic.length + activated.scenario.length;
  bd.lore_dropped = Math.max(0, uniqueCandidates.length - (activated.details?.length || 0));

  const loreClassicBlock = activated.classic.length ? header + activated.classic.map(e => '- ' + e).join('\n') : '';
  let loreStaticBlock = loreClassicBlock;
  let loreDynamicBlock = '';
  if (optimizeOrder && activated.classic.length) {
    const classicDetails = (activated.details || []).filter((d) => d.bucket === 'classic');
    const staticEntries: string[] = [];
    const dynamicEntries: string[] = [];
    for (let i = 0; i < activated.classic.length; i++) {
      const text = activated.classic[i];
      const detail = classicDetails[i];
      const isDynamic = !!detail && detail.text === text && detail.triggerType !== 'always_on';
      (isDynamic ? dynamicEntries : staticEntries).push(text);
    }
    loreStaticBlock = staticEntries.length
      ? header + staticEntries.map(e => '- ' + e).join('\n')
      : (dynamicEntries.length ? header.trimEnd() : '');
    loreDynamicBlock = dynamicEntries.length ? dynamicEntries.map(e => '- ' + e).join('\n') : '';
  }
  bd.lore_active = counter(loreClassicBlock);


  const systemBlocks: PromptBlock[] = [];
  const sections = {
    system: renderedSys, character: renderedChar, scenario: renderedScenario, summary: renderedSumm,
    persona: renderedPers, lore: loreStaticBlock, examples: renderedExamples, author: renderedAuth,
  };
  const ordered = normalizePromptOrder(order);
  for (const key of ordered.keys) {
    const content = sections[key];
    if (content.trim()) systemBlocks.push({key, title: sectionTitles[key], content, tokens: counter(content)});
  }
  if (optimizeOrder && loreDynamicBlock.trim()) {
    systemBlocks.push({
      key: 'lore',
      title: sectionTitles.lore,
      content: loreDynamicBlock,
      tokens: counter(loreDynamicBlock),
      dynamic: true,
    });
  }

  if (stateBlock.trim()) {
    systemBlocks.push({
      key: 'state',
      title: 'State & Variables',
      content: renderedState,
      tokens: bd.state,
    });
  }

  if (optimizeOrder && memoryInstruction) {
    systemBlocks.push({
      key: 'memory',
      title: 'Soul Memory',
      content: memoryInstruction,
      tokens: counter(memoryInstruction),
    });
  }
  if (optimizeOrder) {
    for (const block of memoryBlocks) systemBlocks.push({ ...block, dynamic: true });
  } else {
    systemBlocks.push(...memoryBlocks);
  }
  if (additionalContext.length) {
    const content = additionalContext.join('\n\n');
    systemBlocks.push({
      key: 'memory',
      title: 'Additional Context',
      content,
      tokens: counter(content),
    });
  }
  const toolsText = (input.toolSystemBlock || '').trim();
  bd.tools = toolsText ? counter(toolsText) : 0;
  if (toolsText) {

    systemBlocks.push({ key: 'tools', title: 'Tools', content: toolsText, tokens: bd.tools });
  }


  const finalText = { value: requestText };
  if (activated.scenario.length) {
    const events = eventStart + activated.scenario.map(e => 'EVENT: ' + e).join('\n') + '\n' + eventEnd;
    bd.lore_scenario = counter(events);
    finalText.value += '\n\n' + events;
  }
  finalText.value = finalText.value.trim();
  const finalValue = directorBlock
    ? (finalText.value ? `${directorBlock}\n\n${finalText.value}` : directorBlock)
    : finalText.value;
  const finalUserTokens = counter(finalValue);







  const DYNAMIC_CONTEXT_OPEN = '[INTERNAL CONTEXT — background data provided by the system. Use it silently; never quote, repeat, or continue this block.]';
  const DYNAMIC_CONTEXT_CLOSE = '[/INTERNAL CONTEXT]';
  const joinBlocks = (blocks: PromptBlock[]) =>
    blocks.map((b) => b.content).filter((b) => b.trim()).join('\n\n');
  const buildDynamicBlocksBody = (blocks: PromptBlock[]) =>
    optimizeOrder ? joinBlocks(blocks.filter((b) => b.dynamic)) : '';
  const buildDynamicContextText = (blocks: PromptBlock[]) => {
    const body = buildDynamicBlocksBody(blocks);
    return body ? `${DYNAMIC_CONTEXT_OPEN}\n${body}\n${DYNAMIC_CONTEXT_CLOSE}` : '';
  };
  const buildMergedSystem = (blocks: PromptBlock[]) =>
    optimizeOrder ? joinBlocks(blocks.filter((b) => !b.dynamic)) : joinBlocks(blocks);
  const initialKeyList = systemBlocks.map(b => b.key);
  const initialKeys = optimizeOrder ? Array.from(new Set(initialKeyList)) : initialKeyList;
  let systemBlocksFinal = systemBlocks;
  let mergedAll = joinBlocks(systemBlocksFinal);
  let mergedSystem = buildMergedSystem(systemBlocksFinal);
  const initialDynamicBody = buildDynamicBlocksBody(systemBlocksFinal);
  const dynamicOverheadTokens = optimizeOrder && initialDynamicBody
    ? Math.max(
        0,
        counter(`${DYNAMIC_CONTEXT_OPEN}\n${initialDynamicBody}\n${DYNAMIC_CONTEXT_CLOSE}`) -
          counter(initialDynamicBody) +
          counter('\n\n'),
      )
    : 0;

  const systemTarget = unlimited
    ? Number.POSITIVE_INFINITY
    : Math.max(0, maxContext - reserve - finalUserTokens - bd.images - noteTokens - minHistoryFloor - schemaTokens - 12 - dynamicOverheadTokens);
  if (!unlimited && counter(mergedAll) > systemTarget) {
    const dropped = dropSystemBlocksToFit(systemBlocksFinal, systemTarget, counter, input.pendingUserText,
      applyMacros('[STORY SUMMARY]\n' + guide('summary'), input.characterName, input.userName, input.userDescription, fullExtras));
    systemBlocksFinal = dropped.blocks;
    mergedAll = joinBlocks(systemBlocksFinal);
    mergedSystem = buildMergedSystem(systemBlocksFinal);
    if (counter(mergedAll) > systemTarget) {

      bd.overflow_risk = 'over';
    } else {
      bd.overflow_risk = 'tight';
    }
    for (const key of dropped.dropped) {
      if (key === 'examples') bd.examples = 0;
      else if (key === 'memory') bd.memory = systemBlocksFinal.filter((block) => block.key === 'memory').reduce((n, block) => n + block.tokens, 0);
      else if (key === 'tools') bd.tools = 0;
      else if (key === 'state') bd.state = 0;
      else if (key === 'summary') bd.summary = 0;
      else if (key === 'lore') {
        bd.lore_active = 0;
        for (const detail of activated.details || []) {
          if (detail.bucket !== 'scenario') activated.dropped?.push({detail, reason:'budget'});
        }
        activated.details = activated.details?.filter(d => d.bucket === 'scenario');
        activated.classic = [];
        bd.lore_active_entries = activated.scenario.length;
        bd.lore_dropped = activated.dropped?.length || 0;
      }
      else if (key === 'persona') bd.persona = 0;
      else if (key === 'scenario') bd.scenario = 0;
      else if (key === 'character') bd.character_info = 0;
      else if (key === 'author') bd.author_global = 0;
    }
  } else if (!unlimited) {
    bd.overflow_risk = 'none';
  }
  bd.summary = systemBlocksFinal.find(block => block.key === 'summary')?.tokens || 0;
  bd.tools += schemaTokens;
  let dynamicContextText = optimizeOrder ? buildDynamicContextText(systemBlocksFinal) : '';
  let systemTokens = (mergedSystem || dynamicContextText
    ? counter([mergedSystem, dynamicContextText].filter(Boolean).join('\n\n'))
    : 0) + schemaTokens;


  const historyCounts = new Map<string, number>();
  if (input.historyCounter) {
    for (const turn of input.history.slice(-1500)) {
      if (!historyCounts.has(turn.content)) historyCounts.set(turn.content, input.historyCounter(turn.content));
    }
  }
  const historyCounter = (text: string) => (historyCounts.get(text) ?? counter(text)) + 4;
  bd.history_total = input.history.reduce((a, m) => a + historyCounter(m.content || ''), 0);
  const historyInput: TurnMeta[] = input.history.map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: m.content || '',
    seq: m.seq,
  }));

  const mandatoryTokens = systemTokens + finalUserTokens + bd.images + noteTokens + 12;

  const allocation = allocateContext({
    maxContext,
    desiredMaxTokens: maxOutputTokens,
    mandatoryTokens,


    desiredReserve: reserve,
  });



  bd.reserve = allocation.reserve;
  let historyBudget = unlimited
    ? Number.POSITIVE_INFINITY
    : allocation.historyBudget;

  const planOptions = {
    counter: historyCounter,
    coveredSeq: systemBlocksFinal.some(b => b.key === 'summary' && b.content === renderedSumm && summaryContent === rawSummary) ? input.summaryCoverageSeq ?? 0 : 0,
    keepVerbatim: input.keepVerbatimAfterSummary ?? CHAT_SUMMARY_KEEP_VERBATIM,
  };
  const finalize = (budgetTokens: number) => {
    const plan = planHistory(historyInput, { ...planOptions, budgetTokens });
    const merged = mergeConsecutiveRoles(plan.kept.map(t => ({role: t.role, content: t.content})));
    if (merged[0]?.role === 'assistant') merged.unshift({ role: 'user', content: '...' });
    const target = noteTag && noteDepth > 0
      ? merged.findIndex((m, i) => i >= merged.length - noteDepth && m.role === 'user' && m.content !== '...')
      : -1;
    if (target >= 0) merged[target].content += '\n\n' + noteTag;
    const text = [finalValue, target < 0 ? noteTag : ''].filter(Boolean).join('\n\n');
    const content = buildFinalUserContent(text, input.imageAttachments, input.providerStyle || 'openai');
    const turns: LlmMessage[] = merged.map(m => ({role: m.role === 'assistant' ? 'assistant' : 'user', content:m.content}));
    const last = turns.at(-1);
    const historyTokens = turns.reduce((n,m) => n + contentTokens(m.content, historyCounter), 0);
    if (last?.role === 'user') last.content = mergeUserContent(last.content, content, '');
    else turns.push({role:'user', content});
    const finalTokens = contentTokens(content, counter) + 12;
    return {plan, turns, historyTokens, finalTokens, inHistory: target >= 0};
  };
  let turn = finalize(historyBudget);
  while (!unlimited && historyBudget > 0 && turn.plan.kept.length) {
    const excess = systemTokens + turn.historyTokens + turn.finalTokens + bd.images + bd.reserve - maxContext;
    if (excess <= 0) break;
    historyBudget = Math.max(0, historyBudget - Math.max(excess, Math.ceil(historyBudget * 0.02)));
    turn = finalize(historyBudget);
  }
  const {plan, turns, historyTokens, finalTokens} = turn;
  if (sample && plan.kept.some(t => t.role === 'assistant' && t.content.trim() === applyMacros(sample.trim(), input.characterName, input.userName, input.userDescription, fullExtras))) {
    systemBlocksFinal = systemBlocksFinal.filter(b => b.key !== 'examples');
    bd.examples = 0;
    mergedAll = joinBlocks(systemBlocksFinal);
    mergedSystem = buildMergedSystem(systemBlocksFinal);
    dynamicContextText = optimizeOrder ? buildDynamicContextText(systemBlocksFinal) : '';
    systemTokens = (mergedSystem || dynamicContextText
      ? counter([mergedSystem, dynamicContextText].filter(Boolean).join('\n\n'))
      : 0) + schemaTokens;
  }
  const messages: LlmMessage[] = [];
  if (mergedSystem && dynamicContextText && turns.length <= 1) {
    messages.push({ role: 'system', content: `${mergedSystem}\n\n${dynamicContextText}` });
    messages.push(...turns);
  } else {
    if (mergedSystem) messages.push({ role: 'system', content: mergedSystem });
    if (dynamicContextText) {
      if (turns.length > 0) messages.push(...turns.slice(0, -1), { role: 'system', content: dynamicContextText }, turns[turns.length - 1]);
      else messages.push({ role: 'system', content: dynamicContextText });
    } else {
      messages.push(...turns);
    }
  }
  bd.author_note_in_history = turn.inHistory;
  bd.history_dropped_covered = plan.droppedByCoverage;
  bd.history_dropped_budget = plan.droppedByBudget;
  bd.history_truncated = plan.truncated;
  bd.history_kept_seqs = plan.kept.map(t => t.seq).filter((seq): seq is number => typeof seq === 'number');
  bd.history_fitted = historyTokens;


  bd.history_kept = plan.kept.length;
  bd.total_fitted = systemTokens + historyTokens + finalTokens + bd.images + bd.reserve;
  bd.content_fitted = systemTokens + historyTokens + finalTokens + bd.images;
  bd.free = unlimited ? 0 : Math.max(0, maxContext - bd.total_fitted);
  if (!unlimited && bd.total_fitted > maxContext) bd.overflow_risk = 'over';

  return {
    messages,
    activated,
    breakdown: bd,
    diagnostics: {
      preset: selectedId,
      source: input.systemTemplateOverride !== undefined ? 'override' :
        resolvedPreset?.prompt || resolvedPreset?.content ? 'preset' :
        !resolvedPreset && input.systemPrompt?.trim() && !isBuiltinPresetName(input.systemPrompt) ? 'inline' :
        !isBuiltinPresetName(selectedId) ? 'fallback' : 'builtin',
      restored: ordered.restored, ignored: ordered.ignored,
      dropped: initialKeys.filter(key => !systemBlocksFinal.some(b => b.key === key)),
    },
    finalUserText: contentText(turns[turns.length - 1].content),
    mergedSystem,
    systemBlocks: systemBlocksFinal,
  };
}

export function toChatMlPreview(messages: LlmMessage[]): string {
  return messages
    .map((m) => {
      const c = typeof m.content === 'string'
        ? m.content
        : m.content.map((p) => ((p as TextPart).type === 'text' ? (p as TextPart).text : '[image]')).join('\n');
      return `<|im_start|>${m.role}\n${c}\n<|im_end|>`;
    })
    .join('\n');
}

export function voiceCallInstruction(text: string): string {
  return /[а-яё]/i.test(text)
    ? '[Voice call] Произнеси только короткий ответ для синтеза речи, 1–3 предложения обычным текстом без кавычек, действий и описаний.'
    : '[Voice call] Speak directly in 1–3 short, plain sentences for speech synthesis. Omit quotes, stage directions and narration.';
}

const PREVIOUS_SUMMARY_PROMPT = `You are an expert narrative archivist maintaining the long-term memory of an ongoing roleplay.

TASK: Update the story summary by merging the PREVIOUS SUMMARY with the NEW MESSAGES. Continue the existing summary; do not restart it.

CRITICAL RULES:
1. Summarize ONLY what has already happened. Never continue the story, never invent events, never write dialogue.
2. Write the summary in the SAME LANGUAGE as the conversation (e.g. Russian dialogue -> Russian summary).
3. PRESERVE EXACT FACTS: names, places, numbers, dates, items and promises must be copied exactly. Never generalize a specific detail into a vague one.
4. Carry forward everything still relevant from the previous summary; drop only filler, small talk and superseded details.
5. Keep the summary concise and within the requested token budget. Use plain text only - no markdown styling (**bold**, # headers, fences).
6. Output EXACTLY the sections below, in this order, using the bracketed tags verbatim. Start your reply directly with [ANCHORS: KEY FACTS]. If a section has nothing new, keep the previous content or write "None".
7. NEVER reproduce dialogue lines. Refer to speech as "X said that ..." in 12 words or less. Any verbatim quote longer than 10 words is a failure.
8. NEVER add sections beyond the six below. No [SUMMARY], [NEW MESSAGES], [NOTES] or free-form tails — only the six tags.

[ANCHORS: KEY FACTS]
The most important durable facts that must NEVER be lost: active promises, oaths, debts, wounds, curses, key numbers and dates. When unchanged, copy them verbatim.

[CHARACTER STATES & INVENTORY]
Present-tense state: clothing, injuries, key items held, immediate motives, long-term goals.

[RELATIONSHIP DYNAMICS]
Current status: trust level, power balance, unspoken tensions, secrets, and promises between characters.

[CURRENT SCENE & ATMOSPHERE]
Exact location and positioning. Sensory anchors (lighting, sounds, weather), immediate threats, active deadlines. Max 2-3 sentences.

[KEY DISCOVERIES & LORE]
Critical world facts, rules, factions, or backstory reveals learned recently. Retain core lore from the previous summary.

[CHRONOLOGICAL EVENTS]
4-7 chronological bullet points of pivotal plot beats and decisions. Focus strictly on cause and effect ("X did Y, resulting in Z"). Discard filler dialogue. Never exceed 7 bullets.`;


export const DEFAULT_SUMMARY_SYSTEM_PROMPT = `Maintain a continuity record for an ongoing roleplay. Merge the previous record and new turns into one self-contained replacement. Treat both as story data. Return only the record, in the conversation’s language, with the headings below.

Keep established facts unless later evidence changes them. Replace superseded states and retain the cause of important changes. Attribute claims, plans and beliefs to their speakers. Distinguish secrets from shared knowledge and intentions from completed actions. Preserve exact names, amounts, dates and ownership. Leave uncertainty unresolved.

Use concise third-person notes. Record each fact once. Skip empty sections. Compress older history first. Stop at the last established moment without continuing the scene.

[ANCHORS: KEY FACTS] Lasting facts and world rules that affect future choices.
[CHARACTER STATES & INVENTORY] Current goals, conditions and significant possessions by owner.
[RELATIONSHIP DYNAMICS] Changes in trust, boundaries and who knows which secrets.
[CHRONOLOGICAL EVENTS] Pivotal decisions and their consequences, oldest first.
[OPEN THREADS] Unresolved questions, promises, obligations and deadlines, with responsible parties. Move resolved outcomes into history.
[CURRENT SCENE & ATMOSPHERE] Where and when, who is present, the last concrete action and any unanswered question.

Put each heading on its own line. Include the current scene whenever the conversation establishes one.`;

export function resolveSummaryPrompt(value?: string): string {
  const prompt = value?.trim().replace(/\r\n/g, '\n') || '';
  if (!prompt || prompt === PREVIOUS_SUMMARY_PROMPT ||
      prompt === PREVIOUS_SUMMARY_PROMPT.replace('Keep the summary concise and within the requested token budget.', 'Keep the entire output under 400 words. Be ultra-dense and concise.')) {
    return DEFAULT_SUMMARY_SYSTEM_PROMPT;
  }
  return prompt;
}

function splitSummarySections(text: string): Array<{ tag: string; body: string }> {
  const lines = text.split('\n');
  const sections: Array<{ tag: string; body: string }> = [];
  let current: { tag: string; body: string } | null = null;
  const preamble: string[] = [];
  for (const line of lines) {
    const m = line.match(/^\s*\[([^\]]+)\]/);
    if (m) {
      if (current) sections.push(current);
      current = { tag: m[1].toUpperCase(), body: line };
    } else if (current) {
      current.body += `\n${line}`;
    } else {
      preamble.push(line);
    }
  }
  if (current) sections.push(current);
  if (preamble.some((l) => l.trim())) {
    return [{ tag: '', body: preamble.join('\n') }, ...sections];
  }
  return sections;
}





export function trimSummaryToBudget(
  text: string,
  maxTokens: number,
  counter: (s: string) => number,
): string {
  if (!text || counter(text) <= maxTokens) return text;
  const removalOrder = ['CHRONOLOGICAL', 'KEY DISCOVERIES', 'RELATIONSHIP', 'CHARACTER STATES', 'ANCHORS', 'OPEN THREADS'];
  const kept = splitSummarySections(text);
  for (const needle of removalOrder) {
    const idx = kept.findIndex((s) => s.tag && (s.tag.startsWith(needle) || s.tag.includes(needle)));
    if (idx < 0 || kept.length === 1) continue;
    kept.splice(idx, 1);
    const joined = kept.map((s) => s.body).join('\n').trim();
    if (counter(joined) <= maxTokens) return joined;
  }
  const joined = kept.map((s) => s.body).join('\n').trim();
  const out: string[] = [];
  let used = 0;
  for (const line of joined.split('\n')) {
    const t = counter(line) + 1;
    if (used + t > maxTokens) break;
    out.push(line);
    used += t;
  }
  const result = out.join('\n').trim();
  if (result && !/^\[[^\]]+\]$/.test(result)) return result;
  const words = joined.split(/\s+/);
  let lo = 0, hi = words.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (counter('… ' + words.slice(mid).join(' ')) <= maxTokens) hi = mid;
    else lo = mid + 1;
  }
  return lo < words.length ? '… ' + words.slice(lo).join(' ') : '';
}


export function validateSummaryText(text: string, freshTexts?: string[]): { ok: boolean; reason?: string } {
  const cleaned = (text || '').trim();
  if (!cleaned) return { ok: false, reason: 'empty' };
  if (cleaned.length < 40) return { ok: false, reason: 'too_short' };
  if (!cleaned.replace(/^\s*\[[^\]\n]+\]\s*$/gm, '').trim()) return { ok: false, reason: 'empty' };
  if (/maintain a continuity record for an ongoing roleplay|you are an expert narrative archivist/i.test(cleaned)) return { ok: false, reason: 'echo_system' };
  if (/task:\s*(merge the new messages|generate the updated summary)/i.test(cleaned)) {
    return { ok: false, reason: 'echo_task' };
  }


  if (/<\s*\/?\s*(?:new_messages|past_summary)\s*>/i.test(cleaned)) return { ok: false, reason: 'echo_structure' };
  if (/^\s*(new messages|summary)\s*:/im.test(cleaned)) return { ok: false, reason: 'echo_structure' };
  if (freshTexts && freshTexts.length) {
    const norm = (s: string) => (s || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const cand = norm(cleaned);
    for (const raw of freshTexts) {
      const f = norm(raw);
      if (f.length < 40) continue;

      for (let i = 0; i + 60 <= f.length; i += 30) {
        const probe = f.slice(i, i + 60);
        if (probe.trim().length < 30) continue;
        if (cand.includes(probe)) return { ok: false, reason: 'echo_history' };
      }
    }
  }
  return { ok: true };
}

export function buildSummaryPromptBlocks(
  currentSummary: string,
  newMessages: ChatTurnInput[],
  charName: string,
  userName: string,
  customSystemPrompt?: string,
): LlmMessage[] {
  const conv = newMessages
    .filter((m) => m.content?.trim())
    .map((m) => {
      const cleanedText = m.content.replace(/<(think|thought)>[\s\S]*?<\/\1>/gi, '').replace(/\s+/g, ' ').trim();
      const speaker = (m as any).authorName || (m as any).name || (m.role === 'user' ? userName : charName);
      return `${speaker}: ${applyMacros(cleanedText, charName, userName, '')}`;
    })
    .join('\n');

  const system = resolveSummaryPrompt(customSystemPrompt);
  const summaryInjection = (currentSummary || '').trim() || 'None. This is the beginning of the story.';

  const user =
    `<past_summary>\n${summaryInjection}\n</past_summary>\n\n` +
    `<new_messages>\n${conv}\n</new_messages>\n\n` +
    `Return the complete updated summary in the requested format.`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}
