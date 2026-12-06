import { invoke } from '@tauri-apps/api/core';
import type { SoulStageScene, StageSessionState } from '../schema/contracts';
import { isTauri } from '../../ipc';
import { charactersStore } from '../../stores/characters.svelte';
import { readWorldFacts } from '../schema/world-facts';
import { settingsStore } from '../../stores/settings.svelte';
import { appLogger } from '../../utils/logger';
import type { SoulMemoryRunResult } from '../../soul-memory-agent';
const STAGE_LOG_HEADING = '## SOUL STAGE EXPEDITION LOG';
const campaignMarker = (sceneId: string) => `[soul-stage:${sceneId}]`;



function stageTopicName(sceneId: string): string {


  const safe = `soul_stage_${sceneId || 'scene'}`.replace(/[^A-Za-z0-9 _-]/g, '_').trim();
  return safe || 'soul_stage';
}


function buildDigest(scene: SoulStageScene, session: StageSessionState, companionName: string): string {
  const lines: string[] = [];
  lines.push(`### ${scene.title || 'Soul Stage'} ${campaignMarker(scene.id)}`);
  lines.push(`- Turns played: ${session.turnCounter}`);
  lines.push(`- Final location: ${session.worldState.location} (${session.worldState.timeOfDay}${session.worldState.weather ? `, ${session.worldState.weather}` : ''})`);

  const ownActor = session.actors?.[companionName] || Object.values(session.actors || {}).find((a) => (a as any).displayName === companionName || a.characterId === companionName);
  const ownSummary = ownActor?.summary || '';
  lines.push(`- ${companionName}'s own record: ${ownSummary || 'no personal notes recorded'}`);

  const summary = typeof session.summary === 'string' ? session.summary : session.summary?.text || '';
  if (summary) lines.push(`- Chronicle: ${summary}`);

  const facts = readWorldFacts(session).slice(-12).map((f) => `${f.key}: ${f.value}`);
  if (facts.length > 0) lines.push(`- Facts learned: ${facts.join('; ')}`);

  const openClocks = (session.activeClocks || []).filter((c: any) => !c?.resolved).map((c: any) => c?.name).filter(Boolean);
  if (openClocks.length > 0) lines.push(`- Unresolved threats left behind: ${openClocks.join(', ')}`);

  const doneQuests = (session.activeQuests || []).filter((q: any) => q?.status === 'completed').map((q: any) => q?.title).filter(Boolean);
  if (doneQuests.length > 0) lines.push(`- Quests completed: ${doneQuests.join(', ')}`);

  const diaries = (session.companionDiaries || []).filter(
    (d) => d.authorName?.toLowerCase() === companionName.toLowerCase() || d.characterId === companionName,
  );
  if (diaries.length > 0) {
    lines.push(`\n#### Personal Travel Journal (${companionName}'s own words):`);
    for (const d of diaries.slice(-4)) {
      lines.push(`- **"${d.title}"** [Turn ${d.turn}, ${d.location} (${d.mood})]: ${d.text}`);
    }
  }

  return lines.join('\n');
}







export function buildStageDigest(
  scene: SoulStageScene,
  session: StageSessionState,
  companionName: string,
): string {
  return buildDigest(scene, session, companionName);
}

export interface StageTransferResult {
  status: SoulMemoryRunResult['status'];
  detail?: string;
  changes?: string[];
}








export async function transferSceneOutcomeToSoulMemory(
  scene: SoulStageScene,
  session: StageSessionState,
  companionName: string,
  chatId?: string,
): Promise<StageTransferResult> {
  const name = (companionName || '').trim();
  if (!scene || !session || !name) return { status: 'skipped', detail: 'no target' };
  const { applyStageDigestToCoreMemory } = await import('../../soul-memory-agent');
  return applyStageDigestToCoreMemory(name, chatId, buildDigest(scene, session, name), scene.title || '');
}









export async function syncPartyMemory(scene: SoulStageScene, session: StageSessionState): Promise<number> {
  if (!scene || !session) return 0;
  if (settingsStore.modules?.enableSoulMemory === false) return 0;
  if (!isTauri()) {
    appLogger.info('Soul Stage', 'Soul Memory sync skipped: no desktop storage available.');
    return 0;
  }

  const topicName = stageTopicName(scene.id);
  let synced = 0;
  const candidates: Array<{ name: string }> = [];
  for (const member of scene.party || []) {
    if (!member?.characterId) continue;
    const char = charactersStore.characters.find(
      (c) => c.id === member.characterId || c.name === member.characterId
    );
    if (char?.name) candidates.push({ name: char.name });
  }
  for (const [key, actor] of Object.entries(session.actors || {})) {
    const card = actor?.characterId
      ? charactersStore.characters.find(
          (c) => c.id === actor.characterId || c.name === actor.characterId
        )
      : undefined;
    const name = (card?.name || actor?.displayName || key || '').trim();
    if (name) candidates.push({ name });
  }

  const seen = new Set<string>();
  for (const { name } of candidates) {
    const seenKey = name.toLowerCase();
    if (seen.has(seenKey)) continue;
    seen.add(seenKey);

    const digest = buildDigest(scene, session, name);
    try {
      const content = `${STAGE_LOG_HEADING}\n\n${digest}\n`;
      await invoke('save_soul_memory_file', {
        charName: name,
        chatId: null,
        fileType: `topic:${topicName}`,
        content,
      });
      synced++;
    } catch (err) {
      appLogger.warn(
        'Soul Stage',
        `Soul Memory sync failed for ${name}: ${String((err as Error)?.message || err).slice(0, 200)}`
      );
    }
  }

  if (synced > 0) {
    appLogger.info('Soul Stage', `Campaign digest stored in Soul Memory for ${synced} companion(s).`);
  }
  return synced;
}
