<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruCalling, enCalling } from '../../i18n/calling';
  import {
    callingStore,
    CALLING_BG_PRESETS,
    CALL_CHAR_STASH_KEY,
  } from '../../stores/calling.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import {
    X, Minus, Maximize2, Minimize2, Palette, History, ImageOff, Check, Eye, EyeOff,
  } from 'lucide-svelte';
  import { tooltip } from '../../utils/tooltip';
  import { isTauri, listBackgroundImages } from '../../ipc';
  import CallStage from './CallStage.svelte';
  import CallDock from './CallDock.svelte';
  import CallTranscript from './CallTranscript.svelte';
  import CallWaveform from './CallWaveform.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { createAvatarSource } from '../../utils/avatar-source.svelte';
  const t = $derived(i18n.pick(ruCalling, enCalling));
  interface Props {
    onClose?: () => void;
  }
  let { onClose }: Props = $props();
  let isMaximized = $state(false);
  let transcriptOpen = $state(false);
  let backdropOpen = $state(false);
  let backdrops = $state<{ name: string; path: string }[]>([]);
  let unlistens: Array<() => void> = [];
  const char = $derived(
    dialogStore.activeModal.data?.character ||
      callingStore.activeCharacter ||
      null,
  );
  const charName = $derived((char?.name as string) || t.defaultCharName);
  const charTagline = $derived(typeof char?.tagline === 'string' ? char.tagline.trim() : '');
  const charAvatar = createAvatarSource(() => char?.avatar);
  function beginCall(target: any) {
    if (!target) {
      sow_toast(t.toasts.selectChar, t.toasts.callTitle, 'info');
      return;
    }
    callingStore.startCall(target);
    transcriptOpen = false;
    void callingStore.enableMic();
  }
  function prepareCall(target: any) {
    callingStore.selectCharacter(target ?? null);
    transcriptOpen = false;
    void callingStore.refreshSettings();
  }
  onMount(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(CALL_CHAR_STASH_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.name) {
            prepareCall(parsed);
          }
        }
      }
    } catch (err) {
      console.warn('[CallingOverlay] Failed to restore stashed char:', err);
    }
    if (!callingStore.activeCharacter && char) {
      prepareCall(char);
    } else if (!callingStore.activeCharacter && charactersStore.activeCharacter) {
      prepareCall(charactersStore.activeCharacter);
    }
    void (async () => {
      if (!isTauri()) return;
      try {
        const { listen } = await import('@tauri-apps/api/event');
        unlistens.push(
          await listen<{ charName: string; character: any }>(
            'calling_character_selected',
            (event) => {
              const incoming = event.payload?.character;
              if (incoming?.id || incoming?.name) {
                prepareCall(incoming);
              }
            },
          ),
        );
      } catch (err) {
        console.warn('[CallingOverlay] character listener failed:', err);
      }
    })();
    void (async () => {
      if (!isTauri()) return;
      try {
        const { listen } = await import('@tauri-apps/api/event');
        unlistens.push(
          await listen('calling_window_close_requested', () => {
            handleClose();
          }),
        );
      } catch (err) {
        console.warn('[CallingOverlay] close-request listener failed:', err);
      }
    })();
    window.addEventListener('keydown', handleKeyDown);
  });
  onDestroy(() => {
    window.removeEventListener('keydown', handleKeyDown);
    for (const stop of unlistens) {
      try {
        const r = (stop as any)?.();
        if (r && typeof r.catch === 'function') r.catch(() => {});
      } catch {}
    }
    unlistens = [];
    callingStore.endCall();
  });
  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (callingStore.isUiHidden) {
        callingStore.showUi();
      } else if (transcriptOpen) {
        transcriptOpen = false;
      } else if (backdropOpen) {
        backdropOpen = false;
      } else if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        (e.target as HTMLElement).blur();
      } else if (isMaximized) {
        isMaximized = false;
      } else {
        handleClose();
      }
    } else if (e.key === 'F11') {
      e.preventDefault();
      isMaximized = !isMaximized;
      void toggleMaximize();
    } else if (
      (e.code === 'KeyH') &&
      !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
    ) {
      e.preventDefault();
      callingStore.toggleUiHidden();
    }
  }
  function handleClose() {
    transcriptOpen = false;
    backdropOpen = false;
    callingStore.endCall();
    callingStore.selectCharacter(null);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(CALL_CHAR_STASH_KEY);
    }
    if (onClose) {
      onClose();
    } else {
      void callingStore.closeCallingWindow();
    }
  }
  function handleToggleCall() {
    if (callingStore.state === 'STOPPED') {
      beginCall(char);
    } else {
      callingStore.endCall();
    }
  }
  async function handleMic() {
    if (!callingStore.micActive) {
      await callingStore.refreshSettings();
      const ok = await callingStore.enableMic();
      if (!ok) {
        sow_toast(
          callingStore.micError || t.toasts.micUnavailable,
          t.toasts.callTitle,
          'info',
          3000,
        );
      }
      return;
    }
    callingStore.toggleMicMute();
  }
  function handleSendText(text: string) {
    const clean = (text || '').trim();
    if (!clean) return;
    const targetChar = char || callingStore.activeCharacter || charactersStore.activeCharacter;
    if (!callingStore.activeCharacter && targetChar) {
      callingStore.selectCharacter(targetChar);
    }
    callingStore.onTranscript(clean);
  }
  async function toggleBackdrop() {
    backdropOpen = !backdropOpen;
    if (backdropOpen && backdrops.length === 0) {
      try {
        backdrops = await listBackgroundImages();
      } catch (err) {
        console.warn('[CallingOverlay] backdrop list failed:', err);
        backdrops = [];
      }
    }
  }
  function useBackdrop(path: string) {
    if (callingStore.backgroundType === 'Image' && callingStore.backgroundImage === path) {
      callingStore.setBackgroundImage('');
    } else {
      callingStore.setBackgroundImage(path);
    }
  }
  async function toggleMaximize() {
    if (!isTauri()) {
      isMaximized = !isMaximized;
      return;
    }
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const win = getCurrentWindow();
      await win.toggleMaximize();
      isMaximized = await win.isMaximized();
    } catch (err) {
      console.warn('[CallingOverlay] maximize failed:', err);
    }
  }
  async function minimize() {
    if (!isTauri()) return;
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().minimize();
    } catch (err) {
      console.warn('[CallingOverlay] minimize failed:', err);
    }
  }
  const chromeBtn =
    'p-1.5 text-white/55 transition-colors duration-150 hover:text-white cursor-pointer';
