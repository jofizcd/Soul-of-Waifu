import type { SowVariableSchema, SowVariableOwner } from '../types/contracts';
export function slugifyName(name: string, fallback = 'var'): string {
  const base = String(name || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0400-\u04ff\u3040-\u30ff\u4e00-\u9fff]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const clean = base || fallback;
  return /^[a-z]/.test(clean) ? clean : `${fallback}_${clean}`;
}

export function uniqueSlug(name: string, taken: Set<string>): string {
  let slug = slugifyName(name);
  if (!taken.has(slug)) {
    taken.add(slug);
    return slug;
  }
  let i = 2;
  while (taken.has(`${slug}_${i}`)) i++;
  const out = `${slug}_${i}`;
  taken.add(out);
  return out;
}

export function normalizeOwner(v: any): SowVariableOwner {
  const o = String(v?.owner || 'character').toLowerCase();
  if (o === 'player' || o === 'user') return 'player';
  if (o === 'shared' || o === 'relationship' || o === 'scene' || o === 'common') return 'shared';
  return 'character';
}

export function defaultValueForType(v: SowVariableSchema): any {
  const t = v.type || 'str';
  if (t === 'int' || t === 'counter') return typeof v.default === 'number' ? v.default : 0;
  if (t === 'float') return typeof v.default === 'number' ? v.default : 0;
  if (t === 'bool') return typeof v.default === 'boolean' ? v.default : false;
  if (t === 'list') return Array.isArray(v.default) ? [...v.default] : [];
  if (t === 'enum') {
    const opts = Array.isArray(v.options) ? v.options : [];
    if (typeof v.default === 'string' && opts.includes(v.default)) return v.default;
    return opts[0] ?? '';
  }
  if (t === 'date') return typeof v.default === 'string' ? v.default : '';
  return v.default !== undefined ? v.default : '';
}


export function seedVariablesState(schemas: SowVariableSchema[]): Record<string, any> {
  const out: Record<string, any> = {};
  for (const v of schemas || []) {
    if (!v?.id) continue;
    out[v.id] = defaultValueForType(v);
  }
  return out;
}


export function migrateVariablesState(
  schemas: SowVariableSchema[],
  state: Record<string, any>,
): { state: Record<string, any>; orphaned: number; added: number } {
  const ids = new Set((schemas || []).map((s) => s.id));
  const next: Record<string, any> = {};
  let added = 0;
  for (const v of schemas || []) {
    if (!v?.id) continue;
    if (state && Object.prototype.hasOwnProperty.call(state, v.id)) {
      next[v.id] = (state as any)[v.id];
    } else {
      next[v.id] = defaultValueForType(v);
      added++;
    }
  }
  let orphaned = 0;
  if (state) {
    for (const k of Object.keys(state)) {
      if (!ids.has(k)) orphaned++;
    }
  }
  return { state: next, orphaned, added };
}

export function isValidVariableName(name: string): boolean {
  if (!name || !name.trim()) return false;
  return !/::|\{\{|\}\}|<|>|\//.test(name);
}


export function normalizeListForPrompt(raw: any): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((it) => {
        if (typeof it === 'string') return it;
        if (it && typeof it === 'object') return String((it as any).name ?? (it as any).id ?? '');
        return String(it ?? '');
      })
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) return [raw.trim()];
  return [];
}
