import { CANONICAL_EMOTIONS } from '../../utils/chat-parsers';
import type { EmotionFamilyId } from './rig';
import {
  ARM_ARCHETYPES,
  ZERO_ARM,
  armChannelsToBones,
  clonePose,
  emptyPose,
  type ArmArchetypeId,
  type ArmChannelValues,
  type EmotionPoseSnapshot,
} from './channels';
import type { BodyParamId, BoneRole } from './rig';

export type AccentId =
  | 'bounce'
  | 'giggle'
  | 'deep_nod'
  | 'nod'
  | 'hair_tuck'
  | 'hair_flip'
  | 'sigh'
  | 'fist'
  | 'tremble'
  | 'recoil'
  | 'freeze'
  | 'look_away'
  | 'weight_shift'
  | 'soft_sway'
  | 'hand_chest'
  | 'head_shake'
  | 'wave'
  | 'point'
  | 'shrug'
  | 'clasp'
  | 'present'
  | 'quick_open'
  | 'chin_tap';

export interface AccentSpec {
  id: AccentId;
  duration: number;
  pose: EmotionPoseSnapshot;
  tremble?: number;
  shake?: number;
  wristOsc?: number;
}

function arm(partial: Partial<ArmChannelValues> = {}): ArmChannelValues {
  return { ...ZERO_ARM, ...partial };
}

function accent(
  id: AccentId,
  duration: number,
  pose: Partial<Omit<EmotionPoseSnapshot, 'arms'>> & { arms?: { L?: Partial<ArmChannelValues>; R?: Partial<ArmChannelValues> } },
  extra: Omit<AccentSpec, 'id' | 'duration' | 'pose'> = {},
): AccentSpec {
  return {
    id,
    duration,
    pose: {
      bones: pose.bones || {},
      params: pose.params || {},
      arms: { L: arm(pose.arms?.L), R: arm(pose.arms?.R) },
    },
    ...extra,
  };
}

