import { stripReasoningBlocks } from './reasoning-tags';
export interface ParsedModelOutput {
  cleanText: string;
  thought: string;
  emotion?: string;
}
export interface DiceRollRequest {
  notation: string;
  label?: string;
  dc?: number;
}
export interface DiceRollResult {
  label: string;
  notation: string;
  rolls: number[];
  modifier: number;
  total: number;
  dc?: number;
  success?: boolean;
  is_critical_success?: boolean;
  is_critical_failure?: boolean;
  formatted_text: string;
  error?: string;
  outcome?: 'strong' | 'weak' | 'failure' | 'extreme' | 'fumble';
}
export interface DangerClockData {
  id: string;
  name: string;
  segments: number;
  filled: number;
  description?: string;
  is_active: boolean;
}
export interface ThinkingBlock {
  thought: string;
  cleanText: string;
  cleanContent?: string;
}
export function extractThinkingBlock(rawText: string): ThinkingBlock {
  if (!rawText) return { thought: '', cleanText: '' };
  const { thought, clean } = stripReasoningBlocks(rawText);
  if (thought || clean !== rawText) {
    return { thought, cleanText: clean, cleanContent: clean };
  }
  const bracketRegex = /\[Thinking:\s*([\s\S]*?)\]/i;
  const bracketMatch = rawText.match(bracketRegex);
  if (bracketMatch) {
    const cleanText = rawText.replace(bracketMatch[0], '').trim();
    return {
      thought: bracketMatch[1].trim(),
      cleanText,
      cleanContent: cleanText,
    };
  }
  return { thought: '', cleanText: rawText, cleanContent: rawText };
}
export function formatDirectorNoteDirective(directorNote: string | null | undefined): string {
  if (!directorNote || !directorNote.trim()) return '';
  return `[Director's Note: ${directorNote.trim()}]`;
}


export function formatCanonicalDirectorDirective(directorNote: string, userName = 'User'): string {
  const cleanNote = (directorNote || '').trim();
  if (!cleanNote) return '';
  return (
    `[DIRECTOR'S SCENE DIRECTIVE / EVENT for this turn only:\n` +
    `${cleanNote}\n` +
    `React naturally to ${userName} while incorporating this scene event.]`
  );
}


export const CANONICAL_EMOTIONS = [
  'admiration', 'amusement', 'anger', 'annoyance', 'approval', 'caring',
  'confusion', 'curiosity', 'desire', 'disappointment', 'disapproval', 'disgust',
  'embarrassment', 'excitement', 'fear', 'gratitude', 'grief', 'love',
  'nervousness', 'neutral', 'optimism', 'pride', 'realization', 'relief',
  'remorse', 'surprise', 'joy', 'sadness',
];


const EMOTION_ALIASES: Readonly<Record<string, string>> = {
  angry: 'anger',
  blush: 'embarrassment',
  happy: 'joy',
  smug: 'joy',
  sad: 'sadness',
  surprised: 'surprise',
};

const EMOTION_TAG_RE_WITH_ALIASES = new RegExp(
  `\\[(${CANONICAL_EMOTIONS.join('|')}|${Object.keys(EMOTION_ALIASES).join('|')})\\]`,
  'i',
);


function canonicalEmotionTag(raw: string): string | null {
  const key = raw.trim().toLowerCase();
  if ((CANONICAL_EMOTIONS as readonly string[]).includes(key)) return key;
  return EMOTION_ALIASES[key] ?? null;
}


export function extractEmotionTag(text: string): { text: string; emotion: string | null } {
  if (!text) return { text, emotion: null };
  const m = EMOTION_TAG_RE_WITH_ALIASES.exec(text);
  if (!m) return { text, emotion: null };
  return { text: text.replace(m[0], '').trim(), emotion: canonicalEmotionTag(m[1]) };
}


export function parseModelOutput(raw: string): ParsedModelOutput {
  const { thought, cleanText: step1Text } = extractThinkingBlock(raw);
  let text = step1Text;

  const emotionMatch = EMOTION_TAG_RE_WITH_ALIASES.exec(text);
  const emotion = emotionMatch ? canonicalEmotionTag(emotionMatch[1]) ?? undefined : undefined;
  if (emotionMatch && emotion) {
    text = text.replace(emotionMatch[0], '').trim();
  }

  return {
    cleanText: text,
    thought,
    emotion
  };
}


export function stripStateUpdateTags(raw: string): string {
  if (!raw) return raw;
  const fullRe = /<\s*(?:state_update|update_state|state-update|update-state)\s*>[\s\S]*?<\s*\/\s*(?:state_update|update_state|state-update|update-state)\s*>/gi;
  let clean = raw.replace(fullRe, '').trim();
  const openRe = /<\s*(?:state_update|update_state|state-update|update-state)\s*>[\s\S]*$/i;
  clean = clean.replace(openRe, '').trim();
  return clean;
}


