import type { LoungeMessage, LoungeParticipant, LoungeRelation, LoungeRelationSentiment, SoulLoungeRoom } from './lounge-contracts';
import { defaultRoomSettings, makeMessageId, makeRoomId, makeTurnId, normalizeLoungeStatus, loungeTtfbDeadlineMs, LOUNGE_SCHEMA_VERSION } from './lounge-contracts';
import { chatStore } from './stores/chat.svelte';
import { charactersStore } from './stores/characters.svelte';
import { settingsStore } from './stores/settings.svelte';
import { sow_toast } from './stores/toast.svelte';
import { i18n } from './i18n/translations.svelte';
import {
  listLoungeRooms, getLoungeRoom, createLoungeRoom, saveLoungeRoom, deleteLoungeRoom,
  appendLoungeMessage, listLoungeMessages, clearLoungeHistory,
} from './ipc';
import { loungeSession } from './lounge-session';
import { appLogger } from './utils/logger';
import { pickResponders, passStopsAuto, type TurnDecision } from './lounge-orchestrator';
import { runLoungeTurn, buildLoungeSnapshot } from './lounge-turn';
import { sseTimeoutsFor } from './api/chat-client';
import {
  refreshLoungeSummaryForParticipants, loadLoungeSummaryCache, clearLoungeSummaries,
} from './lounge-summary';
import { normalizeLoungeRoom, LoungeSchemaTooNewError } from './lounge-schema';
import type { LoungeTurnFrame, LoungeTurnReason } from './lounge-prompt';
import { speakLoungeTurn, cancelAllLoungeVoice } from './lounge-voice';
export type LoungePhase = 'idle' | 'loading' | 'ready' | 'generating' | 'error';
export type LoungeCommandResult = boolean;
function compactAvatarUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('data:') && url.length <= 512_000) return url;
  if (url.length > 4000) return undefined;
  return url;
}
class LoungeStore {
  rooms = $state<{ id: string; title: string; topic?: string; participant_count: number; updated_at: number; last_message_snippet?: string; avatar_url?: string }[]>([]);
  room = $state<SoulLoungeRoom | null>(null);
  messages = $state<LoungeMessage[]>([]);
  messagesHasMore = $state(false);
  messagesLoadingMore = $state(false);
  private static readonly MESSAGE_PAGE = 300;
  phase = $state<LoungePhase>('idle');
  error = $state<string | null>(null);
  streamingAlias = $state<string | null>(null);
  streamingMessageId = $state<string | null>(null);
  queueAliases = $state<string[]>([]);
  silentMarks = $state<Record<string, boolean>>({});
  speakingAlias = $state<string | null>(null);
  whisperTarget = $state<string | null>(null);
  lastEmotionByAlias = $state<Record<string, string>>({});
  tokensUsed = $state<number>(0);
  tokensHour = $state<number>(0);
  lastBreakdown = $state<any>(null);
  lastAssembled = $state<any>(null);
  lastSpeakerAlias = $state<string | null>(null);
  lastContextTokens = $state<number>(0);
  passStreak = $state(0);
  lastSpeakerAt = $state<Record<string, number>>({});
  currentTurnId = $state<string | null>(null);
  autoSeriesStatus = $state<'off' | 'running' | 'paused'>('off');
  autoSeriesRemaining = $state(0);
  autoSeriesTotal = $state(0);
  autoStopReason = $state<string | null>(null);
  autoPauseReason = $state<'user' | 'hidden' | 'modal' | null>(null);
  private autoTimer: ReturnType<typeof setTimeout> | null = null;
  private turnEpoch = 0;
  private turnAbort: AbortController | null = null;
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private turnTicker: ReturnType<typeof setInterval> | null = null;
  private sweepTimer: ReturnType<typeof setInterval> | null = null;
  private turnCancelResolve: (() => void) | null = null;
  private turnForce: 'timeout' | null = null;
  private turnStartedAt = 0;
  private turnHardCapMs = 0;
  private turnProvider = '';
  private turnPlaceholderId: string | null = null;
  turnElapsedSec = $state(0);
  turnDeadlineSec = $state(0);
  private pendingUserQueue: { text: string; speak?: boolean; visibleTo?: string[] }[] = [];
  private hourlyTokenEvents: { ts: number; tokens: number }[] = [];
  get activeRoomId(): string | null {
    return this.room?.id ?? null;
  }
  get aliases(): string[] {
    return (this.room?.participants || []).map((p) => p.alias);
  }
  get userAlias(): string {
    try {
      const n = (chatStore as any)?.activePersona?.name;
      if (typeof n === 'string' && n.trim()) return n.trim();
    } catch {}
    return 'Player';
  }
  get userAvatar(): string | undefined {
    try {
      return (chatStore as any)?.activePersona?.avatar;
    } catch { return undefined; }
  }
  async refreshRooms() {
    try {
      const list = await listLoungeRooms();
      this.rooms = Array.isArray(list) ? list : [];
    } catch {
      this.rooms = [];
    }
  }
  async openRoom(roomId: string) {
    this.phase = 'loading';
    this.error = null;
    this.hardResetTurn();
    loungeSession.open(roomId);
    const gen = loungeSession.sessionGeneration;
    try {
      const data = await getLoungeRoom(roomId);
      if (gen !== loungeSession.sessionGeneration || loungeSession.roomId !== roomId) return;
      if (!data) throw new Error('LOUNGE_ROOM_NOT_FOUND');
      const normalized = normalizeLoungeRoom(data);
      this.room = normalized.room;
      if (normalized.migrated) {
        try {
          await saveLoungeRoom(normalized.room);
        } catch (e) {
          try { appLogger.warn('lounge', `room v2 migration save failed: ${String((e as Error)?.message || e)}`); } catch {}
        }
      }
      const msgs = await listLoungeMessages(roomId, LoungeStore.MESSAGE_PAGE + 1, 0);
      if (gen !== loungeSession.sessionGeneration || loungeSession.roomId !== roomId) return;
      const rawLoaded = (Array.isArray(msgs) ? msgs : []) as LoungeMessage[];
      this.messagesHasMore = rawLoaded.length > LoungeStore.MESSAGE_PAGE;
      const loaded = this.messagesHasMore ? rawLoaded.slice(1) : rawLoaded;
      for (const m of loaded) {
        try {
          (m as LoungeMessage).status = normalizeLoungeStatus(m as any);
          if (typeof m.content !== 'string') m.content = String(m.content ?? '');
        } catch {}
      }
      this.messages = loaded;
      try { await loadLoungeSummaryCache(roomId); } catch {}
      this.phase = 'ready';
      this.streamingAlias = null;
      this.streamingMessageId = null;
      this.queueAliases = [];
      this.passStreak = 0;
      this.pendingUserQueue = [];
      this.lastSpeakerAt = {};
      this.resetAutoSeries();
      this.whisperTarget = null;
      this.lastEmotionByAlias = {};
      this.lastBreakdown = null;
      this.lastAssembled = null;
      this.lastSpeakerAlias = null;
      this.resetTurnEngine();
      this.recalcTokens();
    } catch (e: any) {
      if (gen !== loungeSession.sessionGeneration) return;
      if (loungeSession.roomId === roomId) loungeSession.teardown();
      this.room = null;
      this.messages = [];
      this.phase = 'error';
      this.streamingAlias = null;
      this.streamingMessageId = null;
      this.queueAliases = [];
      this.resetAutoSeries();
      this.error = e instanceof LoungeSchemaTooNewError
        ? i18n.t.lounge.roomVersionTooNew.replace('{version}', String(e.version))
        : String(e?.message || e || 'LOUNGE_OPEN_FAILED').slice(0, 300);
      sow_toast(this.error, i18n.t.lounge.title, 'error', 6000);
    }
  }
  async loadOlderMessages(): Promise<void> {
    const roomId = this.room?.id;
    if (!roomId || this.messagesLoadingMore || !this.messagesHasMore) return;
    this.messagesLoadingMore = true;
    try {
      const persistedOffset = this.messages.filter(
        (m) => m.status !== 'error' && m.status !== 'thinking' && m.status !== 'streaming',
      ).length;
      const page = await listLoungeMessages(roomId, LoungeStore.MESSAGE_PAGE + 1, persistedOffset);
      if (this.room?.id !== roomId) return;
      const rows = (Array.isArray(page) ? page : []) as LoungeMessage[];
      this.messagesHasMore = rows.length > LoungeStore.MESSAGE_PAGE;
      const older = this.messagesHasMore ? rows.slice(1) : rows;
      for (const m of older) {
        try {
          (m as LoungeMessage).status = normalizeLoungeStatus(m as any);
          if (typeof m.content !== 'string') m.content = String(m.content ?? '');
        } catch {}
      }
      if (older.length > 0) {
        this.messages = [...older, ...this.messages];
        this.recalcTokens();
      }
    } catch {
      this.messagesHasMore = false;
    } finally {
      this.messagesLoadingMore = false;
    }
  }
  closeRoom() {
    const id = this.room?.id;
    this.hardResetTurn();
    loungeSession.teardown();
    this.room = null;
    this.messages = [];
    this.phase = 'idle';
    this.streamingAlias = null;
    this.streamingMessageId = null;
    this.queueAliases = [];
    this.speakingAlias = null;
    this.currentTurnId = null;
    this.pendingUserQueue = [];
    this.resetAutoSeries();
    this.lastBreakdown = null;
    this.lastAssembled = null;
    this.lastSpeakerAlias = null;
    this.lastSpeakerAt = {};
    this.silentMarks = {};
    this.whisperTarget = null;
    this.lastEmotionByAlias = {};
    try {
      if (id) {
        void import('./lounge-summary').then((m) => m.dropLoungeSummaryCache(id)).catch(() => {});
      }
    } catch {}
  }
  pushEphemeral(msg: LoungeMessage) {
    if (!msg.status) msg.status = msg.error ? 'error' : 'done';
    this.messages = [...this.messages, msg];
    this.recalcTokens();
  }
  private clearTurnTimer() {
    try {
      if (this.turnTimer) clearTimeout(this.turnTimer);
    } catch {}
    this.turnTimer = null;
  }
  private stopTicker() {
    try {
      if (this.turnTicker) clearInterval(this.turnTicker as any);
    } catch {}
    this.turnTicker = null;
  }
  private stopSweep() {
    try {
      if (this.sweepTimer) clearInterval(this.sweepTimer as any);
    } catch {}
    this.sweepTimer = null;
  }
  private clearAutoTimer() {
    try {
      if (this.autoTimer) clearTimeout(this.autoTimer);
    } catch {}
    this.autoTimer = null;
  }
  private resetAutoSeries() {
    this.clearAutoTimer();
    this.autoSeriesStatus = 'off';
    this.autoSeriesRemaining = 0;
    this.autoSeriesTotal = 0;
    this.autoStopReason = null;
    this.autoPauseReason = null;
  }
  private resetTurnEngine() {
    try { this.turnAbort?.abort(); } catch {}
    this.turnAbort = null;
    this.clearTurnTimer();
    this.stopTicker();
    this.stopSweep();
    try { this.turnCancelResolve?.(); } catch {}
    this.turnCancelResolve = null;
    this.turnForce = null;
    this.turnEpoch += 1;
    this.turnPlaceholderId = null;
    this.turnElapsedSec = 0;
    this.turnDeadlineSec = 0;
  }
  private hardResetTurn() {
    this.resetTurnEngine();
    try { cancelAllLoungeVoice(); } catch {}
    try { this.markSpeaking(null); } catch {}
  }
  private beginMachineTurn(): { epoch: number; signal: AbortSignal } {
    try { this.turnCancelResolve?.(); } catch {}
    this.turnCancelResolve = null;
    this.turnForce = null;
    try { this.turnAbort?.abort(); } catch {}
    this.turnEpoch += 1;
    this.turnAbort = new AbortController();
    return { epoch: this.turnEpoch, signal: this.turnAbort.signal };
  }
  private isMachineCurrent(epoch: number, roomId: string): boolean {
    return epoch === this.turnEpoch && this.room?.id === roomId;
  }
  stopTurn(opts?: { keepAuto?: boolean }) {
    try {
      appLogger.info('lounge', `turn stopped by user (phase=${this.phase})`);
    } catch {}
    if (opts?.keepAuto) {
      this.clearAutoTimer();
      if (this.autoSeriesStatus === 'running') {
        this.autoSeriesStatus = 'paused';
        this.autoPauseReason = 'hidden';
      }
    } else {
      this.resetAutoSeries();
      this.pendingUserQueue = [];
    }
    try { this.turnEpoch += 1; } catch {}
    try { this.turnAbort?.abort(); } catch {}
    this.turnAbort = null;
    this.clearTurnTimer();
    this.stopTicker();
    this.stopSweep();

    try { this.turnCancelResolve?.(); } catch {}
    this.turnCancelResolve = null;
    this.turnForce = null;
    try { cancelAllLoungeVoice(); } catch {}
    try {
      if (this.turnPlaceholderId) {
        const id = this.turnPlaceholderId;
        const ph = this.messages.find((m) => m.id === id);
        const partial = (ph?.content || '').trim();
        if (ph && partial) {
          const done = { ...ph, content: partial, status: 'done' as const };
          this.messages = this.messages.map((m) => (m.id === id ? done : m));
          const roomId = this.room?.id;
          if (roomId) {
            void import('./ipc')
              .then((m) => m.appendLoungeMessage(roomId, done))
              .catch(() => {});
          }
        } else {
          this.messages = this.messages.filter((m) => m.id !== id);
        }
      }
    } catch {}
    this.turnPlaceholderId = null;
    try {
      this.streamingAlias = null;
      this.streamingMessageId = null;
      this.queueAliases = [];
      this.markSpeaking(null);
    } catch {}
    this.turnElapsedSec = 0;
    try {
      this.phase = this.room ? 'ready' : 'idle';
    } catch {}
  }


