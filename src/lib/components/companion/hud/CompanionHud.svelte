<script lang="ts">
  import { onDestroy } from 'svelte';
  import { GripVertical, Pin, PinOff, Star, X } from 'lucide-svelte';
  import { companionStore } from '../../../stores/companion.svelte';
  import { relativeTime, type ThoughtEntry } from '../../../stores/companion-scratchpad.svelte';
  import type { CompanionEvent } from '../../../stores/companion-events.svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruCompanion, enCompanion } from '../../../i18n/companion';
  import { tooltip } from '../../../utils/tooltip';
  const t = $derived(i18n.pick(ruCompanion, enCompanion));
  export type HudTab = 'state' | 'thoughts' | 'events' | 'trace';
  let {
    tab = $bindable<HudTab>('state'),
    pinned = false,
    onTogglePin,
    onInteract,
    onClose,
  }: {
    tab?: HudTab;
    pinned?: boolean;
    onTogglePin?: () => void;
    onInteract?: () => void;
    onClose?: () => void;
  } = $props();
  const gauges = $derived([
    { key: 'NRG', label: t.overlay.hudEnergy, value: companionStore.energy, display: `${Math.round(companionStore.energy * 100)}%`, color: '#34d399' },
    { key: 'VAL', label: t.overlay.hudValence, value: (companionStore.affectValence + 1) / 2, display: (companionStore.affectValence >= 0 ? '+' : '') + companionStore.affectValence.toFixed(2), color: '#f472b6' },
    { key: 'ARO', label: t.overlay.hudArousal, value: (companionStore.affectArousal + 1) / 2, display: (companionStore.affectArousal >= 0 ? '+' : '') + companionStore.affectArousal.toFixed(2), color: '#fbbf24' },
  ] as const);
  const thoughts = $derived(companionStore.thoughts.slice().reverse());
  const events = $derived(companionStore.eventHistory().slice(-40).reverse());
  const now = Date.now();
  const trends = $state<Record<string, number>>({});
  let trendSnapshot: Record<string, number> | null = null;
  $effect(() => {
    const current: Record<string, number> = {
      NRG: companionStore.energy,
    };
    if (trendSnapshot === null) {
      trendSnapshot = current;
      return;
    }
    const next: Record<string, number> = {};
    for (const key of Object.keys(current)) {
      next[key] = current[key] - (trendSnapshot[key] ?? current[key]);
    }
    trends.nrg = next.NRG;
  });


  const minutesToSleep = $derived.by(() => {
    if (companionStore.isSleeping) return 0;
    const energyMin = Math.max(0, Math.round((companionStore.energy - 0.05) / 0.008));
    let idleMin = energyMin;
    try {
      const afterMin = Number(companionStore.loadPetPrefs().sleepAfterMin) || 15;
      const idle = (Date.now() - companionStore.lastUserInteraction) / 60_000;
      idleMin = Math.max(0, Math.round(afterMin - idle));
    } catch {}
    return Math.min(energyMin, idleMin);
  });
  const sleepLine = $derived(
    companionStore.isSleeping
      ? t.view.sleepingState
      : t.view.speakGapUnit.replace('{n}', String(minutesToSleep)),
  );
  function arrow(delta: number | undefined): string {
    if (delta === undefined || Math.abs(delta) < 0.005) return '→';
    return delta > 0 ? '↑' : '↓';
  }
  function originLabel(origin: ThoughtEntry['origin']): string {
    switch (origin) {
      case 'tool':
        return t.overlay.thoughtOriginTool;
      case 'reaction':
        return t.overlay.thoughtOriginReaction;
      case 'decision':
        return t.overlay.thoughtOriginDecision;
      case 'user':
        return t.overlay.thoughtOriginUser;
      default:
        return t.overlay.thoughtOriginInner;
    }
  }
  function eventLine(e: CompanionEvent): string {
    return `${relativeTime(e.ts, now)} · ${e.detail}`;
  }
  const TABS: Array<{ id: HudTab; label: string }> = $derived([
    { id: 'state', label: t.overlay.hudTabState },
    { id: 'thoughts', label: t.overlay.hudTabThoughts },
    { id: 'events', label: t.overlay.hudTabEvents },
    { id: 'trace', label: t.overlay.hudTabTrace },
  ]);
  const trace = $derived(companionStore.decisionTrace);

  let rootEl: HTMLElement | null = $state(null);
  let pos = $state<{ x: number; y: number } | null>(null);
  let dragging = $state(false);
  let dragOffset = { x: 0, y: 0 };
  function onHeaderDown(e: MouseEvent) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    e.preventDefault();
    dragging = true;
    const rect = rootEl?.getBoundingClientRect();
    dragOffset = {
      x: e.clientX - (rect?.left ?? e.clientX),
      y: e.clientY - (rect?.top ?? e.clientY),
    };
    onInteract?.();
    window.addEventListener('mousemove', onHeaderMove);
    window.addEventListener('mouseup', onHeaderUp, { once: true });
  }
  function onHeaderMove(e: MouseEvent) {
    if (!dragging) return;
    const w = 288;
    const h = 120;
    pos = {
      x: Math.min(Math.max(0, e.clientX - dragOffset.x), Math.max(0, window.innerWidth - w)),
      y: Math.min(Math.max(0, e.clientY - dragOffset.y), Math.max(0, window.innerHeight - h)),
    };
  }
  function onHeaderUp() {
    dragging = false;
    window.removeEventListener('mousemove', onHeaderMove);
  }


  onDestroy(() => {
    window.removeEventListener('mousemove', onHeaderMove);
    window.removeEventListener('mouseup', onHeaderUp);
  });
  function switchTab(id: HudTab) {
    tab = id;
    onInteract?.();
  }
