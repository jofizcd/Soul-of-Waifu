import { getAppRootDir, getInstallRootDir, resolveStoredPathAsync } from '../../ipc';

function isAbsolutePath(p: string): boolean {
  return /^[a-zA-Z]:[\\/]/.test(p) || p.startsWith('\\\\') || p.startsWith('/');
}

export function resolveModelBaseUrl(src: string): string {
  if (/^[a-zA-Z]:[\\/]/.test(src) || src.startsWith('\\\\')) {
    const cut = Math.max(src.lastIndexOf('/'), src.lastIndexOf('\\'));
    return cut >= 0 ? src.slice(0, cut + 1) : '';
  }
  try {
    const url = new URL(src);
    if (url.protocol === 'blob:' || url.protocol === 'data:') return '';
    url.hash = '';
    url.search = '';
    url.pathname = url.pathname.slice(0, url.pathname.lastIndexOf('/') + 1);
    return url.toString();
  } catch {
    const cut = Math.max(src.lastIndexOf('/'), src.lastIndexOf('\\'));
    return cut >= 0 ? src.slice(0, cut + 1) : '';
  }
}

export async function resolveVrmModelPath(file: string | undefined | null): Promise<string | null> {
  const trimmed = (file || '').trim();
  if (!trimmed) return null;
  const [dataRoot, installRoot] = await Promise.all([
    getAppRootDir().catch(() => ''),
    getInstallRootDir().catch(() => ''),
  ]);
  if (trimmed.startsWith('{app}')) {
    const resolved = await resolveStoredPathAsync(trimmed, installRoot || dataRoot);
    return resolved || null;
  }
  if (isAbsolutePath(trimmed)) return trimmed;
  const root = /^app[\\/]/i.test(trimmed) ? (dataRoot || installRoot) : (installRoot || dataRoot);
  if (root) {
    const rel = trimmed.replace(/^[\\/]+/, '').replace(/\\/g, '/');
    return `${root.replace(/\\/g, '/').replace(/\/+$/, '')}/${rel}`;
  }
  return trimmed;
}
