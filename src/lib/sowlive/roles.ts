import type { SowGroup, SowRole, SowZMode } from './types';

export type SowRoleSide = 'L' | 'R';

export interface SowRoleSpec {
  role: SowRole;
  side: SowRoleSide | null;
  family: 'eye' | 'iris' | 'lid' | 'brow' | 'mouth' | 'expression' | 'effect' | 'body' | 'other';
  defaultGroup: SowGroup;
  defaultZMode?: SowZMode;
  defaultZOffset?: number;
  masksEye?: boolean;
  replacesBrowDeform?: boolean;
}

const FACE = 'head' as const;

function spec(
  role: SowRole,
  family: SowRoleSpec['family'],
  side: SowRoleSide | null,
  extra: Partial<SowRoleSpec> = {},
): SowRoleSpec {
  return {
    role,
    side,
    family,
    defaultGroup: FACE,
    ...extra,
  };
}

export const SOW_ROLE_SPECS: Record<SowRole, SowRoleSpec> = {
  eye_L: spec('eye_L', 'eye', 'L', { defaultZMode: 'above_face', defaultZOffset: 1 }),
  eye_R: spec('eye_R', 'eye', 'R', { defaultZMode: 'above_face', defaultZOffset: 1 }),
  eyes: spec('eyes', 'eye', null, { defaultZMode: 'above_face', defaultZOffset: 1 }),
  lid_L: spec('lid_L', 'lid', 'L', { defaultZMode: 'above_face' }),
  lid_R: spec('lid_R', 'lid', 'R', { defaultZMode: 'above_face' }),
  iris_L: spec('iris_L', 'iris', 'L', {
    defaultZMode: 'above_face',
    defaultZOffset: 3,
    masksEye: true,
  }),
  iris_R: spec('iris_R', 'iris', 'R', {
    defaultZMode: 'above_face',
    defaultZOffset: 3,
    masksEye: true,
  }),
  brow_L: spec('brow_L', 'brow', 'L', {
    defaultZMode: 'above_face',
    defaultZOffset: 2,
    replacesBrowDeform: true,
  }),
  brow_R: spec('brow_R', 'brow', 'R', {
    defaultZMode: 'above_face',
    defaultZOffset: 2,
    replacesBrowDeform: true,
  }),
  mouth: spec('mouth', 'mouth', null, { defaultZMode: 'above_face' }),
  expr: spec('expr', 'expression', null, { defaultZMode: 'above_face' }),
  blush: spec('blush', 'effect', null, { defaultZMode: 'above_face' }),
  shadow: spec('shadow', 'effect', null, { defaultZMode: 'above_face' }),
  tears: spec('tears', 'effect', null, { defaultZMode: 'above_face', defaultZOffset: 2 }),
  sweat: spec('sweat', 'effect', null, { defaultZMode: 'above_face', defaultZOffset: 2 }),
  foreground: spec('foreground', 'other', null, { defaultGroup: 'hair_front', defaultZMode: 'above_all' }),
  accessory: spec('accessory', 'body', null, { defaultGroup: 'hair_front', defaultZMode: 'above_hair' }),
};

export const SOW_ROLES = Object.keys(SOW_ROLE_SPECS) as SowRole[];

export function roleSpec(role: SowRole | undefined | null): SowRoleSpec | null {
  return role ? SOW_ROLE_SPECS[role] ?? null : null;
}

export function roleSide(role: SowRole | undefined | null): SowRoleSide | null {
  return roleSpec(role)?.side ?? null;
}

export function isEyeRole(role: SowRole | undefined | null): boolean {
  return roleSpec(role)?.family === 'eye';
}

export function isIrisRole(role: SowRole | undefined | null): boolean {
  return roleSpec(role)?.family === 'iris';
}

export function isLidRole(role: SowRole | undefined | null): boolean {
  return roleSpec(role)?.family === 'lid';
}

export function isBrowRole(role: SowRole | undefined | null): boolean {
  return roleSpec(role)?.family === 'brow';
}

export function isMouthRole(role: SowRole | undefined | null): boolean {
  return role === 'mouth';
}

export function isFaceArtRole(role: SowRole | undefined | null): boolean {
  const family = roleSpec(role)?.family;
  return family === 'eye' || family === 'iris' || family === 'lid' || family === 'brow' || family === 'mouth';
}

