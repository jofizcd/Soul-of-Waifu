export * from './rig';
export * from './arm-profile';
export * from './channels';
export * from './acts';
export * from './safety';
export * from './performance';

import type { SowSkeleton } from '../types';
import {
  EMOTION_ACTS,
  EMOTION_ACCENTS,
  EMOTION_FAMILY,
  actToBodyConfig,
  canonicalEmotion,
} from './acts';
import type { EmotionBodyClaims, EmotionBodyOutput } from './performance';

export const EMOTION_BODY_CONFIGS = (() => {
  const out: Record<string, ReturnType<typeof actToBodyConfig>> = {};
  for (const emotion of Object.keys(EMOTION_ACTS)) out[emotion] = actToBodyConfig(emotion);
  return out;
})();

export { EMOTION_ACCENTS, EMOTION_FAMILY, canonicalEmotion };

export function filterEmotionFrame(frame: EmotionBodyOutput, claims: EmotionBodyClaims): EmotionBodyOutput {
  const bones: Record<string, number> = {};
  for (const [id, value] of Object.entries(frame.bones)) {
    const available = 1 - (claims.bones?.get(id) ?? 0);
    if (available > 0) bones[id] = value * available;
  }
  const params: Record<string, number> = {};
  for (const [id, value] of Object.entries(frame.params)) {
    const available = 1 - (claims.params?.get(id) ?? 0);
    if (available > 0) params[id] = value * available;
  }
  const ik: EmotionBodyOutput['ik'] = {};
  for (const [id, value] of Object.entries(frame.ik)) {
    const available = 1 - (claims.ik?.get(id) ?? 0);
    if (available > 0) ik[id] = { ...value, weight: value.weight * available };
  }
  const hasAny = Object.keys(bones).length > 0 || Object.keys(params).length > 0 || Object.keys(ik).length > 0;
  return { bones, params, ik, weight: hasAny ? frame.weight : 0 };
}

export function filterEmotionFrameForRig(
  frame: EmotionBodyOutput,
  skeleton: SowSkeleton | null | undefined,
  claims: EmotionBodyClaims,
): EmotionBodyOutput {
  if (!skeleton?.ik?.length || (!claims.bones?.size && !claims.ik?.size)) return filterEmotionFrame(frame, claims);
  const bones = new Map(claims.bones);
  const ik = new Map(claims.ik);
  for (const chain of skeleton.ik) {
    const weight = Math.max(ik.get(chain.id) ?? 0, bones.get(chain.upper) ?? 0, bones.get(chain.lower) ?? 0);
    if (!weight) continue;
    ik.set(chain.id, weight);
    const side = chain.upper.endsWith('_L') || chain.id.endsWith('_L') ? 'L' : 'R';
    for (const id of [chain.upper, chain.lower, `shoulder_${side}`, `hand_${side}`]) {
      bones.set(id, Math.max(weight, bones.get(id) ?? 0));
    }
  }
  return filterEmotionFrame(frame, { ...claims, bones, ik });
}

export function compensateEmotionIk(
  skeleton: SowSkeleton,
  boneDeltas: Map<string, number>,
  targets: Map<string, { x: number; y: number; weight: number; natural?: boolean; bend?: 1 | -1 }>,
): Map<string, { x: number; y: number; weight: number; natural?: boolean; bend?: 1 | -1 }> {
  void skeleton;
  void boneDeltas;
  return new Map(targets);
}
