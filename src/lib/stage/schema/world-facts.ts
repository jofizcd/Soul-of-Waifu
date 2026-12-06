export interface WorldFact {
  key: string;
  value: string;
  gmOnly?: boolean;
}
const MAX_KEY_LEN = 40;
const MAX_VALUE_LEN = 200;
export function factKey(input: string): string {
  const slug = (input || '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '');
  return slug.slice(0, MAX_KEY_LEN) || 'fact';
}
function isFactObject(v: unknown): v is { key?: unknown; value?: unknown } {
  return typeof v === 'object' && v !== null;
}
export function normalizeWorldFact(entry: unknown): WorldFact | null {
  if (typeof entry === 'string') {
    const text = entry.trim();
    if (!text) return null;
    const m = text.match(/^([^:=]{1,60}?)\s*[:=]\s*(.+)$/);
    if (m) {
      const k = factKey(m[1]);
      const v = m[2].trim().slice(0, MAX_VALUE_LEN);
      if (v) return { key: k, value: v };
    }
    return { key: factKey(text), value: text.slice(0, MAX_VALUE_LEN) };
  }
  if (isFactObject(entry)) {
    const rawKey = typeof entry.key === 'string' ? entry.key : '';
    const rawValue = typeof entry.value === 'string' ? entry.value : '';
    if (!rawKey && !rawValue) return null;
    const key = rawKey ? factKey(rawKey) : factKey(rawValue);
    const value = (rawValue || rawKey).trim().slice(0, MAX_VALUE_LEN);
    if (!value) return null;
    return {
      key,
      value,
      gmOnly: (entry as any).gmOnly === true || (entry as any).scope === 'gm',
    };
  }
  return null;
}
export function normalizeWorldFacts(entries: unknown): WorldFact[] {
  if (!Array.isArray(entries)) return [];
  const byKey = new Map<string, WorldFact>();
  for (const raw of entries) {
    const fact = normalizeWorldFact(raw);
    if (!fact) continue;
    byKey.set(fact.key, fact);
  }
  return Array.from(byKey.values());
}
export function readWorldFacts(state: { worldFacts?: unknown } | null | undefined): WorldFact[] {
  if (!state) return [];
  return normalizeWorldFacts(state.worldFacts);
}
