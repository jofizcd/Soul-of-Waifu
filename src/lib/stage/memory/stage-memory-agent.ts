import type { StageSessionState, SoulStageScene, Arc, Beat, BeatKind } from '../schema/contracts';
import { sendViaActiveProvider, type ProviderSettingsSnapshot } from '../../api/chat-client';
import { parseModelOutput } from '../../utils/chat-parsers';
import { MAX_FACTS_LIMIT, MAX_NPC_NOTES_LIMIT, MAX_SUMMARY_CHARS, SPINE_WINDOW } from '../schema/constants';
import { readWorldFacts } from '../schema/world-facts';
import { appLogger } from '../../utils/logger';
import { i18n } from '../../i18n/translations.svelte';
import { migrateBeatStatus, parseItemCondition } from '../engine/manual';
import { appendSpineBeat, beatChronicle, spineBeats, spineNeedsDraft } from '../engine/spine';
import { stripPrivateEntries } from '../engine/actors';
import {
  removeEpistemicBelief,
  upsertEpistemicBelief,
  type EpistemicSource,
  type EpistemicStance,
} from '../schema/epistemic';
export interface StageMemoryAgentOutput {
  summary?: string;
  atmosphere?: string;
  facts_upsert?: Array<{ key: string; value: string }>;
  facts_remove?: string[];
  npc_notes?: Array<{ name: string; note: string }>;
  belief_updates?: Array<{
    holder: string;
    subject: string;
    claim: string;
    source?: EpistemicSource;
    sourceActor?: string;
    stance?: EpistemicStance;
    confidence?: number;
  }>;
  belief_removals?: Array<{ holder?: string; subject: string }>;
}
let isAgentRunning = false;
let lastTriggeredTurn = 0;
let lastTriggeredSession = '';
let agentStartTime = 0;
const MEMORY_WINDOW = 15;
const MEMORY_TRIGGER_THRESHOLD = 16;
const AGENT_TIMEOUT_MS = 5 * 60 * 1000;
function ensureSessionBeats(session: StageSessionState, scene: SoulStageScene): Arc[] {
  const arcs = session.storyArcs || [];
  if (arcs.some((a) => (a?.beats || []).length > 0)) return arcs;
  const template = scene.beats || [];
  if (template.length === 0) return arcs;
  const seeded: Arc = {
    id: 'arc_beats',
    title: i18n.t.stage.storyBeats,
    description: '',
    beats: template.map(
      (b, idx): Beat => ({
        id: b.id || `beat_${idx}`,
        text: (b as any).text || (b as any).title || '',
        kind: (b as any).kind,
        condition: (b as any).condition,
        status: migrateBeatStatus((b as any).status),
        auto: !!(b as any).auto,
        reachedAt: (b as any).reachedAt,
      }),
    ),
  };
  session.storyArcs = [...arcs, seeded];
  return session.storyArcs;
}


