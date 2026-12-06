import { invoke } from '@tauri-apps/api/core';
export type UiKvPatch = Record<string, string | null>;
function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}
export const UI_KV_PATCH_EVENT = 'sow:ui-kv-patch';
const map = new Map<string, string>();
let pending: UiKvPatch = {};
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let writeChain: Promise<void> = Promise.resolve();
let retryDelay = 250;
const changeListeners = new Set<(patch: UiKvPatch) => void>();
function notify(patch: UiKvPatch): void {
  for (const listener of changeListeners) {
    try {
      listener(patch);
    } catch (e) {
      console.warn('[native-store] change listener failed', e);
    }
  }
}
export function applyUiKvPatch(patch: UiKvPatch): void {
  if (!patch || typeof patch !== 'object') return;
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === undefined) map.delete(key);
    else map.set(key, String(value));
  }
}
export function onUiKvChange(listener: (patch: UiKvPatch) => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}
async function broadcast(patch: UiKvPatch): Promise<void> {
  try {
    const { emit } = await import('@tauri-apps/api/event');
    await emit(UI_KV_PATCH_EVENT, patch);
  } catch (e) {
    console.warn('[native-store] could not broadcast the patch', e);
  }
}
export async function flushUiKv(): Promise<void> {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  const run = writeChain.then(() => writePending());
  writeChain = run.catch(() => {});
  await run;
}
async function writePending(): Promise<void> {
  if (!isTauriRuntime()) return;
  if (Object.keys(pending).length === 0) return;
  const patch = pending;
  pending = {};
  try {
    await invoke('save_ui_kv_patch', { patch });
    retryDelay = 250;
    await broadcast(patch);
  } catch (e) {
    pending = { ...patch, ...pending };
    retryDelay = Math.min(retryDelay * 4, 10000);
    console.warn('[native-store] save_ui_kv_patch failed', e);
    scheduleFlush();
  }
}
function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushUiKv();
  }, retryDelay);
}
const nativeStorage = {
  get length(): number {
    return map.size;
  },
  key(index: number): string | null {
    if (index < 0 || index >= map.size) return null;
    let i = 0;
    for (const k of map.keys()) {
      if (i === index) return k;
      i++;
    }
    return null;
  },
  getItem(key: string): string | null {
    const k = String(key);
    return map.has(k) ? (map.get(k) as string) : null;
  },
  setItem(key: string, value: string): void {
    const k = String(key);
    const v = String(value);
    map.set(k, v);
    pending[k] = v;
    scheduleFlush();
  },
  removeItem(key: string): void {
    const k = String(key);
    if (map.delete(k)) pending[k] = null;
    scheduleFlush();
  },
  clear(): void {
    const patch: UiKvPatch = {};
    for (const k of map.keys()) patch[k] = null;
    map.clear();
    Object.assign(pending, patch);
    scheduleFlush();
  },
} as unknown as Storage;
export async function hydrateNativeStore(): Promise<void> {
  if (!isTauriRuntime()) return;
  let fileExists = true;
  try {
    const raw = await invoke<string | null>('load_ui_kv');
    if (raw === null || raw === undefined) {
      fileExists = false;
    } else if (raw.trim().length > 0) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      for (const [k, v] of Object.entries(parsed)) {
        map.set(k, typeof v === 'string' ? v : JSON.stringify(v));
      }
    }
  } catch (e) {
    console.warn('[native-store] hydrate failed', e);
  }
  if (!fileExists && map.size === 0) {
    try {
      const ls = window.localStorage;
      let migrated = 0;
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (!k || map.has(k)) continue;
        const v = ls.getItem(k);
        if (v !== null) {
          map.set(k, v);
          pending[k] = v;
          migrated++;
        }
      }
      if (migrated > 0) {
        console.info(`[native-store] migrated ${migrated} localStorage key(s) into the native store`);
        await flushUiKv();
      }
    } catch (e) {
      console.warn('[native-store] localStorage migration failed', e);
    }
  }



  try {
    const { listen } = await import('@tauri-apps/api/event');
    await listen(UI_KV_PATCH_EVENT, (event) => {
      const patch = (event.payload || {}) as UiKvPatch;
      applyUiKvPatch(patch);
      notify(patch);
    });
  } catch (e) {
    console.warn('[native-store] could not listen for patches from other windows', e);
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('beforeunload', () => {
      void flushUiKv();
    });
    window.addEventListener('pagehide', () => {
      void flushUiKv();
    });
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') void flushUiKv();
      });
    }
  }
}






export function installNativeLocalStorage(): void {
  if (!isTauriRuntime()) return;
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      value: nativeStorage,
      configurable: true,
      writable: true,
    });
  } catch (e) {
    try {
      (globalThis as unknown as { localStorage: Storage }).localStorage = nativeStorage;
    } catch (e2) {
      console.warn('[native-store] could not override localStorage', e2);
    }
  }
  const installed = (globalThis as unknown as { localStorage?: unknown }).localStorage === nativeStorage;
  if (installed) {
    console.info('[native-store] localStorage is now backed by app/data/ui_kv.json');
  } else {
    console.error('[native-store] failed to replace localStorage — values may still land in the WebView store');
  }
}
