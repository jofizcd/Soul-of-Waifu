export const LOUNGE_PASS_TOKEN = '[PASS]';
export function isPassLike(text: string): boolean {
  const t = (text || '').trim();
  if (!t) return true;
  const norm = t.replace(/^["'«»„“\s]+|["'«»„“\s.]+$/g, '').trim().toUpperCase();
  return norm === '[PASS]' || norm === 'PASS' || norm === '[ PASS ]';
}

export function normalizeAlias(alias: string): string {
  return (alias || '').trim().replace(/\s+/g, ' ');
}






const BLURB_DOT = '\uE000';
export function makeBlurb(text: string, maxSentences = 2, maxChars = 240): string {
  const clean = (text || '')
    .replace(/\b[A-Z][A-Za-z ]{1,24}\("([^"]*)"\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  const guarded = clean
    .replace(
      /(^|[\s(«"])(т\.д\.|т\.е\.|т\.н\.|Mr\.|Mrs\.|Ms\.|Dr\.|St\.|Prof\.|Sr\.|Jr\.|vs\.)/gi,
      (_m, pre: string, abbr: string) => pre + abbr.replace(/\.(?=[^.]*\.)/g, BLURB_DOT),
    )
    .replace(/(^|[\s(«"])(напр|пр|г|ул|д|кв|стр|рис|табл)\./gi, `$1$2${BLURB_DOT}`)
    .replace(/(^|[\s(«"])([А-ЯA-ZЁ])\./g, `$1$2${BLURB_DOT}`);
  const parts = guarded.match(/[^.!?…]+[.!?…]+/g);
  let base = (parts && parts.length
    ? parts.slice(0, Math.max(1, maxSentences)).join(' ')
    : guarded
  ).replace(/\s+/g, ' ').trim();
  base = base.split(BLURB_DOT).join('.');
  if (base.length > maxChars) {
    const cut = base.slice(0, maxChars);
    const atSpace = cut.lastIndexOf(' ');
    base = (atSpace > maxChars * 0.5 ? cut.slice(0, atSpace) : cut).trim();
  }
  if (base && !/[.!?…]$/.test(base)) {
    base = (base.length >= maxChars ? base.slice(0, maxChars - 1).trimEnd() : base) + '.';
  }
  return base;
}


export function ensureUniqueAliases(names: string[]): string[] {
  const used = new Map<string, number>();
  return names.map((raw) => {
    const base = normalizeAlias(raw) || 'Guest';
    const key = base.toLowerCase();
    const n = used.get(key) || 0;
    used.set(key, n + 1);
    if (n === 0) return base;
    return `${base} ${n + 1}`;
  });
}


export function escapeAliasLines(content: string): string {
  return (content || '').replace(/^(\s*)(\[[^\]\n]{1,48}\]:)/gm, '$1\\$2');
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}






export function cutForeignSpeech(text: string, selfAlias: string, allAliases: string[]): string {
  const others = allAliases.map(normalizeAlias).filter((a) => a && a.toLowerCase() !== normalizeAlias(selfAlias).toLowerCase());
  if (!others.length) return (text || '').trim();
  const alt = others.map(escapeRegExp).join('|');

  const remark = '(?:\\s*\\([^)\\n]{0,50}\\))?';
  const re = new RegExp(`^\\s*(?:\\[\\s*(?:${alt})${remark}\\s*\\]|(?:${alt})${remark})\\s*[^:\\n]{0,24}:`, 'gim');
  const m = re.exec(text || '');
  if (!m) return (text || '').trim();
  if (m.index === 0) {

    return '';
  }
  return text.slice(0, m.index).trim();
}







export function stripLeadingSpeakerPrefix(text: string, selfAlias: string, allAliases: string[]): string {
  const t = (text || '').trim();
  if (!t) return '';
  const self = normalizeAlias(selfAlias).toLowerCase();
  const known = new Set(allAliases.map((a) => normalizeAlias(a).toLowerCase()).filter(Boolean));

  const bracket = /^\s*\[([^\]\n]{1,60})\]\s*:/.exec(t);
  if (bracket) {
    const head = bracket[1].trim().toLowerCase();
    const rest = t.slice(bracket[0].length).trim();
    if (self && (head === self || head.startsWith(self + ' ') || head.startsWith(self + '('))) return rest;


    const headBase = head.split('(')[0].trim();
    if (known.has(head) || known.has(headBase)) return '';
    return t;
  }

  if (self) {
    const bare = new RegExp(`^\\s*${escapeRegExp(normalizeAlias(selfAlias))}(?:\\s*\\([^)\\n]{0,50}\\))?\\s*[^:\\n]{0,24}:`, 'i').exec(t);
    if (bare) return t.slice(bare[0].length).trim();
  }


  for (const a of known) {
    if (!a || a === self) continue;
    const foreign = new RegExp(`^\\s*${escapeRegExp(a)}(?:\\s*\\([^)\\n]{0,50}\\))?\\s*[^:\\n]{0,24}:`, 'i').exec(t);
    if (foreign) return '';
  }
  return t;
}

export function sanitizeLoungeReply(raw: string, selfAlias: string, allAliases: string[]): string {
  const t0 = (raw || '').trim();
  if (!t0 || isPassLike(t0)) return LOUNGE_PASS_TOKEN;
  const unprefixed = stripLeadingSpeakerPrefix(t0, selfAlias, allAliases);
  if (!unprefixed) return LOUNGE_PASS_TOKEN;
  const t = cutForeignSpeech(unprefixed, selfAlias, allAliases);
  if (!t.trim()) return LOUNGE_PASS_TOKEN;
  return t.trim();
}





export function pickStopFor(provider: string, aliases: string[], globalStop: string, selfAlias?: string, recentFirst?: string[]): string[] | undefined {
  const p = (provider || '').toLowerCase();
  if (/^(o\d|gpt-[56])/i.test(provider || '') || p.includes('o1') || p.includes('o3')) return undefined;


  const self = selfAlias ? normalizeAlias(selfAlias).toLowerCase() : '';
  const norm = aliases.map(normalizeAlias).filter(Boolean);
  const orderIdx = (a: string) => {
    if (!recentFirst || !recentFirst.length) return 0;
    const i = recentFirst.map((x) => normalizeAlias(x).toLowerCase()).indexOf(a.toLowerCase());
    return i === -1 ? 999 : i;
  };
  const foreign = norm
    .filter((a) => a.toLowerCase() !== self)
    .sort((a, b) => orderIdx(a) - orderIdx(b));
  const own = norm.filter((a) => a.toLowerCase() === self);
  const out: string[] = [];
  for (const alias of foreign) {
    if (out.length >= 4) break;
    out.push(`\n${alias}:`);
  }
  for (const alias of foreign) {
    if (out.length >= 4) break;
    const bracket = `\n[${alias}]:`;
    if (!out.includes(bracket)) out.push(bracket);
  }
  for (const alias of own) {
    if (out.length >= 4) break;
    out.push(`\n${alias}:`);
    if (out.length >= 4) break;
    const bracket = `\n[${alias}]:`;
    if (!out.includes(bracket)) out.push(bracket);
  }

  const extra = (globalStop || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, Math.max(0, 4 - out.length));
  const merged = [...out, ...extra].slice(0, 4);
  return merged.length ? merged : undefined;
}
