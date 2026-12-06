const ICON_SLUG_TO_EMOJI: Record<string, string> = {
  heart: '❤️',
  gold: '💰',
  shield: '🛡️',
  brain: '🧠',
  zap: '⚡',
  flame: '🔥',
  sparkles: '✨',
  battery: '🔋',
  eye: '👁️',
  user: '👤',
  award: '🏅',
  star: '⭐',
  droplet: '💧',
  radiation: '☢️',
  handshake: '🤝',
  skull: '💀',
  diamond: '💎',
  crosshair: '🎯',
  coin: '🪙',
  book: '📖',
  key: '🔑',
  mask: '🎭',
};
export const TRACKER_ICON_FALLBACK = '◈';
const COLOR_SLUG_TO_HEX: Record<string, string> = {
  emerald: '#4ade80',
  green: '#4ade80',
  success: '#4ade80',
  amber: '#fbbf24',
  yellow: '#fbbf24',
  warning: '#fbbf24',
  purple: '#c084fc',
  violet: '#c084fc',
  rose: '#f87171',
  red: '#f87171',
  danger: '#f87171',
  sky: '#38bdf8',
  cyan: '#38bdf8',
  blue: '#60a5fa',
  accent: '#38bdf8',
};
const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
export function trackerIcon(raw?: string | null): string {
  const value = (raw || '').trim();
  if (!value) return TRACKER_ICON_FALLBACK;
  if (!/^[a-z0-9_-]+$/i.test(value)) return value;
  return ICON_SLUG_TO_EMOJI[value.toLowerCase()] || TRACKER_ICON_FALLBACK;
}
export function trackerColor(raw?: string | null): string | null {
  const value = (raw || '').trim();
  if (!value) return null;
  if (HEX_RE.test(value)) return value;
  const slug = value.toLowerCase();
  if (COLOR_SLUG_TO_HEX[slug]) return COLOR_SLUG_TO_HEX[slug];
  if (/^(?:rgb|rgba|hsl|hsla)\([0-9a-z%.,\s/]+\)$/i.test(value)) return value;
  return null;
}
export function normalizeTrackerTokens<T extends { icon?: string | null; color?: string | null }>(
  def: T,
): T {
  return { ...def, icon: trackerIcon(def.icon), color: trackerColor(def.color) || undefined };
}
