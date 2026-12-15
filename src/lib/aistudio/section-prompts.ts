import type { StudioDraft } from './types';
import type { StudioSectionKey } from './sections';

export interface SectionPromptContext {
  linkedLorebookName?: string;
  linkedLorebookText?: string;
  linkedCharacterName?: string;
  linkedCharacterContext?: string;
}

const SECTION_SCHEMAS: Record<StudioSectionKey, string> = {
  identity: `{
  "name": "Full character name",
  "tagline": "Short atmospheric one-line title (max 80 chars)",
  "description": "Appearance, clothing, visual markers, aura, sensory details."
}`,
  voice: `{
  "personality": "Psychology, values, quirks, internal conflicts, emotional triggers, reactions to {{user}}.",
  "scenario": "Starting situation, current surroundings, atmosphere, context of interaction."
}`,
  opening: `{
  "first_message": "Immersive opening message with dialogue, thoughts and action beats.",
  "alternate_greetings": ["Alternative opening 1", "Alternative opening 2"]
}`,
  examples: `{
  "example_messages": "<START>\\n{{user}}: \\"Hello...\\"\\n{{char}}: *smiles* \\"I've been waiting.\\""
}`,
  output: `{
  "tags": ["tag1", "tag2", "tag3"],
  "variables": [
    {
      "id": "affection",
      "name": "affection",
      "type": "float",
      "value": 4.5,
      "min": 0,
      "max": 10,
      "step": 0.5,
      "category": "relationship",
      "owner": "shared",
      "prompt_template": "Affection between {{char}} and {{user}}: {value}/10."
    }
  ],
  "avatar_prompt": "High quality character portrait prompt",
  "creator_notes": "Roleplay tips and author notes",
  "system_prompt": "Standard RP"
}`,
  book: `{
  "bookName": "Evocative in-universe lorebook title",
  "description": "Overview of the world, canon and active lore rules."
}`,
  coverage: `{
  "categories": ["Factions", "Locations", "Magic & Technology", "History"]
}`,
  entries: `{
  "entries": [
    {
      "id": "entry_1",
      "name": "Entity or concept title",
      "keys": ["trigger", "alias"],
      "exclude_keys": ["negative trigger"],
      "content": "Dense in-universe lore paragraph.",
      "category": "Factions",
      "order": 100,
      "enabled": true,
      "constant": false,
      "probability": 100
    }
  ]
}`,
  premise: `{
  "title": "Scene title",
  "description": "Premise, stakes and the current situation.",
  "worldContext": "World rules and context relevant to the scene.",
  "startingLocation": "Starting location",
  "gmNarration": "Opening narration for the Game Master."
}`,
  rules: `{
  "genre": "fantasy",
  "ruleset": "d20",
  "difficulty": "standard",
  "soloMode": false
}`,
  cast: `{
  "npcs": [
    { "id": "npc_1", "name": "NPC name", "role": "Role", "personality": "Personality", "brief": "Short description" }
  ]
}`,
  factions: `{
  "factions": [
    { "id": "faction_1", "name": "Faction", "description": "Description", "reputation": 0, "leader": "Leader", "headquarters": "HQ", "ideology": "Ideology" }
  ]
}`,
  locations: `{
  "locations": [
    { "name": "Location", "description": "Description", "tier": 1, "alertLevel": "low", "controllingFaction": "Faction" }
  ]
}`,
  abilities: `{
  "abilities": [
    { "id": "ability_1", "name": "Ability", "description": "Description", "category": "utility", "cooldownTurns": 0, "costType": "none", "costHp": 0, "costGold": 0 }
  ]
}`,
  clocks: `{
  "clocks": [
    { "id": "clock_1", "name": "Threat clock", "maxSegments": 6, "currentSegments": 0, "triggerCondition": "What advances it" }
  ]
}`,
  quests: `{
  "quests": [
    { "id": "quest_1", "name": "Quest", "description": "Description", "reward": "Reward", "required": false }
  ]
}`,
  choices: `{
  "choices": [
    { "id": "choice_1", "text": "Choice text", "prompt": "What happens", "actionType": "action", "dc": 12, "skill": "Athletics" }
  ]
}`,
  resources: `{
  "customResources": [
    { "id": "resource_1", "name": "Resource", "value": 5, "min": 0, "max": 10 }
  ]
}`,
};