export function defaultMaskForRole(
  role: SowRole | undefined | null,
  availableIds: ReadonlySet<string> | readonly string[],
): string | undefined {
  const side = roleSide(role);
  if (!side) return undefined;
  const has = (id: string) =>
    Array.isArray(availableIds) ? availableIds.includes(id) : (availableIds as ReadonlySet<string>).has(id);
  if (isIrisRole(role)) {
    const eye = `eye_${side}`;
    if (has(eye)) return eye;
    const mask = `eye_mask_${side}`;
    return has(mask) ? mask : undefined;
  }
  return undefined;
}

function sideFromName(n: string): SowRoleSide | null {
  if (/_l(?:\b|_)|left|лев|0\b/.test(n)) return 'L';
  if (/_r(?:\b|_)|right|прав|1\b/.test(n)) return 'R';
  return null;
}

export function resolveRoleFromName(fileName: string): SowRole | undefined {
  const n = String(fileName || '').toLowerCase();
  if (!n) return undefined;
  if (n.includes('guide') || n.includes('mask_') || n.includes('маска')) return undefined;
  const side = sideFromName(n);
  if (n.includes('iris') || n.includes('pupil') || n.includes('зрач')) {
    return side === 'L' ? 'iris_L' : side === 'R' ? 'iris_R' : undefined;
  }
  if (n.includes('brow') || n.includes('eyebrow') || n.includes('бров')) {
    return side === 'L' ? 'brow_L' : side === 'R' ? 'brow_R' : undefined;
  }
  if (n.includes('lid') || n.includes('eyelid') || n.includes('век')) {
    return side === 'L' ? 'lid_L' : side === 'R' ? 'lid_R' : undefined;
  }
  if (n.includes('eye') || n.includes('blink') || n.includes('wink') || n.includes('глаз')) {
    return side === 'L' ? 'eye_L' : side === 'R' ? 'eye_R' : 'eyes';
  }
  if (n.includes('mouth') || n.includes('lip') || n.includes('рот')) return 'mouth';
  if (n.includes('tears') || n.includes('слез')) return 'tears';
  if (n.includes('sweat') || n.includes('пот')) return 'sweat';
  if (n.includes('shadow') || n.includes('тень')) return 'shadow';
  if (n.includes('blush') || n.includes('румян')) return 'blush';
  if (n.includes('foreground') || n.includes('перед')) return 'foreground';
  if (n.includes('acc') || n.includes('аксессуар')) return 'accessory';
  return undefined;
}

export function resolveGroupFromName(fileName: string): SowGroup {
  const n = String(fileName || '').toLowerCase();
  if (n.includes('hair') && n.includes('back')) return 'hair_back';
  if (n.includes('hair') && n.includes('side')) return 'hair_side';
  if (n.includes('hair') || n.includes('волос')) return 'hair_front';
  if (n.includes('body') || n.includes('torso') || n.includes('cloth') || n.includes('shirt') || n.includes('тело')) {
    return 'body';
  }
  return 'head';
}

export function bodyPartFromName(
  fileName: string,
): 'shoulder_L' | 'shoulder_R' | 'upperarm_L' | 'upperarm_R' | 'forearm_L' | 'forearm_R' | 'hand_L' | 'hand_R' | 'torso' | 'head' | null {
  const n = String(fileName || '').toLowerCase();
  const side = sideFromName(n);
  if (n.includes('shoulder') || n.includes('плеч')) return side === 'R' ? 'shoulder_R' : side === 'L' ? 'shoulder_L' : null;
  if (n.includes('forearm') || n.includes('предплеч')) return side === 'R' ? 'forearm_R' : side === 'L' ? 'forearm_L' : null;
  if (n.includes('upperarm') || n.includes('upper_arm') || n.includes('плечо')) {
    return side === 'R' ? 'upperarm_R' : side === 'L' ? 'upperarm_L' : null;
  }
  if (n.includes('hand') || n.includes('кисть')) return side === 'R' ? 'hand_R' : side === 'L' ? 'hand_L' : null;
  if (n.includes('torso') || n.includes('торс') || n.includes('body_part')) return 'torso';
  if (n.includes('head') || n.includes('голов')) return 'head';
  return null;
}
