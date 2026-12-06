<script lang="ts">
  let {
    value = $bindable(''),
    options = [],
    ariaLabel = '',
    onchange = null,
  }: {
    value?: string;
    options: Array<{ value: string; label: string; count?: number }>;
    ariaLabel?: string;
    onchange?: ((value: string) => void) | null;
  } = $props();

  let buttons: HTMLButtonElement[] = $state([]);

  function select(next: string): void {
    if (next === value) return;
    value = next;
    onchange?.(next);
  }

  function onKeyDown(event: KeyboardEvent, index: number): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = (index + delta + options.length) % options.length;
    const next = options[nextIndex];
    if (!next) return;
    select(next.value);
    buttons[nextIndex]?.focus();
  }
</script>

<div class="studio-tabs" role="tablist" aria-label={ariaLabel || undefined}>
  {#each options as option, index (option.value)}
    {@const active = option.value === value}
    <button
      bind:this={buttons[index]}
      type="button"
      role="tab"
      aria-selected={active}
      tabindex={active ? 0 : -1}
      class="studio-tab"
      class:is-active={active}
      onclick={() => select(option.value)}
      onkeydown={(event) => onKeyDown(event, index)}
    >
      <span>{option.label}</span>
      {#if typeof option.count === 'number'}
        <span class="studio-tab-count">{option.count}</span>
      {/if}
    </button>
  {/each}
</div>

<style>
  .studio-tabs {
    display: flex;
    align-items: stretch;
    gap: 2px;
    border-bottom: 1px solid var(--glass-border);
    min-width: 0;
  }

  .studio-tab {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 34px;
    padding: 0 10px;
    border: 0;
    background: transparent;
    color: var(--text-muted);
    font-family: var(--font-ui);
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    transition: color 140ms ease;
  }

  .studio-tab:hover {
    color: var(--text-primary);
  }

  .studio-tab:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }

  .studio-tab.is-active {
    color: var(--text-primary);
  }

  .studio-tab.is-active::after {
    content: '';
    position: absolute;
    left: 8px;
    right: 8px;
    bottom: -1px;
    height: 1px;
    background: var(--accent);
  }

  .studio-tab-count {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
  }

  .studio-tab.is-active .studio-tab-count {
    color: var(--accent-bright, var(--accent));
  }
</style>
