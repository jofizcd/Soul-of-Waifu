import { extractJsonObject } from '../soul-memory-agent';
export interface WizardAnswers {
  concept: string;
  genres: string[];
  roles: string[];
  world: string;
  traits: string[];
  speech: string[];
  motive: string;
  ageSpecies: string;
  appearance: string;
  backstory: string;
  abilities: string;
  relationship: string[];
  meeting: string;
  tone: string;
  extra: string;
}
export type CardDetailLevel = 'brief' | 'standard' | 'rich';
export interface WizardGenOptions {
  detail: CardDetailLevel;
  greetingsCount: number;
  temperature: number;
}
export interface WizardCard {
  name: string;
  description: string;
  personality: string;
  scenario: string;
  first_message: string;
  alternate_greetings: string[];
  example_messages: string;
  creator_notes: string;
  tags: string[];
}
export const WIZARD_CARD_FIELDS: Array<keyof WizardCard> = [
  'name',
  'description',
  'personality',
  'scenario',
  'first_message',
  'alternate_greetings',
  'example_messages',
  'creator_notes',
  'tags',
];
export const CARD_DETAIL_FLOORS: Record<CardDetailLevel, number> = {
  brief: 2048,
  standard: 3072,
  rich: 4096,
};
const PROVIDER_OPTIONS = [
  'Mistral AI',
  'Open AI',
  'OpenRouter',
  'Anthropic',
  'Google Gemini',
  'DeepSeek',
  'Grok',
  'Qwen',
  'Z.AI',
  'Local LLM',
  'Player2',
] as const;
export function wizardProviderOptions(): string[] {
  return [...PROVIDER_OPTIONS];
}
const DETAIL_HINT: Record<'ru' | 'en', Record<CardDetailLevel, string>> = {
  ru: {
    brief: 'Кратко: каждое поле 1–3 предложения, без воды.',
    standard: 'Стандартно: развёрнутые поля, personality и scenario по 1–2 абзаца.',
    rich: 'Богато: детальные personality и scenario (3+ абзаца), живые диалоги в примерах.',
  },
  en: {
    brief: 'Brief: each field 1–3 sentences, no fluff.',
    standard: 'Standard: fleshed-out fields, personality and scenario 1–2 paragraphs each.',
    rich: 'Rich: detailed personality and scenario (3+ paragraphs), vivid dialogue in examples.',
  },
};
export function buildCardPrompt(
  answers: WizardAnswers,
  gen: WizardGenOptions,
  lang: 'ru' | 'en',
): Array<{ role: 'system' | 'user'; content: string }> {
  const ru = lang === 'ru';
  const lines: string[] = [];
  const push = (label: string, value: string | string[]) => {
    const v = Array.isArray(value) ? value.filter(Boolean).join(', ') : (value || '').trim();
    if (v) lines.push(`${label}: ${v}`);
  };

  push(ru ? 'Концепт' : 'Concept', answers.concept);
  push(ru ? 'Жанры' : 'Genres', answers.genres);
  push(ru ? 'Роли в истории' : 'Story roles', answers.roles);
  push(ru ? 'Мир/сеттинг' : 'World/setting', answers.world);
  push(ru ? 'Черты характера' : 'Personality traits', answers.traits);
  push(ru ? 'Манера речи' : 'Speech style', answers.speech);
  push(ru ? 'Внутренний мотив' : 'Core motive', answers.motive);
  push(ru ? 'Возраст и вид' : 'Age & species', answers.ageSpecies);
  push(ru ? 'Внешность' : 'Appearance', answers.appearance);
  push(ru ? 'Предыстория' : 'Backstory', answers.backstory);
  push(ru ? 'Способности' : 'Abilities', answers.abilities);
  push(ru ? 'Кем является {{user}}' : 'Who {{user}} is', answers.relationship);
  push(ru ? 'Первая встреча' : 'First encounter', answers.meeting);
  push(ru ? 'Тон истории' : 'Story tone', answers.tone);
  push(ru ? 'Дополнительно учесть' : 'Also consider', answers.extra);

  const fieldsSpec = [
    '"name": character name (short, memorable)',
    '"description": 2–4 sentences: who they are, looks, role',
    '"personality": in-depth personality, habits, fears, desires',
    '"scenario": current situation and setting where {{user}} meets them',
    '"first_message": opening in-character message (may use *actions*)',
    gen.greetingsCount > 0
      ? `"alternate_greetings": array of exactly ${gen.greetingsCount} alternative opening messages`
      : '"alternate_greetings": []',
    '"example_messages": short <START> dialogue sample showing their voice',
    '"creator_notes": brief author notes (lore hooks, limits)',
    '"tags": array of 3–8 short lowercase tags (genre, archetype, traits, setting)',
  ];

  const system = ru
    ? `Ты — автор карточек персонажей для ролевых чатов (формат TavernAI v2). Ответь ТОЛЬКО одним JSON-объектом без markdown-ограждений и комментариев. Весь текст карточки — на русском языке.\n${DETAIL_HINT.ru[gen.detail]}\nПоля:\n${fieldsSpec.join('\n')}`
    : `You are a character card author for roleplay chats (TavernAI v2 format). Reply with ONLY a single JSON object, no markdown fences, no commentary. Write the whole card in English.\n${DETAIL_HINT.en[gen.detail]}\nFields:\n${fieldsSpec.join('\n')}`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: lines.join('\n') },
  ];
}

function asCleanString(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function asStringArray(v: unknown, limit = 12): string[] {
  const src: unknown[] = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  const out: string[] = [];
  for (const item of src) {
    const s = asCleanString(item);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= limit) break;
  }
  return out;
}


export function parseCardResponse(text: string): WizardCard | null {
  const obj = extractJsonObject(text || '');
  if (!obj) return null;
  const card: WizardCard = {
    name: asCleanString(obj.name).slice(0, 80),
    description: asCleanString(obj.description),
    personality: asCleanString(obj.personality),
    scenario: asCleanString(obj.scenario),
    first_message: asCleanString(obj.first_message ?? obj.firstMessage),
    alternate_greetings: asStringArray(obj.alternate_greetings ?? obj.alternateGreetings, 5),
    example_messages: asCleanString(obj.example_messages ?? obj.exampleMessages),
    creator_notes: asCleanString(obj.creator_notes ?? obj.creatorNotes),
    tags: asStringArray(obj.tags, 12),
  };
  const hasAny = WIZARD_CARD_FIELDS.some((f) => {
    const v = card[f];
    return Array.isArray(v) ? v.length > 0 : v.length > 0;
  });
  return hasAny ? card : null;
}


export function splitTags(raw: string): string[] {
  return (raw || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}


export function mergeTags(...lists: string[][]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const raw of list) {
      const t = (raw || '').trim();
      if (!t) continue;
      const key = t.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(t);
    }
  }
  return out;
}
