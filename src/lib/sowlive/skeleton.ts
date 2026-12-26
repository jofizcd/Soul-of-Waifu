import type { SowAnchors, SowBone, SowIkChain, SowSkeleton, SowSkeletonProfile, SowSlot } from './types';

export interface Affine2 {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export const IDENTITY_AFFINE: Affine2 = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

export function rtAffine(rotRad: number, tx: number, ty: number): Affine2 {
  const c = Math.cos(rotRad);
  const s = Math.sin(rotRad);
  return { a: c, b: s, c: -s, d: c, e: tx, f: ty };
}

export function mulAffine(m: Affine2, n: Affine2): Affine2 {
  return {
    a: m.a * n.a + m.c * n.b,
    b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d,
    d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e,
    f: m.b * n.e + m.d * n.f + m.f,
  };
}

export function invertAffine(m: Affine2): Affine2 {
  const det = m.a * m.d - m.b * m.c;
  if (Math.abs(det) < 1e-9) return { ...IDENTITY_AFFINE };
  const inv = 1 / det;
  const a = m.d * inv;
  const b = -m.b * inv;
  const c = -m.c * inv;
  const d = m.a * inv;
  return { a, b, c, d, e: -(a * m.e + c * m.f), f: -(b * m.e + d * m.f) };
}

export function applyAffine(m: Affine2, x: number, y: number): [number, number] {
  return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
}

export function affineAngle(m: Affine2): number {
  return Math.atan2(m.b, m.a);
}

export function normalizeDegrees(v: number): number {
  let n = Number(v) || 0;
  while (n > 180) n -= 360;
  while (n < -180) n += 360;
  return n;
}

export function sortBones(bones: SowBone[]): SowBone[] {
  const byId = new Map(bones.map((b) => [b.id, b]));
  const out: SowBone[] = [];
  const seen = new Set<string>();
  const visit = (bone: SowBone, stack: Set<string>) => {
    if (!bone || seen.has(bone.id) || stack.has(bone.id)) return;
    stack.add(bone.id);
    const parent = bone.parent ? byId.get(bone.parent) : undefined;
    if (parent) visit(parent, stack);
    stack.delete(bone.id);
    seen.add(bone.id);
    out.push(bone);
  };
  for (const bone of bones) visit(bone, new Set());
  return out;
}

export function boneChildren(bones: SowBone[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const bone of bones) {
    if (!bone.parent) continue;
    const list = out.get(bone.parent) || [];
    list.push(bone.id);
    out.set(bone.parent, list);
  }
  return out;
}

function slotAt(slots: SowSlot[], id: string, fallbackX: number, fallbackY: number): [number, number] {
  const slot = slots.find((s) => s.id === id);
  return slot ? [slot.x, slot.y] : [fallbackX, fallbackY];
}

function dist(a: [number, number], b: [number, number]): number {
  return Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]));
}

function angleBetween(a: [number, number], b: [number, number]): number {
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
}

