



export type CommandGroup = 'nav' | 'workshop' | 'sowlive' | 'settings';

export type CommandTarget =
  | { type: 'tab'; tab: string }
  | { type: 'workshop'; view: string }
  | { type: 'settings'; tab: string; anchor?: string; subtab?: string }
  | { type: 'sowlive'; tab: 'studio' | 'player' | 'gallery' };

export interface CommandEntry {
  id: string;
  group: CommandGroup;
  title: string;
  subtitle?: string;
  
  icon: string;
  
  keywords: string[];
  target: CommandTarget;
}

export interface CommandHit<T extends CommandEntry = CommandEntry> {
  entry: T;
  score: number;
}

export interface HighlightPart {
  text: string;
  match: boolean;
}


const LAT_TO_CYR: Record<string, string> = {
  q: 'й', w: 'ц', e: 'у', r: 'к', t: 'е', y: 'н', u: 'г', i: 'ш', o: 'щ', p: 'з',
  '[': 'х', ']': 'ъ', a: 'ф', s: 'ы', d: 'в', f: 'а', g: 'п', h: 'р', j: 'о', k: 'л',
  l: 'д', ';': 'ж', "'": 'э', z: 'я', x: 'ч', c: 'с', v: 'м', b: 'и', n: 'т', m: 'ь',
  ',': 'б', '.': 'ю',
};


export function mapLayout(query: string): string {
  let out = '';
  for (const ch of query) {
    out += LAT_TO_CYR[ch] ?? ch;
  }
  return out;
}


export function normalizeSearch(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function subsequenceScore(needle: string, hay: string): number {
  if (!needle) return 0;
  let i = 0;
  let start = -1;
  let last = -1;
  for (let j = 0; j < hay.length && i < needle.length; j++) {
    if (hay[j] === needle[i]) {
      if (start < 0) start = j;
      last = j;
      i++;
    }
  }
  if (i < needle.length) return 0;
  const span = last - start + 1;
  if (span <= 0) return 0;
  
  return Math.round(16 + 16 * (needle.length / span));
}

interface Prepared {
  title: string;
  titleWords: string[];
  subtitle: string;
  keywords: string[];
}

function prepare(entry: CommandEntry): Prepared {
  const title = normalizeSearch(entry.title);
  const subtitle = normalizeSearch(entry.subtitle ?? '');
  const keywords = entry.keywords
    .map((k) => normalizeSearch(k))
    .filter((k) => k.length > 0)
    .concat([normalizeSearch(entry.id)]);
  return {
    title,
    titleWords: title.split(' ').filter(Boolean),
    subtitle,
    keywords,
  };
}

function scoreToken(token: string, p: Prepared): number {
  if (!token) return 0;
  let best = 0;
  if (p.title === token) best = 150;
  else if (p.titleWords.some((w) => w === token)) best = 128;
  else if (p.titleWords.some((w) => w.startsWith(token))) best = 100;
  else if (p.title.includes(token)) best = 70;
  else best = subsequenceScore(token, p.title);

  for (const key of p.keywords) {
    if (key === token) best = Math.max(best, 82);
    else if (key.split(' ').some((w) => w === token)) best = Math.max(best, 74);
    else if (key.startsWith(token)) best = Math.max(best, 58);
    else if (key.includes(token)) best = Math.max(best, 42);
    else best = Math.max(best, Math.round(subsequenceScore(token, key) * 0.55));
  }
  if (p.subtitle.includes(token)) best = Math.max(best, 24);
  return best;
}

function scoreEntry(entry: CommandEntry, tokens: string[], prepared?: Prepared): number {
  const p = prepared ?? prepare(entry);
  let total = 0;
  for (const raw of tokens) {
    const variants = [raw];
    const mapped = mapLayout(raw);
    if (mapped !== raw) variants.push(mapped);
    let best = 0;
    for (const v of variants) best = Math.max(best, scoreToken(v, p));
    if (best === 0) return 0;
    total += best;
  }
  
  const whole = normalizeSearch(tokens.join(''));
  if (whole && p.title.replace(/ /g, '').includes(whole)) total += 22;
  return total;
}

export function searchCommands<T extends CommandEntry>(
  entries: T[],
  query: string,
  limit = 12,
): CommandHit<T>[] {
  const normalized = normalizeSearch(query);
  if (!normalized) {
    return entries.slice(0, limit).map((entry) => ({ entry, score: 0 }));
  }
  const tokens = normalized.split(' ').filter(Boolean);
  const hits: CommandHit<T>[] = [];
  for (const entry of entries) {
    const score = scoreEntry(entry, tokens);
    if (score > 0) hits.push({ entry, score });
  }
  hits.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));
  return hits.slice(0, limit);
}





export function splitHighlight(text: string, query: string): HighlightPart[] {
  const plain = String(text ?? '');
  const tokens = normalizeSearch(query)
    .split(' ')
    .filter((t) => t.length >= 2);
  if (!plain || tokens.length === 0) return [{ text: plain, match: false }];

  const allTokens = new Set<string>();
  for (const token of tokens) {
    allTokens.add(token);
    allTokens.add(mapLayout(token));
  }

  const hay = plain.toLowerCase().replace(/ё/g, 'е');
  const flags = new Array<boolean>(plain.length).fill(false);
  for (const token of allTokens) {
    if (!token) continue;
    let from = 0;
    for (;;) {
      const at = hay.indexOf(token, from);
      if (at < 0) break;
      for (let i = at; i < at + token.length && i < flags.length; i++) flags[i] = true;
      from = at + Math.max(1, token.length);
    }
  }
  if (!flags.some(Boolean)) return [{ text: plain, match: false }];

  const parts: HighlightPart[] = [];
  let start = 0;
  for (let i = 1; i <= flags.length; i++) {
    if (i === flags.length || flags[i] !== flags[start]) {
      parts.push({ text: plain.slice(start, i), match: flags[start] });
      start = i;
    }
  }
  return parts;
}
