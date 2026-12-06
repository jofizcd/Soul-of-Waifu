export function isOverlayWindow(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = typeof window.location?.hash === 'string' ? window.location.hash : '';
  return hash.includes('calling') || hash.includes('companion');
}
export function isMainWindow(): boolean {
  return !isOverlayWindow();
}
