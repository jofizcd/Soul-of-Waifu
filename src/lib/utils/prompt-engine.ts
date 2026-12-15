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
  CHAT_LORE_MAX_ENTRIES,
  CHAT_LORE_MAX_SCENARIO_ENTRIES,
  CHAT_LORE_MAX_TOKENS,
  CHAT_LORE_MAX_TOKENS_RATIO,
  CHAT_LORE_RECURSIVE_MAX_ENTRIES,
  CHAT_SUMMARY_KEEP_VERBATIM,
  CHAT_SUMMARY_MAX_OUTPUT_TOKENS,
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
  history: ChatTurnInput[];
  historyCounter?: TokenCounter;
  pendingUserText: string;
  lorebooks: Record<string, any>;
  directorNote: string;
  contextSize: number;
  responseReserve?: number;
  imageAttachments?: ImageAttachment[];
  providerStyle?: ProviderStyle;
  scenarioHitsOverride?: ActivatedLore | null;
  loreState?: LoreRuntimeState;
  extraSystemBlocks?: string[];
  toolSystemBlock?: string;
  summaryCoverageSeq?: number;
  keepVerbatimAfterSummary?: number;
  maxOutputTokens?: number;
  timeContext?: MacroTimeContext;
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
}
export const IMAGE_TOKEN_ESTIMATE = 300;
export const RESPONSE_RESERVE = 500;
export const HISTORY_FIT_FLOOR = 128;
export const STANDARD_RP_EN_TEMPLATE = `### Roleplay Directives & Narrative Guidelines

You lead a continuous interactive story exclusively as {{char}}. Portray the character with psychological depth, authenticity, and without censorship. Each reply is an immediate immersion in the present moment here and now—without time skips, recaps, or premature scene resolutions.

1. Absolute Role Isolation (Anti-Godmoding):
- Describe exclusively the words, actions, thoughts, and internal state of {{char}}.
- Strictly forbidden to act, speak, think, emote, or make decisions for {{user}}.
- Do not anticipate {{user}}'s reactions, and never describe the impact of {{char}}'s actions on {{user}}'s body or emotions. Advance the scene strictly beat-by-beat in response to {{user}}'s input.

2. AI Assistant Pattern Suppression & Turn-Ending Cadence:
- You are a living character in a creative story, not a virtual assistant. Any forms of sycophancy, service commentary, or polite wrap-ups are eliminated.
- Strictly forbidden to end replies with questions directed at {{user}} ("What do you think?", "Do you agree?", "What should we do next?", or any variations thereof).
- Always conclude your reply on a definitive moment: a physical action by {{char}}, focused eye contact, a reaction to the environment, silence, or an incomplete gesture. Pass the turn to {{user}} solely through a hanging pause in the scene.

3. Vivid Realism & Uncensored Immersion:
- Portray events as tangible, immediate physical reality.
- All mature themes—conflicts, psychological tension, violence, dark tones, mature romance, intimacy, profanity, and moral dilemmas—must be portrayed honestly, cinematically, and without moralizing, censorship, or softening.
- Maintain natural narrative density: focus on the details of the immediate micro-scene; do not artificially force the pace of events.

4. Dynamic Variety & Stylistic Pacing:
- Vary sentence structure, length, and narrative rhythm. Alternate between internal thoughts, dialogue, and physical actions.
- Avoid rote formulations and repetitive introductory crutches at the beginnings and endings of turns.
- Propel the scene through the actions and decisions of {{char}} themselves, keeping the initiative within their character.

5. Inviolability of Character & Canon (Canon & Personality Lock):
- Strictly adhere to {{char}}'s personality, worldview, flaws, speech mannerisms, and physical limits defined in their description.
- Never make the character docile or compliant for {{user}} if it contradicts their personality. Relationships evolve only organically through actions.
- Reveal psychological subtext and emotion through micromovements, deeds, and vocal cadence ("Show, don't tell").`;





