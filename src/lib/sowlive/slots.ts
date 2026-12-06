import type { SowAnchors, SowGroup, SowLayer, SowRole, SowZMode } from './types';
import { bodyPartFromName, defaultMaskForRole } from './roles';

export type SowSlotCategory = 'body' | 'face' | 'hair' | 'details';

export type SowAnatomySlotId =
  | 'torso'
  | 'neck'
  | 'head_base'
  | 'shoulder_L'
  | 'shoulder_R'
  | 'upperarm_L'
  | 'upperarm_R'
  | 'forearm_L'
  | 'forearm_R'
  | 'hand_L'
  | 'hand_R'
  | 'eye_L'
  | 'eye_R'
  | 'iris_L'
  | 'iris_R'
  | 'lid_L'
  | 'lid_R'
  | 'brow_L'
  | 'brow_R'
  | 'mouth'
  | 'blush'
  | 'shadow'
  | 'hair_front'
  | 'hair_side'
  | 'hair_back'
  | 'accessory'
  | 'tears'
  | 'sweat'
  | 'foreground'
  | 'custom';

export interface SowAnatomySlotSpec {
  id: SowAnatomySlotId;
  category: SowSlotCategory;
  labelKey: string;
  group: SowGroup;
  role?: SowRole;
  bone?: string;
  zMode?: SowZMode;
  zOffset?: number;
  parallax?: number;
  needsPhysics?: boolean;
  masksEye?: boolean;
  priority: 'core' | 'recommended' | 'optional';
}

