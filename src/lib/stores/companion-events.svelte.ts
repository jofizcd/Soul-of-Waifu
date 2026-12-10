import type { CompanionObservation } from '../agents/soul-sense';
import { companionStorage } from './companion-storage.svelte';
export type CompanionEventType =
  | 'os.window'
  | 'user.spoke'
  | 'user.clicked'
  | 'user.interrupted'
  | 'heartbeat'
  | 'idle.away'
  | 'idle.return'
  | 'tool.result'
  | 'chain.step'
  | 'reminder.fired'
  | 'dream.dreamt'
  | 'dream.told'
  | 'reactive.echo'
  | 'sense.observed';
export interface CompanionEvent {
  type: CompanionEventType;
  detail: string;
  ts: number;
  turn: number;
  observation?: CompanionObservation;
}
const COALESCE_WINDOW_MS = 2000;
const HISTORY_LIMIT = 100;
const EVENT_TTL_MS = 5 * 60_000;
export class CompanionEventBus {
  private history = $state<CompanionEvent[]>([]);
  private dropped = 0;
  private lastOsEventAt = 0;
  push(event: CompanionEvent): CompanionEvent | null {
    if (event.type === 'os.window') {
      const quiet = event.ts - this.lastOsEventAt > COALESCE_WINDOW_MS;
      this.lastOsEventAt = event.ts;
      if (!quiet) {
        const tail = this.history[this.history.length - 1];
        if (tail && tail.type === 'os.window') {
          tail.detail = event.detail;
          this.dropped += 1;
          return null;
        }
      }
    }
    this.record(event);
    return event;
  }
  history_(): readonly CompanionEvent[] {
    return this.history;
  }
  get droppedCount(): number {
    return this.dropped;
  }
  clear(): void {
    this.history = [];
  }
  private record(event: CompanionEvent): void {
    this.history.push(event);
    if (this.history.length > HISTORY_LIMIT) this.history.splice(0, this.history.length - HISTORY_LIMIT);
  }
}
const HISTORY_KEY = 'sow_companion_event_history_v1';
export const companionEventBus = new CompanionEventBus();
export function restoreEventHistory(): void {
  try {
    const raw = companionStorage.get(HISTORY_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    const now = Date.now();
    const events = parsed
      .filter((e) => e && typeof e.type === 'string' && typeof e.detail === 'string')
      .filter((e) => now - Number(e.ts) < EVENT_TTL_MS)
      .slice(-HISTORY_LIMIT) as CompanionEvent[];
    for (const e of events) companionEventBus.push({ ...e, turn: Number(e.turn) || 0 });
  } catch {}
}
let persistTimer: ReturnType<typeof setTimeout> | null = null;
function writeHistoryNow(): void {
  try {
    companionStorage.set(
      HISTORY_KEY,
      JSON.stringify(companionEventBus.history_().filter((event) => event.type === 'sense.observed' && event.observation?.signal.kind === 'schedule').map(({ type, ts, turn, detail, observation }) => ({
        type, ts, turn, detail,
        observation: observation && {
          id: observation.id, at: observation.at,
          signal: { kind: 'schedule', subject: observation.signal.subject },
        },
      }))),
    );
  } catch {}
}
export function persistEventHistory(): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    writeHistoryNow();
  }, 2000);
}
export function flushEventHistory(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  writeHistoryNow();
}
