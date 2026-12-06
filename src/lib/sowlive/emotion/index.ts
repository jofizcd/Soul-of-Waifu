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
    if ((claims.bones?.get(id) ?? 0) > 0.02) continue;
    bones[id] = value;
  }
  const params: Record<string, number> = {};
  for (const [id, value] of Object.entries(frame.params)) {
    if ((claims.params?.get(id) ?? 0) > 0.02) continue;
    params[id] = value;
  }
  const ik: EmotionBodyOutput['ik'] = {};
  for (const [id, value] of Object.entries(frame.ik)) {
    if ((claims.ik?.get(id) ?? 0) > 0.02) continue;
    ik[id] = value;
  }
  const hasAny = Object.keys(bones).length > 0 || Object.keys(params).length > 0 || Object.keys(ik).length > 0;
  return { bones, params, ik, weight: hasAny ? frame.weight : 0 };
}

export function filterEmotionFrameForRig(
  frame: EmotionBodyOutput,
  skeleton: SowSkeleton | null | undefined,
  claims: EmotionBodyClaims,
): EmotionBodyOutput {
  const out = filterEmotionFrame(frame, claims);
  for (const chain of skeleton?.ik || []) {
    const side = chain.upper.endsWith('_L') || chain.id.endsWith('_L') ? 'L' : 'R';
    const chainClaimed = (claims.ik?.get(chain.id) ?? 0) > 0.02;
    const upperClaimed = (claims.bones?.get(chain.upper) ?? 0) > 0.02;
    const lowerClaimed = (claims.bones?.get(chain.lower) ?? 0) > 0.02;
    if (!chainClaimed && !upperClaimed && !lowerClaimed) continue;
    delete out.ik[chain.id];
    for (const [id] of Object.entries(out.bones)) {
      if (id === chain.upper || id === chain.lower) delete out.bones[id];
      if (id === `shoulder_${side}` || id === `upperarm_${side}` || id === `forearm_${side}` || id === `hand_${side}`) delete out.bones[id];
    }
  }
  const hasAny = Object.keys(out.bones).length > 0 || Object.keys(out.params).length > 0 || Object.keys(out.ik).length > 0;
  out.weight = hasAny ? out.weight : 0;
  return out;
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