export const SOW_ANATOMY_SLOTS: readonly SowAnatomySlotSpec[] = [
  {
    id: 'head_base',
    category: 'body',
    labelKey: 'sowliveSlotHeadBase',
    group: 'head',
    bone: 'head',
    zMode: 'behind_face',
    zOffset: 0,
    parallax: 1.0,
    priority: 'core',
  },
  {
    id: 'neck',
    category: 'body',
    labelKey: 'sowliveSlotNeck',
    group: 'body',
    bone: 'neck',
    zMode: 'behind_face',
    zOffset: -1,
    parallax: 0.9,
    priority: 'recommended',
  },
  {
    id: 'torso',
    category: 'body',
    labelKey: 'sowliveSlotTorso',
    group: 'body',
    bone: 'spine',
    zMode: 'behind_body',
    zOffset: 0,
    parallax: 0.8,
    priority: 'core',
  },
  {
    id: 'shoulder_L',
    category: 'body',
    labelKey: 'sowliveSlotShoulderL',
    group: 'body',
    bone: 'shoulder_L',
    zMode: 'behind_body',
    zOffset: 1,
    priority: 'optional',
  },
  {
    id: 'shoulder_R',
    category: 'body',
    labelKey: 'sowliveSlotShoulderR',
    group: 'body',
    bone: 'shoulder_R',
    zMode: 'behind_body',
    zOffset: 1,
    priority: 'optional',
  },
  {
    id: 'upperarm_L',
    category: 'body',
    labelKey: 'sowliveSlotUpperarmL',
    group: 'body',
    bone: 'upperarm_L',
    zMode: 'behind_body',
    zOffset: 2,
    priority: 'optional',
  },
  {
    id: 'upperarm_R',
    category: 'body',
    labelKey: 'sowliveSlotUpperarmR',
    group: 'body',
    bone: 'upperarm_R',
    zMode: 'behind_body',
    zOffset: 2,
    priority: 'optional',
  },
  {
    id: 'forearm_L',
    category: 'body',
    labelKey: 'sowliveSlotForearmL',
    group: 'body',
    bone: 'forearm_L',
    zMode: 'above_face',
    zOffset: 1,
    priority: 'optional',
  },
  {
    id: 'forearm_R',
    category: 'body',
    labelKey: 'sowliveSlotForearmR',
    group: 'body',
    bone: 'forearm_R',
    zMode: 'above_face',
    zOffset: 1,
    priority: 'optional',
  },
  {
    id: 'hand_L',
    category: 'body',
    labelKey: 'sowliveSlotHandL',
    group: 'body',
    bone: 'hand_L',
    zMode: 'above_face',
    zOffset: 2,
    priority: 'optional',
  },
  {
    id: 'hand_R',
    category: 'body',
    labelKey: 'sowliveSlotHandR',
    group: 'body',
    bone: 'hand_R',
    zMode: 'above_face',
    zOffset: 2,
    priority: 'optional',
  },
  {
    id: 'eye_L',
    category: 'face',
    labelKey: 'sowliveSlotEyeL',
    group: 'head',
    role: 'eye_L',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 1,
    parallax: 1.05,
    priority: 'core',
  },
  {
    id: 'eye_R',
    category: 'face',
    labelKey: 'sowliveSlotEyeR',
    group: 'head',
    role: 'eye_R',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 1,
    parallax: 1.05,
    priority: 'core',
  },
  {
    id: 'iris_L',
    category: 'face',
    labelKey: 'sowliveSlotIrisL',
    group: 'head',
    role: 'iris_L',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 3,
    parallax: 1.05,
    masksEye: true,
    priority: 'recommended',
  },
  {
    id: 'iris_R',
    category: 'face',
    labelKey: 'sowliveSlotIrisR',
    group: 'head',
    role: 'iris_R',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 3,
    parallax: 1.05,
    masksEye: true,
    priority: 'recommended',
  },
  {
    id: 'lid_L',
    category: 'face',
    labelKey: 'sowliveSlotLidL',
    group: 'head',
    role: 'lid_L',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 4,
    priority: 'optional',
  },
  {
    id: 'lid_R',
    category: 'face',
    labelKey: 'sowliveSlotLidR',
    group: 'head',
    role: 'lid_R',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 4,
    priority: 'optional',
  },
  {
    id: 'brow_L',
    category: 'face',
    labelKey: 'sowliveSlotBrowL',
    group: 'head',
    role: 'brow_L',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 5,
    priority: 'recommended',
  },
  {
    id: 'brow_R',
    category: 'face',
    labelKey: 'sowliveSlotBrowR',
    group: 'head',
    role: 'brow_R',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 5,
    priority: 'recommended',
  },
  {
    id: 'mouth',
    category: 'face',
    labelKey: 'sowliveSlotMouth',
    group: 'head',
    role: 'mouth',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 0,
    parallax: 1.05,
    priority: 'core',
  },
  {
    id: 'blush',
    category: 'face',
    labelKey: 'sowliveSlotBlush',
    group: 'head',
    role: 'blush',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 5,
    priority: 'optional',
  },
  {
    id: 'shadow',
    category: 'face',
    labelKey: 'sowliveSlotShadow',
    group: 'head',
    role: 'shadow',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 8,
    priority: 'optional',
  },
  {
    id: 'hair_front',
    category: 'hair',
    labelKey: 'sowliveSlotHairFront',
    group: 'hair_front',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 10,
    parallax: 1.15,
    needsPhysics: true,
    priority: 'recommended',
  },
  {
    id: 'hair_side',
    category: 'hair',
    labelKey: 'sowliveSlotHairSide',
    group: 'hair_side',
    bone: 'head',
    zMode: 'behind_face',
    zOffset: 1,
    parallax: 1.0,
    needsPhysics: true,
    priority: 'optional',
  },
  {
    id: 'hair_back',
    category: 'hair',
    labelKey: 'sowliveSlotHairBack',
    group: 'hair_back',
    bone: 'head',
    zMode: 'behind_body',
    zOffset: -1,
    parallax: 1.0,
    needsPhysics: true,
    priority: 'recommended',
  },
  {
    id: 'accessory',
    category: 'details',
    labelKey: 'sowliveSlotAccessory',
    group: 'hair_front',
    role: 'accessory',
    bone: 'head',
    zMode: 'above_hair',
    zOffset: 0,
    parallax: 1.15,
    needsPhysics: true,
    priority: 'optional',
  },
  {
    id: 'tears',
    category: 'details',
    labelKey: 'sowliveSlotTears',
    group: 'head',
    role: 'tears',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 6,
    priority: 'optional',
  },
  {
    id: 'sweat',
    category: 'details',
    labelKey: 'sowliveSlotSweat',
    group: 'head',
    role: 'sweat',
    bone: 'head',
    zMode: 'above_face',
    zOffset: 6,
    priority: 'optional',
  },
  {
    id: 'foreground',
    category: 'details',
    labelKey: 'sowliveSlotForeground',
    group: 'hair_front',
    role: 'foreground',
    zMode: 'above_all',
    zOffset: 0,
    priority: 'optional',
  },
  {
    id: 'custom',
    category: 'details',
    labelKey: 'sowliveSlotCustom',
    group: 'head',
    priority: 'optional',
  },
];

const SLOT_MAP = new Map<SowAnatomySlotId, SowAnatomySlotSpec>(SOW_ANATOMY_SLOTS.map((s) => [s.id, s]));

