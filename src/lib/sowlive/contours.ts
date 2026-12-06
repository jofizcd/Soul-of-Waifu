import type { SowAnchors, SowEyeContour, SowMouthLine } from './types';

export type Pt = [number, number];

export function polyBounds(poly: Array<Pt>): { x: number; y: number; w: number; h: number } {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(1, Math.max(...xs) - x), h: Math.max(1, Math.max(...ys) - y) };
}

function centroid(poly: Array<Pt>): Pt {
  let sx = 0;
  let sy = 0;
  for (const [x, y] of poly) {
    sx += x;
    sy += y;
  }
  return [sx / Math.max(1, poly.length), sy / Math.max(1, poly.length)];
}






export function expandPoly(poly: Array<Pt>, pad: number): Array<Pt> {
  if (poly.length === 0) return [];
  const [cx, cy] = centroid(poly);
  return poly.map(([x, y]) => {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy) || 1;
    return [x + (dx / d) * pad, y + (dy / d) * pad] as Pt;
  });
}


export function almondOpening(x0: number, y0: number, x1: number, y1: number, segments = 18): Array<Pt> {
  const out: Array<Pt> = [];
  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    const x = x0 + (x1 - x0) * t;
    const top = y0 + (y1 - y0) * 0.5 - Math.sin(Math.PI * t) * ((y1 - y0) * 0.32);
    out.push([x, top]);
  }
  for (let i = segments - 1; i >= 0; i--) {
    const t = i / segments;
    const x = x0 + (x1 - x0) * t;
    const bot = y0 + (y1 - y0) * 0.5 + Math.sin(Math.PI * t) * ((y1 - y0) * 0.42);
    out.push([x, bot]);
  }
  return out;
}


