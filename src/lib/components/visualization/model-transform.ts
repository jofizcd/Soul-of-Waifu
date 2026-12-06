export interface ModelTransform {
  x: number;
  y: number;
  scale: number;
}
export const TRANSFORM_MIN_SCALE = 0.1;
export const TRANSFORM_MAX_SCALE = 8;
export const TRANSFORM_SCOPE_CHAT = 'chat';
export const DEFAULT_TRANSFORM: ModelTransform = { x: 0, y: 0, scale: 1 };
export function zoomStep(deltaY: number): number {
  const d = Number(deltaY);
  if (!Number.isFinite(d) || d === 0) return 1;
  return Math.exp(-d * 0.0012);
}
export function clampScale(v: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  return Math.min(TRANSFORM_MAX_SCALE, Math.max(TRANSFORM_MIN_SCALE, n));
}
export function normalizeTransform(raw: unknown): ModelTransform {
  const r = (raw ?? {}) as Partial<ModelTransform>;
  const num = (v: unknown, fallback: number): number => {
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  return {
    x: num(r.x, 0),
    y: num(r.y, 0),
    scale: clampScale(r.scale ?? 1),
  };
}
function storageKey(modelKey: string, scope?: string): string {
  const s = (scope || '').trim();
  return s && s !== TRANSFORM_SCOPE_CHAT
    ? `sow_model_transform:${s}:${modelKey}`
    : `sow_model_transform:${modelKey}`;
}

export function loadTransform(modelKey: string | null | undefined, scope?: string): ModelTransform {
  if (!modelKey) return { ...DEFAULT_TRANSFORM };
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_TRANSFORM };
    const raw = localStorage.getItem(storageKey(modelKey, scope));
    if (!raw) return { ...DEFAULT_TRANSFORM };
    return normalizeTransform(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_TRANSFORM };
  }
}

export function saveTransform(
  modelKey: string | null | undefined,
  t: ModelTransform,
  scope?: string,
): void {
  if (!modelKey) return;
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      storageKey(modelKey, scope),
      JSON.stringify({ x: t.x, y: t.y, scale: t.scale }),
    );
  } catch {}
}
