import { companionStorage } from '../stores/companion-storage.svelte';
export type FocusPhase = 'idle' | 'focus' | 'break';
export interface FocusState {
  phase: FocusPhase;
  startedAt: number;
  endsAt: number;
  durationMin: number;
  cycles: number;
  label: string;
}
const STORAGE_KEY = 'sow_companion_focus_v1';
const FOCUS_MIN = 25;
const BREAK_MIN = 5;
function emptyState(cycles = 0): FocusState {
  return { phase: 'idle', startedAt: 0, endsAt: 0, durationMin: FOCUS_MIN, cycles, label: '' };
}
function readState(): FocusState | null {
  try {
    const raw = companionStorage.get(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    const phase: FocusPhase =
      data.phase === 'focus' || data.phase === 'break' ? data.phase : 'idle';
    return {
      phase,
      startedAt: Number(data.startedAt) || 0,
      endsAt: Number(data.endsAt) || 0,
      durationMin: Number(data.durationMin) || FOCUS_MIN,
      cycles: typeof data.cycles === 'number' && Number.isFinite(data.cycles) ? data.cycles : 0,
      label: typeof data.label === 'string' ? data.label : '',
    };
  } catch {
    return null;
  }
}
function writeState(state: FocusState): void {
  try {
    companionStorage.set(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}
export class CompanionFocus {
  phase = $state<FocusPhase>('idle');
  endsAt = $state<number>(0);
  startedAt = $state<number>(0);
  durationMin = $state<number>(FOCUS_MIN);
  cycles = $state<number>(readState()?.cycles ?? 0);
  label = $state<string>('');
  nowTick = $state<number>(0);
  private timer: ReturnType<typeof setInterval> | null = null;
  private onEvent: ((kind: 'focus-done' | 'break-done', cycles: number) => void) | null = null;
  remainingSec(): number {
    void this.nowTick;
    if (this.phase === 'idle') return 0;
    return Math.max(0, Math.round((this.endsAt - Date.now()) / 1000));
  }
  remainingLabel(): string {
    const s = this.remainingSec();
    const m = Math.floor(s / 60).toString().padStart(2, '0');
    const ss = (s % 60).toString().padStart(2, '0');
    return `${m}:${ss}`;
  }

  onFinish(cb: (kind: 'focus-done' | 'break-done', cycles: number) => void): void {
    this.onEvent = cb;
  }

  startFocus(minutes = FOCUS_MIN, label = ''): void {
    this.stopTimer();
    const now = Date.now();
    this.phase = 'focus';
    this.startedAt = now;
    this.durationMin = minutes;
    this.endsAt = now + minutes * 60_000;
    this.label = label.slice(0, 80);
    this.persist();
    this.startTimer();
  }

  startBreak(minutes = BREAK_MIN): void {
    this.stopTimer();
    const now = Date.now();
    this.phase = 'break';
    this.startedAt = now;
    this.durationMin = minutes;
    this.endsAt = now + minutes * 60_000;
    this.persist();
    this.startTimer();
  }

  stop(): void {
    this.stopTimer();
    this.phase = 'idle';
    this.endsAt = 0;
    this.startedAt = 0;
    this.label = '';
    this.persist();
  }

  get isActive(): boolean {
    return this.phase !== 'idle';
  }






  isFocusActive(now = Date.now()): boolean {
    if (this.phase !== 'idle') return true;
    const state = readState();
    return !!state && state.phase !== 'idle' && state.endsAt > now;
  }


  pauseTimer(): void {
    this.stopTimer();
  }


  resumeIfPending(now = Date.now()): boolean {
    const state = readState();
    if (!state || state.phase === 'idle') return false;
    this.phase = state.phase;
    this.startedAt = state.startedAt;
    this.endsAt = state.endsAt;
    this.durationMin = state.durationMin;
    this.cycles = state.cycles;
    this.label = state.label;
    this.startTimer();


    return true;
  }





  claimCompletion(kind: FocusPhase, endsAt: number): boolean {
    const state = readState();
    const cycles = (state?.cycles ?? this.cycles) + (kind === 'focus' ? 1 : 0);
    const owned = !!state && state.phase !== 'idle' && state.endsAt === endsAt;
    if (!owned) {

      return false;
    }
    writeState(emptyState(cycles));
    this.cycles = cycles;
    this.phase = 'idle';
    this.endsAt = 0;
    this.startedAt = 0;
    this.label = '';
    return true;
  }

  private persist(): void {
    writeState({
      phase: this.phase,
      startedAt: this.startedAt,
      endsAt: this.endsAt,
      durationMin: this.durationMin,
      cycles: this.cycles,
      label: this.label,
    });
  }

  private startTimer(): void {
    this.stopTimer();
    this.timer = setInterval(() => {
      this.nowTick = Date.now();
      if (this.phase === 'idle') {
        this.stopTimer();
        return;
      }
      if (Date.now() >= this.endsAt) {
        const finished: FocusPhase = this.phase;
        const finishedEndsAt = this.endsAt;
        this.stopTimer();
        const claimed = this.claimCompletion(finished, finishedEndsAt);
        if (claimed) {
          try { this.onEvent?.(finished === 'focus' ? 'focus-done' : 'break-done', this.cycles); } catch {}
        }
      }
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

export const companionFocus = new CompanionFocus();
