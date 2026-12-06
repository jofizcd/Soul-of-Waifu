
export interface PsdExportLayerInput {
  name: string;
  width: number;
  height: number;
  rgba: Uint8ClampedArray | Uint8Array;
  opacity?: number;
  hidden?: boolean;
}

class ByteWriter {
  private buffer: Uint8Array;
  private view: DataView;
  private offset = 0;

  constructor(initialSize = 1024 * 1024) {
    this.buffer = new Uint8Array(initialSize);
    this.view = new DataView(this.buffer.buffer);
  }

  private ensure(bytes: number) {
    if (this.offset + bytes > this.buffer.length) {
      let newLen = Math.max(this.buffer.length * 2, this.offset + bytes + 65536);
      const next = new Uint8Array(newLen);
      next.set(this.buffer);
      this.buffer = next;
      this.view = new DataView(this.buffer.buffer);
    }
  }

  writeUint8(v: number) {
    this.ensure(1);
    this.view.setUint8(this.offset, v);
    this.offset += 1;
  }

  writeInt16(v: number) {
    this.ensure(2);
    this.view.setInt16(this.offset, v, false);
    this.offset += 2;
  }

  writeUint16(v: number) {
    this.ensure(2);
    this.view.setUint16(this.offset, v, false);
    this.offset += 2;
  }

  writeInt32(v: number) {
    this.ensure(4);
    this.view.setInt32(this.offset, v, false);
    this.offset += 4;
  }

  writeUint32(v: number) {
    this.ensure(4);
    this.view.setUint32(this.offset, v, false);
    this.offset += 4;
  }

  writeBytes(bytes: Uint8Array | Uint8ClampedArray) {
    this.ensure(bytes.length);
    this.buffer.set(bytes, this.offset);
    this.offset += bytes.length;
  }

  writeAscii(str: string) {
    for (let i = 0; i < str.length; i++) {
      this.writeUint8(str.charCodeAt(i) & 0xff);
    }
  }

  writePascalString(str: string, padTo = 4) {
    const len = Math.min(255, str.length);
    this.writeUint8(len);
    for (let i = 0; i < len; i++) {
      this.writeUint8(str.charCodeAt(i) & 0xff);
    }
    const total = 1 + len;
    const rem = total % padTo;
    if (rem > 0) {
      const pad = padTo - rem;
      for (let i = 0; i < pad; i++) {
        this.writeUint8(0);
      }
    }
  }

  getOffset() {
    return this.offset;
  }

  setUint32At(pos: number, val: number) {
    this.view.setUint32(pos, val, false);
  }

  toUint8Array(): Uint8Array {
    return this.buffer.slice(0, this.offset);
  }
}

function packBitsRow(src: Uint8Array, start: number, end: number): Uint8Array {
  const out: number[] = [];
  let i = start;
  while (i < end) {
    let runLen = 1;
    while (i + runLen < end && runLen < 128 && src[i + runLen] === src[i]) {
      runLen++;
    }
    if (runLen >= 3) {
      out.push((1 - runLen) & 0xff);
      out.push(src[i]);
      i += runLen;
    } else {
      let litLen = 0;
      while (i + litLen < end && litLen < 128) {
        if (i + litLen + 2 < end && src[i + litLen] === src[i + litLen + 1] && src[i + litLen] === src[i + litLen + 2]) {
          break;
        }
        litLen++;
      }
      out.push((litLen - 1) & 0xff);
      for (let k = 0; k < litLen; k++) out.push(src[i + k]);
      i += litLen;
    }
  }
  return new Uint8Array(out);
}

function compressChannelPackBits(plane: Uint8Array, width: number, height: number): { data: Uint8Array; totalBytes: number } {
  const rowChunks: Uint8Array[] = new Array(height);
  const rowLens = new Uint16Array(height);
  let totalDataLen = 0;

  for (let y = 0; y < height; y++) {
    const start = y * width;
    const end = start + width;
    const packed = packBitsRow(plane, start, end);
    rowChunks[y] = packed;
    rowLens[y] = packed.length;
    totalDataLen += packed.length;
  }

  const totalBytes = 2 + height * 2 + totalDataLen;
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);
  view.setUint16(0, 1, false);

  let offset = 2;
  for (let y = 0; y < height; y++) {
    view.setUint16(offset, rowLens[y], false);
    offset += 2;
  }
  for (let y = 0; y < height; y++) {
    out.set(rowChunks[y], offset);
    offset += rowChunks[y].length;
  }
  return { data: out, totalBytes };
}

