import type {
  AiStudioCharacterDraft,
  AiStudioLorebookDraft,
  AiStudioStageDraft,
  CardDetailLevel,
} from '../utils/ai-studio';

export type StudioKind = 'character' | 'lorebook' | 'stage';
export type StudioPhase = 'brief' | 'draft';
export type StudioMarginTab = 'context' | 'assist' | 'settings';
export type StudioDifficulty = 'easy' | 'standard' | 'hard' | 'deadly';

export interface StudioCharacterBrief {
  concept: string;
  genres: string[];
  roles: string[];
  tone: string;
  detail: CardDetailLevel;
  greetingsCount: number;
  world: string;
  motive: string;
  traits: string[];
  speechStyle: string[];
  abilities: string[];
  ageSpecies: string;
  appearance: string;
  backstory: string;
  relationship: string;
  meeting: string;
  generateVariables: boolean;
  generateAvatarPrompt: boolean;
}

export interface StudioLorebookBrief {
  concept: string;
  genres: string[];
  tone: string;
  entriesCount: number;
  categories: string[];
}

export interface StudioStageBrief {
  concept: string;
  genres: string[];
  tone: string;
  difficulty: StudioDifficulty;
  soloMode: boolean;
  includeClocks: boolean;
  includeQuests: boolean;
}

export type StudioBrief = StudioCharacterBrief | StudioLorebookBrief | StudioStageBrief;
export type StudioDraftData = AiStudioCharacterDraft | AiStudioLorebookDraft | AiStudioStageDraft;

export interface StudioDraftContext {
  lorebookKey: string;
  characterKey: string;
}

export interface StudioDraftSettings {
  provider: string;
  temperature: number;
  maxTokens: number;
}

interface StudioDraftCommon {
  id: string;
  schemaVersion: 1;
  title: string;
  createdAt: string;
  updatedAt: string;
  context: StudioDraftContext;
  settings: StudioDraftSettings;
  savedName?: string;
  savedId?: string;
}

export interface CharacterStudioDraft extends StudioDraftCommon {
  kind: 'character';
  brief: StudioCharacterBrief;
  data: AiStudioCharacterDraft;
}

export interface LorebookStudioDraft extends StudioDraftCommon {
  kind: 'lorebook';
  brief: StudioLorebookBrief;
  data: AiStudioLorebookDraft;
}

export interface StageStudioDraft extends StudioDraftCommon {
  kind: 'stage';
  brief: StudioStageBrief;
  data: AiStudioStageDraft;
}

export type StudioDraft = CharacterStudioDraft | LorebookStudioDraft | StageStudioDraft;

interface StudioSnapshotCommon {
  title: string;
  updatedAt: string;
  context: StudioDraftContext;
  settings: StudioDraftSettings;
}

export interface CharacterStudioSnapshot extends StudioSnapshotCommon {
  kind: 'character';
  brief: StudioCharacterBrief;
  data: AiStudioCharacterDraft;
}

export interface LorebookStudioSnapshot extends StudioSnapshotCommon {
  kind: 'lorebook';
  brief: StudioLorebookBrief;
  data: AiStudioLorebookDraft;
}

export interface StageStudioSnapshot extends StudioSnapshotCommon {
  kind: 'stage';
  brief: StudioStageBrief;
  data: AiStudioStageDraft;
}

export type StudioDraftSnapshot = CharacterStudioSnapshot | LorebookStudioSnapshot | StageStudioSnapshot;

export interface StudioVersion {
  id: string;
  draftId: string;
  kind: StudioKind;
  createdAt: string;
  label: string;
  snapshot: StudioDraftSnapshot;
}

export interface StudioDraftSummary {
  id: string;
  kind: StudioKind;
  title: string;
  updatedAt: string;
  progress: number;
}

export interface StudioLayout {
  contentsWidth: number;
  marginWidth: number;
  contentsCollapsed: boolean;
  marginCollapsed: boolean;
  phase: StudioPhase;
  marginTab: StudioMarginTab;
}

export interface StudioIssue {
  code: string;
  severity: 'info' | 'warning' | 'error';
  sectionId: string;
  field?: string;
  meta?: Record<string, string | number>;
}

export interface StudioCompleteness {
  percent: number;
  filled: number;
  total: number;
}

export const DEFAULT_TONE = 'Atmospheric & Immersive';
export const DEFAULT_LORE_CATEGORIES = ['Factions', 'Locations', 'Magic & Technology', 'History'];
export const DEFAULT_STUDIO_TITLE = '';

export const DEFAULT_STUDIO_LAYOUT: StudioLayout = {
  contentsWidth: 224,
  marginWidth: 288,
  contentsCollapsed: false,
  marginCollapsed: false,
  phase: 'brief',
  marginTab: 'context',
};

