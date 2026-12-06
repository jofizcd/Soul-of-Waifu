<script lang="ts">
  import { HelpCircle } from 'lucide-svelte';
  import { tooltip } from '../../../../utils/tooltip';

  let {
    value = $bindable(0),
    min = 0,
    max = 1,
    step = 0.01,
    label = '',
    hint = '',
    tooltipText = '',
    disabled = false,
    format = null,
    oninput = null,
    onchange = null,
  }: {
    value?: number;
    min?: number;
    max?: number;
    step?: number;
    label?: string;
    hint?: string;
    tooltipText?: string;
    disabled?: boolean;
    format?: ((value: number) => string) | null;
    oninput?: ((value: number) => void) | null;
    onchange?: ((value: number) => void) | null;
  } = $props();

  const display = $derived(format ? format(value) : String(value));
</script>

<div class="studio-range" class:is-disabled={disabled}>
  <div class="studio-range-head">
    <div class="studio-range-label-row">
      <span class="studio-range-label">{label}</span>
      {#if tooltipText}
        <span
          class="studio-range-help"
          use:tooltip={{ text: tooltipText, position: 'top' }}
          aria-label={label}
        >
          <HelpCircle class="w-3.5 h-3.5" />
        </span>
      {/if}
    </div>
    <span class="studio-range-value">{display}</span>
  </div>
  <input
    type="range"
    {min}
    {max}
    {step}
    {disabled}
    {value}
    aria-label={label || undefined}
    oninput={(event) => {
      const next = Number((event.currentTarget as HTMLInputElement).value);
      value = next;
      oninput?.(next);
    }}
    onchange={(event) => onchange?.(Number((event.currentTarget as HTMLInputElement).value))}
  />
  {#if hint}<p class="studio-range-hint">{hint}</p>{/if}
</div>

<style>
  .studio-range {
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-width: 0;
  }

  .studio-range-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .studio-range-label-row {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .studio-range-label {
    color: var(--text-secondary);
    font-size: 12px;
    font-weight: 600;
    line-height: 1.35;
  }

  .studio-range-help {
    display: inline-flex;
    align-items: center;
    color: var(--text-muted);
    cursor: help;
  }

  .studio-range-value {
    color: var(--text-primary);
    font-family: var(--font-mono);
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
  }

  .studio-range input[type='range'] {
    width: 100%;
    height: 18px;
    margin: 0;
    accent-color: var(--accent);
    cursor: pointer;
  }

  .studio-range-hint {
    margin: 0;
    color: var(--text-muted);
    font-size: 11.5px;
    line-height: 1.45;
  }

  .studio-range.is-disabled {
    opacity: 0.55;
  }
</style>
