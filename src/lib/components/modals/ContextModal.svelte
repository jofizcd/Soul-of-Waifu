<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { chatStore, lastAssemblyFailure } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { memoryStore } from '../../stores/memory.svelte';
  import { countTokensBatch, countTokensHeuristic } from '../../utils/tokens';
  import { tooltip } from '../../utils/tooltip';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruModalContext, enModalContext } from '../../i18n/modal_context';
  import {
    Copy,
    Check,
    Layers,
    FileCode,
    BookOpen,
    Brain,
    MessageSquare,
    AlertTriangle,
    ShieldCheck,
    Search,
    Info,
    CheckCircle2,
    Sliders,
    User,
    UserCheck,
    FileText,
    Bookmark,
    ChevronDown,
    ChevronRight,
    Wrench,
  } from 'lucide-svelte';
  const t = $derived(i18n.pick(ruModalContext, enModalContext));
  type TabType = 'prompt' | 'messages' | 'modules';
  type RawFilter = 'all' | 'system' | 'history';
  let activeTab = $state<TabType>('prompt');
  let rawFilter = $state<RawFilter>('all');
  let isCopied = $state(false);
  let copiedId = $state<string | null>(null);
  let rawSearchQuery = $state('');
  let messagesQuery = $state('');
  let perMessageExact = $state<Record<string, number>>({});
  let expandedMap = $state<Record<string, boolean>>({});
  const char = $derived(chatStore.activeCharacter);
  const persona = $derived(chatStore.activePersona);
  const assemblyState = $derived.by(() => {
    try {
      const prompt = (chatStore.isStreaming ? chatStore.lastAssembledPrompt : chatStore.currentAssembledPrompt) || chatStore.currentAssembledPrompt || chatStore.getAssembledPrompt('');
      return { prompt, error: prompt ? '' : lastAssemblyFailure };
    } catch (e: any) {
      return { prompt: null, error: String(e?.message || e || 'unknown') };
    }
  });
  const assembled = $derived(assemblyState.prompt);
  const assemblyError = $derived(assemblyState.error);
  const hasActiveChar = $derived(Boolean(char?.name));
  const bd = $derived(assembled?.breakdown);
  const activated = $derived(assembled?.activated);
  const llmMessages = $derived(assembled?.messages || []);
  const totalFitted = $derived(bd?.total_fitted ?? chatStore.totalTokens);
  const maxContext = $derived(bd?.max_context ?? chatStore.contextMaxTokens ?? 8192);
  const isUnlimited = $derived(maxContext <= 0 || maxContext >= 999999);
  const reserveTok = $derived(bd?.reserve ?? chatStore.chatResponseReserve ?? 500);
  const contentFitted = $derived(
    bd ? Math.max(0, bd.content_fitted ?? (bd.total_fitted - reserveTok)) : totalFitted,
  );
  const budgetBase = $derived(Math.max(1, maxContext));
  const freeTokens = $derived(isUnlimited ? 999999 : (bd?.free ?? Math.max(0, maxContext - totalFitted)));
  const percent = $derived(isUnlimited ? 0 : Math.min(100, Math.round(contentFitted * 1000 / budgetBase) / 10));
  const statusColor = $derived(chatStore.tokenStatusColor);
  const isTruncated = $derived(bd?.history_truncated ?? false);
  const sysTok = $derived((bd?.system_prompt ?? 0) + (bd?.character_info ?? 0) + (bd?.scenario ?? 0));
  const personaTok = $derived(bd?.persona ?? chatStore.memoryTokens);
  const loreTok = $derived((bd?.lore_active ?? 0) + (bd?.lore_scenario ?? 0) || chatStore.loreTokens);
  const summaryTok = $derived(bd?.summary ?? 0);
  const memoryTok = $derived(bd?.memory ?? 0);
  const toolsTok = $derived(bd?.tools ?? 0);
  const authorTok = $derived((bd?.author_chat ?? 0) + (bd?.author_global ?? 0) || chatStore.authorTokens);
  const stateTok = $derived(bd?.state ?? 0);
  const historyTok = $derived(
    bd ? bd.history_fitted - (bd.author_note_in_history ? bd.author_chat : 0) : chatStore.historyTokens,
  );
  const pctSys = $derived(Math.max(0.5, (sysTok / budgetBase) * 100));
  const pctPersona = $derived(personaTok > 0 ? Math.max(0.5, (personaTok / budgetBase) * 100) : 0);
  const pctLore = $derived(loreTok > 0 ? Math.max(0.5, (loreTok / budgetBase) * 100) : 0);
  const pctSummary = $derived(summaryTok > 0 ? Math.max(0.5, (summaryTok / budgetBase) * 100) : 0);
  const pctMem = $derived(memoryTok > 0 ? Math.max(0.5, (memoryTok / budgetBase) * 100) : 0);
  const pctTools = $derived(toolsTok > 0 ? Math.max(0.5, (toolsTok / budgetBase) * 100) : 0);
  const pctAuthor = $derived(authorTok > 0 ? Math.max(0.5, (authorTok / budgetBase) * 100) : 0);
  const pctState = $derived(stateTok > 0 ? Math.max(0.5, (stateTok / budgetBase) * 100) : 0);
  const pctHist = $derived(historyTok > 0 ? Math.max(0.5, (historyTok / budgetBase) * 100) : 0);
  const sysBlocks = $derived(assembled?.systemBlocks || []);
  const maxBlockTok = $derived(
    sysBlocks.reduce((m: number, b: any) => Math.max(m, Number(b?.tokens) || 0), 1)
  );
  const mergedSystemText = $derived(assembled?.mergedSystem || '');
  const hasMergedSystem = $derived(mergedSystemText.trim().length > 0);
  const systemTokensCount = $derived(hasMergedSystem ? countTokensHeuristic(mergedSystemText) : 0);
  function turnText(content: unknown): string {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      return content
        .map((p: any) => (p && p.type === 'text' ? p.text : '[image]'))
        .join('\n');
    }
    return String(content ?? '');
  }
  const historyTurns = $derived.by(() => {
    const turns = hasMergedSystem ? llmMessages.slice(1) : llmMessages;
    return turns.map((m, i) => {
      const text = turnText(m.content);
      return {
        id: `turn-hist-${i}`,
        n: i + 1,
        role: m.role,
        text,
        tokens: countTokensHeuristic(text),
        hasAuthorNote: text.includes("[AUTHOR'S NOTE:"),
      };
    });
  });
  const query = $derived(rawSearchQuery.trim().toLowerCase());
  const filteredSysBlocks = $derived.by(() => {
    if (!query) return sysBlocks;
    return sysBlocks.filter(
      (b) =>
        b.key.toLowerCase().includes(query) ||
        b.title.toLowerCase().includes(query) ||
        ((t.promptTab.blockTitles as any)[b.key] || '').toLowerCase().includes(query) ||
        b.content.toLowerCase().includes(query),
    );
  });
  const filteredHistoryTurns = $derived.by(() => {
    if (!query) return historyTurns;
    return historyTurns.filter(
      (x) =>
        x.role.toLowerCase().includes(query) || x.text.toLowerCase().includes(query),
    );
  });
  const totalMatchesCount = $derived.by(() => {
    if (!query) return 0;
    return filteredSysBlocks.length + filteredHistoryTurns.length;
  });
  const rawMergedText = $derived.by(() => {
    const parts: string[] = [];
    if (mergedSystemText.trim()) {
      parts.push(`=== SYSTEM PROMPT ===\n${mergedSystemText.trim()}`);
    }
    if (historyTurns.length > 0) {
      parts.push(`=== DIALOGUE HISTORY IN CONTEXT (${historyTurns.length} TURNS) ===`);
      for (const turn of historyTurns) {
        parts.push(`[${turn.role.toUpperCase()} #${turn.n}]:\n${turn.text}`);
      }
    }
    return parts.join('\n\n');
  });
  const collapseStorageKey = $derived.by(() => {
    const name = chatStore.activeCharacter?.name || '';
    const cid = charactersStore.activeShard?.current_chat || 'default';
    return name ? `sow_ctx_expanded::${name}::${cid}` : '';
  });

  let loadedCollapseKey = '';
  $effect(() => {
    if (dialogStore.activeModal.type !== 'context') {
      loadedCollapseKey = '';
      return;
    }
    const key = collapseStorageKey;
    if (!key || loadedCollapseKey === key) return;
    loadedCollapseKey = key;
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : {};
      expandedMap = parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      expandedMap = {};
    }
  });

  $effect(() => {
    if (dialogStore.activeModal.type !== 'context') return;
    const key = collapseStorageKey;
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(expandedMap));
    } catch {}
  });

  function toggleBlockCollapse(id: string) {
    expandedMap = { ...expandedMap, [id]: !expandedMap[id] };
  }
  const allExpandableIds = $derived([
    ...sysBlocks.map((b: any) => `sys-${b.key}`),
    ...historyTurns.map((_: any, i: number) => `hist-${i}`),
  ]);
  const allExpanded = $derived(
    allExpandableIds.length > 0 && allExpandableIds.every((id) => Boolean(expandedMap[id])),
  );
  function expandAllBlocks() {
    const next: Record<string, boolean> = {};
    for (const id of allExpandableIds) next[id] = true;
    expandedMap = next;
  }
  function collapseAllBlocks() {
    expandedMap = {};
  }
  function toggleAllBlocks() {
    if (allExpanded) collapseAllBlocks();
    else expandAllBlocks();
  }
  function copyTextWithFeedback(content: string, label: string, id?: string) {
    navigator.clipboard.writeText(content);
    if (id) {
      copiedId = id;
      setTimeout(() => {
        if (copiedId === id) copiedId = null;
      }, 2000);
    } else {
      isCopied = true;
      setTimeout(() => {
        isCopied = false;
      }, 2000);
    }
    sow_toast(t.footer.toastCopied, label, 'success', 2000);
  }
  function getBlockTheme(key: string): { icon: any; border: string; bg: string; text: string; badgeBg: string } {
    switch (key) {
      case 'system':
        return { icon: ShieldCheck, border: 'border-white/10', bg: 'bg-white/[0.02]', text: 'text-sky-300/85', badgeBg: 'bg-white/[0.05] text-white/70 border-white/10' };
      case 'character':
        return { icon: User, border: 'border-white/10', bg: 'bg-white/[0.02]', text: 'text-purple-300/85', badgeBg: 'bg-white/[0.05] text-white/70 border-white/10' };
      case 'scenario':
        return { icon: FileText, border: 'border-white/10', bg: 'bg-white/[0.02]', text: 'text-indigo-300/85', badgeBg: 'bg-white/[0.05] text-white/70 border-white/10' };
      case 'lore':
        return { icon: BookOpen, border: 'border-white/10', bg: 'bg-white/[0.02]', text: 'text-emerald-300/85', badgeBg: 'bg-white/[0.05] text-white/70 border-white/10' };
      case 'summary':
        return { icon: FileCode, border: 'border-white/10', bg: 'bg-white/[0.02]', text: 'text-amber-300/85', badgeBg: 'bg-white/[0.05] text-white/70 border-white/10' };
      case 'persona':
        return { icon: UserCheck, border: 'border-white/10', bg: 'bg-white/[0.02]', text: 'text-teal-300/85', badgeBg: 'bg-white/[0.05] text-white/70 border-white/10' };
      case 'author':
        return { icon: Bookmark, border: 'border-white/10', bg: 'bg-white/[0.02]', text: 'text-rose-300/85', badgeBg: 'bg-white/[0.05] text-white/70 border-white/10' };
      case 'state':
        return { icon: Sliders, border: 'border-white/10', bg: 'bg-white/[0.02]', text: 'text-orange-300/85', badgeBg: 'bg-white/[0.05] text-white/70 border-white/10' };
      case 'memory':
        return { icon: Brain, border: 'border-white/10', bg: 'bg-white/[0.02]', text: 'text-pink-300/85', badgeBg: 'bg-white/[0.05] text-white/70 border-white/10' };
      case 'tools':
        return { icon: Wrench, border: 'border-white/10', bg: 'bg-white/[0.02]', text: 'text-violet-300/85', badgeBg: 'bg-white/[0.05] text-white/70 border-white/10' };
    default:
      return { icon: Layers, border: 'border-white/10', bg: 'bg-white/[0.02]', text: 'text-white/70', badgeBg: 'bg-white/[0.05] text-white/70 border-white/10' };
    }
  }
  const chatMessagesAnalyzed = $derived.by(() => {
    const validMsgs = chatStore.messages.filter((m) => (m.text || '').trim() && !m.error);



    const keptSeqs = new Set<number>(bd?.history_kept_seqs || []);
    return validMsgs.map((m) => {
      const seq = sessionMeta.seqById.get(m.id) ?? 0;
      const inContext = seq > 0 ? keptSeqs.has(seq) : false;
      const covered = summaryTok > 0 && seq > 0 && seq <= sessionMeta.lastSummarizedSeq;
      const status: 'context' | 'summary' | 'not_covered' = inContext
        ? 'context'
        : covered
          ? 'summary'
          : 'not_covered';
      const textToCount = m.text || '';
      return {
        id: m.id,
        role: m.sender,
        senderName: m.senderName || (m.sender === 'user' ? (persona?.name || 'User') : (char?.name ?? '')),
        preview: m.text || '',
        thought: m.thought || '',
        tokens: perMessageExact[m.id] ?? countTokensHeuristic(textToCount),
        inContext,
        covered,
        status,
        isLastInContext: false,
      };
    });
  });
  const notCoveredCount = $derived(chatMessagesAnalyzed.filter((m) => m.status === 'not_covered').length);
  const filteredChatMessages = $derived.by(() => {
    const q = messagesQuery.trim().toLowerCase();
    if (!q) return chatMessagesAnalyzed;
    return chatMessagesAnalyzed.filter(
      (m) =>
        m.preview.toLowerCase().includes(q) ||
        m.thought.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q),
    );
  });
  const sectionMeta: Array<{ id: TabType; label: string; icon: any; count?: number }> = $derived([
    { id: 'prompt', label: t.tabs.raw, icon: FileCode },
    { id: 'messages', label: t.tabs.messages, icon: MessageSquare, count: Math.min(chatMessagesAnalyzed.length, bd?.history_kept ?? chatMessagesAnalyzed.length) },
    { id: 'modules', label: t.tabs.modules, icon: Brain },
  ]);
  const loreDetails = $derived.by(() => {
    const list = activated?.details || [];
    if (list.length > 0) return list;
    return [
      ...(activated?.classic || []).map((text) => ({
        bucket: 'classic' as const, text, name: '', triggerType: '', matchedKeys: [] as string[], matchedSecondary: [] as string[], viaSticky: false,
      })),
      ...(activated?.scenario || []).map((text) => ({
        bucket: 'scenario' as const, text, name: '', triggerType: '', matchedKeys: [] as string[], matchedSecondary: [] as string[], viaSticky: false,
      })),
    ];
  });
  const droppedLore = $derived(activated?.dropped || []);
  const dropReason = (reason: string): string => {
    if (reason === 'budget') return t.modulesTab.loreDropBudget;
    if (reason === 'classic_cap' || reason === 'scenario_cap') return t.modulesTab.loreDropCap;
    return t.modulesTab.loreDropEmpty;
  };
  const summaryText = $derived.by(() => {
    const shard: any = charactersStore.activeShard;
    const chatId: string = shard?.current_chat || 'default';
    return shard?.chats?.[chatId]?.summary_text || '';
  });
  const sessionMeta = $derived.by(() => {
    const shard: any = charactersStore.activeShard;
    const chatId: string = shard?.current_chat || 'default';
    const session = shard?.chats?.[chatId];
    const seqById = new Map<string, number>();
    for (const [id, m] of Object.entries((session?.chat_content || {}) as Record<string, any>)) {
      seqById.set(id, Number((m as any)?.sequence_number) || 0);
    }
    return { seqById, lastSummarizedSeq: Number(session?.last_summarized_sequence) || 0 };
  });
  const authorNoteInfo = $derived.by(() => {
    const shard: any = charactersStore.activeShard;
    const chatId: string = shard?.current_chat || 'default';
    const session = shard?.chats?.[chatId];
    const userData: any = (settingsStore as any).userData;
    const chatNote = session?.author_notes;
    const globalNote = userData?.author_notes || '';
    return {
      hasChatNote: Boolean(chatNote && chatNote.content?.trim()),
      chatContent: chatNote?.content || '',
      chatDepth: chatNote?.depth ?? 3,
      hasGlobalNote: Boolean(globalNote.trim()),
      globalContent: globalNote,
    };
  });
  let contextMemoryKey = '';
  $effect(() => {
    if (dialogStore.activeModal.type !== 'context') {
      contextMemoryKey = '';
      return;
    }
    const name = chatStore.activeCharacter?.name || '';
    const cid = charactersStore.activeShard?.current_chat || 'default';
    if (!name) return;
    const key = `${name}::${cid}`;
    if (contextMemoryKey === key) return;
    contextMemoryKey = key;
    void memoryStore.loadMemory(name, cid).catch(() => {});
  });
  $effect(() => {
    if (dialogStore.activeModal.type !== 'context') return;
    let cancelled = false;
    (async () => {
      const validMsgs = chatStore.messages.filter((m) => (m.text || '').trim());
      const texts = validMsgs.map((m) => m.text || '');
      if (texts.length === 0) return;
      try {
        const counts = await countTokensBatch(texts);
        if (!cancelled) {
          const next: Record<string, number> = {};
          validMsgs.forEach((m, idx) => {
            next[m.id] = counts[idx] ?? countTokensHeuristic(m.text || '');
          });
          perMessageExact = next;
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  });
</script>
{#if dialogStore.activeModal.type === 'context'}
  <SowModal
    title={t.title}
    maxWidth="max-w-6xl"
    scrollable={false}
    onclose={() => dialogStore.closeModal()}
  >
    <div class="flex flex-col gap-3 text-xs font-sans text-white/90 flex-1 min-h-0">
      <div class="p-4 rounded-2xl bg-white/[0.04] border border-white/10 shadow-xl flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2 font-bold">
          <div class="flex items-center gap-2.5">
            <span class="text-sm text-white font-semibold flex items-center gap-2">
              {t.activeContext}
              <span class="font-mono text-white font-bold">
                ≈{contentFitted.toLocaleString()}
              </span>
              <span class="text-white/40 font-normal">/</span>
              <span class="font-mono text-white/70">
                {isUnlimited ? t.unlimited : `${maxContext.toLocaleString()} tok`}
              </span>
            </span>
          </div>
          <div class="flex items-center gap-3">
            {#if !isUnlimited}
              <span class="font-mono text-sm font-bold" style="color: {statusColor};">
                {t.percentFilled.replace('{percent}', String(percent))}
              </span>
            {/if}
            <span class="text-[11px] font-mono px-2 py-0.5 rounded bg-white/5 text-white/50 border border-white/10">
              {t.freeTokens.replace('{count}', isUnlimited ? '∞' : `${freeTokens.toLocaleString()} tok`)}
            </span>
          </div>
        </div>
        <div class="w-full bg-black/40 h-4 rounded-full overflow-hidden flex border border-white/10 shadow-inner p-0.5 gap-0.5">
          {#if !isUnlimited && reserveTok > 0}
            <div class="order-last ml-auto shrink-0 bg-gray-400 h-full rounded-r-full" style:width={reserveTok * 100 / budgetBase + '%'}
              title={i18n.t.chatwidgets.budget.reserve + ' · ' + reserveTok.toLocaleString() + ' tok'}></div>
          {/if}
          <div class="bg-sky-500 h-full rounded-l-full transition-all" style="width: {pctSys}%" use:tooltip={{ text: t.tooltips.system.replace('{tokens}', String(sysTok)), position: 'top' }}></div>
          {#if personaTok > 0}
            <div class="bg-teal-500 h-full transition-all" style="width: {pctPersona}%" use:tooltip={{ text: t.tooltips.persona.replace('{tokens}', String(personaTok)), position: 'top' }}></div>
          {/if}
          {#if loreTok > 0}
            <div class="bg-emerald-500 h-full transition-all" style="width: {pctLore}%" use:tooltip={{ text: t.tooltips.lore.replace('{tokens}', String(loreTok)), position: 'top' }}></div>
          {/if}
          {#if summaryTok > 0}
            <div class="bg-amber-500 h-full transition-all" style="width: {pctSummary}%" use:tooltip={{ text: t.tooltips.summary.replace('{tokens}', String(summaryTok)), position: 'top' }}></div>
          {/if}
          {#if memoryTok > 0}
            <div class="bg-pink-500 h-full transition-all" style="width: {pctMem}%" use:tooltip={{ text: t.tooltips.memory.replace('{tokens}', String(memoryTok)), position: 'top' }}></div>
          {/if}
          {#if toolsTok > 0}
            <div class="bg-violet-500 h-full transition-all" style="width: {pctTools}%" use:tooltip={{ text: t.tooltips.tools.replace('{tokens}', String(toolsTok)), position: 'top' }}></div>
          {/if}
          {#if authorTok > 0}
            <div class="bg-rose-500 h-full transition-all" style="width: {pctAuthor}%" use:tooltip={{ text: t.tooltips.author.replace('{tokens}', String(authorTok)), position: 'top' }}></div>
          {/if}
          {#if stateTok > 0}
            <div class="bg-orange-500 h-full transition-all" style="width: {pctState}%" use:tooltip={{ text: t.tooltips.state.replace('{tokens}', String(stateTok)), position: 'top' }}></div>
          {/if}
          {#if historyTok > 0}
            <div class="bg-slate-400 h-full transition-all" style="width: {pctHist}%" use:tooltip={{ text: t.tooltips.history.replace('{tokens}', String(historyTok)), position: 'top' }}></div>
          {/if}
        </div>
        <div class="flex flex-wrap items-center gap-1.5 pt-1 text-[10.5px]">
          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
            <span class="w-1.5 h-1.5 rounded-full bg-sky-400"></span> {t.pills.system} <b class="font-mono text-white">{sysTok}</b>
          </span>
          {#if personaTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-teal-400"></span> {t.pills.persona} <b class="font-mono text-white">{personaTok}</b>
            </span>
          {/if}
          {#if loreTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> {t.pills.lore} <b class="font-mono text-white">{loreTok}</b> <span class="text-white/40">{t.pills.articlesCount.replace('{count}', String(bd?.lore_active_entries || 0))}</span>
            </span>
          {/if}
          {#if summaryTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span> {t.pills.summary} <b class="font-mono text-white">{summaryTok}</b>
            </span>
          {/if}
          {#if memoryTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-pink-400"></span> {t.pills.memory} <b class="font-mono text-white">{memoryTok}</b>
            </span>
          {/if}
          {#if toolsTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-violet-400"></span> {t.pills.tools} <b class="font-mono text-white">{toolsTok}</b>
            </span>
          {/if}
          {#if authorTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-rose-400"></span> {t.pills.author} <b class="font-mono text-white">{authorTok}</b>
            </span>
          {/if}
          {#if stateTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-orange-400"></span> {t.pills.state} <b class="font-mono text-white">{stateTok}</b>
            </span>
          {/if}
          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
            <span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span> {t.pills.history} <b class="font-mono text-white">{historyTok}</b> tok
          </span>
          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/5 text-white/45 border border-white/10 ml-auto">
            {t.pills.reserve} <b class="font-mono text-white/70">{reserveTok}</b> tok
          </span>
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-[224px_1fr] gap-4 flex-1 min-h-0">
        <nav class="rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] p-2 flex md:flex-col flex-row gap-1 self-start w-full" aria-label={t.title}>
          {#each sectionMeta as s}
            <button
                type="button"
                onclick={() => activeTab = s.id}
                title={s.label}
                class="relative whitespace-nowrap px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer text-left w-full flex items-center gap-2.5 rounded-[var(--ui-radius-sm)] {activeTab === s.id ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-secondary)]'}"
            >
              <s.icon class="w-4 h-4 shrink-0" />
              <span class="truncate">{s.label}</span>
                      {#if s.count !== undefined}
                        <span class="ml-auto px-1.5 py-0.2 rounded-full bg-white/10 text-[10px] font-mono font-bold">{s.count}</span>
                      {/if}
            </button>
          {/each}
        </nav>
        <div class="overflow-y-auto pr-1 flex flex-col sow-scroll min-h-0">
      {#if activeTab === 'messages'}
        <div class="flex flex-col gap-2">
          <SowSearch
            bind:value={messagesQuery}
            placeholder={t.messagesTab.searchPlaceholder}
            class="w-full"
          />
          <div class="flex items-center justify-between px-1 text-[11px] text-white/50">
            <span>
              {t.messagesTab.header.replace('{count}', String(chatMessagesAnalyzed.length))}
            </span>
            <span class="flex items-center gap-3">
              {#if notCoveredCount > 0}
                <span class="text-amber-300/80">{t.overviewCards.summaryNotCovered.replace('{count}', String(notCoveredCount))}</span>
              {/if}
              <span>
                {t.messagesTab.inWindow.replace('{count}', String(Math.min(chatMessagesAnalyzed.length, bd?.history_kept ?? chatMessagesAnalyzed.length)))}
              </span>
            </span>
          </div>
          <div class="flex flex-col gap-1.5 p-2 rounded-2xl bg-black/40 border border-white/10">
            {#each filteredChatMessages as msg}
              {#if msg.isLastInContext && isTruncated}
                <div class="py-1 px-3 my-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold text-center flex items-center justify-center gap-2">
                  <AlertTriangle class="w-3.5 h-3.5" />
                  {t.messagesTab.boundaryAlert}
                </div>
              {/if}
              <div class="p-2.5 rounded-xl border transition-all flex flex-col gap-1.5 bg-white/[0.04] border-white/10 {msg.status === 'summary' ? 'opacity-70' : ''}">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold min-w-0 border bg-white/[0.04] text-white/85 border-white/10 max-w-[160px] truncate">
                    {msg.senderName}
                  </span>
                  <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/[0.04] text-white/60 border border-white/10 text-[9px] font-bold shrink-0">
                    {#if msg.status === 'context'}
                      <CheckCircle2 class="w-3 h-3 shrink-0" />
                      {t.messagesTab.inContextBadge}
                    {:else if msg.status === 'summary'}
                      <Bookmark class="w-3 h-3 shrink-0" />
                      {t.messagesTab.inSummaryBadge}
                    {:else}
                      <AlertTriangle class="w-3 h-3 shrink-0" />
                      {t.messagesTab.notCoveredBadge}
                    {/if}
                  </span>
                  <span class="ml-auto shrink-0 font-mono text-[11px] font-bold text-white">
                    {msg.tokens}
                    <span class="text-[9px] font-normal text-white/40">{t.messagesTab.tokLabel}</span>
                  </span>
                </div>
                <div class="min-w-0 text-[11px] leading-relaxed">
                  {#if msg.thought}
                    <div class="text-[10px] text-white/40 italic font-mono mb-1 truncate">
                      💭 {msg.thought}
                    </div>
                  {/if}
                  <p class="text-white/80 line-clamp-2 select-text">
                    {msg.preview}
                  </p>
                </div>
              </div>
            {/each}
            {#if filteredChatMessages.length === 0}
              <div class="py-12 text-center text-white/30 text-xs">
                {messagesQuery.trim() ? t.rawTab.noMatches : t.messagesTab.emptyMessages}
              </div>
            {/if}
          </div>
        </div>
      {/if}
      {#if activeTab === 'modules'}
        <div class="flex flex-col gap-4 p-1">
          <div class="flex flex-col gap-2">
            <span class="font-bold text-white/90 text-xs uppercase tracking-wider flex items-center gap-2">
              <BookOpen class="w-4 h-4 text-emerald-400/80" />
              {t.modulesTab.loreTitle.replace('{count}', String((activated?.classic?.length ?? 0) + (activated?.scenario?.length ?? 0)))}
            </span>
            <div class="flex flex-col gap-2">
              {#if loreDetails.length > 0}
                {#each loreDetails.filter((d) => d.bucket === 'classic') as detail}
                  <div class="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex flex-col gap-1.5">
                    <div class="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span class="font-bold text-white/90 truncate">
                        {detail.name || t.modulesTab.entryUntitled}
                      </span>
                      <span class="text-white/50 shrink-0">~{countTokensHeuristic(detail.text)} tok</span>
                    </div>
                    {#if detail.triggerType || detail.matchedKeys.length > 0 || detail.viaSticky}
                      <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span class="px-1.5 py-0.5 rounded bg-white/10 border border-white/10 text-white/60 font-mono">
                          {t.modulesTab.loreSystemPlacement}
                        </span>
                        {#if detail.triggerType}
                          <span class="px-1.5 py-0.5 rounded bg-white/10 border border-white/10 text-white/60 font-mono">
                            {detail.triggerType}{detail.viaSticky ? ` • ${t.modulesTab.stickyNote}` : ''}
                          </span>
                        {/if}
                        {#if detail.matchedKeys.length > 0}
                          <span class="text-white/60">
                            {t.modulesTab.triggerWords.replace('{words}', detail.matchedKeys.map((w) => `«${w}»`).join(', '))}
                          </span>
                        {/if}
                        {#if detail.matchedSecondary && detail.matchedSecondary.length > 0}
                          <span class="text-white/50">
                            {t.modulesTab.secondaryWords.replace('{words}', detail.matchedSecondary.map((w) => `«${w}»`).join(', '))}
                          </span>
                        {/if}
                      </div>
                    {/if}
                    <p class="text-xs text-white/90 whitespace-pre-wrap font-sans leading-relaxed select-text">
                      {detail.text}
                    </p>
                  </div>
                {/each}
                {#each loreDetails.filter((d) => d.bucket === 'scenario') as detail}
                  <div class="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex flex-col gap-1.5">
                    <div class="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span class="font-bold text-white/80 truncate">
                        {detail.name || t.modulesTab.entryUntitled}
                      </span>
                      <span class="text-white/50 shrink-0">~{countTokensHeuristic(detail.text)} tok</span>
                    </div>
                    {#if detail.triggerType || detail.matchedKeys.length > 0 || detail.viaSticky}
                      <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span class="px-1.5 py-0.5 rounded bg-white/10 border border-white/10 text-white/60 font-mono">
                          {t.modulesTab.loreScenarioPlacement}
                        </span>
                        {#if detail.triggerType}
                          <span class="px-1.5 py-0.5 rounded bg-white/10 border border-white/10 text-white/60 font-mono">
                            {detail.triggerType}{detail.viaSticky ? ` • ${t.modulesTab.stickyNote}` : ''}
                          </span>
                        {/if}
                        {#if detail.matchedKeys.length > 0}
                          <span class="text-white/60">
                            {t.modulesTab.triggerWords.replace('{words}', detail.matchedKeys.map((w) => `«${w}»`).join(', '))}
                          </span>
                        {/if}
                        {#if detail.matchedSecondary && detail.matchedSecondary.length > 0}
                          <span class="text-white/50">
                            {t.modulesTab.secondaryWords.replace('{words}', detail.matchedSecondary.map((w) => `«${w}»`).join(', '))}
                          </span>
                        {/if}
                      </div>
                    {/if}
                    <p class="text-xs text-white/90 whitespace-pre-wrap font-sans leading-relaxed select-text">
                      {detail.text}
                    </p>
                  </div>
                {/each}
              {:else}
                <div class="p-4 rounded-xl bg-white/[0.02] border border-white/5 text-white/40 text-center text-xs">
                  {t.modulesTab.loreNone}
                </div>
              {/if}
              {#if droppedLore.length > 0}
                <details class="rounded-xl bg-white/[0.02] border border-white/5">
                  <summary class="px-3 py-2 cursor-pointer text-[10px] font-mono text-white/50 hover:text-white/70 transition-colors">
                    {t.modulesTab.loreDropped.replace('{n}', String(droppedLore.length))}
                  </summary>
                  <div class="px-3 pb-2 flex flex-col gap-1">
                    {#each droppedLore as item}
                      <div class="flex items-center justify-between gap-3 text-[10px]">
                        <span class="truncate text-white/60">
                          {item.detail.name || t.modulesTab.entryUntitled}
                        </span>
                        <span class="shrink-0 text-white/40">{dropReason(item.reason)}</span>
                      </div>
                    {/each}
                  </div>
                </details>
              {/if}
            </div>
          </div>
          <details class="group rounded-2xl bg-white/[0.02] border border-white/10">
            <summary class="flex items-center justify-between gap-2 px-3.5 py-2.5 cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden">
              <span class="font-bold text-white/90 text-xs uppercase tracking-wider flex items-center gap-2">
                <Brain class="w-4 h-4 text-pink-400/80" />
                {t.modulesTab.memoryTitle}
              </span>
              <span class="flex items-center gap-2 shrink-0">
                <span class="text-[10px] font-mono text-white/35">{memoryStore.standardTopics.length + memoryStore.diaryEntries.length}</span>
                <ChevronDown class="w-4 h-4 text-white/40 shrink-0 transition-transform group-open:rotate-180" />
              </span>
            </summary>
            <div class="px-3.5 pb-3.5 flex flex-col gap-2">
            {#if memoryStore.memoryMd?.trim() || memoryStore.userMd?.trim() || memoryStore.standardTopics.length > 0 || memoryStore.diaryEntries.length > 0}
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                {#if memoryStore.memoryMd?.trim()}
                  <div class="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col gap-1.5">
                    <span class="text-[10px] font-mono font-bold text-white/60 uppercase">
                      {t.modulesTab.memoryPsychology}
                    </span>
                    <pre class="text-[11px] text-white/80 whitespace-pre-wrap font-sans leading-relaxed select-text">{memoryStore.memoryMd.trim()}</pre>
                  </div>
                {/if}
                {#if memoryStore.userMd?.trim()}
                  <div class="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col gap-1.5">
                    <span class="text-[10px] font-mono font-bold text-white/60 uppercase">
                      {t.modulesTab.memoryUserProfile}
                    </span>
                    <pre class="text-[11px] text-white/80 whitespace-pre-wrap font-sans leading-relaxed select-text">{memoryStore.userMd.trim()}</pre>
                  </div>
                {/if}
              </div>
              {#if memoryStore.standardTopics.length > 0}
                <div class="flex flex-col gap-1.5">
                  <span class="text-[10px] font-mono font-bold text-white/60 uppercase">
                    {t.modulesTab.topicsTitle.replace('{count}', String(memoryStore.standardTopics.length))}
                  </span>
                  <div class="flex flex-col gap-1.5">
                    {#each memoryStore.standardTopics as topic}
                      <div class="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-start justify-between gap-2">
                        <div class="flex flex-col gap-0.5 min-w-0">
                          <span class="text-xs font-bold text-white/90 truncate">{topic.name}</span>
                          <p class="text-[11px] text-white/50 leading-snug line-clamp-2">{topic.content.trim().slice(0, 140)}…</p>
                        </div>
                        <span class="font-mono text-[10px] text-white/40 shrink-0">~{countTokensHeuristic(topic.content)} tok</span>
                      </div>
                    {/each}
                  </div>
                </div>
              {:else}
                <div class="p-3 rounded-xl bg-white/[0.02] border border-white/5 text-white/40 text-center text-[11px]">
                  {t.modulesTab.topicsEmpty}
                </div>
              {/if}
              {#if memoryStore.diaryEntries.length > 0}
                <div class="flex flex-col gap-1.5">
                  <span class="text-[10px] font-mono font-bold text-white/60 uppercase">
                    {t.modulesTab.diaryTitle.replace('{count}', String(memoryStore.diaryEntries.length))}
                  </span>
                  <div class="flex flex-col gap-1.5">
                    {#each memoryStore.diaryEntries as diary}
                      <div class="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-start justify-between gap-2">
                        <div class="flex flex-col gap-0.5 min-w-0">
                          <span class="text-xs font-bold text-white/90 truncate">{diary.name.replace(/^diary_/i, '')}</span>
                          <p class="text-[11px] text-white/50 leading-snug line-clamp-2 italic">«{diary.content.trim().slice(0, 140)}…»</p>
                        </div>
                        <span class="font-mono text-[10px] text-white/40 shrink-0">~{countTokensHeuristic(diary.content)} tok</span>
                      </div>
                    {/each}
                  </div>
                </div>
              {:else}
                <div class="p-3 rounded-xl bg-white/[0.02] border border-white/5 text-white/40 text-center text-[11px]">
                  {t.modulesTab.diaryEmpty}
                </div>
              {/if}
            {:else}
              <div class="p-4 rounded-xl bg-white/[0.02] border border-white/5 text-white/40 text-center text-xs">
                {t.modulesTab.memoryNone}
              </div>
            {/if}
            </div>
          </details>
        </div>
      {/if}
      {#if activeTab === 'prompt'}
        <div class="flex flex-col gap-3">
          <div class="flex flex-wrap items-center gap-2 p-2.5 rounded-2xl bg-white/[0.04] border border-white/10 shadow-lg">
            <SowSearch
              bind:value={rawSearchQuery}
              placeholder={t.rawTab.searchPlaceholder}
              class="flex-1 min-w-[200px]"
            />
            <div class="flex items-center gap-1 bg-black/40 p-0.5 rounded-xl border border-white/10 text-[10.5px]">
              <button
                type="button"
                onclick={() => rawFilter = 'all'}
                class="px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer {rawFilter === 'all' ? 'bg-white/15 text-white font-bold' : 'text-white/50 hover:text-white/80'}"
              >
                {t.rawTab.filterAll}
              </button>
              <button
                type="button"
                onclick={() => rawFilter = 'system'}
                class="px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer {rawFilter === 'system' ? 'bg-white/15 text-white font-bold' : 'text-white/50 hover:text-white/80'}"
              >
                {t.rawTab.filterSystem} ({filteredSysBlocks.length})
              </button>
              <button
                type="button"
                onclick={() => rawFilter = 'history'}
                class="px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer {rawFilter === 'history' ? 'bg-white/15 text-white font-bold' : 'text-white/50 hover:text-white/80'}"
              >
                {t.rawTab.filterHistory} ({filteredHistoryTurns.length})
              </button>
            </div>
            <button
              type="button"
              onclick={toggleAllBlocks}
              use:tooltip={{ text: allExpanded ? t.rawTab.collapseAll : t.rawTab.expandAll, position: 'top' }}
              class="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-[10.5px] text-white/60 hover:text-white cursor-pointer transition-colors"
            >
              {allExpanded ? t.rawTab.collapseAll : t.rawTab.expandAll}
            </button>
            <button
              type="button"
              onclick={() => copyTextWithFeedback(rawMergedText, 'Prompt')}
              use:tooltip={{ text: t.rawTab.copyRaw, position: 'top' }}
              class="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-[var(--accent-soft)] border border-white/10 hover:border-[var(--accent-soft)] text-xs text-white/70 hover:text-white flex items-center gap-1.5 cursor-pointer transition-all"
            >
              {#if isCopied}
                <Check class="w-3.5 h-3.5 text-emerald-400" />
                <span class="text-emerald-400">{t.rawTab.copied}</span>
              {:else}
                <Copy class="w-3.5 h-3.5" />
                <span>{t.rawTab.copyRaw}</span>
              {/if}
            </button>
          </div>
            <div class="flex flex-col gap-4 p-1 pr-2">
              {#if !hasActiveChar || (!assembled && assemblyError)}
                <div class="p-6 rounded-2xl bg-white/[0.02] border border-white/10 text-white/40 text-center text-xs flex flex-col gap-2">
                  <span class="text-sm font-semibold text-white/70">{t.rawTab.promptNotReady}</span>
                  {#if !hasActiveChar}
                    <span class="text-amber-300/80">{t.promptTab.noCharacter}</span>
                  {:else if assemblyError}
                    <div class="text-left mt-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20">
                      <span class="block text-[10.5px] font-bold uppercase tracking-wider text-rose-300 mb-1">{t.promptTab.assemblyFailed}</span>
                      <pre class="font-mono text-[10.5px] text-rose-200/80 whitespace-pre-wrap select-all">{assemblyError}</pre>
                    </div>
                  {/if}
                </div>
              {:else if query && totalMatchesCount === 0}
                <div class="p-8 rounded-2xl bg-white/[0.02] border border-white/5 text-center text-xs text-white/40 flex flex-col items-center gap-2">
                  <Search class="w-6 h-6 text-white/20" />
                  <span>{t.rawTab.noMatches}</span>
                  <button
                    type="button"
                    onclick={() => rawSearchQuery = ''}
                    class="px-3 py-1 rounded-xl bg-white/10 hover:bg-white/15 text-white/80 text-[11px] cursor-pointer"
                  >
                    {t.rawTab.clearSearch}
                  </button>
                </div>
              {:else}
                {#if (rawFilter === 'all' || rawFilter === 'system') && filteredSysBlocks.length > 0}
                  <div class="flex flex-col gap-2.5">
                    <div class="flex items-center justify-between gap-2 px-1">
                      <div class="flex items-center gap-2">
                        <span class="font-bold text-white/90 text-xs uppercase tracking-wider flex items-center gap-1.5">
                          <ShieldCheck class="w-4 h-4 text-white/60" />
                          {t.rawTab.systemMessageTitle}
                        </span>
                        <span class="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[10px] font-mono text-white/60 font-medium">
                          {sysTok.toLocaleString()} tok • {filteredSysBlocks.length} {t.promptTab.blocksTitle.toLowerCase()}
                        </span>
                      </div>
                      <button
                        type="button"
                        onclick={() => copyTextWithFeedback(mergedSystemText, t.rawTab.systemMessageTitle, 'sys-merged')}
                        use:tooltip={{ text: t.rawTab.copyBlock, position: 'top' }}
                        class="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white text-[10.5px] font-mono flex items-center gap-1 cursor-pointer transition-colors border border-white/10"
                      >
                        {#if copiedId === 'sys-merged'}
                          <Check class="w-3 h-3 text-emerald-400" />
                          <span class="text-emerald-400">{t.rawTab.copied}</span>
                        {:else}
                          <Copy class="w-3 h-3" />
                          <span>{t.rawTab.copyBlock}</span>
                        {/if}
                      </button>
                    </div>
                    <div class="flex flex-col gap-2">
                      {#each filteredSysBlocks as block, i}
                        {@const theme = getBlockTheme(block.key)}
                        {@const blockId = `sys-${block.key}`}
                        {@const isCollapsed = !expandedMap[blockId]}
                        {@const IconComp = theme.icon}
                        <div id="ctx-block-{block.key}" class="rounded-2xl border {theme.border} {theme.bg} overflow-hidden shadow-sm transition-all">
                          <div class="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-black/40 border-b border-white/5">
                            <div
                              class="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer select-none"
                              onclick={() => toggleBlockCollapse(blockId)}
                              role="button"
                              tabindex="0"
                              onkeydown={(e) => { if (e.key === 'Enter') toggleBlockCollapse(blockId); }}
                            >
                              <span class="text-white/40 hover:text-white transition-colors">
                                {#if isCollapsed}
                                  <ChevronRight class="w-3.5 h-3.5" />
                                {:else}
                                  <ChevronDown class="w-3.5 h-3.5" />
                                {/if}
                              </span>
                              <span class="font-mono text-[10px] font-bold text-white/40">{i + 1}</span>
                              <div class="p-1 rounded-lg bg-white/5 {theme.text}">
                                <IconComp class="w-3.5 h-3.5" />
                              </div>
                              <div class="flex flex-col min-w-0 flex-1">
                                <div class="flex items-center gap-2">
                                  <span class="text-xs font-bold text-white/90 truncate">
                                    {(t.promptTab.blockTitles as any)[block.key] || block.title || block.key}
                                  </span>
                                  <span class="px-1.5 py-0.5 rounded-md text-[9.5px] font-mono font-medium {theme.badgeBg} border">
                                    {block.key}
                                  </span>
                                </div>
                                <span class="mt-1 block h-1 rounded-full bg-white/10 overflow-hidden">
                                  <span class="block h-full {block.key === 'memory' ? 'bg-[var(--accent)]' : block.key === 'tools' ? 'bg-[var(--accent)]/60' : 'bg-white/25'}" style="width: {Math.max(1.5, (Number(block.tokens) || 0) / maxBlockTok * 100)}%"></span>
                                </span>
                                <span class="text-[10px] text-white/40 truncate">
                                  {(t.promptTab.blockDescriptions as any)[block.key] || block.title}
                                </span>
                              </div>
                            </div>
                            <div class="flex items-center gap-2 shrink-0">
                              <span class="font-mono text-[10.5px] text-white/50 px-2 py-0.5 rounded bg-black/30 border border-white/5">
                                ~{block.tokens.toLocaleString()} tok
                              </span>
                              <button
                                type="button"
                                onclick={(e) => {
                                  e.stopPropagation();
                                  copyTextWithFeedback(block.content, (t.promptTab.blockTitles as any)[block.key] || block.title, blockId);
                                }}
                                use:tooltip={{ text: t.rawTab.copyBlock, position: 'top' }}
                                class="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white cursor-pointer transition-colors border border-white/5"
                              >
                                {#if copiedId === blockId}
                                  <Check class="w-3.5 h-3.5 text-emerald-400" />
                                {:else}
                                  <Copy class="w-3.5 h-3.5" />
                                {/if}
                              </button>
                            </div>
                          </div>
                          {#if !isCollapsed}
                            <pre class="p-3.5 font-mono text-[11px] text-white/85 leading-relaxed whitespace-pre-wrap select-text bg-black/30 border-t border-white/5">{block.content}</pre>
                          {/if}
                        </div>
                      {/each}
                    </div>
                  </div>
                {/if}
                {#if (rawFilter === 'all' || rawFilter === 'history')}
                  <div class="flex flex-col gap-2.5 pt-2 border-t border-white/10">
                    <div class="flex items-center justify-between gap-2 px-1">
                      <div class="flex items-center gap-2">
                        <span class="font-bold text-white/90 text-xs uppercase tracking-wider flex items-center gap-1.5">
                          <MessageSquare class="w-4 h-4 text-white/60" />
                          {t.rawTab.historyTurnsTitle}
                        </span>
                        <span class="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[10px] font-mono text-white/60 font-medium">
                          {historyTok.toLocaleString()} tok • {filteredHistoryTurns.length} {t.rawTab.inContextTurns.toLowerCase()}
                        </span>
                      </div>
                    </div>
                    {#if filteredHistoryTurns.length > 0}
                      <div class="flex flex-col gap-2">
                        {#each filteredHistoryTurns as turn, i}
                          {@const turnId = `hist-${i}`}
                          {@const isCollapsed = !expandedMap[turnId]}
                          <div class="rounded-2xl border border-white/10 bg-black/30 overflow-hidden shadow-sm">
                            <div class="flex items-center justify-between gap-2 px-3.5 py-2 bg-white/[0.04] border-b border-white/10">
                              <div
                                class="flex items-center gap-2 flex-1 min-w-0 cursor-pointer select-none"
                                onclick={() => toggleBlockCollapse(turnId)}
                                role="button"
                                tabindex="0"
                                onkeydown={(e) => { if (e.key === 'Enter') toggleBlockCollapse(turnId); }}
                              >
                                <span class="text-white/40 hover:text-white transition-colors">
                                  {#if isCollapsed}
                                    <ChevronRight class="w-3.5 h-3.5" />
                                  {:else}
                                    <ChevronDown class="w-3.5 h-3.5" />
                                  {/if}
                                </span>
                                <span class="px-2 py-0.5 rounded-md text-[9.5px] font-mono font-semibold border {turn.role === 'user' ? 'bg-[var(--accent-soft)] text-[var(--accent-bright)] border-[var(--accent-glow)]' : 'bg-white/5 text-white/75 border-white/10'}">
                                  {turn.role === 'user' ? t.promptTab.roleUser : t.promptTab.roleAssistant}
                                </span>
                                <span class="text-xs font-bold text-white/90">
                                  {t.promptTab.turnLabel.replace('{n}', String(turn.n))}
                                </span>
                                {#if turn.hasAuthorNote}
                                  <span class="px-1.5 py-0.5 rounded-md bg-rose-500/10 text-rose-300/80 border border-rose-500/20 text-[9px] font-mono font-medium">
                                    Author's Note
                                  </span>
                                {/if}
                              </div>
                              <div class="flex items-center gap-2 shrink-0">
                                <span class="font-mono text-[10.5px] text-white/50 px-2 py-0.5 rounded bg-black/30 border border-white/5">
                                  ~{turn.tokens.toLocaleString()} tok
                                </span>
                                <button
                                  type="button"
                                  onclick={(e) => {
                                    e.stopPropagation();
                                    copyTextWithFeedback(turn.text, `${t.promptTab.turnLabel.replace('{n}', String(turn.n))}`, turnId);
                                  }}
                                  use:tooltip={{ text: t.rawTab.copyBlock, position: 'top' }}
                                  class="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white cursor-pointer transition-colors border border-white/5"
                                >
                                  {#if copiedId === turnId}
                                    <Check class="w-3.5 h-3.5 text-emerald-400" />
                                  {:else}
                                    <Copy class="w-3.5 h-3.5" />
                                  {/if}
                                </button>
                              </div>
                            </div>
                            {#if !isCollapsed}
                              <pre class="p-3.5 font-mono text-[11px] text-white/85 leading-relaxed whitespace-pre-wrap select-text bg-black/20">{turn.text || '…'}</pre>
                            {/if}
                          </div>
                        {/each}
                      </div>
                    {:else}
                      <div class="p-4 rounded-xl bg-white/[0.02] border border-white/5 text-white/40 text-center text-xs">
                        {t.messagesTab.emptyMessages}
                      </div>
                    {/if}
                  </div>
                {/if}
              {/if}
            </div>
        </div>
        {/if}
        </div>
      </div>
      <div class="flex items-center justify-between pt-3 border-t border-white/10">
        <span class="text-[11px] text-white/40 flex items-center gap-1.5">
          <Info class="w-3.5 h-3.5" />
          {t.footer.infoNote}
        </span>
        <button
          onclick={() => dialogStore.closeModal()}
          class="px-5 py-2 rounded-xl glass-button-primary font-bold cursor-pointer text-xs"
        >
          {t.footer.close}
        </button>
      </div>
    </div>
  </SowModal>
{/if}
