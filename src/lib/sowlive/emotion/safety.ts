import type { SowAnchors, SowArmProfileSide, SowEllipse, SowSkeleton } from '../types';
import { applyAffine, computeBonePose } from '../skeleton';
import type { RigRoles } from './rig';

export interface EmotionTorso {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface HeadEllipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angle: number;
}

export function anchorHead(anchors: SowAnchors | null | undefined, skeleton: SowSkeleton | null | undefined, canvasW: number, canvasH: number): HeadEllipse {
  if (anchors) {
    return {
      cx: anchors.head.cx,
      cy: anchors.head.cy,
      rx: Math.max(8, anchors.head.rx),
      ry: Math.max(8, anchors.head.ry),
      angle: Number(anchors.head.angle) || 0,
    };
  }
  const head = skeleton?.bones.find((b) => b.id === 'head' || b.slot === 'head');
  return {
    cx: head?.x ?? canvasW / 2,
    cy: head ? head.y - head.length * 0.45 : canvasH * 0.26,
    rx: head ? Math.max(8, head.length * 0.55) : canvasW * 0.18,
    ry: head ? Math.max(8, head.length * 0.42) : canvasH * 0.14,
    angle: 0,
  };
}

export function anchorChest(anchors: SowAnchors | null | undefined, skeleton: SowSkeleton | null | undefined, canvasW: number, canvasH: number): EmotionTorso {
  if (anchors?.chest) {
    return {
      cx: anchors.chest.cx,
      cy: anchors.chest.cy,
      rx: Math.max(12, anchors.chest.rx),
      ry: Math.max(10, anchors.chest.ry),
    };
  }
  const spine = skeleton?.bones.find((b) => b.id === 'spine' || b.slot === 'hip');
  const neck = skeleton?.bones.find((b) => b.id === 'neck' || b.slot === 'neck');
  const cx = spine?.x ?? canvasW / 2;
  const cy = spine && neck ? (spine.y + neck.y) / 2 : canvasH * 0.55;
  const dist = spine && neck ? Math.hypot(neck.x - spine.x, neck.y - spine.y) : canvasH * 0.2;
  return { cx, cy, rx: Math.max(12, dist * 0.5), ry: Math.max(10, dist * 0.35) };
}

export function emotionTorso(anchors: SowAnchors | null | undefined, skeleton?: SowSkeleton | null): EmotionTorso | null {
  if (anchors?.chest) {
    return {
      cx: anchors.chest.cx,
      cy: anchors.chest.cy,
      rx: Math.max(12, anchors.chest.rx),
      ry: Math.max(10, anchors.chest.ry),
    };
  }
  if (!skeleton) return null;
  const armL = skeleton.bones.find((b) => b.id === 'upperarm_L' || b.slot === 'shoulder_L');
  const armR = skeleton.bones.find((b) => b.id === 'upperarm_R' || b.slot === 'shoulder_R');
  if (!armL || !armR) {
    const spine = skeleton.bones.find((b) => b.id === 'spine');
    if (!spine) return null;
    return { cx: spine.x, cy: spine.y, rx: 40, ry: 60 };
  }
  const spine = skeleton.bones.find((b) => b.id === 'spine');
  const neck = skeleton.bones.find((b) => b.id === 'neck');
  return {
    cx: (armL.x + armR.x) / 2,
    cy: spine && neck ? (spine.y + neck.y) / 2 : (armL.y + armR.y) / 2 + 60,
    rx: Math.max(18, Math.abs(armR.x - armL.x) * 0.46),
    ry: spine && neck ? Math.max(18, Math.abs(spine.y - neck.y) * 0.34) : 60,
  };
}

export function eyeSafeBottom(anchors: SowAnchors | null | undefined, head: HeadEllipse): number {
  if (anchors?.eyes?.[0] && anchors.eyes[1]) {
    return Math.max(anchors.eyes[0][3], anchors.eyes[1][3]);
  }
  return head.cy + head.ry * 0.05;
}

export function chinY(anchors: SowAnchors | null | undefined, head: HeadEllipse): number {
  const value = Number(anchors?.jaw?.chin);
  if (Number.isFinite(value) && value > 0) return value;
  return head.cy + head.ry * 0.82;
}

export function ellipseRadius(x: number, y: number, e: SowEllipse | EmotionTorso): number {
  const angle = Number((e as SowEllipse).angle) || 0;
  const rad = (-angle * Math.PI) / 180;
  const dx = x - e.cx;
  const dy = y - e.cy;
  const rx = Math.max(1, e.rx);
  const ry = Math.max(1, e.ry);
  const lx = (dx * Math.cos(rad) - dy * Math.sin(rad)) / rx;
  const ly = (dx * Math.sin(rad) + dy * Math.cos(rad)) / ry;
  return Math.hypot(lx, ly);
}

export function pointInEllipse(x: number, y: number, e: SowEllipse | EmotionTorso, clearance = 1): boolean {
  return ellipseRadius(x, y, e) < clearance;
}

