import { companionStorage } from '../stores/companion-storage.svelte';
import { normalizeRussian, spokenLetters } from '../i18n/lexicon';
export type WakeMode = 'name-only' | 'wake-word' | 'always';
export interface WakeConfig {
  character: string;
  phrases: string[];
  mode: WakeMode;
}
const STORAGE_KEY = 'sow_companion_wake_v1';
const MAX_PHRASES = 12;
function norm(s: string): string {
  return normalizeRussian(s)
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 80);
}
function normName(s: string): string {
  return norm(s);
}
export function textAddressesCharacter(input: string, characterName: string, aliases: string[] = [], phrases: string[] = [], mode: WakeMode = 'name-only'): { addressed: boolean; matched?: string } {
  const text = normalizeRussian(input).trim().replace(/\s+/g,' ');
  if (!text) return { addressed: false };
  if (mode === 'always') return { addressed: true, matched: 'always' };
  const names = new Set([characterName, ...aliases].map(norm).filter(Boolean));
  const compact = norm(characterName).replace(/[.·]/g,'').trim();
  if (/^[a-z]{3,32}$/.test(compact)) {
    names.add(compact);
    names.add([...compact].map(ch=>spokenLetters[ch]).join(''));
  }
  for (const n of names) {
    if (!n) continue;
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      if (new RegExp(`(^|[\\s,.;:!?—\\-"']|@)${esc}($|[\\s,.;:!?—\\-"'])`, 'i').test(text)) {
        return { addressed: true, matched: n };
      }
    } catch {
      if (text.includes(n)) return { addressed: true, matched: n };
    }
  }
  if (mode === 'wake-word') {
    for (const p of phrases.map(norm).filter(Boolean)) {
      const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp('(?:^|[^\\p{L}\\p{N}_])' + escaped + '(?=$|[^\\p{L}\\p{N}_])','iu').test(text)) {
        return { addressed: true, matched: p };
      }
    }
  }
  return { addressed: false };
}

class CompanionWakeStore {
  private map: Record<string, WakeConfig> = {};

  constructor() {
    this.load();
  }

  get(character: string): WakeConfig {
    const key = normName(character) || 'default';
    const found = this.map[key];
    if (found) return { ...found, phrases: [...found.phrases] };
    return { character, phrases: [], mode: 'name-only' };
  }

  set(character: string, patch: Partial<Pick<WakeConfig, 'phrases' | 'mode'>>): WakeConfig {
    const key = normName(character) || 'default';
    const cur = this.get(character);
    const phrases = Array.isArray(patch.phrases)
      ? patch.phrases.map(norm).filter(Boolean).slice(0, MAX_PHRASES)
      : cur.phrases;
    const mode: WakeMode = patch.mode === 'wake-word' || patch.mode === 'always' || patch.mode === 'name-only' ? patch.mode : cur.mode;
    const next: WakeConfig = { character, phrases, mode };
    this.map[key] = next;
    this.save();
    return { ...next, phrases: [...next.phrases] };
  }

  check(input: string, characterName: string, aliases: string[] = []): { addressed: boolean; matched?: string } {
    const cfg = this.get(characterName);
    return textAddressesCharacter(input, characterName, aliases, cfg.phrases, cfg.mode);
  }


  snapshot(): Record<string, WakeConfig> {
    const out: Record<string, WakeConfig> = {};
    for (const [k, v] of Object.entries(this.map)) {
      out[k] = { character: v.character, phrases: [...v.phrases], mode: v.mode };
    }
    return out;
  }






  replaceAll(raw: unknown): number {
    try {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 0;
      let n = 0;
      for (const [k, v] of Object.entries<any>(raw)) {
        if (!v || typeof v !== 'object') continue;
        const key = normName(k) || 'default';
        this.map[key] = {
          character: typeof v.character === 'string' && v.character ? v.character : key,
          phrases: Array.isArray(v.phrases) ? v.phrases.map(norm).filter(Boolean).slice(0, MAX_PHRASES) : [],
          mode: v.mode === 'wake-word' || v.mode === 'always' ? v.mode : 'name-only',
        };
        n++;
      }
      this.save();
      return n;
    } catch {
      return 0;
    }
  }







  sync(): void {
    try {
      this.load();
    } catch {}
  }

  private save(): void {
    try {
      companionStorage.set(STORAGE_KEY, JSON.stringify(this.map));
    } catch {}
  }

  private load(): void {
    let raw: string | null = null;
    try {
      raw = companionStorage.get(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      for (const [k, v] of Object.entries<any>(parsed)) {
        if (!v || typeof v !== 'object') continue;
        this.map[k] = {
          character: String(v.character || k),
          phrases: Array.isArray(v.phrases) ? v.phrases.map(norm).filter(Boolean).slice(0, MAX_PHRASES) : [],
          mode: v.mode === 'wake-word' || v.mode === 'always' ? v.mode : 'name-only',
        };
      }
    } catch {
      try {
        if (raw) companionStorage.set(`${STORAGE_KEY}.corrupt-${Date.now()}`, raw);
      } catch {}
      this.map = {};
    }
  }
}

export const companionWake = new CompanionWakeStore();
