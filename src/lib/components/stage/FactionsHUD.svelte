<script lang="ts">
  import { stageStore } from '../../stores/stage.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { getFactionStanding } from '../../stage/engine/factions';
  import type { StageFaction, FactionStanding } from '../../stage/schema/contracts';
  import {
    Flag, AlertTriangle, Users, MapPin,
    Plus, History, Swords, Handshake, TrendingUp, TrendingDown, ChevronRight
  } from 'lucide-svelte';
  interface Props {
    embedded?: boolean;
    compact?: boolean;
    hideTitle?: boolean;
    onopen?: () => void;
  }
  let { embedded = false, compact = false, hideTitle = false, onopen }: Props = $props();
  const session = $derived(stageStore.session);
  const scene = $derived(stageStore.activeScene);
  const factions = $derived.by<StageFaction[]>(() => {
    return session?.factions || scene?.factions || [];
  });
  const factionLedger = $derived.by(() => {
    return (session?.factionLedger || []).slice().reverse();
  });
  let selectedFactionId = $state<string | null>(null);
  let showHistory = $state(false);
  let isAdding = $state(false);
  let newName = $state('');
  let newReputation = $state(0);
  let newDescription = $state('');
  let newLeader = $state('');
  let newHq = $state('');
  const selectedFaction = $derived.by(() => {
    if (!factions.length) return null;
    return factions.find((f) => f.id === selectedFactionId) || factions[0] || null;
  });
  function standingColor(standing?: FactionStanding | string): string {
    switch (standing) {
      case 'allied':
        return 'text-[var(--success)]';
      case 'friendly':
        return 'text-[var(--accent)]';
      case 'unfriendly':
        return 'text-[var(--warning)]';
      case 'hostile':
        return 'text-[var(--danger)]';
      case 'neutral':
      default:
        return 'text-[var(--text-secondary)]';
    }
  }
  function reputationColor(reputation: number): string {
    if (reputation >= 25) return 'bg-[var(--success)]';
    if (reputation >= -14) return 'bg-[var(--accent)]';
    if (reputation >= -49) return 'bg-[var(--warning)]';
    return 'bg-[var(--danger)]';
  }
  function relationColor(rel: string): string {
    switch (rel) {
      case 'war': return 'text-[var(--danger)]';
      case 'alliance': return 'text-[var(--success)]';
      case 'rivalry': return 'text-[var(--warning)]';
      default: return 'text-[var(--text-secondary)]';
    }
  }
  function standingLabel(standing?: FactionStanding | string): string {
    switch (standing) {
      case 'hostile': return i18n.t.stage.standingHostile;
      case 'unfriendly': return i18n.t.stage.standingUnfriendly;
      case 'neutral': return i18n.t.stage.standingNeutral;
      case 'friendly': return i18n.t.stage.standingFriendly;
      case 'allied': return i18n.t.stage.locRepAllied;
      default: return standing || i18n.t.stage.standingNeutral;
    }
  }
  function diplomacyRelLabel(rel: string): string {
    switch (rel) {
      case 'war': return i18n.t.stage.factionRelWar;
      case 'rivalry': return i18n.t.stage.factionRelRivalry;
      case 'neutral': return i18n.t.stage.factionRelNeutral;
      case 'alliance': return i18n.t.stage.factionRelAlliance;
      default: return rel;
    }
  }
  function handleCreateFaction() {
    const clean = newName.trim();
    if (!clean) return;
    stageStore.createFaction({
      name: clean,
      reputation: newReputation,
      description: newDescription.trim() || undefined,
      leader: newLeader.trim() || undefined,
      headquarters: newHq.trim() || undefined,
    });
    newName = '';
    newReputation = 0;
    newDescription = '';
    newLeader = '';
    newHq = '';
    isAdding = false;
  }
