import { decodeImage } from './image';
import { defaultSowEmotionMap, resolveSowEmotion } from '../avatar/emotion';
import { CANONICAL_EMOTIONS } from '../utils/chat-parsers';
import { presetMotions } from './motion';
import { createProject, defaultAnchors, ensureBrowPupilAnchors } from './studio';
import {
  applyDistanceFeatherMask,
  buildPolygonGradientMask,
  fillSkinPatch,
  mouthRoiBox,
  readBasePatch,
} from './variant-cutter';
import {
  clampMouthCut,
  expandPoly,
  eyeContoursFromBox,
  eyeRoiPadding,
  fitMouthLine,
  mouthAreaPoly,
  mouthLineFromBox,
  polyBounds,
  polyRoiRect,
  sampleBezierCurve,
  sanitizeRigContours,
  whToCorners,
} from './contours';
import type { SowAnchors, SowEyeContour, SowExpressionFile, SowMouthLine, SowPortraitInfo } from './types';
import type { SowStudioLayer, SowStudioProject } from './studio';
import type { SowEyeStateId, SowMouthStateId } from './sprites';

export interface PortraitAnalysis {
  headBox: [number, number, number, number];
  eyeBoxes: [[number, number, number, number], [number, number, number, number]];
  mouthBox: [number, number, number, number];
  confidence: number;
  source: SowPortraitInfo['source'];
  roll?: number;
  yaw?: number;
  mouthOuter?: Array<[number, number]>;
  mouthInner?: Array<[number, number]>;
  eyeRawBoxes?: [[number, number, number, number], [number, number, number, number]];
  eyePolygons?: Array<Array<[number, number]>>;
  
  eyeContours?: [SowEyeContour, SowEyeContour];
  eyeAngles?: [number, number];
  mouthLine?: SowMouthLine;
  mouthAngle?: number;
  
  mouthCutW?: number;
  mouthCutH?: number;
}

export interface AutoRigResult {
  project: SowStudioProject;
  layer: SowStudioLayer;
  bitmap: ImageBitmap;
  analysis: PortraitAnalysis;
}

type Box = { x: number; y: number; w: number; h: number };

function clampBox(b: Box, w: number, h: number): Box {
  const x = Math.max(0, Math.min(w - 1, Math.round(b.x)));
  const y = Math.max(0, Math.min(h - 1, Math.round(b.y)));
  return {
    x,
    y,
    w: Math.max(1, Math.min(w - x, Math.round(b.w))),
    h: Math.max(1, Math.min(h - y, Math.round(b.h))),
  };
}

function boxArray(b: Box): [number, number, number, number] {
  return [b.x, b.y, b.w, b.h];
}

function drawScaled(bmp: ImageBitmap, maxSide: number): { canvas: HTMLCanvasElement; scale: number } {
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('autorig: 2d context unavailable');
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return { canvas, scale };
}

function skinPixel(r: number, g: number, b: number, a: number): boolean {
  if (a < 20) return false;
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return y > 45 && cb >= 70 && cb <= 140 && cr >= 125 && cr <= 190 && r > 55 && g > 30 && b > 20;
}

function largestComponent(mask: Uint8Array, w: number, h: number): { box: Box; count: number } | null {
  const seen = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let best: { box: Box; count: number } | null = null;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    seen[i] = 1;
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    let count = 0;
    while (head < tail) {
      const at = queue[head++];
      const x = at % w;
      const y = (at / w) | 0;
      count++;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      const push = (nx: number, ny: number) => {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
        const ni = ny * w + nx;
        if (!mask[ni] || seen[ni]) return;
        seen[ni] = 1;
        queue[tail++] = ni;
      };
      push(x - 1, y);
      push(x + 1, y);
      push(x, y - 1);
      push(x, y + 1);
    }
    if (!best || count > best.count) {
      best = { box: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }, count };
    }
  }
  return best;
}

function refinePortraitFeatures(bitmap: ImageBitmap, head: Box, left: Box, right: Box, mouth: Box, tall = false) {
  const scale = Math.min(1, 420 / head.w);
  const canvas = document.createElement('canvas');
  const w = canvas.width = Math.round(head.w * scale);
  const h = canvas.height = Math.round(head.h * scale);
  if (w < 72 || h < 72 || h > 1024) return;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  ctx.drawImage(bitmap, head.x, head.y, head.w, head.h, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  function feature(x0: number, x1: number, y0: number, y1: number, radius: number) {
    const rows = new Float64Array(h);
    const centers = new Float64Array(h);
    const top = Math.floor(y0 * h);
    const bottom = Math.ceil(y1 * h);
    for (let y = top; y < bottom; y++) {
      for (let x = Math.floor(x0 * w); x < x1 * w; x++) {
        const i = (y * w + x) * 4;
        const darkness = Math.max(0, 160 - (data[i] + 2 * data[i + 1] + data[i + 2]) / 4) * data[i + 3] / 255;
        const below=i+Math.round(h*(radius > .01 ? .071 : .02))*w*4;
        const contrast=Math.max(0,Math.min(1,(data[below+1]-data[i+1]-25)/105));
        const score=darkness*contrast*(radius>.01?Math.max(.06,1-Math.abs(data[i]-data[i+2])/74):1);
        rows[y] += score;
        centers[y] += x * score;
      }
    }
    const r = Math.max(1, Math.round(h * radius));
    let best = 0, cx = 0, cy = 0;
    for (let y = top; y < bottom; y++) {
      let mass = 0, sx = 0, sy = 0;
      for (let k = Math.max(top, y - r); k <= Math.min(bottom - 1, y + r); k++) {
        mass += rows[k];
        sx += centers[k];
        sy += rows[k] * k;
      }
      if (mass > best) { best = mass; cx = sx / mass; cy = sy / mass; }
    }
    return { x: head.x + cx / scale, y: head.y + cy / scale, strength: best / (w * (2 * r + 1)) };
  }
  const a = feature(0.23, 0.46, tall ? 0.51 : 0.32, tall ? 0.68 : 0.59, 0.035);
  const b = feature(0.54, 0.77, tall ? 0.51 : 0.32, tall ? 0.68 : 0.59, 0.035);
  const distance = b.x - a.x;
  if (Math.min(a.strength, b.strength) < 1.5 || Math.abs(a.y - b.y) > head.h * 0.065 ||
      distance < head.w * 0.22 || distance > head.w * 0.51) return;
  for (const [box, center] of [[left,a], [right,b]] as const) {
    box.w = Math.min(box.w, distance * 0.59);
    box.x = center.x - box.w / 2;
    box.h = Math.min(box.h,distance*.36);
    box.y = center.y - box.h * .34;
  }
  const midX = ((a.x + b.x) / 2 - head.x) / head.w;
  const midY = ((a.y + b.y) / 2 - head.y) / head.h;
  const lip = feature(midX - 0.065, midX + 0.065, midY + 0.15, Math.min(0.87, midY + 0.267), 0.007);
  if (lip.strength > 0.15 && lip.y > Math.max(a.y,b.y) + head.h * 0.105) {
    mouth.w = Math.min(mouth.w, distance * 0.52);
    mouth.h = Math.min(mouth.h, head.h * 0.06);
    mouth.x = lip.x - mouth.w / 2;
    mouth.y = lip.y - mouth.h / 2;
  }
}

function analyzeSkin(bmp: ImageBitmap): PortraitAnalysis | null {
  const { canvas, scale } = drawScaled(bmp, 192);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const { data, width: w, height: h } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const mask = new Uint8Array(w * h);
  let skin = 0;
  let opaque = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a > 20) opaque++;
    if (skinPixel(r, g, b, a)) {
      mask[p] = 1;
      skin++;
    }
  }
  if (skin < w * h * 0.025) return null;
  const comp = largestComponent(mask, w, h);
  if (!comp || comp.count < w * h * 0.02) return null;
  const raw = comp.box;
  const rowWidth = new Float32Array(raw.h);
  for (let ry = 0; ry < raw.h; ry++) {
    let minX = w;
    let maxX = -1;
    const base = (raw.y + ry) * w;
    for (let rx = 0; rx < raw.w; rx++) {
      if (!mask[base + raw.x + rx]) continue;
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
    }
    rowWidth[ry] = maxX >= minX ? maxX - minX + 1 : 0;
  }
  const tall = raw.h > raw.w * 2.4 && raw.h > h * 0.65;
  const band = Math.min(raw.h, Math.max(4, Math.round(tall ? raw.w * 0.46 : raw.h * 0.32)));
  let faceW = 0;
  for (let ry = 0; ry < band; ry++) faceW = Math.max(faceW, rowWidth[ry]);
  if (faceW < raw.w * 0.35) faceW = raw.w * 0.72;
  const headHpx = Math.max(raw.w * 0.55, faceW * 1.3) / scale;
  const headH = Math.min(bmp.height - raw.y / scale, headHpx);
  const headTop = Math.max(0, raw.y / scale - headH * 0.24);
  const head: Box = {
    x: (raw.x + raw.w * 0.5) / scale - (faceW * 1.08) / scale / 2,
    y: headTop,
    w: Math.max(8, (faceW * 1.08) / scale),
    h: Math.max(8, headH),
  };
  const hb = clampBox(head, bmp.width, bmp.height);
  const eyeW = hb.w * 0.23;
  const eyeH = hb.h * 0.11;
  const eyeY = hb.y + hb.h * (tall ? 0.53 : 0.44);
  const eyeL: Box = { x: hb.x + hb.w * 0.28 - eyeW / 2, y: eyeY, w: eyeW, h: eyeH };
  const eyeR: Box = { x: hb.x + hb.w * 0.72 - eyeW / 2, y: eyeY, w: eyeW, h: eyeH };
  const mouth: Box = { x: hb.x + hb.w * 0.5 - hb.w * 0.13, y: hb.y + hb.h * (tall ? 0.76 : 0.7), w: hb.w * 0.26, h: hb.h * 0.09 };
  refinePortraitFeatures(bmp, hb, eyeL, eyeR, mouth, tall);
  const aspect = hb.h / Math.max(1, hb.w);
  const aspectBonus = aspect > 0.9 && aspect < 1.9 ? 0.12 : 0;
  const confidence = Math.max(0.25, Math.min(0.82, 0.34 + (skin / Math.max(1, opaque)) * 0.3 + aspectBonus));
  return {
    headBox: boxArray(hb),
    eyeBoxes: [boxArray(clampBox(eyeL, bmp.width, bmp.height)), boxArray(clampBox(eyeR, bmp.width, bmp.height))],
    mouthBox: boxArray(clampBox(mouth, bmp.width, bmp.height)),
    confidence,
    source: 'skin',
  };
}