  suspendTurn() {
    const wasGenerating = this.phase === 'generating';
    try { this.stopTurn({ keepAuto: true }); } catch {}
    try { loungeSession.suspend(); } catch {}
    if (wasGenerating) {
      try { sow_toast(i18n.t.lounge.interrupted, 'Lounge', 'info', 2500); } catch {}
    }
  }


  resetTurnUI() {
    try { this.stopTurn(); } catch {}
  }

  private ensureRoomActive(): boolean {
    try {
      const r = this.room;
      if (!r) return false;
      if (loungeSession.state === 'SUSPENDED') loungeSession.resume();
      if (loungeSession.state !== 'ACTIVE' || loungeSession.roomId !== r.id) loungeSession.open(r.id);
      return loungeSession.state === 'ACTIVE';
    } catch {
      return false;
    }
  }

  private toastBusy() {
    try { sow_toast(i18n.t.lounge.turnBusy, 'Lounge', 'info', 2500); } catch {}
  }

  private loungeErrorText(msg: string, alias: string): string {
    if (msg.startsWith('NEEDS_KEY:')) return `${alias}: missing key for ${msg.slice(10)}. Check provider settings or enable Local-only.`;
    if (/HTTP_429/.test(msg)) return `${alias}: provider rate limit (429). Wait and press Retry.`;
    if (/HTTP_401|HTTP_403/.test(msg)) return `${alias}: auth error. Check the key.`;
    if (/TTFB_TIMEOUT|IDLE_TIMEOUT/.test(msg)) return `${alias}: provider timed out. Press Retry.`;
    return `${alias}: ${msg.slice(0, 280)}`;
  }

