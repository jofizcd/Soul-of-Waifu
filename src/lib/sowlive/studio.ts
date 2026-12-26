import type { SowAnchors, SowBlushConfig, SowBodyEmotionConfig, SowEffectDef, SowEmotionBindingDef, SowExpressionFile, SowExpressionRef, SowGroup, SowIrisMeta, SowBoneWeight, SowLayer, SowModel, SowMotionFile, SowMotionRef, SowPartGroup, SowPartPackage, SowPhysics, SowPhysicsChain, SowPortraitInfo, SowRole, SowSkeleton, SowSlot, SowViseme, SowZMode, SowEmotionMode } from './types';
import { eyeContoursFromBox, mouthLineFromBox } from './contours';
import { defaultSkeleton } from './skeleton';
import { resolveGroupFromName, resolveRoleFromName } from './roles';
import { inflateEntry, parseZipEntries, validateSowExpressionFile } from './loader';
import { validateSowMotion } from './motion';
import { sanitizeBodyEmotionConfig } from './emotion/arm-profile';
export interface SowStudioLayer {
  id: string;
  blob: Blob;
  w: number;
  h: number;
  x: number;
  y: number;
  group: SowGroup;
  role?: SowRole;
  iris?: SowIrisMeta;
  boneWeights?: SowBoneWeight[];
  origin?: 'auto' | 'custom';
  angle?: number;
  parallax?: number;
  zMode?: SowZMode;
  zOffset?: number;
  emotionTags?: string[];
  emotionMode?: SowEmotionMode;
  alwaysOn?: boolean;
  expression?: string;
  visible: boolean;
  frames?: string[];
  visemes?: SowViseme[];
  mask?: string;
  maskInvert?: boolean;
  depth?: number;
  blend?: 'normal' | 'add' | 'multiply';
  opacity?: number;
  part?: string;
  weight?: number;
  chain?: string;
  bone?: string;
  pivot?: [number, number];
  parent?: string;
  follow?: string;
  locked?: boolean;
  solo?: boolean;
}
export interface SowOutfit {
  id: string;
  name: string;
  visible: string[];
  parts?: Record<string, string>;
}
export interface SowStudioProject {
  id: string;
  schemaVersion: number;
  name: string;
  author: string;
  canvasW: number;
  canvasH: number;
  layers: SowStudioLayer[];
  anchors: SowAnchors;
  outfits: SowOutfit[];
  expressions: Array<{ id: string; file: SowExpressionFile }>;
  motions: Array<{ id: string; file: SowMotionFile }>;
  slots: SowSlot[];
  skeleton?: SowSkeleton;
  defaultPose?: Record<string, number>;
  defaultIk?: Record<string, { x: number; y: number; weight?: number }>;
  effects: SowEffectDef[];
  parts?: SowPartGroup[];
  framing?: 'full' | 'bust' | 'face';
  portrait?: boolean;
  autoRig?: SowPortraitInfo;
  useSkinPatch?: boolean;
  isManualRig?: boolean;
  eyePatchVersion?: number;
  irisPatchVersion?: number;
  blushConfig?: SowBlushConfig;
  emotionMap?: Record<string, SowEmotionBindingDef>;
  physics?: SowPhysics;
  bodyEmotion?: SowBodyEmotionConfig;
  




  source?: Blob;
}
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
export function slugId(name: string, taken: Set<string>): string {
  const base = (name || 'layer')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^[^A-Za-z]+/, '')
    .slice(0, 48) || 'layer';
  let id = base;
  let n = 2;
  while (taken.has(id)) id = `${base}_${n++}`;
  taken.add(id);
  return id;
}
export function guessGroup(fileName: string): SowGroup {
  return resolveGroupFromName(fileName);
}
export function guessRole(fileName: string): SowRole | undefined {
  return resolveRoleFromName(fileName);
}
export function defaultBrowBoxes(
  eyes: [[number, number, number, number], [number, number, number, number]],
): [[number, number, number, number], [number, number, number, number]] {
  return [0, 1].map((i) => {
    const [x0, y0, x1, y1] = eyes[i];
    const w = Math.max(8, x1 - x0);
    const h = Math.max(6, y1 - y0);
    const cx = (x0 + x1) / 2;
    const bw = w * 1.1;
    const bh = Math.max(6, h * 0.9);
    const cy = y0 - h * 0.65;
    return [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2] as [number, number, number, number];
  }) as [[number, number, number, number], [number, number, number, number]];
}

export function defaultPupilPoints(
  eyes: [[number, number, number, number], [number, number, number, number]],
): [[number, number], [number, number]] {
  return [0, 1].map((i) => [(eyes[i][0] + eyes[i][2]) / 2, (eyes[i][1] + eyes[i][3]) / 2] as [number, number]) as [
    [number, number],
    [number, number],
  ];
}

export function defaultIrisRadii(
  eyes: [[number, number, number, number], [number, number, number, number]],
): [number, number] {
  return [0, 1].map((i) =>
    Math.max(2, Math.min(Math.max(8, eyes[i][2] - eyes[i][0]), Math.max(6, eyes[i][3] - eyes[i][1])) * 0.28),
  ) as [number, number];
}

export function fitIrisFromRing(pts: Array<[number, number]>): { cx: number; cy: number; r: number } | null {
  const clean = pts.filter(
    (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]),
  );
  if (clean.length < 3) return null;
  let sx = 0;
  let sy = 0;
  for (const [x, y] of clean) {
    sx += x;
    sy += y;
  }
  const cx = sx / clean.length;
  const cy = sy / clean.length;
  let sr = 0;
  for (const [x, y] of clean) sr += Math.hypot(x - cx, y - cy);
  const r = sr / clean.length;
  if (!(r > 1)) return null;
  return { cx, cy, r };
}

export function rectPoly(box: [number, number, number, number]): Array<[number, number]> {
  const [x0, y0, x1, y1] = box;
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
}

export function browPolyBounds(poly: unknown): [number, number, number, number] | null {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const pt of poly as Array<[number, number]>) {
    if (!Array.isArray(pt) || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;
    if (pt[0] < x0) x0 = pt[0];
    if (pt[1] < y0) y0 = pt[1];
    if (pt[0] > x1) x1 = pt[0];
    if (pt[1] > y1) y1 = pt[1];
  }
  return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
}

export function setBrowBox(anchors: SowAnchors, idx: 0 | 1, box: [number, number, number, number]): void {
  const poly = anchors.browPolys?.[idx];
  if (poly && poly.length >= 3) {
    const cur = browPolyBounds(poly);
    if (cur) {
      const sx = (box[2] - box[0]) / Math.max(1e-6, cur[2] - cur[0]);
      const sy = (box[3] - box[1]) / Math.max(1e-6, cur[3] - cur[1]);
      const ncx = (box[0] + box[2]) / 2;
      const ncy = (box[1] + box[3]) / 2;
      const ocx = (cur[0] + cur[2]) / 2;
      const ocy = (cur[1] + cur[3]) / 2;
      anchors.browPolys![idx] = poly.map(([x, y]) => [ncx + (x - ocx) * sx, ncy + (y - ocy) * sy]);
    }
  }
  if (!Array.isArray(anchors.brows)) anchors.brows = defaultBrowBoxes(anchors.eyes);
  anchors.brows[idx] = box;
  syncBrowBox(anchors, idx);
}

export function syncBrowBox(anchors: SowAnchors, idx: 0 | 1): void {
  const poly = anchors.browPolys?.[idx];
  if (!poly || poly.length < 3) return;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of poly) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  if (!(x1 > x0 && y1 > y0)) return;
  if (!Array.isArray(anchors.brows)) anchors.brows = defaultBrowBoxes(anchors.eyes);
  anchors.brows[idx] = [x0, y0, x1, y1];
}

export function defaultAnchors(w: number, h: number): SowAnchors {
  const eyes: [[number, number, number, number], [number, number, number, number]] = [
    [w * 0.36, h * 0.24, w * 0.46, h * 0.27],
    [w * 0.54, h * 0.24, w * 0.64, h * 0.27],
  ];
  const mouth: [number, number, number, number] = [w * 0.44, h * 0.31, w * 0.56, h * 0.35];
  const mouthLine = mouthLineFromBox(mouth);
  return {
    head: { cx: w / 2, cy: h * 0.26, rx: w * 0.18, ry: h * 0.14 },
    face: [w * 0.32, h * 0.14, w * 0.68, h * 0.4],
    neck_y: h * 0.42,
    eyes,
    eyeContours: [eyeContoursFromBox(eyes[0]), eyeContoursFromBox(eyes[1])],
    mouth,
    mouthLine,
    mouthCenter: [mouthLine.cx, mouthLine.cy],
    jaw: { top: h * 0.32, chin: h * 0.4 },
    chest: { cx: w / 2, cy: h * 0.65, rx: w * 0.16, ry: h * 0.13 },
  };
}


