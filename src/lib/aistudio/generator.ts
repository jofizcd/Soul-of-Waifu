import {
  resolveActiveProvider,
  resolveAgentMaxTokens,
  sendViaActiveProvider,
  type ChatCompletionMessage,
  type ProviderSettingsSnapshot,
} from '../api/chat-client';
import {
  buildCharacterStudioPrompt,
  buildLorebookStudioPrompt,
  buildStageStudioPrompt,
  parseCharacterResponse,
  parseLorebookResponse,
  parseStageResponse,
  sanitizeAndParseJson,
  type CharacterGenParams,
  type LorebookGenParams,
  type StageGenParams,
} from '../utils/ai-studio';
import { buildStudioSectionPrompt } from './section-prompts';
import type { StudioSectionKey } from './sections';
import type { StudioDraft, StudioDraftData, StudioKind } from './types';

export interface StudioGenerationContext {
  linkedLorebookName?: string;
  linkedLorebookText?: string;
  linkedCharacterName?: string;
  linkedCharacterContext?: string;
}

export interface StudioGenerationOptions {
  fieldsToGenerate?: Record<string, boolean>;
  existingData?: StudioDraftData;
  focusSections?: readonly string[];
}

export interface StudioGenerationCallbacks {
  onUsage?: (usage: { output: number; speed: number; server: boolean }) => void;
  onText?: (full: string) => void;
  onThought?: (full: string) => void;
}

export interface StudioGenerationResult {
  ok: boolean;
  data?: StudioDraftData;
  raw: string;
  error?: string;
  aborted?: boolean;
}

export function toCharacterGenParams(
  draft: Extract<StudioDraft, { kind: 'character' }>,
  context: StudioGenerationContext = {},
  options: StudioGenerationOptions = {},
): CharacterGenParams {
  return {
    concept: draft.brief.concept,
    genres: [...draft.brief.genres],
    roles: [...draft.brief.roles],
    world: draft.brief.world,
    tone: draft.brief.tone,
    motive: draft.brief.motive || undefined,
    traits: draft.brief.traits.length > 0 ? [...draft.brief.traits] : undefined,
    speechStyle: draft.brief.speechStyle.length > 0 ? [...draft.brief.speechStyle] : undefined,
    ageSpecies: draft.brief.ageSpecies || undefined,
    appearance: draft.brief.appearance || undefined,
    abilities: draft.brief.abilities.length > 0 ? [...draft.brief.abilities] : undefined,
    backstory: draft.brief.backstory || undefined,
    relationshipWithUser: draft.brief.relationship || undefined,
    meetingScenario: draft.brief.meeting || undefined,
    detail: draft.brief.detail,
    greetingsCount: draft.brief.greetingsCount,
    temperature: draft.settings.temperature,
    generateVariables: draft.brief.generateVariables,
    generateAvatarPrompt: draft.brief.generateAvatarPrompt,
    linkedLorebookName: context.linkedLorebookName || undefined,
    linkedLorebookText: context.linkedLorebookText || undefined,
    fieldsToGenerate: options.fieldsToGenerate,
  };
}

export function toLorebookGenParams(
  draft: Extract<StudioDraft, { kind: 'lorebook' }>,
  context: StudioGenerationContext = {},
): LorebookGenParams {
  return {
    worldConcept: draft.brief.concept,
    genres: [...draft.brief.genres],
    tone: draft.brief.tone,
    entryCount: draft.brief.entriesCount,
    categories: [...draft.brief.categories],
    temperature: draft.settings.temperature,
    linkedCharacterName: context.linkedCharacterName || undefined,
    linkedCharacterContext: context.linkedCharacterContext || undefined,
  };
}

export function toStageGenParams(
  draft: Extract<StudioDraft, { kind: 'stage' }>,
  context: StudioGenerationContext = {},
): StageGenParams {
  return {
    adventureConcept: draft.brief.concept,
    genres: [...draft.brief.genres],
    tone: draft.brief.tone,
    difficulty: draft.brief.difficulty,
    soloMode: draft.brief.soloMode,
    temperature: draft.settings.temperature,
    includeClocks: draft.brief.includeClocks,
    includeQuests: draft.brief.includeQuests,
    linkedCharacterName: context.linkedCharacterName || undefined,
    linkedCharacterContext: context.linkedCharacterContext || undefined,
    linkedLorebookName: context.linkedLorebookName || undefined,
    linkedLorebookContext: context.linkedLorebookText || undefined,
  };
}

