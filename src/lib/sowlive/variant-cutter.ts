import { decodeImage } from './image';
import type { PortraitAnalysis } from './autorig';
import type { SowEyeStateId, SowMouthStateId } from './sprites';
import { clampMouthCut, mouthAreaPoly, polyRoiRect } from './contours';

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png');
  });
}

function isLikelySkin(r: number, g: number, b: number, a: number): boolean {
  if (a < 180) return false;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (max < 85 || lum < 92) return false;
  if (b > r + 10 || g > r + 12) return false;
  return r >= g - 12 && r >= b - 10 && g >= b - 16 && max - min < 125;
}

function pointInPoly(px: number, py: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-6) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function distanceToPoly(px: number, py: number, poly: Array<[number, number]>): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j];
    const [bx, by] = poly[i];
    const vx = bx - ax;
    const vy = by - ay;
    const wx = px - ax;
    const wy = py - ay;
    const len2 = vx * vx + vy * vy;
    const t = len2 > 1e-6 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / len2)) : 0;
    const dx = px - (ax + vx * t);
    const dy = py - (ay + vy * t);
    const d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

export function buildPolygonGradientMask(
  w: number,
  h: number,
  inner: Array<[number, number]>,
  outer: Array<[number, number]>,
): HTMLCanvasElement | null {
  if (w < 2 || h < 2 || inner.length < 3 || outer.length < 3) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let alpha = 0;
      if (pointInPoly(x, y, inner)) {
        alpha = 1;
      } else if (pointInPoly(x, y, outer)) {
        const di = distanceToPoly(x, y, inner);
        const dout = distanceToPoly(x, y, outer);
        const t = dout / Math.max(0.001, di + dout);
        alpha = t * t * (3 - 2 * t);
      }
      const i = (y * w + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function fillSkinPatch(
  targetCtx: CanvasRenderingContext2D,
  bmp: ImageBitmap,
  poly: Array<[number, number]>,
  featherPx = 2.5,
  knownSkin?: [number, number, number],
  corePoly?: Array<[number, number]>,
): [number, number, number] {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const pad = Math.max(4, Math.min(12, Math.round(Math.max(maxX - minX, maxY - minY) * 0.2)));
  const x0 = Math.max(0, Math.floor(minX - pad));
  const y0 = Math.max(0, Math.floor(minY - pad));
  const x1 = Math.min(bmp.width, Math.ceil(maxX + pad));
  const y1 = Math.min(bmp.height, Math.ceil(maxY + pad));
  const w = Math.max(4, x1 - x0);
  const h = Math.max(4, y1 - y0);

  const fallbackSkin: [number, number, number] = [242, 206, 188];
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!sctx) return fallbackSkin;
  sctx.drawImage(bmp, x0, y0, w, h, 0, 0, w, h);

  
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!mctx) return fallbackSkin;
  mctx.fillStyle = '#fff';
  mctx.beginPath();
  poly.forEach(([px, py], i) => {
    if (i === 0) mctx.moveTo(px - x0, py - y0);
    else mctx.lineTo(px - x0, py - y0);
  });
  mctx.closePath();
  mctx.fill();

  let imgData: ImageData;
  let maskData: Uint8ClampedArray;
  try {
    imgData = sctx.getImageData(0, 0, w, h);
    maskData = mctx.getImageData(0, 0, w, h).data;
  } catch {
    return fallbackSkin;
  }

  const data = imgData.data;
  const hole = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    hole[i] = maskData[i * 4 + 3] > 64 ? 1 : 0;
  }

  
  
  
  
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let countRing = 0;
  let allR = 0;
  let allG = 0;
  let allB = 0;
  let countAll = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (hole[idx]) continue;
      
      if (!hole[idx - 1] && !hole[idx + 1] && !hole[idx - w] && !hole[idx + w]) continue;
      const i4 = idx * 4;
      if (data[i4 + 3] < 200) continue;
      allR += data[i4];
      allG += data[i4 + 1];
      allB += data[i4 + 2];
      countAll++;
      if (!isLikelySkin(data[i4], data[i4 + 1], data[i4 + 2], data[i4 + 3])) continue;
      sumR += data[i4];
      sumG += data[i4 + 1];
      sumB += data[i4 + 2];
      countRing++;
    }
  }
  const meanSkin: [number, number, number] =
    countRing >= 4
      ? [Math.round(sumR / countRing), Math.round(sumG / countRing), Math.round(sumB / countRing)]
      : countAll >= 4
        ? [Math.round(allR / countAll), Math.round(allG / countAll), Math.round(allB / countAll)]
        : (knownSkin || fallbackSkin);

  const curR = new Float32Array(w * h);
  const curG = new Float32Array(w * h);
  const curB = new Float32Array(w * h);
  const isSkinBorder = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const i4 = i * 4;
    const isSkin = !hole[i] && isLikelySkin(data[i4], data[i4 + 1], data[i4 + 2], data[i4 + 3]);
    if (isSkin) {
      isSkinBorder[i] = 1;
      curR[i] = data[i4];
      curG[i] = data[i4 + 1];
      curB[i] = data[i4 + 2];
    } else {
      isSkinBorder[i] = 0;
      curR[i] = meanSkin[0];
      curG[i] = meanSkin[1];
      curB[i] = meanSkin[2];
    }
  }

  for (let iter = 0; iter < 120; iter++) {
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const idx = row + x;
        if (isSkinBorder[idx]) continue;
        curR[idx] = 0.25 * (curR[idx - 1] + curR[idx + 1] + curR[idx - w] + curR[idx + w]);
        curG[idx] = 0.25 * (curG[idx - 1] + curG[idx + 1] + curG[idx - w] + curG[idx + w]);
        curB[idx] = 0.25 * (curB[idx - 1] + curB[idx + 1] + curB[idx - w] + curB[idx + w]);
      }
    }
  }

  
  for (let i = 0; i < w * h; i++) {
    if (maskData[i * 4 + 3] > 8) {
      const i4 = i * 4;
      data[i4] = Math.max(0, Math.min(255, Math.round(curR[i])));
      data[i4 + 1] = Math.max(0, Math.min(255, Math.round(curG[i])));
      data[i4 + 2] = Math.max(0, Math.min(255, Math.round(curB[i])));
      data[i4 + 3] = 255;
    }
  }
  sctx.putImageData(imgData, 0, 0);

  
  if (corePoly && corePoly.length >= 3) {
    const localOuter = poly.map(([px, py]) => [px - x0, py - y0] as [number, number]);
    const localCore = corePoly.map(([px, py]) => [px - x0, py - y0] as [number, number]);
    const gradientMask = buildPolygonGradientMask(w, h, localCore, localOuter);
    if (gradientMask) {
      sctx.save();
      sctx.globalCompositeOperation = 'destination-in';
      sctx.drawImage(gradientMask, 0, 0);
      sctx.restore();
    }
  } else {
    const featherCanvas = document.createElement('canvas');
    featherCanvas.width = w;
    featherCanvas.height = h;
    const fctx = featherCanvas.getContext('2d');
    if (fctx) {
      fctx.filter = `blur(${featherPx}px)`;
      fctx.fillStyle = '#fff';
      fctx.beginPath();
      poly.forEach(([px, py], i) => {
        if (i === 0) fctx.moveTo(px - x0, py - y0);
        else fctx.lineTo(px - x0, py - y0);
      });
      fctx.closePath();
      fctx.fill();
      sctx.save();
      sctx.globalCompositeOperation = 'destination-in';
      sctx.drawImage(featherCanvas, 0, 0);
      sctx.restore();
    }
  }

  targetCtx.save();
  targetCtx.globalCompositeOperation = 'source-over';
  targetCtx.drawImage(srcCanvas, x0, y0);
  targetCtx.restore();

  return meanSkin;
}








