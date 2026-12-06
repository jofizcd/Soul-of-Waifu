<script lang="ts">
  import { stageStore } from '../../stores/stage.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import {
    Map as MapIcon, Compass, Navigation, MapPin,
    Footprints, Lock, ChevronRight
  } from 'lucide-svelte';
  import { normalizeZoneGraph, currentZoneNode, getVisibleExits, canTravelTo } from '../../stage/engine/world-zones';
  import type { WorldZoneNode } from '../../stage/schema/contracts';
  interface Props {
    compact?: boolean;
    onopen?: () => void;
  }
  let { compact = false, onopen }: Props = $props();
  const session = $derived(stageStore.session);
  const scene = $derived(stageStore.activeScene);
  let selectedZoneId = $state<string | null>(null);
  let travelBusy = $state(false);
  const zoneGraph = $derived.by(() => {
    if (!session) return null;
    return normalizeZoneGraph(session, scene || undefined);
  });
  const activeZone = $derived.by(() => {
    if (!session) return null;
    return currentZoneNode(session, scene || undefined);
  });
  const allZoneNodes = $derived.by<WorldZoneNode[]>(() => {
    if (!zoneGraph) return [];
    return Object.values(zoneGraph.nodes) as WorldZoneNode[];
  });
  const selectedZone = $derived.by(() => {
    if (!zoneGraph || !zoneGraph.nodes) return null;
    const id = selectedZoneId || zoneGraph.currentZoneId;
    return zoneGraph.nodes[id] || zoneGraph.nodes[zoneGraph.currentZoneId] || Object.values(zoneGraph.nodes)[0] || null;
  });
  const selectedZoneCanTravel = $derived.by(() => {
    if (!session || !selectedZone || selectedZone.id === zoneGraph?.currentZoneId) return null;
    return canTravelTo(session, selectedZone.id, scene || undefined);
  });
  const visibleExits = $derived.by(() => {
    if (!session) return [];
    return getVisibleExits(session, scene || undefined);
  });
  const discoveredZones = $derived.by(() => allZoneNodes.filter((n) => n.discovered));
  const explorationPct = $derived.by(() => {
    if (allZoneNodes.length === 0) return 100;
    return Math.round((discoveredZones.length / allZoneNodes.length) * 100);
  });
  function zoneTypeIcon(type?: string): string {
    switch (type) {
      case 'safe': return '🏕️';
      case 'dungeon': return '🗝️';
      case 'settlement': return '🏰';
      case 'wilderness': return '🌲';
      case 'danger': return '⚔️';
      default: return '🗺️';
    }
  }
  function zoneTypeLabel(type?: string): string {
    switch (type) {
      case 'safe': return i18n.t.stage.zoneTypeSafe;
      case 'dungeon': return i18n.t.stage.zoneTypeDungeon;
      case 'settlement': return i18n.t.stage.zoneTypeSettlement;
      case 'wilderness': return i18n.t.stage.zoneTypeWilderness;
      case 'danger': return i18n.t.stage.zoneTypeDanger;
      default: return type || i18n.t.stage.zoneTypeSettlement;
    }
  }
  function threatLevelLabel(threat?: string): string {
    switch (threat) {
      case 'peaceful': return i18n.t.stage.threatPeaceful;
      case 'moderate': return i18n.t.stage.threatModerate;
      case 'dangerous': return i18n.t.stage.threatDangerous;
      case 'deadly': return i18n.t.stage.threatDeadly;
      default: return threat || '';
    }
  }
  function threatTextClass(threat?: string): string {
    switch (threat) {
      case 'peaceful': return 'text-[var(--success)]';
      case 'moderate': return 'text-[var(--warning)]';
      case 'dangerous': return 'text-[var(--danger)]';
      case 'deadly': return 'text-[var(--danger)]';
      default: return 'text-[var(--text-secondary)]';
    }
  }
  function pathTypeLabel(type?: string): string {
    switch (type) {
      case 'road': return i18n.t.stage.pathTypeRoad;
      case 'trail': return i18n.t.stage.pathTypeTrail;
      case 'secret': return i18n.t.stage.pathTypeSecret;
      case 'portal': return i18n.t.stage.pathTypePortal;
      case 'climb': return i18n.t.stage.pathTypeClimb;
      case 'river': return i18n.t.stage.pathTypeRiver;
      case 'tunnel': return i18n.t.stage.pathTypeTunnel;
      default: return type || i18n.t.stage.pathTypeRoad;
    }
  }
  async function handleTravel(targetZoneId: string) {
    if (travelBusy || stageStore.gmThinking) return;
    travelBusy = true;
    try {
      const success = await stageStore.travelToZone(targetZoneId);
      if (success) selectedZoneId = null;
    } catch (e) {
      sow_toast(String((e as Error)?.message || e), 'Soul Stage', 'error', 3000);
    } finally {
      travelBusy = false;
    }
  }
