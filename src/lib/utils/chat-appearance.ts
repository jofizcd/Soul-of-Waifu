export interface ChatAppearanceSettings {
  userBubbleColor: string;
  charBubbleColor: string;
  textColor: string;
  quoteColor: string;
  italicColor: string;
  borderRadius: number;
  bubbleOpacity: number;
  maxWidth: number;
  fontSize: number;
}

export const DEFAULT_CHAT_APPEARANCE: ChatAppearanceSettings = {
  userBubbleColor: '#292929',
  charBubbleColor: '#222222',
  textColor: '#E8E8E8',
  quoteColor: '#E8A040',
  italicColor: '#A0A0A0',
  borderRadius: 12,
  bubbleOpacity: 85,
  maxWidth: 750,
  fontSize: 14,
};

const COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

const NUMBER_RANGES: Record<keyof Pick<ChatAppearanceSettings, 'borderRadius' | 'bubbleOpacity' | 'maxWidth' | 'fontSize'>, [number, number]> = {
  borderRadius: [0, 24],
  bubbleOpacity: [10, 100],
  maxWidth: [300, 840],
  fontSize: [11, 22],
};

const COLOR_KEYS = ['userBubbleColor', 'charBubbleColor', 'textColor', 'quoteColor', 'italicColor'] as const;
const NUMBER_KEYS = Object.keys(NUMBER_RANGES) as (keyof typeof NUMBER_RANGES)[];

function isColor(value: unknown): value is string {
  return typeof value === 'string' && COLOR_RE.test(value.trim());
}

function readColor(source: Record<string, unknown>, key: string, fallback: string): string {
  const value = source[key];
  return isColor(value) ? value.trim() : fallback;
}

function readNumber(
  source: Record<string, unknown>,
  key: keyof typeof NUMBER_RANGES,
  fallback: number,
): number {
  const value = Number(source[key]);
  if (!Number.isFinite(value)) return fallback;
  const [min, max] = NUMBER_RANGES[key];
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function normalizeChatAppearance(raw: unknown): ChatAppearanceSettings {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const result = { ...DEFAULT_CHAT_APPEARANCE };
  for (const key of COLOR_KEYS) result[key] = readColor(source, key, DEFAULT_CHAT_APPEARANCE[key]);
  for (const key of NUMBER_KEYS) result[key] = readNumber(source, key, DEFAULT_CHAT_APPEARANCE[key]);
  return result;
}

export function mergeChatAppearance(
  current: ChatAppearanceSettings,
  partial: Partial<ChatAppearanceSettings> | null | undefined,
): ChatAppearanceSettings {
  if (!partial || typeof partial !== 'object') return normalizeChatAppearance(current);
  const source = partial as Record<string, unknown>;
  const next = { ...current };
  for (const key of COLOR_KEYS) {
    if (isColor(source[key])) next[key] = source[key].trim();
  }
  for (const key of NUMBER_KEYS) {
    if (source[key] !== undefined) next[key] = readNumber(source, key, next[key]);
  }
  return normalizeChatAppearance(next);
}
