import type { ProviderSettingsSnapshot } from '../api/chat-client';
import { resolveAgentMaxTokens } from '../api/chat-client';
import type {
  AbilityCategory,
  AbilityCostType,
  AbilityEffectType,
  AbilityTargetType,
} from '../stage/schema/contracts';
export type StudioAssetMode = 'character' | 'lorebook' | 'stage';
export type CardDetailLevel = 'brief' | 'standard' | 'rich';
export interface AiStudioVar {
  id: string;
  name: string;
  type: 'int' | 'float' | 'bool' | 'list' | 'memo' | 'enum' | 'counter';
  value: any;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  category?: string;
  owner?: 'character' | 'player' | 'shared';
  prompt_template?: string;
}
export interface AiStudioCharacterDraft {
  name: string;
  tagline: string;
  description: string;
  personality: string;
  scenario: string;
  first_message: string;
  alternate_greetings: string[];
  example_messages: string;
  creator_notes: string;
  tags: string[];
  system_prompt: string;
  avatar_prompt: string;
  variables: AiStudioVar[];
}
export interface AiStudioLorebookEntryDraft {
  id: string;
  name: string;
  keys: string[];
  exclude_keys: string[];
  content: string;
  category: string;
  order: number;
  enabled: boolean;
  constant: boolean;
  probability: number;
}
export interface AiStudioLorebookDraft {
  bookName: string;
  description: string;
  categories: string[];
  entries: AiStudioLorebookEntryDraft[];
}
export interface AiStudioStageClockDraft {
  id: string;
  name: string;
  maxSegments: number;
  currentSegments: number;
  triggerCondition: string;
}
export interface AiStudioStageQuestDraft {
  id: string;
  name: string;
  description: string;
  reward?: string;
  required: boolean;
}
export interface AiStudioStageChoiceDraft {
  id: string;
  text: string;
  prompt?: string;
  actionType: 'dialogue' | 'action' | 'investigate' | 'skill_check';
  dc?: number;
  skill?: string;
}
export interface AiStudioStageNpcDraft {
  id: string;
  name: string;
  role: string;
  personality: string;
  brief: string;
}
export interface AiStudioStageFactionDraft {
  id: string;
  name: string;
  description: string;
  reputation: number;
  icon?: string;
  color?: string;
  leader?: string;
  headquarters?: string;
  ideology?: string;
  perks?: string[];
  penalties?: string[];
}
export interface AiStudioStageAbilityDraft {
  id: string;
  name: string;
  description: string;
  category: string;
  cooldownTurns: number;
  effectType?: string;
  effectValue?: any;
  effectTarget?: string;
  costType?: string;
  costHp?: number;
  costGold?: number;
  tags?: string[];
}
export interface AiStudioStageLocationDraft {
  name: string;
  description?: string;
  tier?: number;
  alertLevel?: string;
  controllingFaction?: string;
  connectedZoneIds?: string[];
}
export interface AiStudioStageResourceDraft {
  id: string;
  name: string;
  value: number;
  min: number;
  max: number;
  icon?: string;
  color?: string;
}
export interface AiStudioStageDraft {
  title: string;
  description: string;
  startingLocation: string;
  backdropPrompt: string;
  gmNarration: string;
  soloMode: boolean;
  genre?: string;
  ruleset?: string;
  difficulty?: string;
  worldContext?: string;
  choices: AiStudioStageChoiceDraft[];
  clocks: AiStudioStageClockDraft[];
  quests: AiStudioStageQuestDraft[];
  npcs: AiStudioStageNpcDraft[];
  factions?: AiStudioStageFactionDraft[];
  abilities?: AiStudioStageAbilityDraft[];
  locations?: AiStudioStageLocationDraft[];
  customResources?: AiStudioStageResourceDraft[];
}
export interface CharacterGenParams {
  concept: string;
  genres: string[];
  roles: string[];
  world: string;
  tone: string;
  motive?: string;
  traits?: string[];
  speechStyle?: string[];
  ageSpecies?: string;
  appearance?: string;
  abilities?: string[];
  backstory?: string;
  relationshipWithUser?: string;
  meetingScenario?: string;
  detail: CardDetailLevel;
  greetingsCount: number;
  temperature: number;
  generateVariables: boolean;
  generateAvatarPrompt: boolean;
  linkedLorebookText?: string;
  linkedLorebookName?: string;
  fieldsToGenerate?: Record<string, boolean>;
}
export interface LorebookGenParams {
  worldConcept: string;
  genres: string[];
  tone: string;
  entryCount: number;
  categories: string[];
  temperature: number;
  linkedCharacterName?: string;
  linkedCharacterContext?: string;
}
export interface StageGenParams {
  adventureConcept: string;
  genres: string[];
  tone: string;
  difficulty: 'easy' | 'standard' | 'hard' | 'deadly';
  soloMode: boolean;
  temperature: number;
  includeClocks: boolean;
  includeQuests: boolean;
  linkedCharacterName?: string;
  linkedCharacterContext?: string;
  linkedLorebookName?: string;
  linkedLorebookContext?: string;
}
export function buildCharacterStudioPrompt(params: CharacterGenParams, lang: 'ru' | 'en'): string {
  const isRu = lang === 'ru';
  const detailGuideline =
    params.detail === 'brief'
      ? isRu ? 'Кратко, концентрированно, без воды (1-2 ёмких абзаца на блок).' : 'Concise, focused, dense prose without fluff (1-2 tight paragraphs per section).'
      : params.detail === 'rich'
      ? isRu ? 'Глубокая, многогранная детализация, живые нюансы речи, сенсорные детали, скрытые мотивы.' : 'Deep, rich multi-layered detail, distinct voice nuances, sensory depth, psychological layers.'
      : isRu ? 'Сбалансированная полнота и выразительность классической качественной RP-карточки.' : 'Balanced, expressive, standard high-quality Tavern RP card format.';
  const lorebookContext = params.linkedLorebookText
    ? `\n=== LINKED LOREBOOK / WORLD CONTEXT (${params.linkedLorebookName || 'World Lore'}) ===\n${params.linkedLorebookText.slice(0, 3000)}\nIntegrate the character naturally into this world's factions, lore, and geography.\n`
    : '';
  const avatarPromptField = params.generateAvatarPrompt
    ? ',\n  "avatar_prompt": "High quality anime portrait prompt for Stable Diffusion / Midjourney, detailed clothing, lighting, masterpiece"'
    : '';
  const variablesField = params.generateVariables
    ? `,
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
      "prompt_template": "Affection level between {{char}} and {{user}}: {value}/10. Reflect it in warmth and openness."
    },
    {
      "id": "mood",
      "name": "mood",
      "type": "memo",
      "value": "curious and guarded",
      "category": "state",
      "owner": "character",
      "prompt_template": "Current emotional state of {{char}}: {value}."
    }
  ]`
    : '';

  return `You are a master character designer, novelist, and interactive narrative architect specializing in Tavern Card v2 roleplay specifications.
Create a complete, charismatic, top-tier roleplay character card based on the following creative specifications.

CRITICAL DIRECTIVE: NEVER name characters, factions, or assets after any software tools, applications, or AI assistants. All names, titles, descriptions, and lore must be 100% authentic, immersive, in-universe creative roleplay fiction.

=== CREATIVE SPECIFICATIONS ===
- Core Concept / Idea: ${params.concept || 'Original unique companion'}
${params.genres.length ? `- Genres: ${params.genres.join(', ')}` : ''}
${params.roles.length ? `- Archetype / Roles: ${params.roles.join(', ')}` : ''}
${params.world ? `- Setting / World: ${params.world}` : ''}
${params.tone ? `- Narrative Tone: ${params.tone}` : ''}
${params.motive ? `- Core Motive / Drive: ${params.motive}` : ''}
${params.traits?.length ? `- Key Personality Traits: ${params.traits.join(', ')}` : ''}
${params.speechStyle?.length ? `- Speech Style / Quirks: ${params.speechStyle.join(', ')}` : ''}
${params.ageSpecies ? `- Age / Species: ${params.ageSpecies}` : ''}
${params.appearance ? `- Appearance: ${params.appearance}` : ''}
${params.abilities?.length ? `- Abilities / Skills: ${params.abilities.join(', ')}` : ''}
${params.backstory ? `- Backstory: ${params.backstory}` : ''}
${params.relationshipWithUser ? `- Relationship with {{user}}: ${params.relationshipWithUser}` : ''}
${params.meetingScenario ? `- First Meeting / Starting Scene: ${params.meetingScenario}` : ''}
${lorebookContext}

=== OUTPUT FORMAT REQUIREMENTS ===
- Detail Level: ${detailGuideline}
- Language of character content: ${isRu ? 'Russian (Русский язык, естественный живой литературный слог)' : 'English (Expressive, literary RP prose)'}
- Number of alternate greetings: ${params.greetingsCount}
- Generate SoW RPG state variables: ${params.generateVariables ? 'Yes — include a small, useful "variables" array.' : 'No — omit the "variables" key entirely.'}
- Generate avatar image prompt: ${params.generateAvatarPrompt ? 'Yes — include "avatar_prompt".' : 'No — omit the "avatar_prompt" key entirely.'}
- Must return ONLY a single valid, raw JSON object wrapped in \`\`\`json ... \`\`\`. No preamble or explanations.
- Use {{char}} for character references and {{user}} for player references.

=== EXACT JSON SCHEMA ===
\`\`\`json
{
  "name": "Full Character Name",
  "tagline": "Short atmospheric 1-line title/subtitle (max 80 chars)",
  "description": "Physical appearance, visual markers, clothing, signature aura, sensory details.",
  "personality": "Psychological depth, core values, quirks, internal conflicts, emotional triggers, reaction patterns with {{user}}.",
  "scenario": "Starting situation, current surroundings, atmosphere, context of interaction.",
  "first_message": "Immersive opening message in 1st/3rd person with dialogue, thoughts, and action beats.",
  "alternate_greetings": [
    "Alternative starting greeting 1 (different mood/setting)"
  ],
  "example_messages": "<START>\\n{{user}}: \\"Hello...\\"\\n{{char}}: *smiles warmly* \\"I've been waiting for you.\\"",
  "creator_notes": "Roleplay tips, suggestions for optimal LLM context, author notes.",
  "tags": ["tag1", "tag2", "tag3", "tag4", "tag5"],
  "system_prompt": "Standard RP"${avatarPromptField}${variablesField}
}
\`\`\``;
}

