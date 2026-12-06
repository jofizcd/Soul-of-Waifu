export interface ApiProvidersExtShape {
  baseUrls: Record<string, string>;
  models: Record<string, string>;
  openrouterSearch: string;
}
export const API_PROVIDERS_EXT_KEY = 'api_providers_ext';
function strMap(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof k === 'string' && k && typeof v === 'string') out[k] = v;
    }
  }
  return out;
}
export function serializeApiProvidersExtForDisk(a: ApiProvidersExtShape): Record<string, unknown> {
  return {
    [API_PROVIDERS_EXT_KEY]: {
      baseUrls: { ...(a.baseUrls || {}) },
      models: { ...(a.models || {}) },
      openrouterSearch: String(a.openrouterSearch || ''),
    },
  };
}
export function applyApiProvidersExtFromDisk<
  T extends ApiProvidersExtShape,
>(a: T, ms: Record<string, any>): { api: T; applied: number } {
  if (!ms || typeof ms !== 'object') return { api: a, applied: 0 };
  const src = ms[API_PROVIDERS_EXT_KEY];
  if (!src || typeof src !== 'object') return { api: a, applied: 0 };
  let applied = 0;
  const s = src as Record<string, unknown>;
  if (s.baseUrls !== undefined) {
    a.baseUrls = { ...a.baseUrls, ...strMap(s.baseUrls) };
    applied++;
  }
  if (s.models !== undefined) {
    a.models = { ...a.models, ...strMap(s.models) };
    applied++;
  }
  if (typeof s.openrouterSearch === 'string') {
    a.openrouterSearch = s.openrouterSearch;
    applied++;
  }
  return { api: a, applied };
}