export const EMOTION_ACCENTS: Record<AccentId, AccentSpec> = {
  bounce: accent('bounce', 0.64, {
    bones: { spine: -0.9, neck: -0.5, head: -0.4 },
    params: { SowBodyAngleY: -0.8, SowAngleY: 0.9 },
    arms: { L: { lift: 0.045, spread: 0.05 }, R: { lift: 0.045, spread: 0.05 } },
  }),
  giggle: accent('giggle', 0.82, {
    bones: { spine: 0.65, neck: 0.7, head: 1.1 },
    params: { SowBodyAngleY: -0.5, SowAngleY: 0.6 },
    arms: { L: { elbow: 0.035 }, R: { elbow: 0.035 } },
  }, { tremble: 0.38 }),
  deep_nod: accent('deep_nod', 0.98, {
    bones: { neck: 2.4, head: 1.2 },
    params: { SowAngleY: -2.7 },
  }),
  nod: accent('nod', 0.52, {
    bones: { neck: 1.2, head: 0.5 },
    params: { SowAngleY: -1.25 },
  }),
  hair_tuck: accent('hair_tuck', 1.0, {
    bones: { neck: 1.0, head: 1.1 },
    params: { SowAngleY: 0.35, SowAngleZ: 0.7 },
  }),
  hair_flip: accent('hair_flip', 1.1, {
    bones: { neck: 0.9, head: 2.0 },
    params: { SowAngleY: 0.55, SowAngleZ: -1.2 },
    arms: { L: { shoulder: 0.15 } },
  }),
  sigh: accent('sigh', 1.45, {
    bones: { spine: 1.2, neck: 1.3, head: 0.4 },
    params: { SowBodyAngleY: 1.8, SowAngleY: -1.5, SowShoulderY: 0.65 },
    arms: { L: { shoulder: -0.18 }, R: { shoulder: -0.18 } },
  }),
  fist: accent('fist', 0.72, {
    bones: { forearm_L: 1.4, forearm_R: 1.4 },
    params: { SowBodyAngleY: 0.5 },
    arms: { L: { elbow: 0.08, wrist: 0.25 }, R: { elbow: 0.08, wrist: 0.25 } },
  }, { tremble: 0.9 }),
  tremble: accent('tremble', 0.9, {
    params: { SowBodyAngleY: 0.25 },
  }, { tremble: 1.25 }),
  recoil: accent('recoil', 0.72, {
    bones: { spine: -1.3, neck: -0.9, head: -0.4 },
    params: { SowBodyAngleY: -2.2, SowAngleY: 2.1, SowShoulderY: -0.7 },
    arms: { L: { lift: 0.1, spread: 0.1, elbow: 0.05 }, R: { lift: 0.1, spread: 0.1, elbow: 0.05 } },
  }),
  freeze: accent('freeze', 0.92, {
    params: { SowAngleY: 0.8 },
    arms: { L: { shoulder: 0.2 }, R: { shoulder: 0.2 } },
  }),
  look_away: accent('look_away', 1.15, {
    bones: { neck: 0.9, head: 1.1 },
    params: { SowAngleX: 3.2 },
  }),
  weight_shift: accent('weight_shift', 1.55, {
    bones: { spine: 1.45 },
    params: { SowBodyAngleX: 0.48 },
  }),
  soft_sway: accent('soft_sway', 1.7, {
    bones: { spine: 0.9, head: 0.8 },
    params: { SowBodyAngleX: 0.3, SowAngleZ: 0.55 },
    arms: { L: { lift: 0.025 }, R: { lift: 0.025 } },
  }),
  hand_chest: accent('hand_chest', 1.1, {
    bones: { neck: 0.8, head: 1.1 },
    params: { SowAngleY: 0.75 },
    arms: { L: { lift: 0.035, elbow: 0.12 } },
  }),
  head_shake: accent('head_shake', 0.85, {
    params: { SowAngleX: -0.55 },
  }, { shake: 4.2 }),
  wave: accent('wave', 1.35, {
    bones: { head: 1.0 },
    params: { SowAngleY: 0.5, SowAngleZ: 0.7 },
    arms: { R: { lift: 0.12, spread: 0.12, elbow: 0.05, wrist: 0.55 } },
  }, { wristOsc: 0.28 }),
  point: accent('point', 0.9, {
    bones: { head: -0.7, neck: -0.6 },
    params: { SowAngleY: 0.7 },
    arms: { R: { lift: 0.055, spread: 0.18, elbow: -0.03, wrist: 0.4 } },
  }),
  shrug: accent('shrug', 1.0, {
    bones: { neck: -0.8 },
    params: { SowShoulderY: -0.5, SowAngleY: 0.6 },
    arms: { L: { shoulder: 0.45, lift: 0.06 }, R: { shoulder: 0.45, lift: 0.06 } },
  }),
  clasp: accent('clasp', 1.08, {
    bones: { neck: 0.7, head: 0.6 },
    params: { SowAngleY: 0.4 },
    arms: { L: { elbow: 0.08, wrist: -0.08 }, R: { elbow: 0.08, wrist: -0.08 } },
  }),
  present: accent('present', 1.05, {
    bones: { head: 0.4 },
    params: { SowAngleY: 0.3 },
    arms: { R: { lift: 0.04, spread: 0.14, wrist: 0.2 } },
  }),
  quick_open: accent('quick_open', 0.58, {
    bones: { spine: -0.7, head: -0.35 },
    params: { SowBodyAngleY: -0.7, SowAngleY: 0.65 },
    arms: { L: { lift: 0.055, spread: 0.09 }, R: { lift: 0.055, spread: 0.09 } },
  }),
  chin_tap: accent('chin_tap', 1.0, {
    bones: { neck: 0.7, head: 1.0 },
    params: { SowAngleY: 1.0, SowAngleZ: 0.4 },
  }),
};

