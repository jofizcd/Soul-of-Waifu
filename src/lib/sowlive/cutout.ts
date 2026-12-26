import { cropCanvasTransparent } from './autocrop';
import { decodeImage } from './image';

export type CutoutHoleMode = 'keep' | 'erase' | 'skin' | 'inpaint';

export interface CutoutResult {
  cutBlob: Blob;
  cutX: number;
  cutY: number;
  cutW: number;
  cutH: number;
  updatedSourceBlob?: Blob;
}

function isWarmSkin(r: number, g: number, b: number, a: number): boolean {
  if (a < 180) return false;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < 85) return false;
  return r >= g - 6 && r > b + 6 && g >= b - 14 && max - min < 125 && max - min >= 8;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('cutout toBlob failed'))), 'image/png');
  });
}

export function magicWandMask(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  seedX: number,
  seedY: number,
  tolerance = 28,
): Uint8Array {
  const out = new Uint8Array(w * h);
  const sx = Math.max(0, Math.min(w - 1, Math.round(seedX)));
  const sy = Math.max(0, Math.min(h - 1, Math.round(seedY)));
  if (w <= 0 || h <= 0) return out;

  const sIdx = (sy * w + sx) * 4;
  const sr = rgba[sIdx];
  const sg = rgba[sIdx + 1];
  const sb = rgba[sIdx + 2];
  const sa = rgba[sIdx + 3];
  const maxDist = Math.max(2, tolerance * 2.55);
  const maxDist2 = maxDist * maxDist;

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  const start = sy * w + sx;
  visited[start] = 1;
  queue[tail++] = start;

  while (head < tail) {
    const p = queue[head++];
    const i4 = p * 4;
    const dr = rgba[i4] - sr;
    const dg = rgba[i4 + 1] - sg;
    const db = rgba[i4 + 2] - sb;
    const da = rgba[i4 + 3] - sa;
    const dist2 = dr * dr + dg * dg + db * db + da * da * 0.5;
    if (dist2 > maxDist2) continue;

    out[p] = 255;
    const x = p % w;
    const y = (p / w) | 0;
    if (x > 0) {
      const n = p - 1;
      if (!visited[n]) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (x + 1 < w) {
      const n = p + 1;
      if (!visited[n]) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y > 0) {
      const n = p - w;
      if (!visited[n]) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y + 1 < h) {
      const n = p + w;
      if (!visited[n]) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  return out;
}

export function paintCircleMask(
  mask: Uint8Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
  value: 0 | 255,
): void {
  const r = Math.max(1, radius);
  const r2 = r * r;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const row = y * w;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= r2) {
        mask[row + x] = value;
      }
    }
  }
}

export function rasterizePolygonMask(
  mask: Uint8Array,
  w: number,
  h: number,
  poly: Array<[number, number]>,
  value: 0 | 255 = 255,
): void {
  if (poly.length < 3 || w <= 0 || h <= 0) return;
  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;
  for (const [px, py] of poly) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const x0 = Math.max(0, Math.floor(minX));
  const x1 = Math.min(w - 1, Math.ceil(maxX));
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(h - 1, Math.ceil(maxY));
  if (x1 < x0 || y1 < y0) return;

  const n = poly.length;
  const xs: number[] = [];
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    xs.length = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = poly[i][0];
      const yi = poly[i][1];
      const xj = poly[j][0];
      const yj = poly[j][1];
      if ((yi > py) !== (yj > py)) {
        xs.push(((xj - xi) * (py - yi)) / (yj - yi) + xi);
      }
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    const row = y * w;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const start = Math.max(x0, Math.ceil(xs[k] - 0.5));
      const end = Math.min(x1, Math.ceil(xs[k + 1] - 0.5) - 1);
      for (let x = start; x <= end; x++) mask[row + x] = value;
    }
  }
}

export function featherMask(mask: Uint8Array, w: number, h: number, radiusPx: number): Uint8Array {
  const r = Math.max(0, Math.min(16, Math.round(radiusPx)));
  if (r <= 0 || w <= 0 || h <= 0) return new Uint8Array(mask);

  const tmp = new Float32Array(w * h);
  const out = new Uint8Array(w * h);
  const win = r * 2 + 1;

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        const sx = Math.max(0, Math.min(w - 1, x + k));
        sum += mask[row + sx];
      }
      tmp[row + x] = sum / win;
    }
  }

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        const sy = Math.max(0, Math.min(h - 1, y + k));
        sum += tmp[sy * w + x];
      }
      out[row + x] = Math.max(0, Math.min(255, Math.round(sum / win)));
    }
  }

  return out;
}

