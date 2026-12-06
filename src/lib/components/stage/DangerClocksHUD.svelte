<script lang="ts">
  import { stageStore } from '../../stores/stage.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { Flame, Clock, ChevronRight } from 'lucide-svelte';
  interface Props {
    onopenclock?: (clock: any) => void;
  }
  let { onopenclock }: Props = $props();
  const liveClocks = $derived((stageStore.session?.activeClocks || []).filter((c) => c.is_active !== false && !c.hidden));
  const retiredCount = $derived((stageStore.session?.activeClocks || []).length - liveClocks.length);
  function getSegmentPath(index: number, total: number, radius: number = 30): string {
    const anglePerSeg = (2 * Math.PI) / total;
    const startAngle = index * anglePerSeg - Math.PI / 2;
    const endAngle = (index + 1) * anglePerSeg - Math.PI / 2;
    const x1 = radius + radius * Math.cos(startAngle);
    const y1 = radius + radius * Math.sin(startAngle);
    const x2 = radius + radius * Math.cos(endAngle);
    const y2 = radius + radius * Math.sin(endAngle);
    const largeArc = anglePerSeg > Math.PI ? 1 : 0;
    return `M ${radius} ${radius} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
  }
</script>
<div class="rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] p-3.5 flex flex-col gap-3 shadow-sm backdrop-blur-md">
  <div class="flex items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border)]">
    <span class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
      <Clock class="w-3.5 h-3.5 text-[var(--danger)]" />
      {i18n.t.stage.dangerClocks}
    </span>

    <span class="text-[11px] text-[var(--text-muted)] font-mono font-semibold">
      {liveClocks.filter((c) => c.filled >= c.segments).length} / {liveClocks.length}
    </span>
  </div>
  {#if liveClocks.length === 0}
    <p class="text-xs text-[var(--text-muted)] italic text-center py-2">{i18n.t.stage.noActiveClocks}</p>
  {:else}
    <div class="space-y-2.5">
      {#each liveClocks as clock}
        {@const isFull = clock.filled >= clock.segments}
        <button
          type="button"
          class="w-full text-left p-3 rounded-[var(--ui-radius-sm,8px)] border transition-colors cursor-pointer {isFull ? 'bg-[var(--danger)]/10 border-[var(--danger)]/40' : 'bg-[var(--surface-glass)] border-[var(--glass-border)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface-glass-hover)]'}"
          onclick={() => onopenclock?.(clock)}
          use:tooltip={{ text: i18n.t.stage.openDetails, position: 'top' }}
        >
          <div class="flex items-start justify-between gap-2 mb-2">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                {#if isFull}
                  <Flame class="w-3.5 h-3.5 text-[var(--danger)] shrink-0 animate-pulse" />
                {/if}
                <span class="text-xs font-bold truncate text-[var(--text-primary)] {isFull ? 'text-[var(--danger)]' : ''}">
                  {clock.name}
                </span>
              </div>
              {#if clock.description}
                <p class="text-[11px] text-[var(--text-muted)] truncate mt-0.5">{clock.description}</p>
              {/if}
            </div>
            <ChevronRight class="w-3 h-3 text-[var(--text-muted)] shrink-0 mt-0.5" />
          </div>

          <div class="flex items-center gap-3">
            <div class="relative w-11 h-11 shrink-0">
              <svg viewBox="0 0 64 64" class="w-full h-full transform -rotate-90" aria-hidden="true">
                <circle cx="32" cy="32" r="30" fill="transparent" stroke="var(--glass-border)" stroke-width="2" />
                {#each Array(clock.segments) as _, idx}
                  {@const isSegFilled = idx < clock.filled}
                  <path
                    d={getSegmentPath(idx, clock.segments, 30)}
                    transform="translate(2, 2)"
                    fill={isSegFilled ? (isFull ? 'var(--danger)' : 'var(--warning)') : 'transparent'}
                    stroke="var(--glass-border)"
                    stroke-width="1.5"
                    class="transition-colors duration-300"
                  />
                {/each}
              </svg>
              <div class="absolute inset-0 flex items-center justify-center">
                <span class="text-[10px] font-mono font-bold text-[var(--text-primary)]">
                  {clock.filled}/{clock.segments}
                </span>
              </div>
            </div>
            <div class="min-w-0 flex-1">
              <span class="text-[11px] font-semibold {isFull ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}">
                {isFull ? i18n.t.stage.clockTriggered : i18n.t.stage.progress}
              </span>
            </div>
          </div>
        </button>
      {/each}
    </div>
    {#if retiredCount > 0}
      <p class="text-[10px] text-[var(--text-muted)] text-center pt-1">
        ({retiredCount} {i18n.t.stage.clockResolvedCount})
      </p>
    {/if}
  {/if}
</div>
