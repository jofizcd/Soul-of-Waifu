import { countTokensExact, countTokensBatchExact } from '../ipc';
import { estimateTokenCount } from './chat-parsers';
const TOKEN_CACHE = new Map<string, number>();
const MAX_CACHE_SIZE = 5000;
const IN_FLIGHT = new Map<string, Promise<number>>();
type Listener = () => void;
const listeners = new Set<Listener>();
export function onTokenCacheUpdate(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
let notifyScheduled = false;
function scheduleNotify() {
  if (notifyScheduled) return;
  notifyScheduled = true;
  const runListeners = () => {
    notifyScheduled = false;
    for (const fn of Array.from(listeners)) {
      try {
        fn();
      } catch {}
    }
  };
  if (typeof requestAnimationFrame !== 'undefined') {
    requestAnimationFrame(runListeners);
  } else if (typeof queueMicrotask !== 'undefined') {
    queueMicrotask(runListeners);
  } else {
    setTimeout(runListeners, 0);
  }
}
function getCached(text: string): number | undefined {
  return TOKEN_CACHE.get(text);
}
function putCacheInternal(text: string, count: number) {
  if (TOKEN_CACHE.size >= MAX_CACHE_SIZE) {
    const iter = TOKEN_CACHE.keys();
    for (let i = 0; i < MAX_CACHE_SIZE / 2; i++) {
      const next = iter.next();
      if (next.done) break;
      TOKEN_CACHE.delete(next.value);
    }
  }
  TOKEN_CACHE.set(text, count);
}
function setCache(text: string, count: number) {
  putCacheInternal(text, count);
  scheduleNotify();
}
export function countTokensHeuristic(text: string | null | undefined): number {
  return estimateTokenCount(text);
}
const pendingSyncTexts = new Set<string>();
let syncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSyncCount(text: string) {
  if (TOKEN_CACHE.has(text) || IN_FLIGHT.has(text)) return;
  pendingSyncTexts.add(text);
  if (syncDebounceTimer !== null) return;
  syncDebounceTimer = setTimeout(() => {
    syncDebounceTimer = null;
    const texts = Array.from(pendingSyncTexts);
    pendingSyncTexts.clear();
    if (texts.length === 0) return;
    if (texts.length === 1) {
      void countTokens(texts[0]);
    } else {
      void countTokensBatch(texts);
    }
  }, 150);
}
export function countTokensSync(text: string | null | undefined): number {
  if (!text) return 0;
  const cached = getCached(text);
  if (cached !== undefined) return cached;
  scheduleSyncCount(text);
  return estimateTokenCount(text);
}
export async function countTokens(text: string | null | undefined): Promise<number> {
  if (!text) return 0;
  const cached = getCached(text);
  if (cached !== undefined) return cached;
  const inFlight = IN_FLIGHT.get(text);
  if (inFlight) return inFlight;
  const promise = (async () => {
    try {
      const exact = await countTokensExact(text);
      if (typeof exact === 'number' && Number.isFinite(exact) && exact > 0) {
        setCache(text, exact);
        return exact;
      }
    } catch {}
    const h = estimateTokenCount(text);
    setCache(text, h);
    return h;
  })().finally(() => {
    IN_FLIGHT.delete(text);
  });
  IN_FLIGHT.set(text, promise);
  return promise;
}
export async function countTokensBatch(texts: string[]): Promise<number[]> {
  if (!texts || texts.length === 0) return [];
  const results: Array<number | null> = texts.map((t) => (!t ? 0 : getCached(t) ?? null));
  const missingIndices: number[] = [];
  const missingTexts: string[] = [];
  for (let i = 0; i < texts.length; i++) {
    if (results[i] === null) {
      missingIndices.push(i);
      missingTexts.push(texts[i]);
    }
  }
  if (missingTexts.length > 0) {
    try {
      const batchCounts = await countTokensBatchExact(missingTexts);
      for (let j = 0; j < missingIndices.length && j < batchCounts.length; j++) {
        const origIdx = missingIndices[j];
        const val = batchCounts[j];
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
          results[origIdx] = val;
          putCacheInternal(missingTexts[j], val);
        } else {
          const h = estimateTokenCount(missingTexts[j]);
          results[origIdx] = h;
          putCacheInternal(missingTexts[j], h);
        }
      }
    } catch {
      for (let j = 0; j < missingIndices.length; j++) {
        const origIdx = missingIndices[j];
        const h = estimateTokenCount(missingTexts[j]);
        results[origIdx] = h;
        putCacheInternal(missingTexts[j], h);
      }
    }
    scheduleNotify();
  }
  return results.map((r) => r ?? 0);
}
