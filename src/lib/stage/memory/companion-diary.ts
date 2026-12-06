import type { SoulStageScene, StageSessionState, CompanionDiaryEntry } from '../schema/contracts';
import { type ActorCardContext, stripPrivateEntries } from '../engine/actors';
import { bondValueFor, bondLabel } from '../prompt/sections';
import { stripReasoningForPrompt } from '../../utils/reasoning-tags';
export interface DiaryPromptResult {
  messages: Array<{ role: 'system' | 'user'; content: string }>;
  systemPrompt: string;
  userPrompt: string;
}
const MAX_DIARIES_LIMIT = 30;
export function buildCompanionDiaryPrompt(
  companionName: string,
  characterId: string,
  card: ActorCardContext | null | undefined,
  session: StageSessionState,
  scene: SoulStageScene,
  triggerReason = 'Reflecting on the recent journey',
): DiaryPromptResult {
  const bond = bondValueFor(session, companionName);
  const bondStr = `${bond > 0 ? '+' : ''}${bond} (${bondLabel(bond)})`;
  const location = session.worldState?.location || scene.starting_location || 'Camp';
  const timeOfDay = session.worldState?.timeOfDay || 'Night';

  const recentLines = stripPrivateEntries(session.chatLog || [])
    .filter((m) => m.author !== 'SYSTEM')
    .slice(-10)
    .map((m) => `${m.author}: ${m.text}`)
    .join('\n');

  const systemPrompt = [
    `### Role: In-Character Travel Journal of ${companionName}`,
    `You are writing a private, secret travel journal entry in the personal notebook of ${companionName}.`,
    'Write purely in the FIRST PERSON ("I", "me", "my") from the companion\'s authentic emotional perspective.',
    '',
    '### Directives for Diary Writing:',
    '1. Intimate & Honest: Express genuine emotional reactions that the character might not openly say out loud to the party leader.',
    '2. Personal Reflection: Reflect on recent dangers, battles, moral choices, discoveries, or quiet campfire moments.',
    '3. Dynamic Relationship: Reflect your current standing and feelings toward the Player / Party Leader (Hero). A positive bond brings warmth and trust; a neutral bond is observant and cautious; a negative bond brings friction, skepticism or doubt.',
    '4. Voice & Tone: Strictly follow your character personality, speech patterns, and background lore.',
    '5. Length: Exactly 1 to 2 evocative paragraphs.',
    '',
    '### JSON Output Schema:',
    'Respond ONLY with a valid JSON object matching this schema:',
    '{',
    '  "title": "Short evocative chapter title in scene language (e.g. \'Damp Stone & Lingering Doubts\')",',
    '  "mood": "hopeful|tense|exhausted|intrigued|affectionate|cautious",',
    '  "text": "1-2 paragraphs of heartfelt 1st-person private thoughts in scene language"',
    '}',
  ].join('\n');
  const cardBits: string[] = [];
  if (card?.description) cardBits.push(`Description: ${card.description.slice(0, 300)}`);
  if (card?.personality) cardBits.push(`Personality: ${card.personality.slice(0, 300)}`);
  if (card?.brief) cardBits.push(`Role: ${card.brief.slice(0, 200)}`);

  const userPrompt = [
    `Companion: ${companionName}`,
    cardBits.join('\n'),
    `Standing with Player: ${bondStr}`,
    `Current Setting: ${location} (${timeOfDay})`,
    `Journal Context Trigger: ${triggerReason}`,
    '',
    '### Recent Events & Conversation:',
    recentLines || 'No recent events.',
    '',
    '[Journal Directive]',
    `Write ${companionName}'s private journal entry for this moment.`,
  ].join('\n');

  return {
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    systemPrompt,
    userPrompt,
  };
}


export function parseDiaryOutput(
  raw: string,
  meta: {
    turn: number;
    characterId: string;
    authorName: string;
    location: string;
    timeOfDay: string;
  },
): CompanionDiaryEntry | null {
  if (!raw || typeof raw !== 'string') return null;

  try {
    let cleaned = stripReasoningForPrompt(raw).trim();
    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenceMatch) cleaned = fenceMatch[1].trim();

    const json = JSON.parse(cleaned);
    if (!json || typeof json !== 'object') return null;

    const title = typeof json.title === 'string' && json.title.trim() ? json.title.trim().slice(0, 100) : 'Travel Notes';
    const text = typeof json.text === 'string' && json.text.trim() ? json.text.trim().slice(0, 1200) : '';
    if (!text) return null;

    const validMoods = ['hopeful', 'tense', 'exhausted', 'intrigued', 'affectionate', 'cautious'] as const;
    const mood = validMoods.includes(json.mood) ? json.mood : 'intrigued';

    return {
      id: `diary_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      turn: meta.turn,
      characterId: meta.characterId,
      authorName: meta.authorName,
      location: meta.location,
      timeOfDay: meta.timeOfDay,
      title,
      text,
      mood,
      createdAt: Date.now(),
    };
  } catch {
    return null;
  }
}


export function addCompanionDiaryEntry(session: StageSessionState, entry: CompanionDiaryEntry): void {
  if (!entry) return;
  const list = session.companionDiaries || [];
  session.companionDiaries = [...list, entry].slice(-MAX_DIARIES_LIMIT);
  session.revision += 1;
}
