<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { Loader2, Minus, Plus, Search, X } from 'lucide-svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { searchBotbooruTags, searchChubTags } from '../../ipc';
  import type { TagSuggestion } from '../../types/contracts';

  let {
    source,
    includeTags = $bindable<string[]>([]),
    excludeTags = $bindable<string[]>([]),
    nsfw = false,
    onchange = null,
  }: {
    source: 'chub' | 'botbooru';
    includeTags?: string[];
    excludeTags?: string[];
    nsfw?: boolean;
    onchange?: (() => void) | null;
  } = $props();

  const SUGGESTION_LIMIT = 50;
  const suggestionCache = new Map<string, TagSuggestion[]>();

  function fetchTags(query: string, limit: number) {
    return source === 'chub'
      ? searchChubTags(query, limit)
      : searchBotbooruTags(query, limit, nsfw);
  }

  function cacheKey(queryKey: string): string {
    if (source === 'botbooru') return `${nsfw ? 'nsfw' : 'sfw'}:${queryKey}`;
    return `chub:${queryKey}`;
  }

  let mode = $state<'include' | 'exclude'>('include');
  let query = $state('');
  let suggestions = $state<TagSuggestion[]>([]);
  let loading = $state(false);
  let open = $state(false);
  let activeIndex = $state(-1);
  let inputEl = $state<HTMLInputElement | null>(null);
  let rootEl = $state<HTMLDivElement | null>(null);
  let listEl = $state<HTMLDivElement | null>(null);
  let pendingTimer: ReturnType<typeof setTimeout> | null = null;
  let requestSeq = 0;

  const totalSelected = $derived(includeTags.length + excludeTags.length);
  const text = $derived(
    source === 'chub'
      ? {
          include: i18n.t.gateway.chubTagInclude,
          exclude: i18n.t.gateway.chubTagExclude,
          includePh: i18n.t.gateway.chubTagIncludePh,
          excludePh: i18n.t.gateway.chubTagExcludePh,
          searching: i18n.t.gateway.chubTagsSearching,
          empty: i18n.t.gateway.chubTagsEmpty,
          clear: i18n.t.gateway.chubTagsClear,
          hint: i18n.t.gateway.chubTagsHint,
          remove: i18n.t.gateway.chubTagRemove,
        }
      : {
          include: i18n.t.gateway.botbooruTagInclude,
          exclude: i18n.t.gateway.botbooruTagExclude,
          includePh: i18n.t.gateway.botbooruTagIncludePh,
          excludePh: i18n.t.gateway.botbooruTagExcludePh,
          searching: i18n.t.gateway.botbooruTagsSearching,
          empty: i18n.t.gateway.botbooruTagsEmpty,
          clear: i18n.t.gateway.botbooruTagsClear,
          hint: i18n.t.gateway.botbooruTagsHint,
          remove: i18n.t.gateway.botbooruTagRemove,
        },
  );
  const placeholder = $derived(mode === 'include' ? text.includePh : text.excludePh);

  async function fetchSuggestions(queryKey: string, cacheId: string, seq: number) {
    try {
      const res = await fetchTags(queryKey, SUGGESTION_LIMIT);
      if (seq !== requestSeq) return;
      suggestionCache.set(cacheId, res);
      suggestions = res;
      activeIndex = -1;
    } catch {
      if (seq !== requestSeq) return;
      suggestions = [];
      activeIndex = -1;
    } finally {
      if (seq === requestSeq) loading = false;
    }
  }

  function scheduleLoad(immediate: boolean) {
    const queryKey = query.trim().toLowerCase();
    const cacheId = cacheKey(queryKey);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    requestSeq += 1;
    const seq = requestSeq;
    const cached = suggestionCache.get(cacheId);
    if (cached) {
      suggestions = cached;
      activeIndex = -1;
      loading = false;
      return;
    }
    loading = true;
    if (immediate) {
      void fetchSuggestions(queryKey, cacheId, seq);
      return;
    }
    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      void fetchSuggestions(queryKey, cacheId, seq);
    }, 220);
  }

  let lastNsfw: boolean | null = null;
  $effect(() => {
    if (nsfw === lastNsfw) return;
    lastNsfw = nsfw;
    suggestionCache.clear();
    suggestions = [];
    activeIndex = -1;
    if (open) scheduleLoad(true);
  });

  async function highlight(index: number) {
    activeIndex = index;
    await tick();
    const el = listEl?.querySelector<HTMLElement>(`[data-idx="${index}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }

  function addTag(raw: string) {
    const name = raw.trim().replace(/^[-~+]+\s*/, '').replace(/\s+/g, ' ');
    if (!name) return;
    const key = name.toLowerCase();
    const target = mode === 'include' ? includeTags : excludeTags;
    const other = mode === 'include' ? excludeTags : includeTags;
    const alreadyInTarget = target.some((t) => t.toLowerCase() === key);
    const removedFromOther = other.some((t) => t.toLowerCase() === key);
    const nextInclude = includeTags.filter((t) => t.toLowerCase() !== key);
    const nextExclude = excludeTags.filter((t) => t.toLowerCase() !== key);
    if (mode === 'include') nextInclude.push(name);
    else nextExclude.push(name);
    includeTags = nextInclude;
    excludeTags = nextExclude;
    query = '';
    open = false;
    activeIndex = -1;
    if (!alreadyInTarget || removedFromOther) onchange?.();
    inputEl?.focus();
  }

  function removeTag(tag: string, from: 'include' | 'exclude') {
    if (from === 'include') includeTags = includeTags.filter((t) => t !== tag);
    else excludeTags = excludeTags.filter((t) => t !== tag);
    onchange?.();
  }

  function clearAll() {
    if (includeTags.length === 0 && excludeTags.length === 0) return;
    includeTags = [];
    excludeTags = [];
    onchange?.();
  }

  function setMode(next: 'include' | 'exclude') {
    if (mode === next) return;
    mode = next;
    activeIndex = -1;
    inputEl?.focus();
  }

  function handleFocus() {
    open = true;
    scheduleLoad(true);
  }

  function handleInput() {
    open = true;
    activeIndex = -1;
    scheduleLoad(false);
  }

  function handleInputClick() {
    if (open) return;
    open = true;
    scheduleLoad(true);
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        open = true;
        scheduleLoad(true);
        return;
      }
      if (suggestions.length > 0) {
        const next = activeIndex < suggestions.length - 1 ? activeIndex + 1 : 0;
        void highlight(next);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (open && suggestions.length > 0) {
        const prev = activeIndex > 0 ? activeIndex - 1 : suggestions.length - 1;
        void highlight(prev);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (open && activeIndex >= 0 && suggestions[activeIndex]) {
        addTag(suggestions[activeIndex].name);
      } else {
        addTag(query);
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        open = false;
        activeIndex = -1;
      }
    } else if (e.key === 'Tab') {
      if (open && activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault();
        addTag(suggestions[activeIndex].name);
      }
    }
  }

  function handleWindowPointerDown(e: PointerEvent) {
    if (!open) return;
    const target = e.target as Node | null;
    if (rootEl && target && !rootEl.contains(target)) {
      open = false;
      activeIndex = -1;
    }
  }

  function handleFocusOut(e: FocusEvent) {
    if (!open) return;
    const next = e.relatedTarget as Node | null;
    if (next && rootEl?.contains(next)) return;
    open = false;
    activeIndex = -1;
  }

  function formatCount(value: number): string {
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}m`;
    if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
    return String(value);
  }

  onDestroy(() => {
    if (pendingTimer) clearTimeout(pendingTimer);
  });
</script>

<svelte:window onpointerdown={handleWindowPointerDown} />

<div class="flex flex-col gap-2.5" bind:this={rootEl} onfocusout={handleFocusOut}>
  <div class="flex flex-wrap items-center gap-2">
    <div class="seg inline-flex h-9 items-center p-0.5 shrink-0" role="group">
      <button
        type="button"
        aria-pressed={mode === 'include'}
        onclick={() => setMode('include')}
        class="seg-btn include h-8 px-3 text-xs font-medium flex items-center gap-1.5 cursor-pointer {mode === 'include' ? 'active' : ''}"
      >
        <span class="seg-icon flex items-center shrink-0"><Plus class="w-3.5 h-3.5" /></span>
        <span>{text.include}</span>
      </button>
      <button
        type="button"
        aria-pressed={mode === 'exclude'}
        onclick={() => setMode('exclude')}
        class="seg-btn exclude h-8 px-3 text-xs font-medium flex items-center gap-1.5 cursor-pointer {mode === 'exclude' ? 'active' : ''}"
      >
        <span class="seg-icon flex items-center shrink-0"><Minus class="w-3.5 h-3.5" /></span>
        <span>{text.exclude}</span>
      </button>
    </div>

    <div class="relative flex-1 min-w-[230px] max-w-lg">
      <div class="field h-9 flex items-center px-3">
        <span class="field-icon flex items-center shrink-0 mr-2"><Search class="w-3.5 h-3.5" /></span>
        <input
          bind:this={inputEl}
          bind:value={query}
          type="text"
          role="combobox"
          autocomplete="off"
          spellcheck="false"
          aria-expanded={open}
          aria-controls="tag-filter-suggestions"
          aria-autocomplete="list"
          aria-activedescendant={open && activeIndex >= 0 ? `tag-filter-opt-${activeIndex}` : undefined}
          {placeholder}
          onfocus={handleFocus}
          oninput={handleInput}
          onclick={handleInputClick}
          onkeydown={handleKeydown}
          class="tag-input w-full min-w-0 bg-transparent text-[13px] outline-none"
        />
        {#if loading}
          <span class="field-spinner flex items-center shrink-0 ml-1.5"><Loader2 class="w-3.5 h-3.5 animate-spin" /></span>
        {/if}
      </div>

      {#if open}
        <div
          id="tag-filter-suggestions"
          role="listbox"
          class="menu absolute left-0 right-0 top-full mt-1.5 z-50 overflow-hidden"
        >
          <div bind:this={listEl} class="max-h-64 overflow-y-auto p-1 flex flex-col gap-px">
            {#if loading && suggestions.length === 0}
              <div class="menu-empty px-3 py-6 text-center text-xs">
                {text.searching}
              </div>
            {:else if suggestions.length === 0}
              <div class="menu-empty px-3 py-6 text-center text-xs">
                {text.empty}
              </div>
            {:else}
              {#each suggestions as tag, i (tag.name)}
                {@const tagKey = tag.name.toLowerCase()}
                {@const inInclude = includeTags.some((t) => t.toLowerCase() === tagKey)}
                {@const inExclude = excludeTags.some((t) => t.toLowerCase() === tagKey)}
                <button
                  type="button"
                  id={`tag-filter-opt-${i}`}
                  data-idx={i}
                  role="option"
                  aria-selected={i === activeIndex}
                  onclick={() => addTag(tag.name)}
                  onmousedown={(e) => e.preventDefault()}
                  onmouseenter={() => { activeIndex = i; }}
                  class="menu-row w-full px-2.5 py-2 text-left text-[13px] flex items-center justify-between gap-3 cursor-pointer {i === activeIndex ? 'active' : ''}"
                >
                  <span class="flex items-center gap-2 min-w-0">
                    <span class="font-medium truncate">{tag.name}</span>
                    {#if tag.category}
                      <span class="tag-category shrink-0">{tag.category}</span>
                    {/if}
                    {#if inInclude}
                      <span class="mark-include flex items-center shrink-0"><Plus class="w-3 h-3" /></span>
                    {/if}
                    {#if inExclude}
                      <span class="mark-exclude flex items-center shrink-0"><Minus class="w-3 h-3" /></span>
                    {/if}
                  </span>
                  <span class="menu-count text-[11px] font-mono tabular-nums shrink-0">{formatCount(tag.project_count)}</span>
                </button>
              {/each}
            {/if}
          </div>
          <div class="menu-hint px-3 py-2 text-[11px] leading-snug">
            {text.hint}
          </div>
        </div>
      {/if}
    </div>

    {#if totalSelected > 0}
      <button
        type="button"
        onclick={clearAll}
        class="clear-btn h-9 px-2.5 text-xs font-medium cursor-pointer flex items-center gap-1.5 shrink-0"
      >
        <X class="w-3.5 h-3.5 shrink-0" />
        <span>{text.clear}</span>
      </button>
    {/if}
  </div>

  {#if totalSelected > 0}
    <div class="flex flex-wrap items-center gap-1.5">
      {#each includeTags as tag (tag)}
        <span class="chip inline-flex h-7 items-center gap-1.5 pl-2 pr-1 text-xs font-medium max-w-full">
          <span class="mark-include flex items-center shrink-0"><Plus class="w-3 h-3" /></span>
          <span class="max-w-[180px] truncate" title={tag}>{tag}</span>
          <button
            type="button"
            onclick={() => removeTag(tag, 'include')}
            aria-label={text.remove.replace('{name}', tag)}
            class="chip-close w-5 h-5 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X class="w-3 h-3" />
          </button>
        </span>
      {/each}
      {#each excludeTags as tag (tag)}
        <span class="chip inline-flex h-7 items-center gap-1.5 pl-2 pr-1 text-xs font-medium max-w-full">
          <span class="mark-exclude flex items-center shrink-0"><Minus class="w-3 h-3" /></span>
          <span class="max-w-[180px] truncate" title={tag}>{tag}</span>
          <button
            type="button"
            onclick={() => removeTag(tag, 'exclude')}
            aria-label={text.remove.replace('{name}', tag)}
            class="chip-close w-5 h-5 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X class="w-3 h-3" />
          </button>
        </span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .seg {
    background: var(--bg-secondary);
    border: 1px solid var(--glass-border);
    border-radius: calc(var(--ui-radius-sm) + 1px);
  }
  .seg-btn {
    border-radius: var(--ui-radius-sm);
    color: color-mix(in srgb, var(--text-primary) 48%, transparent);
    transition: color 0.15s ease, background-color 0.15s ease;
  }
  .seg-btn:hover {
    background: color-mix(in srgb, var(--text-primary) 5%, transparent);
    color: color-mix(in srgb, var(--text-primary) 82%, transparent);
  }
  .seg-btn.active {
    background: color-mix(in srgb, var(--bg-primary) 86%, var(--accent) 14%);
    color: var(--text-primary);
    box-shadow: inset 0 1px 0 color-mix(in srgb, var(--text-primary) 7%, transparent);
  }
  .seg-icon {
    color: color-mix(in srgb, var(--text-primary) 35%, transparent);
    transition: color 0.15s ease;
  }
  .seg-btn.active.include .seg-icon {
    color: var(--success);
  }
  .seg-btn.active.exclude .seg-icon {
    color: var(--danger);
  }
  .field {
    background: var(--bg-primary);
    border: 1px solid var(--glass-border);
    border-radius: calc(var(--ui-radius-sm) + 1px);
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }
  .field:focus-within {
    border-color: color-mix(in srgb, var(--accent) 60%, var(--glass-border));
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .field-icon,
  .field-spinner {
    color: var(--text-muted);
  }
  .tag-input {
    color: var(--text-primary);
  }
  .tag-input::placeholder {
    color: color-mix(in srgb, var(--text-primary) 35%, transparent);
  }
  .menu {
    background: var(--bg-secondary);
    border: 1px solid var(--glass-border-strong);
    border-radius: calc(var(--ui-radius-sm) + 2px);
    box-shadow: var(--glass-shadow);
  }
  .menu-row {
    border-radius: var(--ui-radius-sm);
    color: color-mix(in srgb, var(--text-primary) 72%, transparent);
    transition: color 0.1s ease, background-color 0.1s ease;
  }
  .menu-row:hover {
    background: color-mix(in srgb, var(--text-primary) 4%, transparent);
    color: var(--text-primary);
  }
  .menu-row.active {
    background: color-mix(in srgb, var(--text-primary) 8%, transparent);
    color: var(--text-primary);
  }
  .menu-empty,
  .menu-count {
    color: var(--text-muted);
  }
  .menu-hint {
    border-top: 1px solid var(--glass-border);
    background: color-mix(in srgb, var(--bg-primary) 30%, var(--bg-secondary));
    color: color-mix(in srgb, var(--text-primary) 40%, transparent);
  }
  .tag-category {
    font-size: 10px;
    line-height: 1;
    padding: 2px 5px;
    border-radius: calc(var(--ui-radius-sm) - 1px);
    background: color-mix(in srgb, var(--text-primary) 6%, transparent);
    color: var(--text-muted);
    font-weight: 500;
  }
  .mark-include {
    color: var(--success);
  }
  .mark-exclude {
    color: var(--danger);
  }
  .clear-btn {
    border-radius: var(--ui-radius-sm);
    color: var(--text-muted);
    transition: color 0.15s ease, background-color 0.15s ease;
  }
  .clear-btn:hover {
    background: color-mix(in srgb, var(--text-primary) 6%, transparent);
    color: var(--text-primary);
  }
  .chip {
    background: var(--bg-primary);
    border: 1px solid var(--glass-border);
    border-radius: calc(var(--ui-radius-sm) + 1px);
    color: var(--text-primary);
  }
  .chip-close {
    border-radius: calc(var(--ui-radius-sm) - 1px);
    color: color-mix(in srgb, var(--text-primary) 40%, transparent);
    transition: color 0.15s ease, background-color 0.15s ease;
  }
  .chip-close:hover {
    background: color-mix(in srgb, var(--text-primary) 10%, transparent);
    color: var(--text-primary);
  }
</style>
