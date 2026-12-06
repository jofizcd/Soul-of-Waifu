<script lang="ts">
  import { tick } from 'svelte';
  import { Check, ChevronDown, Plus } from 'lucide-svelte';
  import SowSearch from '../../../ui/SowSearch.svelte';
  import StudioField from './StudioField.svelte';
  import { tooltip } from '../../../../utils/tooltip';
  import { addFacet, filterFacets, selectedFirst, toggleFacet } from '../../../../aistudio/facets';

  let {
    values = $bindable<string[]>([]),
    suggestions = [],
    label = '',
    hint = '',
    error = '',
    placeholder = '',
    searchPlaceholder = '',
    customPlaceholder = '',
    addLabel = '',
    emptyLabel = '',
    id = '',
    disabled = false,
    allowCustom = true,
    tooltipText = '',
    onchange = null,
  }: {
    values?: string[];
    suggestions?: readonly string[];
    label?: string;
    hint?: string;
    error?: string;
    placeholder?: string;
    searchPlaceholder?: string;
    customPlaceholder?: string;
    addLabel?: string;
    emptyLabel?: string;
    id?: string;
    disabled?: boolean;
    allowCustom?: boolean;
    tooltipText?: string;
    onchange?: ((values: string[]) => void) | null;
  } = $props();

  let open = $state(false);
  let query = $state('');
  let custom = $state('');
  let openOrder = $state<string[]>([]);
  let triggerEl = $state<HTMLButtonElement | null>(null);
  let menuEl = $state<HTMLDivElement | null>(null);
  let searchInputEl = $state<HTMLInputElement | null>(null);
  let menuStyle = $state({ left: '8px', top: '8px', width: '320px', maxHeight: '320px' });

  const selected = $derived(new Set(values));
  const ordered = $derived(open ? openOrder : selectedFirst(values, suggestions));
  const filtered = $derived(filterFacets(ordered, query));

  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return {
      destroy() {
        if (node.parentNode) node.parentNode.removeChild(node);
      },
    };
  }

  function updatePosition(): void {
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.min(420, Math.max(280, rect.width));
    const estimatedHeight = 320;
    const left = Math.max(8, Math.min(rect.left, viewportWidth - width - 8));
    const below = rect.bottom + 6;
    const top = below + estimatedHeight > viewportHeight - 8
      ? Math.max(8, rect.top - estimatedHeight - 6)
      : below;
    menuStyle = {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      maxHeight: `${Math.min(320, viewportHeight - top - 8)}px`,
    };
  }

  function commit(next: string[]): void {
    values = next;
    onchange?.(next);
  }

  function toggle(value: string): void {
    commit(toggleFacet(values, value));
  }

  function addCustom(): void {
    const next = addFacet(values, custom);
    if (next.length === values.length) return;
    const nextValue = custom.trim().replace(/^#/, '');
    if (nextValue && !openOrder.includes(nextValue)) openOrder = [...openOrder, nextValue];
    custom = '';
    commit(next);
  }

  async function show(): Promise<void> {
    if (disabled) return;
    openOrder = selectedFirst(values, suggestions);
    open = true;
    query = '';
    await tick();
    updatePosition();
    searchInputEl?.focus();
  }

  function hide(): void {
    open = false;
  }

  function onMenuKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || !menuEl) return;
    const focusable = Array.from(
      menuEl.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'),
    ).filter((element) => element.offsetParent !== null);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    }
  }

  $effect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuEl?.contains(target) || triggerEl?.contains(target)) return;
      hide();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide();
    };
    const onViewport = () => updatePosition();
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onViewport);
    window.addEventListener('scroll', onViewport, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onViewport);
      window.removeEventListener('scroll', onViewport, true);
    };
  });
</script>

<StudioField {label} {hint} {error} forId={id} tooltipText={tooltipText}>
  <button
    bind:this={triggerEl}
    {id}
    type="button"
    class="studio-facet-trigger"
    class:is-invalid={!!error}
    aria-haspopup="dialog"
    aria-expanded={open}
    aria-describedby={error && id ? `${id}-error` : hint && id ? `${id}-hint` : undefined}
    {disabled}
    onclick={() => (open ? hide() : show())}
  >
    <span class="studio-facet-summary" class:is-empty={values.length === 0}>
      {values.length > 0 ? values.join(' · ') : placeholder}
    </span>
    <span class="studio-facet-count">{values.length}</span>
    <ChevronDown class="w-3.5 h-3.5" />
  </button>
</StudioField>

