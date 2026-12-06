import type { SowArmProfile } from '../types';
import type { RigRoles } from './rig';
import { boneForRole, type BodyParamId, type BoneRole } from './rig';

export interface ArmChannelValues {
  lift: number;
  spread: number;
  elbow: number;
  wrist: number;
  shoulder: number;
}

export interface EmotionPoseSnapshot {
  bones: Partial<Record<BoneRole, number>>;
  params: Partial<Record<BodyParamId, number>>;
  arms: { L: ArmChannelValues; R: ArmChannelValues };
}

export const ZERO_ARM: ArmChannelValues = { lift: 0, spread: 0, elbow: 0, wrist: 0, shoulder: 0 };

export interface ArmArchetype {
  id: string;
  label: string;
  L: ArmChannelValues;
  R: ArmChannelValues;
}

function arm(partial: Partial<ArmChannelValues> = {}): ArmChannelValues {
  return { ...ZERO_ARM, ...partial };
}

const relaxed = arm({ lift: 0.03, elbow: 0.10 });
const openLow = arm({ lift: 0.1, spread: 0.12, elbow: 0.08 });
const openChest = arm({ lift: 0.3, spread: 0.15, elbow: 0.1 });
const chest = arm({ lift: 0.1, elbow: 0.82 });
const clasp = arm({ lift: 0.1, elbow: 0.48, wrist: -0.08 });
const fist = arm({ lift: 0.03, elbow: 0.28, wrist: 0.15 });
const guard = arm({ lift: 0.12, elbow: 0.72, shoulder: 0.25 });
const shrug = arm({ lift: 0.14, elbow: 0.06, shoulder: 0.85 });
const offer = arm({ lift: 0.22, spread: 0.22, elbow: 0.04, wrist: 0.5 });
const still = arm({ lift: 0.01, elbow: 0.06 });

export const ARM_ARCHETYPES: Record<string, ArmArchetype> = {
  relaxed_low: { id: 'relaxed_low', label: 'Relaxed low', L: { ...relaxed }, R: { ...relaxed } },
  open_low: { id: 'open_low', label: 'Open low', L: { ...openLow }, R: { ...openLow, lift: 0.085, spread: 0.1 } },
  open_chest: { id: 'open_chest', label: 'Open chest', L: { ...openChest }, R: { ...openChest, lift: 0.265, spread: 0.13 } },
  one_hand_chest: { id: 'one_hand_chest', label: 'One hand at chest', L: { ...chest }, R: { ...relaxed } },
  one_hand_chest_r: { id: 'one_hand_chest_r', label: 'One hand at chest (right)', L: { ...relaxed }, R: { ...chest } },
  hands_together_low: { id: 'hands_together_low', label: 'Hands low together', L: { ...clasp }, R: { ...clasp } },
  fists_low: { id: 'fists_low', label: 'Fists low', L: { ...fist }, R: { ...fist } },
  guard_chest: { id: 'guard_chest', label: 'Guard chest', L: { ...guard }, R: { ...guard, lift: 0.11, elbow: 0.68 } },
  shoulder_shrug: { id: 'shoulder_shrug', label: 'Shoulder shrug', L: { ...shrug }, R: { ...shrug } },
  one_hand_offer: { id: 'one_hand_offer', label: 'One hand offered', L: { ...relaxed }, R: { ...offer } },
  one_hand_offer_l: { id: 'one_hand_offer_l', label: 'One hand offered (left)', L: { ...offer }, R: { ...relaxed } },
  weight_shift_only: { id: 'weight_shift_only', label: 'Weight shift only', L: { ...still }, R: { ...still } },
};

export type ArmArchetypeId = keyof typeof ARM_ARCHETYPES;

export function clonePose(pose: EmotionPoseSnapshot): EmotionPoseSnapshot {
  return {
    bones: { ...pose.bones },
    params: { ...pose.params },
    arms: {
      L: { ...pose.arms.L },
      R: { ...pose.arms.R },
    },
  };
}

