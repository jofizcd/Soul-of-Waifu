import type { StudioKind, StudioPhase } from './types';

export interface StudioSectionDef {
  id: string;
  phase: StudioPhase;
  titleKey: string;
  required?: boolean;
}

export interface StudioBlueprint {
  kind: StudioKind;
  labelKey: string;
  descriptionKey: string;
  sections: StudioSectionDef[];
}

const CHARACTER_SECTIONS: StudioSectionDef[] = [
  { id: 'brief-concept', phase: 'brief', titleKey: 'sections.character.briefConcept', required: true },
  { id: 'brief-facets', phase: 'brief', titleKey: 'sections.character.briefFacets', required: true },
  { id: 'brief-details', phase: 'brief', titleKey: 'sections.character.briefDetails' },
  { id: 'brief-context', phase: 'brief', titleKey: 'sections.character.briefContext' },
  { id: 'identity', phase: 'draft', titleKey: 'sections.character.identity', required: true },
  { id: 'voice', phase: 'draft', titleKey: 'sections.character.voice' },
  { id: 'bonds', phase: 'draft', titleKey: 'sections.character.bonds' },
  { id: 'opening', phase: 'draft', titleKey: 'sections.character.opening', required: true },
  { id: 'examples', phase: 'draft', titleKey: 'sections.character.examples' },
  { id: 'output', phase: 'draft', titleKey: 'sections.character.output' },
];

const LOREBOOK_SECTIONS: StudioSectionDef[] = [
  { id: 'brief-concept', phase: 'brief', titleKey: 'sections.lorebook.briefConcept', required: true },
  { id: 'brief-scope', phase: 'brief', titleKey: 'sections.lorebook.briefScope', required: true },
  { id: 'brief-context', phase: 'brief', titleKey: 'sections.lorebook.briefContext' },
  { id: 'book', phase: 'draft', titleKey: 'sections.lorebook.book', required: true },
  { id: 'canon', phase: 'draft', titleKey: 'sections.lorebook.canon' },
  { id: 'coverage', phase: 'draft', titleKey: 'sections.lorebook.coverage' },
  { id: 'factions', phase: 'draft', titleKey: 'sections.lorebook.factions' },
  { id: 'locations', phase: 'draft', titleKey: 'sections.lorebook.locations' },
  { id: 'history', phase: 'draft', titleKey: 'sections.lorebook.history' },
  { id: 'entries', phase: 'draft', titleKey: 'sections.lorebook.entries', required: true },
  { id: 'output', phase: 'draft', titleKey: 'sections.lorebook.output' },
];

const STAGE_SECTIONS: StudioSectionDef[] = [
  { id: 'brief-premise', phase: 'brief', titleKey: 'sections.stage.briefPremise', required: true },
  { id: 'brief-facets', phase: 'brief', titleKey: 'sections.stage.briefFacets', required: true },
  { id: 'brief-rules', phase: 'brief', titleKey: 'sections.stage.briefRules' },
  { id: 'brief-context', phase: 'brief', titleKey: 'sections.stage.briefContext' },
  { id: 'premise', phase: 'draft', titleKey: 'sections.stage.premise', required: true },
  { id: 'rules', phase: 'draft', titleKey: 'sections.stage.rules' },
  { id: 'cast', phase: 'draft', titleKey: 'sections.stage.cast' },
  { id: 'factions', phase: 'draft', titleKey: 'sections.stage.factions' },
  { id: 'locations', phase: 'draft', titleKey: 'sections.stage.locations' },
  { id: 'abilities', phase: 'draft', titleKey: 'sections.stage.abilities' },
  { id: 'clocks', phase: 'draft', titleKey: 'sections.stage.clocks' },
  { id: 'quests', phase: 'draft', titleKey: 'sections.stage.quests' },
  { id: 'choices', phase: 'draft', titleKey: 'sections.stage.choices' },
  { id: 'resources', phase: 'draft', titleKey: 'sections.stage.resources' },
  { id: 'output', phase: 'draft', titleKey: 'sections.stage.output' },
];

export const STUDIO_BLUEPRINTS: Record<StudioKind, StudioBlueprint> = {
  character: {
    kind: 'character',
    labelKey: 'desk.character.title',
    descriptionKey: 'desk.character.description',
    sections: CHARACTER_SECTIONS,
  },
  lorebook: {
    kind: 'lorebook',
    labelKey: 'desk.lorebook.title',
    descriptionKey: 'desk.lorebook.description',
    sections: LOREBOOK_SECTIONS,
  },
  stage: {
    kind: 'stage',
    labelKey: 'desk.stage.title',
    descriptionKey: 'desk.stage.description',
    sections: STAGE_SECTIONS,
  },
};

export function getStudioBlueprint(kind: StudioKind): StudioBlueprint {
  return STUDIO_BLUEPRINTS[kind];
}

export function studioSections(kind: StudioKind, phase: StudioPhase): StudioSectionDef[] {
  return STUDIO_BLUEPRINTS[kind].sections.filter((section) => section.phase === phase);
}

export function studioSection(kind: StudioKind, id: string): StudioSectionDef | null {
  return STUDIO_BLUEPRINTS[kind].sections.find((section) => section.id === id) ?? null;
}

export function isStudioKind(value: unknown): value is StudioKind {
  return value === 'character' || value === 'lorebook' || value === 'stage';
}