export function defaultSkeleton(
  w: number,
  h: number,
  slots: SowSlot[] = [],
  profile: SowSkeletonProfile = 'halfbody',
): SowSkeleton {
  const hipL = slotAt(slots, 'hip_L', w * 0.42, h * 0.68);
  const hipR = slotAt(slots, 'hip_R', w * 0.58, h * 0.68);
  const hip: [number, number] = [(hipL[0] + hipR[0]) / 2, (hipL[1] + hipR[1]) / 2];
  const neck = slotAt(slots, 'neck', w * 0.5, h * 0.42);
  const headTop = slotAt(slots, 'head_top', w * 0.5, h * 0.08);
  const bones: SowBone[] = [
    { id: 'spine', x: hip[0], y: hip[1], angle: angleBetween(hip, neck), length: dist(hip, neck), min: -25, max: 25 },
    { id: 'neck', parent: 'spine', x: neck[0], y: neck[1], angle: angleBetween(neck, headTop), length: dist(neck, headTop), slot: 'neck', min: -25, max: 25 },
    { id: 'head', parent: 'neck', x: neck[0], y: neck[1], angle: angleBetween(neck, headTop), length: dist(neck, headTop), min: -35, max: 35 },
  ];
  if (profile === 'portrait') {
    return { profile: 'portrait', bones, ik: [] };
  }
  const arms: Array<['L' | 'R', string, string, string]> = [
    ['L', 'shoulder_L', 'elbow_L', 'hand_L'],
    ['R', 'shoulder_R', 'elbow_R', 'hand_R'],
  ];
  for (const [side, shoulderId, elbowId, handId] of arms) {
    const shoulder = slotAt(slots, shoulderId, w * (side === 'L' ? 0.34 : 0.66), h * 0.44);
    const elbow = slotAt(slots, elbowId, w * (side === 'L' ? 0.27 : 0.73), h * 0.54);
    const hand = slotAt(slots, handId, w * (side === 'L' ? 0.24 : 0.76), h * 0.64);
    const handEnd: [number, number] = [hand[0] + (hand[0] - elbow[0]) * 0.15, hand[1] + (hand[1] - elbow[1]) * 0.15];
    bones.push(
      {
        id: `shoulder_${side}`,
        parent: 'spine',
        x: neck[0],
        y: neck[1],
        angle: angleBetween(neck, shoulder),
        length: dist(neck, shoulder),
        slot: shoulderId,
        min: -30,
        max: 30,
      },
      { id: `upperarm_${side}`, parent: `shoulder_${side}`, x: shoulder[0], y: shoulder[1], angle: angleBetween(shoulder, elbow), length: dist(shoulder, elbow), slot: shoulderId, min: -145, max: 145 },
      { id: `forearm_${side}`, parent: `upperarm_${side}`, x: elbow[0], y: elbow[1], angle: angleBetween(elbow, hand), length: dist(elbow, hand), slot: elbowId, min: -155, max: 155 },
      { id: `hand_${side}`, parent: `forearm_${side}`, x: hand[0], y: hand[1], angle: angleBetween(hand, handEnd), length: dist(hand, handEnd), slot: handId, min: -75, max: 75 },
    );
  }
  return {
    profile: 'halfbody',
    bones,
    ik: [
      { id: 'arm_L', upper: 'upperarm_L', lower: 'forearm_L', target: 'hand_L', bend: 1 },
      { id: 'arm_R', upper: 'upperarm_R', lower: 'forearm_R', target: 'hand_R', bend: -1 },
    ],
  };
}

export function ensureSkeletonProfile(
  skeleton: SowSkeleton | undefined,
  w: number,
  h: number,
  slots: SowSlot[],
  profile: SowSkeletonProfile,
): SowSkeleton {
  const next = defaultSkeleton(w, h, slots, profile);
  if (skeleton) {
    for (const b of next.bones) {
      const prev = skeleton.bones.find((p) => p.id === b.id);
      if (prev) {
        if (typeof prev.min === 'number') b.min = prev.min;
        if (typeof prev.max === 'number') b.max = prev.max;
      }
    }
    if (next.ik && skeleton.ik) {
      for (const c of next.ik) {
        const prev = skeleton.ik.find((p) => p.id === c.id);
        if (prev?.bend) c.bend = prev.bend;
      }
    }
  }
  return next;
}

