import { invoke } from '@tauri-apps/api/core';
import { sow_toast } from './toast.svelte';
import { i18n } from '../i18n/translations.svelte';
import { appLogger } from '../utils/logger';
import { getMemoryBatchProgress, type MemoryBatchProgressDto } from '../ipc';
function localDayIso(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export type TrustLevel =
  | 'Distrustful'
  | 'Wary'
  | 'Neutral'
  | 'Developing Trust'
  | 'Deeply Bound'
  | 'Unstable';

export interface MemoryFactItem {
  text: string;
  date?: string;
}

export interface MemoryInternalState {
  primary_emotion: string;
  intensity: number;
  psychological_tension: string;
  emotional_decay_counter: number;
}

export interface MemoryCognitiveDrive {
  active_agenda: string;
  immediate_focus: string;
}

export interface MemoryHealingLogItem {
  date?: string;
  text: string;
}

export interface MemoryMood {
  warmth: number;
  energy: number;
}

export interface MemoryPromiseItem {
  text: string;
  date?: string;
  status?: string;
}

export interface MemoryBecomingItem {
  date?: string;
  before?: string;
  text?: string;
  after?: string;
  episode?: string;
}

export interface SoulMemoryCharState {
  schema_version: number;
  character: string;
  core_identity: MemoryFactItem[];
  internal_state: MemoryInternalState;
  mood: MemoryMood;
  want: string;
  fear: string;
  habit_forming: string;
  latest_realization: string;
  cognitive_drive: MemoryCognitiveDrive;
  cognitive_dissonance: string;
  debts: MemoryFactItem[];
  healing_log: MemoryHealingLogItem[];
  becoming: MemoryBecomingItem[];
}

export interface SoulMemoryUserState {
  schema_version: number;
  user: string;
  role_in_story: string;
  known_attributes: string;
  trust_level: TrustLevel;
  trust_score: number;
  intimacy_score: number;
  days_known: number;
  last_seen: string;
  dynamic_description: string;
  unspoken_tension: string;
  preferences_habits: MemoryFactItem[];
  shared_milestones_promises: MemoryFactItem[];
  promises: MemoryPromiseItem[];
}

export interface MemorySaveResult {
  file_type: string;

  path: string;
  source_chars: number;
  written_chars: number;
  truncated: boolean;
  overflow_lines: number;
  overflow_file: string | null;
  unparsed_sections: string[];

  content: string;
}

export interface MemoryTopicItem {
  name: string;
  file_name: string;
  content: string;
  modified_at: string;
  is_diary: boolean;
  importance?: number | null;
}

export interface SoulMemoryResponse {
  memory_md: string;
  user_md: string;
  char_state: SoulMemoryCharState;
  user_state: SoulMemoryUserState;
  topics: MemoryTopicItem[];
  agent_logs: string;
  last_prompt: string;
}

export interface MemorySearchResult {
  diary_index?: number | null;
  excerpt?: boolean;
  degraded?: boolean;
  id: string;
  title: string;
  content: string;
  score: number;
  date: string;
  importance?: number;
}

export function scoreToTrustLevel(score: number): TrustLevel {
  if (score < 15) return 'Distrustful';
  if (score < 35) return 'Wary';
  if (score < 60) return 'Neutral';
  if (score < 80) return 'Developing Trust';
  if (score < 95) return 'Deeply Bound';
  return 'Unstable';
}

export function calculateCosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length !== vecB.length || vecA.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function formatCharacterDiaryMarkdown(
  charName: string,
  date: string,
  charState: SoulMemoryCharState,
  userState: SoulMemoryUserState
): string {
  return [
    `# Diary Entry: ${charName} — ${date}`,
    ``,
    `## Internal State`,
    `- Primary Emotion: ${charState.internal_state.primary_emotion} (intensity: ${charState.internal_state.intensity}/5)`,
    `- Psychological Tension: ${charState.internal_state.psychological_tension}`,
    `- Cognitive Agenda: ${charState.cognitive_drive.active_agenda}`,
    ``,
    `## Relationship with ${userState.user}`,
    `- Trust Level: ${userState.trust_level}`,
    `- Dynamic: ${userState.dynamic_description}`,
    `- Unspoken Tension: ${userState.unspoken_tension}`,
    ``,
    `## Reflections`,
    `Reflected upon the day's conversations. Shared milestones recorded: ${userState.shared_milestones_promises.length}.`,
  ].join('\n');
}

export class MemoryStore {
  charName = $state<string>('');
  chatId = $state<string>('');
  isLoading = $state<boolean>(false);


  private loadToken = 0;
  private loadedCharacter = '';
  private loadedChat = '';

  hasLoadedMemory(character: string, chat: string): boolean {
    return this.charName === character && this.chatId === chat
      && this.loadedCharacter === character && this.loadedChat === chat;
  }

  memoryMd = $state<string>('');
  userMd = $state<string>('');
  agentLogs = $state<string>('');
  lastPrompt = $state<string>('');

  charState = $state<SoulMemoryCharState>({
    schema_version: 3,
    character: '',
    core_identity: [],
    internal_state: {
      primary_emotion: '',
      intensity: 0,
      psychological_tension: '',
      emotional_decay_counter: 0,
    },
    mood: { warmth: 0, energy: 0 },
    want: '',
    fear: '',
    habit_forming: '',
    latest_realization: '',
    cognitive_drive: {
      active_agenda: '',
      immediate_focus: '',
    },
    cognitive_dissonance: '',
    debts: [],
    healing_log: [],
    becoming: [],
  });

  userState = $state<SoulMemoryUserState>({
    schema_version: 3,
    user: 'User',
    role_in_story: '',
    known_attributes: '',
    trust_level: 'Neutral',
    trust_score: 5,
    intimacy_score: 2,
    days_known: 0,
    last_seen: '',
    dynamic_description: '',
    unspoken_tension: '',
    preferences_habits: [],
    shared_milestones_promises: [],
    promises: [],
  });

  topics = $state<MemoryTopicItem[]>([]);
  activeTopic = $state<MemoryTopicItem | null>(null);
  selectedDiary = $state<MemoryTopicItem | null>(null);
  batchProgress = $state<MemoryBatchProgressDto>({
    accumulated: 0,
    batch_size: 5,
    ready: false,
    msg_count: 0,
    last_count: 0,
  });

  activeTab = $state<'database' | 'user' | 'topics' | 'diary' | 'logs'>('user');
  isEditing = $state<boolean>(false);
  isFactForgetOpen = $state<boolean>(false);
  private tasks = $state.raw<{id:symbol; task:import('../utils/memory-limits').MemoryTask}[]>([]);
  get currentTask() { return this.tasks.at(-1)?.task; }
  async trackTask<T>(task:import('../utils/memory-limits').MemoryTask, run:()=>Promise<T>):Promise<T> {
    const id = Symbol();
    this.tasks = [...this.tasks,{id,task}];
    try { return await run(); }
    finally { this.tasks = this.tasks.filter(t => t.id !== id); }
  }
  isGeneratingDiary = $state<boolean>(false);
  isAnalyzing = $state<boolean>(false);


  lastSave = $state<MemorySaveResult | null>(null);


  manualEditActive = $state<boolean>(false);



  lastAutoRun = $state<{ at: number; status: string; detail: string } | null>(null);

  beginManualEdit() {
    this.manualEditActive = true;
  }

  endManualEdit() {
    this.manualEditActive = false;
  }

  searchQuery = $state<string>('');
  searchResults = $state<MemorySearchResult[]>([]);

  totalFactsCount = $derived.by(() => {
    return (
      this.charState.core_identity.length +
      this.charState.debts.length +
      this.userState.preferences_habits.length +
      this.userState.shared_milestones_promises.length +
      this.userState.promises.length
    );
  });

  totalTopicsCount = $derived.by(() => this.topics.length);

  diaryEntries = $derived.by(() => {
    return this.topics.filter((t) => t.is_diary);
  });

  standardTopics = $derived.by(() => {
    return this.topics.filter((t) => !t.is_diary);
  });

  async checkBatchProgress(charName?: string, chatId?: string) {
    const name = charName || this.charName;
    const cid = chatId ?? this.chatId;
    if (!name) return;
    try {
      const res = await getMemoryBatchProgress(name, cid);
      if (res) {
        this.batchProgress = res;
      }
    } catch (err) {
      appLogger.debug('memory', 'checkBatchProgress fallback');
    }
  }

  async loadMemory(charName: string, chatId?: string | null) {
    const token = ++this.loadToken;
    this.charName = charName;
    if (chatId !== undefined) this.chatId = chatId ?? '';
    const requestedChat = this.chatId;
    if (this.loadedCharacter !== charName || this.loadedChat !== requestedChat) {
      this.loadedCharacter = '';
      this.loadedChat = '';
      const empty = new MemoryStore();
      this.memoryMd = '';
      this.userMd = '';
      this.charState = empty.charState;
      this.userState = empty.userState;
      this.topics = [];
      this.activeTopic = null;
      this.selectedDiary = null;
      this.agentLogs = '';
      this.lastPrompt = '';
      this.lastAutoRun = null;
      this.batchProgress = empty.batchProgress;
      this.lastSentTopicsText = '';
    }
    this.isLoading = true;

    try {
      const resp = await invoke<SoulMemoryResponse>('get_soul_memory', {
        charName: this.charName,
        chatId: this.chatId || null,
      });

      if (token !== this.loadToken) return;

      if (resp) {
        this.memoryMd = resp.memory_md || '';
        this.userMd = resp.user_md || '';
        this.charState = resp.char_state || this.charState;
        this.userState = resp.user_state || this.userState;
        if (!this.charState.internal_state) {
          this.charState.internal_state = {
            primary_emotion: '',
            intensity: 0,
            psychological_tension: '',
            emotional_decay_counter: 0,
          };
        }
        this.topics = Array.isArray(resp.topics) ? resp.topics : [];
        this.agentLogs = resp.agent_logs || '';
        this.lastPrompt = resp.last_prompt || '';
        this.loadedCharacter = charName;
        this.loadedChat = requestedChat;

        const std = this.topics.filter((t) => !t.is_diary);
        this.activeTopic = std.find((t) => t.file_name === this.activeTopic?.file_name) ?? std[0] ?? null;

        const dia = this.topics.filter((t) => t.is_diary);
        this.selectedDiary = dia.find((t) => t.file_name === this.selectedDiary?.file_name) ?? dia[0] ?? null;
      }

      if (token !== this.loadToken) return;
      await this.checkBatchProgress(this.charName, this.chatId);
    } catch (err) {
      if (token !== this.loadToken) return;
      appLogger.warn('memory', `get_soul_memory IPC fallback: ${String((err as Error)?.message || err)}`);

    } finally {
      if (token === this.loadToken) this.isLoading = false;
    }
  }

  async saveMemoryMd(content: string, silent = false): Promise<boolean> {
    if (content.trim().length < 100) {
      if (!silent) sow_toast(i18n.t.modalSoulMemory.toasts.memTooShort, 'Soul Memory', 'error');
      return false;
    }

    try {
      const res = await invoke<MemorySaveResult>('save_soul_memory_file', {
        charName: this.charName,
        chatId: this.chatId || null,
        fileType: 'memory',
        content,
      });
      this.lastSave = res;



      this.memoryMd = res.content;
      if (!silent) this.reportCoreSave(res, 'memory');
      await this.loadMemory(this.charName, this.chatId);
      return true;
    } catch (err: any) {
      if (!silent) sow_toast(err?.toString() || i18n.t.modalSoulMemory.toasts.memSaveError, 'Soul Memory', 'error');
      return false;
    }
  }

  async saveUserMd(content: string, silent = false): Promise<boolean> {
    if (content.trim().length < 50) {
      if (!silent) sow_toast(i18n.t.modalSoulMemory.toasts.userTooShort, 'Soul Memory', 'error');
      return false;
    }

    try {
      const res = await invoke<MemorySaveResult>('save_soul_memory_file', {
        charName: this.charName,
        chatId: this.chatId || null,
        fileType: 'user',
        content,
      });
      this.lastSave = res;
      this.userMd = res.content;
      if (!silent) this.reportCoreSave(res, 'user');
      await this.loadMemory(this.charName, this.chatId);
      return true;
    } catch (err: any) {
      if (!silent) sow_toast(err?.toString() || i18n.t.modalSoulMemory.toasts.userSaveError, 'Soul Memory', 'error');
      return false;
    }
  }


  private reportCoreSave(res: MemorySaveResult, kind: 'memory' | 'user') {
    const t = i18n.t.modalSoulMemory.toasts;
    if (res.truncated) {
      sow_toast(
        (kind === 'memory' ? t.memSavedTruncated : t.userSavedTruncated)
          .replace('{lines}', String(res.overflow_lines))
          .replace('{file}', res.overflow_file ?? '_overflow.md'),
        'Soul Memory',
        'warning',
        6000,
      );
    } else {
      sow_toast(kind === 'memory' ? t.memSaved : t.userSaved, 'Soul Memory', 'success');
    }
    if (res.unparsed_sections.length > 0) {
      sow_toast(
        (kind === 'memory' ? t.memUnparsed : t.userUnparsed).replace(
          '{sections}',
          res.unparsed_sections.map((s) => `«${s}»`).join(', '),
        ),
        'Soul Memory',
        'info',
        6000,
      );
    }
  }

  async saveTopic(topicName: string, content: string, silent = false): Promise<boolean> {
    try {
      await invoke('save_soul_memory_file', {
        charName: this.charName,
        chatId: this.chatId || null,
        fileType: `topic:${topicName}`,
        content,
      });
      if (!silent) sow_toast(i18n.t.modalSoulMemory.toasts.topicSaved.replace('{name}', topicName), 'Soul Memory', 'success');
      await this.loadMemory(this.charName, this.chatId);
      return true;
    } catch (err: any) {
      if (!silent) sow_toast(err?.toString() || i18n.t.modalSoulMemory.toasts.topicSaveError, 'Soul Memory', 'error');
      return false;
    }
  }

  async searchTopics(query: string, limit: number = 3) {
    if (!query.trim()) {
      this.searchResults = [];
      return;
    }
    try {
      const results = await invoke<MemorySearchResult[]>('search_memory_episodes', {
        charName: this.charName,
        chatId: this.chatId || null,
        query,
        limit,
      });
      this.searchResults = results || [];
    } catch (err) {
      appLogger.warn('memory', 'search_memory_episodes fallback');
    }
  }

  async forgetFact(factText: string): Promise<boolean> {
    try {
      await invoke('forget_memory_fact', {
        charName: this.charName,
        chatId: this.chatId || null,
        factText,
      });
      sow_toast(i18n.t.modalSoulMemory.toasts.factForgotten.replace('{text}', factText), 'Soul Memory', 'success');
      await this.loadMemory(this.charName, this.chatId);
      return true;
    } catch (err: any) {
      sow_toast(err?.toString() || i18n.t.modalSoulMemory.toasts.factForgetError, 'Soul Memory', 'error');
      return false;
    }
  }


  async generateDiary(entryText?: string, silent = false): Promise<string | null> {
    this.isGeneratingDiary = true;
    const { charName, chatId } = this;
    try {
      await invoke('soul_memory_snapshots', {character:charName,chat:chatId || null,create:true});
      let finalEntryText = entryText;
      if (!finalEntryText) {
        const { generateDiaryWithLlm } = await import('../soul-memory-agent');
        finalEntryText = await generateDiaryWithLlm(charName, chatId) || undefined;
        if (!finalEntryText?.trim()) throw new Error(i18n.t.modalSoulMemory.toasts.diaryError);
      }
      const entry = await invoke<string>('generate_diary_entry', {
        charName,
        chatId: chatId || null,
        entryText: finalEntryText ?? null,
      });
      if (!silent) sow_toast(i18n.t.modalSoulMemory.toasts.diaryCreated, 'Soul Memory', 'success');
      if (this.charName === charName && this.chatId === chatId) await this.loadMemory(charName, chatId);
      return entry;
    } catch (err: any) {
      if (!silent) sow_toast(err?.toString() || i18n.t.modalSoulMemory.toasts.diaryError, 'Soul Memory', 'error');
      return null;
    } finally {
      this.isGeneratingDiary = false;
    }
  }

  async createTopic(title: string, content: string): Promise<boolean> {
    const cleanTitle = title.trim().replace(/\.md$/i, '');
    if (!cleanTitle) {
      sow_toast(i18n.t.modalSoulMemory.toasts.topicNeedTitle, 'Soul Memory', 'warning');
      return false;
    }
    if (!content.trim()) {
      sow_toast(i18n.t.modalSoulMemory.toasts.topicNeedContent, 'Soul Memory', 'warning');
      return false;
    }

    try {
      await invoke('create_soul_memory_topic', {
        charName: this.charName,
        chatId: this.chatId || null,
        title: cleanTitle,
        content: content.trim(),
      });
      sow_toast(i18n.t.modalSoulMemory.toasts.topicCreated.replace('{title}', cleanTitle), 'Soul Memory', 'success');
      await this.loadMemory(this.charName, this.chatId);
      const created = this.topics.find((t) => !t.is_diary && t.name.toLowerCase() === cleanTitle.toLowerCase());
      if (created) this.activeTopic = created;
      return true;
    } catch (err: any) {
      sow_toast(err?.toString() || i18n.t.modalSoulMemory.toasts.topicCreateError, 'Soul Memory', 'error');
      return false;
    }
  }

  async deleteTopic(fileName: string): Promise<boolean> {
    try {
      await invoke('delete_soul_memory_file', {
        charName: this.charName,
        chatId: this.chatId || null,
        fileName,
      });
      sow_toast(i18n.t.modalSoulMemory.toasts.topicDeleted.replace('{name}', fileName), 'Soul Memory', 'info');
      await this.loadMemory(this.charName, this.chatId);
      return true;
    } catch (err: any) {
      sow_toast(err?.toString() || i18n.t.modalSoulMemory.toasts.topicDeleteError, 'Soul Memory', 'error');
      return false;
    }
  }

  async deleteDiaryEntry(fileName: string): Promise<boolean> {
    try {
      await invoke('delete_soul_memory_file', {
        charName: this.charName,
        chatId: this.chatId || null,
        fileName,
      });
      sow_toast(i18n.t.modalSoulMemory.toasts.diaryDeleted.replace('{name}', fileName), 'Soul Memory', 'info');
      await this.loadMemory(this.charName, this.chatId);
      return true;
    } catch (err: any) {
      sow_toast(err?.toString() || i18n.t.modalSoulMemory.toasts.diaryDeleteError, 'Soul Memory', 'error');
      return false;
    }
  }

  async clearLogs(): Promise<boolean> {
    try {
      await invoke('clear_memory_logs', {
        charName: this.charName,
        chatId: this.chatId || null,
      });
      this.agentLogs = '';
      sow_toast(i18n.t.modalSoulMemory.toasts.logsCleared, 'Soul Memory', 'info');
      return true;
    } catch (err: any) {
      sow_toast(err?.toString() || i18n.t.modalSoulMemory.toasts.logsClearError, 'Soul Memory', 'error');
      return false;
    }
  }

  async saveLastPrompt(promptText: string, charName = this.charName, chatId = this.chatId): Promise<void> {
    if (this.hasLoadedMemory(charName, chatId)) this.lastPrompt = promptText;
    try {
      await invoke('save_last_prompt', {
        charName,
        chatId: chatId || null,
        promptText,
      });
    } catch (err) {
      appLogger.warn('memory', 'save_last_prompt fallback');
    }
  }




  lastSentTopicsText = $state<string>('');

  async addCoreIdentityFact(text: string): Promise<boolean> {
    const clean = text.trim();
    if (!clean) return false;
    const norm = clean.toLowerCase();
    const base = this.memoryMd.trim();
    const dup = base.split('\n').some((l) => {
      const t = l.trim();
      if (!t.startsWith('-')) return false;
      const body = t.replace(/^\s*-\s?/, '').replace(/\s*\(since\s+\d{4}-\d{2}-\d{2}\)\s*$/i, '').trim().toLowerCase();
      return body === norm;
    });
    if (dup) return true;
    const dateStr = localDayIso();
    const newEntry = `- ${clean} (since ${dateStr})`;
    const headerRe = /^#{1,2}\s+CORE\b/im;    let updated = this.memoryMd.trim();
    if (headerRe.test(updated)) {
      updated = updated.replace(headerRe, (m) => `${m}\n${newEntry}`);
    } else {
      updated += `\n\n## CORE (unerasable self)\n${newEntry}`;
    }
    const ok = await this.saveMemoryMd(updated);
    if (ok) sow_toast(i18n.t.modalSoulMemory.toasts.factAdded, 'Soul Memory', 'success');
    return ok;
  }


  async addUserPreference(text: string): Promise<boolean> {
    const clean = text.trim();
    if (!clean) return false;
    const norm = clean.toLowerCase();
    const base = this.userMd.trim();
    const dup = base.split('\n').some((l) => {
      const t = l.trim();
      if (!t.startsWith('-')) return false;
      const body = t.replace(/^\s*-\s?/, '').replace(/\s*\(since\s+\d{4}-\d{2}-\d{2}\)\s*$/i, '').trim().toLowerCase();
      return body === norm;
    });
    if (dup) return true;
    const dateStr = localDayIso();
    const newEntry = `- ${clean} (since ${dateStr})`;
    const headerRe = /^#{1,2}\s+(?:HABITS|PREFERENCES)\b/im;
    let updated = this.userMd.trim();
    if (headerRe.test(updated)) {
      updated = updated.replace(headerRe, (m) => `${m}\n${newEntry}`);
    } else {
      updated += `\n\n## HABITS\n${newEntry}`;
    }
    const ok = await this.saveUserMd(updated);
    if (ok) sow_toast(i18n.t.modalSoulMemory.toasts.prefAdded, 'Soul Memory', 'success');
    return ok;
  }


  async addSharedMilestone(text: string): Promise<boolean> {
    const clean = text.trim();
    if (!clean) return false;
    const norm = clean.toLowerCase();
    const base = this.userMd.trim();
    const dup = base.split('\n').some((l) => {
      const t = l.trim();
      if (!t.startsWith('-')) return false;
      const body = t.replace(/^\s*-\s?/, '').replace(/\s*\(since\s+\d{4}-\d{2}-\d{2}\)\s*$/i, '').trim().toLowerCase();
      return body === norm;
    });
    if (dup) return true;
    const dateStr = localDayIso();
    const newEntry = `- ${clean} (since ${dateStr})`;
    const headerRe = /^#{1,2}\s+(?:MILESTONES|SHARED MILESTONES)\b/im;
    let updated = this.userMd.trim();
    if (headerRe.test(updated)) {
      updated = updated.replace(headerRe, (m) => `${m}\n${newEntry}`);
    } else {
      updated += `\n\n## MILESTONES\n${newEntry}`;
    }
    const ok = await this.saveUserMd(updated);
    if (ok) sow_toast(i18n.t.modalSoulMemory.toasts.milestoneAdded, 'Soul Memory', 'success');
    return ok;
  }


  async addFact(category: 'identity' | 'preference' | 'milestone' | 'promise' | 'debt', text: string): Promise<boolean> {
    if (category === 'identity') return this.addCoreIdentityFact(text);
    if (category === 'preference') return this.addUserPreference(text);
    if (category === 'milestone') return this.addSharedMilestone(text);
    if (category === 'promise') return this.addPromise(text);
    if (category === 'debt') return this.addDebt(text);
    return false;
  }

  async addPromise(text: string, status = 'open'): Promise<boolean> {
    const clean = text.trim();
    if (!clean) return false;
    const norm = clean.toLowerCase();
    const base = this.userMd.trim();
    const dup = base.split('\n').some((l) => {
      const t = l.trim();
      if (!t.startsWith('-')) return false;
      let body = t.replace(/^\s*-\s?/, '').replace(/\s*\(since\s+\d{4}-\d{2}-\d{2}\)\s*$/i, '').trim();
      const m = body.match(/^\[(?:open|kept|broken)\]\s*(.*)$/i);
      if (m && m[1] !== undefined) body = m[1].trim();
      return body.toLowerCase() === norm;
    });
    if (dup) return true;
    const st = status === 'kept' || status === 'broken' ? status : 'open';
    const dateStr = localDayIso();
    const newEntry = `- [${st}] ${clean} (since ${dateStr})`;
    const headerRe = /^#{1,2}\s+PROMISES\b/im;
    let updated = this.userMd.trim();
    if (headerRe.test(updated)) {
      updated = updated.replace(headerRe, (m) => `${m}\n${newEntry}`);
    } else {
      updated += `\n\n## PROMISES\n${newEntry}`;
    }
    const ok = await this.saveUserMd(updated);
    if (ok) sow_toast(i18n.t.modalSoulMemory.toasts.prefAdded, 'Soul Memory', 'success');
    return ok;
  }

  async addDebt(text: string): Promise<boolean> {
    const clean = text.trim();
    if (!clean) return false;
    const norm = clean.toLowerCase();
    const base = this.memoryMd.trim();
    const dup = base.split('\n').some((l) => {
      const t = l.trim();
      if (!t.startsWith('-')) return false;
      let body = t.replace(/^\s*-\s?/, '').replace(/\s*\(since\s+\d{4}-\d{2}-\d{2}\)\s*$/i, '').trim();
      const m = body.match(/^\*\*Debt\*\*:\s*(.*)$/i);
      if (m && m[1] !== undefined) body = m[1].trim();
      else return false;
      return body.toLowerCase() === norm;
    });
    if (dup) return true;
    const dateStr = localDayIso();
    const newEntry = `- **Debt**: ${clean} (since ${dateStr})`;
    const headerRe = /^#{1,2}\s+TENSION\b/im;
    let updated = this.memoryMd.trim();
    if (headerRe.test(updated)) {
      updated = updated.replace(headerRe, (m) => `${m}\n${newEntry}`);
    } else {
      updated += `\n\n## TENSION\n- **Dissonance**: None.\n${newEntry}`;
    }
    const ok = await this.saveMemoryMd(updated);
    if (ok) sow_toast(i18n.t.modalSoulMemory.toasts.factAdded, 'Soul Memory', 'success');
    return ok;
  }


  async setPromiseStatus(text: string, status: 'open' | 'kept' | 'broken'): Promise<boolean> {
    const clean = text.trim();
    if (!clean) return false;
    const lines = this.userMd.split('\n');
    let found = false;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes(clean)) {
        const m = lines[i].match(/^(\s*-\s*)\[(?:open|kept|broken)\](\s*.*)$/);
        if (m) {
          lines[i] = `${m[1]}[${status}]${m[2]}`;
          found = true;
          break;
        }
      }
    }
    if (!found) return false;
    const ok = await this.saveUserMd(lines.join('\n'));
    if (ok) sow_toast(i18n.t.modalSoulMemory.toasts.prefAdded, 'Soul Memory', 'success');
    return ok;
  }

  async editFact(
    category: 'identity' | 'preference' | 'milestone' | 'promise' | 'debt',
    oldText: string,
    newText: string
  ): Promise<boolean> {
    const cleanOld = oldText.trim();
    const cleanNew = newText.trim();
    if (!cleanOld || !cleanNew || cleanOld === cleanNew) return false;

    const formatLine = (line: string, replacement: string): string => {

      const dateMatch = line.match(/(\(since\s+[\d-]+\))/);
      const dateSuffix = dateMatch ? ` ${dateMatch[1]}` : ` (since ${localDayIso()})`;
      const debtMatch = line.match(/^(\s*-\s*\*\*Debt\*\*:\s*)/);
      if (debtMatch) return `${debtMatch[1]}${replacement}${dateSuffix}`;
      const promiseMatch = line.match(/^(\s*-\s*\[(?:open|kept|broken)\]\s*)/);
      if (promiseMatch) return `${promiseMatch[1]}${replacement}${dateSuffix}`;
      return `- ${replacement}${dateSuffix}`;
    };

    if (category === 'identity' || category === 'debt') {
      const lines = this.memoryMd.split('\n');
      let found = false;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes(cleanOld)) {
          lines[i] = formatLine(lines[i], cleanNew);
          found = true;
          break;
        }
      }
      if (found) {
        const ok = await this.saveMemoryMd(lines.join('\n'));
        if (ok) sow_toast(i18n.t.modalSoulMemory.toasts.factAdded, 'Soul Memory', 'success');
        return ok;
      }
    } else {
      const lines = this.userMd.split('\n');
      let found = false;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes(cleanOld)) {
          lines[i] = formatLine(lines[i], cleanNew);
          found = true;
          break;
        }
      }
      if (found) {
        const ok = await this.saveUserMd(lines.join('\n'));
        if (ok) sow_toast(i18n.t.modalSoulMemory.toasts.prefAdded, 'Soul Memory', 'success');
        return ok;
      }
    }
    return false;
  }


  async removeFact(category: 'identity' | 'preference' | 'milestone' | 'promise' | 'debt', text: string): Promise<boolean> {
    const clean = text.trim();
    if (!clean) return false;
    const norm = clean.toLowerCase();
    const targetIsMemory = category === 'identity' || category === 'debt';
    const src = targetIsMemory ? this.memoryMd : this.userMd;
    const lines = src.split('\n');
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!t.startsWith('-')) continue;
      let body = t.replace(/^\s*-\s?/, '').replace(/\s*\(since\s+\d{4}-\d{2}-\d{2}\)\s*$/i, '').trim();
      if (category === 'debt') {
        const m = body.match(/^\*\*Debt\*\*:\s*(.*)$/i);
        if (!m || m[1] === undefined) continue;
        body = m[1].trim();
      } else if (category === 'promise') {
        const m = body.match(/^\[(?:open|kept|broken)\]\s*(.*)$/i);
        if (!m || m[1] === undefined) continue;
        body = m[1].trim();
      }
      if (body.toLowerCase() === norm) {
        idx = i;
        break;
      }
    }
    if (idx < 0) return this.forgetFact(clean);
    lines.splice(idx, 1);
    const next = lines.join('\n');
    if (targetIsMemory) return this.saveMemoryMd(next);
    return this.saveUserMd(next);
  }


  async reflectNow(): Promise<boolean> {
    if (this.isAnalyzing) return false;
    this.isAnalyzing = true;
    sow_toast(i18n.t.chatwidgets.input.memStarted, 'Soul Memory', 'info', 2500);
    try {
      const { runSoulMemoryPipeline, formatSoulMemorySummary } = await import('../soul-memory-agent');
      const res = await runSoulMemoryPipeline(this.charName, true, this.chatId || undefined);
      await this.loadMemory(this.charName, this.chatId);
      if (res.status === 'ok') {
        const summary = formatSoulMemorySummary(res.changes, i18n.t.chatwidgets.input);
        if (summary) {
          sow_toast(
            i18n.t.chatwidgets.input.memSyncForced.replace('{extra}', `: ${summary}`),
            'Soul Memory',
            'success',
            3500,
          );
        } else {
          sow_toast(i18n.t.chatwidgets.input.memSyncEmpty, 'Soul Memory', 'info', 3000);
        }
        return true;
      } else if (res.status === 'no_change') {
        sow_toast(i18n.t.modalSoulMemory.toasts.reflectNoChange, 'Soul Memory', 'info');
        return true;
      } else {
        sow_toast(res.detail || i18n.t.modalSoulMemory.toasts.reflectDone, 'Soul Memory', 'info');
        return true;
      }
    } catch (err: any) {
      sow_toast(err?.toString() || i18n.t.modalSoulMemory.toasts.reflectError, 'Soul Memory', 'error');
      return false;
    } finally {
      this.isAnalyzing = false;
    }
  }

  async openFolder(core = false) {
    try {
      await invoke('open_memory_folder', {
        charName: this.charName,
        chatId: this.chatId || null,
        core,
      });
    } catch (err) {
      appLogger.warn('memory', 'open_memory_folder fallback');
    }
  }
}

export const memoryStore = new MemoryStore();
