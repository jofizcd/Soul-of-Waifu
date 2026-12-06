export const MAX_SPLIT_DEVICES = 16;
export function validateTensorSplit(raw: string): string | null {
  const parts = (raw || '').split(/[,\s]+/).filter((s) => s.length > 0);
  if (parts.length === 0 || parts.length > MAX_SPLIT_DEVICES) return null;
  const nums: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isFinite(n) || n <= 0) return null;
    nums.push(n);
  }
  if (nums.length === 0) return null;
  return nums.map((n) => String(n)).join(',');
}
export function evenTensorSplit(deviceCount: number): string {
  const n = Math.floor(deviceCount);
  if (n < 2 || n > MAX_SPLIT_DEVICES) return '';
  const share = 100 / n;
  const rounded = Math.round(share * 10) / 10;
  return Array(n).fill(String(rounded)).join(',');
}
export function formatGpuLabel(index: number, name: string, vramGb: number): string {
  const vram = vramGb > 0 ? ` (${vramGb} GB)` : '';
  return `GPU ${index} — ${name}${vram}`;
}
