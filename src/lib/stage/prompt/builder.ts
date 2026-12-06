import type { SoulStageScene, StageSessionState, TurnMode } from '../schema/contracts';
import { assembleSharedStagePrefix, type SharedStagePrefix, type StagePromptBudget, type StagePromptBreakdown } from './sections';
import { countTokensHeuristic } from './budget';
import { buildNarratorPrompt, buildAbilityEchoPrompt } from '../agents/narrator-agent';
import { buildArbiterPrompt } from '../agents/arbiter-agent';
import { computeResponseReserve } from '../../core/context';
export { assembleSharedStagePrefix, type SharedStagePrefix, type StagePromptBudget, type StagePromptBreakdown };
export { buildNarratorPrompt, buildArbiterPrompt, buildAbilityEchoPrompt };
export interface AssembledPrompt {
  system: string;
  user: string;
  parts: {
    system: string;
    scene: string;
    world: string;
    lore: string;
    summary: string;
    recent: string;
    changes: string;
    turn: string;
  };
  estimatedTokens: {
    system: number;
    user: number;
    total: number;
  };
  breakdown: StagePromptBreakdown;
}
export function assembleStagePrompt(
  scene: SoulStageScene,
  session: StageSessionState,
  playerAction: string,
  mode: TurnMode = 'say',
  budget?: StagePromptBudget,
): AssembledPrompt {
  const narrator = buildNarratorPrompt(scene, session, playerAction, mode, budget);
  const shared = assembleSharedStagePrefix(scene, session, playerAction, mode, budget);
  const systemTokens = countTokensHeuristic(narrator.systemPrompt);
  const userTokens = countTokensHeuristic(narrator.userPrompt);
  return {
    system: narrator.systemPrompt,
    user: narrator.userPrompt,
    parts: {
      system: shared.systemPrefix,
      scene: shared.parts.scene,
      world: `${shared.parts.cast}\n\n${shared.parts.hero}`,
      lore: shared.parts.lore,
      summary: shared.parts.summary,
      recent: shared.parts.history,
      changes: shared.parts.changes,
      turn: shared.parts.playerTurn,
    },
    estimatedTokens: {
      system: systemTokens,
      user: userTokens,
      total: systemTokens + userTokens,
    },
    breakdown: shared.breakdown,
  };
}

export function buildGmPrompt(
  scene: SoulStageScene,
  session: StageSessionState,
  playerAction: string,
  mode: TurnMode = 'say',
  budget?: StagePromptBudget,
): Array<{ role: 'system' | 'user'; content: string }> {
  return buildNarratorPrompt(scene, session, playerAction, mode, budget).messages;
}

export function buildStagePromptSections(
  scene: SoulStageScene,
  session: StageSessionState,
  playerAction: string = '',
  mode: TurnMode = 'say',
  budget?: StagePromptBudget,
): Array<{ id: string; title: string; tokens: number; content: string }> {
  const shared = assembleSharedStagePrefix(scene, session, playerAction, mode, budget);
  const p = shared.parts;

  const sections = [
    { id: 'system', title: 'System & World Context', content: shared.systemPrefix },
    { id: 'scene', title: 'Scene & Setting', content: p.scene },
    { id: 'world', title: 'Cast & Hero Condition', content: `${p.cast}\n\n${p.hero}` },
    { id: 'lore', title: 'Triggered Lore', content: p.lore },
    { id: 'summary', title: 'Story Chronicle', content: p.summary },
    { id: 'recent', title: 'Recent Conversation', content: p.history },
    { id: 'changes', title: 'Ledger & Changes', content: p.changes },
    { id: 'turn', title: 'Current Player Turn', content: p.playerTurn },
  ];

  return sections.map((s) => ({
    ...s,
    tokens: countTokensHeuristic(s.content),
  }));
}


export function stagePromptBudget(
  maxContext: number,
  maxOutputTokens: number,
): StagePromptBudget {
  return {
    maxContext,
    reserve: computeResponseReserve(maxContext, maxOutputTokens),
    counter: countTokensHeuristic,
  };
}
