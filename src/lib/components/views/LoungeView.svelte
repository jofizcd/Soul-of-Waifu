<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import { loungeStore } from '../../lounge-store.svelte';
  import { loungeSession } from '../../lounge-session';
  import { makeTurnId, type SoulLoungeRoom } from '../../lounge-contracts';
  import LoungeMessageBubble from '../lounge/LoungeMessageBubble.svelte';
  import LoungeRoomCard from '../lounge/LoungeRoomCard.svelte';
  import CreateLoungeRoomModal from '../lounge/CreateLoungeRoomModal.svelte';
  import EditLoungeRoomModal from '../lounge/EditLoungeRoomModal.svelte';
  import LoungeBudgetBar from '../lounge/LoungeBudgetBar.svelte';
  import LoungeContextModal from '../lounge/LoungeContextModal.svelte';
  import AmbientPopover from '../chat/AmbientPopover.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { ambientStore } from '../../stores/ambient.svelte';
  import { memoryStore } from '../../stores/memory.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { resolveParticipantProvider } from '../../lounge-provider';
  import { speakLoungeTurn, cancelAllLoungeVoice } from '../../lounge-voice';
  import { deleteLoungeRoom, getLoungeRoom, saveLoungeRoom, editLoungeMessage, deleteLoungeMessage } from '../../ipc';
  import { beginComposerSubmit, draftToRestore } from '../../lounge-composer';

  import { tooltip } from '../../utils/tooltip';
  import { i18n } from '../../i18n/translations.svelte';
  import {
      Send, Square, Plus, Trash2, RotateCcw, Volume2, VolumeX, ArrowLeft, ArrowDown,
      Image as ImageIcon, Brain, MoreHorizontal, MessageSquareDashed,
      Pencil, Search, Users, Play, Pause, Lock, VolumeX as MuteIcon,
  } from 'lucide-svelte';
  let showCreate = $state(false);
  let editingRoom = $state<SoulLoungeRoom | null>(null);
  let menuQuery = $state('');
  let input = $state('');
  let composerSubmitSeq = 0;
  let inputEl: HTMLTextAreaElement | null = $state(null);
  let mentionOpen = $state(false);
  let mentionFilter = $state('');
  let scrollEl: HTMLDivElement | null = $state(null);
  let stickBottom = $state(true);
  let showScrollBtn = $state(false);
  let visibleCount = $state(200);
  let voiceOn = $state(false);
  let details = $state<Record<string, SoulLoungeRoom>>({});
  let ambientOpen = $state(false);
  let ambientAnchor = $state({ top: 0, right: 0 });
  let ambientBtn: HTMLButtonElement | null = $state(null);
  let memOpen = $state(false);
  let moreOpen = $state(false);
  let contextOpen = $state(false);
  let avatarMenu = $state<{ alias: string; characterId: string; muted: boolean; x: number; y: number } | null>(null);

  const room = $derived(loungeStore.room);
  const messages = $derived(loungeStore.messages.slice(-visibleCount));
  const hiddenCount = $derived(Math.max(0, loungeStore.messages.length - visibleCount));
  const filteredRooms = $derived.by(() => {
    const q = menuQuery.trim().toLowerCase();
    if (!q) return loungeStore.rooms;
    return loungeStore.rooms.filter((r) => {
      if (r.title.toLowerCase().includes(q) || (r.topic || '').toLowerCase().includes(q)) return true;
      const d = details[r.id];
      return !!d?.participants.some((p) => p.alias.toLowerCase().includes(q));
    });
  });
  const globalProvider = $derived((settingsStore as any).apiProviders?.activeProvider || 'Local LLM');
  const roomBgUrl = $derived(room?.wallpaper ? resolveAvatarUrl(room.wallpaper) : '');

  const whereGoes = $derived.by(() => {
    if (!room) return '';


    return room.participants.map((p) => {
      const r = resolveParticipantProvider(p.providerOverride || null, participantProvider(p.characterId, p.snapshot?.name) || null, p.providerAtInvite || null, globalProvider, room.settings.localOnly);
      return `${p.alias} → ${r.blocked ? `Local LLM (blocked ${r.blocked})` : r.provider}`;
    }).join(' · ');
  });

  const ambientLabel = $derived(
    ambientStore.isPlaying
      ? `${ambientStore.currentTrack || i18n.t.chatview.ambientDefault} ${Math.round(ambientStore.volume * 100)}%`
      : i18n.t.chatview.ambientMuted
  );

  function participantProvider(characterId: string, snapshotName?: string): string | undefined {
    try {
      const list: any[] = ((charactersStore as any).characters || []) as any[];
      const found = list.find((c: any) => String(c.id || c.name) === String(characterId))
        || (snapshotName ? list.find((c: any) => String(c.id || c.name) === String(snapshotName)) : undefined);
      return typeof found?.provider === 'string' && found.provider.trim() ? found.provider : undefined;
    } catch { return undefined; }
  }

  function participantCharacter(characterId: string): any | null {
    try {
      const list: any[] = ((charactersStore as any).characters || []) as any[];
      return list.find((c: any) => String(c.id || c.name) === String(characterId)) || null;
    } catch { return null; }
  }

  function accentFor(alias: string): string {
    let h = 0;
    for (const c of alias) h = (h * 31 + c.charCodeAt(0)) | 0;
    const hue = Math.abs(h) % 360;
    return `hsl(${hue} 70% 60%)`;
  }

  function handleVisibility() {
    if (document.hidden) {
      loungeStore.suspendTurn();
      loungeStore.setDocumentVisible(false);
    } else {
      loungeSession.resume();
      loungeStore.setDocumentVisible(true);
    }
  }

  onMount(() => {
    void refreshAll();
    document.addEventListener('visibilitychange', handleVisibility);
  });

  onDestroy(() => {
    document.removeEventListener('visibilitychange', handleVisibility);


    loungeStore.stopTurn();
    loungeStore.closeRoom();
    loungeStore.resetTurnUI();
    closeOverlays();
  });



  $effect(() => {
    if (loungeStore.phase === 'generating') closeOverlays();
  });

  async function refreshAll() {
    await loungeStore.refreshRooms();
    await ensureDetails();
  }

  function boundDetails(next: Record<string, SoulLoungeRoom>): Record<string, SoulLoungeRoom> {

    const keys = Object.keys(next);
    if (keys.length <= 30) return next;
    const keep = new Set(keys.slice(-30));
    const out: Record<string, SoulLoungeRoom> = {};
    for (const k of keep) out[k] = next[k];
    return out;
  }

  async function ensureDetails() {
    for (const r of loungeStore.rooms) {
      if (details[r.id]) continue;
      try {
        const full = await getLoungeRoom(r.id);
        if (full) details = boundDetails({ ...details, [r.id]: full as SoulLoungeRoom });
      } catch {}
    }
  }

  function autoResize() {
    if (!inputEl) return;
    inputEl.style.height = 'auto';
    inputEl.style.height = `${Math.min(inputEl.scrollHeight, 160)}px`;
  }

  async function scrollBottom(smooth = false, force = false) {
    if (!scrollEl) return;
    if (!stickBottom && !force) return;
    stickBottom = true;
    showScrollBtn = false;
    await tick();
    try {
      scrollEl.scrollTo({ top: scrollEl.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    } catch {}
  }

  $effect(() => {
    void loungeStore.messages.length;
    void loungeStore.streamingAlias;
    void loungeStore.streamingMessageId;
    const lastMsg = loungeStore.messages[loungeStore.messages.length - 1];
    void lastMsg?.content?.length;
    if (stickBottom) void scrollBottom();
  });

  async function loadOlderMessages() {
    const el = scrollEl;
    const prevHeight = el?.scrollHeight ?? 0;
    const prevTop = el?.scrollTop ?? 0;
    await loungeStore.loadOlderMessages();
    await tick();
    if (el && prevHeight > 0) {
      el.scrollTop = el.scrollHeight - prevHeight + prevTop;
    }
  }

  function onScroll() {
    if (!scrollEl) return;
    const dist = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight;
    if (dist > 180) {
      stickBottom = false;
      showScrollBtn = true;
    } else if (dist <= 80) {
      stickBottom = true;
      showScrollBtn = false;
    }
    if (scrollEl.scrollTop < 140 && hiddenCount > 0) {
      visibleCount = Math.min(visibleCount + 200, loungeStore.messages.length);
    } else if (scrollEl.scrollTop < 80 && loungeStore.messagesHasMore) {
      void loadOlderMessages();
    }
  }

  async function openRoom(id: string) {
    loungeStore.stopTurn();
    voiceOn = false;
    visibleCount = 200;
    stickBottom = true;
    showScrollBtn = false;
    await loungeStore.openRoom(id);
    await scrollBottom(true, true);
  }

  function goMenu() {
    loungeStore.stopTurn();
    voiceOn = false;
    loungeStore.closeRoom();
    void refreshAll();
  }

  async function handleCreate(args: { title: string; topic: string; picks: { characterId: string; name: string; avatarUrl?: string; blurb: string }[]; localOnly: boolean; roomStyle?: string; rules?: string; temperature?: number; maxSentences?: number }) {
    showCreate = false;
    try {
      const created = await loungeStore.createRoom(args.title, args.topic, args.picks, args.localOnly, { roomStyle: args.roomStyle, rules: args.rules, temperature: args.temperature, maxSentences: args.maxSentences });
      details = boundDetails({ ...details, [created.id]: created });
      loungeStore.passStreak = 0;
      await scrollBottom(true, true);
    } catch (e: any) {
      sow_toast(String(e?.message || e).slice(0, 200), 'Lounge', 'error', 3000);
    }
  }

  async function handleClearHistory() {
    moreOpen = false;
    if (!room) return;
    const confirmed = await dialogStore.confirm(
      i18n.t.lounge.clearHistoryTitle,
      i18n.t.lounge.clearHistoryText,
      i18n.t.common.dialogConfirm,
      i18n.t.common.dialogCancel,
      true
    );
    if (confirmed) {
      try {
        await loungeStore.clearRoomHistory();
        sow_toast(i18n.t.lounge.clearHistoryDone, 'Lounge', 'info', 2000);
      } catch (e: any) {
        sow_toast(String(e?.message || e), 'Lounge', 'error', 3000);
      }
    }
  }
  async function confirmDelete(id: string) {
    moreOpen = false;
    const ok = await dialogStore.confirm(i18n.t.lounge.deleteRoom, i18n.t.lounge.confirmDelete, undefined, undefined, true);
    if (!ok) return;
    if (loungeStore.room?.id === id) {
      loungeStore.stopTurn();
      voiceOn = false;
      loungeStore.closeRoom();
    }
    try { await deleteLoungeRoom(id); } catch {}
    try {
      const { dropLoungeSummaryCache } = await import('../../lounge-summary');
      dropLoungeSummaryCache(id);
    } catch {}
    const next = { ...details };
    delete next[id];
    details = next;
    await loungeStore.refreshRooms();
  }

  function openRoomMemory(characterId: string, alias: string) {
    const ch = participantCharacter(characterId);
    if (!ch) {
      sow_toast(alias, 'Soul Memory', 'warning', 2000);
      return;
    }


    let chatId = 'default';
    try {
      const shard: any = (charactersStore as any)?.activeShard;
      if (shard?.character_name === (ch.name || alias) && shard?.current_chat) chatId = shard.current_chat;
      else {
        const list: any[] = ((charactersStore as any).characters || []) as any[];
        const found = list.find((c: any) => String(c.id || c.name) === String(characterId));
        const shardOf = (found as any)?.shard;
        if (shardOf?.current_chat) chatId = shardOf.current_chat;
      }
    } catch {}
    try {
      void memoryStore.loadMemory(ch.name || alias, chatId).catch(() => {});
    } catch {}
    dialogStore.openModal('soul_memory', { character: ch, chatId });
  }

  function toggleAmbient() {
    if (ambientOpen) {
      ambientOpen = false;
      return;
    }
    if (ambientBtn) {
      const rect = ambientBtn.getBoundingClientRect();
      ambientAnchor = {
        top: Math.round(rect.bottom + 8),
        right: Math.max(8, Math.round(window.innerWidth - rect.right - 60)),
      };
    }
    ambientOpen = true;
  }

  function openWallpaper() {
    moreOpen = false;
    dialogStore.openModal('lounge_wallpaper');
  }

  function closeOverlays() {
    moreOpen = false;
    memOpen = false;
    ambientOpen = false;
    mentionOpen = false;
    avatarMenu = null;
  }


  function stopAll() {
    loungeStore.stopTurn();
    closeOverlays();
  }

  function voiceEnabledForTurn(): boolean {
    return voiceOn && (settingsStore as any).modules?.loungeVoice !== false;
  }

  async function sendUserText(text: string) {
    if (!room) return;
    const pending = beginComposerSubmit(text);
    if (!pending.submitted) return;
    const roomId = room.id;
    const submitSeq = ++composerSubmitSeq;
    closeOverlays();
    input = pending.draftAfterSubmit;
    autoResize();
    await tick();
    void scrollBottom(true, true);
    let sent = false;
    try {
      sent = await loungeStore.sendUserText(pending.submitted, { speak: voiceEnabledForTurn() });
    } catch {
      sent = false;
    }
    if (sent || submitSeq !== composerSubmitSeq) return;
    const restored = draftToRestore(pending.submitted, input, room?.id === roomId);
    if (restored !== null) {
      input = restored;
      await tick();
      autoResize();
      inputEl?.focus();
    }
  }




  function participantAvatar(characterId: string): string | undefined {
    try {
      const list: any[] = ((charactersStore as any).characters || []) as any[];
      return list.find((c: any) => String(c.id || c.name) === String(characterId))?.avatar;
    } catch { return undefined; }
  }

  async function retryMessage(id: string) {
    await loungeStore.retry(id, { speak: voiceEnabledForTurn() });
  }

  async function regenerateMessage(id: string) {
    await loungeStore.regenerate(id, { speak: voiceEnabledForTurn() });
  }

  async function continueFromMessage(id: string) {
    await loungeStore.continueFrom(id, { speak: voiceEnabledForTurn() });
  }


  async function handleContinueButton() {
    if (!room) return;
    closeOverlays();
    const text = input.trim();
    if (text) {
      await sendUserText(text);
      return;
    }
    await loungeStore.continueFree('', { speak: voiceEnabledForTurn() });
  }


  async function handleCue(alias: string) {
    await loungeStore.cue(alias, { speak: voiceEnabledForTurn() });
  }

  async function aboutMessage(id: string) {
    const m = loungeStore.messages.find((x) => x.id === id);
    if (!m) return;
    const p = room?.participants.find((x) => x.alias === m.senderAlias);
    const charName = p?.snapshot?.name || m.senderAlias;
    dialogStore.openModal('character_detail', { charName });
  }

  async function deleteMessage(id: string) {
    const m = loungeStore.messages.find((x) => x.id === id);
    if (!m) return;
    const ok = await dialogStore.confirm(
      i18n.t.chatwidgets.list.deleteTitle,
      i18n.t.chatwidgets.list.deleteText,
      i18n.t.chatwidgets.list.deleteConfirm,
      i18n.t.common.dialogCancel,
      true
    );
    if (!ok) return;
    const roomId = loungeStore.room?.id;
    if (roomId) {
      try {
        await deleteLoungeMessage(roomId, id);
        loungeStore.messages = loungeStore.messages.filter((x) => x.id !== id);
        loungeStore.recalcTokens();
        return;
      } catch {}
    }

    loungeStore.messages = loungeStore.messages.map((x) => x.id === id ? { ...x, stale: true } : x);
    loungeStore.recalcTokens();
  }

  async function editMessage(id: string, text: string) {
    if (!text.trim()) return;
    const clean = text.trim();
    const roomId = loungeStore.room?.id;
    if (roomId) {
      try {
        await editLoungeMessage(roomId, id, clean);
        loungeStore.messages = loungeStore.messages.map((x) => x.id === id ? { ...x, content: clean } : x);
        loungeStore.recalcTokens();
        return;
      } catch {}
    }
    loungeStore.messages = loungeStore.messages.map((x) => x.id === id ? { ...x, content: clean } : x);
    loungeStore.recalcTokens();
  }

  async function speakMessage(id: string) {
    if ((settingsStore as any).modules?.loungeVoice === false) return;
    const m = loungeStore.messages.find((x) => x.id === id);
    if (!m) return;
    const voiceOverride = room?.participants.find((p) => p.characterId === m.senderId || p.alias === m.senderAlias)?.voiceOverride;
    loungeStore.markSpeaking(m.senderAlias);
    void speakLoungeTurn({ turnId: loungeStore.currentTurnId || makeTurnId(), characterId: m.senderId, characterName: m.senderAlias, messageId: m.id, text: m.content, voiceOverride })
      .finally(() => { if (loungeStore.speakingAlias === m.senderAlias) loungeStore.markSpeaking(null); });
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      contextOpen = false;
      moreOpen = false;
      mentionOpen = false;
      ambientOpen = false;
      memOpen = false;
      avatarMenu = null;
    }
  }

  function onInputKey(e: KeyboardEvent) {
    if (e.repeat) return;
    if (e.key === 'Enter' && !e.shiftKey && !(e as KeyboardEvent).isComposing) {
      e.preventDefault();
      if (input.trim()) void sendUserText(input.trim());
    }
    if (e.key === '@') {
      mentionOpen = true;
      mentionFilter = '';
    }
    if (e.key === 'Escape') mentionOpen = false;
  }

  function onInputText() {
    if (input.trim()) loungeStore.pauseAutoSeries('user');
    const at = input.lastIndexOf('@');
    if (at >= 0) {
      mentionOpen = true;
      mentionFilter = input.slice(at + 1).split(/\s/)[0] || '';
    } else {
      mentionOpen = false;
    }
    autoResize();
  }

  function insertMention(alias: string) {
    const at = input.lastIndexOf('@');
    input = (at >= 0 ? input.slice(0, at) : input) + `@${alias} `;
    mentionOpen = false;
    inputEl?.focus();
    autoResize();
  }

  async function openEdit(id: string) {
    moreOpen = false;
    loungeStore.pauseAutoSeries('modal');
    try {
      const full = (loungeStore.room?.id === id ? loungeStore.room : await getLoungeRoom(id)) || details[id];
      if (!full) {
        sow_toast(id, 'Lounge', 'warning', 2000);
        return;
      }
      details = boundDetails({ ...details, [id]: full as SoulLoungeRoom });
      editingRoom = JSON.parse(JSON.stringify(full)) as SoulLoungeRoom;
    } catch (e: any) {
      sow_toast(String(e?.message || e).slice(0, 200), 'Lounge', 'error', 3000);
    }
  }

  async function saveEdit(updated: SoulLoungeRoom) {
    editingRoom = null;
    try {
      const saved = (await saveLoungeRoom(updated)) as SoulLoungeRoom;
      details = boundDetails({ ...details, [saved.id]: saved });
      if (loungeStore.room?.id === saved.id) {
        loungeStore.room = saved;
      }
      await loungeStore.refreshRooms();
      sow_toast(saved.title, 'Lounge', 'success', 2000);
    } catch (e: any) {
      sow_toast(String(e?.message || e).slice(0, 200), 'Lounge', 'error', 3000);
    }
  }

  function toggleVoice() {
    voiceOn = !voiceOn;
    if (!voiceOn) {
      cancelAllLoungeVoice();
      loungeStore.markSpeaking(null);
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#if !room}
  
  <div class="h-full flex flex-col text-[var(--text-primary)] overflow-hidden font-sans">
    <header class="p-5 border-b border-[var(--glass-border)] bg-black/15 backdrop-blur-md flex items-center justify-between shrink-0 gap-3 flex-wrap">
      <div class="min-w-0">
        <h1 class="text-xl font-black tracking-tight text-white flex items-center gap-2">
          <Users class="w-5 h-5 text-[var(--accent)] shrink-0" />
          <span class="truncate">{i18n.t.lounge.title}</span>
        </h1>
        <p class="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
          {i18n.t.lounge.emptyHint}
        </p>
      </div>
      <div class="flex items-center gap-2.5 shrink-0">
        <SowSearch
          bind:value={menuQuery}
          placeholder={i18n.t.lounge.searchRooms}
          class="w-36 sm:w-48 xl:w-56"
        />
        <button
          type="button"
          onclick={() => (showCreate = true)}
          use:tooltip={{ text: i18n.t.lounge.create, position: 'top' }}
          aria-label={i18n.t.lounge.create}
          class="h-9 px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] text-[13px] font-bold flex items-center gap-2 hover:brightness-110 active:scale-95 transition-all cursor-pointer shrink-0 shadow-sm"
        >
          <Plus class="w-4 h-4" /> <span class="hidden sm:inline">{i18n.t.lounge.create}</span>
        </button>
      </div>
    </header>
    <main class="flex-1 overflow-y-auto p-6 min-w-0 sow-scroll">
      {#if loungeStore.rooms.length === 0}
        <div class="flex-1 min-h-[320px] flex flex-col items-center justify-center text-center gap-3 py-14 rounded-2xl border border-dashed border-[var(--glass-border)] bg-[var(--surface-glass)]">
          <div class="w-16 h-16 rounded-2xl bg-[var(--accent)]/10 border border-[var(--accent)]/20 flex items-center justify-center">
            <Users class="w-8 h-8 text-[var(--accent)]" />
          </div>
          <p class="text-sm font-bold text-[var(--text-primary)]">{i18n.t.lounge.freeTable}</p>
          <p class="text-xs text-[var(--text-muted)] max-w-[380px] leading-relaxed">{i18n.t.lounge.emptyHint}</p>
          <button
            type="button"
            onclick={() => (showCreate = true)}
            class="mt-2 px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] text-xs font-bold flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shadow-md cursor-pointer"
          >
            <Plus class="w-4 h-4" /> {i18n.t.lounge.create}
          </button>
        </div>
      {:else if filteredRooms.length === 0}
        <div class="flex-1 min-h-[240px] flex flex-col items-center justify-center text-center gap-3 py-14 rounded-2xl border border-dashed border-[var(--glass-border)] bg-[var(--surface-glass)]">
          <p class="text-sm font-bold text-[var(--text-primary)]">{menuQuery}</p>
          <button
            type="button"
            onclick={() => (menuQuery = '')}
            class="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            ✕
          </button>
        </div>
      {:else}
        <div class="grid gap-5" style="grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));">
          {#each filteredRooms as r (r.id)}
            <LoungeRoomCard
              entry={r}
              details={details[r.id] || null}
              onOpen={openRoom}
              onEdit={openEdit}
              onDelete={confirmDelete}
            />
          {/each}
        </div>
      {/if}
    </main>
  </div>
{:else}
  
  <div class="flex-1 h-full flex flex-col min-w-0 bg-[var(--bg-base)] overflow-hidden relative select-none text-[var(--text-primary)]">
    {#if roomBgUrl}
      <div
        class="absolute inset-0 bg-cover bg-center transition-all duration-500 pointer-events-none"
        style="background-image: url('{roomBgUrl}'); opacity: {(room.wallpaperOpacity ?? 35) / 100};"
      ></div>
    {/if}
    <header class="h-[60px] px-5 bg-black/20 backdrop-blur-md border-b border-[var(--glass-border)] flex items-center justify-between z-20 shrink-0">
      <div class="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onclick={goMenu}
          use:tooltip={{ text: i18n.t.lounge.backToMenu, position: 'bottom' }}
          aria-label={i18n.t.lounge.backToMenu}
          class="w-[36px] h-[36px] rounded-full bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-[var(--glass-border)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft class="w-4 h-4" />
        </button>
        <div class="flex -space-x-2 shrink-0">
          {#each room.participants.slice(0, 5) as p (p.characterId + p.alias)}
            <div
              class="w-[40px] h-[40px] rounded-full overflow-hidden p-[2px] shadow-md shrink-0 bg-[#121218]"
              use:tooltip={{ text: p.alias, position: 'bottom' }}
            >
              {#if p.snapshot.avatarUrl}
                <img src={resolveAvatarUrl(p.snapshot.avatarUrl)} alt={p.alias} class="w-full h-full rounded-full object-cover" />
              {:else}
                <div class="w-full h-full rounded-full bg-[#121218] flex items-center justify-center font-bold text-white text-base">{p.alias[0] || '?'}</div>
              {/if}
            </div>
          {/each}
        </div>
        <div class="flex flex-col justify-center min-w-0">
          <div class="flex items-center gap-2">
            <h2 class="text-[13.5px] font-bold text-white leading-none truncate">{room.title}</h2>
            {#if room.settings.localOnly}
              <span class="px-1.5 py-0.5 rounded-md text-[9px] font-bold border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 shrink-0">LOCAL</span>
            {/if}
          </div>
          <p class="text-[10.5px] font-medium text-[var(--text-muted)] leading-tight mt-1 truncate max-w-[280px]">
            <span
              use:tooltip={{ text: whereGoes || room.topic || '', position: 'bottom' }}
              class="truncate"
            >{room.topic || i18n.t.lounge.count.replace('{n}', String(room.participants.length))}</span>
          </p>
        </div>
      </div>
      <div class="hidden md:flex items-center shrink-0">
        <LoungeBudgetBar onopen={() => { loungeStore.pauseAutoSeries('modal'); closeOverlays(); contextOpen = true; }} />
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <button
          type="button"
          bind:this={ambientBtn}
          onclick={toggleAmbient}
          use:tooltip={{ text: ambientStore.isPlaying ? i18n.t.chatview.ambientOn.replace('{label}', ambientLabel) : i18n.t.chatview.ambientOff, position: 'bottom' }}
          aria-label={ambientStore.isPlaying ? i18n.t.chatview.ambientOn.replace('{label}', ambientLabel) : i18n.t.chatview.ambientOff}
          class="h-[34px] px-3 rounded-full bg-white/[0.035] hover:bg-sky-500/10 text-white/70 hover:text-white border border-[var(--glass-border)] hover:border-sky-500/35 flex items-center gap-2 transition-colors cursor-pointer text-[11px] font-bold"
        >
          {#if ambientStore.isPlaying}
            <Volume2 class="w-4 h-4 text-sky-300 animate-pulse" />
          {:else}
            <VolumeX class="w-4 h-4" />
          {/if}
          <span class="font-mono max-w-[110px] truncate">{ambientLabel}</span>
        </button>
        {#if ambientOpen}
          <AmbientPopover
            anchorTop={ambientAnchor.top}
            anchorRight={ambientAnchor.right}
            onClose={() => (ambientOpen = false)}
          />
        {/if}
        <button
          type="button"
          onclick={openWallpaper}
          use:tooltip={{ text: i18n.t.chatview.wallpaperTip, position: 'bottom' }}
          aria-label={i18n.t.chatview.wallpaperTip}
          class="w-[36px] h-[36px] rounded-full bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-[var(--glass-border)] flex items-center justify-center transition-colors cursor-pointer"
        >
          <ImageIcon class="w-4 h-4" />
        </button>
        <div class="relative">
          <button
            type="button"
            onclick={() => { moreOpen = false; memOpen = !memOpen; }}
            use:tooltip={{ text: i18n.t.chatview.soulMemoryTip, position: 'bottom' }}
            aria-label={i18n.t.chatview.soulMemoryTip}
            aria-expanded={memOpen}
            class="w-[36px] h-[36px] rounded-full bg-white/[0.03] hover:bg-[var(--accent-soft)] text-white/70 hover:text-[var(--accent-bright)] hover:border-[var(--accent)] border border-[var(--glass-border)] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Brain class="w-4 h-4" />
          </button>
          {#if memOpen}
            <button
              type="button"
              aria-label={i18n.t.common.dialogCancel}
              onclick={() => (memOpen = false)}
              class="fixed inset-0 z-30 cursor-default bg-transparent"
            ></button>
            <div class="absolute right-0 top-full pt-2 z-40">
              <div class="w-64 rounded-xl bg-[#181820]/95 backdrop-blur-xl border border-white/15 p-1.5 shadow-2xl flex flex-col gap-0.5 text-xs text-white/80">
                {#each room.participants as p (p.characterId + p.alias)}
                  <button
                    type="button"
                    onclick={() => { memOpen = false; openRoomMemory(p.characterId, p.alias); }}
                    class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                  >
                    <div class="w-6 h-6 rounded-full overflow-hidden bg-black/40 border border-white/15 shrink-0 flex items-center justify-center text-[10px] font-bold text-white/70">
                      {#if p.snapshot.avatarUrl}
                        <img src={resolveAvatarUrl(p.snapshot.avatarUrl)} alt={p.alias} class="w-full h-full object-cover" />
                      {:else}{p.alias[0] || '?'}{/if}
                    </div>
                    <span class="truncate flex-1">{p.alias}</span>
                    <Brain class="w-3.5 h-3.5 text-white/40 shrink-0" />
                  </button>
                {/each}
              </div>
            </div>
          {/if}
        </div>
        <div class="relative">
          <button
            type="button"
            onclick={() => (moreOpen = !moreOpen)}
            use:tooltip={{ text: i18n.t.chatview.moreTip, position: 'bottom' }}
            aria-label={i18n.t.chatview.moreTip}
            aria-expanded={moreOpen}
            class="w-[36px] h-[36px] rounded-full bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-[var(--glass-border)] flex items-center justify-center transition-colors cursor-pointer"
          >
            <MoreHorizontal class="w-4 h-4" />
          </button>
          {#if moreOpen}
            <button
              type="button"
              aria-label={i18n.t.common.dialogCancel}
              onclick={() => (moreOpen = false)}
              class="fixed inset-0 z-30 cursor-default bg-transparent"
            ></button>
            <div class="absolute right-0 top-full pt-2 z-40">
              <div class="w-64 rounded-xl bg-[#181820]/95 backdrop-blur-xl border border-white/15 p-1.5 shadow-2xl flex flex-col gap-0.5 text-xs text-white/80">
                <button type="button" onclick={() => { moreOpen = false; if (room) void openEdit(room.id); }} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer">
                  <Pencil class="w-3.5 h-3.5 text-white/60" /><span>{i18n.t.lounge.editRoom}</span>
                </button>
                <button type="button" onclick={handleClearHistory} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer text-amber-300">
                  <RotateCcw class="w-3.5 h-3.5" /><span>{i18n.t.chatview.menu.clearHistory}</span>
                </button>
                <div class="h-[1px] bg-white/10 my-0.5"></div>
                <button type="button" onclick={() => confirmDelete(room.id)} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-rose-500/15 flex items-center gap-2 cursor-pointer text-rose-300">
                  <Trash2 class="w-3.5 h-3.5" /><span>{i18n.t.lounge.deleteRoom}</span>
                </button>
              </div>
            </div>
          {/if}
        </div>
      </div>
    </header>

    <div class="relative flex-1 w-full min-h-0 overflow-hidden z-10">
      <div
        bind:this={scrollEl}
        onscroll={onScroll}
        role="log"
        aria-live="polite"
        class="w-full h-full overflow-y-auto px-4 py-6 flex flex-col gap-3 items-center sow-scroll"
      >
        {#if loungeStore.messages.length === 0}
          <div class="m-auto flex flex-col items-center justify-center text-center p-8 max-w-md rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-md">
            <div
              class="w-12 h-12 rounded-2xl flex items-center justify-center mb-3"
              style="background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--accent-bright, var(--accent));"
            >
              <MessageSquareDashed class="w-6 h-6" />
            </div>
            <h3 class="text-base font-bold text-white">{i18n.t.lounge.emptyRoom}</h3>
            <p class="text-xs text-white/60 mt-1 leading-relaxed">{i18n.t.lounge.emptyRoomHint}</p>
          </div>
        {:else}
          {#if hiddenCount > 0}
            <button
              type="button"
              onclick={() => (visibleCount = Math.min(visibleCount + 200, loungeStore.messages.length))}
              class="self-center px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-white/60 hover:text-white transition-colors cursor-pointer"
            >
              ↑ {hiddenCount} {i18n.t.chatwidgets.list.hiddenMore}
            </button>
          {:else if loungeStore.messagesHasMore}
            <button
              type="button"
              disabled={loungeStore.messagesLoadingMore}
              onclick={() => void loadOlderMessages()}
              class="self-center px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 disabled:opacity-50 border border-white/10 text-[11px] font-medium text-white/60 hover:text-white transition-colors cursor-pointer"
            >
              ↑ {loungeStore.messagesLoadingMore ? '…' : i18n.t.lounge.loadOlderMessages}
            </button>
          {/if}
          {#each messages as m (m.id)}
            <LoungeMessageBubble
              message={m}
              onRetry={retryMessage}
              onDelete={deleteMessage}
              onEdit={editMessage}
              onSpeak={speakMessage}
              onAbout={aboutMessage}
              onContinue={continueFromMessage}
              onRegenerate={regenerateMessage}
            />
          {/each}
        {/if}
      </div>
      {#if showScrollBtn}
        <button
          type="button"
          onclick={() => scrollBottom(true, true)}
          use:tooltip={{ text: i18n.t.chatwidgets.list.scrollTip, position: 'left' }}
          class="absolute bottom-4 right-8 w-[40px] h-[40px] rounded-full bg-[#1e1e24]/90 hover:bg-[#2d2d34] text-white/85 hover:text-white border border-white/15 flex items-center justify-center shadow-[0_4px_18px_rgba(0,0,0,0.5)] backdrop-blur-md transition-all cursor-pointer z-30"
        >
          <ArrowDown class="w-4 h-4" />
        </button>
      {/if}
    </div>

    <div class="w-full bg-black/25 backdrop-blur-md border-t border-[var(--glass-border)] px-3 pt-2 pb-3 flex flex-col items-center gap-2 shrink-0 z-20">
      <div class="w-full max-w-[820px] flex flex-col gap-2">
        <div class="flex items-center gap-2 flex-wrap px-1">
          {#each room.participants as p (p.characterId + p.alias)}
            {@const streaming = loungeStore.streamingAlias === p.alias}
            {@const queued = loungeStore.queueAliases.includes(p.alias)}
            {@const silent = !!loungeStore.silentMarks[p.alias]}
            {@const speaking = loungeStore.speakingAlias === p.alias}
            {@const statusText = streaming ? i18n.t.lounge.typing : speaking ? i18n.t.lounge.speaking : queued ? i18n.t.lounge.queued : silent ? i18n.t.lounge.silent : ''}
            {@const avatarSrc = participantAvatar(p.characterId)}
            {@const emo = loungeStore.lastEmotionByAlias[p.alias]}
            <button
              type="button"
              onclick={() => handleCue(p.alias)}
              oncontextmenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                avatarMenu = {
                  alias: p.alias,
                  characterId: p.characterId,
                  muted: !!p.muted,
                  x: Math.min(e.clientX, window.innerWidth - 190),
                  y: Math.max(12, e.clientY - 140),
                };
              }}
              disabled={loungeStore.phase === 'generating' || !!p.muted}
              use:tooltip={{ text: `${i18n.t.lounge.cue}: ${p.alias}${p.muted ? ` (${i18n.t.lounge.muted})` : ''}${emo && emo !== 'neutral' ? ` · ${emo}` : ''}${statusText ? ` — ${statusText}` : ''}`, position: 'top' }}
              aria-label={`${i18n.t.lounge.cue}: ${p.alias}`}
              class="relative w-10 h-10 rounded-full overflow-visible shrink-0 cursor-pointer disabled:cursor-default transition-all
                {streaming ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-black/60 scale-105' : 'hover:scale-105'}
                {(silent && !streaming) || p.muted ? 'opacity-45' : ''} disabled:opacity-50"
            >
              <span class="block w-full h-full rounded-full overflow-hidden bg-black/50 border border-white/15">
                {#if avatarSrc}
                  <img src={resolveAvatarUrl(avatarSrc)} alt={p.alias} class="w-full h-full object-cover" loading="lazy" />
                {:else}
                  <span class="w-full h-full flex items-center justify-center text-sm font-bold text-white/70">{p.alias[0] || '?'}</span>
                {/if}
              </span>
              {#if streaming}
                <span class="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-amber-400 border border-black/70 animate-pulse"></span>
              {:else if speaking}
                <span class="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border border-black/70 animate-pulse"></span>
              {:else if queued}
                <span class="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-white/60 border border-black/70"></span>
              {:else if silent}
                <span class="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-white/25 border border-black/70"></span>
              {:else if p.muted}
                <span class="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-rose-500/90 text-white flex items-center justify-center border border-black/70">
                  <MuteIcon class="w-2.5 h-2.5" />
                </span>
              {/if}
              {#if emo && emo !== 'neutral' && !p.muted}
                <span class="absolute -top-1.5 left-1/2 -translate-x-1/2 px-1 rounded bg-black/80 border border-white/15 text-[8.5px] leading-tight text-white/80 whitespace-nowrap pointer-events-none">{emo}</span>
              {/if}
            </button>
          {/each}
          <div class="flex-1"></div>
          {#if loungeStore.autoSeriesStatus === 'running'}
            <button
              type="button"
              onclick={() => loungeStore.pauseAutoSeries('user')}
              use:tooltip={{ text: i18n.t.lounge.autoSeriesPauseTip, position: 'top' }}
              aria-label={i18n.t.lounge.autoSeriesPause}
              class="h-9 px-2.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent-bright)] border border-[var(--accent)]/40 hover:bg-[var(--accent)]/25 flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 text-[11px] font-bold"
            >
              <Pause class="w-3.5 h-3.5" />
              <span class="hidden lg:inline">{i18n.t.lounge.autoSeriesRemaining.replace('{n}', String(loungeStore.autoSeriesRemaining))}</span>
            </button>
          {:else if loungeStore.autoSeriesStatus === 'paused' && loungeStore.autoSeriesRemaining > 0}
            <button
              type="button"
              onclick={() => loungeStore.resumeAutoSeries()}
              disabled={!!input.trim()}
              use:tooltip={{ text: i18n.t.lounge.autoSeriesResumeTip.replace('{n}', String(loungeStore.autoSeriesRemaining)), position: 'top' }}
              aria-label={i18n.t.lounge.autoSeriesResume}
              class="h-9 px-2.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35 hover:bg-amber-500/25 flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 text-[11px] font-bold disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Play class="w-3.5 h-3.5" />
              <span class="hidden lg:inline">{i18n.t.lounge.autoSeriesResumeCount.replace('{n}', String(loungeStore.autoSeriesRemaining))}</span>
            </button>
          {:else}
            <button
              type="button"
              onclick={() => loungeStore.startAutoSeries()}
              disabled={loungeStore.phase !== 'ready' || !!input.trim()}
              use:tooltip={{ text: i18n.t.lounge.autoSeriesTip.replace('{n}', String(room.settings.autoSeries?.maxReplies || 6)), position: 'top' }}
              aria-label={i18n.t.lounge.autoSeries}
              class="h-9 px-2.5 rounded-full bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-[var(--glass-border)] flex items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-40 shrink-0 text-[11px] font-bold"
            >
              <Play class="w-3.5 h-3.5" />
              <span class="hidden lg:inline">{i18n.t.lounge.autoSeries}</span>
            </button>
          {/if}
          <button
            type="button"
            onclick={handleContinueButton}
            disabled={loungeStore.phase === 'generating'}
            use:tooltip={{ text: i18n.t.lounge.cont, position: 'top' }}
            aria-label={i18n.t.lounge.cont}
            class="w-9 h-9 rounded-full bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-[var(--glass-border)] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Play class="w-4 h-4" />
          </button>
          <button
            type="button"
            onclick={stopAll}
            disabled={loungeStore.phase !== 'generating'}
            use:tooltip={{ text: i18n.t.lounge.stopAll, position: 'top' }}
            aria-label={i18n.t.lounge.stopAll}
            class="w-9 h-9 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-md shadow-rose-900/30 disabled:opacity-40"
          >
            <Square class="w-3.5 h-3.5 fill-white" />
          </button>
          <button
            type="button"
            onclick={toggleVoice}
            use:tooltip={{ text: voiceOn ? i18n.t.lounge.voiceOn : i18n.t.lounge.voiceOff, position: 'top' }}
            aria-label="Voice"
            class="w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 {voiceOn ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent)]/10' : 'bg-white/[0.03] text-white/40 hover:text-white border-[var(--glass-border)]'}"
          >
            {#if voiceOn}<Volume2 class="w-4 h-4" />{:else}<VolumeX class="w-4 h-4" />{/if}
          </button>
        </div>
        {#if mentionOpen}
          <div class="flex gap-1.5 flex-wrap px-1">
            {#each room.participants.filter((p) => p.alias.toLowerCase().includes(mentionFilter.toLowerCase())) as p (p.alias)}
              <button
                type="button"
                onclick={() => insertMention(p.alias)}
                class="px-2 py-1 rounded-lg text-[11px] font-bold border border-white/10 bg-white/5 text-white/70 hover:text-white cursor-pointer"
              >@{p.alias}</button>
            {/each}
            <button type="button" onclick={() => (mentionOpen = false)} aria-label="Close" class="px-2 py-1 text-[11px] text-white/30 cursor-pointer">✕</button>
          </div>
        {/if}
        <div class="flex items-end justify-center gap-2">
          <div class="flex-1 bg-black/40 border border-white/15 focus-within:border-[var(--accent)] rounded-[20px] px-2.5 py-1.5 flex items-end gap-2 transition-colors shadow-inner backdrop-blur-sm">
            <button
              type="button"
              onclick={() => {
                const active = room.participants.filter((p) => !p.muted);
                if (!active.length) return;
                if (!loungeStore.whisperTarget) {
                  loungeStore.whisperTarget = active[0].alias;
                } else {
                  const idx = active.findIndex((p) => p.alias === loungeStore.whisperTarget);
                  loungeStore.whisperTarget = idx >= 0 && idx + 1 < active.length ? active[idx + 1].alias : null;
                }
              }}
              use:tooltip={{ text: loungeStore.whisperTarget ? i18n.t.lounge.whisperTo.replace('{alias}', loungeStore.whisperTarget) : i18n.t.lounge.whisperAll, position: 'top' }}
              class="h-[30px] px-2.5 rounded-full text-[11px] font-semibold flex items-center gap-1 shrink-0 mb-0.5 cursor-pointer transition-colors border {loungeStore.whisperTarget ? 'border-violet-400/50 bg-violet-500/20 text-violet-200' : 'border-white/10 bg-white/5 text-white/50 hover:text-white'}"
            >
              <Lock class="w-3 h-3" />
              <span class="max-w-[80px] truncate">{loungeStore.whisperTarget || i18n.t.lounge.whisperAll}</span>
            </button>
            <textarea
              bind:this={inputEl}
              bind:value={input}
              oninput={onInputText}
              onkeydown={onInputKey}
              rows="1"
              placeholder={loungeStore.whisperTarget ? i18n.t.lounge.whisperPlaceholder.replace('{alias}', loungeStore.whisperTarget) : i18n.t.lounge.inputPlaceholder}
              aria-label={i18n.t.lounge.inputPlaceholder}
              style="font-size: var(--bubble-font-size, 14px);"
              class="flex-1 max-h-[160px] min-h-[32px] bg-transparent text-white/90 placeholder:text-white/35 px-1 py-1.5 outline-none resize-none overflow-y-auto leading-relaxed font-sans sow-scroll"
            ></textarea>
            {#if loungeStore.phase === 'generating'}
              <button
                type="button"
                onclick={stopAll}
                use:tooltip={{ text: i18n.t.lounge.stopAll, position: 'top' }}
                aria-label={i18n.t.lounge.stopAll}
                class="w-[30px] h-[30px] rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-md shadow-rose-900/30 mb-0.5"
              >
                <Square class="w-3.5 h-3.5 fill-white" />
              </button>
            {:else}
              <button
                type="button"
                onclick={() => input.trim() && sendUserText(input.trim())}
                disabled={!input.trim()}
                use:tooltip={{ text: i18n.t.lounge.send, position: 'top' }}
                aria-label={i18n.t.lounge.send}
                class="w-[30px] h-[30px] rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 mb-0.5
                  {input.trim() ? 'send-btn-active' : 'text-white/25 hover:text-white/60 hover:bg-white/10'}"
              >
                <Send class="w-4 h-4" />
              </button>
            {/if}
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}

{#if avatarMenu && room}
  <button type="button" aria-label="Close" class="fixed inset-0 z-[75] bg-transparent cursor-default" onclick={() => (avatarMenu = null)}></button>
  <div
    class="fixed z-[80] w-44 rounded-xl bg-[#181820]/95 backdrop-blur-xl border border-white/15 p-1.5 shadow-2xl flex flex-col gap-0.5 text-xs text-white/85"
    style="left: {avatarMenu.x}px; top: {avatarMenu.y}px;"
  >
    <button type="button" disabled={avatarMenu.muted || loungeStore.phase === 'generating'} onclick={() => { const a = avatarMenu!.alias; avatarMenu = null; void handleCue(a); }} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 disabled:opacity-40 cursor-pointer">{i18n.t.lounge.quickCue}</button>
    <button type="button" disabled={avatarMenu.muted} onclick={() => { loungeStore.whisperTarget = avatarMenu!.alias; avatarMenu = null; inputEl?.focus(); }} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 disabled:opacity-40 cursor-pointer">{i18n.t.lounge.quickWhisper}</button>
    <button type="button" onclick={() => { const id = avatarMenu!.characterId; avatarMenu = null; void loungeStore.toggleMuteParticipant(id); }} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 cursor-pointer">{avatarMenu.muted ? i18n.t.lounge.quickUnmute : i18n.t.lounge.quickMute}</button>
    <button type="button" onclick={() => { const id = avatarMenu!.characterId; const a = avatarMenu!.alias; avatarMenu = null; openRoomMemory(id, a); }} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 cursor-pointer">{i18n.t.lounge.quickMemory}</button>
  </div>
{/if}

{#if showCreate}
  <CreateLoungeRoomModal onclose={() => (showCreate = false)} oncreate={handleCreate} />
{/if}

{#if editingRoom}
  <EditLoungeRoomModal room={editingRoom} onclose={() => (editingRoom = null)} onsave={saveEdit} />
{/if}

{#if contextOpen}
  <LoungeContextModal
    {whereGoes}
    onopenMemory={(id, alias) => { contextOpen = false; openRoomMemory(id, alias); }}
    onclose={() => (contextOpen = false)}
  />
{/if}

<style>
  .send-btn-active {
    background: var(--accent);
    color: var(--accent-foreground);
    font-weight: 700;
    box-shadow: none;
  }
  .send-btn-active:hover {
    background: var(--accent-bright);
    transform: none;
  }
  .send-btn-active:active {
    transform: none;
  }
</style>