const SECTION_TITLES: Record<StudioSectionKey, string> = {
  identity: 'Identity',
  voice: 'Voice',
  opening: 'Opening',
  examples: 'Examples',
  output: 'Output',
  book: 'Book',
  coverage: 'Coverage',
  entries: 'Entries',
  premise: 'Premise',
  rules: 'Rules',
  cast: 'Cast',
  factions: 'Factions',
  locations: 'Locations',
  abilities: 'Abilities',
  clocks: 'Clocks',
  quests: 'Quests',
  choices: 'Choices',
  resources: 'Resources',
};

function characterOutputSchema(draft: Extract<StudioDraft, { kind: 'character' }>): string {
  const fields: string[] = [
    '  "tags": ["tag1", "tag2", "tag3"]',
  ];
  if (draft.brief.generateVariables) {
    fields.push(`  "variables": [
    {
      "id": "affection",
      "name": "affection",
      "type": "float",
      "value": 4.5,
      "min": 0,
      "max": 10,
      "step": 0.5,
      "category": "relationship",
      "owner": "shared",
      "prompt_template": "Affection between {{char}} and {{user}}: {value}/10."
    }
  ]`);
  }
  if (draft.brief.generateAvatarPrompt) {
    fields.push('  "avatar_prompt": "High quality character portrait prompt"');
  }
  fields.push('  "creator_notes": "Roleplay tips and author notes"');
  fields.push('  "system_prompt": "Standard RP"');
  return `{\n${fields.join(',\n')}\n}`;
}

function schemaForSection(draft: StudioDraft, section: StudioSectionKey): string {
  if (section === 'output' && draft.kind === 'character') {
    return characterOutputSchema(draft);
  }
  if (draft.kind === 'stage') {
    if (section === 'clocks' && !draft.brief.includeClocks) return '';
    if (section === 'quests' && !draft.brief.includeQuests) return '';
  }
  return SECTION_SCHEMAS[section];
}

function text(value: string | null | undefined): string {
  return String(value || '').trim();
}

function briefBlock(draft: StudioDraft): string {
  if (draft.kind === 'character') {
    const brief = draft.brief;
    const lines: string[] = [`- Concept: ${text(brief.concept) || 'not specified'}`];
    if (brief.genres.length) lines.push(`- Genres: ${brief.genres.join(', ')}`);
    if (brief.tone) lines.push(`- Tone: ${brief.tone}`);
    if (brief.roles.length) lines.push(`- Roles: ${brief.roles.join(', ')}`);
    if (text(brief.world)) lines.push(`- World: ${text(brief.world)}`);
    if (text(brief.motive)) lines.push(`- Motive: ${text(brief.motive)}`);
    if (brief.traits.length) lines.push(`- Traits: ${brief.traits.join(', ')}`);
    if (brief.speechStyle.length) lines.push(`- Speech style: ${brief.speechStyle.join(', ')}`);
    if (text(brief.ageSpecies)) lines.push(`- Age / species: ${text(brief.ageSpecies)}`);
    if (text(brief.appearance)) lines.push(`- Appearance: ${text(brief.appearance)}`);
    if (brief.abilities.length) lines.push(`- Abilities: ${brief.abilities.join(', ')}`);
    if (text(brief.backstory)) lines.push(`- Backstory: ${text(brief.backstory)}`);
    if (text(brief.relationship)) lines.push(`- Relationship with {{user}}: ${text(brief.relationship)}`);
    if (text(brief.meeting)) lines.push(`- First meeting: ${text(brief.meeting)}`);
    lines.push(`- Generate SoW RPG state variables: ${brief.generateVariables ? 'yes' : 'no'}`);
    lines.push(`- Generate avatar image prompt: ${brief.generateAvatarPrompt ? 'yes' : 'no'}`);
    return lines.join('\n');
  }
  if (draft.kind === 'lorebook') {
    const brief = draft.brief;
    const lines: string[] = [`- Concept: ${text(brief.concept) || 'not specified'}`];
    if (brief.genres.length) lines.push(`- Genres: ${brief.genres.join(', ')}`);
    if (brief.tone) lines.push(`- Tone: ${brief.tone}`);
    lines.push(`- Requested entry count: ${brief.entriesCount}`);
    if (brief.categories.length) lines.push(`- Categories: ${brief.categories.join(', ')}`);
    return lines.join('\n');
  }
  const brief = draft.brief;
  const lines: string[] = [`- Concept: ${text(brief.concept) || 'not specified'}`];
  if (brief.genres.length) lines.push(`- Genres: ${brief.genres.join(', ')}`);
  if (brief.tone) lines.push(`- Tone: ${brief.tone}`);
  lines.push(`- Difficulty: ${brief.difficulty}`);
  lines.push(`- Mode: ${brief.soloMode ? 'solo' : 'with party'}`);
  lines.push(`- Include clocks: ${brief.includeClocks ? 'yes' : 'no'}`);
  lines.push(`- Include quests: ${brief.includeQuests ? 'yes' : 'no'}`);
  return lines.join('\n');
}

