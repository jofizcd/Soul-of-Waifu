import type { SowBone, SowIkChain, SowSkeleton } from '../types';


export type EmotionFamilyId =
  | 'joy'
  | 'affection'
  | 'sadness'
  | 'anger'
  | 'fear'
  | 'surprise'
  | 'neutral';

export type BoneRole =
  | 'spine'
  | 'neck'
  | 'head'
  | 'shoulder_L'
  | 'upperarm_L'
  | 'forearm_L'
  | 'hand_L'
  | 'shoulder_R'
  | 'upperarm_R'
  | 'forearm_R'
  | 'hand_R';

export type BodyParamId =
  | 'SowAngleX'
  | 'SowAngleY'
  | 'SowAngleZ'
  | 'SowBodyAngleX'
  | 'SowBodyAngleY'
  | 'SowBodyAngleZ'
  | 'SowShoulderY';

export const BODY_PARAM_IDS: readonly BodyParamId[] = [
  'SowAngleX',
  'SowAngleY',
  'SowAngleZ',
  'SowBodyAngleX',
  'SowBodyAngleY',
  'SowBodyAngleZ',
  'SowShoulderY',
];

export interface ArmRoles {
  shoulder?: SowBone;
  upperarm?: SowBone;
  forearm?: SowBone;
  hand?: SowBone;
  chain?: SowIkChain;
  complete: boolean;
}

export interface RigRoles {
  spine?: SowBone;
  neck?: SowBone;
  head?: SowBone;
  arms: { L: ArmRoles; R: ArmRoles };
  tier: RigTier;
  missing: string[];
}

export type RigTier = 0 | 1 | 2 | 3;

export interface ArmLayerRef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  visible?: boolean;
  bone?: string;
  resolvedBone?: string;
  boneWeights?: Array<{ bone: string; weight: number }>;
  group?: string;
  role?: string;
}

export interface ArmSafetyInfo {
  L: boolean;
  R: boolean;
  reasons: string[];
}

function normalizedName(bone: SowBone): string {
  return `${bone.id} ${bone.slot || ''}`.toLowerCase();
}

function sideOfName(name: string): 'L' | 'R' | '' {
  if (/(?:^|[_\s-])l(?:$|[_\s-])/.test(name) || name.includes('left') || name.includes('лев')) return 'L';
  if (/(?:^|[_\s-])r(?:$|[_\s-])/.test(name) || name.includes('right') || name.includes('прав')) return 'R';
  return '';
}

function findCoreBone(skeleton: SowSkeleton, role: 'spine' | 'neck' | 'head'): SowBone | undefined {
  const exact = skeleton.bones.find((b) => b.id === role);
  if (exact) return exact;
  const slot = skeleton.bones.find((b) => b.slot === role);
  if (slot) return slot;
  const re = role === 'spine' ? /spine|torso|hip/ : role === 'neck' ? /neck/ : /head/;
  return skeleton.bones.find((b) => re.test(normalizedName(b)));
}

function findArmBone(skeleton: SowSkeleton, side: 'L' | 'R', kind: 'shoulder' | 'upperarm' | 'forearm' | 'hand'): SowBone | undefined {
  const exact = skeleton.bones.find((b) => b.id === `${kind}_${side}`);
  if (exact) return exact;
  if (kind !== 'upperarm') {
    const slotId = kind === 'hand' ? `hand_${side}` : kind === 'forearm' ? `elbow_${side}` : `shoulder_${side}`;
    const slot = skeleton.bones.find((b) => b.slot === slotId);
    if (slot) return slot;
  }
  const wanted = kind === 'upperarm' ? /upperarm|upper_arm|arm/ : kind === 'forearm' ? /forearm|elbow|предплеч/ : kind === 'hand' ? /hand|wrist|кисть/ : /shoulder|плеч/;
  const sideRe = side === 'L' ? /(?:^|[_\s-])l(?:$|[_\s-])|left|лев/ : /(?:^|[_\s-])r(?:$|[_\s-])|right|прав/;
  const candidates = skeleton.bones.filter((b) => wanted.test(normalizedName(b)) && sideRe.test(normalizedName(b)));
  if (candidates.length > 0) {
    if (kind === 'upperarm') return candidates.find((b) => !/shoulder|плеч/.test(normalizedName(b))) || candidates[0];
    return candidates[0];
  }
  if (kind === 'upperarm') {
    const shoulder = findArmBone(skeleton, side, 'shoulder');
    const child = shoulder ? skeleton.bones.find((b) => b.parent === shoulder.id) : undefined;
    if (child) return child;
    const forearm = skeleton.bones.find((b) => b.id === `forearm_${side}`);
    return forearm?.parent ? skeleton.bones.find((b) => b.id === forearm.parent) : undefined;
  }
  if (kind === 'forearm') {
    const upper = findArmBone(skeleton, side, 'upperarm');
    return upper ? skeleton.bones.find((b) => b.parent === upper.id) : undefined;
  }
  if (kind === 'hand') {
    const lower = findArmBone(skeleton, side, 'forearm');
    return lower ? skeleton.bones.find((b) => b.parent === lower.id) : undefined;
  }
  return undefined;
}

function armRoles(skeleton: SowSkeleton, side: 'L' | 'R'): ArmRoles {
  const upperarm = findArmBone(skeleton, side, 'upperarm');
  const forearm = findArmBone(skeleton, side, 'forearm');
  const hand = findArmBone(skeleton, side, 'hand');
  const shoulder = findArmBone(skeleton, side, 'shoulder');
  const chain = skeleton.ik?.find(
    (c) => (c.upper === upperarm?.id && c.lower === forearm?.id) || (c.upper === `upperarm_${side}` && c.lower === `forearm_${side}`),
  );
  const end = hand || (forearm ? skeleton.bones.find((b) => b.parent === forearm.id) : undefined);
  return {
    shoulder,
    upperarm,
    forearm,
    hand,
    chain,
    complete: !!upperarm && !!forearm && !!end,
  };
}