export function roundedRectPoly(x0: number, y0: number, x1: number, y1: number, r: number, cornerSegs = 4): Array<Pt> {
  const rr = Math.max(1, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const corners: Array<[Pt, number]> = [
    [[x1 - rr, y0 + rr], 270],
    [[x1 - rr, y1 - rr], 0],
    [[x0 + rr, y1 - rr], 90],
    [[x0 + rr, y0 + rr], 180],
  ];
  const out: Array<Pt> = [];
  for (const [[cx, cy], start] of corners) {
    for (let i = 0; i <= cornerSegs; i++) {
      const a = ((start + (i / cornerSegs) * 90) * Math.PI) / 180;
      out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
  }
  return out;
}

export function clampBox(x: number, y: number, w: number, h: number, cw: number, ch: number): [number, number, number, number] {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(cw, Math.ceil(x + w));
  const y1 = Math.min(ch, Math.ceil(y + h));
  return [x0, y0, Math.max(16, x1 - x0), Math.max(16, y1 - y0)];
}


export function eyeRoiPadding(poly: Array<Pt>): number {
  const b = polyBounds(poly);
  return Math.max(7, Math.min(11, Math.min(b.w, b.h) * 0.2));
}

export function eyeContoursFromBox(box: [number, number, number, number]): SowEyeContour {
  const [x0, y0, x1, y1] = box;
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const opening = almondOpening(x0 + w * 0.12, y0 + h * 0.22, x0 + w * 0.88, y0 + h * 0.78);
  const roi = expandPoly(opening, eyeRoiPadding(opening));
  return { opening, roi };
}






export function fitMouthLine(outer: Array<Pt>): SowMouthLine {
  if (outer.length < 2) return { cx: 0, cy: 0, angle: 0, halfLen: 8, bow: 0 };
  let best: [Pt, Pt] = [outer[0], outer[1]];
  let bestD = -1;
  for (let i = 0; i < outer.length; i++) {
    for (let j = i + 1; j < outer.length; j++) {
      const d = Math.hypot(outer[j][0] - outer[i][0], outer[j][1] - outer[i][1]);
      if (d > bestD) {
        bestD = d;
        best = outer[i][0] <= outer[j][0] ? [outer[i], outer[j]] : [outer[j], outer[i]];
      }
    }
  }
  const [[lx, ly], [rx, ry]] = best;
  const cx = (lx + rx) / 2;
  const cy = (ly + ry) / 2;
  const angle = Math.atan2(ry - ly, rx - lx);
  const halfLen = Math.max(4, bestD / 2);
  
  const [qx, qy] = centroid(outer);
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const bow = (qx - cx) * nx + (qy - cy) * ny;
  return { cx, cy, angle, halfLen, bow };
}

export function mouthLineFromBox(box: [number, number, number, number]): SowMouthLine {
  const [x0, y0, x1, y1] = box;
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  return { cx: x0 + w / 2, cy: y0 + h / 2, angle: 0, halfLen: Math.max(4, w * 0.36), bow: 0 };
}







export function mouthAreaPoly(line: SowMouthLine, ry: number, pad = 12, wScale = 1, hScale = 1): Array<Pt> {
  const rx = Math.max(4, (line.halfLen + pad) * wScale);
  const rry = Math.max(6, (ry + pad * 0.8) * hScale);
  const rr = Math.min(rx, rry) * 0.45;
  const local = roundedRectPoly(-rx, -rry, rx, rry, rr, 3);
  const c = Math.cos(line.angle);
  const s = Math.sin(line.angle);
  return local.map(([x, y]) => [line.cx + x * c - y * s, line.cy + x * s + y * c] as Pt);
}


export function polyRoiRect(poly: Array<Pt>, pad: number, cw: number, ch: number): [number, number, number, number] {
  const b = polyBounds(poly);
  return clampBox(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2, cw, ch);
}


export function whToCorners(b: [number, number, number, number]): [number, number, number, number] {
  return [b[0], b[1], b[0] + b[2], b[1] + b[3]];
}


export function clampMouthCut(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 1;
  return Math.min(2, Math.max(0.6, n));
}

export function shiftPoly(poly: Array<Pt>, dx: number, dy: number): Array<Pt> {
  return poly.map(([x, y]) => [x + dx, y + dy] as Pt);
}

export function ensureEyeContours(anchors: SowAnchors): boolean {
  const mk = (box: [number, number, number, number]): SowEyeContour => eyeContoursFromBox(box);
  if (!anchors.eyeContours) {
    anchors.eyeContours = [mk(anchors.eyes[0]), mk(anchors.eyes[1])];
    return true;
  }
  let changed = false;
  const c0 = anchors.eyeContours[0];
  if (!c0 || !Array.isArray(c0.opening) || c0.opening.length < 3) {
    anchors.eyeContours[0] = mk(anchors.eyes[0]);
    changed = true;
  }
  const c1 = anchors.eyeContours[1];
  if (!c1 || !Array.isArray(c1.opening) || c1.opening.length < 3) {
    anchors.eyeContours[1] = mk(anchors.eyes[1]);
    changed = true;
  }
  return changed;
}

export function contourIsSane(c: SowEyeContour | undefined, minW: number, minH: number): boolean {
  if (!c || c.opening.length < 3 || c.roi.length < 3) return false;
  const b = polyBounds(c.opening);
  return b.w >= minW && b.h >= minH;
}







export function sanitizeRigContours(anchors: SowAnchors): boolean {
  let fixed = false;
  for (const idx of [0, 1] as const) {
    const e = anchors.eyes[idx];
    const contour = anchors.eyeContours?.[idx];
    if (contour && contour.opening && contour.opening.length >= 3) {
      const b = polyBounds(contour.opening);
      if (b.w < 2 || b.h < 2) {
        if (!anchors.eyeContours) {
          anchors.eyeContours = [eyeContoursFromBox(anchors.eyes[0]), eyeContoursFromBox(anchors.eyes[1])];
        } else {
          anchors.eyeContours[idx] = eyeContoursFromBox(e);
        }
        fixed = true;
      } else {
        if (!contour.roi || contour.roi.length < 3) {
          contour.roi = expandPoly(contour.opening, 14);
          fixed = true;
        }
        const curE = anchors.eyes[idx];
        if (
          !curE ||
          Math.abs(curE[0] - b.x) > 0.5 ||
          Math.abs(curE[1] - b.y) > 0.5 ||
          Math.abs(curE[2] - (b.x + b.w)) > 0.5 ||
          Math.abs(curE[3] - (b.y + b.h)) > 0.5
        ) {
          anchors.eyes[idx] = [b.x, b.y, b.x + b.w, b.y + b.h];
          fixed = true;
        }
      }
    } else {
      if (!anchors.eyeContours) {
        anchors.eyeContours = [eyeContoursFromBox(anchors.eyes[0]), eyeContoursFromBox(anchors.eyes[1])];
      } else {
        anchors.eyeContours[idx] = eyeContoursFromBox(e);
      }
      fixed = true;
    }
  }
  const mb = anchors.mouth;
  const line = anchors.mouthLine;
  const maxHalf = mb && mb[2] > mb[0] ? (mb[2] - mb[0]) / 2 + 8 : 1e9;
  if (!line || !(line.halfLen >= 3) || line.halfLen > maxHalf) {
    if (mb && mb[2] > mb[0] && mb[3] > mb[1]) {
      anchors.mouthLine = mouthLineFromBox(mb);
      if (anchors.mouthCenter) {
        anchors.mouthCenter[0] = anchors.mouthLine.cx;
        anchors.mouthCenter[1] = anchors.mouthLine.cy;
      }
      fixed = true;
    }
  }
  return fixed;
}

export function ensureMouthLine(anchors: SowAnchors): boolean {
  if (anchors.mouthLine && anchors.mouthLine.halfLen > 0) return false;
  if (anchors.mouth && anchors.mouth[2] > anchors.mouth[0] && anchors.mouth[3] > anchors.mouth[1]) {
    anchors.mouthLine = mouthLineFromBox(anchors.mouth);
  } else {
    const eL = anchors.eyes[0];
    const eR = anchors.eyes[1];
    const cx = ((eL[0] + eL[2]) / 2 + ((eR[0] + eR[2]) / 2)) / 2;
    const cy = Math.max(eL[3], eR[3]) + Math.max(16, anchors.jaw.chin - Math.max(eL[3], eR[3])) * 0.44;
    anchors.mouthLine = { cx, cy, angle: 0, halfLen: 14, bow: 0 };
  }
  return true;
}

export function rotatePoints(pts: Array<Pt>, cx: number, cy: number, delta: number): Array<Pt> {
  const cosD = Math.cos(delta);
  const sinD = Math.sin(delta);
  return pts.map(([px, py]) => {
    const dx = px - cx;
    const dy = py - cy;
    return [cx + dx * cosD - dy * sinD, cy + dx * sinD + dy * cosD] as Pt;
  });
}

export function computeBezierTangents(pts: Array<Pt>, closed = true, tension = 0.28): Array<{ p: Pt; cp1: Pt; cp2: Pt }> {
  const n = pts.length;
  if (n < 2) return pts.map((p) => ({ p, cp1: p, cp2: p }));
  const out: Array<{ p: Pt; cp1: Pt; cp2: Pt }> = [];
  for (let i = 0; i < n; i++) {
    const curr = pts[i];
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    
    const cp1: Pt = [curr[0] - dx * tension, curr[1] - dy * tension];
    const cp2: Pt = [curr[0] + dx * tension, curr[1] + dy * tension];
    out.push({ p: curr, cp1, cp2 });
  }
  return out;
}

export function sampleBezierCurve(pts: Array<Pt>, closed = true, samplesPerSeg = 8, tension = 0.28): Array<Pt> {
  const n = pts.length;
  if (n < 3) return pts;
  const tangents = computeBezierTangents(pts, closed, tension);
  const sampled: Array<Pt> = [];
  
  const count = closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    const iNext = (i + 1) % n;
    const p0 = tangents[i].p;
    const p1 = tangents[i].cp2;
    const p2 = tangents[iNext].cp1;
    const p3 = tangents[iNext].p;
    
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg;
      const it = 1 - t;
      const b0 = it * it * it;
      const b1 = 3 * it * it * t;
      const b2 = 3 * it * t * t;
      const b3 = t * t * t;
      sampled.push([
        b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
        b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1],
      ]);
    }
  }
  return sampled;
}