const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const EYE_LEFT = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const EYE_RIGHT = [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382];
const MOUTH_OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const MOUTH_INNER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
const IRIS_POINTS = [468, 469, 470, 471, 472, 473, 474, 475, 476, 477];

type Pt = { x: number; y: number };
let landmarkerPromise: Promise<unknown> | null = null;

async function getFaceLandmarker(): Promise<{
  detect: (source: CanvasImageSource) => { faceLandmarks?: Array<Array<{ x: number; y: number }>> };
} | null> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const mp = (await import('@mediapipe/tasks-vision')) as unknown as {
        FilesetResolver: { forVisionTasks: (base: string) => Promise<unknown> };
        FaceLandmarker: { createFromOptions: (fileset: unknown, opts: Record<string, unknown>) => Promise<unknown> };
      };
      const base = String((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/').replace(/\/+$/, '');
      const fileset = await mp.FilesetResolver.forVisionTasks(`${base}/vendor/mediapipe/wasm`);
      const options = {
        baseOptions: { modelAssetPath: `${base}/vendor/mediapipe/models/face_landmarker.task`, delegate: 'GPU' },
        runningMode: 'IMAGE',
        numFaces: 1,
        minFaceDetectionConfidence: 0.4,
        minFacePresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      };
      try {
        return await mp.FaceLandmarker.createFromOptions(fileset, options);
      } catch {
        return await mp.FaceLandmarker.createFromOptions(fileset, {
          ...options,
          baseOptions: { modelAssetPath: `${base}/vendor/mediapipe/models/face_landmarker.task`, delegate: 'CPU' },
        });
      }
    })().catch((e) => {
      landmarkerPromise = null;
      throw e;
    });
  }
  return (await landmarkerPromise) as {
    detect: (source: CanvasImageSource) => { faceLandmarks?: Array<Array<{ x: number; y: number }>> };
  };
}

function convexHull(points: Pt[]): Array<[number, number]> {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (pts.length < 3) return pts.map((p) => [p.x, p.y]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Pt[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper].map((p) => [p.x, p.y]);
}

function pointsBox(points: Pt[], w: number, h: number, padX = 0, padY = 0): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 1, h: 1 };
  return clampBox({ x: x0 - padX, y: y0 - padY, w: x1 - x0 + padX * 2, h: y1 - y0 + padY * 2 }, w, h);
}

