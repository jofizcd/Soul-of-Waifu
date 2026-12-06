import type { SoulStageScene, StageSessionState } from '../schema/contracts';
import type { ShardChatMessage, ShardChatSession } from '../../types/contracts';
import { getCharacterShard, saveCharacterShard, isTauri } from '../../ipc';
import { charactersStore, getMirrorShard } from '../../stores/characters.svelte';
import { stripPrivateEntries } from '../engine/actors';
import { settingsStore } from '../../stores/settings.svelte';
import { updateAfterResponse } from '../../soul-memory-agent';
import { appLogger } from '../../utils/logger';
export function stageMirrorChatId(sceneId: string): string {
  const safe = String(sceneId || 'scene').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'scene';
  return `sow_stage_${safe}`;
}

function ensureMirrorSession(shard: any, chatId: string): ShardChatSession {
  if (!shard.chats) shard.chats = {};
  let s = shard.chats[chatId];
  if (!s || typeof s !== 'object') {
    s = {
      name: 'Soul Stage chronicle',
      created_at: new Date().toISOString(),
      current_emotion: 'neutral',
      summary_text: '',
      last_summarized_sequence: 0,
      chat_history: [],
      chat_content: {},
      variables_state: {},
    };
    shard.chats[chatId] = s;
  }
  if (!s.chat_content || typeof s.chat_content !== 'object') s.chat_content = {};
  return s as ShardChatSession;
}

function stageLogToShardMessage(m: any, seq: number): ShardChatMessage {
  return {
    message_id: `stage_${m.turn ?? 0}_${seq}_${Math.random().toString(36).slice(2, 6)}`,
    sequence_number: seq,
    author_name: m.is_user ? 'Player' : String(m.author || ''),
    is_user: !!m.is_user,
    current_variant_id: 'default',
    variants: [{ variant_id: 'default', text: String(m.text || '') }],
    timestamp: Date.now(),
  };
}

function resolveActorCharName(actor: any): string | null {
  const id = String(actor?.characterId || '').trim();
  if (!id) return null;
  try {
    const found =
      (charactersStore as any)?.characters?.find?.((c: any) => c.id === id || c.name === id) || null;
    if (found?.name) return found.name;
  } catch {}
  return id;
}







const mirrorQueues = new Map<string, Promise<unknown>>();

function nextMirrorSequence(mirror: ShardChatSession): number {
  let max = 0;
  for (const raw of Object.values(mirror.chat_content || {}) as any[]) {
    const n = Number(raw?.sequence_number);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max + 1;
}

async function mirrorStageChatToSoulMemoryNow(
  scene: SoulStageScene,
  session: StageSessionState,
  fromIndex: number,
): Promise<number> {
  if (!scene || !session || !isTauri()) return Math.max(0, fromIndex);
  if (settingsStore.modules?.enableSoulMemory === false) return Math.max(0, fromIndex);

  const log = session.chatLog || [];
  const end = log.length;
  const current = Number.isFinite(Number(session.soulMirrorCursor)) ? Number(session.soulMirrorCursor) : 0;
  const start = Math.max(0, Math.min(end, Math.max(fromIndex, current)));
  const fresh = stripPrivateEntries(log.slice(start, end)).filter(
    (m: any) => m && String(m.text || '').trim() && m.author !== 'SYSTEM',
  );
  if (fresh.length === 0) {
    session.soulMirrorCursor = end;
    return end;
  }

  const chatId = stageMirrorChatId((scene as any).id || 'scene');
  const actors = Object.values(session.actors || {}).filter((a) => a && !(a as any).down && !(a as any).left);
  for (const actor of actors) {
    const actorKey = (actor.displayName || '').trim().toLowerCase();
    const visibleFresh = fresh.filter((m: any) => {
      if (!Array.isArray(m.present_actors) || !actorKey) return true;
      return m.present_actors.some((p: string) => String(p).trim().toLowerCase() === actorKey);
    });
    if (visibleFresh.length === 0) continue;
    const charName = resolveActorCharName(actor);
    if (!charName) continue;
    try {
      const shard: any =
        getMirrorShard(charName) || (await getCharacterShard(charName).catch(() => null));
      if (!shard) continue;
      const mirror = ensureMirrorSession(shard, chatId);
      let seq = nextMirrorSequence(mirror);
      for (const m of visibleFresh as any[]) {
        const msg = stageLogToShardMessage(m, seq);
        mirror.chat_content[msg.message_id] = msg;
        seq += 1;
      }
      await saveCharacterShard(charName, shard);
    } catch (err) {
      appLogger.warn('Soul Stage', `mirror to Soul Memory failed for ${charName}: ${String((err as any)?.message || err).slice(0, 200)}`);
    }
  }
  session.soulMirrorCursor = end;
  return end;
}

export function mirrorStageChatToSoulMemory(
  scene: SoulStageScene,
  session: StageSessionState,
  fromIndex = 0,
): Promise<number> {
  const sceneKey = String((scene as any)?.id || 'scene');
  const previous = mirrorQueues.get(sceneKey) || Promise.resolve();
  const run = previous
    .catch(() => undefined)
    .then(() => mirrorStageChatToSoulMemoryNow(scene, session, fromIndex));
  mirrorQueues.set(sceneKey, run);
  return run.finally(() => {
    if (mirrorQueues.get(sceneKey) === run) mirrorQueues.delete(sceneKey);
  });
}





export async function runStageSoulMemoryAuto(
  scene: SoulStageScene,
  session: StageSessionState,
): Promise<void> {
  if (!scene || !session || !isTauri()) return;
  if (settingsStore.modules?.enableSoulMemory === false) return;
  const chatId = stageMirrorChatId((scene as any).id || 'scene');
  for (const actor of Object.values(session.actors || {})) {
    if (!actor || (actor as any).down || (actor as any).left) continue;
    if (String((actor as any).characterId || '').toLowerCase().startsWith('npc_')) continue;
    const charName = resolveActorCharName(actor as any);
    if (!charName) continue;
    try {
      await updateAfterResponse(charName, chatId);
    } catch (err) {
      appLogger.warn('Soul Stage', `auto Soul Memory failed for ${charName}: ${String((err as any)?.message || err).slice(0, 200)}`);
    }
  }
}