export function applyDistanceFeatherMask(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  poly: Array<[number, number]>,
  featherPx = 3.5,
  basePatch: ImageData | null = null,
): void {
  const mask = document.createElement('canvas');
  mask.width = w;
  mask.height = h;
  const mctx = mask.getContext('2d', { willReadFrequently: true });
  if (!mctx) return;
  mctx.fillStyle = '#fff';
  mctx.beginPath();
  poly.forEach(([px, py], i) => (i === 0 ? mctx.moveTo(px, py) : mctx.lineTo(px, py)));
  mctx.closePath();
  mctx.fill();

  try {
    const mData = mctx.getImageData(0, 0, w, h).data;
    const dist = new Float32Array(w * h);
    const INF = 1e6;
    for (let i = 0; i < w * h; i++) {
      dist[i] = mData[i * 4 + 3] > 127 ? INF : 0;
    }
    
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        if (dist[i] === 0) continue;
        let d = dist[i];
        if (x > 0) d = Math.min(d, dist[i - 1] + 1);
        if (y > 0) d = Math.min(d, dist[i - w] + 1);
        if (x > 0 && y > 0) d = Math.min(d, dist[i - w - 1] + 1.414);
        if (x < w - 1 && y > 0) d = Math.min(d, dist[i - w + 1] + 1.414);
        dist[i] = d;
      }
    }
    for (let y = h - 1; y >= 0; y--) {
      const row = y * w;
      for (let x = w - 1; x >= 0; x--) {
        const i = row + x;
        if (dist[i] === 0) continue;
        let d = dist[i];
        if (x < w - 1) d = Math.min(d, dist[i + 1] + 1);
        if (y < h - 1) d = Math.min(d, dist[i + w] + 1);
        if (x < w - 1 && y < h - 1) d = Math.min(d, dist[i + w + 1] + 1.414);
        if (x > 0 && y < h - 1) d = Math.min(d, dist[i + w - 1] + 1.414);
        dist[i] = d;
      }
    }
    const img = ctx.getImageData(0, 0, w, h);
    const data = img.data;
    const invF = 1 / Math.max(1, featherPx);
    
    
    
    const base = basePatch && basePatch.width === w && basePatch.height === h
      ? basePatch.data
      : null;
    for (let i = 0; i < w * h; i++) {
      const t = Math.max(0, Math.min(1, dist[i] * invF));
      const smooth = t * t * (3 - 2 * t);
      const i4 = i * 4;
      if (base && smooth < 0.999) {
        data[i4] = Math.round(base[i4] + (data[i4] - base[i4]) * smooth);
        data[i4 + 1] = Math.round(base[i4 + 1] + (data[i4 + 1] - base[i4 + 1]) * smooth);
        data[i4 + 2] = Math.round(base[i4 + 2] + (data[i4 + 2] - base[i4 + 2]) * smooth);
      }
      data[i4 + 3] = Math.round(data[i4 + 3] * smooth);
    }
    ctx.putImageData(img, 0, 0);
  } catch {}
}