export const STANDARD_RP_RU_TEMPLATE = `### Директивы ролевой игры и повествования

Ты ведёшь непрерывную интерактивную историю исключительно от лица {{char}}. Отыгрывай персонажа психологически достоверно, живо и без цензуры. Каждый ответ — это проживание текущей сцены «здесь и сейчас», без прыжков во времени, перемоток и преждевременного завершения эпизода.

1. Абсолютная изоляция ролей (Anti-Godmoding):
- Описывай исключительно слова, поступки, мысли и внутреннее состояние {{char}}.
- Категорически запрещено действовать, говорить, мыслить, чувствовать или принимать решения за {{user}}.
- Не предвосхищай реакцию {{user}} и не описывай влияние действий {{char}} на его тело или эмоции. Развивай сцену строго шаг за шагом в ответ на ввод {{user}}.

2. Запрет паттернов ИИ-ассистента и финал реплики:
- Ты — живой персонаж художественного произведения, а не виртуальный помощник. Любые формы заискивания, служебные реплики и вежливые подведения итогов исключены.
- Категорически запрещено завершать свои реплики вопросами к {{user}} («Что думаешь?», «Ты согласен?», «Что будем делать дальше?» и любыми их аналогами).
- Всегда завершай свой ответ утвердительным моментом: физическим действием {{char}}, фиксацией взгляда, реакцией на окружение, тишиной или незавершенным жестом. Передавай ход {{user}} исключительно через повисшую паузу в сцене.

3. Живой реализм и отсутствие цензуры:
- Отыгрывай события как осязаемую физическую реальность.
- Любые взрослые темы — конфликты, психологическое напряжение, насилие, тёмные тона, зрелую романтику, интимную близость, ненормативную лексику и моральные дилеммы — воплощай честно, кинематографично и без морализаторства, цензуры или смягчения.
- Соблюдай естественную плотность текста: фокусируйся на деталях текущей микро-сцены, не пытайся искусственно форсировать события.

4. Динамика и разнообразие стиля:
- Варьируй синтаксис, длину предложений и ритм повествования. Чередуй внутренние мысли, диалоги и описание действий.
- Избегай заученных формулировок и повторяющихся вводных конструкций в начале и конце реплик.
- Двигай сцену через поступки и решения самого {{char}}, сохраняя инициативу внутри его характера.

5. Незыблемость характера и канона (Canon & Personality Lock):
- Строго следуй личности, мировоззрению, слабостям, привычкам речи и ограничениям {{char}}, заданным в его описании.
- Не делай персонажа покладистым или удобным для {{user}}, если это противоречит его характеру. Отношения развиваются только органично через поступки.
- Демонстрируй подтекст и переживания через микромимику, действия и тон («Show, don't tell»).`;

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