function canonBlock(draft: StudioDraft): string {
  if (draft.kind === 'character') {
    const data = draft.data;
    return JSON.stringify({
      name: data.name,
      tagline: data.tagline,
      description: data.description,
      personality: data.personality,
      scenario: data.scenario,
      first_message: data.first_message,
      alternate_greetings: data.alternate_greetings,
      example_messages: data.example_messages,
      tags: data.tags,
      creator_notes: data.creator_notes,
      system_prompt: data.system_prompt,
    }, null, 2);
  }
  if (draft.kind === 'lorebook') {
    const data = draft.data;
    return JSON.stringify({
      bookName: data.bookName,
      description: data.description,
      categories: data.categories,
      entries: data.entries.map((entry) => ({
        name: entry.name,
        category: entry.category,
        content: entry.content,
        keys: entry.keys,
        constant: entry.constant,
      })),
    }, null, 2);
  }
  const data = draft.data;
  return JSON.stringify({
    title: data.title,
    description: data.description,
    worldContext: data.worldContext,
    startingLocation: data.startingLocation,
    gmNarration: data.gmNarration,
    genre: data.genre,
    ruleset: data.ruleset,
    difficulty: data.difficulty,
    soloMode: data.soloMode,
    npcs: data.npcs.map((npc) => ({ name: npc.name, role: npc.role })),
    factions: (data.factions || []).map((faction) => faction.name),
    locations: (data.locations || []).map((location) => location.name),
    clocks: draft.brief.includeClocks ? data.clocks.map((clock) => clock.name) : undefined,
    quests: draft.brief.includeQuests ? data.quests.map((quest) => quest.name) : undefined,
    choices: data.choices.map((choice) => choice.text),
  }, null, 2);
}

export function buildStudioSectionPrompt(
  draft: StudioDraft,
  lang: 'ru' | 'en',
  sections: readonly StudioSectionKey[],
  context: SectionPromptContext = {},
): string {
  const isRu = lang === 'ru';
  const enabledSections = sections.filter((section) => schemaForSection(draft, section).length > 0);
  const requested = enabledSections
    .map((section) => `### ${SECTION_TITLES[section]}\n${schemaForSection(draft, section)}`)
    .join('\n\n');

  const linked = [
    context.linkedLorebookText
      ? `=== LINKED LOREBOOK (${context.linkedLorebookName || 'world'}) ===\n${context.linkedLorebookText.slice(0, 1800)}`
      : '',
    context.linkedCharacterContext
      ? `=== LINKED CHARACTER (${context.linkedCharacterName || 'character'}) ===\n${context.linkedCharacterContext.slice(0, 1200)}`
      : '',
  ].filter(Boolean).join('\n\n');

  return `You are editing an existing roleplay document. Regenerate ONLY the requested section(s) and return a single valid JSON object.

=== REQUESTED SECTIONS ===
${enabledSections.map((section) => SECTION_TITLES[section]).join(', ')}

=== CREATIVE BRIEF ===
${briefBlock(draft)}

=== CURRENT DRAFT (CANON) ===
${canonBlock(draft)}
${linked ? `\n${linked}\n` : ''}
=== OUTPUT RULES ===
- Return ONLY one JSON object. No preamble, no explanations, no markdown except an optional \`\`\`json fence.
- Include ONLY the keys from the requested section schemas below. Do not return the full document.
- If a brief toggle disables variables, avatar prompts, clocks, or quests, omit those keys even when they appear in the current canon.
- Keep the established names, facts, tone, relationships and continuity. Do not contradict the current draft.
- Write all character/world content in ${isRu ? 'Russian (natural literary Russian)' : 'English (expressive literary prose)'}.
- Use {{char}} for the character and {{user}} for the player.

=== REQUESTED JSON SCHEMAS ===
${requested}
`;
}
