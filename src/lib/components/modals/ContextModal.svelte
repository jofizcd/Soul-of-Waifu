<script lang="ts">
  import { promptText } from "../../i18n/prompt-system";
  import { toChatMlPreview, type LlmContent } from '../../utils/prompt-engine';
  import SowModal from '../common/SowModal.svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { chatStore, lastAssemblyFailure } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { memoryStore } from '../../stores/memory.svelte';
  import { countTokensBatch, countTokensHeuristic, isApproximateTokenCount } from '../../utils/tokens';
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
  type TabType = 'prompt' | 'messages' | 'modules' | 'request';
  let activeTab = $state<TabType>('prompt');
  let messagesQuery = $state('');
  let perMessageExact = $state<Record<string, number>>({});
  let perMessageApprox = $state<Record<string, boolean>>({});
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
  const loreTok = $derived(bd ? bd.lore_active + (bd.lore_scenario ?? 0) : chatStore.loreTokens);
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
  let blockQuery = $state('');
  let expandedBlocks = $state<Record<string, boolean>>({});
  const query = $derived(blockQuery.trim().toLowerCase());
  function plainContent(content: LlmContent) {
    return typeof content === 'string' ? content : content.map(part => part.type === 'text' ? part.text : '[image]').join('\n');
  }
  const promptSections = $derived.by(() => {
    const blocks = (assembled?.systemBlocks ?? []).map((block, index) => ({
      id: 'block-' + index,
      title: t.promptTab.blockTitles[block.key] || block.title,
      description: t.promptTab.blockDescriptions[block.key] || '',
      content: block.content,
      tokens: block.tokens
    }));
    const turns = (assembled?.messages ?? []).filter((message) => message.role !== 'system').map((message, index) => {
      const content = plainContent(message.content);
      return {
        id: 'turn-' + index,
        title: t.promptTab.turnLabel.replace('{n}', String(index + 1)) + ' · ' + message.role,
        description: '',
        content,
        tokens: countTokensHeuristic(content)
      };
    });
    return [
      { title: t.promptTab.blocksTitle, items: blocks },
      { title: t.promptTab.turnsTitle, items: turns }
    ].map(section => ({
      ...section,
      items: section.items.filter(item => !query || (item.title + '\n' + item.content).toLowerCase().includes(query))
    })).filter(section => section.items.length);
  });
  function setBlockOpen(id: string, open: boolean) {
    if (open) expandedBlocks[id] = true;
    else delete expandedBlocks[id];
  }
  function setAllSections(open: boolean) {
    if (!open) {
      expandedBlocks = {};
      return;
    }
    const next: Record<string, boolean> = {};
    for (const section of promptSections) {
      for (const item of section.items) next[item.id] = true;
    }
    expandedBlocks = next;
  }
  $effect(() => {
    if (!query) {
      expandedBlocks = {};
      return;
    }
    for (const section of promptSections) {
      for (const item of section.items) expandedBlocks[item.id] = true;
    }
  });
  const actionClass = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] text-[var(--text-secondary)] hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)] transition-colors cursor-pointer';
  async function copyPrompt(text: string) {
    const title = activeTab === 'request' ? t.tabs.lastRequest : t.tabs.raw;
    try {
      if ('__TAURI_INTERNALS__' in window) {
        const { writeText } = await import('@tauri-apps/plugin-clipboard-manager');
        await writeText(text);
      } else {
        await navigator.clipboard.writeText(text);
      }
      sow_toast(t.footer.toastCopied, title, 'success', 2000);
    } catch (error) {
      sow_toast(String(error),title,'error');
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
        approximate: perMessageExact[m.id] === undefined ? true : (perMessageApprox[m.id] ?? true),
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
    { id: 'request', label: t.tabs.lastRequest, icon: FileText },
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
          const approx: Record<string, boolean> = {};
          validMsgs.forEach((m, idx) => {
            const text = m.text || '';
            next[m.id] = counts[idx] ?? countTokensHeuristic(text);
            approx[m.id] = counts[idx] === undefined ? true : isApproximateTokenCount(text);
          });
          perMessageExact = next;
          perMessageApprox = approx;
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
              <span class="font-mono text-white font-bold" use:tooltip={{ text: t.approxHint, position: 'top' }}>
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
            <span class="text-[11px] font-mono px-2 py-0.5 rounded bg-white/5 text-white/50 border border-white/10" title={t.approxHint}>
              {t.freeTokens.replace('{count}', isUnlimited ? '∞' : `≈${freeTokens.toLocaleString()} tok`)}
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
        <div class="flex flex-wrap items-center gap-1.5 pt-1 text-[10.5px]" title={t.approxHint}>
          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
            <span class="w-1.5 h-1.5 rounded-full bg-sky-400"></span> {t.pills.system} <b class="font-mono text-white">≈{sysTok}</b>
          </span>
          {#if personaTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-teal-400"></span> {t.pills.persona} <b class="font-mono text-white">≈{personaTok}</b>
            </span>
          {/if}
          {#if loreTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> {t.pills.lore} <b class="font-mono text-white">≈{loreTok}</b> <span class="text-white/40">{t.pills.articlesCount.replace('{count}', String(bd?.lore_active_entries || 0))}</span>
            </span>
          {/if}
          {#if summaryTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span> {t.pills.summary} <b class="font-mono text-white">≈{summaryTok}</b>
            </span>
          {/if}
          {#if memoryTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-pink-400"></span> {t.pills.memory} <b class="font-mono text-white">≈{memoryTok}</b>
            </span>
          {/if}
          {#if toolsTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-violet-400"></span> {t.pills.tools} <b class="font-mono text-white">≈{toolsTok}</b>
            </span>
          {/if}
          {#if authorTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-rose-400"></span> {t.pills.author} <b class="font-mono text-white">≈{authorTok}</b>
            </span>
          {/if}
          {#if stateTok > 0}
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
              <span class="w-1.5 h-1.5 rounded-full bg-orange-400"></span> {t.pills.state} <b class="font-mono text-white">≈{stateTok}</b>
            </span>
          {/if}
          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
            <span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span> {t.pills.history} <b class="font-mono text-white">≈{historyTok}</b> tok
          </span>
          <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/5 text-white/45 border border-white/10 ml-auto">
            {t.pills.reserve} <b class="font-mono text-white/70">{reserveTok}</b> tok
          </span>
        </div>
      </div>
      <div class="grid grid-cols-1 grid-rows-[auto_minmax(0,1fr)] md:grid-rows-1 md:grid-cols-[224px_minmax(0,1fr)] gap-4 flex-1 min-h-0">
        <nav class="rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] p-2 flex md:flex-col flex-row overflow-x-auto gap-1 self-start w-full" aria-label={t.title}>
          {#each sectionMeta as s}
            <button
                type="button"
                onclick={() => activeTab = s.id}
                title={s.label}
                aria-pressed={activeTab === s.id}
                class="relative shrink-0 whitespace-nowrap px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer text-left md:w-full flex items-center gap-2.5 rounded-[var(--ui-radius-sm)] {activeTab === s.id ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-secondary)]'}"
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
                  <span class="ml-auto shrink-0 font-mono text-[11px] font-bold text-white" title={msg.approximate ? t.approxHint : undefined}>
                    {msg.approximate ? '≈' : ''}{msg.tokens}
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
            {#if bd?.lore_budget != null}
              <p class="mb-3 text-xs text-white/60">{t.overviewCards.loreBudget.replace('{used}', String(loreTok)).replace('{budget}', Number.isFinite(bd.lore_budget) ? String(bd.lore_budget) : '∞').replace('{dropped}', String(droppedLore.length))}</p>
            {/if}
            <div class="flex flex-col gap-2">
              {#if loreDetails.length > 0}
                {#each loreDetails.filter((d) => d.bucket === 'classic') as detail}
                  <div class="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex flex-col gap-1.5">
                    <div class="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span class="font-bold text-white/90 truncate">
                        {detail.name || t.modulesTab.entryUntitled}
                      </span>
                      <span class="text-white/50 shrink-0" title={t.approxHint}>≈{countTokensHeuristic(detail.text)} tok</span>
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
                      <span class="text-white/50 shrink-0" title={t.approxHint}>≈{countTokensHeuristic(detail.text)} tok</span>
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
                        <span class="font-mono text-[10px] text-white/40 shrink-0" title={t.approxHint}>≈{countTokensHeuristic(topic.content)} tok</span>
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
                          <details class="text-[11px] text-white/60"><summary class="cursor-pointer">{promptText[i18n.localeCode].fullDay}</summary><p class="select-text whitespace-pre-wrap break-words">{diary.content}</p></details>
                        </div>
                        <span class="font-mono text-[10px] text-white/40 shrink-0" title={t.approxHint}>≈{countTokensHeuristic(diary.content)} tok</span>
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
        <div class="flex flex-col flex-1 min-h-0 gap-2 text-xs">
          {#if assembled}
            <SowSearch bind:value={blockQuery} placeholder={t.rawTab.searchPlaceholder} class="w-full" />
            <div class="flex flex-wrap gap-1.5 items-center text-[11px]">
              <button type="button" class={actionClass} onclick={() => setAllSections(true)}><ChevronDown class="size-3.5" />{t.rawTab.expandAll}</button>
              <button type="button" class={actionClass} onclick={() => setAllSections(false)}><ChevronRight class="size-3.5" />{t.rawTab.collapseAll}</button>
              <button type="button" class={actionClass + ' ml-auto'} onclick={() => copyPrompt(assembled.messages.map(m => '[' + m.role + ']\n' + plainContent(m.content)).join('\n\n'))}><Copy class="size-3.5" />{t.rawTab.copyAll}</button>
              <button type="button" class={actionClass} onclick={() => copyPrompt(toChatMlPreview(assembled.messages))}><FileCode class="size-3.5" />{t.rawTab.copyChatMl}</button>
            </div>
            <div class="flex-1 min-h-0 overflow-y-auto sow-scroll pr-1 space-y-4">
              {#each promptSections as section (section.title)}
                <section class="space-y-1.5">
                  <h4 class="flex items-center gap-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    {section.title} · {section.items.length}
                  </h4>
                  {#each section.items as item (item.id)}
                    <div class="relative rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)]">
                      <details class="group" open={!!expandedBlocks[item.id]} ontoggle={(event) => setBlockOpen(item.id, event.currentTarget.open)}>
                        <summary class="flex items-center gap-2 cursor-pointer list-none rounded-[var(--ui-radius-sm)] py-2.5 pl-3 pr-12 hover:bg-white/[0.04]" title={item.description}>
                          <ChevronRight class="size-3.5 shrink-0 transition-transform group-open:rotate-90 text-[var(--accent)]" />
                          <span class="font-semibold">{item.title}</span>
                          <span class="ml-auto shrink-0 font-mono text-[10px] text-[var(--text-muted)]">{t.promptTab.blockTokens.replace('{count}', String(item.tokens))}</span>
                        </summary>
                        <pre class="whitespace-pre-wrap [overflow-wrap:anywhere] select-text p-3 leading-relaxed border-t border-[var(--glass-border)] text-[var(--text-primary)]">{item.content}</pre>
                      </details>
                      <button type="button" title={t.rawTab.copyBlock} aria-label={t.rawTab.copyBlock + ' · ' + item.title} class="absolute top-1 right-2 p-1.5 cursor-pointer rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)]" onclick={() => copyPrompt(item.content)}>
                        <Copy class="size-3.5" />
                      </button>
                    </div>
                  {/each}
                </section>
              {:else}
                <p class="text-[var(--text-muted)]">{query ? t.rawTab.noMatches : t.promptTab.emptyBlocks}</p>
              {/each}
            </div>
          {:else}
            <span>{assemblyError || (hasActiveChar ? t.promptTab.emptyBlocks : t.promptTab.noCharacter)}</span>
          {/if}
        </div>
      {:else if activeTab === 'request'}
        {@const attempt = chatStore.lastRequests.at(-1)}
        <div class="flex flex-col flex-1 min-h-0 gap-2 text-xs">
          <strong>{promptText[i18n.localeCode].sent}</strong>
          {#if attempt}
            {@const fullText = [attempt.system, ...attempt.messages.map((m: {role:string;content:string}) => '[' + m.role + ']\n' + m.content)].filter(Boolean).join('\n\n')}
            <div class="flex items-center justify-between gap-2 text-[var(--text-secondary)]">
              <span>{attempt.preset || attempt.phase} · {attempt.model} · {attempt.max_tokens} · {attempt.finish}</span>
              <button type="button" class="inline-flex shrink-0 items-center gap-2 p-2 rounded-lg hover:bg-white/10 cursor-pointer" onclick={() => copyPrompt(fullText)}>
                <Copy class="size-4" />{t.rawTab.copyRaw}
              </button>
            </div>
            <pre class="flex-1 min-h-0 overflow-auto sow-scroll whitespace-pre-wrap [overflow-wrap:anywhere] select-text rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] text-[var(--text-primary)] p-4 leading-relaxed">{fullText}</pre>
          {:else}
            <span>{t.rawTab.promptNotReady}</span>
          {/if}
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
