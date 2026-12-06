import { CANONICAL_EMOTIONS } from '../utils/chat-parsers';

export type CanonicalEmotion = (typeof CANONICAL_EMOTIONS)[number];

export interface EmotionBinding {
  expression?: string;
  motion?: string;
  intensity?: number;
  params?: Record<string, number>;
}








const CORE_PARAMS: Record<string, Record<string, number>> = {
  
  joy: { SowMouthForm: 0.65, SowBrowLY: 0.35, SowBrowRY: 0.35, SowCheek: 0.5, SowEyeLSmile: 0.9, SowEyeRSmile: 0.9, SowAngleZ: 5.5, SowAngleY: -2 },
  amusement: { SowMouthForm: 0.7, SowBrowLY: 0.35, SowBrowRY: 0.25, SowCheek: 0.55, SowEyeLOpen: -0.85, SowEyeLSmile: 0.95, SowEyeRSmile: 0.45, SowAngleZ: 7.5, SowAngleY: -2.5 },
  excitement: { SowMouthForm: 0.8, SowMouthOpen: 0.35, SowBrowLY: 0.55, SowBrowRY: 0.55, SowCheek: 0.65, SowEyeLSmile: 0.9, SowEyeRSmile: 0.9, SowAngleZ: 4.0, SowAngleY: -3 },
  love: { SowCheek: 0.9, SowEyeLSmile: 0.9, SowEyeRSmile: 0.9, SowMouthForm: 0.55, SowBrowLY: 0.25, SowBrowRY: 0.25, SowAngleZ: 7.0, SowAngleY: -2 },

  
  admiration: { SowCheek: 0.45, SowEyeLSmile: 0.55, SowEyeRSmile: 0.55, SowMouthForm: 0.42, SowBrowLY: 0.28, SowBrowRY: 0.28, SowAngleZ: 4.0, SowAngleY: -2 },
  approval: { SowMouthForm: 0.36, SowBrowLY: 0.22, SowBrowRY: 0.22, SowEyeLSmile: 0.4, SowEyeRSmile: 0.4, SowAngleZ: 2.5 },
  caring: { SowCheek: 0.45, SowEyeLSmile: 0.5, SowEyeRSmile: 0.5, SowMouthForm: 0.35, SowAngleZ: 6.0, SowAngleY: -1.5 },
  gratitude: { SowMouthForm: 0.45, SowCheek: 0.45, SowEyeLSmile: 0.55, SowEyeRSmile: 0.55, SowBrowLY: 0.25, SowBrowRY: 0.25, SowAngleZ: 3.5, SowAngleY: 3 },
  optimism: { SowMouthForm: 0.45, SowBrowLY: 0.3, SowBrowRY: 0.3, SowEyeLSmile: 0.45, SowEyeRSmile: 0.45, SowAngleZ: 4.5, SowAngleY: -2 },

  
  pride: { SowEyeLOpen: -0.42, SowEyeROpen: -0.42, SowMouthForm: 0.38, SowBrowLY: 0.25, SowBrowRY: 0.25, SowAngleY: -4.5, SowAngleZ: -4.0, SowCheek: 0.3 },
  desire: { SowEyeLOpen: -0.44, SowEyeROpen: -0.44, SowCheek: 0.72, SowMouthForm: 0.32, SowEyeLSmile: 0.4, SowEyeRSmile: 0.4, SowAngleZ: -5.0 },
  relief: { SowEyeLOpen: -0.4, SowEyeROpen: -0.4, SowEyeLSmile: 0.4, SowEyeRSmile: 0.4, SowMouthForm: 0.32, SowBrowLY: -0.15, SowBrowRY: -0.15, SowAngleZ: 3.0 },

  
  curiosity: { SowBrowLY: 0.55, SowBrowRY: 0.15, SowMouthForm: 0.2, SowAngleZ: 8.5, SowEyeBallX: 0.3, SowAngleX: 4 },
  realization: { SowBrowLY: 0.65, SowBrowRY: 0.65, SowMouthOpen: 0.22, SowAngleY: -3.5, SowEyeLOpen: 0.2, SowEyeROpen: 0.2 },

  
  surprise: { SowBrowLY: 0.78, SowBrowRY: 0.78, SowMouthOpen: 0.32, SowAngleY: -4, SowEyeLOpen: 0.25, SowEyeROpen: 0.25 },
  fear: { SowBrowLY: 0.55, SowBrowRY: 0.55, SowBrowLAngle: -0.55, SowBrowRAngle: -0.55, SowMouthForm: -0.35, SowMouthOpen: 0.25, SowAngleY: -3, SowAngleZ: -3 },

  
  confusion: { SowEyeLOpen: -0.38, SowBrowLY: 0.45, SowBrowRY: -0.25, SowMouthForm: -0.25, SowAngleZ: -7.5, SowEyeBallX: -0.2 },
  nervousness: { SowBrowLY: -0.35, SowBrowRY: -0.35, SowBrowLAngle: -0.42, SowBrowRAngle: -0.42, SowMouthForm: -0.3, SowEyeBallX: 0.4, SowAngleZ: 4.5 },
  embarrassment: { SowEyeLOpen: -0.42, SowEyeROpen: -0.42, SowCheek: 0.95, SowBrowLY: -0.28, SowBrowRY: -0.28, SowBrowLAngle: -0.4, SowBrowRAngle: -0.4, SowMouthForm: -0.25, SowEyeBallX: 0.45, SowEyeBallY: -0.3, SowAngleZ: -6.5, SowAngleY: 4 },

  
  sadness: { SowBrowLY: -0.55, SowBrowRY: -0.55, SowBrowLAngle: -0.58, SowBrowRAngle: -0.58, SowMouthForm: -0.6, SowEyeBallY: -0.35, SowAngleY: 5.5, SowAngleZ: -4.0 },
  grief: { SowEyeLOpen: -0.85, SowEyeROpen: -0.85, SowBrowLY: -0.65, SowBrowRY: -0.65, SowBrowLAngle: -0.68, SowBrowRAngle: -0.68, SowMouthForm: -0.7, SowAngleY: 7.5, SowAngleZ: -5.0 },
  disappointment: { SowEyeLOpen: -0.44, SowEyeROpen: -0.44, SowBrowLY: -0.45, SowBrowRY: -0.45, SowBrowLAngle: -0.4, SowBrowRAngle: -0.4, SowMouthForm: -0.52, SowAngleY: 4.5, SowAngleZ: -3.0 },
  remorse: { SowBrowLY: -0.48, SowBrowRY: -0.48, SowBrowLAngle: -0.52, SowBrowRAngle: -0.52, SowMouthForm: -0.55, SowEyeBallX: -0.35, SowEyeBallY: -0.35, SowAngleY: 5.0, SowAngleZ: -4.0 },

  
  anger: { SowEyeLOpen: -0.38, SowEyeROpen: -0.38, SowBrowLY: -0.5, SowBrowRY: -0.5, SowBrowLAngle: 0.82, SowBrowRAngle: 0.82, SowMouthForm: -0.45, SowAngleY: -3, SowAngleZ: 3.5 },
  annoyance: { SowEyeLOpen: -0.44, SowEyeROpen: -0.44, SowBrowLY: -0.38, SowBrowRY: -0.38, SowBrowLAngle: 0.65, SowBrowRAngle: 0.65, SowMouthForm: -0.38, SowAngleZ: 5.0, SowAngleX: -5 },
  disapproval: { SowEyeLOpen: -0.42, SowEyeROpen: -0.42, SowBrowLY: -0.35, SowBrowRY: -0.35, SowBrowLAngle: 0.5, SowBrowRAngle: 0.5, SowMouthForm: -0.35, SowAngleZ: 4.0 },
  disgust: { SowEyeLOpen: -0.45, SowEyeROpen: -0.45, SowBrowLY: -0.38, SowBrowRY: -0.38, SowBrowLAngle: 0.55, SowBrowRAngle: 0.55, SowMouthForm: -0.45, SowAngleY: 3, SowAngleZ: -5.5 },

  neutral: {},
};

