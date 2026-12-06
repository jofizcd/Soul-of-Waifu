import type { SoulStageScene, StageSessionState, Arc, Beat, BeatKind } from '../schema/contracts';
import { readWorldFacts } from '../schema/world-facts';
import { stripReasoningForPrompt } from '../../utils/reasoning-tags';
import { computeTension } from '../engine/tension';
export interface DirectorPromptResult {
  messages: Array<{ role: 'system' | 'user'; content: string }>;
  systemPrompt: string;
  userPrompt: string;
}
export function buildDirectorPrompt(
  scene: SoulStageScene,
  session: StageSessionState,
): DirectorPromptResult {
  const summary = session.summary?.text || 'The adventure has just begun.';
  const facts = readWorldFacts(session).slice(-8).map((f) => `- ${f.key}: ${f.value}`).join('\n') || '- No major world facts established yet.';

  const reached = (session.beatChronicle || [])
    .slice(-6)
    .map((b) => `✓ [Turn ${b.reachedAt ?? '?'}] ${b.text}`)
    .join('\n') || 'None reached yet.';

  const openQuests = (session.activeQuests || [])
    .filter((q) => q.status === 'active')
    .map((q) => `- ${q.title}${q.description ? `: ${q.description}` : ''}`)
    .join('\n') || '- No active quests.';

  const clocks = (session.activeClocks || [])
    .filter((c) => c.is_active !== false)
    .map((c) => `- ${c.name} (${c.filled}/${c.segments} filled)`)
    .join('\n') || '- No ticking threat clocks.';

  const companions = Object.values(session.actors || {})
    .map((a) => `${a.displayName} (HP ${a.hp}/${a.maxHp}${a.brief ? `, ${a.brief.slice(0, 60)}` : ''})`)
    .join('; ') || 'Solo Hero';

  const tension = computeTension(session);
  const lastKinds = (session.beatChronicle || [])
    .slice(-3)
    .map((b) => b.kind || 'milestone')
    .join(', ') || 'none yet';
  const tensionLine = `Tension: ${tension.level}/100 (${tension.band}; ${tension.drivers.join('; ')}). Last reached beat kinds: ${lastKinds}.`;

  const systemPrompt = [
    '### Role: Tabletop RPG Narrative Spine Director',
    'You are the Master Story Director of an immersive tabletop roleplaying campaign.',
    'Your task is to analyze the story chronicle, canon facts, active quests, and current situation, and craft the NEXT dramatic Story Arc (Act or Episode) with 3 to 4 sequential milestone beats.',
    '',
  '### Principles of Dramatic Pacing (peaks need valleys):',
  '1. Continuity & Consequence: Build directly upon established facts, completed events, and companion relationships. Do NOT discard or ignore past events.',
  '2. Four-Beat Progression for the Arc (valleys included):',
  '   - Beat 1 (Recovery / Inciting Incident): If the previous arc ended in climax or confrontation, this beat MUST be "quiet": the party breathes, tends wounds, talks, buries the dead, counts the cost — but ALWAYS with one quiet hook (visitor, rumor, find, bond question) and one visible next step. Otherwise: a new discovery, clue, mysterious messenger, or consequence of the previous chapter.',
  '   - Beat 2 (Escalation / Hazard): Rising stakes, a difficult tactical/moral choice, a ticking clock, or an ambush/barrier.',
  '   - Beat 3 (Crisis / Midpoint Revelation): A shocking discovery, a pivotal secret revealed, or a high-stakes confrontation.',
  '   - Beat 4 (Climax / Chapter Resolution): Overcoming the central hurdle of this arc and establishing a bridge to the next horizon — then STOP: the next arc opens with quiet, never with another confrontation.',
  '   - FORBIDDEN: back-to-back confrontation/climax beats across the arc boundary. After a peak always comes a valley (max 2 turns, with a hook — never pure stillness).',
  '   - "quiet" is a full beat kind: slow it down, let the characters be people for a moment, no new threats, no ticking clocks advancing for drama — but stage domestic anchor + bond question + next-step hint.',
    '3. Concrete Milestones: Each beat must be a clear, observable narrative milestone (e.g. "The party breaches the inner sanctum and confronts the cultist leader", NOT vague advice like "The party does something interesting").',
    '4. Language Consistency: All milestone texts, title, and description MUST match the primary language of the story/adventure (e.g. Russian if the story is in Russian, English if in English).',
    '5. Condition DSL (Optional): You may add a causal trigger condition to beats that depend on state (e.g. `when quest "Tower" done`, `if clock "Ritual" filled`, `when fact "gate_open" exists`).',
    '',
    '### JSON Output Schema:',
    'Respond ONLY with a valid JSON object matching this schema:',
    '{',
    '  "title": "Act Title in scene language (e.g. \'Act II: The Shadows Deepen\')",',
    '  "description": "Short 1-2 sentence overview of this narrative chapter",',
    '  "beats": [',
    '    {',
    '      "text": "Concrete milestone description in the scene language",',
  '      "kind": "discovery|encounter|revelation|turn|climax|quiet (use encounter for confrontations, discovery for milestones)",',
    '      "condition": "optional causal condition DSL or omit"',
    '    }',
    '  ]',
    '}',
  ].join('\n');
  const userPrompt = [
    `Adventure: ${scene.title}`,
    `Genre & Tone: ${scene.genre || 'Dark Fantasy'} / ${scene.gm_tone || 'Immersive Tabletop'}`,
    `Current Location: ${session.worldState?.location || scene.starting_location || 'Unknown'} (${session.worldState?.timeOfDay || 'Day'})`,
    `Party Members: ${companions}`,
    '',
    '### Story Summary So Far:',
    summary,
    '',
    '### Reached Story Milestones (Chronicle):',
    reached,
    '',
    '### Campaign Pulse (obey it):',
    tensionLine,
    '',
    '### Established Canon Facts:',
    facts,
    '',
    '### Active Objectives & Danger Clocks:',
    openQuests,
    clocks,
    '',
    '[Director Directive]',
    'Draft the next 3-4 structured milestone beats for the ongoing story.',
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


export function parseDirectorOutput(raw: string, arcIndex = 1): Arc | null {
  if (!raw || typeof raw !== 'string') return null;

  try {
    let cleaned = stripReasoningForPrompt(raw).trim();
    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenceMatch) cleaned = fenceMatch[1].trim();

    const json = JSON.parse(cleaned);
    if (!json || typeof json !== 'object') return null;

    const title = typeof json.title === 'string' && json.title.trim() ? json.title.trim().slice(0, 100) : `Act ${arcIndex + 1}`;
    const description = typeof json.description === 'string' ? json.description.trim().slice(0, 300) : undefined;
    const rawBeats = Array.isArray(json.beats) ? json.beats : [];

    if (rawBeats.length === 0) return null;

    const beats: Beat[] = rawBeats
      .filter((b: any) => b && typeof b.text === 'string' && b.text.trim())
      .map((b: any, idx: number): Beat => {
        const text = String(b.text).trim().slice(0, 200);
        const rawKind = String(b.kind || '').trim().toLowerCase();

        const aliased = rawKind === 'milestone' ? 'discovery' : rawKind === 'confrontation' ? 'encounter' : rawKind;
      const kind: BeatKind = ['discovery', 'encounter', 'revelation', 'turn', 'climax', 'quiet'].includes(aliased)
        ? (aliased as BeatKind)
        : 'discovery';
        const condition = typeof b.condition === 'string' && b.condition.trim() ? b.condition.trim().slice(0, 120) : undefined;

        return {
          id: `arc_${Date.now()}_beat_${idx + 1}`,
          text,
          kind,
          condition,
          status: 'active',
          auto: true,
          act: arcIndex + 1,
        };
      });

    if (beats.length === 0) return null;

    return {
      id: `arc_director_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      description,
      beats,
    };
  } catch {
    return null;
  }
}
