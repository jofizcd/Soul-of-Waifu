const SLOT_CACHE_TTL_MS = 15_000;
const SLOT_FAILURE_TTL_MS = 2_000;
const PROPS_TIMEOUT_MS = 1_200;
export interface LocalServerProps {
  slots: number;
  contextSize?: number;
  confirmed: boolean;
  port?: number;
}
interface CachedProps {
  props: LocalServerProps;
  expiresAt: number;
  generation: number;
}
interface InFlightProps {
  generation: number;
  promise: Promise<LocalServerProps>;
}
const propsCache = new Map<string, CachedProps>();
const propsInFlight = new Map<string, InFlightProps>();
let serverGeneration = 0;
export function normalizeLocalBase(raw: string | null | undefined): string {
  let base = String(raw || '').trim();
  if (!base) return '';
  base = base.replace(/\/+$/, '');
  base = base.replace(/\/v1\/chat\/completions$/i, '');
  base = base.replace(/\/v1$/i, '');
  return base.replace(/\/+$/, '');
}
export function parseLocalSlotCount(props: unknown): number {
  const data = props as Record<string, any> | null | undefined;
  if (!data || typeof data !== 'object') return 1;
  const candidates: unknown[] = [
    data.total_slots,
    data.n_slots,
    data.slot_count,
    data.slots_count,
    Array.isArray(data.slots) ? data.slots.length : undefined,
    Array.isArray(data.data) && data.data.every?.((x: any) => Array.isArray(x?.slots)) ? data.data[0]?.slots?.length : undefined,
  ];
  for (const value of candidates) {
    const n = typeof value === 'number' ? Math.floor(value) : Number(value);
    if (Number.isFinite(n) && n >= 1) return Math.min(64, n);
  }
  return 1;
}
export function parseLocalContextSize(props: unknown): number | undefined {
  const data = props as Record<string, any> | null | undefined;
  if (!data || typeof data !== 'object') return undefined;
  const candidates: unknown[] = [
    data.default_generation_settings?.n_ctx,
    data.default_generation_settings?.n_ctx_per_seq,
    data.n_ctx,
    data.context_size,
    data.context_length,
  ];
  for (const value of candidates) {
    const n = typeof value === 'number' ? Math.floor(value) : Number(value);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return undefined;
}
export function customArgsConflictSlotIsolation(raw: string): boolean {
  const text = String(raw || '');
  const tokens = text.match(/"[^"]*"|'[^']*'|\S+/g) || [];
  for (const token of tokens) {
    const clean = token.replace(/^["']|["']$/g, '');
    const name = clean.split('=')[0].toLowerCase();
    if (['-np', '--parallel', '-kvu', '--kv-unified', '-no-kvu', '--no-kv-unified'].includes(name)) {
      return true;
    }
  }
  return false;
}
export function resetLocalServerSlotCache(): void {
  serverGeneration += 1;
  propsCache.clear();
  propsInFlight.clear();
  cancelBackgroundWaiters();
}
function fallbackProps(): LocalServerProps {
  return { slots: 1, confirmed: false };
}
async function fetchLocalServerProps(base: string): Promise<LocalServerProps> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try { controller.abort(); } catch {}
  }, PROPS_TIMEOUT_MS);
  try {
    const response = await fetch(`${base}/props`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return fallbackProps();
    const data = await response.json();
    let port: number | undefined;
    try {
      const parsedPort = Number(new URL(base).port);
      if (Number.isFinite(parsedPort) && parsedPort > 0) port = parsedPort;
    } catch {}
    return {
      slots: parseLocalSlotCount(data),
      contextSize: parseLocalContextSize(data),
      confirmed: true,
      ...(port ? { port } : {}),
    };
  } catch {
    return fallbackProps();
  } finally {
    clearTimeout(timer);
  }
}
function awaitWithAbort<T>(promise: Promise<T>, signal: AbortSignal | undefined, fallback: T): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.resolve(fallback);
  return new Promise<T>((resolve) => {
    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      resolve(fallback);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      () => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', onAbort);
        resolve(fallback);
      },
    );
  });
}
export async function probeLocalServerProps(endpoint: string, signal?: AbortSignal): Promise<LocalServerProps> {
  const base = normalizeLocalBase(endpoint);
  if (!base || signal?.aborted) return fallbackProps();
  const generation = serverGeneration;
  const now = Date.now();
  const cached = propsCache.get(base);
  if (cached && cached.generation === generation && cached.expiresAt > now) {
    return cached.props;
  }
  let entry = propsInFlight.get(base);
  if (!entry || entry.generation !== generation) {
    let promise!: Promise<LocalServerProps>;
    promise = fetchLocalServerProps(base)
      .then((props) => {
        if (serverGeneration !== generation) return fallbackProps();
        const cachedProps = props;
        propsCache.set(base, {
          props: cachedProps,
          expiresAt: Date.now() + (props.confirmed ? SLOT_CACHE_TTL_MS : SLOT_FAILURE_TTL_MS),
          generation,
        });
        return cachedProps;
      })
      .catch(() => fallbackProps())
      .finally(() => {
        const current = propsInFlight.get(base);
        if (current && current.promise === promise) propsInFlight.delete(base);
      });
    entry = { generation, promise };
    propsInFlight.set(base, entry);
  }
  return awaitWithAbort(entry.promise, signal, fallbackProps());
}
export async function probeLocalServerSlots(endpoint: string, signal?: AbortSignal): Promise<number> {
  return (await probeLocalServerProps(endpoint, signal)).slots;
}
let backgroundTail: Promise<void> = Promise.resolve();
let backgroundTailGeneration = 0;
const backgroundWaiters = new Set<() => void>();
function cancelBackgroundWaiters(): void {
  for (const cancel of Array.from(backgroundWaiters)) {
    try { cancel(); } catch {}
  }
  backgroundWaiters.clear();
}
export function runBackgroundSlotTask<T>(
  signal: AbortSignal | undefined,
  task: () => Promise<T>,
): Promise<T> {
  const generation = serverGeneration;
  if (signal?.aborted) return Promise.reject(new Error('ABORTED'));
  if (backgroundTailGeneration !== generation) {
    backgroundTail = Promise.resolve();
    backgroundTailGeneration = generation;
  }
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const previous = backgroundTail;
  backgroundTail = previous.then(() => gate, () => gate);
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const finishReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    const onAbort = () => finishReject(new Error('ABORTED'));
    signal?.addEventListener('abort', onAbort, { once: true });
    const onReset = () => finishReject(new Error('ABORTED'));
    backgroundWaiters.add(onReset);
    void (async () => {
      await previous.catch(() => {});
      backgroundWaiters.delete(onReset);
      try {
        if (settled || signal?.aborted || generation !== serverGeneration) {
          finishReject(new Error('ABORTED'));
          return;
        }
        const out = await task();
        if (!settled) {
          settled = true;
          resolve(out);
        }
      } catch (err) {
        finishReject(err);
      } finally {
        signal?.removeEventListener('abort', onAbort);
        release();
      }
    })();
  });
}
export function __resetBackgroundSlotQueueForTests(): void {
  serverGeneration += 1;
  backgroundTail = Promise.resolve();
  backgroundTailGeneration = serverGeneration;
  propsCache.clear();
  propsInFlight.clear();
  cancelBackgroundWaiters();
}