const EYE_FORM_BY_EMOTION: Record<string, number> = {
  joy: 0.65,
  amusement: 0.6,
  excitement: 0.7,
  love: 0.65,
  admiration: 0.38,
  approval: 0.3,
  caring: 0.35,
  gratitude: 0.38,
  optimism: 0.32,
  pride: -0.22,
  relief: -0.2,
  desire: -0.22,
  curiosity: 0.08,
  realization: 0.78,
  surprise: 0.9,
  confusion: -0.22,
  nervousness: -0.48,
  embarrassment: -0.45,
  fear: 0.85,
  anger: -0.28,
  annoyance: -0.25,
  disapproval: -0.22,
  disgust: -0.3,
  sadness: -0.62,
  grief: -0.7,
  disappointment: -0.52,
  remorse: -0.58,
  neutral: 0,
};

const MOUTH_SHAPE_BY_EMOTION: Record<string, number> = {
  joy: 0.55,
  amusement: 0.58,
  excitement: 0.62,
  love: 0.42,
  admiration: 0.3,
  approval: 0.25,
  caring: 0.3,
  gratitude: 0.3,
  optimism: 0.3,
  pride: 0.25,
  relief: 0.2,
  desire: 0.32,
  curiosity: 0.15,
  realization: 0.72,
  surprise: 0.78,
  confusion: -0.25,
  nervousness: -0.6,
  embarrassment: -0.58,
  fear: 0.74,
  anger: -0.38,
  annoyance: -0.32,
  disapproval: -0.3,
  disgust: -0.36,
  sadness: -0.72,
  grief: -0.78,
  disappointment: -0.65,
  remorse: -0.68,
  neutral: 0.2,
};

