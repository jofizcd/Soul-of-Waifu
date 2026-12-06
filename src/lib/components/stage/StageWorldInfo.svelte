<script lang="ts">
  import { stageStore } from '../../stores/stage.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { getNpcIcon } from '../../stage/ui/stage-icons';
  import { readWorldFacts } from '../../stage/schema/world-facts';
  import { genreLabel, timeLabel } from '../../stage/ui/format';
  import { trackerColor, trackerIcon } from '../../stage/ui/tracker-tokens';
  import { tooltip } from '../../utils/tooltip';
  import { sow_toast } from '../../stores/toast.svelte';
  import SowModal from '../common/SowModal.svelte';
  import {
    Users, BookOpen, ScrollText, FileText, Activity, Plus,
    Trash2, History, Heart, Coins, Shield,
    Compass, Clock, Award, Pin, Pencil, Save
  } from 'lucide-svelte';
  interface Props {
    initialTab?: WorldInfoTab;
    onclose?: () => void;
  }
  let { initialTab = 'overview', onclose }: Props = $props();
  const session = $derived(stageStore.session);
  const scene = $derived(stageStore.activeScene);
  const worldFactCount = $derived(readWorldFacts(session).length);
  type WorldInfoTab = 'overview' | 'facts' | 'summary' | 'ledger' | 'system';
  function normalizeTab(t: unknown): WorldInfoTab {
    if (t === 'facts' || t === 'summary' || t === 'ledger' || t === 'system') return t;
    if (t === 'diagnostics' || t === 'snapshots') return 'system';
    return 'overview';
  }
  let currentTab = $state<WorldInfoTab>('overview');
  $effect(() => {
    currentTab = normalizeTab(initialTab);
  });
  $effect(() => {
    void session?.sceneId;
    diagFilter = 'all';
    editingSummary = false;
    summaryDraft = '';
  });
  let newFactInput = $state('');
  let newBeliefHolder = $state('');
  let newBeliefSubject = $state('');
  let newBeliefClaim = $state('');
  let newBeliefStance = $state<'knows' | 'believes' | 'suspects' | 'false_belief'>('believes');
  let editingSummary = $state(false);
  let summaryDraft = $state('');
  function summaryText(): string {
    return (typeof session?.summary === 'object' ? session?.summary?.text : session?.summary) || '';
  }
  function beginSummaryEdit() {
    summaryDraft = summaryText();
    editingSummary = true;
  }
  function saveSummaryEdit() {
    stageStore.updateSummaryText(summaryDraft);
    editingSummary = false;
  }
  const beliefStances = ['knows', 'believes', 'suspects', 'false_belief'] as const;
  const beliefHolderOptions = $derived.by(() => {
    const names = new Set<string>();
    for (const a of Object.values(session?.actors || {})) {
      if (a?.displayName) names.add(a.displayName);
    }
    for (const n of session?.npcs || []) {
      if (n?.active && n.name) names.add(n.name);
    }
    for (const b of session?.beliefs || []) names.add(b.holder);
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  });
  function handleWorldTabKeys(e: KeyboardEvent) {
    const order = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'];
    if (!order.includes(e.key)) return;
    const index = WORLD_TABS.findIndex((t) => t.v === currentTab);
    if (index === -1) return;
    e.preventDefault();
    let next = index;
    if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = WORLD_TABS.length - 1;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (index + 1) % WORLD_TABS.length;
    else next = (index - 1 + WORLD_TABS.length) % WORLD_TABS.length;
    currentTab = WORLD_TABS[next].v;
    requestAnimationFrame(() => document.getElementById(`wi-tab-${WORLD_TABS[next].v}`)?.focus());
  }
  function beliefStanceLabel(stance: string): string {
    const t = i18n.t.stage;
    if (stance === 'knows') return t.stanceKnows;
    if (stance === 'suspects') return t.stanceSuspects;
    if (stance === 'false_belief') return t.stanceFalseBelief;
    return t.stanceBelieves;
  }
  let diagFilter = $state<'all' | 'info' | 'warn' | 'error'>('all');
  const filteredDiagnostics = $derived.by(() => {
    const list = session?.diagnostics || [];
    if (diagFilter === 'all') return list;
    return list.filter((d) => d.level === diagFilter);
  });
  function actorAvatar(characterId: string): string {
    return resolveAvatarUrl(stageStore.findCharacter(characterId)?.avatar);
  }
  function handleAddFact() {
    const clean = newFactInput.trim();
    if (!clean) return;
    stageStore.addFact(clean);
    newFactInput = '';
  }
  function handleAddBelief() {
    const holder = newBeliefHolder.trim();
    const subject = newBeliefSubject.trim() || 'general';
    const claim = newBeliefClaim.trim();
    if (!holder || !claim) return;
    stageStore.upsertBelief({
      holder,
      subject,
      factKey: subject,
      claim,
      source: 'told',
      stance: newBeliefStance,
      turn: session?.turnNumber || 0,
      confidence: newBeliefStance === 'suspects' ? 0.5 : 0.9,
      manual: true,
    });
    newBeliefClaim = '';
  }
  async function handleRollback(snapshotId: string, label: string) {
    if (stageStore.gmThinking) return;
    const ok = await dialogStore.confirm(
      i18n.t.stage.snapshots,
      `${i18n.t.stage.rollbackConfirm} "${label}"?`,
      i18n.t.stage.rollbackDone
    );
    if (!ok) return;
    if (stageStore.rollbackSnapshot(snapshotId)) {
      sow_toast(`${i18n.t.stage.rollbackDone}: ${label}`, 'Soul Stage', 'success', 2500);
    }
  }
  const currentLocationEntry = $derived.by(() => {
    if (!scene?.location_map || !session?.worldState.location) return null;
    const loc = session.worldState.location.trim().toLowerCase();
    return scene.location_map.find((l) => {
      if ((l.name ?? '').trim().toLowerCase() === loc) return true;
      const aliases = Array.isArray(l.keys) ? l.keys : Array.isArray((l as any).aliases) ? (l as any).aliases : [];
      return aliases.some((k: unknown) => typeof k === 'string' && k.trim().toLowerCase() === loc);
    }) || null;
  });
  const partyNames = $derived(scene ? stageStore.partyNames(scene) : []);
  const recentBeats = $derived([...(session?.beatChronicle || [])].reverse().slice(0, 12));
  const partyMemberIds = $derived(new Set((scene ? stageStore.partyOf(scene) : []).map((m) => m.characterId.toLowerCase())));
  const partyMemberNames = $derived(new Set(partyNames.map((n) => n.toLowerCase())));
  const activeNpcs = $derived(
    (session?.npcs || []).filter(
      (n) => n.active && !partyMemberNames.has(n.name.toLowerCase()) && !partyMemberIds.has(n.name.toLowerCase()) && !partyMemberIds.has(n.id.toLowerCase())
    )
  );
  const DIAG_LEVEL_LABELS: Record<string, string> = $derived({
    all: i18n.t.stage.diagFilterAll,
    info: i18n.t.stage.diagFilterInfo,
    warn: i18n.t.stage.diagFilterWarn,
    error: i18n.t.stage.diagFilterError,
  });
  const BEAT_STATUS_LABELS: Record<string, string> = $derived({
    active: i18n.t.stage.beatActive,
    reached: i18n.t.stage.beatDone,
    skipped: i18n.t.stage.beatSkipped,
  });
  function beatStatusLabel(status?: string | null): string {
    return BEAT_STATUS_LABELS[(status || 'active').toLowerCase()] || BEAT_STATUS_LABELS.active;
  }
  function beatStateClass(status?: string | null): string {
    switch ((status || 'active').toLowerCase()) {
      case 'reached':
        return 'text-[var(--success)]';
      case 'skipped':
        return 'text-[var(--text-muted)] line-through';
      case 'active':
        return 'text-[var(--accent)]';
      default:
        return 'text-[var(--text-secondary)]';
    }
  }

  const ledgerCount = $derived((session?.ledger || []).length);
  const diagCount = $derived((session?.diagnostics || []).length);
  const snapCount = $derived((session?.snapshots || []).length);
  const systemCount = $derived(diagCount + snapCount);
  const partyCount = $derived(Object.keys(session?.actors || {}).length);

  const panelCls = 'rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)]';
  const primaryBtn = 'inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] glass-button-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50';
  const sectionTitle = 'text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]';
  const fieldInput = 'w-full rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-[var(--bg-secondary)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';
  const listRow = 'group flex items-start justify-between gap-3 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] px-3 py-2.5';
  const muted = 'text-[var(--text-muted)]';
  const navBase = 'flex items-center gap-2.5 rounded-[var(--ui-radius-sm)] px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer text-left w-full';

  const WORLD_TABS = $derived([
    { v: 'overview' as WorldInfoTab, label: i18n.t.stage.wiWorld, icon: Compass, count: null as number | null },
    { v: 'facts' as WorldInfoTab, label: i18n.t.stage.initialFacts, icon: FileText, count: worldFactCount },
    { v: 'summary' as WorldInfoTab, label: i18n.t.stage.digestTitle, icon: BookOpen, count: null as number | null },
    { v: 'ledger' as WorldInfoTab, label: i18n.t.stage.chronicle, icon: ScrollText, count: ledgerCount },
    { v: 'system' as WorldInfoTab, label: i18n.t.stage.tabSystem, icon: Activity, count: systemCount },
  ]);
