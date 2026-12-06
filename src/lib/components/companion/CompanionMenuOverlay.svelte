<script lang="ts">
  import { onMount } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { listen } from '@tauri-apps/api/event';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { companionStore } from '../../stores/companion.svelte';
  import { sizePresetForWidth, SCENARIO_MENU_LIMIT } from './menu-model';
  import { companionFocus } from '../../stores/companion-focus.svelte';
  import { isToolDenied } from '../../tools/registry';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { resolveVisualMode } from '../../utils/visual-mode';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruCompanion, enCompanion } from '../../i18n/companion';
  import { isTauri } from '../../ipc';
  import { tooltip } from '../../utils/tooltip';
  import {
    MousePointer, Eye, Pin, MessageCircle, Keyboard,
    Activity, Brain, Mic, Camera, Clipboard, Heart, X, Moon,
    Gauge, BookOpen, Timer, Trash2, Ear, Hand, Bell,
  } from 'lucide-svelte';
  const t = $derived(i18n.pick(ruCompanion, enCompanion));
  let petPrefs = $state(companionStore.loadPetPrefs());
  let motionGroups = $state<string[]>([]);
  let textChatActive = $state(false);
  let sleepGuess = $state(companionStore.isSleeping);
  let scenarios = $state<Array<{ id: string; name: string; trigger: string; steps: unknown[]; enabled: boolean }>>([]);
  let reminders = $state<Array<{ id: string; text: string; dueAt: number; repeat: string }>>([]);
  let syncChar = $state<any>(null);
  let syncVoiceOn = $state(companionStore.voiceOn);
  let syncClickThrough = $state(companionStore.clickThrough);
  let syncAlwaysOnTop = $state(companionStore.alwaysOnTop);
  let syncMood = $state(companionStore.mood || 'neutral');
  let syncThinking = $state(companionStore.thinking);
  let syncFocusActive = $state<boolean | null>(null);
  let syncFocusLabel = $state<string | null>(null);
  const menuFocusActive = $derived(syncFocusActive ?? companionFocus.phase !== 'idle');
  const menuFocusLabel = $derived(
    menuFocusActive
      ? (syncFocusActive === true && syncFocusLabel ? syncFocusLabel : companionFocus.remainingLabel())
      : t.overlay.stateOff
  );
  const char = $derived(syncChar || companionStore.activeCharacter || null);
  const charAvatar = $derived(resolveAvatarUrl((char as any)?.avatar));
  const visual = $derived(resolveVisualMode(char));
  let openTimestamp = Date.now();
  function reloadPrefs() {
    try {
      companionStore.syncScenarios();
    } catch {}
    try {
      companionStore.syncWake();
    } catch {}
    petPrefs = companionStore.loadPetPrefs();
    try {
      scenarios = companionStore.listScenarios() as any;
    } catch {
      scenarios = [];
    }
    try {
      reminders = companionStore.listReminders() as any;
    } catch {
      reminders = [];
    }
    loadWake();
  }
  function cancelReminder(id: string) {
    try {
      companionStore.cancelReminder(id);
    } catch {}
    try {
      reminders = companionStore.listReminders() as any;
    } catch {}
  }
  function formatDue(ts: number): string {
    try {
      return new Date(ts).toLocaleString(
        i18n.localeTag,
        { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
      );
    } catch {
      return '';
    }
  }
  $effect(() => {
    const _n = (char as any)?.name || '';
    loadWake();
  });
  function currentSizePreset(): 'small' | 'medium' | 'large' {
    return sizePresetForWidth(petPrefs.width);
  }
  let wakePhrases = $state('');
  let wakeModeSel = $state<'name-only' | 'wake-word' | 'always'>('name-only');
  function loadWake() {
    try {
      const name = (char as any)?.name || '';
      const w = companionStore.getWake(name) as any;
      wakePhrases = ((w?.phrases || []) as string[]).join(', ');
      wakeModeSel = w?.mode === 'wake-word' || w?.mode === 'always' ? w.mode : 'name-only';
    } catch {}
  }
  const wakeModeKey = $derived.by(() => {
    try {
      const name = (char as any)?.name || '';
      const m = (companionStore.getWake(name) as any)?.mode;
      if (m === 'wake-word' || m === 'always') return m;
    } catch {}
    return 'name-only' as const;
  });
  const wakeModeLabel = $derived(
    wakeModeKey === 'wake-word' ? t.view.wakeWord : wakeModeKey === 'always' ? t.view.wakeAlways : t.view.wakeNameOnly,
  );
  async function closeWindow() {
    try {
      await invoke('close_companion_menu_window');
    } catch (e) {
      console.warn('[CompanionMenuOverlay] close command failed, hiding instead:', e);
      try {
        const win = getCurrentWindow();
        await win.hide();
      } catch (e2) {
        console.warn('[CompanionMenuOverlay] hide failed:', e2);
      }
    }
  }
  function applySyncData(payload: any) {
    if (!payload) return;
    if (payload.petPrefs && typeof payload.petPrefs === 'object') {
      petPrefs = { ...petPrefs, ...payload.petPrefs };
    }
    if (typeof payload.isSleeping === 'boolean') {
      sleepGuess = payload.isSleeping;
    }
    if (typeof payload.focusActive === 'boolean') {
      syncFocusActive = payload.focusActive;
    }
    if (typeof payload.focusLabel === 'string') {
      syncFocusLabel = payload.focusLabel;
    }
    if (payload.motions && Array.isArray(payload.motions)) {
      motionGroups = payload.motions;
    }
    if (typeof payload.textChat === 'boolean') {
      textChatActive = payload.textChat;
    }
    if (payload.char && typeof payload.char === 'object') {
      syncChar = payload.char;
    }
    if (typeof payload.voiceOn === 'boolean') {
      syncVoiceOn = payload.voiceOn;
    }
    if (typeof payload.clickThrough === 'boolean') {
      syncClickThrough = payload.clickThrough;
    }
    if (typeof payload.alwaysOnTop === 'boolean') {
      syncAlwaysOnTop = payload.alwaysOnTop;
    }
    if (typeof payload.mood === 'string') {
      syncMood = payload.mood;
    }
    if (typeof payload.thinking === 'boolean') {
      syncThinking = payload.thinking;
    }
    if (payload.scenarios && Array.isArray(payload.scenarios)) {
      scenarios = payload.scenarios;
    } else {
      try {
        scenarios = companionStore.listScenarios() as any;
      } catch {}
    }
  }
  async function dispatchAction(action: string) {    if (action === 'sleep') sleepGuess = !sleepGuess;
    if (action === 'vision.toggle') {
      petPrefs = { ...petPrefs, passiveVisionEnabled: !petPrefs.passiveVisionEnabled, visionOnboarded: true };
    }
    if (action === 'telemetry.toggle') {
      petPrefs = { ...petPrefs, telemetryEnabled: !petPrefs.telemetryEnabled };
    }
    if (isTauri()) {
      try {
        await invoke('send_companion_menu_action', { action });
      } catch (e) {
        console.warn('[CompanionMenuOverlay] send_companion_menu_action failed:', e);
      }
    } else {
      try {
        const bc = new BroadcastChannel('sow_companion_bus');
        bc.postMessage({ action });
        bc.close();
      } catch {}
    }
    await closeWindow();
  }
  async function saveWake() {
    const action = `wake.save:${wakeModeSel}:${encodeURIComponent(wakePhrases)}`;

    try {
      (companionStore as any).setWake?.((char as any)?.name || '', {
        phrases: wakePhrases.split(',').map((s) => s.trim()).filter(Boolean),
        mode: wakeModeSel,
      });
    } catch {}
    await dispatchAction(action);
  }

  async function handleHeaderMouseDown(e: MouseEvent) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    try {
      const win = getCurrentWindow();
      await win.startDragging();
    } catch {}
  }

  let docStyleEl: HTMLStyleElement | null = null;
  function neutralizeDocument() {
    try {
      if (typeof document === 'undefined' || docStyleEl) return;
      docStyleEl = document.createElement('style');
      docStyleEl.setAttribute('data-sow-menu-document', '');
      docStyleEl.textContent = [
        'html, body, #app, main { background: transparent !important; background-color: transparent !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; }',
        'body::before, body::after { display: none !important; content: none !important; opacity: 0 !important; }',
      ].join('\n');
      document.head.appendChild(docStyleEl);
    } catch {}
  }

  onMount(() => {
    neutralizeDocument();
    reloadPrefs();
    openTimestamp = Date.now();


    if (isTauri()) {
      void (async () => {
        try {
          const cached = await invoke<any>('get_companion_character');
          if (cached && !syncChar) {
            syncChar = cached;
          }
        } catch (e) {
          console.warn('[CompanionMenuOverlay] get_companion_character failed:', e);
        }
        try {
          const pending = await invoke<any>('take_companion_menu_payload');
          if (pending) applySyncData(pending);
        } catch (e) {
          console.warn('[CompanionMenuOverlay] take_companion_menu_payload failed:', e);
        }
      })();
    }

    let unlistenBlur: (() => void) | undefined;
    let unlistenOpen: (() => void) | undefined;
    let unlistenState: (() => void) | undefined;
    let unlistenChar: (() => void) | undefined;
    let unlistenScenarios: (() => void) | undefined;
    let unlistenWake: (() => void) | undefined;
    let unlistenLang: (() => void) | undefined;

    const onWindowFocus = () => {
      openTimestamp = Date.now();
    };
    window.addEventListener('focus', onWindowFocus);

    void (async () => {
      try {
        const win = getCurrentWindow();
        unlistenBlur = await win.listen('tauri://blur', () => {
          if (Date.now() - openTimestamp < 400) return;
          setTimeout(() => {
            if (!document.hasFocus() && Date.now() - openTimestamp >= 400) {
              void closeWindow();
            }
          }, 150);
        });
      } catch {}

      try {
        unlistenOpen = await listen('companion_menu_opened', (event: any) => {
          reloadPrefs();
          openTimestamp = Date.now();
          if (event.payload?.data) {
            applySyncData(event.payload.data);
          }
        });

        unlistenState = await listen('companion_menu_sync', (event: any) => {
          openTimestamp = Date.now();
          applySyncData(event.payload);
        });

        unlistenChar = await listen('companion_character_selected', (event: any) => {
          if (event.payload?.character) {
            syncChar = event.payload.character;
          }
        });

        unlistenScenarios = await listen('sow_scenarios_changed', (event: any) => {
          try {
            const incoming = event.payload?.scenarios;
            if (Array.isArray(incoming)) {
              companionStore.applyExternalScenarios(incoming);
            }
          } catch {}
          reloadPrefs();
        });

        unlistenWake = await listen('sow_wake_changed', (event: any) => {
          try {
            const incoming = event.payload?.wake;
            if (incoming && typeof incoming === 'object') {
              companionStore.applyExternalWake(incoming);
            }
          } catch {}
          reloadPrefs();
        });

        unlistenLang = await listen('sow_lang_changed', (event: any) => {
          try {
            const lang = event.payload?.lang;
            if (lang === 'ru' || lang === 'en') i18n.setLanguage(lang);
          } catch {}
        });
      } catch {}
    })();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        void closeWindow();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('keydown', handleKeyDown);
      docStyleEl?.remove();
      docStyleEl = null;
      for (const fn of [unlistenBlur, unlistenOpen, unlistenState, unlistenChar, unlistenScenarios, unlistenWake, unlistenLang]) {
        try {
          const r = (fn as any)?.();
          if (r && typeof r.catch === 'function') r.catch(() => {});
        } catch {}
      }
      unlistenBlur = undefined;
      unlistenOpen = undefined;
      unlistenState = undefined;
      unlistenChar = undefined;
      unlistenScenarios = undefined;
      unlistenWake = undefined;
      unlistenLang = undefined;
    };
  });