const FAMILY_BASE: Record<EmotionFamilyId, Pick<EmotionPoseSnapshot, 'bones' | 'params'>> = {
  joy: {
    bones: { spine: -1.2, neck: -0.6, head: 0 },
    params: { SowBodyAngleY: -1.1, SowAngleY: 2.1, SowShoulderY: -0.4 },
  },
  affection: {
    bones: { spine: 2.0, neck: 1.0, head: 4.0 },
    params: { SowBodyAngleY: 0.1, SowAngleY: 0.7, SowShoulderY: -0.15 },
  },
  sadness: {
    bones: { spine: 1.6, neck: 2.0, head: 2.0 },
    params: { SowBodyAngleY: 2.2, SowAngleY: -3.5, SowShoulderY: 0.55 },
  },
  anger: {
    bones: { spine: 1.0, neck: -0.8, head: 1.0 },
    params: { SowBodyAngleY: 1.0, SowAngleY: -1.0, SowShoulderY: -0.4 },
  },
  fear: {
    bones: { spine: -1.0, neck: -1.0, head: -1.0 },
    params: { SowBodyAngleY: -1.6, SowAngleY: 1.5, SowShoulderY: -1.0 },
  },
  surprise: {
    bones: { spine: -1.4, neck: -1.2, head: -1.0 },
    params: { SowBodyAngleY: -2.0, SowAngleY: 3.2, SowShoulderY: -0.9 },
  },
  neutral: { bones: {}, params: {} },
};

interface ActOverride {
  family?: EmotionFamilyId;
  bones?: Partial<Record<BoneRole, number>>;
  params?: Partial<Record<BodyParamId, number>>;
  arms: ArmArchetypeId;
  accents: AccentId[];
  period: [number, number];
  entry?: number;
}

