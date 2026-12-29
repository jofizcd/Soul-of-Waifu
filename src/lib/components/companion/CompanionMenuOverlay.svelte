<script lang="ts">
  import { onMount } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { listen } from '@tauri-apps/api/event';
  import { getCurrentWindow, LogicalSize } from '@tauri-apps/api/window';
  import { companionStore } from '../../stores/companion.svelte';
  import { sizePresetForWidth, petSizeFor } from './menu-model';
  import CompanionMenuPanel from './CompanionMenuPanel.svelte';
  import { companionFocus } from '../../stores/companion-focus.svelte';
  import { isCompanionToolAllowed } from '../../tools/registry';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { resolveVisualMode } from '../../utils/visual-mode';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruCompanion, enCompanion } from '../../i18n/companion';
  import { isTauri } from '../../ipc';
  import { tooltip } from '../../utils/tooltip';
  const t = $derived(i18n.pick(ruCompanion, enCompanion));
  let petPrefs = $state(companionStore.loadPetPrefs());
  let motionGroups = $state<string[]>([]);
  let textChatActive = $state(false);
  let sleepGuess = $state(companionStore.isSleeping);
  let scenarios = $state<Array<{ id: string; name: string; trigger: string; steps: unknown[]; enabled: boolean }>>([]);
  let reminders = $state<Array<{ id: string; text: string; dueAt: number; repeat: string }>>([]);
  let syncChar = $state<any>(null);
  let chatLabel = $state('');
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
  let cloudVoice=$state(false),quickVoice=$state(false);
  let desktopMode=$state(''),pinned=$state(false);
  const char = $derived(syncChar || companionStore.activeCharacter || null);
  const charAvatar = $derived(resolveAvatarUrl((char as any)?.avatar));
  const visual = $derived(resolveVisualMode(char));
  let panelHeight = $state(0);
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
  let menuRevision = $state(0);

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
    if (typeof payload.chatLabel === 'string') chatLabel = payload.chatLabel;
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
    cloudVoice=!!payload.cloudVoice;
    quickVoice=!!payload.quickVoice;
    desktopMode=payload.desktopMode||'';
    pinned=!!payload.pinned;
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
  function keepMenuOpen(action: string): boolean {
    return action.startsWith('motion:') || action.startsWith('preset:')
      || action.startsWith('size:')
      || action.startsWith('vision.')
      || action.startsWith('focus.')
      || action === 'telemetry.toggle'
      || action === 'speakgap.cycle'
      || action === 'eyeTracking'
      || action === 'clickThrough'
      || action === 'alwaysOnTop';
  }

  async function dispatchAction(action: string) {
    if (action === 'sleep') sleepGuess = !sleepGuess;
    if (action === 'vision.toggle') {
      petPrefs = { ...petPrefs, passiveVisionEnabled: !petPrefs.passiveVisionEnabled };
    }
    if (action === 'vision.semantic') petPrefs = { ...petPrefs, semanticVisionEnabled: !petPrefs.semanticVisionEnabled };
    if (action === 'vision.remote') petPrefs = { ...petPrefs, remoteVisionEnabled: !petPrefs.remoteVisionEnabled };
    if (action === 'telemetry.toggle') {
      petPrefs = { ...petPrefs, telemetryEnabled: !petPrefs.telemetryEnabled };
    }
    if (action.startsWith('preset:')) {
      petPrefs = { ...petPrefs, proactivityPreset: action.slice('preset:'.length) as typeof petPrefs.proactivityPreset };
    }
    if (action === 'speakgap.cycle') {
      const order = [3, 5, 10, 15, 30, 60];
      const i = order.indexOf(petPrefs.speakGapMin ?? 5);
      petPrefs = { ...petPrefs, speakGapMin: order[(i + 1) % order.length] };
    }
    if (action === 'vision.interval') {
      const order = [10, 20, 30, 60, 120, 180, 300];
      const i = order.indexOf(petPrefs.visionIntervalSec ?? 120);
      petPrefs = { ...petPrefs, visionIntervalSec: order[(i + 1) % order.length] };
    }
    if (action === 'vision.threshold') {
      const order = [4, 8, 12, 16];
      const i = order.indexOf(petPrefs.visionThreshold ?? 8);
      petPrefs = { ...petPrefs, visionThreshold: order[(i + 1) % order.length] };
    }
    if (action === 'eyeTracking') petPrefs = { ...petPrefs, eyeTracking: !petPrefs.eyeTracking };
    if (action === 'clickThrough') syncClickThrough = !syncClickThrough;
    if (action === 'alwaysOnTop') syncAlwaysOnTop = !syncAlwaysOnTop;
    if (action.startsWith('size:')) {
      const size = petSizeFor(action.slice('size:'.length) as 'small' | 'medium' | 'large');
      petPrefs = { ...petPrefs, width: size.w, height: size.h };
    }
    if (action === 'focus.start' || action === 'focus.stop') {
      syncFocusActive = action === 'focus.start';
      syncFocusLabel = '';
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
    if (keepMenuOpen(action)) return;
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

  $effect(() => {
    if (!isTauri() || !panelHeight) return;
    void getCurrentWindow().setSize(new LogicalSize(296, Math.ceil(panelHeight) + 16))
      .catch((error) => console.warn('[CompanionMenuOverlay] menu resize failed:', error));
  });

  onMount(() => {
    neutralizeDocument();
    reloadPrefs();
    let unlistenOpen: (() => void) | undefined;
    let unlistenState: (() => void) | undefined;
    let unlistenChar: (() => void) | undefined;
    let unlistenScenarios: (() => void) | undefined;
    let unlistenWake: (() => void) | undefined;
    let unlistenLang: (() => void) | undefined;

    void (async () => {
      try {
        unlistenOpen = await listen('companion_menu_opened', (event: any) => {
          menuRevision += 1;
          reloadPrefs();
          if (event.payload?.data) {
            applySyncData(event.payload.data);
          }
        });

        unlistenState = await listen('companion_menu_sync', (event: any) => {
          applySyncData(event.payload);
        });

        if (isTauri()) await invoke('companion_menu_ready');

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
      window.removeEventListener('keydown', handleKeyDown);
      docStyleEl?.remove();
      docStyleEl = null;
      for (const fn of [unlistenOpen, unlistenState, unlistenChar, unlistenScenarios, unlistenWake, unlistenLang]) {
        try {
          const r = (fn as any)?.();
          if (r && typeof r.catch === 'function') r.catch(() => {});
        } catch {}
      }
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
  style:--companion-menu-height="440px"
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
  {#key menuRevision}
    <CompanionMenuPanel
      charName={(char as any)?.name || ''}
      charAvatar={charAvatar}
      visualKind={visual.kind}
      mood={syncMood}
      chatLabel={chatLabel}
      thinking={syncThinking}
      voiceOn={syncVoiceOn}
      textChatActive={textChatActive}
      isSleeping={sleepGuess}
      proactivityPreset={(petPrefs as any).proactivityPreset || 'normal'}
      speakGapMin={petPrefs.speakGapMin ?? 5}
      passiveVisionEnabled={petPrefs.passiveVisionEnabled}
      visionIntervalSec={petPrefs.visionIntervalSec ?? 120}
      visionThreshold={petPrefs.visionThreshold ?? 8}
      semanticVisionEnabled={petPrefs.semanticVisionEnabled}
          remoteVisionEnabled={petPrefs.remoteVisionEnabled}
      telemetryEnabled={petPrefs.telemetryEnabled !== false}
      {desktopMode} {pinned} {cloudVoice} {quickVoice}
      eyeTracking={petPrefs.eyeTracking}
      clickThrough={syncClickThrough}
      alwaysOnTop={syncAlwaysOnTop}
      sizePreset={currentSizePreset()}
      focusActive={menuFocusActive}
      focusLabel={menuFocusLabel}
      motionGroups={motionGroups}
      scenarios={scenarios as any}
      reminders={reminders as any}
      screenDenied={!isCompanionToolAllowed('take_screenshot')}
      clipboardDenied={!isCompanionToolAllowed('read_clipboard')}
      bind:panelHeight
      bind:wakePhrases
      bind:wakeMode={wakeModeSel}
      onAction={(id) => void dispatchAction(id)}
      onClose={() => void closeWindow()}
      onSaveWake={() => void saveWake()}
      onCancelReminder={cancelReminder}
      onHeaderMouseDown={handleHeaderMouseDown}
    />
  {/key}
</div>