</script>
<SowModal title={i18n.t.stage.worldInfo} maxWidth="max-w-6xl" onclose={onclose}>
  {#if !session}
    <div class="{panelCls} p-8 text-center text-xs italic {muted}">{i18n.t.stage.wiEmpty}</div>
  {:else}
    <div class="flex flex-col gap-4 text-xs select-none">
      
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="text-sm font-bold text-[var(--text-primary)] truncate">{scene?.title || i18n.t.stage.wiWorld}</span>
          <span class="px-2 py-0.5 rounded-full bg-white/[0.04] border border-[var(--glass-border)] text-[10px] font-mono {muted} shrink-0">
            {i18n.t.stage.turnWord} #{session.turnNumber || 1}
          </span>
        </div>
      </div>

      
      <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-4 h-[560px] min-h-0">
        <div
          role="tablist"
          tabindex="-1"
          aria-label={i18n.t.stage.worldInfo}
          onkeydown={handleWorldTabKeys}
          class="{panelCls} p-2 flex md:flex-col flex-row gap-1 self-start w-full overflow-x-auto"
        >
          {#each WORLD_TABS as t}
            <button
              type="button"
              role="tab"
              id={`wi-tab-${t.v}`}
              aria-selected={currentTab === t.v}
              aria-controls="wi-tabpanel"
              tabindex={currentTab === t.v ? 0 : -1}
              onclick={() => (currentTab = t.v)}
              class="{navBase} {currentTab === t.v ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-secondary)]'}"
            >
              <t.icon class="w-4 h-4 shrink-0" />
              <span class="truncate">{t.label}</span>
              {#if t.count !== null}
                <span class="ml-auto font-mono text-[10px] text-[var(--text-muted)]">{t.count}</span>
              {/if}
            </button>
          {/each}
        </div>
        <div id="wi-tabpanel" role="tabpanel" aria-labelledby={`wi-tab-${currentTab}`} class="overflow-y-auto pr-1 sow-scroll min-h-0 h-full flex flex-col gap-3">
        {#if currentTab === 'overview'}
          
          <div class="{panelCls} relative overflow-hidden p-5 min-h-[190px] justify-center flex flex-col gap-3">
            <span class="pointer-events-none absolute -top-20 left-1/2 h-44 w-[380px] -translate-x-1/2 rounded-full bg-[var(--accent)]/[0.09] blur-3xl"></span>
            <div class="relative flex flex-col gap-1.5 text-center items-center">
              <span class="{sectionTitle}">{i18n.t.stage.location}</span>
              <span class="text-lg font-bold text-[var(--text-primary)] leading-tight">{session.worldState.location || '—'}</span>
              {#if currentLocationEntry?.description}
                <p class="text-xs italic text-[var(--text-secondary)] leading-relaxed select-text max-w-md">
                  {currentLocationEntry.description}
                </p>
              {/if}
              <div class="flex items-center gap-1.5 flex-wrap justify-center">
                <span class="px-2 py-0.5 rounded-full bg-white/[0.04] border border-[var(--glass-border)] text-[10px] font-mono {muted}">
                  <Clock class="w-3 h-3 inline-block -mt-px mr-1 opacity-70" />{timeLabel(session.worldState.timeOfDay)} · {i18n.t.stage.turnWord} #{session.turnNumber || 1}
                </span>
                <span class="px-2 py-0.5 rounded-full bg-white/[0.04] border border-[var(--glass-border)] text-[10px] font-mono {muted}">
                  {genreLabel(scene?.genre || scene?.gm_tone)} · {scene?.ruleset || 'd20'}
                </span>
              </div>
            </div>
          </div>
          {#if scene?.description || scene?.world_context}
            <div class="{panelCls} p-4 flex flex-col gap-2.5">
              <div class="{sectionTitle} flex items-center gap-2"><BookOpen class="w-3.5 h-3.5" /><span>{i18n.t.stage.edOverview || 'Setting Context & Lore'}</span></div>
              {#if scene.description}
                <p class="text-xs text-[var(--text-primary)] font-medium leading-relaxed select-text">{scene.description}</p>
              {/if}
              {#if scene.world_context}
                <p class="text-xs text-[var(--text-secondary)] leading-relaxed italic border-l-2 border-[var(--accent)]/40 pl-3 select-text">{scene.world_context}</p>
              {/if}
            </div>
          {/if}
          <div class="{panelCls} p-4 flex flex-col gap-2.5">
            <div class="{sectionTitle} flex items-center gap-2"><Shield class="w-3.5 h-3.5" /><span>{i18n.t.stage.trackersTitle}</span></div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {#if session.resources.hp !== undefined}
                <div class="rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] px-3 py-2.5 flex flex-col gap-1">
                  <span class="text-[10px] font-semibold uppercase tracking-wider {muted} flex items-center gap-1">
                    <Heart class="w-3 h-3 text-[var(--success)]" />
                    {i18n.t.stage.hpLabel}
                  </span>
                  <span class="text-sm font-mono font-bold text-[var(--success)]">
                    {session.resources.hp} / {session.resources.maxHp ?? '?'}
                  </span>
                </div>
              {/if}
              {#if session.resources.gold !== undefined}
                <div class="rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] px-3 py-2.5 flex flex-col gap-1">
                  <span class="text-[10px] font-semibold uppercase tracking-wider {muted} flex items-center gap-1">
                    <Coins class="w-3 h-3 text-[var(--warning)]" />
                    {i18n.t.stage.goldLabel}
                  </span>
                  <span class="text-sm font-mono font-bold text-[var(--warning)]">
                    ◈ {session.resources.gold}
                  </span>
                </div>
              {/if}
              {#if session.customResources}
                {#each session.customResources.filter((t) => !t.hidden) as tracker}
                  <div class="rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] px-3 py-2.5 flex flex-col gap-1">
                    <span class="text-[10px] font-semibold uppercase tracking-wider {muted} truncate">
                      <span>{trackerIcon(tracker.icon)}</span> {tracker.name}
                    </span>
                    <span class="text-sm font-mono font-bold text-[var(--text-primary)]" style={trackerColor(tracker.color) ? `color: ${trackerColor(tracker.color)}` : ''}>
                      {tracker.value}{tracker.max ? ` / ${tracker.max}` : ''}
                    </span>
                  </div>
                {/each}
              {/if}
            </div>
          </div>
          <div class="{panelCls} p-4 flex flex-col gap-2.5">
            <div class="{sectionTitle} flex items-center gap-2">
              <Users class="w-3.5 h-3.5" />
              <span>{i18n.t.stage.wiParty} ({partyCount})</span>
            </div>
            {#if partyCount === 0}
              <p class="text-xs {muted} italic text-center py-2">{i18n.t.stage.soloModeHint}</p>
            {:else}
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {#each Object.values(session.actors || {}) as actor}
                  {@const avatar = actorAvatar(actor.characterId)}
                  {@const pct = actor.maxHp > 0 ? Math.max(0, Math.min(100, Math.round((actor.hp / actor.maxHp) * 100))) : 100}
                  <div class="{listRow} !items-center">
                    <div class="w-10 h-10 rounded-full overflow-hidden shrink-0 relative bg-[var(--bg-secondary)] border border-[var(--glass-border)] flex items-center justify-center">
                      {#if avatar}
                        <img src={avatar} alt={actor.displayName} class="w-full h-full object-cover" />
                      {:else}
                        <span class="text-xs font-bold text-[var(--text-primary)]">{(actor.displayName || '?').slice(0, 1)}</span>
                      {/if}
                    </div>
                    <div class="min-w-0 flex-1 flex flex-col gap-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-bold text-[var(--text-primary)] truncate">{actor.displayName}</span>
                        <span class="text-[10px] font-mono {muted} shrink-0">{actor.hp}/{actor.maxHp}</span>
                      </div>
                      <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div class="h-full rounded-full transition-all duration-300 {pct > 50 ? 'bg-[var(--success)]' : pct > 25 ? 'bg-[var(--warning)]' : 'bg-[var(--danger)]'}" style="width: {pct}%"></div>
                      </div>
                    </div>
                  </div>
                {/each}
              </div>
            {/if}
            {#if activeNpcs.length > 0}
              <div class="flex flex-col gap-2 pt-2 border-t border-[var(--glass-border)]">
                <span class={sectionTitle}>
                  {i18n.t.stage.npcEncountered} ({activeNpcs.length})
                </span>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {#each activeNpcs as npc}
                    <div class="{listRow} !items-center">
                      <div class="w-8 h-8 rounded-full overflow-hidden shrink-0 bg-[var(--surface-glass)] border border-[var(--glass-border)] p-0.5">
                        <img src={getNpcIcon(npc.archetype, npc.name)} alt="" class="w-full h-full object-cover rounded-full" />
                      </div>
                      <div class="min-w-0 flex-1">
                        <span class="text-xs font-bold text-[var(--text-primary)] block truncate">{npc.name}</span>
                        <span class="text-[10px] {muted} block truncate">{npc.archetype || i18n.t.stage.npcUnknownArchetype}</span>
                      </div>
                    </div>
                  {/each}
                </div>
              </div>
            {/if}
          </div>
        {/if}
        {#if currentTab === 'facts'}
          <div class="flex flex-col gap-2">
            <div class="flex gap-2">
              <input
                type="text"
                bind:value={newFactInput}
                onkeydown={(e) => { if (e.key === 'Enter') handleAddFact(); }}
                placeholder={i18n.t.stage.factPh}
                class="flex-1 {fieldInput}"
              />
              <button
                type="button"
                class={primaryBtn}
                onclick={handleAddFact}
              >
                <Plus class="w-3.5 h-3.5" />
                {i18n.t.stage.addFact}
              </button>
            </div>
            {#if (session.worldFacts || []).length === 0}
              <div class="{panelCls} py-12 text-center text-xs flex flex-col items-center gap-2 {muted}">
                <FileText class="w-8 h-8 opacity-40" /><span>{i18n.t.stage.wiEmpty}</span>
              </div>
            {:else}
              <div class="flex flex-col gap-2">
                {#each readWorldFacts(session) as fact, idx}
                  <div class={listRow}>
                    <span class="text-[var(--text-primary)] flex-1 min-w-0 pr-3 leading-relaxed text-xs select-text">
                      {#if fact.gmOnly}
                        <span class="mr-1 px-1 py-0.5 rounded bg-[var(--warning)]/15 text-[10px] font-bold text-[var(--warning)]">GM</span>
                      {/if}
                      <span class="font-bold text-[var(--accent)]">{fact.key}:</span>
                      {fact.value}
                    </span>
                    <button
                      type="button"
                      class="text-[var(--text-muted)] hover:text-[var(--danger)] p-1.5 rounded-[var(--ui-radius-sm)] transition-colors cursor-pointer shrink-0 opacity-0 group-hover:opacity-100"
                      aria-label={i18n.t.stage.removeFact.replace('{name}', fact.key)}
                      title={i18n.t.stage.removeFact.replace('{name}', fact.key)}
                      onclick={() => stageStore.removeFact(idx)}
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                {/each}
              </div>
            {/if}
            <div class="mt-3 pt-3 border-t border-[var(--glass-border)] flex flex-col gap-2">
              <div class="text-xs font-bold text-[var(--text-primary)]">{i18n.t.stage.beliefsTitle}</div>
              <div class="grid grid-cols-1 sm:grid-cols-[120px_110px_1fr_110px_auto] gap-1.5">
                <input
                  type="text"
                  list="stage-belief-holders"
                  bind:value={newBeliefHolder}
                  placeholder={i18n.t.stage.beliefHolderPh}
                  class={fieldInput}
                  aria-label={i18n.t.stage.beliefHolderPh}
                />
                <datalist id="stage-belief-holders">
                  {#each beliefHolderOptions as holder}
                    <option value={holder}></option>
                  {/each}
                </datalist>
                <input
                  type="text"
                  bind:value={newBeliefSubject}
                  placeholder={i18n.t.stage.beliefSubjectPh}
                  class={fieldInput}
                  aria-label={i18n.t.stage.beliefSubjectPh}
                />
                <input
                  type="text"
                  bind:value={newBeliefClaim}
                  onkeydown={(e) => { if (e.key === 'Enter') handleAddBelief(); }}
                  placeholder={i18n.t.stage.beliefClaimPh}
                  class={fieldInput}
                  aria-label={i18n.t.stage.beliefClaimPh}
                />
                <select bind:value={newBeliefStance} class={fieldInput} aria-label={i18n.t.stage.beliefsTitle}>
                  {#each beliefStances as stance}
                    <option value={stance}>{beliefStanceLabel(stance)}</option>
                  {/each}
                </select>
                <button type="button" class={primaryBtn} onclick={handleAddBelief}>
                  <Plus class="w-3.5 h-3.5" />
                  {i18n.t.stage.addBelief}
                </button>
              </div>
              {#if !(session.beliefs && session.beliefs.length > 0)}
                <div class="py-4 text-center text-xs {muted}">{i18n.t.stage.beliefsEmpty}</div>
              {:else}
                <div class="flex flex-col gap-1.5">
                  {#each session.beliefs as belief (belief.id)}
                    <div class="{listRow} group">
                      <div class="flex-1 min-w-0 pr-3 text-xs leading-relaxed select-text">
                        <span class="font-bold text-[var(--accent)]">{belief.holder}</span>
                        <span class="mx-1 px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono">{beliefStanceLabel(belief.stance)}</span>
                        <span class="text-[10px] font-mono text-[var(--text-muted)] mr-1">[{belief.factKey || belief.subject}]</span>
                        <span class="text-[var(--text-primary)]">{belief.claim}</span>
                      </div>
                      <button
                        type="button"
                        class="p-1.5 rounded-[var(--ui-radius-sm)] transition-colors cursor-pointer shrink-0 {belief.pinned ? 'text-[var(--accent)]' : 'text-[var(--text-muted)] hover:text-[var(--accent)]'}"
                        title={belief.pinned ? i18n.t.stage.unpinBelief : i18n.t.stage.pinBelief}
                        aria-label={belief.pinned ? i18n.t.stage.unpinBelief : i18n.t.stage.pinBelief}
                        aria-pressed={!!belief.pinned}
                        onclick={() => stageStore.toggleBeliefPin(belief.id)}
                      >
                        <Pin class="w-3.5 h-3.5" fill={belief.pinned ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        class="text-[var(--text-muted)] hover:text-[var(--danger)] p-1.5 rounded-[var(--ui-radius-sm)] transition-colors cursor-pointer shrink-0 opacity-0 group-hover:opacity-100"
                        title={i18n.t.stage.delete}
                        aria-label={i18n.t.stage.delete}
                        onclick={() => stageStore.removeBelief(belief.id, belief.holder)}
                      >
                        <Trash2 class="w-3.5 h-3.5" />
                      </button>
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
          </div>
        {/if}
        {#if currentTab === 'summary'}
          <div class="flex flex-col gap-3">
            <div class="{panelCls} p-4 flex flex-col gap-2">
              <div class="{sectionTitle} flex items-center gap-2">
                <BookOpen class="w-3.5 h-3.5" />
                <span>{i18n.t.stage.digestTitle}</span>
                <button
                  type="button"
                  class="ml-auto p-1.5 rounded-[var(--ui-radius-sm)] text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                  title={i18n.t.stage.summaryEdit}
                  aria-label={i18n.t.stage.summaryEdit}
                  onclick={beginSummaryEdit}
                >
                  <Pencil class="w-3.5 h-3.5" />
                </button>
              </div>
              {#if editingSummary}
                <textarea
                  bind:value={summaryDraft}
                  rows="6"
                  class="w-full px-2.5 py-2 rounded-[var(--ui-radius-sm)] bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none resize-y"
                  aria-label={i18n.t.stage.summaryEdit}
                ></textarea>
                <div class="flex items-center gap-2">
                  <button type="button" class={primaryBtn} onclick={saveSummaryEdit}>
                    <Save class="w-3.5 h-3.5" /> {i18n.t.stage.edSaveScene}
                  </button>
                  <button
                    type="button"
                    class="px-3 py-1.5 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    onclick={() => (editingSummary = false)}
                  >
                    {i18n.t.stage.cancel}
                  </button>
                </div>
              {:else}
                <p class="text-xs text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap select-text">
                  {summaryText() || i18n.t.stage.noSummaryYet}
                </p>
              {/if}
            </div>

            {#if (session.beatChronicle || []).length > 0}
              <div class="{panelCls} p-4 flex flex-col gap-2.5">
                <div class="{sectionTitle} flex items-center gap-2">
                  <Award class="w-3.5 h-3.5" />
                  <span>{i18n.t.stage.storyBeats}</span>
                </div>
                <div class="flex flex-col gap-0">
                  {#each recentBeats as beat, i}
                    <div class="flex gap-3">
                      <div class="flex flex-col items-center">
                        <span class="w-2 h-2 rounded-full bg-[var(--accent)] mt-1.5 shrink-0"></span>
                        {#if i < recentBeats.length - 1}
                          <span class="w-px flex-1 bg-[var(--glass-border)]"></span>
                        {/if}
                      </div>
                      <div class="flex flex-col gap-0.5 pb-3 min-w-0">
                        <span class="text-[10px] font-semibold {beatStateClass(beat.status)}">
                          {beatStatusLabel(beat.status)}
                        </span>
                        <span class="font-bold text-[var(--text-primary)] text-[11px] leading-relaxed select-text">{beat.text}</span>
                      </div>
                    </div>
                  {/each}
                </div>
              </div>
            {/if}
          </div>
        {/if}
        {#if currentTab === 'ledger'}
          {#if ledgerCount === 0}
            <div class="{panelCls} py-12 text-center text-xs flex flex-col items-center gap-2 {muted}">
              <ScrollText class="w-8 h-8 opacity-40" /><span>{i18n.t.stage.chronicleEmpty}</span>
            </div>
          {:else}
            <div class="flex flex-col gap-2">
              {#each [...(session.ledger || [])].reverse() as entry, i}
                <div class="{listRow}">
                  <span class="text-[11px] font-mono {muted} shrink-0 w-6 text-right">
                    {ledgerCount - i}
                  </span>
                  <span class="text-xs text-[var(--text-primary)] leading-relaxed flex-1 min-w-0 select-text">{entry.text}</span>
                </div>
              {/each}
            </div>
          {/if}
        {/if}
        {#if currentTab === 'system'}
          <div class="flex flex-col gap-3">
            
            <div class="{panelCls} p-4 flex flex-col gap-2.5">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="{sectionTitle} flex items-center gap-2">
                  <Activity class="w-3.5 h-3.5" />
                  <span>{i18n.t.stage.tabDiagnostics} · {filteredDiagnostics.length}</span>
                </div>
                <div class="flex items-center gap-1 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] p-0.5 shrink-0">
                  {#each ['all', 'info', 'warn', 'error'] as const as lvl}
                    <button
                      type="button"
                      onclick={() => (diagFilter = lvl)}
                      aria-pressed={diagFilter === lvl}
                      class="px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer {diagFilter === lvl ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
                    >{DIAG_LEVEL_LABELS[lvl] || lvl}</button>
                  {/each}
                </div>
              </div>
              {#if filteredDiagnostics.length === 0}
                <div class="py-6 text-center text-xs {muted}">{i18n.t.stage.noDiagLogs}</div>
              {:else}
                <div class="flex flex-col gap-1.5 font-mono text-xs max-h-80 overflow-y-auto sow-scroll pr-1">
                  {#each [...filteredDiagnostics].reverse() as d}
                    <div class="px-3 py-2 rounded-[var(--ui-radius-sm)] border flex items-start gap-2 text-[11px] {d.level === 'error' ? 'bg-[var(--danger)]/10 border-[var(--danger)]/30 text-[var(--danger)]' : d.level === 'warn' ? 'bg-[var(--warning)]/10 border-[var(--warning)]/30 text-[var(--warning)]' : 'bg-white/[0.02] border-[var(--glass-border)] text-[var(--text-primary)]'}">
                      <span class="text-[10px] {muted} shrink-0">#{d.turn}</span>
                      <span class="font-bold shrink-0 uppercase">{DIAG_LEVEL_LABELS[d.level] || d.level}</span>
                      <span class="flex-1 font-sans select-text">{d.message}</span>
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
            
            <div class="{panelCls} p-4 flex flex-col gap-2.5">
              <div class="{sectionTitle} flex items-center gap-2">
                <History class="w-3.5 h-3.5" />
                <span>{i18n.t.stage.snapshots} · {snapCount}</span>
              </div>
              {#if snapCount === 0}
                <div class="py-6 text-center text-xs {muted}">{i18n.t.stage.snapEmpty}</div>
              {:else}
                <div class="flex flex-col gap-2">
                  {#each session.snapshots as snap}
                    <div class="{listRow} !items-center">
                      <div class="min-w-0 flex-1">
                        <span class="text-xs font-bold text-[var(--text-primary)] block truncate">{snap.label}</span>
                        <span class="text-[10px] {muted} font-mono block mt-0.5">
                          {snap.createdAt.slice(0, 19).replace('T', ' ')}
                        </span>
                      </div>
                      <button
                        type="button"
                        class="{primaryBtn} shrink-0"
                        onclick={() => handleRollback(snap.id, snap.label)}
                      >
                        <History class="w-3.5 h-3.5" />
                        {i18n.t.stage.rollback}
                      </button>
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
          </div>
        {/if}
      </div>
    </div>
    </div>
  {/if}
</SowModal>