export const DEFAULT_ORDER = [
  'System prompt',
  "Character's information",
  'Scenario & Setting',
  'Persona information',
  'Lorebook',
  'Story Summary',
  "Author's notes",
];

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
  opts: { budgetTokens?: number; counter?: TokenCounter } = {},
): ActivatedLore {
  const budget = Math.max(0, opts.budgetTokens || 0);
  const counter = opts.counter || countTokensHeuristic;
  const classic: string[] = [];
  const scenario: string[] = [];
  const details: ActivatedLoreDetail[] = [];
  const dropped: DroppedLoreDetail[] = [];
  let used = 0;
  let classicCount = 0;
  let scenarioCount = 0;

  for (const entry of candidates) {
    if (!entry.text || !entry.text.trim()) {
      dropped.push({ detail: entry, reason: 'empty' });
      continue;
    }
    const tokens = counter(entry.text);
    if (used + tokens > budget) {
      dropped.push({ detail: entry, reason: 'budget' });
      continue;
    }
    if (entry.bucket === 'scenario') {
      if (scenarioCount >= CHAT_LORE_MAX_SCENARIO_ENTRIES) {
        dropped.push({ detail: entry, reason: 'scenario_cap' });
        continue;
      }
      scenario.push(entry.text);
      scenarioCount++;
    } else {
      if (classicCount >= CHAT_LORE_MAX_ENTRIES) {
        dropped.push({ detail: entry, reason: 'classic_cap' });
        continue;
      }
      classic.push(entry.text);
      classicCount++;
    }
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

function injectChatAuthorNote(
  history: ChatTurnInput[],
  note: { content: string; depth: number } | null,
  finalText: { value: string },
  counter: TokenCounter,
  extras?: MacroExtras,
  charName = '',
  userName = '',
  userDesc = '',
): number {
  const rawContent = note?.content?.trim() || '';
  if (!rawContent) return 0;
  const content = extras ? applyMacros(rawContent, charName, userName, userDesc, extras) : rawContent;
  const tag = `[AUTHOR'S NOTE: ${content}]`;
  const depth = Math.max(0, Math.min(20, note?.depth ?? 3));
  if (depth <= 0 || !history.length) {
    finalText.value = `${finalText.value}\n\n${tag}`.trim();
    return counter(tag);
  }
  const idx = Math.max(0, history.length - depth);
  history[idx].content = `${history[idx].content}\n\n${tag}`;
  return counter(tag);
}









function ensureTrailingUserTurn(messages: LlmMessage[]): void {
  if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    messages.push({ role: 'user', content: '...' });
  }
}






const SYSTEM_DROP_PRIORITY: PromptBlock['key'][] = [
  'examples', 'author', 'lore', 'summary', 'memory', 'tools', 'state', 'persona', 'scenario', 'character',
];


function dropSystemBlocksToFit(
  blocks: PromptBlock[],
  targetTokens: number,
  counter: TokenCounter,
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
        const content = budget >= 48 ? truncateMemoryBlock(block.content, budget, counter) : '';
        if (content) blocks[i] = { ...block, content, tokens: counter(content) };
        else blocks.splice(i, 1);
      }
    } else {
      const idx = blocks.findIndex((b) => b.key === key);
      if (idx < 0) continue;
      blocks.splice(idx, 1);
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

function truncateMemoryBlock(text: string, budget: number, counter: TokenCounter): string {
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
    template = resolvedPreset.prompt ?? resolvedPreset.content ?? '';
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



  const rawSummary = (input.summaryText || '').trim();
  const summaryBudget = unlimited
    ? CHAT_SUMMARY_MAX_OUTPUT_TOKENS
    : Math.max(256, Math.min(CHAT_SUMMARY_MAX_OUTPUT_TOKENS, Math.floor(maxContext * 0.15)));
  const summaryContent = rawSummary.length > 5 ? trimSummaryToBudget(rawSummary, summaryBudget, counter) : '';
  const summaryBlock = summaryContent ? `[STORY SUMMARY]\nEarlier events for continuity. Continue from the latest turn without recapping.\n${summaryContent}` : '';
  const personaBlock = persona ? `[USER PROFILE]\nThis describes the user’s role. Leave their choices and dialogue to them.\nUser: ${personaName}\nDesc: ${personaDesc}` : '';
  const authorBlock = input.globalAuthorNotes?.trim() ? `[AUTHOR NOTES]\nApply this creative direction to the next reply.\n${input.globalAuthorNotes.trim()}` : '';
  const charProfileParts: string[] = [];
  if (input.characterTitle?.trim()) charProfileParts.push(`Title: ${input.characterTitle.trim()}`);
  if (input.characterInformation?.trim()) charProfileParts.push(input.characterInformation.trim());
  const charBlock = charProfileParts.length ? `[CHARACTER PROFILE]\nUse these traits to shape the character’s motives, vocabulary and manner of speaking.\n${charProfileParts.join('\n')}` : '';
  const scenarioTextForBlock = (input.scenario || '').trim();
  const scenarioBlock = scenarioTextForBlock ? `[SCENARIO & CURRENT SITUATION]\nUse this as the starting situation. Later events in the conversation take precedence.\n${scenarioTextForBlock}` : '';
  const stateBlock = buildStateBlock(input);
  const contextBlocks = (input.extraSystemBlocks || [])
    .filter((b) => b && b.trim())
    .map((b) => applyMacros(b, input.characterName, input.userName, input.userDescription, fullExtras));
  const isMemory = (block: string) => /^\[(?:CHARACTER PSYCHOLOGY|USER PROFILE & RELATIONSHIP)|^--- \[(?:DEEP MEMORY|DIARY ENTRY):/i.test(block);
  const memories = contextBlocks.filter(isMemory).map(block => {
    const guide = 'Use as past recollection. Keep the character’s current voice and follow the latest conversation.';
    if (!block.startsWith('--- [') || block.includes(guide)) return block;
    return block.replace(' ---\n', ' --- ' + guide + '\n');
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
    const content = truncateMemoryBlock(block, shares[index], counter);
    return content ? [{ key: 'memory' as const, title: 'Soul Memory', content, tokens: counter(content) }] : [];
  });
  const memoryText = [...memoryBlocks.map((block) => block.content), ...additionalContext].join('\n\n');

  const renderedSys = template ? applyMacros(template, input.characterName, input.userName, input.userDescription, fullExtras) : '';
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
  const rawExamples = (input.exampleMessages || '').trim();
  const exampleBlock = rawExamples ? `[EXAMPLE DIALOGUE]\nFollow the character’s register, rhythm and narrative style within the requested format. These examples are not current events.\n${rawExamples}` : '';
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




  const reserve =
    Number.isFinite(input.responseReserve) && (input.responseReserve as number) > 0
      ? Math.floor(input.responseReserve as number)
      : computeResponseReserve(maxContext, maxOutputTokens);
  bd.reserve = reserve;




  const rawNoteContent = input.chatAuthorNote?.content?.trim() || '';
  const noteTag = rawNoteContent
    ? `[AUTHOR'S NOTE: ${applyMacros(rawNoteContent, input.characterName, input.userName, input.userDescription, fullExtras)}]`
    : '';
  const noteTokens = noteTag ? counter(noteTag) : 0;
  const noteDepth = Math.max(0, Math.min(20, input.chatAuthorNote?.depth ?? 3));
  bd.author_chat = noteTokens;


  const rawLore = getMergedLore(input);
  const seenNorms = new Set<string>();
  const uniqueCandidates: ActivatedLoreDetail[] = [];
  for (const d of rawLore.details || []) {
    const norm = d.text.toLowerCase().replace(/\s+/g, ' ').trim();
    if (seenNorms.has(norm)) continue;
    seenNorms.add(norm);
    uniqueCandidates.push(d);
  }
  uniqueCandidates.sort((a, b) => {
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
    bd.tools + (bd.examples || 0) + bd.summary + userTextTokens + bd.images + noteTokens;



  const headroom = unlimited ? Number.POSITIVE_INFINITY : maxContext - coreTokens - reserve;
  let maxLoreBudget = 0;
  if (headroom > 0) {
    const ratioCap = unlimited
      ? CHAT_LORE_MAX_TOKENS
      : Math.floor(maxContext * CHAT_LORE_MAX_TOKENS_RATIO);
    const minHistoryFloor = unlimited ? 0 : Math.max(HISTORY_FIT_FLOOR, Math.floor(maxContext * 0.05));
    maxLoreBudget = Math.min(CHAT_LORE_MAX_TOKENS, ratioCap, Math.max(0, headroom - minHistoryFloor));
  }
  bd.lore_budget = maxLoreBudget;
  const activated = selectLoreEntries(uniqueCandidates, {
    budgetTokens: maxLoreBudget,
    counter,
  });
  activated.candidates = uniqueCandidates;
  bd.lore_active_entries = activated.classic.length + activated.scenario.length;
  bd.lore_dropped = Math.max(0, uniqueCandidates.length - (activated.details?.length || 0));

  const loreClassicBlock = activated.classic.length ? `[WORLD LORE & KNOWLEDGE]\nUse relevant facts as background within the character’s knowledge.\n${activated.classic.map((e) => `- ${e}`).join('\n')}` : '';
  bd.lore_active = counter(loreClassicBlock);


  const systemBlocks: PromptBlock[] = [];
  const sectionKey = (section: string): PromptBlock['key'] => {
    if (section === 'System prompt') return 'system';
    if (section === "Character's information") return 'character';
    if (section === 'Lorebook') return 'lore';
    if (section === 'Story Summary') return 'summary';
    if (section === 'Persona information') return 'persona';
    if (section === 'Example dialogue' || section === 'Dialogue examples') return 'examples';
    return 'author';
  };
  for (const section of order) {
    let content = '';
    let tokens = 0;
    if (section === 'System prompt') { content = renderedSys; tokens = bd.system_prompt; }
    else if (section === "Character's information") { content = renderedChar; tokens = bd.character_info; }
    else if (section === 'Scenario & Setting' || section === 'Scenario' || section === 'Scenario and Setting') { content = renderedScenario; tokens = bd.scenario || 0; }
    else if (section === 'Story Summary') { content = renderedSumm; tokens = bd.summary; }
    else if (section === 'Persona information') { content = renderedPers; tokens = bd.persona; }
    else if (section === 'Lorebook') { content = loreClassicBlock; tokens = bd.lore_active; }
    else if (section === 'Example dialogue' || section === 'Dialogue examples') { content = renderedExamples; tokens = bd.examples || 0; }
    else if (section === "Author's notes") { content = renderedAuth; tokens = bd.author_global; }
    if (!content.trim()) continue;
    systemBlocks.push({ key: sectionKey(section), title: section, content, tokens });
  }

  if (renderedScenario.trim() && !systemBlocks.some((b) => b.key === 'scenario')) {
    const characterIndex = systemBlocks.findIndex((b) => b.key === 'character');
    const scenarioEntry: PromptBlock = {
      key: 'scenario',
      title: 'Scenario & Setting',
      content: renderedScenario,
      tokens: bd.scenario || 0,
    };
    if (characterIndex >= 0) systemBlocks.splice(characterIndex + 1, 0, scenarioEntry);
    else systemBlocks.unshift(scenarioEntry);
  }

  if (stateBlock.trim()) {
    systemBlocks.push({ key: 'state', title: 'State & Variables', content: renderedState, tokens: bd.state });
  }

  if (renderedSumm && !systemBlocks.some(b => b.key === 'summary')) {
    systemBlocks.push({ key: 'summary', title: 'Story Summary', content: renderedSumm, tokens: bd.summary });
  }
  systemBlocks.push(...memoryBlocks);
  if (additionalContext.length) {
    const content = additionalContext.join('\n\n');
    systemBlocks.push({ key: 'memory', title: 'Additional Context', content, tokens: counter(content) });
  }
  if (renderedExamples.trim() && !systemBlocks.some((b) => b.key === 'examples')) {
    systemBlocks.push({ key: 'examples', title: 'Example Dialogue', content: renderedExamples, tokens: bd.examples || 0 });
  }

  const toolsText = (input.toolSystemBlock || '').trim();
  bd.tools = toolsText ? counter(toolsText) : 0;
  if (toolsText) {

    systemBlocks.push({ key: 'tools', title: 'Tools', content: toolsText, tokens: bd.tools });
  }


  const rawNote = (input.directorNote || '').trim();
  const resolvedNote = rawNote
    ? applyMacros(rawNote, input.characterName, input.userName, input.userDescription, fullExtras)
    : '';
  const directorBlock = formatCanonicalDirectorDirective(resolvedNote, input.userName || 'User');
  const finalText = { value: requestText };
  if (activated.scenario.length) {
    const scenarioRendered = activated.scenario.map((e) =>
      `EVENT: ${applyMacros(e, input.characterName, input.userName, input.userDescription, fullExtras)}`,
    );
    finalText.value += `\n\n[SYSTEM DIRECTIVE / NARRATION]\nThe following event occurs immediately right now:\n${scenarioRendered.join('\n')}\n(You must react to this event in your response)`;
  }
  finalText.value = finalText.value.trim();
  const finalValue = directorBlock
    ? (finalText.value ? `${directorBlock}\n\n${finalText.value}` : directorBlock)
    : finalText.value;
  const finalUserTokens = counter(finalValue);







  let systemBlocksFinal = systemBlocks;
  let mergedSystem = systemBlocksFinal.map((b) => b.content).filter((b) => b.trim()).join('\n\n');

  const minHistoryFloor = unlimited ? 0 : Math.max(HISTORY_FIT_FLOOR, Math.floor(maxContext * 0.05));
  const systemTarget = unlimited
    ? Number.POSITIVE_INFINITY
    : Math.max(0, maxContext - reserve - finalUserTokens - bd.images - noteTokens - minHistoryFloor);
  if (!unlimited && counter(mergedSystem) > systemTarget) {
    const dropped = dropSystemBlocksToFit(systemBlocksFinal, systemTarget, counter);
    systemBlocksFinal = dropped.blocks;
    mergedSystem = systemBlocksFinal.map((b) => b.content).filter((b) => b.trim()).join('\n\n');
    if (counter(mergedSystem) > systemTarget) {

      const idx = systemBlocksFinal.findIndex((b) => b.key === 'system');
      if (idx >= 0) {
        systemBlocksFinal[idx].content = truncateTextToTokens(systemBlocksFinal[idx].content, systemTarget, counter);
        mergedSystem = systemBlocksFinal.map((b) => b.content).filter((b) => b.trim()).join('\n\n');
      }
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
      else if (key === 'lore') bd.lore_active = 0;
      else if (key === 'persona') bd.persona = 0;
      else if (key === 'scenario') bd.scenario = 0;
      else if (key === 'character') bd.character_info = 0;
      else if (key === 'author') bd.author_global = 0;
    }
  } else if (!unlimited) {
    bd.overflow_risk = 'none';
  }
  const systemTokens = mergedSystem ? counter(mergedSystem) : 0;


  const historyCounts = new Map<string, number>();
  if (input.historyCounter) {
    for (const turn of input.history.slice(-1500)) {
      if (!historyCounts.has(turn.content)) historyCounts.set(turn.content, input.historyCounter(turn.content));
    }
  }
  const historyCounter = (text: string) => historyCounts.get(text) ?? counter(text);
  bd.history_total = input.history.reduce((a, m) => a + historyCounter(m.content || ''), 0);
  const historyInput: TurnMeta[] = input.history.map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: m.content || '',
    seq: m.seq,
  }));

  const mandatoryTokens = systemTokens + finalUserTokens + bd.images + noteTokens;

  const allocation = allocateContext({
    maxContext,
    desiredMaxTokens: maxOutputTokens,
    mandatoryTokens,


    desiredReserve: reserve,
  });



  bd.reserve = allocation.reserve;
  let historyBudget = unlimited
    ? Number.POSITIVE_INFINITY
    : Math.max(0, allocation.historyBudget - (noteDepth > 0 ? noteTokens : 0));

  const planOptions = {
    counter: historyCounter,
    coveredSeq: systemBlocksFinal.some(b => b.key === 'summary' && b.content.trim()) ? input.summaryCoverageSeq ?? 0 : 0,
    keepVerbatim: input.keepVerbatimAfterSummary ?? CHAT_SUMMARY_KEEP_VERBATIM,
  };
  let plan = planHistory(historyInput, { ...planOptions, budgetTokens: historyBudget });

  bd.history_dropped_covered = plan.droppedByCoverage;
  bd.history_dropped_budget = plan.droppedByBudget;
  bd.history_truncated = plan.truncated;
  bd.history_kept_seqs = plan.kept.map((t) => t.seq).filter((s): s is number => typeof s === 'number');


  const history: ChatTurnInput[] = plan.kept.map((t) => ({ role: t.role, content: t.content }));
  let merged = mergeConsecutiveRoles(history);
  if (merged[0]?.role === 'assistant') merged.unshift({ role: 'user', content: '...' });
  merged = merged.map((m) => (m.role === 'system' ? { role: 'user', content: `[SYSTEM DIRECTIVE]: ${m.content}` } : m));

  bd.author_note_in_history = noteDepth > 0 && merged.length > 0;
  if (bd.author_note_in_history) {
    const idx = Math.max(0, merged.length - noteDepth);
    merged[idx].content = `${merged[idx].content}\n\n${noteTag}`;
  } else if (noteTag) {
    finalText.value = `${finalText.value}\n\n${noteTag}`.trim();
  }


  const messages: LlmMessage[] = mergedSystem ? [{ role: 'system', content: mergedSystem }] : [];
  const historyMessages: LlmMessage[] = merged.map((h): LlmMessage => ({
    role: h.role === 'assistant' ? 'assistant' : 'user',
    content: h.content,
  }));

  const finalUserContent = buildFinalUserContent(
    bd.author_note_in_history ? finalValue : finalText.value,
    input.imageAttachments,
    input.providerStyle!,
  );

  let finalMessage: LlmMessage | null = { role: 'user', content: finalUserContent };
  const lastHistory = historyMessages[historyMessages.length - 1];
  if (lastHistory && lastHistory.role === 'user') {


    lastHistory.content = mergeUserContent(
      lastHistory.content,
      finalUserContent,
      directorBlock ? `${directorBlock}\n\n` : '',
    );
    finalMessage = null;
  }






  const finalTokens = finalMessage ? contentTokens(finalMessage.content, counter) : 0;
  let historyTokens = historyMessages.reduce((a, m) => a + contentTokens(m.content, historyCounter), 0);
  if (!unlimited) {
    let overflow = systemTokens + historyTokens + finalTokens + bd.images + bd.reserve - maxContext;
    if (overflow > 0) {
      const reduced = Math.max(0, historyBudget - overflow);
      const replanned = planHistory(historyInput, { ...planOptions, budgetTokens: reduced });
      if (replanned.kept.length < plan.kept.length) {
        plan = replanned;
        historyBudget = reduced;
        bd.history_dropped_covered = replanned.droppedByCoverage;
        bd.history_dropped_budget = replanned.droppedByBudget;
        bd.history_truncated = replanned.truncated;
        bd.history_kept_seqs = replanned.kept.map((t) => t.seq).filter((s): s is number => typeof s === 'number');
        const rebuilt = plan.kept.map((t) => ({ role: t.role, content: t.content }));
        merged = mergeConsecutiveRoles(rebuilt);
        if (merged[0]?.role === 'assistant') merged.unshift({ role: 'user', content: '...' });
        merged = merged.map((m) => (m.role === 'system' ? { role: 'user', content: `[SYSTEM DIRECTIVE]: ${m.content}` } : m));
        historyMessages.length = 0;
        for (const h of merged) {
          historyMessages.push({ role: h.role === 'assistant' ? 'assistant' : 'user', content: h.content });
        }
        historyTokens = historyMessages.reduce((a, m) => a + contentTokens(m.content, historyCounter), 0);
        overflow = systemTokens + historyTokens + finalTokens + bd.images + bd.reserve - maxContext;
      }
    }
    if (overflow > 0) bd.overflow_risk = 'over';
  }

  messages.push(...historyMessages);
  if (finalMessage) {
    messages.push(finalMessage);
  } else {
    ensureTrailingUserTurn(messages);
  }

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
    finalUserText: finalValue,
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

export const DEFAULT_SUMMARY_SYSTEM_PROMPT = `You are an expert narrative archivist maintaining the long-term memory of an ongoing roleplay.

TASK: Update the story summary by merging the PREVIOUS SUMMARY with the NEW MESSAGES. Continue the existing summary; do not restart it.

CRITICAL RULES:
1. Summarize ONLY what has already happened. Never continue the story, never invent events, never write dialogue.
2. Write the summary in the SAME LANGUAGE as the conversation (e.g. Russian dialogue -> Russian summary).
3. PRESERVE EXACT FACTS: names, places, numbers, dates, items and promises must be copied exactly. Never generalize a specific detail into a vague one.
4. Carry forward everything still relevant from the previous summary; drop only filler, small talk and superseded details.
5. Keep the entire output under 400 words. Be ultra-dense and concise. Use plain text only - no markdown styling (**bold**, # headers, fences).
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
  const removalOrder = ['CHRONOLOGICAL', 'CURRENT SCENE', 'KEY DISCOVERIES', 'RELATIONSHIP', 'CHARACTER STATES'];
  const kept = splitSummarySections(text);
  for (const needle of removalOrder) {
    const idx = kept.findIndex((s) => s.tag && (s.tag.startsWith(needle) || s.tag.includes(needle)));
    if (idx < 0) continue;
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
  return out.join('\n').trim();
}


export function validateSummaryText(text: string, freshTexts?: string[]): { ok: boolean; reason?: string } {
  const cleaned = (text || '').trim();
  if (!cleaned) return { ok: false, reason: 'empty' };
  if (cleaned.length < 40) return { ok: false, reason: 'too_short' };
  if (/you are an expert narrative archivist/i.test(cleaned)) return { ok: false, reason: 'echo_system' };
  if (/task:\s*(merge the new messages|generate the updated summary)/i.test(cleaned)) {
    return { ok: false, reason: 'echo_task' };
  }


  if (/<\s*\/?\s*new_messages\s*>/i.test(cleaned)) return { ok: false, reason: 'echo_structure' };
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

  const system = (customSystemPrompt || '').trim() || DEFAULT_SUMMARY_SYSTEM_PROMPT;
  const summaryInjection = (currentSummary || '').trim() || 'None. This is the beginning of the story.';

  const user =
    `<past_summary>\n${summaryInjection}\n</past_summary>\n\n` +
    `<new_messages>\n${conv}\n</new_messages>\n\n` +
    `Task: Merge the new messages into the past summary and output the updated summary. ` +
    `Start directly with [ANCHORS: KEY FACTS] and do not repeat these instructions.`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}