export function buildLorebookStudioPrompt(params: LorebookGenParams, lang: 'ru' | 'en'): string {
  const isRu = lang === 'ru';
  const charContext = params.linkedCharacterContext
    ? `\n=== LINKED CHARACTER CONTEXT (${params.linkedCharacterName || 'Protagonist'}) ===\n${params.linkedCharacterContext.slice(0, 2000)}\nEnsure world entries explain or enrich this character's background, faction, or magic system.\n`
    : '';

  return `You are an elite fantasy/sci-fi world-building architect and master lorebook designer (World Info standard).
Generate a structured, interconnected, highly evocative Lorebook based on the specifications.

CRITICAL DIRECTIVE: NEVER name the lorebook, categories, factions, or entries after any software applications, assistant tools, or project metadata (e.g. NEVER use "Soul of Waifu", "SoW", etc.). Every name, title, and article must be authentic, captivating, 100% in-universe world-building.

=== WORLD BUILDING SPECIFICATIONS ===
- World / Setting Concept: ${params.worldConcept || 'Original fantasy/sci-fi world'}
${params.genres.length ? `- Genres: ${params.genres.join(', ')}` : ''}
${params.tone ? `- Atmosphere / Tone: ${params.tone}` : ''}
${params.categories.length ? `- Requested Categories: ${params.categories.join(', ')}` : ''}
- Target Entries Count: ${params.entryCount || 6}
${charContext}

=== OUTPUT FORMAT REQUIREMENTS ===
- Language of Lore Content: ${isRu ? 'Russian (Русский язык, выразительный энциклопедический слог)' : 'English (Evocative, crisp encyclopedia style)'}
- Return ONLY a single valid JSON object wrapped in \`\`\`json ... \`\`\`.
- Each entry must have:
  * "name": Authentic in-universe entity title (e.g. "Order of the Iron Lily", "Crystal Core of Aethelgard").
  * "keys": Array of primary trigger keywords and aliases (e.g. ["iron lily", "order", "knights"]).
  * "exclude_keys": Optional array of negative filter keywords that prevent this entry from firing (e.g. ["unrelated banner"]).
  * "content": Rich, dense lore paragraph (2-4 sentences) describing functions, history, or secrets.
  * "category": Category name (e.g. "Factions", "Locations", "Magic & Tech", "History", "Items").
  * "order": Insertion priority (100 for global world rules, 200-400 for specific entities).

=== EXACT JSON SCHEMA ===
\`\`\`json
{
  "bookName": "Evocative In-Universe Lorebook Title",
  "description": "Comprehensive overview of the world setting and active lore rules.",
  "categories": ["Factions", "Locations", "Magic & Tech", "History", "Items"],
  "entries": [
    {
      "id": "entry_1",
      "name": "Order of the Iron Lily",
      "keys": ["iron lily", "order", "knights", "lily banner"],
      "exclude_keys": [],
      "content": "A revered knightly faction defending the northern bastions. Their armor is forged with cold iron infused with protective warding sigils.",
      "category": "Factions",
      "order": 100,
      "enabled": true,
      "constant": false,
      "probability": 100
    }
  ]
}
\`\`\``;
}

