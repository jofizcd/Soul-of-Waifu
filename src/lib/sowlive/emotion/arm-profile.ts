import type { SowAnchors, SowArmProfile, SowArmProfileSide, SowBodyEmotionConfig, SowSkeleton } from '../types';
import { resolveRigRoles, type RigRoles } from './rig';
import { anchorHead, chinY, emotionTorso, pointInEllipse, type EmotionTorso, type HeadEllipse } from './safety';

export const ARM_PROFILE_VERSION = 1 as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

function fallbackSide(enabled = false): SowArmProfileSide {
  return {
    enabled,
    raiseSign: 1,
    spreadSign: 1,
    bendSign: -1,
    maxRaise: 0,
    maxSpread: 0,
    maxElbow: 0,
    neutralUpper: 90,
    neutralFore: 90,
    handLength: 0,
    faceClearance: 1.08,
    torsoClearance: 1.04,
    drawOrder: 'auto',
  };
}

export function fallbackArmProfile(): SowArmProfile {
  return { version: 1, L: fallbackSide(false), R: fallbackSide(false), source: 'fallback' };
}

interface ArmGeometry {
  shoulder: [number, number];
  upper: [number, number];
  fore: [number, number];
  hand: [number, number];
  l1: number;
  l2: number;
  baseUpper: number;
  baseFore: number;
  baseHandY: number;
}

function armGeometry(skeleton: SowSkeleton, roles: RigRoles, side: 'L' | 'R'): ArmGeometry | null {
  const arm = roles.arms[side];
  if (!arm.upperarm || !arm.forearm) return null;
  const upper = [arm.upperarm.x, arm.upperarm.y] as [number, number];
  const fore = [arm.forearm.x, arm.forearm.y] as [number, number];
  const handBone = arm.hand;
  const hand = handBone
    ? ([handBone.x, handBone.y] as [number, number])
    : ([fore[0] + Math.cos((arm.forearm.angle * Math.PI) / 180) * arm.forearm.length, fore[1] + Math.sin((arm.forearm.angle * Math.PI) / 180) * arm.forearm.length] as [number, number]);
  const shoulder = [arm.upperarm.x, arm.upperarm.y] as [number, number];
  const l1 = Math.hypot(fore[0] - upper[0], fore[1] - upper[1]);
  const l2 = Math.hypot(hand[0] - fore[0], hand[1] - fore[1]);
  if (l1 < 8 || l2 < 8) return null;
  return {
    shoulder,
    upper,
    fore,
    hand,
    l1,
    l2,
    baseUpper: (Math.atan2(fore[1] - upper[1], fore[0] - upper[0]) * 180) / Math.PI,
    baseFore: (Math.atan2(hand[1] - fore[1], hand[0] - fore[0]) * 180) / Math.PI,
    baseHandY: hand[1],
  };
}

function evaluateLocal(geom: ArmGeometry, upperDelta: number, foreDelta: number): { elbow: [number, number]; hand: [number, number] } {
  const a1 = ((geom.baseUpper + upperDelta) * Math.PI) / 180;
  const a2 = ((geom.baseFore + upperDelta + foreDelta) * Math.PI) / 180;
  const elbow: [number, number] = [geom.upper[0] + Math.cos(a1) * geom.l1, geom.upper[1] + Math.sin(a1) * geom.l1];
  const hand: [number, number] = [elbow[0] + Math.cos(a2) * geom.l2, elbow[1] + Math.sin(a2) * geom.l2];
  return { elbow, hand };
}

function outward(side: 'L' | 'R', x: number, spineX: number): number {
  return side === 'L' ? spineX - x : x - spineX;
}

function localSafe(
  geom: ArmGeometry,
  side: 'L' | 'R',
  upperDelta: number,
  foreDelta: number,
  head: HeadEllipse,
  torso: EmotionTorso | null,
  spineX: number,
  canvasW: number,
  canvasH: number,
  chin: number,
  sideProfile: SowArmProfileSide,
): boolean {
  const { elbow, hand } = evaluateLocal(geom, upperDelta, foreDelta);
  if (!Number.isFinite(hand[0]) || !Number.isFinite(hand[1]) || !Number.isFinite(elbow[0]) || !Number.isFinite(elbow[1])) return false;
  if (hand[0] < 2 || hand[0] > canvasW - 2 || hand[1] < 2 || hand[1] > canvasH - 2) return false;
  if (hand[1] < chin + 4) return false;
  if (pointInEllipse(hand[0], hand[1], head, sideProfile.faceClearance)) return false;
  if (torso && pointInEllipse(hand[0], hand[1], torso, sideProfile.torsoClearance)) return false;
  if (torso && pointInEllipse(elbow[0], elbow[1], torso, sideProfile.torsoClearance * 0.98)) return false;
  if (side === 'L' && hand[0] > spineX - 4) return false;
  if (side === 'R' && hand[0] < spineX + 4) return false;
  return true;
}

