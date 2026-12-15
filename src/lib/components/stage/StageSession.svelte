<script lang="ts">
  import { onMount, tick, onDestroy } from 'svelte';
  import { stageStore, type TurnMode } from '../../stores/stage.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { ambientStore } from '../../stores/ambient.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { resolveAvatarUrl, getAvatarUrlAsync } from '../../utils/avatar';
  import { tooltip } from '../../utils/tooltip';
  import { copyCode } from '../../utils/copyCode';
  import { renderChatMarkdown } from '../../utils/markdown';
  import { appLogger } from '../../utils/logger';
  import { timeLabel } from '../../stage/ui/format';
  import { trackerColor, trackerIcon } from '../../stage/ui/tracker-tokens';
  import { isDiceActive } from '../../stage/schema/constants';
  import { getNpcIcon } from '../../stage/ui/stage-icons';
  import { getZoneBreadcrumbs, matchLocationEntry } from '../../stage/engine/world-zones';
  import { copyTextToClipboard } from '../../utils/copyCode';
  import { auto_grow } from '../../utils/autogrow';
  import { fillDiagTemplate } from '../../i18n/stage_diag';
  import DiceRoller from './DiceRoller.svelte';
  import DangerClocksHUD from './DangerClocksHUD.svelte';
  import QuestsHUD from './QuestsHUD.svelte';
  import ChoicesBar from './ChoicesBar.svelte';
  import InventoryHUD from './InventoryHUD.svelte';
  import StageDiceCard from './StageDiceCard.svelte';
  import StageWorldInfo from './StageWorldInfo.svelte';
  import StageGuideModal from './StageGuideModal.svelte';
  import StageInventoryModal from './StageInventoryModal.svelte';
  import StageClockModal from './StageClockModal.svelte';
  import StageQuestModal from './StageQuestModal.svelte';
  import StagePartyMemberModal from './StagePartyMemberModal.svelte';
  import StageNpcModal from './StageNpcModal.svelte';
  import FactionsHUD from './FactionsHUD.svelte';
  import AbilitiesHUD from './AbilitiesHUD.svelte';
  import ThreatsHUD from './ThreatsHUD.svelte';
  import TitlesHUD from './TitlesHUD.svelte';
  import { stageMirrorChatId } from '../../stage/memory/stage-soul-bridge';
  import StageMapHUD from './StageMapHUD.svelte';
  import StageFactionsModal from './StageFactionsModal.svelte';
  import StageAbilitiesModal from './StageAbilitiesModal.svelte';
  import StageMapModal from './StageMapModal.svelte';
  import StageQuestsModal from './StageQuestsModal.svelte';
  import StageDangerClocksModal from './StageDangerClocksModal.svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import { fade, scale } from 'svelte/transition';
  import {
    ArrowLeft, Download, Send, Square, Dices, MessageCircle,
    Swords, Brain, Clapperboard, MapPin, Heart, ChevronLeft,
    ChevronRight, Users, EyeOff, History, Globe, ScanEye,
    FastForward, Play, UserPlus, Minus, Plus, MoreVertical,
    HelpCircle, Copy, Check, Layers, CheckSquare, Clock,
    Lock, PackageCheck, Edit3, Trash2, RotateCcw, BookmarkPlus, PanelLeft,
    MoreHorizontal, Bot, Package, ArrowDown, Flag, Zap
  } from 'lucide-svelte';
  const session = $derived(stageStore.session);
  const checkShowsDc = $derived(
    !!session?.pendingCheck &&
      (stageStore.activeScene?.ruleset ?? 'd20') === 'd20' &&
      !!session.pendingCheck.dc,
  );
  const zoneBreadcrumbs = $derived.by(() => session ? getZoneBreadcrumbs(session) : []);
  const scene = $derived(stageStore.activeScene);
  const maxTokens = $derived(stageStore.contextResolution.tokens);
  const isUnlimited = $derived(stageStore.contextResolution.unlimited);
  const reserve = $derived(stageStore.stageBudget.reserve);
  const content = $derived(stageStore.previewSystemTokens + stageStore.previewUserTokens);
  const statusColor = $derived(isUnlimited ? '#34d399' : content >= (maxTokens - reserve) * 0.85 ? '#fb7185' : content >= (maxTokens - reserve) * 0.6 ? '#fbbf24' : '#34d399');
  let inputAction = $state('');
  let showWorldInfo = $state(false);
  let worldInfoTab = $state<'overview' | 'facts' | 'summary' | 'ledger' | 'system'>('overview');
  let showGuideModal = $state(false);
  let showInventoryModal = $state(false);
  let showFactionsModal = $state(false);
  let showAbilitiesModal = $state(false);
  let showMapModal = $state(false);
  let showQuestsModal = $state(false);
  let showDangerClocksModal = $state(false);
  let selectedClock = $state<any>(null);
  let selectedQuest = $state<any>(null);
  let selectedPartyMember = $state<any>(null);
  let selectedNpc = $state<any>(null);
  let showToolsMenu = $state(false);
  let copiedMessageId = $state<string | null>(null);
  let editingMessageId = $state<string | null>(null);
  let editingMessageText = $state('');
  let activeMenuMessageId = $state<string | null>(null);
  let menuPos = $state({ top: 0, left: 0, openUp: false, ready: false });
  let menuEl = $state<HTMLDivElement | null>(null);
  let closeMenuTimer: ReturnType<typeof setTimeout> | null = null;
  let copiedTimer: ReturnType<typeof setTimeout> | null = null;
  let menuBusy = $state(false);
  let inviteBusy = $state(false);
  let inputEl: HTMLTextAreaElement | null = $state(null);
  let logContainer: HTMLDivElement | null = $state(null);
  let choicesBarRef = $state<{ setTyping: (t: string) => void; pickByIndex: (i: number) => boolean } | null>(null);
  let isPinned = $state(true);
  let showScrollBottomButton = $state(false);
  function handleLogScroll() {
    if (!logContainer) return;
    const distanceToBottom =
      logContainer.scrollHeight - logContainer.scrollTop - logContainer.clientHeight;
    if (distanceToBottom > 180) isPinned = false;
    else if (distanceToBottom <= 80) isPinned = true;
    showScrollBottomButton = !isPinned;
  }
  function scrollToBottom(smooth = false) {
    if (!logContainer) return;
    if (smooth) {
      logContainer.scrollTo({ top: logContainer.scrollHeight, behavior: 'smooth' });
    } else {
      logContainer.scrollTop = logContainer.scrollHeight;
    }
  }
  function forceScrollBottom(smooth = false) {
    if (!logContainer) return;
    isPinned = true;
    showScrollBottomButton = false;
    scrollToBottom(smooth);
    requestAnimationFrame(() => {
      if (logContainer && isPinned) scrollToBottom(smooth);
    });
    setTimeout(() => {
      if (logContainer && isPinned) scrollToBottom(smooth);
    }, 120);
  }
  const PANELS_KEY = 'sow_stage_panels_v3';
  let leftOpen = $state(true);
  let rightOpen = $state(true);
  onMount(() => {
    try {
      const raw = localStorage.getItem(PANELS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.leftOpen === 'boolean') leftOpen = parsed.leftOpen;
        if (typeof parsed.rightOpen === 'boolean') rightOpen = parsed.rightOpen;
      } else if (typeof window !== 'undefined' && window.innerWidth < 1400) {
        rightOpen = false;
      }
    } catch {}
    void tick().then(() => {
      forceScrollBottom(false);
      setTimeout(() => forceScrollBottom(false), 250);
    });
    window.addEventListener('keydown', handleChoiceShortcut);
    return () => window.removeEventListener('keydown', handleChoiceShortcut);
  });
  onDestroy(() => {
    if (closeMenuTimer) clearTimeout(closeMenuTimer);
    if (copiedTimer) clearTimeout(copiedTimer);
    closeMenuTimer = null;
    copiedTimer = null;
  });
  $effect(() => {
    void session?.sceneId;
    editingMessageId = null;
    editingMessageText = '';
    activeMenuMessageId = null;
    inputAction = '';
    showToolsMenu = false;
    isPinned = true;
    showScrollBottomButton = false;
  });
  function togglePanel(which: 'left' | 'right') {
    if (which === 'left') leftOpen = !leftOpen;
    else rightOpen = !rightOpen;
    try {
      localStorage.setItem(PANELS_KEY, JSON.stringify({ leftOpen, rightOpen }));
    } catch {}
  }
  function focusInput() {
    void tick().then(() => inputEl?.focus());
  }
  $effect(() => {
    choicesBarRef?.setTyping(inputAction);
  });
  function handleChoiceShortcut(e: KeyboardEvent) {
    if (!/^[1-4]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (inputAction.trim()) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    if (target && target.closest('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
    if (choicesBarRef?.pickByIndex(Number(e.key) - 1)) e.preventDefault();
  }
  $effect(() => {
    const len = session?.chatLog.length || 0;
    const gmStream = stageStore.streamingText;
    const actorStream = stageStore.streamingActorText;
    const streaming = !!(gmStream || actorStream);
    void len;
    if (!logContainer) return;
    if (streaming) {
      void tick().then(() => {
        if (!logContainer || !isPinned) return;
        logContainer.scrollTop = logContainer.scrollHeight;
      });
      return;
    }
    void tick().then(() => {
      if (!logContainer || !isPinned) return;
      logContainer.scrollTo({ top: logContainer.scrollHeight, behavior: 'smooth' });
    });
  });
  function resetPanels() {
    leftOpen = true;
    rightOpen = true;
    try {
      localStorage.setItem(PANELS_KEY, JSON.stringify({ leftOpen, rightOpen }));
    } catch {}
    sow_toast(i18n.t.stage.panelsReset, 'Soul Stage', 'info', 2200);
  }
  const TURN_MODES: { mode: TurnMode; icon: any; labelKey: string }[] = [
    { mode: 'say', icon: MessageCircle, labelKey: 'say' },
    { mode: 'do', icon: Swords, labelKey: 'do' },
    { mode: 'think', icon: Brain, labelKey: 'think' },
    { mode: 'director', icon: Clapperboard, labelKey: 'director' },
  ];
  function modeLabel(mode: TurnMode): string {
    const s = i18n.t.stage;
    return mode === 'say' ? s.say : mode === 'do' ? s.do : mode === 'think' ? s.think : s.director;
  }
  const partyMembers = $derived(scene ? stageStore.partyOf(scene) : []);
  const partyNames = $derived(scene ? stageStore.partyNames(scene) : []);
  const partyMemberIds = $derived(new Set(partyMembers.map((m) => m.characterId.toLowerCase())));
  const partyMemberNames = $derived(new Set(partyNames.map((n) => n.toLowerCase())));
  const activeNpcs = $derived(
    (session?.npcs || []).filter(
      (n) => n.active && !partyMemberNames.has(n.name.toLowerCase()) && !partyMemberIds.has(n.name.toLowerCase()) && !partyMemberIds.has(n.id.toLowerCase())
    )
  );
  const npcNames = $derived(activeNpcs.map((n) => n.name));
  const castNames = $derived([...partyNames, ...npcNames.filter((n) => !partyNames.includes(n))]);
  const actorOptions = $derived.by(() => {
    return [
      { value: 'Auto', label: i18n.t.stage.targetEveryone },
      ...castNames.map((n) => ({ value: n, label: n }))
    ];
  });
  const actorValue = $derived(
    session && castNames.includes(session.targetActor) ? session.targetActor : 'Auto'
  );
  const heroStatuses = $derived(session?.playerStatuses || []);
  const heroSkills = $derived(session?.playerSkills || {});
  const whisperOn = $derived(!!session?.whisperTo);
  const enabledModules = $derived(
    scene?.enabled_modules ?? { clocks: true, quests: true, inventory: true, dice: true, resources: true, custom_trackers: true }
  );
  const trackersEnabled = $derived((enabledModules as any).custom_trackers !== false);
  const resourcesEnabled = $derived((enabledModules as any).resources !== false);
  const diceEnabled = $derived(isDiceActive(scene));
  const rollButtonLabel = $derived.by(() => {
    const t = i18n.t.stage;
    if (scene?.ruleset === 'pbta') return t.rollDicePbta;
    if (scene?.ruleset === 'd100') return t.rollDiceD100;
    return t.rollDice;
  });
  const userAvatarUrl = $derived.by(() => {
    const personaKey = (scene as any)?.persona || settingsStore.userData?.default_persona || 'default';
    const p = settingsStore.userData?.personas?.[personaKey];
    return resolveAvatarUrl(p?.avatar);
  });
  const userName = $derived.by(() => {
    const personaKey = (scene as any)?.persona || settingsStore.userData?.default_persona || 'default';
    const p = settingsStore.userData?.personas?.[personaKey];
    return p?.name || i18n.t.stage.hero;
  });
  function partyAvatarUrl(characterId: string): string {
    const found = stageStore.findCharacter(characterId);
    return resolveAvatarUrl(found?.avatar);
  }
  function messageAuthorAvatar(author: string): string {
    if (author === 'Player' || author === userName) return userAvatarUrl;
    if (author === 'Game Master' || author === 'SYSTEM') return '';
    const member = scene ? stageStore.partyOf(scene).find((m) => {
      const c = stageStore.findCharacter(m.characterId);
      return (c?.name || m.characterId) === author;
    }) : undefined;
    if (member) return partyAvatarUrl(member.characterId);
    const npc = session?.npcs?.find((n) => n.name === author);
    if (npc) return getNpcIcon(npc.archetype, npc.name);
    return '';
  }
  function formatMessageText(text: string): string {
    return renderChatMarkdown(text || '', {
      copy: i18n.t.stage.msgCopy,
      copied: i18n.t.stage.msgCopied,
    });
  }
  function messageKey(msg: { id?: string | null }, index: number): string {
    return msg.id || `idx_${index}`;
  }
  async function copyMessage(text: string, id: string) {
    if (!text) return;
    const ok = await copyTextToClipboard(text.replace(/<[^>]*>/g, ''));
    if (!ok) {
      sow_toast(i18n.t.stage.msgCopyFailed, 'Soul Stage', 'warning', 2500);
      return;
    }
    copiedMessageId = id;
    if (copiedTimer) clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => {
      if (copiedMessageId === id) copiedMessageId = null;
    }, 2000);
  }
  function startEdit(msgId: string, currentText: string) {
    editingMessageId = msgId;
    editingMessageText = currentText;
    activeMenuMessageId = null;
  }
  function saveEdit(msgId: string) {
    if (editingMessageText.trim()) {
      stageStore.editMessageText(msgId, editingMessageText.trim());
    }
    editingMessageId = null;
  }
  function cancelEdit() {
    editingMessageId = null;
  }
  async function handleDeleteMessage(msgId: string) {
    if (menuBusy) return;
    menuBusy = true;
    activeMenuMessageId = null;
    try {
      const ok = await dialogStore.confirm(
        i18n.t.stage.msgDelete,
        i18n.t.stage.msgDeleteConfirm,
        i18n.t.stage.delete,
        i18n.t.stage.cancel,
      );
      if (ok) {
        stageStore.deleteMessage(msgId);
      }
    } finally {
      menuBusy = false;
    }
  }
  async function handleRerollMessage(msgId: string) {
    if (menuBusy || stageStore.gmThinking) return;
    menuBusy = true;
    activeMenuMessageId = null;
    try {
      await stageStore.rerollMessage(msgId);
    } catch (e) {
      appLogger.warn('Soul Stage', `reroll failed: ${String((e as Error)?.message || e).slice(0, 200)}`);
    } finally {
      menuBusy = false;
    }
  }
  async function handleContinueFromMessage(msgId: string) {
    if (menuBusy || stageStore.gmThinking) return;
    menuBusy = true;
    activeMenuMessageId = null;
    try {
      await stageStore.continueFromMessage(msgId);
    } catch (e) {
      appLogger.warn('Soul Stage', `continue failed: ${String((e as Error)?.message || e).slice(0, 200)}`);
    } finally {
      menuBusy = false;
    }
  }
  function cancelMenuClose() {
    if (closeMenuTimer) {
      clearTimeout(closeMenuTimer);
      closeMenuTimer = null;
    }
  }
  function scheduleMenuClose() {
    if (closeMenuTimer) clearTimeout(closeMenuTimer);
    closeMenuTimer = setTimeout(() => {
      activeMenuMessageId = null;
    }, 200);
  }
  async function openMessageMenu(msgId: string, event: MouseEvent | HTMLElement) {
    cancelMenuClose();
    activeMenuMessageId = msgId;
    await tick();
    if (!menuEl) return;
    menuEl.focus();
    const targetEl = event instanceof HTMLElement ? event : (event.currentTarget as HTMLElement);
    const rect = targetEl?.getBoundingClientRect();
    const clientX = 'clientX' in event ? (event as MouseEvent).clientX : rect?.right ?? 0;
    const clientY = 'clientY' in event ? (event as MouseEvent).clientY : rect?.bottom ?? 0;
    const h = menuEl.offsetHeight || 200;
    const w = menuEl.offsetWidth || 220;
    const gap = 6;
    const margin = 8;
    const fitsBelow = clientY + gap + h <= window.innerHeight - margin;
    const fitsAbove = clientY - gap - h >= margin;
    const openUp = !fitsBelow && fitsAbove;
    const top = openUp
      ? Math.max(margin, clientY - gap - h)
      : Math.min(clientY + gap, Math.max(margin, window.innerHeight - margin - h));
    const left = Math.max(margin, Math.min(clientX - w + 16, window.innerWidth - w - margin));
    menuPos = { top: Math.round(top), left: Math.round(left), openUp, ready: true };
  }
  function handleMenuKeys(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      activeMenuMessageId = null;
      return;
    }
    if (e.key === 'Tab') {
      activeMenuMessageId = null;
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    const items = Array.from(menuEl?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') || []);
    if (items.length === 0) return;
    e.preventDefault();
    if (e.key === 'Home') {
      items[0]?.focus();
      return;
    }
    if (e.key === 'End') {
      items[items.length - 1]?.focus();
      return;
    }
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    if (current === -1) {
      items[e.key === 'ArrowDown' ? 0 : items.length - 1]?.focus();
      return;
    }
    const delta = e.key === 'ArrowDown' ? 1 : -1;
    const next = (current + delta + items.length) % items.length;
    items[next]?.focus();
  }
  function handleSendAction() {
    if (!inputAction.trim() || !session || stageStore.gmThinking) return;
    if (session.pendingCheck) {
      sow_toast(i18n.t.stage.inputBlockedCheck, 'Soul Stage', 'warning', 2500);
      return;
    }
    const mode = session.turnMode;
    const text = inputAction.trim();
    inputAction = '';
    void stageStore.sendPlayerTurn(text, mode).catch((e) => {
      appLogger.warn('Soul Stage', `sendPlayerTurn failed: ${String((e as Error)?.message || e).slice(0, 200)}`);
      if (!inputAction.trim()) inputAction = text;
      sow_toast(i18n.t.stage.gmError, 'Soul Stage', 'error', 3000);
    });
    focusInput();
  }
  function handleStop() {
    stageStore.stopGmTurn();
  }
  async function handleExportSession() {
    showToolsMenu = false;
    if (!session || !scene) return;
    try {
      const saved = await stageStore.saveSessionMarkdownFile();
      if (saved) sow_toast(i18n.t.stage.exportMdSaved, 'Soul Stage', 'success', 2500);
    } catch (e) {
      appLogger.error('Soul Stage', `Chronicle export failed: ${String((e as Error)?.message || e).slice(0, 200)}`);
      sow_toast(i18n.t.stage.exportFail.replace('{error}', (e as Error)?.message || String(e)), 'Soul Stage', 'error', 4000);
    }
  }
  async function handleExportPackage() {
    showToolsMenu = false;
    if (!scene) return;
    try {
      const saved = await stageStore.exportScenePackage(scene.id);
      if (!saved) return;
      sow_toast(i18n.t.stage.exportPackageSaved, 'Soul Stage', 'success', 2500);
    } catch (e) {
      appLogger.error('Soul Stage', `Stage package export failed: ${String((e as Error)?.message || e).slice(0, 200)}`);
      sow_toast(i18n.t.stage.exportFail.replace('{error}', (e as Error)?.message || String(e)), 'Soul Stage', 'error', 4000);
    }
  }
  function handleExit() {
    stageStore.exitToLobby();
  }
  async function handleRestartCurrentSession() {
    showToolsMenu = false;
    if (!scene) return;
    const t = i18n.t.stage;
    const ok = await dialogStore.confirm(
      t.restartStoryTitle,
      `${t.restartStoryConfirm} «${scene.title}»?`,
      t.restartStory,
      t.cancel,
      true
    );
    if (ok) {
      await stageStore.startSession(scene.id, false);
      sow_toast(t.restartStory, 'Soul Stage', 'info', 2500);
    }
  }
  function handleOpenMemory(characterName?: string) {
    const cast = castNames;
    const target = characterName || (actorValue !== 'Auto' ? actorValue : (cast[0] || ''));
    const characters = cast.length > 0 ? cast : undefined;
    dialogStore.openModal('soul_memory', {
      character: target ? { name: target } : undefined,
      characters,



      chatId: scene ? stageMirrorChatId(scene.id) : undefined,
    });
  }
  let transferringMemory = $state(false);
  async function handleTransferStageMemory() {
    showToolsMenu = false;
    if (!scene || !session || transferringMemory) return;
    const t = i18n.t.stage;
    const companion = actorValue !== 'Auto' ? actorValue : (castNames[0] || '');
    if (!companion) {
      sow_toast(t.noActiveSession, 'Soul Stage', 'warning', 2500);
      return;
    }
    transferringMemory = true;
    try {
      const { transferSceneOutcomeToSoulMemory } = await import('../../stage/memory/sync-party');
      const chatId = (charactersStore.activeShard as any)?.current_chat || 'default';
      const res = await transferSceneOutcomeToSoulMemory(scene, session, companion, chatId);
      if (res.status === 'ok') {
        sow_toast(t.transferDone.replace('{name}', companion), 'Soul Stage', 'success', 3500);
      } else if (res.status === 'no_change') {
        sow_toast(t.transferNoChange, 'Soul Stage', 'info', 3000);
      } else {
        sow_toast(t.transferFailed.replace('{error}', res.detail || res.status), 'Soul Stage', 'warning', 4000);
      }
    } catch (e) {
      sow_toast(t.transferFailed.replace('{error}', (e as Error)?.message || String(e)), 'Soul Stage', 'error', 4000);
    } finally {
      transferringMemory = false;
    }
  }
  async function handleSnapshots() {
    showToolsMenu = false;
    const snaps = stageStore.session?.snapshots || [];
    const cps = stageStore.session?.checkpoints || [];
    if (snaps.length === 0 && cps.length === 0) {
      sow_toast(i18n.t.stage.snapEmpty, 'Soul Stage', 'info', 2500);
      return;
    }
    const fmt = (ts: number | string) => {
      const local = new Date(ts);
      return Number.isNaN(local.getTime())
        ? ''
        : local.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };
    const entries: Array<{ kind: 'snap' | 'cp'; index: number; id: string; label: string }> = [];
    [...cps].reverse().forEach((c, i) => {
      const raw = cps.length - 1 - i;
      const time = fmt(c.timestamp);
      entries.push({
        kind: 'cp',
        index: raw,
        id: '',
        label: `${i18n.t.stage.turnWord} ${c.turn}${time ? ` · ${time}` : ''}`,
      });
    });
    [...snaps].reverse().forEach((s) => {
      const time = fmt(s.createdAt);
      entries.push({ kind: 'snap', index: -1, id: s.id, label: time ? `${s.label} - ${time}` : s.label });
    });
    const seen = new Map<string, number>();
    const unique = entries.map((e) => {
      const n = (seen.get(e.label) ?? 0) + 1;
      seen.set(e.label, n);
      return n === 1 ? e.label : `${e.label} #${n}`;
    });
    const picked = await dialogStore.select(i18n.t.stage.snapshots, '', unique, '');
    if (!picked) return;
    const entry = entries[unique.indexOf(picked)];
    if (!entry) return;
    const ok = await dialogStore.confirm(
      i18n.t.stage.snapshots,
      `${i18n.t.stage.rollbackConfirm} "${picked}"?`,
      i18n.t.stage.rollbackDone
    );
    if (!ok) return;
    if (entry.kind === 'cp') {
      if (stageStore.restoreCheckpoint(entry.index)) {
        sow_toast(`${i18n.t.stage.rollbackDone}: ${picked}`, 'Soul Stage', 'success', 2500);
      }
    } else if (stageStore.rollbackSnapshot(entry.id)) {
      sow_toast(`${i18n.t.stage.rollbackDone}: ${picked}`, 'Soul Stage', 'success', 2500);
    }
  }
  function setWhisper(on: boolean) {
    if (!session) return;
    stageStore.setWhisperTo(on ? (session.targetActor !== 'Auto' ? session.targetActor : (partyNames[0] || '')) : '');
  }
  let inviteId = $state('');
  const inviteCandidates = $derived.by(() => {
    const inParty = new Set((scene ? stageStore.partyOf(scene) : []).map((m) => m.characterId));
    return (charactersStore.characters || []).filter((c) => !inParty.has(c.id) && !inParty.has(c.name));
  });
  const activeBackdrop = $derived.by(() => {
    if (!scene) return '';
    if ((scene as any).lock_bg) {
      return scene.starting_bg || '';
    }
    return matchedLocation()?.bg || scene.starting_bg || '';
  });
let backdropLoadError = $state(false);
$effect(() => {

  void activeBackdrop;
  backdropLoadError = false;
});
function backdropFailed(e: Event) {
  const img = e.currentTarget as HTMLImageElement | null;
  const p = (activeBackdrop || '').trim();
  if (!img || !p) {
    backdropLoadError = true;
    return;
  }
  if (img.dataset.sowRetried) {
    backdropLoadError = true;
    return;
  }
  img.dataset.sowRetried = '1';


  void getAvatarUrlAsync(p)
    .then((u) => {
      if (u && (activeBackdrop || '').trim() === p) {
        img.src = u;
      } else {
        backdropLoadError = true;
      }
    })
    .catch(() => {
      backdropLoadError = true;
    });
}
  function matchedLocation() {
    if (!scene) return null;
    const currentLoc = (session?.worldState.location || '').trim();
    if (!currentLoc || !scene.location_map || scene.location_map.length === 0) return null;
    const match = matchLocationEntry(scene.location_map, currentLoc);
    return (match ? (scene.location_map as any[])[match.index] : null) || null;
  }
  let lastAmbientKey = '';
  let ownedAmbient = false;
  $effect(() => {
    const disabled = (scene as any)?.disable_ambient;
    const override = stageStore.session?.worldState?.ambientTrack;
    const track = disabled
      ? ''
      : (override || matchedLocation()?.ambient || (scene as any)?.starting_ambient || '');
    const key = `${disabled ? 'off' : 'on'}:${track}`;
    if (key === lastAmbientKey) return;
    lastAmbientKey = key;
    if (!track) {
      ownedAmbient = false;
      void ambientStore.stop().catch((err) => appLogger.warn('Soul Stage', `ambient stop failed: ${String(err?.message || err).slice(0, 160)}`));
      return;
    }
    ownedAmbient = true;
    void ambientStore
      .play(track)
      .catch((err) => appLogger.warn('Soul Stage', `ambient play failed for "${track}": ${String(err?.message || err).slice(0, 160)}`));
  });
  onDestroy(() => {
    lastAmbientKey = '';
    if (!ownedAmbient) return;
    ownedAmbient = false;
    void ambientStore.stop().catch(() => {});
  });
  function handleInvite() {
    if (!inviteId) return;
    if (stageStore.inviteCharacterToSession(inviteId)) {
      inviteId = '';
    }
  }
  const dynamicPlaceholder = $derived.by(() => {
    const mode = modeLabel(session?.turnMode || 'say');
    if (whisperOn && session?.whisperTo) {
      return `${i18n.t.stage.yourAction} (${i18n.t.stage.whisperActiveFor.replace('{name}', session.whisperTo)})`;
    }
    if (session?.targetActor && session.targetActor !== 'Auto') {
      return `${i18n.t.stage.yourAction} (${i18n.t.stage.speakingTo.replace('{name}', session.targetActor)} • ${mode})`;
    }
    return `${i18n.t.stage.yourAction} (${mode})`;
  });
</script>
<div class="h-full flex flex-col text-[var(--text-primary)] overflow-hidden font-sans relative select-none bg-[var(--bg-base)]">
  <div class="absolute inset-0 pointer-events-none overflow-hidden">
          {#if activeBackdrop && !backdropLoadError}
            <img
              src={resolveAvatarUrl(activeBackdrop)}
              alt=""
              onerror={backdropFailed}
        class="w-full h-full object-cover opacity-50 transition-all duration-700"
      />
    {:else}
      <div class="w-full h-full bg-gradient-to-b from-[var(--accent)]/10 via-transparent to-black/20"></div>
    {/if}
    <div class="absolute inset-0 bg-gradient-to-b from-[var(--bg-base)]/40 via-[var(--bg-base)]/20 to-[var(--bg-base)]/60"></div>
  </div>
  <header class="relative px-4 py-2 border-b border-[var(--glass-border)] bg-[var(--surface-glass)] backdrop-blur-md flex items-center justify-between gap-3 shrink-0 z-20 shadow-sm">
    <div class="flex items-center gap-3 min-w-0">
      <button
        type="button"
        class="p-2 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer shrink-0 shadow-sm"
        onclick={handleExit}
        use:tooltip={{ text: i18n.t.stage.leaveTitle, position: 'bottom' }}
      >
        <ArrowLeft class="w-4 h-4" />
      </button>
      <div class="min-w-0">
        <h1 class="text-sm md:text-base font-bold tracking-tight text-[var(--text-primary)] truncate">
          {scene?.title || 'Soul Stage'}
        </h1>
        {#if session}
          <div class="text-[11px] text-[var(--text-muted)] truncate mt-0.5 flex items-center gap-1.5 font-medium">
            <button
              type="button"
              class="truncate text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline transition-colors flex items-center gap-1 cursor-pointer bg-transparent border-none p-0"
              onclick={() => { showMapModal = true; }}
              use:tooltip={{ text: i18n.t.stage.mapTitle, position: 'bottom' }}
            >
              <MapPin class="w-3 h-3 text-[var(--accent)] shrink-0" />
              <span>{session.worldState.location || '—'}</span>
            </button>
            <span class="text-[var(--text-muted)]">•</span>
            <span>{timeLabel(session.worldState.timeOfDay)}</span>
            <span class="text-[var(--text-muted)]">•</span>
            <span class="font-mono">{i18n.t.stage.turnWord} #{session.turnNumber || 1}</span>
          </div>
        {/if}
      </div>
    </div>
    {#if session}
      <div class="flex items-center gap-3 flex-wrap justify-end">

        <button type="button" class="inline-flex items-center gap-2 h-[34px] rounded-full border border-[var(--glass-border)] bg-black/40 hover:bg-black/60 px-3 text-[11px] font-mono"
          title={i18n.t.chatwidgets.budget.title + (isUnlimited ? '' : ' · ' + i18n.t.stage.reserveTokBreakdown.replace('{count}', String(reserve)))}
          onclick={() => dialogStore.openModal('stage_context')}>
          ≈{content.toLocaleString()} / {isUnlimited ? '∞' : maxTokens.toLocaleString()} {i18n.t.chat.tokens}
          <div class="relative w-16 h-1.5 bg-white/10 rounded-full overflow-hidden ml-1 hidden sm:block">
      {#if !isUnlimited}
        <div class="h-full transition-all duration-300" style:width={Math.min(content, Math.max(0, maxTokens - reserve)) * 100 / Math.max(1, maxTokens) + '%'} style:background-color={statusColor}></div>
        <div class="absolute inset-y-0 right-0 bg-gray-400" style:width={Math.min(100, reserve * 100 / Math.max(1, maxTokens)) + '%'}></div>
      {/if}
    </div>
        </button>
        <div class="flex items-center gap-3 text-xs font-mono">
          {#if resourcesEnabled && session.resources.hp !== undefined}
            <span class="flex items-center gap-1 text-[var(--success)]" use:tooltip={{ text: i18n.t.stage.hpLabel, position: 'bottom' }}>
              <Heart class="w-3 h-3 fill-current" />
              <span>{session.resources.hp}/{session.resources.maxHp ?? '?'}</span>
            </span>
          {/if}
          {#if resourcesEnabled && session.resources.gold !== undefined}
            <div class="flex items-center gap-1 text-[var(--warning)] hidden sm:flex" use:tooltip={{ text: i18n.t.stage.goldLabel, position: 'bottom' }}>
              <span>◈</span>
              <span>{session.resources.gold}</span>
            </div>
          {/if}
          {#if trackersEnabled && session.customResources}
            {#each session.customResources.filter((t) => !t.hidden) as tracker}
              <span
                class="flex items-center gap-1"
                style={trackerColor(tracker.color) ? `color: ${trackerColor(tracker.color)}` : 'color: var(--accent)'}
                use:tooltip={{ text: tracker.name, position: 'bottom' }}
              >
                <span>{trackerIcon(tracker.icon)}</span>
                <span>{tracker.value}{tracker.max ? `/${tracker.max}` : ''}</span>
              </span>
            {/each}
          {/if}
        </div>
        <button
          type="button"
          class="p-2 rounded-[var(--ui-radius-sm,8px)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] flex items-center justify-center transition-colors cursor-pointer"
          aria-label={i18n.t.stage.cognitiveMemory}
          onclick={() => handleOpenMemory()}
          use:tooltip={{ text: i18n.t.stage.cognitiveMemory, position: 'bottom' }}
        >
          <Brain class="w-4 h-4" />
        </button>
        <button
          type="button"
          class="p-2 rounded-[var(--ui-radius-sm,8px)] text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--surface-glass-hover)] flex items-center justify-center transition-colors cursor-pointer"
          aria-label={i18n.t.stage.worldInfo}
          onclick={() => { worldInfoTab = 'overview'; showWorldInfo = true; }}
          use:tooltip={{ text: i18n.t.stage.worldInfo, position: 'bottom' }}
        >
          <Globe class="w-4 h-4" />
        </button>
        <button
          type="button"
          class="p-2 rounded-[var(--ui-radius-sm,8px)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] flex items-center justify-center transition-colors cursor-pointer"
          aria-label={i18n.t.stage.guideTitle}
          onclick={() => (showGuideModal = true)}
          use:tooltip={{ text: i18n.t.stage.guideTitle, position: 'bottom' }}
        >
          <HelpCircle class="w-4 h-4" />
        </button>
        <div class="relative">
          <button
            type="button"
            class="p-2 rounded-[var(--ui-radius-sm,8px)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] flex items-center justify-center transition-colors cursor-pointer {showToolsMenu ? 'bg-[var(--surface-glass-hover)] text-[var(--text-primary)]' : ''}"
            onclick={() => (showToolsMenu = !showToolsMenu)}
            aria-expanded={showToolsMenu}
            aria-haspopup="menu"
            aria-label={i18n.t.stage.toolsMenu}
            use:tooltip={{ text: i18n.t.stage.toolsMenu, position: 'bottom' }}
          >
            <MoreVertical class="w-4 h-4" />
          </button>
          {#if showToolsMenu}
            <div
              class="fixed inset-0 z-40"
              role="presentation"
              onclick={() => (showToolsMenu = false)}
            ></div>

            <div role="menu" aria-label={i18n.t.stage.toolsMenu} class="absolute right-0 mt-2 w-56 rounded-[var(--ui-radius)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] shadow-2xl p-1.5 flex flex-col gap-1 z-50 backdrop-blur-xl animate-fade-in text-xs">
              <button
                type="button"
                class="w-full px-3 py-2 rounded-[var(--ui-radius-sm,6px)] text-left font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors flex items-center gap-2 cursor-pointer"
                onclick={() => {
                  showToolsMenu = false;
                  worldInfoTab = 'overview';
                  showWorldInfo = true;
                }}
              >
                <Globe class="w-4 h-4 text-[var(--accent)]" />
                <span>{i18n.t.stage.worldInfo}</span>
              </button>
              <button
                type="button"
                class="w-full px-3 py-2 rounded-[var(--ui-radius-sm,6px)] text-left font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors flex items-center gap-2 cursor-pointer"
                onclick={() => {
                  if (scene) {
                    stageStore.openEditor(scene.id);
                  }
                  showToolsMenu = false;
                }}
              >
                <Edit3 class="w-4 h-4 text-[var(--accent)]" />
                <span>{i18n.t.stage.editScene}</span>
              </button>
              <button
                type="button"
                class="w-full px-3 py-2 rounded-[var(--ui-radius-sm,6px)] text-left font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors flex items-center gap-2 cursor-pointer"
                onclick={() => { showToolsMenu = false; showInventoryModal = true; }}
              >
                <Package class="w-4 h-4 text-[var(--accent)]" />
                <span>{i18n.t.stage.openEquipment}</span>
              </button>
              <button
                type="button"
                class="w-full px-3 py-2 rounded-[var(--ui-radius-sm,6px)] text-left font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors flex items-center gap-2 cursor-pointer"
                onclick={() => { showToolsMenu = false; dialogStore.openModal('stage_context'); }}
              >
                <ScanEye class="w-4 h-4 text-[var(--accent)]" />
                <span>{i18n.t.stage.menuInspector}</span>
              </button>
              <button
                type="button"
                class="w-full px-3 py-2 rounded-[var(--ui-radius-sm,6px)] text-left font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors flex items-center gap-2 cursor-pointer"
                onclick={handleSnapshots}
              >
                <History class="w-4 h-4 text-[var(--accent)]" />
                <span>{i18n.t.stage.menuSnapshots}</span>
              </button>
              <div class="h-px bg-[var(--glass-border)] my-1"></div>
              <button
                type="button"
                class="w-full px-3 py-2 rounded-[var(--ui-radius-sm,6px)] text-left font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors flex items-center gap-2 cursor-pointer"
                onclick={handleExportSession}
              >
                <Download class="w-4 h-4 text-[var(--success)]" />
                <span>{i18n.t.stage.menuExportMd}</span>
              </button>
              <button
                type="button"
                class="w-full px-3 py-2 rounded-[var(--ui-radius-sm,6px)] text-left font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors flex items-center gap-2 cursor-pointer"
                onclick={handleExportPackage}
              >
                <PackageCheck class="w-4 h-4 text-[var(--accent)]" />
                <span>{i18n.t.stage.menuExportJson}</span>
              </button>
              <button
                type="button"
                class="w-full px-3 py-2 rounded-[var(--ui-radius-sm,6px)] text-left font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
                onclick={handleTransferStageMemory}
                disabled={transferringMemory}
                use:tooltip={{ text: i18n.t.stage.transferStageMemoryHint, position: 'left' }}
              >
                <Brain class="w-4 h-4 text-[var(--accent)]" />
                <span>{transferringMemory ? i18n.t.stage.transferring : i18n.t.stage.transferStageMemory}</span>
              </button>
              <div class="h-px bg-[var(--glass-border)] my-1"></div>
              <button
                type="button"
                class="w-full px-3 py-2 rounded-[var(--ui-radius-sm,6px)] text-left font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors flex items-center gap-2 cursor-pointer"
                onclick={() => { resetPanels(); showToolsMenu = false; }}
              >
                <PanelLeft class="w-4 h-4 text-[var(--text-muted)]" />
                <span>{i18n.t.stage.menuResetPanels}</span>
              </button>
              <button
                type="button"
                class="w-full px-3 py-2 rounded-[var(--ui-radius-sm,6px)] text-left font-semibold text-[var(--danger)] hover:text-[var(--danger)] hover:bg-[var(--danger)]/15 transition-colors flex items-center gap-2 cursor-pointer"
                onclick={handleRestartCurrentSession}
              >
                <RotateCcw class="w-4 h-4 text-[var(--danger)]" />
                <span>{i18n.t.stage.restartStory}</span>
              </button>
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </header>
  {#if stageStore.gameOutcome}
    <div class="relative z-20 px-4 py-2.5 border-b border-[var(--glass-border)] flex flex-wrap items-center justify-between gap-3 {stageStore.gameOutcome === 'defeat' ? 'bg-rose-950/70 text-rose-100' : 'bg-emerald-950/70 text-emerald-100'}">
      <div class="flex flex-col min-w-0">
        <span class="text-xs font-bold uppercase tracking-wider">
          {stageStore.gameOutcome === 'defeat' ? i18n.t.stage.defeatTitle : i18n.t.stage.victoryTitle}
        </span>
        <span class="text-[11px] opacity-80">
          {stageStore.gameOutcome === 'defeat' ? i18n.t.stage.defeatText : i18n.t.stage.victoryText}
        </span>
      </div>
      <button
        type="button"
        onclick={handleExit}
        class="px-3 py-1.5 rounded-[var(--ui-radius-sm,8px)] text-xs font-bold bg-white/15 hover:bg-white/25 border border-white/20 transition-colors cursor-pointer"
      >
        {i18n.t.stage.leaveTitle}
      </button>
    </div>
  {/if}
  <div class="relative flex-1 flex overflow-hidden min-h-0">
    <aside
      class="border-r border-[var(--glass-border)] bg-[var(--surface-glass)]/60 backdrop-blur-md flex flex-col shrink-0 min-h-0 transition-all duration-300 ease-in-out relative z-10 overflow-hidden {leftOpen ? 'w-64 md:w-72' : 'w-12'}"
    >
      {#if leftOpen}
        <div class="flex items-center justify-between px-4 pt-3 pb-2 shrink-0 border-b border-[var(--glass-border)]">
          <span class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
            <Users class="w-3.5 h-3.5 text-[var(--accent)]" />

            {i18n.t.stage.party} ({partyMembers.length})
          </span>
          <button
            type="button"
            class="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
            onclick={() => togglePanel('left')}
            aria-label={i18n.t.stage.hide}
            use:tooltip={{ text: i18n.t.stage.hide, position: 'right' }}
          >
            <ChevronLeft class="w-4 h-4" />
          </button>
        </div>
        <div class="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 min-h-0 sow-scroll">
          <div class="p-3 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--accent)]/30 flex flex-col gap-2 shadow-sm">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-full overflow-hidden shrink-0 relative bg-[var(--bg-secondary)] border border-[var(--accent)]/50 shadow-sm">
                {#if userAvatarUrl}
                  <img src={userAvatarUrl} alt={userName} class="w-full h-full object-cover" />
                {:else}
                  <div class="w-full h-full flex items-center justify-center font-bold text-[var(--accent)] text-xs">{(userName || 'H')[0]}</div>
                {/if}
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-bold truncate text-[var(--text-primary)]">{userName} ({i18n.t.stage.heroOne})</span>
                </div>
                {#if session?.resources}
                  {@const maxHp = session.resources.maxHp ?? 20}
                  {@const hp = session.resources.hp ?? maxHp}
                  {@const hpPct = maxHp > 0 ? Math.max(0, Math.min(100, Math.round((hp / maxHp) * 100))) : 100}
                  <div class="space-y-0.5 mt-1">
                    <div class="flex justify-between text-[11px] font-mono text-[var(--text-muted)]">
                      <span>{i18n.t.stage.hpShort}</span>
                      <span>{hp}/{maxHp}</span>
                    </div>
                    <div class="w-full h-1.5 bg-[var(--bg-secondary)] rounded-full overflow-hidden">
                      <div class="h-full rounded-full transition-all duration-300 {hpPct > 50 ? 'bg-[var(--success)]' : hpPct > 25 ? 'bg-[var(--warning)]' : 'bg-[var(--danger)]'}" style="width: {hpPct}%"></div>
                    </div>
                  </div>
                {/if}
              </div>
            </div>
            {#if heroStatuses.length > 0}
              <div class="flex flex-wrap gap-1 pt-1.5 border-t border-[var(--glass-border)]">
                {#each heroStatuses as st}
                  <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--danger)]/15 text-[var(--danger)] border border-[var(--danger)]/30">
                    {st.name}{st.turns !== null ? ` (${st.turns})` : ''}
                  </span>
                {/each}
              </div>
            {/if}
            {#if Object.keys(heroSkills).length > 0}
              <div class="flex flex-wrap gap-1 pt-1 text-[10px] font-mono text-[var(--text-muted)] border-t border-[var(--glass-border)]">
                {#each Object.entries(heroSkills) as [skill, val]}
                  <span class="px-1.5 py-0.5 rounded bg-[var(--surface-glass)] border border-[var(--glass-border)]">
                    {skill}: {Number(val) >= 0 ? `+${val}` : val}
                  </span>
                {/each}
              </div>
            {/if}
          </div>

          {#if !scene || (partyMembers.length === 0 && activeNpcs.length === 0)}
            <div class="p-4 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-center space-y-1">
              <span class="text-xs font-bold text-[var(--text-secondary)] block">{i18n.t.stage.solo}</span>
              <p class="text-[11px] text-[var(--text-muted)] leading-relaxed">{i18n.t.stage.soloModeHint}</p>
            </div>
          {:else}
            {#each partyMembers as member}
              {@const charName = stageStore.findCharacter(member.characterId)?.name || session?.actors?.[member.characterId]?.displayName || member.characterId}
              {@const avatar = partyAvatarUrl(member.characterId)}
              {@const actor = session?.actors?.[member.characterId] || Object.values(session?.actors || {}).find((a) => a.characterId.toLowerCase() === member.characterId.toLowerCase() || a.displayName.toLowerCase() === charName.toLowerCase())}
              <div
                class="p-3 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] hover:border-[var(--accent)]/40 transition-colors flex flex-col gap-2 group cursor-pointer"
                role="button"
                tabindex="0"
                aria-label={i18n.t.stage.openDetails}
                onclick={() => { selectedPartyMember = member; }}
                onkeydown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectedPartyMember = member;
                  }
                }}
                use:tooltip={{ text: i18n.t.stage.openDetails, position: 'right' }}
              >
                <div class="flex items-center gap-2.5">
                  <div class="w-9 h-9 rounded-full overflow-hidden shrink-0 relative bg-[var(--bg-secondary)] border border-[var(--glass-border)] shadow-sm">
                    {#if avatar}
                      <img src={avatar} alt={charName} class="w-full h-full object-cover" />
                    {:else}
                      <div class="w-full h-full flex items-center justify-center font-bold text-[var(--text-primary)] text-xs">{(charName || '?')[0]}</div>
                    {/if}
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-1">
                      <span class="text-xs font-bold truncate text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">{charName}</span>
                      <button
                        type="button"
                        onclick={(e) => { e.stopPropagation(); handleOpenMemory(charName); }}
                        onkeydown={(e) => e.stopPropagation()}
                        aria-label={i18n.t.stage.cognitiveMemoryFor.replace('{name}', charName)}
                        class="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer shrink-0"
                        use:tooltip={{ text: i18n.t.stage.cognitiveMemoryFor.replace('{name}', charName), position: 'top' }}
                      >
                        <Brain class="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {#if actor}
                      {@const pct = actor.maxHp > 0 ? Math.max(0, Math.min(100, Math.round((actor.hp / actor.maxHp) * 100))) : 100}
                      <div class="space-y-0.5 mt-1">
                        <div class="flex justify-between text-[11px] font-mono text-[var(--text-muted)]">
                          <span>{i18n.t.stage.hpShort}</span>
                          <span>{actor.hp}/{actor.maxHp}</span>
                        </div>

                        {#if actor.down}
                          <p class="text-[10px] font-semibold text-[var(--danger)] leading-tight">{i18n.t.stage.companionDown}</p>
                        {/if}
                        <div class="h-1.5 rounded-full bg-[var(--glass-border)] overflow-hidden">
                          <div
                            class="h-full rounded-full transition-all duration-300 {pct > 50 ? 'bg-[var(--success)]' : pct > 25 ? 'bg-[var(--warning)]' : 'bg-[var(--danger)]'}"
                            style="width: {pct}%"
                          ></div>
                        </div>
                      </div>
                    {:else}
                      <div class="text-[10px] text-[var(--success)] font-mono mt-0.5">{i18n.t.stage.companionReady}</div>
                    {/if}
                  </div>
                </div>
                {#if actor && actor.statuses.length > 0}
                  <div class="flex flex-wrap gap-x-2 gap-y-0.5 pt-1 border-t border-[var(--glass-border)]">
                    {#each actor.statuses.slice(0, 4) as st}
                      <span class="text-[11px] text-[var(--text-muted)]">
                        {st.name}{st.turns !== null ? ` · ${st.turns}` : ''}
                      </span>
                    {/each}
                  </div>
                {/if}
              </div>
            {/each}
            {#if session && activeNpcs.length > 0}
              <div class="pt-2 border-t border-[var(--glass-border)]">
                <span class="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] px-1 block mb-2">
                  {i18n.t.stage.npcEncountered} ({activeNpcs.length})
                </span>
                <div class="space-y-2">
                  {#each activeNpcs as npc}
                    <div class="p-2.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-1.5 shadow-sm">
                      <div
                        class="flex items-center gap-2 cursor-pointer group/npc"
                        role="button"
                        tabindex="0"
                        onclick={() => { selectedNpc = npc; }}
                        onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectedNpc = npc; } }}
                        use:tooltip={{ text: i18n.t.stage.openDetails, position: 'right' }}
                      >
                        <div class="w-7 h-7 rounded-full shrink-0 flex items-center justify-center bg-[var(--surface-glass)] border border-[var(--glass-border)] overflow-hidden p-0.5">
                          <img src={getNpcIcon(npc.archetype, npc.name)} alt="" class="w-full h-full object-cover rounded-full" />
                        </div>
                        <div class="min-w-0 flex-1">
                          <span class="text-xs font-bold text-[var(--text-primary)] group-hover/npc:text-[var(--accent)] transition-colors block truncate">{npc.name}</span>
                          <span class="text-[10px] text-[var(--text-muted)] block truncate">{npc.archetype || i18n.t.stage.npcUnknownArchetype}</span>
                        </div>
                      </div>
                      {#if npc.notes && npc.notes.length > 0}
                        <p class="text-[10px] text-[var(--text-muted)] italic truncate" title={npc.notes[npc.notes.length - 1]}>
                          ✎ {npc.notes[npc.notes.length - 1]}
                        </p>
                      {/if}
                      <form
                        class="flex items-center gap-1"
                        onsubmit={(e) => {
                          e.preventDefault();
                          const input = e.currentTarget.querySelector('input');
                          const value = input?.value?.trim() || '';
                          if (!value) return;
                          stageStore.addNpcNote(npc.id, value);
                          if (input) input.value = '';
                        }}
                      >
                        <input
                          type="text"
                          maxlength="150"
                          placeholder={i18n.t.stage.npcNotePh}
                          aria-label={i18n.t.stage.npcNoteFor.replace('{name}', npc.name)}
                          class="flex-1 min-w-0 px-2 py-1 rounded-md bg-[var(--bg-secondary)] border border-[var(--glass-border)] text-[10px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] outline-none"
                        />
                        <button
                          type="submit"
                          class="px-2 py-1 rounded-md bg-[var(--accent)] text-[var(--accent-foreground)] text-[10px] font-bold hover:brightness-110 transition-all cursor-pointer"
                        >
                          {i18n.t.stage.add}
                        </button>
                      </form>
                      <div class="flex items-center justify-between gap-1.5 pt-1 border-t border-[var(--glass-border)]">
                        <button
                          type="button"
                          class="px-2 py-1 rounded-md bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors flex items-center gap-1 cursor-pointer"
                          onclick={() => stageStore.promoteNpcToParty(npc.id)}
                          use:tooltip={{ text: i18n.t.stage.toParty, position: 'top' }}
                        >
                          <Users class="w-3 h-3 text-[var(--accent)]" />
                          <span>{i18n.t.stage.toParty}</span>
                        </button>
                        <button
                          type="button"
                          class="px-2 py-1 rounded-md bg-[var(--surface-glass)] hover:bg-[var(--danger)]/20 border border-[var(--glass-border)] text-[10px] font-bold text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors cursor-pointer"
                          aria-label={i18n.t.stage.removeFromStage.replace('{name}', npc.name)}
                          onclick={() => stageStore.toggleNpcActive(npc.id)}
                          use:tooltip={{ text: i18n.t.stage.removeFromStage, position: 'top' }}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  {/each}
                </div>
              </div>
            {/if}
          {/if}
        </div>
        {#if inviteCandidates.length > 0}
          <div class="p-3 border-t border-[var(--glass-border)] bg-[var(--surface-glass)] shrink-0 flex flex-col gap-1.5">
            <span class="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <UserPlus class="w-3 h-3 text-[var(--accent)]" /> {i18n.t.stage.invite}
            </span>
            <div class="flex gap-1.5">
              <div class="flex-1 min-w-0">
                <SowSelect bind:value={inviteId} options={[{ value: '', label: '—' }, ...inviteCandidates.map((c) => ({ value: c.id, label: c.name }))]} />
              </div>
              <button
                type="button"
                disabled={!inviteId}
                aria-label={i18n.t.stage.invite}
                title={i18n.t.stage.invite}
                onclick={handleInvite}
                class="px-3 rounded-[var(--ui-radius-sm,8px)] bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] text-xs font-bold disabled:opacity-40 cursor-pointer shadow-sm"
              >
                +
              </button>
            </div>
          </div>
        {/if}
      {:else}
        <div class="w-full flex flex-col items-center py-3 gap-3 shrink-0">
          <button
            type="button"
            class="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
            onclick={() => togglePanel('left')}
            use:tooltip={{ text: i18n.t.stage.party, position: 'right' }}
          >
            <ChevronRight class="w-4 h-4 text-[var(--accent)]" />
          </button>
          <div class="flex flex-col gap-2 mt-2">
            {#each scene ? stageStore.partyOf(scene) : [] as member}
              {@const charName = stageStore.findCharacter(member.characterId)?.name || session?.actors?.[member.characterId]?.displayName || member.characterId}
              {@const avatar = partyAvatarUrl(member.characterId)}
              <button
                type="button"
                class="w-7 h-7 rounded-full overflow-hidden bg-[var(--bg-secondary)] border border-[var(--glass-border)] cursor-pointer hover:scale-110 hover:border-[var(--accent)] transition-all shadow-sm"
                aria-label={`${i18n.t.stage.party}: ${charName}`}
                onclick={() => { selectedPartyMember = member; }}
                use:tooltip={{ text: `${charName} · ${i18n.t.stage.openDetails}`, position: 'right' }}
              >
                {#if avatar}
                  <img src={avatar} alt="" class="w-full h-full object-cover" />
                {:else}
                  <span class="w-full h-full flex items-center justify-center font-bold text-[var(--text-secondary)] text-[10px]">{(charName || '?')[0]}</span>
                {/if}
              </button>
            {/each}
          </div>
        </div>
      {/if}
    </aside>
    <main class="flex-1 flex flex-col min-w-0 min-h-0 relative">

      <div class="relative flex-1 flex flex-col min-h-0">
      <div bind:this={logContainer} onscroll={handleLogScroll} class="flex-1 overflow-y-auto min-h-0 px-4 py-6 md:px-6 md:py-8 sow-scroll">
        <div class="max-w-[820px] mx-auto w-full flex flex-col gap-4 md:gap-5 pb-8">
          {#if session}
            {#each session.chatLog as msg, idx}
              {#if msg.dice_roll && !(msg.text || '').trim()}
                <div class="w-full flex flex-col items-center">
                  <StageDiceCard result={msg.dice_roll} />
                </div>
              {:else}
                {@const isUser = msg.is_user}
                {@const isGM = msg.author === 'Game Master'}
                {@const isSystem = msg.author === 'SYSTEM'}
                {@const avatar = isUser ? userAvatarUrl : messageAuthorAvatar(msg.author)}
                {@const mkey = messageKey(msg, idx)}
                {@const isCopied = copiedMessageId === mkey}
                <div
                  class="w-full flex flex-col select-text relative group {isUser ? 'items-end' : isGM ? 'items-center' : 'items-start'}"
                  role="presentation"
                   oncontextmenu={(e) => {
                    const t = e.target as HTMLElement | null;
                    if (t?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
                    e.preventDefault(); openMessageMenu(msg.id || `${idx}`, e);
                  }}
                >

                  <div
                    class="w-full transition-all duration-200 border border-[var(--glass-border)] shadow-sm backdrop-blur-md relative {isGM
                      ? 'p-4 md:p-5 rounded-[var(--ui-radius)] bg-[var(--surface-glass-card)] text-[var(--text-primary)]'
                      : isSystem
                        ? 'p-3.5 rounded-[var(--ui-radius-sm,8px)] border-[var(--warning)]/30 bg-[var(--warning)]/10 text-[var(--warning)]'
                        : isUser
                          ? 'p-3.5 md:p-4 rounded-[var(--ui-radius)] rounded-br-sm text-[var(--text-primary)]'
                          : 'p-3.5 md:p-4 rounded-[var(--ui-radius)] rounded-bl-sm text-[var(--text-primary)]'}"
                    style={!isGM && !isSystem ? `
                      background-color: var(${isUser ? '--bubble-user-bg' : '--bubble-char-bg'}, var(--surface-glass-card));
                      color: var(--bubble-text, var(--text-primary));
                      font-size: var(--bubble-font-size, 14px);
                    ` : undefined}
                  >
                    <div class="flex items-center gap-2 pb-1.5 border-b border-[var(--glass-border)] mb-2.5 select-none">
                      <div class="w-[26px] h-[26px] rounded-full overflow-hidden bg-[var(--bg-secondary)] border border-[var(--glass-border)] shrink-0 flex items-center justify-center shadow-sm">
                        {#if avatar}
                          <img src={avatar} alt={msg.author} class="w-full h-full object-cover" />
                        {:else}
                          <span class="text-[11px] font-bold text-[var(--text-secondary)]">{(msg.author || '?')[0]}</span>
                        {/if}
                      </div>
                      <span class="text-[12.5px] font-bold text-[var(--text-primary)] tracking-tight">
                        {isUser ? userName : isGM ? i18n.t.stage.gameMaster : msg.author}
                      </span>
                      <div class="flex items-center gap-1.5">
                        <span class="text-[11px] text-[var(--text-muted)] font-mono">
                          {msg.timestamp || ''}
                        </span>
                        {#if msg.edited}
                          <span class="text-[11px] text-[var(--text-muted)] italic font-mono">
                            ({i18n.t.stage.msgEdited})
                          </span>
                        {/if}
                      </div>

                      {#if isUser}
                        <span class="text-[11px] text-[var(--text-muted)]">
                          {modeLabel(msg.turn_mode || session.turnMode)}
                        </span>
                        {#if msg.whisper_to}
                          <span class="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                            <Lock class="w-3 h-3" />
                            {i18n.t.stage.whisperActiveFor.replace('{name}', msg.whisper_to)}
                          </span>
                        {/if}
                      {/if}
                      <div class="flex-1"></div>
                      <button
                        type="button"
                        class="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100"
                        onclick={() => copyMessage(msg.text, msg.id || `${idx}`)}
                        use:tooltip={{ text: isCopied ? i18n.t.stage.msgCopied : i18n.t.stage.msgCopy, position: 'top' }}
                      >
                        {#if isCopied}
                          <Check class="w-3.5 h-3.5 text-[var(--success)]" />
                        {:else}
                          <Copy class="w-3.5 h-3.5" />
                        {/if}
                      </button>
                      <div
                        class="relative flex items-center"
                        role="group"
                        aria-label={i18n.t.stage.msgMenu}
                      >
                        <button
                          type="button"
                          aria-label={i18n.t.stage.msgMenu}
                          class="w-6 h-6 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 {activeMenuMessageId === mkey ? 'text-[var(--text-primary)] bg-[var(--surface-glass-hover)] opacity-100' : ''}"
                          onclick={(e) => openMessageMenu(msg.id || `${idx}`, e)}
                        >
                          <MoreHorizontal class="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {#if editingMessageId === mkey}
                      <div class="flex flex-col gap-2 mt-1">
                        <textarea
                          use:auto_grow={{ min: 60, max: 260 }}
                          bind:value={editingMessageText}
                          rows="2"
                          style="font-size: var(--bubble-font-size, 14px); resize: none;"
                          class="w-full p-2.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--accent)] outline-none leading-relaxed font-sans"
                        ></textarea>
                        <div class="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onclick={cancelEdit}
                            class="px-3 py-1 rounded-[var(--ui-radius-sm,6px)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {i18n.t.stage.msgEditCancel}
                          </button>
                          <button
                            type="button"
                            onclick={() => saveEdit(msg.id || `${idx}`)}
                            class="px-3 py-1 rounded-[var(--ui-radius-sm,6px)] text-xs font-bold cursor-pointer flex items-center gap-1 shadow-sm bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] transition-all"
                          >
                            <Check class="w-3 h-3" />
                            <span>{i18n.t.stage.msgEditSave}</span>
                          </button>
                        </div>
                      </div>
                    {:else}
                      <div
                        class="sow-stage-prose max-w-none text-[var(--text-primary)] leading-relaxed break-words select-text font-sans text-[13.5px] md:text-[14px] space-y-2"
                        style="line-height: 1.7;"
                        use:copyCode
                      >
                        {@html formatMessageText(msg.text)}
                      </div>
                    {/if}
                    {#if msg.dice_roll}
                      <div class="w-full flex flex-col items-center mt-3 pt-3 border-t border-[var(--glass-border)]">
                        <StageDiceCard result={msg.dice_roll} />
                      </div>
                    {/if}
                  </div>
                </div>
              {/if}
            {/each}

            {#if stageStore.gmThinking}
              {@const actorName = stageStore.currentActorThinking}
              {@const actorStreamName = stageStore.streamingActorName}
              {@const actorStreamText = stageStore.streamingActorText}
              {@const actorAvatar = actorName ? messageAuthorAvatar(actorName) : ''}
              {#if actorStreamName}
                <div class="w-full flex flex-col items-start my-2 select-text relative animate-fade-in">
                  <div class="w-full max-w-[760px] p-3.5 md:p-4 border border-[var(--glass-border)] shadow-sm rounded-[var(--ui-radius)] rounded-bl-sm bg-[var(--surface-glass-card)] text-[var(--text-primary)] backdrop-blur-md">
                    <div class="flex items-center gap-2.5 pb-1.5 border-b border-[var(--glass-border)] mb-2.5">
                      <div class="w-6 h-6 rounded-full bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-center justify-center shrink-0 overflow-hidden">
                        {#if messageAuthorAvatar(actorStreamName)}
                          <img src={messageAuthorAvatar(actorStreamName)} alt="" class="w-full h-full object-cover" />
                        {:else}
                          <span class="text-[10px] font-bold text-[var(--accent)]">{actorStreamName[0]}</span>
                        {/if}
                      </div>
                      <span class="text-[13px] font-bold text-[var(--text-primary)]">{actorStreamName}</span>
                      <span class="text-[11px] text-[var(--accent)] animate-pulse" aria-hidden="true">···</span>
                    </div>
                    <div class="sow-stage-prose max-w-none text-[var(--text-primary)] leading-relaxed break-words select-text font-sans text-[13.5px] md:text-[14px]" style="line-height: 1.7;">
                      {@html formatMessageText(actorStreamText)}<span class="inline-block w-1.5 h-4 bg-[var(--accent)] ml-1 animate-pulse align-middle"></span>
                    </div>
                  </div>
                </div>
              {:else if actorName && !stageStore.streamingText}
                <div class="flex items-center gap-2 py-1.5 px-1 select-text animate-fade-in" aria-live="polite">
                  <div class="w-5 h-5 rounded-full bg-[var(--surface-glass-card)] border border-[var(--glass-border)] flex items-center justify-center shrink-0 overflow-hidden">
                    {#if actorAvatar}
                      <img src={actorAvatar} alt="" class="w-full h-full object-cover" />
                    {:else}
                      <span class="text-[10px] font-bold text-[var(--accent)]">{actorName[0]}</span>
                    {/if}
                  </div>
                  <span class="text-[11px] font-semibold text-[var(--text-secondary)]">{actorName}</span>
                  <span class="text-[11px] text-[var(--accent)] animate-pulse" aria-hidden="true">···</span>
                  <span class="text-[11px] text-[var(--text-muted)]">
                    {fillDiagTemplate(i18n.t.stage.actorThinking, { name: actorName })}
                  </span>
                </div>
              {:else}
                <div class="w-full flex flex-col items-center my-2 select-text relative animate-fade-in">
                  <div class="w-full p-4 md:p-5 border border-[var(--glass-border)] shadow-sm rounded-[var(--ui-radius)] bg-[var(--surface-glass-card)] text-[var(--text-primary)] backdrop-blur-md">
                    <div class="flex items-center gap-2.5 pb-1.5 border-b border-[var(--glass-border)] mb-3">
                      <div class="w-6 h-6 rounded-full bg-[var(--accent-soft)] border border-[var(--glass-border)] flex items-center justify-center shrink-0">
                        <Dices class="w-3.5 h-3.5 text-[var(--accent)] animate-spin" />
                      </div>
                      <span class="text-[13px] font-bold text-[var(--text-primary)]">{i18n.t.stage.gameMaster}</span>
                      <span class="text-[11px] text-[var(--accent)] animate-pulse" aria-hidden="true">···</span>
                      <span class="text-[11px] text-[var(--text-muted)]">{i18n.t.stage.thinking}</span>
                    </div>
                    <div class="leading-relaxed select-text break-words text-[14px]">
                      {#if stageStore.streamingText}
                        <div class="sow-stage-prose">
                          {@html formatMessageText(stageStore.streamingText)}<span class="inline-block w-1.5 h-4 bg-[var(--accent)] ml-1 animate-pulse align-middle"></span>
                        </div>
                      {:else}
                        <span class="text-[var(--text-muted)] italic">{i18n.t.stage.gmThinkingProse}</span>
                      {/if}
                    </div>
                  </div>
                </div>
              {/if}
            {/if}
          {/if}
        </div>
      </div>
      {#if showScrollBottomButton}
        <button
          type="button"
          onclick={() => forceScrollBottom(true)}
          aria-label={i18n.t.chatwidgets.list.scrollTip}
          title={i18n.t.chatwidgets.list.scrollTip}
          class="absolute bottom-4 right-8 z-20 w-9 h-9 rounded-full bg-[var(--surface-glass-card)]/90 border border-[var(--glass-border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)] shadow-lg backdrop-blur-md flex items-center justify-center transition-all animate-fade-in"
        >
          <ArrowDown class="w-4 h-4" />
        </button>
      {/if}
      </div>
      <div class="border-t border-[var(--glass-border)] bg-[var(--surface-glass)] backdrop-blur-md px-4 pt-3 pb-3 shrink-0 shadow-lg">
        <div class="max-w-[820px] mx-auto flex flex-col">
          {#if !session?.pendingCheck && !stageStore.gameOutcome}
            <ChoicesBar bind:this={choicesBarRef} />
          {/if}
          {#if session?.pendingCheck}
            <div
              role="status"
              aria-live="polite"
              class="mb-2.5 rounded-[var(--ui-radius)] border border-[var(--warning)]/40 bg-[var(--surface-glass-card)] backdrop-blur-md p-3 shadow-sm animate-fade-in"
            >
              <div class="flex items-center justify-between gap-3 flex-wrap">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="w-8 h-8 rounded-[var(--ui-radius-sm,8px)] bg-[var(--accent-soft)] border border-[var(--glass-border)] flex items-center justify-center shrink-0 text-[var(--accent)]">
                    <Dices class="w-4 h-4" />
                  </div>
                  <div class="min-w-0">
                    <span class="text-xs font-bold text-[var(--text-primary)] block">
                      {session.pendingCheck.stat}{checkShowsDc ? ` vs DC ${session.pendingCheck.dc}` : ''}
                    </span>
                    {#if session.pendingCheck.reason}
                      <span class="text-[11px] text-[var(--text-muted)] truncate block">{session.pendingCheck.reason}</span>
                    {/if}
                    {#if session.pendingCheck.action}
                      <span class="text-[10px] text-[var(--text-muted)] italic truncate block">{session.pendingCheck.action}</span>
                    {/if}
                  </div>
                </div>
                <div class="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onclick={() => stageStore.skipPendingCheck()}
                    class="px-3.5 py-1.5 rounded-[var(--ui-radius-sm,8px)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] transition-colors cursor-pointer"
                  >
                    {i18n.t.stage.skip}
                  </button>

                  {#if diceEnabled}
                    <button
                      type="button"
                      onclick={() => stageStore.resolvePendingCheck()}
                      disabled={stageStore.gmThinking || !!stageStore.gameOutcome}
                      class="px-4 py-1.5 rounded-[var(--ui-radius-sm,8px)] text-xs font-bold bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] transition-colors cursor-pointer disabled:opacity-40 flex items-center gap-1.5"
                    >
                      <Dices class="w-4 h-4" />
                      <span>{rollButtonLabel}</span>
                    </button>
                  {/if}
                </div>
              </div>
            </div>
          {/if}
          <div class="rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] p-2.5 flex flex-col gap-2 shadow-sm">
            <div class="flex items-center justify-between gap-2 flex-wrap pb-1.5 border-b border-[var(--glass-border)]">

              <div class="flex items-center gap-1">
                {#each TURN_MODES as tm}
                  {@const isSel = session?.turnMode === tm.mode}
                  {@const TmIcon = tm.icon}
                  <button
                    type="button"
                    onclick={() => stageStore.setTurnMode(tm.mode)}
                    aria-pressed={isSel}
                    class="px-2.5 py-1 rounded-[var(--ui-radius-sm,6px)] text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer {isSel
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)] font-bold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)]'}"
                  >
                    <TmIcon class="w-3.5 h-3.5" />
                    <span>{modeLabel(tm.mode)}</span>
                  </button>
                {/each}
              </div>
              <div class="flex items-center gap-2 text-[11px] font-medium text-[var(--text-muted)] flex-wrap">
                <span class="text-[var(--text-secondary)] font-semibold">
                  {i18n.t.stage.speakingTo.replace('{name}', '')}
                </span>
                <div class="w-32 sm:w-40">
                  <SowSelect
                    value={actorValue}
                    options={actorOptions}
                    onchange={(v) => {
                      stageStore.setTargetActor(String(v));
                    }}
                  />
                </div>
                <button
                  type="button"
                  onclick={() => setWhisper(!whisperOn)}
                  aria-pressed={whisperOn}
                  aria-label={whisperOn ? i18n.t.stage.whisperActiveFor.replace('{name}', session?.whisperTo || '') : i18n.t.stage.guideWhisper}
                  use:tooltip={{ text: whisperOn ? i18n.t.stage.whisperActiveFor.replace('{name}', session?.whisperTo || '') : i18n.t.stage.guideWhisper, position: 'top' }}
                  class="p-1.5 rounded-[var(--ui-radius-sm,8px)] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer {whisperOn
                    ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)]'}"
                >
                  {#if whisperOn}
                    <Lock class="w-3.5 h-3.5" />
                    <span class="hidden md:inline text-[11px] font-bold">{i18n.t.stage.private}: {session?.whisperTo || ''}</span>
                  {:else}
                    <EyeOff class="w-3.5 h-3.5" />
                  {/if}
                </button>
                {#if whisperOn && session?.whisperTo}
                  <span class="text-[11px] font-semibold text-[var(--accent)]">
                    → {session.whisperTo}
                  </span>
                {/if}
              </div>
            </div>
            <div class="flex items-end gap-2.5">
              <textarea
                bind:this={inputEl}
                rows="2"
                bind:value={inputAction}
                use:auto_grow={{ min: 44, max: '28vh' }}
                placeholder={dynamicPlaceholder}
                class="flex-1 min-w-0 px-3.5 py-2.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--bg-secondary)] border border-[var(--glass-border)] focus:border-[var(--accent)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0 resize-none leading-relaxed font-sans"
                onkeydown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
                    e.preventDefault();
                    handleSendAction();
                  }
                }}
              ></textarea>
              <div class="flex flex-col gap-1.5 shrink-0">
                <div class="flex items-center gap-1.5">

                  <button
                    type="button"
                    disabled={stageStore.gmThinking || !!session?.pendingCheck || !!stageStore.gameOutcome}
                    onclick={() => void stageStore.continuePlot()}
                    class="px-2.5 py-1.5 rounded-[var(--ui-radius-sm,8px)] text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] disabled:opacity-40 disabled:cursor-not-allowed"
                    use:tooltip={{ text: session?.pendingCheck ? i18n.t.stage.autoPausedCheck : i18n.t.stage.continuePlot, position: 'top' }}
                  >
                    <FastForward class="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span class="hidden sm:inline">{i18n.t.stage.continuePlot}</span>
                  </button>

                  <button
                    type="button"
                    onclick={() => {
                      const snap = stageStore.takeSnapshot(i18n.t.stage.snapManual);
                      if (snap) sow_toast(i18n.t.stage.snapCreated, 'Soul Stage', 'success', 2500);
                      else sow_toast(i18n.t.stage.snapFailed, 'Soul Stage', 'warning', 4000);
                    }}
                    class="px-2.5 py-1.5 rounded-[var(--ui-radius-sm,8px)] text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)]"
                    use:tooltip={{ text: i18n.t.stage.snapManualTip, position: 'top' }}
                  >
                    <BookmarkPlus class="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span class="hidden lg:inline">{i18n.t.stage.snapManual}</span>
                  </button>
                  {#if stageStore.autoPlaying}
                    <button
                      type="button"
                      onclick={() => stageStore.stopGmTurn()}
                      class="px-2.5 py-1.5 rounded-[var(--ui-radius-sm,8px)] text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer bg-[var(--danger)]/20 border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger)]/30"
                    >
                      <Square class="w-3 h-3 fill-current" />
                      <span>{i18n.t.stage.stop} ({stageStore.autoTurnsLeft})</span>
                    </button>
                  {:else}
                    <button
                      type="button"
                      disabled={stageStore.gmThinking || !!session?.pendingCheck || !!stageStore.gameOutcome}
                      onclick={() => void stageStore.startAutoPlay(5)}
                      class="px-2.5 py-1.5 rounded-[var(--ui-radius-sm,8px)] text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] disabled:opacity-40 disabled:cursor-not-allowed"
                      use:tooltip={{ text: i18n.t.stage.autoPausedCheck, position: 'top' }}
                    >
                      <Play class="w-3 h-3 text-[var(--success)]" />
                      <span class="hidden sm:inline">{i18n.t.stage.autoPlay}</span>
                    </button>
                  {/if}
                </div>
                {#if stageStore.gmThinking}
                  <button
                    type="button"
                    onclick={handleStop}
                    class="h-9 px-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--danger)] hover:brightness-110 text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm font-bold text-xs"
                    use:tooltip={{ text: i18n.t.stage.stopGen, position: 'top' }}
                  >
                    <Square class="w-3.5 h-3.5 fill-current" />
                    <span>{i18n.t.stage.stopGen}</span>
                  </button>
                {:else}
                  <button
                    type="button"
                    onclick={handleSendAction}
                    disabled={!inputAction.trim() || !!stageStore.gameOutcome || stageStore.gmThinking}
                    class="h-9 px-4 rounded-[var(--ui-radius-sm,8px)] bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-35 shadow-sm active:scale-98"
                    use:tooltip={{ text: i18n.t.stage.sendTurnHint, position: 'top' }}
                  >
                    <Send class="w-3.5 h-3.5" />
                    <span>{i18n.t.stage.sendTurn}</span>
                  </button>
                {/if}
              </div>
            </div>
            <div class="flex justify-between items-center text-[10px] text-[var(--text-muted)] px-1 pt-0.5">
              <span>{i18n.t.stage.sendTurnHint}</span>
              <span class="font-mono">{i18n.t.stage.engineLabel}</span>
            </div>
          </div>
        </div>
      </div>
    </main>
    <aside
      class="border-l border-[var(--glass-border)] bg-[var(--surface-glass)] backdrop-blur-xl flex flex-col shrink-0 min-h-0 transition-all duration-300 ease-in-out relative z-10 overflow-hidden {rightOpen ? 'w-80 md:w-88' : 'w-12'}"
    >
      {#if rightOpen}
        <div class="flex items-center justify-between px-4 pt-3 pb-2 shrink-0 border-b border-[var(--glass-border)]">
          <span class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
            {i18n.t.stage.edEngineT}
          </span>
          <button
            type="button"
            class="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
            onclick={() => togglePanel('right')}
            aria-label={i18n.t.stage.hide}
            use:tooltip={{ text: i18n.t.stage.hide, position: 'left' }}
          >
            <ChevronRight class="w-4 h-4" />
          </button>
        </div>
        <div class="flex-1 overflow-y-auto px-3 py-3 space-y-3 min-h-0 sow-scroll">
          {#if diceEnabled}
            <DiceRoller />
          {/if}
          {#if (enabledModules as any).clocks !== false}
            <DangerClocksHUD onopenclock={(c) => (selectedClock = c)} />
          {/if}
          <ThreatsHUD />
          {#if (enabledModules as any).quests !== false}
            <QuestsHUD onopenquest={(q) => (selectedQuest = q)} />
          {/if}
          {#if (enabledModules as any).factions !== false}
            <FactionsHUD compact onopen={() => (showFactionsModal = true)} />
          {/if}
          {#if (enabledModules as any).abilities !== false}
            <AbilitiesHUD compact onopen={() => (showAbilitiesModal = true)} />
          {/if}
          <TitlesHUD />

          <StageMapHUD compact onopen={() => (showMapModal = true)} />

          {#if (enabledModules as any).inventory !== false}
            <InventoryHUD onopeninventory={() => (showInventoryModal = true)} />
          {/if}
          {#if !trackersEnabled && (session?.customResources?.length || 0) > 0}
            <p class="text-[10px] text-[var(--text-muted)] italic text-center px-2">{i18n.t.stage.trackersModuleOff}</p>
          {/if}
        </div>
      {:else}
        <div class="w-full flex flex-col items-center py-3 gap-3 shrink-0">
          <button
            type="button"
            class="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
            onclick={() => togglePanel('right')}
            aria-label={i18n.t.stage.diceRoller}
            use:tooltip={{ text: i18n.t.stage.diceRoller, position: 'left' }}
          >
            <ChevronLeft class="w-4 h-4 text-[var(--accent)]" />
          </button>
          <div class="flex flex-col gap-2 mt-2">
            <button
              type="button"
              class="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
              onclick={() => togglePanel('right')}
              use:tooltip={{ text: i18n.t.stage.diceRoller, position: 'left' }}
            >
              <Dices class="w-4 h-4 text-[var(--accent)]" />
            </button>
            <button
              type="button"
              class="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
              onclick={() => (showDangerClocksModal = true)}
              aria-label={i18n.t.stage.dangerClocks}
              use:tooltip={{ text: i18n.t.stage.dangerClocks, position: 'left' }}
            >
              <Clock class="w-4 h-4 text-[var(--danger)]" />
            </button>
            <button
              type="button"
              class="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
              onclick={() => (showQuestsModal = true)}
              aria-label={i18n.t.stage.quests}
              use:tooltip={{ text: i18n.t.stage.quests, position: 'left' }}
            >
              <CheckSquare class="w-4 h-4 text-[var(--success)]" />
            </button>
            <button
              type="button"
              class="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
              onclick={() => (showFactionsModal = true)}
              aria-label={i18n.t.stage.factionsTitle}
              use:tooltip={{ text: i18n.t.stage.factionsTitle, position: 'left' }}
            >
              <Flag class="w-4 h-4 text-[var(--accent)]" />
            </button>
            <button
              type="button"
              class="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
              onclick={() => (showAbilitiesModal = true)}
              aria-label={i18n.t.stage.abilitiesTitle}
              use:tooltip={{ text: i18n.t.stage.abilitiesTitle, position: 'left' }}
            >
              <Zap class="w-4 h-4 text-[var(--accent)]" />
            </button>
            <button
              type="button"
              class="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
              onclick={() => (showMapModal = true)}
              aria-label={i18n.t.stage.mapTitle}
              use:tooltip={{ text: i18n.t.stage.mapTitle, position: 'left' }}
            >
              <Globe class="w-4 h-4 text-[var(--accent)]" />
            </button>
            <button
              type="button"
              class="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
              onclick={() => (showInventoryModal = true)}
              aria-label={i18n.t.stage.openEquipment}
              use:tooltip={{ text: i18n.t.stage.openEquipment, position: 'left' }}
            >
              <Package class="w-4 h-4 text-[var(--accent)]" />
            </button>
          </div>
        </div>
      {/if}
    </aside>
  </div>
</div>
{#if showInventoryModal}
  <StageInventoryModal onclose={() => (showInventoryModal = false)} />
{/if}
{#if showFactionsModal}
  <StageFactionsModal onclose={() => (showFactionsModal = false)} />
{/if}
{#if showAbilitiesModal}
  <StageAbilitiesModal onclose={() => (showAbilitiesModal = false)} />
{/if}
{#if showMapModal}
  <StageMapModal onclose={() => (showMapModal = false)} />
{/if}
{#if showQuestsModal}
  <StageQuestsModal onclose={() => (showQuestsModal = false)} />
{/if}
{#if showDangerClocksModal}
  <StageDangerClocksModal onclose={() => (showDangerClocksModal = false)} />
{/if}
{#if selectedClock}
  <StageClockModal clock={selectedClock} onclose={() => (selectedClock = null)} />
{/if}
{#if selectedQuest}
  <StageQuestModal quest={selectedQuest} onclose={() => (selectedQuest = null)} />
{/if}
{#if selectedPartyMember}
  <StagePartyMemberModal
    member={selectedPartyMember}
    onclose={() => (selectedPartyMember = null)}
    onopenmemory={handleOpenMemory}
  />
{/if}
{#if selectedNpc}
  <StageNpcModal npc={selectedNpc} onclose={() => (selectedNpc = null)} />
{/if}
{#if showWorldInfo}
  <StageWorldInfo initialTab={worldInfoTab} onclose={() => (showWorldInfo = false)} />
{/if}
{#if showGuideModal}
  <StageGuideModal onclose={() => (showGuideModal = false)} />
{/if}
{#if activeMenuMessageId}
  {@const targetMsg = session?.chatLog.find((m, i) => messageKey(m, i) === activeMenuMessageId)}

  {@const targetKey = targetMsg ? messageKey(targetMsg, session!.chatLog.indexOf(targetMsg)) : ''}
  <div
    class="fixed inset-0 z-[60]"
    role="presentation"
    onclick={() => { activeMenuMessageId = null; }}
  ></div>
  <div
    class="fixed z-[70]"
    style="top: {menuPos.top}px; left: {menuPos.left}px; visibility: {menuPos.ready ? 'visible' : 'hidden'};"
    role="menu"
    aria-label={i18n.t.stage.msgMenu}
    tabindex="-1"
    bind:this={menuEl}
    onkeydown={handleMenuKeys}
    transition:fade={{ duration: 120 }}
    onmouseenter={cancelMenuClose}
    onmouseleave={scheduleMenuClose}
  >
    <div
      transition:scale={{ duration: 140, start: 0.94 }}
      style="transform-origin: {menuPos.openUp ? 'bottom' : 'top'} right;"
      class="w-56 rounded-2xl bg-[var(--surface-glass-card)] backdrop-blur-xl border border-[var(--glass-border)] p-1.5 shadow-2xl flex flex-col gap-0.5 text-xs text-[var(--text-primary)] font-sans"
    >
      {#if targetMsg}
        <button
          type="button"
          onclick={() => { if (targetMsg) copyMessage(targetMsg.text, targetKey); activeMenuMessageId = null; }}
          class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--surface-glass-hover)] flex items-center gap-2 cursor-pointer transition-colors"
        >
          <Copy class="w-3.5 h-3.5 text-[var(--text-muted)]" />
          <span>{i18n.t.stage.msgCopy}</span>
        </button>
        <button
          type="button"
          onclick={() => { if (targetMsg) startEdit(targetKey, targetMsg.text); }}
          class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--surface-glass-hover)] flex items-center gap-2 cursor-pointer transition-colors"
        >
          <Edit3 class="w-3.5 h-3.5 text-[var(--text-muted)]" />
          <span>{i18n.t.stage.msgEdit}</span>
        </button>
        <button
          type="button"
          onclick={() => { if (targetMsg) handleRerollMessage(targetKey); }}
          class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--surface-glass-hover)] text-[var(--accent)] flex items-center gap-2 cursor-pointer transition-colors"
        >
          <RotateCcw class="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>{i18n.t.stage.msgReroll}</span>
        </button>
        {#if targetMsg.is_user}
          <button
            type="button"
            onclick={() => { if (targetMsg) handleContinueFromMessage(targetKey); }}
            class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--surface-glass-hover)] flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Play class="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>{i18n.t.stage.msgContinue}</span>
          </button>
        {/if}
        <div class="h-[1px] bg-[var(--glass-border)] my-0.5"></div>
        <button
          type="button"
          onclick={() => { if (targetMsg) handleDeleteMessage(targetKey); }}
          class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[var(--danger)]/15 text-[var(--danger)] flex items-center gap-2 cursor-pointer transition-colors"
        >
          <Trash2 class="w-3.5 h-3.5 text-[var(--danger)]" />
          <span>{i18n.t.stage.msgDelete}</span>
        </button>
      {/if}
    </div>
  </div>
{/if}
