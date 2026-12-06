export interface SubtitleSegment {
  text: string;
  bold?: boolean;
  em?: boolean;
  code?: boolean;
}
const INLINE_RE = /(`([^`\n]+?)`)|(\*\*([^*]+?)\*\*)|(\*([^*\n]+?)\*)/g;






export function splitSubtitleSegments(input: string): SubtitleSegment[] {
  const line = String(input ?? '');
  const segments: SubtitleSegment[] = [];
  let last = 0;
  INLINE_RE.lastIndex = 0;
  for (;;) {
    const m = INLINE_RE.exec(line);
    if (!m) break;
    if (m.index > last) {
      segments.push({ text: line.slice(last, m.index) });
    }
    if (m[2] !== undefined) {
      segments.push({ text: m[2], code: true });
    } else if (m[4] !== undefined) {
      segments.push({ text: m[4], bold: true });
    } else if (m[6] !== undefined) {
      segments.push({ text: m[6], em: true });
    }
    last = m.index + m[0].length;
  }
  if (last < line.length) {
    segments.push({ text: line.slice(last) });
  }
  return segments.filter((s) => s.text.length > 0);
}







export function prettifySubtitleQuotes(line: string, locale: string): string {
  const text = String(line ?? '');
  if (locale !== 'ru') return text;
  if (text.includes('{') || text.includes('}')) return text;
  return text.replace(/"([^"\n]+)"/g, '«$1»');
}
export function segmentsToPlain(segments: SubtitleSegment[]): string {
  return segments.map((s) => s.text).join('');
}
