import { companionStorage } from '../stores/companion-storage.svelte';
export interface DreamEntry {
  text: string;
  at: number;
  told: boolean;
  sleepMinutes: number;
}
const STORAGE_KEY = 'sow_companion_dream_v1';
export const DREAM_FRESH_MS = 12 * 3_600_000;
function readDream(key: string): DreamEntry | null {
  let raw: string | null = null;
  try {
    raw = companionStorage.get(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.text !== 'string' || !parsed.text.trim()) return null;
    if (typeof parsed.at !== 'number' || !Number.isFinite(parsed.at)) return null;
    return {
      text: parsed.text.slice(0, 600),
      at: parsed.at,
      told: parsed.told === true,
      sleepMinutes: typeof parsed.sleepMinutes === 'number' ? parsed.sleepMinutes : 0,
    };
  } catch {
    try {
      if (raw) companionStorage.set(`${key}.corrupt-${Date.now()}`, raw);
    } catch {}
    try {
      companionStorage.remove(key);
    } catch {}
    return null;
  }
}

function writeDream(key: string, entry: DreamEntry | null): void {
  try {
    if (!entry) companionStorage.remove(key);
    else companionStorage.set(key, JSON.stringify(entry));
  } catch {}
}

export class CompanionDreams {
  constructor(private readonly key = STORAGE_KEY) {}

  save(text: string, sleepMinutes = 0, now = Date.now()): DreamEntry | null {
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 600);
    if (!clean) return null;
    const entry: DreamEntry = { text: clean, at: now, told: false, sleepMinutes };
    writeDream(this.key, entry);
    return { ...entry };
  }


  untold(now = Date.now()): DreamEntry | null {
    const entry = readDream(this.key);
    if (!entry || entry.told) return null;
    if (now - entry.at > DREAM_FRESH_MS) {
      writeDream(this.key, null);
      return null;
    }
    return { ...entry };
  }

  markTold(): void {
    const entry = readDream(this.key);
    if (!entry) return;
    writeDream(this.key, { ...entry, told: true });
  }

  clear(): void {
    writeDream(this.key, null);
  }
}

export const companionDreams = new CompanionDreams();
