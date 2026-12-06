import Psd, { type NodeChild } from '@webtoon/psd';
export interface PsdFlatLayer {
  name: string;
  path: string[];
  blob: Blob;
  x: number;
  y: number;
  w: number;
  h: number;
  hidden: boolean;
}
export interface PsdImportResult {
  layers: PsdFlatLayer[];
  textLayers: string[];
  width: number;
  height: number;
}
const MAX_PSD_BYTES = 64 * 1024 * 1024;
const MAX_PSD_LAYERS = 512;
const MAX_PSD_PIXELS = 64 * 1024 * 1024;
function deepGet(root: unknown, path: Array<string | number>): unknown {
  let cur = root;
  for (const key of path) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string | number, unknown>)[key];
    if (cur === undefined) return undefined;
  }
  return cur;
}
function readTextStyle(props: unknown): { size: number; color: string } | null {
  try {
    const runs = deepGet(props, ['EngineDict', 'StyleRun', 'RunArray']);
    const first = Array.isArray(runs) ? runs[0] : undefined;
    const sheet = deepGet(first, ['StyleSheet', 'StyleSheetData']);
    if (!sheet || typeof sheet !== 'object') return null;
    const rec = sheet as Record<string, unknown>;
    const size = Number(rec['FontSize']);
    let color = '#ffffff';
    const fill = rec['FillColor'];
    if (fill && typeof fill === 'object') {
      const values = deepGet(fill, ['ClrS']) ?? deepGet(fill, ['Values']);
      const arr = Array.isArray(values) ? values : null;
      const nums = arr ? arr.filter((v): v is number => typeof v === 'number') : [];
      if (nums.length >= 3) {
        const c = nums.map((v) => Math.max(0, Math.min(255, Math.round(v > 1 ? v : v * 255))));
        color = `rgb(${c[0]},${c[1]},${c[2]})`;
      }
    }
    return { size: Number.isFinite(size) && size > 0 ? size : 0, color };
  } catch {
    return null;
  }
}
async function rasterizeText(text: string, size: number, color: string, maxW: number): Promise<{ blob: Blob; w: number; h: number }> {
  const canvas = document.createElement('canvas');
  const lines = text.replace(/\r/g, '\n').split('\n');
  const fontSize = Math.max(8, Math.round(size || 32));
  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) throw new Error('2d context unavailable');
  measure.font = `${fontSize}px sans-serif`;
  let w = 8;
  for (const line of lines) w = Math.max(w, Math.ceil(measure.measureText(line || ' ').width) + 8);
  w = Math.min(Math.max(8, maxW > 0 ? Math.min(w, maxW) : w), 4096);
  const h = Math.min(4096, Math.max(8, Math.ceil(lines.length * fontSize * 1.25) + 8));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  ctx.font = `${fontSize}px sans-serif`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  lines.forEach((line, i) => {
    ctx.fillText(line, 4, 4 + i * fontSize * 1.25);
  });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  if (!blob) throw new Error('toBlob failed');
  return { blob, w, h };
}
interface PsdLeaf {
  node: NodeChild;
  path: string[];
  hidden: boolean;
}
function collectLeaves(
  nodes: NodeChild[],
  out: PsdLeaf[],
  path: string[] = [],
  inheritedHidden = false,
): void {
  for (const n of nodes) {
    const rec = n as unknown as { name?: string; children?: NodeChild[]; isHidden?: boolean };
    const name = String(rec.name || '').trim();
    const hidden = inheritedHidden || Boolean(rec.isHidden);
    const kids = rec.children;
    if (Array.isArray(kids) && kids.length > 0) {
      collectLeaves(kids, out, name ? [...path, name] : path, hidden);
    } else {
      out.push({ node: n, path, hidden });
    }
  }
}
function rgbaToPngBlob(data: Uint8ClampedArray, w: number, h: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  const owned = new Uint8ClampedArray(data);
  ctx.putImageData(new ImageData(owned, w, h), 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('toBlob failed'));
    }, 'image/png');
  });
}
export async function importPsdFile(file: Blob): Promise<PsdImportResult> {
  if (file.size > MAX_PSD_BYTES) {
    throw new Error('PSD is too large (limit 64 MB)');
  }
  const buf = await file.arrayBuffer();
  const psd = Psd.parse(buf);
  const leaves: PsdLeaf[] = [];
  collectLeaves([...psd.children], leaves);
  if (leaves.length > MAX_PSD_LAYERS) {
    throw new Error(`PSD has too many layers (limit ${MAX_PSD_LAYERS})`);
  }
  const out: PsdFlatLayer[] = [];
  const textLayers: string[] = [];
  let pixelsBudget = 0;
  let docWidth = Number((psd as unknown as { width?: number }).width) || 0;
  let docHeight = Number((psd as unknown as { height?: number }).height) || 0;
  for (const leaf of leaves) {
    const layer = leaf.node as unknown as {
      name: string;
      width: number;
      height: number;
      top: number;
      left: number;
      isHidden: boolean;
      text?: string;
      textProperties?: unknown;
      composite: () => Promise<Uint8ClampedArray>;
    };
    const label = String(layer.name || 'layer');
    const left = Math.round(Number(layer.left) || 0);
    const top = Math.round(Number(layer.top) || 0);
    const layerW = Math.max(0, Math.round(Number(layer.width) || 0));
    const layerH = Math.max(0, Math.round(Number(layer.height) || 0));
    docWidth = Math.max(docWidth, left + layerW);
    docHeight = Math.max(docHeight, top + layerH);
    const hidden = leaf.hidden || Boolean(layer.isHidden);
    if (typeof layer.text === 'string' && layer.text.length > 0) {
      textLayers.push(label);
      try {
        const style = readTextStyle(layer.textProperties);
        const size = style && style.size > 0 ? style.size : layerH > 0 ? layerH : 32;
        const art = await rasterizeText(layer.text, size, style?.color || '#ffffff', layerW * 2);
        pixelsBudget += art.w * art.h;
        if (pixelsBudget > MAX_PSD_PIXELS) throw new Error('PSD pixel budget exceeded (64 MP)');
        out.push({ name: label, path: leaf.path, blob: art.blob, x: left, y: top, w: art.w, h: art.h, hidden });
      } catch {}
      continue;
    }
    if (typeof layer.composite !== 'function') continue;
    const w = layerW;
    const h = layerH;
    if (w <= 0 || h <= 0) continue;
    pixelsBudget += w * h;
    if (pixelsBudget > MAX_PSD_PIXELS) {
      throw new Error('PSD pixel budget exceeded (64 MP)');
    }
    let pixels: Uint8ClampedArray;
    try {
      pixels = await layer.composite();
    } catch {
      continue;
    }
    if (!pixels || pixels.length !== w * h * 4) continue;
    const blob = await rgbaToPngBlob(pixels, w, h);
    out.push({
      name: label,
      path: leaf.path,
      blob,
      x: left,
      y: top,
      w,
      h,
      hidden,
    });
  }
  return { layers: out, textLayers, width: docWidth, height: docHeight };
}