async function analyzeMediaPipe(bmp: ImageBitmap): Promise<PortraitAnalysis | null> {
  try {
    const landmarker = await getFaceLandmarker();
    if (!landmarker) return null;
    const { canvas } = drawScaled(bmp, 640);
    const result = landmarker.detect(canvas);
    const lm = result.faceLandmarks?.[0];
    if (!lm || lm.length < 468) return null;
    const p = (i: number): Pt => ({ x: lm[i].x * bmp.width, y: lm[i].y * bmp.height });
    const oval = FACE_OVAL.map(p);
    const rawHead = pointsBox(oval, bmp.width, bmp.height);
    const head = clampBox(
      {
        x: rawHead.x - rawHead.w * 0.05,
        y: rawHead.y - rawHead.h * 0.12,
        w: rawHead.w * 1.1,
        h: rawHead.h * 1.22,
      },
      bmp.width,
      bmp.height,
    );
    const faceCenterX = rawHead.x + rawHead.w / 2;
    const iris = IRIS_POINTS.map(p);
    const leftIris = iris.filter((q) => q.x <= faceCenterX);
    const rightIris = iris.filter((q) => q.x > faceCenterX);
    const leftPts = [...EYE_LEFT.map(p), ...leftIris];
    const rightPts = [...EYE_RIGHT.map(p), ...rightIris];
    const expandEye = (box: Box): Box =>
      clampBox(
        {
          x: box.x - box.w * 0.25,
          y: box.y - box.h * 0.35,
          w: box.w * 1.5,
          h: box.h * 2.6,
        },
        bmp.width,
        bmp.height,
      );
    const rawA = pointsBox(leftPts, bmp.width, bmp.height);
    const rawB = pointsBox(rightPts, bmp.width, bmp.height);
    const aFirst = rawA.x <= rawB.x;
    const rawEyes = aFirst ? [rawA, rawB] : [rawB, rawA];
    const eyePolygons = aFirst ? [convexHull(leftPts), convexHull(rightPts)] : [convexHull(rightPts), convexHull(leftPts)];
    const eyes = rawEyes.map(expandEye);
    const mouthOuterPts = MOUTH_OUTER.map(p);
    const mouthInnerPts = MOUTH_INNER.map(p);
    const mouth = pointsBox(
      mouthOuterPts,
      bmp.width,
      bmp.height,
      Math.max(4, rawHead.w * 0.025),
      Math.max(3, rawHead.h * 0.018),
    );
    const leftC = { x: eyes[0].x + eyes[0].w / 2, y: eyes[0].y + eyes[0].h / 2 };
    const rightC = { x: eyes[1].x + eyes[1].w / 2, y: eyes[1].y + eyes[1].h / 2 };
    const roll = (Math.atan2(rightC.y - leftC.y, rightC.x - leftC.x) * 180) / Math.PI;
    const nose = p(1);
    const yaw = ((nose.x - faceCenterX) / Math.max(1, rawHead.w / 2)) * 45;
    const confidence = Math.max(0.55, Math.min(0.96, 0.94 - Math.min(0.22, Math.abs(roll) / 120 + Math.abs(yaw) / 120)));
    const mouthOuter = convexHull(mouthOuterPts);
    const eyeOpenings = [convexHull(leftPts), convexHull(rightPts)];
    const orderedOpenings = aFirst ? eyeOpenings : [eyeOpenings[1], eyeOpenings[0]];
    return {
      headBox: boxArray(head),
      eyeBoxes: [boxArray(eyes[0]), boxArray(eyes[1])],
      mouthBox: boxArray(mouth),
      confidence,
      source: 'mediapipe',
      roll,
      yaw,
      mouthOuter,
      mouthInner: convexHull(mouthInnerPts),
      eyeRawBoxes: [boxArray(rawEyes[0]), boxArray(rawEyes[1])],
      eyePolygons,
      eyeContours: [
        { opening: orderedOpenings[0], roi: expandPoly(orderedOpenings[0], eyeRoiPadding(orderedOpenings[0])) },
        { opening: orderedOpenings[1], roi: expandPoly(orderedOpenings[1], eyeRoiPadding(orderedOpenings[1])) },
      ],
      mouthLine: fitMouthLine(mouthOuter),
    };
  } catch {
    return null;
  }
}

async function analyzeFaceDetector(bmp: ImageBitmap): Promise<PortraitAnalysis | null> {
  const Ctor = (globalThis as unknown as { FaceDetector?: new (opts: Record<string, unknown>) => { detect(source: CanvasImageSource): Promise<Array<Record<string, unknown>>> } }).FaceDetector;
  if (!Ctor) return null;
  try {
    const { canvas, scale } = drawScaled(bmp, 512);
    const detector = new Ctor({ fastMode: true, maxDetectedFaces: 1 });
    const faces = await detector.detect(canvas);
    const face = faces?.[0];
    if (!face) return null;
    const bb = face.boundingBox as { x: number; y: number; width: number; height: number } | undefined;
    if (!bb || bb.width < 8 || bb.height < 8) return null;
    const head = clampBox({ x: bb.x / scale, y: bb.y / scale, w: bb.width / scale, h: bb.height / scale }, bmp.width, bmp.height);
    const landmarks = Array.isArray(face.landmarks) ? (face.landmarks as Array<{ type?: string; locations?: Array<{ x: number; y: number }> }>) : [];
    const loc = (type: string) => landmarks.find((l) => String(l.type).toLowerCase() === type)?.locations?.[0];
    const eyeLocations = (landmarks.find((l) => String(l.type).toLowerCase() === 'eye')?.locations || [])
      .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
      .sort((a, b) => a.x - b.x);
    const eyeW = head.w * 0.22;
    const eyeH = head.h * 0.12;
    const eyeBoxFor = (p: { x: number; y: number }): [number, number, number, number] =>
      boxArray(clampBox({ x: p.x / scale - eyeW / 2, y: p.y / scale - eyeH / 2, w: eyeW, h: eyeH }, bmp.width, bmp.height));
    const eyeBoxes: [[number, number, number, number], [number, number, number, number]] =
      eyeLocations.length >= 2
        ? [eyeBoxFor(eyeLocations[0]), eyeBoxFor(eyeLocations[1])]
        : [
            boxArray(clampBox({ x: head.x + head.w * 0.27 - eyeW / 2, y: head.y + head.h * 0.38, w: eyeW, h: eyeH }, bmp.width, bmp.height)),
            boxArray(clampBox({ x: head.x + head.w * 0.73 - eyeW / 2, y: head.y + head.h * 0.38, w: eyeW, h: eyeH }, bmp.width, bmp.height)),
          ];
    const mouthLm = loc('mouth');
    const mouth = mouthLm
      ? clampBox({ x: mouthLm.x / scale - head.w * 0.13, y: mouthLm.y / scale - head.h * 0.05, w: head.w * 0.26, h: head.h * 0.1 }, bmp.width, bmp.height)
      : clampBox({ x: head.x + head.w * 0.37, y: head.y + head.h * 0.68, w: head.w * 0.26, h: head.h * 0.1 }, bmp.width, bmp.height);
    return {
      headBox: boxArray(head),
      eyeBoxes,
      mouthBox: boxArray(mouth),
      confidence: 0.88,
      source: 'face-detector',
    };
  } catch {
    return null;
  }
}

export function anchorsFromAnalysis(a: PortraitAnalysis, w: number, h: number): SowAnchors {
  const base = defaultAnchors(w, h);
  const [hx, hy, hw, hh] = a.headBox;
  const eyeL = a.eyeBoxes[0];
  const eyeR = a.eyeBoxes[1];
  const eyeContours: [SowEyeContour, SowEyeContour] =
    a.eyeContours && a.eyeContours[0]?.opening?.length >= 3 && a.eyeContours[1]?.opening?.length >= 3
      ? a.eyeContours
      : a.eyePolygons && a.eyePolygons[0]?.length >= 3 && a.eyePolygons[1]?.length >= 3
        ? [
            { opening: a.eyePolygons[0], roi: expandPoly(a.eyePolygons[0], eyeRoiPadding(a.eyePolygons[0])) },
            { opening: a.eyePolygons[1], roi: expandPoly(a.eyePolygons[1], eyeRoiPadding(a.eyePolygons[1])) },
          ]
        : [eyeContoursFromBox(whToCorners(eyeL)), eyeContoursFromBox(whToCorners(eyeR))];
  const mouthLine: SowMouthLine =
    a.mouthLine && a.mouthLine.halfLen > 0
      ? a.mouthLine
      : a.mouthOuter && a.mouthOuter.length >= 3
        ? fitMouthLine(a.mouthOuter)
        : mouthLineFromBox(whToCorners(a.mouthBox));
  const newEyes: [[number, number, number, number], [number, number, number, number]] = [
    [eyeL[0], eyeL[1], eyeL[0] + eyeL[2], eyeL[1] + eyeL[3]],
    [eyeR[0], eyeR[1], eyeR[0] + eyeR[2], eyeR[1] + eyeR[3]],
  ];
  const out: SowAnchors = {
    ...base,
    head: { cx: hx + hw / 2, cy: hy + hh / 2, rx: hw / 2, ry: hh / 2 },
    face: [hx, hy, hx + hw, hy + hh],
    neck_y: hy + hh * 1.02,
    eyes: newEyes,
    eyeContours,
    mouth: [a.mouthBox[0], a.mouthBox[1], a.mouthBox[0] + a.mouthBox[2], a.mouthBox[1] + a.mouthBox[3]],
    mouthLine,
    mouthCenter: [mouthLine.cx, mouthLine.cy],
    mouthCut: { w: clampMouthCut(a.mouthCutW), h: clampMouthCut(a.mouthCutH) },
    jaw: { top: hy + hh * 0.62, chin: hy + hh },
    chest: {
      cx: hx + hw / 2,
      cy: Math.min(h - 1, hy + hh * 1.55),
      rx: Math.max(hw * 0.55, w * 0.14),
      ry: Math.max(hh * 0.35, h * 0.1),
    },
  };
  ensureBrowPupilAnchors(out);
  return out;
}

