import { DEFAULT_STUDIO_LAYOUT, type StudioLayout } from './types';

const STORAGE_KEY = 'sow_ai_studio_layout_v1';
const MIN_CONTENTS = 176;
const MAX_CONTENTS = 320;
const MIN_MARGIN = 240;
const MAX_MARGIN = 380;

function clamp(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
}

export function normalizeStudioLayout(raw: Partial<StudioLayout> | null | undefined): StudioLayout {
  return {
    contentsWidth: clamp(Number(raw?.contentsWidth), MIN_CONTENTS, MAX_CONTENTS, DEFAULT_STUDIO_LAYOUT.contentsWidth),
    marginWidth: clamp(Number(raw?.marginWidth), MIN_MARGIN, MAX_MARGIN, DEFAULT_STUDIO_LAYOUT.marginWidth),
    contentsCollapsed: raw?.contentsCollapsed === true,
    marginCollapsed: raw?.marginCollapsed === true,
    phase: raw?.phase === 'draft' ? 'draft' : 'brief',
    marginTab: raw?.marginTab === 'assist' || raw?.marginTab === 'settings' ? raw.marginTab : 'context',
  };
}

export function loadStudioLayout(): StudioLayout {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_STUDIO_LAYOUT };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STUDIO_LAYOUT };
    return normalizeStudioLayout(JSON.parse(raw) as Partial<StudioLayout>);
  } catch {
    return { ...DEFAULT_STUDIO_LAYOUT };
  }
}

export function saveStudioLayout(layout: StudioLayout): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeStudioLayout(layout)));
  } catch {}
}