export function buildStageStudioPrompt(params: StageGenParams, lang: 'ru' | 'en'): string {
  const isRu = lang === 'ru';
  const charContext = params.linkedCharacterContext
    ? `\n=== PARTY / HERO CONTEXT (${params.linkedCharacterName || 'Hero'}) ===\n${params.linkedCharacterContext.slice(0, 2000)}\nDesign obstacles, dialogue hooks, and NPC reactions tailored for this protagonist.\n`
    : '';

  const loreContext = params.linkedLorebookContext
    ? `\n=== SETTING LOREBOOK CONTEXT (${params.linkedLorebookName || 'Setting'}) ===\n${params.linkedLorebookContext.slice(0, 2000)}\n`
    : '';
  const clocksField = params.includeClocks
    ? `,
  "clocks": [
    {
      "id": "clock_1",
      "name": "Guards Alert Level",
      "maxSegments": 4,
      "currentSegments": 0,
      "triggerCondition": "Ticks upon failed stealth checks or loud actions. At 4 segments, reinforcements arrive."
    }
  ]`
    : '';
  const questsField = params.includeQuests
    ? `,
  "quests": [
    {
      "id": "q1",
      "name": "Infiltrate the Archive",
      "description": "Bypass security and retrieve the sealed cipher cylinder.",
      "reward": "150 Gold & Secret Document",
      "required": true
    }
  ]`
    : '';

  return `You are an elite tabletop Game Master (GM) and interactive narrative adventure designer.
Generate a rich, interactive, narrative-driven adventure scene for Soul Stage v3.0${params.includeClocks ? ', including Danger Clocks' : ''}${params.includeQuests ? ', including Quests' : ''}, with NPCs, Factions, World Map Locations, and dynamic choices.

CRITICAL DIRECTIVE: NEVER name scenes, quests, or NPCs after software applications or tools. Craft authentic, high-tension, 100% in-universe tabletop roleplay scenarios.

=== ADVENTURE SPECIFICATIONS ===
- Adventure Concept: ${params.adventureConcept || 'A perilous mystery unfolding'}
${params.genres.length ? `- Genres: ${params.genres.join(', ')}` : ''}
${params.tone ? `- Narrative Tone: ${params.tone}` : ''}
- Difficulty Level: ${params.difficulty} (Easy=DC 10-12, Standard=DC 13-15, Hard=DC 16-18, Deadly=DC 19+)
- Solo Mode: ${params.soloMode ? 'Solo text quest' : 'Party campaign'}
${charContext}
${loreContext}

=== OUTPUT FORMAT REQUIREMENTS ===
- Language of Scene Content: ${isRu ? 'Russian (Русский язык, атмосферное повествование мастера GM)' : 'English (High-tension GM narrative style)'}
- Include Danger Clocks: ${params.includeClocks ? 'Yes (1-3 clocks with clear triggers)' : 'No — omit the "clocks" key entirely.'}
- Include Quests: ${params.includeQuests ? 'Yes (1 main quest + 1-2 optional objectives)' : 'No — omit the "quests" key entirely.'}
- For Choices: provide 2-4 tactically diverse options. For each choice, provide BOTH "text" (concise 3-7 word button label) AND "prompt" (detailed in-character roleplay action/dialogue with *actions in italics/asterisks* and speech in SINGLE quotes, executed in chat when the player clicks this choice).
- Include 2-3 world map locations ("locations") connected to each other via "connectedZoneIds".
- Include 1-2 local factions ("factions") with ideology, leader, reputation, perks and penalties.
- Include 1-2 hero starter abilities ("abilities") with category, cooldown, and effect.
- JSON string rules: every line break inside a value must be written as \\n, never as a real line break. Dialogue and quoted words must use 'single quotes' — a " inside a value must be written as \\" — otherwise the object is not parseable and the scene is rejected.
- Return ONLY a single valid JSON object wrapped in \`\`\`json ... \`\`\`.

=== EXACT JSON SCHEMA ===
\`\`\`json
{
  "title": "Atmospheric Scene Title",
  "description": "Short GM summary of the scene's stakes, tension, and setting.",
  "startingLocation": "Specific starting room / area name",
  "worldContext": "Fundamental laws of magic, technology, or history in this setting.",
  "backdropPrompt": "Anime wallpaper prompt for image generation, dark atmosphere, highly detailed",
  "gmNarration": "Opening narrative speech by the GM setting the stage, describing immediate sights, sounds, and urgent tension.",
  "soloMode": ${params.soloMode ? 'true' : 'false'},
  "genre": "${params.genres[0] || 'fantasy'}",
  "ruleset": "d20",
  "choices": [
    {
      "id": "c1",
      "text": "Examine the glowing ancient runes on the iron door",
      "prompt": "*Step closer to the heavy iron door, carefully inspecting the faint luminescence of the arcane runes:* 'Let us see what secrets this lock holds.'",
      "actionType": "investigate",
      "dc": 14,
      "skill": "arcana"
    },
    {
      "id": "c2",
      "text": "Call out to the shadowed figure at the end of the hall",
      "prompt": "*Raise a hand to signal caution, speaking in a measured but clear voice:* 'Who is there? Step into the light.'",
      "actionType": "dialogue"
    },
    {
      "id": "c3",
      "text": "Draw weapon and advance cautiously through the breach",
      "prompt": "*Ready my weapon and step softly over the rubble, keeping low to the shadows as I push deeper into the breach.*",
      "actionType": "action",
      "dc": 12,
      "skill": "stealth"
    }
  ]${clocksField}${questsField},
  "npcs": [
    {
      "id": "npc_1",
      "name": "Warden Vance",
      "role": "Hostile Patrol Captain",
      "personality": "Cynical, ruthless, perceptive to noise",
      "brief": "Patrols the corridor with a heavy crossbow and lantern."
    }
  ],
  "factions": [
    {
      "id": "fac_guard",
      "name": "City Watch",
      "description": "Enforcers of order and capital law",
      "ideology": "Order through vigilance: the city sleeps safe because the Watch never does",
      "reputation": 0,
      "leader": "Captain Vance",
      "headquarters": "Barracks",
      "perks": ["Guard Protection", "Safe Haven"],
      "penalties": ["Wanted Posters", "Strict Interrogation"]
    }
  ],
  "locations": [
    {
      "name": "Citadel Gate",
      "description": "Grand fortified entrance",
      "tier": 1,
      "alertLevel": "normal",
      "connectedZoneIds": ["Market Square", "Barracks"]
    },
    {
      "name": "Market Square",
      "description": "Crowded plaza with merchants",
      "tier": 1,
      "alertLevel": "normal",
      "connectedZoneIds": ["Citadel Gate"]
    }
  ],
  "abilities": [
    {
      "id": "ab_strike",
      "name": "Tactical Strike",
      "description": "A swift, calculated blow",
      "category": "combat",
      "cooldownTurns": 2,
      "effectType": "damage",
      "effectValue": 10,
      "effectTarget": "enemy",
      "costType": "none",
      "tags": ["melee", "swift"]
    }
  ]
}
\`\`\``;
}