export function readBasePatch(bmp: ImageBitmap, x: number, y: number, w: number, h: number): ImageData | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, w);
    canvas.height = Math.max(1, h);
    const cctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!cctx) return null;
    cctx.drawImage(bmp, x, y, w, h, 0, 0, canvas.width, canvas.height);
    return cctx.getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    return null;
  }
}





export function deTintSpriteCanvas(
  spriteCtx: CanvasRenderingContext2D,
  baseBmp: ImageBitmap,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  try {
    const refCanvas = document.createElement('canvas');
    refCanvas.width = w;
    refCanvas.height = h;
    const rctx = refCanvas.getContext('2d', { willReadFrequently: true });
    if (!rctx) return;
    rctx.drawImage(baseBmp, x, y, w, h, 0, 0, w, h);
    const refData = rctx.getImageData(0, 0, w, h).data;
    const spImg = spriteCtx.getImageData(0, 0, w, h);
    const spData = spImg.data;

    let dr = 0;
    let dg = 0;
    let db = 0;
    let n = 0;
    const band = Math.max(3, Math.min(8, Math.floor(Math.min(w, h) * 0.15)));
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const edgeDist = Math.min(px, py, w - 1 - px, h - 1 - py);
        if (edgeDist > band) continue;
        const i = (py * w + px) * 4;
        if (spData[i + 3] < 180 || refData[i + 3] < 180) continue;
        dr += spData[i] - refData[i];
        dg += spData[i + 1] - refData[i + 1];
        db += spData[i + 2] - refData[i + 2];
        n++;
      }
    }
    if (n < 8) return;
    const shiftR = Math.max(-24, Math.min(24, Math.round(dr / n)));
    const shiftG = Math.max(-24, Math.min(24, Math.round(dg / n)));
    const shiftB = Math.max(-24, Math.min(24, Math.round(db / n)));
    if (Math.abs(shiftR) <= 1 && Math.abs(shiftG) <= 1 && Math.abs(shiftB) <= 1) return;

    for (let i = 0; i < w * h * 4; i += 4) {
      if (spData[i + 3] === 0) continue;
      spData[i] = Math.max(0, Math.min(255, spData[i] - shiftR));
      spData[i + 1] = Math.max(0, Math.min(255, spData[i + 1] - shiftG));
      spData[i + 2] = Math.max(0, Math.min(255, spData[i + 2] - shiftB));
    }
    spriteCtx.putImageData(spImg, 0, 0);
  } catch {}
}

export interface CutEyeSpriteResult {
  side: 'L' | 'R';
  state: SowEyeStateId;
  x: number;
  y: number;
  w: number;
  h: number;
  blob: Blob;
}

