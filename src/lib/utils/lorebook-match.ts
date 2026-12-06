export interface LoreMatchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
  regex?: boolean;
}
export interface SecondaryMatchResult {
  ok: boolean;
  matched: string[];
}
const MAX_REGEX_LENGTH = 256;
const MAX_CACHE = 1000;
const regexCache = new Map<string, RegExp | null>();
function cacheGet(cacheKey: string): RegExp | null | undefined {
  return regexCache.has(cacheKey) ? regexCache.get(cacheKey) : undefined;
}
function cacheSet(cacheKey: string, re: RegExp | null): void {
  if (regexCache.size >= MAX_CACHE) regexCache.clear();
  regexCache.set(cacheKey, re);
}
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
export function isValidRegexKey(key: string): boolean {
  if (!key || key.length > MAX_REGEX_LENGTH) return false;
  try {
    // eslint-disable-next-line no-new
    new RegExp(key, 'u');
    return true;
  } catch {
    return false;
  }
}
function compileRegex(source: string, opts: LoreMatchOptions): RegExp | null {
  const flags = `u${opts.caseSensitive ? '' : 'i'}`;
  const cacheKey = `r\u0000${flags}\u0000${source}`;
  const cached = cacheGet(cacheKey);
  if (cached !== undefined) return cached;

  let re: RegExp | null = null;
  if (source.length <= MAX_REGEX_LENGTH) {
    try {
      re = new RegExp(source, flags);
    } catch {
      re = null;
    }
  }
  cacheSet(cacheKey, re);
  return re;
}

function compileWholeWord(key: string, opts: LoreMatchOptions): RegExp {
  const flags = `u${opts.caseSensitive ? '' : 'i'}`;
  const source = `(?<![\\p{L}\\p{N}_])${escapeRegExp(key)}(?![\\p{L}\\p{N}_])`;
  const cacheKey = `w\u0000${flags}\u0000${key}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  let re: RegExp;
  try {
    re = new RegExp(source, flags);
  } catch {

    re = new RegExp(escapeRegExp(key), opts.caseSensitive ? '' : 'i');
  }
  cacheSet(cacheKey, re);
  return re;
}






export function matchKey(text: string, key: string, opts: LoreMatchOptions = {}): boolean {
  const k = String(key ?? '').trim();
  if (!k || !text) return false;

  if (opts.regex) {
    const re = compileRegex(k, opts);
    if (re) return re.test(text);
  }

  if (opts.wholeWord) {
    return compileWholeWord(k, opts).test(text);
  }

  const hay = opts.caseSensitive ? text : text.toLowerCase();
  const needle = opts.caseSensitive ? k : k.toLowerCase();
  return hay.includes(needle);
}

export function matchAnyKey(
  text: string,
  keys: unknown,
  opts: LoreMatchOptions = {},
): string[] {
  if (!Array.isArray(keys)) return [];
  return keys
    .map((k) => String(k ?? '').trim())
    .filter((k) => k && matchKey(text, k, opts));
}

export function normalizeSelectiveLogic(value: unknown): 0 | 1 | 2 | 3 {
  const n = typeof value === 'number' ? value : Number(value);
  if (n === 1 || n === 2 || n === 3) return n;
  return 0;
}









export function evaluateSecondary(
  text: string,
  keys: unknown,
  selective: unknown,
  logic: unknown,
  opts: LoreMatchOptions = {},
): SecondaryMatchResult {
  if (selective !== true) return { ok: true, matched: [] };
  const list = Array.isArray(keys)
    ? keys.map((k) => String(k ?? '').trim()).filter(Boolean)
    : [];
  if (list.length === 0) return { ok: true, matched: [] };

  const matched = list.filter((k) => matchKey(text, k, opts));
  const mode = normalizeSelectiveLogic(logic);
  let ok = false;
  if (mode === 1) ok = matched.length < list.length;
  else if (mode === 2) ok = matched.length === 0;
  else if (mode === 3) ok = matched.length === list.length;
  else ok = matched.length > 0;

  return { ok, matched };
}