export function buildLayeredPsd(
  width: number,
  height: number,
  layers: PsdExportLayerInput[],
): Uint8Array {
  const pixelCount = width * height;
  let zeroCompCached: { data: Uint8Array; totalBytes: number } | null = null;
  const getZeroComp = () => {
    if (!zeroCompCached) {
      zeroCompCached = compressChannelPackBits(new Uint8Array(pixelCount), width, height);
    }
    return zeroCompCached;
  };

  const compLayers = layers.map((l) => {
    const rgba = l.rgba;
    let isAllZero = true;
    if (rgba && rgba.length >= pixelCount * 4) {
      for (let i = 3; i < rgba.length; i += 4) {
        if (rgba[i] > 0) {
          isAllZero = false;
          break;
        }
      }
    }

    if (isAllZero || !rgba || rgba.length < pixelCount * 4) {
      const z = getZeroComp();
      return {
        name: l.name,
        opacity: l.opacity,
        hidden: l.hidden,
        r: z,
        g: z,
        b: z,
        a: z,
      };
    }

    const rPlane = new Uint8Array(pixelCount);
    const gPlane = new Uint8Array(pixelCount);
    const bPlane = new Uint8Array(pixelCount);
    const aPlane = new Uint8Array(pixelCount);
    for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
      rPlane[i] = rgba[p];
      gPlane[i] = rgba[p + 1];
      bPlane[i] = rgba[p + 2];
      aPlane[i] = rgba[p + 3];
    }
    return {
      name: l.name,
      opacity: l.opacity,
      hidden: l.hidden,
      r: compressChannelPackBits(rPlane, width, height),
      g: compressChannelPackBits(gPlane, width, height),
      b: compressChannelPackBits(bPlane, width, height),
      a: compressChannelPackBits(aPlane, width, height),
    };
  });

  const totalCompBytes = compLayers.reduce((sum, cl) => sum + cl.r.totalBytes + cl.g.totalBytes + cl.b.totalBytes + cl.a.totalBytes, 0);
  const writer = new ByteWriter(Math.max(1024 * 1024, totalCompBytes + 65536));

  writer.writeAscii('8BPS'); 
  writer.writeUint16(1); 
  for (let i = 0; i < 6; i++) writer.writeUint8(0); 
  writer.writeUint16(4); 
  writer.writeUint32(height);
  writer.writeUint32(width);
  writer.writeUint16(8); 
  writer.writeUint16(3); 

  writer.writeUint32(0);

  writer.writeUint32(0);

  const layerSectionLenPos = writer.getOffset();
  writer.writeUint32(0); 
  const layerSectionStart = writer.getOffset();

  const layerInfoLenPos = writer.getOffset();
  writer.writeUint32(0); 
  const layerInfoStart = writer.getOffset();

  writer.writeInt16(-layers.length);

  for (const cl of compLayers) {
    writer.writeInt32(0); 
    writer.writeInt32(0); 
    writer.writeInt32(height); 
    writer.writeInt32(width); 
    writer.writeUint16(4); 

    writer.writeInt16(0);
    writer.writeUint32(cl.r.totalBytes);

    writer.writeInt16(1);
    writer.writeUint32(cl.g.totalBytes);

    writer.writeInt16(2);
    writer.writeUint32(cl.b.totalBytes);

    writer.writeInt16(-1);
    writer.writeUint32(cl.a.totalBytes);

    writer.writeAscii('8BIM');
    writer.writeAscii('norm');
    writer.writeUint8(Math.round(Math.max(0, Math.min(1, cl.opacity ?? 1)) * 255));
    writer.writeUint8(0); 
    writer.writeUint8(cl.hidden ? 2 : 0); 
    writer.writeUint8(0); 

    const extraLenPos = writer.getOffset();
    writer.writeUint32(0); 
    const extraStart = writer.getOffset();

    writer.writeUint32(20);
    writer.writeInt32(0); 
    writer.writeInt32(0); 
    writer.writeInt32(0); 
    writer.writeInt32(0); 
    writer.writeUint8(0); 
    writer.writeUint8(0); 
    writer.writeUint16(0); 

    writer.writeUint32(0);

    writer.writePascalString(cl.name || 'Layer', 4);

    const extraLen = writer.getOffset() - extraStart;
    writer.setUint32At(extraLenPos, extraLen);
  }

  for (const cl of compLayers) {
    writer.writeBytes(cl.r.data);
    writer.writeBytes(cl.g.data);
    writer.writeBytes(cl.b.data);
    writer.writeBytes(cl.a.data);
  }

  const layerInfoLen = writer.getOffset() - layerInfoStart;
  writer.setUint32At(layerInfoLenPos, layerInfoLen);

  const tPos = writer.getOffset() - layerSectionLenPos;
  const rem = tPos % 4;
  if (rem !== 0) {
    const pad = 4 - rem;
    for (let i = 0; i < pad; i++) writer.writeUint8(0);
  }

  writer.writeUint32(0);

  const layerSectionLen = writer.getOffset() - layerSectionStart;
  writer.setUint32At(layerSectionLenPos, layerSectionLen);

  const compositeLayer = layers[0];
  const compR = new Uint8Array(pixelCount);
  const compG = new Uint8Array(pixelCount);
  const compB = new Uint8Array(pixelCount);
  const compA = new Uint8Array(pixelCount);

  if (compositeLayer && compositeLayer.rgba) {
    for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
      compR[i] = compositeLayer.rgba[p];
      compG[i] = compositeLayer.rgba[p + 1];
      compB[i] = compositeLayer.rgba[p + 2];
      compA[i] = compositeLayer.rgba[p + 3];
    }
  }

  writer.writeUint16(0); 
  writer.writeBytes(compR);
  writer.writeBytes(compG);
  writer.writeBytes(compB);
  writer.writeBytes(compA);

  return writer.toUint8Array();
}

