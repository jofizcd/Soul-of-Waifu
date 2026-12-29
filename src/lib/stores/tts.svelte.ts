import { speechForm } from '../sowlive/voice';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { ttsSpeak, ttsSpeakChunk, ttsConcatChunks, ttsStop, ttsDeleteMessageAudio, setMessageExtra, isTauri } from '../ipc';
import { sow_toast } from './toast.svelte';
import { settingsStore } from './settings.svelte';
import { i18n } from '../i18n/translations.svelte';
import { ttsRuntimeRu, ttsRuntimeEn } from '../i18n/tts-runtime';
import { appLogger } from '../utils/logger';
import { stripReasoningForPrompt } from '../utils/reasoning-tags';
import { splitTtsChunks, livePhrases } from '../utils/tts-chunks';
import { analyzeEnvelope } from '../sowlive/voice';
import type { SpeakParams } from '../utils/tts-model-registry';
export type TtsVoicingMode =
  | 'Voice Everything'
  | 'Voice Only Quotes'
  | 'Voice Dialogue Lines'
  | 'Ignore Asterisks'
  | 'Voice Outside Quotes'
  | 'Custom Regex'
  | 'Custom Regex (Keep)';
const QUOTED_SPAN_RE =
  /«([^»\n]+)»|(?<![\w])["“]([^"”\n]+)["”](?![\w])|(?<!\w)'([^'\n]+)'(?!\w)/g;


function extractQuotedSpans(text: string): string[] {
  const out: string[] = [];
  QUOTED_SPAN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = QUOTED_SPAN_RE.exec(text)) !== null) {
    const s = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (s) out.push(s);
    if (m[0].length === 0) QUOTED_SPAN_RE.lastIndex += 1;
  }
  return out;
}


function dashLineBody(line: string): string | null {
  const m = /^\s*[—–-]\s+([\s\S]*)$/.exec(line);
  if (!m) return null;
  const body = m[1].trim();
  return body ? body : null;
}