</script>
<div class="relative flex h-full w-full flex-col overflow-hidden text-white select-none font-sans">
  <div
    class="relative min-h-0 flex-1 overflow-hidden transition-all duration-500 ease-in-out"
  >
    {#if callingStore.isUiHidden}
      <button
        type="button"
        onclick={(e) => {
          e.stopPropagation();
          callingStore.showUi();
        }}
        use:tooltip={{ text: t.showUiTooltip, position: 'bottom' }}
        aria-label={t.showUiTooltip}
        class="absolute right-3 top-3 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-full
               bg-black/50 hover:bg-black/80 text-white/75 hover:text-white
               border border-white/15 hover:border-white/30 backdrop-blur-md
               shadow-lg transition-all duration-200 cursor-pointer"
      >
        <Eye class="w-4 h-4" />
        <span class="text-xs font-medium">UI</span>
      </button>
    {/if}
    <CallStage {char} />
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <header
      data-tauri-drag-region
      onclick={(e) => e.stopPropagation()}
      ondblclick={() => void toggleMaximize()}
      class="absolute inset-x-0 top-0 z-20 flex h-10 items-center justify-between px-3.5 transition-opacity duration-500 ease-in-out
             {callingStore.isUiHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'}"
    >
      <div data-tauri-drag-region class="flex items-center gap-2.5 shrink-0">
        <span class="text-[11px] font-bold tracking-wider text-white/90 uppercase select-none translate-y-[0.5px]">
          Soul of Waifu System
        </span>
        <span class="text-white/25 text-[10px] select-none font-light">/</span>
        <span class="text-[11px] font-mono tabular-nums text-white/45">
          {callingStore.formattedDuration}
        </span>
      </div>
      <div
        data-tauri-drag-region
        class="pointer-events-none flex min-w-0 max-w-[42%] items-center gap-2"
      >
        {#if charAvatar.src && !charAvatar.failed}
          <img
            src={charAvatar.src}
            alt=""
            draggable="false"
            onerror={() => charAvatar.markFailed()}
            class="h-7 w-7 shrink-0 rounded-full object-cover"
          />
        {:else}
          <div class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-[11px] font-bold text-white/80 select-none">
            {(charName || '?')[0] || '?'}
          </div>
        {/if}
        <div class="flex min-w-0 flex-col leading-tight">
          <span class="w-full truncate text-sm font-bold text-white/90">
            {charName}
          </span>
          {#if charTagline}
            <span class="w-full truncate text-[11px] text-white/40">{charTagline}</span>
          {/if}
        </div>
      </div>
      <div class="flex shrink-0 items-center justify-end gap-0.5">
        <button
          onclick={() => (transcriptOpen = !transcriptOpen)}
          use:tooltip={{ text: transcriptOpen ? t.transcript.hide : t.transcript.show, position: 'bottom' }}
          aria-label={t.transcript.show}
          aria-pressed={transcriptOpen}
          class="{chromeBtn} rounded-[var(--ui-radius-sm)] hover:bg-white/10
                 {transcriptOpen ? 'text-[var(--accent-bright,var(--accent))]' : ''}"
        >
          <History class="w-4 h-4" />
        </button>
        <button
          onclick={() => void toggleBackdrop()}
          use:tooltip={{ text: t.presetsTooltip, position: 'bottom' }}
          aria-label={t.presetsTooltip}
          aria-expanded={backdropOpen}
          class="{chromeBtn} rounded-[var(--ui-radius-sm)] hover:bg-white/10
                 {backdropOpen ? 'text-[var(--accent-bright,var(--accent))]' : ''}"
        >
          <Palette class="w-4 h-4" />
        </button>
        <button
          onclick={(e) => {
            e.stopPropagation();
            callingStore.toggleUiHidden();
          }}
          use:tooltip={{ text: callingStore.isUiHidden ? t.showUiTooltip : t.hideUiTooltip, position: 'bottom' }}
          aria-label={callingStore.isUiHidden ? t.showUiTooltip : t.hideUiTooltip}
          class="{chromeBtn} rounded-[var(--ui-radius-sm)] hover:bg-white/10"
        >
          {#if callingStore.isUiHidden}
            <EyeOff class="w-4 h-4" />
          {:else}
            <Eye class="w-4 h-4" />
          {/if}
        </button>
        <div class="mx-1.5 h-4 w-px bg-white/15"></div>
        <button
          onclick={() => void minimize()}
          use:tooltip={{ text: t.minimize, position: 'bottom' }}
          aria-label={t.minimize}
          class="{chromeBtn} rounded-[var(--ui-radius-sm)] hover:bg-white/10"
        >
          <Minus class="w-4 h-4" />
        </button>
        <button
          onclick={() => void toggleMaximize()}
          use:tooltip={{ text: isMaximized ? t.restoreF11 : t.maximizeF11, position: 'bottom' }}
          aria-label={isMaximized ? t.restoreF11 : t.maximizeF11}
          class="{chromeBtn} rounded-[var(--ui-radius-sm)] hover:bg-white/10"
        >
          {#if isMaximized}
            <Minimize2 class="w-4 h-4" />
          {:else}
            <Maximize2 class="w-4 h-4" />
          {/if}
        </button>
        <button
          onclick={handleClose}
          use:tooltip={{ text: t.closeEscape, position: 'bottom' }}
          aria-label={t.closeEscape}
          class="{chromeBtn} rounded-[var(--ui-radius-sm)] hover:bg-rose-500/20 hover:text-rose-400"
        >
          <X class="w-4 h-4" />
        </button>
      </div>
    </header>
    {#if backdropOpen}
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="fixed inset-0 z-25"
        onclick={() => (backdropOpen = false)}
      ></div>
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <!-- svelte-ignore a11y_interactive_supports_focus -->
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <div
        class="absolute right-3 top-12 z-30 w-72 sm:w-80 rounded-2xl border border-white/[0.12] bg-[#12131a]/95 p-4 shadow-2xl shadow-black/80 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150 flex flex-col"
        role="dialog"
        tabindex="-1"
        aria-label={t.presetsHint}
        onclick={(e) => e.stopPropagation()}
      >
        <div class="flex items-center justify-between pb-2.5 mb-3 border-b border-white/[0.08]">
          <span class="text-[13px] font-semibold text-white/90">{t.presetsHint}</span>
          <button
            onclick={() => (backdropOpen = false)}
            class="w-6 h-6 rounded-lg flex items-center justify-center text-white/40 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label={t.transcript.close}
          >
            <X class="w-3.5 h-3.5" />
          </button>
        </div>
        <div class="mb-3.5">
          <div class="text-xs font-medium text-white/70 mb-2">
            {t.presetsLabel}
          </div>
          <div class="grid grid-cols-6 gap-2">
            {#each CALLING_BG_PRESETS as color}
              <button
                aria-label={color}
                onclick={() => callingStore.setBackgroundColor(color)}
                class="h-8 rounded-xl border transition-all duration-150 hover:scale-105 active:scale-95 cursor-pointer flex items-center justify-center relative
                       {callingStore.backgroundType === 'Solid Color' && callingStore.backgroundColor === color
                  ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40 shadow-sm'
                  : 'border-white/15 hover:border-white/40'}"
                style="background-color: {color};"
              >
                {#if callingStore.backgroundType === 'Solid Color' && callingStore.backgroundColor === color}
                  <Check class="w-3.5 h-3.5 text-white drop-shadow-md" />
                {/if}
              </button>
            {/each}
          </div>
        </div>
        {#if backdrops.length > 0}
          <div class="mb-3.5">
            <div class="flex items-center justify-between text-xs font-medium text-white/70 mb-2">
              <span>{t.presetsImages}</span>
              <span class="text-[11px] text-white/35 font-mono">{backdrops.length}</span>
            </div>
            <div class="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto sow-scroll pr-0.5">
              {#each backdrops as bg (bg.path)}
                <button
                  title={bg.name}
                  aria-label={bg.name}
                  onclick={() => useBackdrop(bg.path)}
                  class="group relative h-16 rounded-xl overflow-hidden border transition-all duration-200 cursor-pointer
                         {callingStore.backgroundType === 'Image' && callingStore.backgroundImage === bg.path
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40 shadow-md'
                    : 'border-white/10 hover:border-white/30 hover:scale-[1.03]'}"
                  style="background-image: url('{resolveAvatarUrl(bg.path)}');
                         background-size: cover;
                         background-position: center;"
                >
                  {#if callingStore.backgroundType === 'Image' && callingStore.backgroundImage === bg.path}
                    <div class="absolute inset-0 bg-[var(--accent)]/15 pointer-events-none"></div>
                    <div class="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shadow-md">
                      <Check class="w-2.5 h-2.5" />
                    </div>
                  {/if}
                </button>
              {/each}
            </div>
          </div>
        {/if}
        {#if callingStore.backgroundType === 'Image'}
          <button
            onclick={() => callingStore.setBackgroundImage('')}
            class="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] py-2 text-xs font-medium text-white/70 transition-all hover:bg-rose-500/15 hover:border-rose-500/30 hover:text-rose-200 cursor-pointer"
          >
            <ImageOff class="w-3.5 h-3.5" />
            <span>{t.presetsClear}</span>
          </button>
        {/if}
        <div class="mt-3.5 pt-3 border-t border-white/[0.08]">
          <div class="text-xs font-medium text-white/70 mb-2">
            {t.vnDialogue.title}
          </div>
          <div class="grid grid-cols-2 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08] gap-1">
            <button
              onclick={() => callingStore.setVnFadeMode('fade')}
              class="py-1.5 px-2.5 text-xs rounded-lg transition-all text-center cursor-pointer font-medium
                     {callingStore.vnFadeMode === 'fade'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-white/60 hover:text-white hover:bg-white/5'}"
            >
              {t.vnDialogue.fadeModeFade}
            </button>
            <button
              onclick={() => callingStore.setVnFadeMode('sticky')}
              class="py-1.5 px-2.5 text-xs rounded-lg transition-all text-center cursor-pointer font-medium
                     {callingStore.vnFadeMode === 'sticky'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-white/60 hover:text-white hover:bg-white/5'}"
            >
              {t.vnDialogue.fadeModeSticky}
            </button>
          </div>
        </div>
        <div class="mt-3 pt-2.5 border-t border-white/[0.08]">
          <div class="text-xs font-medium text-white/70 mb-2">
            {t.vnDialogue.sizeTitle}
          </div>
          <div class="grid grid-cols-3 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08] gap-1">
            <button
              onclick={() => callingStore.setDialogueSize('normal')}
              class="py-1.5 px-1.5 text-[11px] sm:text-xs rounded-lg transition-all text-center cursor-pointer font-medium truncate
                     {callingStore.dialogueSize === 'normal'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-white/60 hover:text-white hover:bg-white/5'}"
            >
              {t.vnDialogue.sizeNormal}
            </button>
            <button
              onclick={() => callingStore.setDialogueSize('large')}
              class="py-1.5 px-1.5 text-[11px] sm:text-xs rounded-lg transition-all text-center cursor-pointer font-medium truncate
                     {callingStore.dialogueSize === 'large'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-white/60 hover:text-white hover:bg-white/5'}"
            >
              {t.vnDialogue.sizeLarge}
            </button>
            <button
              onclick={() => callingStore.setDialogueSize('xl')}
              class="py-1.5 px-1.5 text-[11px] sm:text-xs rounded-lg transition-all text-center cursor-pointer font-medium truncate
                     {callingStore.dialogueSize === 'xl'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-white/60 hover:text-white hover:bg-white/5'}"
            >
              {t.vnDialogue.sizeXl}
            </button>
          </div>
        </div>
      </div>
    {/if}
    {#if transcriptOpen}
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="fixed inset-0 z-25 bg-black/45 backdrop-blur-xs transition-opacity duration-200"
        onclick={() => (transcriptOpen = false)}
      ></div>
      <CallTranscript {char} onclose={() => (transcriptOpen = false)} />
    {/if}
  </div>
  <div
    class="transition-all duration-500 ease-in-out overflow-hidden {callingStore.isUiHidden ? 'max-h-0 opacity-0 pointer-events-none translate-y-8' : 'max-h-96 opacity-100 translate-y-0'}"
  >
    <CallWaveform />
    <CallDock
      onmic={() => void handleMic()}
      ontogglecall={handleToggleCall}
      onsend={handleSendText}
      error={callingStore.micError}
    />
  </div>
</div>