export function renderEyesGuideData(
  width: number,
  height: number,
  eyeContours?: Array<{ opening?: Array<[number, number]> }>,
  eyeBoxes?: Array<[number, number, number, number]>,
): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8ClampedArray(width * height * 4);

  ctx.lineWidth = Math.max(2, Math.round(width / 500));
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.75)'; 
  ctx.fillStyle = 'rgba(0, 240, 255, 0.18)';

  for (let idx = 0; idx < 2; idx++) {
    const contour = eyeContours?.[idx];
    const box = eyeBoxes?.[idx];
    if (contour?.opening && contour.opening.length >= 3) {
      ctx.beginPath();
      ctx.moveTo(contour.opening[0][0], contour.opening[0][1]);
      for (let i = 1; i < contour.opening.length; i++) {
        ctx.lineTo(contour.opening[i][0], contour.opening[i][1]);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (box) {
      ctx.strokeRect(box[0], box[1], box[2], box[3]);
    }

    const cx = box ? box[0] + box[2] * 0.5 : (contour?.opening ? contour.opening[0][0] : 0);
    const cy = box ? box[1] + box[3] * 0.5 : (contour?.opening ? contour.opening[0][1] : 0);
    const crossSize = Math.max(6, Math.round(width / 120));
    ctx.strokeStyle = 'rgba(255, 220, 0, 0.85)'; 
    ctx.beginPath();
    ctx.moveTo(cx - crossSize, cy);
    ctx.lineTo(cx + crossSize, cy);
    ctx.moveTo(cx, cy - crossSize);
    ctx.lineTo(cx, cy + crossSize);
    ctx.stroke();
  }

  return ctx.getImageData(0, 0, width, height).data;
}

export interface PsdGuideMark {
  kind: string;
  points: Array<[number, number]>;
  color?: string;
}

export function renderPsdGuidesData(
  width: number,
  height: number,
  guides: PsdGuideMark[],
): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8ClampedArray(width * height * 4);

  ctx.lineWidth = Math.max(2, Math.round(width / 500));
  const cross = (x: number, y: number, size: number) => {
    ctx.beginPath();
    ctx.moveTo(x - size, y);
    ctx.lineTo(x + size, y);
    ctx.moveTo(x, y - size);
    ctx.lineTo(x, y + size);
    ctx.stroke();
  };

  for (const guide of guides) {
    const points = Array.isArray(guide.points) ? guide.points : [];
    if (points.length === 0) continue;
    ctx.strokeStyle = guide.color || 'rgba(34, 211, 238, 0.75)';
    ctx.fillStyle = guide.color || 'rgba(34, 211, 238, 0.25)';
    if (guide.kind === 'eyeContour' || guide.kind === 'eyeLine' || guide.kind === 'mouthLine') {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      if (guide.kind === 'eyeContour') ctx.closePath();
      ctx.stroke();
    } else if (guide.kind === 'slot') {
      const [x, y] = points[0];
      const radius = Math.max(8, Math.round(width / 80));
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.stroke();
      cross(x, y, radius + Math.max(4, Math.round(width / 200)));
    } else {
      for (const [x, y] of points) {
        cross(x, y, Math.max(5, Math.round(width / 160)));
      }
    }
  }
  return ctx.getImageData(0, 0, width, height).data;
}

export function renderMouthGuideData(
  width: number,
  height: number,
  mouthLine?: { cx: number; cy: number; halfLen: number; bow: number; angle?: number },
  mouthCut?: { w?: number; h?: number },
  mouthCenter?: [number, number],
): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8ClampedArray(width * height * 4);

  ctx.lineWidth = Math.max(2, Math.round(width / 500));
  ctx.strokeStyle = 'rgba(255, 80, 180, 0.8)'; 
  ctx.fillStyle = 'rgba(255, 80, 180, 0.18)';

  if (mouthLine) {
    const { cx, cy, halfLen, bow } = mouthLine;
    const ang = mouthLine.angle || 0;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.quadraticCurveTo(0, bow, halfLen, 0);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 230, 0, 0.9)';
    ctx.beginPath();
    ctx.arc(-halfLen, 0, Math.max(3, width / 250), 0, Math.PI * 2);
    ctx.arc(halfLen, 0, Math.max(3, width / 250), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (mouthCut) {
    const mc = mouthCenter || [width * 0.5, height * 0.65];
    const mw = mouthCut.w || 60;
    const mh = mouthCut.h || 40;
    ctx.strokeRect(mc[0] - mw * 0.5, mc[1] - mh * 0.5, mw, mh);
  }

  return ctx.getImageData(0, 0, width, height).data;
}