export function newStudioId(prefix = 'draft'): string {
  const random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${random}`;
}

export function createCharacterBrief(): StudioCharacterBrief {
  return {
    concept: '',
    genres: [],
    roles: [],
    tone: DEFAULT_TONE,
    detail: 'standard',
    greetingsCount: 1,
    world: '',
    motive: '',
    traits: [],
    speechStyle: [],
    abilities: [],
    ageSpecies: '',
    appearance: '',
    backstory: '',
    relationship: '',
    meeting: '',
    generateVariables: true,
    generateAvatarPrompt: true,
  };
}

export function createLorebookBrief(): StudioLorebookBrief {
  return {
    concept: '',
    genres: [],
    tone: DEFAULT_TONE,
    entriesCount: 6,
    categories: [...DEFAULT_LORE_CATEGORIES],
  };
}

export function createStageBrief(): StudioStageBrief {
  return {
    concept: '',
    genres: [],
    tone: DEFAULT_TONE,
    difficulty: 'standard',
    soloMode: false,
    includeClocks: true,
    includeQuests: true,
  };
}

export function emptyCharacterData(): AiStudioCharacterDraft {
  return {
    name: '',
    tagline: '',
    description: '',
    personality: '',
    scenario: '',
    first_message: '',
    alternate_greetings: [],
    example_messages: '',
    creator_notes: '',
    tags: [],
    system_prompt: 'Standard RP',
    avatar_prompt: '',
    variables: [],
  };
}

export function emptyLorebookData(): AiStudioLorebookDraft {
  return {
    bookName: '',
    description: '',
    categories: [],
    entries: [],
  };
}

export function emptyStageData(): AiStudioStageDraft {
  return {
    title: '',
    description: '',
    startingLocation: '',
    backdropPrompt: '',
    gmNarration: '',
    soloMode: false,
    genre: 'fantasy',
    ruleset: 'd20',
    difficulty: 'standard',
    worldContext: '',
    choices: [],
    clocks: [],
    quests: [],
    npcs: [],
    factions: [],
    abilities: [],
    locations: [],
    customResources: [],
  };
}

function baseDraft(kind: StudioKind, provider = ''): Pick<StudioDraftCommon, 'id' | 'schemaVersion' | 'title' | 'createdAt' | 'updatedAt' | 'context' | 'settings'> {
  const now = new Date().toISOString();
  return {
    id: newStudioId(kind),
    schemaVersion: 1,
    title: DEFAULT_STUDIO_TITLE,
    createdAt: now,
    updatedAt: now,
    context: { lorebookKey: '', characterKey: '' },
    settings: { provider, temperature: 0.8, maxTokens: 0 },
  };
}

export function createStudioDraft(kind: 'character', provider?: string): CharacterStudioDraft;
export function createStudioDraft(kind: 'lorebook', provider?: string): LorebookStudioDraft;
export function createStudioDraft(kind: 'stage', provider?: string): StageStudioDraft;
export function createStudioDraft(kind: StudioKind, provider?: string): StudioDraft;
export function createStudioDraft(kind: StudioKind, provider = ''): StudioDraft {
  const base = baseDraft(kind, provider);
  if (kind === 'character') {
    return { ...base, kind, brief: createCharacterBrief(), data: emptyCharacterData() };
  }
  if (kind === 'lorebook') {
    return { ...base, kind, brief: createLorebookBrief(), data: emptyLorebookData() };
  }
  return { ...base, kind, brief: createStageBrief(), data: emptyStageData() };
}

export function snapshotDraft(draft: StudioDraft): StudioDraftSnapshot {
  const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  return {
    kind: draft.kind,
    title: draft.title,
    updatedAt: draft.updatedAt,
    brief: plain(draft.brief),
    data: plain(draft.data),
    context: { ...draft.context },
    settings: { ...draft.settings },
  } as StudioDraftSnapshot;
}

export function restoreSnapshot(draft: StudioDraft, snapshot: StudioDraftSnapshot): StudioDraft {
  const updatedAt = new Date().toISOString();
  const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  if (draft.kind === 'character' && snapshot.kind === 'character') {
    return {
      ...draft,
      title: snapshot.title,
      updatedAt,
      brief: plain(snapshot.brief),
      data: plain(snapshot.data),
      context: { ...snapshot.context },
      settings: { ...snapshot.settings },
    };
  }
  if (draft.kind === 'lorebook' && snapshot.kind === 'lorebook') {
    return {
      ...draft,
      title: snapshot.title,
      updatedAt,
      brief: plain(snapshot.brief),
      data: plain(snapshot.data),
      context: { ...snapshot.context },
      settings: { ...snapshot.settings },
    };
  }
  if (draft.kind === 'stage' && snapshot.kind === 'stage') {
    return {
      ...draft,
      title: snapshot.title,
      updatedAt,
      brief: plain(snapshot.brief),
      data: plain(snapshot.data),
      context: { ...snapshot.context },
      settings: { ...snapshot.settings },
    };
  }
  return draft;
}
