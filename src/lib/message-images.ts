import { invoke } from '@tauri-apps/api/core';
import { isTauri } from './ipc';
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|bmp|avif)$/i;
export const MAX_INLINE_IMAGES = 4;
export function resolveGeneratedImageUrl(relative: string | null | undefined): string | undefined {
  const raw = String(relative || '').trim();
  if (!raw) return undefined;
  if (/^(https?:|data:|blob:|asset:)/i.test(raw)) return raw;
  if (raw.includes('..')) {
    console.warn('[message-images] refusing traversal in a stored image path:', raw);
    return undefined;
  }
  const normalized = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!IMAGE_EXT_RE.test(normalized)) return undefined;
  if (!isTauri()) return normalized;
  return normalized;
}
export async function generatedImageAbsolutePath(
  relative: string,
  characterName: string,
): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<string | null>('resolve_generated_image', {
      relative,
      characterName,
    });
  } catch (err) {
    console.warn('[message-images] could not resolve', relative, err);
    return null;
  }
}
export async function loadGeneratedImageSrc(
  relative: string,
  characterName: string,
): Promise<string | null> {
  const fallback = resolveGeneratedImageUrl(relative);
  if (!fallback) return null;
  if (!isTauri()) return fallback;
  const abs = await generatedImageAbsolutePath(relative, characterName);
  if (!abs) return null;
  const { convertFileSrc } = await import('@tauri-apps/api/core');
  return convertFileSrc(abs);
}
function stripTrailingPunct(u: string): string {
  return u.replace(/[),.;!?'\]]+$/, '');
}


export function extractImageUrls(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];
  const push = (raw: string) => {
    if (found.length >= MAX_INLINE_IMAGES) return;
    const clean = stripTrailingPunct((raw || '').trim());
    if (!clean || found.includes(clean)) return;
    if (/^data:/i.test(clean)) return;
    if (!/^https?:\/\//i.test(clean)) return;
    const pathOnly = clean.split('?')[0].split('#')[0];
    if (!IMAGE_EXT_RE.test(pathOnly)) return;
    found.push(clean);
  };

  for (const m of text.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    push(m[1]);
  }
  for (const m of text.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) {
    push(m[1]);
  }
  for (const m of text.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)) {
    push(m[0]);
  }
  return found;
}
export type CachedImageState = { status: 'ready'; src: string } | { status: 'error' };
const cache = new Map<string, CachedImageState>();
const inflight = new Map<string, Promise<CachedImageState>>();
const MAX_CONCURRENT_MESSAGE_IMAGE_JOBS = 4;
let activeJobs = 0;
const jobQueue: Array<() => void> = [];
function acquireJobSlot(): Promise<void> {
  if (activeJobs < MAX_CONCURRENT_MESSAGE_IMAGE_JOBS) {
    activeJobs++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    jobQueue.push(() => {
      activeJobs++;
      resolve();
    });
  });
}
function releaseJobSlot(): void {
  activeJobs = Math.max(0, activeJobs - 1);
  const next = jobQueue.shift();
  if (next) next();
}
export const MESSAGE_IMAGE_TIMEOUT_MS = 20_000;
function withJobTimeout<T>(promise: Promise<T>, timeoutMs: number, url: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const guard = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`message image timed out: ${url}`)), timeoutMs);
  });
  return Promise.race([promise, guard]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export function ensureMessageImage(url: string, opts?: { timeoutMs?: number }): Promise<CachedImageState> {
  const hit = cache.get(url);
  if (hit) return Promise.resolve(hit);
  const running = inflight.get(url);
  if (running) return running;

  const timeoutMs = opts?.timeoutMs ?? MESSAGE_IMAGE_TIMEOUT_MS;
  const job = (async (): Promise<CachedImageState> => {
    await acquireJobSlot();
    try {





      let src: string;
      if (isTauri()) {
        const absPath = await withJobTimeout(
          invoke<string>('download_message_image', { url }),
          timeoutMs,
          url,
        );
        const { convertFileSrc } = await import('@tauri-apps/api/core');
        src = convertFileSrc(String(absPath || '').trim());
        if (!src) throw new Error(`empty image path for ${url}`);
      } else {
        src = url;
      }
      const done: CachedImageState = { status: 'ready', src };
      cache.set(url, done);
      return done;
    } catch {
      const failed: CachedImageState = { status: 'error' };
      cache.set(url, failed);
      return failed;
    } finally {
      releaseJobSlot();
      inflight.delete(url);
    }
  })();
  inflight.set(url, job);
  return job;
}




export function retryMessageImage(url: string, opts?: { timeoutMs?: number }): Promise<CachedImageState> {
  cache.delete(url);
  inflight.delete(url);
  return ensureMessageImage(url, opts);
}


export function clearMessageImageCache(): void {
  for (const entry of cache.values()) {
    if (entry.status === 'ready' && entry.src.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(entry.src);
      } catch {}
    }
  }
  cache.clear();
}
