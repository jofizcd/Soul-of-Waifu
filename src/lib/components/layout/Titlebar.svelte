<script lang="ts">
  import { onMount } from 'svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { theme, WINDOW_THEMES } from '../../stores/theme.svelte';
  import { nav } from '../../stores/navigation.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { appLogger } from '../../utils/logger';
  import { updater } from '../../stores/updater.svelte';
  import { commandPalette } from '../../stores/command-palette.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import NoelLights from '../common/NoelLights.svelte';
  import { Snowflake, Minus, Square, Copy, X, Globe, Palette, PanelLeft, Sun, Search, FileText, Check, SlidersHorizontal } from 'lucide-svelte';
  let isMaximized = $state(false);
  let themePanelOpen = $state(false);
  let themeBtnEl = $state<HTMLButtonElement | null>(null);
  let themePanelEl = $state<HTMLDivElement | null>(null);
  onMount(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void (async () => {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        const win = getCurrentWindow();
        isMaximized = await win.isMaximized();
        const stop = await win.onResized(async () => {
          if (disposed) return;
          try {
            isMaximized = await win.isMaximized();
          } catch {}
        });
        if (disposed) {
          try {
            const r = (stop as any)?.();
            if (r && typeof r.catch === 'function') await r.catch(() => {});
          } catch {}
        }
        else unlisten = stop;
      } catch {}
    })();
    return () => {
      disposed = true;
      try {
        const r = (unlisten as any)?.();
        if (r && typeof r.catch === 'function') r.catch(() => {});
      } catch {}
      unlisten = null;
    };
  });
  async function handleMinimize() {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().minimize();
    } catch (err) {
      appLogger.debug('Titlebar', `Minimize window: ${String((err as Error)?.message || err)}`);
    }
  }
  async function handleMaximize() {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const win = getCurrentWindow();
      await win.toggleMaximize();
      isMaximized = await win.isMaximized();
    } catch (err) {
      appLogger.debug('Titlebar', `Toggle maximize: ${String((err as Error)?.message || err)}`);
    }
  }
  async function handleClose() {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().close();
    } catch (err) {
      appLogger.debug('Titlebar', `Close window: ${String((err as Error)?.message || err)}`);
    }
  }
  function toggleThemePanel() {
    themePanelOpen = !themePanelOpen;
  }
  function handleWindowPointerDown(e: PointerEvent) {
    if (!themePanelOpen) return;
    const target = e.target as Node | null;
    if (target && (themeBtnEl?.contains(target) || themePanelEl?.contains(target))) return;
    themePanelOpen = false;
  }
  function handleWindowKeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !themePanelOpen) return;
    e.preventDefault();
    themePanelOpen = false;
  }
  function openThemeSettings() {
    nav.pendingAppearanceTab = 'windows';
    nav.openSettings('appearance');
    themePanelOpen = false;
  }
  function handleLanguageToggle() {
    settingsStore.setProgramLanguage(
      settingsStore.system.programLanguage === 'English' ? 'Russian' : 'English'
    );
  }
</script>
<svelte:window onpointerdown={handleWindowPointerDown} onkeydown={handleWindowKeydown} />
<header 
  class="relative h-[var(--titlebar-height)] select-none flex items-center justify-between px-3 bg-[var(--surface-glass)] backdrop-blur-md border-b border-[var(--glass-border)] z-50 transition-colors duration-200"
  data-tauri-drag-region
