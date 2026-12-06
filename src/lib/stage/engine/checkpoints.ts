import type { StageSessionState, StageCheckpoint } from '../schema/contracts';
import { MAX_CHECKPOINTS_RING } from '../schema/constants';
export function pushCheckpoint(session: StageSessionState): StageCheckpoint {
  const checkpoint: StageCheckpoint = {
    turn: session.turnNumber ?? session.turnCounter,
    timestamp: Date.now(),
    snapshot: {
      chatLog: JSON.parse(JSON.stringify(session.chatLog || [])),
      actors: JSON.parse(JSON.stringify(session.actors || {})),
      npcs: JSON.parse(JSON.stringify(session.npcs || [])),
      relations: JSON.parse(JSON.stringify(session.relations || [])),
      ledger: JSON.parse(JSON.stringify(session.ledger || [])),
      activeClocks: JSON.parse(JSON.stringify(session.activeClocks || [])),
      activeQuests: JSON.parse(JSON.stringify(session.activeQuests || [])),
      storyArcs: JSON.parse(JSON.stringify((session as any).storyArcs || [])),
      beatChronicle: JSON.parse(JSON.stringify((session as any).beatChronicle || [])),
      playerInventory: JSON.parse(JSON.stringify(session.playerInventory || [])),
      resources: { ...session.resources },
      customResources: JSON.parse(JSON.stringify(session.customResources || [])),
      trackers: { ...(session.trackers || {}) },
      playerStatuses: JSON.parse(JSON.stringify(session.playerStatuses || [])),
      playerSkills: { ...session.playerSkills },
      turnCounter: session.turnCounter,
    turnNumber: session.turnNumber ?? 0,
      turnMode: session.turnMode,
      worldState: { ...session.worldState },
      worldFacts: JSON.parse(JSON.stringify(session.worldFacts || [])),
      summary: JSON.parse(JSON.stringify(session.summary || { text: '', covered_until: 0 })),
      pendingChoices: JSON.parse(JSON.stringify(session.pendingChoices || [])),
      pendingCheck: session.pendingCheck ? JSON.parse(JSON.stringify(session.pendingCheck)) : null,
      campaignState: session.campaignState,
      announce_queue: [...(session.announce_queue || [])],
      metrics: { ...(session.metrics || {}) },
      stageMemory: session.stageMemory ? JSON.parse(JSON.stringify(session.stageMemory)) : undefined,
      factions: JSON.parse(JSON.stringify(session.factions || [])),
      abilities: JSON.parse(JSON.stringify(session.abilities || [])),
      threats: JSON.parse(JSON.stringify(session.threats || [])),
      titles: JSON.parse(JSON.stringify(session.titles || [])),
      beliefs: JSON.parse(JSON.stringify(session.beliefs || [])),
      soulMirrorCursor: session.soulMirrorCursor,
      lastCrisisResolvedTurn: session.lastCrisisResolvedTurn,
      appliedItemEffect: session.appliedItemEffect ? JSON.parse(JSON.stringify(session.appliedItemEffect)) : undefined,
      zoneGraph: session.zoneGraph ? JSON.parse(JSON.stringify(session.zoneGraph)) : undefined,
      factionLedger: JSON.parse(JSON.stringify(session.factionLedger || [])),
      companionDiaries: JSON.parse(JSON.stringify(session.companionDiaries || [])),
    },
  };
  const existing = session.checkpoints || [];
  session.checkpoints = [...existing, checkpoint].slice(-MAX_CHECKPOINTS_RING);
  return checkpoint;
}