export function syncSlotsFromAnchors(slots: SowSlot[], anchors: SowAnchors, w: number, h: number): boolean {
  let changed = false;
  const setSlot = (id: string, x: number, y: number, parent?: string) => {
    const rx = Math.round(Math.max(0, Math.min(w, x)));
    const ry = Math.round(Math.max(0, Math.min(h, y)));
    const existing = slots.find((s) => s.id === id);
    if (existing) {
      if (existing.x !== rx || existing.y !== ry) {
        existing.x = rx;
        existing.y = ry;
        changed = true;
      }
    } else {
      slots.push({ id, x: rx, y: ry, parent });
      changed = true;
    }
  };
  setSlot('neck', anchors.head.cx, anchors.neck_y, 'chest');
  setSlot('head_top', anchors.head.cx, Math.max(4, anchors.head.cy - anchors.head.ry), 'neck');
  const hipY = Math.min(h - 4, anchors.chest.cy + Math.max(40, anchors.chest.ry * 0.85));
  const hipHalf = Math.max(24, anchors.chest.rx * 0.45);
  if (!slots.some((s) => s.id === 'hip_L')) setSlot('hip_L', anchors.chest.cx - hipHalf, hipY);
  if (!slots.some((s) => s.id === 'hip_R')) setSlot('hip_R', anchors.chest.cx + hipHalf, hipY);
  return changed;
}

export function mirrorLimbSlots(slots: SowSlot[], sourceSide: 'L' | 'R', centerX: number): boolean {
  const targetSide = sourceSide === 'L' ? 'R' : 'L';
  let changed = false;
  for (const prefix of ['shoulder', 'elbow', 'hand', 'hip']) {
    const src = slots.find((s) => s.id === `${prefix}_${sourceSide}`);
    if (!src) continue;
    const mx = Math.round(2 * centerX - src.x);
    const my = Math.round(src.y);
    const dst = slots.find((s) => s.id === `${prefix}_${targetSide}`);
    if (dst) {
      if (dst.x !== mx || dst.y !== my) {
        dst.x = mx;
        dst.y = my;
        changed = true;
      }
    } else {
      slots.push({ id: `${prefix}_${targetSide}`, x: mx, y: my, parent: src.parent?.replace(`_${sourceSide}`, `_${targetSide}`) });
      changed = true;
    }
  }
  return changed;
}

export function toggleIkBend(skeleton: SowSkeleton, chainId: string): boolean {
  const chain = skeleton.ik?.find((c) => c.id === chainId);
  if (!chain) return false;
  chain.bend = chain.bend === -1 ? 1 : -1;
  return true;
}

export function fitArmSlotsFromLayers(
  slots: SowSlot[],
  layers: Array<{ id: string; role?: string; group?: string; bone?: string; x: number; y: number; w: number; h: number }>,
): boolean {
  let changed = false;
  const setSlot = (id: string, x: number, y: number, parent?: string) => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const existing = slots.find((s) => s.id === id);
    if (existing) {
      if (existing.x !== rx || existing.y !== ry) {
        existing.x = rx;
        existing.y = ry;
        changed = true;
      }
    } else {
      slots.push({ id, x: rx, y: ry, parent });
      changed = true;
    }
  };
  for (const side of ['L', 'R'] as const) {
    const findLayer = (boneId: string) =>
      layers.find((l) => (l.bone || inferBoneForLayer(l.id, l.role, l.group)) === boneId);
    const upper = findLayer(`upperarm_${side}`);
    const fore = findLayer(`forearm_${side}`);
    const hand = findLayer(`hand_${side}`);
    const axis = (layer: { w: number; h: number }): number => {
      const r = layer.w / Math.max(1, layer.h);
      const t = Math.max(0, Math.min(1, (r - 1.1) / 1.1));
      return t * t * (3 - 2 * t);
    };
    if (upper) {
      const hz = axis(upper);
      const inner = side === 'L' ? 0.72 + 0.14 * hz : 0.28 - 0.14 * hz;
      const outer = side === 'L' ? 0.5 - 0.4 * hz : 0.5 + 0.4 * hz;
      const shoulderY = upper.y + upper.h * (0.14 + 0.36 * hz);
      const elbowY = upper.y + upper.h * (0.88 - 0.38 * hz);
      setSlot(`shoulder_${side}`, upper.x + upper.w * inner, shoulderY, 'neck');
      setSlot(`elbow_${side}`, upper.x + upper.w * outer, elbowY, `shoulder_${side}`);
    } else if (fore) {
      const hz = axis(fore);
      const inner = side === 'L' ? 0.5 + 0.4 * hz : 0.5 - 0.4 * hz;
      setSlot(`elbow_${side}`, fore.x + fore.w * inner, fore.y + fore.h * (0.12 + 0.38 * hz), `shoulder_${side}`);
    }
    if (fore) {
      const hz = axis(fore);
      const wrist = side === 'L' ? 0.5 - 0.4 * hz : 0.5 + 0.4 * hz;
      setSlot(`hand_${side}`, fore.x + fore.w * wrist, fore.y + fore.h * (0.88 - 0.38 * hz), `elbow_${side}`);
    } else if (hand) {
      setSlot(`hand_${side}`, hand.x + hand.w * 0.5, hand.y + hand.h * 0.2, `elbow_${side}`);
    }
  }
  return changed;
}