const OP: Record<string, ActOverride> = {
  admiration: { params: { SowAngleY: 1.2 }, bones: { neck: 1, head: 3 }, arms: 'one_hand_chest', accents: ['hand_chest', 'soft_sway', 'deep_nod'], period: [3.1, 5.6], entry: 0.42 },
  amusement: { params: { SowAngleY: 1.3, SowBodyAngleY: -0.8 }, bones: { neck: 1, head: 3 }, arms: 'one_hand_chest_r', accents: ['giggle', 'bounce', 'hand_chest'], period: [2.8, 5.0], entry: 0.3 },
  anger: { params: { SowAngleY: -1.5, SowBodyAngleY: 1.2 }, bones: { spine: 1.8, head: -1.5 }, arms: 'fists_low', accents: ['fist', 'tremble', 'head_shake'], period: [2.6, 4.5], entry: 0.28 },
  annoyance: { params: { SowAngleY: -1.0 }, bones: { head: 1.5, neck: 0.5 }, arms: 'fists_low', accents: ['head_shake', 'fist', 'sigh'], period: [3.0, 5.2], entry: 0.35 },
  approval: { params: { SowAngleY: -1.4 }, bones: { head: 1.5 }, arms: 'one_hand_offer', accents: ['nod', 'present', 'weight_shift'], period: [3.1, 5.5], entry: 0.34 },
  caring: { params: { SowAngleY: 0.5, SowBodyAngleY: 0.4 }, bones: { head: 4, neck: 1 }, arms: 'one_hand_chest_r', accents: ['hand_chest', 'soft_sway', 'deep_nod'], period: [3.2, 5.8], entry: 0.48 },
  confusion: { params: { SowAngleY: 0.5, SowBodyAngleY: -0.3, SowShoulderY: -0.3 }, bones: { head: 6, neck: 1.5 }, arms: 'one_hand_chest_r', accents: ['look_away', 'shrug', 'soft_sway'], period: [3.4, 6.0], entry: 0.42 },
  curiosity: { params: { SowBodyAngleY: -0.8, SowAngleY: 0.8 }, bones: { head: 4 }, arms: 'one_hand_offer_l', accents: ['look_away', 'hand_chest', 'soft_sway'], period: [3.4, 5.8], entry: 0.38 },
  desire: { params: { SowAngleY: 1.5, SowBodyAngleY: -0.4 }, bones: { head: 3, neck: 1 }, arms: 'one_hand_offer_l', accents: ['hand_chest', 'soft_sway', 'look_away'], period: [3.6, 6.2], entry: 0.5 },
  disappointment: { params: { SowAngleY: -2.0, SowBodyAngleY: 1.8, SowAngleX: -3 }, bones: { head: -2, neck: 1.5 }, arms: 'relaxed_low', accents: ['sigh', 'look_away', 'weight_shift'], period: [4.2, 7.0], entry: 0.62 },
  disapproval: { params: { SowAngleY: -1.5 }, bones: { head: 1.5 }, arms: 'one_hand_offer_l', accents: ['head_shake', 'present', 'deep_nod'], period: [3.1, 5.4], entry: 0.36 },
  disgust: { params: { SowAngleY: -1.0, SowBodyAngleY: -1.0, SowAngleX: 4 }, bones: { head: -1, neck: -1.5 }, arms: 'guard_chest', accents: ['recoil', 'look_away', 'shrug'], period: [3.0, 5.2], entry: 0.3 },
  embarrassment: { params: { SowAngleY: -2.0, SowAngleX: -3, SowBodyAngleY: 0.4, SowShoulderY: -0.5 }, bones: { head: 4, neck: 1 }, arms: 'hands_together_low', accents: ['look_away', 'hand_chest', 'soft_sway'], period: [3.8, 6.5], entry: 0.55 },
  excitement: { params: { SowBodyAngleY: -1.8, SowAngleY: 2.8, SowShoulderY: -0.7 }, bones: { spine: -1.8, neck: -1 }, arms: 'open_chest', accents: ['bounce', 'quick_open', 'wave'], period: [2.6, 4.4], entry: 0.24 },
  fear: { params: { SowAngleY: 1.8, SowAngleX: -2 }, bones: { neck: -1.5, head: -1.5 }, arms: 'guard_chest', accents: ['recoil', 'freeze', 'tremble'], period: [2.8, 4.8], entry: 0.22 },
  gratitude: { params: { SowAngleY: -2.2, SowBodyAngleY: 0.8 }, bones: { neck: 2.5, head: 1 }, arms: 'hands_together_low', accents: ['deep_nod', 'clasp', 'soft_sway'], period: [3.6, 6.0], entry: 0.48 },
  grief: { params: { SowAngleY: -5.0, SowBodyAngleY: 3.2, SowShoulderY: 0.8 }, bones: { neck: 3, head: 3.5 }, arms: 'hands_together_low', accents: ['sigh', 'tremble', 'deep_nod'], period: [4.0, 6.8], entry: 0.8 },
  joy: { params: { SowBodyAngleY: -1.4, SowAngleY: 2.4 }, bones: { head: 1 }, arms: 'open_low', accents: ['bounce', 'quick_open', 'wave'], period: [2.8, 4.8], entry: 0.3 },
  love: { params: { SowAngleY: 1.0, SowBodyAngleY: -0.5 }, bones: { head: 5, neck: 1.5 }, arms: 'hands_together_low', accents: ['hand_chest', 'soft_sway', 'deep_nod'], period: [3.5, 6.2], entry: 0.55 },
  nervousness: { params: { SowAngleY: -1.5, SowBodyAngleY: 0.5, SowShoulderY: -0.35 }, bones: { neck: 1 }, arms: 'fists_low', accents: ['tremble', 'look_away', 'fist'], period: [2.9, 4.9], entry: 0.38 },
  optimism: { params: { SowAngleY: 1.8, SowBodyAngleY: -0.3 }, bones: { head: 2.5 }, arms: 'one_hand_offer_l', accents: ['present', 'bounce', 'quick_open'], period: [3.0, 5.2], entry: 0.34 },
  pride: { params: { SowAngleY: 2.2, SowBodyAngleY: -1.2 }, bones: { spine: -1.2, head: -1.5 }, arms: 'open_low', accents: ['soft_sway', 'present', 'shrug'], period: [3.6, 6.0], entry: 0.42 },
  realization: { params: { SowAngleY: 2.2, SowBodyAngleY: -1.0 }, bones: { head: -2, neck: -1 }, arms: 'one_hand_offer_l', accents: ['present', 'bounce', 'nod'], period: [2.9, 5.0], entry: 0.24 },
  relief: { params: { SowAngleY: 0, SowBodyAngleY: 1.4, SowShoulderY: 0.3 }, bones: { head: 1.5 }, arms: 'relaxed_low', accents: ['sigh', 'soft_sway', 'weight_shift'], period: [3.8, 6.5], entry: 0.55 },
  remorse: { params: { SowAngleY: -3.2, SowBodyAngleY: 2.6 }, bones: { neck: 3, head: 2 }, arms: 'hands_together_low', accents: ['deep_nod', 'clasp', 'sigh'], period: [4.2, 7.0], entry: 0.68 },
  surprise: { params: { SowAngleY: 3.0, SowAngleX: 1.5 }, bones: { neck: -1.5, head: -1 }, arms: 'guard_chest', accents: ['freeze', 'recoil', 'shrug'], period: [2.9, 4.8], entry: 0.18 },
  sadness: { params: { SowAngleY: -3.8, SowBodyAngleY: 2.6, SowShoulderY: 0.6 }, bones: { neck: 3, head: 3 }, arms: 'relaxed_low', accents: ['sigh', 'soft_sway', 'look_away'], period: [4.0, 6.6], entry: 0.72 },
  neutral: { arms: 'relaxed_low', accents: ['weight_shift', 'soft_sway'], period: [9, 15], entry: 0.5 },
};