  private participantAvatarUrl(characterId: string): string | undefined {
    try {
      const list: any[] = (charactersStore as any).characters || [];
      return list.find((c: any) => String(c.id || c.name) === String(characterId))?.avatar;
    } catch { return undefined; }
  }







  private parseWhisper(rawText: string, explicitTarget?: string | null): { text: string; visibleTo?: string[] } {
    const r = this.room;
    if (!r) return { text: rawText };
    const m = /^\/(?:whisper|w)\s+@?([^\s]+)\s+([\s\S]+)$/i.exec(rawText);
    if (m) {
      const q = m[1].toLowerCase();
      const hit = r.participants.find(
        (p) => p.alias.toLowerCase() === q || (p.aliases || []).some((a) => a.toLowerCase() === q),
      );
      if (hit) return { text: m[2].trim(), visibleTo: [hit.alias] };
    }
    if (explicitTarget) {
      const hit = r.participants.find((p) => p.alias === explicitTarget);
      if (hit) return { text: rawText, visibleTo: [hit.alias] };
    }
    return { text: rawText };
  }

  async sendUserText(text: string, opts?: { speak?: boolean; visibleTo?: string[] }): Promise<LoungeCommandResult> {
    const rawClean = (text || '').trim();
    const r = this.room;
    if (!r || !rawClean) return false;
    const parsed = opts?.visibleTo?.length ? { text: rawClean, visibleTo: opts.visibleTo } : this.parseWhisper(rawClean, this.whisperTarget);
    const clean = parsed.text;
    if (!clean) return false;
    this.pauseAutoSeries('user');
    if (this.phase === 'generating') {
      if (this.pendingUserQueue.length < 5) {
        this.pendingUserQueue.push({ text: clean, speak: opts?.speak, visibleTo: parsed.visibleTo });
        this.passStreak = 0;
        return true;
      }
      this.toastBusy();
      return false;
    }
    if (!this.ensureRoomActive()) return false;
    this.passStreak = 0;
    const um = this.newUserMessage(clean, parsed.visibleTo);
    this.messages = [...this.messages, um];
    this.recalcTokens();
    void appendLoungeMessage(um.roomId, um).catch((e) => {
      try { appLogger.warn('lounge', `append user message failed: ${String((e as Error)?.message || e)}`); } catch {}
    });
    void this.startQueue(clean, {
      speak: opts?.speak,
      visibleTo: parsed.visibleTo,
      reason: 'natural',
      allowPass: false,
    }).catch((e) => {
      try { appLogger.warn('lounge', `queue start failed: ${String((e as Error)?.message || e)}`); } catch {}
    });
    return true;
  }


  async cue(alias: string, opts?: { speak?: boolean }): Promise<LoungeCommandResult> {
    if (!this.room) return false;
    this.pauseAutoSeries('user');
    return this.startQueue('', { cueAlias: alias, speak: opts?.speak, reason: 'cue', allowPass: false });
  }


  async continueFree(inputText: string, opts?: { speak?: boolean }): Promise<LoungeCommandResult> {
    const text = (inputText || '').trim();
    if (text) return this.sendUserText(text, opts);
    if (!this.room) return false;
    this.pauseAutoSeries('user');
    return this.startQueue('', { speak: opts?.speak, reason: 'continue', allowPass: false });
  }


  async retry(id: string, opts?: { speak?: boolean }): Promise<LoungeCommandResult> {
    const m = this.messages.find((x) => x.id === id);
    if (!m || !this.room) return false;
    if (this.phase === 'generating') {
      this.toastBusy();
      return false;
    }
    this.messages = this.messages.filter((x) => x.id !== id);
    this.pauseAutoSeries('user');
    if (m.senderType === 'user') {
      await this.pushMessage({ ...m, status: 'done', id: makeMessageId(), timestamp: Date.now() });
      return this.startQueue(m.content, { speak: opts?.speak, reason: 'natural', allowPass: false });
    }
    return this.startQueue('', { cueAlias: m.senderAlias, speak: opts?.speak, reason: 'continue', allowPass: false });
  }


