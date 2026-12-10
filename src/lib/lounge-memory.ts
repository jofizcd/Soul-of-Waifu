import type { LoungeMessage, LoungeParticipant, SoulLoungeRoom } from './lounge-contracts';
import { invoke } from '@tauri-apps/api/core';
import { isTauri } from './ipc';
import { settingsStore } from './stores/settings.svelte';
import { chatStore } from './stores/chat.svelte';
import { sendSummary } from './api/chat-client';
import { resolveParticipantProvider } from './lounge-provider';
import { isMessageVisibleTo } from './lounge-prompt';

export async function readWhitelistedMemory(characterName: string): Promise<string> {
  const modules: any = (settingsStore as any)?.modules;
  if (modules && modules.enableSoulMemory === false) return '';
  if (!isTauri() || !characterName.trim()) return '';
  try {
    const resp = await invoke<any>('get_soul_memory', { charName: characterName, chatId: null });
    const md = String(resp?.memory_md || '');
    if (!md.trim()) return '';
    const filtered = filterMemoryForLounge(md);
    if (!filtered.trim()) return '';
    return `[CHARACTER PSYCHOLOGY & COGNITIVE CACHE]\n${filtered}`;
  } catch {
    return '';
  }
}

export function filterMemoryForLounge(memoryMd: string): string {
  const src = memoryMd || '';
  const keep: string[] = [];
  const sections = src.split(/^##\s+/m).slice(1);
  for (const section of sections) {
    const header = section.split('\n', 1)[0].trim();
    if (/^(?:STATE\b|INTERNAL STATE\b|COGNITIVE DRIVE\b|DRIVE\b|BECOMING\b|CORE\b|FACTS\b)/i.test(header)) {
      keep.push(`## ${section.trim()}`);
    }
  }
  return keep.join('\n\n').slice(0, 6000);
}

export function collectOwnTranscript(
  messages: LoungeMessage[],
  selfAlias: string,
  userAlias: string,
  limit = 30,
  selfParticipant?: LoungeParticipant,
): string {
  return messages
    .filter(
      (m) =>
        m.kind === 'say' &&
        !(m as any).stale &&
        !(m as any).error &&
        (m.senderAlias === selfAlias || m.senderAlias === userAlias) &&
        isMessageVisibleTo(m, selfAlias, selfParticipant),
    )
    .slice(-limit)
    .map((m) => `${m.senderAlias}: ${m.content}`)
    .join('\n')
    .slice(0, 6000);
}

export async function syncLoungeToSoulMemory(
  room: SoulLoungeRoom,
  messages: LoungeMessage[],
  participant: LoungeParticipant,
  userAlias: string,
): Promise<{ saved: boolean; summary: string }> {
  const charName = (participant.snapshot?.name || participant.alias || '').trim();
  if (!isTauri() || !charName) return { saved: false, summary: '' };

  const visible = messages
    .filter(
      (m) =>
        m.kind === 'say' &&
        !(m as any).stale &&
        !(m as any).error &&
        isMessageVisibleTo(m, participant.alias, participant),
    )
    .slice(-40);

  if (visible.length < 2) return { saved: false, summary: '' };

  const transcript = visible
    .map((m) => {
      const who = m.senderType === 'user' ? userAlias : m.senderAlias;
      const tag = m.visibleTo?.length ? ' (whisper)' : '';
      return `[${who}${tag}]: ${(m.content || '').slice(0, 400)}`;
    })
    .join('\n')
    .slice(0, 6000);

  const globalProvider = (settingsStore as any).apiProviders?.activeProvider || 'Local LLM';
  const resolved = resolveParticipantProvider(
    participant.providerOverride,
    undefined,
    participant.providerAtInvite,
    globalProvider,
    room.settings.localOnly,
  );
  const snapshot: any = chatStore.buildChatSnapshot(resolved.provider);
  snapshot.activeProvider = resolved.provider;

  const ctrl = new AbortController();
  const timer = setTimeout(() => {
    try { ctrl.abort(); } catch {}
  }, 60_000);

  let digest = '';
  try {
    digest = await sendSummary(
      [
        {
          role: 'user',
          content: `Summarize what ${participant.alias} experienced, learned, and felt toward ${userAlias} and other participants in the group room "${room.title}". Write 3-5 concise bullet points in third person, in the same language as the transcript:\n\n${transcript}`,
        },
      ],
      snapshot,
      ctrl.signal as any,
      { maxTokens: 450, temperature: 0.25 },
    );
  } finally {
    clearTimeout(timer);
  }

  const cleanDigest = (digest || '').trim();
  if (!cleanDigest) return { saved: false, summary: '' };

  await invoke('ensure_soul_memory', { charName }).catch(() => {});
  const resp = await invoke<any>('get_soul_memory', { charName, chatId: null }).catch(() => null);
  let md = String(resp?.memory_md || '');

  const header = `### [Soul Lounge: ${room.title}] (${room.id})`;
  const block = `${header}\n${cleanDigest}`;
  const escapedId = room.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existingRe = new RegExp(`### \\[Soul Lounge:[^\\n]*\\] \\(${escapedId}\\)[\\s\\S]*?(?=\\n### |\\n## |$)`, 'm');

  if (existingRe.test(md)) {
    md = md.replace(existingRe, block);
  } else if (/^##\s+FACTS/im.test(md)) {
    md = md.replace(/(^##\s+FACTS[^\n]*\n)/im, `$1\n${block}\n`);
  } else {
    md = `${md.trimEnd()}\n\n## FACTS\n\n${block}\n`.trimStart();
  }

  await invoke('save_soul_memory_file', {
    charName,
    chatId: null,
    fileType: 'memory',
    content: md,
  });

  return { saved: true, summary: cleanDigest };
}