export const EMOTION_FAMILY: Record<string, EmotionFamilyId> = {
  admiration: 'joy',
  amusement: 'joy',
  anger: 'anger',
  annoyance: 'anger',
  approval: 'joy',
  caring: 'affection',
  confusion: 'fear',
  curiosity: 'surprise',
  desire: 'affection',
  disappointment: 'sadness',
  disapproval: 'anger',
  disgust: 'anger',
  embarrassment: 'fear',
  excitement: 'joy',
  fear: 'fear',
  gratitude: 'joy',
  grief: 'sadness',
  love: 'affection',
  nervousness: 'fear',
  neutral: 'neutral',
  optimism: 'joy',
  pride: 'joy',
  realization: 'surprise',
  relief: 'joy',
  remorse: 'sadness',
  surprise: 'surprise',
  joy: 'joy',
  sadness: 'sadness',
};

export interface ActVariant {
  id: 'A' | 'B' | 'C';
  label: string;
  base: EmotionPoseSnapshot;
  accents: AccentId[];
  accentPeriod: [number, number];
  entryDuration: number;
  exitDuration: number;
}

export interface EmotionAct {
  id: string;
  family: EmotionFamilyId;
  variants: ActVariant[];
}

function archetypePose(id: ArmArchetypeId): EmotionPoseSnapshot {
  const a = ARM_ARCHETYPES[id] || ARM_ARCHETYPES.relaxed_low;
  return { bones: {}, params: {}, arms: { L: { ...a.L }, R: { ...a.R } } };
}

function mergePose(
  family: Pick<EmotionPoseSnapshot, 'bones' | 'params'>,
  over: ActOverride,
): EmotionPoseSnapshot {
  const arms = archetypePose(over.arms);
  return {
    bones: { ...family.bones, ...(over.bones || {}) },
    params: { ...family.params, ...(over.params || {}) },
    arms: arms.arms,
  };
}

function swapArms(pose: EmotionPoseSnapshot): EmotionPoseSnapshot {
  return {
    ...clonePose(pose),
    arms: { L: { ...pose.arms.R }, R: { ...pose.arms.L } },
  };
}

function variantB(base: EmotionPoseSnapshot, accents: AccentId[], period: [number, number], entry: number): ActVariant {
  const swapped = swapArms(base);
  for (const side of ['L', 'R'] as const) {
    const a = swapped.arms[side];
    swapped.arms[side] = {
      lift: a.lift * 0.88,
      spread: a.spread * 0.9,
      elbow: a.elbow * 0.94,
      wrist: a.wrist * 0.85,
      shoulder: a.shoulder * 0.9,
    };
  }
  swapped.params = { ...swapped.params, SowAngleX: (swapped.params.SowAngleX || 0) - 0.4 };
  return {
    id: 'B',
    label: 'Alternative',
    base: swapped,
    accents: accents.length > 1 ? [...accents.slice(1), accents[0]] : [...accents],
    accentPeriod: [Math.min(period[0] * 1.12, 12), Math.min(period[1] * 1.12, 16)],
    entryDuration: entry * 1.18,
    exitDuration: 0.55,
  };
}

