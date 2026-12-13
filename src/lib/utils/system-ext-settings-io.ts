export interface SystemExtShape {
  audioInputDevice: string;
  audioOutputDevice: string;
  ttsVoicingMode: string;
  ttsCustomRegex: string;
  voiceConfig?: VoiceConfig;
  ttsAutoSpeak: boolean;
  sttEngine: string;
  discordRpcEnabled: boolean;
}
export const SYSTEM_EXT_KEY = 'system_ext';
export const STT_ENGINES = ['whisper-base', 'zipformer-ru'] as const;
export type SttEngine = (typeof STT_ENGINES)[number];
export const STT_ENGINE_DEFAULT: SttEngine = 'whisper-base';
export function normalizeSttEngine(raw: unknown): SttEngine {
  const v = String(raw ?? '').trim().toLowerCase();
  return (STT_ENGINES as readonly string[]).includes(v) ? (v as SttEngine) : STT_ENGINE_DEFAULT;
}
export function isLocalSttEngine(engine: string): boolean {
  return (STT_ENGINES as readonly string[]).includes(normalizeSttEngine(engine));
}
export function serializeSystemExtForDisk(s: SystemExtShape): Record<string, unknown> {
  return {
    [SYSTEM_EXT_KEY]: {
      audioInputDevice: String(s.audioInputDevice || 'default'),
      audioOutputDevice: String(s.audioOutputDevice || 'default'),
      ttsVoicingMode: String(s.ttsVoicingMode || 'Voice Everything'),
      ttsCustomRegex: String(s.ttsCustomRegex || ''),
      voiceConfig: voiceConfig(s.voiceConfig),
      ttsAutoSpeak: s.ttsAutoSpeak !== false,
      sttEngine: normalizeSttEngine(s.sttEngine),
      discordRpcEnabled: s.discordRpcEnabled !== false,
    },
  };
}
export function applySystemExtFromDisk<T extends SystemExtShape>(
  s: T,
  ms: Record<string, any>,
): { system: T; applied: number } {
  if (!ms || typeof ms !== 'object') return { system: s, applied: 0 };
  const src = ms[SYSTEM_EXT_KEY];
  if (!src || typeof src !== 'object') return { system: s, applied: 0 };
  let applied = 0;
  const r = src as Record<string, unknown>;
  if (typeof r.audioInputDevice === 'string') {
    (s as Record<string, unknown>).audioInputDevice = r.audioInputDevice;
    applied++;
  }
  if (typeof r.audioOutputDevice === 'string') {
    (s as Record<string, unknown>).audioOutputDevice = r.audioOutputDevice;
    applied++;
  }
  if (typeof r.ttsVoicingMode === 'string') {
    (s as Record<string, unknown>).ttsVoicingMode = r.ttsVoicingMode;
    applied++;
  }
  if (typeof r.ttsCustomRegex === 'string') {
    (s as Record<string, unknown>).ttsCustomRegex = r.ttsCustomRegex;
    applied++;
  }
  if (r.voiceConfig && typeof r.voiceConfig === 'object') {
    (s as Record<string, unknown>).voiceConfig = voiceConfig(r.voiceConfig);
    applied++;
  }
  if (typeof r.ttsAutoSpeak === 'boolean') {
    (s as Record<string, unknown>).ttsAutoSpeak = r.ttsAutoSpeak;
    applied++;
  }
  if (typeof r.sttEngine === 'string') {
    (s as Record<string, unknown>).sttEngine = normalizeSttEngine(r.sttEngine);
    applied++;
  }
  if (typeof r.discordRpcEnabled === 'boolean') {
    s.discordRpcEnabled = r.discordRpcEnabled;
    applied++;
  }
  return { system: s, applied };
}
import { voiceConfig, type VoiceConfig } from './voice-config';
