<script lang="ts">
  let {
    label,
    value,
    pulse = false,
  }: {
    label: string;
    value: string;
    pulse?: boolean;
  } = $props();
</script>
<div
  class="px-3.5 py-2 rounded-xl bg-black/40 border border-white/[0.08] flex items-center gap-2 min-w-0"
>
  {#if pulse}
    <span class="w-2 h-2 rounded-full bg-sky-400 animate-pulse shrink-0"></span>
  {/if}
  <span class="text-[11px] text-white/50 font-medium whitespace-nowrap">{label}:</span>
  <span class="text-[11px] text-white font-bold font-mono truncate">{value}</span>
</div>
