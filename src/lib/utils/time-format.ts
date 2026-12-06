







export function normalizeEpochMs(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  const ms = n < 1_000_000_000_000 ? n * 1000 : n;
  return Number.isFinite(ms) ? ms : null;
}


export function formatLocalStamp(value: unknown): string {
  const ms = normalizeEpochMs(value);
  if (ms === null) return '';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  const p = (v: number): string => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}


export function formatHoursValue(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}


export function hoursBetween(later: unknown, earlier: unknown): number {
  const a = normalizeEpochMs(later);
  const b = normalizeEpochMs(earlier);
  if (a === null || b === null || a <= b) return 0;
  return (a - b) / 3_600_000;
}


export function daysBetween(later: unknown, earlier: unknown): number {
  const a = normalizeEpochMs(later);
  const b = normalizeEpochMs(earlier);
  if (a === null || b === null || a <= b) return 0;
  return (a - b) / 86_400_000;
}


export function formatWeekday(date: Date, localeTag: string): string {
  try {
    return date.toLocaleDateString(localeTag, { weekday: 'long' });
  } catch {
    return date.toLocaleDateString(undefined, { weekday: 'long' });
  }
}


export function formatUtcOffset(date: Date): string {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${hh}:${mm}`;
}
