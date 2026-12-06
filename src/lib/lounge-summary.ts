import { sendSummary } from './api/chat-client';
import type { LlmMessage } from './utils/prompt-engine';
import { resolveParticipantProvider } from './lounge-provider';
import { getLoungeSummary, saveLoungeSummary } from './ipc';
import { chatStore } from './stores/chat.svelte';
import { charactersStore } from './stores/characters.svelte';
import { settingsStore } from './stores/settings.svelte';
import { isMessageVisibleTo } from './lounge-prompt';
import type { LoungeMessage, LoungeParticipant, SoulLoungeRoom } from './lounge-contracts';

const KEEP_LAST = 40;
const TRIGGER = 70;
const MIN_CHUNK = 10;
const MAX_SUMMARY_CHARS = 8000;

export interface LoungeSummaryEntry {
  text: string;
  coveredCount: number;
  coveredLastId?: string;
  updatedAt?: number;
}

export interface LoungeSummaryFile {
  schemaVersion: 2;
  byCharacter: Record<string, LoungeSummaryEntry>;
  legacyDiscarded?: boolean;
  updatedAt?: number;
}

const cache = new Map<string, LoungeSummaryFile>();
const loadedRooms = new Set<string>();
const pendingRefresh = new Set<string>();

function emptyEntry(): LoungeSummaryEntry {
  return { text: '', coveredCount: 0 };
}

function normalizeEntry(raw: any): LoungeSummaryEntry {
  return {
    text: typeof raw?.text === 'string' ? raw.text.trim() : '',
    coveredCount: Math.max(0, Number(raw?.coveredCount || 0)),
    coveredLastId: typeof raw?.coveredLastId === 'string' ? raw.coveredLastId : undefined,
    updatedAt: Number.isFinite(Number(raw?.updatedAt)) ? Number(raw.updatedAt) : undefined,
  };
}

function normalizeFile(raw: any): LoungeSummaryFile {
  if (raw && raw.schemaVersion === 2 && raw.byCharacter && typeof raw.byCharacter === 'object') {
    const byCharacter: Record<string, LoungeSummaryEntry> = {};
    for (const [id, entry] of Object.entries(raw.byCharacter)) {
      byCharacter[id] = normalizeEntry(entry);
    }
    return {
      schemaVersion: 2,
      byCharacter,
      legacyDiscarded: !!raw.legacyDiscarded,
      updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : undefined,
    };
  }
  const legacyHadContent = !!raw && (
    (typeof raw.text === 'string' && raw.text.trim().length > 0)
    || Number(raw.coveredCount || 0) > 0
    || typeof raw.coveredLastId === 'string'
  );
  return { schemaVersion: 2, byCharacter: {}, legacyDiscarded: legacyHadContent };
}

function fileFor(roomId: string): LoungeSummaryFile {
  let file = cache.get(roomId);
  if (!file) {
    file = { schemaVersion: 2, byCharacter: {} };
    cache.set(roomId, file);
    boundSummaryCache();
  }
  return file;
}

export async function loadLoungeSummaryCache(roomId: string): Promise<void> {
  if (loadedRooms.has(roomId)) return;
  try {
    const saved: any = await getLoungeSummary(roomId);
    cache.set(roomId, normalizeFile(saved));
    loadedRooms.add(roomId);
    boundSummaryCache();
  } catch {
    cache.set(roomId, { schemaVersion: 2, byCharacter: {} });
    loadedRooms.add(roomId);
  }
}

export function peekLoungeSummary(roomId: string, characterId: string): string {
  return fileFor(roomId).byCharacter[characterId]?.text || '';
}

export function peekLoungeSummaryMeta(
  roomId: string,
  characterId?: string,
): LoungeSummaryEntry {
  if (!characterId) return emptyEntry();
  return cache.get(roomId)?.byCharacter[characterId] || emptyEntry();
}

export function hasLegacySummary(roomId: string): boolean {
  return !!cache.get(roomId)?.legacyDiscarded;
}

export async function clearLoungeSummaries(roomId: string): Promise<void> {
  const file: LoungeSummaryFile = { schemaVersion: 2, byCharacter: {}, updatedAt: Date.now() };
  cache.set(roomId, file);
  loadedRooms.add(roomId);
  try { await saveLoungeSummary(roomId, file); } catch {}
}

export async function setLoungeSummaryOverride(
  roomId: string,
  characterId: string,
  text: string,
): Promise<void> {
  if (!characterId) return;
  const file = fileFor(roomId);
  const current = file.byCharacter[characterId] || emptyEntry();
  const clean = (text || '').trim().slice(0, MAX_SUMMARY_CHARS);
  file.byCharacter[characterId] = {
    text: clean,
    coveredCount: clean ? current.coveredCount : 0,
    coveredLastId: clean ? current.coveredLastId : undefined,
    updatedAt: Date.now(),
  };
  file.legacyDiscarded = false;
  file.updatedAt = Date.now();
  try { await saveLoungeSummary(roomId, file); } catch {}
}

export function visibleSummaryMessages(room: SoulLoungeRoom, messages: LoungeMessage[], participant: LoungeParticipant): LoungeMessage[] {
  return messages.filter((m) => {
    if (m.kind !== 'say' || m.stale || m.error) return false;
    if (!(m.content || '').trim() || /^\[?PASS\]?$/i.test((m.content || '').trim())) return false;
    return isMessageVisibleTo(m, participant.alias, participant);
  });
}

