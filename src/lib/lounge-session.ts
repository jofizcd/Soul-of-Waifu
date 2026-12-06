export type LoungeSessionState = 'UNLOADED' | 'INITIALIZING' | 'ACTIVE' | 'SUSPENDED' | 'TEARDOWN';
export class LoungeSession {
  state: LoungeSessionState = 'UNLOADED';
  roomId: string | null = null;
  sessionGeneration = 0;
  private rootAbort: AbortController | null = null;
  private turnAbort: AbortController | null = null;
  private turnEpoch = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private listeners: Array<() => void> = [];
  openedAt = 0;
  get signal(): AbortSignal | null {
    return this.rootAbort?.signal ?? null;
  }
  ensureRoot(): AbortSignal {
    if (!this.rootAbort || this.rootAbort.signal.aborted) {
      this.rootAbort = new AbortController();
    }
    return this.rootAbort.signal;
  }
  beginTurn(): { epoch: number; signal: AbortSignal } {
    this.turnEpoch += 1;
    try { this.turnAbort?.abort(); } catch {}
    this.turnAbort = new AbortController();
    const root = this.ensureRoot();
    const sig = combineAbortSignals(root, this.turnAbort.signal);
    return { epoch: this.turnEpoch, signal: sig };
  }
  isCurrent(epoch: number): boolean {
    return epoch === this.turnEpoch && this.state === 'ACTIVE';
  }
  abortTurn() {
    this.clearTimers();
    try { this.turnAbort?.abort(); } catch {}
    this.turnAbort = null;
  }
  open(roomId: string): AbortSignal {
    if (this.state === 'ACTIVE' && this.roomId === roomId) return this.ensureRoot();
    this.teardown();
    this.state = 'INITIALIZING';
    this.roomId = roomId;
    this.sessionGeneration += 1;
    this.openedAt = Date.now();
    const sig = this.ensureRoot();
    this.state = 'ACTIVE';
    return sig;
  }
  suspend() {
    if (this.state !== 'ACTIVE') return;
    this.state = 'SUSPENDED';
    this.abortTurn();
    this.clearTimers();
  }
  resume(): AbortSignal | null {
    if (this.state !== 'SUSPENDED') return this.state === 'ACTIVE' ? this.ensureRoot() : null;
    this.sessionGeneration += 1;
    this.state = 'ACTIVE';
    return this.ensureRoot();
  }
  teardown() {
    if (this.state === 'UNLOADED') return;
    this.state = 'TEARDOWN';
    this.sessionGeneration += 1;
    try { this.turnAbort?.abort(); } catch {}
    try { this.rootAbort?.abort(); } catch {}
    this.turnAbort = null;
    this.rootAbort = null;
    this.clearTimers();
    for (const off of this.listeners) {
      try { off(); } catch {}
    }
    this.listeners = [];
    this.roomId = null;
    this.state = 'UNLOADED';
  }
  later(ms: number, fn: () => void): ReturnType<typeof setTimeout> {
    const gen = this.sessionGeneration;
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (gen !== this.sessionGeneration) return;
      if (this.state !== 'ACTIVE') return;
      fn();
    }, ms);
    this.timers.add(t);
    return t;
  }
  onCleanup(off: () => void) {
    this.listeners.push(off);
  }
  clearTimers() {
    for (const t of this.timers) {
      try { clearTimeout(t); } catch {}
    }
    this.timers.clear();
  }
  liveTimers(): number {
    return this.timers.size;
  }
}
export function combineAbortSignals(a: AbortSignal, b: AbortSignal): AbortSignal {
  if (typeof (AbortSignal as any).any === 'function') {
    return (AbortSignal as any).any([a, b]);
  }
  if (a.aborted) return a;
  if (b.aborted) return b;
  const ctrl = new AbortController();
  const onAbort = () => {
    try { ctrl.abort(); } catch {}
  };
  a.addEventListener('abort', onAbort, { once: true });
  b.addEventListener('abort', onAbort, { once: true });
  return ctrl.signal;
}
export const loungeSession = new LoungeSession();
