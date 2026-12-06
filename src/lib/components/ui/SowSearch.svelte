<script lang="ts">
  import { Search, X } from 'lucide-svelte';
  import { i18n } from '../../i18n/translations.svelte';

  let {
    value = $bindable(''),
    placeholder = '',
    ariaLabel = '',
    disabled = false,
    class: cls = '',
    onsubmit = null,
    onclear = null,
    inputEl = $bindable(null),
  }: {
    value?: string;
    placeholder?: string;
    ariaLabel?: string;
    disabled?: boolean;
    class?: string;
    onsubmit?: (() => void) | null;
    onclear?: (() => void) | null;
    inputEl?: HTMLInputElement | null;
  } = $props();

  function clear() {
    value = '';
    onclear?.();
    inputEl?.focus();
  }
</script>

<div
  class="relative h-9 rounded-xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] focus-within:border-[var(--accent)] transition-colors flex items-center px-3 {cls}"
>
  <Search class="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 mr-2" />
  <input
    bind:this={inputEl}
    bind:value
    {placeholder}
    {disabled}
    aria-label={ariaLabel || placeholder}
    class="w-full min-w-0 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none font-medium"
    onkeydown={(e) => {
      if (e.key === 'Enter') onsubmit?.();
    }}
  />
  {#if value && !disabled}
    <button
      type="button"
      onclick={clear}
      aria-label={i18n.t.common.searchClear}
      class="shrink-0 ml-1 w-4 h-4 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/10 transition-colors cursor-pointer"
    >
      <X class="w-3 h-3" />
    </button>
  {/if}
</div>
