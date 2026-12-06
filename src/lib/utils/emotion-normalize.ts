import { CANONICAL_EMOTIONS } from './chat-parsers';
const CANONICAL: ReadonlySet<string> = new Set<string>(CANONICAL_EMOTIONS);
const ALIASES: Readonly<Record<string, string>> = {
  angry: 'anger',
  blush: 'embarrassment',
  happy: 'joy',
  smug: 'joy',
  sad: 'sadness',
  surprised: 'surprise',
};
export function isCanonicalEmotion(name: unknown): name is string {
  return typeof name === 'string' && CANONICAL.has(name);
}
export function normalizeEmotionName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase().replace(/^\[+|\]+$/g, '');
  if (!key) return null;
  if (CANONICAL.has(key)) return key;
  return ALIASES[key] ?? null;
}
