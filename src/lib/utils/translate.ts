export type TranslateEngineKey = 'google' | 'ai';
export interface CachedTranslation {
  text: string;
  lang: string;
  engine: string;
}
export function resolveTranslateEngine(engine: string | undefined | null): TranslateEngineKey | null {
  const v = (engine || '').trim().toLowerCase();
  if (v === 'google') return 'google';
  if (v === 'ai translator (current model)' || v === 'ai translator' || v === 'ai') return 'ai';
  return null;
}
export function normalizeTranslateTarget(lang: string | undefined | null): 'Russian' | 'English' {
  const v = (lang || '').trim().toLowerCase();
  return v === 'english' || v === 'en' ? 'English' : 'Russian';
}
export function stripHtmlForTranslation(html: string): string {
  if (!html) return '';
  let text = html.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, '\n');
  text = text.replace(/<[^>]*>/g, '');
  text = text
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ');
  text = text
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text;
}
export function aiTranslateSystemPrompt(targetLang: string): string {
  const target = normalizeTranslateTarget(targetLang);
  return (
    `You are a professional literary translator. Translate the user's text into ${target}.\n` +
    `STRICT RULES:\n` +
    `1. Output ONLY the translation, nothing else.\n` +
    `2. Preserve all Markdown markers exactly as they are (*, **, ***, ~~, code blocks, > quotes).\n` +
    `3. Keep tokens like {{user}} and {{char}} verbatim, never translate or alter them.\n` +
    `4. Use straight double quotes (") for direct speech.\n` +
    `5. Preserve the original tone, style and emotional intensity.\n` +
    `6. Preserve line breaks and paragraph structure.\n` +
    `7. Do not add explanations, comments or any extra text.\n` +
    `8. Do not omit or summarize any part of the text.\n` +
    `9. If the text is already in ${target}, return it unchanged (idempotency).\n` +
    `10. Never wrap the result in quotes unless the original text was quoted.`
  );
}


export function cleanAiTranslation(text: string): string {
  let out = (text || '').trim();
  const wrappers: Array<[string, string]> = [
    ['«', '»'],
    ['“', '”'],
    ["''", "''"],
  ];
  for (const [open, close] of wrappers) {
    if (out.length >= 2 && out.startsWith(open) && out.endsWith(close)) {
      out = out.slice(open.length, out.length - close.length).trim();
      break;
    }
  }
  out = out.replace(/[""]/g, '"');
  out = out.replace(/^(translation|перевод|translated text|result)\s*[:\-–—]\s*/i, '').trim();
  return out;
}
