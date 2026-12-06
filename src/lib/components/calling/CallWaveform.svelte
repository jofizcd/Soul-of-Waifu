<script lang="ts">
  import { callingStore } from '../../stores/calling.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruCalling, enCalling } from '../../i18n/calling';
  const t = $derived(i18n.pick(ruCalling, enCalling));
  const BAR_COUNT = 32;
  const MAX_BAR_PX = 20;
  const ORDER: number[] = Array.from({ length: BAR_COUNT }, (_, p) =>
    p % 2 === 0 ? 15 - p / 2 : 16 + (p - 1) / 2,
  );
</script>
<div
  class="flex h-[26px] shrink-0 items-center justify-center gap-[2px] px-6 border-t border-[var(--glass-border)] bg-[#101014]/90 backdrop-blur-md"
  role="meter"
  aria-label={t.meterLabel}
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow={Math.round(callingStore.liveVolume * 100)}
>
  {#each ORDER as index}
    {@const bar = callingStore.waveformBars[index] ?? 0}
    <div
      class="w-[3px] rounded-[1px]"
      style="height: {Math.max(2, bar * MAX_BAR_PX)}px;
             background-color: {callingStore.statusColor};
             opacity: {0.3 + bar * 0.7};"
    ></div>
  {/each}
</div>