export function expressionFileFromParams(params: Record<string, number>, fadeIn = 0.22, fadeOut = 0.28): SowExpressionFile {
  return {
    Type: 'SoWLive Expression',
    version: 2,
    FadeInTime: fadeIn,
    FadeOutTime: fadeOut,
    Parameters: Object.entries(params).map(([Id, Value]) => ({ Id, Value, Blend: 'Add' as const })),
  };
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png');
  });
}

function tracePoly(ctx: CanvasRenderingContext2D, poly: Array<[number, number]>): void {
  if (poly.length < 3) return;
  ctx.beginPath();
  poly.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.closePath();
}

function sampleLashColor(bmp: ImageBitmap, box: [number, number, number, number]): [number, number, number] {
  try {
    const x0 = Math.max(0, Math.floor(box[0]));
    const y0 = Math.max(0, Math.floor(box[1]));
    const w = Math.max(4, Math.min(bmp.width - x0, Math.ceil(box[2])));
    const h = Math.max(4, Math.min(bmp.height - y0, Math.ceil(box[3])));
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    if (!tctx) return [46, 32, 28];
    tctx.drawImage(bmp, x0, y0, w, h, 0, 0, w, h);
    const data = tctx.getImageData(0, 0, w, h).data;
    const pixels: Array<{ l: number; r: number; g: number; b: number }> = [];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 200) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      pixels.push({ l, r, g, b });
    }
    if (pixels.length < 10) return [46, 32, 28];
    pixels.sort((a, b) => a.l - b.l);
    const topN = Math.max(4, Math.floor(pixels.length * 0.12));
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let i = 0; i < topN; i++) {
      sr += pixels[i].r;
      sg += pixels[i].g;
      sb += pixels[i].b;
    }
    return [Math.round(sr / topN), Math.round(sg / topN), Math.round(sb / topN)];
  } catch {
    return [46, 32, 28];
  }
}

export function sampleCheekSkin(
  bmp: ImageBitmap,
  analysis: PortraitAnalysis,
): [number, number, number] {
  const eL = analysis.eyeBoxes[0];
  const eR = analysis.eyeBoxes[1];
  const m = analysis.mouthBox;
  const eyeLCx = eL[0] + eL[2] / 2;
  const eyeRCx = eR[0] + eR[2] / 2;
  const eyeBotY = Math.max(eL[1] + eL[3], eR[1] + eR[3]);
  const mouthTopY = m[1];
  const cheekY = Math.round(eyeBotY + Math.max(10, (mouthTopY - eyeBotY) * 0.42));

  const cheekPoints: Array<[number, number]> = [
    [Math.round(eyeLCx - eL[2] * 0.15), cheekY],
    [Math.round(eyeRCx + eR[2] * 0.15), cheekY],
    [Math.round((eyeLCx + eyeRCx) / 2), cheekY - 4],
  ];

  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [242, 206, 188];
  ctx.drawImage(bmp, 0, 0);

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (const [cx, cy] of cheekPoints) {
    const r = 10;
    const x0 = Math.max(0, cx - r);
    const y0 = Math.max(0, cy - r);
    const w = Math.min(bmp.width - x0, r * 2);
    const h = Math.min(bmp.height - y0, r * 2);
    if (w <= 0 || h <= 0) continue;
    try {
      const data = ctx.getImageData(x0, y0, w, h).data;
      for (let i = 0; i < data.length; i += 4) {
        const pr = data[i];
        const pg = data[i + 1];
        const pb = data[i + 2];
        const pa = data[i + 3];
        const lum = 0.299 * pr + 0.587 * pg + 0.114 * pb;
        if (pa > 180 && lum > 95 && pr >= pg - 12 && pr >= pb - 10 && pg >= pb - 16 && Math.max(pr, pg, pb) - Math.min(pr, pg, pb) < 125) {
          sumR += pr;
          sumG += pg;
          sumB += pb;
          count++;
        }
      }
    } catch {}
  }

  if (count > 8) {
    return [Math.round(sumR / count), Math.round(sumG / count), Math.round(sumB / count)];
  }
  return [242, 206, 188];
}

async function buildPortraitBase(
  bmp: ImageBitmap,
  analysis?: PortraitAnalysis,
  inpaintEyes = false,
  inpaintMouth = false,
  useSkinPatch = true,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('autorig: 2d context unavailable');
  ctx.drawImage(bmp, 0, 0);

  if (!analysis || !useSkinPatch) return await canvasBlob(canvas);
  const cheekSkin = sampleCheekSkin(bmp, analysis);

  try {
    if (inpaintEyes && analysis.eyeContours && analysis.eyeContours.length >= 2) {
      for (let idx = 0; idx < 2; idx++) {
        const contour = analysis.eyeContours[idx];
        if (contour?.opening && contour.opening.length >= 3) {
          const rawOpening = contour.opening;
          const effOpening = contour.bezier ? sampleBezierCurve(rawOpening, true, 10) : rawOpening;
          const ob = polyBounds(effOpening);
          const fallbackExpand = Math.max(7, Math.min(14, Math.min(ob.w, ob.h) * 0.34));
          const outer =
            contour.roi && contour.roi.length >= 3
              ? contour.roi
              : expandPoly(effOpening, fallbackExpand);
          const core = expandPoly(effOpening, 0.5);
          fillSkinPatch(ctx, bmp, outer, 0, cheekSkin, core);
        }
      }
    }
  } catch {}

  try {
    if (inpaintMouth) {
      const line = analysis.mouthLine ?? mouthLineFromBox(whToCorners(analysis.mouthBox));
      const wScale = clampMouthCut(analysis.mouthCutW);
      const hScale = clampMouthCut(analysis.mouthCutH);
      const poly = mouthAreaPoly(line, Math.max(8, analysis.mouthBox[3] * 0.38), 2, wScale * 1.05, hScale * 1.05);
      fillSkinPatch(ctx, bmp, poly, 3.5, cheekSkin);
    }
  } catch {}

  return await canvasBlob(canvas);
}





