export const SLOGAN_MAX_WORDS = 7;
export const SLOGAN_MAX_CHARS = 120;
export function truncateSlogan(raw: unknown, maxWords: number = SLOGAN_MAX_WORDS): string {
  if (typeof raw !== 'string') return '';
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const words = text.split(' ');
  let out = words.length > maxWords ? words.slice(0, maxWords).join(' ') : text;
  if (out.length > SLOGAN_MAX_CHARS) {
    out = out.slice(0, SLOGAN_MAX_CHARS).trimEnd();
  }
  return out;
}
export function characterSlogan(char: { tagline?: string; descriptionSnippet?: string } | null | undefined): string {
  if (!char) return '';
  return truncateSlogan(char.tagline);
}