export async function runStageMemoryAgent(
  scene: SoulStageScene,
  session: StageSessionState,
  providerSnapshot: ProviderSettingsSnapshot,
  options: { force?: boolean; onApplied?: () => void } = {},
): Promise<boolean> {
  if (isAgentRunning && agentStartTime > 0 && Date.now() - agentStartTime > AGENT_TIMEOUT_MS) {
    isAgentRunning = false;
  }

  const force = options.force === true;
  const sessionKey = `${scene.id || ''}:${(session as any)?.id || ''}`;
  if (lastTriggeredSession && lastTriggeredSession !== sessionKey) {

    lastTriggeredTurn = 0;
  }
  lastTriggeredSession = sessionKey;
  const uncompressedTurns = session.chatLog.length - (session.summary?.covered_until || 0);
  const turnsSinceLastRun = session.turnCounter - lastTriggeredTurn;

  const shouldRun = force || uncompressedTurns >= MEMORY_TRIGGER_THRESHOLD || turnsSinceLastRun >= 3;
  if (!shouldRun || isAgentRunning) return false;

  const capturedLogLength = session.chatLog.length;
  const capturedTurn = session.turnCounter;
  isAgentRunning = true;
  agentStartTime = Date.now();
  lastTriggeredTurn = capturedTurn;

  try {
    const chatLog = session.chatLog || [];
    const coveredStart = Math.max(
      0,
      Math.min(chatLog.length, Number(session.summary?.covered_until) || 0),
    );
    const windowEnd = Math.min(chatLog.length, coveredStart + MEMORY_WINDOW);
    const memoryWindow = chatLog.slice(coveredStart, windowEnd);
    const recentChat = stripPrivateEntries(memoryWindow)
      .filter((m) => m.author !== 'SYSTEM')
      .map((m) => `${m.author}: ${m.text}`)
      .join('\n');

    if (!recentChat.trim()) {
      if (windowEnd > coveredStart) {
        session.summary = {
          text: session.summary?.text || '',
          covered_until: windowEnd,
        };
        options.onApplied?.();
      }
      isAgentRunning = false;
      agentStartTime = 0;
      return false;
    }

    const currentFacts = readWorldFacts(session).map((f) => `${f.key}: ${f.value}`).join('; ');
    const sessionArcs = ensureSessionBeats(session, scene);
    const liveBeats = sessionArcs.flatMap((a) => a?.beats || []);
    const activeBeats = (liveBeats.length > 0 ? liveBeats : (scene.beats || []))
      .filter((b) => b.status === 'active')
      .map((b) => `[${b.id}] ${(b as any).text || (b as any).title}`)
      .join('; ');
    const npcs = (session.npcs || []).filter((n) => n.active).map((n) => n.name).join(', ');

    const systemPrompt = `You are the background chronicle and memory agent for an ongoing tabletop story.
Analyze the recent dialogue and output a clean JSON object containing world state updates.

Rules:
1. SUMMARY: Cumulative summary of the whole story so far (max 4-5 sentences, strictly in the primary language of the story). MERGE it with the "Existing Summary" you are given — keep every fact that is still true, do not restart the story from the recent turns.
2. ATMOSPHERE: Brief current sensory atmosphere (max 8 words, e.g. 'Tense, pouring rain, crackling campfire').
3. PERMANENT FACTS (facts_upsert): Record ONLY permanent, significant canon truths (identities, alliances, unlocked gates, discovered relics, bond_moment promises/confessions/plans made at camp). Campfire talk that names a want/fear/bond shift or a concrete next step IS permanent — record it as bond_moment:<name>. Do NOT record temporary physical actions or fleeting dialogue without meaning.
4. REMOVALS (facts_remove): Remove keys of facts that were directly contradicted or superseded.
5. NPC NOTES (npc_notes): Brief attitude or secret learned about an active NPC.
6. EPISTEMIC BELIEFS (belief_updates / belief_removals): Track WHO knows, believes, or falsely believes what when characters witness an event, hear a rumor, or are lied to. Use stance: "knows" (verified firsthand), "believes" (accepted from someone), "suspects" (uncertain hunch), or "false_belief" (sincerely believes something untrue).

Respond ONLY with a JSON object in this exact schema:
{
  "summary": "Concise cumulative summary of the whole story so far, merged with the existing summary (max 4-5 sentences, matching story language)",
  "atmosphere": "Brief current sensory atmosphere (max 8 words)",
  "facts_upsert": [{"key": "short_snake_case_key", "value": "crucial permanent fact"}],
  "facts_remove": ["obsolete_key"],
  "npc_notes": [{"name": "NPC Name", "note": "brief important observation or attitude"}],
  "belief_updates": [{"holder": "Character Name", "subject": "short_snake_case_key", "claim": "what this character thinks happened", "source": "witnessed|told|overheard|deduced|rumor", "sourceActor": "optional speaker name", "stance": "knows|believes|suspects|false_belief"}],
  "belief_removals": [{"holder": "Character Name", "subject": "short_snake_case_key"}]
}`;

    const userPrompt = `Recent turns:
${recentChat}

Current Facts: ${currentFacts || 'none'}
Story Beats: ${activeBeats || 'none'}
Active NPCs: ${npcs || 'none'}
Existing Summary: ${session.summary?.text || 'none'}`;

    const response = await sendViaActiveProvider(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ] as any,
      providerSnapshot,
      {
        sessionId: `sow_stage_${scene.id}_memory_agent`,
        onText: () => {},
        onThought: () => {},
      },
      {
        background: true,
        disableTools: true,


        overflowRecovery: {
          maxAttempts: 2,
          rebuild: (level: number) => {
            const shrink = level <= 1 ? 0.5 : 0.25;
            const keep = Math.max(4, Math.floor(MEMORY_WINDOW * shrink));
            const shorter = session.chatLog
              .filter((m) => m.author !== 'SYSTEM')
              .slice(-keep)
              .map((m) => `${m.author}: ${m.text}`)
              .join('\n');
            if (!shorter.trim()) return null;
            return [
              { role: 'system', content: systemPrompt },
              {
                role: 'user',
                content: `Recent turns:
${shorter}

Current Facts: ${currentFacts || 'none'}
Story Beats: ${activeBeats || 'none'}
Active NPCs: ${npcs || 'none'}
Existing Summary: ${session.summary?.text || 'none'}`,
              },
            ] as any;
          },
        },
      },
    );

    if (session.chatLog.length !== capturedLogLength || session.turnCounter !== capturedTurn) {
      appLogger.info('StageMemoryAgent', 'story advanced during generation, dropping update');
      return false;
    }

    const parsed = parseModelOutput(response?.text || '');
    const cleanJson = (parsed.cleanText || response?.text || '').trim();
    const jsonMatch = cleanJson.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return false;

    const data: StageMemoryAgentOutput = JSON.parse(jsonMatch[0]);

    if (data.summary && data.summary.trim()) {
      const manualPrefix = typeof session.summary?.manualText === 'string'
        ? session.summary.manualText.trim()
        : '';
      const generated = data.summary.trim().slice(0, MAX_SUMMARY_CHARS);
      session.summary = {
        text: (manualPrefix ? `${manualPrefix}\n\n${generated}` : generated).slice(0, MAX_SUMMARY_CHARS * 2),
        covered_until: windowEnd,
        manualText: manualPrefix || undefined,
      };
    }

    if (data.atmosphere && data.atmosphere.trim()) {
      session.worldState.atmosphere = data.atmosphere.trim().slice(0, 80);
    }

    const facts = readWorldFacts(session);
    session.worldFacts = facts;
    if (Array.isArray(data.facts_remove)) {
      for (const remKey of data.facts_remove) {
        const norm = (remKey || '').trim().toLowerCase();
        const idx = facts.findIndex((f) => f.key.toLowerCase() === norm);
        if (idx >= 0) facts.splice(idx, 1);
      }
    }
    if (Array.isArray(data.facts_upsert)) {
      for (const item of data.facts_upsert) {
        if (!item?.key || !item?.value) continue;
        const key = String(item.key).trim().slice(0, 40);
        const value = String(item.value).trim().slice(0, 200);
        const idx = facts.findIndex((f) => f.key.toLowerCase() === key.toLowerCase());
        if (idx >= 0) {
          facts[idx] = { key: facts[idx].key, value };
        } else {
          facts.push({ key, value });
        }
      }
      if (facts.length > MAX_FACTS_LIMIT) {
        facts.splice(0, facts.length - MAX_FACTS_LIMIT);
      }
    }

    if (Array.isArray(data.npc_notes)) {
      for (const noteItem of data.npc_notes) {
        if (!noteItem?.name || !noteItem?.note) continue;
        const npc = (session.npcs || []).find((n) => n.name.toLowerCase() === noteItem.name.toLowerCase());
        if (npc) {
          npc.notes = [...(npc.notes || []), String(noteItem.note).slice(0, 150)].slice(-MAX_NPC_NOTES_LIMIT);
        }
      }
    }


    if (Array.isArray(data.belief_removals)) {
      for (const rem of data.belief_removals) {
        if (!rem?.subject) continue;
        session.beliefs = removeEpistemicBelief(session.beliefs, rem.subject, rem.holder);
      }
    }
    if (Array.isArray(data.belief_updates)) {
      for (const b of data.belief_updates) {
        if (!b?.holder || !b?.subject || !b?.claim) continue;
        session.beliefs = upsertEpistemicBelief(session.beliefs, {
          holder: b.holder,
          subject: b.subject,
          claim: b.claim,
          source: b.source || 'witnessed',
          sourceActor: b.sourceActor,
          stance: b.stance || 'knows',
          turn: session.turnNumber,
          confidence: typeof b.confidence === 'number' ? b.confidence : b.stance === 'suspects' ? 0.5 : 0.9,
        });
      }
    }

    await maybeGrowBeats(session, scene, providerSnapshot, () => (
      session.chatLog.length !== capturedLogLength || session.turnCounter !== capturedTurn
    ));

    session.revision += 1;
    try {
      options.onApplied?.();
    } catch (err) {
      appLogger.warn('StageMemoryAgent', 'onApplied hook failed: ' + String(err));
    }
    return true;
  } catch (err) {
    appLogger.warn('StageMemoryAgent', 'run encountered error: ' + String(err));
    return false;
  } finally {
    isAgentRunning = false;
    agentStartTime = 0;
  }
}

