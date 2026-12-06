import type { StudioDraft, StudioDraftData } from './types';

export type StudioSectionKey =
  | 'identity'
  | 'voice'
  | 'opening'
  | 'examples'
  | 'output'
  | 'book'
  | 'coverage'
  | 'entries'
  | 'premise'
  | 'rules'
  | 'cast'
  | 'factions'
  | 'locations'
  | 'abilities'
  | 'clocks'
  | 'quests'
  | 'choices'
  | 'resources';

const CHARACTER_SECTIONS: StudioSectionKey[] = ['identity', 'voice', 'opening', 'examples', 'output'];
const LOREBOOK_SECTIONS: StudioSectionKey[] = ['book', 'coverage', 'entries'];
const STAGE_SECTIONS: StudioSectionKey[] = [
  'premise',
  'rules',
  'cast',
  'factions',
  'locations',
  'abilities',
  'clocks',
  'quests',
  'choices',
  'resources',
];

function text(value: string | null | undefined): boolean {
  return Boolean(value && value.trim());
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function assignText<T extends Record<string, any>>(
  target: T,
  key: keyof T,
  value: unknown,
  keepFilled: boolean,
): void {
  if (keepFilled && text(String(target[key] ?? ''))) return;
  (target as any)[key] = String(value ?? '');
}

function assignArray<T extends Record<string, any>>(
  target: T,
  key: keyof T,
  value: unknown,
  keepFilled: boolean,
): void {
  const current = target[key];
  if (keepFilled && Array.isArray(current) && current.length > 0) return;
  (target as any)[key] = clone(Array.isArray(value) ? value : []);
}

export function sectionIdsForDraft(draft: StudioDraft): readonly StudioSectionKey[] {
  if (draft.kind === 'character') return CHARACTER_SECTIONS;
  if (draft.kind === 'lorebook') return LOREBOOK_SECTIONS;
  return STAGE_SECTIONS;
}

export function isStudioSectionEnabledByBrief(draft: StudioDraft, section: StudioSectionKey): boolean {
  if (draft.kind === 'stage') {
    if (section === 'clocks' && !draft.brief.includeClocks) return false;
    if (section === 'quests' && !draft.brief.includeQuests) return false;
  }
  return true;
}

export function isStudioSectionFilled(draft: StudioDraft, section: StudioSectionKey): boolean {
  if (draft.kind === 'character') {
    const data = draft.data;
    if (section === 'identity') return text(data.name) && text(data.description);
    if (section === 'voice') return text(data.personality) && text(data.scenario);
    if (section === 'opening') return text(data.first_message);
    if (section === 'examples') return text(data.example_messages);
    if (section === 'output') return data.tags.length > 0 || data.variables.length > 0;
    return false;
  }

  if (draft.kind === 'lorebook') {
    const data = draft.data;
    if (section === 'book') return text(data.bookName) && text(data.description);
    if (section === 'coverage') return data.categories.length > 0;
    if (section === 'entries') return data.entries.length > 0 && data.entries.some((entry) => text(entry.content));
    return false;
  }

  const data = draft.data;
  if (section === 'premise') return text(data.title) && text(data.description) && text(data.gmNarration);
  if (section === 'rules') return text(data.genre) && text(data.ruleset);
  if (section === 'cast') return data.npcs.length > 0;
  if (section === 'factions') return (data.factions?.length ?? 0) > 0;
  if (section === 'locations') return (data.locations?.length ?? 0) > 0;
  if (section === 'abilities') return (data.abilities?.length ?? 0) > 0;
  if (section === 'clocks') return data.clocks.length > 0;
  if (section === 'quests') return data.quests.length > 0;
  if (section === 'choices') return data.choices.length > 0;
  if (section === 'resources') return (data.customResources?.length ?? 0) > 0;
  return false;
}

export function missingStudioSections(draft: StudioDraft): StudioSectionKey[] {
  return sectionIdsForDraft(draft).filter(
    (section) => isStudioSectionEnabledByBrief(draft, section) && !isStudioSectionFilled(draft, section),
  );
}

export function mergeStudioSections(
  draft: StudioDraft,
  source: StudioDraftData,
  sections: readonly StudioSectionKey[],
  onlyEmpty = false,
): number {
  const wanted = new Set<StudioSectionKey>(sections);
  let merged = 0;
  const keepFilled = onlyEmpty;

  if (draft.kind === 'character') {
    const target = draft.data;
    const next = source as typeof target;

    if (wanted.has('identity')) {
      assignText(target, 'name', next.name, keepFilled);
      assignText(target, 'tagline', next.tagline, keepFilled);
      assignText(target, 'description', next.description, keepFilled);
      merged++;
    }
    if (wanted.has('voice')) {
      assignText(target, 'personality', next.personality, keepFilled);
      assignText(target, 'scenario', next.scenario, keepFilled);
      merged++;
    }
    if (wanted.has('opening')) {
      assignText(target, 'first_message', next.first_message, keepFilled);
      assignArray(target, 'alternate_greetings', next.alternate_greetings, keepFilled);
      merged++;
    }
    if (wanted.has('examples')) {
      assignText(target, 'example_messages', next.example_messages, keepFilled);
      merged++;
    }
    if (wanted.has('output')) {
      assignArray(target, 'tags', next.tags, keepFilled);
      if (draft.brief.generateVariables) {
        assignArray(target, 'variables', next.variables, keepFilled);
      }
      if (draft.brief.generateAvatarPrompt) {
        assignText(target, 'avatar_prompt', next.avatar_prompt, keepFilled);
      }
      assignText(target, 'creator_notes', next.creator_notes, keepFilled);
      assignText(target, 'system_prompt', next.system_prompt, keepFilled);
      merged++;
    }
  } else if (draft.kind === 'lorebook') {
    const target = draft.data;
    const next = source as typeof target;

    if (wanted.has('book')) {
      assignText(target, 'bookName', next.bookName, keepFilled);
      assignText(target, 'description', next.description, keepFilled);
      merged++;
    }
    if (wanted.has('coverage')) {
      assignArray(target, 'categories', next.categories, keepFilled);
      merged++;
    }
    if (wanted.has('entries')) {
      assignArray(target, 'entries', next.entries, keepFilled);
      merged++;
    }
  } else {
    const target = draft.data;
    const next = source as typeof target;

    if (wanted.has('premise')) {
      assignText(target, 'title', next.title, keepFilled);
      assignText(target, 'description', next.description, keepFilled);
      assignText(target, 'worldContext', next.worldContext, keepFilled);
      assignText(target, 'startingLocation', next.startingLocation, keepFilled);
      assignText(target, 'gmNarration', next.gmNarration, keepFilled);
      merged++;
    }
    if (wanted.has('rules')) {
      assignText(target, 'genre', next.genre, keepFilled);
      assignText(target, 'ruleset', next.ruleset, keepFilled);
      assignText(target, 'difficulty', next.difficulty, keepFilled);
      if (!keepFilled || target.soloMode === undefined) target.soloMode = Boolean(next.soloMode);
      merged++;
    }
    if (wanted.has('cast')) {
      assignArray(target, 'npcs', next.npcs, keepFilled);
      merged++;
    }
    if (wanted.has('factions')) {
      assignArray(target, 'factions', next.factions, keepFilled);
      merged++;
    }
    if (wanted.has('locations')) {
      assignArray(target, 'locations', next.locations, keepFilled);
      merged++;
    }
    if (wanted.has('abilities')) {
      assignArray(target, 'abilities', next.abilities, keepFilled);
      merged++;
    }
    if (wanted.has('clocks') && draft.brief.includeClocks) {
      assignArray(target, 'clocks', next.clocks, keepFilled);
      merged++;
    }
    if (wanted.has('quests') && draft.brief.includeQuests) {
      assignArray(target, 'quests', next.quests, keepFilled);
      merged++;
    }
    if (wanted.has('choices')) {
      assignArray(target, 'choices', next.choices, keepFilled);
      merged++;
    }
    if (wanted.has('resources')) {
      assignArray(target, 'customResources', next.customResources, keepFilled);
      merged++;
    }
  }

  if (merged > 0) {
    draft.updatedAt = new Date().toISOString();
  }
  return merged;
}
