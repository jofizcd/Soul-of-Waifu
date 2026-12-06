export async function decodeImage(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    return await createImageBitmap(blob);
  }
}
export function closeBitmap(bmp: ImageBitmap | null | undefined): void {
  if (!bmp) return;
  try {
    bmp.close();
  } catch {}
}
export function closeBitmaps(map: Map<string, ImageBitmap> | null | undefined): void {
  if (!map) return;
  for (const b of map.values()) closeBitmap(b);
  map.clear();
}