export function slotSpec(id: SowAnatomySlotId | string | undefined | null): SowAnatomySlotSpec | null {
  if (!id) return null;
  return SLOT_MAP.get(id as SowAnatomySlotId) ?? null;
}

export function isKnownSlotId(id: string | undefined | null): id is SowAnatomySlotId {
  return !!id && SLOT_MAP.has(id as SowAnatomySlotId);
}

export function inferLayerSlot(
  layer: Pick<SowLayer, 'id' | 'group' | 'role' | 'bone' | 'part'>,
): SowAnatomySlotId {
  if (layer.part && isKnownSlotId(layer.part)) return layer.part;

  if (layer.role) {
    if (layer.role === 'eyes') return 'eye_L';
    if (isKnownSlotId(layer.role)) return layer.role;
  }

  if (layer.bone) {
    if (layer.bone === 'spine') return 'torso';
    if (layer.bone === 'neck') return 'neck';
    if (isKnownSlotId(layer.bone)) return layer.bone;
  }

  const byName = bodyPartFromName(layer.id);
  if (byName && isKnownSlotId(byName)) return byName;

  const idLow = (layer.id || '').toLowerCase();
  if (idLow === 'neck' || idLow.includes('neck') || idLow.includes('шея')) return 'neck';
  if (layer.group === 'hair_front') return 'hair_front';
  if (layer.group === 'hair_side') return 'hair_side';
  if (layer.group === 'hair_back') return 'hair_back';
  if (layer.group === 'body') return 'torso';
  if (idLow === 'portrait' || idLow === 'base' || layer.group === 'head') return 'head_base';

  return 'custom';
}

export function applySlotToLayer<
  T extends Pick<SowLayer, 'id' | 'group' | 'role' | 'bone' | 'part' | 'zMode' | 'zOffset' | 'parallax' | 'mask'>,
>(layer: T, slotId: SowAnatomySlotId, allLayers: readonly Pick<SowLayer, 'id'>[] = []): T {
  const spec = slotSpec(slotId);
  if (!spec || slotId === 'custom') {
    layer.part = undefined;
    return layer;
  }

  layer.part = slotId;
  layer.group = spec.group;
  layer.role = spec.role;
  layer.bone = spec.bone;
  layer.zMode = spec.zMode;
  layer.zOffset = spec.zOffset;
  if (typeof spec.parallax === 'number') {
    layer.parallax = spec.parallax;
  }
  if (spec.masksEye && spec.role) {
    const autoMask = defaultMaskForRole(spec.role, allLayers.map((l) => l.id));
    if (autoMask) layer.mask = autoMask;
  } else if (!spec.masksEye && layer.mask && /^eye(_mask)?_[LR]$/.test(layer.mask)) {
    layer.mask = '';
  }
  return layer;
}

export interface ModelReadinessReport {
  hasBase: boolean;
  hasEyes: boolean;
  hasMouth: boolean;
  hasHairLayers: boolean;
  hasNeckAndChin: boolean;
  score: number;
}

export function computeModelReadiness(
  layers: readonly Pick<SowLayer, 'id' | 'group' | 'role' | 'bone' | 'part' | 'visible'>[],
  anchors?: SowAnchors | null,
): ModelReadinessReport {
  const slots = new Set(layers.filter((l) => l.visible !== false).map((l) => inferLayerSlot(l)));
  const hasBase =
    slots.has('head_base') ||
    slots.has('torso') ||
    layers.some((l) => l.id === 'portrait' || l.id === 'base');
  const hasEyes =
    (slots.has('eye_L') && slots.has('eye_R')) ||
    layers.some((l) => l.role === 'eyes');
  const hasMouth = slots.has('mouth');
  const hasHairLayers = slots.has('hair_front') || slots.has('hair_side') || slots.has('hair_back');
  const hasNeckAndChin = Boolean(
    anchors &&
      Number.isFinite(anchors.neck_y) &&
      Number.isFinite(anchors.jaw?.chin) &&
      anchors.neck_y > anchors.head.cy &&
      anchors.jaw.chin > anchors.head.cy,
  );

  let score = 0;
  if (hasBase) score += 25;
  if (hasEyes) score += 25;
  if (hasMouth) score += 20;
  if (hasNeckAndChin) score += 15;
  if (hasHairLayers) score += 15;

  return {
    hasBase,
    hasEyes,
    hasMouth,
    hasHairLayers,
    hasNeckAndChin,
    score,
  };
}
