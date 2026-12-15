import { buildSceneFieldsFromStageDraft } from '../utils/ai-studio';
import { saveExportedText } from '../utils/saveExport';
import { parsePngChunks } from '../cards';
import { getCharacterShard, isTauri } from '../ipc';
import { charactersStore, getMirrorShard } from '../stores/characters.svelte';
import { settingsStore } from '../stores/settings.svelte';
import { stageStore } from '../stores/stage.svelte';
import type { CharacterShard } from '../types/contracts';
import { parseStudioResponse } from './generator';
import type { StudioDraft, StudioDraftData, StudioKind } from './types';

export interface StudioExport {
  filename: string;
  payload: unknown;
}

function safeFileName(value: string, fallback: string): string {
  const cleaned = value.trim().replace(/[^a-zA-Z0-9_\-\u0400-\u04FF]/g, '_');
  return cleaned || fallback;
}

export function buildStudioExport(draft: StudioDraft): StudioExport | null {
  if (draft.kind === 'character') {
    const data = draft.data;
    const variables = draft.brief.generateVariables ? data.variables : [];
    return {
      filename: `${safeFileName(data.name, 'character')}.json`,
      payload: {
        spec: 'chara_card_v2',
        spec_version: '2.0',
        data: {
          name: data.name,
          description: data.description,
          personality: data.personality,
          scenario: data.scenario,
          first_mes: data.first_message,
          alternate_greetings: data.alternate_greetings,
          mes_example: data.example_messages,
          creator_notes: data.creator_notes,
          tags: data.tags,
          system_prompt: data.system_prompt,
          extensions: {
            sow: {
              variables,
              schema_version: 1,
            },
          },
        },
      },
    };
  }

  if (draft.kind === 'lorebook') {
    const data = draft.data;
    return {
      filename: `${safeFileName(data.bookName, 'lorebook')}.json`,
      payload: {
        name: data.bookName,
        description: data.description,
        scan_depth: 3,
        recursive_scanning: true,
        recursion_depth: 2,
        entries: data.entries.map((entry, index) => ({
          uid: index + 1,
          name: entry.name,
          comment: entry.name,
          key: entry.keys,
          exclude_key: entry.exclude_keys || [],
          keysecondary: [],
          content: entry.content,
          enabled: entry.enabled,
          probability: entry.probability,
          constant: entry.constant,
          trigger_type: entry.constant ? 'always_on' : 'keyword',
          selective: false,
          order: entry.order,
          position: 0,
          use_regex: false,
          exclude_recursion: false,
          prevent_recursion: false,
          delay_until_recursion: false,
          scan_depth: null,
          match_whole_words: null,
          use_group_scoring: null,
          case_sensitive: null,
          automation_id: '',
          role: null,
          vectorized: false,
          sticky: 0,
          cooldown: 0,
          delay: 0,
          display_index: index,
        })),
      },
    };
  }

  const data = draft.data;
  const sceneData = {
    ...data,
    clocks: draft.brief.includeClocks ? data.clocks : [],
    quests: draft.brief.includeQuests ? data.quests : [],
  };
  const fields = buildSceneFieldsFromStageDraft(sceneData, draft.brief.difficulty);
  return {
    filename: `${safeFileName(data.title, 'stage_scene')}.soul_stage.json`,
    payload: {
      id: `scene_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      schema_version: 3,
      title: data.title,
      description: data.description,
      world_context: data.worldContext || '',
      starting_location: data.startingLocation,
      backdrop_prompt: fields.backdropPrompt || undefined,
      opening_narration: data.gmNarration,
      first_message: '',
      gm_directive: 'Act as the tabletop Game Master.',
      solo_mode: draft.brief.soloMode,
      genre: data.genre || 'fantasy',
      ruleset: data.ruleset || 'd20',
      difficulty: fields.difficulty,
      party: draft.context.characterKey ? [{ characterId: draft.context.characterKey, role: 'Protagonist' }] : [],
      clocks: fields.clocks,
      quests: fields.quests,
      npcs: fields.npcs,
      factions: fields.factions,
      abilities: fields.abilities,
      location_map: fields.locations,
      resource_definitions: fields.trackers,
      beats: fields.beats,
      enabled_modules: {
        clocks: fields.clocks.length > 0,
        quests: fields.quests.length > 0,
        inventory: true,
        dice: true,
        custom_trackers: true,
        factions: true,
        abilities: true,
      },
      start_state: {
        location: data.startingLocation,
        clocks: fields.clocks,
        quests: fields.quests,
        npcs: fields.npcs,
        factions: fields.factions,
        abilities: fields.abilities,
        customResources: fields.trackers,
      },
      legacy_extra: {
        choices: data.choices,
        npcs: fields.npcs,
        starting_choices: data.choices,
      },
    },
  };
}

export async function saveStudioExport(draft: StudioDraft, title: string): Promise<string | null> {
  const exported = buildStudioExport(draft);
  if (!exported) return null;
  return saveExportedText(exported.filename, JSON.stringify(exported.payload, null, 2), {
    title,
    filterName: 'JSON',
    extensions: ['json'],
    mime: 'application/json',
  });
}

export async function saveCharacterDraft(draft: Extract<StudioDraft, { kind: 'character' }>): Promise<CharacterShard> {
  const data = draft.data;
  const wanted = data.name.trim() || 'New AI Character';
  const canUpdate = Boolean(draft.savedName && draft.savedName === wanted);
  let existingShard: CharacterShard | null = null;
  if (canUpdate) {
    try {
      existingShard = await getCharacterShard(draft.savedName!);
    } catch {
      existingShard = null;
    }
  }
  const name = canUpdate ? draft.savedName! : await charactersStore.findFreeName(wanted);
  const now = new Date().toISOString();
  const firstMsg = data.first_message.trim();
  const msgId = `msg-${Date.now()}`;
  const variables = draft.brief.generateVariables ? data.variables : [];
  const initialVarState: Record<string, any> = {};
  for (const variable of variables) {
    initialVarState[variable.id || variable.name] = variable.value;
  }
  const newShard: CharacterShard = {
    character_name: name,
    character_avatar: '',
    character_title: data.tagline || '',
    character_description: data.description || '',
    character_personality: data.personality || '',
    first_message: data.first_message || '',
    scenario: data.scenario || '',
    example_messages: data.example_messages || '',
    alternate_greetings: data.alternate_greetings || [],
    selected_persona: 'default',
    selected_system_prompt_preset: data.system_prompt || 'Standard RP',
    selected_lorebook: draft.context.lorebookKey || '',
    selected_lorebooks: draft.context.lorebookKey ? [draft.context.lorebookKey] : [],
    current_text_to_speech: 'Nothing',
    current_sow_system_mode: 'Nothing',
    conversation_method: draft.settings.provider,
    character_information: [data.description, data.personality].filter(Boolean).join('\n\n'),
    creator_notes: data.creator_notes || '',
    sow_variables: variables.map((variable) => ({
      id: variable.id,
      name: variable.name,
      type: variable.type as any,
      default: variable.value,
      min: variable.min,
      max: variable.max,
      step: variable.step,
      options: variable.options,
      category: variable.category,
      owner: variable.owner,
      prompt_template: variable.prompt_template,
    })),
    created_at: now,
    current_chat: 'default',
    chats: {
      default: {
        name: 'default',
        created_at: now,
        current_emotion: 'neutral',
        summary_text: '',
        last_summarized_sequence: 0,
        chat_history: firstMsg ? [{ user: '', character: firstMsg }] : [],
        variables_state: initialVarState,
        chat_content: firstMsg
          ? {
              [msgId]: {
                message_id: msgId,
                sequence_number: 1,
                timestamp: Date.now(),
                is_user: false,
                author_name: name,
                current_variant_id: 'v1',
                variants: [{ variant_id: 'v1', text: firstMsg, created_at: now }],
              },
            }
          : {},
      },
    },
    tags: data.tags || [],
    extensions: {
      sow: {
        variables: variables.map((variable) => ({
          id: variable.id,
          name: variable.name,
          type: variable.type,
          default: variable.value,
          min: variable.min,
          max: variable.max,
          step: variable.step,
          options: variable.options,
          category: variable.category,
          owner: variable.owner,
          prompt_template: variable.prompt_template,
        })),
        schema_version: 1,
      },
    },
  } as CharacterShard;
  const shardToSave: CharacterShard = existingShard
    ? {
        ...existingShard,
        ...newShard,
        character_avatar: existingShard.character_avatar || newShard.character_avatar,
        chats: existingShard.chats,
        current_chat: existingShard.current_chat,
        current_text_to_speech: existingShard.current_text_to_speech,
        current_sow_system_mode: existingShard.current_sow_system_mode,
        selected_persona: existingShard.selected_persona,
        selected_lorebook: newShard.selected_lorebook,
        selected_lorebooks: newShard.selected_lorebooks,
        extensions: { ...(existingShard.extensions || {}), ...(newShard.extensions || {}) },
      }
    : newShard;
  await charactersStore.saveCharacter(shardToSave, name, {
    originalName: existingShard ? name : undefined,
    allowOverwrite: Boolean(existingShard),
  });
  draft.data.name = name;
  draft.savedName = name;
  return shardToSave;
}

export async function saveLorebookDraft(draft: Extract<StudioDraft, { kind: 'lorebook' }>): Promise<string> {
  const existingBooks = settingsStore.userData?.lorebooks || {};
  const baseName = draft.data.bookName.trim() || 'New Lorebook';
  let name = baseName;
  if (draft.savedName && draft.savedName === baseName && existingBooks[baseName]) {
    name = baseName;
  } else {
    let suffix = 2;
    while (existingBooks[name]) {
      name = `${baseName} ${suffix}`;
      suffix += 1;
    }
  }
  draft.data.bookName = name;
  draft.savedName = name;
  settingsStore.saveLorebook(name, {
    name,
    description: draft.data.description || 'Generated in RP AI Studio',
    n_depth: 3,
    recursive_scanning: true,
    recursion_depth: 2,
    entries: draft.data.entries.map((entry, index) => ({
      uid: index + 1,
      name: entry.name,
      comment: entry.name,
      key: entry.keys,
      exclude_key: entry.exclude_keys || [],
      keysecondary: [],
      content: entry.content,
      enabled: entry.enabled,
      probability: entry.probability,
      constant: entry.constant,
      trigger_type: entry.constant ? 'always_on' : 'keyword',
      selective: false,
      order: entry.order,
      position: 0,
      use_regex: false,
      exclude_recursion: false,
      prevent_recursion: false,
      delay_until_recursion: false,
      scan_depth: null,
      match_whole_words: null,
      use_group_scoring: null,
      case_sensitive: null,
      automation_id: '',
      role: null,
      vectorized: false,
      sticky: 0,
      cooldown: 0,
      delay: 0,
      display_index: index,
    })),
  } as any);
  return name;
}

export function saveStageDraft(draft: Extract<StudioDraft, { kind: 'stage' }>): { id: string; title: string } {
  const data = draft.data;
  const title = data.title.trim() || 'New Scene';
  const sceneData = {
    ...data,
    clocks: draft.brief.includeClocks ? data.clocks : [],
    quests: draft.brief.includeQuests ? data.quests : [],
  };
  const fields = buildSceneFieldsFromStageDraft(sceneData, draft.brief.difficulty);
  const patch: any = {
    title,
    description: data.description,
    world_context: data.worldContext || '',
    starting_location: data.startingLocation,
    opening_narration: data.gmNarration,
    first_message: '',
    backdrop_prompt: fields.backdropPrompt || undefined,
    gm_directive: 'Act as the tabletop Game Master.',
    solo_mode: draft.brief.soloMode,
    genre: (data.genre as any) || 'fantasy',
    ruleset: (data.ruleset as any) || 'd20',
    difficulty: fields.difficulty,
    conversation_method: draft.settings.provider,
    lorebooks: draft.context.lorebookKey ? [draft.context.lorebookKey] : [],
    party: draft.context.characterKey ? [{ characterId: draft.context.characterKey, role: 'Protagonist' }] : [],
    clocks: fields.clocks,
    quests: fields.quests,
    npcs: fields.npcs,
    factions: fields.factions,
    abilities: fields.abilities,
    location_map: fields.locations,
    resource_definitions: fields.trackers,
    beats: fields.beats,
    enabled_modules: {
      clocks: fields.clocks.length > 0,
      quests: fields.quests.length > 0,
      inventory: true,
      dice: true,
      custom_trackers: true,
      factions: true,
      abilities: true,
    },
    start_state: {
      location: data.startingLocation,
      clocks: fields.clocks,
      quests: fields.quests,
      npcs: fields.npcs,
      factions: fields.factions,
      abilities: fields.abilities,
      customResources: fields.trackers,
    },
    legacy_extra: {
      choices: data.choices,
      npcs: fields.npcs,
      starting_choices: data.choices,
    },
  };
  const scene = draft.savedId && stageStore.scenes[draft.savedId]
    ? (stageStore.updateScene(draft.savedId, patch), stageStore.scenes[draft.savedId])
    : stageStore.createScene(patch);
  draft.savedId = scene.id;
  draft.data.title = title;
  draft.savedName = title;
  return scene;
}

export async function libraryDraft(kind: StudioKind, key: string) {
  let source: unknown;
  if (kind === 'character') {
    await charactersStore.flushWrites();
    const card = isTauri() ? await getCharacterShard(key) : getMirrorShard(key);
    if (!card) return null;
    source = {
      name: card.character_name, tagline: card.character_title,
      description: card.character_description || card.character_information,
      personality: card.character_personality, scenario: card.scenario,
      first_message: card.first_message, alternate_greetings: card.alternate_greetings,
      example_messages: card.example_messages, creator_notes: 'creator_notes' in card ? card.creator_notes : '',
      system_prompt: card.selected_system_prompt_preset, tags: card.tags,
      variables: card.sow_variables?.map(v => ({ ...v, value: v.default })),
    };
  } else if (kind === 'lorebook') {
    const book = settingsStore.userData?.lorebooks?.[key];
    if (!book) return null;
    source = { ...book, bookName: key, entries: Object.values(book.entries || {}) };
  } else {
    const scene = stageStore.scenes[key];
    if (!scene) return null;
    source = {
      ...scene, gmNarration: scene.opening_narration || scene.first_message,
      choices: scene.legacy_extra?.choices ?? scene.legacy_extra?.starting_choices,
    };
  }
  const data = parseStudioResponse(kind, JSON.stringify(source));
  return data ? { kind, data } : null;
}

export function detectStudioImportKind(text: string): StudioKind | null {
  let raw: Record<string, unknown>;
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') return null;
    raw = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  if (
    (raw.title && raw.schema_version !== undefined) ||
    raw.startingLocation !== undefined ||
    raw.gmNarration !== undefined ||
    raw.starting_location !== undefined ||
    raw.location_map !== undefined ||
    raw.gm_directive !== undefined ||
    raw.opening_narration !== undefined ||
    (raw.title && (raw.clocks || raw.quests || raw.npcs || raw.choices || raw.factions || raw.abilities))
  ) {
    return 'stage';
  }
  if (
    raw.spec === 'chara_card_v2' || raw.spec === 'chara_card_v3' ||
    raw.first_mes !== undefined ||
    raw.character_name !== undefined ||
    (raw.name && (raw.personality || raw.first_message || raw.scenario))
  ) {
    return 'character';
  }
  if (raw.entries !== undefined || raw.bookName !== undefined || raw.scan_depth !== undefined) {
    return 'lorebook';
  }
  return null;
}

export function parseStudioImport(
  text: string,
  preferredKind?: StudioKind | null,
  fallbackName = '',
): { kind: StudioKind; data: StudioDraftData } | null {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.scene && typeof raw.scene === 'object') {
    raw = raw.scene;
    preferredKind = 'stage';
  }
  const kind = preferredKind ?? detectStudioImportKind(JSON.stringify(raw)) ?? (raw.name ? 'character' : null);
  if (!kind) return null;
  if (kind === 'lorebook') {
    raw.bookName ||= raw.book_name || raw.name || raw.title || raw.world_name || fallbackName;
    if (raw.entries && typeof raw.entries === 'object') raw.entries = Object.values(raw.entries);
  } else if (kind === 'stage') {
    raw.gmNarration ||= raw.opening_narration || raw.first_message;
    raw.choices ??= raw.legacy_extra?.choices ?? raw.legacy_extra?.starting_choices;
  } else if (raw.character_name) {
    raw.personality ??= raw.character_personality;
    raw.tagline ??= raw.character_title;
    raw.system_prompt ??= raw.selected_system_prompt_preset;
    raw.variables ??= raw.sow_variables?.map((v: Record<string, unknown>) => ({ ...v, value: v.default }));
  }
  const data = parseStudioResponse(kind, JSON.stringify(raw));
  return data ? { kind, data } : null;
}

export function parseStudioFileBytes(
  bytes: Uint8Array,
  preferredKind?: StudioKind | null,
  fileName = '',
): { kind: StudioKind; data: StudioDraftData } | null {
  const isPng = bytes.length >= 8
    && bytes[0] === 137
    && bytes[1] === 80
    && bytes[2] === 78
    && bytes[3] === 71;
  if (!isPng) {
    return parseStudioImport(new TextDecoder().decode(bytes), preferredKind, fileName.replace(/\.json$/i, ''));
  }
  const pkg = parsePngChunks(bytes);
  const card = pkg?.data && typeof pkg.data === 'object' ? pkg.data : pkg;
  const parsed = parseStudioImport(JSON.stringify(card), 'character');
  return parsed?.kind === 'character' ? parsed : null;
}