export interface CutMouthSpriteResult {
  state: SowMouthStateId;
  x: number;
  y: number;
  w: number;
  h: number;
  blob: Blob;
}

export function eyeRoiBox(
  analysis: PortraitAnalysis,
  side: 'L' | 'R',
  canvasW: number,
  canvasH: number,
): { x: number; y: number; w: number; h: number; poly: Array<[number, number]> } {
  const idx = side === 'L' ? 0 : 1;
  const traced = analysis.eyeContours?.[idx];
  if (traced && traced.roi.length >= 3) {
    
    const [x, y, w, h] = polyRoiRect(traced.roi, 2, canvasW, canvasH);
    return { x, y, w, h, poly: traced.roi.map(([px, py]) => [px - x, py - y] as [number, number]) };
  }
  const e = analysis.eyeBoxes[idx];
  const padX = Math.max(6, Math.round(e[2] * 0.14));
  const padY = Math.max(6, Math.round(e[3] * 0.22));
  const x = Math.max(0, Math.floor(e[0] - padX));
  const y = Math.max(0, Math.floor(e[1] - padY));
  const x1 = Math.min(canvasW, Math.ceil(e[0] + e[2] + padX));
  const y1 = Math.min(canvasH, Math.ceil(e[1] + e[3] + padY));
  const w = Math.max(16, x1 - x);
  const h = Math.max(16, y1 - y);

  const poly: Array<[number, number]> = [];
  const segs = 24;
  const cx = w / 2;
  const cy = h / 2;
  const rx = w * 0.46;
  const ry = h * 0.44;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    poly.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return { x, y, w, h, poly };
}

export function mouthRoiBox(
  analysis: PortraitAnalysis,
  canvasW: number,
  canvasH: number,
): { x: number; y: number; w: number; h: number; poly: Array<[number, number]> } {
  const wScale = clampMouthCut(analysis.mouthCutW);
  const hScale = clampMouthCut(analysis.mouthCutH);
  const line = analysis.mouthLine;
  if (line && line.halfLen > 0) {
    
    
    const area = mouthAreaPoly(line, analysis.mouthBox[3] * 0.45, 10, wScale, hScale);
    const [x, y, w, h] = polyRoiRect(area, 2, canvasW, canvasH);
    return { x, y, w, h, poly: area.map(([px, py]) => [px - x, py - y] as [number, number]) };
  }
  const [mx, my, mw, mh] = analysis.mouthBox;
  const cx = mx + mw / 2;
  const cy = my + mh / 2;
  const w = Math.max(16, Math.round(mw * 1.55 * wScale));
  const h = Math.max(16, Math.round(mh * 2.05 * hScale));
  const x = Math.max(0, Math.min(canvasW - w, Math.round(cx - w / 2)));
  const y = Math.max(0, Math.min(canvasH - h, Math.round(cy - h / 2)));

  const poly: Array<[number, number]> = [];
  const segs = 20;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    poly.push([w / 2 + Math.cos(a) * w * 0.45, h / 2 + Math.sin(a) * h * 0.43]);
  }
  return { x, y, w, h, poly };
}





