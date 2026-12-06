export type OsFamily = 'windows' | 'macos' | 'linux';
export function osFamily(): OsFamily {
  try {
    const nav = typeof navigator !== 'undefined' ? (navigator as unknown as Record<string, unknown>) : null;
    const uaData = nav?.['userAgentData'] as { platform?: unknown } | undefined;
    const raw = String(uaData?.platform ?? (nav?.['platform'] as unknown) ?? '');
    if (/mac/i.test(raw)) return 'macos';
    if (/linux/i.test(raw)) return 'linux';
    if (/win/i.test(raw)) return 'windows';
  } catch {}
  return 'windows';
}
export function isWindows(): boolean {
  return osFamily() === 'windows';
}
export function isPlainProcessName(value: string): boolean {
  const v = String(value || '').trim();
  if (!v) return false;
  if (osFamily() === 'windows') return /^[A-Za-z0-9._-]+\.exe$/i.test(v);
  return /^[A-Za-z0-9._-]+$/i.test(v) || /^[A-Za-z0-9._-]+\.(exe|app|AppImage|sh)$/i.test(v);
}
export function processImageFromTarget(target: string): string {
  const raw = String(target || '').trim();
  if (!raw || raw.includes('://')) return '';
  const base = raw.split(/[\\/]/).pop() || '';
  if (!base) return '';
  if (osFamily() === 'windows') return /^[A-Za-z0-9._-]+\.exe$/i.test(base) ? base : '';
  const stem = base.replace(/\.app$/i, '');
  return /^[A-Za-z0-9._-]+$/.test(stem) ? stem : '';
}
export interface ProgramFileFilter {
  name: string;
  extensions: string[];
}
export function programFileFilters(): ProgramFileFilter[] | undefined {
  const os = osFamily();
  if (os === 'windows') return [{ name: 'Programs', extensions: ['exe', 'lnk'] }];
  if (os === 'macos') return [{ name: 'Applications', extensions: ['app'] }];
  return undefined;
}
