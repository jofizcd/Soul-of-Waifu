export type TranslatorEngineName =
  | 'None'
  | 'Google'
  | 'AI Translator (Current Model)';
export interface TranslatorSystemSlice {
  translatorEngine?: string;
  translatorTargetLang?: string;
  autoTranslateNewMessages?: boolean;
}
export function isImplementedEngine(engine: string | undefined | null): boolean {
  const v = (engine || '').trim().toLowerCase();
  return v === 'google' || v === 'ai translator (current model)' || v === 'ai translator' || v === 'ai';
}
export function normalizeTranslatorEngine(raw: unknown): TranslatorEngineName {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === '1' || v === 'google') return 'Google';
  if (v === '2' || v === 'yandex') return 'Google';
  if (v === '3' || v.startsWith('ai translator') || v === 'ai') return 'AI Translator (Current Model)';
  return 'None';
}
export function normalizeTranslatorTargetLang(raw: unknown): string {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === '0' || v === 'russian' || v === 'ru') return 'Russian';
  if (v === '1' || v === 'english' || v === 'en') return 'English';
  return 'Russian';
}
export function serializeTranslatorForDisk(
  sys: TranslatorSystemSlice,
): Record<string, string | boolean> {
  return {
    translator: sys.translatorEngine ?? 'None',
    target_language: sys.translatorTargetLang ?? 'Russian',
    auto_translate: sys.autoTranslateNewMessages ?? false,
  };
}
export function applyTranslatorFromDisk<T extends TranslatorSystemSlice>(
  sys: T,
  ms: Record<string, any>,
): { sys: T; applied: number } {
  if (!ms || typeof ms !== 'object') return { sys, applied: 0 };
  let applied = 0;
  if ('translator' in ms && ms.translator !== undefined && ms.translator !== null) {
    sys.translatorEngine = normalizeTranslatorEngine(ms.translator) as T['translatorEngine'];
    applied++;
  }
  if ('target_language' in ms && ms.target_language !== undefined && ms.target_language !== null) {
    sys.translatorTargetLang = String(normalizeTranslatorTargetLang(ms.target_language)) as T['translatorTargetLang'];
    applied++;
  }
  if ('auto_translate' in ms && ms.auto_translate !== undefined && ms.auto_translate !== null) {
    const v = ms.auto_translate;
    sys.autoTranslateNewMessages = (v === true || v === 1 || v === '1' || v === 'true' || v === 'yes' || v === 'on') as T['autoTranslateNewMessages'];
    applied++;
  }
  return { sys, applied };
}
