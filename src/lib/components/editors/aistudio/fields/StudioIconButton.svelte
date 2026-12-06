<script lang="ts">
  import type { Snippet } from 'svelte';
  import { tooltip } from '../../../../utils/tooltip';

  let {
    label,
    tooltipText = '',
    size = 'md',
    active = false,
    disabled = false,
    class: className = '',
    children,
    onclick = null,
  }: {
    label: string;
    tooltipText?: string;
    size?: 'sm' | 'md';
    active?: boolean;
    disabled?: boolean;
    class?: string;
    children?: Snippet;
    onclick?: ((event: MouseEvent) => void) | null;
  } = $props();
</script>

<button
  type="button"
  class="studio-icon-button size-{size} {className}"
  class:is-active={active}
  {disabled}
  aria-label={label}
  aria-pressed={active ? true : undefined}
  use:tooltip={{ text: tooltipText || label, position: 'top' }}
  onclick={(event) => onclick?.(event)}
>
  {@render children?.()}
</button>

<style>
  .studio-icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm, 9px);
    background: transparent;
    color: var(--text-secondary);
    cursor: pointer;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      opacity 140ms ease;
  }

  .studio-icon-button.size-sm {
    width: 28px;
    height: 28px;
  }

  .studio-icon-button.size-md {
    width: 34px;
    height: 34px;
  }

  .studio-icon-button:hover:not(:disabled) {
    background: color-mix(in srgb, var(--surface-glass-hover) 62%, transparent);
    color: var(--text-primary);
  }

  .studio-icon-button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .studio-icon-button.is-active {
    background: var(--accent-soft);
    border-color: color-mix(in srgb, var(--accent) 30%, transparent);
    color: var(--accent-bright, var(--accent));
  }

  .studio-icon-button:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .studio-icon-button :global(svg) {
    width: 16px;
    height: 16px;
  }

  .studio-icon-button.size-sm :global(svg) {
    width: 14px;
    height: 14px;
  }
</style>
