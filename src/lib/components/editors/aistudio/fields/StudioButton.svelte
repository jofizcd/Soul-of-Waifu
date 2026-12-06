<script lang="ts">
  import type { Snippet } from 'svelte';
  import { tooltip } from '../../../../utils/tooltip';

  let {
    variant = 'secondary',
    size = 'md',
    type = 'button',
    disabled = false,
    tooltipText = '',
    ariaLabel = '',
    class: className = '',
    children,
    onclick = null,
  }: {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
    size?: 'sm' | 'md' | 'lg';
    type?: 'button' | 'submit' | 'reset';
    disabled?: boolean;
    tooltipText?: string;
    ariaLabel?: string;
    class?: string;
    children?: Snippet;
    onclick?: ((event: MouseEvent) => void) | null;
  } = $props();
</script>

<button
  {type}
  {disabled}
  class="studio-button variant-{variant} size-{size} {className}"
  aria-label={ariaLabel || undefined}
  use:tooltip={tooltipText ? { text: tooltipText, position: 'top' } : { text: '' }}
  onclick={(event) => onclick?.(event)}
>
  {@render children?.()}
</button>

<style>
  .studio-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm, 9px);
    font-family: var(--font-ui);
    font-weight: 600;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      opacity 140ms ease;
  }

  .studio-button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .studio-button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .studio-button.size-sm {
    min-height: 28px;
    padding: 0 10px;
    font-size: 11.5px;
  }

  .studio-button.size-md {
    min-height: 34px;
    padding: 0 13px;
    font-size: 12.5px;
  }

  .studio-button.size-lg {
    min-height: 40px;
    padding: 0 16px;
    font-size: 13px;
  }

  .studio-button.variant-primary {
    background: var(--accent);
    color: var(--accent-foreground);
  }

  .studio-button.variant-primary:hover:not(:disabled) {
    background: var(--accent-bright, var(--accent));
  }

  .studio-button.variant-secondary {
    background: color-mix(in srgb, var(--surface-glass-card) 72%, transparent);
    border-color: var(--glass-border);
    color: var(--text-primary);
  }

  .studio-button.variant-secondary:hover:not(:disabled) {
    background: var(--surface-glass-hover);
    border-color: var(--glass-border-strong, var(--glass-border));
  }

  .studio-button.variant-ghost {
    background: transparent;
    color: var(--text-secondary);
  }

  .studio-button.variant-ghost:hover:not(:disabled) {
    background: color-mix(in srgb, var(--surface-glass-hover) 55%, transparent);
    color: var(--text-primary);
  }

  .studio-button.variant-danger {
    background: transparent;
    border-color: color-mix(in srgb, var(--danger) 32%, var(--glass-border));
    color: var(--danger);
  }

  .studio-button.variant-danger:hover:not(:disabled) {
    background: color-mix(in srgb, var(--danger) 10%, transparent);
  }
</style>