  async regenerate(id: string, opts?: { speak?: boolean }): Promise<LoungeCommandResult> {
    const m = this.messages.find((x) => x.id === id);
    if (!m || !this.room) return false;
    if (this.phase === 'generating') {
      this.toastBusy();
      return false;
    }
    const targetAlias = m.senderAlias;
    try {
      const { deleteLoungeMessage } = await import('./ipc');
      await deleteLoungeMessage(this.room.id, id);
    } catch {}
    this.messages = this.messages.filter((x) => x.id !== id);
    this.recalcTokens();
    this.pauseAutoSeries('user');
    return this.startQueue('', { cueAlias: targetAlias, speak: opts?.speak, reason: 'cue', allowPass: false });
  }


  async continueFrom(id: string, opts?: { speak?: boolean }): Promise<LoungeCommandResult> {
    if (!this.room) return false;
    const anchor = this.messages.find((x) => x.id === id);
    const replyTo = anchor && anchor.senderType === 'character' ? anchor.senderAlias : undefined;
    this.pauseAutoSeries('user');
    return this.startQueue('', { speak: opts?.speak, replyToAlias: replyTo, reason: 'reply-to', allowPass: false });
  }





  async startQueue(
    triggerText: string,
    opts?: { cueAlias?: string; speak?: boolean; silent?: boolean; replyToAlias?: string; visibleTo?: string[]; reason?: LoungeTurnReason; allowPass?: boolean; auto?: boolean },
  ): Promise<LoungeCommandResult> {
    if (this.phase === 'generating') {
      if (!opts?.silent && !opts?.auto) this.toastBusy();
      return false;
    }
    if (!this.ensureRoomActive()) return false;
    const r = this.room;
    if (!r) return false;
    let picked: ReturnType<typeof pickResponders>;
    try {
      picked = pickResponders(r, this.messages, triggerText, opts?.replyToAlias, {
        cueAlias: opts?.cueAlias,
        lastSpeakerByAlias: { ...this.lastSpeakerAt },
        max: 5,
        visibleTo: opts?.visibleTo,
      });
    } catch {
      return false;
    }
    const decisions = picked.decisions;
    const capped = opts?.auto ? decisions.slice(0, 1) : decisions.slice(0, 5);
    if (!capped.length) {
      if (opts?.auto) this.stopAutoSeries('no-candidates');
      return false;
    }
    this.phase = 'generating';
    this.queueAliases = capped.map((x) => x.alias);
    const turnId = makeTurnId();
    this.currentTurnId = turnId;
    const myRoomId = r.id;
    const lastMsg = [...this.messages].reverse().find((m) => m.kind === 'say' && !m.stale && !m.error);
    const mentionAliases = capped.filter((d) => d.reason === 'mention').map((d) => d.alias);
    const baseReason: LoungeTurnReason = opts?.reason || (capped[0]?.reason as LoungeTurnReason) || 'natural';
    const newPlayerInput = lastMsg?.senderType === 'user' && baseReason !== 'auto' && baseReason !== 'continue';

    const speak = !!opts?.speak;
    let okAll = true;
    try {
      for (const d of capped) {
        if (this.room?.id !== myRoomId || this.phase !== 'generating') break;
        if (loungeSession.state !== 'ACTIVE') break;
        const turn: LoungeTurnFrame = {
          reason: opts?.reason || (d.reason as LoungeTurnReason),
          newPlayerInput,
          latestSpeaker: lastMsg?.senderAlias,
          addresseeAliases: d.reason === 'mention'
            ? mentionAliases
            : d.reason === 'cue'
              ? [d.alias]
              : opts?.replyToAlias
                ? [opts.replyToAlias]
                : (opts?.visibleTo || []),
          audienceAliases: opts?.visibleTo?.length
            ? opts.visibleTo
            : r.participants.filter((p) => !p.muted).map((p) => p.alias),
          allowPass: opts?.allowPass ?? (opts?.auto === true),
        };
        const cont = await this.runSingleTurn(r, turnId, d, turn, speak, opts?.visibleTo, opts?.auto === true);
        if (!cont) {
          okAll = false;
          if (this.phase !== 'generating' || loungeSession.state !== 'ACTIVE') break;
        }
      }
    } finally {
      this.finishQueue(myRoomId, okAll);
    }
    return true;
  }






