<script lang="ts">
  import { HelpCircle } from 'lucide-svelte';
  import { tooltip as tooltipAction } from '../../../utils/tooltip';
  let {
    forId = '',
    label,
    control,
    hint = null,
    tooltip = '',
  }: {
    forId?: string;
    label?: any;
    control?: any;
    hint?: any;
    tooltip?: string;
  } = $props();
</script>
<div class="grid grid-cols-1 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] items-center gap-2 sm:gap-6 min-w-0">
  {#if label}
    <div class="flex items-center gap-1.5 min-w-0">
      {#if forId}
        <label
          for={forId}
          class="text-xs font-semibold text-white/85 font-['Inter_Tight',sans-serif] min-w-0"
          >{@render label()}</label
        >
      {:else}
        <div class="text-xs font-semibold text-white/85 font-['Inter_Tight',sans-serif] min-w-0">
          {@render label()}
        </div>
      {/if}
      {#if tooltip}
        <span
          class="inline-flex items-center text-white/40 hover:text-[var(--accent)] transition-colors cursor-help shrink-0"
          use:tooltipAction={{ text: tooltip, position: 'top' }}
        >
          <HelpCircle class="w-3.5 h-3.5" />
        </span>
      {/if}
    </div>
  {/if}
  <div class="min-w-0">
    {#if control}{@render control()}{/if}
    {#if hint}<div class="mt-1.5">{@render hint()}</div>{/if}
  </div>
</div>
