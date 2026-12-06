import type { SoulStageScene, StageSessionState } from '../schema/contracts';
import { DEFAULT_STAGE_ATTRIBUTES } from '../engine/manual';

export interface IntentCheck {
  stat: string;
  dc?: number;
  dcWord?: 'easy' | 'normal' | 'hard';
  reason: string;
  stakes?: { success?: string; failure?: string };
}

export interface IntentPrompt {
  messages: Array<{ role: 'system' | 'user'; content: string }>;
  systemPrompt: string;
  userPrompt: string;
}

function heroStatNames(session: StageSessionState): string[] {
  const names = Object.keys(session.playerSkills || {}).filter((n) => n.trim());
  return names.length > 0 ? names.slice(0, 12) : [...DEFAULT_STAGE_ATTRIBUTES];
}

export function buildIntentCheckPrompt(
  scene: SoulStageScene,
  session: StageSessionState,
  action: string,
): IntentPrompt {
  const recent = (session.chatLog || [])
    .slice(-4)
    .map((m) => `${m.author}: ${String(m.text || '').slice(0, 220)}`)
    .join('\n');
  const systemPrompt = [
    '### Pre-flight Check Referee',
    'You decide ONLY whether the player action requires a dice check. You do not narrate, resolve, or describe consequences.',
    'Return a single JSON object:',
    '{"check":{"stat":"StatName","dcWord":"easy|normal|hard","reason":"short reason","stakes":{"success":"what success means","failure":"what failure means"}}}',
    'or {"check":null} when no roll is needed.',
    'Rules:',
    '- Ask for a check only when the action is uncertain, risky, contested, or consequential.',
    '- Never ask for a check for casual conversation, looking around, safe movement, or actions that are automatically successful.',
    '- Use ONLY one of the hero stat names listed below.',
    '- dcWord is easy, normal, or hard; do not invent numbers unless you are confident.',
    '- Keep reason and stakes to one short sentence each.',
    '- No markdown, no prose outside the JSON.',
    `Available hero stats: ${heroStatNames(session).join(', ')}.`,
    `Ruleset: ${scene.ruleset || 'd20'}. Difficulty: ${scene.difficulty || 'normal'}.`,
  ].join('\n');
  const userPrompt = [
    `Scene: ${scene.title || 'Untitled'} at ${session.worldState?.location || scene.starting_location || 'unknown'}.`,
    recent ? `Recent turns:\n${recent}` : '',
    `Player action: ${String(action || '').slice(0, 1200)}`,
    'Decide whether this exact action needs a check. JSON only.',
  ].filter(Boolean).join('\n\n');
  return {
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    systemPrompt,
    userPrompt,
  };
}

export function parseIntentCheck(raw: string): IntentCheck | null {
  const text = String(raw || '').trim();
  if (!text) return null;
  let jsonText = text;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced) jsonText = fenced[1].trim();
  const first = jsonText.indexOf('{');
  const last = jsonText.lastIndexOf('}');
  if (first >= 0 && last > first) jsonText = jsonText.slice(first, last + 1);
  try {
    const parsed = JSON.parse(jsonText);
    const rawCheck = parsed?.check;
    if (!rawCheck || typeof rawCheck !== 'object') return null;
    const stat = String(rawCheck.stat || '').trim().slice(0, 40);
    if (!stat) return null;
    const dcWord = ['easy', 'normal', 'hard'].includes(String(rawCheck.dcWord || '').toLowerCase())
      ? String(rawCheck.dcWord).toLowerCase() as IntentCheck['dcWord']
      : undefined;
    const dc = Number.isFinite(Number(rawCheck.dc))
      ? Math.max(2, Math.min(30, Math.round(Number(rawCheck.dc))))
      : undefined;
    const reason = String(rawCheck.reason || '').trim().slice(0, 200);
    const stakesRaw = rawCheck.stakes && typeof rawCheck.stakes === 'object' ? rawCheck.stakes : null;
    const stakes = stakesRaw
      ? {
          success: typeof stakesRaw.success === 'string' ? stakesRaw.success.trim().slice(0, 160) : undefined,
          failure: typeof stakesRaw.failure === 'string' ? stakesRaw.failure.trim().slice(0, 160) : undefined,
        }
      : undefined;
    return { stat, dc, dcWord, reason: reason || 'Uncertain action', stakes };
  } catch {
    return null;
  }
}
