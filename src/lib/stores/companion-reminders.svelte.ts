import { companionStorage } from '../stores/companion-storage.svelte';
import { parseReminderFromText } from '../i18n/reminder-lexicon';
import { i18n } from '../i18n/translations.svelte';
export type { ParsedReminder } from '../i18n/reminder-lexicon';
export type ReminderRepeat = 'once' | 'daily';
export type ReminderSource = 'voice' | 'chat' | 'hud';
export interface ReminderEntry {
  id: string;
  text: string;
  createdAt: number;
  dueAt: number;
  repeat: ReminderRepeat;
  done: boolean;
  source: ReminderSource;
  firedAt?: number;
  scenarioId?: string;
}
const STORAGE_KEY = 'sow_companion_reminders_v1';
const MAX_ENTRIES = 32;
function nextId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export class CompanionReminders {
  private entries: ReminderEntry[] = [];
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.load();
  }

  list(): ReminderEntry[] {
    this.refresh();
    return this.entries
      .filter((e) => !e.done)
      .sort((a, b) => a.dueAt - b.dueAt)
      .map((e) => ({ ...e }));
  }






  refresh(): void {
    if (this.saveTimer) return;
    this.load();
  }

  listAll(): ReminderEntry[] {
    return this.entries.map((e) => ({ ...e }));
  }

  get count(): number {
    return this.entries.filter((e) => !e.done).length;
  }

  add(text: string, dueAt: number, opts: { repeat?: ReminderRepeat; source?: ReminderSource; scenarioId?: string } = {}): ReminderEntry {
    const clean = String(text || '').trim().slice(0, 160) || i18n.t.companion.view.rmDefaultText;
    const entry: ReminderEntry = {
      id: nextId(),
      text: clean,
      createdAt: Date.now(),
      dueAt,
      repeat: opts.repeat ?? 'once',
      done: false,
      source: opts.source ?? 'chat',
      scenarioId: typeof opts.scenarioId === 'string' && opts.scenarioId ? opts.scenarioId.slice(0, 80) : undefined,
    };
    this.entries.push(entry);
    this.prune();
    this.saveSoon();
    return { ...entry };
  }

  addParsed(input: string, opts: { source?: ReminderSource; now?: number; scenarioId?: string } = {}): ReminderEntry | null {
    const parsed = parseReminderFromText(input, opts.now ?? Date.now());
    if (!parsed) return null;
    return this.add(parsed.cleanText, parsed.dueAt, { repeat: parsed.repeat, source: opts.source ?? 'chat', scenarioId: opts.scenarioId });
  }

  update(id: string, patch: { text?: string; dueAt?: number; scenarioId?: string }): boolean {
    const e = this.entries.find((x) => x.id === id && !x.done);
    if (!e) return false;
    if (typeof patch.text === 'string' && patch.text.trim()) e.text = patch.text.trim().slice(0, 160);
    if (typeof patch.dueAt === 'number' && Number.isFinite(patch.dueAt)) e.dueAt = patch.dueAt;
    if (typeof patch.scenarioId === 'string') e.scenarioId = patch.scenarioId.slice(0, 80) || undefined;
    this.prune();
    this.saveSoon();
    return true;
  }

  cancel(id: string): boolean {
    const e = this.entries.find((x) => x.id === id);
    if (!e || e.done) return false;
    e.done = true;
    this.prune();
    this.saveSoon();
    return true;
  }

  clearDone(): number {
    const before = this.entries.length;
    this.entries = this.entries.filter((e) => !e.done);
    if (this.entries.length !== before) this.saveSoon();
    return before - this.entries.length;
  }


  due(now = Date.now()): ReminderEntry[] {
    this.refresh();
    return this.entries.filter((e) => !e.done && e.dueAt <= now).map((e) => ({ ...e }));
  }


  markFired(id: string, now = Date.now()): ReminderEntry | null {
    const e = this.entries.find((x) => x.id === id);
    if (!e || e.done) return null;
    e.firedAt = now;
    if (e.repeat === 'daily') {
      const next = new Date(e.dueAt);
      next.setDate(next.getDate()+Math.max(1,Math.floor((now-e.dueAt)/86400000)));
      while (next.getTime() <= now) next.setDate(next.getDate()+1);
      e.dueAt = next.getTime();
      e.createdAt = now;
    } else {
      e.done = true;
    }
    this.prune();
    this.saveSoon();
    return { ...e };
  }

  toPromptBlock(now = Date.now()): string {
    const pending = this.list().slice(0, 5);
    if (pending.length === 0) return '';
    const lines = pending.map((e) => {
      const mins = Math.max(0, Math.round((e.dueAt - now) / 60_000));
      const when = mins < 1 ? 'due now' : mins < 60 ? `in ${mins}m` : `in ${(mins / 60).toFixed(1)}h`;
      return `- "${e.text}" (${when}${e.repeat === 'daily' ? ', daily' : ''})`;
    });
    return ['[UPCOMING REMINDERS - fire them on time, do not ignore]', ...lines].join('\n');
  }

  private prune(): void {

    const now = Date.now();
    this.entries = this.entries.filter((e) => {
      if (!e.done) return true;
      const ts = e.firedAt ?? e.createdAt;
      return now - ts <= 24 * 3_600_000;
    });
    const pending = this.entries.filter((e) => !e.done).sort((a, b) => a.dueAt - b.dueAt);
    const done = this.entries.filter((e) => e.done);
    this.entries = [...pending.slice(0, MAX_ENTRIES), ...done].slice(0, MAX_ENTRIES + 8);
  }

  private saveSoon(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveNow();
    }, 800);
  }

  saveNow(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    try {
      companionStorage.set(STORAGE_KEY, JSON.stringify(this.entries));
    } catch {}
  }

  private load(): void {
    let raw: string | null = null;
    try {
      raw = companionStorage.get(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      this.entries = parsed
        .filter((e) => e && typeof e.text === 'string' && typeof e.dueAt === 'number')
        .map((e) => ({
          id: typeof e.id === 'string' && e.id ? e.id : nextId(),
          text: String(e.text).slice(0, 160),
          createdAt: typeof e.createdAt === 'number' ? e.createdAt : Date.now(),
          dueAt: Number(e.dueAt),
          repeat: e.repeat === 'daily' ? 'daily' as const : 'once' as const,
          done: e.done === true,
          source: (e.source === 'voice' || e.source === 'hud' ? e.source : 'chat') as ReminderSource,
          firedAt: typeof e.firedAt === 'number' ? e.firedAt : undefined,
          scenarioId: typeof e.scenarioId === 'string' && e.scenarioId ? String(e.scenarioId).slice(0, 80) : undefined,
        }));
      this.prune();
    } catch {
      try {
        if (raw) companionStorage.set(`${STORAGE_KEY}.corrupt-${Date.now()}`, raw);
      } catch {}
      this.entries = [];
    }
  }
}

export const companionReminders = new CompanionReminders();