const MOTION_BY_EMOTION: Record<string, string> = {
  joy: 'bounce',
  amusement: 'giggle',
  excitement: 'bounce',
  love: 'pet_happy',
  admiration: 'nod',
  approval: 'nod',
  caring: 'curious_tilt',
  gratitude: 'deep_nod',
  optimism: 'bounce',
  pride: 'giggle',
  relief: 'sad_nod',
  desire: 'pet_happy',
  curiosity: 'curious_tilt',
  realization: 'surprise_recoil',
  surprise: 'surprise_recoil',
  confusion: 'curious_tilt',
  nervousness: 'shy_fidget',
  embarrassment: 'shy_fidget',
  fear: 'surprise_recoil',
  anger: 'angry_shake',
  annoyance: 'pout',
  disapproval: 'shake_head',
  disgust: 'shake_head',
  sadness: 'sad_nod',
  grief: 'sad_nod',
  disappointment: 'sad_nod',
  remorse: 'shy_fidget',
  neutral: '',
};

const VRM_CLIP_BY_EMOTION: Record<string, string> = {
  joy: 'joy',
  amusement: 'joy',
  excitement: 'excitement',
  love: 'love',
  admiration: 'love',
  approval: 'joy',
  caring: 'relaxed',
  gratitude: 'joy',
  optimism: 'joy',
  pride: 'joy',
  relief: 'relief',
  desire: 'love',
  curiosity: 'curiosity',
  realization: 'curiosity',
  surprise: 'surprise',
  confusion: 'curiosity',
  nervousness: 'surprise',
  embarrassment: 'surprise',
  fear: 'surprise',
  anger: 'anger',
  annoyance: 'anger',
  disapproval: 'anger',
  disgust: 'anger',
  sadness: 'sadness',
  grief: 'sadness',
  disappointment: 'sadness',
  remorse: 'sadness',
  neutral: 'neutral',
};

const CANONICAL_SET: ReadonlySet<string> = new Set(CANONICAL_EMOTIONS);

export function canonicalEmotion(raw: unknown): CanonicalEmotion {
  const key = String(raw || '').trim().toLowerCase();
  if (CANONICAL_SET.has(key)) return key as CanonicalEmotion;
  if (key === 'happy' || key === 'smug') return 'joy';
  if (key === 'sad') return 'sadness';
  if (key === 'angry') return 'anger';
  if (key === 'surprised') return 'surprise';
  if (key === 'blush') return 'embarrassment';
  return 'neutral';
}

export function resolveSowEmotion(raw: unknown, intensity = 0.85): EmotionBinding {
  const emotion = canonicalEmotion(raw);
  const k = Math.max(0.2, Math.min(1, Number(intensity) || 0.85));
  const base = CORE_PARAMS[emotion] || {};
  const params: Record<string, number> = {};
  for (const [id, value] of Object.entries(base)) {
    
    if (id === 'SowEyeLOpen' || id === 'SowEyeROpen' || id === 'SowEyeLSmile' || id === 'SowEyeRSmile') {
      params[id] = value;
    } else {
      params[id] = value * k;
    }
  }
  params.SowEyeForm = EYE_FORM_BY_EMOTION[emotion] ?? 0;
  params.SowMouthShape = MOUTH_SHAPE_BY_EMOTION[emotion] ?? 0.2;
  return {
    expression: emotion,
    motion: MOTION_BY_EMOTION[emotion] || '',
    intensity: k,
    params,
  };
}

export function resolveVrmClip(raw: unknown): string {
  return VRM_CLIP_BY_EMOTION[canonicalEmotion(raw)] || 'neutral';
}

export function resolveSpriteEmotion(raw: unknown): string {
  return canonicalEmotion(raw);
}

export function defaultSowEmotionMap(): Record<string, { expression: string; motion: string; intensity: number }> {
  const out: Record<string, { expression: string; motion: string; intensity: number }> = {};
  for (const emotion of CANONICAL_EMOTIONS) {
    const b = resolveSowEmotion(emotion, 0.85);
    out[emotion] = { expression: b.expression || emotion, motion: b.motion || '', intensity: b.intensity ?? 0.85 };
  }
  return out;
}