export function resolveRigRoles(skeleton: SowSkeleton | null | undefined): RigRoles {
  const emptyArm = (): ArmRoles => ({ complete: false });
  if (!skeleton || !Array.isArray(skeleton.bones) || skeleton.bones.length === 0) {
    return { arms: { L: emptyArm(), R: emptyArm() }, tier: 0, missing: ['skeleton'] };
  }
  const spine = findCoreBone(skeleton, 'spine');
  const neck = findCoreBone(skeleton, 'neck');
  const head = findCoreBone(skeleton, 'head');
  const arms = { L: armRoles(skeleton, 'L'), R: armRoles(skeleton, 'R') };
  const core = !!spine && !!neck && !!head;
  const tier: RigTier = !core ? (spine || neck || head ? 1 : 0) : arms.L.complete && arms.R.complete ? 3 : arms.L.complete || arms.R.complete ? 2 : 1;
  const missing: string[] = [];
  if (!spine) missing.push('spine');
  if (!neck) missing.push('neck');
  if (!head) missing.push('head');
  if (core) {
    if (!arms.L.complete) missing.push('arm_L');
    if (!arms.R.complete) missing.push('arm_R');
  }
  return { spine, neck, head, arms, tier, missing };
}

export function detectRigTier(skeleton: SowSkeleton | null | undefined): { tier: RigTier; missing: string[]; arms: { L: boolean; R: boolean } } {
  const roles = resolveRigRoles(skeleton);
  return { tier: roles.tier, missing: roles.missing, arms: { L: roles.arms.L.complete, R: roles.arms.R.complete } };
}

export function boneForRole(roles: RigRoles, role: BoneRole): SowBone | undefined {
  if (role === 'spine') return roles.spine;
  if (role === 'neck') return roles.neck;
  if (role === 'head') return roles.head;
  const side = role.endsWith('_L') ? 'L' : 'R';
  const kind = role.slice(0, role.length - 2) as 'shoulder' | 'upperarm' | 'forearm' | 'hand';
  return roles.arms[side][kind];
}

function isFaceOrHairLayer(layer: ArmLayerRef): boolean {
  if (layer.group === 'head' || layer.group === 'hair_back' || layer.group === 'hair_side' || layer.group === 'hair_front') return true;
  return /^(eye|iris|lid|brow|mouth|expr|blush|shadow|tears|sweat)/i.test(layer.role || '');
}

function isBaseLikeLayer(layer: ArmLayerRef): boolean {
  const id = String(layer.id || '').toLowerCase();
  return id === 'portrait' || id === 'base' || id === 'body' || id === 'torso' || id === 'skin' || id === 'shirt' ||
    id.includes('background') || id === 'bg' || id === 'backdrop';
}

export function detectArmSafety(
  skeleton: SowSkeleton | null | undefined,
  layers: ArmLayerRef[],
): ArmSafetyInfo {
  const roles = resolveRigRoles(skeleton);
  const out: ArmSafetyInfo = { L: true, R: true, reasons: [] };
  for (const side of ['L', 'R'] as const) {
    const arm = roles.arms[side];
    if (!arm.complete) {
      out[side] = false;
      out.reasons.push(`missing_arm_${side}`);
      continue;
    }
    const armBones = [arm.shoulder?.id, arm.upperarm?.id, arm.forearm?.id, arm.hand?.id].filter((v): v is string => !!v);
    const visible = layers.filter((l) => l.visible !== false);
    const onArm = (l: ArmLayerRef): boolean => {
      const bound = l.resolvedBone || l.bone;
      if (bound && armBones.includes(bound)) return true;
      return !!l.boneWeights?.some((w) => w.weight > 0.05 && armBones.includes(w.bone));
    };
    if (!visible.some(onArm)) {
      out[side] = false;
      out.reasons.push(`no_arm_layers_${side}`);
      continue;
    }
    const hand = arm.hand || arm.forearm;
    if (!hand) {
      out[side] = false;
      out.reasons.push(`missing_hand_${side}`);
      continue;
    }
    const pad = 30;
    const points: Array<[number, number]> = [[hand.x, hand.y]];
    if (arm.forearm) points.push([arm.forearm.x, arm.forearm.y]);
    if (arm.upperarm) points.push([arm.upperarm.x, arm.upperarm.y]);
    const x0 = Math.min(...points.map((p) => p[0])) - pad;
    const y0 = Math.min(...points.map((p) => p[1])) - pad;
    const x1 = Math.max(...points.map((p) => p[0])) + pad;
    const y1 = Math.max(...points.map((p) => p[1])) + pad;
    for (const layer of visible) {
      if (onArm(layer) || isBaseLikeLayer(layer) || isFaceOrHairLayer(layer)) continue;
      const overlaps = layer.x < x1 && layer.x + layer.w > x0 && layer.y < y1 && layer.y + layer.h > y0;
      if (!overlaps) continue;
      const centerOnArm =
        layer.x + layer.w / 2 >= x0 &&
        layer.x + layer.w / 2 <= x1 &&
        layer.y + layer.h / 2 >= y0 &&
        layer.y + layer.h / 2 <= y1;
      if (!centerOnArm) continue;
      const id = String(layer.id || '').toLowerCase();
      const outerwear = /coat|jacket|cloak|sleeve|outer|clothes|clothing|dress|пальто|плащ|куртк|рукав|пиджак|одежд/.test(id);
      if (outerwear) {
        out[side] = false;
        out.reasons.push(`unbound_${layer.id}_${side}`);
        break;
      }
    }
  }
  return out;
}

export { sideOfName };