function variantC(base: EmotionPoseSnapshot, accents: AccentId[], entry: number): ActVariant {
  const calmer = clonePose(base);
  calmer.params = { ...calmer.params, SowBodyAngleY: (calmer.params.SowBodyAngleY || 0) * 0.72 };
  calmer.bones = { ...calmer.bones, spine: (calmer.bones.spine || 0) * 0.7, head: (calmer.bones.head || 0) * 0.8 };
  for (const side of ['L', 'R'] as const) {
    const a = calmer.arms[side];
    calmer.arms[side] = {
      lift: a.lift * 0.72,
      spread: a.spread * 0.72,
      elbow: a.elbow * 0.76,
      wrist: a.wrist * 0.6,
      shoulder: a.shoulder * 0.7,
    };
  }
  return {
    id: 'C',
    label: 'Understated',
    base: calmer,
    accents: [...accents.slice(0, 2)],
    accentPeriod: [9, 15],
    entryDuration: entry * 1.35,
    exitDuration: 0.7,
  };
}

function makeAct(id: string): EmotionAct {
  const family = EMOTION_FAMILY[id] || 'neutral';
  const over = OP[id] || OP.neutral;
  const base = mergePose(FAMILY_BASE[family], over);
  const entry = over.entry ?? 0.45;
  const accents: AccentId[] = over.accents.length >= 2 ? [...over.accents] : ['soft_sway', 'weight_shift'];
  const variants: ActVariant[] = [
    {
      id: 'A',
      label: 'Primary',
      base: clonePose(base),
      accents,
      accentPeriod: [...over.period],
      entryDuration: entry,
      exitDuration: id === 'neutral' ? 0.62 : 0.55,
    },
    variantB(base, accents, over.period, entry),
  ];
  if (id === 'joy' || id === 'anger' || id === 'fear') variants.push(variantC(base, accents, entry));
  return { id, family, variants };
}

export const EMOTION_ACTS: Record<string, EmotionAct> = (() => {
  const out: Record<string, EmotionAct> = {};
  for (const emotion of CANONICAL_EMOTIONS) out[emotion] = makeAct(emotion);
  return out;
})();

export function canonicalEmotion(emotion: string): string {
  const key = String(emotion || 'neutral').toLowerCase();
  if (EMOTION_ACTS[key]) return key;
  if (key === 'happy' || key === 'smug') return 'joy';
  if (key === 'angry') return 'anger';
  if (key === 'sad') return 'sadness';
  if (key === 'surprised') return 'surprise';
  if (key === 'blush') return 'embarrassment';
  return 'neutral';
}

export function actVariant(act: EmotionAct, variant: 'A' | 'B' | 'C'): ActVariant {
  if (variant === 'C') return act.variants.find((v) => v.id === 'C') || act.variants[0];
  if (variant === 'B') return act.variants.find((v) => v.id === 'B') || act.variants[0];
  return act.variants[0];
}

export function buildActBasePose(emotion: string, variant: 'A' | 'B' | 'C' = 'A'): EmotionPoseSnapshot {
  const act = EMOTION_ACTS[canonicalEmotion(emotion)] || EMOTION_ACTS.neutral;
  return clonePose(actVariant(act, variant).base);
}

export function armPoseFromArchetype(id: ArmArchetypeId): EmotionPoseSnapshot {
  return archetypePose(id);
}

export function actToBodyConfig(id: string): {
  family: EmotionFamilyId;
  bones: Partial<Record<BoneRole, number>>;
  params: Partial<Record<BodyParamId, number>>;
  arms: EmotionPoseSnapshot['arms'];
  accents: AccentId[];
  accent: AccentId[];
  accentPeriod: [number, number];
} {
  const act = EMOTION_ACTS[canonicalEmotion(id)] || EMOTION_ACTS.neutral;
  const v = act.variants[0];
  return {
    family: act.family,
    bones: { ...v.base.bones },
    params: { ...v.base.params },
    arms: v.base.arms,
    accents: [...v.accents],
    accent: [...v.accents],
    accentPeriod: [...v.accentPeriod],
  };
}

export { armChannelsToBones, emptyPose };
