import { countTokensExact, countTokensBatchExact } from '../ipc';
import { estimateTokenCount } from './chat-parsers';
const TOKEN_CACHE = new Map<string, number>();
const TOKEN_APPROX = new Map<string, boolean>();
const MAX_CACHE_SIZE = 5000;
const IN_FLIGHT = new Map<string, Promise<number>>();
const APPLY_TEMPLATE_CACHE = new Map<string, number>();
const MAX_APPLY_TEMPLATE_CACHE = 32;
const MAX_NATIVE_HTTP = 2;
const NATIVE_TIMEOUT_MS = 4000;
let nativeEnabled = false;
let nativeEndpoint = '';
let nativeGeneration = 0;
let nativeUnavailableUntil = 0;
let nativeActiveRequests = 0;
interface NativeSlotWaiter {
  cancelled: boolean;
  resolve: () => void;
  reject: (err: Error) => void;
  signal?: AbortSignal;
  onAbort?: () => void;
}
const nativeWaiters: NativeSlotWaiter[] = [];
interface TokenizerIdentity {
  generation: number;
  endpoint: string;
}
export interface NativeChatTokenOptions {
  signal?: AbortSignal;
  tools?: unknown[];
  tool_choice?: unknown;
  chat_template_kwargs?: Record<string, unknown>;
}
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
function normalizeLocalBase(raw: string | null | undefined): string {
  let base = String(raw || '').trim();
  if (!base) return '';
  base = base.replace(/\/+$/, '');
  base = base.replace(/\/v1\/chat\/completions$/i, '');
  base = base.replace(/\/v1$/i, '');
  return base.replace(/\/+$/, '');
}
function nativeCacheKey(text: string): string {
  return `n:${nativeGeneration}:${nativeEndpoint}:${text}`;
}
function fallbackCacheKey(text: string): string {
  return `f:${text}`;
}
function getCached(text: string): number | undefined {
  if (nativeEnabled) {
    const native = TOKEN_CACHE.get(nativeCacheKey(text));
    if (native !== undefined) return native;
    const fallback = TOKEN_CACHE.get(fallbackCacheKey(text));
    if (fallback !== undefined) return fallback;
    return undefined;
  }
  return TOKEN_CACHE.get(fallbackCacheKey(text));
}
function putCacheKey(key: string, count: number, approximate: boolean) {
  if (TOKEN_CACHE.size >= MAX_CACHE_SIZE) {
    const iter = TOKEN_CACHE.keys();
    for (let i = 0; i < MAX_CACHE_SIZE / 2; i++) {
      const next = iter.next();
      if (next.done) break;
      TOKEN_CACHE.delete(next.value);
      TOKEN_APPROX.delete(next.value);
    }
  }
  TOKEN_CACHE.set(key, count);
  TOKEN_APPROX.set(key, approximate);
}
function setNativeCache(text: string, count: number) {
  putCacheKey(nativeCacheKey(text), count, false);
  scheduleNotify();
}
function setFallbackCache(text: string, count: number, approximate: boolean) {
  putCacheKey(fallbackCacheKey(text), count, approximate);
  scheduleNotify();
}
function clearTokenCache(): void {
  TOKEN_CACHE.clear();
  TOKEN_APPROX.clear();
  IN_FLIGHT.clear();
  pendingSyncTexts.clear();
  APPLY_TEMPLATE_CACHE.clear();
}
export function invalidateTokenCache(): void {
  nativeGeneration += 1;
  nativeUnavailableUntil = 0;
  clearTokenCache();
  scheduleNotify();
}
export function configureNativeTokenizer(endpoint: string | null | undefined, enabled: boolean): void {
  const base = normalizeLocalBase(endpoint);
  const nextEnabled = Boolean(enabled && base);
  if (base === nativeEndpoint && nextEnabled === nativeEnabled) return;
  nativeEndpoint = base;
  nativeEnabled = nextEnabled;
  nativeGeneration += 1;
  nativeUnavailableUntil = 0;
  clearTokenCache();
  scheduleNotify();
}
export function countTokensHeuristic(text: string | null | undefined): number {
  return estimateTokenCount(text);
}
export function isApproximateTokenCount(text: string | null | undefined): boolean {
  if (!text) return false;
  if (nativeEnabled) {
    const nativeKey = nativeCacheKey(text);
    if (TOKEN_CACHE.has(nativeKey)) return TOKEN_APPROX.get(nativeKey) ?? false;
  }
  const fallbackKey = fallbackCacheKey(text);
  if (TOKEN_CACHE.has(fallbackKey)) return TOKEN_APPROX.get(fallbackKey) ?? true;
  return true;
}
function captureIdentity(): TokenizerIdentity {
  return { generation: nativeGeneration, endpoint: nativeEndpoint };
}
function isIdentityCurrent(identity: TokenizerIdentity): boolean {
  return nativeEnabled && nativeGeneration === identity.generation && nativeEndpoint === identity.endpoint;
}
function isIdentityUsable(identity: TokenizerIdentity): boolean {
  return isIdentityCurrent(identity) && Date.now() >= nativeUnavailableUntil;
}
function markIdentityUnavailable(identity: TokenizerIdentity): void {
  if (isIdentityCurrent(identity)) {
    nativeUnavailableUntil = Date.now() + 3000;
  }
}
function makeAbortError(): Error {
  const err = new Error('ABORTED');
  err.name = 'AbortError';
  return err;
}
function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  const e = err as { name?: string; message?: string } | null;
  return e?.name === 'AbortError' || /aborted|abort/i.test(String(e?.message || ''));
}
function acquireNativeSlot(signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(makeAbortError());
  if (nativeActiveRequests < MAX_NATIVE_HTTP) {
    nativeActiveRequests += 1;
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const waiter: NativeSlotWaiter = {
      cancelled: false,
      resolve: () => {
        if (waiter.signal && waiter.onAbort) waiter.signal.removeEventListener('abort', waiter.onAbort);
        nativeActiveRequests += 1;
        resolve();
      },
      reject,
      signal,
    };
    if (signal) {
      waiter.onAbort = () => {
        waiter.cancelled = true;
        const idx = nativeWaiters.indexOf(waiter);
        if (idx >= 0) nativeWaiters.splice(idx, 1);
        reject(makeAbortError());
      };
      signal.addEventListener('abort', waiter.onAbort, { once: true });
    }
    nativeWaiters.push(waiter);
  });
}
function releaseNativeSlot(): void {
  nativeActiveRequests = Math.max(0, nativeActiveRequests - 1);
  while (nativeWaiters.length > 0) {
    const next = nativeWaiters.shift()!;
    if (next.cancelled) continue;
    next.resolve();
    return;
  }
}
async function withNativeSlot<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  await acquireNativeSlot(signal);
  try {
    return await task();
  } finally {
    releaseNativeSlot();
  }
}
async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number, signal?: AbortSignal): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    try { controller.abort(); } catch {}
  }, timeoutMs);
  const onAbort = () => { try { controller.abort(); } catch {} };
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (signal?.aborted) throw makeAbortError();
    if (timedOut) throw new Error('TOKENIZE_TIMEOUT');
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
async function tokenizeNative(
  text: string,
  identity: TokenizerIdentity,
  signal?: AbortSignal,
): Promise<number | null> {
  if (!isIdentityUsable(identity) || signal?.aborted) return null;
  let failed = false;
  let stale = false;
  try {
    const result = await withNativeSlot(async () => {
      if (!isIdentityUsable(identity) || signal?.aborted) {
        stale = true;
        return null;
      }
      const response = await fetchWithTimeout(
        `${identity.endpoint}/tokenize`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: text,
            add_special: false,
            parse_special: true,
            with_pieces: false,
          }),
        },
        NATIVE_TIMEOUT_MS,
        signal,
      );
      if (!response.ok) {
        failed = true;
        return null;
      }
      const data: any = await response.json();
      if (!Array.isArray(data?.tokens)) {
        failed = true;
        return null;
      }
      return data.tokens.length;
    }, signal);
    if (result === null) {
      if (failed && !stale && !signal?.aborted) markIdentityUnavailable(identity);
      return null;
    }
    if (!isIdentityCurrent(identity) || signal?.aborted) return null;
    nativeUnavailableUntil = 0;
    return result;
  } catch (err) {
    if (!isAbortError(err, signal) && !stale) markIdentityUnavailable(identity);
    return null;
  }
}
function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      out[key] = stableValue(source[key]);
    }
    return out;
  }
  return value;
}
function stableStringify(value: unknown): string {
  return JSON.stringify(stableValue(value));
}
const pendingSyncTexts = new Set<string>();
let syncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSyncCount(text: string) {
  const key = nativeEnabled ? nativeCacheKey(text) : fallbackCacheKey(text);
  if (TOKEN_CACHE.has(key) || IN_FLIGHT.has(key)) return;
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
  const needsAsync = nativeEnabled
    ? !TOKEN_CACHE.has(nativeCacheKey(text))
    : cached === undefined;
  if (needsAsync) scheduleSyncCount(text);
  if (cached !== undefined) return cached;
  return estimateTokenCount(text);
}
async function fallbackTokenCount(text: string): Promise<number> {
  const cachedFallback = TOKEN_CACHE.get(fallbackCacheKey(text));
  if (cachedFallback !== undefined) return cachedFallback;
  try {
    const exact = await countTokensExact(text);
    if (typeof exact === 'number' && Number.isFinite(exact) && exact > 0) {
      setFallbackCache(text, exact, false);
      return exact;
    }
  } catch {}
  const h = estimateTokenCount(text);
  setFallbackCache(text, h, true);
  return h;
}
export async function countTokens(text: string | null | undefined): Promise<number> {
  if (!text) return 0;
  const useNative = nativeEnabled;
  if (!useNative) {
    const cached = getCached(text);
    if (cached !== undefined) return cached;
  } else {
    const nativeCached = TOKEN_CACHE.get(nativeCacheKey(text));
    if (nativeCached !== undefined) return nativeCached;
  }
  const identity = useNative ? captureIdentity() : null;
  const inFlightKey = useNative && identity ? `n:${identity.generation}:${identity.endpoint}:${text}` : fallbackCacheKey(text);
  const inFlight = IN_FLIGHT.get(inFlightKey);
  if (inFlight) return inFlight;
  const promise = (async () => {
    if (useNative && identity) {
      const native = await tokenizeNative(text, identity);
      if (native !== null && native >= 0 && isIdentityCurrent(identity)) {
        setNativeCache(text, native);
        return native;
      }
      return await fallbackTokenCount(text);
    }
    try {
      const exact = await countTokensExact(text);
      if (typeof exact === 'number' && Number.isFinite(exact) && exact > 0) {
        setFallbackCache(text, exact, false);
        return exact;
      }
    } catch {}
    const h = estimateTokenCount(text);
    setFallbackCache(text, h, true);
    return h;
  })().finally(() => {
    IN_FLIGHT.delete(inFlightKey);
  });
  IN_FLIGHT.set(inFlightKey, promise);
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
    if (nativeEnabled) {
      const unique = Array.from(new Set(missingTexts));
      const counts = await Promise.all(unique.map((text) => countTokens(text)));
      const byText = new Map<string, number>();
      for (let i = 0; i < unique.length; i++) byText.set(unique[i], counts[i]);
      for (let j = 0; j < missingIndices.length; j++) {
        results[missingIndices[j]] = byText.get(missingTexts[j]) ?? estimateTokenCount(missingTexts[j]);
      }
    } else {
      try {
        const batchCounts = await countTokensBatchExact(missingTexts);
        for (let j = 0; j < missingIndices.length; j++) {
          const origIdx = missingIndices[j];
          const val = batchCounts[j];
          if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
            results[origIdx] = val;
            putCacheKey(fallbackCacheKey(missingTexts[j]), val, false);
          } else {
            const h = estimateTokenCount(missingTexts[j]);
            results[origIdx] = h;
            putCacheKey(fallbackCacheKey(missingTexts[j]), h, true);
          }
        }
      } catch {
        for (let j = 0; j < missingIndices.length; j++) {
          const origIdx = missingIndices[j];
          const h = estimateTokenCount(missingTexts[j]);
          results[origIdx] = h;
          putCacheKey(fallbackCacheKey(missingTexts[j]), h, true);
        }
      }
      scheduleNotify();
    }
  }
  return results.map((r) => r ?? 0);
}
function normalizeNativeChatOptions(input?: AbortSignal | NativeChatTokenOptions): NativeChatTokenOptions {
  if (!input) return {};
  const maybeSignal = input as AbortSignal;
  if (typeof (maybeSignal as any).aborted === 'boolean' && typeof (maybeSignal as any).addEventListener === 'function') {
    return { signal: maybeSignal };
  }
  return input as NativeChatTokenOptions;
}
function collectToolNames(tools: unknown): string[] {
  if (!Array.isArray(tools)) return [];
  const names: string[] = [];
  for (const item of tools) {
    if (!item || typeof item !== 'object') continue;
    const fn = (item as any).function;
    const name = typeof fn?.name === 'string'
      ? fn.name
      : typeof (item as any).name === 'string'
        ? (item as any).name
        : '';
    if (name) names.push(name);
  }
  return names;
}
export async function countNativeChatTokens(
  messages: Array<{ role: string; content: unknown }>,
  optionsOrSignal?: AbortSignal | NativeChatTokenOptions,
): Promise<number | null> {
  const options = normalizeNativeChatOptions(optionsOrSignal);
  const signal = options.signal;
  if (!Array.isArray(messages) || messages.length === 0) return null;
  if (signal?.aborted) return null;
  const identity = captureIdentity();
  if (!isIdentityUsable(identity)) return null;
  const tools = Array.isArray(options.tools) && options.tools.length > 0 ? options.tools : undefined;
  const chatTemplateKwargs = options.chat_template_kwargs && Object.keys(options.chat_template_kwargs).length > 0
    ? options.chat_template_kwargs
    : undefined;
  const toolChoice = options.tool_choice;
  const body: Record<string, unknown> = { messages };
  if (tools) body.tools = tools;
  if (tools && toolChoice !== undefined) body.tool_choice = toolChoice;
  if (chatTemplateKwargs) body.chat_template_kwargs = chatTemplateKwargs;
  const cacheKey = `at:${identity.generation}:${identity.endpoint}:${stableStringify({
    messages,
    tools: tools ?? null,
    tool_choice: tools && toolChoice !== undefined ? toolChoice : null,
    chat_template_kwargs: chatTemplateKwargs ?? null,
  })}`;
  const cached = APPLY_TEMPLATE_CACHE.get(cacheKey);
  if (cached !== undefined && isIdentityCurrent(identity)) return cached;
  let stale = false;
  try {
    const prompt = await withNativeSlot(async () => {
      if (!isIdentityUsable(identity)) {
        stale = true;
        return null;
      }
      if (signal?.aborted) {
        stale = true;
        return null;
      }
      const response = await fetchWithTimeout(
        `${identity.endpoint}/apply-template`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
        NATIVE_TIMEOUT_MS,
        signal,
      );
      if (!response.ok) return null;
      const data: any = await response.json();
      return typeof data?.prompt === 'string' ? data.prompt : null;
    }, signal);
    if (prompt === null || stale || signal?.aborted) return null;
    if (!isIdentityUsable(identity)) return null;
    const tokens = await tokenizeNative(prompt, identity, signal);
    if (tokens === null || signal?.aborted) return null;
    if (!isIdentityCurrent(identity)) return null;
    let total = tokens;
    if (tools) {
      const names = collectToolNames(tools);
      const promptIncludesTools = names.length > 0 && names.every((name) => prompt.includes(name));
      if (!promptIncludesTools) {
        total += estimateTokenCount(stableStringify(tools));
      }
    }
    setNativeCache(prompt, tokens);
    if (APPLY_TEMPLATE_CACHE.size >= MAX_APPLY_TEMPLATE_CACHE) {
      APPLY_TEMPLATE_CACHE.clear();
    }
    APPLY_TEMPLATE_CACHE.set(cacheKey, total);
    return total;
  } catch {
    return null;
  }
}
export function __resetTokenizerStateForTests(): void {
  nativeEnabled = false;
  nativeEndpoint = '';
  nativeGeneration = 0;
  nativeUnavailableUntil = 0;
  nativeActiveRequests = 0;
  const waiters = nativeWaiters.splice(0);
  for (const waiter of waiters) {
    waiter.cancelled = true;
    waiter.reject(makeAbortError());
  }
  TOKEN_CACHE.clear();
  TOKEN_APPROX.clear();
  IN_FLIGHT.clear();
  APPLY_TEMPLATE_CACHE.clear();
  pendingSyncTexts.clear();
  if (syncDebounceTimer !== null) {
    clearTimeout(syncDebounceTimer);
    syncDebounceTimer = null;
  }
  scheduleNotify();
}
