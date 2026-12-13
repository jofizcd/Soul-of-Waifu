import { inferSamplerSwitches } from './llm-settings-io';
export const LLM_PRESETS_KEY = 'llm_presets';
export const UI_STATE_KEY = 'ui_state';
export interface UiStateShape {
  folders: string[];
  charFolders: Record<string, string>;
  chatWallpaper: string;
  chatWallpaperOpacity: number;
  stageBackground: string;
  stageBackgroundOpacity: number;
  wizardDone: boolean;
}
export const DEFAULT_UI_STATE: UiStateShape = {
  folders: ['Все', 'Избранное'],
  charFolders: {},
  chatWallpaper: '',
  chatWallpaperOpacity: 35,
  stageBackground: '',
  stageBackgroundOpacity: 100,
  wizardDone: false,
};
function strArray(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = raw.filter((v): v is string => typeof v === 'string' && v.length > 0);
  return out;
}
function strMap(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof k === 'string' && k && typeof v === 'string') out[k] = v;
  }
  return out;
}
function num(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}
export function serializeLlmPresetsForDisk(
  presets: Record<string, Record<string, unknown>>,
): Record<string, unknown> {
  return { [LLM_PRESETS_KEY]: { ...(presets || {}) } };
}
export function applyLlmPresetsFromDisk(
  presets: Record<string, Record<string, unknown>>,
  ms: Record<string, any>,
): { presets: Record<string, Record<string, unknown>>; applied: number } {
  if (!ms || typeof ms !== 'object') return { presets, applied: 0 };
  const src = ms[LLM_PRESETS_KEY];
  if (!src || typeof src !== 'object' || Array.isArray(src)) return { presets, applied: 0 };
  let applied = 0;
  for (const [k, v] of Object.entries(src as Record<string, unknown>)) {
    if (typeof k === 'string' && k && v && typeof v === 'object' && !Array.isArray(v)) {
      presets[k] = { ...(presets[k] || {}), ...inferSamplerSwitches(v as Record<string, unknown>), ...(v as Record<string, unknown>) };
      applied++;
    }
  }
  return { presets, applied };
}
export function serializeUiStateForDisk(u: UiStateShape): Record<string, unknown> {
  return {
    [UI_STATE_KEY]: {
      folders: [...(u.folders || [])],
      charFolders: { ...(u.charFolders || {}) },
      chatWallpaper: String(u.chatWallpaper || ''),
      chatWallpaperOpacity: num(u.chatWallpaperOpacity, 35),
      stageBackground: String(u.stageBackground || ''),
      stageBackgroundOpacity: num(u.stageBackgroundOpacity, 100),
      wizardDone: (u as UiStateShape).wizardDone === true,
    },
  };
}
export function applyUiStateFromDisk<T extends UiStateShape>(
  u: T,
  ms: Record<string, any>,
): { ui: T; applied: number } {
  if (!ms || typeof ms !== 'object') return { ui: u, applied: 0 };
  const src = ms[UI_STATE_KEY];
  if (!src || typeof src !== 'object') return { ui: u, applied: 0 };
  let applied = 0;
  const s = src as Record<string, unknown>;
  const folders = strArray(s.folders);
  if (folders && folders.length > 0) {
    const custom = folders.filter((f) => f !== 'Все' && f !== 'Избранное');
    (u as Record<string, unknown>).folders = ['Все', 'Избранное', ...custom];
    applied++;
  }
  const charFolders = strMap(s.charFolders);
  if (charFolders) {
    (u as Record<string, unknown>).charFolders = charFolders;
    applied++;
  }
  if (typeof s.chatWallpaper === 'string') {
    (u as Record<string, unknown>).chatWallpaper = s.chatWallpaper;
    applied++;
  }
  if (s.chatWallpaperOpacity !== undefined) {
    (u as Record<string, unknown>).chatWallpaperOpacity = Math.min(80, Math.max(10, num(s.chatWallpaperOpacity, 35)));
    applied++;
  }
  if (typeof s.stageBackground === 'string') {
    (u as Record<string, unknown>).stageBackground = s.stageBackground;
    applied++;
  }
  if (s.stageBackgroundOpacity !== undefined) {
    (u as Record<string, unknown>).stageBackgroundOpacity = Math.min(100, Math.max(10, num(s.stageBackgroundOpacity, 100)));
    applied++;
  }
  if (s.wizardDone === true) {
    (u as Record<string, unknown>).wizardDone = true;
    applied++;
  }
  return { ui: u, applied };
}
