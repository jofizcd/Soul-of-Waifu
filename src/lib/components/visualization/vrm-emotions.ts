export type VrmPreset = 'angry' | 'happy' | 'neutral' | 'relaxed' | 'sad' | 'surprised';
export const VRM_PRESETS: VrmPreset[] = ['angry', 'happy', 'neutral', 'relaxed', 'sad', 'surprised'];
export const PRESET_ALIASES: Record<VrmPreset, string[]> = {
  happy: ['happy', 'joy', 'Joy', 'Happy', 'smile', 'Smile', 'Fun', 'fun'],
  angry: ['angry', 'Angry', 'anger', 'Anger', 'rage', 'Rage'],
  sad: ['sad', 'sorrow', 'Sad', 'Sorrow', 'cry', 'Cry'],
  relaxed: ['relaxed', 'fun', 'Relaxed', 'Fun', 'calm', 'Calm'],
  surprised: ['surprised', 'surprise', 'Surprised', 'Surprise', 'shock', 'Shock'],
  neutral: ['neutral', 'Neutral', 'default', 'Default'],
};
export const MOUTH_ALIASES = ['aa', 'a', 'AA', 'A', 'MouthOpen', 'mouth_open', 'mouthOpen'];
const EMOTION_TO_PRESET: Record<string, VrmPreset> = {
  anger: 'angry',
  disapproval: 'angry',
  annoyance: 'angry',
  disgust: 'angry',
  admiration: 'happy',
  amusement: 'happy',
  approval: 'happy',
  desire: 'happy',
  gratitude: 'happy',
  love: 'happy',
  optimism: 'happy',
  pride: 'happy',
  joy: 'happy',
  excitement: 'happy',
  neutral: 'neutral',
  caring: 'relaxed',
  relief: 'relaxed',
  disappointment: 'sad',
  grief: 'sad',
  remorse: 'sad',
  sadness: 'sad',
  confusion: 'surprised',
  curiosity: 'surprised',
  embarrassment: 'surprised',
  fear: 'surprised',
  nervousness: 'surprised',
  realization: 'surprised',
  surprise: 'surprised',
};
export function emotionToVrmPreset(emotion: string | undefined | null): VrmPreset {
  const key = (emotion || '').trim().toLowerCase();
  return EMOTION_TO_PRESET[key] ?? 'neutral';
}
export function emotionFbxUrl(emotion: string | undefined | null, base = ''): string {
  const key = (emotion || '').trim().toLowerCase() || 'neutral';
  const safe = /^[a-z]+$/.test(key) ? key : 'neutral';
  const prefix = base ? base.replace(/\/+$/, '') : '';
  return `${prefix}/vendor/vrm/expressions/${safe}.fbx`;
}