  private async runSingleTurn(
    room: SoulLoungeRoom,
    turnId: string,
    d: TurnDecision,
    turn: LoungeTurnFrame,
    speak: boolean,
    visibleTo?: string[],
    isAuto = false,
  ): Promise<boolean> {
    const myRoomId = room.id;
    const { epoch, signal } = this.beginMachineTurn();
    const isMine = () => this.isMachineCurrent(epoch, myRoomId);
    const startedAt = Date.now();

    let provider = 'Local LLM';
    let providerSource: 'override' | 'card' | 'invite' | 'global' | undefined;
    try {
      const snap = buildLoungeSnapshot(room, d.participantId);
      provider = snap.provider || provider;
      providerSource = (snap as any).source;
    } catch {}
    const ttfbMs = loungeTtfbDeadlineMs(provider);
    let idleMs = 90_000;
    try {
      idleMs = sseTimeoutsFor(provider).idleMs || idleMs;
    } catch {}
    const hardCapMs = ttfbMs + idleMs + 30_000;
    this.turnStartedAt = startedAt;
    this.turnHardCapMs = hardCapMs;
    this.turnProvider = provider;
    this.turnDeadlineSec = Math.ceil(ttfbMs / 1000);
    this.turnElapsedSec = 0;
    try {
      appLogger.info('lounge', `turn start alias=${d.alias} provider=${provider} src=${providerSource || '?'} ttfb=${ttfbMs}ms epoch=${epoch}`);
    } catch {}

    const ph: LoungeMessage = {
      id: makeMessageId(), roomId: room.id, turnId, kind: 'say',
      senderId: d.participantId, senderAlias: d.alias, senderType: 'character',
      senderSnapshot: { name: d.alias, avatarUrl: this.participantAvatarUrl(d.participantId) },
      content: '', timestamp: Date.now(), status: 'thinking',
      metadata: { provider, trace: { reason: d.reason, providerSource, deadlineMs: ttfbMs } },
    };
    this.messages = [...this.messages, ph];
    this.turnPlaceholderId = ph.id;
    this.streamingAlias = d.alias;
    this.streamingMessageId = ph.id;
    this.queueAliases = this.queueAliases.filter((a) => a !== d.alias);
    const phId = ph.id;
    const setStatus = (s: LoungeMessage['status']) => {
      const at = this.messages.findIndex((m) => m.id === phId);
      if (at >= 0) {
        const cur = this.messages[at];
        if (cur.status === 'done' || cur.status === 'error') return;
        this.messages[at] = { ...cur, status: s };
      }
    };
    const writeStreaming = (text: string) => {
      const at = this.messages.findIndex((m) => m.id === phId);
      if (at >= 0) this.messages[at] = { ...this.messages[at], content: text };
    };
    const dropPlaceholder = () => {
      this.messages = this.messages.filter((m) => m.id !== phId);
    };


    try {
      this.stopTicker();
      this.turnTicker = setInterval(() => {
        try {
          if (!this.isMachineCurrent(epoch, myRoomId)) {
            this.stopTicker();
            return;
          }
          this.turnElapsedSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
        } catch {}
      }, 1000) as any;
    } catch {}
    this.startSweep(epoch, myRoomId);

    let firstToken = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const clearTimer = () => {
      try {
        if (timer) clearTimeout(timer);
      } catch {}
      timer = null;
    };
    const armTimer = (ms: number, resolve: (v: 'deadline') => void) => {
      clearTimer();


      timer = setTimeout(() => {
        timer = null;
        try { resolve('deadline'); } catch {}
      }, ms);
    };



    let deadlineResolve: ((v: 'deadline') => void) | null = null;
    const rearmForStream = () => {
      try {
        if (deadlineResolve) armTimer(idleMs + 30_000, deadlineResolve);
      } catch {}
    };
    try {
      const turnSettled = runLoungeTurn({
        room, participantId: d.participantId, selfAlias: d.alias,
        messages: this.messages.filter((m) => m.id !== phId),
        maxChars: room.settings.replyStyle.maxSentences * 400,
        signal, abortCtrl: this.turnAbort || undefined, epoch, isCurrent: (e) => this.isMachineCurrent(e, myRoomId),
        allowPass: turn.allowPass,
        turn,
        onToken: (_alias, f) => {
          if (!this.isMachineCurrent(epoch, myRoomId)) return;
          if (!firstToken) {
            firstToken = true;
            setStatus('streaming');
            rearmForStream();
            try {
              appLogger.info('lounge', `turn streaming alias=${d.alias} elapsed=${Date.now() - startedAt}ms`);
            } catch {}
          }
          writeStreaming(f);
        },
      }).then(
        (o) => ({ type: 'done' as const, out: o }),
        (e) => ({ type: 'failed' as const, err: e }),
      );



      const deadline = new Promise<'deadline'>((resolve) => {
        deadlineResolve = resolve;
        armTimer(ttfbMs, resolve);
      });
      const cancel = new Promise<'cancelled'>((resolve) => {
        this.turnCancelResolve = () => {
          try { resolve('cancelled'); } catch {}
        };
      });
      const raced = await Promise.race([turnSettled, deadline, cancel]);
      clearTimer();
      deadlineResolve = null;
      if (this.turnCancelResolve) this.turnCancelResolve = null;
      const elapsed = Date.now() - startedAt;



      if (raced === 'cancelled' || !isMine()) {
        if (this.turnForce === 'timeout' && isMine()) {

          return this.finalizeTimeout(room, turnId, d, phId, dropPlaceholder, elapsed, ttfbMs, provider, providerSource);
        }
        try {
          if (this.turnPlaceholderId === phId) this.turnPlaceholderId = null;
        } catch {}
        dropPlaceholder();
        this.logSettled(d.alias, 'cancelled', elapsed, provider);
        return false;
      }
      if (raced === 'deadline') {


        if (!isMine()) {
          dropPlaceholder();
          return false;
        }
        return this.finalizeTimeout(room, turnId, d, phId, dropPlaceholder, elapsed, ttfbMs, provider, providerSource);
      }
      if (raced.type === 'failed') throw raced.err;
      const out = raced.out;


      if (!isMine()) {
        dropPlaceholder();
        return false;
      }
      if (out.pass) {
        dropPlaceholder();
        this.logSettled(d.alias, 'pass', elapsed, provider);
        this.passStreak += 1;
        this.lastSpeakerAt = { ...this.lastSpeakerAt, [d.alias]: Date.now() };
        try {
          this.silentMarks = { ...this.silentMarks, [d.alias]: true };
          const silentRoom = myRoomId;
          const silentAlias = d.alias;
          setTimeout(() => {
            try {
              if (this.room?.id !== silentRoom) return;
              const n = { ...this.silentMarks };
              delete n[silentAlias];
              this.silentMarks = n;
            } catch {}
          }, 4000);
        } catch {}
        if (passStopsAuto(this.passStreak) && isAuto && isMine()) {
          try {
            await this.pushMessage({ ...this.newSystemMessage(i18n.t.lounge.passStopped), turnId });
          } catch {}
          this.stopAutoSeries('passes');
          return false;
        }
        if (!isMine()) return false;
        return true;
      }
      this.passStreak = 0;
      try {
        this.lastSpeakerAt = { ...this.lastSpeakerAt, [d.alias]: Date.now() };
      } catch {}
      try {
        if ((out as any)?.breakdown) {
          this.lastBreakdown = (out as any).breakdown;
          this.lastContextTokens = Number((out as any).breakdown?.max_context || (out as any).breakdown?.maxContext || 0) || 0;
        }
        if ((out as any)?.assembled) {
          this.lastAssembled = (out as any).assembled;
          this.lastSpeakerAlias = d.alias;
        }
      } catch {}
      if ((out as any).emotion) {
        this.lastEmotionByAlias = { ...this.lastEmotionByAlias, [d.alias]: (out as any).emotion };
      }
      const done: LoungeMessage = {
        ...ph, content: out.text, thought: out.thought, emotion: (out as any).emotion, visibleTo: visibleTo?.length ? visibleTo : undefined, status: 'done',
        metadata: {
          provider: out.provider,
          trace: { reason: d.reason, providerSource: (out as any).providerSource || providerSource, finish: 'done', elapsedMs: elapsed, deadlineMs: ttfbMs },
        },
      };
      this.messages = this.messages.map((m) => (m.id === phId ? done : m));
      if (this.turnPlaceholderId === phId) this.turnPlaceholderId = null;
      this.logSettled(d.alias, 'done', elapsed, out.provider || provider);
      const turnTokens = (Number(out.inputTokens) || 0) + (Number(out.outputTokens) || Math.ceil((done.content || '').length / 4));
      if (turnTokens > 0) this.hourlyTokenEvents.push({ ts: Date.now(), tokens: turnTokens });
      try {
        await (await import('./ipc')).appendLoungeMessage(room.id, done);
      } catch {}
      if (isAuto && this.autoSeriesRemaining > 0) {
        this.autoSeriesRemaining -= 1;
      }
      this.recalcTokens();
      try { refreshLoungeSummaryForParticipants(room, this.messages, [d.participantId]); } catch {}
      if (speak) {
        try {
          const voiceAllowed = (settingsStore as any).modules?.loungeVoice !== false;
          if (voiceAllowed) {
            this.markSpeaking(d.alias);
            const voiceRoom = myRoomId;
            const voiceMsgId = done.id;
            const voiceAlias = d.alias;
            const voiceOverride = room.participants.find((p) => p.characterId === d.participantId)?.voiceOverride;
            void speakLoungeTurn({ turnId, characterId: d.participantId, characterName: d.alias, messageId: done.id, text: done.content, voiceOverride })
              .then((res) => {
                try {
                  if (this.room?.id !== voiceRoom) return;
                  if (!res.interrupted) return;
                  const at = this.messages.findIndex((m) => m.id === voiceMsgId);
                  if (at >= 0) this.messages[at] = { ...this.messages[at], interrupted: true };
                } catch {}
              })
              .finally(() => {
                try {
                  if (this.room?.id !== voiceRoom) return;
                  if (this.speakingAlias === voiceAlias) this.markSpeaking(null);
                } catch {}
              });
          }
        } catch {}
      }
      return true;
    } catch (e: any) {
      clearTimer();
      const msg = String(e?.message || e);
      if (msg === 'ABORTED' || !isMine()) {
        try {
          if (this.turnPlaceholderId === phId) this.turnPlaceholderId = null;
        } catch {}
        dropPlaceholder();
        this.logSettled(d.alias, msg === 'ABORTED' ? 'cancelled' : 'error', Date.now() - startedAt, provider);
        return false;
      }
      const elapsed = Date.now() - startedAt;
      const errMsg: LoungeMessage = {
        id: makeMessageId(), roomId: room.id, turnId, kind: 'say',
        senderId: d.participantId, senderAlias: d.alias, senderType: 'character',
        senderSnapshot: { name: d.alias }, content: '', status: 'error',
        error: { code: msg.startsWith('NEEDS_KEY:') ? 'NEEDS_KEY' : 'PROVIDER_ERROR', message: this.loungeErrorText(msg, d.alias) },
        timestamp: Date.now(),
        metadata: { provider, trace: { reason: d.reason, providerSource, finish: 'error', elapsedMs: elapsed, deadlineMs: ttfbMs } },
      };
      dropPlaceholder();
      if (this.turnPlaceholderId === phId) this.turnPlaceholderId = null;
      this.logSettled(d.alias, 'error', elapsed, provider);
      this.pushEphemeral(errMsg);
      return false;
    } finally {
      clearTimer();
      this.stopTicker();
      if (isMine()) {
        this.streamingAlias = null;
        this.streamingMessageId = null;
      }
    }
  }

