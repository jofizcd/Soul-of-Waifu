export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let u = 0;
  while (val >= 1024 && u < units.length - 1) {
    val /= 1024;
    u++;
  }
  return u === 0 ? `${Math.round(val)} ${units[u]}` : `${val.toFixed(2)} ${units[u]}`;
}

export function formatSpeed(bps: number): string {
  if (!Number.isFinite(bps) || bps <= 0) return '0 B/s';
  return `${formatBytes(bps)}/s`;
}

export function formatEta(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec < 0) return '';
  const s = Math.ceil(totalSec);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}





export function clipTextSafe(text: string, maxUnits: number): string {
  if (maxUnits <= 0) return '';
  if (text.length <= maxUnits) return text;
  let end = maxUnits;
  const code = text.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  return text.slice(0, end);
}


export function buildDownloadStatusText(
  downloadedBytes: number,
  totalBytes: number,
  speedBps: number,
  isRu: boolean,
): string {
  const down = formatBytes(downloadedBytes);
  const speed = formatSpeed(speedBps);
  if (totalBytes > 0) {
    const total = formatBytes(totalBytes);
    const remaining = Math.max(0, totalBytes - downloadedBytes);
    const eta = speedBps > 0 ? formatEta(remaining / speedBps) : '';
    const left = isRu ? 'осталось' : 'left';
    return eta ? `${down} / ${total} • ${speed} • ${left} ${eta}` : `${down} / ${total} • ${speed}`;
  }
  return `${down} • ${speed}`;
}

export interface BenchResultView {
  ppS: number;
  ppTest: string;
  tgS: number;
  tgTest: string;
  backend: string;
}


export function formatBenchResult(r: BenchResultView, quant: string, isRu: boolean): string {
  const pp = `${isRu ? 'Промпт' : 'PP'} ${r.ppS.toFixed(1)} t/s (${r.ppTest})`;
  const tg = `${isRu ? 'Генерация' : 'TG'} ${r.tgS.toFixed(1)} t/s (${r.tgTest})`;
  const hw = [r.backend, quant].filter(Boolean).join(' · ');
  return `⚡ ${pp} • ${tg}${hw ? ` — ${hw}` : ''}`;
}
