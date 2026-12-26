<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { stageStore, buildStagePromptSections } from '../../stores/stage.svelte';
  import { countTokensHeuristic } from '../../utils/tokens';
  import { tooltip } from '../../utils/tooltip';
  import { i18n } from '../../i18n/translations.svelte';
  import {
    Copy, Check, MessageSquare, Search, Gauge, ChevronDown
  } from 'lucide-svelte';
  type TabType = 'overview' | 'messages';
  let activeTab = $state<TabType>('overview');
  let searchQuery = $state('');
  let isCopied = $state(false);
  let expandedSections = $state<Record<string, boolean>>({});
  const session = $derived(stageStore.session);
  const scene = $derived(stageStore.activeScene);
  const assembly = $derived(stageStore.contextPreview);
  const systemText = $derived(assembly?.system || '');
  const userText = $derived(assembly?.user || '');
  const sections = $derived.by(() => {
    if (!scene || !session) return [];
    try {
      return buildStagePromptSections(scene, session, '', 'say', stageStore.stageBudget);
    } catch {
      return [];
    }
  });
  const sysTok = $derived(stageStore.previewSystemTokens);
  const userTok = $derived(stageStore.previewUserTokens);
  const totalTok = $derived(sysTok + userTok);
  const maxContext = $derived(stageStore.contextResolution.tokens);
  const isUnlimited = $derived(stageStore.contextResolution.unlimited);
  const reserveTok = $derived(stageStore.stageBudget.reserve);
  const freeTok = $derived(isUnlimited ? 0 : Math.max(0, maxContext - totalTok - reserveTok));
  const pctTotal = $derived(
    isUnlimited ? 0 : Math.min(100, Math.round((totalTok / Math.max(1, maxContext)) * 100)),
  );
  const dropped = $derived(assembly?.breakdown?.dropped || []);
  const clocks = $derived((session?.activeClocks || []).filter((c: any) => c.is_active !== false));
  const retiredClocks = $derived((session?.activeClocks || []).length - clocks.length);
  const quests = $derived(session?.activeQuests || []);
  const actors = $derived(Object.values(session?.actors || []));
  const facts = $derived(session?.worldFacts || []);
  const query = $derived(searchQuery.trim().toLowerCase());
  const filteredSections = $derived.by(() => {
    if (!query) return sections;
    return sections.filter((s) =>
      s.title.toLowerCase().includes(query) ||
      s.content.toLowerCase().includes(query)
    );
  });
  const maxSectionTok = $derived(
    filteredSections.reduce((m, s) => Math.max(m, Number(s.tokens) || 0), 1)
  );
  const messagesCount = $derived((session?.chatLog || []).length);
  const panelCls = 'rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)]';
  const ghostBtn = 'inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/[0.06] hover:text-[var(--text-primary)] cursor-pointer';
  const sectionTitle = 'text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]';
  const fieldInput = 'w-full rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-[var(--bg-secondary)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';
  const muted = 'text-[var(--text-muted)]';
  const navBase = 'flex items-center gap-2.5 rounded-[var(--ui-radius-sm)] px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer text-left w-full';
  const filteredMessages = $derived.by(() => {
    const list = session?.chatLog || [];
    if (!query) return list;
    return list.filter((m) =>
      m.author.toLowerCase().includes(query) ||
      m.text.toLowerCase().includes(query)
    );
  });
  const summaryLine = $derived.by(() => {
    const t = i18n.t.stage;
    const parts = [
      `${t.party}: ${actors.length}`,
      `${t.dangerClocks}: ${clocks.length}${retiredClocks > 0 ? ` (+${retiredClocks})` : ''}`,
      `${t.quests}: ${quests.length}`,
      `${t.initialFacts}: ${facts.length}`,
    ];
    return parts.join(' · ');
  });
  function toggleSection(title: string) {
    expandedSections[title] = !expandedSections[title];
  }
  function expandAllSections() {
    const map: Record<string, boolean> = {};
    for (const s of filteredSections) map[s.title] = true;
    expandedSections = map;
  }
  function collapseAllSections() {
    expandedSections = {};
  }

  function formatMsgTime(ts: unknown): string {
    if (ts === null || ts === undefined) return '—';
    const s = String(ts).trim();
    if (!s || s === '—') return '—';
    let millis = NaN;
    if (/^-?\d+(\.\d+)?$/.test(s)) {
      const n = Number(s);
      if (!Number.isFinite(n) || n <= 0) return s;
      millis = n < 1_000_000_000_000 ? n * 1000 : n;
    } else if (/[-/:T]/.test(s)) {
      const d = new Date(s);
      if (Number.isNaN(d.getTime())) return s;
      millis = d.getTime();
    } else {
      return s;
    }
    const d = new Date(millis);
    const p = (v: number) => String(v).padStart(2, '0');
    const time = `${p(d.getHours())}:${p(d.getMinutes())}`;
    if (d.toDateString() === new Date().toDateString()) return time;
    return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${time}`;
  }
  function copyAll() {
    const text = `=== SYSTEM PROMPT ===\n${systemText}\n\n=== USER PROMPT ===\n${userText}`;
    try {
      navigator.clipboard.writeText(text);
      isCopied = true;
      setTimeout(() => (isCopied = false), 2000);
    } catch {}
  }
</script>
{#if dialogStore.activeModal.type === 'stage_context'}
  <SowModal title={i18n.t.stage.contextInspector} maxWidth="max-w-6xl" onclose={() => dialogStore.closeModal()}>
    <div class="flex flex-col gap-4 text-xs select-none">
      {#if !session || !scene}
        <div class="{panelCls} p-8 text-center text-xs italic {muted}">{i18n.t.stage.noSession}</div>
      {:else}
      
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="text-sm font-bold text-[var(--text-primary)] truncate">{scene.title}</span>
          <span class="px-2 py-0.5 rounded-full bg-white/[0.04] border border-[var(--glass-border)] text-[10px] font-mono {muted} shrink-0" title={i18n.t.common.approxHint}>
            ≈{totalTok.toLocaleString()} / {isUnlimited ? '∞' : maxContext.toLocaleString()} tok{#if !isUnlimited} · {pctTotal}%{/if}
          </span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" onclick={copyAll} class={ghostBtn}>
            {#if isCopied}
              <Check class="w-3.5 h-3.5" />
              <span>{i18n.t.stage.msgCopied}</span>
            {:else}
              <Copy class="w-3.5 h-3.5" />
              <span>{i18n.t.stage.copy}</span>
            {/if}
          </button>
        </div>
      </div>

      
      <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-4 h-[560px] min-h-0">
        <nav class="{panelCls} p-2 flex md:flex-col flex-row gap-1 self-start w-full" aria-label={i18n.t.stage.contextInspector}>
          {#each [
            { v: 'overview', label: i18n.t.stage.tabSections, icon: Gauge, count: sections.length },
            { v: 'messages', label: i18n.t.stage.tabHistory, icon: MessageSquare, count: messagesCount },
          ] as t}
            <button
              type="button"
              onclick={() => (activeTab = t.v as any)}
              class="{navBase} {activeTab === t.v ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-secondary)]'}"
            >
              <t.icon class="w-4 h-4 shrink-0" />
              <span class="truncate">{t.label}</span>
              <span class="ml-auto font-mono text-[10px] text-[var(--text-muted)]">{t.count}</span>
            </button>
          {/each}
        </nav>
        <div class="overflow-y-auto pr-1 sow-scroll min-h-0 h-full flex flex-col gap-3">
          <SowSearch
            bind:value={searchQuery}
            placeholder={i18n.t.stage.searchPlaceholder}
            class="w-full shrink-0"
          />
            {#if activeTab === 'overview'}
              <div class="flex flex-col gap-3">
                
                <div class="{panelCls} relative overflow-hidden p-5 flex flex-col gap-3">
                  <span class="pointer-events-none absolute -top-20 left-1/2 h-44 w-[380px] -translate-x-1/2 rounded-full bg-[var(--accent)]/[0.09] blur-3xl"></span>
                  <div class="relative flex items-baseline justify-between gap-3 flex-wrap">
                    <span class="{sectionTitle}">{i18n.t.stage.tabSections}</span>
                    <span class="font-mono text-xs font-bold text-[var(--text-primary)] shrink-0" title={i18n.t.common.approxHint}>
                      ≈{totalTok.toLocaleString()} / {isUnlimited ? '∞' : maxContext.toLocaleString()} tok
                      {#if !isUnlimited}<span class="text-white/40 font-normal"> · {pctTotal}%</span>{/if}
                    </span>
                  </div>
                  <div class="relative h-2 rounded-full bg-white/10 overflow-hidden flex">
                    <div class="h-full bg-[var(--accent)] transition-all" style="width: {isUnlimited ? 0 : (sysTok / maxContext) * 100}%; box-shadow: 0 0 8px var(--accent-glow);"></div>
                    <div class="h-full bg-amber-400/80 transition-all" style="width: {isUnlimited ? 0 : (userTok / maxContext) * 100}%"></div>
                    {#if !isUnlimited}<div class="absolute inset-y-0 right-0 bg-gray-400" style:width={reserveTok * 100 / maxContext + '%'}></div>{/if}
                  </div>
                  <div class="relative flex items-center gap-x-4 gap-y-1 flex-wrap text-[11px] font-mono {muted}" title={i18n.t.common.approxHint}>
                    <span>{i18n.t.stage.sysTokBreakdown.replace('{count}', `≈${sysTok}`)}</span>
                    <span>{i18n.t.stage.userTokBreakdown.replace('{count}', `≈${userTok}`)}</span>
                    <span>{i18n.t.stage.freeTokBreakdown.replace('{count}', `≈${freeTok}`)}</span>
                    {#if !isUnlimited && reserveTok > 0}
                      <span>{i18n.t.stage.reserveTokBreakdown.replace('{count}', String(reserveTok))}</span>
                    {/if}
                    <span class="ml-auto text-[var(--text-secondary)]">{summaryLine}</span>
                  </div>
                  {#if dropped.length > 0}
                    <div class="relative rounded-[var(--ui-radius)] border border-[var(--warning)]/40 bg-[var(--warning)]/[0.06] px-3 py-2 text-[11px] text-[var(--text-secondary)] leading-relaxed">
                      <span class="font-semibold text-[var(--warning)]">{i18n.t.stage.droppedForBudget.replace('{list}', dropped.join(', '))}</span>
                    </div>
                  {/if}
                </div>
                <div class="flex flex-col gap-2">
                  <div class="flex items-center justify-between gap-2">
                    <span class={sectionTitle}>
                      {i18n.t.stage.tabSections} · {filteredSections.length}
                    </span>
                    {#if filteredSections.length > 0}
                      <div class="flex items-center gap-1.5">
                        <button type="button" onclick={expandAllSections} class="{ghostBtn} !px-2 !py-1 !text-[10px]">{i18n.t.stage.expandAll}</button>
                        <button type="button" onclick={collapseAllSections} class="{ghostBtn} !px-2 !py-1 !text-[10px]">{i18n.t.stage.collapseAll}</button>
                      </div>
                    {/if}
                  </div>
                  {#if filteredSections.length === 0}
                    <div class="{panelCls} py-12 text-center text-xs flex flex-col items-center gap-2 {muted}">
                      <Gauge class="w-8 h-8 opacity-40" /><span>{i18n.t.stage.noResults}</span>
                    </div>
                  {:else}
                    {#each filteredSections as sec}
                      {@const isOpen = !!expandedSections[sec.title]}
                      <div class="{panelCls} overflow-hidden">
                        <button
                          type="button"
                          onclick={() => toggleSection(sec.title)}
                          class="w-full flex items-center gap-3 px-3.5 py-2.5 cursor-pointer text-left hover:bg-white/[0.03] transition-colors"
                        >
                          <span class="min-w-0 flex-1">
                            <span class="block text-xs font-bold text-[var(--text-primary)] truncate">{sec.title}</span>
                            <span class="mt-1.5 block h-1 rounded-full bg-white/10 overflow-hidden">
                              <span class="block h-full rounded-full bg-[var(--accent)]/70" style="width: {Math.max(1.5, (Number(sec.tokens) || 0) / maxSectionTok * 100)}%; box-shadow: 0 0 6px var(--accent-glow);"></span>
                            </span>
                          </span>
                          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.04] {muted} shrink-0" title={i18n.t.common.approxHint}>≈{sec.tokens} tok</span>
                          <ChevronDown class="w-3.5 h-3.5 {muted} shrink-0 transition-transform {isOpen ? 'rotate-180' : ''}" />
                        </button>
                        {#if isOpen}
                          <div class="px-3.5 pb-3.5">
                            <div class="rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-[var(--bg-secondary)] px-3 py-2.5 max-h-56 overflow-y-auto sow-scroll">
                              <p class="text-[11px] text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed select-text">{sec.content}</p>
                            </div>
                          </div>
                        {:else}
                          <p class="px-3.5 pb-3 text-[11px] {muted} leading-snug line-clamp-2 italic">«{sec.content.trim().slice(0, 160)}…»</p>
                        {/if}
                      </div>
                    {/each}
                  {/if}
                </div>
              </div>
            {:else if activeTab === 'messages'}
              <div class="flex flex-col gap-2">
                {#if filteredMessages.length === 0}
                  <div class="{panelCls} py-12 text-center text-xs flex flex-col items-center gap-2 {muted}">
                    <MessageSquare class="w-8 h-8 opacity-40" /><span>{i18n.t.stage.noResults}</span>
                  </div>
                {:else}
                  {#each filteredMessages as msg}
                    {@const isGM = msg.author === 'Game Master'}
                    {@const msgTokens = countTokensHeuristic(msg.text)}
                    <div class="{panelCls} p-3 flex flex-col gap-1.5">
                      <div class="flex items-center justify-between gap-2 text-[10px] {muted} pb-2 border-b border-[var(--glass-border)]">
                        <div class="flex items-center gap-1.5 min-w-0">
                          <span class="font-bold truncate {isGM ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}">
                            {isGM ? i18n.t.stage.gameMaster : msg.author}
                          </span>
                          {#if msg.turn_mode}
                            <span class="px-1.5 py-0.5 rounded-full font-mono uppercase bg-white/[0.04] border border-[var(--glass-border)] text-[var(--text-secondary)] shrink-0">
                              {msg.turn_mode}
                            </span>
                          {/if}
                        </div>
                        <div class="flex items-center gap-2 font-mono shrink-0">
                          <span>{formatMsgTime(msg.timestamp)}</span>
                          <span class="px-1.5 py-0.5 rounded bg-white/[0.04]" title={i18n.t.common.approxHint}>{i18n.t.stage.tokensUnit.replace('{count}', String(msgTokens))}</span>
                        </div>
                      </div>
                      <p class="text-xs text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed select-text">{msg.text}</p>
                    </div>
                  {/each}
                {/if}
              </div>
            {/if}
          </div>
        </div>
      {/if}
    </div>
  </SowModal>
{/if}
