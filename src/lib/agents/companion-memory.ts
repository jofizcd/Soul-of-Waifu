import { memoryStore } from '../stores/memory.svelte';
import { applyUserPatch } from '../soul-memory-agent';
import { markSupersededPreferenceFacts, preferenceCategoryFor, type UserStatementAnalysis } from './soul-sense';

export interface CompanionFactCorrectionResult {
  applied: boolean;
  reason: string;
  evidenceRef: string;
  superseded: string[];
}

function localDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function applyCompanionPreferenceCorrection(input: {
  charName: string;
  chatId: string;
  text: string;
  messageId: string;
  memoryEnabled: boolean;
  analysis?: UserStatementAnalysis;
}): Promise<CompanionFactCorrectionResult> {
  const evidenceRef = `${input.chatId}#${input.messageId}`;
  if (!input.memoryEnabled) return { applied: false, reason: 'memory-disabled', evidenceRef, superseded: [] };
  if (!input.charName || !input.chatId) return { applied: false, reason: 'no-context', evidenceRef, superseded: [] };
  const preference = input.analysis?.preference;
  if (!preference?.correction) return { applied: false, reason: 'not-a-correction', evidenceRef, superseded: [] };
  const category = preference.category || preferenceCategoryFor(input.text);
  try {
    if (memoryStore.charName !== input.charName || memoryStore.chatId !== input.chatId || !memoryStore.userMd) {
      await memoryStore.loadMemory(input.charName, input.chatId);
    }
    if (memoryStore.charName !== input.charName || memoryStore.chatId !== input.chatId) {
      return { applied: false, reason: 'memory-scope-changed', evidenceRef, superseded: [] };
    }
    const marked = markSupersededPreferenceFacts(memoryStore.userMd || '', category, evidenceRef);
    const added = applyUserPatch(
      marked.md,
      { preferences_habits_add: [{ text: preference.text, evidence: evidenceRef }] },
      localDate(),
      0,
    );
    if (added.md.trim() === (memoryStore.userMd || '').trim()) {
      return { applied: false, reason: 'no-durable-change', evidenceRef, superseded: marked.superseded };
    }
    const ok = await memoryStore.saveUserMd(added.md, true);
    return {
      applied: ok,
      reason: ok ? 'superseded-and-added' : 'save-failed',
      evidenceRef,
      superseded: marked.superseded,
    };
  } catch (err) {
    return { applied: false, reason: String((err as Error)?.message || err).slice(0, 160), evidenceRef, superseded: [] };
  }
}
