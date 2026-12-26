export interface BrowExtraction {
  browBlob: Blob;
  cleanedBlob: Blob;
  box: { x: number; y: number; w: number; h: number };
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
      else reject(new Error('Failed to encode brow layer'));
    }, 'image/png');
  });
}

function smoothstep(a: number, b: number, v: number): number {
  const t = Math.max(0, Math.min(1, (v - a) / Math.max(1e-6, b - a)));
  return t * t * (3 - 2 * t);
}

export async function extractBrowFromBase(
  baseBlob: Blob,
  eyeBox: [number, number, number, number],
  canvasW: number,
  canvasH: number,
): Promise<BrowExtraction | null> {
  if (typeof document === 'undefined') return null;
  const bitmap = await createImageBitmap(baseBlob).catch(() => null);
  if (!bitmap) return null;
  try {
    const bw = bitmap.width;
    const bh = bitmap.height;
    const sx = bw / Math.max(1, canvasW);
    const sy = bh / Math.max(1, canvasH);
    const ex0 = eyeBox[0] * sx;
    const ey0 = eyeBox[1] * sy;
    const ex1 = eyeBox[2] * sx;
    const ey1 = eyeBox[3] * sy;
    const eyeW = Math.max(8, ex1 - ex0);
    const eyeH = Math.max(6, ey1 - ey0);
    const x0 = Math.max(0, Math.round(ex0 - eyeW * 0.08));
    const x1 = Math.min(bw, Math.round(ex1 + eyeW * 0.08));
    const y1 = Math.max(2, Math.round(ey0 - eyeH * 0.08));
    const y0 = Math.max(0, Math.round(y1 - eyeH * 0.62));
    const w = Math.max(1, x1 - x0);
    const h = Math.max(1, y1 - y0);
    if (w < 4 || h < 4) return null;

    const full = makeCanvas(bw, bh);
    const fctx = full.getContext('2d', { willReadFrequently: true });
    if (!fctx) return null;
    fctx.drawImage(bitmap, 0, 0);
    const data = fctx.getImageData(0, 0, bw, bh).data;

    let sr = 0;
    let sg = 0;
    let sb = 0;
    let sn = 0;
    const sampleY = Math.min(bh - 1, Math.round(y1 + eyeH * 0.12));
    for (let y = sampleY; y < Math.min(bh, sampleY + Math.max(2, Math.round(eyeH * 0.18))); y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * bw + x) * 4;
        if (data[i + 3] < 32) continue;
        sr += data[i];
        sg += data[i + 1];
        sb += data[i + 2];
        sn++;
      }
    }
    if (sn === 0) return null;
    sr /= sn;
    sg /= sn;
    sb /= sn;

    const brow = makeCanvas(w, h);
    const bctx = brow.getContext('2d');
    if (!bctx) return null;
    const browData = bctx.createImageData(w, h);
    let kept = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const si = ((y + y0) * bw + (x + x0)) * 4;
        const alpha = data[si + 3] / 255;
        if (alpha < 0.02) continue;
        const dr = data[si] - sr;
        const dg = data[si + 1] - sg;
        const db = data[si + 2] - sb;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        const keep = smoothstep(16, 52, dist) * alpha;
        if (keep < 0.04) continue;
        const di = (y * w + x) * 4;
        browData.data[di] = data[si];
        browData.data[di + 1] = data[si + 1];
        browData.data[di + 2] = data[si + 2];
        browData.data[di + 3] = Math.round(255 * keep);
        kept++;
      }
    }
    if (kept < Math.max(24, Math.round(w * h * 0.008)) || kept > w * h * 0.55) return null;
    bctx.putImageData(browData, 0, 0);

    const clean = makeCanvas(bw, bh);
    const cctx = clean.getContext('2d');
    if (!cctx) return null;
    cctx.drawImage(bitmap, 0, 0);
    const skin = `rgb(${Math.round(sr)}, ${Math.round(sg)}, ${Math.round(sb)})`;
    cctx.save();
    cctx.beginPath();
    cctx.rect(x0, y0, w, h);
    cctx.clip();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const di = (y * w + x) * 4;
        const a = browData.data[di + 3] / 255;
        if (a < 0.03) continue;
        cctx.globalAlpha = Math.min(0.9, a * 1.15);
        cctx.fillStyle = skin;
        cctx.fillRect(x0 + x, y0 + y, 1, 1);
      }
    }
    cctx.restore();

    return {
      browBlob: await toBlob(brow),
      cleanedBlob: await toBlob(clean),
      box: { x: x0 / sx, y: y0 / sy, w: w / sx, h: h / sy },
    };
  } finally {
    try {
      bitmap.close();
    } catch {}
  }
}
