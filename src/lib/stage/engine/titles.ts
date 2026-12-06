import type { StageSessionState, StageTitle } from '../schema/contracts';
export const MAX_TITLES = 24;
export const MAX_TITLE_BONUS = 5;
export function grantTitle(
  session: StageSessionState,
  input: { name: string; description?: string; bonusStat?: string; bonusValue?: number; fromQuest?: string },
): StageTitle | null {
  const name = String(input?.name || '').trim().slice(0, 80);
  if (!name || !session) return null;
  if (!session.titles) session.titles = [];
  const existing = session.titles.find((t) => t.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  if (session.titles.length >= MAX_TITLES) return null;
  const bonusValue = Math.max(0, Math.min(MAX_TITLE_BONUS, Math.trunc(Number(input.bonusValue) || 0)));
  const t: StageTitle = {
    id: `title_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    description: input.description?.trim().slice(0, 200) || undefined,
    bonusStat: input.bonusStat?.trim() || undefined,
    bonusValue: bonusValue > 0 ? bonusValue : undefined,
    fromQuest: input.fromQuest?.trim().slice(0, 80) || undefined,
  };
  session.titles.push(t);
  return t;
}


export function titleCheckBonus(session: StageSessionState, statName: string): { bonus: number; sources: string[] } {
  let bonus = 0;
  const sources: string[] = [];
  const stat = String(statName || '').trim().toLowerCase();
  for (const t of session?.titles || []) {
    const v = Number(t?.bonusValue) || 0;
    if (v <= 0) continue;
    const appliesTo = String(t?.bonusStat || '').trim().toLowerCase();
    if (appliesTo && stat && appliesTo !== stat && !appliesTo.includes(stat) && !stat.includes(appliesTo)) continue;
    bonus += v;
    sources.push(t.name);
  }
  bonus = Math.max(-MAX_TITLE_BONUS, Math.min(MAX_TITLE_BONUS, bonus));
  return { bonus, sources };
}