  private logSettled(alias: string, cause: string, elapsed: number, provider: string) {
    try {
      appLogger.info('lounge', `turn settled alias=${alias} cause=${cause} elapsed=${elapsed}ms provider=${provider}`);
    } catch {}
  }


  private finalizeTimeout(
    room: SoulLoungeRoom,
    turnId: string,
    d: { participantId: string; alias: string; reason: any },
    phId: string,
    dropPlaceholder: () => void,
    elapsed: number,
    ttfbMs: number,
    provider: string,
    providerSource: 'override' | 'card' | 'invite' | 'global' | undefined,
  ): boolean {
    try {
      this.logSettled(d.alias, 'timeout', elapsed, provider);
      dropPlaceholder();
      if (this.turnPlaceholderId === phId) this.turnPlaceholderId = null;
      const errMsg: LoungeMessage = {
        id: makeMessageId(), roomId: room.id, turnId, kind: 'say',
        senderId: d.participantId, senderAlias: d.alias, senderType: 'character',
        senderSnapshot: { name: d.alias }, content: '', status: 'error',
        error: { code: 'TIMEOUT', message: i18n.t.lounge.timeoutError.replace('{alias}', d.alias) },
        timestamp: Date.now(),
        metadata: { provider, trace: { reason: d.reason, providerSource, finish: 'timeout', elapsedMs: elapsed, deadlineMs: ttfbMs } },
      };
      this.pushEphemeral(errMsg);
    } catch {}
    return false;
  }


  private startSweep(epoch: number, roomId: string) {
    try { this.stopSweep(); } catch {}
    try {
      this.sweepTimer = setInterval(() => {
        try {
          if (this.phase !== 'generating') {
            this.stopSweep();
            return;
          }
          if (epoch !== this.turnEpoch || this.room?.id !== roomId) return;
          if (!this.turnPlaceholderId || !this.turnStartedAt || !this.turnHardCapMs) return;
          if (Date.now() - this.turnStartedAt > this.turnHardCapMs + 10_000) {


            try {
              appLogger.warn('lounge', `sweep killed stale turn (over hard cap)`);
            } catch {}
            this.turnForce = 'timeout';
            try { this.turnCancelResolve?.(); } catch {}
          }
        } catch {}
      }, 5000) as any;
    } catch {}
  }


  private finishQueue(myRoomId: string, okAll: boolean) {
    const mine = this.room?.id === myRoomId;
    if (!mine) return;
    this.stopTicker();
    this.stopSweep();
    this.clearTurnTimer();
    try { this.turnCancelResolve = null; } catch {}
    this.turnForce = null;
    if (this.phase === 'generating') {
      this.queueAliases = [];
      this.streamingAlias = null;
      this.streamingMessageId = null;
      this.turnPlaceholderId = null;
      this.phase = 'ready';
      this.turnElapsedSec = 0;

      const pending = this.pendingUserQueue.shift();
      if (pending) {
        void (async () => {
          try {
            const um = this.newUserMessage(pending.text, pending.visibleTo);
            await this.pushMessage(um);
            if (this.room?.id !== myRoomId) return;
            await this.startQueue(pending.text, {
              speak: pending.speak,
              visibleTo: pending.visibleTo,
              reason: 'natural',
              allowPass: false,
            });
          } catch {}
        })();
        return;
      }

      if (this.autoSeriesStatus === 'running') {
        if (!okAll) {
          this.stopAutoSeries('error');
        } else if (this.autoSeriesRemaining <= 0) {
          this.stopAutoSeries('limit');
        } else {
          this.scheduleAutoTurn(900 + Math.round(Math.random() * 900));
        }
      }
    }
  }

