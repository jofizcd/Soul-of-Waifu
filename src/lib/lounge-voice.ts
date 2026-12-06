import { ttsStore } from './stores/tts.svelte';
import { buildSpeakParams, normalizeTtsEngine } from './utils/tts-model-registry';
import { charactersStore } from './stores/characters.svelte';
export interface LoungeVoiceTurn {
  turnId: string;
  characterId: string;
  characterName: string;
  messageId: string;
  text: string;
  voiceOverride?: string;
}
const activeTurns = new Map<string, { cancelled: boolean }>();

function applyVoiceOverride(
  speak: ReturnType<typeof buildSpeakParams>,
  override?: string,
): ReturnType<typeof buildSpeakParams> {
  const raw = (override || '').trim();
  if (!raw) return speak;
  if (raw.includes('::')) {
    const [engRaw, voiceRaw] = raw.split('::');
    const engine = normalizeTtsEngine(engRaw);
    const voice = (voiceRaw || '').trim();
    if (engine !== 'Nothing' && voice) {
      return { ...speak, engine, voice };
    }
  }
  return {
    ...speak,
    engine: speak.engine === 'Nothing' ? 'Edge-TTS' : speak.engine,
    voice: raw,
  };
}

export async function speakLoungeTurn(turn: LoungeVoiceTurn): Promise<{ spoken: string; interrupted: boolean }> {
  const rec = { cancelled: false };
  activeTurns.set(turn.turnId, rec);
  try {
    const list: any[] = ((charactersStore as any).characters || []) as any[];
    const ch = list.find((c: any) => String(c.id || c.name) === String(turn.characterId) || String(c.name) === String(turn.characterName));
    const baseSpeak = buildSpeakParams({ ...(ch || {}), name: turn.characterName } as any);
    const speak = applyVoiceOverride(baseSpeak, turn.voiceOverride);
    const sentences = (turn.text || '').split(/(?<=[.!?…;:])/).map((s) => s.trim()).filter(Boolean).slice(0, 12);
    let spoken = '';
    for (const s of sentences) {
      if (rec.cancelled) return { spoken, interrupted: true };
      try {
        await ttsStore.speakMessage(turn.characterName, `${turn.messageId}_${spoken.length}`, s, { speak, persist: false } as any);
        spoken = (spoken + ' ' + s).trim();
      } catch {
        break;
      }
      if (rec.cancelled) return { spoken, interrupted: true };
      await new Promise((r) => setTimeout(r, 300 + Math.random() * 300));
    }
    return { spoken: spoken || turn.text, interrupted: false };
  } finally {
    activeTurns.delete(turn.turnId);
  }
}

export function cancelLoungeTurn(turnId: string) {
  const rec = activeTurns.get(turnId);
  if (rec) rec.cancelled = true;
  try { void ttsStore.stop(); } catch {}
}

export function cancelAllLoungeVoice() {
  for (const [, rec] of activeTurns) rec.cancelled = true;
  activeTurns.clear();
  try { void ttsStore.stop(); } catch {}
}