</script>
{#if compact}
  <div class="rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] p-3.5 flex flex-col gap-2.5 shadow-sm backdrop-blur-md">
    <div class="flex items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border)]">
      <span class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5 min-w-0">
        <MapIcon class="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
        <span class="truncate">{i18n.t.stage.mapTitle}</span>
      </span>
      <button
        type="button"
        class="flex items-center gap-1 shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        onclick={() => onopen?.()}
        aria-label={i18n.t.stage.openDetails}
      >
        <span class="text-[11px] font-mono font-semibold">{discoveredZones.length}/{allZoneNodes.length}</span>
        <ChevronRight class="w-3.5 h-3.5" />
      </button>
    </div>
    {#if !session || allZoneNodes.length === 0}
      <p class="text-[11px] text-[var(--text-muted)] italic text-center py-2">{i18n.t.stage.wiEmpty}</p>
    {:else}
      <div class="flex items-center gap-2">
        <div class="h-1 flex-1 rounded-full bg-[var(--surface-glass)] overflow-hidden">
          <div class="h-full rounded-full bg-[var(--accent)] transition-all duration-500" style="width: {explorationPct}%"></div>
        </div>
        <span class="text-[10px] font-mono font-semibold text-[var(--text-muted)] shrink-0">{explorationPct}%</span>
      </div>
      {#if activeZone}
        <div class="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
          <MapPin class="w-3 h-3 text-[var(--accent)] shrink-0" />
          <span class="truncate">{activeZone.name}</span>
        </div>
      {/if}
      <div class="flex flex-col">
        {#each allZoneNodes.slice(0, 4) as node (node.id)}
          {@const isActive = node.id === activeZone?.id}
          <button
            type="button"
            class="w-full text-left px-2 py-1.5 rounded-[var(--ui-radius-sm,8px)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer group {node.discovered ? '' : 'opacity-50'}"
            onclick={() => onopen?.()}
          >
            <div class="flex items-center justify-between gap-2">
              <span class="flex items-center gap-1.5 min-w-0">
                <span class="text-sm shrink-0">{isActive ? '📍' : node.discovered ? zoneTypeIcon(node.type) : '🌫️'}</span>
                <span class="text-xs font-semibold text-[var(--text-primary)] truncate group-hover:text-[var(--accent)] transition-colors">
                  {node.discovered ? node.name : i18n.t.stage.fogOfWar}
                </span>
              </span>
              {#if node.discovered && node.threatLevel}
                <span class="flex items-center gap-1.5 shrink-0 text-[10px] font-medium {threatTextClass(node.threatLevel)}">
                  <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                  {threatLevelLabel(node.threatLevel)}
                </span>
              {/if}
            </div>
          </button>
        {/each}
      </div>
      {#if allZoneNodes.length > 4}
        <button
          type="button"
          class="text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text-secondary)] text-center transition-colors cursor-pointer"
          onclick={() => onopen?.()}
        >
          +{allZoneNodes.length - 4}
        </button>
      {/if}
    {/if}
  </div>
{:else}
  <div class="space-y-4 text-xs">
    {#if !session || allZoneNodes.length === 0}
      <p class="text-xs text-[var(--text-muted)] italic p-6 text-center">{i18n.t.stage.wiEmpty}</p>
    {:else}
      <div class="p-3.5 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-2 min-w-0">
          <Compass class="w-4 h-4 text-[var(--accent)] shrink-0" />
          <span class="text-xs font-bold text-[var(--text-primary)]">{i18n.t.stage.regionsNetwork}</span>
          <span class="text-[11px] font-mono text-[var(--text-muted)]">
            {discoveredZones.length} / {allZoneNodes.length} {i18n.t.stage.discoveredZones}
          </span>
        </div>
        <div class="flex items-center gap-2 min-w-[160px] flex-1 max-w-xs">
          <div class="h-1.5 flex-1 rounded-full bg-[var(--surface-glass-hover)] overflow-hidden">
            <div class="h-full rounded-full bg-[var(--accent)] transition-all duration-500" style="width: {explorationPct}%"></div>
          </div>
          <span class="text-[10px] font-mono font-semibold text-[var(--accent)]">{explorationPct}%</span>
        </div>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div class="lg:col-span-7 space-y-2 max-h-[52vh] overflow-y-auto pr-1 sow-scroll">
          {#each allZoneNodes as node (node.id)}
            {@const isActive = node.id === activeZone?.id}
            {@const isSelected = node.id === selectedZone?.id}
            {@const canGo = canTravelTo(session, node.id, scene || undefined)}
            <button
              type="button"
              class="w-full text-left p-3 rounded-[var(--ui-radius-sm,8px)] border transition-colors flex flex-col gap-2 cursor-pointer {isActive
                ? 'bg-[var(--surface-glass-hover)] border-[var(--accent)]/50'
                : isSelected
                  ? 'bg-[var(--surface-glass-hover)] border-[var(--text-secondary)]/40'
                  : node.discovered
                    ? 'bg-[var(--surface-glass)] border-[var(--glass-border)] hover:bg-[var(--surface-glass-hover)]'
                    : 'bg-transparent border-dashed border-[var(--glass-border)] opacity-60 cursor-default'}"
              onclick={() => { if (node.discovered) selectedZoneId = node.id; }}
            >
              <div class="flex items-center justify-between gap-2 w-full">
                <span class="flex items-center gap-2 min-w-0">
                  <span class="text-base shrink-0">{isActive ? '📍' : node.discovered ? zoneTypeIcon(node.type) : '🌫️'}</span>
                  <span class="text-xs font-bold text-[var(--text-primary)] leading-snug break-words min-w-0">
                    {node.discovered ? node.name : i18n.t.stage.fogOfWar}
                  </span>
                </span>
                {#if node.discovered && node.threatLevel}
                  <span class="flex items-center gap-1.5 shrink-0 text-[10px] font-medium {threatTextClass(node.threatLevel)}">
                    <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                    {threatLevelLabel(node.threatLevel)}
                  </span>
                {/if}
              </div>
              {#if node.discovered && node.description}
                <p class="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                  {node.description}
                </p>
              {/if}
              <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--glass-border)] text-[10px] w-full">
                {#if isActive}
                  <span class="text-[var(--accent)] font-semibold flex items-center gap-1">
                    <MapPin class="w-3 h-3" /> {i18n.t.stage.currentLocation}
                  </span>
                {:else if node.discovered}
                  <span class="text-[var(--text-muted)]">{zoneTypeLabel(node.type)}</span>
                  {#if canGo.ok}
                    <span class="text-[var(--success)] font-semibold flex items-center gap-1 shrink-0">
                      <Footprints class="w-3 h-3" /> {canGo.travelTurns} {i18n.t.stage.turnWord.slice(0, 1)}.
                    </span>
                  {:else if canGo.reason}
                    <span class="text-[var(--danger)] flex items-center gap-1 min-w-0">
                      <Lock class="w-3 h-3 shrink-0" /> <span class="truncate">{canGo.reason}</span>
                    </span>
                  {/if}
                {:else}
                  <span class="italic text-[var(--text-muted)]">{i18n.t.stage.unexplored}</span>
                {/if}
              </div>
            </button>
          {/each}
        </div>
        <div class="lg:col-span-5 space-y-3">
          {#if selectedZone && selectedZone.discovered}
            <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-3">
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="w-10 h-10 rounded-xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] flex items-center justify-center text-lg shrink-0">
                    {selectedZone.id === activeZone?.id ? '📍' : zoneTypeIcon(selectedZone.type)}
                  </div>
                  <div class="min-w-0">
                    <h3 class="text-sm font-bold text-[var(--text-primary)] leading-snug break-words">{selectedZone.name}</h3>
                    <span class="text-[10px] text-[var(--text-muted)]">{zoneTypeLabel(selectedZone.type)}</span>
                  </div>
                </div>
                {#if selectedZone.threatLevel}
                  <span class="flex items-center gap-1.5 shrink-0 text-[10px] font-semibold {threatTextClass(selectedZone.threatLevel)}">
                    <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                    {threatLevelLabel(selectedZone.threatLevel)}
                  </span>
                {/if}
              </div>
              {#if selectedZone.description}
                <p class="text-xs text-[var(--text-secondary)] italic leading-relaxed border-l-2 border-[var(--glass-border)] pl-3">
                  {selectedZone.description}
                </p>
              {/if}
              {#if selectedZone.atmosphere || selectedZone.ambient}
                <div class="flex items-center gap-2 flex-wrap text-[11px] text-[var(--text-muted)]">
                  {#if selectedZone.atmosphere}
                    <span class="flex items-center gap-1">✨ {selectedZone.atmosphere}</span>
                  {/if}
                  {#if selectedZone.ambient}
                    <span class="flex items-center gap-1">🎵 {selectedZone.ambient}</span>
                  {/if}
                </div>
              {/if}
              <div class="pt-1">
                {#if selectedZone.id === activeZone?.id}
                  <span class="text-[11px] font-semibold text-[var(--accent)] flex items-center gap-1.5">
                    <MapPin class="w-3.5 h-3.5" /> {i18n.t.stage.currentLocation}
                  </span>
                {:else if selectedZoneCanTravel}
                  {#if selectedZoneCanTravel.ok}
                    <button
                      type="button"
                      disabled={stageStore.gmThinking || travelBusy}
                      class="w-full px-4 py-2 rounded-[var(--ui-radius-sm,6px)] text-xs font-bold bg-[var(--accent)] text-[var(--accent-foreground)] hover:brightness-110 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      onclick={() => handleTravel(selectedZone.id)}
                    >
                      <Footprints class="w-3.5 h-3.5" />
                      <span>{i18n.t.stage.travelTo} {selectedZone.name} ({selectedZoneCanTravel.travelTurns} {i18n.t.stage.turnWord})</span>
                    </button>
                  {:else}
                    <span class="text-[11px] font-semibold text-[var(--danger)] flex items-center gap-1.5">
                      <Lock class="w-3.5 h-3.5 shrink-0" />
                      <span>{selectedZoneCanTravel.reason || i18n.t.stage.travelLocked}</span>
                    </span>
                  {/if}
                {/if}
              </div>
            </div>
          {:else}
            <p class="text-[11px] text-[var(--text-muted)] italic p-4 text-center rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-dashed border-[var(--glass-border)]">
              {i18n.t.stage.mapInspectHint}
            </p>
          {/if}
          <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2.5">
            <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
              <Navigation class="w-3.5 h-3.5" />
              {i18n.t.stage.directExits} ({visibleExits.length})
            </h4>
            {#if visibleExits.length === 0}
              <p class="text-[11px] text-[var(--text-muted)] italic">{i18n.t.stage.noDirectExits}</p>
            {:else}
              <div class="space-y-1.5">
                {#each visibleExits as exit}
                  <button
                    type="button"
                    disabled={!exit.canTravel || stageStore.gmThinking || travelBusy}
                    class="w-full text-left p-2.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] transition-colors flex items-center justify-between gap-2 {exit.canTravel ? 'hover:bg-[var(--surface-glass-hover)] cursor-pointer' : 'opacity-70 cursor-not-allowed'}"
                    onclick={() => handleTravel(exit.targetNode.id)}
                  >
                    <span class="flex items-center gap-2 min-w-0">
                      <MapPin class="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <span class="min-w-0">
                        <span class="text-xs font-semibold text-[var(--text-primary)] block truncate">{exit.targetNode.name}</span>
                        <span class="text-[10px] text-[var(--text-muted)] block">
                          {pathTypeLabel(exit.connection.pathType)} · {exit.connection.travelTurns || 1} {i18n.t.stage.turnWord}
                        </span>
                      </span>
                    </span>
                    {#if !exit.canTravel}
                      <span class="text-[10px] text-[var(--danger)] flex items-center gap-1 shrink-0 max-w-[45%]">
                        <Lock class="w-3 h-3 shrink-0" /> <span class="truncate">{exit.lockedReason || i18n.t.stage.travelLocked}</span>
                      </span>
                    {:else}
                      <Footprints class="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    {/if}
                  </button>
                {/each}
              </div>
            {/if}
          </div>
        </div>
      </div>
    {/if}
  </div>
{/if}