  startAutoSeries(): boolean {
    if (!this.room || this.phase !== 'ready') return false;
    if (!this.ensureRoomActive()) return false;
    if (this.autoSeriesStatus === 'running') return true;
    if (this.autoSeriesStatus === 'paused' && this.autoSeriesRemaining > 0) {
      this.autoSeriesStatus = 'running';
      this.autoPauseReason = null;
      this.autoStopReason = null;
      this.passStreak = 0;
      this.scheduleAutoTurn(350);
      return true;
    }
    const total = Math.max(1, Math.min(50, Math.round(this.room.settings.autoSeries?.maxReplies || 6)));
    this.autoSeriesTotal = total;
    this.autoSeriesRemaining = total;
    this.autoSeriesStatus = 'running';
    this.autoPauseReason = null;
    this.autoStopReason = null;
    this.passStreak = 0;
    this.scheduleAutoTurn(350);
    return true;
  }

  pauseAutoSeries(reason: 'user' | 'hidden' | 'modal' = 'user'): void {
    this.clearAutoTimer();
    if (this.autoSeriesStatus === 'running') {
      this.autoSeriesStatus = 'paused';
      this.autoPauseReason = reason;
    }
  }

  resumeAutoSeries(): boolean {
    if (this.autoSeriesStatus !== 'paused' || this.autoSeriesRemaining <= 0) return false;
    this.autoSeriesStatus = 'running';
    this.autoPauseReason = null;
    this.autoStopReason = null;
    this.passStreak = 0;
    this.scheduleAutoTurn(350);
    return true;
  }

  setDocumentVisible(visible: boolean): void {
    if (!visible) {
      if (this.autoSeriesStatus === 'running') this.pauseAutoSeries('hidden');
      return;
    }
    if (this.autoSeriesStatus === 'paused' && this.autoPauseReason === 'hidden') {
      this.resumeAutoSeries();
    }
  }

  stopAutoSeries(reason: string): void {
    const wasActive = this.autoSeriesStatus !== 'off';
    this.clearAutoTimer();
    this.autoSeriesStatus = 'off';
    this.autoSeriesRemaining = 0;
    this.autoSeriesTotal = 0;
    this.autoPauseReason = null;
    this.autoStopReason = reason;
    if (wasActive && reason !== 'user') {
      try {
        const key = reason === 'limit' ? 'autoStoppedLimit'
          : reason === 'error' ? 'autoStoppedError'
            : reason === 'passes' ? 'autoStoppedPasses'
              : reason === 'no-candidates' ? 'autoStoppedNoCandidates'
                : 'autoStoppedGeneric';
        const message = String((i18n.t.lounge as any)[key] || i18n.t.lounge.autoStoppedGeneric);
        sow_toast(message, i18n.t.lounge.title, 'info', 3000);
      } catch {}
    }
  }

