export type TtsEngineId =
  | 'Nothing'
  | 'Edge-TTS'
  | 'Supertonic'
  | 'Fish Audio'
  | 'Pocket TTS'
  | 'Kokoro'
  | 'Piper'
  | 'Custom'
  | 'AllTalk-Server';
export function normalizeTtsEngine(raw?: string | null): TtsEngineId {
  const t = (raw || '').trim();
  if (/^edge[\s-_]?tts$/i.test(t)) return 'Edge-TTS';
  if (/^none$/i.test(t)) return 'Nothing';
  const canon: TtsEngineId[] = [
    'Nothing', 'Edge-TTS', 'Supertonic',
    'Fish Audio', 'Pocket TTS', 'Kokoro', 'Piper', 'Custom', 'AllTalk-Server',
  ];
  const hit = canon.find((c) => c.toLowerCase() === t.toLowerCase());
  return hit || (t ? 'Nothing' : 'Edge-TTS');
}
export function hasAssignedTts(char: { current_text_to_speech?: string | null } | null | undefined): boolean {
  const raw = typeof char?.current_text_to_speech === 'string' ? char.current_text_to_speech.trim() : '';
  if (!raw) return false;
  return normalizeTtsEngine(raw) !== 'Nothing';
}
export interface TtsVoiceOption {
  id: string;
  name: string;
  packId: string | null;
}
export const SUPERTONIC_LANGS = [
  { id: 'ru', name: 'Русский' },
  { id: 'en', name: 'English' },
];
export const PIPER_RU_VOICES: TtsVoiceOption[] = [
  { id: 'irina', name: 'Ирина (женский)', packId: 'piper-ru-irina' },
  { id: 'denis', name: 'Денис (мужской)', packId: 'piper-ru-denis' },
  { id: 'dmitri', name: 'Дмитрий (мужской)', packId: 'piper-ru-dmitri' },
  { id: 'ruslan', name: 'Руслан (мужской)', packId: 'piper-ru-ruslan' },
];
export const PIPER_EN_VOICES: TtsVoiceOption[] = [
  { id: 'lessac', name: 'Lessac (дикторский, мужской)', packId: 'piper-en-lessac' },
  { id: 'amy', name: 'Amy (ясный, женский)', packId: 'piper-en-amy' },
  { id: 'ryan', name: 'Ryan (мужской)', packId: 'piper-en-ryan' },
  { id: 'kristin', name: 'Kristin (женский)', packId: 'piper-en-kristin' },
  { id: 'bryce', name: 'Bryce (мужской)', packId: 'piper-en-bryce' },
  { id: 'hfc_female', name: 'HFC Female (женский)', packId: 'piper-en-hfc_female' },
  { id: 'glados', name: 'GLaDOS (робот, фан)', packId: 'piper-en-glados' },
];
export const PIPER_VOICES: TtsVoiceOption[] = [...PIPER_RU_VOICES, ...PIPER_EN_VOICES];
export const KOKORO_RU_VOICES = ['ru_sveta', 'ru_masha', 'ru_dima'];
export const KOKORO_VOICES = [
  ...KOKORO_RU_VOICES,
  'af_heart', 'af_bella', 'af_nicole', 'af_aoede', 'af_kore', 'af_sarah',
  'af_nova', 'am_fenrir', 'am_michael', 'am_puck', 'bf_emma', 'bf_isabella',
  'bm_fable', 'bm_george', 'jf_alpha', 'jf_gongitsune', 'jm_kumo',
  'zf_xiaobei', 'zf_xiaoni', 'zm_yunjian', 'zm_yunxi',
];
export const EDGE_VOICES: Record<string, { id: string; name: string }[]> = {
  Russian: [
    { id: 'ru-RU-SvetlanaNeural', name: 'Svetlana' },
    { id: 'ru-RU-DmitryNeural', name: 'Dmitry' },
  ],
  English: [
    { id: 'en-US-JennyNeural', name: 'Jenny' },
    { id: 'en-US-GuyNeural', name: 'Guy' },
    { id: 'en-US-AvaMultilingualNeural', name: 'Ava' },
    { id: 'en-US-AndrewMultilingualNeural', name: 'Andrew' },
    { id: 'en-GB-SoniaNeural', name: 'Sonia' },
  ],
  Japanese: [
    { id: 'ja-JP-NanamiNeural', name: 'Nanami' },
    { id: 'ja-JP-KeitaNeural', name: 'Keita' },
  ],
};
export interface SpeakParams {
  engine: TtsEngineId;
  voice: string;
  extra: Record<string, unknown>;
}
function chunkExtra(char: any): Record<string, unknown> {
  return {
    ...(char?.rvc_enabled && char.rvc_file ? {
      rvc_enabled: true,
      rvc_strict: char.rvc_strict === true,
      rvc_file: char.rvc_file,
      rvc_f0up_key: Number(char.rvc_f0up_key ?? 0),
      rvc_index_rate: Number(char.rvc_index_rate ?? 0.75),
      rvc_protect: Number(char.rvc_protect ?? 0.33),
    } : {}),
    chunk_limit: 900,
    chunk_pause_ms: 150,
    max_chunks: 60,
  };
}
const customUrlKey = 'sow.tts.custom.defaultBaseUrl';