export function keepOutsideTorso(
  x: number,
  y: number,
  side: 'L' | 'R',
  torso: EmotionTorso | null,
  clearance = 1.045,
): [number, number] {
  if (!torso || !Number.isFinite(x) || !Number.isFinite(y)) return [x, y];
  const rx = torso.rx * clearance;
  const ry = torso.ry * clearance;
  const ny = (y - torso.cy) / ry;
  if (Math.abs(ny) >= 0.995) return [x, y];
  const half = rx * Math.sqrt(Math.max(0, 1 - ny * ny));
  const pad = Math.max(2, Math.min(rx, ry) * 0.035);
  const leftEdge = torso.cx - half - pad;
  const rightEdge = torso.cx + half + pad;
  if (side === 'L' && x > leftEdge) return [leftEdge, y];
  if (side === 'R' && x < rightEdge) return [rightEdge, y];
  return [x, y];
}

export interface ArmWorldPoints {
  shoulder: [number, number];
  elbow: [number, number];
  hand: [number, number];
}

export function armWorldPoints(
  skeleton: SowSkeleton,
  boneDeltas: Map<string, number>,
  roles: RigRoles,
  side: 'L' | 'R',
): ArmWorldPoints | null {
  const arm = roles.arms[side];
  if (!arm.upperarm || !arm.forearm) return null;
  const solved = computeBonePose(skeleton, boneDeltas);
  const upperM = solved.pose.get(arm.upperarm.id);
  const foreM = solved.pose.get(arm.forearm.id);
  const handM = arm.hand ? solved.pose.get(arm.hand.id) : undefined;
  if (!upperM || !foreM) return null;
  const shoulder = applyAffine(upperM, 0, 0);
  const elbow = applyAffine(foreM, 0, 0);
  const hand = handM
    ? applyAffine(handM, 0, 0)
    : applyAffine(foreM, arm.forearm.length, 0);
  return { shoulder, elbow, hand };
}

export type ArmViolation =
  | 'face'
  | 'chin'
  | 'torso_hand'
  | 'torso_elbow'
  | 'centerline'
  | 'outside_canvas'
  | null;

export function armViolation(
  points: ArmWorldPoints | null,
  side: 'L' | 'R',
  head: HeadEllipse,
  torso: EmotionTorso | null,
  spineX: number,
  canvasW: number,
  canvasH: number,
  profile: SowArmProfileSide,
  chin: number,
): ArmViolation {
  if (!points) return null;
  const { hand, elbow } = points;
  if (!Number.isFinite(hand[0]) || !Number.isFinite(hand[1]) || !Number.isFinite(elbow[0]) || !Number.isFinite(elbow[1])) {
    return 'outside_canvas';
  }
  if (hand[0] < 2 || hand[0] > canvasW - 2 || hand[1] < 2 || hand[1] > canvasH - 2) return 'outside_canvas';
  if (hand[1] < chin + 4) return 'chin';
  if (pointInEllipse(hand[0], hand[1], head, profile.faceClearance)) return 'face';
  if (torso && pointInEllipse(hand[0], hand[1], torso, profile.torsoClearance)) return 'torso_hand';
  if (torso && pointInEllipse(elbow[0], elbow[1], torso, profile.torsoClearance * 0.98)) return 'torso_elbow';
  if (side === 'L' && hand[0] > spineX - 4) return 'centerline';
  if (side === 'R' && hand[0] < spineX + 4) return 'centerline';
  return null;
}

export function guardArmBones(
  skeleton: SowSkeleton,
  roles: RigRoles,
  side: 'L' | 'R',
  boneDeltas: Map<string, number>,
  head: HeadEllipse,
  torso: EmotionTorso | null,
  canvasW: number,
  canvasH: number,
  profile: SowArmProfileSide,
  chin: number,
): void {
  const arm = roles.arms[side];
  if (!arm.upperarm || !arm.forearm || !profile.enabled) return;
  const upperRole = arm.upperarm.id;
  const foreRole = arm.forearm.id;
  const spineX = roles.spine?.x ?? canvasW / 2;
  for (let i = 0; i < 28; i++) {
    const points = armWorldPoints(skeleton, boneDeltas, roles, side);
    const violation = armViolation(points, side, head, torso, spineX, canvasW, canvasH, profile, chin);
    if (!violation) return;
    const upper = boneDeltas.get(upperRole) ?? 0;
    const fore = boneDeltas.get(foreRole) ?? 0;
    if (violation === 'chin' || violation === 'face' || violation === 'outside_canvas') {
      boneDeltas.set(upperRole, upper - 4 * profile.raiseSign);
    } else if (violation === 'torso_hand' || violation === 'centerline') {
      boneDeltas.set(foreRole, fore - 4 * profile.bendSign);
    } else if (violation === 'torso_elbow') {
      boneDeltas.set(upperRole, upper + 3 * profile.raiseSign);
    }
  }
}

export function checkArmPose(
  skeleton: SowSkeleton,
  roles: RigRoles,
  side: 'L' | 'R',
  boneDeltas: Map<string, number>,
  head: HeadEllipse,
  torso: EmotionTorso | null,
  canvasW: number,
  canvasH: number,
  profile: SowArmProfileSide,
): ArmViolation {
  return armViolation(
    armWorldPoints(skeleton, boneDeltas, roles, side),
    side,
    head,
    torso,
    roles.spine?.x ?? canvasW / 2,
    canvasW,
    canvasH,
    profile,
    chinY(null, head),
  );
}