</script>

<div
  bind:this={rootEl}
  class="absolute z-30 w-72 animate-fade-in select-none {pos ? '' : 'right-2 top-8'} {dragging ? 'cursor-grabbing' : ''}"
  style={pos ? `left:${pos.x}px; top:${pos.y}px;` : ''}
  role="dialog"
  aria-label={t.overlay.hudTitle}
>
  <div class="rounded-xl border border-zinc-800 bg-[#09090b]/98 shadow-[0_20px_50px_rgba(0,0,0,0.9)] backdrop-blur-2xl overflow-hidden">
    
    <div
      role="toolbar"
      tabindex="-1"
      aria-label={t.overlay.hudTitle}
      onmousedown={onHeaderDown}
      use:tooltip={{ text: t.overlay.hudDragHint, position: 'top' }}
      class="flex items-center gap-1.5 border-b border-zinc-800/80 px-2.5 py-2 bg-zinc-900/40 cursor-grab active:cursor-grabbing"
    >
      <GripVertical class="w-3.5 h-3.5 shrink-0 text-zinc-500" />
      <span class="min-w-0 flex-1 truncate text-[11px] font-bold text-white">
        {t.overlay.hudTitle}
      </span>
      {#if companionStore.isSleeping}
        <span class="shrink-0 rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-sky-400">
          {t.view.sleepingBadge}
        </span>
      {/if}
      {#if onTogglePin}
        <button
          type="button"
          onclick={(e) => {
            e.stopPropagation();
            onTogglePin();
          }}
          aria-pressed={pinned}
          use:tooltip={{ text: pinned ? t.overlay.hudUnpin : t.overlay.hudPin, position: 'top' }}
          aria-label={pinned ? t.overlay.hudUnpin : t.overlay.hudPin}
          class="rounded-md p-1.5 transition-colors cursor-pointer {pinned ? 'text-white bg-zinc-700' : 'text-zinc-400 hover:text-white hover:bg-zinc-800'}"
        >
          {#if pinned}
            <PinOff class="w-3.5 h-3.5" />
          {:else}
            <Pin class="w-3.5 h-3.5" />
          {/if}
        </button>
      {/if}
      {#if onClose}
        <button
          type="button"
          onclick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          use:tooltip={{ text: t.overlay.closeModalTooltip, position: 'top' }}
          aria-label={t.overlay.closeModalTooltip}
          class="rounded-md p-1.5 text-zinc-200 hover:text-white hover:bg-zinc-700 bg-zinc-800/60 transition-colors cursor-pointer"
        >
          <X class="w-4 h-4" />
        </button>
      {/if}
    </div>
    <div class="flex items-center border-b border-zinc-800/60 px-2 py-1.5" role="tablist">
      {#each TABS as item (item.id)}
        <button
          role="tab"
          aria-selected={tab === item.id}
          onclick={() => switchTab(item.id)}
          class="flex-1 rounded-md px-2 py-1 text-[10px] font-mono uppercase tracking-wider transition-all cursor-pointer
                 {tab === item.id ? 'bg-zinc-800 text-white font-bold border border-zinc-700/80' : 'text-zinc-500 hover:text-zinc-300 border border-transparent'}"
        >
          {item.label}
        </button>
      {/each}
    </div>
    {#if tab === 'state'}
      <div class="flex flex-col gap-2.5 p-3">
        {#each gauges as h (h.key)}
          {@const delta = h.key === 'NRG' ? trends.nrg : undefined}
          <div class="flex flex-col gap-1">
            <div class="flex items-baseline justify-between">
              <span class="text-[11px] font-bold text-zinc-200">{h.label}</span>
              <span class="font-mono text-[11px] text-zinc-400">
                {#if delta !== undefined}{arrow(delta)} {/if}{h.display}
              </span>
            </div>
            <div class="h-1.5 overflow-hidden rounded-full bg-zinc-900 border border-zinc-800">
              <div
                class="h-full rounded-full transition-[width] duration-500"
                style="width:{Math.round(h.value * 100)}%; background-color:{h.color}"
              ></div>
            </div>
          </div>
        {/each}
        <div class="flex items-center justify-between border-t border-zinc-800/80 pt-2 text-[11px]">
          <span class="text-zinc-500">{t.overlay.hudMood}</span>
          <span class="font-mono font-bold text-zinc-200">{companionStore.mood}</span>
        </div>
        <div class="flex items-center justify-between text-[11px]">
          <span class="text-zinc-500">{t.overlay.hudSleepIn}</span>
          <span class="font-mono text-zinc-300">{sleepLine}</span>
        </div>
      </div>
    {:else if tab === 'trace'}
      <div class="flex flex-col gap-1.5 p-3 font-mono text-[10px] leading-snug text-zinc-300">
        {#if !trace}
          <p class="text-zinc-500">{t.overlay.hudEmpty}</p>
        {:else}
          <p><span class="text-zinc-500">{t.overlay.traceTrigger}:</span> {trace.trigger}</p>
          <p><span class="text-zinc-500">{t.overlay.traceGate}:</span> {trace.gate}</p>
          <p><span class="text-zinc-500">{t.overlay.traceRelevance}:</span> {trace.relevance}{trace.driveMatched ? ' · DRIVE ✓' : ''}</p>
          <p><span class="text-zinc-500">{t.overlay.traceAction}:</span> {trace.action} · {trace.spoke ? t.overlay.traceSpoke : t.overlay.traceSilent}</p>
          <p class="text-zinc-500">{relativeTime(trace.ts, now)}</p>
        {/if}
      </div>
    {:else if tab === 'thoughts'}
      <div class="flex flex-col gap-1.5 p-3">
        {#if thoughts.length === 0}
          <p class="text-[11px] font-mono text-zinc-500">{t.overlay.hudEmpty}</p>
        {:else}
          {#each thoughts as thought (thought.id)}
            <div class="rounded-lg bg-zinc-900/60 border border-zinc-800/80 px-2.5 py-1.5">
              <div class="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-zinc-500">
                <span>{originLabel(thought.origin)}</span>
                <span>· {relativeTime(thought.ts, now)}</span>
                <span class="ml-auto flex gap-0.5">
                  <button
                    onclick={() => companionStore.pinThought(thought.id, !thought.pinned)}
                    use:tooltip={{ text: thought.pinned ? t.overlay.thoughtUnpin : t.overlay.thoughtPin, position: 'top' }}
                    aria-label={thought.pinned ? t.overlay.thoughtUnpin : t.overlay.thoughtPin}
                    aria-pressed={thought.pinned === true}
                    class="rounded p-1 cursor-pointer transition-colors {thought.pinned ? 'text-amber-300' : 'text-zinc-600 hover:text-zinc-300'}"
                  >
                    <Star class="w-3.5 h-3.5" fill={thought.pinned ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    onclick={() => companionStore.removeThought(thought.id)}
                    use:tooltip={{ text: t.overlay.thoughtDelete, position: 'top' }}
                    aria-label={t.overlay.thoughtDelete}
                    class="rounded p-1 cursor-pointer text-zinc-500 hover:text-red-400 hover:bg-zinc-800 transition-colors"
                  >
                    <X class="w-3.5 h-3.5" />
                  </button>
                </span>
              </div>
              <p class="mt-0.5 text-xs leading-snug text-zinc-200">
                {thought.text}
              </p>
            </div>
          {/each}
          <button
            onclick={() => companionStore.clearThoughts()}
            use:tooltip={{ text: t.overlay.thoughtClear, position: 'top' }}
            class="mt-1 rounded-md border border-zinc-800 bg-zinc-900/40 px-2 py-1 font-mono text-[10px] text-zinc-400 hover:text-white hover:bg-zinc-800/60 transition-colors cursor-pointer"
          >
            {t.overlay.thoughtClear}
          </button>
        {/if}
      </div>
    {:else}
      <div class="p-3">
        {#if events.length === 0}
          <p class="text-[11px] font-mono text-zinc-500">{t.overlay.hudEmpty}</p>
        {:else}
          <ul class="sow-scroll flex max-h-64 flex-col gap-1">
            {#each events as e (e.ts + e.detail)}
              <li class="font-mono text-[10px] leading-snug text-zinc-400">
                <span class="text-zinc-600 font-semibold">{e.type}</span> {eventLine(e)}
              </li>
            {/each}
          </ul>
          {#if companionStore.droppedEvents > 0}
            <p class="mt-1 font-mono text-[10px] text-zinc-500">+{companionStore.droppedEvents}</p>
          {/if}
        {/if}
      </div>
    {/if}
  </div>
</div>
