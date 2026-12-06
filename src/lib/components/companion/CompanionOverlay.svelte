<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import {
    companionStore,
    normalizePetSize,
    PET_DEFAULT_SIZE,
    PET_DROWSY_AFTER_MIN,
  } from '../../stores/companion.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { companionFocus } from '../../stores/companion-focus.svelte';
  import { COMPANION_MAX_TOOL_STEPS } from '../../agents/companion-brain';
  import { settingsStore } from '../../stores/settings.svelte';
  import { ttsStore } from '../../stores/tts.svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { listen, emit } from '@tauri-apps/api/event';
  import { LogicalPosition, LogicalSize } from '@tauri-apps/api/dpi';
  import CompanionHud from './hud/CompanionHud.svelte';
  import CompanionSubtitles from './CompanionSubtitles.svelte';
  import { petSizeFor, sizePresetForWidth, SCENARIO_MENU_LIMIT } from './menu-model';
  import { isToolDenied } from '../../tools/registry';
  import {
    MousePointer, Eye, Pin, MessageCircle, Keyboard,
    Activity, Brain, Mic, MicOff, Check, X, AlertCircle,
    Heart, Camera, Clipboard, Maximize2, Send, Play, Sparkles, Moon, BookOpen, Timer,
    Trash2, Ear, Hand, Gauge,
  } from 'lucide-svelte';
  import { companionPhysics } from '../visualization/companion-physics';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { tooltip } from '../../utils/tooltip';
  import { osFamily } from '../../utils/platform';
  import { platformUnsupportedMessage } from '../../utils/platform-errors';
  import { appLogger } from '../../utils/logger';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruCompanion, enCompanion } from '../../i18n/companion';
  import ModelStage from '../visualization/ModelStage.svelte';
  import { EmotionImageSource } from '../visualization/emotion-image.svelte';
  import { resolveVisualMode } from '../../utils/visual-mode';
  import { resolveSowEmotion } from '../../avatar/emotion';
  import { buildSpeakParams } from '../../utils/tts-model-registry';
  import { isTauri } from '../../ipc';
  import { COMPANION_CHAR_STASH_KEY } from '../../stores/companion.svelte';
  const t = $derived(i18n.pick(ruCompanion, enCompanion));
  function proposalStepLabel(kind: string): string {
    const v = t.view;
    switch (kind) {
      case 'open_app': return v.stepOpenApp;
      case 'focus_window': return v.stepFocusWindow;
      case 'close_app': return v.stepCloseApp;
      case 'open_folder': return v.stepOpenFolder;
      case 'open_url': return v.stepOpenUrl;
      case 'type': return v.stepType;
      case 'hotkey': return v.stepHotkey;
      case 'media': return v.stepMedia;
      case 'say': return v.stepSay;
      default: return v.stepDelay;
    }
  }
  interface Props {
    onClose?: () => void;
  }
  let { onClose }: Props = $props();
  const char = $derived(companionStore.activeCharacter || null);
  const charAvatar = $derived(resolveAvatarUrl((char as any)?.avatar));
  const visual = $derived(resolveVisualMode(char));
  const show3d = $derived(visual.kind === 'sowlive' || visual.kind === 'vrm');
  let stageStatus = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const MOOD_TO_EMOTION: Record<string, string> = {
    neutral: 'neutral',
    curious: 'curiosity',
    warm: 'love',
    amused: 'amusement',
    concerned: 'confusion',
    playful: 'joy',
    relaxed: 'relief',
    sleepy: 'neutral',
    melancholy: 'sadness',
    excited: 'excitement',
  };
  const overlayEmotion = $derived.by(() => {
    const directEmo = (companionStore.currentEmotion || '').trim().toLowerCase();
    if (directEmo && directEmo !== 'neutral') {
      return directEmo;
    }
    return MOOD_TO_EMOTION[companionStore.mood] ?? 'neutral';
  });
  const exprFolder = $derived(
    visual.kind === 'sprite' ? ((char as any)?.expression_images_folder || '') : '',
  );
  const emotionImage = new EmotionImageSource();
  const spriteSrc = $derived(emotionImage.src);
  $effect(() => {
    if (exprFolder) void emotionImage.resolve(exprFolder, overlayEmotion);
    else emotionImage.clear();
  });
  let lastCompanionEmotion = '';
  $effect(() => {
    const emo = overlayEmotion || 'neutral';
    if (visual.kind !== 'sowlive' || !stageRef || stageStatus !== 'ready' || emo === lastCompanionEmotion) return;
    lastCompanionEmotion = emo;
    try {
      stageRef.direct([{ sender: 'character', emotion: emo, text: '', timestamp: Date.now() }]);
    } catch {}
  });
  const spriteActive = $derived(visual.kind === 'sprite' && !!spriteSrc);
  const portraitActive = $derived(
    spriteActive ? false : show3d ? stageStatus === 'error' : true,
  );
  const modelMissing = $derived(
    visual.mode !== 'Nothing' && portraitActive && stageStatus !== 'loading',
  );
  const mouth = $derived(ttsStore.mouthLevel);
  const fps = $derived(
    parseInt(String((settingsStore as any).modules?.targetFps || '60'), 10) || 60,
  );
  const busySpeaking = $derived(
    !!ttsStore.speakingMessageId || !!(ttsStore as any).synthesizingMessageId,
  );
  async function handleMicToggle() {
    if (companionStore.voiceOn) {
      companionStore.stopVoice();
      return;
    }
    const result = await companionStore.startVoice();
    if (result === 'busy') {
      sow_toast(t.view.toastMicBusy, t.view.toastCompanionTitle, 'warning', 4000);
    } else if (result === 'mic-denied') {
      sow_toast(t.view.toastMicDenied, t.view.toastCompanionTitle, 'warning', 4000);
    } else if (result === 'no-model') {
      sow_toast(t.view.toastNoSttModel, t.view.toastCompanionTitle, 'warning', 7000);
    } else if (result === 'no-recognition') {
      sow_toast(t.view.toastNoRecognition, t.view.toastCompanionTitle, 'warning', 5000);
    }
  }
  let voicedSeq = 0;
  function stripSpokenActions(s: string): string {
    return s
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/\*[^*\n]+\*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  async function speakOut(text: string) {
    const c: any = companionStore.activeCharacter;
    if (!c || !text.trim()) return;
    const spoken = stripSpokenActions(text);
    if (!spoken) return;
    await companionStore.refreshSettings();
    const sys: any = (settingsStore as any)?.system;
    try {
      await ttsStore.speakMessage(c.name || 'Companion', `companion_${Date.now()}`, spoken, {
        voiceType: c.voice_type || c.voice,
        mode: sys?.ttsVoicingMode || 'Voice Everything',
        customRegex: sys?.ttsCustomRegex || '',
        langHint: i18n.localeTag,
        volume: c?.tts_volume ?? 100,
        speak: buildSpeakParams(c),
        persist: false,
      });
    } catch (err) {
      console.warn('[CompanionOverlay] speak failed:', err);
    }
  }
  $effect(() => {
    const seq = companionStore.voiceSeq;
    const line = companionStore.voiceLine;
    if (seq > voicedSeq) {
      voicedSeq = seq;
      if (line && !document.hidden) void speakOut(line);
    }
  });
  let displayedSubtitle = $state('');
  let subtitleFading = $state(false);
  let subtitleLingerTimer: ReturnType<typeof setTimeout> | null = null;
  let subtitleFadeTimer: ReturnType<typeof setTimeout> | null = null;

  $effect(() => {
    const line = companionStore.speechBubbleText;
    if (line && line.trim()) {
      displayedSubtitle = line;
      subtitleFading = false;
      if (subtitleLingerTimer) {
        clearTimeout(subtitleLingerTimer);
        subtitleLingerTimer = null;
      }
      if (subtitleFadeTimer) {
        clearTimeout(subtitleFadeTimer);
        subtitleFadeTimer = null;
      }

      if (!busySpeaking) {
        const lingerMs = Math.max(4500, Math.min(8500, line.length * 80));
        subtitleLingerTimer = setTimeout(() => {
          subtitleLingerTimer = null;
          subtitleFading = true;
          subtitleFadeTimer = setTimeout(() => {
            subtitleFadeTimer = null;
            subtitleFading = false;
            displayedSubtitle = '';
            if (companionStore.speechBubbleText === line) {
              companionStore.speechBubbleText = '';
            }
          }, 700);
        }, lingerMs);
      }
    } else if (!line && !subtitleFading && displayedSubtitle) {
      subtitleFading = true;
      subtitleFadeTimer = setTimeout(() => {
        subtitleFadeTimer = null;
        subtitleFading = false;
        displayedSubtitle = '';
      }, 700);
    }
  });

  let prevBusySpeaking = false;
  $effect(() => {
    const isBusy = busySpeaking;
    if (prevBusySpeaking && !isBusy && displayedSubtitle) {
      if (subtitleLingerTimer) clearTimeout(subtitleLingerTimer);
      const lingerMs = Math.max(4500, Math.min(8500, displayedSubtitle.length * 80));
      subtitleLingerTimer = setTimeout(() => {
        subtitleLingerTimer = null;
        subtitleFading = true;
        subtitleFadeTimer = setTimeout(() => {
          subtitleFadeTimer = null;
          subtitleFading = false;
          displayedSubtitle = '';
          companionStore.speechBubbleText = '';
        }, 700);
      }, lingerMs);
    }
    prevBusySpeaking = isBusy;
  });






  function replaySubtitle() {
    if (displayedSubtitle.trim()) void speakOut(displayedSubtitle);
  }

  let petPrefs = $state({ ...companionStore.loadPetPrefs() });
  const companionFraming = 'full' as const;
  function reloadPrefs() {
    petPrefs = { ...companionStore.loadPetPrefs() };
  }
  let sleepTimer: ReturnType<typeof setInterval> | null = null;
  let idleUnsupportedLogged = false;
  async function sleepTick() {
    if (document.hidden || !isTauri()) return;
    let idleMs: number;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      idleMs = await invoke<number>('companion_get_idle_ms');
    } catch (err) {
      if (!idleUnsupportedLogged) {
        idleUnsupportedLogged = true;
        const msg = platformUnsupportedMessage(err);
        if (msg) appLogger.warn('platform', msg);
      }
      return;
    }
    if (!Number.isFinite(idleMs)) return;
    const sleepMs = (petPrefs.sleepAfterMin || 15) * 60_000;
    const drowsyMs = PET_DROWSY_AFTER_MIN * 60_000;
    if (idleMs >= sleepMs) {
      companionStore.goToSleep();
    } else if (idleMs >= drowsyMs) {
      companionStore.becomeDrowsy();
    } else if (companionStore.isSleeping) {
      await companionStore.userReturned();
    } else if (companionStore.isDrowsy) {
      companionStore.clearDrowsy();
    }
  }
  let textChat = $state(false);
  let chatInputEl: HTMLInputElement | null = $state(null);
  let chatDraft = $state('');
  async function submitChat() {
    const text = chatDraft.trim();
    if (!text) return;
    chatDraft = '';
    await companionStore.userSaid(text);
  }
  let menuShown = $state(false);
  let menuPos = $state({ x: 20, y: 60 });
  const fallbackScenarioList = $derived.by((): Array<{ id: string; name: string; trigger: string; enabled: boolean }> => {
    try {
      return companionStore.listScenarios().slice(0, SCENARIO_MENU_LIMIT) as any;
    } catch {
      return [];
    }
  });
  const MENU_WIDTH = 236;
  const MENU_HEIGHT = 560;


  let wakePhrasesFb = $state('');
  let wakeModeFb = $state<'name-only' | 'wake-word' | 'always'>('name-only');
  function loadWakeFb() {
    try {
      companionStore.syncWake();
    } catch {}
    try {
      const name = (char as any)?.name || '';
      const w = companionStore.getWake(name) as any;
      wakePhrasesFb = ((w?.phrases || []) as string[]).join(', ');
      wakeModeFb = w?.mode === 'wake-word' || w?.mode === 'always' ? w.mode : 'name-only';
    } catch {}
  }
  function saveWakeFb() {
    try {
      const name = (companionStore.activeCharacter as any)?.name || (char as any)?.name || '';
      if (!name) return;
      const phrases = wakePhrasesFb.split(',').map((s) => s.trim()).filter(Boolean);
      companionStore.setWake(name, { phrases, mode: wakeModeFb });
      reloadPrefs();
    } catch (err) {
      console.warn('[CompanionOverlay] wake save failed:', err);
    }
  }

  function openMenuAt(clientX: number, clientY: number) {
    if (isTauri()) return;    const winW = petPrefs.width || PET_DEFAULT_SIZE.w;
    const winH = petPrefs.height || PET_DEFAULT_SIZE.h;

    let posX = clientX;
    let posY = clientY;


    if (posX + MENU_WIDTH > winW - 8) {
      posX = Math.max(8, winW - MENU_WIDTH - 8);
    } else {
      posX = Math.max(8, posX);
    }

    if (posY + MENU_HEIGHT > winH - 8) {
      posY = Math.max(8, winH - MENU_HEIGHT - 8);
    } else {
      posY = Math.max(8, posY);
    }

    menuPos = { x: posX, y: posY };
    menuShown = true;
    loadWakeFb();
  }

  let menuDrag = $state<{
    startMX: number;
    startMY: number;
    startX: number;
    startY: number;
  } | null>(null);

  function handleMenuHeaderMouseDown(e: MouseEvent) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    e.preventDefault();
    e.stopPropagation();
    menuDrag = {
      startMX: e.clientX,
      startMY: e.clientY,
      startX: menuPos.x,
      startY: menuPos.y,
    };
    window.addEventListener('mousemove', handleMenuHeaderMouseMove);
    window.addEventListener('mouseup', handleMenuHeaderMouseUp, { once: true });
  }

  function handleMenuHeaderMouseMove(e: MouseEvent) {
    if (!menuDrag) return;
    const dx = e.clientX - menuDrag.startMX;
    const dy = e.clientY - menuDrag.startMY;
    const winW = petPrefs.width || PET_DEFAULT_SIZE.w;
    const winH = petPrefs.height || PET_DEFAULT_SIZE.h;
    const newX = Math.max(8, Math.min(winW - MENU_WIDTH - 8, menuDrag.startX + dx));
    const newY = Math.max(8, Math.min(winH - MENU_HEIGHT - 8, menuDrag.startY + dy));
    menuPos = { x: newX, y: newY };
  }

  function handleMenuHeaderMouseUp() {
    window.removeEventListener('mousemove', handleMenuHeaderMouseMove);
    menuDrag = null;
  }


  async function handleContextMenu(e: MouseEvent) {
    const t = e.target as HTMLElement | null;
    if (t?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
    e.preventDefault();
    e.stopPropagation();
    hideMenuNow();
    if (isTauri()) {
      try {
        const charPayload = char ? {
          id: (char as any).id,
          name: (char as any).name,
          avatar: (char as any).avatar,
          vrm_model_file: (char as any).vrm_model_file,
        } : null;

        const payload = {
          motions: motionGroups,
          textChat,
          char: charPayload,
          voiceOn: companionStore.voiceOn,
          clickThrough: companionStore.clickThrough,
          alwaysOnTop: companionStore.alwaysOnTop,
          mood: companionStore.mood,
          thinking: companionStore.thinking,


          scenarios: (() => { try { companionStore.syncScenarios(); return companionStore.listScenarios(); } catch { return []; } })(),


          petPrefs: { ...petPrefs },
          isSleeping: companionStore.isSleeping,
          focusActive: companionFocus.phase !== 'idle',
          focusLabel: companionFocus.phase !== 'idle' ? companionFocus.remainingLabel() : '',
        };

        await invoke('open_companion_menu_window', {
          screenX: e.screenX,
          screenY: e.screenY,
          payload,
        });
        try {
          await emit('companion_menu_sync', payload);
        } catch {}
      } catch (err) {
        console.warn('[CompanionOverlay] open_companion_menu_window failed:', err);
      }
      return;
    }
    openMenuAt(e.clientX, e.clientY);
  }


  function handleWindowContextMenu(e: MouseEvent) {
    void handleContextMenu(e);
  }


  function hideMenuNow() {
    menuShown = false;
  }
  function toggleEyeTracking() {
    const on = !petPrefs.eyeTracking;
    companionStore.savePetPrefs({ eyeTracking: on });
    reloadPrefs();
  }
  function wakeModeKey(): 'name-only' | 'wake-word' | 'always' {
    try {
      const name = (char as any)?.name || '';
      const m = (companionStore.getWake(name) as any)?.mode;
      if (m === 'wake-word' || m === 'always') return m;
    } catch {}
    return 'name-only';
  }
  function wakeModeLabel(): string {
    const m = wakeModeKey();
    if (m === 'wake-word') return t.view.wakeWord;
    if (m === 'always') return t.view.wakeAlways;
    return t.view.wakeNameOnly;
  }
  type HudTab = 'state' | 'thoughts' | 'events' | 'trace';
  let hud: HudTab | null = $state(null);
  let hudTab: HudTab = $state('state');
  let hudTimer: ReturnType<typeof setTimeout> | null = null;
  let hudPinned = $state(false);
  function showHud(which: HudTab) {
    hud = which;
    hudTab = which;
    if (hudPinned) return;
    if (hudTimer) clearTimeout(hudTimer);
    hudTimer = setTimeout(() => {
      hud = null;
      hudTimer = null;
    }, which === 'state' ? 7000 : 12000);
  }
  function pinHud(pinned: boolean) {
    hudPinned = pinned;
    if (pinned) {
      if (hudTimer) clearTimeout(hudTimer);
      hudTimer = null;
    } else if (hud) {
      showHud(hudTab);
    }
  }
  let motionGroups = $state<string[]>([]);
  onMount(() => {
    companionStore.setMotionPlayer(async (group, index) => {
      try {
        return (await stageRef?.playMotion?.(group, index)) ?? false;
      } catch {
        return false;
      }
    });
    void refreshMotionGroups();
  });
  async function refreshMotionGroups() {
    try {
      const groups = stageRef?.listMotionGroups?.() ?? [];
      motionGroups = Array.isArray(groups) ? groups.filter((g: unknown) => typeof g === 'string').slice(0, 12) : [];
    } catch {
      motionGroups = [];
    }
  }
  $effect(() => {
    if (stageStatus === 'ready') void refreshMotionGroups();
  });
  function currentSizePreset(): 'small' | 'medium' | 'large' {
    return sizePresetForWidth(petPrefs.width);
  }
  let lastActionTime = 0;
  let lastActionName = '';
  async function runMenuAction(id: string) {
    const now = Date.now();
    if (lastActionName === id && now - lastActionTime < 500) {
      return;
    }
    lastActionName = id;
    lastActionTime = now;
    switch (id) {
      case 'say':
        await companionStore.speakNow();
        break;
      case 'mic':
        await handleMicToggle();
        break;
      case 'textChat':
        textChat = !textChat;
        if (textChat) {
          if (companionStore.clickThrough) {
            void companionStore.setClickThrough(false);
          }
          syncHitboxesWithRust();
          setTimeout(() => {
            chatInputEl?.focus();
          }, 60);
          if (isTauri()) {
            void (async () => {
              try {
                const { getCurrentWindow } = await import('@tauri-apps/api/window');
                await getCurrentWindow().setFocus();
              } catch {}
            })();
          }
        } else {
          syncHitboxesWithRust();
        }
        break;
      case 'pet':
        companionStore.onUserClick();
        break;
      case 'sleep':
        if (companionStore.isSleeping) companionStore.wakeUp();
        else companionStore.goToSleep();
        break;
      case 'vision.toggle': {
        const p = companionStore.loadPetPrefs();
        companionStore.savePetPrefs({
          passiveVisionEnabled: !p.passiveVisionEnabled,
          visionOnboarded: true,
        });
        reloadPrefs();
        break;
      }
      case 'vision.interval': {
        const p = companionStore.loadPetPrefs();
        const order = [60, 120, 180, 300];
        const i = order.indexOf(p.visionIntervalSec);
        companionStore.savePetPrefs({
          visionIntervalSec: order[(i + 1 + order.length) % order.length] as 60 | 120 | 180 | 300,
        });
        reloadPrefs();
        break;
      }
      case 'vision.threshold': {
        const p = companionStore.loadPetPrefs();
        const order = [4, 8, 12, 16] as const;
        const i = (order as readonly number[]).indexOf(p.visionThreshold);
        companionStore.savePetPrefs({
          visionThreshold: order[(i + 1 + order.length) % order.length],
        });
        reloadPrefs();
        break;
      }
      case 'telemetry.toggle': {
        const p = companionStore.loadPetPrefs();
        companionStore.savePetPrefs({ telemetryEnabled: !p.telemetryEnabled });
        reloadPrefs();
        break;
      }
      case 'speakgap.cycle': {
        const p = companionStore.loadPetPrefs();
        const order = [3, 5, 10, 15, 30, 60] as const;
        const i = (order as readonly number[]).indexOf(p.speakGapMin);
        companionStore.savePetPrefs({
          speakGapMin: order[(i + 1 + order.length) % order.length],
        });
        reloadPrefs();
        break;
      }
      case 'quick.screen':
        await companionStore.lookAtScreen({ forceApproved: false });
        break;
      case 'quick.clipboard':
        await companionStore.analyzeClipboard();
        break;
      case 'quick.mind':
        await companionStore.recallMind();
        break;
      case 'day.review':
        await companionStore.reviewDay();
        break;
      case 'vision.clear':
        companionStore.clearVisionEpisodes();
        break;
      case 'sysinfo': {
        try {
          const metrics = await invoke<any>('companion_get_system_info');
          const cpu = Number(metrics.cpu_usage_percent);
          const cpuStr = Number.isFinite(cpu) ? cpu.toFixed(1) : String(metrics.cpu_usage_percent);
          const usedGb = Number(metrics.ram_used_mb) / 1024;
          const totalGb = Number(metrics.ram_total_mb) / 1024;
          const memStr = Number.isFinite(usedGb) && Number.isFinite(totalGb)
            ? `${usedGb.toFixed(1)}/${totalGb.toFixed(1)} GB`
            : `${metrics.ram_used_mb}/${metrics.ram_total_mb} MB`;
          const line = t.view.toastSystemInfo.replace('{cpu}', cpuStr).replace('{mem}', memStr);
          companionStore.wakeUp();
          companionStore.speakLine(line, 'neutral');
        } catch (err) {
          console.warn('[CompanionOverlay] sysinfo failed', err);
        }
        break;
      }
      case 'interrupt':
        companionStore.onInterruptedByUser();
        break;
      case 'wake.cycle': {
        try {
          const name = (companionStore.activeCharacter as any)?.name || (char as any)?.name || '';
          if (name) {


            try { companionStore.syncWake(); } catch {}
            const cur = companionStore.getWake(name) as any;
            const order = ['name-only', 'wake-word', 'always'] as const;
            const i = order.indexOf(cur?.mode ?? 'name-only');
            companionStore.setWake(name, { mode: order[(i + 1 + order.length) % order.length] });
          }
        } catch {}
        break;
      }
      case 'hud.state':
        showHud('state');
        break;
      case 'eyeTracking':
        toggleEyeTracking();
        break;
      case 'clickThrough':
        await companionStore.setClickThrough(!companionStore.clickThrough);
        break;
      case 'alwaysOnTop':
        await companionStore.setAlwaysOnTop(!companionStore.alwaysOnTop);
        break;
      case 'close':
        handleClose();
        break;
      case 'focus.start':
        companionStore.startFocusSession(25);
        break;
      case 'focus.stop':
        companionStore.stopFocusSession();
        break;
      default:
        if (id.startsWith('motion:')) {
          await companionStore.runMotion(id.slice('motion:'.length), 0);
        } else if (id.startsWith('wake.save:')) {


          try {
            const rest = id.slice('wake.save:'.length);
            const sep = rest.indexOf(':');
            const mode = (sep >= 0 ? rest.slice(0, sep) : rest) as 'name-only' | 'wake-word' | 'always';
            const phrasesRaw = sep >= 0 ? decodeURIComponent(rest.slice(sep + 1)) : '';
            const name = (companionStore.activeCharacter as any)?.name || (char as any)?.name || '';
            if (name && (mode === 'name-only' || mode === 'wake-word' || mode === 'always')) {
              const phrases = phrasesRaw.split(',').map((s) => s.trim()).filter(Boolean);
              companionStore.setWake(name, { phrases, mode });
              reloadPrefs();
            }
          } catch (err) {
            console.warn('[CompanionOverlay] wake.save failed:', err);
          }
        } else if (id.startsWith('preset:')) {
          const p = id.slice('preset:'.length) as 'quiet' | 'normal' | 'talkative';
          if (p === 'quiet' || p === 'normal' || p === 'talkative') {
            companionStore.applyProactivityPreset(p);
            reloadPrefs();
          }
        } else if (id.startsWith('size:')) {
          const preset = id.slice('size:'.length) as 'small' | 'medium' | 'large';
          const size = petSizeFor(preset);
          await companionStore.setPetSize(size.w, size.h);
        } else if (id.startsWith('scenario:run:')) {
          await companionStore.runScenario(id.slice('scenario:run:'.length));
        }
        break;
    }
    hideMenuNow();
  }

  let ambientTimer: ReturnType<typeof setInterval> | null = null;
  let stageRef: any = $state(null);
  let lastVoicedMotionSeq = 0;
  $effect(() => {
    const seq = companionStore.voiceSeq;
    if (seq > lastVoicedMotionSeq && stageRef) {
      lastVoicedMotionSeq = seq;
      const emo = overlayEmotion || 'neutral';
      const motion = resolveSowEmotion(emo).motion || 'nod';
      void stageRef.playMotion(motion);
    }
  });
  async function ambientTick() {
    if (document.hidden) return;
    if (companionStore.isSleeping || companionStore.isDrowsy) return;
    if (busySpeaking || companionStore.thinking || companionStore.approvalRequest) return;
    if (!stageRef || Math.random() >= 0.3) return;
    try {
      const groups: string[] = stageRef.listMotionGroups() ?? [];
      if (!groups.length) return;
      const idle =
        groups.find((g) => g.toLowerCase() === 'idle') ??
        groups.find((g) => g.toLowerCase() === 'neutral') ??
        groups[Math.floor(Math.random() * groups.length)];
      await stageRef.playMotion(idle, 0);
    } catch {}
  }
  let suppressClickUntil = 0;
  let wheelSaveTimer: ReturnType<typeof setTimeout> | null = null;
  let inertiaRaf = 0;
  interface DragState {
    startSX: number;
    startSY: number;
    startWX: number;
    startWY: number;
    scale: number;
    moved: boolean;
    trail: Array<{ t: number; x: number; y: number }>;
    pendingX: number;
    pendingY: number;
  }
  let drag: DragState | null = null;
  let winPosInFlight = false;
  let nextWinPos: { x: number; y: number } | null = null;

  async function currentWin() {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    return getCurrentWindow();
  }

  async function flushWinPos() {
    if (winPosInFlight || !nextWinPos) return;
    winPosInFlight = true;
    const target = nextWinPos;
    nextWinPos = null;
    try {
      const win = await currentWin();
      await win.setPosition(new LogicalPosition(target.x, target.y));
    } catch {} finally {
      winPosInFlight = false;
      if (nextWinPos) {
        requestAnimationFrame(() => void flushWinPos());
      }
    }
  }

  function queueWinPos(x: number, y: number) {
    nextWinPos = { x, y };
    if (!winPosInFlight) {
      void flushWinPos();
    }
  }

  function stopInertia() {
    if (inertiaRaf) {
      cancelAnimationFrame(inertiaRaf);
      inertiaRaf = 0;
    }
    nextWinPos = null;
    companionPhysics.halt();
  }

  async function handleFigureMouseDown(e: MouseEvent) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    if (!isTauri()) return;
    hideMenuNow();
    stopInertia();
    try {
      const win = await currentWin();
      const [pos, scale] = await Promise.all([win.outerPosition(), win.scaleFactor()]);
      const now = performance.now();
      drag = {
        startSX: e.screenX,
        startSY: e.screenY,
        startWX: pos.x / scale,
        startWY: pos.y / scale,
        scale,
        moved: false,
        trail: [{ t: now, x: e.screenX, y: e.screenY }],
        pendingX: pos.x / scale,
        pendingY: pos.y / scale,
      };
      window.addEventListener('mousemove', handleDragMove);
      window.addEventListener('mouseup', handleDragUp, { once: true });
    } catch {
      drag = null;
    }
  }

  function handleDragMove(e: MouseEvent) {
    const d = drag;
    if (!d) return;
    const dx = (e.screenX - d.startSX) / d.scale;
    const dy = (e.screenY - d.startSY) / d.scale;
    if (!d.moved && Math.abs(e.screenX - d.startSX) + Math.abs(e.screenY - d.startSY) > 3) {
      d.moved = true;
    }
    const now = performance.now();
    const lastTrail = d.trail[d.trail.length - 1];
    const dtMs = Math.max(1, now - (lastTrail?.t ?? now));
    const stepDx = (e.screenX - (lastTrail?.x ?? e.screenX)) / d.scale;
    const stepDy = (e.screenY - (lastTrail?.y ?? e.screenY)) / d.scale;
    companionPhysics.feedMovement(stepDx, stepDy, dtMs);

    d.trail.push({ t: now, x: e.screenX, y: e.screenY });
    while (d.trail.length > 2 && now - d.trail[0].t > 120) d.trail.shift();
    d.pendingX = d.startWX + dx;
    d.pendingY = d.startWY + dy;
    queueWinPos(d.pendingX, d.pendingY);
  }

  function handleDragUp() {
    window.removeEventListener('mousemove', handleDragMove);
    const d = drag;
    drag = null;
    if (!d || !d.moved) {
      companionPhysics.halt();
      return;
    }
    suppressClickUntil = Date.now() + 250;
    const last = d.trail[d.trail.length - 1];
    const first = d.trail[0];
    const dt = Math.max(1, last.t - first.t);
    let vx = ((last.x - first.x) / dt / d.scale) * 1000;
    let vy = ((last.y - first.y) / dt / d.scale) * 1000;
    if (!Number.isFinite(vx) || !Number.isFinite(vy)) {
      persistDragEnd(d.pendingX, d.pendingY);
      companionPhysics.halt();
      return;
    }
    const speed = Math.hypot(vx, vy);
    if (speed > 3000) {
      vx = (vx / speed) * 3000;
      vy = (vy / speed) * 3000;
    }
    companionPhysics.feedGlide(vx, vy);
    let x = d.pendingX;
    let y = d.pendingY;
    let prev = performance.now();
    const step = () => {
      const now = performance.now();
      const dtMs = Math.min(64, now - prev);
      prev = now;
      const decay = Math.exp(-dtMs / 260);
      vx *= decay;
      vy *= decay;
      companionPhysics.feedGlide(vx, vy);
      x += (vx * dtMs) / 1000;
      y += (vy * dtMs) / 1000;
      queueWinPos(x, y);

      if (Math.hypot(vx, vy) < 16) {
        inertiaRaf = 0;
        companionPhysics.halt();
        persistDragEnd(x, y);
        return;
      }
      inertiaRaf = requestAnimationFrame(step);
    };
    inertiaRaf = requestAnimationFrame(step);
  }
  function persistDragEnd(x: number, y: number) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    void snapAndPersist(x, y);
  }

  async function snapAndPersist(x: number, y: number) {
    try {
      const win = await currentWin();
      const [size, scale] = await Promise.all([win.innerSize(), win.scaleFactor()]);
      const winW = size.width / scale;
      const winH = size.height / scale;
      const { availableMonitors } = await import('@tauri-apps/api/window');
      const monitors = await availableMonitors();
      const SNAP = 14;
      let nx = x;
      let ny = y;
      for (const m of monitors) {
        const p = m.position.toLogical(scale);
        const s = m.size.toLogical(scale);
        const left = p.x, right = p.x + s.width, top = p.y, bottom = p.y + s.height;
        if (Math.abs(nx - left) <= SNAP) nx = left;
        if (Math.abs(nx + winW - right) <= SNAP) nx = right - winW;
        if (Math.abs(ny - top) <= SNAP) ny = top;
        if (Math.abs(ny + winH - bottom) <= SNAP) ny = bottom - winH;
      }
      if (nx !== x || ny !== y) {
        try { await win.setPosition(new LogicalPosition(Math.round(nx), Math.round(ny))); } catch {}
      }
      companionStore.savePetPosition(nx, ny);
    } catch {
      companionStore.savePetPosition(x, y);
    }
  }
  function handleFigureClick(e: MouseEvent) {
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    if (Date.now() < suppressClickUntil) return;
    handlePet();
  }
  function handlePet() {
    if (companionStore.isSleeping) {
      companionStore.wakeUp();
      return;
    }
    companionStore.onUserClick();
  }
  async function handleFigureDoubleClick(e: MouseEvent) {
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    if (!isTauri()) return;
    try {
      const win = await currentWin();
      await win.setSize(new LogicalSize(PET_DEFAULT_SIZE.w, PET_DEFAULT_SIZE.h));
      companionStore.savePetPrefs({ width: PET_DEFAULT_SIZE.w, height: PET_DEFAULT_SIZE.h });
    } catch {}
  }
  async function handleFigureWheel(e: WheelEvent) {
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    if (!isTauri()) return;
    try {
      const win = await currentWin();
      const [size, scale] = await Promise.all([win.innerSize(), win.scaleFactor()]);
      const k = e.deltaY < 0 ? 1.08 : 1 / 1.08;
      const next = normalizePetSize((size.width / scale) * k, (size.height / scale) * k);
      await win.setSize(new LogicalSize(next.w, next.h));
      if (wheelSaveTimer) clearTimeout(wheelSaveTimer);
      wheelSaveTimer = setTimeout(() => {
        wheelSaveTimer = null;
        companionStore.savePetPrefs({ width: next.w, height: next.h });
      }, 400);
    } catch {}
  }
  function handleFigureKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handlePet();
    }
  }
  let subtitleEl: HTMLElement | null = $state(null);
  let thoughtEl: HTMLElement | null = $state(null);
  let chatBarEl: HTMLElement | null = $state(null);
  let approvalEl: HTMLElement | null = $state(null);

  function syncHitboxesWithRust() {
    if (!isTauri()) return;
    const winW = petPrefs.width || PET_DEFAULT_SIZE.w;
    const winH = petPrefs.height || PET_DEFAULT_SIZE.h;
    const boxes: Array<{ x: number; y: number; width: number; height: number }> = [];

    boxes.push({
      x: winW * 0.15,
      y: winH * 0.06,
      width: winW * 0.70,
      height: winH * 0.90,
    });

    if (displayedSubtitle) {
      boxes.push({
        x: winW * 0.05,
        y: winH * 0.65,
        width: winW * 0.90,
        height: winH * 0.30,
      });
    }

    if (textChat) {
      if (chatBarEl) {
        const rect = chatBarEl.getBoundingClientRect();
        boxes.push({
          x: Math.max(0, rect.left - 4),
          y: Math.max(0, rect.top - 4),
          width: rect.width + 8,
          height: rect.height + 8,
        });
      } else {
        boxes.push({
          x: 8,
          y: winH - 68,
          width: winW - 16,
          height: 60,
        });
      }
    }

    if (hud) {
      boxes.push({
        x: 8,
        y: 8,
        width: winW - 16,
        height: 180,
      });
    }

    if (menuShown && !isTauri()) {
      boxes.push({
        x: menuPos.x,
        y: menuPos.y,
        width: 244,
        height: 620,
      });
    }

    void invoke('update_companion_hitboxes', { boxes }).catch(() => {});
  }

  $effect(() => {
    const _sub = displayedSubtitle;
    const _chat = textChat;
    const _hud = hud;
    const _menu = menuShown;
    const _w = petPrefs.width;
    const _h = petPrefs.height;
    syncHitboxesWithRust();
  });

  async function restorePetChrome() {
    if (!isTauri()) return;
    try {
      const prefs = companionStore.loadPetPrefs();
      const win = await currentWin();
      await win.setSize(new LogicalSize(prefs.width, prefs.height));
      if (companionStore.alwaysOnTop !== prefs.alwaysOnTop) {
        await companionStore.setAlwaysOnTop(prefs.alwaysOnTop);
      }
      if (companionStore.clickThrough !== prefs.clickThrough) {
        await companionStore.setClickThrough(prefs.clickThrough);
      } else {
        await companionStore.applyClickThroughFlag(prefs.clickThrough);
      }


      const saved = companionStore.loadPetPosition();
      if (!saved) return;
      const { availableMonitors } = await import('@tauri-apps/api/window');
      const scale = await win.scaleFactor();
      const monitors = await availableMonitors();
      const visible = monitors.some((m) => {
        const p = m.position.toLogical(scale);
        const s = m.size.toLogical(scale);
        return (
          saved.x + 80 >= p.x &&
          saved.x <= p.x + s.width - 80 &&
          saved.y + 40 >= p.y &&
          saved.y <= p.y + s.height - 40
        );
      });
      if (visible) {
        await win.setPosition(new LogicalPosition(saved.x, saved.y));
      } else {
        companionStore.clearPetPosition();
      }
    } catch (err) {
      console.warn('[CompanionOverlay] pet chrome restore failed:', err);
    }
  }
  async function centerPet() {
    if (!isTauri()) return;
    try {
      const win = await currentWin();
      const { availableMonitors } = await import('@tauri-apps/api/window');
      const [pos, size, scale, monitors] = await Promise.all([
        win.outerPosition(),
        win.innerSize(),
        win.scaleFactor(),
        availableMonitors(),
      ]);
      if (!monitors.length) return;
      const logicalPos = pos.toLogical(scale);
      const logicalSize = size.toLogical(scale);
      const winCenterX = logicalPos.x + logicalSize.width / 2;
      const winCenterY = logicalPos.y + logicalSize.height / 2;
      const monitor =
        monitors.find((m) => {
          const p = m.position.toLogical(scale);
          const s = m.size.toLogical(scale);
          return (
            winCenterX >= p.x &&
            winCenterX <= p.x + s.width &&
            winCenterY >= p.y &&
            winCenterY <= p.y + s.height
          );
        }) ?? monitors[0];
      const mp = monitor.position.toLogical(scale);
      const ms = monitor.size.toLogical(scale);
      const x = Math.round(mp.x + (ms.width - logicalSize.width) / 2);
      const y = Math.round(mp.y + (ms.height - logicalSize.height) / 2);
      await win.setPosition(new LogicalPosition(x, y));
      companionStore.savePetPosition(x, y);
    } catch (err) {
      console.warn('[CompanionOverlay] center pet failed:', err);
    }
  }
  function handleClose() {
    if (onClose) {
      onClose();
    } else {
      void companionStore.closeOverlay();
    }
  }
  function handleKeyDown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.altKey && (e.code === 'KeyC' || e.key.toLowerCase() === 'c')) {
      e.preventDefault();
      void companionStore.setClickThrough(!companionStore.clickThrough);
      return;
    }
    if (e.key === 'Escape') {
      if (menuShown) {
        hideMenuNow();
        return;
      }
      handleClose();
    }
  }
  function handleVisibility() {
    if (document.hidden) {

      companionStore.suspendSession('overlay hidden');
      stopLocalTimers();
    } else {
      companionStore.resumeSession();
      startLocalTimers();
      reloadPrefs();
      void companionStore.refreshSettings();
      autoStartVoiceOnceVisible();
      setTimeout(() => void companionStore.greet().catch(() => {}), 1500);
    }
  }

  function applySelectedCharacter(incoming: any) {
    if (!(incoming?.id || incoming?.name)) return;
    companionStore.activeCharacter = incoming;
    void charactersStore.reloadActiveShard(incoming.name || incoming.id);
    void restorePetChrome();
    reloadPrefs();
  }





  let voiceAutoStarted = false;
  async function isOwnWindowVisible(): Promise<boolean> {
    try {
      if (isTauri()) {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        return await getCurrentWindow().isVisible();
      }
    } catch {
      return false;
    }
    return typeof document === 'undefined' || !document.hidden;
  }
  function autoStartVoiceOnceVisible() {
    if (voiceAutoStarted || companionStore.voiceOn) return;
    if (!companionStore.isVoiceFlagOn()) return;
    void (async () => {
      if (!(await isOwnWindowVisible())) return;
      voiceAutoStarted = true;
      try {
        if (isTauri()) {
          await invoke('release_voice_owner', { owner: 'call' });
        }
      } catch {}
      const result = await companionStore.startVoice();
      if (result === 'busy') {
        sow_toast(t.view.toastMicBusy, t.view.toastCompanionTitle, 'warning', 4000);
      } else if (result === 'mic-denied') {
        sow_toast(t.view.toastMicDenied, t.view.toastCompanionTitle, 'warning', 4000);
      } else if (result === 'no-model') {
        sow_toast(t.view.toastNoSttModel, t.view.toastCompanionTitle, 'warning', 7000);
      }
    })();
  }
  let approvalTimeRemaining = $state(27);
  let countdownTimer: ReturnType<typeof setInterval> | null = null;
  let lastApprovalId: string | null = null;
  $effect(() => {
    if (companionStore.approvalRequest) {
      approvalTimeRemaining = 27;
      if (countdownTimer) clearInterval(countdownTimer);
      countdownTimer = setInterval(() => {
        if (approvalTimeRemaining > 0) {
          approvalTimeRemaining--;
        } else if (countdownTimer) {
          clearInterval(countdownTimer);
        }
      }, 1000);




      if (companionStore.approvalRequest.id !== lastApprovalId) {
        lastApprovalId = companionStore.approvalRequest.id;
        if (isTauri()) {
          void (async () => {
            try {
              const { getCurrentWindow } = await import('@tauri-apps/api/window');
              await getCurrentWindow().setFocus();
            } catch {}
          })();
        }
        if (!companionStore.isSleeping && !document.hidden) {
          void speakOut(t.overlay.approvalVoice);
        }
      }
    } else {
      lastApprovalId = null;
      if (countdownTimer) clearInterval(countdownTimer);
    }
  });
  $effect(() => {
    const lang = i18n.currentLanguage;
    if (isTauri()) {
      void (async () => {
        try {
          const { invoke } = await import('@tauri-apps/api/core');
          await invoke('set_companion_tray_lang', { lang });
        } catch {}
      })();
    }
  });
  let busChannel: BroadcastChannel | null = null;
  onMount(() => {
    neutralizeDocument();
    void companionStore.applyClickThroughFlag(false);
    companionStore.activeCharacter = null;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(COMPANION_CHAR_STASH_KEY);
      }
    } catch {}
    if (isTauri()) {
      void (async () => {
        try {
          const cached = await invoke<any>('get_companion_character');
          if (cached && !companionStore.activeCharacter) {
            applySelectedCharacter(cached);
          }
        } catch {}
      })();
    }

    try {
      busChannel = new BroadcastChannel('sow_companion_bus');
      busChannel.onmessage = (event) => {
        if (event.data?.action) {
          void runMenuAction(event.data.action);
        }
      };
    } catch {}
    if (isTauri()) {
      void (async () => {
        try {
          const { listen } = await import('@tauri-apps/api/event');



          const track = (un: () => void) => {
            unlistens.push(un);
            return un;
          };
          track(
            await listen<{ charName: string; character: any }>(
              'companion_character_selected',
              (event) => {
                applySelectedCharacter(event.payload?.character);
              },
            ),
          );
          track(
            await listen('companion_speak_now', () => {
              void companionStore.speakNow();
            }),
          );
          track(
            await listen('companion_window_shown', () => {
              companionStore.resumeBackground();
              startLocalTimers();
              autoStartVoiceOnceVisible();
              setTimeout(() => void companionStore.greet().catch(() => {}), 1500);
            }),
          );
          track(
            await listen('companion_window_hidden', () => {



              voiceAutoStarted = false;
              companionStore.pauseBackground();
              stopLocalTimers();
            }),
          );
          track(
            await listen('companion_toggle_voice', () => {
              void handleMicToggle();
            }),
          );
          track(
            await listen('companion_toggle_click_through', (event) => {
              const payload = event.payload as { clickThrough?: boolean } | undefined;
              const target = typeof payload?.clickThrough === 'boolean'
                ? payload.clickThrough
                : !companionStore.clickThrough;
              void companionStore.setClickThrough(target);
            }),
          );
          track(
            await listen('companion_toggle_sleep', () => {
              if (companionStore.isSleeping) {
                companionStore.wakeUp();
              } else {
                companionStore.goToSleep();
              }
            }),
          );
          track(
            await listen('companion_window_close_requested', () => {
              handleClose();
            }),
          );
          track(
            await listen('companion_center_requested', () => {
              void centerPet();
            }),
          );
          track(
            await listen('sow_lang_changed', (event: any) => {


              try {
                const lang = event.payload?.lang;
                if (lang === 'ru' || lang === 'en') i18n.setLanguage(lang);
              } catch {}
            }),
          );
          track(
            await listen('companion_menu_action', (event: any) => {
              if (event.payload?.action) {
                void runMenuAction(event.payload.action);
              }
            }),
          );
          track(
            await listen('sow_scenarios_changed', (event: any) => {



              try {
                const incoming = event.payload?.scenarios;
                if (Array.isArray(incoming)) {
                  companionStore.applyExternalScenarios(incoming);
                } else {
                  companionStore.syncScenarios();
                }
              } catch {}
            }),
          );
          track(
            await listen('sow_wake_changed', (event: any) => {



              try {
                const incoming = event.payload?.wake;
                if (incoming && typeof incoming === 'object') {
                  companionStore.applyExternalWake(incoming);
                } else {
                  companionStore.syncWake();
                }
              } catch {}
            }),
          );
        } catch (err) {
          console.warn('[CompanionOverlay] event listeners failed:', err);
        }
      })();
    }
    companionStore.loadPersistedState();


    companionStore.initSession();
    if (document.hidden) {
      companionStore.suspendSession('overlay hidden at mount');
    } else {

      setTimeout(() => void companionStore.greet().catch(() => {}), 1500);
    }
    reloadPrefs();
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('contextmenu', handleWindowContextMenu, true);

    if (document.hidden) {
      stopLocalTimers();
    } else {
      startLocalTimers();
      void sleepTick();
    }



    autoStartVoiceOnceVisible();
  });
  function startLocalTimers() {
    if (!sleepTimer) sleepTimer = setInterval(() => void sleepTick(), 10_000);
    if (!ambientTimer) ambientTimer = setInterval(() => void ambientTick(), 20_000);
  }
  function stopLocalTimers() {
    if (sleepTimer) {
      clearInterval(sleepTimer);
      sleepTimer = null;
    }
    if (ambientTimer) {
      clearInterval(ambientTimer);
      ambientTimer = null;
    }
  }
  let unlistens: Array<() => void> = [];
  let docStyleEl: HTMLStyleElement | null = null;
  function neutralizeDocument() {
    try {
      if (typeof document === 'undefined' || docStyleEl) return;
      docStyleEl = document.createElement('style');
      docStyleEl.setAttribute('data-sow-pet-document', '');
      docStyleEl.textContent = [
        'html, body, #app, main { background: transparent !important; background-color: transparent !important; }',
        'body::before, body::after { display: none !important; content: none !important; opacity: 0 !important; }',
      ].join('\n');
      document.head.appendChild(docStyleEl);
    } catch {}
  }
  onDestroy(() => {
    void companionStore.applyClickThroughFlag(false);


    companionStore.teardownSession('overlay destroyed');
    if (subtitleLingerTimer) {
      clearTimeout(subtitleLingerTimer);
      subtitleLingerTimer = null;
    }
    if (subtitleFadeTimer) {
      clearTimeout(subtitleFadeTimer);
      subtitleFadeTimer = null;
    }
    companionStore.setMotionPlayer(null);
    try {
      docStyleEl?.remove();
    } catch {}
    docStyleEl = null;
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('contextmenu', handleWindowContextMenu, true);
    window.removeEventListener('mousemove', handleDragMove);
    window.removeEventListener('mouseup', handleDragUp);
    window.removeEventListener('mousemove', handleMenuHeaderMouseMove);
    stopInertia();
    drag = null;
    for (const stop of unlistens) {
      try {
        const r = (stop as any)?.();
        if (r && typeof r.catch === 'function') r.catch(() => {});
      } catch {}
    }
    unlistens = [];
    busChannel?.close();
    if (wheelSaveTimer) {
      clearTimeout(wheelSaveTimer);
      wheelSaveTimer = null;
    }
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    if (sleepTimer) {
      clearInterval(sleepTimer);
      sleepTimer = null;
    }
    if (ambientTimer) {
      clearInterval(ambientTimer);
      ambientTimer = null;
    }
    if (hudTimer) {
      clearTimeout(hudTimer);
      hudTimer = null;
    }
    companionStore.stopOsWatch();
    companionStore.persistNow();

    void ttsStore.stop();
    companionStore.voiceOn = false;
    companionStore.voiceState = 'stopped';
  });
