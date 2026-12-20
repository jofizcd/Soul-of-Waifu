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
  import NoelLights from '../common/NoelLights.svelte';
  import { Snowflake, Minus, Square, Copy, X, Globe, Palette, PanelLeft, Sun, Search, FileText } from 'lucide-svelte';
  let isMaximized = $state(false);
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
  function cycleTheme() {
    const curIdx = WINDOW_THEMES.findIndex(t => t.id === theme.currentThemeId);
    const nextIdx = (curIdx + 1) % WINDOW_THEMES.length;
    theme.setWindowTheme(WINDOW_THEMES[nextIdx].id);
  }
  function handleLanguageToggle() {
    settingsStore.setProgramLanguage(
      settingsStore.system.programLanguage === 'English' ? 'Russian' : 'English'
    );
  }
</script>
<header 
  class="h-[var(--titlebar-height)] select-none flex items-center justify-between px-3 bg-[var(--surface-glass)] backdrop-blur-md border-b border-[var(--glass-border)] z-50 transition-colors duration-200"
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
      onclick={cycleTheme}
      aria-label={i18n.t.titlebar.theme}
      use:tooltip={{ text: `${i18n.t.titlebar.theme}: ${theme.currentWindowTheme.name}`, position: 'bottom' }}
      class="w-7 h-6 rounded flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5 transition-all cursor-pointer"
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
</header>