export function inpaintHoleFromBorders(
  rgba: Uint8ClampedArray,
  mask: Uint8Array,
  w: number,
  h: number,
  skinOnly: boolean,
): void {
  if (w < 3 || h < 3) return;
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (mask[row + x] > 32) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return;

  const pad = 6;
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(w - 1, maxX + pad);
  const y1 = Math.min(h - 1, maxY + pad);
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;

  const hole = new Uint8Array(bw * bh);
  const fixed = new Uint8Array(bw * bh);
  const curR = new Float32Array(bw * bh);
  const curG = new Float32Array(bw * bh);
  const curB = new Float32Array(bw * bh);
  const curA = new Float32Array(bw * bh);

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumA = 0;
  let ringCount = 0;
  let transparentBorderCount = 0;
  let totalBorderCount = 0;

  for (let ly = 0; ly < bh; ly++) {
    const gy = y0 + ly;
    for (let lx = 0; lx < bw; lx++) {
      const gx = x0 + lx;
      const gIdx = gy * w + gx;
      const lIdx = ly * bw + lx;
      const isHole = mask[gIdx] > 32;
      hole[lIdx] = isHole ? 1 : 0;
      if (!isHole) {
        totalBorderCount++;
        const i4 = gIdx * 4;
        const a = rgba[i4 + 3];
        if (a < 32) transparentBorderCount++;
        if (skinOnly) {
          if (a > 120 && isWarmSkin(rgba[i4], rgba[i4 + 1], rgba[i4 + 2], a)) {
            fixed[lIdx] = 1;
            curR[lIdx] = rgba[i4];
            curG[lIdx] = rgba[i4 + 1];
            curB[lIdx] = rgba[i4 + 2];
            curA[lIdx] = a;
            sumR += rgba[i4];
            sumG += rgba[i4 + 1];
            sumB += rgba[i4 + 2];
            sumA += a;
            ringCount++;
          }
        } else {
          fixed[lIdx] = 1;
          curR[lIdx] = rgba[i4];
          curG[lIdx] = rgba[i4 + 1];
          curB[lIdx] = rgba[i4 + 2];
          curA[lIdx] = a;
          if (a > 120) {
            sumR += rgba[i4];
            sumG += rgba[i4 + 1];
            sumB += rgba[i4 + 2];
            ringCount++;
          }
          sumA += a;
        }
      }
    }
  }

  const meanR = ringCount > 0 ? sumR / ringCount : 240;
  const meanG = ringCount > 0 ? sumG / ringCount : 208;
  const meanB = ringCount > 0 ? sumB / ringCount : 192;
  const meanA =
    skinOnly
      ? 255
      : totalBorderCount > 0 && transparentBorderCount > totalBorderCount * 0.25
        ? sumA / totalBorderCount
        : 255;

  for (let i = 0; i < bw * bh; i++) {
    if (!fixed[i]) {
      curR[i] = meanR;
      curG[i] = meanG;
      curB[i] = meanB;
      curA[i] = meanA;
    }
  }

  const iters = Math.min(180, Math.max(60, Math.round(Math.max(bw, bh) * 0.9)));
  for (let it = 0; it < iters; it++) {
    for (let ly = 1; ly < bh - 1; ly++) {
      const row = ly * bw;
      for (let lx = 1; lx < bw - 1; lx++) {
        const idx = row + lx;
        if (fixed[idx]) continue;
        curR[idx] = 0.25 * (curR[idx - 1] + curR[idx + 1] + curR[idx - bw] + curR[idx + bw]);
        curG[idx] = 0.25 * (curG[idx - 1] + curG[idx + 1] + curG[idx - bw] + curG[idx + bw]);
        curB[idx] = 0.25 * (curB[idx - 1] + curB[idx + 1] + curB[idx - bw] + curB[idx + bw]);
        if (!skinOnly) {
          curA[idx] = 0.25 * (curA[idx - 1] + curA[idx + 1] + curA[idx - bw] + curA[idx + bw]);
        }
      }
    }
  }

  for (let ly = 0; ly < bh; ly++) {
    const gy = y0 + ly;
    for (let lx = 0; lx < bw; lx++) {
      const gx = x0 + lx;
      const gIdx = gy * w + gx;
      const m = mask[gIdx] / 255;
      if (m <= 0.02) continue;
      const lIdx = ly * bw + lx;
      const i4 = gIdx * 4;
      const origA = rgba[i4 + 3];
      if (origA < 8) continue;
      rgba[i4] = Math.max(0, Math.min(255, Math.round(rgba[i4] * (1 - m) + curR[lIdx] * m)));
      rgba[i4 + 1] = Math.max(0, Math.min(255, Math.round(rgba[i4 + 1] * (1 - m) + curG[lIdx] * m)));
      rgba[i4 + 2] = Math.max(0, Math.min(255, Math.round(rgba[i4 + 2] * (1 - m) + curB[lIdx] * m)));
      if (!skinOnly) {
        rgba[i4 + 3] = Math.max(0, Math.min(255, Math.round(origA * (1 - m) + curA[lIdx] * m)));
      }
    }
  }
}

