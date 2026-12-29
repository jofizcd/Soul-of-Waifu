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
  import { SpeechTrace } from "../../utils/companion-audio";
  import { ttsStore, filterVoicingText } from '../../stores/tts.svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { listen, emit } from '@tauri-apps/api/event';
  import { PhysicalPosition, LogicalPosition, LogicalSize } from '@tauri-apps/api/dpi';
  import CompanionHud from './hud/CompanionHud.svelte';
  import CompanionMenuPanel from './CompanionMenuPanel.svelte';
  import CompanionSubtitles from './CompanionSubtitles.svelte';
  import { petSizeFor, sizePresetForWidth, SCENARIO_MENU_LIMIT } from './menu-model';
  import { isCompanionToolAllowed } from '../../tools/registry';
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
  import { resolveVisualMode } from '../../utils/visual-mode';
  import { resolveSowEmotion } from '../../avatar/emotion';
  import { buildSpeakParams, packForVoice, normalizeTtsEngine } from '../../utils/tts-model-registry';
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
  $effect(()=>{
    if(!char||!isTauri())return;
    const voice=String(char.voice_type||'');
    const pack=packForVoice(normalizeTtsEngine(char.current_text_to_speech),voice);
    if(!pack)return;
    const timer=setTimeout(()=>void invoke('companion_warm',{pack,voice}).catch(()=>{}),500);
    return ()=>clearTimeout(timer);
  });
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
  let lastCompanionEmotion = '';
  $effect(() => {
    const emo = overlayEmotion || 'neutral';
    if (visual.kind !== 'sowlive' || !stageRef || stageStatus !== 'ready' || emo === lastCompanionEmotion) return;
    lastCompanionEmotion = emo;
    try {
      stageRef.direct([{ sender: 'character', emotion: emo, text: '', timestamp: Date.now() }]);
    } catch {}
  });
  const portraitActive = $derived(show3d && stageStatus === 'error');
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
  async function speakOut(text: string, seq?: number) {
    const c = companionStore.activeCharacter;
    if (!c || !text.trim()) return;
    const spoken = stripSpokenActions(text);
    if (!spoken) return;
    if (companionStore.activeCharacter !== c) return;
    const sys: any = (settingsStore as any)?.system;
    try {
      const opts = {
        trace:seq!==undefined?(companionStore.voiceTrace??new SpeechTrace()):undefined,
        voiceType: c.voice_type || c.voice,
        mode: sys?.ttsVoicingMode || 'Voice Everything',
        customRegex: sys?.ttsCustomRegex || '',
        langHint: i18n.localeTag,
        volume: c?.tts_volume ?? 100,
        speak: buildSpeakParams(c),
        persist: false,
      };
      const name = c.name || 'Companion';
      const id = `companion_${Date.now()}`;
      const filtered = filterVoicingText(spoken, opts.mode, opts.customRegex);
      if (!filtered) return;
      if (seq !== undefined && opts.speak.engine !== 'Nothing') {
        if (!companionStore.claimVoiceLine(seq)) return;
        try {
          if (ttsStore.beginLiveStream(name, id, { ...opts, mode: 'Voice Everything' }, s => s)) {
            ttsStore.pushLiveText(filtered);
            await ttsStore.finishLiveStream({ concat: false });
            return;
          }
          await ttsStore.speakMessage(name, id, spoken, opts);
        } finally {
          companionStore.finishVoiceLine(seq);
        }
      } else {
        await ttsStore.speakMessage(name, id, spoken, opts);
      }
    } catch (err) {
      console.warn('[CompanionOverlay] speak failed:', err);
    }
  }
  $effect(() => {
    const seq = companionStore.voiceSeq;
    const line = companionStore.voiceLine;
    if (seq > voicedSeq) {
      voicedSeq = seq;
      if (line && !document.hidden) void speakOut(line, seq);
    }
  });
  let displayedSubtitle = $state('');
  let subtitleFading = $state(false);
  $effect(() => {
    const line = companionStore.speechBubbleText;
    if (!line.trim()) {
      subtitleFading = true;
      const fade = setTimeout(() => {
        displayedSubtitle = '';
        subtitleFading = false;
      }, 700);
      return () => clearTimeout(fade);
    }
    displayedSubtitle = line;
    subtitleFading = false;
    if (companionStore.thinking || busySpeaking) return;
    const linger = setTimeout(() => {
      if (companionStore.speechBubbleText === line) companionStore.speechBubbleText = '';
    }, Math.max(4500, Math.min(8500, line.length * 80)));
    return () => clearTimeout(linger);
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
  const fallbackReminderList = $derived.by((): Array<{ id: string; text: string; dueAt: number; repeat: string }> => {
    try {
      return companionStore.listReminders().slice(0, SCENARIO_MENU_LIMIT) as any;
    } catch {
      return [];
    }
  });
  let browserMenuRevision = $state(0);
  const MENU_WIDTH = 280;
  const MENU_HEIGHT = 440;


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
    if (isTauri()) return;
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const menuW = Math.min(MENU_WIDTH, winW - 16);
    const menuH = Math.min(MENU_HEIGHT, winH - 16);
    const posX = Math.max(8, Math.min(clientX + 6, winW - menuW - 8));
    const posY = Math.max(8, Math.min(clientY + 6, winH - menuH - 8));

    menuPos = { x: posX, y: posY };
    browserMenuRevision += 1;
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
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const newX = Math.max(8, Math.min(winW - MENU_WIDTH - 8, menuDrag.startX + dx));
    const newY = Math.max(8, Math.min(winH - MENU_HEIGHT - 8, menuDrag.startY + dy));
    menuPos = { x: newX, y: newY };
  }

  function handleMenuHeaderMouseUp() {
    window.removeEventListener('mousemove', handleMenuHeaderMouseMove);
    menuDrag = null;
  }


  function buildMenuSyncPayload() {
    return {
      cloudVoice:companionStore.cloudVoice,quickVoice:companionStore.quickVoice,
      desktopMode:visual.kind==="vrm"?(localStorage.getItem(modeKey)||"casual"):"",
      pinned:localStorage.getItem(pinKey)==="1",
      motions: motionGroups,
      chatLabel: companionStore.sessionChatLabel,
      textChat,
      char: char ? {
        id: (char as any).id,
        name: (char as any).name,
        avatar: (char as any).avatar,
        vrm_model_file: (char as any).vrm_model_file,
      } : null,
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
  }

  async function handleContextMenu(e: MouseEvent) {
    const t = e.target as HTMLElement | null;
    if (t?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
    e.preventDefault();
    e.stopPropagation();
    hideMenuNow();
    desktop?.pause();
    if (isTauri()) {
      try {
        const payload = buildMenuSyncPayload();

        await invoke('open_companion_menu_window', {
          screenX: e.screenX,
          screenY: e.screenY,
          payload,
        });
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
  let hudExpanded = $state(false);
  let hudEl: HTMLElement | null = $state(null);
  let hudTab: HudTab = $state('state');
  let hudTimer: ReturnType<typeof setTimeout> | null = null;
  let hudPinned = $state(false);
  function refreshHudTimer() {
    if (hudTimer) clearTimeout(hudTimer);
    hudTimer = null;
    if (!hudExpanded || hudPinned) return;
    hudTimer = setTimeout(() => {
      hudTimer = null;
      if (hudEl?.matches(':hover, :focus-within')) refreshHudTimer();
      else hudExpanded = false;
    }, hudTab === 'state' ? 7000 : 12000);
  }
  function showHud(which: HudTab) {
    hudTab = which;
    hudExpanded = true;
    refreshHudTimer();
  }
  function collapseHud() {
    hudExpanded = false;
    hudPinned = false;
    refreshHudTimer();
  }
  function pinHud(pinned: boolean) {
    hudPinned = pinned;
    refreshHudTimer();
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
      const clips:string[] = Array.isArray(groups) ? groups.filter((g: unknown) => typeof g === 'string') : [];
      if(visual.kind==='vrm'){
        const labels=toolLabels[i18n.localeCode].activities;
        motionGroups=[...labels.map((label,i)=>'@'+actions[i]+'|'+label),...clips];
      }else motionGroups=[...new Set<string>([...clips,...(stageRef?.listMotionClips?.()??[])])];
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
      case 'speech.quick':
        companionStore.quickVoice=!companionStore.quickVoice;
        break;
      case 'speech.cloud':{
        const cloud=!companionStore.cloudVoice;
        if(cloud&&!settingsStore.apiProviders.apiKeys['Open AI']?.trim()){
          companionStore.speechBubbleText=t.overlay.cloudKey;
          break;
        }
        if(cloud&&!window.confirm(t.overlay.cloudConfirm))break;
        if(companionStore.voiceOn)companionStore.stopVoice();
        companionStore.cloudVoice=cloud;
        companionStore.speechBubbleText=t.overlay.startMicrophone;
        break;
      }
      case 'desktop.sit':
        desktop?.sit();
        break;
      case 'desktop.fixed':
      case 'desktop.casual':
      case 'desktop.free':
      case 'desktop.pin':
        if(id==='desktop.pin')localStorage.setItem(pinKey,localStorage.getItem(pinKey)==='1'?'0':'1');
        else localStorage.setItem(modeKey,id.slice(8));
        desktop?.configure();
        break;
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
        });
        reloadPrefs();
        break;
      }
      case 'vision.interval': {
        const p = companionStore.loadPetPrefs();
        const order = [10, 20, 30, 60, 120, 180, 300];
        const i = order.indexOf(p.visionIntervalSec);
        companionStore.savePetPrefs({
          visionIntervalSec: order[(i + 1 + order.length) % order.length],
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
      case 'vision.semantic':
        companionStore.savePetPrefs({ semanticVisionEnabled: !petPrefs.semanticVisionEnabled });
        reloadPrefs();
        break;
      case 'vision.remote':
        companionStore.savePetPrefs({ remoteVisionEnabled: !petPrefs.remoteVisionEnabled });
        reloadPrefs();
        break;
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
        await companionStore.lookAtScreen();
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
        if(id.startsWith('motion:@')&&actions.includes(id.slice(8).split('|')[0])){
          marker=null;
          desktop?.perform(id.slice(8).split('|')[0],12,0,0);
        } else if (id.startsWith('motion:')) {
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
          const p = id.slice('preset:'.length) as 'off' | 'quiet' | 'normal' | 'talkative';
          if (p === 'off' || p === 'quiet' || p === 'normal' || p === 'talkative') {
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
    if (isTauri()) {
      try {
        await emit('companion_menu_sync', buildMenuSyncPayload());
      } catch {}
    }
    const keepOpen = id.startsWith('motion:') || id.startsWith('preset:')
      || id.startsWith('size:')
      || id.startsWith('vision.')
      || id.startsWith('focus.')
      || id === 'telemetry.toggle'
      || id === 'speakgap.cycle'
      || id === 'eyeTracking'
      || id === 'clickThrough'
      || id === 'alwaysOnTop';
    if (!keepOpen) hideMenuNow();
  }

  let ambientTimer: ReturnType<typeof setInterval> | null = null;
  let stageRef: any = $state(null);
  let lastVoicedMotionSeq = 0;
  $effect(() => {
    const seq = companionStore.motionSeq;
    if (seq > lastVoicedMotionSeq && stageRef) {
      lastVoicedMotionSeq = seq;
      const emo = overlayEmotion || 'neutral';
      if (visual.kind === 'sowlive') return;
      const motion = resolveSowEmotion(emo).motion || 'nod';
      if(visual.kind==='vrm')stageRef.direct([{sender:'character',emotion:emo,text:companionStore.voiceLine,timestamp:Date.now()}],companionStore.motionHint);
      else void stageRef.playMotion(motion);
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
        undefined;
      if (!idle) return;
      await stageRef.playMotion(idle, 0);
    } catch {}
  }
  let suppressClickUntil = 0;
  let wheelSaveTimer: ReturnType<typeof setTimeout> | null = null;
  import {life} from '../visualization/desktop-life';
  import { avatar } from '../visualization/desktop-avatar';
  import { desktopMotion,modeKey,pinKey } from '../visualization/desktop-motion';
  $effect(()=>{
    life.processing=companionStore.thinking||companionStore.voiceState==='processing'||!!ttsStore.synthesizingMessageId;
    if(!ttsStore.speakingMessageId)life.speaking=false;
    avatar.listening=companionStore.userSpeaking;
    avatar.sleeping=companionStore.isSleeping;
    avatar.tired=companionStore.isDrowsy;
  });
  import {labels as toolLabels} from '../../i18n/companion-tools';
  import {channelName} from '../../tools/companion-actions';
  const actions=['read','tea','phone','laptop','draw','music','stretch','wave','shrug','cross_arms','stop'];
  let marker=$state<{x:number;y:number}|null>(null);
  let desktop:ReturnType<typeof desktopMotion>|undefined;
  $effect(()=>{
    if(visual.kind!=='vrm'||stageStatus!=='ready'||!isTauri())return;
    const owner=char?.name;
    if(!owner)return;
    life.mount(owner,localStorage.getItem(modeKey)!=='fixed'&&localStorage.getItem(pinKey)!=='1');
    const saveActivity=()=>life.save();
    window.addEventListener('pagehide',saveActivity);
    ttsStore.onSpokenPart=text=>{life.speaking=true;life.phrase(text)};
    const controller=desktopMotion((x,y)=>queueWinPos(x,y,true),(x,y)=>companionStore.savePetPosition(x,y),
      ()=>!!drag||menuShown||textChat||!!approvalEl||!!proposalEl);
    desktop=controller;
    const channel=new BroadcastChannel(channelName);
    let timer:ReturnType<typeof setTimeout>;
    const handled=new Map<string,string>();
    channel.onmessage=({data})=>{
      if(data?.toolToken){
        life.tool(data.toolToken,data.toolName,data.outcome);
        return;
      }
      if(!data?.request||(!actions.includes(data.action)&&data.action!=='point'))return;
      if(handled.has(data.request)){
        channel.postMessage({reply:data.request,error:handled.get(data.request)});
        return;
      }
      const error=controller.perform(data.action,data.seconds,data.x,data.y,data.automatic);
      if(!error){
        marker=avatar.target;
        clearTimeout(timer);
        timer=setTimeout(()=>marker=null,data.seconds*1000);
      }
      if(error==='VRM_LOADING')return;
      if(handled.size>64)handled.clear();
      handled.set(data.request,error);
      channel.postMessage({reply:data.request,error});
    };
    return ()=>{
      window.removeEventListener('pagehide',saveActivity);
      ttsStore.onSpokenPart=undefined;
      life.close();
      channel.close();clearTimeout(timer);marker=null;controller.dispose();desktop=undefined;cancelGrab()
    };
  });
  let inertiaRaf = 0;
  interface DragState {
    startSX: number;
    startSY: number;
    gripX:number;
    gripY:number;
    lastCursorX:number;
    lastCursorY:number;
    localX:number;
    localY:number;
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
  let nextWinPos: { x: number; y: number; physical:boolean } | null = null;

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
      await win.setPosition(target.physical?new PhysicalPosition(target.x,target.y):new LogicalPosition(target.x, target.y));
    } catch {} finally {
      winPosInFlight = false;
      if (nextWinPos) {
        requestAnimationFrame(() => void flushWinPos());
      }
    }
  }

  function queueWinPos(x: number, y: number,physical=false) {
    nextWinPos = { x, y,physical };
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

  let grabId=0;
  function cancelGrab(){
    ++grabId;
    if(drag)nextWinPos=null;
    window.removeEventListener('mousemove',handleDragMove);
    window.removeEventListener('mouseup',handleDragUp);
    drag=null;
    avatar.anchor=null;
    avatar.action='idle';
    desktop?.resume();
    companionPhysics.halt();
  }
  $effect(()=>{if(companionStore.clickThrough)cancelGrab()});
  let stroke=0;
  function petMove(e:MouseEvent){
    if(!desktop||e.buttons||drag)return;
    if(avatar.zoneAt(e.clientX,e.clientY)!=='head'){stroke=0;return}
    stroke+=Math.min(15,Math.abs(e.movementX));
    if(stroke>64){companionStore.wakeUp({silent:true});avatar.zone='head';avatar.touched=performance.now();stroke=0}
  }
  async function handleFigureMouseDown(e: MouseEvent) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    if (!isTauri()) return;
    hideMenuNow();
    stopInertia();
    const id=++grabId;
    if(desktop){
      avatar.zone=avatar.zoneAt(e.clientX,e.clientY);
      const zone=avatar.zones.find(([id])=>id===avatar.zone||id==='head'&&avatar.zone.endsWith('Cheek'));
      if(zone){
        const [id,a,b]=zone;
        const dx=b.x-a.x,dy=b.y-a.y;
        const fraction=Math.min(1,Math.max(0,((e.clientX-a.x)*dx+(e.clientY-a.y)*dy)/(dx*dx+dy*dy||1)));
        avatar.anchor={id,x:a.x+fraction*dx,y:a.y+fraction*dy+(id==='head'?Math.abs(avatar.hip*innerHeight-a.y)*.09:0),fraction};
      }
    }
    window.addEventListener('mouseup',handleDragUp,{once:true});
    try {
      const win = await currentWin();
      const [pos, scale] = await Promise.all([win.outerPosition(), win.scaleFactor()]);
      const now = performance.now();
      if(id!==grabId)return;
      drag = {
        startSX: e.screenX,
        startSY: e.screenY,
        gripX:(avatar.anchor?.x??e.clientX)-e.clientX,gripY:(avatar.anchor?.y??e.clientY)-e.clientY,
        lastCursorX:e.screenX,lastCursorY:e.screenY,
        localX:e.clientX,localY:e.clientY,
        startWX: pos.x / scale,
        startWY: pos.y / scale,
        scale,
        moved: false,
        trail: [{ t: now, x: e.screenX, y: e.screenY }],
        pendingX: pos.x / scale,
        pendingY: pos.y / scale,
      };
      window.addEventListener('mousemove', handleDragMove);
    } catch {
      cancelGrab();
    }
  }

  let locating=false;
  async function followCursor(d: DragState){
    if(locating||d!==drag)return;
    locating=true;
    try{
      const win=await currentWin();
      const [[x,y],scale]=await Promise.all([invoke<[number,number]>('companion_get_cursor_pos'),win.scaleFactor()]);
      if(d!==drag)return;
      d.scale=scale;
      const now=performance.now();
      const elapsed=Math.max(8,Math.min(64,now-avatar.dragAt));
      const dx=x/scale-d.lastCursorX,dy=y/scale-d.lastCursorY;
      d.lastCursorX=x/scale;d.lastCursorY=y/scale;
      avatar.dragSpeed+=(Math.max(-1,Math.min(1,dx/elapsed))-avatar.dragSpeed)*.38;
      avatar.dragVertical+=(Math.max(-1,Math.min(1,dy/elapsed))-avatar.dragVertical)*.35;
      avatar.dragAt=now;
      d.pendingX=x/scale-d.localX;
      d.pendingY=y/scale-d.localY;
      const pin=avatar.anchor;
      if(pin&&desktop){
        const guided=desktop.drag(x,y,scale,d.localX,d.localY,elapsed,dx);
        d.pendingX=guided.x;d.pendingY=guided.y;
        pin.x=x/scale-d.pendingX+d.gripX;
        pin.y=y/scale-d.pendingY+d.gripY;
      }
      queueWinPos(Math.round(d.pendingX*scale),Math.round(d.pendingY*scale),true);
    }catch{
      if(d===drag)queueWinPos(d.pendingX,d.pendingY);
    }finally{
      locating=false;
      if(d===drag && d.moved)requestAnimationFrame(()=>void followCursor(d));
    }
  }

  function handleDragMove(e: MouseEvent) {
    const d = drag;
    if (!d) return;
    if(!(e.buttons&1)){handleDragUp();return}
    const dx = (e.screenX - d.startSX) / (desktop?1:d.scale);
    const dy = (e.screenY - d.startSY) / (desktop?1:d.scale);
    if (!d.moved && Math.abs(e.screenX - d.startSX) + Math.abs(e.screenY - d.startSY) > 3) {
      d.moved = true;
      if(desktop){
        desktop.stop();
        avatar.action='grab';
        avatar.dragAt=performance.now();
        avatar.torsoSide=avatar.zone==='body'?Math.max(-1,Math.min(1,(d.localX/innerWidth-avatar.center)*12)):0;
      }
    }
    const now = performance.now();
    const lastTrail = d.trail[d.trail.length - 1];
    const dtMs = Math.max(1, now - (lastTrail?.t ?? now));
    const stepDx = (e.screenX - (lastTrail?.x ?? e.screenX)) / d.scale;
    const stepDy = (e.screenY - (lastTrail?.y ?? e.screenY)) / d.scale;
    companionPhysics.feedMovement(stepDx, stepDy, dtMs);

    d.trail.push({ t: now, x: e.screenX, y: e.screenY });
    while (d.trail.length > 2 && now - d.trail[0].t > 120) d.trail.shift();
    if(desktop && d.moved){
      void followCursor(d);
      return;
    }
    if(!d.moved)return;
    d.pendingX = d.startWX + dx;
    d.pendingY = d.startWY + dy;
    queueWinPos(d.pendingX, d.pendingY);
  }

  function handleDragUp() {
    avatar.anchor=null;
    avatar.lowering=avatar.lead=0;
    ++grabId;
    desktop?.resume();
    window.removeEventListener("mouseup",handleDragUp);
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
    if(desktop){
      const k=performance.now()-last.t>100?0:d.scale;
      desktop.release(d.pendingX,d.pendingY,d.scale,vx*k,vy*k);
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
    if(desktop){avatar.touched=performance.now();avatar.zone=avatar.zoneAt(e.clientX,e.clientY)}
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
      if (wheelSaveTimer) clearTimeout(wheelSaveTimer);
      wheelSaveTimer = null;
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
  let avatarImage: HTMLImageElement | null = $state(null);
  let proposalEl: HTMLElement | null = $state(null);
  let thoughtEl: HTMLElement | null = $state(null);
  let chatBarEl: HTMLElement | null = $state(null);
  let approvalEl: HTMLElement | null = $state(null);

  function interactiveHitElements() {
    return [
      textChat?chatBarEl:null, hudEl, approvalEl, proposalEl, thoughtEl,
      ...(subtitleFading?[]:subtitleEl?.querySelectorAll('button') ?? []),
    ];
  }

  function syncHitboxesWithRust() {
    if (!isTauri()) return;
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const vrm = visual.kind === 'vrm' && stageStatus !== 'error';
    const boxes = vrm ? [] : [{
      x: winW * 0.15,
      y: winH * 0.06,
      width: winW * 0.70,
      height: winH * 0.90,
    }];

    const image = avatarImage;
    if (!vrm && image?.naturalWidth && image.naturalHeight) {
      const rect = image.getBoundingClientRect();
      const scale = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      boxes[0] = {
        x: rect.left + (rect.width - width) / 2,
        y: rect.top + (rect.height - height) / 2,
        width,
        height,
      };
    }

    for (const element of interactiveHitElements()) {
      if (!element) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        boxes.push({ x: rect.left, y: rect.top, width: rect.width, height: rect.height });
      }
    }

    void invoke('update_companion_hitboxes', { boxes, vrm }).catch(() => {});
  }

  $effect(() => {
    const _w = petPrefs.width;
    const _subtitle=displayedSubtitle;
    const _chat=textChat;
    const request=requestAnimationFrame(syncHitboxesWithRust);
    const _h = petPrefs.height;
    syncHitboxesWithRust();
    return ()=>cancelAnimationFrame(request);
  });

  $effect(() => {
    if (!isTauri()) return;
    const observer = new ResizeObserver(() => syncHitboxesWithRust());
    for (const element of interactiveHitElements()) {
      if (element) observer.observe(element);
    }
    observer.observe(document.documentElement);
    return () => observer.disconnect();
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
    desktop?.configure();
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
      cancelGrab();
      companionStore.suspendSession('overlay hidden');
      stopLocalTimers();
    } else {
      companionStore.resumeSession();
      startLocalTimers();
      reloadPrefs();
      void companionStore.refreshSettings();
      autoStartVoiceOnceVisible();
    }
  }

  function applySelectedCharacter(incoming: any) {
    if (!(incoming?.id || incoming?.name)) return;
    void companionStore.bindCharacter(incoming);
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
  let interactionClickThroughLifted = false;
  $effect(() => {
    const interactive = !!companionStore.approvalRequest || !!companionStore.scenarioProposal;
    const clickThrough = companionStore.clickThrough;
    if (interactive) {
      if (clickThrough && !interactionClickThroughLifted) {
        interactionClickThroughLifted = true;
        void companionStore.applyClickThroughFlag(false);
      }
      syncHitboxesWithRust();
    } else if (interactionClickThroughLifted) {
      interactionClickThroughLifted = false;
      if (clickThrough) void companionStore.applyClickThroughFlag(true);
      syncHitboxesWithRust();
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
            await listen('companion_window_shown', () => {
              companionStore.resumeBackground();
              startLocalTimers();
              autoStartVoiceOnceVisible();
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
            await listen('companion_toggle_click_through', (event) => {
              const payload = event.payload as { clickThrough?: boolean } | undefined;
              const target = typeof payload?.clickThrough === 'boolean'
                ? payload.clickThrough
                : !companionStore.clickThrough;
              void companionStore.setClickThrough(target);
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
            await listen<{ requestId?: string; id?: string }>('companion_scenario_request', (event) => {
              const requestId = typeof event.payload?.requestId === 'string' ? event.payload.requestId : '';
              const id = typeof event.payload?.id === 'string' ? event.payload.id : '';
              if (!requestId || !id) return;
              void (async () => {
                let result: { ok: boolean; text: string };
                try {
                  result = await companionStore.runScenario(id);
                } catch {
                  result = { ok: false, text: '' };
                }
                try {
                  await emit('companion_scenario_result', { requestId, ok: result.ok, text: result.text });
                } catch {}
              })();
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
    companionStore.cloudVoice=false;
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
{#if marker}
  <div aria-hidden="true" class="fixed z-50 pointer-events-none rounded-full border-[3px] border-cyan-300 animate-pulse" style="width:28px;height:28px;left:{marker.x-14}px;top:{marker.y-14}px;box-shadow:0 0 0 2px #071a33,0 0 16px #2dd4ff"></div>
{/if}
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
    onmousemove={petMove}
    onpointerdown={(e)=>{if(desktop && e.button===0)e.currentTarget.setPointerCapture(e.pointerId)}}
    onlostpointercapture={(e)=>{if(drag && (e.buttons&1))cancelGrab()}}
    onpointercancel={cancelGrab}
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
          motionStyle={(char as any)?.vrm_motion_style || 'natural'}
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
    {#if char && portraitActive}
      {#if charAvatar}
        <img
          bind:this={avatarImage}
          onload={syncHitboxesWithRust}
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
      <span class="max-w-full px-3 py-1.5 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[11px] text-zinc-100 flex items-center gap-2">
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
      <div class="relative rounded-2xl bg-black/60 backdrop-blur-md border border-white/15 shadow-[0_12px_32px_rgba(0,0,0,0.4)] px-3.5 py-3 flex flex-col gap-1.5 min-w-[180px]">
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
        <p class="max-h-28 overflow-y-auto whitespace-pre-wrap break-words text-[12px] leading-relaxed italic text-zinc-200 select-text sow-scroll">
          "{companionStore.thoughtBubbleText}"
        </p>
      </div>
    </div>
  {/if}

  
  {#if companionStore.toolChainStep > 0 && !companionStore.approvalRequest}
    <div class="absolute inset-x-3 top-12 z-20 flex justify-center pointer-events-none animate-fade-in">
      <div class="rounded-full bg-black/55 backdrop-blur-md border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.35)] px-3 py-1.5 flex items-center gap-2 max-w-full">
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
      <div class="rounded-2xl bg-black/65 border border-white/15 shadow-[0_16px_40px_rgba(0,0,0,0.45)] backdrop-blur-md p-3.5 flex flex-col gap-2.5">
        <div class="flex items-center justify-between text-xs font-mono font-bold text-zinc-200">
          <span class="flex items-center gap-1.5 min-w-0">
            <AlertCircle class="w-4 h-4 text-zinc-400 shrink-0" />
            <span class="break-words">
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
        <p class="max-h-40 overflow-auto whitespace-pre-wrap break-words text-[12px] text-zinc-300 leading-relaxed">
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
    <div bind:this={proposalEl} class="absolute inset-x-3 bottom-14 z-30 animate-fade-in pointer-events-auto">
      <div class="rounded-2xl bg-black/65 border border-white/15 shadow-[0_16px_40px_rgba(0,0,0,0.45)] backdrop-blur-md p-3.5 flex flex-col gap-2.5">
        <div class="flex items-center justify-between text-xs font-mono font-bold text-zinc-200">
          <span class="flex items-center gap-1.5 min-w-0">
            <Sparkles class="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span class="break-words">{t.overlay.proposalTitle}</span>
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
        <div class="whitespace-pre-wrap break-words text-[13px] text-zinc-50 font-bold leading-snug">{proposal.name}</div>
        <p class="whitespace-pre-wrap break-words text-[12px] text-zinc-300 leading-relaxed">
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
    <div class="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-black/45 px-3.5 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md focus-within:border-white/30 focus-within:bg-black/55 focus-within:ring-1 focus-within:ring-white/20 transition-all">
      <Keyboard class="w-4 h-4 shrink-0 text-zinc-300" />
      <input
        bind:this={chatInputEl}
        type="text"
        bind:value={chatDraft}
        placeholder={t.overlay.chatPlaceholder}
        aria-label={t.overlay.chatPlaceholder}
        onkeydown={(e) => {
          if (e.key === 'Enter' && !e.isComposing) void submitChat();
        }}
        class="min-w-0 flex-1 bg-transparent text-[13px] text-zinc-50 outline-none placeholder:text-zinc-400 font-sans"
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

  
  {#if char && hudExpanded}
    <CompanionHud
      bind:rootEl={hudEl}
      bind:tab={hudTab}
      pinned={hudPinned}
      speaking={!!ttsStore.speakingMessageId}
      screenEnabled={petPrefs.passiveVisionEnabled}
      focusLabel={companionFocus.phase !== 'idle' ? companionFocus.remainingLabel() : ''}
      onTogglePin={() => pinHud(!hudPinned)}
      onInteract={refreshHudTimer}
      onMove={syncHitboxesWithRust}
      onClose={collapseHud}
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
      class="fixed z-50 w-[min(280px,calc(100vw-16px))] select-none"
      style="left: {menuPos.x}px; top: {menuPos.y}px;"
    >
      {#key browserMenuRevision}
        <CompanionMenuPanel
          charName={(char as any)?.name || ''}
          charAvatar={charAvatar}
          visualKind={visual.kind}
          mood={companionStore.mood}
          chatLabel={companionStore.sessionChatLabel}
          thinking={companionStore.thinking}
          voiceOn={companionStore.voiceOn}
          cloudVoice={companionStore.cloudVoice} quickVoice={companionStore.quickVoice}
          desktopMode={visual.kind==='vrm'?(localStorage.getItem(modeKey)||'casual'):''}
          pinned={localStorage.getItem(pinKey)==='1'}
          textChatActive={textChat}
          isSleeping={companionStore.isSleeping}
          proactivityPreset={(petPrefs as any).proactivityPreset || 'normal'}
          speakGapMin={petPrefs.speakGapMin ?? 5}
          passiveVisionEnabled={petPrefs.passiveVisionEnabled}
          visionIntervalSec={petPrefs.visionIntervalSec ?? 120}
          visionThreshold={petPrefs.visionThreshold ?? 8}
          semanticVisionEnabled={petPrefs.semanticVisionEnabled}
          remoteVisionEnabled={petPrefs.remoteVisionEnabled}
          telemetryEnabled={petPrefs.telemetryEnabled !== false}
          eyeTracking={petPrefs.eyeTracking}
          clickThrough={companionStore.clickThrough}
          alwaysOnTop={companionStore.alwaysOnTop}
          sizePreset={currentSizePreset()}
          focusActive={companionFocus.phase !== 'idle'}
          focusLabel={companionFocus.phase !== 'idle' ? companionFocus.remainingLabel() : t.overlay.stateOff}
          motionGroups={motionGroups}
          scenarios={fallbackScenarioList as any}
          reminders={fallbackReminderList as any}
          screenDenied={!isCompanionToolAllowed('take_screenshot')}
          clipboardDenied={!isCompanionToolAllowed('read_clipboard')}
          bind:wakePhrases={wakePhrasesFb}
          bind:wakeMode={wakeModeFb}
          onAction={(id) => void runMenuAction(id)}
          onClose={hideMenuNow}
          onSaveWake={saveWakeFb}
          onCancelReminder={(id) => void companionStore.cancelReminder(id)}
          onHeaderMouseDown={handleMenuHeaderMouseDown}
        />
      {/key}
    </div>
  {/if}
</div>