export function buildFieldRewritePrompt(
  assetMode: StudioAssetMode,
  fieldName: string,
  currentValue: string,
  userInstruction: string,
  contextSummary: string,
  lang: 'ru' | 'en',
): string {
  const isRu = lang === 'ru';
  return `You are an elite creative roleplay editor and literary stylist.
Rewrite or refine the specific field "${fieldName}" of a ${assetMode} asset according to the user's instructions.
=== CONTEXT SUMMARY ===
${contextSummary}
=== CURRENT FIELD VALUE (${fieldName}) ===
${currentValue || '(Empty)'}
=== USER INSTRUCTION ===
${userInstruction || 'Improve literary quality, enhance depth and emotional impact.'}
=== INSTRUCTIONS ===
- Language: ${isRu ? 'Russian (Русский язык)' : 'English'}
- Return ONLY the raw rewritten text for the field "${fieldName}".
- Do NOT wrap in JSON. Do NOT add meta commentary or conversational replies. Output the pure field text only.`;
}


export function stripReasoningBlocks(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<think[\s\S]*?<\/think>/gi, '')
    .replace(/<thought[\s\S]*?<\/thought>/gi, '')
    .replace(/<reasoning[\s\S]*?<\/reasoning>/gi, '')
    .replace(/\[THINKING\][\s\S]*?\[\/THINKING\]/gi, '')
    .trim();
}

export function escapeRawNewlinesInStrings(jsonStr: string): string {
  let result = '';
  let inString = false;
  let isEscaped = false;

  for (let i = 0; i < jsonStr.length; i++) {
    const char = jsonStr[i];
    if (isEscaped) {
      result += char;
      isEscaped = false;
      continue;
    }
    if (char === '\\') {
      isEscaped = true;
      result += char;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      result += char;
      continue;
    }
    if (inString) {
      if (char === '\n') {
        result += '\\n';
      } else if (char === '\r') {} else if (char === '\t') {
        result += '\\t';
      } else {
        result += char;
      }
    } else {
      result += char;
    }
  }
  return result;
}


export function escapeInnerQuotes(jsonStr: string): string {
  let result = '';
  let inString = false;
  let isEscaped = false;

  const scan = (from: number): { ch: string; pos: number } => {
    let j = from;
    while (j < jsonStr.length && /\s/.test(jsonStr[j])) j++;
    return { ch: jsonStr[j] ?? '', pos: j };
  };

  const startsValue = (ch: string): boolean =>
    ch === '"' || ch === '{' || ch === '[' || ch === '-' || /[0-9]/.test(ch) || ch === 't' || ch === 'f' || ch === 'n';

  for (let i = 0; i < jsonStr.length; i++) {
    const char = jsonStr[i];
    if (isEscaped) {
      result += char;
      isEscaped = false;
      continue;
    }
    if (char === '\\') {
      isEscaped = true;
      result += char;
      continue;
    }
    if (char !== '"') {
      result += char;
      continue;
    }

    if (!inString) {
      inString = true;
      result += char;
      continue;
    }

    const { ch, pos } = scan(i + 1);
    let closes = false;
    if (ch === '}' || ch === ']') {
      closes = true;
    } else if (ch === ':') {
      closes = startsValue(scan(pos + 1).ch);
    } else if (ch === ',') {
      const after = scan(pos + 1).ch;
      closes = after === '"' || after === ']' || after === '}';
    }

    if (closes) {
      inString = false;
      result += char;
    } else {
      result += '\\"';
    }
  }
  return result;
}

export function stripJsonComments(str: string): string {
  let result = '';
  let inString = false;
  let isEscaped = false;

  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    const next = i + 1 < str.length ? str[i + 1] : '';

    if (isEscaped) {
      result += char;
      isEscaped = false;
      continue;
    }
    if (char === '\\') {
      isEscaped = true;
      result += char;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      result += char;
      continue;
    }
    if (!inString) {
      if (char === '/' && next === '/') {
        const nlIdx = str.indexOf('\n', i + 2);
        if (nlIdx === -1) break;
        i = nlIdx - 1;
        continue;
      }
      if (char === '/' && next === '*') {
        const endCommentIdx = str.indexOf('*/', i + 2);
        if (endCommentIdx === -1) break;
        i = endCommentIdx + 1;
        continue;
      }
    }
    result += char;
  }
  return result;
}

export function fixPythonLiterals(str: string): string {
  let result = '';
  let inString = false;
  let isEscaped = false;

  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (isEscaped) {
      result += char;
      isEscaped = false;
      continue;
    }
    if (char === '\\') {
      isEscaped = true;
      result += char;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      result += char;
      continue;
    }
    if (!inString) {
      if (str.startsWith('True', i) && !/[a-zA-Z0-9_]/.test(str[i + 4] || '')) {
        result += 'true';
        i += 3;
        continue;
      }
      if (str.startsWith('False', i) && !/[a-zA-Z0-9_]/.test(str[i + 5] || '')) {
        result += 'false';
        i += 4;
        continue;
      }
      if (str.startsWith('None', i) && !/[a-zA-Z0-9_]/.test(str[i + 4] || '')) {
        result += 'null';
        i += 3;
        continue;
      }
    }
    result += char;
  }
  return result;
}

