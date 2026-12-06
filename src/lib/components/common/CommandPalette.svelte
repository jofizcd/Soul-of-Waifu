<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { i18n } from '../../i18n/translations.svelte';
  import { nav, type NavTab } from '../../stores/navigation.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { commandPalette } from '../../stores/command-palette.svelte';
  import { isTopModal, pushModal } from '../common/modalStack.svelte';
  import { buildCommandCatalog } from '../../utils/command-catalog';
  import { searchCommands, splitHighlight, type CommandEntry } from '../../utils/command-search';
  import { commandIcon } from '../../utils/command-icons';
  import { Search, Star } from 'lucide-svelte';

  const t = $derived(i18n.t.commandPalette);

  let open = $derived(commandPalette.open);
  let query = $state('');
  let active = $state(0);
  let inputEl: HTMLInputElement | null = $state(null);
  let listEl: HTMLDivElement | null = $state(null);
  const paletteId = Symbol('command-palette');
  $effect(() => {
    if (!open) return;
    const release = pushModal(paletteId);
    return () => release();
  });

  
  function pop(_node: HTMLElement, { duration = 220 } = {}) {
    return {
      duration,
      easing: cubicOut,
      css: (v: number) => `opacity:${v};transform:translateY(${(1 - v) * -12}px) scale(${0.97 + 0.03 * v});`,
    };
  }

  const catalog = $derived(
    buildCommandCatalog({
      nav: {
        hub: i18n.t.nav.hub,
        chat: i18n.t.nav.chat,
        lounge: i18n.t.nav.lounge,
        stage: i18n.t.nav.stage,
        create: i18n.t.nav.create,
        gateway: i18n.t.nav.gateway,
        models: i18n.t.nav.models,
        settings: i18n.t.nav.settings,
      },
      workshop: {
        character: i18n.t.creator.characterTitle,
        studio: i18n.t.creator.studioTitle,
        personas: i18n.t.creator.personasTitle,
        prompts: i18n.t.creator.promptsTitle,
        lorebooks: i18n.t.creator.lorebooksTitle,
        imagegen: i18n.t.creator.imagegenTitle,
        discord: i18n.t.creator.discordTitle,
        companion: i18n.t.creator.companionTitle,
        sowlive: i18n.t.creator.sowliveTitle,
      },
      sowlive: {
        editor: i18n.t.creator.sowliveStudioTab,
        preview: i18n.t.creator.sowlivePlayerTab,
        models: i18n.t.creator.sowliveGalleryTab,
      },
      settings: {
        system: i18n.t.settings.systemUi,
        api: i18n.t.settings.apiProviders,
        llm: i18n.t.settings.localLlm,
        tools: i18n.t.settings.toolCalling,
        modules: i18n.t.settings.sowModules,
        appearance: i18n.t.settings.appearanceTitle,
        backup: i18n.t.settings.backupTitle,
        support: i18n.t.settings.supportTitle,
      },
      settingsDeep: {
        webServer: i18n.t.settings.modules.webServer.title,
        ambient: i18n.t.settings.modules.ambient.header,
        cognitive: i18n.t.settings.modules.cognitive.header,
        theme: i18n.t.settings.appearance.toasts.themeTitle,
        chatStyle: i18n.t.settings.appearance.chat.bubblesTitle,
      },
    }),
  );

  const available = $derived(catalog.filter((entry) =>
    entry.id !== 'nav.lounge' || settingsStore.modules?.enableLounge !== false));
  const searchable = $derived(available.filter((entry) => entry.group !== 'nav'));
  const byId = $derived(new Map(available.map((entry) => [entry.id, entry])));
  const searching = $derived(query.trim().length > 0);
  const pinned = $derived(commandPalette.pinned.flatMap((id) => byId.get(id) ?? []));
  const recent = $derived(commandPalette.recent.flatMap((id) =>
    commandPalette.pinned.includes(id) ? [] : byId.get(id) ?? []));
  const quick = $derived(searchable.slice(0, 8).filter((entry) =>
    !pinned.includes(entry) && !recent.includes(entry)));
  const results = $derived(searching
    ? searchCommands(searchable, query, 16).map(({ entry }) => ({ entry, section: 'results' }))
    : [
        ...pinned.map((entry) => ({ entry, section: 'pinned' })),
        ...recent.map((entry) => ({ entry, section: 'recent' })),
        ...quick.map((entry) => ({ entry, section: 'quick' })),
      ]);
  const sectionTitles = $derived({
    results: t.resultsTitle,
    pinned: t.pinnedTitle,
    recent: t.recentTitle,
    quick: t.quickTitle,
  });

  $effect(() => {
    const id = 'nav.' + nav.activeTab;
    untrack(() => {
      if (byId.has(id)) commandPalette.visit(id);
    });
  });

  function openPalette() {
    commandPalette.show();
  }

  function close() {
    commandPalette.hide();
    query = '';
    active = 0;
  }

  
  
  $effect(() => {
    if (!commandPalette.open) return;
    query = '';
    active = 0;
    void tick().then(() => inputEl?.focus());
  });

  function move(delta: number) {
    if (results.length === 0) return;
    active = (active + delta + results.length) % results.length;
  }

  function run(entry: CommandEntry | undefined) {
    if (!entry) return;
    const target = entry.target;
    commandPalette.visit(entry.id);
    close();
    if (target.type === 'tab') {
      nav.setTab(target.tab as NavTab);
    } else if (target.type === 'workshop') {
      nav.openCreatorView(target.view);
    } else if (target.type === 'sowlive') {
      nav.openSoWLiveTab(target.tab);
    } else {
      nav.openSettings(target.tab);
      if (target.subtab) nav.pendingAppearanceTab = target.subtab;
      if (target.anchor) scrollToAnchor(target.anchor);
    }
  }

  
  function scrollToAnchor(anchor: string) {
    let tries = 0;
    const attempt = () => {
      if (typeof document === 'undefined') return;
      const el = document.querySelector<HTMLElement>(`[data-cmd-anchor="${anchor}"]`);
      if (!el) {
        if (tries++ < 40) setTimeout(attempt, 50);
        return;
      }
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      
      el.classList.remove('cmd-anchor-pulse');
      void el.offsetWidth;
      el.classList.add('cmd-anchor-pulse');
      setTimeout(() => el.classList.remove('cmd-anchor-pulse'), 3000);
    };
    setTimeout(attempt, 60);
  }

  function onKeydown(e: KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    
    const isFind = e.code === 'KeyF' || e.key.toLowerCase() === 'f';
    if (mod && !e.shiftKey && !e.altKey && isFind) {
      e.preventDefault();
      if (open) {
        
        inputEl?.focus();
        inputEl?.select();
      } else {
        openPalette();
      }
      return;
    }
    if (!open || !isTopModal(paletteId)) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      move(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      move(-1);
    } else if (e.key === 'Enter') {
      if (e.target !== inputEl) return;
      e.preventDefault();
      run(results[active]?.entry);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (e.target === inputEl) {
        const row = listEl?.querySelector<HTMLElement>('[data-active="true"]');
        row?.querySelector<HTMLButtonElement>('[data-pin]')?.focus();
      } else {
        inputEl?.focus();
      }
    }
  }

  $effect(() => {
    if (results.length === 0) {
      if (active !== 0) active = 0;
      return;
    }
    if (active >= results.length) active = 0;
  });

  $effect(() => {
    if (!open) return;
    void active;
    const row = listEl?.querySelector<HTMLElement>('[data-active="true"]');
    row?.scrollIntoView({ block: 'nearest' });
  });
