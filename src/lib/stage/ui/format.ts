import { i18n } from '../../i18n/translations.svelte';
export function uiLocale(): string {
  return i18n.currentLanguage === 'ru' ? 'ru-RU' : 'en-US';
}
export function shortDateLabel(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(uiLocale(), { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}
export function timeLabel(value?: string): string {
  const t = i18n.t.stage;
  switch ((value || '').trim().toLowerCase()) {
    case 'morning':
    case 'dawn':
      return t.timeMorning;
    case 'day':
    case 'noon':
      return t.timeDay;
    case 'evening':
    case 'dusk':
    case 'twilight':
      return t.timeDusk;
    case 'night':
    case 'midnight':
      return t.timeNight;
    default:
      return value?.trim() || '—';
  }
}
export function genreLabel(value?: string): string {
  const t = i18n.t.stage;
  const key = (value || '').trim().toLowerCase();
  const map: Record<string, string> = {
    fantasy: t.genreFantasy,
    'classic fantasy': t.genreFantasy,
    dark_fantasy: t.genreDarkFantasy,
    'dark fantasy': t.genreDarkFantasy,
    cyberpunk: t.genreCyberpunk,
    scifi: t.genreSciFi,
    'sci-fi': t.genreSciFi,
    'space opera': t.genreSciFi,
    mystery: t.genreMystery,
    detective: t.genreMystery,
    horror: t.genreHorror,
    survival: t.genreHorror,
    modern: t.genreModern,
    'slice of life': t.genreModern,
    post_apoc: t.genrePostApoc,
    postapoc: t.genrePostApoc,
    'post-apocalypse': t.genrePostApoc,
  };
  if (!key) return t.genreUnset;
  return map[key] || value!.trim();
}
export function rollLabel(label?: string): string {
  const clean = (label || '').trim();
  if (!clean || /^check$/i.test(clean)) return i18n.t.stage.checkLabel;
  return clean;
}
export function categoryLabel(category: string): string {  const t = i18n.t.stage;
  switch ((category || 'misc').trim().toLowerCase()) {
    case 'all':
      return t.catAll;
    case 'weapon':
      return t.catWeapon;
    case 'armor':
      return t.catArmor;
    case 'consumable':
      return t.catConsumable;
    case 'tool':
      return t.catTool;
    case 'key':
      return t.catKey;
    case 'treasure':
      return t.catTreasure;
    case 'quest':
      return t.catQuest;
    case 'misc':
    default:
      return t.catMisc;
  }
}
export const ITEM_CATEGORY_FILTERS = [
  'all', 'weapon', 'armor', 'consumable', 'tool', 'key', 'treasure', 'quest', 'misc',
] as const;
export { isEquippableCategory } from '../engine/equipment';
export function rulesetLabel(ruleset?: string): string {
  const t = i18n.t.stage;
  switch ((ruleset || 'd20').trim().toLowerCase()) {
    case 'pbta':
      return t.rulesetPbta;
    case 'd100':
      return t.rulesetD100;
    case 'narrative':
      return t.rulesetNarrative;
    case 'd20':
    default:
      return t.rulesetD20;
  }
}
