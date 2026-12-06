export interface StageDiagTemplates {
  unknownVerb: string;
  badArgs: string;
  disabled: string;
  ambiguous: string;
  clamped: string;
  truncated: string;
  variantsTrimmed: string;
  checkIgnored: string;
  statUnknown: string;
  notFound: string;
  npcCap: string;
  entityClock: string;
  entityQuest: string;
  entityItem: string;
  entityActor: string;
  entityThreat: string;
  toastPrefix: string;
  defaultStat: string;
  rollFailed: string;
}
export interface StageDiagTranslations {
  t: StageDiagTemplates;
}
import { i18n } from './translations.svelte';
export const enStageDiag: StageDiagTranslations = {
  t: {
    unknownVerb: 'Unknown command: {verb}',
    badArgs: 'Bad arguments — expected {expected}, got: {got}',
    disabled: 'Command {verb} is disabled in this scene',
    ambiguous: 'Ambiguous name: {detail}',
    clamped: 'Clamped: {detail}',
    truncated: 'Block [STATE] is not closed — parsed to the end',
    variantsTrimmed: '{n} variants offered, showing 4',
    checkIgnored: 'Checks are disabled in this scene',
    statUnknown: 'Unknown stat "{stat}" — bonus 0',
    notFound: 'Unknown {entity} "{name}"',
    npcCap: 'NPC cap ({cap}) reached: "{name}"',
    entityClock: 'clock',
    entityQuest: 'quest',
    entityItem: 'item',
    entityActor: 'actor',
    entityThreat: 'threat',
    toastPrefix: 'GM: command not applied — {message}',
    defaultStat: 'Skill',
    rollFailed: 'Failed to roll the check',
  },
};
export const ruStageDiag: StageDiagTranslations = {
  t: {
    unknownVerb: 'Неизвестная команда: {verb}',
    badArgs: 'Неверные аргументы — ожидалось {expected}, получено: {got}',
    disabled: 'Команда {verb} отключена в этой сцене',
    ambiguous: 'Неоднозначное имя: {detail}',
    clamped: 'Ограничено: {detail}',
    truncated: 'Блок [STATE] не закрыт — разбор до конца',
    variantsTrimmed: 'Предложено вариантов: {n}, показано 4',
    checkIgnored: 'Проверки отключены в этой сцене',
    statUnknown: 'Неизвестный навык "{stat}" — бонус 0',
    notFound: 'Не найдено: {entity} "{name}"',
    npcCap: 'Лимит NPC ({cap}) достигнут: "{name}"',
    entityClock: 'час',
    entityQuest: 'квест',
    entityItem: 'предмет',
    entityActor: 'актёр',
    entityThreat: 'угроза',
    toastPrefix: 'Мастер: команда не применена — {message}',
    defaultStat: 'Навык',
    rollFailed: 'Не удалось бросить проверку',
  },
};

export function stageDiagTable(): StageDiagTemplates {
  return i18n.currentLanguage === 'ru' ? ruStageDiag.t : enStageDiag.t;
}
export function fillDiagTemplate(tpl: string | undefined | null, params: Record<string, string | number>): string {
  if (!tpl || typeof tpl !== 'string') return '';
  let out = tpl;
  for (const [k, v] of Object.entries(params)) {
    out = out.split(`{${k}}`).join(String(v));
  }
  return out;
}
