import { companionStorage } from './companion-storage.svelte';
import { VISION_PRIVACY_WORDS } from '../i18n/lexicon';
export interface VisionEpisode {
  id: string;
  caption: string;
  windowTitle: string;
  ts: number;
}
const STORAGE_KEY = 'sow_companion_vision_episodes_v1';
const LIMIT = 20;
const TTL_MS = 24 * 60 * 60_000;
const MAX_CAPTION = 240;
const SECRET_SHAPED_RE =
  /(?<![A-Za-z0-9_\-+=])[A-Za-z0-9_\-+=]{24,}(?![A-Za-z0-9_\-+=])/g;
const PRIVACY_WORDS = VISION_PRIVACY_WORDS;
function redact(text: string): string {
  let out = String(text || '');
  out = out.replace(SECRET_SHAPED_RE, (t) =>
    /[A-Za-z]/.test(t) && /\d/.test(t) ? '[REDACTED]' : t,
  );
  const lower = out.toLowerCase();
  for (const w of PRIVACY_WORDS) {
    if (!lower.includes(w)) continue;
    const safe = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(
      new RegExp(`(${safe}\\s*[:=]?\\s*)([^\\s,;\\]\\)]+)`, 'gi'),
      '$1[REDACTED]',
    );
  }
  return out;
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[\s.,!?;:]+/g, ' ').trim();
}

export class VisionEpisodeStore {
  private episodes: VisionEpisode[] = [];
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private idSeq = 0;

  constructor(private readonly storageKey = STORAGE_KEY) {
    this.load();
  }

  list(): VisionEpisode[] {
    return this.episodes.map((e) => ({ ...e }));
  }

  get count(): number {
    return this.episodes.length;
  }





  add(caption: string, windowTitle: string, ts = Date.now()): VisionEpisode | null {
    const clean = redact(caption).replace(/\s+/g, ' ').trim().slice(0, MAX_CAPTION);
    if (!clean) return null;
    const win = String(windowTitle || '').slice(0, 160);
    const key = `${norm(clean)}|${norm(win)}`;
    const fresh = this.episodes.some(
      (e) => `${norm(e.caption)}|${norm(e.windowTitle)}` === key && ts - e.ts < TTL_MS,
    );
    if (fresh) return null;
    const entry: VisionEpisode = {
      id: `${ts.toString(36)}-${(this.idSeq += 1).toString(36)}`,
      caption: clean,
      windowTitle: win,
      ts,
    };
    this.episodes.push(entry);
    this.prune(ts);
    this.saveSoon();
    return { ...entry };
  }

  clear(): number {
    const n = this.episodes.length;
    this.episodes = [];
    this.saveSoon();
    return n;
  }


  toPromptBlock(max = 5): string {
    const chosen = this.episodes.slice(-max);
    if (chosen.length === 0) return '';
    const lines = chosen.map(
      (e) => `- ${e.windowTitle || 'screen'}: ${e.caption}`,
    );
    return ['[SCREEN HISTORY — what you saw earlier, captions only]', ...lines].join('\n');
  }

  private prune(now = Date.now()): void {
    this.episodes = this.episodes
      .filter((e) => now - e.ts <= TTL_MS)
      .slice(-LIMIT);
  }

  private saveSoon(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveNow();
    }, 1500);
  }

  saveNow(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    try {
      companionStorage.set(this.storageKey, JSON.stringify(this.episodes));
    } catch {}
  }

  private load(): void {
    try {
      const raw = companionStorage.get(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const now = Date.now();
      this.episodes = parsed
        .filter((e) => e && typeof e.caption === 'string' && typeof e.ts === 'number')
        .map((e) => ({
          id: typeof e.id === 'string' && e.id ? e.id : `${Number(e.ts).toString(36)}-x`,
          caption: String(e.caption).slice(0, MAX_CAPTION),
          windowTitle: String(e.windowTitle || '').slice(0, 160),
          ts: Number(e.ts),
        }))
        .filter((e) => now - e.ts <= TTL_MS)
        .slice(-LIMIT);
    } catch {
      this.episodes = [];
    }
  }
}

export const visionEpisodeStore = new VisionEpisodeStore();