export function repairUnclosedJson(jsonStr: string): string {
  let str = jsonStr.trim();
  if (!str) return str;

  let inString = false;
  let isEscaped = false;
  const stack: ('{' | '[')[] = [];

  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (isEscaped) {
      isEscaped = false;
      continue;
    }
    if (char === '\\') {
      isEscaped = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (char === '{') stack.push('{');
      else if (char === '[') stack.push('[');
      else if (char === '}') {
        if (stack.length && stack[stack.length - 1] === '{') stack.pop();
      } else if (char === ']') {
        if (stack.length && stack[stack.length - 1] === '[') stack.pop();
      }
    }
  }

  if (inString) {
    str += '"';
  }

  str = str.replace(/,\s*$/, '');

  while (stack.length > 0) {
    const top = stack.pop();
    if (top === '{') str += '}';
    else if (top === '[') str += ']';
  }

  return str;
}

export function extractJsonFromText(raw: string): string {
  if (!raw) return '';
  let str = stripReasoningBlocks(raw);

  const codeBlockMatch = str.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (codeBlockMatch && codeBlockMatch[1] && codeBlockMatch[1].includes('{')) {
    str = codeBlockMatch[1].trim();
  } else {
    const unclosedMatch = str.match(/```(?:json)?\s*([\s\S]*)$/i);
    if (unclosedMatch && unclosedMatch[1] && unclosedMatch[1].includes('{')) {
      str = unclosedMatch[1].trim();
    }
  }

  const startIdx = str.indexOf('{');
  if (startIdx === -1) return '';

  const endIdx = str.lastIndexOf('}');
  if (endIdx !== -1 && endIdx >= startIdx) {
    str = str.slice(startIdx, endIdx + 1);
  } else {
    str = str.slice(startIdx);
  }

  return str.trim();
}

export function sanitizeAndParseJson<T>(raw: string, fallback: T): T {
  const jsonStr = extractJsonFromText(raw);
  if (!jsonStr) return fallback;

  try {
    return JSON.parse(jsonStr) as T;
  } catch {}

  try {
    let cleaned = stripJsonComments(jsonStr);
    cleaned = fixPythonLiterals(cleaned);
    cleaned = escapeRawNewlinesInStrings(cleaned);
    cleaned = escapeInnerQuotes(cleaned);
    cleaned = cleaned.replace(/,\s*([\]}])/g, '$1');
    return JSON.parse(cleaned) as T;
  } catch {}

  try {
    let repaired = stripJsonComments(jsonStr);
    repaired = fixPythonLiterals(repaired);
    repaired = escapeRawNewlinesInStrings(repaired);
    repaired = escapeInnerQuotes(repaired);
    repaired = repaired.replace(/,\s*([\]}])/g, '$1');
    repaired = repairUnclosedJson(repaired);
    return JSON.parse(repaired) as T;
  } catch {}

  try {
    let singleQuoted = jsonStr.replace(/'/g, '"');
    singleQuoted = stripJsonComments(singleQuoted);
    singleQuoted = fixPythonLiterals(singleQuoted);
    singleQuoted = escapeRawNewlinesInStrings(singleQuoted);
    singleQuoted = escapeInnerQuotes(singleQuoted);
    singleQuoted = singleQuoted.replace(/,\s*([\]}])/g, '$1');
    singleQuoted = repairUnclosedJson(singleQuoted);
    return JSON.parse(singleQuoted) as T;
  } catch {
    return fallback;
  }
}
export function parseCharacterResponse(raw: string): AiStudioCharacterDraft | null {
  let parsed = sanitizeAndParseJson<any>(raw, null);
  if (!parsed || typeof parsed !== 'object') return null;
  if (parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)) {
    parsed = parsed.data;
  }
  const name = String(parsed.name || parsed.char_name || parsed.character_name || parsed.title || '').trim();
  if (!name) return null;
  const tagline = String(parsed.tagline || parsed.short_description || parsed.summary || parsed.headline || '').trim();
  const description = String(parsed.description || parsed.desc || parsed.char_persona || parsed.persona || parsed.character_description || '').trim();
  const personality = String(parsed.personality || parsed.traits || parsed.char_personality || '').trim();
  const scenario = String(parsed.scenario || parsed.setting || parsed.world_scenario || parsed.context || '').trim();
  const first_message = String(parsed.first_message || parsed.first_mes || parsed.greeting || parsed.initial_message || parsed.intro || '').trim();
  const altRaw = parsed.alternate_greetings ?? parsed.alt_greetings ?? parsed.alternate_first_messages ?? parsed.greetings ?? [];
  const alternate_greetings = Array.isArray(altRaw)
    ? altRaw.map(String).map((s: string) => s.trim()).filter(Boolean)
    : typeof altRaw === 'string' && altRaw.trim()
    ? [altRaw.trim()]
    : [];
  const example_messages = String(parsed.example_messages || parsed.mes_example || parsed.example_dialogue || parsed.dialogue_examples || '').trim();
  const creator_notes = String(parsed.creator_notes || parsed.creator_comment || parsed.system_notes || parsed.notes || '').trim();
  const tagsRaw = parsed.tags ?? parsed.tag_list ?? parsed.keywords ?? parsed.genres ?? [];
  const tags = Array.isArray(tagsRaw)
    ? tagsRaw.map(String).map((s: string) => s.trim().replace(/^#/, '')).filter(Boolean)
    : typeof tagsRaw === 'string'
    ? tagsRaw.split(',').map((s: string) => s.trim().replace(/^#/, '')).filter(Boolean)
    : [];
  const system_prompt = String(parsed.system_prompt || parsed.system_directive || parsed.main_prompt || 'Standard RP').trim();
  const avatar_prompt = String(parsed.avatar_prompt || parsed.image_prompt || parsed.art_prompt || parsed.visual_prompt || '').trim();
  const varsRaw = Array.isArray(parsed.variables)
    ? parsed.variables
    : Array.isArray(parsed.vars)
    ? parsed.vars
    : Array.isArray(parsed.attributes)
    ? parsed.attributes
    : [];
  const variables: AiStudioVar[] = varsRaw.map((v: any, idx: number) => ({
    id: String(v.id || v.name || `var_${idx + 1}`).trim(),
    name: String(v.name || `var_${idx + 1}`).trim(),
    type: v.type || 'float',
    value: v.value !== undefined ? v.value : 5.0,
    min: typeof v.min === 'number' ? v.min : undefined,
    max: typeof v.max === 'number' ? v.max : undefined,
    step: typeof v.step === 'number' ? v.step : undefined,
    options: Array.isArray(v.options) ? v.options.map(String) : undefined,
    category: v.category || 'general',
    owner: v.owner || 'character',
    prompt_template: String(v.prompt_template || '').trim(),
  }));

  return {
    name,
    tagline,
    description,
    personality,
    scenario,
    first_message,
    alternate_greetings,
    example_messages,
    creator_notes,
    tags,
    system_prompt,
    avatar_prompt,
    variables,
  };
}

export function parseLorebookResponse(raw: string): AiStudioLorebookDraft | null {
  const parsed = sanitizeAndParseJson<any>(raw, null);
  if (!parsed || typeof parsed !== 'object') return null;

  const bookName = String(parsed.bookName || parsed.book_name || parsed.name || parsed.title || parsed.world_name || '').trim();
  if (!bookName) return null;

  const entriesRaw = Array.isArray(parsed.entries)
    ? parsed.entries
    : Array.isArray(parsed.items)
    ? parsed.items
    : Array.isArray(parsed.lore_entries)
    ? parsed.lore_entries
    : Array.isArray(parsed.records)
    ? parsed.records
    : [];

  const entries: AiStudioLorebookEntryDraft[] = entriesRaw.map((e: any, idx: number) => {
    let keys: string[] = [];
    const rawKeys = e.keys ?? e.key ?? e.keywords ?? e.triggers ?? [];
    if (Array.isArray(rawKeys)) {
      keys = rawKeys.map(String).map((k: string) => k.trim()).filter(Boolean);
    } else if (typeof rawKeys === 'string') {
      keys = rawKeys.split(',').map((k: string) => k.trim()).filter(Boolean);
    }

    let exclude_keys: string[] = [];
    const rawExclude = e.exclude_keys ?? e.exclude_key ?? e.excludeKeys ?? e.negative_keys ?? [];
    if (Array.isArray(rawExclude)) {
      exclude_keys = rawExclude.map(String).map((k: string) => k.trim()).filter(Boolean);
    } else if (typeof rawExclude === 'string') {
      exclude_keys = rawExclude.split(',').map((k: string) => k.trim()).filter(Boolean);
    }

    const name = String(e.name || e.title || e.comment || e.entry_name || e.label || `Entry ${idx + 1}`).trim();
    const content = String(e.content || e.text || e.description || e.body || e.lore || '').trim();

    return {
      id: String(e.id || `entry_${idx + 1}`),
      name,
      keys,
      exclude_keys,
      content,
      category: String(e.category || 'General'),
      order: typeof e.order === 'number' ? e.order : 100 + idx * 10,
      enabled: e.enabled !== false,
      constant: Boolean(e.constant),
      probability: typeof e.probability === 'number' ? e.probability : 100,
    };
  });

  return {
    bookName,
    description: String(parsed.description || parsed.desc || parsed.summary || '').trim(),
    categories: Array.isArray(parsed.categories)
      ? parsed.categories.map(String)
      : Array.isArray(parsed.category_list)
      ? parsed.category_list.map(String)
      : ['General'],
    entries,
  };
}

export function parseStageResponse(raw: string): AiStudioStageDraft | null {
  const parsed = sanitizeAndParseJson<any>(raw, null);
  if (!parsed || typeof parsed !== 'object') return null;

  const title = String(parsed.title || parsed.name || parsed.scene_title || parsed.adventure_title || '').trim();
  if (!title) return null;

  const choicesRaw = Array.isArray(parsed.choices)
    ? parsed.choices
    : Array.isArray(parsed.options)
    ? parsed.options
    : Array.isArray(parsed.actions)
    ? parsed.actions
    : [];
  const choices: AiStudioStageChoiceDraft[] = choicesRaw.map((c: any, idx: number) => {
    const text = String(c.text || c.action || c.choice || '').trim();
    const prompt =
      typeof c.prompt === 'string' && c.prompt.trim()
        ? c.prompt.trim()
        : typeof c.player_action === 'string' && c.player_action.trim()
        ? c.player_action.trim()
        : text;
    return {
      id: String(c.id || `choice_${idx + 1}`),
      text,
      prompt,
      actionType: c.actionType || c.action_type || 'action',
      dc: typeof c.dc === 'number' ? c.dc : undefined,
      skill: typeof c.skill === 'string' ? c.skill : undefined,
    };
  });

  const clocksRaw = Array.isArray(parsed.clocks)
    ? parsed.clocks
    : Array.isArray(parsed.progress_clocks)
    ? parsed.progress_clocks
    : Array.isArray(parsed.timers)
    ? parsed.timers
    : [];
  const clocks: AiStudioStageClockDraft[] = clocksRaw.map((cl: any, idx: number) => ({
    id: String(cl.id || `clock_${idx + 1}`),
    name: String(cl.name || cl.title || `Clock ${idx + 1}`),
    maxSegments: typeof cl.maxSegments === 'number' ? cl.maxSegments : typeof cl.max_segments === 'number' ? cl.max_segments : 4,
    currentSegments: typeof cl.currentSegments === 'number' ? cl.currentSegments : typeof cl.current_segments === 'number' ? cl.current_segments : 0,
    triggerCondition: String(cl.triggerCondition || cl.trigger_condition || cl.trigger || ''),
  }));

  const questsRaw = Array.isArray(parsed.quests)
    ? parsed.quests
    : Array.isArray(parsed.objectives)
    ? parsed.objectives
    : Array.isArray(parsed.goals)
    ? parsed.goals
    : [];
  const quests: AiStudioStageQuestDraft[] = questsRaw.map((q: any, idx: number) => ({
    id: String(q.id || `quest_${idx + 1}`),
    name: String(q.name || q.title || `Quest ${idx + 1}`),
    description: String(q.description || q.desc || ''),
    reward: q.reward ? String(q.reward) : undefined,
    required: q.required !== false,
  }));

  const npcsRaw = Array.isArray(parsed.npcs)
    ? parsed.npcs
    : Array.isArray(parsed.characters)
    ? parsed.characters
    : Array.isArray(parsed.actors)
    ? parsed.actors
    : [];
  const npcs: AiStudioStageNpcDraft[] = npcsRaw.map((n: any, idx: number) => ({
    id: String(n.id || `npc_${idx + 1}`),
    name: String(n.name || `NPC ${idx + 1}`),
    role: String(n.role || n.occupation || ''),
    personality: String(n.personality || n.traits || ''),
    brief: String(n.brief || n.description || n.desc || ''),
  }));

  const factionsRaw = Array.isArray(parsed.factions)
    ? parsed.factions
    : Array.isArray(parsed.organizations)
    ? parsed.organizations
    : [];
  const factions: AiStudioStageFactionDraft[] = factionsRaw.map((f: any, idx: number) => ({
    id: String(f.id || `faction_${idx + 1}`),
    name: String(f.name || `Faction ${idx + 1}`),
    description: String(f.description || f.desc || ''),
    reputation: Number.isFinite(Number(f.reputation)) ? Number(f.reputation) : 0,
    icon: f.icon ? String(f.icon) : undefined,
    color: f.color ? String(f.color) : undefined,
    leader: f.leader ? String(f.leader) : undefined,
    headquarters: f.headquarters ? String(f.headquarters) : undefined,
    ideology: typeof f.ideology === 'string' && f.ideology.trim() ? f.ideology.trim().slice(0, 500) : undefined,
    perks: Array.isArray(f.perks) ? f.perks.map(String) : [],
    penalties: Array.isArray(f.penalties) ? f.penalties.map(String) : [],
  }));

  const abilitiesRaw = Array.isArray(parsed.abilities)
    ? parsed.abilities
    : Array.isArray(parsed.skills)
    ? parsed.skills
    : [];
  const abilities: AiStudioStageAbilityDraft[] = abilitiesRaw.map((a: any, idx: number) => ({
    id: String(a.id || `ability_${idx + 1}`),
    name: String(a.name || `Ability ${idx + 1}`),
    description: String(a.description || a.desc || ''),
    category: String(a.category || 'combat'),
    cooldownTurns: Number(a.cooldownTurns ?? a.cooldown ?? 0) || 0,
    effectType: a.effectType || a.effect_type,
    effectValue: a.effectValue ?? a.effect_value,
    effectTarget: a.effectTarget || a.effect_target ? String(a.effectTarget || a.effect_target).slice(0, 40) : undefined,
    costType: a.costType || a.cost_type,
    costHp: Number.isFinite(Number(a.costHp ?? (a.cost && (a.cost as any).hp))) && Number(a.costHp ?? (a.cost as any).hp) > 0 ? Math.round(Number(a.costHp ?? (a.cost as any).hp)) : undefined,
    costGold: Number.isFinite(Number(a.costGold ?? (a.cost && (a.cost as any).gold))) && Number(a.costGold ?? (a.cost as any).gold) > 0 ? Math.round(Number(a.costGold ?? (a.cost as any).gold)) : undefined,
    tags: Array.isArray(a.tags) ? a.tags.map(String) : [],
  }));

  const locationsRaw = Array.isArray(parsed.locations)
    ? parsed.locations
    : Array.isArray(parsed.location_map)
    ? parsed.location_map
    : Array.isArray(parsed.zones)
    ? parsed.zones
    : [];
  const locations: AiStudioStageLocationDraft[] = locationsRaw.map((l: any, idx: number) => ({
    name: String(l.name || `Zone ${idx + 1}`),
    description: l.description ? String(l.description) : undefined,
    tier: typeof l.tier === 'number' ? l.tier : undefined,
    alertLevel: l.alertLevel || l.alert_level || 'normal',
    controllingFaction: l.controllingFaction || l.controlling_faction || undefined,
    connectedZoneIds: Array.isArray(l.connectedZoneIds ?? l.connected_zones ?? l.connections)
      ? (l.connectedZoneIds ?? l.connected_zones ?? l.connections).map((c: any) => typeof c === 'string' ? c : String(c?.targetZoneId || c?.name || '')).filter(Boolean)
      : [],
  }));

  const resourcesRaw = Array.isArray(parsed.customResources)
    ? parsed.customResources
    : Array.isArray(parsed.resource_definitions)
    ? parsed.resource_definitions
    : Array.isArray(parsed.resources)
    ? parsed.resources
    : [];
  const customResources: AiStudioStageResourceDraft[] = resourcesRaw.map((r: any, idx: number) => ({
    id: String(r.id || `res_${idx + 1}`),
    name: String(r.name || `Tracker ${idx + 1}`),
    value: Number(r.value ?? r.initialValue ?? 0) || 0,
    min: Number(r.min ?? 0) || 0,
    max: Number(r.max ?? 100) || 100,
    icon: r.icon ? String(r.icon) : undefined,
    color: r.color ? String(r.color) : undefined,
  }));

  return {
    title,
    description: String(parsed.description || parsed.desc || parsed.summary || '').trim(),
    startingLocation: String(parsed.startingLocation || parsed.starting_location || parsed.location || parsed.scene_location || '').trim(),
    backdropPrompt: String(parsed.backdropPrompt || parsed.backdrop_prompt || parsed.art_prompt || parsed.image_prompt || '').trim(),
    gmNarration: String(parsed.gmNarration || parsed.gm_narration || parsed.narration || parsed.first_narration || parsed.intro || '').trim(),
    worldContext: parsed.worldContext || parsed.world_context ? String(parsed.worldContext || parsed.world_context).trim() : undefined,
    genre: parsed.genre ? String(parsed.genre).trim() : undefined,
    ruleset: parsed.ruleset ? String(parsed.ruleset).trim() : undefined,
    difficulty: parsed.difficulty ? String(parsed.difficulty).trim() : undefined,
    soloMode: Boolean(parsed.soloMode ?? parsed.solo_mode),
    choices,
    clocks,
    quests,
    npcs,
    factions: factions.length > 0 ? factions : undefined,
    abilities: abilities.length > 0 ? abilities : undefined,
    locations: locations.length > 0 ? locations : undefined,
    customResources: customResources.length > 0 ? customResources : undefined,
  };
}


export interface StageDraftSceneFields {
  clocks: Array<{ id: string; name: string; segments: number; filled: number; description: string; is_active: boolean }>;
  quests: Array<{ id: string; title: string; description: string; status: 'active'; reward?: { gold?: number } }>;
  npcs: Array<{ id: string; name: string; archetype: string; personality: string; position: string; brief: string; active: boolean; notes: string[] }>;
  factions: Array<{ id: string; name: string; description: string; reputation: number; icon: string; color: string; leader?: string; headquarters?: string; ideology?: string; perks: string[]; penalties: string[] }>;
  abilities: Array<{ id: string; name: string; description: string; category: AbilityCategory; cooldownTurns: number; effectType?: AbilityEffectType; effectValue?: number | string; effectTarget?: AbilityTargetType; costType: AbilityCostType; cost?: { hp?: number; gold?: number }; tags: string[]; unlocked: boolean }>;
  locations: Array<{ name: string; keys: string[]; description?: string; tier?: number; alertLevel: string; controllingFaction?: string; connectedZoneIds: string[] }>;
  trackers: Array<{ id: string; name: string; value: number; min: number; max: number; icon?: string; color?: string }>;

  beats: Array<{ id: string; text: string; title: string; kind: 'discovery' | 'encounter' | 'quiet' | 'turn'; condition?: string; status: 'active'; auto: false }>;
  backdropPrompt: string;
  difficulty: 'easy' | 'normal' | 'hard' | 'deadly';
}

function mapChoiceToBeatKind(actionType: string): 'discovery' | 'encounter' | 'quiet' | 'turn' {
  switch ((actionType || '').toLowerCase()) {
    case 'investigate': return 'discovery';
    case 'dialogue': return 'quiet';
    case 'skill_check': return 'turn';
    default: return 'encounter';
  }
}

export function normalizeStageDifficulty(raw: unknown): 'easy' | 'normal' | 'hard' | 'deadly' {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === 'easy') return 'easy';
  if (v === 'hard') return 'hard';
  if (v === 'deadly') return 'deadly';
  return 'normal';
}





export function buildSceneFieldsFromStageDraft(
  draft: AiStudioStageDraft,
  stageDifficulty?: string,
): StageDraftSceneFields {
  const clocks = draft.clocks.map((c) => ({
    id: c.id,
    name: c.name,
    segments: c.maxSegments,
    filled: c.currentSegments,
    description: c.triggerCondition,
    is_active: true as const,
  }));
  const quests = draft.quests.map((q) => {
    const rewardText = q.reward ? `\n(Reward: ${q.reward})` : '';
    const optionalText = q.required === false ? '\n(Optional)' : '';
    let reward: { gold?: number } | undefined;
    if (q.reward) {
      const goldMatch = q.reward.match(/(\d[\d\s]*)\s*gold/i);
      if (goldMatch) {
        const gold = Math.max(0, Math.min(99999, parseInt(goldMatch[1].replace(/\s+/g, ''), 10) || 0));
        if (gold > 0) reward = { gold };
      }
    }
    return {
      id: q.id,
      title: q.name,
      description: `${q.description}${rewardText}${optionalText}`,
      status: 'active' as const,
      reward,
    };
  });
  const npcs = draft.npcs.map((n) => ({
    id: n.id,
    name: n.name,
    archetype: n.role,
    personality: n.personality,
    position: n.brief || draft.startingLocation,
    brief: n.brief,
    active: true as const,
    notes: n.brief ? [n.brief] : [],
  }));
  const factions = (draft.factions || []).map((f) => ({
    id: f.id,
    name: f.name,
    description: f.description,
    reputation: f.reputation ?? 0,
    icon: f.icon || '🛡️',
    color: f.color || '#38bdf8',
    leader: f.leader,
    headquarters: f.headquarters,
    ideology: f.ideology,
    perks: f.perks || [],
    penalties: f.penalties || [],
  }));
  const abilities = (draft.abilities || []).map((a) => {
    const costHp = typeof a.costHp === 'number' && a.costHp > 0 ? Math.round(a.costHp) : undefined;
    const costGold = typeof a.costGold === 'number' && a.costGold > 0 ? Math.round(a.costGold) : undefined;
    const cost = costHp || costGold ? { hp: costHp, gold: costGold } : undefined;
    const validCostTypes: AbilityCostType[] = ['none', 'hp', 'gold', 'tracker'];
    const costType: AbilityCostType = validCostTypes.includes(String(a.costType) as AbilityCostType)
      ? (String(a.costType) as AbilityCostType)
      : cost ? (costHp ? 'hp' : 'gold') : 'none';
    const validEffectTypes: AbilityEffectType[] = ['heal_hp', 'damage', 'mod_tracker', 'apply_status', 'custom'];
    const effectType: AbilityEffectType | undefined = validEffectTypes.includes(String(a.effectType) as AbilityEffectType)
      ? (String(a.effectType) as AbilityEffectType)
      : undefined;
    const effectValue = typeof a.effectValue === 'number' || typeof a.effectValue === 'string' ? a.effectValue : undefined;
    const validTargets: AbilityTargetType[] = ['self', 'ally', 'enemy', 'all_enemies', 'area'];
    const effectTarget: AbilityTargetType | undefined = validTargets.includes(String(a.effectTarget) as AbilityTargetType)
      ? (String(a.effectTarget) as AbilityTargetType)
      : undefined;
    const validCategories: AbilityCategory[] = ['combat', 'magic', 'tech', 'social', 'stealth', 'survival', 'perk', 'custom'];
    const category: AbilityCategory = validCategories.includes(String(a.category).toLowerCase() as AbilityCategory)
      ? (String(a.category).toLowerCase() as AbilityCategory)
      : 'combat';
    return {
      id: a.id,
      name: a.name,
      description: a.description,
      category,
      cooldownTurns: a.cooldownTurns ?? 0,
      effectType,
      effectValue,
      effectTarget,
      costType,
      cost,
      tags: a.tags || [],
      unlocked: true as const,
    };
  });
  const locations = (draft.locations || []).map((l) => ({
    name: l.name,
    keys: [l.name.toLowerCase()],
    description: l.description,
    tier: l.tier,
    alertLevel: l.alertLevel || 'normal',
    controllingFaction: l.controllingFaction,
    connectedZoneIds: l.connectedZoneIds || [],
  }));
  const trackers = (draft.customResources || []).map((r) => ({
    id: r.id,
    name: r.name,
    value: r.value ?? 0,
    min: r.min ?? 0,
    max: r.max ?? 100,
    icon: r.icon,
    color: r.color,
  }));
  const beats = draft.choices.map((c, idx) => {
    const checkBits: string[] = [];
    if (c.skill) checkBits.push(`Check: ${c.skill}`);
    if (typeof c.dc === 'number') checkBits.push(`DC ${c.dc}`);
    return {
      id: `beat_${c.id || `choice_${idx + 1}`}`,
      text: c.prompt || c.text,
      title: (c.text || c.prompt || `Choice ${idx + 1}`).slice(0, 80),
      kind: mapChoiceToBeatKind(c.actionType),
      condition: checkBits.length > 0 ? checkBits.join(' ') : undefined,
      status: 'active' as const,
      auto: false as const,
    };
  });
  return {
    clocks,
    quests,
    npcs,
    factions,
    abilities,
    locations,
    trackers,
    beats,
    backdropPrompt: draft.backdropPrompt || '',
    difficulty: normalizeStageDifficulty(stageDifficulty ?? (draft as { difficulty?: string }).difficulty),
  };
}


export function createFrameBatcher(  commit: () => void,
  schedule: (cb: () => void) => number,
  cancel: (handle: number) => void,
): {
  push: () => void;
  flush: () => void;
  pending: () => boolean;
} {
  let handle = 0;
  let queued = false;

  function run() {
    handle = 0;
    queued = false;
    commit();
  }

  return {
    push() {
      queued = true;
      if (handle) return;
      handle = schedule(run);
    },
    flush() {
      if (handle) {
        cancel(handle);
        handle = 0;
      }
      if (queued) run();
    },
    pending() {
      return queued;
    },
  };
}
