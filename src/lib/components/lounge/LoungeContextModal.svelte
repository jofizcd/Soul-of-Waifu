<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import { loungeStore } from '../../lounge-store.svelte';
  import { previewLoungePrompt } from '../../lounge-turn';
  import { isMessageVisibleTo } from '../../lounge-prompt';
  import { chatStore } from '../../stores/chat.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { hasLegacySummary, peekLoungeSummaryMeta, setLoungeSummaryOverride } from '../../lounge-summary';
  import { collectOwnTranscript, syncLoungeToSoulMemory } from '../../lounge-memory';
  import { countTokensHeuristic } from '../../utils/tokens';
  import { tooltip } from '../../utils/tooltip';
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
    ShieldCheck,
    User,
    UserCheck,
    FileText,
    ChevronDown,
    ChevronRight,
    Sparkles,
    Users,
    CheckCircle2,
    Bookmark,
    AlertTriangle,
    Lock,
  } from 'lucide-svelte';

  interface Props {
    whereGoes: string;
    onopenMemory: (characterId: string, alias: string) => void;
    onclose: () => void;
  }
  let { whereGoes, onopenMemory, onclose }: Props = $props();

  const t = $derived(i18n.pick(ruModalContext, enModalContext));
  const tl = $derived(i18n.t.lounge);

  type TabType = 'prompt' | 'messages' | 'modules';
  type RawFilter = 'all' | 'system' | 'history';
  let activeTab = $state<TabType>('prompt');
  let rawFilter = $state<RawFilter>('all');
  let rawSearchQuery = $state('');
  let messagesQuery = $state('');
  let isCopied = $state(false);
  let copiedId = $state<string | null>(null);
  let expandedMap = $state<Record<string, boolean>>({});
  let syncingMemoryFor = $state<string | null>(null);
  let refreshingRelations = $state(false);
  let inspectedParticipantId = $state<string>('');
  let summaryUiTick = $state(0);

  const room = $derived(loungeStore.room);
  const previewAssembled = $derived(
    room && (inspectedParticipantId || !(loungeStore as any).lastAssembled)
      ? previewLoungePrompt(room, loungeStore.messages, inspectedParticipantId || undefined)
      : null,
  );
  const assembled = $derived(previewAssembled ?? (loungeStore as any).lastAssembled);
  const bd = $derived(assembled?.breakdown ?? (loungeStore as any).lastBreakdown);
  const llmMessages = $derived(assembled?.messages || []);
  const maxContext = $derived(
    Number(bd?.max_context ?? (loungeStore as any).lastContextTokens ?? chatStore.contextMaxTokens) || 8192,
  );
  const isUnlimited = $derived(maxContext <= 0 || maxContext >= 999999);
  const reserveTok = $derived(Number(bd?.reserve ?? chatStore.chatResponseReserve ?? 500) || 0);
  const totalFitted = $derived(Number(bd?.total_fitted ?? loungeStore.tokensUsed) || 0);
  const contentFitted = $derived(
    bd ? Math.max(0, Number(bd.content_fitted ?? (totalFitted - reserveTok))) : totalFitted,
  );
  const budgetBase = $derived(Math.max(1, maxContext));
  const freeTokens = $derived(isUnlimited ? 999999 : Number(bd?.free ?? Math.max(0, maxContext - totalFitted)));
  const percent = $derived(isUnlimited ? 0 : Math.min(100, Math.round(contentFitted * 1000 / budgetBase) / 10));
  const statusColor = $derived(percent >= 85 ? '#fb7185' : percent >= 60 ? '#fbbf24' : '#34d399');

  const sysTok = $derived(Number((bd?.system_prompt ?? 0) + (bd?.character_info ?? 0) + (bd?.scenario ?? 0)) || 0);
  const personaTok = $derived(Number(bd?.persona ?? 0) || 0);
  const loreTok = $derived(Number((bd?.lore_active ?? 0) + (bd?.lore_scenario ?? 0)) || 0);
  const summaryTok = $derived(Number(bd?.summary ?? 0) || 0);
  const memoryTok = $derived(Number(bd?.memory ?? 0) || 0);
  const historyTok = $derived(Number(bd?.history_fitted ?? (bd ? 0 : loungeStore.tokensUsed)) || 0);

  const pctSys = $derived(sysTok > 0 ? Math.max(0.5, (sysTok / budgetBase) * 100) : 0);
  const pctPersona = $derived(personaTok > 0 ? Math.max(0.5, (personaTok / budgetBase) * 100) : 0);
  const pctLore = $derived(loreTok > 0 ? Math.max(0.5, (loreTok / budgetBase) * 100) : 0);
  const pctSummary = $derived(summaryTok > 0 ? Math.max(0.5, (summaryTok / budgetBase) * 100) : 0);
  const pctMem = $derived(memoryTok > 0 ? Math.max(0.5, (memoryTok / budgetBase) * 100) : 0);
  const pctHist = $derived(historyTok > 0 ? Math.max(0.5, (historyTok / budgetBase) * 100) : 0);

  const sysBlocks = $derived(assembled?.systemBlocks || []);
  const mergedSystemText = $derived(assembled?.mergedSystem || '');
  const hasMergedSystem = $derived(mergedSystemText.trim().length > 0);

  function turnText(content: unknown): string {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      return content.map((p: any) => (p && p.type === 'text' ? p.text : '[image]')).join('\n');
    }
    return String(content ?? '');
  }

  const historyTurns = $derived.by(() => {
    const turns = hasMergedSystem ? llmMessages.slice(1) : llmMessages;
    return turns.map((m: any, i: number) => {
      const text = turnText(m.content);
      return {
        id: `lounge-turn-${i}`,
        n: i + 1,
        role: m.role,
        text,
        tokens: countTokensHeuristic(text),
      };
    });
  });

  const query = $derived(rawSearchQuery.trim().toLowerCase());
  const filteredSysBlocks = $derived.by(() => {
    if (!query) return sysBlocks;
    return sysBlocks.filter(
      (b: any) =>
        String(b.key || '').toLowerCase().includes(query) ||
        String(b.title || '').toLowerCase().includes(query) ||
        String(b.content || '').toLowerCase().includes(query),
    );
  });
  const filteredHistoryTurns = $derived.by(() => {
    if (!query) return historyTurns;
    return historyTurns.filter(
      (x: any) => x.role.toLowerCase().includes(query) || x.text.toLowerCase().includes(query),
    );
  });

  const rawMergedText = $derived.by(() => {
    const parts: string[] = [];
    if (mergedSystemText.trim()) parts.push(`=== SYSTEM PROMPT ===\n${mergedSystemText.trim()}`);
    if (historyTurns.length > 0) {
      parts.push(`=== DIALOGUE HISTORY IN CONTEXT (${historyTurns.length} TURNS) ===`);
      for (const turn of historyTurns) {
        parts.push(`[${turn.role.toUpperCase()} #${turn.n}]:\n${turn.text}`);
      }
    }
    return parts.join('\n\n');
  });

  const summaryCharacterId = $derived(
    inspectedParticipantId || room?.participants.find((p) => !p.muted)?.characterId || room?.participants[0]?.characterId || '',
  );
  const sumMeta = $derived.by(() => {
    void summaryUiTick;
    return room && summaryCharacterId
      ? peekLoungeSummaryMeta(room.id, summaryCharacterId)
      : { text: '', coveredCount: 0 };
  });
  const legacySummary = $derived.by(() => {
    void summaryUiTick;
    return !!room && hasLegacySummary(room.id);
  });
  const selectedParticipant = $derived(
    room?.participants.find((p) => p.characterId === summaryCharacterId) || null,
  );
  const sayList = $derived(
    loungeStore.messages.filter((m) => {
      if (m.kind !== 'say' || m.stale || m.error) return false;
      return selectedParticipant ? isMessageVisibleTo(m, selectedParticipant.alias, selectedParticipant) : true;
    }),
  );
  const keptSeqs = $derived(new Set<number>((bd?.history_kept_seqs || []) as number[]));

  const analyzedMessages = $derived.by(() => {
    return sayList.map((m, idx) => {
      const seq = idx + 1;
      const inContext = keptSeqs.size > 0 ? keptSeqs.has(seq) : true;
      const covered = seq <= (sumMeta.coveredCount || 0);
      const status: 'context' | 'summary' | 'not_covered' = inContext
        ? 'context'
        : covered
          ? 'summary'
          : 'not_covered';
      return {
        id: m.id,
        seq,
        role: m.senderType,
        senderAlias: m.senderAlias,
        content: m.content || '',
        whisper: Boolean(m.visibleTo?.length),
        tokens: countTokensHeuristic(m.content || ''),
        status,
      };
    });
  });

  const filteredMessages = $derived.by(() => {
    const q = messagesQuery.trim().toLowerCase();
    if (!q) return analyzedMessages;
    return analyzedMessages.filter(
      (m) => m.senderAlias.toLowerCase().includes(q) || m.content.toLowerCase().includes(q),
    );
  });

  const allExpandableIds = $derived([
    ...sysBlocks.map((b: any) => `sys-${b.key}`),
    ...historyTurns.map((_: any, i: number) => `hist-${i}`),
  ]);
  const allExpanded = $derived(
    allExpandableIds.length > 0 && allExpandableIds.every((id) => Boolean(expandedMap[id])),
  );

  function toggleBlockCollapse(id: string) {
    expandedMap = { ...expandedMap, [id]: !expandedMap[id] };
  }
  function toggleAllBlocks() {
    if (allExpanded) {
      expandedMap = {};
    } else {
      const next: Record<string, boolean> = {};
      for (const id of allExpandableIds) next[id] = true;
      expandedMap = next;
    }
  }

  function copyTextWithFeedback(content: string, label: string, id?: string) {
    navigator.clipboard.writeText(content);
    if (id) {
      copiedId = id;
      setTimeout(() => { if (copiedId === id) copiedId = null; }, 2000);
    } else {
      isCopied = true;
      setTimeout(() => { isCopied = false; }, 2000);
    }
    sow_toast(t.footer.toastCopied, label, 'success', 2000);
  }

  function getBlockTheme(key: string): { icon: any; text: string } {
    switch (key) {
      case 'system': return { icon: ShieldCheck, text: 'text-sky-300/85' };
      case 'character': return { icon: User, text: 'text-purple-300/85' };
      case 'scenario': return { icon: FileText, text: 'text-indigo-300/85' };
      case 'lore': return { icon: BookOpen, text: 'text-emerald-300/85' };
      case 'summary': return { icon: FileCode, text: 'text-amber-300/85' };
      case 'persona': return { icon: UserCheck, text: 'text-teal-300/85' };
      case 'memory': return { icon: Brain, text: 'text-pink-300/85' };
      default: return { icon: Layers, text: 'text-white/70' };
    }
  }

  function loungeDigestFor(alias: string): string {
    try {
      const part = room?.participants.find((p) => p.alias === alias);
      return collectOwnTranscript(loungeStore.messages, alias, loungeStore.userAlias, 30, part);
    } catch { return ''; }
  }

  async function syncParticipantMemory(characterId: string, alias: string) {
    if (!room || syncingMemoryFor) return;
    const part = room.participants.find((p) => p.characterId === characterId || p.alias === alias);
    if (!part) return;
    syncingMemoryFor = alias;
    try {
      const res = await syncLoungeToSoulMemory(room, loungeStore.messages, part, loungeStore.userAlias);
      if (res.saved) sow_toast(tl.syncMemoryDone.replace('{alias}', alias), 'Soul Memory', 'success', 2500);
      else sow_toast(tl.syncMemoryEmpty, 'Soul Memory', 'info', 2500);
    } catch (e: any) {
      sow_toast(String(e?.message || e).slice(0, 200), 'Soul Memory', 'error', 3000);
    } finally {
      syncingMemoryFor = null;
    }
  }

  async function syncAllMemory() {
    if (!room || syncingMemoryFor) return;
    for (const p of room.participants) {
      await syncParticipantMemory(p.characterId, p.alias);
    }
  }

  async function handleRefreshRelations() {
    if (!room || refreshingRelations) return;
    refreshingRelations = true;
    try {
      await loungeStore.refreshRelations();
    } finally {
      refreshingRelations = false;
    }
  }

  const sectionMeta: Array<{ id: TabType; label: string; icon: any; count?: number }> = $derived([
    { id: 'prompt', label: t.tabs.raw, icon: FileCode },
    { id: 'messages', label: t.tabs.messages, icon: MessageSquare, count: sayList.length },
    { id: 'modules', label: t.tabs.modules, icon: Brain },
  ]);