export function emptyPose(): EmotionPoseSnapshot {
  return { bones: {}, params: {}, arms: { L: { ...ZERO_ARM }, R: { ...ZERO_ARM } } };
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function lerpPose(a: EmotionPoseSnapshot, b: EmotionPoseSnapshot, t: number): EmotionPoseSnapshot {
  const bones: Partial<Record<BoneRole, number>> = {};
  for (const role of new Set([...Object.keys(a.bones), ...Object.keys(b.bones)] as BoneRole[])) {
    bones[role] = lerp(a.bones[role] ?? 0, b.bones[role] ?? 0, t);
  }
  const params: Partial<Record<BodyParamId, number>> = {};
  for (const id of new Set([...Object.keys(a.params), ...Object.keys(b.params)] as BodyParamId[])) {
    params[id] = lerp(a.params[id] ?? 0, b.params[id] ?? 0, t);
  }
  const arms = {
    L: lerpArm(a.arms.L, b.arms.L, t),
    R: lerpArm(a.arms.R, b.arms.R, t),
  };
  return { bones, params, arms };
}

export function lerpArm(a: ArmChannelValues, b: ArmChannelValues, t: number): ArmChannelValues {
  return {
    lift: lerp(a.lift, b.lift, t),
    spread: lerp(a.spread, b.spread, t),
    elbow: lerp(a.elbow, b.elbow, t),
    wrist: lerp(a.wrist, b.wrist, t),
    shoulder: lerp(a.shoulder, b.shoulder, t),
  };
}

export function addPose(base: EmotionPoseSnapshot, overlay: EmotionPoseSnapshot, k: number): EmotionPoseSnapshot {
  if (k <= 0.0001) return clonePose(base);
  const bones: Partial<Record<BoneRole, number>> = { ...base.bones };
  for (const [role, value] of Object.entries(overlay.bones) as Array<[BoneRole, number]>) {
    bones[role] = (bones[role] ?? 0) + value * k;
  }
  const params: Partial<Record<BodyParamId, number>> = { ...base.params };
  for (const [id, value] of Object.entries(overlay.params) as Array<[BodyParamId, number]>) {
    params[id] = (params[id] ?? 0) + value * k;
  }
  return {
    bones,
    params,
    arms: {
      L: addArm(base.arms.L, overlay.arms.L, k),
      R: addArm(base.arms.R, overlay.arms.R, k),
    },
  };
}

export function addArm(base: ArmChannelValues, overlay: ArmChannelValues, k: number): ArmChannelValues {
  return {
    lift: base.lift + overlay.lift * k,
    spread: base.spread + overlay.spread * k,
    elbow: base.elbow + overlay.elbow * k,
    wrist: base.wrist + overlay.wrist * k,
    shoulder: base.shoulder + overlay.shoulder * k,
  };
}

export function scalePose(pose: EmotionPoseSnapshot, scale: number): EmotionPoseSnapshot {
  const copy = clonePose(pose);
  for (const key of Object.keys(copy.bones) as BoneRole[]) copy.bones[key] = (copy.bones[key] ?? 0) * scale;
  for (const key of Object.keys(copy.params) as BodyParamId[]) copy.params[key] = (copy.params[key] ?? 0) * scale;
  for (const side of ['L', 'R'] as const) {
    copy.arms[side] = {
      lift: copy.arms[side].lift * scale,
      spread: copy.arms[side].spread * scale,
      elbow: copy.arms[side].elbow * scale,
      wrist: copy.arms[side].wrist * scale,
      shoulder: copy.arms[side].shoulder * scale,
    };
  }
  return copy;
}

export function armChannelsToBones(
  profile: SowArmProfile,
  roles: RigRoles,
  side: 'L' | 'R',
  channels: ArmChannelValues,
): Record<string, number> {
  const out: Record<string, number> = {};
  const p = profile[side];
  if (!p.enabled) return out;
  const upperBone = boneForRole(roles, `upperarm_${side}` as BoneRole);
  const foreBone = boneForRole(roles, `forearm_${side}` as BoneRole);
  const handBone = boneForRole(roles, `hand_${side}` as BoneRole);
  const shoulderBone = boneForRole(roles, `shoulder_${side}` as BoneRole);
  const lift = Math.max(0, Math.min(1, channels.lift));
  const spread = Math.max(0, Math.min(1, channels.spread));
  const elbow = Math.max(0, Math.min(1, channels.elbow));
  const wrist = Math.max(-1, Math.min(1, channels.wrist));
  const shoulder = Math.max(-1, Math.min(1, channels.shoulder));
  const upper = lift * p.maxRaise * p.raiseSign + spread * p.maxSpread * p.spreadSign;
  const fore = elbow * p.maxElbow * p.bendSign;
  if (upperBone) out[upperBone.id] = upper;
  if (foreBone) out[foreBone.id] = fore;
  if (handBone) out[handBone.id] = wrist * 16 * (side === 'L' ? 1 : -1);
  if (shoulderBone) out[shoulderBone.id] = shoulder * 3.2 * p.raiseSign;
  return out;
}
