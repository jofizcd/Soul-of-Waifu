<script lang="ts">
  import { stageStore, type DangerClock } from '../../stores/stage.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import SowModal from '../common/SowModal.svelte';
  interface Props {
    clock: DangerClock | null;
    onclose: () => void;
  }
  let { clock, onclose }: Props = $props();
  const session = $derived(stageStore.session);
  const pct = $derived.by(() => {
    if (!clock || clock.segments <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((clock.filled / clock.segments) * 100)));
  });
  const tensionBadge = $derived.by(() => {
    const t = i18n.t.stage;
    if (!clock) return { text: '', color: '' };
    if (clock.filled >= clock.segments) return { text: t.tensionFilled, color: 'text-[var(--danger)]' };
    if (pct >= 66) return { text: t.tensionCritical, color: 'text-[var(--danger)]' };
    if (pct >= 33) return { text: t.tensionRising, color: 'text-[var(--warning)]' };
    return { text: t.tensionCalm, color: 'text-[var(--success)]' };
  });
  const relatedLedger = $derived.by(() => {
    if (!clock || !session?.ledger) return [];
    const nameLower = clock.name.toLowerCase();
    return session.ledger.filter((entry) => entry.text.toLowerCase().includes(nameLower) || entry.kind === 'clock');
  });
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
{#if clock}
  <SowModal title={`${i18n.t.stage.clockDetails}: ${clock.name}`} maxWidth="max-w-xl" {onclose}>
    <div class="space-y-4 text-xs">
      <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-center gap-4">
        <div class="relative w-16 h-16 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 64 64" class="w-full h-full -rotate-90">
            <circle cx="32" cy="32" r="30" fill="transparent" stroke="var(--glass-border)" stroke-width="2" />
            {#each Array(clock.segments) as _, i}
              {@const filled = i < clock.filled}
              <path
                d={getSegmentPath(i, clock.segments, 30)}
                transform="translate(2, 2)"
                class="transition-colors duration-300 stroke-[var(--glass-border)] stroke-[1.5]"
                fill={filled
                  ? pct >= 100
                    ? 'var(--danger)'
                    : pct >= 66
                      ? 'var(--danger)'
                      : pct >= 33
                        ? 'var(--warning)'
                        : 'var(--accent, #6366f1)'
                  : 'var(--surface-glass)'}
              />
            {/each}
          </svg>
          <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span class="text-xs font-mono font-bold text-[var(--text-primary)] leading-none">
              {clock.filled}/{clock.segments}
            </span>
          </div>
        </div>
        <div class="flex-1 min-w-0 space-y-1.5">
          <div class="flex items-baseline gap-2 flex-wrap">
            <h3 class="text-sm font-bold text-[var(--text-primary)] truncate">{clock.name}</h3>

            <span class="text-[11px] font-semibold {tensionBadge.color}">{tensionBadge.text}</span>
          </div>
          <div class="space-y-1">
            <div class="flex justify-between text-[11px] font-mono text-[var(--text-muted)]">
              <span>{i18n.t.stage.tensionLevel}</span>
              <span>{pct}%</span>
            </div>
            <div class="h-1.5 w-full bg-[var(--surface-glass-hover)] rounded-full overflow-hidden">
              <div
                class="h-full transition-all duration-300 {pct >= 100 ? 'bg-[var(--danger)]' : pct >= 66 ? 'bg-[var(--danger)]' : pct >= 33 ? 'bg-[var(--warning)]' : 'bg-[var(--accent)]'}"
                style="width: {pct}%"
              ></div>
            </div>
          </div>
        </div>
      </div>
      <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-1.5">
        <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
          {i18n.t.stage.clockLore}
        </h4>
        <p class="text-xs text-[var(--text-primary)] leading-relaxed">
          {clock.description || i18n.t.stage.guideClocksDesc}
        </p>
      </div>
      {#if clock.finisher}
        <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--danger)]/10 border border-[var(--danger)]/30 space-y-1.5">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--danger)]">
            {i18n.t.stage.clockFinisherTitle}
          </h4>
          <p class="text-xs text-[var(--text-primary)] leading-relaxed font-medium">
            {clock.finisher}
          </p>
        </div>
      {/if}
      <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-2">
        <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          {i18n.t.stage.relatedChronicle}
        </h4>
        {#if relatedLedger.length === 0}
          <p class="text-[11px] text-[var(--text-muted)] italic">
            {i18n.t.stage.chronicleEmpty}
          </p>
        {:else}
          <div class="space-y-1.5 max-h-36 overflow-y-auto sow-scroll pr-1">
            {#each [...relatedLedger].reverse() as entry}
              <div class="p-2 rounded bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-start gap-2 text-[11px]">
                <span class="font-mono text-[10px] text-[var(--text-muted)] shrink-0">#{entry.turn}</span>
                <span class="text-[var(--text-primary)] flex-1">{entry.text}</span>
              </div>
            {/each}
          </div>
        {/if}
      </div>
      <div class="flex justify-end pt-1">
        <button
          type="button"
          onclick={onclose}
          class="px-4 py-1.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
        >
          {i18n.t.stage.close}
        </button>
      </div>
    </div>
  </SowModal>
{/if}