function collapseSpaces(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

export function filterVoicingText(
  raw: string,
  mode: TtsVoicingMode | string,
  customRegex?: string,
): string {
  let text = (raw || '').trim();
  if (!text) return '';
  text = stripReasoningForPrompt(text).replace(/<state_update>[\s\S]*?(<\/state_update>|$)/gi, ' ');
  switch (mode) {
    case 'Voice Only Quotes': {
      return collapseSpaces(extractQuotedSpans(text).join(' '));
    }
    case 'Voice Dialogue Lines': {
      const parts: string[] = [];
      for (const line of text.split('\n')) {
        const t = line.trim();
        if (!t) continue;
        const body = dashLineBody(t);
        if (body !== null) {
          const spans = extractQuotedSpans(body);
          parts.push(...(spans.length > 0 ? spans : [body]));
        } else {
          parts.push(...extractQuotedSpans(t));
        }
      }
      return collapseSpaces(parts.join(' '));
    }
    case 'Ignore Asterisks':
      text = text.replace(/\*\*(.+?)\*\*/g, '$1');
      text = text.replace(/\*[^*\n]+\*/g, ' ');
      break;
    case 'Voice Outside Quotes':
      QUOTED_SPAN_RE.lastIndex = 0;
      text = text.replace(QUOTED_SPAN_RE, ' ');
      break;
    case 'Custom Regex': {
      if (customRegex?.trim()) {
        try {
          text = text.replace(new RegExp(customRegex, 'gi'), ' ');
          break;
        } catch {}
      }
      break;
    }
    case 'Custom Regex (Keep)': {
      if (customRegex?.trim()) {
        try {
          const rx = new RegExp(customRegex, 'gi');
          const hits: string[] = [];
          let m: RegExpExecArray | null;
          while ((m = rx.exec(text)) !== null) {
            if (m[0]) hits.push(m[0]);
            if (m[0].length === 0) rx.lastIndex += 1;
          }
          return collapseSpaces(hits.join(' '));
        } catch {}
      }
      break;
    }
    case 'Voice Everything':
    default:
      text = text.replace(/\*/g, '').replace(/[()]/g, ' ');
      break;
  }
  return text.replace(/\s+/g, ' ').trim();
}

function pickVoice(voiceType?: string, langHint = 'ru-RU'): SpeechSynthesisVoice | null {
  try {
    const synth = window.speechSynthesis;
    const voices = synth.getVoices();
    if (!voices.length) return null;
    const tokens = (voiceType || '').toLowerCase().split(/[-_\s]+/).filter(Boolean);
    const scored = voices.map((v) => {
      const hay = `${v.name} ${v.lang}`.toLowerCase();
      let score = 0;
      for (const t of tokens) if (t.length > 2 && hay.includes(t)) score += 2;
      if (v.lang?.toLowerCase().startsWith(langHint.slice(0, 2).toLowerCase())) score += 1;
      if (/neural|natural/i.test(v.name)) score += 0.5;
      return { v, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored[0]?.score ? scored[0].v : voices.find((v) => v.lang?.startsWith(langHint.slice(0, 2))) || voices[0];
  } catch {
    return null;
  }
}

import type { SpeechTrace, preparePhrase } from '../utils/companion-audio';
export interface SpeakOpts {
  trace?:SpeechTrace;
  prepared?:ReturnType<typeof preparePhrase>;
  voiceType?: string;
  mode?: string;
  customRegex?: string;
  langHint?: string;

  volume?: number;

  speak?: SpeakParams;

  persist?: boolean;
}

function clampVolume(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return 100;
  return Math.min(100, Math.max(0, n));
}


const TTS_STREAM_MAX_CHUNKS = 150;
const TTS_STREAM_QUOTE_MODES: ReadonlySet<string> = new Set(['Voice Only Quotes', 'Voice Dialogue Lines']);
const TTS_STREAM_STATE_RE = /<state_update>[\s\S]*?(<\/state_update>|$)/gi;
const TTS_STREAM_THINK_BLOCK_RE = /<(think|thinking|reasoning|analysis|scratchpad)[^>]*>[\s\S]*?<\/(think|thinking|reasoning|analysis|scratchpad)>|\[Thinking:[^\]\n]*\]/gi;
const TTS_STREAM_THINK_OPEN_RE = /<(think|thinking|reasoning|analysis|scratchpad)[^>]*>|\[Thinking:/gi;
const TTS_STREAM_THINK_CLOSE_RE = /<\/(think|thinking|reasoning|analysis|scratchpad)>|\]/g;

function liveVoicableText(raw: string): string {
  let t = (raw || '').replace(TTS_STREAM_STATE_RE, ' ');
  t = t.replace(TTS_STREAM_THINK_BLOCK_RE, ' ');
  let cut = t.length;
  const lt = t.lastIndexOf('<');
  if (lt >= 0 && t.indexOf('>', lt) === -1) cut = Math.min(cut, lt);
  const lb = t.lastIndexOf('[');
  if (lb >= 0 && t.indexOf(']', lb) === -1 && /^\[\w*:?\s*\w*$/.test(t.slice(lb))) cut = Math.min(cut, lb);
  TTS_STREAM_THINK_OPEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  let lastOpen = -1;
  while ((m = TTS_STREAM_THINK_OPEN_RE.exec(t)) !== null) {
    lastOpen = m.index;
    if (m[0].length === 0) TTS_STREAM_THINK_OPEN_RE.lastIndex++;
  }
  if (lastOpen >= 0) {
    TTS_STREAM_THINK_CLOSE_RE.lastIndex = 0;
    if (!TTS_STREAM_THINK_CLOSE_RE.test(t.slice(lastOpen))) cut = Math.min(cut, lastOpen);
  }
  return t.slice(0, cut);
}

function liveCommonPrefix(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  return i;
}

class TtsStore {
  speakingMessageId = $state<string | null>(null);

  synthesizingMessageId = $state<string | null>(null);

  pausedMessageId = $state<string | null>(null);

  private speakEpoch = 0;

  mouthLevel = $state(0);
  mouthVowel = $state(0);

  lipSyncLive = $state(false);
  private lipRaf = 0;
  private lipEl: HTMLAudioElement | null = null;
  private lipPath: string | null = null;
  private lipEnv: { open: Float32Array; vowel: Float32Array } | null = null;
  private lipCache = new Map<string, { open: Float32Array; vowel: Float32Array }>();
  private static readonly LIP_FPS = 50;
  private liveMessageId: string | null = null;
  private liveEpoch = 0;
  private pcmId = '';
  private pcmTimer?: ReturnType<typeof setInterval>;
  onSpokenPart?: (text:string)=>void;
  private pcmParts:{text:string;delay:number}[]=[];
  private pcmTick=0;
  private pcmAudible = false;
  private settleLive?: () => void;

  duckForSpeech(): () => void {
    const pcm = this.pcmId;
    const audio = this.audio;
    const volume = audio?.volume ?? 1;
    if (audio) audio.volume = volume * 0.22;
    const lowered = pcm ? this.pcmControl('duck').catch(() => null) : null;
    return () => {
      if (audio && this.audio === audio) audio.volume = volume;
      if (lowered) void lowered.then(() => {
        if (this.pcmId === pcm) void this.pcmControl('restore').catch(() => {});
      });
    };
  }

  private pcmControl(action: string) {
    return invoke<{active:boolean;level:number;voice_hz?:number;played:number;queued_ms:number;gaps:number;first_ms:number}>(
      'voice_control', { id:this.pcmId, action });
  }

  private releasePcm() {
    clearInterval(this.pcmTimer);
    this.pcmTimer = undefined;
    if (this.pcmId) void this.pcmControl('cancel').catch(() => {});
    this.pcmId = '';
    this.pcmParts=[];
    this.pcmAudible = false;
    this.stopLipSync();
  }

  private async beginPcm(epoch: number) {
    const id = crypto.randomUUID();
    try {
      this.liveOpts?.trace?.mark('pcmSession');
      await invoke('voice_begin', {id, device: settingsStore.system.audioOutputDevice || 'default', volume:this.liveVolume / 100});
      if (epoch !== this.liveEpoch) {
        void invoke('voice_control', { id, action:'cancel' }).catch(() => {});
        return;
      }
      this.pcmId = id;
      this.pcmParts=[];
      this.pcmTick=performance.now();
      if (this.pausedMessageId === this.liveMessageId) void this.pcmControl('pause').catch(() => {});
      let pending = false;
      this.pcmTimer = setInterval(async () => {
        if (pending || this.pcmId !== id) return;
        pending = true;
        try {
          const frame = await this.pcmControl('status');
          if (this.pcmId !== id) return;
          const tick=performance.now();
          if(this.onSpokenPart&&frame.active&&frame.played){
            for(const cue of this.pcmParts)cue.delay-=tick-this.pcmTick;
            while(this.pcmParts.length&&this.pcmParts[0].delay<=0)this.onSpokenPart(this.pcmParts.shift()!.text);
          }
          this.pcmTick=tick;
          this.pcmAudible = frame.active;
          if (frame.played) this.livePlayDone = 1;
          if(frame.level>.001)this.liveOpts?.trace?.mark('signal');
          this.lipSyncLive = frame.active;
          this.mouthLevel = frame.active ? Math.min(1, Math.sqrt(frame.level)*1.5) : 0;
          this.mouthVowel = frame.active ? speechForm(frame.voice_hz ?? 900, this.mouthLevel) : 0;
        } catch { this.pcmAudible = false; }
        finally { pending = false; }
      }, 40);
    } catch (e) {
      appLogger.warn('tts', 'PCM unavailable, using media player: ' + String(e));
    }
  }

  private checkSettled() {
    if (!this.liveSynthBusy && !this.livePlayBusy && !this.liveSynthQueue.length && !this.liveReadyQueue.length) {
      this.settleLive?.();
      this.settleLive = undefined;
    }
  }
  private liveClosed = true;
  private livePending = '';
  private liveRaw = '';
  private liveSynthQueue: string[] = [];
  private liveReadyQueue: {path:string;text:string}[] = [];
  private liveSynthBusy = false;
  private livePlayBusy = false;
  private liveChunkIndex = 0;
  private liveSynthDone = 0;
  private livePlayDone = 0;
  private lastChunkEnd = 0;
  private liveCharName = '';
  private liveOpts: SpeakOpts | null = null;
  private liveExpand: ((s: string) => string) | null = null;
  private liveVolume = 100;
  private streamedMessageIds = new Set<string>();
  supported = $state<boolean>(typeof window !== 'undefined' && ('speechSynthesis' in window || 'Audio' in window));
  private textCache = new Map<string, string>();
  private audio: HTMLAudioElement | null = null;
  private playbackSequence = 0;
  private cancelPlayback: (() => void) | null = null;
  private lastBackendErrToast = { msg: '', at: 0 };


  private toastBackendError(msg: string): void {
    const short = (msg || 'unknown error').slice(0, 180);
    const now = Date.now();
    if (short === this.lastBackendErrToast.msg && now - this.lastBackendErrToast.at < 60_000) return;
    this.lastBackendErrToast = { msg: short, at: now };
    try {
      const rt = i18n.pick(ttsRuntimeRu, ttsRuntimeEn);
      sow_toast(
        rt.backendFailed(short),
        rt.voiceTitle,
        'warning',
        6000,
      );
    } catch {}
  }

  isSpeaking(id: string): boolean {
    return this.speakingMessageId === id;
  }

  isPaused(id: string): boolean {
    return this.pausedMessageId === id;
  }

  get isAudioAudible(): boolean {
    return this.pcmAudible || (!!this.audio && !this.audio.paused && !this.audio.ended);
  }


  pause(): void {
    if (this.pcmId) void this.pcmControl('pause').catch(() => {});
    try {
      this.audio?.pause();
    } catch {}
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.pause();
    } catch {}
    this.stopLipLoop();
    this.stopFlap();
    this.lipSyncLive = false;
    this.mouthLevel = 0;
    this.mouthVowel = 0;
    if (this.speakingMessageId) {
      this.pausedMessageId = this.speakingMessageId;
      this.speakingMessageId = null;
    }
  }


  async resume(): Promise<boolean> {
    const id = this.pausedMessageId;
    if (!id) return false;
    if (this.pcmId) {
      await this.pcmControl('resume');
      this.speakingMessageId = id;
      this.pausedMessageId = null;
      return true;
    }
    const audio = this.audio;
    try {
      if (audio) {
        this.speakingMessageId = id;
        this.pausedMessageId = null;
        if (this.lipEl) {
          if (this.lipEnv) this.beginLipLoop();
          else if (this.lipPath) this.startLipSync(this.lipEl, this.lipPath);
        }
        this.startFlap();
        await audio.play();
        return this.audio === audio;
      }
    } catch (error) {
      if (this.audio !== audio) return false;
      appLogger.warn('tts', `Audio resume failed: ${String(error)}`);
      this.stopAudio();
      if (this.speakingMessageId === id) this.speakingMessageId = null;
      return false;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.resume();
        this.speakingMessageId = id;
        this.pausedMessageId = null;
        this.startFlap();
        return true;
      }
    } catch {}
    this.pausedMessageId = null;
    return false;
  }

  cacheText(id: string, text: string): void {
    if (text) this.textCache.set(id, text);
  }

  private stopAudio() {
    this.playbackSequence++;
    this.cancelPlayback?.();
    try {
      this.audio?.pause();
    } catch {}
    this.audio = null;
    this.stopLipSync();
  }


  private startLipSync(el: HTMLAudioElement, absPath: string): void {
    this.stopLipLoop();
    this.lipEl = el;
    this.lipPath = absPath;
    this.lipEnv = null;
    const cached = this.lipCache.get(absPath);
    if (cached) {
      this.lipEnv = cached;
      this.beginLipLoop();
      return;
    }
    void this.loadLipEnvelope(absPath)
      .then((env) => {
        if (!env || this.lipEl !== el) return;
        this.lipEnv = env;
        this.beginLipLoop();
      })
      .catch(() => {});
  }

  private async loadLipEnvelope(absPath: string): Promise<{ open: Float32Array; vowel: Float32Array } | null> {
    try {
      const hit = this.lipCache.get(absPath);
      if (hit) return hit;
      if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
      const url =
        absPath.startsWith('data:') ||
        absPath.startsWith('blob:') ||
        absPath.startsWith('http:') ||
        absPath.startsWith('https:') ||
        absPath.startsWith('asset:')
          ? absPath
          : (isTauri() ? convertFileSrc(absPath) : absPath);
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      if (!buf || !buf.byteLength) return null;
      const Ctx =
        (window as any).OfflineAudioContext ||
        (window as any).webkitOfflineAudioContext ||
        (window as any).AudioContext ||
        (window as any).webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx(1, 44100, 44100);
      const audio = await ctx.decodeAudioData(buf.slice(0));
      const ch0 = audio.getChannelData(0);
      const ch1 = audio.numberOfChannels > 1 ? audio.getChannelData(1) : null;
      const mixed = new Float32Array(ch0.length);
      for (let i = 0; i < ch0.length; i++) mixed[i] = (ch0[i] + (ch1 ? ch1[i] : ch0[i])) * 0.5;
      const sr = audio.sampleRate || 44100;
      const { open, vowel } = analyzeEnvelope(mixed, sr, TtsStore.LIP_FPS);
      let peak = 0;
      for (let i = 0; i < open.length; i++) if (open[i] > peak) peak = open[i];
      if (peak < 0.02) return null;
      const env = { open, vowel };
      if (this.lipCache.size > 12) {
        const first = this.lipCache.keys().next();
        if (!first.done) this.lipCache.delete(first.value);
      }
      this.lipCache.set(absPath, env);
      return env;
    } catch {
      return null;
    }
  }

  private beginLipLoop(): void {
    this.stopLipLoop();
    if (!this.lipEl || !this.lipEnv) return;
    this.lipSyncLive = true;
    const tick = () => {
      const el = this.lipEl;
      const env = this.lipEnv;
      if (!el || !env || el.paused || el.ended) {
        this.stopLipLoop();
        this.lipSyncLive = false;
        this.mouthLevel = 0;
        this.mouthVowel = 0;
        return;
      }
      const idx = Math.floor(el.currentTime * TtsStore.LIP_FPS);
      const target = idx >= 0 && idx < env.open.length ? env.open[idx] : 0;
      const vowelTarget = idx >= 0 && idx < env.vowel.length ? env.vowel[idx] : 0;
      const attack = 0.65;
      const decay = 0.22;
      const level =
        this.mouthLevel + (target - this.mouthLevel) * (target > this.mouthLevel ? attack : decay);
      this.mouthLevel = Math.max(0, Math.min(1, level));
      this.mouthVowel = Math.max(-1, Math.min(1, this.mouthVowel + (vowelTarget - this.mouthVowel) * 0.4));
      this.lipRaf = requestAnimationFrame(tick);
    };
    this.lipRaf = requestAnimationFrame(tick);
  }


  private stopLipLoop(): void {
    try {
      if (this.lipRaf) cancelAnimationFrame(this.lipRaf);
    } catch {}
    this.lipRaf = 0;
  }


  private flapTimer: ReturnType<typeof setInterval> | null = null;
  private flapPhase = 0;

  private startFlap(): void {
    this.stopFlap();
    this.flapPhase = 0;
    this.flapTimer = setInterval(() => {
      if (!this.speakingMessageId || this.lipSyncLive) {
        if (!this.speakingMessageId) {
          this.mouthLevel = 0;
          this.mouthVowel = 0;
          this.stopFlap();
        }
        return;
      }
      this.flapPhase += 0.45;
      const wave = Math.abs(Math.sin(this.flapPhase)) * 0.45 + Math.abs(Math.sin(this.flapPhase * 1.7)) * 0.35;
      this.mouthLevel = Math.min(1, 0.2 + wave);
      this.mouthVowel = Math.sin(this.flapPhase * 0.7) * 0.5;
    }, 60);
  }

  private stopFlap(): void {
    try {
      if (this.flapTimer) clearInterval(this.flapTimer);
    } catch {}
    this.flapTimer = null;
  }

  private stopLipSync(): void {
    this.stopLipLoop();
    this.stopFlap();
    this.lipEl = null;
    this.lipPath = null;
    this.lipEnv = null;
    this.lipSyncLive = false;
    this.mouthLevel = 0;
    this.mouthVowel = 0;
  }


  playFile(messageId: string, absPath: string, volumePct: unknown = 100): Promise<boolean> {
    this.cancelLiveStream();
    return this.playChunkFile(messageId, absPath, volumePct);
  }

  private async playChunkFile(messageId: string, absPath: string, volumePct: unknown = 100, keepSpeaking = false,part=''): Promise<boolean> {
    if (!keepSpeaking) {
      this.speakEpoch++;
      this.browserEpoch++;
    }
    this.stopAudio();
    const sequence = this.playbackSequence;
    const passthrough = absPath.startsWith('data:') || absPath.startsWith('blob:');
    let url = absPath;
    let blobUrl: string | undefined;
    try {
      if (!passthrough) url = convertFileSrc(absPath);
      if (!passthrough && document.documentElement.dataset.platform === 'linux') {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Audio fetch failed (HTTP ${response.status})`);
        const wav = await response.arrayBuffer();
        if (sequence !== this.playbackSequence) return false;
        blobUrl = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
        url = blobUrl;
      }
    } catch (error) {
      if (sequence === this.playbackSequence) appLogger.warn('tts', `Audio loading failed: ${String(error)}`);
      return false;
    }
    return new Promise((resolve) => {
      const releaseUrl = () => {
        if (blobUrl) {
          URL.revokeObjectURL(blobUrl);
          blobUrl = undefined;
        }
      };
      try {
        const el = keepSpeaking && this.preloaded?.path === absPath && !this.preloaded.audio.error
          ? this.preloaded.audio : new Audio(url);
        if (keepSpeaking) {
          this.preloaded = null;
          this.preloadNext();
        }
        el.volume = clampVolume(volumePct) / 100;
        this.audio = el;
        el.addEventListener('playing',()=>{
          if(this.audio===el)this.onSpokenPart?.(part||this.textCache.get(messageId)||'');
        },{once:true});


        const finish = (played: boolean) => {
          if (this.audio !== el) return;
          this.audio = null;
          this.cancelPlayback = null;
          el.onended = null;
          el.onerror = null;
          releaseUrl();
          if (!keepSpeaking && this.speakingMessageId === messageId) this.speakingMessageId = null;
          if (this.pausedMessageId === messageId) this.pausedMessageId = null;
          this.stopLipSync();
          resolve(played);
        };
        this.cancelPlayback = () => {
          el.pause();
          finish(false);
        };
        el.onended = () => finish(true);
        const fail = (error: unknown) => {
          if (this.audio !== el) return;
          appLogger.warn('tts', `Audio playback failed: ${String(error)}`);
          finish(false);
        };
        el.onerror = () => fail(el.error?.message || `Media error ${el.error?.code}`);
        void settingsStore.applyAudioOutput(el);
        this.speakingMessageId = messageId;
        if (this.pausedMessageId === messageId) this.pausedMessageId = null;
        this.startLipSync(el, absPath);
        this.startFlap();
        void el.play().then(()=>{if(this.liveMessageId===messageId)this.liveOpts?.trace?.mark('filePlayback')}).catch((error) => {
          if (!el.paused || (error as Error)?.name !== 'AbortError' || this.pausedMessageId !== messageId) fail(error);
        });
      } catch (error) {
        this.cancelPlayback?.();
        releaseUrl();
        appLogger.warn('tts', `Audio playback failed: ${String(error)}`);
        resolve(false);
      }
    });
  }


  private browserEpoch = 0;

  private speakBrowser(messageId: string, filtered: string, opts: SpeakOpts): boolean {
    try {
      if (!('speechSynthesis' in window)) return false;
      const synth = window.speechSynthesis;
      synth.cancel();
      const parts = splitTtsChunks(filtered, 450);
      if (!parts.length) return false;
      const myEpoch = ++this.browserEpoch;
      this.speakingMessageId = messageId;
      const speakNext = (idx: number): void => {
        if (myEpoch !== this.browserEpoch || this.speakingMessageId !== messageId) return;
        if (idx >= parts.length) {
          if (this.speakingMessageId === messageId) this.speakingMessageId = null;
          return;
        }
        const utter = new SpeechSynthesisUtterance(parts[idx]);
        const voice = pickVoice(opts.voiceType, opts.langHint);
        if (voice) utter.voice = voice;
        utter.lang = voice?.lang || opts.langHint || 'ru-RU';
        utter.rate = 1.0;
        utter.onstart=()=>{if(myEpoch===this.browserEpoch)this.onSpokenPart?.(parts[idx])};
        utter.onend = () => speakNext(idx + 1);
        utter.onerror = () => { if (this.speakingMessageId === messageId) this.speakingMessageId = null; };
        synth.speak(utter);
      };
      speakNext(0);
      this.startFlap();
      return true;
    } catch {
      this.speakingMessageId = null;
      return false;
    }
  }


  async speakMessage(
    charName: string,
    messageId: string,
    rawText: string,
    opts: SpeakOpts = {},
  ): Promise<string | null> {
    let filtered = filterVoicingText(rawText, (opts.mode as TtsVoicingMode) || 'Voice Everything', opts.customRegex);
    if (!filtered) return null;
    const extraChunks = (opts.speak?.extra ?? {}) as Record<string, unknown>;
    const extraNum = (key: string, fallback: number, min: number, max: number): number => {
      const raw = extraChunks[key];
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, Math.floor(n)));
    };
    const capLimit = extraNum('chunk_limit', 900, 100, 2000);
    const capMax = extraNum('max_chunks', 60, 1, 60);
    const capChars = capMax * capLimit;
    if ([...filtered].length > capChars) {
      const parts = splitTtsChunks(filtered, capLimit);
      let acc = '';
      for (const part of parts) {
        if ([...acc].length + [...part].length + 1 > capChars) break;
        acc = acc ? acc + ' ' + part : part;
      }
      filtered = acc || [...filtered].slice(0, capChars).join('');
      try {
        sow_toast(
          i18n.t.modalVoice.toasts.textTruncated.replace('{chars}', String([...filtered].length)),
          i18n.t.modalVoice.toasts.ttsSettingsTitle,
          'warning',
          6000,
        );
      } catch {}
    }
    this.cancelLiveStream();
    this.cacheText(messageId, filtered);
    this.stopAudio();
    this.browserEpoch++;
    this.pausedMessageId = null;
    const volume = clampVolume(opts.volume);
    const myEpoch = ++this.speakEpoch;

    const engine = opts.speak?.engine || 'Nothing';
    if (isTauri() && engine !== 'Nothing') {
      if((filtered.length>36 || opts.persist===false) && this.beginLiveStream(charName,messageId,{...opts,mode:'Voice Everything'},s=>s)){
        this.livePending=filtered;
        this.liveRaw=filtered;
        const epoch=this.liveEpoch;
        const merged=await this.finishLiveStream({concat:opts.persist!==false});
        if(epoch!==this.liveEpoch)return null;
        this.streamedMessageIds.delete(messageId);
        if(merged && opts.persist!==false){
          try { await setMessageExtra(charName,messageId,'tts_audio',[merged]); } catch {}
        }
        return merged || (opts.persist===false && this.livePlayDone>0?'spoken:'+messageId:null);
      }
      const voiceName = opts.speak?.voice || opts.voiceType || '(default)';
      appLogger.info('tts', `Speak started (engine ${engine}, voice ${voiceName}, ${filtered.length} chars).`);
      this.synthesizingMessageId = messageId;
      try {
        const res = await ttsSpeak(filtered, charName, messageId, {
          engine,
          voice: opts.speak?.voice || opts.voiceType || '',
          extra: (opts.speak?.extra || {}) as Record<string, unknown>,
        });
        if (myEpoch !== this.speakEpoch) {
          if (this.synthesizingMessageId === messageId) this.synthesizingMessageId = null;
          return null;
        }
        const wav = res?.audio_path;
        if (res?.success && wav) {
          if (opts.persist !== false) {
            try {
              await setMessageExtra(charName, messageId, 'tts_audio', [wav]);
            } catch {}
          }
          if (myEpoch !== this.speakEpoch) {
            if (this.synthesizingMessageId === messageId) this.synthesizingMessageId = null;
            return null;
          }
          this.synthesizingMessageId = null;
          const played = await this.playFile(messageId, wav, volume);
          return played ? wav : null;
        }
        const failMsg = res?.message || 'empty response';
        console.warn('[TtsStore] backend synthesis failed, browser fallback:', failMsg);
        if (myEpoch === this.speakEpoch) this.toastBackendError(failMsg);
      } catch (err) {
        const failMsg = err instanceof Error ? err.message : String(err);
        console.warn('[TtsStore] backend synthesis error, browser fallback:', err);
        if (myEpoch === this.speakEpoch) this.toastBackendError(failMsg);
      }
      this.synthesizingMessageId = null;
      if (opts.speak?.extra?.rvc_strict || ['Piper','Supertonic','Kokoro','Pocket TTS','Fish Audio'].includes(engine)) return null;
      return this.speakBrowser(messageId, filtered, opts) ? `spoken:${Date.now()}` : null;
    }
    if (!isTauri()) {
      return this.speakBrowser(messageId, filtered, opts) ? `spoken:${Date.now()}` : null;
    }
    return null;
  }

  async replayMessage(
    charName: string,
    messageId: string,
    fallbackText?: string,
    opts: SpeakOpts = {},
  ): Promise<string | null> {
    const cached = this.textCache.get(messageId) || fallbackText || '';
    if (!cached) return null;
    return this.speakMessage(charName, messageId, cached, opts);
  }

  beginLiveStream(
    charName: string,
    messageId: string,
    opts: SpeakOpts,
    expand: (s: string) => string,
  ): boolean {
    if (!isTauri()) return false;
    const engine = opts.speak?.engine || 'Nothing';
    if (engine === 'Nothing') return false;
    const mode = (opts.mode as TtsVoicingMode) || 'Voice Everything';
    if (TTS_STREAM_QUOTE_MODES.has(String(mode)) || mode === 'Voice Outside Quotes' || mode.startsWith('Custom Regex')) return false;
    this.cancelLiveStream();
    this.stopAudio();
    this.speakEpoch++;
    this.liveEpoch++;
    this.liveMessageId = messageId;
    this.liveClosed = false;
    this.livePending = '';
    this.liveRaw = '';
    this.liveSynthQueue = [];
    this.liveReadyQueue = [];
    this.preloaded = null;
    this.liveSynthBusy = false;
    this.livePlayBusy = false;
    this.liveChunkIndex = 0;
    this.liveSynthDone = 0;
    this.livePlayDone = 0;
    this.liveCharName = charName;
    this.liveOpts = opts;
    this.liveExpand = expand;
    this.lastChunkEnd = 0;
    this.liveVolume = clampVolume(opts.volume);
    this.synthesizingMessageId = messageId;
    this.speakingMessageId = messageId;
    this.streamedMessageIds.add(messageId);
    appLogger.info('tts', `Live stream started (engine ${engine}, message ${messageId}).`);
    return true;
  }

  isLiveStreamed(messageId: string): boolean {
    return this.streamedMessageIds.has(messageId);
  }

  ownsLiveStream(id:string): boolean { return this.liveMessageId === id; }

  get awaitingFirstSound(): boolean {
    return !!this.liveMessageId && !this.livePlayDone && !this.pcmAudible && !this.livePlayBusy;
  }

  hasLiveAudio(): boolean {
    return this.livePlayDone > 0;
  }

  pushLiveText(full: string): void {
    if (!this.liveMessageId || this.liveClosed) return;
    let expanded = full || '';
    if (this.liveExpand) {
      try {
        expanded = this.liveExpand(expanded);
      } catch {
        expanded = full || '';
      }
    }
    let raw = liveVoicableText(expanded);
    if (this.liveOpts?.mode === 'Ignore Asterisks') {
      raw = raw.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*[^*\n]*(?:\*|$)/g,' ');
    }
    raw = raw.replace(/\x60\x60\x60[\s\S]*?(?:\x60\x60\x60|$)/g, ' ')
      .replace(/<(tool_call|function_call|tool_result|scenario_proposal)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,' ')
      .replace(/\[([^\]]+)\]\([^)]*(?:\)|$)/g,'$1');
    if (!raw.trim()) return;
    const committed = this.liveRaw.length - this.livePending.length;
    const common = liveCommonPrefix(this.liveRaw, raw);
    if (common < committed) {
      const last = this.liveRaw.slice(0, committed).trimEnd().slice(-28);
      const anchor = last && raw.indexOf(last, Math.max(0, common - last.length));
      const cut = typeof anchor === 'number' && anchor >= 0 ? anchor + last.length : Math.min(committed,raw.length);
      this.livePending = raw.slice(cut);
    } else {
      this.livePending = raw.slice(committed);
    }
    this.liveRaw = raw;
    this.flushLivePending(false);
  }

  private flushLivePending(final: boolean): void {
    if (!this.livePending) return;
    const { ready, tail } = livePhrases(this.livePending, final,120,this.liveChunkIndex===0?36:120);
    this.livePending = tail;
    for (const piece of ready) this.enqueueLiveSegment(piece);
  }

  private enqueueLiveSegment(segment: string): void {
    if (!segment.trim()) return;
    if (this.liveSynthQueue.length >= TTS_STREAM_MAX_CHUNKS) {
      this.liveSynthQueue[this.liveSynthQueue.length - 1] += ' ' + segment;
      return;
    }
    this.liveSynthQueue.push(segment);
    void this.runLiveSynth();
  }

  private async runLiveSynth(): Promise<void> {
    if (this.liveSynthBusy) return;
    this.liveSynthBusy = true;
    const epoch = this.liveEpoch;
    try {
      while (this.liveSynthQueue.length > 0) {
        if (epoch !== this.liveEpoch || !this.liveMessageId) break;
        const segment = this.liveSynthQueue.shift()!;
        const index = this.liveChunkIndex++;
        if (index === 0 && settingsStore?.system?.voiceConfig?.native && typeof window !== 'undefined') {
          await this.beginPcm(epoch);
          if (epoch !== this.liveEpoch) break;
        }
        const path = await this.synthesizeLiveSegment(segment, index, epoch);
        if (epoch !== this.liveEpoch || !this.liveMessageId) break;
        if (!path) continue;
        this.liveSynthDone++;
        if (this.pcmId) continue;
        this.liveReadyQueue.push({path,text:segment});
        if (this.livePlayBusy && this.liveReadyQueue.length === 1) this.preloadNext();
        void this.runLivePlay();
      }
    } catch (err) {
      appLogger.warn('tts', `live synth loop failed: ${String((err as Error)?.message || err)}`);
    } finally {
      if (epoch !== this.liveEpoch) return;
      this.liveSynthBusy = false;
      if (this.liveSynthQueue.length > 0) void this.runLiveSynth();
      this.checkSettled();
    }
  }

  private preloaded: { path: string; audio: HTMLAudioElement } | null = null;

  private preloadNext(): void {
    const path = this.liveReadyQueue[0]?.path;
    if (!path || typeof Audio === 'undefined' || document.documentElement.dataset.platform === 'linux') return;
    try {
      const audio = new Audio(convertFileSrc(path));
      audio.preload = 'auto';
      this.preloaded = { path, audio };
    } catch {
      this.preloaded = null;
    }
  }

  private async runLivePlay(): Promise<void> {
    if (this.livePlayBusy) return;
    this.livePlayBusy = true;
    const epoch = this.liveEpoch;
    try {
      while (this.liveReadyQueue.length > 0) {
        if (epoch !== this.liveEpoch || !this.liveMessageId) break;
        const {path,text} = this.liveReadyQueue.shift()!;
        if (epoch !== this.liveEpoch || !this.liveMessageId) break;
        if (this.lastChunkEnd) {
          appLogger.info('tts', `Queue wait after playback: ${Math.round(performance.now() - this.lastChunkEnd)} ms.`);
        }
        const played = await this.playChunkFile(this.liveMessageId, path, this.liveVolume, true,text);
        if (epoch !== this.liveEpoch) break;
        if (played) {
          this.livePlayDone++;
          this.lastChunkEnd = performance.now();
        }
      }
    } catch (err) {
      appLogger.warn('tts', `live play loop failed: ${String((err as Error)?.message || err)}`);
    } finally {
      if (epoch !== this.liveEpoch) return;
      this.livePlayBusy = false;
      if (this.liveReadyQueue.length > 0) void this.runLivePlay();
      this.checkSettled();
    }
  }

  private async synthesizeLiveSegment(segment: string, index: number, epoch: number): Promise<string | null> {
    const opts = this.liveOpts;
    const charName = this.liveCharName;
    const messageId = this.liveMessageId;
    if (!opts || !messageId) return null;
    const engine = opts.speak?.engine || 'Nothing';
    const voiceName = opts.speak?.voice || opts.voiceType || '(default)';
    let cue:{text:string;delay:number}|undefined;
    try {
      const start = performance.now();
      const prepared=index===0?await opts.prepared?.consume(segment,opts.speak):undefined;
      if(epoch!==this.liveEpoch)return null;
      opts.trace?.mark('synth');
      cue=this.pcmId&&this.onSpokenPart?{text:segment,delay:index?Infinity:0}:undefined;
      if(cue){
        this.pcmParts.push(cue);
        const part=cue;
        if(index)void this.pcmControl('status').then(status=>{part.delay=status.queued_ms},()=>{part.delay=0});
      }
      const res = await ttsSpeakChunk(segment, charName, messageId, index, {
        engine,
        voice: opts.speak?.voice || opts.voiceType || '',
        extra: {
          ...opts.speak?.extra,
          ...(opts.speak?.extra?.chunk_pause_ms==null ? {chunk_pause_ms:0} : {}),
          ...(prepared?{prepared_id:prepared}:{}),
          ...(opts.trace || engine==='Fish Audio'?{companion_live:true}:{}),
          ...(this.pcmId ? { pcm_session:this.pcmId, ephemeral:opts.persist === false } : {}),
        },
      });
      if (epoch !== this.liveEpoch) return null;
      opts.trace?.mark('chunkReady');
      if (!res?.success || (!this.pcmId && !res.audio_path)){
        if(cue)this.pcmParts=this.pcmParts.filter(c=>c!==cue);
        return null;
      }
      appLogger.info('tts', `Live chunk ${index} ready in ${Math.round(performance.now() - start)} ms (engine ${engine}, voice ${voiceName}, ${segment.length} chars).`);
      return res.audio_path || this.pcmId;
    } catch (err) {
      if(cue)this.pcmParts=this.pcmParts.filter(c=>c!==cue);
      if (epoch === this.liveEpoch) {
        this.toastBackendError(String((err as Error)?.message || err));
        if (opts.speak?.extra?.rvc_strict) this.cancelLiveStream();
        appLogger.warn('tts', `live chunk failed: ${String((err as Error)?.message || err)}`);
      }
      return null;
    }
  }

  async finishLiveStream(options: { concat?: boolean } = {}): Promise<string | null> {
    const id = this.liveMessageId;
    if (!id) return null;
    const epoch = this.liveEpoch;
    const charName = this.liveCharName;
    this.flushLivePending(true);
    this.liveClosed = true;
    await new Promise<void>(resolve => {
      this.settleLive = resolve;
      this.checkSettled();
    });
    if (epoch !== this.liveEpoch) return null;
    if (this.pcmId) {
      try {
        const stats = await invoke<{signal_ms?:number;received_ms?:number;played:number;first_ms:number;gaps:number}>('voice_drain',{id:this.pcmId});
        if (epoch !== this.liveEpoch) return null;
        const times=this.liveOpts?.trace?.times;
        if(times && times.pcmSession!==undefined){
          if(stats.signal_ms!=null)times.signal=times.pcmSession+stats.signal_ms;
          if(stats.received_ms!=null)times.pcmReceived=times.pcmSession+stats.received_ms;
        }
        this.livePlayDone = stats.played > 0 ? this.liveSynthDone : 0;
        appLogger.info('tts', `PCM first output ${stats.first_ms} ms, buffer gaps ${stats.gaps}.`);
      } catch (e) {
        if (epoch !== this.liveEpoch) return null;
        appLogger.warn('tts', 'PCM interrupted: ' + String(e));
      } finally {
        if (epoch === this.liveEpoch) this.releasePcm();
      }
    }
    let merged: string | null = null;
    if (options.concat !== false && this.liveSynthDone > 0 && this.liveSynthDone===this.liveChunkIndex) {
      try {
        const res = await ttsConcatChunks(charName, id, this.liveChunkIndex, 120);
        if (res?.success && res.audio_path) merged = res.audio_path;
      } catch (err) {
        appLogger.warn('tts', `live concat failed: ${String((err as Error)?.message || err)}`);
      }
    }
    if (epoch !== this.liveEpoch) return null;
    if (options.concat === false) {
      void ttsDeleteMessageAudio(charName, id).catch(() => {});
      this.streamedMessageIds.delete(id);
    }
    if(this.liveOpts?.trace)appLogger.info('companion','Timing '+this.liveOpts.trace.summary());
    this.liveOpts?.prepared?.discard();
    this.liveMessageId = null;
    this.liveExpand = null;
    this.livePending = '';
    this.liveRaw = '';
    this.liveSynthQueue = [];
    this.liveReadyQueue = [];
    this.preloaded = null;
    this.synthesizingMessageId = null;
    if (this.speakingMessageId === id && !this.audio) this.speakingMessageId = null;
    return merged;
  }

  cancelLiveStream(): void {
    if (!this.liveMessageId) return;
    const charName = this.liveCharName;
    const messageId = this.liveMessageId;
    this.liveOpts?.prepared?.discard();
    void ttsDeleteMessageAudio(charName, messageId).catch(() => {});
    this.liveEpoch++;
    this.releasePcm();
    this.settleLive?.();
    this.settleLive = undefined;
    this.streamedMessageIds.delete(messageId);
    if (this.speakingMessageId === messageId) this.speakingMessageId = null;
    if (this.pausedMessageId === messageId) this.pausedMessageId = null;
    this.liveMessageId = null;
    this.liveClosed = true;
    this.livePending = '';
    this.liveRaw = '';
    this.liveSynthQueue = [];
    this.liveReadyQueue = [];
    this.preloaded = null;
    this.liveSynthBusy = false;
    this.livePlayBusy = false;
    this.liveChunkIndex = 0;
    this.liveSynthDone = 0;
    this.livePlayDone = 0;
    this.liveExpand = null;
    this.synthesizingMessageId = null;
    this.stopAudio();
  }

  async invalidateMessageAudio(characterName: string, messageId: string): Promise<void> {
    try {
      await ttsDeleteMessageAudio(characterName, messageId);
    } catch {}
  }

  async stop(): Promise<void> {    this.speakEpoch++;
    this.browserEpoch++;
    this.cancelLiveStream();
    this.stopAudio();
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch {}
    this.speakingMessageId = null;
    this.synthesizingMessageId = null;
    this.pausedMessageId = null;
    if (isTauri()) {
      try { await ttsStop(); } catch {}
    }
  }
}

export const ttsStore = new TtsStore();