</script>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  role="region"
  aria-label={t.overlay.ariaLabel}
  class="relative h-full w-full overflow-hidden select-none group"
>

  <div
    class="absolute inset-0 {companionStore.isSleeping
      ? 'brightness-[.55] saturate-[.6]'
      : companionStore.isDrowsy
        ? 'brightness-[.8] saturate-[.85]'
        : ''} transition-[filter] duration-700"
    style="opacity: {petPrefs.opacity ?? 1}"
    onmousedown={handleFigureMouseDown}
    onclick={handleFigureClick}
    ondblclick={handleFigureDoubleClick}
    onwheel={handleFigureWheel}
    onkeydown={handleFigureKeyDown}
    role="button"
    tabindex="0"
    aria-label={t.overlay.petTitle}
  >
    {#if char && show3d}
      <div class="absolute inset-0 pointer-events-none">
        <ModelStage
          bind:this={stageRef}
          mode={visual.mode}
          vrmFile={(char as any)?.vrm_model_file || ''}
          sowliveSource={(char as any)?.sowlive_model || ''}
          emotion={overlayEmotion}
          mouthOpen={mouth}
          mouthVowel={ttsStore.mouthVowel}
          targetFps={fps}
          transformScope="companion"
          showHints={false}
          eyeTracking={petPrefs.eyeTracking && !companionStore.isSleeping}
          framing={companionFraming}
          bind:stageStatus
        />
      </div>
    {/if}
    {#if char && spriteActive}
      <img
        src={spriteSrc}
        alt={char?.name || t.overlay.avatarAlt}
        draggable="false"
        class="absolute inset-0 w-full h-full object-contain pointer-events-none"
      />
    {/if}
    {#if char && portraitActive}
      {#if charAvatar}
        <img
          src={charAvatar}
          alt={char?.name || t.overlay.avatarAlt}
          draggable="false"
          class="absolute inset-0 w-full h-full object-contain pointer-events-none"
        />
      {:else}
        <div class="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span class="text-8xl font-black text-white/10 select-none">
            {(char?.name || t.overlay.avatarFallback)[0]}
          </span>
        </div>
      {/if}
    {/if}
  </div>

  
  {#if companionStore.thinking && !displayedSubtitle}
    <div class="absolute bottom-[25px] inset-x-0 z-20 flex justify-center pointer-events-none">
      <span class="px-3 py-1.5 rounded-xl bg-[#09090b]/96 backdrop-blur-2xl border border-zinc-800 text-[11px] text-zinc-300 flex items-center gap-2">
        <span class="w-1.5 h-1.5 rounded-full bg-zinc-300 animate-pulse"></span>
        {t.overlay.thinkingLabel}
      </span>
    </div>
  {/if}
  {#if displayedSubtitle}
    <div bind:this={subtitleEl} class="contents">
      <CompanionSubtitles
        text={displayedSubtitle}
        fading={subtitleFading}
        placement="bottom"
        raised={textChat}
        closeTooltip={t.overlay.closeSubtitlesTooltip}
        replayTooltip={t.overlay.replayTooltip}
        onClose={() => {
          displayedSubtitle = '';
          companionStore.speechBubbleText = '';
        }}
        onReplay={replaySubtitle}
      />
    </div>
  {/if}

  
  {#if companionStore.thoughtBubbleText && !displayedSubtitle}
    <div
      bind:this={thoughtEl}
      class="absolute top-12 left-1/2 -translate-x-1/2 z-20 w-fit max-w-[92%] animate-fade-in pointer-events-auto"
    >
      <div class="relative rounded-xl bg-[#09090b]/96 backdrop-blur-2xl border border-zinc-800 shadow-[0_12px_36px_rgba(0,0,0,0.85)] px-3 py-2 flex flex-col gap-1 min-w-[160px]">
        <div class="flex items-center justify-between gap-3 pb-1 border-b border-zinc-800/80">
          <div class="flex items-center gap-1.5 text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-400">
            <Brain class="w-3 h-3 text-zinc-400" />
            <span>{t.overlay.thoughtLabel}</span>
          </div>
          <button
            onclick={() => { companionStore.thoughtBubbleText = ''; }}
            class="text-zinc-500 hover:text-white p-0.5 rounded transition-colors cursor-pointer"
            use:tooltip={{ text: t.overlay.closeModalTooltip, position: 'top' }}
            aria-label={t.overlay.closeModalTooltip}
          >
            <X class="w-3 h-3" />
          </button>
        </div>
        <p class="max-h-24 overflow-y-auto text-xs leading-relaxed italic text-zinc-300 select-text sow-scroll">
          "{companionStore.thoughtBubbleText}"
        </p>
      </div>
    </div>
  {/if}

  
  {#if companionStore.toolChainStep > 0 && !companionStore.approvalRequest}
    <div class="absolute inset-x-3 top-6 z-20 flex justify-center pointer-events-none animate-fade-in">
      <div class="rounded-full bg-zinc-950/95 backdrop-blur-xl border border-zinc-800 shadow-[0_4px_20px_rgba(0,0,0,0.7)] px-3 py-1 flex items-center gap-2">
        <span class="w-1.5 h-1.5 rounded-full bg-zinc-200 animate-pulse"></span>
        <span class="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-300">
          {t.overlay.chainWorking}
        </span>
        <span class="font-mono text-[10px] text-zinc-500">
          {t.overlay.approvalStep
            .replace('{step}', String(companionStore.toolChainStep))
            .replace('{max}', String(COMPANION_MAX_TOOL_STEPS))}
        </span>
      </div>
    </div>
  {/if}

  
  {#if companionStore.approvalRequest}
    <div
      bind:this={approvalEl}
      class="absolute inset-x-3 bottom-14 z-30 animate-fade-in pointer-events-auto"
    >
      <div class="rounded-xl bg-[#09090b]/98 border border-zinc-800 shadow-[0_20px_50px_rgba(0,0,0,0.95)] backdrop-blur-2xl p-3 flex flex-col gap-2">
        <div class="flex items-center justify-between text-xs font-mono font-bold text-zinc-200">
          <span class="flex items-center gap-1.5 min-w-0">
            <AlertCircle class="w-4 h-4 text-zinc-400 shrink-0" />
            <span class="truncate">
              {t.overlay.approvalTitle.replace('{tool}', companionStore.approvalRequest.toolName)}
            </span>
          </span>
          <span class="flex items-center gap-1.5 shrink-0">
            {#if companionStore.toolChainStep > 0}
              <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-800">
                {t.overlay.approvalStep
                  .replace('{step}', String(companionStore.toolChainStep))
                  .replace('{max}', String(COMPANION_MAX_TOOL_STEPS))}
              </span>
            {/if}
            <span class="font-mono text-[10px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-200 font-bold border border-zinc-700">
              {approvalTimeRemaining}s
            </span>
          </span>
        </div>
        <p class="text-[11px] text-zinc-400 leading-snug">
          {companionStore.approvalRequest.summary || t.overlay.approvalFallback}
        </p>
        <div class="flex items-center gap-2 pt-1">
          <button
            onclick={() => companionStore.approveCurrentTool(true)}
            class="flex-1 py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-bold flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer"
          >
            <Check class="w-3.5 h-3.5" />
            <span>{t.overlay.approveBtn}</span>
          </button>
          <button
            onclick={() => companionStore.approveCurrentTool(false)}
            class="flex-1 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <X class="w-3.5 h-3.5" />
            <span>{t.overlay.denyBtn}</span>
          </button>
        </div>
      </div>
    </div>
  {/if}

  {#if companionStore.scenarioProposal && !companionStore.approvalRequest}
    {@const proposal = companionStore.scenarioProposal}
    <div class="absolute inset-x-3 bottom-14 z-30 animate-fade-in pointer-events-auto">
      <div class="rounded-xl bg-[#09090b]/98 border border-zinc-800 shadow-[0_20px_50px_rgba(0,0,0,0.95)] backdrop-blur-2xl p-3 flex flex-col gap-2">
        <div class="flex items-center justify-between text-xs font-mono font-bold text-zinc-200">
          <span class="flex items-center gap-1.5 min-w-0">
            <Sparkles class="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span class="truncate">{t.overlay.proposalTitle}</span>
          </span>
          <button
            type="button"
            onclick={() => companionStore.dismissScenarioProposal()}
            aria-label={t.overlay.proposalDismissBtn}
            class="p-1 rounded-md text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X class="w-3.5 h-3.5" />
          </button>
        </div>
        <div class="text-[12px] text-zinc-100 font-bold truncate">{proposal.name}</div>
        <p class="text-[11px] text-zinc-400 leading-snug">
          {t.overlay.proposalTriggerLabel}: «{proposal.trigger}» ·
          {t.overlay.proposalStepsLabel}: {proposal.steps.length}
        </p>
        <div class="flex flex-wrap gap-1">
          {#each proposal.steps.slice(0, 6) as st}
            <span class="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] text-zinc-400">
              {proposalStepLabel(st.kind)}
            </span>
          {/each}
          {#if proposal.steps.length > 6}
            <span class="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] text-zinc-500">
              +{proposal.steps.length - 6}
            </span>
          {/if}
        </div>
        <div class="flex items-center gap-2 pt-1">
          <button
            type="button"
            onclick={() => companionStore.acceptScenarioProposal()}
            class="flex-1 py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-bold flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer"
          >
            <Check class="w-3.5 h-3.5" />
            <span>{t.overlay.proposalSaveBtn}</span>
          </button>
          <button
            type="button"
            onclick={() => companionStore.dismissScenarioProposal()}
            class="flex-1 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <X class="w-3.5 h-3.5" />
            <span>{t.overlay.proposalDismissBtn}</span>
          </button>
        </div>
      </div>
    </div>
  {/if}

  
  <div
    bind:this={chatBarEl}
    class="absolute inset-x-3 bottom-4 z-20 transition-all duration-200
           {textChat ? 'opacity-100 translate-y-0 pointer-events-auto' : 'pointer-events-none opacity-0 translate-y-2'}"
  >
    <div class="flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#09090b]/96 px-3 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.85)] backdrop-blur-2xl focus-within:border-zinc-600 focus-within:ring-1 focus-within:ring-zinc-600/40 transition-all">
      <Keyboard class="w-4 h-4 shrink-0 text-zinc-500" />
      <input
        bind:this={chatInputEl}
        type="text"
        bind:value={chatDraft}
        placeholder={t.overlay.chatPlaceholder}
        aria-label={t.overlay.chatPlaceholder}
        onkeydown={(e) => {
          if (e.key === 'Enter' && !e.isComposing) void submitChat();
        }}
        class="min-w-0 flex-1 bg-transparent text-xs text-zinc-100 outline-none placeholder:text-zinc-600 font-sans"
      />
      {#if chatDraft.trim()}
        <button
          onclick={() => void submitChat()}
          class="px-2 py-1 rounded bg-zinc-100 hover:bg-white text-zinc-950 font-bold shadow transition-colors cursor-pointer"
          use:tooltip={{ text: t.overlay.sendTooltip, position: 'top' }}
          aria-label={t.overlay.sendTooltip}
        >
          <Send class="w-3 h-3" />
        </button>
      {/if}
    </div>
  </div>

  
  {#if hud}
    <CompanionHud
      bind:tab={hudTab}
      pinned={hudPinned}
      onTogglePin={() => pinHud(!hudPinned)}
      onInteract={() => {
        if (hud) showHud(hudTab);
      }}
      onClose={() => (hud = null)}
    />
  {/if}

  
  {#if menuShown && !isTauri()}
    <div
      class="fixed inset-0 z-40 bg-transparent cursor-default"
      onclick={hideMenuNow}
      oncontextmenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openMenuAt(e.clientX, e.clientY);
      }}
      role="presentation"
    ></div>

    <div
      class="fixed z-50 w-[236px] select-none shadow-[0_24px_64px_rgba(0,0,0,0.95)] animate-in fade-in zoom-in-95 duration-150"
      style="left: {menuPos.x}px; top: {menuPos.y}px;"
      role="menu"
      tabindex="-1"
      aria-label={(char as any)?.name || t.overlay.ariaLabel}
    >
      <div class="rounded-xl border border-zinc-800 bg-[#09090b]/98 backdrop-blur-2xl p-2 flex flex-col gap-1.5">
        
        <div
          role="toolbar"
          tabindex="-1"
          aria-label={(char as any)?.name || t.overlay.ariaLabel}
          onmousedown={handleMenuHeaderMouseDown}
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
              {visual.kind} · {companionStore.mood}
            </p>
          </div>
          <button
            onclick={hideMenuNow}
            onmousedown={(e) => e.stopPropagation()}
            class="p-1 rounded text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors cursor-pointer"
            use:tooltip={{ text: t.overlay.closeMenuTooltip, position: 'top' }}
            aria-label={t.overlay.closeMenuTooltip}
          >
            <X class="w-3.5 h-3.5" />
          </button>
        </div>

        
        <div>
          <div class="flex items-center justify-between text-[8px] font-mono uppercase tracking-wider text-zinc-500 pb-1 px-1">
            <span>{t.view.petSizeLabel}</span>
            <span class="text-zinc-400 font-bold">{currentSizePreset().toUpperCase()}</span>
          </div>
          <div class="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-zinc-900 border border-zinc-800" use:tooltip={{ text: t.overlay.sizeHint, position: 'top' }}>
            <button
              onclick={() => void runMenuAction('size:small')}
              use:tooltip={{ text: t.overlay.sizeHint, position: 'top' }}
              class="py-1 rounded text-[10px] font-mono font-semibold transition-all cursor-pointer text-center
                     {currentSizePreset() === 'small' ? 'bg-zinc-100 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:text-white'}"
            >
              S <span class="text-[8px] opacity-70">320p</span>
            </button>
            <button
              onclick={() => void runMenuAction('size:medium')}
              use:tooltip={{ text: t.overlay.sizeHint, position: 'top' }}
              class="py-1 rounded text-[10px] font-mono font-semibold transition-all cursor-pointer text-center
                     {currentSizePreset() === 'medium' ? 'bg-zinc-100 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:text-white'}"
            >
              M <span class="text-[8px] opacity-70">440p</span>
            </button>
            <button
              onclick={() => void runMenuAction('size:large')}
              use:tooltip={{ text: t.overlay.sizeHint, position: 'top' }}
              class="py-1 rounded text-[10px] font-mono font-semibold transition-all cursor-pointer text-center
                     {currentSizePreset() === 'large' ? 'bg-zinc-100 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:text-white'}"
            >
              L <span class="text-[8px] opacity-70">600p</span>
            </button>
          </div>
        </div>

        
        <div class="grid grid-cols-4 gap-1">
          <button
            onclick={() => void runMenuAction('quick.screen')}
            disabled={isToolDenied('take_screenshot')}
            class="min-w-0 flex items-center justify-center gap-1 py-1 px-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            use:tooltip={{ text: isToolDenied('take_screenshot') ? t.overlay.toolOffReason : t.overlay.quickScreen, position: 'top' }}
          >
            <Camera class="w-3 h-3 text-zinc-400 shrink-0" />
            <span class="truncate">{t.overlay.quickScreenShort}</span>
          </button>
          <button
            onclick={() => void runMenuAction('quick.clipboard')}
            disabled={isToolDenied('read_clipboard')}
            class="min-w-0 flex items-center justify-center gap-1 py-1 px-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            use:tooltip={{ text: isToolDenied('read_clipboard') ? t.overlay.toolOffReason : t.overlay.quickClipboard, position: 'top' }}
          >
            <Clipboard class="w-3 h-3 text-zinc-400 shrink-0" />
            <span class="truncate">{t.overlay.quickClipboardShort}</span>
          </button>
          <button
            onclick={() => void runMenuAction('quick.mind')}
            class="min-w-0 flex items-center justify-center gap-1 py-1 px-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer"
            use:tooltip={{ text: t.overlay.quickMind, position: 'top' }}
          >
            <Brain class="w-3 h-3 text-zinc-400 shrink-0" />
            <span class="truncate">{t.overlay.quickMindShort}</span>
          </button>
          <button
            onclick={() => void runMenuAction('day.review')}
            class="min-w-0 flex items-center justify-center gap-1 py-1 px-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer"
            use:tooltip={{ text: t.view.diaryBtn, position: 'top' }}
          >
            <BookOpen class="w-3 h-3 text-zinc-400 shrink-0" />
            <span class="truncate">{t.view.diaryShort}</span>
          </button>
        </div>

        
        <div class="grid grid-cols-3 gap-1">
          <button
            onclick={() => void runMenuAction('sysinfo')}
            class="min-w-0 flex items-center justify-center gap-1 py-1 px-1 rounded-lg bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer"
            use:tooltip={{ text: t.view.sysInfoTitle, position: 'top' }}
          >
            <Gauge class="w-3 h-3 text-zinc-400 shrink-0" />
            <span class="truncate">{t.view.sysInfoShort}</span>
          </button>
          <button
            onclick={() => void runMenuAction('vision.clear')}
            class="min-w-0 flex items-center justify-center gap-1 py-1 px-1 rounded-lg bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer"
            use:tooltip={{ text: t.overlay.visionClearHint, position: 'top' }}
          >
            <Trash2 class="w-3 h-3 text-zinc-400 shrink-0" />
            <span class="truncate">{t.view.visionClearShort}</span>
          </button>
          <button
            onclick={() => void runMenuAction('interrupt')}
            class="min-w-0 flex items-center justify-center gap-1 py-1 px-1 rounded-lg bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer"
            use:tooltip={{ text: t.overlay.interruptHint, position: 'top' }}
          >
            <Hand class="w-3 h-3 text-zinc-400 shrink-0" />
            <span class="truncate">{t.view.interruptBtn}</span>
          </button>
        </div>

        
        <div onclick={(e) => e.stopPropagation()} role="presentation">
          <div class="flex items-center gap-1 text-[8px] font-mono uppercase tracking-wider text-zinc-500 pb-1 px-1">
            <Ear class="w-3 h-3" />
            <span class="truncate">{t.view.wakeSectionTitle} · {(char as any)?.name || ''}</span>
          </div>
          <p class="px-1 pb-1 text-[10px] leading-snug text-zinc-500">{t.view.wakeSectionDesc}</p>
          <input
            type="text"
            bind:value={wakePhrasesFb}
            placeholder={t.view.wakePhrasesPh}
            aria-label={t.view.wakeSectionTitle}
            onkeydown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') saveWakeFb();
            }}
            onclick={(e) => e.stopPropagation()}
            class="w-full px-2 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] text-zinc-100 outline-none focus:border-zinc-600 placeholder:text-zinc-600"
          />
          <div class="grid grid-cols-3 gap-1 mt-1">
            {#each [['name-only', t.view.wakeNameOnly, t.overlay.wakeHintNormal], ['wake-word', t.view.wakeWord, t.overlay.wakeHintOnCall], ['always', t.view.wakeAlways, t.overlay.wakeHintAlways]] as [m, label, hint]}
              <button
                onclick={() => (wakeModeFb = m as any)}
                use:tooltip={{ text: hint, position: 'top' }}
                class="py-1 rounded-lg text-[10px] font-semibold transition-all cursor-pointer text-center truncate border
                       {wakeModeFb === m ? 'bg-zinc-100 text-zinc-950 border-zinc-100 shadow-sm' : 'bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:text-white'}"
              >
                {label}
              </button>
            {/each}
          </div>
          <button
            onclick={saveWakeFb}
            use:tooltip={{ text: t.overlay.wakeSaveHint, position: 'top' }}
            class="mt-1 w-full py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-[11px] font-bold transition-all cursor-pointer"
          >
            {t.view.wakeSaveBtn}
          </button>
        </div>

        
        <div class="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-zinc-900 border border-zinc-800" use:tooltip={{ text: t.view.presetLabel, position: 'top' }}>
          {#each [['quiet', t.view.presetQuiet, t.overlay.presetHintQuiet], ['normal', t.view.presetNormal, t.overlay.presetHintNormal], ['talkative', t.view.presetTalkative, t.overlay.presetHintTalkative]] as [p, label, hint]}
            <button
              onclick={() => void runMenuAction('preset:' + p)}
              use:tooltip={{ text: hint, position: 'top' }}
              class="py-1 rounded text-[10px] font-semibold transition-all cursor-pointer text-center truncate
                     {(petPrefs as any).proactivityPreset === p || (!(petPrefs as any).proactivityPreset && p === 'normal') ? 'bg-zinc-100 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:text-white'}"
            >
              {label}
            </button>
          {/each}
        </div>

        
        <div class="grid grid-cols-2 gap-1">
          <button
            onclick={() => void runMenuAction('say')}
            disabled={companionStore.thinking}
            use:tooltip={{ text: t.overlay.saySomething, position: 'top' }}
            class="flex items-center justify-center gap-1.5 py-1 px-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer disabled:opacity-40"
          >
            <MessageCircle class="w-3 h-3 text-zinc-400" />
            <span class="truncate">{t.overlay.sayBtn}</span>
          </button>
          <button
            onclick={() => void runMenuAction('pet')}
            use:tooltip={{ text: t.overlay.petTitle, position: 'top' }}
            class="flex items-center justify-center gap-1.5 py-1 px-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 hover:text-white transition-all cursor-pointer"
          >
            <Heart class="w-3 h-3 text-zinc-400" />
            <span class="truncate">{t.overlay.petBtn}</span>
          </button>
        </div>

        
        <div class="grid grid-cols-2 gap-1">
          <button
            onclick={() => void runMenuAction('mic')}
            use:tooltip={{ text: companionStore.voiceOn ? t.overlay.micDisable : t.overlay.micEnable, position: 'top' }}
            class="flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border transition-all cursor-pointer
                   {companionStore.voiceOn ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'}"
          >
            <span class="flex items-center gap-1.5">
              <Mic class="w-3 h-3" />
              <span>{t.overlay.voiceBtn}</span>
            </span>
            <span class="font-mono text-[8px] px-1 py-0.2 rounded {companionStore.voiceOn ? 'bg-zinc-100 text-zinc-950 font-bold' : 'text-zinc-600'}">
              {companionStore.voiceOn ? t.overlay.stateOn : t.overlay.stateOff}
            </span>
          </button>
          <button
            onclick={() => void runMenuAction('textChat')}
            use:tooltip={{ text: textChat ? t.overlay.textChatDisable : t.overlay.textChatEnable, position: 'top' }}
            class="flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border transition-all cursor-pointer
                   {textChat ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'}"
          >
            <span class="flex items-center gap-1.5">
              <Keyboard class="w-3 h-3" />
              <span>{t.overlay.chatBtn}</span>
            </span>
            <span class="font-mono text-[8px] px-1 py-0.2 rounded {textChat ? 'bg-zinc-100 text-zinc-950 font-bold' : 'text-zinc-600'}">
              {textChat ? t.overlay.stateOn : t.overlay.stateOff}
            </span>
          </button>
          <button
            onclick={() => void runMenuAction('eyeTracking')}
            use:tooltip={{ text: petPrefs.eyeTracking ? t.overlay.eyeTrackingDisable : t.overlay.eyeTrackingEnable, position: 'top' }}
            class="flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border transition-all cursor-pointer
                   {petPrefs.eyeTracking ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'}"
          >
            <span class="flex items-center gap-1.5">
              <Eye class="w-3 h-3" />
              <span>{t.overlay.eyeTrackingBtn}</span>
            </span>
            <span class="font-mono text-[8px] px-1 py-0.2 rounded {petPrefs.eyeTracking ? 'bg-zinc-100 text-zinc-950 font-bold' : 'text-zinc-600'}">
              {petPrefs.eyeTracking ? t.overlay.stateOn : t.overlay.stateOff}
            </span>
          </button>
          <button
            onclick={() => void runMenuAction('alwaysOnTop')}
            use:tooltip={{ text: companionStore.alwaysOnTop ? t.overlay.pinDisable : t.overlay.pinEnable, position: 'top' }}
            class="flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border transition-all cursor-pointer
                   {companionStore.alwaysOnTop ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'}"
          >
            <span class="flex items-center gap-1.5">
              <Pin class="w-3 h-3" />
              <span>{t.overlay.pinBtn}</span>
            </span>
            <span class="font-mono text-[8px] px-1 py-0.2 rounded {companionStore.alwaysOnTop ? 'bg-zinc-100 text-zinc-950 font-bold' : 'text-zinc-600'}">
              {companionStore.alwaysOnTop ? t.overlay.stateOn : t.overlay.stateOff}
            </span>
          </button>
          <button
            onclick={() => void runMenuAction('clickThrough')}
            use:tooltip={{ text: companionStore.clickThrough ? t.overlay.clickThroughDisable : t.overlay.clickThroughEnable, position: 'top' }}
            class="flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border transition-all cursor-pointer
                   {companionStore.clickThrough ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'}"
          >
            <div class="flex items-center gap-1.5 min-w-0">
              <MousePointer class="w-3 h-3 shrink-0" />
              <div class="flex flex-col text-left leading-tight truncate">
                <span class="truncate">{t.overlay.clickThroughBtn}</span>
                {#if osFamily() === 'windows'}
                  <span class="text-[7.5px] text-zinc-500 font-mono tracking-tight">Ctrl+Alt+C</span>
                {/if}
              </div>
            </div>
            <span class="font-mono text-[8px] px-1 py-0.2 rounded shrink-0 {companionStore.clickThrough ? 'bg-zinc-100 text-zinc-950 font-bold' : 'text-zinc-600'}">
              {companionStore.clickThrough ? t.overlay.stateOn : t.overlay.stateOff}
            </span>
          </button>
          <button
            onclick={() => void runMenuAction('hud.state')}
            use:tooltip={{ text: t.overlay.hudTitle, position: 'top' }}
            class="flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border border-zinc-800/80 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-all cursor-pointer"
          >
            <span class="flex items-center gap-1.5">
              <Activity class="w-3 h-3" />
              <span>{t.overlay.stateBtn}</span>
            </span>
            <span class="font-mono text-[8px] text-zinc-500">{t.overlay.hudShort}</span>
          </button>
        </div>

        
        <div>
          <div class="flex items-center justify-between text-[8px] font-mono uppercase tracking-wider text-zinc-500 pb-1 px-1">
            <span>{t.overlay.menuSectionProactivity}</span>
          </div>
          <div class="grid grid-cols-2 gap-1">
            <button
              onclick={() => void runMenuAction('sleep')}
              use:tooltip={{ text: companionStore.isSleeping ? t.overlay.wakeBtn : t.overlay.sleepBtn, position: 'top' }}
              class="flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border transition-all cursor-pointer
                     {companionStore.isSleeping ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'}"
            >
              <span class="flex items-center gap-1.5">
                <Moon class="w-3 h-3" />
                <span>{companionStore.isSleeping ? t.overlay.wakeBtn : t.overlay.sleepBtn}</span>
              </span>
            </button>
            <button
              onclick={() => void runMenuAction('speakgap.cycle')}
              use:tooltip={{ text: t.overlay.speakGapCycle.replace('{n}', String(petPrefs.speakGapMin ?? 5)), position: 'top' }}
              class="flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border border-zinc-800/80 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 transition-all cursor-pointer"
            >
              <span class="flex items-center gap-1.5">
                <MessageCircle class="w-3 h-3" />
                <span class="font-mono">{t.overlay.speakGapCycle.replace('{n}', String(petPrefs.speakGapMin ?? 5))}</span>
              </span>
            </button>
            <button
              onclick={() => void runMenuAction('vision.toggle')}
              use:tooltip={{ text: t.overlay.visionOptIn, position: 'top' }}
              class="flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border transition-all cursor-pointer
                     {petPrefs.passiveVisionEnabled ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'}"
            >
              <span class="flex items-center gap-1.5">
                <Eye class="w-3 h-3" />
                <span>{t.overlay.visionOptIn}</span>
              </span>
              <span class="font-mono text-[8px] px-1 py-0.2 rounded {petPrefs.passiveVisionEnabled ? 'bg-zinc-100 text-zinc-950 font-bold' : 'text-zinc-600'}">
                {petPrefs.passiveVisionEnabled ? t.overlay.stateOn : t.overlay.stateOff}
              </span>
            </button>
            <button
              onclick={() => void runMenuAction('vision.interval')}
              use:tooltip={{ text: t.overlay.visionInterval.replace('{n}', String(petPrefs.visionIntervalSec ?? 120)), position: 'top' }}
              class="flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border border-zinc-800/80 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 transition-all cursor-pointer"
            >
              <span class="flex items-center gap-1.5">
                <Eye class="w-3 h-3" />
                <span class="font-mono">{t.overlay.visionInterval.replace('{n}', String(petPrefs.visionIntervalSec ?? 120))}</span>
              </span>
            </button>
            <button
              onclick={() => void runMenuAction('vision.threshold')}
              use:tooltip={{ text: t.overlay.visionThreshold.replace('{n}', String(petPrefs.visionThreshold ?? 8)), position: 'top' }}
              class="flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border border-zinc-800/80 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 transition-all cursor-pointer"
            >
              <span class="flex items-center gap-1.5">
                <Eye class="w-3 h-3" />
                <span class="font-mono">{t.overlay.visionThreshold.replace('{n}', String(petPrefs.visionThreshold ?? 8))}</span>
              </span>
            </button>
            <button
              onclick={() => void runMenuAction('telemetry.toggle')}
              use:tooltip={{ text: t.view.consentTelemetryHint, position: 'top' }}
              class="col-span-2 flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border transition-all cursor-pointer
                     {petPrefs.telemetryEnabled !== false ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'}"
            >
              <span class="flex items-center gap-1.5">
                <Activity class="w-3 h-3" />
                <span>{t.overlay.telemetryBtn}</span>
              </span>
              <span class="font-mono text-[8px] px-1 py-0.2 rounded {petPrefs.telemetryEnabled !== false ? 'bg-zinc-100 text-zinc-950 font-bold' : 'text-zinc-600'}">
                {petPrefs.telemetryEnabled !== false ? t.overlay.stateOn : t.overlay.stateOff}
              </span>
            </button>
            <button
              onclick={() => void runMenuAction(companionFocus.phase !== 'idle' ? 'focus.stop' : 'focus.start')}
              use:tooltip={{ text: companionFocus.phase !== 'idle' ? t.overlay.focusStop : t.overlay.focusStart, position: 'top' }}
              class="col-span-2 flex items-center justify-between px-2 py-1 rounded-lg text-[10px] border transition-all cursor-pointer
                     {companionFocus.phase !== 'idle' ? 'bg-zinc-900 border-zinc-600 text-white' : 'bg-zinc-900/60 border-zinc-800/80 text-zinc-400 hover:text-zinc-200'}"
            >
              <span class="flex items-center gap-1.5">
                <Timer class="w-3 h-3" />
                <span>{companionFocus.phase !== 'idle' ? t.overlay.focusStop : t.overlay.focusStart}</span>
              </span>
              <span class="font-mono text-[8px] px-1 py-0.2 rounded {companionFocus.phase !== 'idle' ? 'bg-zinc-100 text-zinc-950 font-bold' : 'text-zinc-600'}">
                {companionFocus.phase !== 'idle' ? companionFocus.remainingLabel() : t.overlay.stateOff}
              </span>
            </button>
          </div>
        </div>

        
        {#if motionGroups.length > 0}
          <div>
            <div class="flex items-center justify-between text-[8px] font-mono uppercase tracking-wider text-zinc-500 pb-0.5 px-1">
              <span>{t.overlay.animations}</span>
              <span class="text-zinc-500">{motionGroups.length}</span>
            </div>
            <select
              aria-label={t.overlay.animations}
              use:tooltip={{ text: t.overlay.animations, position: 'top' }}
              onchange={(e) => {
                const val = e.currentTarget.value;
                if (val) void runMenuAction('motion:' + val);
                e.currentTarget.value = '';
              }}
              class="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-[10px] text-zinc-300 font-mono outline-none cursor-pointer hover:border-zinc-700 transition-colors"
            >
              <option value="" disabled selected>{t.overlay.startAnimationPlaceholder}</option>
              {#each motionGroups as g}
                <option value={g} class="bg-zinc-950 text-zinc-200">{g}</option>
              {/each}
            </select>
          </div>
        {/if}

        
        <div>
          <div class="flex items-center justify-between text-[8px] font-mono uppercase tracking-wider text-zinc-500 pb-0.5 px-1">
            <span>{t.overlay.scenariosTitle}</span>
          </div>
          {#if fallbackScenarioList.length === 0}
            <p class="px-2 py-1.5 rounded-lg border border-dashed border-zinc-800 text-[10px] text-zinc-500">
              {t.overlay.scenariosEmpty}
            </p>
          {:else}
          {#each fallbackScenarioList as sc (sc.id)}
            <button
              onclick={() => void runMenuAction('scenario:run:' + sc.id)}
              disabled={!sc.enabled}
              class="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-zinc-900/60 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-200 hover:text-white transition-all cursor-pointer disabled:opacity-40 text-left mb-1"
              use:tooltip={{ text: sc.trigger || sc.name, position: 'top' }}
            >
              <span class="truncate font-semibold">{sc.name}</span>
              <span class="font-mono text-[8px] text-zinc-500 truncate shrink-0">«{sc.trigger}»</span>
            </button>
          {/each}
          {/if}
        </div>

        
        <div class="pt-1 border-t border-zinc-800/80">
          <button
            onclick={() => void runMenuAction('close')}
            use:tooltip={{ text: t.overlay.closeOverlay, position: 'top' }}
            class="w-full py-1 px-2 rounded-lg text-[10px] text-zinc-400 hover:text-red-300 hover:bg-red-950/40 border border-transparent hover:border-red-900/50 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <X class="w-3 h-3" />
            <span>{t.overlay.closeOverlay}</span>
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>