{#if open}
  <div
    bind:this={menuEl}
    use:portal
    class="studio-facet-menu"
    role="dialog"
    tabindex="-1"
    aria-label={label || placeholder}
    onkeydown={onMenuKeyDown}
    style:left={menuStyle.left}
    style:top={menuStyle.top}
    style:width={menuStyle.width}
    style:max-height={menuStyle.maxHeight}
  >
    <div class="studio-facet-search">
      <SowSearch bind:value={query} placeholder={searchPlaceholder} bind:inputEl={searchInputEl} />
    </div>
    <div class="studio-facet-list">
      {#each filtered as item (item)}
        {@const isSelected = selected.has(item)}
        <button
          type="button"
          class="studio-facet-row"
          class:is-selected={isSelected}
          aria-pressed={isSelected}
          onclick={() => toggle(item)}
        >
          <span class="studio-facet-check">{#if isSelected}<Check class="w-3.5 h-3.5" />{/if}</span>
          <span class="studio-facet-name">{item}</span>
        </button>
      {/each}
      {#if filtered.length === 0}
        <p class="studio-facet-empty">{emptyLabel}</p>
      {/if}
    </div>
    {#if allowCustom}
      <div class="studio-facet-custom">
        <input
          type="text"
          class="studio-control"
          placeholder={customPlaceholder}
          bind:value={custom}
          onkeydown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              addCustom();
            }
          }}
        />
        <button
          type="button"
          class="studio-facet-add"
          aria-label={addLabel || customPlaceholder}
          use:tooltip={{ text: addLabel || customPlaceholder, position: 'top' }}
          disabled={!custom.trim()}
          onclick={addCustom}
        >
          <Plus class="w-4 h-4" />
        </button>
      </div>
    {/if}
  </div>
{/if}

<style>
  .studio-facet-trigger {
    width: 100%;
    min-height: 36px;
    padding: 7px 10px;
    display: flex;
    align-items: center;
    gap: 8px;
    border: 1px solid var(--glass-border);
    border-radius: var(--ui-radius-sm, 9px);
    background: color-mix(in srgb, var(--surface-glass-card) 72%, transparent);
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: 12.5px;
    text-align: left;
    cursor: pointer;
    transition:
      border-color 140ms ease,
      background-color 140ms ease,
      box-shadow 140ms ease;
  }

  .studio-facet-trigger:hover:not(:disabled) {
    border-color: var(--glass-border-strong, var(--glass-border));
  }

  .studio-facet-trigger:focus-visible {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 18%, transparent);
  }

  .studio-facet-trigger.is-invalid {
    border-color: var(--danger);
  }

  .studio-facet-trigger:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .studio-facet-summary {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .studio-facet-summary.is-empty {
    color: var(--text-muted);
  }

  .studio-facet-count {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
  }

  .studio-facet-menu {
    position: fixed;
    z-index: 9998;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    border: 1px solid var(--glass-border-strong, var(--glass-border));
    border-radius: var(--ui-radius, 12px);
    background: var(--bg-secondary, var(--surface-glass));
    box-shadow: var(--glass-shadow, 0 18px 48px rgba(0, 0, 0, 0.45));
    overflow: hidden;
  }

  .studio-facet-search {
    flex: none;
  }

  .studio-facet-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .studio-facet-row {
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    min-height: 32px;
    padding: 5px 7px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-ui);
    font-size: 12.5px;
    text-align: left;
    cursor: pointer;
  }

  .studio-facet-row:hover {
    background: var(--surface-glass-hover);
    color: var(--text-primary);
  }

  .studio-facet-row.is-selected {
    color: var(--text-primary);
  }

  .studio-facet-check {
    width: 16px;
    height: 16px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--glass-border);
    border-radius: 4px;
    color: var(--accent-foreground);
    flex: none;
  }

  .studio-facet-row.is-selected .studio-facet-check {
    background: var(--accent);
    border-color: var(--accent);
  }

  .studio-facet-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .studio-facet-empty {
    margin: 0;
    padding: 10px 7px;
    color: var(--text-muted);
    font-size: 11.5px;
    line-height: 1.45;
  }

  .studio-facet-custom {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: none;
    padding-top: 8px;
    border-top: 1px solid var(--glass-border);
  }

  .studio-facet-add {
    width: 36px;
    height: 36px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    border: 1px solid var(--glass-border);
    border-radius: var(--ui-radius-sm, 9px);
    background: var(--surface-glass-card);
    color: var(--text-primary);
    cursor: pointer;
  }

  .studio-facet-add:hover:not(:disabled) {
    border-color: var(--accent);
    color: var(--accent-bright, var(--accent));
  }

  .studio-facet-add:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
</style>