export async function cutoutLayerFromMask(opts: {
  sourceBlob: Blob | ImageBitmap;
  layerX: number;
  layerY: number;
  layerW: number;
  layerH: number;
  mask: Uint8Array;
  maskW: number;
  maskH: number;
  featherPx: number;
  holeMode: CutoutHoleMode;
}): Promise<CutoutResult | null> {
  const bmp = opts.sourceBlob instanceof Blob ? await decodeImage(opts.sourceBlob) : await createImageBitmap(opts.sourceBlob);
  try {
    const w = bmp.width;
    const h = bmp.height;
    if (w <= 0 || h <= 0) return null;

    let fullMask: Uint8Array;
    if (opts.maskW === w && opts.maskH === h) {
      fullMask = featherMask(opts.mask, w, h, opts.featherPx);
    } else {
      const raw = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) {
        const sy = Math.min(opts.maskH - 1, Math.floor((y / h) * opts.maskH));
        for (let x = 0; x < w; x++) {
          const sx = Math.min(opts.maskW - 1, Math.floor((x / w) * opts.maskW));
          raw[y * w + x] = opts.mask[sy * opts.maskW + sx];
        }
      }
      fullMask = featherMask(raw, w, h, opts.featherPx);
    }

    let hasSelected = false;
    for (let i = 0; i < fullMask.length; i++) {
      if (fullMask[i] > 8) {
        hasSelected = true;
        break;
      }
    }
    if (!hasSelected) return null;

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = w;
    srcCanvas.height = h;
    const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (!sctx) return null;
    sctx.drawImage(bmp, 0, 0, w, h);
    const srcImg = sctx.getImageData(0, 0, w, h);

    const cutCanvas = document.createElement('canvas');
    cutCanvas.width = w;
    cutCanvas.height = h;
    const cctx = cutCanvas.getContext('2d', { willReadFrequently: true });
    if (!cctx) return null;
    const cutImg = cctx.createImageData(w, h);

    for (let i = 0; i < w * h; i++) {
      const i4 = i * 4;
      const m = fullMask[i] / 255;
      const a = srcImg.data[i4 + 3];
      cutImg.data[i4] = srcImg.data[i4];
      cutImg.data[i4 + 1] = srcImg.data[i4 + 1];
      cutImg.data[i4 + 2] = srcImg.data[i4 + 2];
      cutImg.data[i4 + 3] = Math.round(a * m);
    }
    cctx.putImageData(cutImg, 0, 0);

    const cropped = cropCanvasTransparent(cutCanvas, 2);
    const scaleX = opts.layerW / w;
    const scaleY = opts.layerH / h;
    const cutBlob = await canvasToPngBlob(cropped.canvas);

    let updatedSourceBlob: Blob | undefined;
    if (opts.holeMode !== 'keep') {
      if (opts.holeMode === 'erase') {
        for (let i = 0; i < w * h; i++) {
          const i4 = i * 4;
          const keep = 1 - fullMask[i] / 255;
          srcImg.data[i4 + 3] = Math.round(srcImg.data[i4 + 3] * keep);
        }
      } else {
        inpaintHoleFromBorders(srcImg.data, fullMask, w, h, opts.holeMode === 'skin');
      }
      sctx.putImageData(srcImg, 0, 0);
      updatedSourceBlob = await canvasToPngBlob(srcCanvas);
    }

    return {
      cutBlob,
      cutX: Math.round(opts.layerX + cropped.x * scaleX),
      cutY: Math.round(opts.layerY + cropped.y * scaleY),
      cutW: Math.max(8, Math.round(cropped.w * scaleX)),
      cutH: Math.max(8, Math.round(cropped.h * scaleY)),
      updatedSourceBlob,
    };
  } finally {
    bmp.close();
  }
}

export async function eraseMaskFromLayerBlob(opts: {
  sourceBlob: Blob;
  mask: Uint8Array;
  maskW: number;
  maskH: number;
  featherPx: number;
}): Promise<Blob | null> {
  const bmp = await decodeImage(opts.sourceBlob);
  try {
    const w = bmp.width;
    const h = bmp.height;
    if (w <= 0 || h <= 0) return null;

    let fullMask: Uint8Array;
    if (opts.maskW === w && opts.maskH === h) {
      fullMask = featherMask(opts.mask, w, h, opts.featherPx);
    } else {
      const raw = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) {
        const sy = Math.min(opts.maskH - 1, Math.floor((y / h) * opts.maskH));
        for (let x = 0; x < w; x++) {
          const sx = Math.min(opts.maskW - 1, Math.floor((x / w) * opts.maskW));
          raw[y * w + x] = opts.mask[sy * opts.maskW + sx];
        }
      }
      fullMask = featherMask(raw, w, h, opts.featherPx);
    }

    let hasSelected = false;
    for (let i = 0; i < fullMask.length; i++) {
      if (fullMask[i] > 8) {
        hasSelected = true;
        break;
      }
    }
    if (!hasSelected) return null;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bmp, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < w * h; i++) {
      const i4 = i * 4;
      const keep = 1 - fullMask[i] / 255;
      img.data[i4 + 3] = Math.round(img.data[i4 + 3] * keep);
    }
    ctx.putImageData(img, 0, 0);
    return await canvasToPngBlob(canvas);
  } finally {
    bmp.close();
  }
}
