<script lang="ts">
  import { invoke } from '@tauri-apps/api/core';
  import { promptText } from '../../i18n/prompt-system';
  import { withoutRefs } from "../../utils/memory-reference";
  import { onDestroy } from 'svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import SowModal from '../common/SowModal.svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { memoryStore } from '../../stores/memory.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruModalSoulMemory, enModalSoulMemory } from '../../i18n/modal_soul_memory';
  import { formatAutoRunAgo } from '../../soul-memory-agent';
  import { tooltip } from '../../utils/tooltip';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import {
    Brain, User, BookOpen, Calendar, RefreshCw, Save, FolderOpen, Trash2,
    Eye, Edit3, CheckSquare, Square, X, Plus, Search, Clock, AlertTriangle,
    Compass, Target, Gem, Sparkles, History, Files, ShieldAlert, Sprout
  } from 'lucide-svelte';
  const t = $derived(i18n.pick(ruModalSoulMemory, enModalSoulMemory));
  onDestroy(() => {
    try {
      memoryStore.endManualEdit();
    } catch {}
  });
  const autoRunStatusText = $derived.by(() => {
    const r = memoryStore.lastAutoRun;
    if (!r) return '';
    const bp = t.batchProgress;
    switch (r.status) {
      case 'ok': return bp.stOk;
      case 'no_change': return bp.stNoChange;
      case 'accumulating': return bp.stAccumulating;
      case 'error': return bp.stError;
      case 'parse_failed': return bp.stParseFailed;
      default: return bp.stSkipped;
    }
  });
  const autoRunAgo = $derived.by(() => {
    const r = memoryStore.lastAutoRun;
    if (!r) return '';
    try {
      return formatAutoRunAgo(r.at, Date.now(), i18n.currentLanguage);
    } catch {
      return '';
    }
  });
  type Section = 'state' | 'bonds' | 'history' | 'files' | 'snapshots';
  const stageCharNames = $derived<string[]>(
    Array.isArray(dialogStore.activeModal.data?.characters)
      ? dialogStore.activeModal.data.characters.filter(
          (n: unknown): n is string => typeof n === 'string' && n.trim().length > 0
        )
      : []
  );
  const characterList = $derived(
    stageCharNames.length > 0
      ? stageCharNames.map((name) => ({ name }))
      : charactersStore.characters.length > 0
        ? charactersStore.characters
        : chatStore.characters
  );
  const selectorNames = $derived<string[]>(
    stageCharNames.length > 0
      ? stageCharNames
      : characterList.map((c) => c.name).filter((n): n is string => !!n)
  );
  let activeCharName = $state<string>('');
  let openedRef: any = null;
  let modalOwnerChar = $state<string>('');
  const modalDataChatId = $derived<string>(
    dialogStore.activeModal.data?.chatId ||
    dialogStore.activeModal.data?.chat_id ||
    ''
  );
  const activeChatId = $derived.by(() => {
    if (!activeCharName) return modalDataChatId || '';
    if (stageCharNames.length > 0 && modalDataChatId) return modalDataChatId;
    if (activeCharName === modalOwnerChar && modalDataChatId) return modalDataChatId;
    const currentChatChar =
      chatStore.activeCharacter?.name ||
      charactersStore.activeShard?.character_name ||
      '';
    if (activeCharName === currentChatChar) {
      return chatStore.activeChatId || charactersStore.activeShard?.current_chat || '';
    }
    return '';
  });
  $effect(() => {
    const modal = dialogStore.activeModal;
    if (modal.type !== 'soul_memory') {
      openedRef = null;
      modalOwnerChar = '';
      return;
    }
    if (openedRef === modal) return;
    openedRef = modal;
    const fromModal = modal.data?.character?.name || modal.data?.charName;
    const fallback =
      chatStore.activeCharacter?.name ||
      charactersStore.activeCharacter?.name ||
      selectorNames[0] ||
      '';
    modalOwnerChar = fromModal || fallback || '';
    activeCharName = modalOwnerChar;
  });
  let loadedMemoryKey = '';
  $effect(() => {
    if (dialogStore.activeModal.type !== 'soul_memory') {
      loadedMemoryKey = '';
      return;
    }
    if (!activeCharName) return;
    const key = `${activeCharName}::${activeChatId}`;
    if (loadedMemoryKey === key) return;
    loadedMemoryKey = key;
    void memoryStore.loadMemory(activeCharName, activeChatId).catch(() => {});
  });

  let activeSection = $state<Section>('state');

  const labels = $derived(promptText[i18n.localeCode]);
  let snapshots = $state<string[]>([]);
  let pendingRestore = $state('');
  let restoring = $state(false);
  let snapshotError = $state('');
  let snapshotVersion = $state(0);
  const memoryBusy = $derived(memoryStore.isAnalyzing || memoryStore.isGeneratingDiary || !!memoryStore.currentTask);
  $effect(() => {
    void snapshotVersion;
    snapshots = [];
    pendingRestore = '';
    snapshotError = '';
    if (activeSection !== 'snapshots' || !activeCharName || dialogStore.activeModal.type !== 'soul_memory' || memoryBusy) return;
    let cancelled = false;
    invoke<string[]>('soul_memory_snapshots', {character:activeCharName,chat:activeChatId || null})
      .then(items => { if (!cancelled) snapshots = items; })
      .catch(error => { if (!cancelled) snapshotError = String(error); });
    return () => { cancelled = true; };
  });
  async function restoreSnapshot(id: string) {
    if (memoryBusy || restoring) return;
    if (pendingRestore !== id) { pendingRestore = id; return; }
    const character = activeCharName, chat = activeChatId;
    restoring = true;
    try {
      await invoke('soul_memory_snapshots', {character,chat:chat || null,restore:id});
      if (character !== activeCharName || chat !== activeChatId) return;
      resetTransientState();
      await handleReloadFiles();
      snapshotVersion++;
      sow_toast(labels.restored, labels.snapshots, 'success');
    } catch (error) { snapshotError = String(error); }
    finally { restoring = false; pendingRestore = ''; }
  }

  type FactCategory = 'identity' | 'preference' | 'milestone' | 'promise' | 'debt';
  let addingFor = $state<FactCategory | null>(null);
  let newFactText = $state('');
  let editingFactCategory = $state<FactCategory | null>(null);
  let editingFactOriginal = $state('');
  let editingFactText = $state('');
  function startEditingFact(category: FactCategory, text: string) {
    editingFactCategory = category;
    editingFactOriginal = text;
    editingFactText = text;
  }
  function cancelEditingFact() {
    editingFactCategory = null;
    editingFactOriginal = '';
    editingFactText = '';
  }
  async function handleSaveEditedFact() {
    if (!editingFactCategory || !editingFactOriginal || !editingFactText.trim()) return;
    const ok = await memoryStore.editFact(editingFactCategory, editingFactOriginal, editingFactText.trim());
    if (ok) cancelEditingFact();
  }
  async function handleAddFact() {
    if (!addingFor || !newFactText.trim()) return;
    const ok = await memoryStore.addFact(addingFor, newFactText.trim());
    if (ok) {
      newFactText = '';
      addingFor = null;
    }
  }

  type HistoryFilter = 'all' | 'topics' | 'diary';
  interface HistoryItem {
    kind: 'topic' | 'diary';
    key: string;
    title: string;
    preview: string;
    date: string;
    name: string;
    fileName: string;
  }
  let historyFilter = $state<HistoryFilter>('all');
  let historyQuery = $state('');
  let historySelKey = $state<string | null>(null);
  let historyEditing = $state(false);
  let historyEditContent = $state('');
  let confirmDeleteKey = $state<string | null>(null);
  let isCreatingTopic = $state(false);
  let newTopicTitle = $state('');
  let newTopicContent = $state('');

  let historyList = $derived.by(() => {
    const items: HistoryItem[] = [];
    if (historyFilter === 'all' || historyFilter === 'topics') {
      for (const topic of memoryStore.standardTopics) {
        items.push({
          kind: 'topic',
          key: `t:${topic.file_name}`,
          title: topic.name,
          preview: stripMarkdown(topic.content).slice(0, 90),
          date: topic.modified_at || '',
          name: topic.name,
          fileName: topic.file_name,
        });
      }
    }
    if (historyFilter === 'all' || historyFilter === 'diary') {
      for (const diary of memoryStore.diaryEntries) {
        items.push({
          kind: 'diary',
          key: `d:${diary.file_name}`,
          title: diary.name.replace(/^diary_/i, ''),
          preview: stripMarkdown(diary.content).slice(0, 90),
          date: diary.modified_at || '',
          name: diary.name,
          fileName: diary.file_name,
        });
      }
    }
    const q = historyQuery.trim().toLowerCase();
    const filtered = q
      ? items.filter((i) => i.title.toLowerCase().includes(q) || i.preview.toLowerCase().includes(q))
      : items;
    return filtered.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  });
  let historySel = $derived<HistoryItem | null>(
    historyList.find((i) => i.key === historySelKey) ?? null
  );
  $effect(() => {
    if (activeSection !== 'history') return;
    if (!historySel && historyList.length > 0) {
      const first = historyList[0];
      historySelKey = first.key;
      historyEditContent = currentHistoryContent(first);
      historyEditing = false;
      confirmDeleteKey = null;
    } else if (historySel && !historyList.some((i) => i.key === historySel.key)) {
      const first = historyList[0] || null;
      historySelKey = first?.key ?? null;
      historyEditContent = first ? currentHistoryContent(first) : '';
      historyEditing = false;
      confirmDeleteKey = null;
    }
  });
  function currentHistoryContent(item: HistoryItem): string {
    const pool = item.kind === 'topic' ? memoryStore.standardTopics : memoryStore.diaryEntries;
    return pool.find((p) => p.file_name === item.fileName)?.content ?? '';
  }
  function selectHistory(item: HistoryItem) {
    historySelKey = item.key;
    historyEditContent = currentHistoryContent(item);
    historyEditing = false;
    confirmDeleteKey = null;
  }
  async function handleSaveHistory() {
    if (!historySel) return;
    const ok = await memoryStore.saveTopic(historySel.name, historyEditContent);
    if (ok) historyEditing = false;
  }
  async function handleDeleteHistory() {
    if (!historySel) return;
    const ok =
      historySel.kind === 'topic'
        ? await memoryStore.deleteTopic(historySel.fileName)
        : await memoryStore.deleteDiaryEntry(historySel.fileName);
    if (ok) {
      confirmDeleteKey = null;
      historyEditing = false;
    }
  }
  async function handleCreateTopic() {
    if (!newTopicTitle.trim() || !newTopicContent.trim()) {
      sow_toast(t.toasts.fillTopicFields, 'Soul Memory', 'warning');
      return;
    }
    const ok = await memoryStore.createTopic(newTopicTitle.trim(), newTopicContent.trim());
    if (ok) {
      isCreatingTopic = false;
      newTopicTitle = '';
      newTopicContent = '';
    }
  }
  async function handleGenerateDiary() {
    await memoryStore.generateDiary();
  }

  let fileKind = $state<'memory' | 'user'>('memory');
  let fileBuffers = $state({ memory: '', user: '' });
  let fileTouched = $state({ memory: false, user: false });
  let fileSaving = $state(false);
  let showLogs = $state(false);
  const fileMin = $derived(fileKind === 'memory' ? 100 : 50);
  const fileBase = $derived(fileKind === 'memory' ? memoryStore.memoryMd : memoryStore.userMd);
  const fileDirty = $derived(fileBuffers[fileKind].trim() !== (fileBase || '').trim());
  $effect(() => {
    if (activeSection !== 'files') return;
    if (!fileTouched.memory) fileBuffers.memory = memoryStore.memoryMd;
    if (!fileTouched.user) fileBuffers.user = memoryStore.userMd;
  });
  function switchFile(kind: 'memory' | 'user') {
    fileKind = kind;
  }
  async function handleSaveFile() {
    if (fileSaving) return;
    fileSaving = true;
    try {
      const ok =
        fileKind === 'memory'
          ? await memoryStore.saveMemoryMd(fileBuffers.memory)
          : await memoryStore.saveUserMd(fileBuffers.user);
      if (ok) {
        fileBuffers[fileKind] = fileKind === 'memory' ? memoryStore.memoryMd : memoryStore.userMd;
        fileTouched[fileKind] = false;
        memoryStore.endManualEdit();
      }
    } finally {
      fileSaving = false;
    }
  }
  function handleDiscardFile() {
    fileBuffers[fileKind] = fileBase || '';
    fileTouched[fileKind] = false;
    memoryStore.endManualEdit();
  }
  async function handleReloadFiles() {
    await memoryStore.loadMemory(activeCharName, activeChatId);
    fileBuffers.memory = memoryStore.memoryMd;
    fileBuffers.user = memoryStore.userMd;
    fileTouched.memory = false;
    fileTouched.user = false;
    memoryStore.endManualEdit();
  }
  function handleClose() {
    memoryStore.endManualEdit();
    dialogStore.closeModal();
  }
  let savedPathShort = $derived.by(() => {
    const p = memoryStore.lastSave?.path;
    if (!p) return '';
    const parts = p.split(/[/\\]+/).filter(Boolean);
    return parts.slice(-4).join(' / ');
  });
  let lastSaveForFile = $derived.by(() => {
    const s = memoryStore.lastSave;
    if (!s) return null;
    const want = fileKind === 'memory' ? 'memory' : 'user';
    return s.file_type === want ? s : null;
  });

  let isFactForgetOpen = $state(false);
  let factSearchQuery = $state('');
  let selectedFactsToRemove = $state<string[]>([]);
  interface FlattenedFact {
    category: string;
    text: string;
    date?: string;
  }
  let allAvailableFacts = $derived<FlattenedFact[]>([
    ...memoryStore.charState.core_identity.map((f) => ({ category: t.categories.identity, text: f.text, date: f.date })),
    ...memoryStore.charState.debts.map((f) => ({ category: t.categories.debts, text: f.text, date: f.date })),
    ...memoryStore.userState.preferences_habits.map((f) => ({ category: t.categories.preferences, text: f.text, date: f.date })),
    ...memoryStore.userState.shared_milestones_promises.map((f) => ({ category: t.categories.milestones, text: f.text, date: f.date })),
    ...memoryStore.userState.promises.map((f) => ({ category: t.categories.promises, text: f.text, date: f.date })),
  ]);
  let filteredAvailableFacts = $derived(
    allAvailableFacts.filter((f) => {
      if (!factSearchQuery.trim()) return true;
      const q = factSearchQuery.toLowerCase();
      return f.text.toLowerCase().includes(q) || f.category.toLowerCase().includes(q);
    })
  );
  function toggleFactSelection(factText: string) {
    if (selectedFactsToRemove.includes(factText)) {
      selectedFactsToRemove = selectedFactsToRemove.filter((f) => f !== factText);
    } else {
      selectedFactsToRemove = [...selectedFactsToRemove, factText];
    }
  }
  function toggleSelectAllFacts() {
    if (selectedFactsToRemove.length === filteredAvailableFacts.length) {
      selectedFactsToRemove = [];
    } else {
      selectedFactsToRemove = filteredAvailableFacts.map((f) => f.text);
    }
  }
  async function handleCommitForget() {
    if (selectedFactsToRemove.length === 0) return;
    const count = selectedFactsToRemove.length;
    for (const fact of selectedFactsToRemove) {
      await memoryStore.forgetFact(fact);
    }
    isFactForgetOpen = false;
    selectedFactsToRemove = [];
    sow_toast(t.toasts.factsForgotten.replace('{count}', String(count)), 'Soul Memory', 'success');
  }
  async function handleQuickForgetFact(category: 'identity' | 'preference' | 'milestone' | 'promise' | 'debt', factText: string) {
    await memoryStore.removeFact(category, factText);
  }

  function handleOpenCoreFolder() {
    memoryStore.openFolder(true);
  }
  function handleReflectNow() {
    memoryStore.reflectNow();
  }
  function handleHeaderReload() {
    void handleReloadFiles();
  }
  function parseLogLine(line: string): { tag: string; rest: string; severity: 'error' | 'warn' | 'info' } {
    const match = line.match(/^(\[.*?\])(.*)$/);
    if (!match) return { tag: '', rest: line, severity: 'info' };
    const tag = match[1];
    const rest = match[2];
    let severity: 'error' | 'warn' | 'info' = 'info';
    if (tag.includes('ERR') || tag.includes('FAIL')) severity = 'error';
    else if (tag.includes('WARN')) severity = 'warn';
    return { tag, rest, severity };
  }

  const panelCls = 'rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)]';
  const ghostBtn = 'inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/[0.06] hover:text-[var(--text-primary)] cursor-pointer';
  const iconBtn = 'inline-flex items-center justify-center rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] p-2 text-[var(--text-muted)] transition-colors hover:bg-white/[0.06] hover:text-[var(--text-primary)] cursor-pointer';
  const primaryBtn = 'inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] glass-button-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50';
  const dangerBtn = 'inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--danger)]/50 hover:text-[var(--danger)] cursor-pointer';
  const dangerIconBtn = 'inline-flex items-center justify-center rounded-[var(--ui-radius-sm)] p-1.5 text-[var(--text-muted)] transition-colors hover:text-[var(--danger)] cursor-pointer';
  const sectionTitle = 'text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]';
  const fieldInput = 'w-full rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-[var(--bg-secondary)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';
  const listRow = 'group flex items-start justify-between gap-3 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] px-3 py-2.5';
  const muted = 'text-[var(--text-muted)]';
  const navBase = 'flex items-center gap-2.5 rounded-[var(--ui-radius-sm)] px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer text-left w-full';

  const intensity = $derived(
    Math.min(5, Math.max(1, Number(memoryStore.charState.internal_state.intensity) || 3))
  );
  const emotionName = $derived(localizedEmotionName(memoryStore.charState.internal_state.primary_emotion) || i18n.t.emotions.neutral);
  const moodWarmth = $derived(
    Math.max(-1, Math.min(1, Number(memoryStore.charState.mood?.warmth) || 0))
  );
  const moodEnergy = $derived(
    Math.max(-1, Math.min(1, Number(memoryStore.charState.mood?.energy) || 0))
  );
  const stateCounts = $derived({
    facts: memoryStore.totalFactsCount,
    topics: memoryStore.standardTopics.length,
    diary: memoryStore.diaryEntries.length,
  });

  const dossierName = $derived(
    chatStore.activePersona?.name?.trim() ||
    memoryStore.userState.user?.trim() ||
    'User'
  );
  const dossierAvatar = $derived(resolveAvatarUrl(chatStore.activePersona?.avatar));
  const dossierDesc = $derived(
    memoryStore.userState.known_attributes?.trim() ||
    chatStore.activePersona?.description?.trim() ||
    ''
  );

  const SOUL_MEMORY_PLACEHOLDERS = new Set(['None.', 'No dynamic registered.', 'Observing and responding.', 'The current conversation.']);
  function isPlaceholderDefault(v: string | null | undefined): boolean {
    return !v || SOUL_MEMORY_PLACEHOLDERS.has(v.trim());
  }
  function localizedOr(v: string | null | undefined, fallback: string): string {
    return isPlaceholderDefault(v) ? fallback : (v as string);
  }
  const TRUST_LEVELS_EN = ['Distrustful', 'Wary', 'Neutral', 'Developing Trust', 'Deeply Bound', 'Unstable'];
  function trustLevelLabel(level: string | null | undefined): string {
    const raw = (level || '').trim();
    const idx = TRUST_LEVELS_EN.indexOf(raw);
    return idx >= 0 ? (t.trustSteps[idx] ?? raw) : raw;
  }
  const EMOTION_ALIASES_LOCAL: Record<string, string> = {
    calm: 'neutral',
    happy: 'joy',
    smug: 'joy',
    angry: 'anger',
    sad: 'sadness',
    surprised: 'surprise',
    blush: 'embarrassment',
  };
  function localizedEmotionName(raw: string | null | undefined): string {
    const v = (raw || '').trim();
    if (!v) return '';
    const key = v.toLowerCase();
    const labels = i18n.t.emotions as Record<string, string>;
    if (key in labels) return labels[key];
    const alias = EMOTION_ALIASES_LOCAL[key];
    return alias ? (labels[alias] ?? v) : v;
  }

  function escapeHtml(s: string): string {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function renderInline(s: string): string {
    let out = escapeHtml(s);
    out = out.replace(/`([^`]+?)`/g, '<code class="rounded bg-white/[0.07] px-1 py-px font-mono text-[0.95em] text-[var(--accent)]">$1</code>');
    out = out.replace(/\*\*([^*]+?)\*\*/g, '<strong class="font-semibold text-[var(--text-primary)]">$1</strong>');
    out = out.replace(/(^|[^*\w])\*([^*\n]+?)\*/g, '$1<em class="text-[var(--text-primary)]">$2</em>');
    out = out.replace(/~~([^~]+?)~~/g, '<s class="opacity-70">$1</s>');
    return out;
  }
  function renderHistoryMarkdown(raw: string): string {
    raw=withoutRefs(raw);
    const lines = (raw || '').replace(/\r\n?/g, '\n').split('\n');
    const html: string[] = [];
    let listBuf: string[] = [];
    let orderedBuf: string[] = [];
    const flushLists = () => {
      if (listBuf.length > 0) {
        html.push(`<ul class="my-1.5 flex flex-col gap-1 pl-1">${listBuf.map((li) => `<li class="flex gap-2 leading-relaxed"><span class="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]"></span><span>${li}</span></li>`).join('')}</ul>`);
        listBuf = [];
      }
      if (orderedBuf.length > 0) {
        html.push(`<ol class="my-1.5 flex list-decimal flex-col gap-1 pl-5 marker:text-[var(--accent)]">${orderedBuf.map((li) => `<li class="leading-relaxed">${li}</li>`).join('')}</ol>`);
        orderedBuf = [];
      }
    };
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        flushLists();
        html.push('<div class="h-2"></div>');
        continue;
      }
      let m: RegExpMatchArray | null;
      if ((m = trimmed.match(/^###\s+(.*)$/))) {
        flushLists();
        html.push(`<div class="pt-1 text-[13px] font-bold text-[var(--text-primary)]">${renderInline(m[1])}</div>`);
      } else if ((m = trimmed.match(/^##\s+(.*)$/))) {
        flushLists();
        html.push(`<div class="pt-1.5 text-sm font-bold text-[var(--text-primary)]">${renderInline(m[1])}</div>`);
      } else if ((m = trimmed.match(/^#\s+(.*)$/))) {
        flushLists();
        html.push(`<div class="pt-1.5 text-[15px] font-bold text-[var(--text-primary)]">${renderInline(m[1])}</div>`);
      } else if ((m = trimmed.match(/^&gt;\s?(.*)$/)) || (m = trimmed.match(/^&gt;&gt;\s?(.*)$/))) {

        flushLists();
        html.push(`<div class="border-l-2 border-[var(--accent)]/50 pl-3 italic text-[var(--text-secondary)]">${renderInline(m[1])}</div>`);
      } else if ((m = trimmed.match(/^>\s?(.*)$/))) {
        flushLists();
        html.push(`<div class="border-l-2 border-[var(--accent)]/50 pl-3 italic text-[var(--text-secondary)]">${renderInline(m[1])}</div>`);
      } else if ((m = trimmed.match(/^[-*•]\s+(.*)$/))) {
        if (orderedBuf.length > 0) flushLists();
        listBuf.push(renderInline(m[1]));
      } else if ((m = trimmed.match(/^\d+[.)]\s+(.*)$/))) {
        if (listBuf.length > 0) flushLists();
        orderedBuf.push(renderInline(m[1]));
      } else if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
        flushLists();
        html.push('<div class="my-2 h-px bg-[var(--glass-border)]"></div>');
      } else {
        flushLists();
        html.push(`<div class="leading-relaxed">${renderInline(line.trim())}</div>`);
      }
    }
    flushLists();
    return html.join('');
  }
  function stripMarkdown(s: string): string {
    s=withoutRefs(s);
    return (s || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]+?)`/g, '$1')
      .replace(/\*\*([^*]+?)\*\*/g, '$1')
      .replace(/(^|[^*\w])\*([^*\n]+?)\*/g, '$1$2')
      .replace(/^#{1,3}\s+/gm, '')
      .replace(/^>\s?/gm, '')
      .replace(/^[-*•]\s+/gm, '')
      .replace(/^\d+[.)]\s+/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function resetTransientState() {
    addingFor = null;
    newFactText = '';
    cancelEditingFact();
    historySelKey = null;
    historyEditing = false;
    historyEditContent = '';
    confirmDeleteKey = null;
    fileTouched.memory = false;
    fileTouched.user = false;
    memoryStore.endManualEdit();
  }
</script>
{#if dialogStore.activeModal.type === 'soul_memory'}
  <SowModal
    title={activeCharName ? t.modalTitle.replace('{name}', activeCharName) : t.modalTitleFallback}
    maxWidth="max-w-5xl"
    onclose={handleClose}
  >
    <div class="flex flex-col gap-4 text-xs select-none">
      
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{t.characterLabel}</span>
          {#if selectorNames.length > 1}
            <div class="w-52">
              <SowSelect
                bind:value={activeCharName}
                options={selectorNames.map((name) => ({ value: name, label: name }))}
                searchable={selectorNames.length > 5}
                onchange={(val) => {
                  activeCharName = val;
                  resetTransientState();
                }}
              />
            </div>
          {:else}
            <span class="text-sm font-semibold text-[var(--text-primary)]">{activeCharName || '—'}</span>
          {/if}
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onclick={handleReflectNow}
            disabled={memoryStore.isAnalyzing}
            use:tooltip={{ text: t.reflectNow.tooltip, position: 'top' }}
            class={primaryBtn}
          >
            {#if memoryStore.isAnalyzing}
              <RefreshCw class="w-3.5 h-3.5 animate-spin" />
              <span>{t.reflectNow.busy}</span>
            {:else}
              <Brain class="w-3.5 h-3.5" />
              <span>{t.reflectNow.btn}</span>
            {/if}
          </button>
          <button
            type="button"
            onclick={() => { selectedFactsToRemove = []; isFactForgetOpen = true; }}
            use:tooltip={{ text: t.forgetFacts.tooltip, position: 'top' }}
            class={dangerBtn}
          >
            <Trash2 class="w-3.5 h-3.5" />
            <span>{t.forgetFacts.btn}</span>
            <span class="font-mono text-[10px] text-[var(--text-muted)]">{memoryStore.totalFactsCount}</span>
          </button>
          <button
            type="button"
            onclick={handleOpenCoreFolder}
            use:tooltip={{ text: t.filesTab.openCoreTip, position: 'top' }}
            class={ghostBtn}
          >
            <FolderOpen class="w-3.5 h-3.5" />
            <span>{t.filesTab.openCoreBtn}</span>
          </button>
          <button
            type="button"
            onclick={handleHeaderReload}
            use:tooltip={{ text: t.reloadTooltip, position: 'top' }}
            class={iconBtn}
          >
            <RefreshCw class="w-3.5 h-3.5 {memoryStore.isLoading ? 'animate-spin' : ''}" />
          </button>
        </div>
      </div>

      
      <div class="grid grid-cols-1 md:grid-cols-[172px_1fr] gap-4 h-[520px] min-h-0">
        <nav class="{panelCls} p-2 flex md:flex-col flex-row gap-1 self-start w-full" aria-label={t.sectionsLabel}>
          <button
            type="button"
            onclick={() => { activeSection = 'state'; memoryStore.endManualEdit(); }}
            class="{navBase} {activeSection === 'state' ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-secondary)]'}"
          >
            <Gem class="w-4 h-4 shrink-0" />
            <span>{t.sections.state}</span>
          </button>
          <button
            type="button"
            onclick={() => { activeSection = 'bonds'; memoryStore.endManualEdit(); }}
            class="{navBase} {activeSection === 'bonds' ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-secondary)]'}"
          >
            <User class="w-4 h-4 shrink-0" />
            <span>{t.sections.bonds}</span>
            <span class="ml-auto font-mono text-[10px] text-[var(--text-muted)]">{stateCounts.facts}</span>
          </button>
          <button
            type="button"
            onclick={() => { activeSection = 'history'; memoryStore.endManualEdit(); }}
            class="{navBase} {activeSection === 'history' ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-secondary)]'}"
          >
            <History class="w-4 h-4 shrink-0" />
            <span>{t.sections.history}</span>
            <span class="ml-auto font-mono text-[10px] text-[var(--text-muted)]">{stateCounts.topics + stateCounts.diary}</span>
          </button>
          <button
            type="button"
            onclick={() => { activeSection = 'files'; }}
            class="{navBase} {activeSection === 'files' ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-secondary)]'}"
          >
            <Files class="w-4 h-4 shrink-0" />
            <span>{t.sections.files}</span>
            {#if fileTouched.memory || fileTouched.user}
              <span class="ml-auto w-1.5 h-1.5 rounded-full bg-[var(--accent)]"></span>
            {/if}
          </button>
          <button type="button" onclick={() => activeSection = 'snapshots'}
            class="{navBase} {activeSection === 'snapshots' ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:bg-white/[0.04]'}">
            <History class="w-4 h-4 shrink-0" /><span>{labels.snapshots}</span>
          </button>
        </nav>

        <div class="overflow-y-auto pr-1 flex flex-col sow-scroll min-h-0 h-full">
          {#if activeSection === 'state'}
            <div class="flex flex-col gap-3">
              
              <div class="{panelCls} relative overflow-hidden p-5 flex flex-col items-center gap-4 text-center">
                <span class="pointer-events-none absolute -top-24 left-1/2 h-56 w-[420px] -translate-x-1/2 rounded-full bg-[var(--accent)]/[0.09] blur-3xl"></span>
                <div class="relative w-full max-w-[440px] h-60 rounded-2xl border border-[var(--accent)]/25 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.05),rgba(0,0,0,0.45))] overflow-hidden shrink-0 shadow-[inset_0_0_40px_rgba(0,0,0,0.45)]">
                  
                  <span class="absolute inset-0 opacity-[0.5]" style="background-image: linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px); background-size: 22px 22px;"></span>
                  
                  <span
                    class="absolute w-40 h-40 rounded-full blur-3xl transition-all duration-500"
                    style="left: calc({(moodWarmth + 1) * 50}% - 5rem); top: calc({(1 - moodEnergy) * 50}% - 5rem); background: var(--accent-glow); opacity: 0.22;"
                  ></span>
                  
                  <span class="absolute left-1/2 top-2 bottom-2 w-px bg-gradient-to-b from-transparent via-[var(--accent)]/40 to-transparent"></span>
                  <span class="absolute top-1/2 left-2 right-2 h-px bg-gradient-to-r from-transparent via-[var(--accent)]/40 to-transparent"></span>
                  <span class="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--accent)]/50"></span>
                  
                  <span class="absolute top-1.5 left-1/2 -translate-x-1/2 rounded-full border border-[var(--glass-border)] bg-black/50 px-2 py-px text-[8px] font-semibold uppercase tracking-[0.2em] {muted}">{t.moodPanel.alert}</span>
                  <span class="absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded-full border border-[var(--glass-border)] bg-black/50 px-2 py-px text-[8px] font-semibold uppercase tracking-[0.2em] {muted}">{t.moodPanel.flat}</span>
                  <span class="absolute left-2 top-1/2 -translate-y-1/2 rounded-full border border-[var(--glass-border)] bg-black/50 px-2 py-px text-[8px] font-semibold uppercase tracking-[0.2em] {muted}">{t.moodPanel.cold}</span>
                  <span class="absolute right-2 top-1/2 -translate-y-1/2 rounded-full border border-[var(--glass-border)] bg-black/50 px-2 py-px text-[8px] font-semibold uppercase tracking-[0.2em] {muted}">{t.moodPanel.warm}</span>
                  
                  <span
                    class="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-500"
                    style="left: {(moodWarmth + 1) * 50}%; top: {(1 - moodEnergy) * 50}%;"
                  >
                    <span class="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-[var(--accent)]/25"></span>
                    <span class="relative block w-3.5 h-3.5 rounded-full bg-[var(--accent)] ring-4 ring-[var(--accent)]/20" style="box-shadow: 0 0 16px var(--accent-glow), 0 0 4px var(--accent);"></span>
                  </span>
                  
                  <span class="absolute left-2 top-2 h-3 w-3 rounded-tl-md border-l border-t border-white/20"></span>
                  <span class="absolute right-2 top-2 h-3 w-3 rounded-tr-md border-r border-t border-white/20"></span>
                  <span class="absolute bottom-2 left-2 h-3 w-3 rounded-bl-md border-b border-l border-white/20"></span>
                  <span class="absolute bottom-2 right-2 h-3 w-3 rounded-br-md border-b border-r border-white/20"></span>
                </div>
                <div class="flex flex-col items-center gap-1.5">
                  <span class="text-lg font-bold text-[var(--text-primary)] leading-none">{emotionName}</span>
                  <div class="flex items-center gap-1.5" aria-label={t.intensityLabel.replace('{intensity}', String(intensity))}>
                    {#each [1, 2, 3, 4, 5] as dot}
                      <span class="w-5 h-1.5 rounded-full {dot <= intensity ? 'bg-[var(--accent)]' : 'bg-white/10'}"></span>
                    {/each}
                    <span class="ml-1 font-mono text-[11px] {muted}">{intensity}/5</span>
                  </div>
                  <span class="font-mono text-[11px] {muted}">{t.moodPanel.warmth} {moodWarmth.toFixed(1)} · {t.moodPanel.energy} {moodEnergy.toFixed(1)}</span>
                </div>
                {#if memoryStore.charState.latest_realization.trim()}
                  <p class="text-xs italic text-[var(--text-secondary)] leading-relaxed select-text max-w-md">
                    «{memoryStore.charState.latest_realization}»
                  </p>
                {:else}
                  <p class="text-[11px] {muted}">{t.moodPanel.noRealization}</p>
                {/if}
              </div>

              
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div class="{panelCls} p-3.5 flex flex-col gap-1.5">
                  <div class="flex items-center gap-2">
                    <Target class="w-4 h-4 shrink-0 text-[var(--accent)]" />
                    <span class="{sectionTitle}">{t.moodPanel.want}</span>
                  </div>
                  <p class="text-xs text-[var(--text-primary)] leading-relaxed select-text">{memoryStore.charState.want || t.moodPanel.noWant}</p>
                  <span class="text-[10px] leading-snug {muted}">{t.moodPanel.wantHint}</span>
                </div>
                <div class="{panelCls} p-3.5 flex flex-col gap-1.5">
                  <div class="flex items-center gap-2">
                    <ShieldAlert class="w-4 h-4 shrink-0 text-[var(--text-muted)]" />
                    <span class="{sectionTitle}">{t.moodPanel.fear}</span>
                  </div>
                  <p class="text-xs text-[var(--text-primary)] leading-relaxed select-text">{memoryStore.charState.fear || t.moodPanel.noFear}</p>
                  <span class="text-[10px] leading-snug {muted}">{t.moodPanel.fearHint}</span>
                </div>
                <div class="{panelCls} p-3.5 flex flex-col gap-1.5">
                  <div class="flex items-center gap-2">
                    <Sprout class="w-4 h-4 shrink-0 text-[var(--text-muted)]" />
                    <span class="{sectionTitle}">{t.moodPanel.habitForming}</span>
                  </div>
                  <p class="text-xs text-[var(--text-primary)] leading-relaxed select-text">{memoryStore.charState.habit_forming || t.moodPanel.noHabit}</p>
                  <span class="text-[10px] leading-snug {muted}">{t.moodPanel.habitHint}</span>
                </div>
              </div>

              
              <div class="{panelCls} p-4 flex flex-col gap-3">
                <div class="{sectionTitle} flex items-center gap-2"><Compass class="w-3.5 h-3.5" /><span>{t.databaseTab.cognitiveDrives}</span></div>
                <div class="flex flex-col gap-1">
                  <span class="text-[10px] uppercase tracking-wider {muted}">{t.databaseTab.agendaLabel}</span>
                  <p class="text-xs text-[var(--text-primary)] leading-relaxed select-text">{localizedOr(memoryStore.charState.cognitive_drive.active_agenda, t.databaseTab.defaultAgenda)}</p>
                  <span class="text-[10px] leading-snug {muted}">{t.moodPanel.agendaHint}</span>
                </div>
                <div class="flex flex-col gap-1 pt-2 border-t border-[var(--glass-border)]">
                  <span class="text-[10px] uppercase tracking-wider {muted}">{t.databaseTab.focusLabel}</span>
                  <p class="text-xs text-[var(--text-primary)] leading-relaxed select-text">{localizedOr(memoryStore.charState.cognitive_drive.immediate_focus, t.databaseTab.defaultFocus)}</p>
                  <span class="text-[10px] leading-snug {muted}">{t.moodPanel.focusHint}</span>
                </div>
                <div class="flex flex-col gap-1 pt-2 border-t border-[var(--glass-border)]">
                  <span class="text-[10px] uppercase tracking-wider {muted}">{t.databaseTab.psychologicalTension}</span>
                  <p class="text-xs text-[var(--text-secondary)] leading-relaxed select-text">{localizedOr(memoryStore.charState.internal_state.psychological_tension, t.databaseTab.noTension)}</p>
                </div>
              </div>

              {#if memoryStore.charState.cognitive_dissonance && memoryStore.charState.cognitive_dissonance.trim() !== 'None.'}
                <div class="rounded-[var(--ui-radius)] border border-[var(--warning)]/40 bg-[var(--warning)]/[0.06] p-4 flex items-start gap-3">
                  <AlertTriangle class="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
                  <div class="flex flex-col gap-1 text-xs">
                    <span class="{sectionTitle} !text-[var(--warning)]">{t.databaseTab.cognitiveDissonance}</span>
                    <p class="text-[var(--text-primary)] leading-relaxed select-text">{memoryStore.charState.cognitive_dissonance}</p>
                  </div>
                </div>
              {/if}

              
              <div class="flex flex-col gap-2">
                <div class="flex items-center justify-between">
                  <span class={sectionTitle}>{t.debtsPanel.title} · {memoryStore.charState.debts.length}</span>
                  <button onclick={() => { addingFor = addingFor === 'debt' ? null : 'debt'; newFactText = ''; }} class={ghostBtn}>
                    <Plus class="w-3 h-3" /><span>{addingFor === 'debt' ? t.debtsPanel.closeBtn : t.debtsPanel.addBtn}</span>
                  </button>
                </div>
                {#if addingFor === 'debt'}
                  <div class="{panelCls} p-3 flex items-center gap-2">
                    <input
                      type="text"
                      bind:value={newFactText}
                      placeholder={t.debtsPanel.newPlaceholder}
                      onkeydown={(e) => { if (e.key === 'Enter') handleAddFact(); if (e.key === 'Escape') addingFor = null; }}
                      class="flex-1 {fieldInput}"
                    />
                    <button onclick={handleAddFact} disabled={!newFactText.trim()} class={primaryBtn}>{t.debtsPanel.addAction}</button>
                  </div>
                {/if}
                {#if memoryStore.charState.debts.length === 0}
                  <div class="{panelCls} p-4 text-center {muted}">{t.debtsPanel.empty}</div>
                {:else}
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {#each memoryStore.charState.debts as debt}
                      <div class={listRow}>
                        {#if editingFactCategory === 'debt' && editingFactOriginal === debt.text}
                          <div class="flex flex-col gap-2 w-full">
                            <input
                              type="text"
                              bind:value={editingFactText}
                              class={fieldInput}
                              onkeydown={(e) => { if (e.key === 'Enter') handleSaveEditedFact(); if (e.key === 'Escape') cancelEditingFact(); }}
                            />
                            <div class="flex items-center justify-end gap-1.5">
                              <button onclick={cancelEditingFact} class={ghostBtn}>{t.editFact.cancelFactBtn}</button>
                              <button onclick={handleSaveEditedFact} class={primaryBtn}>{t.editFact.saveFactBtn}</button>
                            </div>
                          </div>
                        {:else}
                          <div class="flex flex-col gap-1 flex-1 min-w-0">
                            <p class="text-xs text-[var(--text-primary)] leading-relaxed select-text">{withoutRefs(debt.text)}</p>
                            {#if debt.date}<span class="text-[10px] font-mono flex items-center gap-1 {muted}"><Clock class="w-3 h-3" />{debt.date}</span>{/if}
                          </div>
                          <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onclick={() => startEditingFact('debt', debt.text)} use:tooltip={{ text: t.editFact.editTooltip, position: 'top' }} class="p-1.5 rounded-[var(--ui-radius-sm)] {muted} hover:text-[var(--text-primary)] transition-colors cursor-pointer"><Edit3 class="w-3.5 h-3.5" /></button>
                            <button onclick={() => handleQuickForgetFact('debt', debt.text)} use:tooltip={{ text: t.debtsPanel.deleteTooltip, position: 'top' }} class={dangerIconBtn}><Trash2 class="w-3.5 h-3.5" /></button>
                          </div>
                        {/if}
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>

              
              <div class="{panelCls} p-4 flex flex-col gap-2.5">
                <div class={sectionTitle}>{t.becomingPanel.title} · {memoryStore.charState.becoming.length}</div>
                {#if memoryStore.charState.becoming.length === 0}
                  <div class="text-xs text-center {muted} py-2">{t.becomingPanel.empty}</div>
                {:else}
                  <div class="flex flex-col gap-0">
                    {#each memoryStore.charState.becoming.slice().reverse() as step, i}
                      <div class="flex gap-3">
                        <div class="flex flex-col items-center">
                          <span class="w-2 h-2 rounded-full bg-[var(--accent)] mt-1.5 shrink-0"></span>
                          {#if i < memoryStore.charState.becoming.length - 1}
                            <span class="w-px flex-1 bg-[var(--glass-border)]"></span>
                          {/if}
                        </div>
                        <div class="flex flex-col gap-0.5 pb-3 min-w-0">
                          <span class="font-mono text-[10px] {muted}">{step.date || '—'}{#if step.episode} · {t.becomingPanel.episodeLabel}: {step.episode}{/if}</span>
                          <p class="text-xs text-[var(--text-secondary)] leading-relaxed select-text">
                            {#if step.before}<span class="line-through opacity-70">{step.before}</span> → {/if}<span class="text-[var(--text-primary)]">{step.after || step.text}</span>
                          </p>
                        </div>
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>
            </div>
          {:else if activeSection === 'bonds'}
            <div class="flex flex-col gap-3">
              
              <div class="{panelCls} p-4 flex flex-col gap-2.5">
                <div class="flex items-center gap-3">
                  {#if dossierAvatar}
                    <img src={dossierAvatar} alt={dossierName} class="w-10 h-10 rounded-full object-cover border border-[var(--accent)]/30 shrink-0" />
                  {:else}
                    <span class="w-10 h-10 rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-center text-base font-bold text-[var(--text-primary)] shrink-0 select-none">
                      {(dossierName || '?')[0]}
                    </span>
                  {/if}
                  <div class="flex flex-col gap-0.5 min-w-0">
                    <span class="text-sm font-bold text-[var(--text-primary)] truncate">{dossierName}</span>
                    <span class="text-[11px] {muted} truncate">{localizedOr(memoryStore.userState.role_in_story, t.userTab.notRecorded)}</span>
                  </div>
                  <div class="ml-auto flex items-center gap-1.5 shrink-0">
                    <span class="px-2 py-0.5 rounded-full bg-white/[0.04] border border-[var(--glass-border)] text-[10px] font-mono {muted}">{t.attitudePanel.daysKnown} {memoryStore.userState.days_known ?? 0}</span>
                  </div>
                </div>
                <p class="text-xs text-[var(--text-secondary)] leading-relaxed select-text">{localizedOr(dossierDesc, t.userTab.notRecorded)}</p>
                <div class="flex items-center gap-4 text-[11px] pt-2 border-t border-[var(--glass-border)]">
                  <span class={muted}>{t.attitudePanel.lastSeen} <span class="font-mono text-[var(--text-primary)]">{memoryStore.userState.last_seen || t.attitudePanel.neverSeen}</span></span>
                </div>
              </div>

              
              <div class="{panelCls} p-5 flex flex-col gap-2">
                <div class="{sectionTitle}">{t.userTab.dynamicTension}</div>
                {#if (memoryStore.userState.dynamic_description || '').trim() && !isPlaceholderDefault(memoryStore.userState.dynamic_description) && memoryStore.userState.dynamic_description !== t.userTab.defaultDynamic}
                  <p class="text-[13px] text-[var(--text-primary)] leading-relaxed select-text first-letter:float-left first-letter:mr-1.5 first-letter:text-[19px] first-letter:font-bold first-letter:leading-[21px] first-letter:text-[var(--accent)]">{memoryStore.userState.dynamic_description.trim()}</p>
                {:else}
                  <p class="text-xs {muted}">{t.userTab.defaultDynamic}</p>
                {/if}
                {#if memoryStore.userState.unspoken_tension && memoryStore.userState.unspoken_tension !== 'None.'}
                  <p class="text-[11px] italic {muted} leading-relaxed pt-2 border-t border-[var(--glass-border)] select-text">
                    P.S. {memoryStore.userState.unspoken_tension}
                  </p>
                {/if}
              </div>

              
              <div class="{panelCls} p-4 flex flex-col gap-3">
                <div class="{sectionTitle}">{t.attitudePanel.title}</div>
                <div class="flex flex-col gap-2.5">
                  <div class="flex flex-col gap-1">
                    <div class="flex items-baseline justify-between gap-2">
                      <span class="text-[11px] {muted}">{t.attitudePanel.trustScore}</span>
                      <span class="font-mono text-[11px] text-[var(--text-primary)]">{memoryStore.userState.trust_score ?? 5}/10 · {trustLevelLabel(memoryStore.userState.trust_level)}</span>
                    </div>
                    <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div class="h-full rounded-full bg-[var(--accent)] transition-all" style="width: {(memoryStore.userState.trust_score ?? 5) * 10}%"></div>
                    </div>
                  </div>
                  <div class="flex flex-col gap-1">
                    <div class="flex items-baseline justify-between gap-2">
                      <span class="text-[11px] {muted}">{t.attitudePanel.intimacyScore}</span>
                      <span class="font-mono text-[11px] text-[var(--text-primary)]">{memoryStore.userState.intimacy_score ?? 2}/10</span>
                    </div>
                    <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div class="h-full rounded-full bg-[var(--accent)]/60 transition-all" style="width: {(memoryStore.userState.intimacy_score ?? 2) * 10}%"></div>
                    </div>
                  </div>
                </div>
              </div>

              
              <div class="flex flex-col gap-2">
                <div class="flex items-center justify-between">
                  <span class={sectionTitle}>{t.promisesPanel.title} · {memoryStore.userState.promises.filter((p) => (p.status || 'open') === 'open').length}/{memoryStore.userState.promises.length}</span>
                  <button onclick={() => { addingFor = addingFor === 'promise' ? null : 'promise'; newFactText = ''; }} class={ghostBtn}>
                    <Plus class="w-3 h-3" /><span>{addingFor === 'promise' ? t.promisesPanel.closeBtn : t.promisesPanel.addBtn}</span>
                  </button>
                </div>
                {#if addingFor === 'promise'}
                  <div class="{panelCls} p-3 flex items-center gap-2">
                    <input
                      type="text"
                      bind:value={newFactText}
                      placeholder={t.promisesPanel.newPlaceholder}
                      onkeydown={(e) => { if (e.key === 'Enter') handleAddFact(); if (e.key === 'Escape') addingFor = null; }}
                      class="flex-1 {fieldInput}"
                    />
                    <button onclick={handleAddFact} disabled={!newFactText.trim()} class={primaryBtn}>{t.promisesPanel.addAction}</button>
                  </div>
                {/if}
                {#if memoryStore.userState.promises.length === 0}
                  <div class="{panelCls} p-4 text-center {muted}">{t.promisesPanel.empty}</div>
                {:else}
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {#each memoryStore.userState.promises as promise}
                      {@const promiseStatus = promise.status || 'open'}
                      <div class={listRow}>
                        {#if editingFactCategory === 'promise' && editingFactOriginal === promise.text}
                          <div class="flex flex-col gap-2 w-full">
                            <input
                              type="text"
                              bind:value={editingFactText}
                              class={fieldInput}
                              onkeydown={(e) => { if (e.key === 'Enter') handleSaveEditedFact(); if (e.key === 'Escape') cancelEditingFact(); }}
                            />
                            <div class="flex items-center justify-end gap-1.5">
                              <button onclick={cancelEditingFact} class={ghostBtn}>{t.editFact.cancelFactBtn}</button>
                              <button onclick={handleSaveEditedFact} class={primaryBtn}>{t.editFact.saveFactBtn}</button>
                            </div>
                          </div>
                        {:else}
                          <div class="flex flex-col gap-1 flex-1 min-w-0">
                            <span class="text-[9px] uppercase font-semibold {promiseStatus === 'kept' ? 'text-[var(--success)]' : promiseStatus === 'broken' ? 'text-[var(--danger)]' : muted}">
                              {promiseStatus === 'kept' ? t.promisesPanel.statusKept : promiseStatus === 'broken' ? t.promisesPanel.statusBroken : t.promisesPanel.statusOpen}
                            </span>
                            <p class="text-xs leading-relaxed select-text {promiseStatus === 'kept' ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'}">{withoutRefs(promise.text)}</p>
                            {#if promise.date}<span class="text-[10px] font-mono flex items-center gap-1 {muted}"><Clock class="w-3 h-3" />{promise.date}</span>{/if}
                          </div>
                          <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                            {#if promiseStatus === 'open'}
                              <button onclick={() => memoryStore.setPromiseStatus(promise.text, 'kept')} use:tooltip={{ text: t.promisesPanel.markKept, position: 'top' }} class="p-1.5 rounded-[var(--ui-radius-sm)] text-[var(--success)] hover:bg-white/10 transition-colors cursor-pointer"><CheckSquare class="w-3.5 h-3.5" /></button>
                              <button onclick={() => memoryStore.setPromiseStatus(promise.text, 'broken')} use:tooltip={{ text: t.promisesPanel.markBroken, position: 'top' }} class="p-1.5 rounded-[var(--ui-radius-sm)] text-[var(--warning)] hover:bg-white/10 transition-colors cursor-pointer"><X class="w-3.5 h-3.5" /></button>
                            {:else}
                              <button onclick={() => memoryStore.setPromiseStatus(promise.text, 'open')} use:tooltip={{ text: t.promisesPanel.markReopen, position: 'top' }} class="p-1.5 rounded-[var(--ui-radius-sm)] {muted} hover:text-[var(--text-primary)] transition-colors cursor-pointer"><RefreshCw class="w-3.5 h-3.5" /></button>
                            {/if}
                            <button onclick={() => startEditingFact('promise', promise.text)} use:tooltip={{ text: t.editFact.editTooltip, position: 'top' }} class="p-1.5 rounded-[var(--ui-radius-sm)] {muted} hover:text-[var(--text-primary)] transition-colors cursor-pointer"><Edit3 class="w-3.5 h-3.5" /></button>
                            <button onclick={() => handleQuickForgetFact('promise', promise.text)} use:tooltip={{ text: t.promisesPanel.deleteTooltip, position: 'top' }} class={dangerIconBtn}><Trash2 class="w-3.5 h-3.5" /></button>
                          </div>
                        {/if}
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>

              {#each [
                { cat: 'identity' as FactCategory, title: t.databaseTab.coreIdentityTitle.replace('{count}', String(memoryStore.charState.core_identity.length)), items: memoryStore.charState.core_identity, placeholder: t.databaseTab.newFactPlaceholder, delTip: t.databaseTab.deleteFactTooltip, empty: t.databaseTab.emptyIdentity, addLabel: t.databaseTab.addFactBtn },
                { cat: 'preference' as FactCategory, title: t.userTab.preferencesTitle.replace('{count}', String(memoryStore.userState.preferences_habits.length)), items: memoryStore.userState.preferences_habits, placeholder: t.userTab.newPreferencePlaceholder, delTip: t.userTab.deletePreferenceTooltip, empty: t.userTab.emptyPreferences, addLabel: t.userTab.addPreferenceBtn },
                { cat: 'milestone' as FactCategory, title: t.userTab.milestonesTitle.replace('{count}', String(memoryStore.userState.shared_milestones_promises.length)), items: memoryStore.userState.shared_milestones_promises, placeholder: t.userTab.newMilestonePlaceholder, delTip: t.userTab.deleteMilestoneTooltip, empty: t.userTab.emptyMilestones, addLabel: t.userTab.addMilestoneBtn },
              ] as group}
                <div class="flex flex-col gap-2">
                  <div class="flex items-center justify-between">
                    <span class={sectionTitle}>{group.title}</span>
                    <button onclick={() => { addingFor = addingFor === group.cat ? null : group.cat; newFactText = ''; }} class={ghostBtn}>
                      <Plus class="w-3 h-3" /><span>{addingFor === group.cat ? t.userTab.closeBtn : group.addLabel}</span>
                    </button>
                  </div>
                  {#if addingFor === group.cat}
                    <div class="{panelCls} p-3 flex items-center gap-2">
                      <input
                        type="text"
                        bind:value={newFactText}
                        placeholder={group.placeholder}
                        onkeydown={(e) => { if (e.key === 'Enter') handleAddFact(); if (e.key === 'Escape') addingFor = null; }}
                        class="flex-1 {fieldInput}"
                      />
                      <button onclick={handleAddFact} disabled={!newFactText.trim()} class={primaryBtn}>{t.userTab.addBtn}</button>
                    </div>
                  {/if}
                  {#if group.items.length === 0}
                    <div class="{panelCls} p-4 text-center {muted}">{group.empty}</div>
                  {:else}
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {#each group.items as fact}
                        <div class={listRow}>
                          {#if editingFactCategory === group.cat && editingFactOriginal === fact.text}
                            <div class="flex flex-col gap-2 w-full">
                              <input
                                type="text"
                                bind:value={editingFactText}
                                class={fieldInput}
                                onkeydown={(e) => { if (e.key === 'Enter') handleSaveEditedFact(); if (e.key === 'Escape') cancelEditingFact(); }}
                              />
                              <div class="flex items-center justify-end gap-1.5">
                                <button onclick={cancelEditingFact} class={ghostBtn}>{t.editFact.cancelFactBtn}</button>
                                <button onclick={handleSaveEditedFact} class={primaryBtn}>{t.editFact.saveFactBtn}</button>
                              </div>
                            </div>
                          {:else}
                            <div class="flex flex-col gap-1 flex-1 min-w-0">
                              <p class="text-xs text-[var(--text-primary)] leading-relaxed select-text">{withoutRefs(fact.text)}</p>
                              {#if fact.date}<span class="text-[10px] font-mono flex items-center gap-1 {muted}"><Clock class="w-3 h-3" />{fact.date}</span>{/if}
                            </div>
                            <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onclick={() => startEditingFact(group.cat, fact.text)} use:tooltip={{ text: t.editFact.editTooltip, position: 'top' }} class="p-1.5 rounded-[var(--ui-radius-sm)] {muted} hover:text-[var(--text-primary)] transition-colors cursor-pointer"><Edit3 class="w-3.5 h-3.5" /></button>
                              <button onclick={() => handleQuickForgetFact(group.cat, fact.text)} use:tooltip={{ text: group.delTip, position: 'top' }} class={dangerIconBtn}><Trash2 class="w-3.5 h-3.5" /></button>
                            </div>
                          {/if}
                        </div>
                      {/each}
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          {:else if activeSection === 'history'}
            <div class="flex flex-col gap-3 h-[480px]">
              <div class="flex items-center gap-2 h-10 shrink-0">
                <SowSearch
                  bind:value={historyQuery}
                  placeholder={t.historyTab.searchPlaceholder}
                  class="flex-1 min-w-0"
                />
                <div class="flex items-center gap-1 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] p-0.5 shrink-0">
                  {#each [
                    { v: 'all' as HistoryFilter, label: t.historyTab.filterAll },
                    { v: 'topics' as HistoryFilter, label: t.historyTab.filterEpisodes },
                    { v: 'diary' as HistoryFilter, label: t.historyTab.filterDiary },
                  ] as f}
                    <button
                      type="button"
                      onclick={() => { historyFilter = f.v; }}
                      class="px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer {historyFilter === f.v ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
                    >{f.label}</button>
                  {/each}
                </div>
                {#if historyFilter === 'diary'}
                  <button onclick={handleGenerateDiary} disabled={memoryStore.isGeneratingDiary} class="{ghostBtn} shrink-0">
                    {#if memoryStore.isGeneratingDiary}<RefreshCw class="w-3.5 h-3.5 animate-spin" /><span>{t.diaryTab.generating}</span>
                    {:else}<Sparkles class="w-3.5 h-3.5" /><span>{t.diaryTab.generateBtn}</span>{/if}
                  </button>
                {:else}
                  <button onclick={() => { isCreatingTopic = true; }} class="{primaryBtn} shrink-0"><Plus class="w-3.5 h-3.5" /><span>{t.topicsTab.newTopicBtn}</span></button>
                {/if}
              </div>
              <div class="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3 min-h-0">
                <div class="{panelCls} p-2 overflow-y-auto flex flex-col gap-1.5 sow-scroll">
                  {#if historyList.length === 0}
                    <div class="py-12 text-center text-xs flex flex-col items-center gap-2 {muted}">
                      <History class="w-8 h-8 opacity-40" /><span>{t.historyTab.emptyList}</span>
                    </div>
                  {:else}
                    {#each historyList as item (item.key)}
                      <button
                        type="button"
                        onclick={() => selectHistory(item)}
                        class="text-left rounded-[var(--ui-radius-sm)] border px-3 py-2.5 flex flex-col gap-1 transition-colors cursor-pointer
                          {historySelKey === item.key
                            ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'border-[var(--glass-border)] bg-white/[0.02] text-[var(--text-secondary)] hover:bg-white/[0.05] hover:text-[var(--text-primary)]'}"
                      >
                        <div class="flex items-center gap-1.5">
                          {#if item.kind === 'diary'}
                            <Calendar class="w-3 h-3 shrink-0 {muted}" />
                          {:else}
                            <BookOpen class="w-3 h-3 shrink-0 {muted}" />
                          {/if}
                          <span class="font-semibold text-xs truncate flex-1">{item.title}</span>
                        </div>
                        <p class="text-[11px] leading-snug line-clamp-2 {item.kind === 'diary' ? 'italic' : ''} {muted}">«{item.preview}…»</p>
                      </button>
                    {/each}
                  {/if}
                </div>
                <div class="{panelCls} md:col-span-2 p-4 flex flex-col min-h-0">
                  {#if historySel}
                    <div class="flex flex-col h-full gap-3">
                      <div class="flex items-center justify-between border-b border-[var(--glass-border)] pb-2.5 flex-wrap gap-2">
                        <div class="flex items-center gap-2 min-w-0">
                          {#if historySel.kind === 'diary'}
                            <Calendar class="w-4 h-4 shrink-0 {muted}" />
                          {:else}
                            <BookOpen class="w-4 h-4 shrink-0 {muted}" />
                          {/if}
                          <span class="font-semibold text-xs text-[var(--text-primary)] truncate">{historySel.title}</span>
                        </div>
                        <div class="flex items-center gap-2">
                          <button onclick={() => { historyEditing = !historyEditing; }} class={ghostBtn}>
                            {#if historyEditing}<Eye class="w-3.5 h-3.5" /><span>{historySel.kind === 'diary' ? t.diaryTab.readBtn : t.topicsTab.viewBtn}</span>
                            {:else}<Edit3 class="w-3.5 h-3.5" /><span>{historySel.kind === 'diary' ? t.diaryTab.editBtn : t.topicsTab.editBtn}</span>{/if}
                          </button>
                          {#if historyEditing}
                            <button onclick={handleSaveHistory} class={primaryBtn}><Save class="w-3.5 h-3.5" /><span>{historySel.kind === 'diary' ? t.diaryTab.saveBtn : t.topicsTab.saveBtn}</span></button>
                          {/if}
                          {#if confirmDeleteKey === historySel.key}
                            <div class="flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] border border-[var(--danger)]/40 bg-[var(--danger)]/[0.06] px-2 py-1">
                              <span class="text-[10px] text-[var(--danger)]">{historySel.kind === 'diary' ? t.diaryTab.deleteConfirm : t.topicsTab.deleteConfirm}</span>
                              <button onclick={handleDeleteHistory} class="rounded-[var(--ui-radius-sm)] bg-[var(--danger)] px-2 py-0.5 text-[10px] font-semibold text-white cursor-pointer">{historySel.kind === 'diary' ? t.diaryTab.yes : t.topicsTab.yes}</button>
                              <button onclick={() => confirmDeleteKey = null} class="rounded-[var(--ui-radius-sm)] bg-white/10 hover:bg-white/20 px-2 py-0.5 text-[10px] text-[var(--text-secondary)] cursor-pointer">{historySel.kind === 'diary' ? t.diaryTab.no : t.topicsTab.no}</button>
                            </div>
                          {:else}
                            <button onclick={() => { if (historySel) confirmDeleteKey = historySel.key; }} use:tooltip={{ text: historySel.kind === 'diary' ? t.diaryTab.deleteTooltip : t.topicsTab.deleteTooltip, position: 'top' }} class={dangerIconBtn}><Trash2 class="w-3.5 h-3.5" /></button>
                          {/if}
                        </div>
                      </div>
                      {#if historyEditing}
                        <textarea bind:value={historyEditContent} class="{fieldInput} flex-1 resize-none font-mono leading-relaxed sow-scroll"></textarea>
                      {:else if historySel.kind === 'diary'}
                        <div class="flex-1 overflow-y-auto rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-[var(--bg-secondary)] p-5 font-serif text-sm text-[var(--text-primary)] leading-relaxed sow-scroll">
                          <div class="italic border-l-2 border-[var(--accent)]/40 pl-4 select-text flex flex-col gap-1">{@html renderHistoryMarkdown(currentHistoryContent(historySel))}</div>
                        </div>
                      {:else}
                        <div class="flex-1 overflow-y-auto rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-[var(--bg-secondary)] p-4 text-xs text-[var(--text-secondary)] leading-relaxed sow-scroll select-text flex flex-col gap-1">{@html renderHistoryMarkdown(currentHistoryContent(historySel))}</div>
                      {/if}
                    </div>
                  {:else}
                    <div class="h-full flex items-center justify-center {muted}">{t.historyTab.emptySelect}</div>
                  {/if}
                </div>
              </div>
            </div>
          {:else if activeSection === 'snapshots'}
            <div class="space-y-3">
              <h3 class={sectionTitle}>{labels.snapshots}</h3>
              <p class="text-xs leading-relaxed {muted}">{labels.snapshotHint}</p>
              {#if snapshotError}<p class="text-rose-300 text-xs">{snapshotError}</p>{/if}
              {#each snapshots as id (id)}
                <div class="flex flex-wrap items-center justify-between gap-3 p-3 border border-[var(--glass-border)] rounded-xl">
                  <span class="text-sm tabular-nums">{new Date(Number(id)).toLocaleString(i18n.localeCode)}</span>
                  <button type="button" disabled={memoryBusy || restoring || fileTouched.memory || fileTouched.user}
                    class={ghostBtn} onclick={() => restoreSnapshot(id)}>{pendingRestore === id ? labels.confirmRestore : labels.restore}</button>
                </div>
              {:else}
                <p class="text-sm {muted}">{memoryBusy ? '…' : labels.noSnapshots}</p>
              {/each}
            </div>
          {:else if activeSection === 'files'}
            <div class="flex flex-col gap-3">
              <p class="{muted} text-[11px] leading-relaxed">{t.filesTab.subtitle}</p>
              <div class="flex items-center gap-1 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] p-0.5 self-start">
                {#each [
                  { v: 'memory' as const, label: t.filesTab.memoryFile },
                  { v: 'user' as const, label: t.filesTab.userFile },
                ] as f}
                  <button
                    type="button"
                    onclick={() => switchFile(f.v)}
                    class="px-3 py-1.5 rounded-md text-xs font-mono font-medium transition-colors cursor-pointer {fileKind === f.v ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
                  >{f.label}</button>
                {/each}
              </div>
              <div class="flex items-center justify-between text-[11px]">
                <span class="font-mono {fileBuffers[fileKind].trim().length >= fileMin ? 'text-[var(--text-secondary)]' : 'text-[var(--danger)]'}">
                  {t.filesTab.charsCounter.replace('{count}', String(fileBuffers[fileKind].trim().length)).replace('{min}', String(fileMin))}
                </span>
                {#if fileDirty}
                  <span class="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span class="w-1.5 h-1.5 rounded-full bg-[var(--accent)]"></span>{t.filesTab.unsavedBadge}
                  </span>
                {:else}
                  <span class="{muted}">{t.filesTab.savedBadge}</span>
                {/if}
              </div>
              <textarea
                bind:value={fileBuffers[fileKind]}
                oninput={() => { fileTouched[fileKind] = true; }}
                onfocus={() => memoryStore.beginManualEdit()}
                rows="14"
                class="{fieldInput} resize-none font-mono leading-relaxed sow-scroll"
              ></textarea>
              <div class="flex items-center justify-end gap-2 flex-wrap">
                <button onclick={handleDiscardFile} disabled={!fileDirty} class={ghostBtn}>{t.filesTab.cancelBtn}</button>
                <button onclick={handleSaveFile} disabled={!fileDirty || fileSaving} class={primaryBtn}>
                  {#if fileSaving}<RefreshCw class="w-3.5 h-3.5 animate-spin" />
                  {:else}<Save class="w-3.5 h-3.5" />{/if}
                  <span>{t.filesTab.saveBtn}</span>
                </button>
              </div>

              {#if lastSaveForFile}
                <div class="{panelCls} p-3.5 flex flex-col gap-2 text-[11px]">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="{muted} shrink-0">{t.filesTab.savedPathLabel}</span>
                    <span class="font-mono text-[var(--text-secondary)] truncate" title={lastSaveForFile.path}>{savedPathShort}</span>
                  </div>
                  {#if lastSaveForFile.unparsed_sections.length > 0}
                    <div class="flex flex-col gap-1 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] px-3 py-2">
                      <span class={muted}>{t.filesTab.unparsedTitle}</span>
                      <span class="font-mono text-[var(--text-secondary)]">{lastSaveForFile.unparsed_sections.join(' · ')}</span>
                    </div>
                  {/if}
                </div>
              {/if}

              <div class="flex items-center gap-2 flex-wrap">
                <button onclick={handleOpenCoreFolder} use:tooltip={{ text: t.filesTab.openCoreTip, position: 'top' }} class={ghostBtn}>
                  <FolderOpen class="w-3.5 h-3.5" /><span>{t.filesTab.openCoreBtn}</span>
                </button>
                <button onclick={() => memoryStore.openFolder(false)} use:tooltip={{ text: t.filesTab.openChatTip, position: 'top' }} class={ghostBtn}>
                  <FolderOpen class="w-3.5 h-3.5" /><span>{t.filesTab.openChatBtn}</span>
                </button>
                <button onclick={handleReloadFiles} class={ghostBtn}>
                  <RefreshCw class="w-3.5 h-3.5 {memoryStore.isLoading ? 'animate-spin' : ''}" /><span>{t.filesTab.reloadBtn}</span>
                </button>
              </div>

              <div class="{panelCls} p-4 flex flex-col gap-2">
                <div class="{sectionTitle} flex items-center gap-2"><Eye class="w-3.5 h-3.5" /><span>{t.filesTab.eyesTitle}</span></div>
                <p class="text-[11px] {muted} leading-relaxed">{t.filesTab.eyesHint}</p>
                <div class="rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-[var(--bg-secondary)] p-3 font-mono text-[11px] text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed max-h-44 overflow-y-auto sow-scroll select-text">{t.filesTab.eyesMemoryLabel}&#10;{(memoryStore.memoryMd || '').trim().slice(0, 1500)}{memoryStore.memoryMd.trim().length > 1500 ? '\n…' : ''}</div>
                <div class="rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-[var(--bg-secondary)] p-3 font-mono text-[11px] text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed max-h-44 overflow-y-auto sow-scroll select-text">{t.filesTab.eyesUserLabel}&#10;{(memoryStore.userMd || '').trim().slice(0, 1500)}{memoryStore.userMd.trim().length > 1500 ? '\n…' : ''}</div>
              </div>

              <div class="{panelCls} p-4 flex flex-col gap-2.5">
                <button onclick={() => showLogs = !showLogs} class="flex items-center justify-between text-left cursor-pointer">
                  <span class={sectionTitle}>{t.tabs.logs}</span>
                  <span class="text-[11px] {muted}">{showLogs ? t.filesTab.hideLogs : t.filesTab.showLogs}</span>
                </button>
                {#if showLogs}
                  <div class="flex items-center justify-between gap-3 flex-wrap pt-1 border-t border-[var(--glass-border)]">
                    <div class="flex flex-col gap-1.5 min-w-[200px] flex-1 pt-2.5">
                      <div class="flex items-center justify-between text-xs">
                        <span class={muted}>{t.batchProgress.accumulatedLabel}</span>
                        {#if memoryStore.batchProgress.batch_size > 0}
                          <span class="font-mono font-semibold text-[var(--text-primary)]">
                            {t.batchProgress.progressText.replace('{accumulated}', String(memoryStore.batchProgress.accumulated)).replace('{batchSize}', String(memoryStore.batchProgress.batch_size))}
                          </span>
                        {:else}
                          <span class="italic text-[11px] {muted}">{t.batchProgress.autoDisabled}</span>
                        {/if}
                      </div>
                      {#if memoryStore.batchProgress.batch_size > 0}
                        <div class="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div class="h-full bg-[var(--accent)] transition-all" style="width: {Math.min(100, (memoryStore.batchProgress.accumulated / memoryStore.batchProgress.batch_size) * 100)}%"></div>
                        </div>
                      {/if}
                      {#if memoryStore.lastAutoRun}
                        <div
                          class="flex items-center justify-between gap-2 text-[11px] {muted} w-full"
                          title={new Date(memoryStore.lastAutoRun.at).toLocaleString()}
                        >
                          <span class="shrink-0">{t.batchProgress.autoRunLabel}</span>
                          <span class="font-mono text-right truncate">
                            <span class="font-semibold {memoryStore.lastAutoRun.status === 'ok' ? 'text-emerald-300' : memoryStore.lastAutoRun.status === 'error' || memoryStore.lastAutoRun.status === 'parse_failed' ? 'text-rose-300' : 'text-[var(--text-secondary)]'}">{autoRunStatusText}</span><span> · {autoRunAgo}</span>
                          </span>
                        </div>
                        <div class="font-mono text-[10px] {muted} truncate w-full" title={memoryStore.lastAutoRun.detail}>
                          {memoryStore.lastAutoRun.detail}
                        </div>
                      {/if}
                    </div>
                    <button onclick={() => memoryStore.clearLogs()} class={dangerBtn}><Trash2 class="w-3.5 h-3.5" /><span>{t.logsTab.clearBtn}</span></button>
                  </div>
                  <div class="rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-[var(--bg-secondary)] p-3 font-mono text-[11px] max-h-56 overflow-y-auto leading-relaxed sow-scroll flex flex-col gap-1 text-[var(--text-secondary)]">
                    {#if !memoryStore.agentLogs || !memoryStore.agentLogs.trim()}
                      <div class="py-4 text-center {muted}">{t.logsTab.emptyLogs}</div>
                    {:else}
                      {#each memoryStore.agentLogs.split('\n').filter(Boolean).slice(-120) as logLine}
                        {@const parsed = parseLogLine(logLine)}
                        <div class="flex items-start gap-2 py-0.5">
                          {#if parsed.tag}
                            <span class="shrink-0 text-[10px] font-semibold tracking-wide {parsed.severity === 'error' ? 'text-[var(--danger)]' : parsed.severity === 'warn' ? 'text-[var(--warning)]' : muted}">{parsed.tag}</span>
                          {/if}
                          <span class="whitespace-pre-wrap text-[var(--text-secondary)] select-text">{parsed.rest}</span>
                        </div>
                      {/each}
                    {/if}
                  </div>
                {/if}
              </div>
            </div>
          {/if}
        </div>
      </div>

      {#if isFactForgetOpen}
        <div class="{panelCls} p-4 flex flex-col gap-3 border-[var(--danger)]/30">
          <div class="flex items-center justify-between border-b border-[var(--glass-border)] pb-2">
            <span class="{sectionTitle} flex items-center gap-2 !text-[var(--danger)]"><Trash2 class="w-4 h-4" />{t.forgetOverlay.title}</span>
            <button onclick={() => isFactForgetOpen = false} class="p-1 {muted} hover:text-[var(--text-primary)] cursor-pointer"><X class="w-4 h-4" /></button>
          </div>
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <SowSearch
            bind:value={factSearchQuery}
            placeholder={t.forgetOverlay.searchPlaceholder}
            class="flex-1"
          />
            <button onclick={toggleSelectAllFacts} class={ghostBtn}>
              {selectedFactsToRemove.length === filteredAvailableFacts.length ? t.forgetOverlay.deselectAll : t.forgetOverlay.selectAll}
            </button>
          </div>
          <div class="max-h-56 overflow-y-auto flex flex-col gap-1.5 sow-scroll pr-1">
            {#if filteredAvailableFacts.length === 0}
              <div class="py-6 text-center text-xs {muted}">{t.forgetOverlay.emptySearch}</div>
            {:else}
              {#each filteredAvailableFacts as fact}
                <button type="button" onclick={() => toggleFactSelection(fact.text)}
                  class="flex items-start gap-2.5 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] hover:bg-white/[0.05] px-3 py-2 text-left text-xs cursor-pointer transition-colors">
                  <div class="pt-0.5 shrink-0">
                    {#if selectedFactsToRemove.includes(fact.text)}<CheckSquare class="w-4 h-4 text-[var(--accent)]" />
                    {:else}<Square class="w-4 h-4 {muted}" />{/if}
                  </div>
                  <div class="flex flex-col gap-0.5 flex-1 min-w-0">
                    <div class="flex items-center gap-2">
                      <span class="text-[9px] uppercase font-semibold {muted}">{fact.category}</span>
                      {#if fact.date}<span class="text-[10px] font-mono {muted}">{fact.date}</span>{/if}
                    </div>
                    <span class="text-[var(--text-primary)] leading-relaxed">{withoutRefs(fact.text)}</span>
                  </div>
                </button>
              {/each}
            {/if}
          </div>
          <div class="flex items-center justify-between pt-2 border-t border-[var(--glass-border)]">
            <span class="text-[11px] {muted}">{t.forgetOverlay.selectedCount} <span class="font-semibold text-[var(--text-primary)]">{selectedFactsToRemove.length}</span></span>
            <div class="flex items-center gap-2">
              <button onclick={() => isFactForgetOpen = false} class={ghostBtn}>{t.forgetOverlay.cancel}</button>
              <button onclick={handleCommitForget} disabled={selectedFactsToRemove.length === 0}
                class="inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] bg-[var(--danger)] px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer disabled:opacity-40">
                <Trash2 class="w-3.5 h-3.5" /><span>{t.forgetOverlay.forgetForever.replace('{count}', String(selectedFactsToRemove.length))}</span>
              </button>
            </div>
          </div>
        </div>
      {/if}

      {#if isCreatingTopic}
        <div class="{panelCls} p-4 flex flex-col gap-3">
          <div class="flex items-center justify-between border-b border-[var(--glass-border)] pb-2">
            <span class="{sectionTitle} flex items-center gap-2"><Plus class="w-4 h-4" />{t.createTopicOverlay.title}</span>
            <button onclick={() => isCreatingTopic = false} class="p-1 {muted} hover:text-[var(--text-primary)] cursor-pointer"><X class="w-4 h-4" /></button>
          </div>
          <div class="flex flex-col gap-3">
            <div>
              <label for="new-topic-title" class="{sectionTitle} block mb-1.5">{t.createTopicOverlay.nameLabel}</label>
              <input id="new-topic-title" type="text" bind:value={newTopicTitle} placeholder={t.createTopicOverlay.namePlaceholder} class={fieldInput} />
            </div>
            <div>
              <label for="new-topic-content" class="{sectionTitle} block mb-1.5">{t.createTopicOverlay.contentLabel}</label>
              <textarea id="new-topic-content" bind:value={newTopicContent} rows="6" placeholder={t.createTopicOverlay.contentPlaceholder} class="{fieldInput} resize-none sow-scroll"></textarea>
            </div>
          </div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t border-[var(--glass-border)]">
            <button onclick={() => isCreatingTopic = false} class={ghostBtn}>{t.createTopicOverlay.cancel}</button>
            <button onclick={handleCreateTopic} class={primaryBtn}><Plus class="w-3.5 h-3.5" /><span>{t.createTopicOverlay.createBtn}</span></button>
          </div>
        </div>
      {/if}

      <div class="flex items-center justify-between pt-2.5 border-t border-[var(--glass-border)]">
        <span class="text-[10px] font-mono {muted} truncate max-w-md" title={memoryStore.lastSave?.path || ''}>
          {savedPathShort || (activeCharName ? `.soul/${activeCharName}/memory/` : '—')}
        </span>
        <button onclick={handleClose} class={ghostBtn}>{t.bottom.close}</button>
      </div>
    </div>
  </SowModal>
{/if}
