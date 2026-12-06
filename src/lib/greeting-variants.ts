export interface GreetingVariant {
  variant_id: string;
  text: string;
}
export const MAX_GREETING_VARIANTS = 10;
export function mergeGreetingVariants(
  existing: GreetingVariant[],
  alternateGreetings: unknown,
  cap: number = MAX_GREETING_VARIANTS,
): { variants: GreetingVariant[]; changed: boolean } {
  const base = Array.isArray(existing) ? [...existing] : [];
  const greetings = Array.isArray(alternateGreetings) ? alternateGreetings : [];
  const seen = new Set(base.map((v) => (v.text || '').trim()).filter(Boolean));
  let changed = false;
  for (const g of greetings) {
    if (base.length >= cap) break;
    const text = typeof g === 'string' ? g.trim() : '';
    if (!text || seen.has(text)) continue;
    seen.add(text);
    base.push({ variant_id: `v${base.length}`, text });
    changed = true;
  }
  return { variants: base, changed };
}


export function findGreetingMessage(chatContent: Record<string, any> | undefined | null): any | null {
  if (!chatContent || typeof chatContent !== 'object') return null;
  let best: any | null = null;
  for (const m of Object.values(chatContent)) {
    if (!m || (m as any).is_user) continue;
    if (!best || ((m as any).sequence_number || 0) < (best.sequence_number || 0)) {
      best = m;
    }
  }
  return best;
}
