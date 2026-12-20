import type { SowEyeStateId, SowMouthStateId } from './sprites';
import type { SowRole } from './types';
import { resolveRoleFromName, bodyPartFromName } from './roles';

export type ParsedVariant =
  | { kind: 'eye'; state: SowEyeStateId; side: 'L' | 'R' | 'both' }
  | { kind: 'iris'; side: 'L' | 'R' | 'both' }
  | { kind: 'lid'; side: 'L' | 'R' | 'both' }
  | { kind: 'brow'; side: 'L' | 'R' | 'both' }
  | { kind: 'mouth'; state: SowMouthStateId }
  | { kind: 'effect'; role: 'tears' | 'sweat' | 'shadow' | 'blush'; id: string }
  | { kind: 'accessory'; id: string }
  | { kind: 'part'; part: 'torso' | 'shoulder_L' | 'shoulder_R' | 'upperarm_L' | 'upperarm_R' | 'forearm_L' | 'forearm_R' | 'hand_L' | 'hand_R' | 'head' };

export function parseVariantName(fileName: string): ParsedVariant | null {
  let n = fileName.toLowerCase().trim();

  if (
    n.startsWith('guide') ||
    n.startsWith('[guide]') ||
    n.startsWith('#guide') ||
    n.startsWith('#ref') ||
    n.startsWith('#slot') ||
    n.startsWith('#meta') ||
    n.includes('гайд') ||
    n.includes('трафарет') ||
    n.includes('инструкц') ||
    n.startsWith('mask_') ||
    n.startsWith('маска') ||
    n === 'base' ||
    n.startsWith('base_') ||
    n.startsWith('база')
  ) {
    return null;
  }

  n = n
    .replace(/^\[art\]\s*/i, '')
    .replace(/^#art[\/\s_-]+/i, '')
    .replace(/^art[_\s-]+/i, '')
    .replace(/^арт[_\s-]+/i, '');

  const side: 'L' | 'R' | 'both' =
    n.includes('_l') || n.includes('_0') || n.includes('лев')
      ? 'L'
      : n.includes('_r') || n.includes('_1') || n.includes('прав')
        ? 'R'
        : 'both';

  const tokens = n.split(/[\\/]+/).filter(Boolean);
  const leaf = (tokens[tokens.length - 1] || '').replace(/\.[a-z0-9]+$/, '');
  const eyeStateToken: SowEyeStateId | null = (
    ['open', 'half', 'closed', 'smile', 'sad', 'surprise'] as const
  ).includes(leaf as SowEyeStateId)
    ? (leaf as SowEyeStateId)
    : null;
  const mouthStateToken: SowMouthStateId | null = (
    ['closed', 'a_half', 'a', 'i', 'o', 'angry', 'sad'] as const
  ).includes(leaf as SowMouthStateId)
    ? (leaf as SowMouthStateId)
    : null;

  if (n.includes('shoulder') || n.includes('плеч')) return { kind: 'part', part: side === 'R' ? 'shoulder_R' : 'shoulder_L' };
  if (n.includes('forearm') || n.includes('предплеч')) return { kind: 'part', part: side === 'R' ? 'forearm_R' : 'forearm_L' };
  if (n.includes('upperarm') || n.includes('upper_arm')) return { kind: 'part', part: side === 'R' ? 'upperarm_R' : 'upperarm_L' };
  if (n.includes('hand') || n.includes('кисть')) return { kind: 'part', part: side === 'R' ? 'hand_R' : 'hand_L' };
  if (n.includes('arm_l') || n.includes('left_arm') || n.includes('рука_л')) return { kind: 'part', part: 'upperarm_L' };
  if (n.includes('arm_r') || n.includes('right_arm') || n.includes('рука_п')) return { kind: 'part', part: 'upperarm_R' };
  if (n.includes('torso') || n.includes('торс') || n.includes('body_part')) return { kind: 'part', part: 'torso' };
  if (n.includes('head') || n.includes('голов')) return { kind: 'part', part: 'head' };

  const resolved = resolveRoleFromName(n);
  if (resolved === 'iris_L' || resolved === 'iris_R') {
    return { kind: 'iris', side: resolved === 'iris_L' ? 'L' : 'R' };
  }
  if (resolved === 'brow_L' || resolved === 'brow_R') {
    return { kind: 'brow', side: resolved === 'brow_L' ? 'L' : 'R' };
  }
  if (resolved === 'lid_L' || resolved === 'lid_R') {
    return { kind: 'lid', side: resolved === 'lid_L' ? 'L' : 'R' };
  }

  if (n.includes('eye') || n.includes('blink') || n.includes('wink') || n.includes('глаз')) {
    const state: SowEyeStateId =
      eyeStateToken ??
      (n.includes('smile') || n.includes('happy') || n.includes('улыб')
        ? 'smile'
        : n.includes('half') || n.includes('jito') || n.includes('полу')
          ? 'half'
          : n.includes('sad') || n.includes('груст')
            ? 'sad'
            : n.includes('surprise') || n.includes('wide') || n.includes('удив')
              ? 'surprise'
              : n.includes('closed') || n.includes('blink') || n.includes('shut') || n.includes('закр')
                ? 'closed'
                : 'open');
    return { kind: 'eye', state, side };
  }

  if (n.includes('mouth') || n.includes('talk') || n.includes('рот')) {
    const state: SowMouthStateId =
      mouthStateToken ??
      (n.includes('a_half') || n.includes('half') || n.includes('полу')
        ? 'a_half'
        : n.includes('angry') || n.includes('зол')
          ? 'angry'
          : n.includes('sad') || n.includes('груст')
            ? 'sad'
            : n.includes('_i') || n.includes('smile') || n.includes('улыб')
              ? 'i'
              : n.includes('_o') || n.includes('round') || n.includes('круг')
                ? 'o'
                : n.includes('closed') || n.includes('закр')
                  ? 'closed'
                  : 'a');
    return { kind: 'mouth', state };
  }

  if (n.includes('tears') || n.includes('слез')) {
    return { kind: 'effect', role: 'tears', id: 'fx_tears' };
  }
  if (n.includes('sweat') || n.includes('пот')) {
    return { kind: 'effect', role: 'sweat', id: 'fx_sweat' };
  }
  if (n.includes('shadow') || n.includes('тень')) {
    return { kind: 'effect', role: 'shadow', id: 'fx_shadow' };
  }
  if (n.includes('blush') || n.includes('румян')) {
    return { kind: 'effect', role: 'blush', id: 'fx_blush' };
  }
  if (n.includes('acc') || n.includes('аксессуар') || n.includes('прядь')) {
    return { kind: 'accessory', id: `acc_${fileName.replace(/[^a-zA-Z0-9_-]/g, '_')}` };
  }

  return null;
}

export type PsdLayerRoleGuess =
  | 'base'
  | 'eyes'
  | 'mouth'
  | 'foreground'
  | 'accessory'
  | 'body'
  | 'arm_L'
  | 'arm_R'
  | 'shoulder_L'
  | 'shoulder_R'
  | 'upperarm_L'
  | 'upperarm_R'
  | 'forearm_L'
  | 'forearm_R'
  | 'hand_L'
  | 'hand_R'
  | 'head'
  | 'ignore'
  | SowRole;

export function guessPsdLayerRole(layerName: string): PsdLayerRoleGuess {
  const n = layerName.toLowerCase();
  if (
    n.startsWith('guide') ||
    n.startsWith('[guide]') ||
    n.startsWith('#guide') ||
    n.startsWith('#ref') ||
    n.startsWith('#slot') ||
    n.startsWith('#meta') ||
    n.includes('гайд') ||
    n.includes('трафарет')
  ) {
    return 'ignore';
  }
  const role = resolveRoleFromName(n);
  if (role) return role;
  const bodyPart = bodyPartFromName(n);
  if (bodyPart) return bodyPart === 'torso' ? 'body' : bodyPart;
  const left = /(?:^|[_\s-])l(?:$|[_\s-])/.test(n) || n.includes('left') || n.includes('лев');
  const right = /(?:^|[_\s-])r(?:$|[_\s-])/.test(n) || n.includes('right') || n.includes('прав');
  if (
    n.startsWith('guide') ||
    n.startsWith('[guide]') ||
    n.startsWith('#guide') ||
    n.startsWith('#ref') ||
    n.startsWith('#slot') ||
    n.startsWith('#meta') ||
    n.includes('гайд') ||
    n.includes('трафарет')
  ) {
    return 'ignore';
  }
  if (n.includes('arm') || n.includes('рук')) {
    return left ? 'arm_L' : right ? 'arm_R' : 'ignore';
  }
  if (n.includes('head') || n.includes('голов')) {
    return 'head';
  }
  if (n.includes('torso') || n.includes('торс') || n.includes('body_part')) {
    return 'body';
  }
  if (n.includes('base') || n.includes('body') || n.includes('тело') || n.includes('фон') || n.includes('лицо') || n.includes('skin')) {
    return 'base';
  }
  if (n.includes('eye') || n.includes('глаз')) {
    return 'eyes';
  }
  if (n.includes('mouth') || n.includes('рот')) {
    return 'mouth';
  }
  if (n.includes('bang') || n.includes('челк') || n.includes('fore') || n.includes('front')) {
    return 'foreground';
  }
  if (n.includes('hair') || n.includes('акс') || n.includes('acc') || n.includes('ribbon') || n.includes('bow')) {
    return 'accessory';
  }
  return 'ignore';
}

export function psdAnatomyRole(path: string) {
  const parts = path.toLowerCase().split(/[\\/]/).map(name => name.trim());
  const leaf = parts.at(-1) || '';
  if (parts.some(name => /^(?:#(?:guide|ref|meta|slot)|\[guide\]|(?:guides?|refs?|references?|meta|slots?|гайды?|трафареты?)(?:$|[._ -]))/.test(name))) return 'ignore';
  if (/necklace|ожерель|колье/.test(leaf)) return 'accessory';
  if (/neck|шея|шеи/.test(leaf)) return 'neck';
  if (/^(head_base|head|голова)$/.test(leaf)) return 'head';
  if (/^(base|portrait|skin|портрет|основа|база)([._ -]|$)/.test(leaf)) return 'base';
  if (/hair|волос|пряд|ч[её]лк|bang/.test(path.toLowerCase())) {
    for (const name of parts.reverse()) {
      if (/front|bang|ч[её]лк|перед/.test(name)) return 'hair_front';
      if (/back|rear|зад|затыл/.test(name)) return 'hair_back';
      if (/side|бок|височ/.test(name)) return 'hair_side';
    }
    return 'hair_front';
  }
  if (parts.includes('neck')) return 'neck';
  if (guessPsdLayerRole(leaf) === 'base') return 'custom';
  return undefined;
}