export function limbJointRadius(a: Pick<SowBone, 'length'>, b: Pick<SowBone, 'length'>): number {
  const la = Math.max(1, Number(a.length) || 1);
  const lb = Math.max(1, Number(b.length) || 1);
  return Math.max(10, Math.min(110, Math.min(la, lb) * 0.5));
}

export function jointBlendWeight(dist: number, radius: number, maxWeight = 0.5): number {
  if (!(radius > 1) || !(maxWeight > 0)) return 0;
  const t = Math.max(0, Math.min(1, dist / radius));
  const falloff = 1 - t * t * (3 - 2 * t);
  return maxWeight * falloff;
}

export function bindPose(skeleton: SowSkeleton): Map<string, Affine2> {
  const out = new Map<string, Affine2>();
  for (const bone of skeleton.bones) {
    out.set(bone.id, rtAffine((bone.angle * Math.PI) / 180, bone.x, bone.y));
  }
  return out;
}

export interface BonePoseResult {
  bind: Map<string, Affine2>;
  pose: Map<string, Affine2>;
  delta: Map<string, Affine2>;
}

export function computeBonePose(
  skeleton: SowSkeleton,
  deltas: Map<string, number>,
  ikTargets?: Map<string, { x: number; y: number; weight?: number; natural?: boolean; bend?: 1 | -1 }>,
): BonePoseResult {
  const bind = bindPose(skeleton);
  const byId = new Map(skeleton.bones.map((b) => [b.id, b]));
  const local = new Map<string, Affine2>();
  for (const bone of skeleton.bones) {
    const parent = bone.parent ? byId.get(bone.parent) : undefined;
    const parentBind = parent ? bind.get(parent.id) || IDENTITY_AFFINE : IDENTITY_AFFINE;
    const abs = bind.get(bone.id) || IDENTITY_AFFINE;
    local.set(bone.id, mulAffine(invertAffine(parentBind), abs));
  }
  const effective = new Map<string, number>();
  for (const bone of skeleton.bones) {
    const raw = Number(deltas.get(bone.id)) || 0;
    const min = bone.min ?? -180;
    const max = bone.max ?? 180;
    effective.set(bone.id, Math.max(min, Math.min(max, raw)));
  }

  const buildPose = (): Map<string, Affine2> => {
    const out = new Map<string, Affine2>();
    for (const bone of sortBones(skeleton.bones)) {
      const parent = bone.parent ? byId.get(bone.parent) : undefined;
      const parentM = parent ? out.get(parent.id) || IDENTITY_AFFINE : IDENTITY_AFFINE;
      const l = local.get(bone.id) || IDENTITY_AFFINE;
      const delta = ((effective.get(bone.id) || 0) * Math.PI) / 180;
      out.set(bone.id, mulAffine(parentM, mulAffine(l, rtAffine(delta, 0, 0))));
    }
    return out;
  };

  let pose = buildPose();
  if (ikTargets && ikTargets.size > 0) {
    const torsoBone =
      skeleton.bones.find((b) => b.id === 'spine') ||
      skeleton.bones.find((b) => b.id === 'neck') ||
      skeleton.bones.find((b) => b.slot === 'neck') ||
      skeleton.bones.find((b) => !b.parent) ||
      skeleton.bones.find((b) => b.id === 'head');
    const torsoX = torsoBone?.x ?? 0;
    for (const chain of skeleton.ik || []) {
      const target = ikTargets.get(chain.id);
      if (!target || (target.weight ?? 1) <= 0.001) continue;
      const upper = byId.get(chain.upper);
      const lower = byId.get(chain.lower);
      if (!upper || !lower) continue;
      const parentBone = upper.parent ? byId.get(upper.parent) : undefined;
      const parentPoseAngle = parentBone ? affineAngle(pose.get(parentBone.id) || IDENTITY_AFFINE) : 0;
      const parentBindAngle = parentBone ? (parentBone.angle * Math.PI) / 180 : 0;
      const [sx, sy] = applyAffine(pose.get(upper.id) || bind.get(upper.id)!, 0, 0);
      const solved = solveTwoBoneIk(skeleton, chain, target.x + upper.x - sx, target.y + upper.y - sy, {
        preferOutward: false,
        torsoX,
        bend: target.bend,
      });
      if (!solved) continue;
      const desiredUpper = solved.upperAngle;
      const desiredLower = solved.lowerAngle;
      const weight = Math.max(0, Math.min(1, target.weight ?? 1));
      const du = normalizeDegrees(
        ((desiredUpper * 180) / Math.PI) - upper.angle - ((parentPoseAngle - parentBindAngle) * 180) / Math.PI,
      );
      const dl = normalizeDegrees(
        ((desiredLower * 180) / Math.PI) -
          ((desiredUpper * 180) / Math.PI) -
          (lower.angle - upper.angle),
      );
      const clampBone = (bone: SowBone, value: number) =>
        Math.max(bone.min ?? -180, Math.min(bone.max ?? 180, value));
      effective.set(upper.id, clampBone(upper, (effective.get(upper.id) || 0) * (1 - weight) + du * weight));
      effective.set(lower.id, clampBone(lower, (effective.get(lower.id) || 0) * (1 - weight) + dl * weight));
    }
    pose = buildPose();
  }

  const delta = new Map<string, Affine2>();
  for (const [id, m] of pose) {
    const b = bind.get(id);
    delta.set(id, b ? mulAffine(m, invertAffine(b)) : m);
  }
  return { bind, pose, delta };
}