export async function buildSingleEyeFrames(
  bmp: ImageBitmap,
  analysis: PortraitAnalysis,
  side: 'L' | 'R',
): Promise<{ x: number; y: number; w: number; h: number; frames: Record<SowEyeStateId, Blob> } | null> {
  const idx = side === 'L' ? 0 : 1;
  const contour = analysis.eyeContours?.[idx] ?? eyeContoursFromBox(whToCorners(analysis.eyeBoxes[idx]));
  
  const rawOpening = contour.opening && contour.opening.length >= 3 ? contour.opening : contour.roi;
  const effectiveOpening = contour.bezier && rawOpening.length >= 3 ? sampleBezierCurve(rawOpening, true, 10) : rawOpening;
  const openingBounds = polyBounds(effectiveOpening);
  const fallbackExpand = Math.max(7, Math.min(14, Math.min(openingBounds.w, openingBounds.h) * 0.34));
  const outer =
    contour.roi && contour.roi.length >= 3
      ? contour.roi
      : expandPoly(effectiveOpening, fallbackExpand);
  const core = expandPoly(effectiveOpening, 0.5);
  const cutPoly = expandPoly(outer, 2);
  const [rx0, ry0, rw0, rh0] = polyRoiRect(cutPoly, 2, bmp.width, bmp.height);
  const x = rx0;
  const y = ry0;
  const w = rw0;
  const h = rh0;

  const ob = polyBounds(effectiveOpening);
  const ex = ob.x - x;
  const ey = ob.y - y;
  const ew = ob.w;
  const eh = ob.h;
  const lash = sampleLashColor(bmp, [ob.x, ob.y, ob.w, ob.h]);
  const meanSkin = sampleCheekSkin(bmp, analysis);
  const localCore = core.map(([px, py]) => [px - x, py - y] as [number, number]);
  const localOuter = outer.map(([px, py]) => [px - x, py - y] as [number, number]);
  const eyeFadeMask = buildPolygonGradientMask(w, h, localCore, localOuter);

  function applyEyeFade(ctx: CanvasRenderingContext2D): void {
    if (!eyeFadeMask) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(eyeFadeMask, 0, 0);
    ctx.restore();
  }

  const states: SowEyeStateId[] = ['open', 'half', 'closed', 'smile', 'sad', 'surprise'];
  const frames = {} as Record<SowEyeStateId, Blob>;

  try {
    for (const state of states) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      const ecx = ex + ew * 0.5;
      const ecy = ey + eh * 0.5;
      const rawEyeAng = analysis.eyeAngles?.[idx] ?? 0;
      const eyeAng = Number.isFinite(rawEyeAng) ? Math.max(-0.6, Math.min(0.6, rawEyeAng)) : 0;

      if (state === 'open') {
        ctx.drawImage(bmp, x, y, w, h, 0, 0, w, h);
      } else if (state === 'closed') {
        ctx.save();
        ctx.translate(ecx, ecy);
        if (eyeAng) ctx.rotate(eyeAng);
        
        const lidCurve = contour.lidCurve ?? 0.45;
        const lidTilt = (contour.lidTilt ?? 0) * (side === 'L' ? 1 : -1);
        const lidThick = (contour.lidThickness ?? 1.0) * Math.max(1.8, eh * 0.11);

        ctx.strokeStyle = `rgba(${Math.max(0, meanSkin[0] - 48)},${Math.max(0, meanSkin[1] - 44)},${Math.max(0, meanSkin[2] - 40)},0.45)`;
        ctx.lineWidth = Math.max(1, eh * 0.045);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-ew * 0.36, -eh * 0.16 + lidTilt * 0.5 * eh);
        ctx.quadraticCurveTo(0, -eh * 0.04 - lidCurve * 0.1 * eh, ew * 0.36, -eh * 0.16 - lidTilt * 0.5 * eh);
        ctx.stroke();
        
        ctx.strokeStyle = `rgba(${lash[0]},${lash[1]},${lash[2]},0.92)`;
        ctx.lineWidth = lidThick;
        ctx.beginPath();
        const startY = eh * 0.04 + lidTilt * 0.5 * eh;
        const endY = eh * 0.04 - lidTilt * 0.5 * eh;
        const cpY = eh * 0.04 + eh * 0.52 * lidCurve;
        ctx.moveTo(-ew * 0.46, startY);
        ctx.quadraticCurveTo(0, cpY, ew * 0.46, endY);
        ctx.stroke();
        ctx.restore();
      } else if (state === 'smile') {
        const lidCurve = contour.lidCurve ?? 0.45;
        const lidTilt = (contour.lidTilt ?? 0) * (side === 'L' ? 1 : -1);
        const lidThick = (contour.lidThickness ?? 1.0) * Math.max(2.0, eh * 0.125);
        const smileCurve = Math.max(0.2, lidCurve);

        ctx.save();
        ctx.translate(ecx, ecy);
        if (eyeAng) ctx.rotate(eyeAng);
        ctx.strokeStyle = `rgba(${lash[0]},${lash[1]},${lash[2]},0.95)`;
        ctx.lineWidth = lidThick;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const sStartY = eh * 0.18 + lidTilt * 0.4 * eh;
        const sEndY = eh * 0.18 - lidTilt * 0.4 * eh;
        const sCpY = -eh * 0.32 * smileCurve;
        ctx.moveTo(-ew * 0.45, sStartY);
        ctx.quadraticCurveTo(0, sCpY, ew * 0.45, sEndY);
        ctx.stroke();
        
        const outerX = side === 'L' ? -ew * 0.47 : ew * 0.47;
        const innerDir = side === 'L' ? -1 : 1;
        ctx.lineWidth = Math.max(1.3, eh * 0.075);
        ctx.beginPath();
        ctx.moveTo(outerX, eh * 0.15);
        ctx.lineTo(outerX + innerDir * ew * 0.06, eh * 0.23);
        ctx.stroke();
        ctx.restore();
      } else if (state === 'half') {
        const lidCutY = ey + eh * 0.44;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, lidCutY, w, h - lidCutY);
        ctx.clip();
        ctx.drawImage(bmp, x, y, w, h, 0, 0, w, h);
        ctx.restore();
        ctx.save();
        
        ctx.strokeStyle = `rgba(${Math.max(0, meanSkin[0] - 52)},${Math.max(0, meanSkin[1] - 46)},${Math.max(0, meanSkin[2] - 42)},0.48)`;
        ctx.lineWidth = Math.max(1, eh * 0.045);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex + ew * 0.1, lidCutY - eh * 0.16);
        ctx.quadraticCurveTo(ex + ew * 0.5, lidCutY - eh * 0.2, ex + ew * 0.9, lidCutY - eh * 0.15);
        ctx.stroke();
        
        ctx.strokeStyle = `rgba(${lash[0]},${lash[1]},${lash[2]},0.94)`;
        ctx.lineWidth = Math.max(1.8, eh * 0.11);
        ctx.beginPath();
        ctx.moveTo(ex + ew * 0.03, lidCutY + eh * 0.04);
        ctx.quadraticCurveTo(ex + ew * 0.5, lidCutY - eh * 0.04, ex + ew * 0.97, lidCutY + eh * 0.04);
        ctx.stroke();
        ctx.restore();
      } else if (state === 'sad') {
        const innerY = ey + eh * 0.18;
        const outerY = ey + eh * 0.52;
        const leftY = side === 'L' ? outerY : innerY;
        const rightY = side === 'L' ? innerY : outerY;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, leftY);
        ctx.quadraticCurveTo(ex + ew * 0.5, (leftY + rightY) * 0.5 - eh * 0.06, w, rightY);
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(bmp, x, y, w, h, 0, 0, w, h);
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = `rgba(${lash[0]},${lash[1]},${lash[2]},0.92)`;
        ctx.lineWidth = Math.max(1.7, eh * 0.1);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex + ew * 0.04, leftY);
        ctx.quadraticCurveTo(ex + ew * 0.5, (leftY + rightY) * 0.5 - eh * 0.06, ex + ew * 0.96, rightY);
        ctx.stroke();
        ctx.restore();
      } else if (state === 'surprise') {
        
        ctx.drawImage(bmp, x, y, w, h, 0, 0, w, h);
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(ex + ew * 0.38, ey + eh * 0.36, Math.max(1.5, eh * 0.08), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      applyEyeFade(ctx);
      frames[state] = await canvasBlob(canvas);
    }
    return { x, y, w, h, frames };
  } catch {
    return null;
  }
}

