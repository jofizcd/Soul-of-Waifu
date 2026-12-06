import type { SowIrisMeta } from './types';

export interface IrisExtraction {
  irisBlob: Blob;
  cleanedBlob: Blob;
  iris: SowIrisMeta;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode iris layer'));
    }, 'image/png');
  });
}

function sampleSclera(data: Uint8ClampedArray, w: number, h: number, cx: number, cy: number, radius: number): [number, number, number] | null {
  const candidates: Array<{ r: number; g: number; b: number; lum: number }> = [];
  const r0 = radius * 1.02;
  const r1 = radius * 1.65;
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    for (let t = r0; t <= r1; t += Math.max(1, radius * 0.1)) {
      const x = Math.round(cx + Math.cos(a) * t);
      const y = Math.round(cy + Math.sin(a) * t);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const idx = (y * w + x) * 4;
      const alpha = data[idx + 3];
      if (alpha < 48) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < 120) continue;
      if (r - b > 26 && lum < 235) continue;
      candidates.push({ r, g, b, lum });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.lum - a.lum);
  const topN = Math.max(1, Math.ceil(candidates.length * 0.35));
  let sr = 0;
  let sg = 0;
  let sb = 0;
  for (let i = 0; i < topN; i++) {
    sr += candidates[i].r;
    sg += candidates[i].g;
    sb += candidates[i].b;
  }
  return [Math.round(sr / topN), Math.round(sg / topN), Math.round(sb / topN)];
}

function paintCleanSclera(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
  sclera: [number, number, number],
): void {
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const [sr, sg, sb] = sclera;
  const outer = radius * 1.08;
  const inner = radius * 0.82;
  const x0 = Math.max(0, Math.floor(cx - outer));
  const x1 = Math.min(w - 1, Math.ceil(cx + outer));
  const y0 = Math.max(0, Math.floor(cy - outer));
  const y1 = Math.min(h - 1, Math.ceil(cy + outer));

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const upperShade = dy < 0 ? 1 - Math.min(0.10, (-dy / Math.max(1, radius)) * 0.10) : 1;
    const tr = Math.min(255, Math.round(sr * upperShade));
    const tg = Math.min(255, Math.round(sg * upperShade));
    const tb = Math.min(255, Math.round(sb * upperShade));
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const d = Math.hypot(dx, dy);
      if (d > outer) continue;
      const i4 = (y * w + x) * 4;
      const a = data[i4 + 3];
      if (a < 16) continue;
      const lum = 0.299 * data[i4] + 0.587 * data[i4 + 1] + 0.114 * data[i4 + 2];
      if (dy < -radius * 0.18 && lum < 92) continue;

      const t = d <= inner ? 1 : 1 - (d - inner) / Math.max(1, outer - inner);
      const blend = t * t * (3 - 2 * t);
      data[i4] = Math.round(data[i4] * (1 - blend) + tr * blend);
      data[i4 + 1] = Math.round(data[i4 + 1] * (1 - blend) + tg * blend);
      data[i4 + 2] = Math.round(data[i4 + 2] * (1 - blend) + tb * blend);
    }
  }
  ctx.putImageData(img, 0, 0);
}

export async function cleanIrisFromEye(
  blob: Blob,
  options: { cx?: number; cy?: number; radius?: number } = {},
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const bitmap = await createImageBitmap(blob).catch(() => null);
  if (!bitmap) return null;
  try {
    const w = bitmap.width;
    const h = bitmap.height;
    const cx = Math.max(0, Math.min(1, options.cx ?? 0.5)) * w;
    const cy = Math.max(0, Math.min(1, options.cy ?? 0.5)) * h;
    const radius = Math.max(2, Math.min(w, h) * Math.max(0.04, Math.min(0.48, options.radius ?? 0.28)));

    const canvas = makeCanvas(w, h);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0);
    const src = ctx.getImageData(0, 0, w, h).data;
    const sclera = sampleSclera(src, w, h, cx, cy, radius);
    if (!sclera) return null;
    paintCleanSclera(ctx, w, h, cx, cy, radius, sclera);
    return await toBlob(canvas);
  } finally {
    try {
      bitmap.close();
    } catch {}
  }
}

export async function extractIrisFromEye(
  blob: Blob,
  options: { cx?: number; cy?: number; radius?: number } = {},
): Promise<IrisExtraction | null> {
  if (typeof document === 'undefined') return null;
  const bitmap = await createImageBitmap(blob).catch(() => null);
  if (!bitmap) return null;
  try {
    const w = bitmap.width;
    const h = bitmap.height;
    const cx = Math.max(0, Math.min(1, options.cx ?? 0.5)) * w;
    const cy = Math.max(0, Math.min(1, options.cy ?? 0.5)) * h;
    const radius = Math.max(2, Math.min(w, h) * Math.max(0.04, Math.min(0.48, options.radius ?? 0.28)));
    const feather = Math.max(1, Math.min(3, radius * 0.08));

    const source = makeCanvas(w, h);
    const sctx = source.getContext('2d', { willReadFrequently: true });
    if (!sctx) return null;
    sctx.drawImage(bitmap, 0, 0);
    const src = sctx.getImageData(0, 0, w, h).data;
    const sclera = sampleSclera(src, w, h, cx, cy, radius);
    if (!sclera) return null;

    const irisCanvas = makeCanvas(w, h);
    const ictx = irisCanvas.getContext('2d');
    if (!ictx) return null;
    const irisData = ictx.createImageData(w, h);
    const inner = Math.max(1, radius - feather);
    const outer = radius + feather;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > outer) continue;
        const alpha = d <= inner ? 1 : 1 - (d - inner) / (outer - inner);
        const si = (y * w + x) * 4;
        const di = si;
        irisData.data[di] = src[si];
        irisData.data[di + 1] = src[si + 1];
        irisData.data[di + 2] = src[si + 2];
        irisData.data[di + 3] = Math.round(src[si + 3] * Math.max(0, Math.min(1, alpha)));
      }
    }
    ictx.putImageData(irisData, 0, 0);

    const cleanCanvas = makeCanvas(w, h);
    const cctx = cleanCanvas.getContext('2d', { willReadFrequently: true });
    if (!cctx) return null;
    cctx.drawImage(bitmap, 0, 0);
    paintCleanSclera(cctx, w, h, cx, cy, radius, sclera);

    return {
      irisBlob: await toBlob(irisCanvas),
      cleanedBlob: await toBlob(cleanCanvas),
      iris: {
        cx: cx / w,
        cy: cy / h,
        radius: radius / Math.max(1, Math.min(w, h)),
      },
    };
  } finally {
    try {
      bitmap.close();
    } catch {}
  }
}