export interface TwoBoneIkOptions {
  preferOutward?: boolean;
  torsoX?: number;
  bend?: 1 | -1;
}

export function solveTwoBoneIk(
  skeleton: SowSkeleton,
  chain: SowIkChain,
  targetX: number,
  targetY: number,
  options?: TwoBoneIkOptions,
): { upperAngle: number; lowerAngle: number } | null {
  const byId = new Map(skeleton.bones.map((b) => [b.id, b]));
  const upper = byId.get(chain.upper);
  const lower = byId.get(chain.lower);
  if (!upper || !lower) return null;
  const child = skeleton.bones.find((b) => b.parent === lower.id);
  const endX = child ? child.x : lower.x + Math.cos((lower.angle * Math.PI) / 180) * lower.length;
  const endY = child ? child.y : lower.y + Math.sin((lower.angle * Math.PI) / 180) * lower.length;
  const l1 = Math.max(1, Math.hypot(lower.x - upper.x, lower.y - upper.y));
  const l2 = Math.max(1, Math.hypot(endX - lower.x, endY - lower.y));
  const dx = targetX - upper.x;
  const dy = targetY - upper.y;
  const d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.01, Math.hypot(dx, dy)));
  if (d <= 0.01) return null;
  const base = Math.atan2(dy, dx);
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const cosB = Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)));
  const solveFor = (bend: 1 | -1): { upperAngle: number; lowerAngle: number } => {
    const upperAngle = base - bend * Math.acos(cosA);
    const lowerAngle = upperAngle + bend * (Math.PI - Math.acos(cosB));
    return { upperAngle, lowerAngle };
  };
  const authored = solveFor(options?.bend ?? (chain.bend === -1 ? -1 : 1));
  if (!options?.preferOutward) return authored;
  const torsoX = options.torsoX ?? upper.x;
  const shoulderSide = Math.sign(upper.x - torsoX) || (upper.x >= torsoX ? 1 : -1);
  let best = authored;
  let bestScore = -Infinity;
  for (const bend of [1, -1] as const) {
    const candidate = solveFor(bend);
    const elbowX = upper.x + Math.cos(candidate.upperAngle) * l1;
    const elbowY = upper.y + Math.sin(candidate.upperAngle) * l1;
    const outwardDistance = shoulderSide < 0 ? torsoX - elbowX : elbowX - torsoX;
    const score = outwardDistance * 1000 + (elbowY - upper.y) * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

export function ensureArmIkChains(skeleton: SowSkeleton): boolean {
  if (!skeleton || !Array.isArray(skeleton.bones) || skeleton.bones.length === 0) return false;
  if (!Array.isArray(skeleton.ik)) skeleton.ik = [];
  const bones = skeleton.bones;
  let added = false;
  for (const side of ['L', 'R'] as const) {
    const lower =
      bones.find((b) => b.id === `forearm_${side}`) ||
      bones.find((b) => b.slot === `elbow_${side}`);
    if (!lower) continue;
    const upper =
      bones.find((b) => b.id === `upperarm_${side}`) ||
      bones.find((b) => b.id === lower.parent) ||
      bones.find((b) => b.slot === `shoulder_${side}`);
    if (!upper || upper.id === lower.id) continue;
    const end =
      bones.find((b) => b.id === `hand_${side}`) ||
      bones.find((b) => b.slot === `hand_${side}`) ||
      bones.find((b) => b.parent === lower.id);
    if (!end) continue;
    const id = `arm_${side}`;
    if (skeleton.ik.some((c) => c.id === id || (c.upper === upper.id && c.lower === lower.id))) continue;
    skeleton.ik.push({ id, upper: upper.id, lower: lower.id, target: end.id, bend: side === 'L' ? 1 : -1 });
    added = true;
  }
  return added;
}

export function inferBoneForLayer(id: string, role?: string, group?: string): string | null {
  const n = `${id} ${role || ''}`.toLowerCase();
  const left = /(?:^|[_\s-])l(?:$|[_\s-])/.test(n) || n.includes('left') || n.includes('лев');
  const right = /(?:^|[_\s-])r(?:$|[_\s-])/.test(n) || n.includes('right') || n.includes('прав');
  const side = left ? 'L' : right ? 'R' : '';
  if (n.includes('shoulder') || n.includes('плеч')) return side ? `shoulder_${side}` : null;
  if (n.includes('forearm') || n.includes('предплеч')) return side ? `forearm_${side}` : null;
  if (n.includes('upperarm') || n.includes('upper_arm')) return side ? `upperarm_${side}` : null;
  if (n.includes('sleeve') || n.includes('рукав')) return side ? `upperarm_${side}` : null;
  if (n.includes('hand') || n.includes('palm') || n.includes('fist') || n.includes('wrist') || n.includes('кисть') || n.includes('ладонь') || n.includes('кулак')) {
    return side ? `hand_${side}` : null;
  }
  if (n.includes('arm_l') || n.includes('left arm')) return 'upperarm_L';
  if (n.includes('arm_r') || n.includes('right arm')) return 'upperarm_R';
  if (n.includes('torso') || n.includes('body')) return 'spine';
  if (n.includes('head') || group === 'head') return 'head';
  if (n.includes('hair') || role === 'accessory') return 'head';
  return null;
}

export function syncBonesFromSlots(skeleton: SowSkeleton, slots: SowSlot[]): boolean {
  if (!skeleton || !Array.isArray(skeleton.bones)) return false;
  let changed = false;
  const coincident = new Set<string>();
  for (const bone of skeleton.bones) {
    if (!bone.parent) continue;
    const parent = skeleton.bones.find((b) => b.id === bone.parent);
    if (parent && Math.hypot(bone.x - parent.x, bone.y - parent.y) < 1) coincident.add(bone.id);
  }
  for (const bone of skeleton.bones) {
    if (!bone.slot) continue;
    const slot = slots.find((s) => s.id === bone.slot);
    if (!slot) continue;
    if (bone.x !== slot.x || bone.y !== slot.y) {
      bone.x = slot.x;
      bone.y = slot.y;
      changed = true;
    }
  }
  for (const id of coincident) {
    const bone = skeleton.bones.find((b) => b.id === id);
    const parent = bone?.parent ? skeleton.bones.find((b) => b.id === bone.parent) : undefined;
    if (!bone || !parent) continue;
    if (bone.x !== parent.x || bone.y !== parent.y) {
      bone.x = parent.x;
      bone.y = parent.y;
      changed = true;
    }
  }
  const head = skeleton.bones.find((b) => b.id === 'head');
  const headTop = slots.find((s) => s.id === 'head_top');
  const neckBone = skeleton.bones.find((b) => b.id === 'neck');
  if (head && headTop && neckBone) {
    const angle = angleBetween([neckBone.x, neckBone.y], [headTop.x, headTop.y]);
    const length = dist([neckBone.x, neckBone.y], [headTop.x, headTop.y]);
    if (Math.abs(head.angle - angle) > 1e-4 || Math.abs(head.length - length) > 1e-4) {
      head.angle = angle;
      head.length = length;
      changed = true;
    }
  }
  const spine = skeleton.bones.find((b) => b.id === 'spine');
  const hipL = slots.find((s) => s.id === 'hip_L');
  const hipR = slots.find((s) => s.id === 'hip_R');
  const neckSlot = slots.find((s) => s.id === 'neck');
  if (spine && hipL && hipR && neckSlot) {
    const sx = (hipL.x + hipR.x) / 2;
    const sy = (hipL.y + hipR.y) / 2;
    if (spine.x !== sx || spine.y !== sy) {
      spine.x = sx;
      spine.y = sy;
      changed = true;
    }
    const angle = angleBetween([spine.x, spine.y], [neckSlot.x, neckSlot.y]);
    const length = dist([spine.x, spine.y], [neckSlot.x, neckSlot.y]);
    if (Math.abs(spine.angle - angle) > 1e-4 || Math.abs(spine.length - length) > 1e-4) {
      spine.angle = angle;
      spine.length = length;
      changed = true;
    }
  }
  for (const bone of skeleton.bones) {
    const child = skeleton.bones.find((b) => b.parent === bone.id);
    if (!child) continue;
    const dx = child.x - bone.x;
    const dy = child.y - bone.y;
    if (Math.hypot(dx, dy) < 2) continue;
    const angle = angleBetween([bone.x, bone.y], [child.x, child.y]);
    const length = dist([bone.x, bone.y], [child.x, child.y]);
    if (Math.abs(bone.angle - angle) > 1e-4 || Math.abs(bone.length - length) > 1e-4) {
      bone.angle = angle;
      bone.length = length;
      changed = true;
    }
  }
  return changed;
}

export function limbChildWeight(
  bone: SowBone,
  child: SowBone | undefined,
  x: number,
  y: number,
  startT = 0.45,
  endT = 1.0,
): number {
  if (!child) return 0;
  const vx = child.x - bone.x;
  const vy = child.y - bone.y;
  const len2 = Math.max(1, vx * vx + vy * vy);
  const t = ((x - bone.x) * vx + (y - bone.y) * vy) / len2;
  if (t <= startT) return 0;
  if (t >= endT) return 1;
  const span = Math.max(0.05, endT - startT);
  const u = (t - startT) / span;
  return u * u * (3 - 2 * u);
}
