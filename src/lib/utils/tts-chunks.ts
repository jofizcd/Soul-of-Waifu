export const TTS_CHUNK_LIMIT_DEFAULT = 450;
export const TTS_MAX_CHUNKS_DEFAULT = 20;
export const MAX_TTS_CHARS = 9000;

const BOUNDARY_RE = /[.!?…\n;:]/;
const TRAIL_RE = /["'»”)\]—– ]/;

function hardSplit(s: string, limit: number): string[] {
  const chars = [...s];
  if (chars.length <= limit) return [s];
  const out: string[] = [];
  for (let i = 0; i < chars.length; i += limit) out.push(chars.slice(i, i + limit).join(''));
  return out;
}

export function splitTtsChunks(text: string, limit = TTS_CHUNK_LIMIT_DEFAULT): string[] {
  const lim = Math.max(50, Math.floor(limit) || TTS_CHUNK_LIMIT_DEFAULT);
  const chunks: string[] = [];
  let current = '';
  const pushSentence = (s: string) => {
    const t = s.trim();
    if (!t) return;
    if (current && [...current].length + 1 + [...t].length > lim) {
      chunks.push(current.trim());
      current = '';
    }
    current = current ? current + ' ' + t : t;
  };
  const chars = [...(text || '')];
  let sentence = '';
  let i = 0;
  while (i < chars.length) {
    const c = chars[i++];
    sentence += c;
    if (BOUNDARY_RE.test(c)) {
      while (i < chars.length && TRAIL_RE.test(chars[i])) sentence += chars[i++];
      pushSentence(sentence);
      sentence = '';
    }
  }
  if (sentence.trim()) pushSentence(sentence);
  const out: string[] = [];
  for (const ch of chunks) out.push(...hardSplit(ch, lim));
  if (current.trim()) out.push(...hardSplit(current.trim(), lim));
  return out.filter((s) => s.length > 0);
}

export function countTtsChunks(text: string, limit = TTS_CHUNK_LIMIT_DEFAULT): number {
  return splitTtsChunks(text, limit).length;
}

export function splitCompleteSentences(text: string): { complete: string; tail: string } {
  const chars = [...(text || '')];
  let cut = 0;
  let i = 0;
  while (i < chars.length) {
    const c = chars[i++];
    if (BOUNDARY_RE.test(c)) {
      while (i < chars.length && TRAIL_RE.test(chars[i])) i++;
      cut = i;
    }
  }
  return { complete: chars.slice(0, cut).join(''), tail: chars.slice(cut).join('') };
}