  private scheduleAutoTurn(delayMs: number): void {
    this.clearAutoTimer();
    if (this.autoSeriesStatus !== 'running' || this.phase !== 'ready' || !this.room) return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.pauseAutoSeries('hidden');
      return;
    }
    this.autoTimer = setTimeout(() => {
      this.autoTimer = null;
      try {
        if (this.autoSeriesStatus !== 'running' || !this.room || this.phase !== 'ready') return;
        if (loungeSession.state !== 'ACTIVE') return;
        if (typeof document !== 'undefined' && document.hidden) {
          this.pauseAutoSeries('hidden');
          return;
        }
        void this.startQueue('', {
          auto: true,
          reason: 'auto',
          allowPass: true,
          silent: true,
        }).catch(() => this.stopAutoSeries('error'));
      } catch {}
    }, Math.max(0, delayMs));
  }

  async createRoom(title: string, topic: string, picks: { characterId: string; name: string; avatarUrl?: string; blurb: string }[], localOnly: boolean, extras?: { roomStyle?: string; rules?: string; temperature?: number; maxSentences?: number }) {
    const { ensureUniqueAliases } = await import('./lounge-sanitizer');


    const reserved = [this.userAlias, 'System'];
    const aliases = ensureUniqueAliases(picks.map((p) => p.name));
    for (let i = 0; i < aliases.length; i++) {
      const low = aliases[i].toLowerCase();
      if (reserved.some((r) => r.toLowerCase() === low)) aliases[i] = `${aliases[i]} 2`;
    }
    const now = Date.now();



    let roster: any[] = [];
    try {
      roster = (charactersStore as any).characters || [];
    } catch { roster = []; }
    const rosterProvider = (characterId: string, name: string): string | undefined => {
      try {
        const found = (roster as any[]).find((c: any) =>
          String(c.id || c.name) === String(characterId) || String(c.name) === String(name),
        );
        return typeof found?.provider === 'string' && found.provider.trim() ? found.provider.trim() : undefined;
      } catch { return undefined; }
    };
    const participants: LoungeParticipant[] = picks.map((p, i) => ({
      characterId: p.characterId,
      alias: aliases[i],
      joinedAt: now,
      publicBlurb: (p.blurb || '').slice(0, 240),
      providerAtInvite: rosterProvider(p.characterId, p.name),
      snapshot: { name: p.name, avatarUrl: p.avatarUrl },
    }));
    const room: SoulLoungeRoom = {
      schemaVersion: LOUNGE_SCHEMA_VERSION,
      id: makeRoomId(),
      title: title.trim() || picks.map((p) => p.name).filter(Boolean).join(', ').slice(0, 80) || i18n.t.lounge.untitled,
      topic: topic.trim() || undefined,
      participants,
      settings: {
        ...defaultRoomSettings(),
        localOnly,
        replyStyle: { maxSentences: Math.max(1, Math.min(6, Math.round(extras?.maxSentences ?? 3))) },
        roomStyle: extras?.roomStyle?.trim() || undefined,
        rules: extras?.rules?.trim() || undefined,
        temperature: extras?.temperature !== undefined && Number.isFinite(Number(extras.temperature)) ? Number(extras.temperature) : undefined,
      },
      createdAt: now,
      updatedAt: now,
    };
    const created = (await createLoungeRoom(room)) as SoulLoungeRoom;
    await this.refreshRooms();
    await this.openRoom(created.id);
    return created;
  }

  async persistRoom() {
    if (!this.room) return;
    this.room.updatedAt = Date.now();
    await saveLoungeRoom(this.room);
    await this.refreshRooms();
  }

  async clearRoomHistory(): Promise<void> {
    if (!this.room) return;
    const roomId = this.room.id;
    this.stopTurn();
    await clearLoungeHistory(roomId);
    this.messages = [];
    this.recalcTokens();
    try { await clearLoungeSummaries(roomId); } catch {}
  }

  async deleteRoom(roomId: string) {
    await deleteLoungeRoom(roomId);
    if (this.room?.id === roomId) this.closeRoom();
    try {
      const { dropLoungeSummaryCache } = await import('./lounge-summary');
      dropLoungeSummaryCache(roomId);
    } catch {}
    await this.refreshRooms();
  }

  async pushMessage(msg: LoungeMessage) {
    this.messages = [...this.messages, msg];
    try {
      await appendLoungeMessage(msg.roomId, msg);
    } catch (e) {
      console.warn('[lounge] append failed', e);
    }
    this.recalcTokens();
  }

  newUserMessage(text: string, visibleTo?: string[]): LoungeMessage {
    const roomId = this.room!.id;
    return {
      id: makeMessageId(),
      roomId,
      turnId: makeTurnId(),
      kind: 'say',
      senderId: 'user',
      senderAlias: this.userAlias,
      senderType: 'user',
      senderSnapshot: { name: this.userAlias, avatarUrl: compactAvatarUrl(this.userAvatar) },
      content: text,
      visibleTo: visibleTo?.length ? visibleTo : undefined,
      status: 'done',
      timestamp: Date.now(),
    };
  }

  async toggleMuteParticipant(characterId: string): Promise<void> {
    if (!this.room) return;
    const now = Date.now();
    this.room = {
      ...this.room,
      participants: this.room.participants.map((p) => {
        if (p.characterId !== characterId) return p;
        if (!p.muted) {
          return { ...p, muted: true, mutedSince: now };
        }
        const windows = [...(p.missedWindows || [])];
        if (p.mutedSince) windows.push({ from: p.mutedSince, to: now });
        return { ...p, muted: false, mutedSince: undefined, missedWindows: windows.slice(-20) };
      }),
    };
    await this.persistRoom();
  }

  async refreshRelations(): Promise<LoungeRelation[]> {
    if (!this.room) return [];
    const r = this.room;
    const say = this.messages.filter((m) => m.kind === 'say' && !(m as any).stale && !(m as any).error && !m.visibleTo?.length).slice(-30);
    if (say.length < 4) return r.relations || [];
    const { sendSummary } = await import('./api/chat-client');
    const snap = buildLoungeSnapshot(r, r.participants[0]?.characterId || '');
    const transcript = say.map((m) => `[${m.senderAlias}]: ${(m.content || '').slice(0, 220)}`).join('\n').slice(0, 4500);
    const aliases = r.participants.map((p) => p.alias).join(', ');
    const ctrl = new AbortController();
    const timer = setTimeout(() => { try { ctrl.abort(); } catch {} }, 45000);
    try {
      const raw = await sendSummary(
        [{ role: 'user', content: `Analyze the group chat between participants (${aliases}). Return ONLY a JSON array of directed character-to-character relations: [{"fromAlias":"...","toAlias":"...","sentiment":"warm|neutral|tense|rival|curious","note":"short <=12 words"}]. Max 8 entries. Chat:\n${transcript}` }],
        snap.snapshot,
        ctrl.signal as any,
        { maxTokens: 500, temperature: 0.2 },
      );
      const match = /\[[\s\S]*\]/.exec(raw || '');
      if (!match) return r.relations || [];
      const arr = JSON.parse(match[0]);
      if (!Array.isArray(arr)) return r.relations || [];
      const validSentiments = new Set<LoungeRelationSentiment>(['warm', 'neutral', 'tense', 'rival', 'curious']);
      const known = new Set(r.participants.map((p) => p.alias));
      const next: LoungeRelation[] = [];
      for (const item of arr) {
        const fromAlias = String(item?.fromAlias || '').trim();
        const toAlias = String(item?.toAlias || '').trim();
        const sentiment = String(item?.sentiment || 'neutral').trim() as LoungeRelationSentiment;
        const note = String(item?.note || '').trim().slice(0, 120);
        if (!known.has(fromAlias) || !known.has(toAlias) || fromAlias === toAlias) continue;
        next.push({
          fromAlias,
          toAlias,
          sentiment: validSentiments.has(sentiment) ? sentiment : 'neutral',
          note,
          updatedAt: Date.now(),
        });
      }
      if (next.length) {
        this.room = { ...r, relations: next };
        await this.persistRoom();
      }
      return this.room?.relations || [];
    } catch {
      return r.relations || [];
    } finally {
      clearTimeout(timer);
    }
  }

  newSystemMessage(text: string): LoungeMessage {
    const roomId = this.room!.id;
    const sys = 'System';
    return {
      id: makeMessageId(),
      roomId,
      turnId: makeTurnId(),
      kind: 'system',
      senderId: 'user',
      senderAlias: sys,
      senderType: 'user',
      senderSnapshot: { name: sys },
      content: text,
      status: 'done',
      timestamp: Date.now(),
    };
  }

  recalcTokens() {
    const now = Date.now();
    const hourAgo = now - 3600000;
    let n = 0;
    let hFallback = 0;
    for (const m of this.messages) {
      const t = Math.ceil((m.content || '').length / 4);
      n += t;
      if ((m.timestamp || 0) > hourAgo) hFallback += t;
    }
    this.hourlyTokenEvents = this.hourlyTokenEvents.filter((ev) => ev.ts > hourAgo);
    const hActual = this.hourlyTokenEvents.reduce((acc, ev) => acc + ev.tokens, 0);
    this.tokensUsed = n;
    this.tokensHour = Math.max(hFallback, hActual);
  }

  markSpeaking(alias: string | null) {
    this.speakingAlias = alias;
  }
}

export const loungeStore = new LoungeStore();
