import type { SowAnchors } from './types';

export function sstep(e0: number, e1: number, x: number): number {
  if (Math.abs(e1 - e0) < 1e-6) return x >= e1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function gaussian2D(x: number, y: number, cx: number, cy: number, rx: number, ry: number, angle = 0): number {
  let dx = x - cx;
  let dy = y - cy;
  if (Math.abs(angle) > 1e-4) {
    const c = Math.cos(-angle);
    const s = Math.sin(-angle);
    const u = dx * c - dy * s;
    const v = dx * s + dy * c;
    dx = u;
    dy = v;
  }
  const nx = dx / Math.max(1, rx);
  const ny = dy / Math.max(1, ry);
  const d2 = nx * nx + ny * ny;
  if (d2 > 9) return 0;
  return Math.exp(-0.5 * d2);
}

export interface VertexBaseWeights {
  browL: number;
  browR: number;
  browLCx: number;
  browRCx: number;
  jaw: number;
  breath: number;
  shoulder: number;
  hairFalloff: number;
  headSplit?: number;
}

export interface RigGeometry {
  canvasW: number;
  canvasH: number;
  anchors: SowAnchors;
  eyeLCx: number;
  eyeLCy: number;
  eyeLRx: number;
  eyeLRy: number;
  eyeRCx: number;
  eyeRCy: number;
  eyeRRx: number;
  eyeRRy: number;
  eyeTopY: number;
  mouthCx: number;
  mouthCy: number;
  mouthRx: number;
  mouthRy: number;
  mouthBotY: number;
  mouthAngle: number;
  mouthInnerRx: number;
  mouthInnerRy: number;
  noseCx: number;
  noseCy: number;
  noseRx: number;
  noseRy: number;
  browLCx: number;
  browLCy: number;
  browRCx: number;
  browRCy: number;
  browRx: number;
  browRy: number;
  pupilLCx: number;
  pupilLCy: number;
  pupilRCx: number;
  pupilRCy: number;
}

export function deriveRigGeometry(canvasW: number, canvasH: number, anchors: SowAnchors): RigGeometry {
  const eL = anchors.eyes[0];
  const eR = anchors.eyes[1];
  
  
  
  const fitEye = (box: [number, number, number, number], opening?: Array<[number, number]> | null) => {
    let x0 = box[0];
    let y0 = box[1];
    let x1 = box[2];
    let y1 = box[3];
    if (opening && opening.length >= 3) {
      const xs = opening.map((p) => p[0]);
      const ys = opening.map((p) => p[1]);
      x0 = Math.min(...xs);
      y0 = Math.min(...ys);
      x1 = Math.max(...xs);
      y1 = Math.max(...ys);
    }
    return {
      cx: (x0 + x1) / 2,
      cy: (y0 + y1) / 2,
      rx: Math.max(8, (x1 - x0) * 0.62),
      ry: Math.max(6, (y1 - y0) * 0.72),
      topY: y0,
      botY: y1,
    };
  };
  const fitL = fitEye(eL, anchors.eyeContours?.[0]?.opening);
  const fitR = fitEye(eR, anchors.eyeContours?.[1]?.opening);
  const eyeLCx = fitL.cx;
  const eyeLCy = fitL.cy;
  const eyeLRx = fitL.rx;
  const eyeLRy = fitL.ry;
  const eyeRCx = fitR.cx;
  const eyeRCy = fitR.cy;
  const eyeRRx = fitR.rx;
  const eyeRRy = fitR.ry;

  const eyeTopY = Math.min(fitL.topY, fitR.topY);
  const eyeBotY = Math.max(fitL.botY, fitR.botY);
  const chinY = anchors.jaw.chin;
  const span = Math.max(16, chinY - eyeBotY);

  
  
  let mouthCx: number;
  let mouthCy: number;
  let mouthRx: number;
  let mouthRy: number;
  if (anchors.mouthCenter && Number.isFinite(anchors.mouthCenter[0]) && Number.isFinite(anchors.mouthCenter[1])) {
    mouthCx = anchors.mouthCenter[0];
    mouthCy = anchors.mouthCenter[1];
    const line = anchors.mouthLine;
    const boxRx = anchors.mouth && anchors.mouth[2] > anchors.mouth[0] ? (anchors.mouth[2] - anchors.mouth[0]) / 2 : 0;
    const boxRy = anchors.mouth && anchors.mouth[3] > anchors.mouth[1] ? (anchors.mouth[3] - anchors.mouth[1]) / 2 : 0;
    mouthRx = Math.max(6, boxRx, line && line.halfLen > 0 ? line.halfLen : 0);
    mouthRy = Math.max(5, boxRy);
  } else if (anchors.mouthLine && Number.isFinite(anchors.mouthLine.cx) && Number.isFinite(anchors.mouthLine.cy)) {
    mouthCx = anchors.mouthLine.cx;
    mouthCy = anchors.mouthLine.cy;
    const boxRx = anchors.mouth && anchors.mouth[2] > anchors.mouth[0] ? (anchors.mouth[2] - anchors.mouth[0]) / 2 : 0;
    const boxRy = anchors.mouth && anchors.mouth[3] > anchors.mouth[1] ? (anchors.mouth[3] - anchors.mouth[1]) / 2 : 0;
    mouthRx = Math.max(6, boxRx, anchors.mouthLine.halfLen > 0 ? anchors.mouthLine.halfLen : 0);
    mouthRy = Math.max(5, boxRy);
  } else if (anchors.mouth && anchors.mouth[2] > anchors.mouth[0] && anchors.mouth[3] > anchors.mouth[1]) {
    const line = anchors.mouthLine;
    mouthCx = line && Number.isFinite(line.cx) ? line.cx : (anchors.mouth[0] + anchors.mouth[2]) / 2;
    mouthCy = line && Number.isFinite(line.cy) ? line.cy : (anchors.mouth[1] + anchors.mouth[3]) / 2;
    mouthRx = Math.max(6, (anchors.mouth[2] - anchors.mouth[0]) / 2, line && line.halfLen > 0 ? line.halfLen : 0);
    mouthRy = Math.max(5, (anchors.mouth[3] - anchors.mouth[1]) / 2);
  } else {
    const faceW = Math.max(32, anchors.face[2] - anchors.face[0]);
    mouthCx = (eyeLCx + eyeRCx) / 2;
    mouthCy = eyeBotY + span * 0.44;
    mouthRx = Math.max(12, faceW * 0.17);
    mouthRy = Math.max(8, span * 0.16);
  }
  const mouthBotY = mouthCy + mouthRy * 0.65;
  
  const mouthAngle = anchors.mouthLine && anchors.mouthLine.halfLen > 0 ? anchors.mouthLine.angle : 0;
  const mouthInnerRx = Math.max(8, mouthRx * 1.1);
  const mouthInnerRy = Math.max(6, mouthRy * 1.1);

  const noseCx = mouthCx;
  const noseCy = eyeBotY + span * 0.16;
  const noseFaceW = Math.max(32, anchors.face[2] - anchors.face[0]);
  const noseRx = Math.max(8, noseFaceW * 0.1);
  const noseRy = Math.max(8, span * 0.15);

  const eyeH = Math.max(8, (eL[3] - eL[1] + (eR[3] - eR[1])) / 2);
  const bb = anchors.brows;
  const validBrow = (b: unknown): b is [number, number, number, number] =>
    Array.isArray(b) &&
    b.length === 4 &&
    (b as number[]).every((v) => typeof v === 'number' && Number.isFinite(v)) &&
    (b as number[])[2] > (b as number[])[0] &&
    (b as number[])[3] > (b as number[])[1];
  const polyBox = (poly: unknown): [number, number, number, number] | null => {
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
  };
  const browBoxL = polyBox(anchors.browPolys?.[0]) ?? (bb && validBrow(bb[0]) ? bb[0] : null);
  const browBoxR = polyBox(anchors.browPolys?.[1]) ?? (bb && validBrow(bb[1]) ? bb[1] : null);
  const browLCx = browBoxL ? (browBoxL[0] + browBoxL[2]) / 2 : eyeLCx;
  const browRCx = browBoxR ? (browBoxR[0] + browBoxR[2]) / 2 : eyeRCx;
  const browLCy = browBoxL ? (browBoxL[1] + browBoxL[3]) / 2 : eL[1] - eyeH * 0.65;
  const browRCy = browBoxR ? (browBoxR[1] + browBoxR[3]) / 2 : eR[1] - eyeH * 0.65;
  const browRx = browBoxL && browBoxR
    ? Math.max(10, ((browBoxL[2] - browBoxL[0] + (browBoxR[2] - browBoxR[0])) / 2) * 0.5)
    : Math.max(10, (eyeLRx + eyeRRx) * 0.62);
  const browRy = browBoxL && browBoxR
    ? Math.max(6, ((browBoxL[3] - browBoxL[1] + (browBoxR[3] - browBoxR[1])) / 2) * 0.5)
    : Math.max(6, eyeH * 0.55);

  const validPupil = (p: unknown): p is [number, number] =>
    Array.isArray(p) &&
    p.length === 2 &&
    (p as number[]).every((v) => typeof v === 'number' && Number.isFinite(v));
  const pp = anchors.pupils;
  const pupilLCx = pp && validPupil(pp[0]) ? pp[0][0] : eyeLCx;
  const pupilLCy = pp && validPupil(pp[0]) ? pp[0][1] : eyeLCy;
  const pupilRCx = pp && validPupil(pp[1]) ? pp[1][0] : eyeRCx;
  const pupilRCy = pp && validPupil(pp[1]) ? pp[1][1] : eyeRCy;

  return {
    canvasW,
    canvasH,
    anchors,
    eyeLCx,
    eyeLCy,
    eyeLRx,
    eyeLRy,
    eyeRCx,
    eyeRCy,
    eyeRRx,
    eyeRRy,
    eyeTopY,
    mouthCx,
    mouthCy,
    mouthRx,
    mouthRy,
    mouthBotY,
    mouthAngle,
    mouthInnerRx,
    mouthInnerRy,
    noseCx,
    noseCy,
    noseRx,
    noseRy,
    browLCx,
    browLCy,
    browRCx,
    browRCy,
    browRx,
    browRy,
    pupilLCx,
    pupilLCy,
    pupilRCx,
    pupilRCy,
  };
}

export function shouldLockFaceToHead(
  layers: Array<{ group?: string; id?: string }>,
  portrait: boolean,
): boolean {
  if (!portrait) return false;
  return !layers.some((l) => {
    const g = String(l.group || '');
    if (g === 'hair_back' || g === 'hair_side' || g === 'hair_front') return true;
    return /hair|bang/i.test(String(l.id || ''));
  });
}









export function computeVertexBaseWeights(x: number, y: number, g: RigGeometry): VertexBaseWeights {
  const { anchors } = g;
  const head = anchors.head;

  const browCutL = 1 - sstep(anchors.eyes[0][1] - Math.max(14, g.browRy * 1.2), anchors.eyes[0][1] - 2, y);
  const browCutR = 1 - sstep(anchors.eyes[1][1] - Math.max(14, g.browRy * 1.2), anchors.eyes[1][1] - 2, y);
  const browTopCutL = sstep(g.browLCy - Math.max(14, g.browRy * 1.05), g.browLCy - Math.max(4, g.browRy * 0.25), y);
  const browTopCutR = sstep(g.browRCy - Math.max(14, g.browRy * 1.05), g.browRCy - Math.max(4, g.browRy * 0.25), y);
  const browL = gaussian2D(x, y, g.browLCx, g.browLCy, g.browRx, g.browRy) * browCutL * browTopCutL;
  const browR = gaussian2D(x, y, g.browRCx, g.browRCy, g.browRx, g.browRy) * browCutR * browTopCutR;

  
  
  const jawCut = sstep(g.mouthBotY, g.mouthBotY + Math.max(10, (anchors.jaw.chin - g.mouthBotY) * 0.55), y) * (1 - sstep(anchors.jaw.chin, anchors.neck_y + 18, y));
  const jaw = gaussian2D(x, y, g.mouthCx, anchors.jaw.chin, Math.max(14, (anchors.face[2] - anchors.face[0]) * 0.32), Math.max(10, anchors.jaw.chin - g.mouthCy), head.angle || 0) * jawCut;

  
  const bottomPin = 1 - sstep(g.canvasH * 0.86, g.canvasH * 0.99, y);
  const chest = anchors.chest;
  const breath = gaussian2D(x, y, chest.cx, chest.cy, chest.rx * 1.4, chest.ry * 1.35, chest.angle || 0) * bottomPin;
  const shoulder = sstep(anchors.neck_y - 10, chest.cy, y) * (1 - sstep(chest.cy + chest.ry * 1.4, g.canvasH * 0.96, y)) * bottomPin;

  
  const faceExclude = 1 - gaussian2D(x, y, head.cx, head.cy + head.ry * 0.1, head.rx * 0.72, head.ry * 0.78, head.angle || 0);
  const belowCrown = sstep(head.cy - head.ry * 0.2, head.cy + head.ry * 1.8, y);
  const hairFalloff = Math.max(0, Math.min(1, faceExclude * belowCrown * (1 - sstep(g.canvasH * 0.85, g.canvasH, y))));

  const neckY = anchors.neck_y;
  const neckBand = Math.max(12, Math.min(head.ry * 0.44, Math.max(head.ry * 0.27, (neckY - anchors.jaw.chin) * 1.15)));
  const headSplit = 1 - sstep(neckY - neckBand * 0.7, neckY + neckBand * 1.15, y);

  return {
    browL,
    browR,
    browLCx: g.browLCx,
    browRCx: g.browRCx,
    jaw,
    breath,
    shoulder,
    hairFalloff,
    headSplit,
  };
}

export interface Head25DParams {
  headCx: number;
  headCy: number;
  headRx: number;
  headRy: number;
  headPivotY: number;
  headAngle: number;
  yawN: number;
  pitchN: number;
  rollRad: number;
  planeMode: 'dome' | 'feature' | 'front' | 'side' | 'back';
  parallaxMul?: number;
  headWeight: number;
}

export function deformHead25D(x: number, y: number, p: Head25DParams): [number, number] {
  const w = Math.max(0, Math.min(1, p.headWeight));
  if (w <= 0.001) return [x, y];

  const rx = Math.max(20, p.headRx);
  const ry = Math.max(20, p.headRy);
  const ha = p.headAngle || 0;
  const cosH = Math.abs(ha) > 1e-4 ? Math.cos(-ha) : 1;
  const sinH = Math.abs(ha) > 1e-4 ? Math.sin(-ha) : 0;

  const dx0 = x - p.headCx;
  const dy0 = y - p.headCy;
  const lx = dx0 * cosH - dy0 * sinH;
  const ly = dx0 * sinH + dy0 * cosH;
  const nx = Math.max(-1.6, Math.min(1.6, lx / rx));
  const ny = Math.max(-1.6, Math.min(1.6, ly / ry));
  const r2 = nx * nx + ny * ny;
  const dome = Math.exp(-0.62 * Math.min(2.6, r2));

  const pm = p.parallaxMul ?? 1;
  let plane = 1.0;
  if (p.planeMode === 'dome') {
    plane = 0.25 + 0.9 * dome;
  } else if (p.planeMode === 'feature') {
    plane = 0.32 + 0.90 * dome;
  } else if (p.planeMode === 'front') {
    plane = 1.24;
  } else if (p.planeMode === 'side') {
    plane = 0.45 + 0.35 * dome;
  } else if (p.planeMode === 'back') {
    plane = -0.42;
  }
  plane *= pm;

  const yaw = p.yawN;
  const pitch = p.pitchN;
  const foreshorten = 1 - Math.abs(yaw) * 0.075 - yaw * Math.max(-1, Math.min(1, nx)) * 0.095;
  const pitchForeshorten = 1 - Math.abs(pitch) * 0.045 + pitch * Math.max(-1, Math.min(1, ny)) * 0.04;

  let wx = lx * foreshorten + yaw * rx * 0.22 * plane;
  let wy = ly * pitchForeshorten - pitch * ry * 0.14 * plane;
  wy *= 1 - yaw * Math.max(-1, Math.min(1, nx)) * 0.032;

  const cosB = Math.abs(ha) > 1e-4 ? Math.cos(ha) : 1;
  const sinB = Math.abs(ha) > 1e-4 ? Math.sin(ha) : 0;
  let tx = p.headCx + wx * cosB - wy * sinB;
  let ty = p.headCy + wx * sinB + wy * cosB;

  if (Math.abs(p.rollRad) > 1e-5) {
    const cr = Math.cos(p.rollRad);
    const sr = Math.sin(p.rollRad);
    const rdx = tx - p.headCx;
    const rdy = ty - p.headPivotY;
    tx = p.headCx + rdx * cr - rdy * sr;
    ty = p.headPivotY + rdx * sr + rdy * cr;
  }

  return [x + (tx - x) * w, y + (ty - y) * w];
}

export interface DeformFrameState {
  bodyX: number; 
  bodyY: number; 
  bodyZRad: number; 
  breath: number; 
  browLY: number; 
  browRY: number; 
  browLAngle: number; 
  browRAngle: number; 
  browLForm?: number;
  browRForm?: number;
  mouthOpen: number; 
  hairSwayX: number; 
  sizeRef: number; 
  chestCx: number;
  chestCy: number;
  headAngle?: number;
  chestAngle?: number;
  includeBrowJaw?: boolean;
  includeBrow?: boolean;
  includeJaw?: boolean;
}




export function deformBasePoint(
  bx: number,
  by: number,
  w: VertexBaseWeights,
  s: DeformFrameState,
): [number, number] {
  const k = s.sizeRef;
  let x = bx;
  let y = by;
  const ang = s.headAngle || 0;

  if (s.includeBrowJaw !== false && s.includeBrow !== false) {
    const cHead = Math.abs(ang) > 1e-4 ? Math.cos(ang) : 1;
    const sHead = Math.abs(ang) > 1e-4 ? Math.sin(ang) : 0;
    if (w.browL > 0.001) {
      const dby = -s.browLY * 5.5 * k * w.browL;
      const rotL = s.browLAngle * 0.10 * w.browL;
      const dbx = (bx - w.browLCx) * (Math.sin(rotL) + (s.browLForm ?? 0) * 0.08);
      if (Math.abs(ang) > 1e-4) {
        x += dbx * cHead - dby * sHead;
        y += dbx * sHead + dby * cHead;
      } else {
        x += dbx;
        y += dby;
      }
    }
    if (w.browR > 0.001) {
      const dby = -s.browRY * 5.5 * k * w.browR;
      const rotR = s.browRAngle * 0.10 * w.browR;
      const dbx = (bx - w.browRCx) * (Math.sin(rotR) + (s.browRForm ?? 0) * 0.08);
      if (Math.abs(ang) > 1e-4) {
        x += dbx * cHead - dby * sHead;
        y += dbx * sHead + dby * cHead;
      } else {
        x += dbx;
        y += dby;
      }
    }
    if (s.includeJaw !== false && w.jaw > 0.001 && s.mouthOpen > 0.01) {
      const opening = Math.max(0, Math.min(1, s.mouthOpen));
      const djy = opening * (2.35 + opening * 0.85) * k * w.jaw;
      if (Math.abs(ang) > 1e-4) {
        x += -djy * sHead;
        y += djy * cHead;
      } else {
        y += djy;
      }
    }
  }

  if (w.hairFalloff > 0.001 && Math.abs(s.hairSwayX) > 1e-4) {
    x += s.hairSwayX * w.hairFalloff;
  }

  
  if (w.breath > 0.001 || w.shoulder > 0.001) {
    const dby = -s.breath * (3.8 * w.breath + 2.8 * w.shoulder) * k;
    const dbx = (bx - s.chestCx) * (0.01 * s.breath * w.breath);
    const cAng = s.chestAngle || 0;
    if (Math.abs(cAng) > 1e-4) {
      const cc = Math.cos(cAng);
      const sc = Math.sin(cAng);
      x += dbx * cc - dby * sc;
      y += dbx * sc + dby * cc;
    } else {
      x += dbx;
      y += dby;
    }
  }
  if (w.shoulder > 0.001) {
    x += s.bodyX * 6 * k * w.shoulder;
    y += s.bodyY * 3.5 * k * w.shoulder;
    const bRoll = s.bodyZRad * w.shoulder;
    if (Math.abs(bRoll) > 1e-5) {
      const cb = Math.cos(bRoll);
      const sb = Math.sin(bRoll);
      const dx = x - s.chestCx;
      const dy = y - s.chestCy;
      x = s.chestCx + dx * cb - dy * sb;
      y = s.chestCy + dx * sb + dy * cb;
    }
  }

  return [x, y];
}







export function mouthInnerWeight(x: number, y: number, cx: number, cy: number, rx: number, ry: number, angleRad = 0): number {
  const c = Math.cos(-angleRad);
  const s = Math.sin(-angleRad);
  const dx = x - cx;
  const dy = y - cy;
  const u = (dx * c - dy * s) / Math.max(1, rx);
  const v = (dx * s + dy * c) / Math.max(1, ry);
  return 1 - sstep(0.55, 0.95, Math.hypot(u, v));
}