export function getDefaultCustomUrl(): string {
  return typeof window === 'undefined' ? '' : window.localStorage.getItem(customUrlKey) || '';
}

export function setDefaultCustomUrl(value: string) {
  const url = value.trim();
  if (!url) {
    window.localStorage.removeItem(customUrlKey);
    return;
  }
  const parsed = new URL(url);
  if (!/^https?:\/\//.test(url) || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('Invalid shared TTS URL');
  }
  window.localStorage.setItem(customUrlKey, url);
}

export function buildSpeakParams(char: any): SpeakParams {
  const engine = normalizeTtsEngine(char?.current_text_to_speech);
  const voiceType = String(char?.voice_type || '').trim();
  switch (engine) {
    case 'Supertonic':
      return {
        engine,
        voice: '',
        extra: {
          lang: String(char?.supertonic_lang || 'ru'),
          sid: Number(char?.supertonic_sid ?? 0),
          speed: Number(char?.supertonic_speed ?? 1.0),
          ...chunkExtra(char),
        },
      };
    case 'Fish Audio':
      return {engine,voice:voiceType,extra:{...chunkExtra(char),api_key:typeof window==='undefined'?'':window.localStorage.getItem('fish.key') || '',model:char.fish_model || 's3-pro',speed:Number(char.fish_speed ?? 1)}};
    case 'Pocket TTS':
      return {engine, voice:voiceType, extra:chunkExtra(char)};
    case 'Kokoro':
      return { engine, voice: voiceType || 'af_heart', extra: { ...chunkExtra(char) } };
    case 'Piper':
      return { engine, voice: voiceType || 'irina', extra: { ...chunkExtra(char) } };
    case 'Custom': {
      const speedRaw = (char as any)?.custom_speed;
      const speedNum = typeof speedRaw === 'number' ? speedRaw : Number(speedRaw);
      return {
        engine,
        voice: String(char?.custom_voice || '').trim() || 'alloy',
        extra: {
          base_url: String(char?.custom_base_url || '').trim() || (char?.custom_api_key ? '' : getDefaultCustomUrl()),
          api_key: String(char?.custom_api_key || ''),
          model: String(char?.custom_model || '').trim() || 'tts-1',
          response_format: String((char as any)?.custom_response_format || '').trim() || 'wav',
          ...(Number.isFinite(speedNum) ? { speed: speedNum } : {}),
          ...((char as any)?.custom_instructions
            ? { instructions: String((char as any).custom_instructions) }
            : {}),
          ...chunkExtra(char),
        },
      };
    }
    case 'AllTalk-Server':
      return {
        engine,
        voice: voiceType,
        extra: {
          server_url: String(char?.alltalk_server_url || ''),
          voice: voiceType,
          text_language: String((char as any)?.alltalk_lang || 'ru'),
          ...chunkExtra(char),
        },
      };
    case 'Edge-TTS':
      return { engine, voice: voiceType || 'ru-RU-SvetlanaNeural', extra: { ...chunkExtra(char) } };
    default:
      return { engine: 'Nothing', voice: '', extra: {} };
  }
}
export function packForVoice(engine: TtsEngineId, voice: string): string | null {
  if (engine === 'Supertonic') return 'supertonic-3';
  if (engine === 'Pocket TTS') return 'pocket-en';
  if (engine === 'Kokoro') return KOKORO_RU_VOICES.includes(voice) ? 'kokoro-ru' : 'kokoro-en';
  if (engine === 'Piper') {
    const v = (voice || 'irina').toLowerCase();
    const hit = PIPER_VOICES.find((o) => o.id === v);
    return hit ? hit.packId : `piper-ru-${v}`;
  }
  return null;
}
