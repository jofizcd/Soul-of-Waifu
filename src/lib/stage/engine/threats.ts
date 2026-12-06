import type { StageSessionState, StageThreat } from '../schema/contracts';
export const MAX_THREATS = 6;
function cleanName(name: string): string {
  return String(name || '').trim().slice(0, 80);
}
export function liveThreats(session: StageSessionState): StageThreat[] {
  return (session.threats || []).filter((t) => t && Number(t.hp) > 0);
}
export function normalizeThreatList(list: unknown): StageThreat[] {
  if (!Array.isArray(list)) return [];
  const out: StageThreat[] = [];
  const seen = new Set<string>();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const t = raw as Partial<StageThreat>;
    const name = cleanName(String(t.name || ''));
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const maxHp = Math.max(1, Math.min(999, Math.trunc(Number(t.maxHp) || Number(t.hp) || 10)));
    const hp = Math.max(0, Math.min(maxHp, Math.trunc(Number(t.hp) || 0)));
    out.push({
      id: typeof t.id === 'string' && t.id.trim() ? t.id.trim() : `threat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      hp,
      maxHp,
      note: typeof t.note === 'string' && t.note.trim() ? t.note.trim().slice(0, 160) : undefined,
      statuses: Array.isArray(t.statuses)
        ? t.statuses.filter((s) => s && typeof s.name === 'string' && s.name.trim()).map((s) => ({ name: s.name.trim().slice(0, 40), turns: typeof s.turns === 'number' ? Math.max(0, Math.trunc(s.turns)) : null }))
        : undefined,
    });
    if (out.length >= MAX_THREATS) break;
  }
  return out;
}

export function findThreat(session: StageSessionState, name: string): StageThreat | null {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return null;
  const list = session.threats || [];
  const exact = list.find((t) => t.name.toLowerCase() === key);
  if (exact) return exact;
  const partial = list.filter((t) => {
    const name = t.name.toLowerCase();
    return name.includes(key) || key.includes(name);
  });
  return partial.length === 1 ? partial[0] : null;
}


export function spawnThreat(
  session: StageSessionState,
  name: string,
  hp = 10,
  note?: string,
): StageThreat | null {
  const clean = cleanName(name);
  if (!clean || !session) return null;
  if (!session.threats) session.threats = [];
  const existing = findThreat(session, clean);
  if (existing) {
    const add = Math.max(1, Math.min(999, Math.trunc(Number(hp) || 0)));
    existing.maxHp = Math.max(existing.maxHp, existing.hp + add);
    existing.hp = Math.min(existing.maxHp, existing.hp + add);
    if (note && note.trim()) existing.note = note.trim().slice(0, 160);
    return existing;
  }
  if (liveThreats(session).length >= MAX_THREATS) return null;
  const maxHp = Math.max(1, Math.min(999, Math.trunc(Number(hp) || 10)));
  const t: StageThreat = {
    id: `threat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: clean,
    hp: maxHp,
    maxHp,
    note: note && note.trim() ? note.trim().slice(0, 160) : undefined,
  };
  session.threats.push(t);
  return t;
}


export function strikeThreat(
  session: StageSessionState,
  name: string,
  damage: number,
): { threat: StageThreat | null; defeated: boolean } {
  const t = findThreat(session, name);
  if (!t || t.hp <= 0) return { threat: null, defeated: false };
  const dmg = Math.max(0, Math.trunc(Number(damage) || 0));
  t.hp = Math.max(0, t.hp - dmg);
  return { threat: t, defeated: t.hp <= 0 };
}


export function fellThreat(session: StageSessionState, name: string): StageThreat | null {
  const t = findThreat(session, name);
  if (!t) return null;
  session.threats = (session.threats || []).filter((x) => x !== t);
  return t;
}

export function tickThreatStatuses(session: StageSessionState): void {
  for (const t of session.threats || []) {
    if (!t.statuses) continue;
    for (let i = t.statuses.length - 1; i >= 0; i--) {
      const s = t.statuses[i];
      if (typeof s.turns === 'number') {
        s.turns -= 1;
        if (s.turns <= 0) t.statuses.splice(i, 1);
      }
    }
  }
}