function isValidBox(b: unknown): b is [number, number, number, number] {
  return (
    Array.isArray(b) &&
    b.length === 4 &&
    b.every((v) => typeof v === 'number' && Number.isFinite(v)) &&
    (b[2] as number) > (b[0] as number) &&
    (b[3] as number) > (b[1] as number)
  );
}

function isValidPoint(p: unknown): p is [number, number] {
  return (
    Array.isArray(p) &&
    p.length === 2 &&
    p.every((v) => typeof v === 'number' && Number.isFinite(v))
  );
}

export function ensureBrowPupilAnchors(anchors: SowAnchors): boolean {
  let changed = false;
  const fallbackBrows = defaultBrowBoxes(anchors.eyes);
  const fallbackPupils = defaultPupilPoints(anchors.eyes);
  const curBrows = Array.isArray(anchors.brows) ? anchors.brows : null;
  if (!curBrows || !isValidBox(curBrows[0]) || !isValidBox(curBrows[1])) {
    anchors.brows = [
      curBrows && isValidBox(curBrows[0]) ? curBrows[0] : fallbackBrows[0],
      curBrows && isValidBox(curBrows[1]) ? curBrows[1] : fallbackBrows[1],
    ];
    changed = true;
  }
  const curPupils = Array.isArray(anchors.pupils) ? anchors.pupils : null;
  if (!curPupils || !isValidPoint(curPupils[0]) || !isValidPoint(curPupils[1])) {
    anchors.pupils = [
      curPupils && isValidPoint(curPupils[0]) ? curPupils[0] : fallbackPupils[0],
      curPupils && isValidPoint(curPupils[1]) ? curPupils[1] : fallbackPupils[1],
    ];
    changed = true;
  }
  const validR = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 1;
  const curR = Array.isArray(anchors.irisR) ? anchors.irisR : null;
  if (!curR || !validR(curR[0]) || !validR(curR[1])) {
    const fallbackR = defaultIrisRadii(anchors.eyes);
    anchors.irisR = [
      curR && validR(curR[0]) ? curR[0] : fallbackR[0],
      curR && validR(curR[1]) ? curR[1] : fallbackR[1],
    ];
    changed = true;
  }
  if (!Array.isArray(anchors.browPolys) || !Array.isArray(anchors.browPolys[0]) || !Array.isArray(anchors.browPolys[1])) {
    const bb = anchors.brows;
    anchors.browPolys = [
      bb && isValidBox(bb[0]) ? rectPoly(bb[0]) : rectPoly(fallbackBrows[0]),
      bb && isValidBox(bb[1]) ? rectPoly(bb[1]) : rectPoly(fallbackBrows[1]),
    ];
    changed = true;
  } else {
    for (const idx of [0, 1] as const) {
      const before = anchors.brows?.[idx]?.join(',');
      syncBrowBox(anchors, idx);
      if (anchors.brows?.[idx]?.join(',') !== before) changed = true;
    }
  }
  return changed;
}

