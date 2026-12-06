import type { LorebookEntry } from '../types/contracts';

export function sortLorebookEntriesByPriority(list: LorebookEntry[]): LorebookEntry[] {
  return [...list].sort((a, b) => {
    const ao = typeof a.order === 'number' && Number.isFinite(a.order) ? a.order : 100;
    const bo = typeof b.order === 'number' && Number.isFinite(b.order) ? b.order : 100;
    return bo - ao;
  });
}

export function normalizeLorebookOrder(list: LorebookEntry[]): LorebookEntry[] {
  const total = list.length;
  return list.map((entry, index) => ({ ...entry, order: (total - index) * 10 }));
}

export function moveLorebookEntry(
  list: LorebookEntry[],
  dragUid: number,
  targetUid: number,
): LorebookEntry[] | null {
  if (!Number.isFinite(dragUid) || !Number.isFinite(targetUid) || dragUid === targetUid) {
    return null;
  }
  const from = list.findIndex((entry) => entry.uid === dragUid);
  const to = list.findIndex((entry) => entry.uid === targetUid);
  if (from < 0 || to < 0) return null;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  if (!moved) return null;
  next.splice(to, 0, moved);
  return normalizeLorebookOrder(next);
}
