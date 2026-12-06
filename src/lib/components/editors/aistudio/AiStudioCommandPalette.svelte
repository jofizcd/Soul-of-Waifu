<script lang="ts">
  import { Search } from 'lucide-svelte';
  import { tick } from 'svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';

  export interface CommandAction {
    id: string;
    label: string;
    hint?: string;
    disabled?: boolean;
    run: () => void;
  }

  let {
    open,
    actions,
    onClose,
  }: {
    open: boolean;
    actions: CommandAction[];
    onClose: () => void;
  } = $props();

  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));
  let query = $state('');
  let activeIndex = $state(0);
  let inputEl = $state<HTMLInputElement | null>(null);

  const filtered = $derived.by(() => {
    const term = query.trim().toLowerCase();
    if (!term) return actions;
    return actions.filter((action) =>
      `${action.label} ${action.hint || ''}`.toLowerCase().includes(term),
    );
  });

  $effect(() => {
    if (!open) return;
    query = '';
    activeIndex = 0;
    void tick().then(() => inputEl?.focus());
  });

  $effect(() => {
    if (activeIndex >= filtered.length) activeIndex = Math.max(0, filtered.length - 1);
  });

  function run(action: CommandAction | undefined): void {
    if (!action || action.disabled) return;
    onClose();
    action.run();
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filtered.length > 0) activeIndex = (activeIndex + 1) % filtered.length;
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filtered.length > 0) activeIndex = (activeIndex - 1 + filtered.length) % filtered.length;
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(filtered[activeIndex]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  }
</script>

{#if open}
  <div class="rp-command-scrim" role="presentation" onclick={onClose}></div>
  <div class="rp-command-wrap">
    <div class="rp-command" role="dialog" aria-modal="true" aria-label={tf.command.title}>
      <div class="rp-command-search">
        <Search class="rp-command-search-icon" />
        <input
          bind:this={inputEl}
          bind:value={query}
          class="rp-command-input"
          placeholder={tf.command.placeholder}
          aria-label={tf.command.placeholder}
          onkeydown={onKeyDown}
        />
      </div>

      <div class="rp-command-list" role="listbox" aria-label={tf.command.title}>
        {#each filtered as action, index (action.id)}
          <button
            type="button"
            class="rp-command-item"
            class:is-active={index === activeIndex}
            disabled={action.disabled}
            role="option"
            aria-selected={index === activeIndex}
            onmouseenter={() => (activeIndex = index)}
            onclick={() => run(action)}
          >
            <span class="rp-command-label">{action.label}</span>
            {#if action.hint}<span class="rp-command-hint">{action.hint}</span>{/if}
          </button>
        {/each}
        {#if filtered.length === 0}
          <p class="rp-command-empty">{tf.command.empty}</p>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .rp-command-scrim {
    position: fixed;
    inset: 0;
    z-index: 200;
    background: rgba(0, 0, 0, 0.48);
  }

  .rp-command-wrap {
    position: fixed;
    inset: 0;
    z-index: 201;
    display: flex;
    justify-content: center;
    padding: min(14vh, 120px) 16px 16px;
    pointer-events: none;
  }

  .rp-command {
    width: min(560px, 100%);
    max-height: min(560px, calc(100vh - 160px));
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--glass-border-strong, var(--glass-border));
    border-radius: var(--ui-radius, 14px);
    background: var(--bg-primary);
    box-shadow: var(--glass-shadow, 0 24px 60px rgba(0, 0, 0, 0.55));
    pointer-events: auto;
  }

  .rp-command-search {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 14px;
    border-bottom: 1px solid var(--glass-border);
  }

  .rp-command-search :global(svg) {
    width: 16px;
    height: 16px;
    flex: none;
    color: var(--text-muted);
  }

  .rp-command-input {
    width: 100%;
    min-height: 48px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: 13px;
    outline: none;
  }

  .rp-command-input::placeholder {
    color: var(--text-muted);
  }

  .rp-command-list {
    min-height: 0;
    overflow-y: auto;
    scrollbar-gutter: stable;
    padding: 6px;
  }

  .rp-command-item {
    appearance: none;
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
    width: 100%;
    padding: 9px 10px;
    border: 0;
    border-radius: var(--ui-radius-sm, 9px);
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-ui);
    text-align: left;
    cursor: pointer;
  }

  .rp-command-item:hover,
  .rp-command-item.is-active {
    background: color-mix(in srgb, var(--accent) 10%, transparent);
    color: var(--text-primary);
  }

  .rp-command-item:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .rp-command-label {
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.35;
  }

  .rp-command-hint {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 9.5px;
    white-space: nowrap;
  }

  .rp-command-empty {
    margin: 0;
    padding: 18px 12px;
    color: var(--text-muted);
    font-size: 11.5px;
  }

  @media (prefers-reduced-motion: reduce) {
    .rp-command-item {
      transition: none;
    }
  }
</style>