export function calibrateArmProfile(
  skeleton: SowSkeleton | null | undefined,
  anchors: SowAnchors | null | undefined,
  canvasW: number,
  canvasH: number,
  armSafety: { L: boolean; R: boolean } = { L: true, R: true },
): SowArmProfile {
  const profile: SowArmProfile = fallbackArmProfile();
  if (!skeleton || !Array.isArray(skeleton.bones) || skeleton.bones.length === 0) return profile;
  const roles = resolveRigRoles(skeleton);
  if (roles.tier < 2) return profile;
  const head = anchorHead(anchors, skeleton, canvasW, canvasH);
  const torso = emotionTorso(anchors, skeleton);
  const chin = chinY(anchors, head);
  const spineX = roles.spine?.x ?? canvasW / 2;
  let any = false;
  for (const side of ['L', 'R'] as const) {
    if (!armSafety[side]) {
      profile[side] = fallbackSide(false);
      continue;
    }
    const geom = armGeometry(skeleton, roles, side);
    if (!geom) {
      profile[side] = fallbackSide(false);
      continue;
    }
    const baseOut = outward(side, geom.hand[0], spineX);
    let raiseSign: 1 | -1 = 1;
    let bestLift = -Infinity;
    for (const sign of [1, -1] as const) {
      const test = evaluateLocal(geom, sign * 8, 0);
      const score = (geom.hand[1] - test.hand[1]) + (outward(side, test.hand[0], spineX) - baseOut) * 0.18;
      if (score > bestLift) {
        bestLift = score;
        raiseSign = sign;
      }
    }
    let bendSign: 1 | -1 = 1;
    let bestInward = -Infinity;
    for (const sign of [1, -1] as const) {
      const test = evaluateLocal(geom, 0, sign * 8);
      const inward = side === 'L' ? test.hand[0] - geom.hand[0] : geom.hand[0] - test.hand[0];
      const downward = test.hand[1] - geom.hand[1];
      const score = inward + downward * 0.15;
      if (score > bestInward) {
        bestInward = score;
        bendSign = sign;
      }
    }
    const candidate: SowArmProfileSide = {
      enabled: true,
      raiseSign,
      spreadSign: raiseSign,
      bendSign,
      maxRaise: 14,
      maxSpread: 8,
      maxElbow: 20,
      neutralUpper: Math.round(geom.baseUpper * 100) / 100,
      neutralFore: Math.round(geom.baseFore * 100) / 100,
      handLength: Math.round(geom.l2 * 100) / 100,
      faceClearance: 1.08,
      torsoClearance: 1.04,
      drawOrder: 'auto',
    };
    let safeRaise = 0;
    for (let lift = 2; lift <= 80; lift += 2) {
      if (!localSafe(geom, side, lift * raiseSign, 0, head, torso, spineX, canvasW, canvasH, chin, candidate)) break;
      safeRaise = lift;
    }
    candidate.maxRaise = Math.max(0, Math.min(72, safeRaise));
    candidate.maxSpread = Math.max(0, Math.min(48, candidate.maxRaise * 0.62));
    const probeLift = Math.min(18, candidate.maxRaise);
    let safeElbow = 0;
    for (let bend = 4; bend <= 145; bend += 3) {
      if (!localSafe(geom, side, probeLift * raiseSign, bend * bendSign, head, torso, spineX, canvasW, canvasH, chin, candidate)) break;
      safeElbow = bend;
    }
    candidate.maxElbow = Math.max(0, Math.min(142, safeElbow));
    if (candidate.maxRaise < 8 || candidate.maxElbow < 12) {
      profile[side] = fallbackSide(false);
      continue;
    }
    profile[side] = candidate;
    any = true;
  }
  profile.source = any ? 'auto' : 'fallback';
  return profile;
}

export function sanitizeArmProfile(raw: unknown): SowArmProfile | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const root = raw as Record<string, unknown>;
  if (root.version !== 1) return undefined;
  const source = root.source === 'auto' || root.source === 'manual' || root.source === 'fallback' ? root.source : 'manual';
  const readSide = (value: unknown): SowArmProfileSide | null => {
    if (!value || typeof value !== 'object') return null;
    const s = value as Record<string, unknown>;
    const sign = (v: unknown, fallback: 1 | -1): 1 | -1 => (v === -1 ? -1 : v === 1 ? 1 : fallback);
    const num = (v: unknown, fallback: number, min: number, max: number): number => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
    };
    return {
      enabled: s.enabled === true,
      raiseSign: sign(s.raiseSign, 1),
      spreadSign: sign(s.spreadSign, 1),
      bendSign: sign(s.bendSign, -1),
      maxRaise: num(s.maxRaise, 0, 0, 90),
      maxSpread: num(s.maxSpread, 0, 0, 90),
      maxElbow: num(s.maxElbow, 0, 0, 155),
      neutralUpper: num(s.neutralUpper, 90, -360, 360),
      neutralFore: num(s.neutralFore, 90, -360, 360),
      handLength: num(s.handLength, 0, 0, 10000),
      faceClearance: num(s.faceClearance, 1.08, 1, 1.8),
      torsoClearance: num(s.torsoClearance, 1.04, 1, 1.8),
      drawOrder: s.drawOrder === 'near' || s.drawOrder === 'far' ? s.drawOrder : 'auto',
    };
  };
  const L = readSide(root.L);
  const R = readSide(root.R);
  if (!L || !R) return undefined;
  return { version: 1, L, R, source };
}

export function sanitizeBodyEmotionConfig(raw: unknown): SowBodyEmotionConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: SowBodyEmotionConfig = {};
  if (typeof r.enabled === 'boolean') out.enabled = r.enabled;
  if (r.style === 'calm' || r.style === 'natural' || r.style === 'expressive' || r.style === 'playful') out.style = r.style;
  if (r.variant === 'A' || r.variant === 'B') out.variant = r.variant;
  const strength = Number(r.strength);
  if (Number.isFinite(strength)) out.strength = Math.max(0, Math.min(1.5, strength));
  const density = Number(r.gestureDensity);
  if (Number.isFinite(density)) out.gestureDensity = Math.max(0, Math.min(1, density));
  const profile = sanitizeArmProfile(r.profile);
  if (profile) out.profile = profile;
  return Object.keys(out).length > 0 ? out : undefined;
}
