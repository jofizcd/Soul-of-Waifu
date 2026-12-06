
export interface AutoCropResult {
  blob: Blob;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  originalW: number;
  originalH: number;
  trimmed: boolean;
}

export function findOpaqueBounds(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  alphaThreshold = 2,
): { minX: number; minY: number; maxX: number; maxY: number; hasPixels: boolean } {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const a = data[rowOffset + x * 4 + 3];
      if (a > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const hasPixels = maxX >= minX && maxY >= minY;
  return {
    minX: hasPixels ? minX : 0,
    minY: hasPixels ? minY : 0,
    maxX: hasPixels ? maxX : width - 1,
    maxY: hasPixels ? maxY : height - 1,
    hasPixels,
  };
}

export function cropCanvasTransparent(
  sourceCanvas: HTMLCanvasElement,
  alphaThreshold = 2,
): { canvas: HTMLCanvasElement; x: number; y: number; w: number; h: number; trimmed: boolean } {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const ctx = sourceCanvas.getContext('2d');
  if (!ctx || w <= 0 || h <= 0) {
    return { canvas: sourceCanvas, x: 0, y: 0, w, h, trimmed: false };
  }

  const imgData = ctx.getImageData(0, 0, w, h);
  const bounds = findOpaqueBounds(imgData.data, w, h, alphaThreshold);

  if (!bounds.hasPixels) {
    return { canvas: sourceCanvas, x: 0, y: 0, w, h, trimmed: false };
  }

  const cropW = bounds.maxX - bounds.minX + 1;
  const cropH = bounds.maxY - bounds.minY + 1;

  if (cropW >= w * 0.98 && cropH >= h * 0.98 && bounds.minX <= 2 && bounds.minY <= 2) {
    return { canvas: sourceCanvas, x: 0, y: 0, w, h, trimmed: false };
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, cropW);
  outCanvas.height = Math.max(1, cropH);
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    return { canvas: sourceCanvas, x: 0, y: 0, w, h, trimmed: false };
  }

  outCtx.drawImage(
    sourceCanvas,
    bounds.minX,
    bounds.minY,
    cropW,
    cropH,
    0,
    0,
    cropW,
    cropH,
  );

  return {
    canvas: outCanvas,
    x: bounds.minX,
    y: bounds.minY,
    w: cropW,
    h: cropH,
    trimmed: true,
  };
}

export async function cropBlobTransparent(
  blob: Blob,
  alphaThreshold = 2,
): Promise<AutoCropResult> {
  const bmp = await createImageBitmap(blob);
  const origW = bmp.width;
  const origH = bmp.height;

  const canvas = document.createElement('canvas');
  canvas.width = origW;
  canvas.height = origH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bmp.close();
    return {
      blob,
      cropX: 0,
      cropY: 0,
      cropW: origW,
      cropH: origH,
      originalW: origW,
      originalH: origH,
      trimmed: false,
    };
  }

  ctx.drawImage(bmp, 0, 0);
  bmp.close();

  const cropped = cropCanvasTransparent(canvas, alphaThreshold);
  if (!cropped.trimmed) {
    return {
      blob,
      cropX: 0,
      cropY: 0,
      cropW: origW,
      cropH: origH,
      originalW: origW,
      originalH: origH,
      trimmed: false,
    };
  }

  const croppedBlob = await new Promise<Blob>((resolve) => {
    cropped.canvas.toBlob((b) => resolve(b || blob), 'image/png');
  });

  return {
    blob: croppedBlob,
    cropX: cropped.x,
    cropY: cropped.y,
    cropW: cropped.w,
    cropH: cropped.h,
    originalW: origW,
    originalH: origH,
    trimmed: true,
  };
}