</script>
{#if compact}
  <div class="rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] p-3.5 flex flex-col gap-2.5 shadow-sm backdrop-blur-md">
    <div class="flex items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border)]">
      <span class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5 min-w-0">
        <Flag class="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
        <span class="truncate">{i18n.t.stage.factionsTitle}</span>
      </span>
      <button
        type="button"
        class="flex items-center gap-1 shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        onclick={() => onopen?.()}
        aria-label={i18n.t.stage.openDetails}
      >
        <span class="text-[11px] font-mono font-semibold">{factions.length}</span>
        <ChevronRight class="w-3.5 h-3.5" />
      </button>
    </div>
    {#if factions.length === 0}
      <p class="text-[11px] text-[var(--text-muted)] italic text-center py-2">{i18n.t.stage.noFactions}</p>
    {:else}
      <div class="flex flex-col">
        {#each factions.slice(0, 4) as fac (fac.id)}
          {@const standing = fac.standing || getFactionStanding(fac.reputation ?? 0)}
          {@const pct = Math.max(0, Math.min(100, (fac.reputation + 100) / 2))}
          <button
            type="button"
            class="w-full text-left px-2 py-1.5 rounded-[var(--ui-radius-sm,8px)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer group"
            onclick={() => onopen?.()}
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-semibold text-[var(--text-primary)] truncate group-hover:text-[var(--accent)] transition-colors">
                {fac.name}
              </span>
              <span class="flex items-center gap-1.5 shrink-0 text-[10px] font-mono font-semibold {standingColor(standing)}">
                <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                {fac.reputation >= 0 ? '+' : ''}{fac.reputation}
              </span>
            </div>
            <div class="mt-1.5 h-1 w-full rounded-full bg-[var(--surface-glass)] overflow-hidden">
              <div
                class="h-full rounded-full {reputationColor(fac.reputation)} transition-all duration-300"
                style="width: {pct}%;"
              ></div>
            </div>
          </button>
        {/each}
      </div>
      {#if factions.length > 4}
        <button
          type="button"
          class="text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text-secondary)] text-center transition-colors cursor-pointer"
          onclick={() => onopen?.()}
        >
          +{factions.length - 4}
        </button>
      {/if}
    {/if}
  </div>
{:else}
  <div class="factions-hud {embedded ? 'embedded' : ''} flex flex-col h-full gap-3 p-3">
    <div class="flex items-center gap-2 border-b border-[var(--glass-border)] pb-2 {hideTitle ? 'justify-end' : 'justify-between'}">
      {#if !hideTitle}
        <div class="flex items-center gap-2 min-w-0">
          <Flag class="w-4 h-4 text-[var(--accent)] shrink-0" />
          <span class="font-bold text-xs uppercase tracking-wider text-[var(--text-secondary)] truncate">
            {i18n.t.stage.factionsTitle}
          </span>
          <span class="text-[11px] font-mono text-[var(--text-muted)] shrink-0">{factions.length}</span>
        </div>
      {/if}
      <div class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          class="flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg transition-colors border cursor-pointer {showHistory
            ? 'bg-[var(--surface-glass-hover)] text-[var(--text-primary)] border-[var(--text-secondary)]/40'
            : 'text-[var(--text-muted)] border-[var(--glass-border)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)]'}"
          onclick={() => (showHistory = !showHistory)}
        >
          <History class="w-3.5 h-3.5" />
          <span>{i18n.t.stage.ledgerHistory}</span>
        </button>
        <button
          type="button"
          class="flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] font-bold transition-all cursor-pointer"
          onclick={() => (isAdding = !isAdding)}
        >
          <Plus class="w-3.5 h-3.5" />
          <span>{i18n.t.stage.addFaction}</span>
        </button>
      </div>
    </div>
    {#if isAdding}
      <div class="add-form p-3.5 rounded-xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] flex flex-col gap-2.5 animate-fadeIn">
        <span class="text-xs font-bold text-[var(--text-primary)]">{i18n.t.stage.addFaction}</span>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            placeholder={i18n.t.stage.factionNamePh}
            bind:value={newName}
            class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
          />
          <input
            type="number"
            min="-100"
            max="100"
            placeholder={i18n.t.stage.factionReputation}
            bind:value={newReputation}
            class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
          />
          <input
            type="text"
            placeholder={i18n.t.stage.factionLeaderPh}
            bind:value={newLeader}
            class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
          />
          <input
            type="text"
            placeholder={i18n.t.stage.factionHqPh}
            bind:value={newHq}
            class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
          />
        </div>
        <textarea
          placeholder={i18n.t.stage.factionDescPh}
          bind:value={newDescription}
          rows="2"
          class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none resize-none"
        ></textarea>
        <div class="flex justify-end gap-2">
          <button
            type="button"
            class="px-3 py-1 text-xs rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] cursor-pointer transition-colors"
            onclick={() => (isAdding = false)}
          >
            {i18n.t.stage.cancel}
          </button>
          <button
            type="button"
            class="px-3 py-1 text-xs rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)] font-bold hover:brightness-110 cursor-pointer"
            onclick={handleCreateFaction}
          >
            {i18n.t.stage.save}
          </button>
        </div>
      </div>
    {/if}
    {#if showHistory}
      <div class="flex-1 overflow-y-auto space-y-2 pr-1 sow-scroll">
        <div class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
          {i18n.t.stage.ledgerHistory}
        </div>
        {#if factionLedger.length === 0}
          <div class="text-center py-8 text-xs text-[var(--text-muted)]">
            {i18n.t.stage.factionEmptyLedger}
          </div>
        {:else}
          {#each factionLedger as entry (entry.id)}
            <div class="p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-start gap-2.5 text-xs">
              {#if entry.delta >= 0}
                <TrendingUp class="w-4 h-4 text-[var(--success)] mt-0.5 shrink-0" />
              {:else}
                <TrendingDown class="w-4 h-4 text-[var(--danger)] mt-0.5 shrink-0" />
              {/if}
              <div class="flex-1 min-w-0">
                <div class="flex items-center justify-between gap-1">
                  <span class="font-semibold text-[var(--text-primary)] truncate">{entry.factionName}</span>
                  <span class="font-mono font-semibold {entry.delta >= 0 ? 'text-[var(--success)]' : 'text-[var(--danger)]'} shrink-0">
                    {entry.delta >= 0 ? '+' : ''}{entry.delta} → {entry.newReputation}
                  </span>
                </div>
                <div class="text-[var(--text-secondary)] text-[11px] mt-0.5">
                  {entry.reason || i18n.t.stage.factionNarrativeReason}
                </div>
                <div class="text-[var(--text-muted)] text-[10px] font-mono mt-0.5">
                  {i18n.t.stage.turnWord} #{entry.turn}
                </div>
              </div>
            </div>
          {/each}
        {/if}
      </div>
    {:else if factions.length === 0}
      <div class="flex flex-col items-center justify-center py-12 text-center text-xs text-[var(--text-muted)] gap-2">
        <Flag class="w-8 h-8 text-[var(--text-muted)] opacity-40" />
        <span>{i18n.t.stage.noFactions}</span>
        <button
          type="button"
          class="mt-2 px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)] font-bold hover:brightness-110 cursor-pointer"
          onclick={() => (isAdding = true)}
        >
          {i18n.t.stage.addFaction}
        </button>
      </div>
    {:else}
      <div class="flex-1 grid grid-cols-1 md:grid-cols-12 gap-3 min-h-0 overflow-hidden">
        <div class="md:col-span-5 flex flex-col gap-2 overflow-y-auto pr-1 sow-scroll">
          {#each factions as fac (fac.id)}
            {@const standing = fac.standing || getFactionStanding(fac.reputation ?? 0)}
            {@const isSelected = selectedFaction?.id === fac.id}
            {@const pct = Math.max(0, Math.min(100, (fac.reputation + 100) / 2))}
            <button
              type="button"
              class="w-full text-left p-3 rounded-[var(--ui-radius-sm,8px)] border transition-colors flex flex-col gap-2 cursor-pointer {isSelected
                ? 'bg-[var(--surface-glass-hover)] border-[var(--text-secondary)]/40'
                : 'bg-[var(--surface-glass)] border-[var(--glass-border)] hover:bg-[var(--surface-glass-hover)]'}"
              onclick={() => (selectedFactionId = fac.id)}
            >
              <div class="flex items-center justify-between gap-1 w-full">
                <span class="font-semibold text-xs text-[var(--text-primary)] leading-snug break-words min-w-0">
                  {fac.name}
                </span>
                <span class="flex items-center gap-1.5 shrink-0 text-[10px] font-medium {standingColor(standing)}">
                  <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                  <span class="uppercase tracking-wide">{standingLabel(standing)}</span>
                </span>
              </div>
              <div class="w-full space-y-1">
                <div class="flex justify-between text-[10px] font-mono text-[var(--text-muted)]">
                  <span>-100</span>
                  <span class="font-semibold {fac.reputation >= 0 ? 'text-[var(--accent)]' : 'text-[var(--danger)]'}">
                    {fac.reputation >= 0 ? '+' : ''}{fac.reputation}
                  </span>
                  <span>+100</span>
                </div>
                <div class="w-full h-1.5 rounded-full bg-[var(--surface-glass)] border border-[var(--glass-border)] overflow-hidden relative">
                  <div class="absolute left-1/2 top-0 bottom-0 w-0.5 bg-[var(--text-muted)]/40 z-10"></div>
                  <div
                    class="h-full rounded-full {reputationColor(fac.reputation)} transition-all duration-300"
                    style="width: {pct}%;"
                  ></div>
                </div>
              </div>
              {#if fac.leader || fac.headquarters}
                <div class="flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-muted)] pt-0.5 border-t border-[var(--glass-border)]/60">
                  {#if fac.leader}
                    <span class="flex items-center gap-1 min-w-0">
                      <Users class="w-3 h-3 shrink-0" /> {fac.leader}
                    </span>
                  {/if}
                  {#if fac.headquarters}
                    <span class="flex items-center gap-1 min-w-0">
                      <MapPin class="w-3 h-3 shrink-0" /> {fac.headquarters}
                    </span>
                  {/if}
                </div>
              {/if}
            </button>
          {/each}
        </div>
        {#if selectedFaction}
          {@const standing = selectedFaction.standing || getFactionStanding(selectedFaction.reputation ?? 0)}
          <div class="md:col-span-7 p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] flex flex-col gap-3.5 overflow-y-auto sow-scroll">
            <div class="flex items-start justify-between gap-2 border-b border-[var(--glass-border)] pb-3">
              <div class="space-y-1 min-w-0">
                <h3 class="font-bold text-sm text-[var(--text-primary)] leading-snug break-words">{selectedFaction.name}</h3>
                {#if selectedFaction.leader}
                  <div class="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Users class="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                    <span>{i18n.t.stage.factionLeader}: <strong class="text-[var(--text-primary)] font-semibold">{selectedFaction.leader}</strong></span>
                  </div>
                {/if}
                {#if selectedFaction.headquarters}
                  <div class="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
                    <MapPin class="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                    <span>{i18n.t.stage.factionHq}: <strong class="text-[var(--text-primary)] font-semibold">{selectedFaction.headquarters}</strong></span>
                  </div>
                {/if}
              </div>
              <div class="flex flex-col items-end gap-1 shrink-0">
                <span class="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide {standingColor(standing)}">
                  <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                  {standingLabel(standing)}
                </span>
                <span class="font-mono text-xs font-semibold {selectedFaction.reputation >= 0 ? 'text-[var(--accent)]' : 'text-[var(--danger)]'}">
                  {i18n.t.stage.factionReputation}: {selectedFaction.reputation >= 0 ? '+' : ''}{selectedFaction.reputation}
                </span>
              </div>
            </div>
            {#if selectedFaction.description}
              <div class="text-xs text-[var(--text-secondary)] leading-relaxed bg-[var(--surface-glass)] p-3 rounded-xl border border-[var(--glass-border)]">
                {selectedFaction.description}
              </div>
            {/if}
            {#if selectedFaction.relations && Object.keys(selectedFaction.relations).length > 0}
              <div class="space-y-2">
                <span class="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider flex items-center gap-1.5">
                  <Swords class="w-3.5 h-3.5" />
                  {i18n.t.stage.factionDiplomacy}
                </span>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {#each Object.entries(selectedFaction.relations) as [otherId, rel]}
                    {@const other = factions.find((f) => f.id === otherId || f.name.toLowerCase() === otherId.toLowerCase())}
                    <div class="flex items-center justify-between p-2.5 rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs">
                      <span class="font-semibold text-[var(--text-primary)] leading-snug break-words min-w-0">{other?.name || otherId}</span>
                      <span class="flex items-center gap-1.5 text-[10px] font-semibold shrink-0 {relationColor(rel)}">
                        <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                        {diplomacyRelLabel(rel)}
                      </span>
                    </div>
                  {/each}
                </div>
              </div>
            {/if}
            {#if (selectedFaction.perks && selectedFaction.perks.length > 0) || (selectedFaction.penalties && selectedFaction.penalties.length > 0)}
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {#if selectedFaction.perks && selectedFaction.perks.length > 0}
                  <div class="p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-1.5">
                    <span class="text-[10px] font-bold uppercase tracking-wider text-[var(--success)] flex items-center gap-1.5">
                      <Handshake class="w-3.5 h-3.5" /> {i18n.t.stage.factionPerks}
                    </span>
                    {#each selectedFaction.perks as perk}
                      <div class="text-[11px] text-[var(--text-secondary)] flex items-start gap-1.5">
                        <span class="w-1 h-1 rounded-full bg-[var(--success)] mt-1.5 shrink-0"></span>
                        <span>{perk}</span>
                      </div>
                    {/each}
                  </div>
                {/if}
                {#if selectedFaction.penalties && selectedFaction.penalties.length > 0}
                  <div class="p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-1.5">
                    <span class="text-[10px] font-bold uppercase tracking-wider text-[var(--danger)] flex items-center gap-1.5">
                      <AlertTriangle class="w-3.5 h-3.5" /> {i18n.t.stage.factionPenalties}
                    </span>
                    {#each selectedFaction.penalties as pen}
                      <div class="text-[11px] text-[var(--text-secondary)] flex items-start gap-1.5">
                        <span class="w-1 h-1 rounded-full bg-[var(--danger)] mt-1.5 shrink-0"></span>
                        <span>{pen}</span>
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>
            {/if}
          </div>
        {/if}
      </div>
    {/if}
  </div>
{/if}
<style>
  .factions-hud.embedded {
    padding: 0;
  }
</style>
