






export function isFilesystemPath(value: string): boolean {
  const s = String(value || '').trim();
  if (!s) return false;
  if (/^[a-zA-Z]:[\\/]/.test(s)) return true;
  if (/^\\\\[^\\]/.test(s)) return true;
  return s.startsWith('/') && !s.startsWith('//');
}

export function isExternalUrl(value: string): boolean {
  const s = String(value || '').trim();
  if (!s || isFilesystemPath(s)) return false;
  return /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s) || s.startsWith('//');
}