export async function cutEyeVariantFromBlob(
  variantBlob: Blob,
  baseBmp: ImageBitmap,
  analysis: PortraitAnalysis,
  state: SowEyeStateId,
  targetSide: 'L' | 'R' | 'both' = 'both',
  options?: { preserveUserPixels?: boolean },
): Promise<CutEyeSpriteResult[]> {
  const bmp = await decodeImage(variantBlob);
  const out: CutEyeSpriteResult[] = [];
  const preserve = options?.preserveUserPixels === true;
  const drawContain = (
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dw: number,
    dh: number,
  ) => {
    const scale = Math.min(dw / sw, dh / sh);
    const w = sw * scale;
    const h = sh * scale;
    ctx.drawImage(bmp, sx, sy, sw, sh, (dw - w) / 2, (dh - h) / 2, w, h);
  };
  try {
    const isFullCanvas = Math.abs(bmp.width - baseBmp.width) <= 8 && Math.abs(bmp.height - baseBmp.height) <= 8;
    const isPair = !isFullCanvas && bmp.width > bmp.height * 1.8;
    const sides: Array<'L' | 'R'> = targetSide === 'both' ? ['L', 'R'] : [targetSide];
    for (const side of sides) {
      const roi = eyeRoiBox(analysis, side, baseBmp.width, baseBmp.height);
      const canvas = document.createElement('canvas');
      canvas.width = roi.w;
      canvas.height = roi.h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) continue;
      if (isFullCanvas) {
        ctx.drawImage(bmp, roi.x, roi.y, roi.w, roi.h, 0, 0, roi.w, roi.h);
        if (!preserve) {
          deTintSpriteCanvas(ctx, baseBmp, roi.x, roi.y, roi.w, roi.h);
          applyDistanceFeatherMask(ctx, roi.w, roi.h, roi.poly, 2.5, readBasePatch(baseBmp, roi.x, roi.y, roi.w, roi.h));
        }
      } else if (isPair) {
        const half = Math.floor(bmp.width / 2);
        drawContain(ctx, side === 'L' ? 0 : half, 0, half, bmp.height, roi.w, roi.h);
        if (!preserve) applyDistanceFeatherMask(ctx, roi.w, roi.h, roi.poly, 2.5);
      } else {
        if (side === 'R') {
          ctx.save();
          ctx.translate(roi.w, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(bmp, 0, 0, bmp.width, bmp.height, 0, 0, roi.w, roi.h);
        if (side === 'R') ctx.restore();
        if (!preserve) {
          applyDistanceFeatherMask(ctx, roi.w, roi.h, roi.poly, 2.5);
        }
      }
      out.push({
        side,
        state,
        x: roi.x,
        y: roi.y,
        w: roi.w,
        h: roi.h,
        blob: await canvasBlob(canvas),
      });
    }
  } finally {
    bmp.close();
  }
  return out;
}




export async function cutMouthVariantFromBlob(
  variantBlob: Blob,
  baseBmp: ImageBitmap,
  analysis: PortraitAnalysis,
  state: SowMouthStateId,
  options?: { preserveUserPixels?: boolean },
): Promise<CutMouthSpriteResult | null> {
  const bmp = await decodeImage(variantBlob);
  const preserve = options?.preserveUserPixels === true;
  try {
    const isFullCanvas = Math.abs(bmp.width - baseBmp.width) <= 8 && Math.abs(bmp.height - baseBmp.height) <= 8;
    const roi = mouthRoiBox(analysis, baseBmp.width, baseBmp.height);
    const canvas = document.createElement('canvas');
    canvas.width = roi.w;
    canvas.height = roi.h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    if (isFullCanvas) {
      ctx.drawImage(bmp, roi.x, roi.y, roi.w, roi.h, 0, 0, roi.w, roi.h);
      if (!preserve) {
        deTintSpriteCanvas(ctx, baseBmp, roi.x, roi.y, roi.w, roi.h);
        applyDistanceFeatherMask(ctx, roi.w, roi.h, roi.poly, 3, readBasePatch(baseBmp, roi.x, roi.y, roi.w, roi.h));
      }
    } else {
      ctx.drawImage(bmp, 0, 0, bmp.width, bmp.height, 0, 0, roi.w, roi.h);
      if (!preserve) {
        applyDistanceFeatherMask(ctx, roi.w, roi.h, roi.poly, 3);
      }
    }
    return {
      state,
      x: roi.x,
      y: roi.y,
      w: roi.w,
      h: roi.h,
      blob: await canvasBlob(canvas),
    };
  } finally {
    bmp.close();
  }
}






export async function generateVariantEditMasks(
  baseBmp: ImageBitmap,
  analysis: PortraitAnalysis,
): Promise<{ eyesMask: Blob; mouthMask: Blob }> {
  const makeMask = async (rois: Array<{ x: number; y: number; poly: Array<[number, number]> }>): Promise<Blob> => {
    const canvas = document.createElement('canvas');
    canvas.width = baseBmp.width;
    canvas.height = baseBmp.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2d context unavailable');
    ctx.drawImage(baseBmp, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    for (const r of rois) {
      ctx.beginPath();
      r.poly.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(r.x + px, r.y + py) : ctx.lineTo(r.x + px, r.y + py)));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return await canvasBlob(canvas);
  };

  const roiL = eyeRoiBox(analysis, 'L', baseBmp.width, baseBmp.height);
  const roiR = eyeRoiBox(analysis, 'R', baseBmp.width, baseBmp.height);
  const roiM = mouthRoiBox(analysis, baseBmp.width, baseBmp.height);

  const [eyesMask, mouthMask] = await Promise.all([
    makeMask([roiL, roiR]),
    makeMask([roiM]),
  ]);
  return { eyesMask, mouthMask };
}