function paintMouthShape(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: SowMouthStateId,
  lash: [number, number, number],
  line: SowMouthLine,
  roiX: number,
  roiY: number,
): void {
  const pcx = line.cx - roiX;
  const pcy = line.cy - roiY;
  const baseW = Math.max(14, line.halfLen * 2);
  const baseH = Math.max(8, baseW * 0.42);

  ctx.save();
  ctx.translate(pcx, pcy);
  if (line.angle) ctx.rotate(line.angle);

  if (kind === 'angry' || kind === 'sad') {
    ctx.strokeStyle = `rgba(${lash[0]},${lash[1]},${lash[2]},0.85)`;
    ctx.lineWidth = Math.max(1.4, baseH * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (kind === 'angry') {
      ctx.moveTo(-baseW * 0.44, baseH * 0.14);
      ctx.quadraticCurveTo(0, -baseH * 0.22, baseW * 0.44, baseH * 0.14);
    } else {
      ctx.moveTo(-baseW * 0.42, baseH * 0.12);
      ctx.bezierCurveTo(
        -baseW * 0.15,
        -baseH * 0.08,
        baseW * 0.15,
        -baseH * 0.02,
        baseW * 0.42,
        baseH * 0.14,
      );
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  const config: Record<string, { rxScale: number; ryScale: number; teeth: boolean; tongue: boolean; smileCorners?: number }> = {
    a: { rxScale: 0.38, ryScale: 0.44, teeth: true, tongue: true },
    a_half: { rxScale: 0.32, ryScale: 0.26, teeth: true, tongue: true },
    i: { rxScale: 0.44, ryScale: 0.20, teeth: true, tongue: false, smileCorners: 1.5 },
    o: { rxScale: 0.24, ryScale: 0.38, teeth: false, tongue: true },
  };
  const c = config[kind] || config.a;
  const rx = Math.max(4, baseW * c.rxScale);
  const ry = Math.max(2.5, baseH * c.ryScale);

  const leftX = -rx;
  const rightX = rx;
  const cornerY = -(c.smileCorners ?? 0);
  const topY = -ry * 0.4;
  const botY = ry * 0.75;

  const tracePath = () => {
    ctx.beginPath();
    ctx.moveTo(leftX, cornerY);
    ctx.quadraticCurveTo(0, topY, rightX, cornerY);
    ctx.bezierCurveTo(
      rx * 0.55,
      botY,
      -rx * 0.55,
      botY,
      leftX,
      cornerY,
    );
    ctx.closePath();
  };

  tracePath();
  const grad = ctx.createLinearGradient(0, topY, 0, botY);
  grad.addColorStop(0, 'rgba(42, 14, 20, 0.98)');
  grad.addColorStop(0.55, 'rgba(88, 26, 36, 0.95)');
  grad.addColorStop(1, 'rgba(64, 18, 26, 0.95)');
  ctx.fillStyle = grad;
  ctx.fill();

  if (c.teeth && ry > 3.0) {
    ctx.save();
    tracePath();
    ctx.clip();
    ctx.fillStyle = 'rgba(252, 248, 245, 0.94)';
    const toothH = Math.min(ry * 0.38, 4.2);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.58, cornerY);
    ctx.quadraticCurveTo(0, topY + toothH, rx * 0.58, cornerY);
    ctx.quadraticCurveTo(0, topY - 3, -rx * 0.58, cornerY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (c.tongue && ry > 2.5) {
    ctx.save();
    tracePath();
    ctx.clip();
    const tGrad = ctx.createRadialGradient(0, botY, 0, 0, botY, rx * 0.65);
    tGrad.addColorStop(0, 'rgba(224, 114, 126, 0.90)');
    tGrad.addColorStop(0.75, 'rgba(192, 80, 94, 0.85)');
    tGrad.addColorStop(1, 'rgba(148, 48, 64, 0)');
    ctx.fillStyle = tGrad;
    ctx.beginPath();
    ctx.ellipse(0, botY - ry * 0.12, rx * 0.52, Math.max(2, ry * 0.38), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.strokeStyle = `rgba(${lash[0]},${lash[1]},${lash[2]},0.72)`;
  ctx.lineWidth = Math.max(1.0, Math.min(2.2, baseH * 0.075));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  tracePath();
  ctx.stroke();

  ctx.strokeStyle = `rgba(${lash[0]},${lash[1]},${lash[2]},0.55)`;
  ctx.lineWidth = Math.max(1.0, baseH * 0.055);
  ctx.beginPath();
  ctx.moveTo(leftX, cornerY);
  ctx.lineTo(leftX - 2.5, cornerY - 0.5);
  ctx.moveTo(rightX, cornerY);
  ctx.lineTo(rightX + 2.5, cornerY - 0.5);
  ctx.stroke();

  ctx.restore();
}

export async function mouthFrameSet(
  bmp: ImageBitmap,
  analysis: PortraitAnalysis,
): Promise<{ x: number; y: number; w: number; h: number; frames: Record<SowMouthStateId, Blob> } | null> {
  const roi = mouthRoiBox(analysis, bmp.width, bmp.height);
  const { x, y, w, h, poly } = roi;
  const lash = sampleLashColor(bmp, analysis.eyeRawBoxes?.[0] ?? analysis.eyeBoxes[0]);
  const cheekSkin = sampleCheekSkin(bmp, analysis);

  const fullTmp = document.createElement('canvas');
  fullTmp.width = bmp.width;
  fullTmp.height = bmp.height;
  const fctx = fullTmp.getContext('2d');
  if (!fctx) return null;
  fctx.drawImage(bmp, 0, 0);
  const line = analysis.mouthLine ?? mouthLineFromBox(whToCorners(analysis.mouthBox));
  const wScale = clampMouthCut(analysis.mouthCutW);
  const hScale = clampMouthCut(analysis.mouthCutH);
  fillSkinPatch(fctx, bmp, mouthAreaPoly(line, Math.max(10, analysis.mouthBox[3] * 0.45), 2, wScale * 1.15, hScale * 1.15), 5, cheekSkin);

  const states: SowMouthStateId[] = ['closed', 'a_half', 'a', 'i', 'o', 'angry', 'sad'];
  const make = async (kind: SowMouthStateId): Promise<Blob> => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('autorig: 2d context unavailable');
    if (kind === 'closed') {
      ctx.drawImage(bmp, x, y, w, h, 0, 0, w, h);
      applyDistanceFeatherMask(ctx, w, h, poly, 3, readBasePatch(bmp, x, y, w, h));
    } else {
      const skinCanvas = document.createElement('canvas');
      skinCanvas.width = w;
      skinCanvas.height = h;
      const sctx = skinCanvas.getContext('2d');
      if (sctx) {
        sctx.drawImage(fullTmp, x, y, w, h, 0, 0, w, h);
        applyDistanceFeatherMask(sctx, w, h, poly, 3, readBasePatch(bmp, x, y, w, h));
        ctx.drawImage(skinCanvas, 0, 0);
      }
      paintMouthShape(ctx, w, h, kind, lash, line, x, y);
    }
    return await canvasBlob(canvas);
  };
  try {
    const frames = {} as Record<SowMouthStateId, Blob>;
    for (const kind of states) frames[kind] = await make(kind);
    return { x, y, w, h, frames };
  } catch {
    return null;
  }
}

export async function analyzePortrait(blob: Blob): Promise<{ bitmap: ImageBitmap; analysis: PortraitAnalysis }> {
  const bitmap = await decodeImage(blob);
  const media = await analyzeMediaPipe(bitmap);
  if (media) return { bitmap, analysis: media };
  const detected = await analyzeFaceDetector(bitmap);
  if (detected) return { bitmap, analysis: detected };
  const skin = analyzeSkin(bitmap);
  if (skin) return { bitmap, analysis: skin };
  const w = bitmap.width;
  const h = bitmap.height;
  const anchors = defaultAnchors(w, h);
  const analysis: PortraitAnalysis = {
    headBox: [anchors.head.cx - anchors.head.rx, anchors.head.cy - anchors.head.ry, anchors.head.rx * 2, anchors.head.ry * 2],
    eyeBoxes: [
      [anchors.eyes[0][0], anchors.eyes[0][1], anchors.eyes[0][2] - anchors.eyes[0][0], anchors.eyes[0][3] - anchors.eyes[0][1]],
      [anchors.eyes[1][0], anchors.eyes[1][1], anchors.eyes[1][2] - anchors.eyes[1][0], anchors.eyes[1][3] - anchors.eyes[1][1]],
    ],
    mouthBox: [w * 0.37, h * 0.32, w * 0.26, h * 0.06],
    confidence: 0.2,
    source: 'template',
  };
  return { bitmap, analysis };
}








export function analysisFromAnchors(
  anchors: SowAnchors,
  w: number,
  h: number,
  prev?: PortraitAnalysis,
): PortraitAnalysis {
  
  
  sanitizeRigContours(anchors);
  const b0 = anchors.eyeContours?.[0]?.opening && anchors.eyeContours[0].opening.length >= 3
    ? polyBounds(anchors.eyeContours[0].opening)
    : null;
  const b1 = anchors.eyeContours?.[1]?.opening && anchors.eyeContours[1].opening.length >= 3
    ? polyBounds(anchors.eyeContours[1].opening)
    : null;
  const eyeBoxes: [[number, number, number, number], [number, number, number, number]] = [
    b0
      ? [Math.round(b0.x), Math.round(b0.y), Math.round(b0.w), Math.round(b0.h)]
      : [
          Math.round(anchors.eyes[0][0]),
          Math.round(anchors.eyes[0][1]),
          Math.round(anchors.eyes[0][2] - anchors.eyes[0][0]),
          Math.round(anchors.eyes[0][3] - anchors.eyes[0][1]),
        ],
    b1
      ? [Math.round(b1.x), Math.round(b1.y), Math.round(b1.w), Math.round(b1.h)]
      : [
          Math.round(anchors.eyes[1][0]),
          Math.round(anchors.eyes[1][1]),
          Math.round(anchors.eyes[1][2] - anchors.eyes[1][0]),
          Math.round(anchors.eyes[1][3] - anchors.eyes[1][1]),
        ],
  ];
  
  
  let mouthBox: [number, number, number, number];
  if (anchors.mouth && anchors.mouth[2] > anchors.mouth[0] && anchors.mouth[3] > anchors.mouth[1]) {
    mouthBox = [
      Math.round(anchors.mouth[0]),
      Math.round(anchors.mouth[1]),
      Math.round(anchors.mouth[2] - anchors.mouth[0]),
      Math.round(anchors.mouth[3] - anchors.mouth[1]),
    ];
  } else {
    const eyeLCx = (anchors.eyes[0][0] + anchors.eyes[0][2]) / 2;
    const eyeRCx = (anchors.eyes[1][0] + anchors.eyes[1][2]) / 2;
    const eyeBotY = Math.max(anchors.eyes[0][3], anchors.eyes[1][3]);
    const chinY = anchors.jaw.chin;
    const span = Math.max(16, chinY - eyeBotY);
    const faceW = Math.max(32, anchors.face[2] - anchors.face[0]);
    const mouthCx = (eyeLCx + eyeRCx) / 2;
    const mouthCy = eyeBotY + span * 0.44;
    const mouthRx = Math.max(12, faceW * 0.17);
    const mouthRy = Math.max(8, span * 0.16);
    mouthBox = [
      Math.round(mouthCx - mouthRx),
      Math.round(mouthCy - mouthRy),
      Math.round(mouthRx * 2),
      Math.round(mouthRy * 2),
    ];
  }
  const headBox: [number, number, number, number] = [
    Math.round(anchors.head.cx - anchors.head.rx),
    Math.round(anchors.head.cy - anchors.head.ry),
    Math.round(anchors.head.rx * 2),
    Math.round(anchors.head.ry * 2),
  ];
  
  const c0 = anchors.eyeContours?.[0];
  const c1 = anchors.eyeContours?.[1];
  const eyeContours: [SowEyeContour, SowEyeContour] = [
    c0 && Array.isArray(c0.opening) && c0.opening.length >= 3
      ? c0
      : eyeContoursFromBox([eyeBoxes[0][0], eyeBoxes[0][1], eyeBoxes[0][0] + eyeBoxes[0][2], eyeBoxes[0][1] + eyeBoxes[0][3]]),
    c1 && Array.isArray(c1.opening) && c1.opening.length >= 3
      ? c1
      : eyeContoursFromBox([eyeBoxes[1][0], eyeBoxes[1][1], eyeBoxes[1][0] + eyeBoxes[1][2], eyeBoxes[1][1] + eyeBoxes[1][3]]),
  ];
  const mouthLine: SowMouthLine =
    anchors.mouthLine && anchors.mouthLine.halfLen > 0
      ? anchors.mouthLine
      : mouthLineFromBox(whToCorners(mouthBox));
  const mouthCutW = clampMouthCut(anchors.mouthCut?.w);
  const mouthCutH = clampMouthCut(anchors.mouthCut?.h);
  const ha = anchors.head.angle || 0;
  const eyeAngles: [number, number] = [
    anchors.eyesAngle?.[0] ?? ha,
    anchors.eyesAngle?.[1] ?? ha,
  ];
  const mouthAngle = anchors.mouthAngle ?? anchors.mouthLine?.angle ?? ha;
  return {
    headBox,
    eyeBoxes,
    mouthBox,
    confidence: prev?.confidence ?? 0.5,
    source: prev?.source ?? 'skin',
    roll: prev?.roll,
    yaw: prev?.yaw,
    eyeContours,
    eyeAngles,
    mouthLine,
    mouthAngle,
    mouthCutW,
    mouthCutH,
  };
}






export async function rebuildBasePortrait(originalBmp: ImageBitmap, analysis: PortraitAnalysis, useSkinPatch = true): Promise<Blob> {
  return buildPortraitBase(originalBmp, analysis, true, true, useSkinPatch);
}








export async function rebuildSpritesForAnchors(
  originalBmp: ImageBitmap,
  project: SowStudioProject,
  anchors: SowAnchors,
  prevAnalysis: PortraitAnalysis,
): Promise<PortraitAnalysis> {
  for (const contour of anchors.eyeContours ?? []) {
    if (contour?.opening?.length >= 3) {
      contour.roi = expandPoly(contour.opening, eyeRoiPadding(contour.opening));
    }
  }
  const analysis = analysisFromAnchors(anchors, originalBmp.width, originalBmp.height, prevAnalysis);
  const [eyeL, eyeR, mouthSet] = await Promise.all([
    buildSingleEyeFrames(originalBmp, analysis, 'L'),
    buildSingleEyeFrames(originalBmp, analysis, 'R'),
    mouthFrameSet(originalBmp, analysis),
  ]);
  const hasEyes = !!eyeL && !!eyeR;
  const baseBlob = await buildPortraitBase(originalBmp, analysis, hasEyes, !!mouthSet, project.useSkinPatch !== false);

  const byId = new Map(project.layers.map((l) => [l.id, l]));
  const base = byId.get('portrait');
  if (base) {
    if (base.origin !== 'custom') {
      base.blob = baseBlob;
    }
    base.x = 0;
    base.y = 0;
    base.w = originalBmp.width;
    base.h = originalBmp.height;
  }
  const eyeStates: SowEyeStateId[] = ['open', 'half', 'closed', 'smile', 'surprise', 'sad'];
  for (const [side, set] of [['L', eyeL], ['R', eyeR]] as const) {
    if (!set) continue;
    for (const st of eyeStates) {
      const id = st === 'open' ? `eye_${side}` : `eye_${side}_${st}`;
      const layer = byId.get(id);
      if (layer) {
        if (layer.origin === 'custom') continue; 
        layer.blob = set.frames[st];
        layer.x = set.x;
        layer.y = set.y;
        layer.w = set.w;
        layer.h = set.h;
      }
    }
  }
  if (mouthSet) {
    const mouthStates: SowMouthStateId[] = ['closed', 'a_half', 'a', 'i', 'o', 'angry', 'sad'];
    for (const st of mouthStates) {
      const id = st === 'closed' ? 'mouth' : `mouth_${st}`;
      const layer = byId.get(id);
      if (layer) {
        if (layer.origin === 'custom') continue; 
        layer.blob = mouthSet.frames[st];
        layer.x = mouthSet.x;
        layer.y = mouthSet.y;
        layer.w = mouthSet.w;
        layer.h = mouthSet.h;
      }
    }
  }
  if (project.autoRig) {
    project.autoRig.headBox = analysis.headBox;
    project.autoRig.eyeBoxes = analysis.eyeBoxes;
    project.autoRig.mouthBox = analysis.mouthBox;
  }
  return analysis;
}

export async function autoRigPortrait(blob: Blob, name = 'Portrait'): Promise<AutoRigResult> {
  const { bitmap, analysis } = await analyzePortrait(blob);
  const w = bitmap.width;
  const h = bitmap.height;
  const project = createProject(name, '', w, h);
  const anchors = anchorsFromAnalysis(analysis, w, h);
  project.anchors = anchors;
  project.portrait = true;
  const maxTurn =
    analysis.source === 'mediapipe' && Math.abs(analysis.roll ?? 0) < 10 && Math.abs(analysis.yaw ?? 0) < 12
      ? 24
      : analysis.confidence >= 0.65
        ? 18
        : 14;
  project.autoRig = {
    headBox: analysis.headBox,
    eyeBoxes: analysis.eyeBoxes,
    mouthBox: analysis.mouthBox,
    confidence: analysis.confidence,
    source: analysis.source,
    roll: analysis.roll,
    yaw: analysis.yaw,
    maxTurn,
  };
  project.source = blob;
  project.framing = 'bust';
  project.emotionMap = defaultSowEmotionMap();

  const [eyeL, eyeR, mouthSet] = await Promise.all([
    buildSingleEyeFrames(bitmap, analysis, 'L'),
    buildSingleEyeFrames(bitmap, analysis, 'R'),
    mouthFrameSet(bitmap, analysis),
  ]);
  const hasEyes = !!eyeL && !!eyeR;
  const baseBlob = await buildPortraitBase(bitmap, analysis, hasEyes, !!mouthSet);

  const layer: SowStudioLayer = {
    id: 'portrait',
    blob: baseBlob,
    w,
    h,
    x: 0,
    y: 0,
    group: 'body',
    visible: true,
    blend: 'normal',
    opacity: 1,
    depth: 0,
    weight: 1,
    mask: '',
    maskInvert: false,
  };

  const layers: SowStudioLayer[] = [layer];

  const eyeStates: SowEyeStateId[] = ['open', 'half', 'closed', 'smile', 'surprise', 'sad'];
  for (const [side, set] of [
    ['L', eyeL],
    ['R', eyeR],
  ] as const) {
    if (!set) continue;
    const baseId = `eye_${side}`;
    const role = side === 'L' ? ('eye_L' as const) : ('eye_R' as const);
    const framePaths = eyeStates.map((st) => (st === 'open' ? `textures/${baseId}.png` : `textures/${baseId}_${st}.png`));
    const eyeLayer: SowStudioLayer = {
      id: baseId,
      blob: set.frames.open,
      x: set.x,
      y: set.y,
      w: set.w,
      h: set.h,
      group: 'head',
      role,
      visible: true,
      frames: framePaths,
      visemes: [...eyeStates],
      blend: 'normal',
      opacity: 1,
      depth: 0,
      weight: 1,
      mask: '',
      maskInvert: false,
    };
    layers.push(eyeLayer);
    for (const st of eyeStates) {
      if (st === 'open') continue;
      layers.push({
        ...eyeLayer,
        id: `${baseId}_${st}`,
        blob: set.frames[st],
        visible: false,
      });
    }
  }

  if (mouthSet) {
    const mouthStates: SowMouthStateId[] = ['closed', 'a_half', 'a', 'i', 'o', 'angry', 'sad'];
    const mouth: SowStudioLayer = {
      id: 'mouth',
      blob: mouthSet.frames.closed,
      x: mouthSet.x,
      y: mouthSet.y,
      w: mouthSet.w,
      h: mouthSet.h,
      group: 'head',
      role: 'mouth',
      visible: true,
      frames: mouthStates.map((st) => (st === 'closed' ? 'textures/mouth.png' : `textures/mouth_${st}.png`)),
      visemes: [...mouthStates],
      blend: 'normal',
      opacity: 1,
      depth: 0,
      weight: 1,
      mask: '',
      maskInvert: false,
    };
    layers.push(mouth);
    for (const st of mouthStates) {
      if (st === 'closed') continue;
      layers.push({
        ...mouth,
        id: `mouth_${st}`,
        blob: mouthSet.frames[st],
        visible: false,
      });
    }
  }

  project.layers = layers;
  project.expressions = CANONICAL_EMOTIONS.map((emotion) => ({
    id: emotion,
    file: expressionFileFromParams(resolveSowEmotion(emotion, 0.85).params || {}),
  }));
  for (const motion of presetMotions()) {
    project.motions.push({ id: motion.name, file: motion });
  }
  return { project, layer, bitmap, analysis };
}
