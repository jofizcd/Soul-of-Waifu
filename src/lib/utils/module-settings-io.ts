import { normalizeLimits, type MemoryLimits } from './memory-limits';
export interface ModulesDiskShape {
  enableSowSystem: boolean;
  targetFps: string;
  backgroundType: string;
  backgroundColor: string;
  backgroundImage: string;
  isWebServerRunning: boolean;
  webServerPort: number;
  enableAmbient: boolean;
  defaultAmbientTrack: string;
  ambientVolume: number;
  enableSoulMemory: boolean;
  soulMemoryMode: string;
  soulMemoryParts: SoulMemoryParts;
  soulMemoryBatchSize: number;
  soulMemoryOutputTokens?: MemoryLimits;
  soulMemoryDiaryMode: string;
  enableSummary: boolean;
  summaryOutputTokens?: number;
  loreMaxTokens?: number;
  summaryInterval: number;
  enableLounge: boolean;
  loungeVoice: boolean;
  emotionBodyEnabled: boolean;
  emotionBodyStrength: number;
}
export interface SoulMemoryParts {
  character: boolean;
  user: boolean;
  topics: boolean;
  reflection: boolean;
  diary: boolean;
}
export const DEFAULT_SOUL_MEMORY_PARTS: SoulMemoryParts = {
  character: true,
  user: true,
  topics: true,
  reflection: true,
  diary: true,
};
export function soulMemoryPartsFromLegacyModeNumber(n: number): SoulMemoryParts {
  if (n === 3) return { character: false, user: false, topics: false, reflection: false, diary: true };
  if (n === 2) return { character: true, user: true, topics: false, reflection: false, diary: false };
  if (n === 1) return { character: true, user: true, topics: false, reflection: false, diary: true };
  return { ...DEFAULT_SOUL_MEMORY_PARTS };
}
function legacyModeNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    const n = Math.floor(raw);
    return n >= 0 && n <= 3 ? n : null;
  }
  if (typeof raw === 'string') {
    const m = raw.match(/mode\s*([0-3])/i);
    if (m) return Number(m[1]);
    const first = raw.trim()[0];
    if (first >= '0' && first <= '3') return Number(first);
  }
  return null;
}
export function normalizeSoulMemoryParts(rawParts: unknown, legacyMode: unknown): SoulMemoryParts {
  const base = { ...DEFAULT_SOUL_MEMORY_PARTS };
  if (rawParts && typeof rawParts === 'object' && !Array.isArray(rawParts)) {
    const p = rawParts as Record<string, unknown>;
    (Object.keys(base) as Array<keyof SoulMemoryParts>).forEach((k) => {
      if (typeof p[k] === 'boolean') base[k] = p[k] as boolean;
    });
  } else {
    const n = legacyModeNumber(legacyMode);
    if (n !== null) return soulMemoryPartsFromLegacyModeNumber(n);
  }
  if (!base.topics) base.reflection = false;
  return base;
}
export const MODULES_FULL_KEY = 'sow_modules';
function num(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function bool(v: unknown, fallback: boolean): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') {
    const low = v.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(low)) return true;
    if (['0', 'false', 'no', 'off'].includes(low)) return false;
  }
  return fallback;
}
function str(v: unknown, fallback: string): string {
  return typeof v === 'string' ? v : fallback;
}
export function serializeModulesForDisk(m: ModulesDiskShape): Record<string, unknown> {
  return {
    ambient: m.enableAmbient,
    ambient_sound: m.defaultAmbientTrack,
    ambient_volume: m.ambientVolume,
    soul_memory: m.enableSoulMemory,
    [MODULES_FULL_KEY]: {
      enableSowSystem: !!m.enableSowSystem,
      targetFps: String(m.targetFps),
      backgroundType: String(m.backgroundType),
      backgroundColor: String(m.backgroundColor),
      backgroundImage: String(m.backgroundImage),
      isWebServerRunning: false,
      webServerPort: num(m.webServerPort, 8000),
      enableAmbient: !!m.enableAmbient,
      defaultAmbientTrack: String(m.defaultAmbientTrack),
      ambientVolume: num(m.ambientVolume, 50),
      enableSoulMemory: !!m.enableSoulMemory,
      soulMemoryParts: { ...normalizeSoulMemoryParts((m as unknown as Record<string, unknown>).soulMemoryParts, m.soulMemoryMode) },
      soulMemoryBatchSize: num(m.soulMemoryBatchSize, 5),
      soulMemoryOutputTokens: normalizeLimits(m.soulMemoryOutputTokens),
      soulMemoryDiaryMode: m.soulMemoryDiaryMode === 'meaningful' ? 'meaningful' : 'always',
      enableSummary: !!m.enableSummary,
      summaryOutputTokens: num(m.summaryOutputTokens, 0),
      loreMaxTokens: num(m.loreMaxTokens, 0),
      summaryInterval: num(m.summaryInterval, 20),
      enableLounge: !!m.enableLounge,
      loungeVoice: !!m.loungeVoice,
      emotionBodyEnabled: m.emotionBodyEnabled !== false,
      emotionBodyStrength: num(m.emotionBodyStrength, 1),
    },
  };
}
export function applyModulesFromDisk<T extends ModulesDiskShape>(
  m: T,
  ms: Record<string, any>,
): { modules: T; applied: number } {
  if (!ms || typeof ms !== 'object') return { modules: m, applied: 0 };
  let applied = 0;
  if (ms.ambient !== undefined) { m.enableAmbient = bool(ms.ambient, m.enableAmbient); applied++; }
  if (ms.ambient_sound !== undefined) { m.defaultAmbientTrack = str(ms.ambient_sound, m.defaultAmbientTrack); applied++; }
  if (ms.ambient_volume !== undefined) { m.ambientVolume = num(ms.ambient_volume, m.ambientVolume); applied++; }
  if (ms.soul_memory !== undefined) { m.enableSoulMemory = bool(ms.soul_memory, m.enableSoulMemory); applied++; }
  const full = ms[MODULES_FULL_KEY];
  if (full && typeof full === 'object') {
    const f = full as Record<string, unknown>;
    if (f.enableSowSystem !== undefined) { m.enableSowSystem = bool(f.enableSowSystem, m.enableSowSystem); applied++; }
    if (typeof f.targetFps === 'string') { (m as Record<string, unknown>).targetFps = f.targetFps; applied++; }
    if (typeof f.backgroundType === 'string') { (m as Record<string, unknown>).backgroundType = f.backgroundType; applied++; }
    if (typeof f.backgroundColor === 'string') { (m as Record<string, unknown>).backgroundColor = f.backgroundColor; applied++; }
    if (typeof f.backgroundImage === 'string') { (m as Record<string, unknown>).backgroundImage = f.backgroundImage; applied++; }
    if (f.webServerPort !== undefined) { m.webServerPort = num(f.webServerPort, m.webServerPort); applied++; }
    if (f.enableAmbient !== undefined) { m.enableAmbient = bool(f.enableAmbient, m.enableAmbient); applied++; }
    if (typeof f.defaultAmbientTrack === 'string') { m.defaultAmbientTrack = f.defaultAmbientTrack; applied++; }
    if (f.ambientVolume !== undefined) { m.ambientVolume = num(f.ambientVolume, m.ambientVolume); applied++; }
    if (f.enableSoulMemory !== undefined) { m.enableSoulMemory = bool(f.enableSoulMemory, m.enableSoulMemory); applied++; }
    if (typeof f.soulMemoryMode === 'string' || typeof f.soulMemoryMode === 'number') {
      (m as Record<string, unknown>).soulMemoryMode = String(f.soulMemoryMode);
      applied++;
    }
    {
      const cur = (m as Record<string, unknown>).soulMemoryParts;
      const hasParts = cur && typeof cur === 'object';
      const next = normalizeSoulMemoryParts(
        (f.soulMemoryParts && typeof f.soulMemoryParts === 'object') ? f.soulMemoryParts : (hasParts ? cur : undefined),
        f.soulMemoryMode,
      );
      (m as Record<string, unknown>).soulMemoryParts = next;
      applied++;
    }
    if (f.soulMemoryBatchSize !== undefined) { m.soulMemoryBatchSize = num(f.soulMemoryBatchSize, m.soulMemoryBatchSize); applied++; }
    if (f.soulMemoryOutputTokens !== undefined) {
      m.soulMemoryOutputTokens = normalizeLimits(f.soulMemoryOutputTokens);
      applied++;
    }
    if (typeof f.soulMemoryDiaryMode === 'string') {
      (m as Record<string, unknown>).soulMemoryDiaryMode = f.soulMemoryDiaryMode === 'meaningful' ? 'meaningful' : 'always';
      applied++;
    }
    if (f.enableSummary !== undefined) { m.enableSummary = bool(f.enableSummary, m.enableSummary); applied++; }
    if (f.summaryOutputTokens !== undefined) { m.summaryOutputTokens = Math.max(0, Math.floor(num(f.summaryOutputTokens, 0))); applied++; }
    if (f.loreMaxTokens !== undefined) { m.loreMaxTokens = Math.max(0, Math.floor(num(f.loreMaxTokens, 0))); applied++; }
    if (f.summaryInterval !== undefined) { m.summaryInterval = num(f.summaryInterval, m.summaryInterval); applied++; }
    if (f.enableLounge !== undefined) { m.enableLounge = bool(f.enableLounge, m.enableLounge); applied++; }
    if (f.emotionBodyEnabled !== undefined) { m.emotionBodyEnabled = bool(f.emotionBodyEnabled, m.emotionBodyEnabled); applied++; }
    if (f.emotionBodyStrength !== undefined) { m.emotionBodyStrength = Math.max(0, Math.min(1.5, num(f.emotionBodyStrength, m.emotionBodyStrength))); applied++; }
    if (f.loungeVoice !== undefined) { m.loungeVoice = bool(f.loungeVoice, m.loungeVoice); applied++; }
  }
  return { modules: m, applied };
}
