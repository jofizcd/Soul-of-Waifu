import type { StudioDraft, StudioKind } from './types';

export type StudioStarterId = 'slow_burn' | 'grimdark' | 'intrigue';

export interface StudioStarter {
  id: StudioStarterId;
  kind: StudioKind;
  titleKey: string;
  descriptionKey: string;
}

export const STUDIO_STARTERS: StudioStarter[] = [
  { id: 'slow_burn', kind: 'character', titleKey: 'blueprint.slowBurnTitle', descriptionKey: 'blueprint.slowBurnDescription' },
  { id: 'grimdark', kind: 'lorebook', titleKey: 'blueprint.grimdarkTitle', descriptionKey: 'blueprint.grimdarkDescription' },
  { id: 'intrigue', kind: 'stage', titleKey: 'blueprint.intrigueTitle', descriptionKey: 'blueprint.intrigueDescription' },
];

export function applyStudioStarter(draft: StudioDraft, id: StudioStarterId, title = ''): void {
  if (title.trim()) draft.title = title.trim();
  if (id === 'slow_burn' && draft.kind === 'character') {
    draft.brief.concept = 'A guarded companion who trades small truths for trust and takes a long time to feel safe.';
    draft.brief.genres = ['Urban Fantasy', 'Slow Burn'];
    draft.brief.roles = ['Companion'];
    draft.brief.tone = 'Warm, Tender & Romantic';
    draft.brief.detail = 'standard';
    draft.brief.greetingsCount = 2;
    draft.brief.world = 'A rain-soaked city where old magic is licensed, taxed, and rarely forgiven.';
    draft.brief.motive = 'Find someone worth telling the truth to.';
    return;
  }
  if (id === 'grimdark' && draft.kind === 'lorebook') {
    draft.brief.concept = 'A city under the thumb of a faction that protects its people and charges them for every breath.';
    draft.brief.genres = ['Dark Fantasy', 'Political'];
    draft.brief.tone = 'Dark, Gritty & Tense';
    draft.brief.entriesCount = 8;
    draft.brief.categories = ['Factions', 'Locations', 'History', 'Magic & Technology'];
    return;
  }
  if (id === 'intrigue' && draft.kind === 'stage') {
    draft.brief.concept = 'A single night of negotiations where every faction wants the same throne and nobody can afford to blink first.';
    draft.brief.genres = ['Dark Fantasy', 'Mystery'];
    draft.brief.tone = 'Mysterious & Cryptic';
    draft.brief.difficulty = 'hard';
    draft.brief.soloMode = false;
    draft.brief.includeClocks = true;
    draft.brief.includeQuests = true;
  }
}
