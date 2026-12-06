import type { InventoryItem, ItemCategory, EquipmentSlot } from '../schema/contracts';
export const EQUIP_SLOTS: readonly EquipmentSlot[] = [
  'main_hand', 'off_hand', 'head', 'armor', 'accessory', 'ring',
] as const;
const EQUIPPABLE_CATEGORIES: ReadonlySet<string> = new Set([
  'weapon', 'armor', 'tool', 'key', 'treasure', 'misc',
]);
export function isEquippableCategory(category: string | undefined): boolean {
  return EQUIPPABLE_CATEGORIES.has((category || 'misc').trim().toLowerCase());
}
export function isValidSlot(slot: unknown): slot is EquipmentSlot {
  return typeof slot === 'string' && (EQUIP_SLOTS as readonly string[]).includes(slot);
}
export function slotForCategory(category: ItemCategory | string | undefined): EquipmentSlot {
  switch ((category || 'misc').trim().toLowerCase()) {
    case 'weapon': return 'main_hand';
    case 'armor': return 'armor';
    default: return 'accessory';
  }
}
export function normalizeHeldState<T extends Pick<InventoryItem, 'category' | 'slot' | 'equipped'>>(list: T[] | undefined): T[] {
  if (!Array.isArray(list)) return [];
  const taken = new Set<string>();
  for (const item of list) {
    if (!item) continue;
    if (!item.equipped) continue;
    if (!isEquippableCategory(item.category)) {
      item.equipped = false;
      continue;
    }
    if (!isValidSlot(item.slot)) {
      item.slot = slotForCategory(item.category);
    }
    const slot = item.slot as string;
    if (taken.has(slot)) {
      item.equipped = false;
      continue;
    }
    taken.add(slot);
  }
  return list;
}
export function heldItems<T extends Pick<InventoryItem, 'category' | 'slot' | 'equipped'>>(list: T[] | undefined): T[] {
  return (list || [])
    .filter((i) => i?.equipped && isEquippableCategory(i.category))
    .map((i) => (isValidSlot(i.slot) ? i : ({ ...i, slot: slotForCategory(i.category) } as T)))
    .sort((a, b) => EQUIP_SLOTS.indexOf(a.slot as EquipmentSlot) - EQUIP_SLOTS.indexOf(b.slot as EquipmentSlot));
}
export function claimSlot<
  T extends Pick<InventoryItem, 'category' | 'slot' | 'equipped'>,
>(list: T[], item: T, slot?: EquipmentSlot): boolean {
  if (!item || !isEquippableCategory(item.category)) return false;
  const target: EquipmentSlot = (isValidSlot(slot) ? slot : undefined)
    || (isValidSlot(item.slot) ? item.slot : undefined)
    || slotForCategory(item.category);
  for (const other of list) {
    if (other !== item && other.equipped && other.slot === target) {
      other.equipped = false;
    }
  }
  item.slot = target;
  item.equipped = true;
  normalizeHeldState(list);
  return true;
}
export interface EquipmentBonus {
  stat: string;
  delta: number;
}
export const MAX_TOTAL_SOAK = 3;
export function soakFor(list: Array<Pick<InventoryItem, 'category' | 'slot' | 'equipped' | 'soak'>> | undefined): number {
  let total = 0;
  for (const item of heldItems(list)) {
    if (item.slot !== 'armor' && item.slot !== 'off_hand') continue;
    const n = Number((item as any).soak);
    if (Number.isFinite(n) && n > 0) total += Math.trunc(n);
  }
  return Math.max(0, Math.min(MAX_TOTAL_SOAK, total));
}
export function effectiveSkills(
  skills: Record<string, number> | undefined,
  list: Array<Pick<InventoryItem, 'category' | 'slot' | 'equipped'> & Record<string, any>> | undefined,
): Record<string, number> {
  const base: Record<string, number> = { ...(skills || {}) };
  for (const grant of grantsFor(list)) {
    const match = Object.keys(base).find((k) => k.toLowerCase() === grant.stat.toLowerCase());
    const key = match || grant.stat;
    const current = Number(base[key]);
    const next = (Number.isFinite(current) ? current : 0) + grant.delta;
    base[key] = Number.isFinite(next) ? next : 0;
  }
  return base;
}
export function damageProfile(list: Array<Pick<InventoryItem, 'name' | 'category' | 'slot' | 'equipped'> & Record<string, any>> | undefined): string[] {
  const out: string[] = [];
  for (const item of heldItems(list)) {
    const d = typeof (item as any).damage === 'string' ? (item as any).damage.trim() : '';
    if (d && item.slot !== 'off_hand') out.push(`${item.name}: ${d.slice(0, 40)}`);
  }
  return out;
}

const GRANT_RE = /^\s*(.+?)\s*([+-])\s*(\d{1,2})\s*$/;


export function parseItemGrant(raw: unknown): EquipmentBonus | null {
  if (typeof raw !== 'string') return null;
  const m = raw.trim().match(GRANT_RE);
  if (!m) return null;
  const stat = m[1].replace(/^[\s:>=-]+|[\s:.-]+$/g, '').trim();
  const delta = (m[2] === '-' ? -1 : 1) * Math.max(0, Math.min(20, parseInt(m[3], 10)));
  if (!stat || !Number.isFinite(delta)) return null;
  return { stat, delta };
}


export const MAX_EQUIPMENT_BONUS = 3;

export function grantsFor(list: Array<Pick<InventoryItem, 'category' | 'slot' | 'equipped'>> & Record<string, any>[] | undefined): EquipmentBonus[] {
  const byStat = new Map<string, EquipmentBonus>();
  const cap = (delta: number) => Math.max(-MAX_EQUIPMENT_BONUS, Math.min(MAX_EQUIPMENT_BONUS, delta));
  for (const item of heldItems(list)) {
    const parsed = parseItemGrant((item as any).grants);
    if (!parsed) continue;
    const key = parsed.stat.toLowerCase();
    const prev = byStat.get(key);
    if (!prev) {
      byStat.set(key, { stat: parsed.stat, delta: cap(parsed.delta) });
      continue;
    }
    byStat.set(key, { stat: prev.stat, delta: cap(prev.delta + parsed.delta) });
  }
  return [...byStat.values()];
}