export function ensureMouthAnchor(anchors: SowAnchors): boolean {
  if (anchors.mouth && anchors.mouth[2] > anchors.mouth[0] && anchors.mouth[3] > anchors.mouth[1]) {
    if (!anchors.mouthCenter && anchors.mouthLine && Number.isFinite(anchors.mouthLine.cx)) {
      anchors.mouthCenter = [anchors.mouthLine.cx, anchors.mouthLine.cy];
    } else if (!anchors.mouthCenter && anchors.mouth) {
      anchors.mouthCenter = [(anchors.mouth[0] + anchors.mouth[2]) / 2, (anchors.mouth[1] + anchors.mouth[3]) / 2];
    }
    return false;
  }
  const eyeLCx = (anchors.eyes[0][0] + anchors.eyes[0][2]) / 2;
  const eyeRCx = (anchors.eyes[1][0] + anchors.eyes[1][2]) / 2;
  const eyeBotY = Math.max(anchors.eyes[0][3], anchors.eyes[1][3]);
  const span = Math.max(16, anchors.jaw.chin - eyeBotY);
  const faceW = Math.max(32, anchors.face[2] - anchors.face[0]);
  const mouthCx = (eyeLCx + eyeRCx) / 2;
  const mouthCy = eyeBotY + span * 0.44;
  const mouthRx = Math.max(12, faceW * 0.17);
  const mouthRy = Math.max(8, span * 0.16);
  anchors.mouth = [mouthCx - mouthRx, mouthCy - mouthRy, mouthCx + mouthRx, mouthCy + mouthRy];
  if (!anchors.mouthCenter) anchors.mouthCenter = [mouthCx, mouthCy];
  return true;
}
export function createProject(name: string, author: string, w: number, h: number): SowStudioProject {
  const cw = Math.max(16, Math.round(w) || 512);
  const ch = Math.max(16, Math.round(h) || 768);
  return {
    id: `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    schemaVersion: 1,
    name: name.trim() || 'Untitled',
    author: author.trim(),
    canvasW: cw,
    canvasH: ch,
    layers: [],
    anchors: defaultAnchors(cw, ch),
    outfits: [],
    expressions: [],
    motions: [],
    slots: defaultSlots(cw, ch),
    skeleton: defaultSkeleton(cw, ch, defaultSlots(cw, ch)),
    effects: [],
    parts: defaultPartGroups(),
    framing: 'bust',
    useSkinPatch: true,
  };
}
export function defaultSlots(w: number, h: number): SowSlot[] {
  return [
    { id: 'head_top', x: Math.round(w / 2), y: Math.round(h * 0.08) },
    { id: 'neck', x: Math.round(w / 2), y: Math.round(h * 0.42) },
    { id: 'shoulder_L', x: Math.round(w * 0.34), y: Math.round(h * 0.44), parent: 'neck' },
    { id: 'elbow_L', x: Math.round(w * 0.27), y: Math.round(h * 0.54), parent: 'shoulder_L' },
    { id: 'hand_L', x: Math.round(w * 0.24), y: Math.round(h * 0.64), parent: 'elbow_L' },
    { id: 'shoulder_R', x: Math.round(w * 0.66), y: Math.round(h * 0.44), parent: 'neck' },
    { id: 'elbow_R', x: Math.round(w * 0.73), y: Math.round(h * 0.54), parent: 'shoulder_R' },
    { id: 'hand_R', x: Math.round(w * 0.76), y: Math.round(h * 0.64), parent: 'elbow_R' },
    { id: 'hip_L', x: Math.round(w * 0.42), y: Math.round(h * 0.68) },
    { id: 'hip_R', x: Math.round(w * 0.58), y: Math.round(h * 0.68) },
  ];
}
export function defaultPartGroups(): SowPartGroup[] {
  return [
    { id: 'body', options: [] },
    { id: 'arm_L', options: [] },
    { id: 'arm_R', options: [] },
  ];
}
export function ensureBodySlots(project: SowStudioProject): number {
  if (!Array.isArray(project.slots)) project.slots = [];
  const known = new Set(project.slots.map((s) => s.id));
  const defaults = defaultSlots(project.canvasW || 512, project.canvasH || 768);
  let added = 0;
  for (const slot of defaults) {
    if (known.has(slot.id)) continue;
    project.slots.push({ ...slot });
    added++;
  }
  return added;
}
export function ensurePartGroups(project: SowStudioProject): number {
  if (!Array.isArray(project.parts)) project.parts = [];
  const known = new Set(project.parts.map((p) => p.id));
  let added = 0;
  for (const group of defaultPartGroups()) {
    if (known.has(group.id)) continue;
    project.parts.push({ ...group, options: [...group.options] });
    added++;
  }
  return added;
}
export function ensureSkeleton(project: SowStudioProject): number {
  const base = defaultSkeleton(project.canvasW || 512, project.canvasH || 768, project.slots || []);
  if (!project.skeleton || !Array.isArray(project.skeleton.bones) || project.skeleton.bones.length === 0) {
    project.skeleton = base;
    return base.bones.length;
  }
  const known = new Set(project.skeleton.bones.map((b) => b.id));
  let added = 0;
  for (const bone of base.bones) {
    if (known.has(bone.id)) continue;
    project.skeleton.bones.push({ ...bone });
    known.add(bone.id);
    added++;
  }
  if (!Array.isArray(project.skeleton.ik)) project.skeleton.ik = [];
  const knownIk = new Set(project.skeleton.ik.map((c) => c.id));
  for (const chain of base.ik || []) {
    if (knownIk.has(chain.id)) continue;
    project.skeleton.ik.push({ ...chain });
    added++;
  }
  return added;
}

export function shiftAnchors(anchors: SowAnchors, dx: number, dy: number): void {
  if (!dx && !dy) return;
  anchors.head.cx += dx;
  anchors.head.cy += dy;
  anchors.face[0] += dx;
  anchors.face[1] += dy;
  anchors.face[2] += dx;
  anchors.face[3] += dy;
  anchors.neck_y += dy;
  for (const eye of anchors.eyes) {
    eye[0] += dx;
    eye[1] += dy;
    eye[2] += dx;
    eye[3] += dy;
  }
  if (anchors.mouth) {
    anchors.mouth[0] += dx;
    anchors.mouth[1] += dy;
    anchors.mouth[2] += dx;
    anchors.mouth[3] += dy;
  }
  if (anchors.mouthCenter) {
    anchors.mouthCenter[0] += dx;
    anchors.mouthCenter[1] += dy;
  }
  if (anchors.mouthLine) {
    anchors.mouthLine.cx += dx;
    anchors.mouthLine.cy += dy;
  }
  if (anchors.eyeContours) {
    for (const ec of anchors.eyeContours) {
      if (ec?.opening) {
        for (const pt of ec.opening) {
          pt[0] += dx;
          pt[1] += dy;
        }
      }
      if (ec?.roi) {
        for (const pt of ec.roi) {
          pt[0] += dx;
          pt[1] += dy;
        }
      }
    }
  }
  if (Array.isArray(anchors.brows)) {
    for (const b of anchors.brows) {
      if (!b) continue;
      b[0] += dx;
      b[1] += dy;
      b[2] += dx;
      b[3] += dy;
    }
  }
  if (Array.isArray(anchors.pupils)) {
    for (const p of anchors.pupils) {
      if (!p) continue;
      p[0] += dx;
      p[1] += dy;
    }
  }
  if (Array.isArray(anchors.browPolys)) {
    for (const poly of anchors.browPolys) {
      if (!Array.isArray(poly)) continue;
      for (const pt of poly) {
        pt[0] += dx;
        pt[1] += dy;
      }
    }
  }
  anchors.jaw.top += dy;
  anchors.jaw.chin += dy;
  anchors.chest.cx += dx;
  anchors.chest.cy += dy;
}
export function scaleAnchors(anchors: SowAnchors, sx: number, sy: number): SowAnchors {
  if (anchors.head) {
    anchors.head.cx *= sx;
    anchors.head.cy *= sy;
    anchors.head.rx *= sx;
    anchors.head.ry *= sy;
  }
  if (anchors.face) {
    anchors.face = [anchors.face[0] * sx, anchors.face[1] * sy, anchors.face[2] * sx, anchors.face[3] * sy];
  }
  if (typeof anchors.neck_y === 'number') {
    anchors.neck_y *= sy;
  }
  if (anchors.eyes && anchors.eyes[0] && anchors.eyes[1]) {
    anchors.eyes = [
      [anchors.eyes[0][0] * sx, anchors.eyes[0][1] * sy, anchors.eyes[0][2] * sx, anchors.eyes[0][3] * sy],
      [anchors.eyes[1][0] * sx, anchors.eyes[1][1] * sy, anchors.eyes[1][2] * sx, anchors.eyes[1][3] * sy],
    ];
  }
  if (anchors.eyeContours && anchors.eyeContours[0] && anchors.eyeContours[1]) {
    anchors.eyeContours = [
      {
        opening: (anchors.eyeContours[0].opening || []).map(([x, y]) => [x * sx, y * sy] as [number, number]),
        roi: (anchors.eyeContours[0].roi || []).map(([x, y]) => [x * sx, y * sy] as [number, number]),
      },
      {
        opening: (anchors.eyeContours[1].opening || []).map(([x, y]) => [x * sx, y * sy] as [number, number]),
        roi: (anchors.eyeContours[1].roi || []).map(([x, y]) => [x * sx, y * sy] as [number, number]),
      },
    ];
  }
  if (anchors.mouth) {
    anchors.mouth = [anchors.mouth[0] * sx, anchors.mouth[1] * sy, anchors.mouth[2] * sx, anchors.mouth[3] * sy];
  }
  if (Array.isArray(anchors.brows) && isValidBox(anchors.brows[0]) && isValidBox(anchors.brows[1])) {
    anchors.brows = [
      [anchors.brows[0][0] * sx, anchors.brows[0][1] * sy, anchors.brows[0][2] * sx, anchors.brows[0][3] * sy],
      [anchors.brows[1][0] * sx, anchors.brows[1][1] * sy, anchors.brows[1][2] * sx, anchors.brows[1][3] * sy],
    ];
  }
  if (Array.isArray(anchors.pupils) && isValidPoint(anchors.pupils[0]) && isValidPoint(anchors.pupils[1])) {
    anchors.pupils = [
      [anchors.pupils[0][0] * sx, anchors.pupils[0][1] * sy],
      [anchors.pupils[1][0] * sx, anchors.pupils[1][1] * sy],
    ];
  }
  if (Array.isArray(anchors.browPolys)) {
    anchors.browPolys = anchors.browPolys.map((poly) =>
      Array.isArray(poly) ? poly.map(([x, y]) => [x * sx, y * sy] as [number, number]) : [],
    ) as [Array<[number, number]>, Array<[number, number]>];
    syncBrowBox(anchors, 0);
    syncBrowBox(anchors, 1);
  }
  if (Array.isArray(anchors.irisR)) {
    const s = (sx + sy) / 2;
    anchors.irisR = [anchors.irisR[0] * s, anchors.irisR[1] * s];
  }
  if (Array.isArray(anchors.browPolys)) {
    anchors.browPolys = anchors.browPolys.map((poly) =>
      Array.isArray(poly) ? poly.map(([x, y]) => [x * sx, y * sy] as [number, number]) : [],
    ) as [Array<[number, number]>, Array<[number, number]>];
  }
  if (anchors.mouthLine) {
    anchors.mouthLine = {
      cx: anchors.mouthLine.cx * sx,
      cy: anchors.mouthLine.cy * sy,
      angle: anchors.mouthLine.angle,
      halfLen: anchors.mouthLine.halfLen * sx,
      bow: anchors.mouthLine.bow * sy,
    };
  }
  if (anchors.mouthCenter) {
    anchors.mouthCenter = [anchors.mouthCenter[0] * sx, anchors.mouthCenter[1] * sy];
  }
  if (anchors.jaw) {
    anchors.jaw = {
      top: anchors.jaw.top * sy,
      chin: anchors.jaw.chin * sy,
    };
  }
  if (anchors.chest) {
    anchors.chest.cx *= sx;
    anchors.chest.cy *= sy;
    anchors.chest.rx *= sx;
    anchors.chest.ry *= sy;
  }
  return anchors;
}

export function exportAnchorsPreset(anchors: SowAnchors, canvasW: number, canvasH: number): string {
  const w = Math.max(1, canvasW);
  const h = Math.max(1, canvasH);
  const normalized = {
    version: 1,
    head: anchors.head
      ? {
          cx: anchors.head.cx / w,
          cy: anchors.head.cy / h,
          rx: anchors.head.rx / w,
          ry: anchors.head.ry / h,
          angle: anchors.head.angle,
        }
      : undefined,
    face: anchors.face ? [anchors.face[0] / w, anchors.face[1] / h, anchors.face[2] / w, anchors.face[3] / h] : undefined,
    neck_y: typeof anchors.neck_y === 'number' ? anchors.neck_y / h : undefined,
    eyes: anchors.eyes
      ? [
          [anchors.eyes[0][0] / w, anchors.eyes[0][1] / h, anchors.eyes[0][2] / w, anchors.eyes[0][3] / h],
          [anchors.eyes[1][0] / w, anchors.eyes[1][1] / h, anchors.eyes[1][2] / w, anchors.eyes[1][3] / h],
        ]
      : undefined,
    eyeContours: anchors.eyeContours
      ? [
          {
            opening: anchors.eyeContours[0].opening.map(([x, y]) => [x / w, y / h]),
            roi: anchors.eyeContours[0].roi.map(([x, y]) => [x / w, y / h]),
          },
          {
            opening: anchors.eyeContours[1].opening.map(([x, y]) => [x / w, y / h]),
            roi: anchors.eyeContours[1].roi.map(([x, y]) => [x / w, y / h]),
          },
        ]
      : undefined,
    mouth: anchors.mouth ? [anchors.mouth[0] / w, anchors.mouth[1] / h, anchors.mouth[2] / w, anchors.mouth[3] / h] : undefined,
    mouthLine: anchors.mouthLine
      ? {
          cx: anchors.mouthLine.cx / w,
          cy: anchors.mouthLine.cy / h,
          angle: anchors.mouthLine.angle,
          halfLen: anchors.mouthLine.halfLen / w,
          bow: anchors.mouthLine.bow / h,
        }
      : undefined,
    mouthCenter: anchors.mouthCenter ? [anchors.mouthCenter[0] / w, anchors.mouthCenter[1] / h] : undefined,
    brows: Array.isArray(anchors.brows) && isValidBox(anchors.brows[0]) && isValidBox(anchors.brows[1])
      ? [
          [anchors.brows[0][0] / w, anchors.brows[0][1] / h, anchors.brows[0][2] / w, anchors.brows[0][3] / h],
          [anchors.brows[1][0] / w, anchors.brows[1][1] / h, anchors.brows[1][2] / w, anchors.brows[1][3] / h],
        ]
      : undefined,
    pupils: Array.isArray(anchors.pupils) && isValidPoint(anchors.pupils[0]) && isValidPoint(anchors.pupils[1])
      ? [
          [anchors.pupils[0][0] / w, anchors.pupils[0][1] / h],
          [anchors.pupils[1][0] / w, anchors.pupils[1][1] / h],
        ]
      : undefined,
    irisR: Array.isArray(anchors.irisR) ? [anchors.irisR[0] / w, anchors.irisR[1] / w] : undefined,
    browPolys: Array.isArray(anchors.browPolys)
      ? (anchors.browPolys.map((poly) =>
          Array.isArray(poly) ? poly.map(([x, y]) => [x / w, y / h]) : [],
        ) as [Array<[number, number]>, Array<[number, number]>])
      : undefined,
    jaw: anchors.jaw
      ? {
          top: anchors.jaw.top / h,
          chin: anchors.jaw.chin / h,
        }
      : undefined,
    chest: anchors.chest
      ? {
          cx: anchors.chest.cx / w,
          cy: anchors.chest.cy / h,
          rx: anchors.chest.rx / w,
          ry: anchors.chest.ry / h,
          angle: anchors.chest.angle,
        }
      : undefined,
  };
  return JSON.stringify(normalized, null, 2);
}

export function importAnchorsPreset(jsonStr: string, canvasW: number, canvasH: number): SowAnchors {
  const data = JSON.parse(jsonStr) as Record<string, any>;
  const w = Math.max(1, canvasW);
  const h = Math.max(1, canvasH);
  const out: SowAnchors = defaultAnchors(w, h);
  if (data.head) {
    out.head = {
      cx: Number(data.head.cx) * w,
      cy: Number(data.head.cy) * h,
      rx: Number(data.head.rx) * w,
      ry: Number(data.head.ry) * h,
      angle: typeof data.head.angle === 'number' ? data.head.angle : undefined,
    };
  }
  if (Array.isArray(data.face) && data.face.length === 4) {
    out.face = [data.face[0] * w, data.face[1] * h, data.face[2] * w, data.face[3] * h];
  }
  if (typeof data.neck_y === 'number') {
    out.neck_y = data.neck_y * h;
  }
  if (Array.isArray(data.eyes) && data.eyes.length === 2) {
    out.eyes = [
      [data.eyes[0][0] * w, data.eyes[0][1] * h, data.eyes[0][2] * w, data.eyes[0][3] * h],
      [data.eyes[1][0] * w, data.eyes[1][1] * h, data.eyes[1][2] * w, data.eyes[1][3] * h],
    ];
  }
  if (Array.isArray(data.eyeContours) && data.eyeContours.length === 2) {
    out.eyeContours = [
      {
        opening: (data.eyeContours[0].opening || []).map(([x, y]: [number, number]) => [x * w, y * h] as [number, number]),
        roi: (data.eyeContours[0].roi || []).map(([x, y]: [number, number]) => [x * w, y * h] as [number, number]),
      },
      {
        opening: (data.eyeContours[1].opening || []).map(([x, y]: [number, number]) => [x * w, y * h] as [number, number]),
        roi: (data.eyeContours[1].roi || []).map(([x, y]: [number, number]) => [x * w, y * h] as [number, number]),
      },
    ];
  }
  if (Array.isArray(data.mouth) && data.mouth.length === 4) {
    out.mouth = [data.mouth[0] * w, data.mouth[1] * h, data.mouth[2] * w, data.mouth[3] * h];
  }
  if (data.mouthLine) {
    out.mouthLine = {
      cx: Number(data.mouthLine.cx) * w,
      cy: Number(data.mouthLine.cy) * h,
      angle: Number(data.mouthLine.angle) || 0,
      halfLen: Number(data.mouthLine.halfLen) * w,
      bow: Number(data.mouthLine.bow) * h,
    };
  }
  if (Array.isArray(data.mouthCenter) && data.mouthCenter.length === 2) {
    out.mouthCenter = [data.mouthCenter[0] * w, data.mouthCenter[1] * h];
  }
  if (Array.isArray(data.brows) && data.brows.length === 2) {
    const b0 = data.brows[0];
    const b1 = data.brows[1];
    if (Array.isArray(b0) && b0.length === 4 && Array.isArray(b1) && b1.length === 4) {
      out.brows = [
        [b0[0] * w, b0[1] * h, b0[2] * w, b0[3] * h],
        [b1[0] * w, b1[1] * h, b1[2] * w, b1[3] * h],
      ];
    }
  }
  if (Array.isArray(data.pupils) && data.pupils.length === 2) {
    const p0 = data.pupils[0];
    const p1 = data.pupils[1];
    if (Array.isArray(p0) && p0.length === 2 && Array.isArray(p1) && p1.length === 2) {
      out.pupils = [
        [p0[0] * w, p0[1] * h],
        [p1[0] * w, p1[1] * h],
      ];
    }
  }
  if (Array.isArray(data.irisR) && data.irisR.length === 2) {
    const r0 = Number(data.irisR[0]) * w;
    const r1 = Number(data.irisR[1]) * w;
    if (r0 > 1 && r1 > 1) out.irisR = [r0, r1];
  }
  if (Array.isArray(data.browPolys) && data.browPolys.length === 2) {
    const polys = (data.browPolys as unknown[]).map((poly) =>
      Array.isArray(poly)
        ? (poly as unknown[])
            .filter((pt) => Array.isArray(pt) && (pt as unknown[]).length === 2)
            .map((pt) => [Number((pt as number[])[0]) * w, Number((pt as number[])[1]) * h] as [number, number])
        : [],
    );
    if (polys[0].length >= 3 || polys[1].length >= 3) {
      out.browPolys = polys as [Array<[number, number]>, Array<[number, number]>];
      syncBrowBox(out, 0);
      syncBrowBox(out, 1);
    }
  }
  if (data.jaw) {
    out.jaw = {
      top: Number(data.jaw.top) * h,
      chin: Number(data.jaw.chin) * h,
    };
  }
  if (data.chest) {
    out.chest = {
      cx: Number(data.chest.cx) * w,
      cy: Number(data.chest.cy) * h,
      rx: Number(data.chest.rx) * w,
      ry: Number(data.chest.ry) * h,
      angle: typeof data.chest.angle === 'number' ? data.chest.angle : undefined,
    };
  }
  return out;
}
export interface ProjectBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
export function projectBounds(project: SowStudioProject): ProjectBounds {
  let minX = 0;
  let minY = 0;
  let maxX = Math.max(16, Math.round(project.canvasW) || 16);
  let maxY = Math.max(16, Math.round(project.canvasH) || 16);
  for (const l of project.layers) {
    minX = Math.min(minX, l.x);
    minY = Math.min(minY, l.y);
    maxX = Math.max(maxX, l.x + l.w);
    maxY = Math.max(maxY, l.y + l.h);
  }
  return { minX, minY, maxX, maxY };
}
export function normalizeProjectBounds(project: SowStudioProject): boolean {
  const b = projectBounds(project);
  let changed = false;
  if (b.minX < 0 || b.minY < 0) {
    const dx = b.minX < 0 ? -b.minX : 0;
    const dy = b.minY < 0 ? -b.minY : 0;
    for (const l of project.layers) {
      l.x += dx;
      l.y += dy;
    }
    for (const slot of project.slots || []) {
      slot.x += dx;
      slot.y += dy;
    }
    for (const chain of project.physics?.chains || []) {
      if (chain.pin) chain.pin = [chain.pin[0] + dx, chain.pin[1] + dy];
      if (chain.points) chain.points = chain.points.map(([x, y]) => [x + dx, y + dy]);
    }
    for (const effect of project.effects || []) {
      effect.x += dx;
      effect.y += dy;
    }
    for (const bone of project.skeleton?.bones || []) {
      bone.x += dx;
      bone.y += dy;
    }
    shiftAnchors(project.anchors, dx, dy);
    project.canvasW += dx;
    project.canvasH += dy;
    changed = true;
  }
  const w = Math.max(16, Math.min(8192, Math.ceil(b.maxX + (b.minX < 0 ? -b.minX : 0))));
  const h = Math.max(16, Math.min(8192, Math.ceil(b.maxY + (b.minY < 0 ? -b.minY : 0))));
  if (w !== project.canvasW || h !== project.canvasH) {
    project.canvasW = w;
    project.canvasH = h;
    changed = true;
  }
  return changed;
}
export function buildProjectPhysics(project: SowStudioProject): SowPhysics | null {
  const customChains: SowPhysicsChain[] = [];
  if (project.physics?.chains) {
    for (const c of project.physics.chains) {
      customChains.push({
        ...c,
        group: c.group || 'hair_front',
        k: c.k ?? c.stiffness ?? 0.62,
        damp: c.damp ?? c.damping ?? 0.12,
        drive: c.drive ?? 1,
        limit: c.limit ?? 45,
        points: c.points.map((p) => [...p] as [number, number]),
      });
    }
  }
  const groups: SowGroup[] = ['hair_back', 'hair_side', 'hair_front'];
  const chains: SowPhysicsChain[] = [...customChains];
  for (const group of groups) {
    if (customChains.some((c) => c.group === group)) continue;
    const layers = project.layers.filter(
      (l) => l.group === group && !customChains.some((c) => c.target === l.id || c.id === l.id),
    );
    if (layers.length === 0) continue;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const l of layers) {
      x0 = Math.min(x0, l.x);
      y0 = Math.min(y0, l.y);
      x1 = Math.max(x1, l.x + l.w);
      y1 = Math.max(y1, l.y + l.h);
    }
    if (!Number.isFinite(x0) || y1 <= y0) continue;
    const cx = (x0 + x1) / 2;
    const points: [number, number][] = [];
    for (let i = 0; i < 4; i++) points.push([Math.round(cx), Math.round(y0 + ((y1 - y0) * i) / 3)]);
    chains.push({
      id: `chain_${group}`,
      group,
      input: 'SowAngleX',
      points,
      k: 0.62,
      damp: 0.12,
      drive: 1,
      limit: Math.max(10, Math.round(x1 - x0)),
    });
  }
  if (chains.length === 0) return project.physics?.maxTurn ? { maxTurn: project.physics.maxTurn } : null;
  return {
    chains,
    gravity: project.physics?.gravity ?? 0.35,
    wind: project.physics?.wind ?? 0,
    ...(typeof project.physics?.maxTurn === 'number' ? { maxTurn: project.physics.maxTurn } : {}),
  };
}
export interface ProjectModelOptions {
  editor?: boolean;
}
export function projectToModel(project: SowStudioProject, options: ProjectModelOptions = {}): SowModel {
  let mw = Math.max(16, Math.round(project.canvasW) || 16);
  let mh = Math.max(16, Math.round(project.canvasH) || 16);
  for (const l of project.layers) {
    mw = Math.max(mw, l.x + l.w);
    mh = Math.max(mh, l.y + l.h);
  }
  mw = Math.min(8192, Math.max(16, Math.ceil(mw)));
  mh = Math.min(8192, Math.max(16, Math.ceil(mh)));
  const editor = options.editor === true;
  const soloActive = editor && project.layers.some((l) => l.solo === true);
  const layers: SowLayer[] = (editor
    ? project.layers
    : project.layers.filter((l) => l.visible && (!soloActive || l.solo === true))
  ).map((l) => {
      const out: SowLayer = {
        id: l.id,
        texture: `textures/${l.id}.png`,
        x: Math.round(l.x),
        y: Math.round(l.y),
        w: l.w,
        h: l.h,
        group: l.group,
      };
      if (editor) out.visible = l.visible && (!soloActive || l.solo === true);
      if (l.role) out.role = l.role;
      if (l.iris) out.iris = { ...l.iris };
      if (l.boneWeights && l.boneWeights.length > 0) {
        out.boneWeights = l.boneWeights
          .filter((w) => w.bone && Number.isFinite(w.weight) && w.weight > 0)
          .map((w) => ({ bone: w.bone, weight: w.weight }));
      }
      if (typeof l.depth === 'number' && l.depth !== 0) out.depth = l.depth;
      if (typeof l.angle === 'number' && l.angle !== 0) out.angle = l.angle;
      if (typeof l.parallax === 'number' && l.parallax !== 1) out.parallax = l.parallax;
      if (l.zMode) out.zMode = l.zMode;
      if (typeof l.zOffset === 'number' && l.zOffset !== 0) out.zOffset = l.zOffset;
      if (l.emotionTags && l.emotionTags.length > 0) out.emotionTags = [...l.emotionTags];
      if (l.emotionMode) out.emotionMode = l.emotionMode;
      if (l.alwaysOn) out.alwaysOn = true;
      if (l.expression) out.expression = l.expression;
      if (l.blend && l.blend !== 'normal') out.blend = l.blend;
      if (typeof l.opacity === 'number' && l.opacity !== 1) out.opacity = l.opacity;
      if (l.part) out.part = l.part;
      if (typeof l.weight === 'number' && l.weight !== 1) out.weight = l.weight;
      if (l.chain) out.chain = l.chain;
      if (l.bone) out.bone = l.bone;
      if (l.pivot) out.pivot = [...l.pivot] as [number, number];
      if (l.parent) out.parent = l.parent;
      if (l.follow) out.follow = l.follow;
      if (l.frames && l.frames.length >= 3) {
        out.frames = [...l.frames];
        if (l.visemes && l.visemes.length === l.frames.length) out.visemes = [...l.visemes];
      }
      if (l.mask) out.mask = l.mask;
      if (l.maskInvert) out.maskInvert = true;
      return out;
    });
  const built: SowModel = {
    format: 'sowlive-model',
    version: 1,
    name: project.name,
    meta: {
      author: { name: project.author || 'SoW Live Studio' },
      license: { id: 'SoW-SAL-1.0' },
      created: new Date().toISOString(),
      generator: { name: 'sow-live-studio', build: 'e9' },
    },
    canvas: [mw, mh],
    anchors: project.anchors,
    layers,
    rig: {
      yaw: project.physics?.maxTurn || 24,
      pitch: 30,
      roll: 15,
      breath: 1,
      sway: 1,
      ...(project.parts && project.parts.length > 0 ? { parts: project.parts } : {}),
    },
    expressions: project.expressions.map((e): SowExpressionRef => ({ id: e.id })),
    motions: project.motions.map((m): SowMotionRef => ({ id: m.id, groups: m.file.groups || ['tap'] })),
    slots: (project.slots || []).map((s) => ({ ...s })),
    ...(project.skeleton && project.skeleton.bones.length > 0
      ? {
          skeleton: {
            bones: project.skeleton.bones.map((b) => ({ ...b })),
            ik: (project.skeleton.ik || []).map((c) => ({ ...c })),
          },
        }
      : {}),
    effects: (project.effects || []).map((e) => ({ ...e })),
  };
  if (project.framing) built.camera = project.framing;
  if (project.portrait) built.portrait = true;
  if (project.defaultPose) built.defaultPose = { ...project.defaultPose };
  if (project.defaultIk) built.defaultIk = { ...project.defaultIk };
  if (project.autoRig) built.autoRig = { ...project.autoRig };
  if (project.useSkinPatch !== undefined) built.useSkinPatch = project.useSkinPatch;
  if (project.blushConfig) built.blushConfig = { ...project.blushConfig };
  if (project.emotionMap && Object.keys(project.emotionMap).length > 0) built.emotionMap = { ...project.emotionMap };
  if (project.bodyEmotion) built.bodyEmotion = { ...project.bodyEmotion };
  const physics = buildProjectPhysics(project);
  if (physics) built.physics = physics;
  if (project.outfits.length > 0) {
    built['x-outfits'] = project.outfits.map((o) => ({ id: o.id, name: o.name, visible: [...o.visible], ...(o.parts ? { parts: { ...o.parts } } : {}) }));
  }
  return built;
}
const jsonBlobCache = new Map<string, { json: string; blob: Blob }>();
function cachedJsonBlob(key: string, value: unknown): Blob {
  const json = JSON.stringify(value);
  const hit = jsonBlobCache.get(key);
  if (hit && hit.json === json) return hit.blob;
  const blob = new Blob([json], { type: 'application/json' });
  jsonBlobCache.set(key, { json, blob });
  if (jsonBlobCache.size > 512) {
    const first = jsonBlobCache.keys().next().value;
    if (first) jsonBlobCache.delete(first);
  }
  return blob;
}
export function projectToFiles(project: SowStudioProject, options: ProjectModelOptions = {}): Map<string, Blob> {
  const model = projectToModel(project, options);
  const files = new Map<string, Blob>();
  files.set('model.json', new Blob([JSON.stringify(model, null, 2)], { type: 'application/json' }));
  const byId = new Map(project.layers.map((l) => [l.id, l]));
  const visibleIds = new Set(model.layers.map((m) => m.id));
  const needed = new Set<string>();
  for (const l of project.layers) {
    if (!visibleIds.has(l.id)) continue;
    needed.add(l.id);
    const def = model.layers.find((m) => m.id === l.id);
    for (const f of def?.frames || []) {
      const fid = f.replace(/^textures\//, '').replace(/\.png$/, '');
      if (byId.has(fid)) needed.add(fid);
    }
  }
  for (const l of project.layers) {
    if (needed.has(l.id)) files.set(`textures/${l.id}.png`, l.blob);
  }
  for (const e of project.expressions) {
    const file = { ...e.file, version: 2 as const };
    files.set(`expressions/${e.id}.sowexp.json`, cachedJsonBlob(`expressions/${e.id}`, file));
  }
  for (const m of project.motions) {
    const file = { ...m.file, version: 2 as const };
    files.set(`motions/${m.id}.sowmotion.json`, cachedJsonBlob(`motions/${m.id}`, file));
  }
  return files;
}
function dosDate(d: Date): { time: number; date: number } {
  return {
    time: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31),
    date: (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31),
  };
}
export async function zipBlobs(files: Map<string, Blob>): Promise<Blob> {
  const enc = new TextEncoder();
  const now = dosDate(new Date());
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, blob] of files) {
    const nameBytes = enc.encode(name);
    const data = new Uint8Array(await blob.arrayBuffer());
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(10, now.time, true);
    lv.setUint16(12, now.date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    chunks.push(local);
    const c = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(c.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, now.time, true);
    cv.setUint16(14, now.date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    c.set(nameBytes, 46);
    central.push(c);
    offset += local.length;
  }
  const centralSize = central.reduce((a, c) => a + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.size, true);
  ev.setUint16(10, files.size, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, eocd] as BlobPart[], { type: 'application/vnd.sowlive.model+zip' });
}
export async function exportProjectZip(project: SowStudioProject): Promise<Blob> {
  const files = projectToFiles(project);
  for (const entry of projectToEntries(project)) {
    if (entry.name === 'source.png') continue;
    if (!files.has(entry.name)) files.set(entry.name, entry.blob);
  }
  const cover = await renderProjectCover(project);
  if (cover) files.set('cover.webp', cover);
  return zipBlobs(files);
}
export function plainClone<T>(value: T): T {
  return cloneValue(value, new WeakMap()) as T;
}
function cloneValue(value: unknown, seen: WeakMap<object, unknown>): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Blob || value instanceof ArrayBuffer) return value;
  if (ArrayBuffer.isView(value)) {
    const view = value as ArrayBufferView;
    return new (view.constructor as new (b: ArrayBuffer) => ArrayBufferView)(view.buffer.slice(0) as ArrayBuffer);
  }
  if (value instanceof Date) return new Date(value.getTime());
  const obj = value as object;
  if (seen.has(obj)) return seen.get(obj);
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    seen.set(obj, out);
    for (const item of value) out.push(cloneValue(item, seen));
    return out;
  }
  if (value instanceof Map) {
    const out = new Map();
    seen.set(obj, out);
    for (const [k, v] of value) out.set(cloneValue(k, seen), cloneValue(v, seen));
    return out;
  }
  if (value instanceof Set) {
    const out = new Set();
    seen.set(obj, out);
    for (const v of value) out.add(cloneValue(v, seen));
    return out;
  }
  const out: Record<string, unknown> = {};
  seen.set(obj, out);
  for (const key of Object.keys(value as Record<string, unknown>)) {
    out[key] = cloneValue((value as Record<string, unknown>)[key], seen);
  }
  return out;
}
export async function renderProjectCover(project: SowStudioProject, maxSide = 512): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  try {
    const { modelCover } = await import('./preview');
    const cover = await modelCover({ kind: 'files', files: projectToFiles(project) }, maxSide);
    if (cover) return cover;
  } catch {}
  const visible = project.layers.filter((l) => l.visible);
  if (visible.length === 0) return null;
  const scale = Math.min(1, maxSide / Math.max(1, project.canvasW, project.canvasH));
  const w = Math.max(16, Math.round(project.canvasW * scale));
  const h = Math.max(16, Math.round(project.canvasH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  for (const layer of visible) {
    try {
      const bmp = await decodeBlob(layer.blob);
      ctx.drawImage(bmp, layer.x * scale, layer.y * scale, layer.w * scale, layer.h * scale);
      bmp.close();
    } catch {}
  }
  return await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/webp', 0.9));
}
async function decodeBlob(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    return await createImageBitmap(blob);
  }
}
export interface ProjectFileEntry {
  name: string;
  blob: Blob;
}
export function projectToEntries(project: SowStudioProject): ProjectFileEntry[] {
  const meta = {
    id: project.id,
    schemaVersion: project.schemaVersion,
    name: project.name,
    author: project.author,
    canvasW: project.canvasW,
    canvasH: project.canvasH,
    anchors: project.anchors,
    outfits: project.outfits,
    expressions: project.expressions,
    motions: project.motions,
    slots: project.slots,
    skeleton: project.skeleton,
    defaultPose: project.defaultPose,
    defaultIk: project.defaultIk,
    effects: project.effects,
    parts: project.parts || [],
    framing: project.framing,
    portrait: project.portrait === true,
    eyePatchVersion: project.eyePatchVersion,
    irisPatchVersion: project.irisPatchVersion,
    autoRig: project.autoRig,
    useSkinPatch: project.useSkinPatch !== false,
    isManualRig: project.isManualRig === true,
    blushConfig: project.blushConfig,
    emotionMap: project.emotionMap,
    bodyEmotion: project.bodyEmotion,
    physics: project.physics,
    layers: project.layers.map((l) => ({
      id: l.id,
      w: l.w,
      h: l.h,
      x: l.x,
      y: l.y,
      group: l.group,
      role: l.role,
      iris: l.iris,
      boneWeights: l.boneWeights,
      origin: l.origin,
      visible: l.visible,
      frames: l.frames,
      visemes: l.visemes,
      mask: l.mask,
      maskInvert: l.maskInvert,
      depth: l.depth,
      angle: l.angle,
      parallax: l.parallax,
      zMode: l.zMode,
      zOffset: l.zOffset,
      emotionTags: l.emotionTags,
      emotionMode: l.emotionMode,
      alwaysOn: l.alwaysOn,
      expression: l.expression,
      blend: l.blend,
      opacity: l.opacity,
      part: l.part,
      weight: l.weight,
      chain: l.chain,
      bone: l.bone,
      pivot: l.pivot,
      parent: l.parent,
      follow: l.follow,
      locked: l.locked === true,
      solo: l.solo === true,
      texture: `textures/${l.id}.png`,
    })),
  };
  const entries: ProjectFileEntry[] = [{ name: 'project.json', blob: new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' }) }];
  for (const l of project.layers) entries.push({ name: `textures/${l.id}.png`, blob: l.blob });
  if (project.source) entries.push({ name: 'source.png', blob: project.source });
  return entries;
}
export async function exportProjectBundle(project: SowStudioProject): Promise<Blob> {
  const files = new Map<string, Blob>();
  for (const e of projectToEntries(project)) files.set(e.name, e.blob);
  const cover = await renderProjectCover(project);
  if (cover) files.set('cover.webp', cover);
  return zipBlobs(files);
}
export function projectFromEntries(entries: Map<string, Blob>): Promise<SowStudioProject | null> {
  const metaBlob = entries.get('project.json') || entries.get('model.json');
  if (!metaBlob) return Promise.resolve(null);
  return parseProjectMeta(metaBlob, entries);
}
export async function loadProjectFromZipBlob(blob: Blob): Promise<SowStudioProject | null> {
  if (blob.size > 256 * 1024 * 1024) throw new Error('.sowproj exceeds size limit');
  const entries = parseZipEntries(await blob.arrayBuffer());
  const files = new Map<string, Blob>();
  let total = 0;
  for (const e of entries) {
    if (e.name.endsWith('/') || e.name.includes('..') || e.name.startsWith('/')) continue;
    const data = await inflateEntry(e, 64 * 1024 * 1024);
    total += data.length;
    if (total > 256 * 1024 * 1024) throw new Error('.sowproj expands beyond the size limit');
    files.set(e.name, new Blob([data as unknown as BlobPart]));
  }
  return projectFromEntries(files);
}
async function parseProjectMeta(metaBlob: Blob, entries: Map<string, Blob>): Promise<SowStudioProject | null> {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(await metaBlob.text()) as Record<string, unknown>;
  } catch {
    return null;
  }
  const layersRaw = Array.isArray(raw.layers) ? (raw.layers as Array<Record<string, unknown>>) : [];
  const layers: SowStudioLayer[] = [];
  for (const l of layersRaw) {
    const id = typeof l.id === 'string' ? l.id : '';
    if (!id) continue;
    const texturePath = typeof l.texture === 'string' && l.texture ? l.texture : `textures/${id}.png`;
    const blob = entries.get(texturePath) || entries.get(`textures/${id}.png`) || entries.get(`textures/${id}.webp`);
    if (!blob) continue;
    const layer: SowStudioLayer = {
      id,
      blob,
      w: Number(l.w) || 1,
      h: Number(l.h) || 1,
      x: Number(l.x) || 0,
      y: Number(l.y) || 0,
      group: (typeof l.group === 'string' ? l.group : 'body') as SowGroup,
      visible: l.visible !== false,
    };
    if (typeof l.role === 'string') layer.role = l.role as SowRole;
    if (l.iris && typeof l.iris === 'object') {
      const iris = l.iris as Record<string, unknown>;
      const cx = Number(iris.cx);
      const cy = Number(iris.cy);
      const radius = Number(iris.radius);
      if (Number.isFinite(cx) && Number.isFinite(cy) && Number.isFinite(radius)) {
        layer.iris = {
          separateStates: Array.isArray(iris.separateStates) ? iris.separateStates.filter(v=>v==="half"||v==="sad") : undefined,
          cx: Math.max(0, Math.min(1, cx)),
          cy: Math.max(0, Math.min(1, cy)),
          radius: Math.max(0.02, Math.min(1, radius)),
        };
      }
    }
    if (Array.isArray(l.boneWeights)) {
      layer.boneWeights = l.boneWeights
        .filter((w): w is Record<string, unknown> => !!w && typeof w === 'object')
        .map((w) => ({ bone: String(w.bone || ''), weight: Number(w.weight) }))
        .filter((w) => w.bone && Number.isFinite(w.weight) && w.weight > 0);
    }
    if (l.origin === 'custom' || l.origin === 'auto') layer.origin = l.origin;
    if (Array.isArray(l.frames)) layer.frames = l.frames.filter((f): f is string => typeof f === 'string');
    if (Array.isArray(l.visemes)) layer.visemes = l.visemes.filter((v): v is SowViseme => typeof v === 'string') as SowViseme[];
    if (typeof l.mask === 'string') layer.mask = l.mask;
    if (l.maskInvert === true) layer.maskInvert = true;
    if (typeof l.depth === 'number') layer.depth = l.depth;
    if (typeof l.angle === 'number') layer.angle = l.angle;
    if (typeof l.parallax === 'number') layer.parallax = l.parallax;
    if (typeof l.zMode === 'string') layer.zMode = l.zMode as SowZMode;
    if (typeof l.zOffset === 'number') layer.zOffset = l.zOffset;
    if (Array.isArray(l.emotionTags)) layer.emotionTags = l.emotionTags.filter((t): t is string => typeof t === 'string');
    if (l.emotionMode === 'any' || l.emotionMode === 'all' || l.emotionMode === 'not') layer.emotionMode = l.emotionMode;
    if (l.alwaysOn === true) layer.alwaysOn = true;
    if (typeof l.expression === 'string') layer.expression = l.expression;
    if (typeof l.blend === 'string') layer.blend = l.blend as SowStudioLayer['blend'];
    if (typeof l.opacity === 'number') layer.opacity = l.opacity;
    if (typeof l.part === 'string') layer.part = l.part;
    if (typeof l.weight === 'number') layer.weight = l.weight;
    if (typeof l.chain === 'string') layer.chain = l.chain;
    if (typeof l.bone === 'string') layer.bone = l.bone;
    if (Array.isArray(l.pivot) && l.pivot.length === 2 && l.pivot.every((n) => typeof n === 'number')) {
      layer.pivot = [Math.max(0, Math.min(1, l.pivot[0])), Math.max(0, Math.min(1, l.pivot[1]))];
    }
    if (typeof l.parent === 'string') layer.parent = l.parent;
    if (typeof l.follow === 'string') layer.follow = l.follow;
    if (l.locked === true) layer.locked = true;
    if (l.solo === true) layer.solo = true;
    if (typeof layer.mask !== 'string') layer.mask = '';
    if (typeof layer.blend !== 'string') layer.blend = 'normal';
    if (typeof layer.opacity !== 'number') layer.opacity = 1;
    if (typeof layer.depth !== 'number') layer.depth = 0;
    if (typeof layer.weight !== 'number') layer.weight = 1;
    if (typeof layer.part !== 'string') layer.part = '';
    if (typeof layer.maskInvert !== 'boolean') layer.maskInvert = false;
    layers.push(layer);
  }
  const existingLayerIds = new Set(layers.map((l) => l.id));
  for (const l of layersRaw) {
    if (Array.isArray(l.frames)) {
      for (const framePath of l.frames) {
        if (typeof framePath !== 'string') continue;
        const frameId = framePath.replace(/^textures\//, '').replace(/\.(png|webp)$/i, '');
        if (existingLayerIds.has(frameId)) continue;
        const frameBlob = entries.get(framePath) || entries.get(`textures/${frameId}.png`) || entries.get(`textures/${frameId}.webp`);
        if (!frameBlob) continue;
        existingLayerIds.add(frameId);
        layers.push({
          id: frameId,
          blob: frameBlob,
          w: Number(l.w) || 1,
          h: Number(l.h) || 1,
          x: Number(l.x) || 0,
          y: Number(l.y) || 0,
          group: (typeof l.group === 'string' ? l.group : 'head') as SowGroup,
          visible: false,
          role: typeof l.role === 'string' ? (l.role as SowRole) : undefined,
          blend: 'normal',
          opacity: 1,
          depth: 0,
          weight: 1,
          mask: '',
          maskInvert: false,
        });
      }
    }
  }

  if (layers.length === 0) return null;

  const expressions: SowStudioProject['expressions'] = [];
  if (Array.isArray(raw.expressions)) {
    for (const item of raw.expressions) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === 'string' ? rec.id : '';
      if (!id) continue;
      let file = rec.file;
      if (!file || typeof file !== 'object') {
        const blob = entries.get(`expressions/${id}.sowexp.json`) || entries.get(`${id}.sowexp.json`);
        if (!blob) continue;
        try {
          file = JSON.parse(await blob.text());
        } catch {
          continue;
        }
      }
      if (validateSowExpressionFile(file).length === 0) {
        expressions.push({ id, file: file as SowExpressionFile });
      }
    }
  }

  const motions: SowStudioProject['motions'] = [];
  if (Array.isArray(raw.motions)) {
    for (const item of raw.motions) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === 'string' ? rec.id : '';
      if (!id) continue;
      let file = rec.file;
      if (!file || typeof file !== 'object') {
        const blob = entries.get(`motions/${id}.sowmotion.json`) || entries.get(`${id}.sowmotion.json`);
        if (!blob) continue;
        try {
          file = JSON.parse(await blob.text());
        } catch {
          continue;
        }
      }
      if (validateSowMotion(file).length === 0) {
        motions.push({ id, file: file as SowMotionFile });
      }
    }
  }

  const canvasWFromRaw = Array.isArray(raw.canvas) && typeof raw.canvas[0] === 'number'
    ? raw.canvas[0]
    : Number(raw.canvasW);
  const canvasHFromRaw = Array.isArray(raw.canvas) && typeof raw.canvas[1] === 'number'
    ? raw.canvas[1]
    : Number(raw.canvasH);
  const cw = Math.max(16, canvasWFromRaw || Math.max(...layers.map((l) => l.x + l.w), 512));
  const ch = Math.max(16, canvasHFromRaw || Math.max(...layers.map((l) => l.y + l.h), 768));
  const project: SowStudioProject = {
    id: typeof raw.id === 'string' ? raw.id : `p_${Date.now().toString(36)}`,
    schemaVersion: 1,
    name: typeof raw.name === 'string' ? raw.name : 'Untitled',
    author: typeof raw.author === 'string' ? raw.author : '',
    canvasW: cw,
    canvasH: ch,
    layers,
    anchors: (raw.anchors as SowAnchors) || defaultAnchors(cw, ch),
    outfits: Array.isArray(raw.outfits) ? (raw.outfits as SowOutfit[]) : [],
    expressions,
    motions,
    slots: Array.isArray(raw.slots) ? (raw.slots as SowSlot[]) : [],
    skeleton: raw.skeleton && typeof raw.skeleton === 'object' ? (raw.skeleton as SowSkeleton) : undefined,
    effects: Array.isArray(raw.effects) ? (raw.effects as SowEffectDef[]) : [],
    parts: Array.isArray(raw.parts) ? (raw.parts as SowPartGroup[]) : [],
  };
  if (raw.defaultPose && typeof raw.defaultPose === 'object') {
    project.defaultPose = Object.fromEntries(
      Object.entries(raw.defaultPose as Record<string, unknown>)
        .map(([id, value]) => [id, Number(value)] as const)
        .filter(([, value]) => Number.isFinite(value)),
    );
  }
  if (raw.defaultIk && typeof raw.defaultIk === 'object') {
    const ik: Record<string, { x: number; y: number; weight?: number }> = {};
    for (const [id, value] of Object.entries(raw.defaultIk as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const rec = value as Record<string, unknown>;
      const x = Number(rec.x);
      const y = Number(rec.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      ik[id] = { x, y, ...(Number.isFinite(Number(rec.weight)) ? { weight: Number(rec.weight) } : {}) };
    }
    project.defaultIk = ik;
  }
  const rawRig = raw.rig && typeof raw.rig === 'object' ? (raw.rig as Record<string, unknown>) : null;
  if (Array.isArray(raw.parts)) project.parts = raw.parts as SowPartGroup[];
  else if (rawRig && Array.isArray(rawRig.parts)) project.parts = rawRig.parts as SowPartGroup[];
  if (raw.physics && typeof raw.physics === 'object') project.physics = raw.physics as SowPhysics;
  if (rawRig) {
    const yaw = Number(rawRig.yaw);
    if (Number.isFinite(yaw) && yaw > 0) {
      project.physics = { ...(project.physics || {}), maxTurn: Math.max(4, Math.min(30, yaw)) } as SowPhysics;
    }
  }
  if (raw.camera === 'full' || raw.camera === 'bust' || raw.camera === 'face') project.framing = raw.camera;
  else if (raw.framing === 'full' || raw.framing === 'bust' || raw.framing === 'face') project.framing = raw.framing;
  if (raw.portrait === true) project.portrait = true;
  if (typeof raw.eyePatchVersion === 'number') project.eyePatchVersion = raw.eyePatchVersion;
  if (typeof raw.irisPatchVersion === 'number') project.irisPatchVersion = raw.irisPatchVersion;
  if (raw.autoRig && typeof raw.autoRig === 'object') project.autoRig = raw.autoRig as SowPortraitInfo;
  if (typeof raw.useSkinPatch === 'boolean') project.useSkinPatch = raw.useSkinPatch;
  if (raw.isManualRig === true) project.isManualRig = true;
  if (raw.blushConfig && typeof raw.blushConfig === 'object') project.blushConfig = raw.blushConfig as SowBlushConfig;
  if (raw.emotionMap && typeof raw.emotionMap === 'object') project.emotionMap = raw.emotionMap as Record<string, SowEmotionBindingDef>;
  if (raw.bodyEmotion && typeof raw.bodyEmotion === 'object') {
    project.bodyEmotion = sanitizeBodyEmotionConfig(raw.bodyEmotion) || {};
  }
  const source = entries.get('source.png');
  if (source) project.source = source;
  ensureMouthAnchor(project.anchors);
  ensureBrowPupilAnchors(project.anchors);
  normalizeProjectBounds(project);
  return project;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBlob(base64: string, mimeType = 'image/png'): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function exportSowPartPackage(
  layer: SowStudioLayer,
  chain?: SowPhysicsChain,
  meta?: { name?: string; author?: string },
): Promise<string> {
  const imagePngBase64 = await blobToBase64(layer.blob);
  const pkg: SowPartPackage = {
    format: 'sowpart',
    version: 2,
    id: layer.id,
    role: layer.role,
    group: layer.group,
    x: Math.round(layer.x),
    y: Math.round(layer.y),
    w: Math.round(layer.w),
    h: Math.round(layer.h),
    angle: layer.angle,
    depth: layer.depth,
    parallax: layer.parallax,
    zMode: layer.zMode,
    zOffset: layer.zOffset,
    blend: layer.blend,
    opacity: layer.opacity,
    mask: layer.mask,
    maskInvert: layer.maskInvert,
    part: layer.part,
    pivot: layer.pivot ? ([...layer.pivot] as [number, number]) : undefined,
    parent: layer.parent,
    follow: layer.follow,
    weight: layer.weight,
    alwaysOn: layer.alwaysOn || undefined,
    emotionTags: layer.emotionTags ? [...layer.emotionTags] : undefined,
    emotionMode: layer.emotionMode,
    expression: layer.expression,
    frames: layer.frames ? [...layer.frames] : undefined,
    visemes: layer.visemes ? [...layer.visemes] : undefined,
    chain: layer.chain,
    bone: layer.bone,
    mimeType: layer.blob.type || 'image/png',
    physicsChain: chain,
    imagePngBase64,
    meta: {
      name: meta?.name || layer.id,
      author: meta?.author || '',
      created: new Date().toISOString(),
    },
  };
  return JSON.stringify(pkg, null, 2);
}

export function importSowPartPackage(jsonStr: string): { layer: SowStudioLayer; chain?: SowPhysicsChain } {
  const raw = JSON.parse(jsonStr) as SowPartPackage;
  if (raw.format !== 'sowpart' || !raw.imagePngBase64) {
    throw new Error('Invalid .sowpart format');
  }
  if (raw.version !== 1 && raw.version !== 2) {
    throw new Error(`Unsupported .sowpart version: ${String(raw.version)}`);
  }
  const blob = base64ToBlob(raw.imagePngBase64, raw.mimeType || 'image/png');
  const layer: SowStudioLayer = {
    id: raw.id || `part_${Date.now()}`,
    blob,
    x: Number(raw.x) || 0,
    y: Number(raw.y) || 0,
    w: Math.max(16, Number(raw.w) || 64),
    h: Math.max(16, Number(raw.h) || 64),
    group: raw.group || 'hair_front',
    role: raw.role,
    visible: true,
    angle: Number(raw.angle) || 0,
    depth: Number(raw.depth) || 0,
    parallax: raw.parallax !== undefined ? Math.max(0, Math.min(3, Number(raw.parallax) || 1)) : undefined,
    zMode: raw.zMode,
    zOffset: Number(raw.zOffset) || 0,
    blend: raw.blend || 'normal',
    opacity: raw.opacity !== undefined ? Number(raw.opacity) : 1,
    mask: raw.mask || '',
    maskInvert: !!raw.maskInvert,
    part: raw.part || '',
    pivot: Array.isArray(raw.pivot) && raw.pivot.length === 2
      ? [Math.max(0, Math.min(1, Number(raw.pivot[0]) || 0)), Math.max(0, Math.min(1, Number(raw.pivot[1]) || 0))]
      : undefined,
    parent: raw.parent || '',
    follow: raw.follow || '',
    weight: raw.weight !== undefined ? Number(raw.weight) : 1,
    alwaysOn: !!raw.alwaysOn,
    emotionTags: Array.isArray(raw.emotionTags) ? raw.emotionTags.filter((t): t is string => typeof t === 'string') : undefined,
    emotionMode: raw.emotionMode,
    expression: typeof raw.expression === 'string' ? raw.expression : undefined,
    frames: Array.isArray(raw.frames) ? raw.frames.filter((f): f is string => typeof f === 'string') : undefined,
    visemes: Array.isArray(raw.visemes) ? raw.visemes.filter((v): v is SowViseme => typeof v === 'string') : undefined,
    chain: typeof raw.chain === 'string' ? raw.chain : undefined,
    bone: typeof raw.bone === 'string' ? raw.bone : undefined,
    origin: 'custom',
  };
  return { layer, chain: raw.physicsChain };
}