</script>

<svelte:head>
  <style>
    html, body, #app, main {
      background: transparent !important;
      background-color: transparent !important;
      margin: 0 !important;
      padding: 0 !important;
      overflow: hidden !important;
    }
    body::before, body::after {
      display: none !important;
      content: none !important;
      opacity: 0 !important;
    }
  </style>
</svelte:head>

<div
  class="w-screen h-screen p-2 box-border flex items-start justify-start select-none bg-transparent"
  onclick={(e) => {
    if (e.target === e.currentTarget) void closeWindow();
  }}
  oncontextmenu={(e) => {
    const t = e.target as HTMLElement | null;
    if (t?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
    e.preventDefault();
    if (e.target === e.currentTarget) void closeWindow();
  }}
  role="presentation"
>
  <div
    class="w-[252px] max-h-full overflow-y-auto sow-scroll rounded-[var(--ui-radius)] border-[var(--glass-border)] border bg-[var(--surface-glass)] shadow-[var(--glass-shadow)] backdrop-blur-xl p-2 flex flex-col gap-2 animate-in fade-in zoom-in-95 duration-100"
    role="menu"
    tabindex="-1"
    aria-label={(char as any)?.name || t.overlay.ariaLabel}
  >
    
    <div
      role="toolbar"
      tabindex="-1"
      aria-label={(char as any)?.name || t.overlay.ariaLabel}
      onmousedown={handleHeaderMouseDown}
      class="flex items-center gap-2 px-1 pb-1.5 border-b border-zinc-800/80 cursor-grab active:cursor-grabbing select-none"
    >
      {#if charAvatar}
        <img src={charAvatar} alt="" class="w-6 h-6 rounded-full object-cover ring-1 ring-zinc-700 shrink-0 pointer-events-none" />
      {:else}
        <div class="w-6 h-6 rounded-full bg-zinc-800 text-zinc-300 font-mono font-bold text-[10px] flex items-center justify-center shrink-0 ring-1 ring-zinc-700 pointer-events-none">
          {((char as any)?.name || 'C')[0]}
        </div>
      {/if}
      <div class="min-w-0 flex-1 pointer-events-none">
        <p class="text-[11px] font-semibold text-white tracking-tight truncate leading-none">
          {(char as any)?.name || t.overlay.avatarAlt}
        </p>
        <p class="font-mono text-[8px] uppercase tracking-wider text-zinc-500 truncate mt-0.5">
          {visual.kind} · {syncMood}
        </p>
      </div>
      <button
        onclick={closeWindow}
        class="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors cursor-pointer"
        use:tooltip={{ text: t.overlay.closeMenuTooltip, position: 'top' }}
        aria-label={t.overlay.closeMenuTooltip}
      >
        <X class="w-3.5 h-3.5" />
      </button>
    </div>

    <section aria-label={t.overlay.menuSectionQuick}>
      <p class="text-[8px] font-mono uppercase tracking-wider text-zinc-500 pb-1 px-1">{t.overlay.menuSectionQuick}</p>
      <button
        onclick={() => void dispatchAction('say')}
        disabled={syncThinking}
        use:tooltip={{ text: t.overlay.saySomething, position: 'top' }}
        class="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-[var(--ui-radius-sm)] bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] border-[var(--glass-border)] border text-[11px] font-semibold text-white transition-all cursor-pointer disabled:opacity-40"
      >
        <MessageCircle class="w-3.5 h-3.5 text-zinc-300" />
        <span>{t.overlay.saySomething}</span>
      </button>
      <div class="grid grid-cols-4 gap-1 mt-1">
        <button
          onclick={() => void dispatchAction('mic')}
          use:tooltip={{ text: syncVoiceOn ? t.overlay.micDisable : t.overlay.micEnable, position: 'top' }}
          class="flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-[var(--ui-radius-sm)] border text-[10px] transition-all cursor-pointer
                 {syncVoiceOn ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-zinc-200'}"
        >
          <Mic class="w-3.5 h-3.5" />
          <span>{t.overlay.voiceBtn}</span>
        </button>
        <button
          onclick={() => void dispatchAction('textChat')}
          use:tooltip={{ text: textChatActive ? t.overlay.textChatDisable : t.overlay.textChatEnable, position: 'top' }}
          class="flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-[var(--ui-radius-sm)] border text-[10px] transition-all cursor-pointer
                 {textChatActive ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-zinc-200'}"
        >
          <Keyboard class="w-3.5 h-3.5" />
          <span>{t.overlay.chatBtnShort}</span>
        </button>
        <button
          onclick={() => void dispatchAction('pet')}
          use:tooltip={{ text: t.overlay.petTitle, position: 'top' }}
          class="flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer"
        >
          <Heart class="w-3.5 h-3.5 text-zinc-400" />
          <span class="truncate">{t.overlay.petBtn}</span>
        </button>
        <button
          onclick={() => void dispatchAction('sleep')}
          use:tooltip={{ text: sleepGuess ? t.overlay.wakeBtn : t.overlay.sleepBtn, position: 'top' }}
          class="flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/70 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer"
        >
          <Moon class="w-3.5 h-3.5 text-zinc-400" />
          <span>{sleepGuess ? t.overlay.wakeBtn : t.overlay.sleepBtn}</span>
        </button>
      </div>
    </section>

    <section aria-label={t.overlay.menuSectionTools}>
      <p class="text-[8px] font-mono uppercase tracking-wider text-zinc-500 pb-1 px-1">{t.overlay.menuSectionTools}</p>
      <div class="grid grid-cols-4 gap-1">
        <button
          onclick={() => void dispatchAction('quick.screen')}
          disabled={isToolDenied('take_screenshot')}
          class="min-w-0 w-full flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/70 hover:bg-zinc-800 border border-zinc-800 text-[10px] leading-tight text-zinc-300 hover:text-white transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          use:tooltip={{ text: isToolDenied('take_screenshot') ? t.overlay.toolOffReason : t.overlay.quickScreen, position: 'top' }}
        >
          <Camera class="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span class="max-w-full truncate text-center">{t.overlay.quickScreenShort}</span>
        </button>
        <button
          onclick={() => void dispatchAction('quick.clipboard')}
          disabled={isToolDenied('read_clipboard')}
          class="min-w-0 w-full flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] leading-tight text-zinc-300 hover:text-white transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          use:tooltip={{ text: isToolDenied('read_clipboard') ? t.overlay.toolOffReason : t.overlay.quickClipboard, position: 'top' }}
        >
          <Clipboard class="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span class="max-w-full truncate text-center">{t.overlay.quickClipboardShort}</span>
        </button>
        <button
          onclick={() => void dispatchAction('quick.mind')}
          class="min-w-0 w-full flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] leading-tight text-zinc-300 hover:text-white transition-all cursor-pointer"
          use:tooltip={{ text: t.overlay.quickMind, position: 'top' }}
        >
          <Brain class="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span class="max-w-full truncate text-center">{t.overlay.quickMindShort}</span>
        </button>
        <button
          onclick={() => void dispatchAction('day.review')}
          class="min-w-0 w-full flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] leading-tight text-zinc-300 hover:text-white transition-all cursor-pointer"
          use:tooltip={{ text: t.view.diaryBtn, position: 'top' }}
        >
          <BookOpen class="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span class="max-w-full truncate text-center">{t.view.diaryShort}</span>
        </button>
      </div>
      <div class="grid grid-cols-3 gap-1 mt-1">
        <button
          onclick={() => void dispatchAction('sysinfo')}
          class="min-w-0 w-full flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] leading-tight text-zinc-300 hover:text-white transition-all cursor-pointer"
          use:tooltip={{ text: t.view.sysInfoTitle, position: 'top' }}
        >
          <Gauge class="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span class="max-w-full truncate text-center">{t.view.sysInfoShort}</span>
        </button>
        <button
          onclick={() => void dispatchAction('vision.clear')}
          class="min-w-0 w-full flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] leading-tight text-zinc-300 hover:text-white transition-all cursor-pointer"
          use:tooltip={{ text: t.overlay.visionClearHint, position: 'top' }}
        >
          <Trash2 class="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span class="max-w-full truncate text-center">{t.view.visionClearShort}</span>
        </button>
        <button
          onclick={() => void dispatchAction('interrupt')}
          class="min-w-0 w-full flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] leading-tight text-zinc-300 hover:text-white transition-all cursor-pointer"
          use:tooltip={{ text: t.overlay.interruptHint, position: 'top' }}
        >
          <Hand class="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span class="max-w-full truncate text-center">{t.view.interruptBtn}</span>
        </button>
      </div>
      <div class="grid grid-cols-3 gap-1 mt-1 p-0.5 rounded-[var(--ui-radius-sm)] bg-zinc-900 border border-zinc-800" use:tooltip={{ text: t.view.presetLabel, position: 'top' }}>
        {#each [['quiet', t.view.presetQuiet, t.overlay.presetHintQuiet], ['normal', t.view.presetNormal, t.overlay.presetHintNormal], ['talkative', t.view.presetTalkative, t.overlay.presetHintTalkative]] as [p, label, hint]}
          <button
            onclick={() => void dispatchAction('preset:' + p)}
            use:tooltip={{ text: hint, position: 'top' }}
            class="py-1 rounded text-[10px] font-semibold transition-all cursor-pointer text-center truncate
                   {(petPrefs as any).proactivityPreset === p || (!(petPrefs as any).proactivityPreset && p === 'normal') ? 'bg-zinc-100 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:text-white'}"
          >
            {label}
          </button>
        {/each}
      </div>
      <div class="grid grid-cols-2 gap-1 mt-1">
        {#if motionGroups.length > 0}
          <select
            aria-label={t.overlay.animations}
            onchange={(e) => {
              const val = e.currentTarget.value;
              if (val) void dispatchAction('motion:' + val);
              e.currentTarget.value = '';
            }}
          class="bg-zinc-900 border border-zinc-800 rounded-[var(--ui-radius-sm)] px-2 py-1 text-[10px] text-zinc-300 font-mono outline-none cursor-pointer hover:border-zinc-700 transition-colors"
          use:tooltip={{ text: t.overlay.animations, position: 'top' }}
        >
            <option value="" disabled selected>{t.overlay.startAnimationPlaceholder}</option>
            {#each motionGroups as g}
              <option value={g} class="bg-zinc-950 text-zinc-200">{g}</option>
            {/each}
          </select>
        {/if}
        <button
          onclick={() => void dispatchAction('hud.state')}
          use:tooltip={{ text: t.overlay.hudTitle, position: 'top' }}
          class="flex items-center justify-center gap-1 py-1 px-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer"
        >
          <Activity class="w-3 h-3 text-zinc-400" />
          <span>{t.overlay.hudShort}</span>
        </button>
      </div>
    </section>

    
    <section aria-label={t.view.wakeSectionTitle}>
      <p class="text-[8px] font-mono uppercase tracking-wider text-zinc-500 pb-1 px-1 flex items-center gap-1">
        <Ear class="w-3 h-3" />
        <span class="truncate">{t.view.wakeSectionTitle} · {(char as any)?.name || ''}</span>
      </p>
      <p class="px-1 pb-1 text-[10px] leading-snug text-zinc-500">{t.view.wakeSectionDesc}</p>
      <!-- svelte-ignore a11y_autofocus -->
      <input
        type="text"
        bind:value={wakePhrases}
        placeholder={t.view.wakePhrasesPh}
        aria-label={t.view.wakeSectionTitle}
        autofocus={false}
        onkeydown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') void saveWake();
          if (e.key === 'Escape') void closeWindow();
        }}
        onclick={(e) => e.stopPropagation()}
        class="w-full px-2 py-1.5 rounded-[var(--ui-radius-sm)] bg-zinc-950 border border-zinc-800 text-[11px] text-zinc-100 outline-none focus:border-zinc-600 placeholder:text-zinc-600"
      />
      <div class="grid grid-cols-3 gap-1 mt-1">
        {#each [['name-only', t.view.wakeNameOnly, t.overlay.wakeHintNormal], ['wake-word', t.view.wakeWord, t.overlay.wakeHintOnCall], ['always', t.view.wakeAlways, t.overlay.wakeHintAlways]] as [m, label, hint]}
          <button
            onclick={() => (wakeModeSel = m as any)}
            use:tooltip={{ text: hint, position: 'top' }}
            class="py-1 rounded-[var(--ui-radius-sm)] text-[10px] font-semibold transition-all cursor-pointer text-center truncate border
                   {wakeModeSel === m ? 'bg-zinc-100 text-zinc-950 border-zinc-100 shadow-sm' : 'bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:text-white'}"
          >
            {label}
          </button>
        {/each}
      </div>
      <button
        onclick={() => void saveWake()}
        use:tooltip={{ text: t.overlay.wakeSaveHint, position: 'top' }}
        class="mt-1 w-full py-1.5 rounded-[var(--ui-radius-sm)] bg-zinc-100 hover:bg-white text-zinc-950 text-[11px] font-bold transition-all cursor-pointer"
      >
        {t.view.wakeSaveBtn}
      </button>
    </section>

    <section aria-label={t.overlay.scenariosTitle}>
      <p class="text-[8px] font-mono uppercase tracking-wider text-zinc-500 pb-1 px-1">
        {t.overlay.scenariosTitle}
      </p>
      {#if scenarios.length === 0}
        <p class="px-2 py-1.5 rounded-[var(--ui-radius-sm)] border border-dashed border-zinc-800 text-[10px] text-zinc-500">
          {t.overlay.scenariosEmpty}
        </p>
      {:else}
        <div class="flex flex-col gap-1 max-h-[120px] overflow-y-auto sow-scroll">
          {#each scenarios.slice(0, SCENARIO_MENU_LIMIT) as sc}
            <button
              onclick={() => void dispatchAction('scenario:run:' + sc.id)}
              disabled={!sc.enabled}
              class="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-200 hover:text-white transition-all cursor-pointer disabled:opacity-40 text-left"
              use:tooltip={{ text: sc.trigger || sc.name, position: 'top' }}
            >
              <span class="truncate font-semibold">{sc.name}</span>
              <span class="font-mono text-[8px] text-zinc-500 truncate shrink-0">«{sc.trigger}»</span>
            </button>
          {/each}
        </div>
      {/if}
    </section>

    
    <section aria-label={t.overlay.rmTitle}>
      <p class="text-[8px] font-mono uppercase tracking-wider text-zinc-500 pb-1 px-1 flex items-center gap-1">
        <Bell class="w-3 h-3" />
        {t.overlay.rmTitle}
      </p>
      {#if reminders.length === 0}
        <p class="px-2 py-1.5 rounded-[var(--ui-radius-sm)] border border-dashed border-zinc-800 text-[10px] text-zinc-500">
          {t.overlay.rmEmpty}
        </p>
      {:else}
        <div class="flex flex-col gap-1 max-h-[120px] overflow-y-auto sow-scroll">
          {#each reminders.slice(0, SCENARIO_MENU_LIMIT) as rm}
            <div class="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/60 border border-zinc-800 text-[10px] text-zinc-200 text-left">
              <span class="min-w-0 flex-1">
                <span class="block truncate font-semibold">{rm.text}</span>
                <span class="block font-mono text-[8px] text-zinc-500 truncate">{formatDue(rm.dueAt)}{rm.repeat === 'daily' ? ` · ${t.overlay.rmDaily}` : ''}</span>
              </span>
              <button
                onclick={() => cancelReminder(rm.id)}
                use:tooltip={{ text: t.view.scDeleteTitle, position: 'top' }}
                aria-label={t.view.scDeleteTitle}
                class="p-1 rounded text-zinc-500 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
              >
                <X class="w-3 h-3" />
              </button>
            </div>
          {/each}
        </div>
      {/if}
    </section>

    <details>
      <summary class="text-[8px] font-mono uppercase tracking-wider text-zinc-500 pb-1 px-1 cursor-pointer select-none">{t.overlay.menuSectionSystem}</summary>
      <div class="grid grid-cols-2 gap-1">
        <button
          onclick={() => void dispatchAction('speakgap.cycle')}
          use:tooltip={{ text: t.overlay.speakGapCycle.replace('{n}', String(petPrefs.speakGapMin ?? 5)), position: 'top' }}
          class="flex items-center justify-center gap-1 py-1 px-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer"
        >
          <Gauge class="w-3 h-3 text-zinc-400" />
          <span class="font-mono">{t.overlay.speakGapCycle.replace('{n}', String(petPrefs.speakGapMin ?? 5))}</span>
        </button>
        <button
          onclick={() => void dispatchAction(menuFocusActive ? 'focus.stop' : 'focus.start')}
          use:tooltip={{ text: menuFocusActive ? t.overlay.focusStop : t.overlay.focusStart, position: 'top' }}
          class="flex items-center justify-between px-2 py-1 rounded-[var(--ui-radius-sm)] text-[10px] border transition-all cursor-pointer
                 {menuFocusActive ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'}"
        >
          <span class="flex items-center gap-1.5">
            <Timer class="w-3 h-3" />
            <span>{menuFocusActive ? t.overlay.focusStop : t.overlay.focusStart}</span>
          </span>
          <span class="font-mono text-[8px] px-1 rounded {menuFocusActive ? 'bg-zinc-100 text-zinc-950 font-bold' : 'text-zinc-600'}">
            {menuFocusLabel}
          </span>
        </button>
        <button
          onclick={() => void dispatchAction('vision.toggle')}
          use:tooltip={{ text: t.overlay.visionOptIn, position: 'top' }}
          class="flex items-center justify-between px-2 py-1 rounded-[var(--ui-radius-sm)] text-[10px] border transition-all cursor-pointer
                 {petPrefs.passiveVisionEnabled ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'}"
        >
          <span class="flex items-center gap-1.5">
            <Eye class="w-3 h-3" />
            <span>{t.overlay.visionCombined.replace('{n}', String(petPrefs.visionIntervalSec ?? 120)).replace('{m}', String(petPrefs.visionThreshold ?? 8))}</span>
          </span>
          <span class="font-mono text-[8px] px-1 rounded {petPrefs.passiveVisionEnabled ? 'bg-zinc-100 text-zinc-950 font-bold' : 'text-zinc-600'}">
            {petPrefs.passiveVisionEnabled ? t.overlay.stateOn : t.overlay.stateOff}
          </span>
        </button>
        <button
          onclick={() => void dispatchAction('vision.interval')}
          class="flex items-center justify-center gap-1 py-1 px-1 rounded-[var(--ui-radius-sm)] bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer"
          use:tooltip={{ text: t.overlay.visionInterval.replace('{n}', String(petPrefs.visionIntervalSec ?? 120)), position: 'top' }}
          oncontextmenu={(e) => { e.preventDefault(); void dispatchAction('vision.threshold'); }}
        >
          <Camera class="w-3 h-3 text-zinc-400" />
          <span class="font-mono">{t.overlay.visionShortSec.replace('{n}', String(petPrefs.visionIntervalSec ?? 120))}</span>
        </button>
        <button
          onclick={() => void dispatchAction('telemetry.toggle')}
          use:tooltip={{ text: t.view.consentTelemetryHint, position: 'top' }}
          class="col-span-2 flex items-center justify-between px-2 py-1 rounded-[var(--ui-radius-sm)] text-[10px] border transition-all cursor-pointer
                 {petPrefs.telemetryEnabled !== false ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'}"
        >
          <span class="flex items-center gap-1.5">
            <Activity class="w-3 h-3" />
            <span>{t.overlay.telemetryBtn}</span>
          </span>
          <span class="font-mono text-[8px] px-1 rounded {petPrefs.telemetryEnabled !== false ? 'bg-zinc-100 text-zinc-950 font-bold' : 'text-zinc-600'}">
            {petPrefs.telemetryEnabled !== false ? t.overlay.stateOn : t.overlay.stateOff}
          </span>
        </button>
      </div>
      <div class="grid grid-cols-3 gap-1 p-0.5 mt-1 rounded-[var(--ui-radius-sm)] bg-zinc-900 border border-zinc-800" use:tooltip={{ text: t.overlay.sizeHint, position: 'top' }}>
        <button
          onclick={() => void dispatchAction('size:small')}
          use:tooltip={{ text: t.overlay.sizeHint, position: 'top' }}
          class="py-1 rounded text-[10px] font-mono font-semibold transition-all cursor-pointer text-center
                 {currentSizePreset() === 'small' ? 'bg-zinc-100 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:text-white'}"
        >
          S
        </button>
        <button
          onclick={() => void dispatchAction('size:medium')}
          use:tooltip={{ text: t.overlay.sizeHint, position: 'top' }}
          class="py-1 rounded text-[10px] font-mono font-semibold transition-all cursor-pointer text-center
                 {currentSizePreset() === 'medium' ? 'bg-zinc-100 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:text-white'}"
        >
          M
        </button>
        <button
          onclick={() => void dispatchAction('size:large')}
          use:tooltip={{ text: t.overlay.sizeHint, position: 'top' }}
          class="py-1 rounded text-[10px] font-mono font-semibold transition-all cursor-pointer text-center
                 {currentSizePreset() === 'large' ? 'bg-zinc-100 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:text-white'}"
        >
          L
        </button>
      </div>
      <div class="grid grid-cols-3 gap-1 mt-1">
        <button
          onclick={() => void dispatchAction('eyeTracking')}
          class="flex flex-col items-center gap-0.5 py-1 px-1 rounded-[var(--ui-radius-sm)] border text-[10px] transition-all cursor-pointer
                 {petPrefs.eyeTracking ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-zinc-200'}"
          use:tooltip={{ text: petPrefs.eyeTracking ? t.overlay.eyeTrackingDisable : t.overlay.eyeTrackingEnable, position: 'top' }}
        >
          <Eye class="w-3 h-3" />
          <span class="text-[8px]">{t.overlay.windowEye} · {petPrefs.eyeTracking ? t.overlay.stateOn : t.overlay.stateOff}</span>
        </button>
        <button
          onclick={() => void dispatchAction('clickThrough')}
          class="flex flex-col items-center gap-0.5 py-1 px-1 rounded-[var(--ui-radius-sm)] border text-[10px] transition-all cursor-pointer
                 {syncClickThrough ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-zinc-200'}"
          use:tooltip={{ text: syncClickThrough ? t.overlay.clickThroughDisable : t.overlay.clickThroughEnable, position: 'top' }}
        >
          <MousePointer class="w-3 h-3" />
          <span class="text-[8px]">{t.overlay.windowThrough} · {syncClickThrough ? t.overlay.stateOn : t.overlay.stateOff}</span>
        </button>
        <button
          onclick={() => void dispatchAction('alwaysOnTop')}
          class="flex flex-col items-center gap-0.5 py-1 px-1 rounded-[var(--ui-radius-sm)] border text-[10px] transition-all cursor-pointer
                 {syncAlwaysOnTop ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:text-zinc-200'}"
          use:tooltip={{ text: syncAlwaysOnTop ? t.overlay.pinDisable : t.overlay.pinEnable, position: 'top' }}
        >
          <Pin class="w-3 h-3" />
          <span class="text-[8px]">{t.overlay.windowTop} · {syncAlwaysOnTop ? t.overlay.stateOn : t.overlay.stateOff}</span>
        </button>
      </div>
    </details>
    <div class="pt-1 border-t border-zinc-800/80">
      <button
        onclick={() => void dispatchAction('close')}
        use:tooltip={{ text: t.overlay.closeOverlay, position: 'top' }}
        class="w-full flex items-center justify-center gap-1 py-1 px-2 rounded-[var(--ui-radius-sm)] text-[10px] text-zinc-400 hover:text-red-300 hover:bg-red-950/40 border border-transparent hover:border-red-900/50 transition-all cursor-pointer"
      >
        <X class="w-3 h-3" />
        <span>{t.overlay.closeOverlay}</span>
      </button>
    </div>
  </div>
</div>
