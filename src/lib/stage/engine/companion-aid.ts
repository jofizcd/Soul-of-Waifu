import type { StageSessionState, InventoryItem } from '../schema/contracts';
import { parseItemEffect, isItemGateLocked, evaluateCondition, itemMayCarryEffect } from './manual';
export const AID_HP_RATIO = 0.35;
export const AID_MIN_USEFUL = 1;
export interface CompanionAid {
  characterId: string;
  name: string;
  hp: number;
  maxHp: number;
  ratio: number;
  item: InventoryItem;
  sourceOwner: string;
  amount: number;
  critical: boolean;
}
function scoreAidItem(
  session: StageSessionState,
  item: InventoryItem | undefined | null,
  targetId: string,
): { amount: number } | null {
  if (!item) return null;
  const parsed = parseItemEffect(item.useEffect);
  if (!parsed || parsed.verb !== 'heal') return null;
  if (!itemMayCarryEffect(item.category, parsed.verb)) return null;
  if (parsed.amount < AID_MIN_USEFUL) return null;
  if (typeof item.charges === 'number' && item.charges <= 0) return null;
  if (isItemGateLocked(session, item)) return null;
  if (!evaluateCondition(session, parsed.condition ?? null, targetId)) return null;
  return { amount: parsed.amount };
}
export function companionAidHints(session: StageSessionState): CompanionAid[] {
  const hints: CompanionAid[] = [];
  const heroStock = session.playerInventory || [];
  for (const [characterId, actor] of Object.entries(session.actors || {})) {
    if (!actor) continue;
    if (actor.down) continue;
    const maxHp = Number(actor.maxHp ?? 0);
    const hp = Number(actor.hp ?? 0);
    if (!Number.isFinite(maxHp) || maxHp <= 0) continue;
    if (hp <= 0) continue;
    const ratio = hp / maxHp;
    if (ratio > AID_HP_RATIO) continue;
    let best: CompanionAid | null = null;
    const consider = (item: InventoryItem | undefined | null, sourceOwner: string) => {
      const scored = scoreAidItem(session, item, characterId);
      if (!scored || !item) return;
      if (!best || scored.amount > best.amount) {
        best = {
          characterId,
          name: actor.displayName || 'Companion',
          hp,
          maxHp,
          ratio,
          item,
          sourceOwner,
          amount: scored.amount,
          critical: hp + scored.amount < maxHp,
        };
      }
    };
    for (const item of actor.inventory || []) consider(item, characterId);
    for (const item of heroStock) consider(item, 'hero');
    if (best) hints.push(best);
  }
  return hints;
}
export function renderCompanionAid(hints: CompanionAid[]): string {
  if (hints.length === 0) return '';
  const lines = hints.map((h) => {
    const dir = h.critical
      ? `one dose will not save them — ${h.name} is in real danger`
      : `one dose is enough`;
    const src = h.sourceOwner === 'hero' ? 'the hero can hand over' : `${h.name} is carrying`;
    return `- ${h.name} is hurt (${h.hp}/${h.maxHp}) and ${src} ${h.item.name} (heal ${h.amount}); ${dir}. Let them reach for it, or make the party spend something to get it.`;
  });
  return `### Companions in need:\n${lines.join('\n')}`;
}
