const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0']);
const TRANSIENT_NETWORK_RE =
  /failed to fetch|networkerror|load failed|network request failed|econnreset|econnrefused|econnaborted|enotfound|eai_again|socket hang up|other side closed|body stream|unexpected end/i;
export function isTransientNetworkError(err: unknown): boolean {
  const message = String((err as any)?.message || err || '');
  return TRANSIENT_NETWORK_RE.test(message);
}
export function describeNetworkTarget(input: string): string {
  try {
    const url = new URL(input);
    return `${url.origin}${url.pathname}`;
  } catch {
    return input.slice(0, 160);
  }
}
export function isLoopbackUrl(input: string): boolean {
  let host: string;
  try {
    host = new URL(input).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (LOOPBACK_HOSTS.has(host)) return true;
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host);
}
export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}
export function shouldUseTauriTransport(input: string): boolean {
  return isTauriRuntime() && !isLoopbackUrl(input);
}
export async function tryTauriFetch(
  input: string,
  init?: RequestInit
): Promise<Response | null> {
  if (!shouldUseTauriTransport(input)) return null;
  try {
    const { fetch: tauriFetch } = await import('@tauri-apps/plugin-http');
    return await tauriFetch(input, init as any);
  } catch {
    return null;
  }
}