function providerForParticipant(room: SoulLoungeRoom, participant: LoungeParticipant): string {
  const global = (settingsStore as any).apiProviders?.activeProvider || 'Local LLM';
  let cardProvider: string | undefined;
  try {
    const list: any[] = (charactersStore as any).characters || [];
    const found = list.find((c: any) =>
      String(c.id || c.name) === String(participant.characterId)
      || String(c.name) === String(participant.snapshot?.name),
    );
    if (typeof found?.provider === 'string' && found.provider.trim()) cardProvider = found.provider.trim();
  } catch {}
  return resolveParticipantProvider(
    participant.providerOverride,
    cardProvider,
    participant.providerAtInvite,
    global,
    room.settings.localOnly,
  ).provider;
}

function coverageIndex(visible: LoungeMessage[], entry: LoungeSummaryEntry): number {
  let covered = Math.max(0, Number(entry.coveredCount || 0));
  if (entry.coveredLastId) {
    const idx = visible.findIndex((m) => m.id === entry.coveredLastId);
    if (idx >= 0) covered = idx + 1;
    else covered = 0;
  }
  return Math.min(covered, visible.length);
}

async function ensureSummaryFor(
  room: SoulLoungeRoom,
  messages: LoungeMessage[],
  participantId: string,
  timeoutMs: number,
): Promise<void> {
  const participant = room.participants.find((p) => p.characterId === participantId);
  if (!participant) return;
  const file = fileFor(room.id);
  const entry = file.byCharacter[participantId] || emptyEntry();
  const visible = visibleSummaryMessages(room, messages, participant);
  const covered = coverageIndex(visible, entry);
  if (visible.length - covered <= TRIGGER) return;
  const end = Math.max(covered, visible.length - KEEP_LAST);
  const chunk = visible.slice(covered, end);
  if (chunk.length < MIN_CHUNK) return;

  const provider = providerForParticipant(room, participant);
  const snapshot: any = chatStore.buildChatSnapshot(provider);
  snapshot.activeProvider = provider;
  const transcript = chunk
    .map((m) => `[${m.senderAlias}${m.visibleTo?.length ? ' (whisper)' : ''}]: ${(m.content || '').slice(0, 500)}`)
    .join('\n')
    .slice(0, 7000);
  const prior = entry.text ? `Previous personal recap:\n${entry.text}\n\n` : '';
  const llm: LlmMessage[] = [{
    role: 'user',
    content: `${prior}You are writing a private recap for ${participant.alias}, who personally witnessed the transcript below. It is not a shared room summary and must never be shown to another character. Summarize neutrally in third person, focusing on durable facts, agreements, conflicts, open threads, who addressed whom, and what ${participant.alias} knows. Do not invent anything, do not write dialogue, and do not include information that is absent from the transcript. Keep it under 20 sentences. Write in the SAME language as the transcript (Russian transcript → Russian recap).\n\n${transcript}`,
  }];

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => { try { ctrl.abort(); } catch {} }, Math.max(5_000, timeoutMs));
    let part = '';
    try {
      part = await sendSummary(llm, snapshot, ctrl.signal as any, { maxTokens: 900, temperature: 0.2 });
    } finally {
      clearTimeout(timer);
    }
    const text = (part || '').trim();
    if (!text) return;
    const merged = `${entry.text ? `${entry.text}\n` : ''}${text}`.trim();
    const nextCovered = end;
    file.byCharacter[participantId] = {
      text: merged.slice(-MAX_SUMMARY_CHARS),
      coveredCount: nextCovered,
      coveredLastId: nextCovered > 0 ? visible[nextCovered - 1]?.id : entry.coveredLastId,
      updatedAt: Date.now(),
    };
    file.legacyDiscarded = false;
    file.updatedAt = Date.now();
    try { await saveLoungeSummary(room.id, file); } catch {}
  } catch {}
}

export function refreshLoungeSummaryForParticipants(
  room: SoulLoungeRoom,
  messages: LoungeMessage[],
  participantIds: string[],
  timeoutMs = 60_000,
): void {
  const snapshot = messages.slice();
  for (const participantId of [...new Set(participantIds)]) {
    const key = `${room.id}:${participantId}`;
    if (pendingRefresh.has(key)) continue;
    pendingRefresh.add(key);
    void ensureSummaryFor(room, snapshot, participantId, timeoutMs)
      .finally(() => pendingRefresh.delete(key))
      .catch(() => {});
  }
}

export async function ensureLoungeSummaryFor(
  room: SoulLoungeRoom,
  messages: LoungeMessage[],
  participantId: string,
): Promise<string> {
  await ensureSummaryFor(room, messages, participantId, 60_000);
  return peekLoungeSummary(room.id, participantId);
}

export function dropLoungeSummaryCache(roomId: string): void {
  cache.delete(roomId);
  loadedRooms.delete(roomId);
  for (const key of [...pendingRefresh]) {
    if (key.startsWith(`${roomId}:`)) pendingRefresh.delete(key);
  }
}

function boundSummaryCache() {
  while (cache.size > 30) {
    const oldest = cache.keys().next().value as string | undefined;
    if (!oldest) break;
    cache.delete(oldest);
  }
}