</script>

<svelte:window onkeydown={onKeydown} />

{#if open}
  <div
    class="fixed inset-0 z-[220] flex items-start justify-center pt-[12vh] px-4"
    role="presentation"
  >
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="absolute inset-0 bg-black/55 backdrop-blur-[3px]" onclick={close} transition:fade={{ duration: 170 }}></div>
    <div
      class="relative w-full max-w-2xl rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      aria-label={t.openAria}
      in:pop={{ duration: 240 }}
      out:pop={{ duration: 140 }}
    >
      <div class="px-4 pt-3.5 pb-2">
        <p class="text-[13px] font-bold text-white/95 leading-none">{t.title}</p>
        <p class="text-[11px] text-white/45 mt-1.5 leading-snug">{t.subtitle}</p>
      </div>
      <div class="flex items-center gap-3 px-4 h-12 border-y border-[var(--glass-border)] bg-black/25">
        <Search class="w-4 h-4 text-[var(--accent)] shrink-0" />
        <input
          bind:this={inputEl}
          bind:value={query}
          oninput={() => (active = 0)}
          placeholder={t.placeholder}
          class="flex-1 min-w-0 h-full bg-transparent outline-none text-sm font-medium text-white placeholder:text-white/35"
          aria-autocomplete="list"
          spellcheck="false"
          autocomplete="off"
        />
        <kbd class="hidden sm:inline-flex items-center h-6 px-1.5 rounded-md border border-white/15 bg-white/5 text-[10px] font-mono text-white/50 shrink-0">
          Esc
        </kbd>
      </div>

      <div bind:this={listEl} class="max-h-[52vh] overflow-y-auto sow-scroll py-1.5">
        {#if results.length === 0}
          <div class="px-5 py-8 text-center">
            <p class="text-sm font-bold text-white/85">{t.noResults}</p>
            <p class="mt-1 text-xs text-white/45 leading-relaxed">{t.noResultsHint}</p>
          </div>
        {:else}
          {#each results as hit, i (hit.entry.id)}
            {@const entry = hit.entry}
            {@const Icon = commandIcon(entry.icon)}
            {@const isPinned = commandPalette.pinned.includes(entry.id)}
            {#if i === 0 || results[i - 1].section !== hit.section}
              <p class="px-4 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-white/40">
                {sectionTitles[hit.section as keyof typeof sectionTitles]}
              </p>
            {/if}
            <div
              data-active={i === active}
              class="mx-1.5 my-0.5 flex items-center rounded-xl border
                {i === active ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)]' : 'border-transparent hover:bg-white/[0.05]'}"
            >
            <button
              type="button"
              tabindex="-1"
              onmouseenter={() => (active = i)}
              onclick={() => run(entry)}
              class="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left cursor-pointer"
            >
              <span
                class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border
                  {i === active ? 'bg-[var(--accent)]/15 border-[var(--accent-glow)]' : 'bg-white/[0.04] border-white/10'}"
              >
                <Icon class="w-4 h-4 {i === active ? 'text-[var(--accent-bright)]' : 'text-white/55'}" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block text-[13px] font-semibold text-white/90 truncate">
                  {#each splitHighlight(entry.title, query) as part}
                    {#if part.match}<span class="text-[var(--accent-bright)]">{part.text}</span>{:else}{part.text}{/if}
                  {/each}
                </span>
                {#if entry.subtitle}
                  <span class="block text-[11px] text-white/40 truncate">{entry.subtitle}</span>
                {/if}
              </span>
              {#if searching}
                <span class="text-[10px] font-bold uppercase tracking-wider text-white/25 shrink-0">
                  {t.groups[entry.group]}
                </span>
              {/if}
            </button>
            <button
              type="button"
              data-pin
              aria-pressed={isPinned}
              aria-label={`${isPinned ? t.unpin : t.pin} ${entry.title}`}
              title={isPinned ? t.unpin : t.pin}
              onclick={() => { commandPalette.togglePin(entry.id); inputEl?.focus(); }}
              class="mr-2 grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-amber-400/10 focus-visible:outline focus-visible:outline-amber-300 {isPinned ? 'text-amber-300' : 'text-white/45 hover:text-amber-300'}"
            >
              <Star class="size-4 {isPinned ? 'fill-current' : ''}" />
            </button>
            </div>
          {/each}
        {/if}
      </div>

      <div class="flex items-center gap-4 px-4 h-9 border-t border-[var(--glass-border)] bg-black/25 text-[10px] text-white/40 select-none">
        <span class="flex items-center gap-1">
          <kbd class="px-1 py-0.5 rounded border border-white/15 bg-white/5 font-mono">↑</kbd>
          <kbd class="px-1 py-0.5 rounded border border-white/15 bg-white/5 font-mono">↓</kbd>
          {t.navigateHint}
        </span>
        <span class="flex items-center gap-1">
          <kbd class="px-1 py-0.5 rounded border border-white/15 bg-white/5 font-mono">↵</kbd>
          {t.openHint}
        </span>
        <span class="flex items-center gap-1">
          <kbd class="px-1 py-0.5 rounded border border-white/15 bg-white/5 font-mono">Esc</kbd>
          {t.closeHint}
        </span>
      </div>
    </div>
  </div>
{/if}

<style>
  
  :global(.cmd-anchor-pulse) {
    --cmd-pulse-strong: color-mix(in srgb, var(--accent) 70%, transparent);
    --cmd-pulse-soft: color-mix(in srgb, var(--accent) 34%, transparent);
    --cmd-pulse-clear: color-mix(in srgb, var(--accent) 0%, transparent);
    border-radius: 18px;
    
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent) 40%, transparent);
    animation: cmd-anchor-pulse 900ms cubic-bezier(0.22, 1, 0.36, 1) 3;
    animation-fill-mode: forwards;
    will-change: box-shadow;
  }

  @keyframes cmd-anchor-pulse {
    0% {
      box-shadow:
        0 0 0 0 var(--cmd-pulse-strong),
        0 0 16px 2px var(--cmd-pulse-soft);
    }
    70% {
      box-shadow:
        0 0 0 7px var(--cmd-pulse-clear),
        0 0 30px 9px var(--cmd-pulse-clear);
    }
    100% {
      box-shadow:
        0 0 0 10px var(--cmd-pulse-clear),
        0 0 0 0 var(--cmd-pulse-clear);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    :global(.cmd-anchor-pulse) {
      animation: none;
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 60%, transparent);
    }
  }
</style>