>
  <div class="flex items-center gap-2 select-none" data-tauri-drag-region>
    <button
      onclick={() => nav.cycleSidebar()}
      aria-label={i18n.t.titlebar.sidebar.toggleSidebar}
      use:tooltip={{ text: i18n.t.titlebar.sidebar.toggleSidebar, position: 'bottom' }}
      class="pointer-events-auto w-7 h-6 rounded flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10 transition-colors cursor-pointer"
    >
      <PanelLeft class="w-3.5 h-3.5" />
    </button>
    <div class="flex items-center gap-2 pointer-events-none select-none" data-tauri-drag-region>
      <span class="text-[11px] font-bold tracking-wider text-white/90 uppercase translate-y-[0.5px]">
        Soul of Waifu
      </span>
      <span class="text-[10.5px] font-mono font-medium text-[var(--accent)] tracking-normal translate-y-[0.5px]">
        {i18n.t.titlebar.version}
      </span>
      <span class="text-white/25 text-[10px] select-none font-light">/</span>
      <span class="flex items-center gap-1.5 text-[10.5px] font-medium text-white/45 tracking-wide">
        {#if theme.currentThemeId === 'noel'}
          <Snowflake class="size-3.5 text-[#b8f5e5]" />
        {:else}
          <Sun class="w-3.5 h-3.5 text-amber-300 shrink-0 animate-spin" style="animation-duration: 25s;" />
        {/if}
        <span>{i18n.t.titlebar.tagline}</span>
      </span>
    </div>
  </div>
  {#if theme.currentThemeId === 'noel'}
    <div class="flex flex-1 self-stretch min-w-0 mx-4 overflow-hidden" data-tauri-drag-region>
      <NoelLights />
    </div>
  {/if}
  <div class="flex items-center gap-0.5">
    <button
      onclick={() => dialogStore.openModal('logs')}
      aria-label={i18n.t.titlebar.logs}
      use:tooltip={{ text: i18n.t.titlebar.logs, position: 'bottom' }}
      class="w-7 h-6 rounded flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5 transition-all cursor-pointer"
    >
      <FileText class="w-3.5 h-3.5 text-[var(--accent)]" />
    </button>
    <button
      onclick={() => commandPalette.show()}
      aria-label={i18n.t.commandPalette.openAria}
      use:tooltip={{ text: `${i18n.t.commandPalette.openAria} · Ctrl+F`, position: 'bottom' }}
      class="h-6 pl-1 pr-1.5 rounded flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5 transition-all cursor-pointer"
    >
      <Search class="w-3.5 h-3.5 text-[var(--accent)]" />
      <kbd class="inline-flex items-center px-1 rounded border border-white/15 bg-white/5 text-[9px] font-mono text-white/40 leading-4">
        Ctrl+F
      </kbd>
    </button>
    {#if updater.state === 'available' || updater.state === 'ready'}
      <button
        onclick={() => nav.openSettings('support')}
        aria-label={i18n.t.titlebar.updateAvailable}
        use:tooltip={{ text: i18n.t.titlebar.updateAvailable, position: 'bottom' }}
        class="h-6 px-1.5 rounded flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 hover:text-emerald-200 hover:bg-emerald-500/10 transition-all cursor-pointer"
      >
        <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
        <span class="font-mono lowercase">{updater.info?.availableVersion ?? i18n.t.titlebar.updateAvailable}</span>
      </button>
    {/if}
    <div class="w-[1px] h-4 bg-[var(--glass-border)] mx-1"></div>
    <button
      bind:this={themeBtnEl}
      type="button"
      onclick={toggleThemePanel}
      aria-label={i18n.t.titlebar.theme}
      aria-haspopup="dialog"
      aria-expanded={themePanelOpen}
      use:tooltip={{ text: `${i18n.t.titlebar.theme}: ${theme.currentWindowTheme.name}`, position: 'bottom' }}
      class="w-7 h-6 rounded flex items-center justify-center transition-all cursor-pointer
             {themePanelOpen
               ? 'text-[var(--text-primary)] bg-white/10'
               : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5'}"
    >
      <Palette class="w-3.5 h-3.5 text-[var(--accent)]" />
    </button>
    <button
      onclick={handleLanguageToggle}
      aria-label={i18n.t.titlebar.language}
      use:tooltip={{
        text: `${i18n.t.titlebar.language}: ${i18n.pick(i18n.t.settings.languageControl.russian, i18n.t.settings.languageControl.english)}`,
        position: 'bottom'
      }}
      class="h-6 px-1.5 rounded flex items-center gap-1 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5 transition-all cursor-pointer uppercase"
    >
      <Globe class="w-3.5 h-3.5 text-[var(--accent)]" />
      <span>{i18n.currentLanguage}</span>
    </button>
    <div class="w-[1px] h-4 bg-[var(--glass-border)] mx-1"></div>
    <div class="flex items-center gap-0.5">
      <button
        onclick={handleMinimize}
        aria-label={i18n.t.titlebar.minimize}
        use:tooltip={{ text: i18n.t.titlebar.minimize, position: 'bottom' }}
        class="w-7 h-6 rounded flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10 transition-colors cursor-pointer"
      >
        <Minus class="w-3.5 h-3.5" />
      </button>
      <button
        onclick={handleMaximize}
        aria-label={isMaximized ? i18n.t.titlebar.restore : i18n.t.titlebar.maximize}
        use:tooltip={{
          text: isMaximized ? i18n.t.titlebar.restore : i18n.t.titlebar.maximize,
          position: 'bottom'
        }}
        class="w-7 h-6 rounded flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10 transition-colors cursor-pointer"
      >
        {#if isMaximized}
          <Copy class="w-3.5 h-3.5 -scale-x-100" />
        {:else}
          <Square class="w-3 h-3" />
        {/if}
      </button>
      <button
        onclick={handleClose}
        aria-label={i18n.t.titlebar.close}
        use:tooltip={{ text: i18n.t.titlebar.close, position: 'bottom' }}
        class="w-7 h-6 rounded flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-rose-600 transition-colors cursor-pointer"
      >
        <X class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
  {#if themePanelOpen}
    <div
      bind:this={themePanelEl}
      role="dialog"
      aria-label={i18n.t.titlebar.themePanelTitle}
      transition:fly={{ y: -6, duration: 160, easing: cubicOut }}
      class="theme-panel absolute right-2 top-[calc(100%+4px)] z-[70] w-[520px] max-w-[calc(100vw-16px)] flex flex-col overflow-hidden rounded-[var(--ui-radius)] border border-[var(--glass-border-strong)] bg-[var(--bg-secondary)] shadow-[var(--glass-shadow)] text-[var(--text-primary)]"
    >
      <div class="flex items-center justify-between gap-3 px-3.5 py-3 border-b border-[var(--glass-border)]">
        <div class="flex items-center gap-2 min-w-0">
          <Palette class="w-4 h-4 text-[var(--accent)] shrink-0" />
          <div class="flex flex-col min-w-0">
            <span class="theme-panel-title">{i18n.t.titlebar.themePanelTitle}</span>
            <span class="theme-panel-sub truncate">
              {i18n.t.titlebar.themePanelCurrent.replace('{name}', theme.currentWindowTheme.name)}
            </span>
          </div>
        </div>
        <button
          type="button"
          onclick={() => (themePanelOpen = false)}
          aria-label={i18n.t.common.close}
          class="theme-panel-close w-6 h-6 rounded-md flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          <X class="w-3.5 h-3.5" />
        </button>
      </div>
      <div class="theme-panel-grid p-2.5 grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[min(62vh,520px)] overflow-y-auto">
        {#each WINDOW_THEMES as wt (wt.id)}
          {@const isSel = theme.currentThemeId === wt.id}
          {@const [r1, g1, b1] = wt.bgPrimary.split(',')}
          {@const [r2, g2, b2] = wt.bgSecondary.split(',')}
          {@const catLabel = i18n.t.settings.appearance.windows.categories[wt.category]}
          <button
            type="button"
            onclick={() => theme.setWindowTheme(wt.id)}
            aria-pressed={isSel}
            title={wt.name}
            class="theme-tile flex items-center gap-2.5 p-2 text-left cursor-pointer min-w-0 {isSel ? 'active' : ''}"
          >
            <span class="theme-swatch shrink-0" style="background: linear-gradient(135deg, rgb({r1},{g1},{b1}) 0%, rgb({r2},{g2},{b2}) 100%);">
              <span class="theme-swatch-side" style="background-color: {wt.sidebarAccent};"></span>
              <span class="theme-swatch-accent" style="background-color: {wt.accent};"></span>
            </span>
            <span class="flex flex-col min-w-0 flex-1">
              <span class="theme-tile-name truncate">{wt.name.split(' (')[0]}</span>
              <span class="theme-tile-cat truncate">{catLabel}</span>
            </span>
            {#if isSel}
              <Check class="w-3.5 h-3.5 shrink-0" style="color: var(--accent-bright);" />
            {/if}
          </button>
        {/each}
      </div>
      <div class="flex items-center justify-end px-3 py-2 border-t border-[var(--glass-border)]">
        <button type="button" onclick={openThemeSettings} class="theme-settings-link">
          <SlidersHorizontal class="w-3.5 h-3.5" />
          <span>{i18n.t.titlebar.themePanelSettings}</span>
        </button>
      </div>
    </div>
  {/if}
</header>

<style>
  .theme-panel {
    font-family: var(--font-ui);
  }
  .theme-panel-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-primary);
  }
  .theme-panel-sub {
    font-size: 10px;
    color: var(--text-muted);
  }
  .theme-panel-close {
    color: var(--text-muted);
  }
  .theme-panel-close:hover {
    color: var(--text-primary);
    background: color-mix(in srgb, var(--text-primary) 10%, transparent);
  }
  .theme-tile {
    border: 1px solid var(--glass-border);
    border-radius: calc(var(--ui-radius-sm) + 1px);
    background: var(--bg-primary);
    color: var(--text-primary);
    transition: border-color 0.15s ease, background-color 0.15s ease;
  }
  .theme-tile:hover {
    border-color: var(--glass-border-strong);
    background: color-mix(in srgb, var(--bg-primary) 88%, var(--text-primary) 12%);
  }
  .theme-tile.active {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--bg-primary) 86%, var(--accent) 14%);
  }
  .theme-swatch {
    position: relative;
    display: block;
    width: 42px;
    height: 30px;
    border-radius: calc(var(--ui-radius-sm) - 1px);
    overflow: hidden;
    border: 1px solid color-mix(in srgb, var(--text-primary) 14%, transparent);
  }
  .theme-swatch-side {
    position: absolute;
    left: 4px;
    top: 4px;
    bottom: 4px;
    width: 4px;
    border-radius: 2px;
    opacity: 0.9;
  }
  .theme-swatch-accent {
    position: absolute;
    right: 4px;
    bottom: 4px;
    width: 14px;
    height: 6px;
    border-radius: 2px;
    opacity: 0.9;
  }
  .theme-tile-name {
    font-size: 11px;
    font-weight: 600;
    color: var(--text-primary);
  }
  .theme-tile-cat {
    font-size: 9.5px;
    color: var(--text-muted);
  }
  .theme-settings-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    border-radius: var(--ui-radius-sm);
    color: var(--text-muted);
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    transition: color 0.15s ease, background-color 0.15s ease;
  }
  .theme-settings-link:hover {
    color: var(--text-primary);
    background: color-mix(in srgb, var(--text-primary) 6%, transparent);
  }
</style>