export function buildStudioPrompt(
  draft: StudioDraft,
  lang: 'ru' | 'en',
  context: StudioGenerationContext = {},
  options: StudioGenerationOptions = {},
): string {
  let prompt: string;
  if (draft.kind === 'character') {
    prompt = buildCharacterStudioPrompt(toCharacterGenParams(draft, context, options), lang);
  } else if (draft.kind === 'lorebook') {
    prompt = buildLorebookStudioPrompt(toLorebookGenParams(draft, context), lang);
  } else {
    prompt = buildStageStudioPrompt(toStageGenParams(draft, context), lang);
  }

  if (options.existingData) {
    const canonical = JSON.stringify(options.existingData).slice(0, 8000);
    prompt += `\n\n=== CURRENT DRAFT (CANON) ===\n${canonical}\nUse this draft as established canon. Preserve names, facts, relationships, tone, and continuity. Do not contradict it.`;
  }

  if (options.focusSections?.length) {
    prompt += `\n\n=== FOCUS ===\nRegenerate and improve these sections while keeping the rest consistent: ${options.focusSections.join(', ')}. Return the complete JSON schema so the result can be merged safely.`;
  }

  return prompt;
}

export function parseStudioResponse(kind: StudioKind, raw: string): StudioDraftData | null {
  if (kind === 'character') return parseCharacterResponse(raw);
  if (kind === 'lorebook') return parseLorebookResponse(raw);
  return parseStageResponse(raw);
}

export function applyStudioBriefConstraints(
  draft: StudioDraft,
  data: StudioDraftData,
): StudioDraftData {
  if (draft.kind === 'character') {
    const next = data as unknown as { variables: unknown[]; avatar_prompt: string };
    if (!draft.brief.generateVariables) next.variables = [];
    if (!draft.brief.generateAvatarPrompt) next.avatar_prompt = '';
  } else if (draft.kind === 'stage') {
    const next = data as unknown as {
      clocks: unknown[];
      quests: unknown[];
      soloMode: boolean;
      difficulty?: string;
    };
    if (!draft.brief.includeClocks) next.clocks = [];
    if (!draft.brief.includeQuests) next.quests = [];
    next.soloMode = draft.brief.soloMode;
    next.difficulty = draft.brief.difficulty;
  }
  return data;
}

export function parseStudioSectionResponse(
  draft: StudioDraft,
  raw: string,
): StudioDraftData | null {
  const parsed = sanitizeAndParseJson<Record<string, unknown> | null>(raw, null);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const seed = { ...(draft.data as unknown as Record<string, unknown>), ...parsed };
  return parseStudioResponse(draft.kind, JSON.stringify(seed));
}

export async function runStudioGeneration(args: {
  draft: StudioDraft;
  lang: 'ru' | 'en';
  snapshot: ProviderSettingsSnapshot;
  context?: StudioGenerationContext;
  options?: StudioGenerationOptions;
  sectionRequest?: { sections: readonly StudioSectionKey[] };
  maxTokens?: number;
  signal?: AbortSignal;
  callbacks?: StudioGenerationCallbacks;
}): Promise<StudioGenerationResult> {
  const { draft, lang, snapshot, signal, callbacks } = args;
  let text = '';

  try {
    resolveActiveProvider(snapshot);
    const prompt = args.sectionRequest?.sections.length
      ? buildStudioSectionPrompt(draft, lang, args.sectionRequest.sections, args.context)
      : buildStudioPrompt(draft, lang, args.context, args.options);
    const messages: ChatCompletionMessage[] = [{ role: 'user', content: prompt }];
    const requestedMax = args.maxTokens && args.maxTokens > 0
      ? args.maxTokens
      : draft.settings.maxTokens;
    const effectiveMaxTokens = resolveAgentMaxTokens(requestedMax || snapshot.maxTokens, 4000);
    const result = await sendViaActiveProvider(
      messages,
      snapshot,
      {
        onUsage: callbacks?.onUsage,
        onText: (_delta, full) => {
          text = full;
          callbacks?.onText?.(full);
        },
        onThought: (_delta, full) => {
          callbacks?.onThought?.(full);
        },
        signal,
      },
      {
        maxTokens: effectiveMaxTokens,
        temperature: draft.settings.temperature,
        stop: [],
        disableTools: true,
      },
    );
    const raw = result.text.trim();
    callbacks?.onText?.(raw);
    if (result.thought) callbacks?.onThought?.(result.thought);
    if (!raw) {
      return { ok: false, raw, error: 'Empty response from LLM' };
    }
    const data = args.sectionRequest?.sections.length
      ? parseStudioSectionResponse(draft, raw)
      : parseStudioResponse(draft.kind, raw);
    if (!data) {
      return { ok: false, raw, error: 'Failed to parse studio response' };
    }
    return { ok: true, data: applyStudioBriefConstraints(draft, data), raw };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const aborted = Boolean(signal?.aborted) || message === 'ABORTED';
    return { ok: false, raw: text.trim(), error: message, aborted };
  }
}