export function stripPartialStateTag(text: string): string {
  if (!text || !text.includes('<')) return text;
  if (/<\s*\/\s*(?:state_update|update_state|state-update|update-state)\s*>/i.test(text)) return text;
  const m = text.match(/<\s*\/?\s*(s(?:t(?:a(?:t(?:e(?:_(?:u(?:p(?:d(?:a(?:t(?:e?)?)?)?)?)?)?)?)?)?)?)?|u(?:p(?:d(?:a(?:t(?:e?)?)?)?)?)?)\s*[^<>]*$/i);
  if (m && m.index !== undefined) {
    const tail = text.slice(m.index);
    if (/^<\s*\/?\s*(?:state_update|update_state|state-update|update-state)?\s*[a-z_>{\s]*$/i.test(tail)) {
      return text.slice(0, m.index).trimEnd();
    }
  }
  return text;
}


const TOKENS_PER_LATIN_CHARS = 4.2;
const TOKENS_PER_CYRILLIC_CHARS = 3.0;
const TOKENS_PER_CJK_CHARS = 0.9;
const TOKENS_PER_DIGIT = 1.0;


export function estimateTokenCount(text: string | null | undefined): number {
  if (!text) return 0;
  let cyrillic = 0;
  let cjk = 0;
  let digits = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x0400 && code <= 0x04ff) cyrillic++;
    else if (code >= 0x4e00 && code <= 0x9fff) cjk++;
    else if (code >= 0x30 && code <= 0x39) digits++;
  }
  const other = text.length - cyrillic - cjk - digits;
  return Math.ceil(
    other / TOKENS_PER_LATIN_CHARS +
    cyrillic / TOKENS_PER_CYRILLIC_CHARS +
    cjk / TOKENS_PER_CJK_CHARS +
    digits / TOKENS_PER_DIGIT,
  );
}


function invalidRoll(label: string, notation: string, reason: string): DiceRollResult {
  return {
    label,
    notation,
    rolls: [],
    modifier: 0,
    total: 0,
    formatted_text: `${label}: ${reason}`,
    error: reason,
  };
}


export function evaluateDiceRoll(req: DiceRollRequest): DiceRollResult {
  const label = req.label || 'Check';

  const compact = req.notation.trim().toLowerCase().replace(/\s+/g, '');
  const match = compact.match(/^(\d*)d(\d+)([+-][+-]?[\d.]+)?$/);
  if (!match) {
    return invalidRoll(label, req.notation, `Expected a form like "1d20", "2d6+3" or "1d20-1"`);
  }

  const count = match[1] ? parseInt(match[1], 10) : 1;
  const sides = parseInt(match[2], 10);
  const rawModifier = match[3] ? parseFloat(match[3].replace(/^\+/, '')) : 0;
  const modifier = Number.isFinite(rawModifier) ? Math.trunc(rawModifier) : 0;

  if (!Number.isFinite(count) || !Number.isFinite(sides) || count <= 0 || sides <= 0) {
    return invalidRoll(label, req.notation, 'Dice count and sides must be positive whole numbers');
  }
  const safeCount = Math.min(Math.max(count, 1), 200);
  const safeSides = Math.min(Math.max(sides, 2), 1000);

  const rolls: number[] = [];
  let sum = 0;
  for (let i = 0; i < safeCount; i++) {
    const roll = Math.floor(Math.random() * safeSides) + 1;
    rolls.push(roll);
    sum += roll;
  }

  const total = sum + modifier;
  const is_critical_success = safeSides === 20 && safeCount === 1 && rolls[0] === 20;
  const is_critical_failure = safeSides === 20 && safeCount === 1 && rolls[0] === 1;

  let success: boolean | undefined = undefined;
  if (req.dc !== undefined) {
    success = total >= req.dc;
  }

  const modStr = modifier !== 0 ? (modifier > 0 ? `+${modifier}` : `${modifier}`) : '';
  const dicePart = compact.replace(/[+-][+-]?[\d.]+$/, '');
  const notationInText = modifier === 0 ? dicePart : `${dicePart}${modStr}`;
  const base = `${label} (${notationInText}) = ${total}`;
  let formatted_text = base;
  if (req.dc !== undefined) {
    const outcome = success ? 'Success' : 'Failure';
    formatted_text = `${base} vs DC ${req.dc} — ${outcome}`;
  }

  return {
    label,
    notation: req.notation,
    rolls,
    modifier,
    total,
    dc: req.dc,
    success,
    is_critical_success,
    is_critical_failure,
    formatted_text,
  };
}


export class DangerClockManager {
  private clock: DangerClockData;

  constructor(clock: DangerClockData) {
    this.clock = { ...clock };
  }

  get state(): DangerClockData {
    return { ...this.clock };
  }

  stepForward(steps: number = 1): { clock: DangerClockData; triggered: boolean } {
    this.clock.filled = Math.min(this.clock.segments, this.clock.filled + steps);
    const triggered = this.clock.filled >= this.clock.segments;
    return { clock: this.state, triggered };
  }

  stepBackward(steps: number = 1): { clock: DangerClockData } {
    this.clock.filled = Math.max(0, this.clock.filled - steps);
    return { clock: this.state };
  }
}