interface DraftedChapter {
  title?: string;

  beats?: Array<{ text?: string; kind?: string; ref?: string; condition?: string }>;
}


async function maybeGrowBeats(
  session: StageSessionState,
  scene: SoulStageScene,
  providerSnapshot: ProviderSettingsSnapshot,
  isStale: () => boolean,
): Promise<void> {
  try {
    if (!spineNeedsDraft(session)) return;

    const openQuests = (session.activeQuests || [])
      .filter((q) => q.status === 'active')
      .slice(0, 5)
      .map((q) => `- ${q.title}${q.description ? `: ${q.description}` : ''}`)
      .join('\n');
    const tickingClocks = (session.activeClocks || [])
      .filter((c) => c.is_active !== false)
      .slice(0, 5)
      .map((c) => `- ${c.name}: ${c.filled}/${c.segments} filled`)
      .join('\n');
    const looseFacts = readWorldFacts(session)
      .slice(-6)
      .map((f) => `- ${f.key}: ${f.value}`)
      .join('\n');
    const passedBeats = beatChronicle(session)
      .slice(-3)
      .map((b) => `- ${b.text}`)
      .join('\n');
    const summary = (session.summary?.text || '').trim();
    if (!summary && !openQuests && !tickingClocks && !looseFacts) return;

    const missing = SPINE_WINDOW - spineBeats(session).length;
    const response = await sendViaActiveProvider(
      [
        {
          role: 'system',
          content: `You are the story planner for an ongoing tabletop campaign. Draft ${missing} upcoming story milestone(s) for the live session.
Every milestone MUST be a consequence of a thread that already exists, and MUST name that thread in "from".
Hard rules — breaking any of them means the draft is discarded:
  - NO new villains, MacGuffins, factions, artefacts or lore. Everything must already be on the page.
  - NO reboots or restarts: the story continues, it does not begin again.
  - Every beat MUST set "from" to "quest", "clock" or "fact" and quote that thread's existing name or key verbatim.
  - If a "condition" is given it MUST use only this grammar, referencing an existing thread:
      when quest "Exact Quest Title" done | active | failed
      when clock "Exact Clock Name" filled | resolved | active
      when fact some_existing_key exists | missing
      when turn above <number>
    If you cannot name an existing thread, return {"beats": []} instead of inventing one.
Respond ONLY with a JSON object in this exact schema:
{"beats": [{"text": "Concrete upcoming milestone", "kind": "discovery|encounter|revelation|turn|climax|quiet", "from": "quest|clock|fact", "ref": "verbatim existing thread name or key", "condition": "optional DSL condition"}]}`,
        },
        {
          role: 'user',
          content: `Story so far:\n${summary || '(no summary yet)'}\n\nOpen quests (use these verbatim as "ref"):\n${openQuests || 'none'}\n\nTicking clocks (use these verbatim as "ref"):\n${tickingClocks || 'none'}\n\nKnown facts (use these verbatim as "ref"):\n${looseFacts || 'none'}\n\nRecently passed milestones:\n${passedBeats || 'none'}`,
        },
      ] as any,
      providerSnapshot,
      {
        sessionId: `sow_stage_${scene.id}_beat_agent`,
        onText: () => {},
        onThought: () => {},
      },
      {
        background: true,
        disableTools: true,
      },
    );
    if (isStale()) {
      appLogger.info('StageMemoryAgent', 'story advanced during beat drafting, dropping chapter');
      return;
    }

    const parsed = parseModelOutput(response?.text || '');
    const cleanJson = (parsed.cleanText || response?.text || '').trim();
    const jsonMatch = cleanJson.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return;
    const data = JSON.parse(jsonMatch[0]) as DraftedChapter;
    const items = Array.isArray(data.beats) ? data.beats : [];

    const stamp = Date.now();
    let appended = 0;
    items.slice(0, missing).forEach((b, i) => {
      const text = typeof b?.text === 'string' ? b.text.trim().slice(0, 200) : '';
      if (!text) return;
      if (!b?.ref || typeof b.ref !== 'string' || !b.ref.trim()) return;
      const rawCond = typeof b.condition === 'string' ? b.condition.trim() : '';
      const condition = rawCond && parseItemCondition(rawCond) ? rawCond : undefined;
      const written = appendSpineBeat(session, text, b.kind as BeatKind, stamp, appended);
      if (condition) written.condition = condition;
      appended += 1;
    });
  } catch (err) {
    appLogger.warn('StageMemoryAgent', 'beat drafting failed: ' + String(err));
  }
}
