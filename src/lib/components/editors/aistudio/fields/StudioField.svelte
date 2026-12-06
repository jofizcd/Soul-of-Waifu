<script lang="ts">
  import { HelpCircle } from 'lucide-svelte';
  import type { Snippet } from 'svelte';
  import { tooltip } from '../../../../utils/tooltip';

  let {
    label = '',
    hint = '',
    error = '',
    forId = '',
    required = false,
    tooltipText = '',
    children,
  }: {
    label?: string;
    hint?: string;
    error?: string;
    forId?: string;
    required?: boolean;
    tooltipText?: string;
    children?: Snippet;
  } = $props();
</script>

<div class="studio-field" class:has-error={!!error}>
  {#if label}
    <div class="studio-field-label-row">
      <label for={forId || undefined} class="studio-field-label">
        {label}{#if required}<span class="studio-field-required" aria-hidden="true">*</span>{/if}
      </label>
      {#if tooltipText}
        <span
          class="studio-field-help"
          use:tooltip={{ text: tooltipText, position: 'top' }}
          aria-label={label}
        >
          <HelpCircle class="w-3.5 h-3.5" />
        </span>
      {/if}
    </div>
  {/if}
  {@render children?.()}
  {#if error}
    <p id={forId ? `${forId}-error` : undefined} class="studio-field-error" role="alert">{error}</p>
  {:else if hint}
    <p id={forId ? `${forId}-hint` : undefined} class="studio-field-hint">{hint}</p>
  {/if}
</div>

<style>
  .studio-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .studio-field-label-row {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .studio-field-label {
    color: var(--text-secondary);
    font-size: 12px;
    font-weight: 600;
    line-height: 1.35;
    letter-spacing: 0;
  }

  .studio-field-required {
    color: var(--danger);
    margin-left: 2px;
  }

  .studio-field-help {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
    cursor: help;
  }

  .studio-field-hint,
  .studio-field-error {
    margin: 0;
    font-size: 11.5px;
    line-height: 1.45;
  }

  .studio-field-hint {
    color: var(--text-muted);
  }

  .studio-field-error {
    color: var(--danger);
  }
</style>