</script>

<SowModal
  title={`${tl.ctxTitle}${loungeStore.lastSpeakerAlias ? ` — ${loungeStore.lastSpeakerAlias}` : ''}`}
  maxWidth="max-w-6xl"
  scrollable={false}
  {onclose}
>
  <div class="flex flex-col gap-3 text-xs font-sans text-white/90 flex-1 min-h-0">
    <div class="p-4 rounded-2xl bg-white/[0.04] border border-white/10 shadow-xl flex flex-col gap-3 shrink-0">
      <div class="flex flex-wrap items-center justify-between gap-2 font-bold">
        <span class="text-sm text-white font-semibold flex items-center gap-2">
          {t.activeContext}
          <span class="font-mono text-white font-bold">≈{contentFitted.toLocaleString()}</span>
          <span class="text-white/40 font-normal">/</span>
          <span class="font-mono text-white/70">
            {isUnlimited ? t.unlimited : `${maxContext.toLocaleString()} tok`}
          </span>
        </span>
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
        {#if pctSys > 0}
          <div class="bg-sky-500 h-full rounded-l-full transition-all" style="width: {pctSys}%" use:tooltip={{ text: t.tooltips.system.replace('{tokens}', String(sysTok)), position: 'top' }}></div>
        {/if}
        {#if pctPersona > 0}
          <div class="bg-teal-500 h-full transition-all" style="width: {pctPersona}%" use:tooltip={{ text: t.tooltips.persona.replace('{tokens}', String(personaTok)), position: 'top' }}></div>
        {/if}
        {#if pctLore > 0}
          <div class="bg-emerald-500 h-full transition-all" style="width: {pctLore}%" use:tooltip={{ text: t.tooltips.lore.replace('{tokens}', String(loreTok)), position: 'top' }}></div>
        {/if}
        {#if pctSummary > 0}
          <div class="bg-amber-500 h-full transition-all" style="width: {pctSummary}%" use:tooltip={{ text: t.tooltips.summary.replace('{tokens}', String(summaryTok)), position: 'top' }}></div>
        {/if}
        {#if pctMem > 0}
          <div class="bg-pink-500 h-full transition-all" style="width: {pctMem}%" use:tooltip={{ text: t.tooltips.memory.replace('{tokens}', String(memoryTok)), position: 'top' }}></div>
        {/if}
        {#if pctHist > 0}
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
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> {t.pills.lore} <b class="font-mono text-white">{loreTok}</b>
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
        <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] text-white/80 border border-white/10">
          <span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span> {t.pills.history} <b class="font-mono text-white">{historyTok}</b>
        </span>
      </div>
    </div>

    <div class="flex items-center gap-1.5 p-1 rounded-xl bg-black/40 border border-white/10 w-fit shrink-0" role="tablist">
      {#each sectionMeta as tab (tab.id)}
        {@const Icon = tab.icon}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          onclick={() => (activeTab = tab.id)}
          class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer {activeTab === tab.id ? 'bg-[var(--accent)] text-[var(--accent-foreground)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/5'}"
        >
          <Icon class="w-3.5 h-3.5" />
          <span>{tab.label}</span>
          {#if tab.count !== undefined}
            <span class="px-1.5 py-0.2 rounded-md text-[10px] font-mono bg-black/25">{tab.count}</span>
          {/if}
        </button>
      {/each}
    </div>

    <div class="flex-1 min-h-0 overflow-y-auto sow-scroll pr-1 space-y-2.5">
      {#if activeTab === 'prompt'}
        {#if !assembled}
          <div class="p-6 rounded-2xl bg-white/[0.03] border border-white/10 text-center text-white/50">
            {tl.ctxEmpty}
          </div>
        {:else}
          {#if room && room.participants.length > 1}
            <div class="flex flex-wrap items-center gap-1.5">
              {#each room.participants as p (p.characterId)}
                {@const active = (inspectedParticipantId || (loungeStore.lastSpeakerAlias ? room.participants.find((x) => x.alias === loungeStore.lastSpeakerAlias)?.characterId : '') || room.participants[0]?.characterId) === p.characterId}
                <button
                  type="button"
                  onclick={() => (inspectedParticipantId = p.characterId)}
                  class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors {active ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent-bright)]' : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white'}"
                >
                  {p.alias}
                </button>
              {/each}
            </div>
          {/if}
          <div class="flex flex-wrap items-center gap-2">
            <SowSearch bind:value={rawSearchQuery} placeholder={t.messagesTab.searchPlaceholder} class="flex-1 min-w-[200px]" />
            <div class="flex items-center gap-1 p-0.5 rounded-lg bg-black/40 border border-white/10">
              {#each [['all', tl.ctxFilterAll, tl.ctxFilterAllTip], ['system', tl.ctxFilterSystem, tl.ctxFilterSystemTip], ['history', tl.ctxFilterHistory, tl.ctxFilterHistoryTip]] as [val, label, tip] (val)}
                <button
                  type="button"
                  onclick={() => (rawFilter = val as RawFilter)}
                  use:tooltip={{ text: tip, position: 'top' }}
                  class="px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer {rawFilter === val ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'}"
                >{label}</button>
              {/each}
            </div>
            <button
              type="button"
              onclick={toggleAllBlocks}
              use:tooltip={{ text: allExpanded ? tl.ctxCollapseAll : tl.ctxExpandAll, position: 'top' }}
              class="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-white/75 cursor-pointer"
            >
              {allExpanded ? tl.ctxCollapseAll : tl.ctxExpandAll}
            </button>
            <button
              type="button"
              onclick={() => copyTextWithFeedback(rawMergedText, tl.ctxTitle)}
              use:tooltip={{ text: tl.ctxCopyPromptTip, position: 'top' }}
              class="px-2.5 py-1.5 rounded-lg bg-[var(--accent)]/20 hover:bg-[var(--accent)]/30 border border-[var(--accent)]/30 text-[11px] font-semibold text-[var(--accent-bright)] flex items-center gap-1.5 cursor-pointer"
            >
              {#if isCopied}<Check class="w-3.5 h-3.5" />{:else}<Copy class="w-3.5 h-3.5" />{/if}
              <span>{t.promptTab.copyPrompt}</span>
            </button>
          </div>

          {#if rawFilter === 'all' || rawFilter === 'system'}
            {#each filteredSysBlocks as block, bi (block.key + '_' + bi)}
              {@const id = `sys-${block.key}`}
              {@const open = Boolean(expandedMap[id])}
              {@const theme = getBlockTheme(block.key)}
              {@const Icon = theme.icon}
              <div class="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden">
                <button
                  type="button"
                  onclick={() => toggleBlockCollapse(id)}
                  class="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-white/[0.04] cursor-pointer"
                >
                  {#if open}<ChevronDown class="w-3.5 h-3.5 text-white/40 shrink-0" />{:else}<ChevronRight class="w-3.5 h-3.5 text-white/40 shrink-0" />{/if}
                  <Icon class="w-3.5 h-3.5 {theme.text} shrink-0" />
                  <span class="font-bold text-white/90 truncate flex-1">{block.title || block.key}</span>
                  <span class="font-mono text-[10.5px] px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white/70">{block.tokens} tok</span>
                </button>
                {#if open}
                  <div class="px-3 pb-3 pt-1 border-t border-white/5">
                    <pre class="whitespace-pre-wrap break-words font-mono text-[11px] text-white/75 leading-relaxed max-h-80 overflow-y-auto sow-scroll select-text">{block.content}</pre>
                  </div>
                {/if}
              </div>
            {/each}
          {/if}

          {#if rawFilter === 'all' || rawFilter === 'history'}
            {#each filteredHistoryTurns as turn, ti (turn.id + '_' + ti)}
              {@const id = `hist-${ti}`}
              {@const open = Boolean(expandedMap[id])}
              <div class="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden">
                <button
                  type="button"
                  onclick={() => toggleBlockCollapse(id)}
                  class="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-white/[0.04] cursor-pointer"
                >
                  {#if open}<ChevronDown class="w-3.5 h-3.5 text-white/40 shrink-0" />{:else}<ChevronRight class="w-3.5 h-3.5 text-white/40 shrink-0" />{/if}
                  <span class="font-mono text-[10px] px-1.5 py-0.5 rounded uppercase font-bold bg-white/[0.06] border border-white/10 text-white/80">{turn.role}</span>
                  <span class="text-white/75 truncate flex-1 font-mono text-[11px]">#{turn.n} · {turn.text.slice(0, 90)}</span>
                  <span class="font-mono text-[10.5px] text-white/50">{turn.tokens} tok</span>
                </button>
                {#if open}
                  <div class="px-3 pb-3 pt-1 border-t border-white/5">
                    <pre class="whitespace-pre-wrap break-words font-mono text-[11px] text-white/75 leading-relaxed select-text">{turn.text}</pre>
                  </div>
                {/if}
              </div>
            {/each}
          {/if}
        {/if}

      {:else if activeTab === 'messages'}
        <SowSearch bind:value={messagesQuery} placeholder={t.messagesTab.searchPlaceholder} />
        <div class="flex flex-col gap-1.5 p-2 rounded-2xl bg-black/40 border border-white/10">
          {#each filteredMessages as m (m.id)}
            <div class="p-2.5 rounded-xl border transition-all flex flex-col gap-1.5 bg-white/[0.04] border-white/10 {m.status === 'summary' ? 'opacity-70' : ''}">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="font-mono text-[10px] text-white/40 shrink-0">#{m.seq}</span>
                <span class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold min-w-0 border bg-white/[0.04] text-white/85 border-white/10 max-w-[160px] truncate">
                  {m.senderAlias}
                </span>
                <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/[0.04] text-white/60 border border-white/10 text-[9px] font-bold shrink-0">
                  {#if m.status === 'context'}
                    <CheckCircle2 class="w-3 h-3 shrink-0" />
                    {t.messagesTab.inContextBadge}
                  {:else if m.status === 'summary'}
                    <Bookmark class="w-3 h-3 shrink-0" />
                    {t.messagesTab.inSummaryBadge}
                  {:else}
                    <AlertTriangle class="w-3 h-3 shrink-0" />
                    {t.messagesTab.notCoveredBadge}
                  {/if}
                </span>
                {#if m.whisper}
                  <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/[0.04] text-white/60 border border-white/10 text-[9px] font-semibold shrink-0">
                    <Lock class="w-2.5 h-2.5" />
                    {tl.whisper}
                  </span>
                {/if}
                <span class="ml-auto shrink-0 font-mono text-[11px] font-bold text-white">
                  {m.tokens}
                  <span class="text-[9px] font-normal text-white/40">{t.messagesTab.tokLabel}</span>
                </span>
              </div>
              <p class="text-[11px] leading-relaxed text-white/80 line-clamp-2 select-text">
                {m.content}
              </p>
            </div>
          {/each}
          {#if filteredMessages.length === 0}
            <div class="py-12 text-center text-white/30 text-xs">
              {t.messagesTab.emptyMessages}
            </div>
          {/if}
        </div>

      {:else}
        <div class="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-bold text-white/80 uppercase tracking-wide">{tl.ctxSummary} · covered {sumMeta.coveredCount}</span>
            <div class="flex gap-2">
              <button
                type="button"
                use:tooltip={{ text: tl.ctxEditTip, position: 'top' }}
                onclick={async () => {
                  if (!room || !summaryCharacterId) return;
                  const cur = peekLoungeSummaryMeta(room.id, summaryCharacterId).text || '';
                  const next = await dialogStore.prompt(tl.ctxSummary, tl.ctxSummary, cur.slice(0, 8000));
                  if (next === null) return;
                  try { await setLoungeSummaryOverride(room.id, summaryCharacterId, next); } catch { /* noop */ }
                  summaryUiTick += 1;
                }}
                class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white/80 cursor-pointer"
              >{tl.ctxEdit}</button>
              <button
                type="button"
                use:tooltip={{ text: tl.ctxClearTip, position: 'top' }}
                onclick={async () => {
                  if (!room || !summaryCharacterId) return;
                  const ok = await dialogStore.confirm(tl.ctxClear, `${tl.ctxClear}?`, undefined, undefined, true);
                  if (!ok) return;
                  try { await setLoungeSummaryOverride(room.id, summaryCharacterId, ''); } catch { /* noop */ }
                  summaryUiTick += 1;
                }}
                class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/50 cursor-pointer"
              >{tl.ctxClear}</button>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[10.5px] font-semibold text-white/45 mr-1">{tl.summaryFor}:</span>
            {#each room?.participants || [] as p (p.characterId)}
              <button
                type="button"
                onclick={() => (inspectedParticipantId = p.characterId)}
                class="px-2 py-1 rounded-lg text-[10.5px] font-semibold border cursor-pointer transition-colors {summaryCharacterId === p.characterId ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent-bright)]' : 'border-white/10 bg-white/[0.03] text-white/55 hover:text-white'}"
              >{p.alias}</button>
            {/each}
          </div>
          {#if legacySummary}
            <div class="text-[11px] leading-relaxed text-amber-300/80">{tl.summaryLegacyDiscarded}</div>
          {/if}
          {#if sumMeta.text}
            <div class="whitespace-pre-wrap text-white/75 leading-relaxed">{sumMeta.text.slice(0, 2000)}{sumMeta.text.length > 2000 ? '…' : ''}</div>
          {:else}
            <div class="text-white/45">{tl.ctxSummaryEmpty}</div>
          {/if}
        </div>

        <div class="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-bold text-white/80 uppercase tracking-wide flex items-center gap-1.5">
              <Users class="w-3.5 h-3.5 text-[var(--accent-bright)]" /> {tl.relationsTitle}
            </span>
            <button
              type="button"
              disabled={refreshingRelations}
              use:tooltip={{ text: tl.relationsRefreshTip, position: 'top' }}
              onclick={handleRefreshRelations}
              class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white/80 cursor-pointer disabled:opacity-50 flex items-center gap-1"
            >
              <Sparkles class="w-3 h-3" /> {tl.relationsRefreshBtn}
            </button>
          </div>
          {#if room?.relations?.length}
            <div class="space-y-1">
              {#each room.relations as rel, ri (ri)}
                <div class="px-2.5 py-1.5 rounded-lg bg-white/[0.03] border border-white/10 text-white/75">
                  <span class="font-bold text-white">{rel.fromAlias} → {rel.toAlias}</span>
                  <span class="text-white/45 mx-1">({rel.sentiment})</span>
                  {#if rel.note}<span>— {rel.note}</span>{/if}
                </div>
              {/each}
            </div>
          {:else}
            <div class="text-white/45">{tl.relationsEmpty}</div>
          {/if}
        </div>

        <div class="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-bold text-white/80 uppercase tracking-wide flex items-center gap-1.5">
              <Brain class="w-3.5 h-3.5 text-pink-300" /> {tl.ctxDigest}
            </span>
            <button
              type="button"
              disabled={!!syncingMemoryFor}
              use:tooltip={{ text: tl.syncMemoryAllTip, position: 'top' }}
              onclick={syncAllMemory}
              class="px-2.5 py-1 rounded-lg bg-[var(--accent)]/20 hover:bg-[var(--accent)]/30 text-[var(--accent-bright)] font-semibold cursor-pointer disabled:opacity-50"
            >{tl.syncMemoryAllBtn}</button>
          </div>
          <div class="space-y-1.5">
            {#each (room?.participants || []).slice(0, 5) as p (p.characterId)}
              {@const digest = loungeDigestFor(p.alias)}
              <div class="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.03] border border-white/10">
                <span class="font-bold shrink-0">{p.alias}</span>
                <span class="truncate text-white/50 flex-1">{digest ? `${digest.slice(0, 90)}…` : tl.ctxDigestEmpty}</span>
                <button
                  type="button"
                  use:tooltip={{ text: tl.ctxCopyTip, position: 'top' }}
                  onclick={() => copyTextWithFeedback(digest, p.alias, p.characterId)}
                  class="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/15 text-white/75 cursor-pointer shrink-0"
                >
                  {copiedId === p.characterId ? '✓' : tl.ctxCopyBtn}
                </button>
                <button
                  type="button"
                  disabled={syncingMemoryFor === p.alias}
                  use:tooltip={{ text: tl.syncMemoryTip, position: 'top' }}
                  onclick={() => syncParticipantMemory(p.characterId, p.alias)}
                  class="px-2 py-0.5 rounded-lg bg-[var(--accent)]/15 hover:bg-[var(--accent)]/25 text-[var(--accent-bright)] cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {syncingMemoryFor === p.alias ? '…' : tl.syncMemoryBtn}
                </button>
                <button
                  type="button"
                  use:tooltip={{ text: tl.ctxMemoryTip, position: 'top' }}
                  onclick={() => onopenMemory(p.characterId, p.alias)}
                  class="px-2 py-0.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 cursor-pointer shrink-0"
                >{tl.ctxMemoryBtn}</button>
              </div>
            {/each}
          </div>
        </div>

        <div class="px-3 py-2 rounded-xl bg-white/[0.02] border border-white/10 text-white/55">
          <span class="font-semibold text-white/75">{tl.ctxProviders}:</span> {whereGoes || '—'}
        </div>
      {/if}
    </div>
  </div>
</SowModal>
