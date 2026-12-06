import { convertFileSrc } from '@tauri-apps/api/core';
import { isTauri, getAppRootDir, getInstallRootDir, readAvatarDataUrl } from '../ipc';
let cachedDataRoot: string | null = null;
let cachedInstallRoot: string | null = null;
const AVATAR_CACHE_LIMIT = 100;
const AVATAR_DATA_ROOT_KEY = 'sow_app_root_dir';
const AVATAR_INSTALL_ROOT_KEY = 'sow_install_root_dir';
function normalizeRoot(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed ? trimmed.replace(/\\/g, '/').replace(/\/$/, '') : null;
}
if (typeof localStorage !== 'undefined') {
  try {
    cachedDataRoot = normalizeRoot(localStorage.getItem(AVATAR_DATA_ROOT_KEY));
    cachedInstallRoot = normalizeRoot(localStorage.getItem(AVATAR_INSTALL_ROOT_KEY));
  } catch {}
}
function rememberRoot(key: string, value: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, value);
  } catch {}
}
const memoryAvatarCache = new Map<string, string>();
const pendingFetches = new Set<string>();
function cacheAvatar(key: string, dataUrl: string) {
  if (!dataUrl) return;
  if (!memoryAvatarCache.has(key) && memoryAvatarCache.size >= AVATAR_CACHE_LIMIT) {
    const oldest = memoryAvatarCache.keys().next().value as string | undefined;
    if (oldest !== undefined) memoryAvatarCache.delete(oldest);
  }
  memoryAvatarCache.set(key, dataUrl);
}
if (typeof window !== 'undefined' && isTauri()) {
  getAppRootDir()
    .then((root) => {
      const normalized = normalizeRoot(root);
      if (normalized) {
        cachedDataRoot = normalized;
        rememberRoot(AVATAR_DATA_ROOT_KEY, normalized);
      }
    })
    .catch(() => {});
  getInstallRootDir()
    .then((root) => {
      const normalized = normalizeRoot(root);
      if (normalized) {
        cachedInstallRoot = normalized;
        rememberRoot(AVATAR_INSTALL_ROOT_KEY, normalized);
      }
    })
    .catch(() => {});
}
function relativeRootFor(s: string): string | null {
  const normalized = s.replace(/\\/g, '/');
  if (/^app\//i.test(normalized)) return cachedDataRoot || cachedInstallRoot;
  return cachedInstallRoot || cachedDataRoot;
}
export function resolveAvatarUrl(src?: string | null): string {
  if (!src) return '';
  let s = String(src).trim();
  if (!s) return '';
  if (/^(data|blob|https?|asset|capsule):/i.test(s)) return s;
  if (s.startsWith('{app}')) {
    s = s.slice('{app}'.length).replace(/^[\\/]+/, '');
  }
  if (memoryAvatarCache.has(s)) {
    return memoryAvatarCache.get(s)!;
  }
  if (isTauri()) {
    let absPath = s;
    const isWindowsAbs = /^[a-zA-Z]:[\\/]/.test(s);
    const isUnixAbs = s.startsWith('/');
    const root = relativeRootFor(s);
    if (!isWindowsAbs && !isUnixAbs && root) {
      const cleanRel = s.replace(/^[\\/]+/, '').replace(/\\/g, '/');
      absPath = `${root}/${cleanRel}`;
    }

    if (!pendingFetches.has(s)) {
      pendingFetches.add(s);
      readAvatarDataUrl(s)
        .then((dataUrl) => {
          cacheAvatar(s, dataUrl);
        })
        .catch(() => {})
        .finally(() => {

          pendingFetches.delete(s);
        });
    }

    try {
      return convertFileSrc(absPath);
    } catch {
      return s;
    }
  }

  return s;
}


export function resolveAvatarForSave(input: {
  removed: boolean;
  current?: string | null;
  existing?: string | null;
}): string {
  if (input.removed) return '';
  const current = (input.current ?? '').trim();
  if (current) return current;
  return (input.existing ?? '').trim();
}


export async function getAvatarUrlAsync(src?: string | null): Promise<string> {
  if (!src) return '';
  const s = String(src).trim();
  if (!s) return '';
  if (/^(data|blob|https?|asset|capsule):/i.test(s)) return s;
  if (memoryAvatarCache.has(s)) return memoryAvatarCache.get(s)!;

  if (isTauri()) {
    try {
      const dataUrl = await readAvatarDataUrl(s);
      if (dataUrl) {
        cacheAvatar(s, dataUrl);
        return dataUrl;
      }
    } catch {}
  }
  return resolveAvatarUrl(s);
}
