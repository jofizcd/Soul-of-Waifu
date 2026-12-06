<script lang="ts">
  import { HelpCircle } from 'lucide-svelte';
  import SowSwitch from '../../../ui/SowSwitch.svelte';
  import { tooltip } from '../../../../utils/tooltip';

  let {
    checked = $bindable(false),
    label = '',
    hint = '',
    tooltipText = '',
    disabled = false,
    onchange = null,
  }: {
    checked?: boolean;
    label?: string;
    hint?: string;
    tooltipText?: string;
    disabled?: boolean;
    onchange?: ((value: boolean) => void) | null;
  } = $props();
</script>

<div class="studio-toggle-row" class:is-disabled={disabled}>
  <div class="studio-toggle-copy">
    <div class="studio-toggle-label-row">
      <span class="studio-toggle-label">{label}</span>
      {#if tooltipText}
        <span
          class="studio-toggle-help"
          use:tooltip={{ text: tooltipText, position: 'top' }}
          aria-label={label}
        >
          <HelpCircle class="w-3.5 h-3.5" />
        </span>
      {/if}
    </div>
    {#if hint}<p class="studio-toggle-hint">{hint}</p>{/if}
  </div>
  <SowSwitch
    bind:checked
    {disabled}
    ariaLabel={label || undefined}
    onchange={(next) => onchange?.(next)}
  />
</div>

<style>
  .studio-toggle-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-width: 0;
    padding: 8px 0;
  }

  .studio-toggle-copy {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .studio-toggle-label-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .studio-toggle-label {
    color: var(--text-primary);
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.35;
  }

  .studio-toggle-help {
    display: inline-flex;
    align-items: center;
    color: var(--text-muted);
    cursor: help;
  }

  .studio-toggle-hint {
    margin: 0;
    color: var(--text-muted);
    font-size: 11.5px;
    line-height: 1.45;
  }

  .studio-toggle-row.is-disabled {
    opacity: 0.55;
  }
</style>
