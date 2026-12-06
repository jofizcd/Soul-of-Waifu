export type TokenCounter = (text: string) => number;
export interface TurnMeta {
  role: 'user' | 'assistant';
  content: string;
  seq?: number;
}
export interface HistoryPlanOptions {
  budgetTokens: number;
  counter: TokenCounter;
  coveredSeq?: number;
  keepVerbatim?: number;
}
export interface HistoryPlan {
  kept: TurnMeta[];
  droppedByCoverage: number;
  droppedByBudget: number;
  tokens: number;
  truncated: boolean;
  coverageApplied: boolean;
}
function isCovered(turn: TurnMeta, coveredSeq: number): boolean {
  if (coveredSeq <= 0) return false;
  if (typeof turn.seq !== 'number' || !Number.isFinite(turn.seq) || turn.seq <= 0) return false;
  return turn.seq <= coveredSeq;
}
export function planHistory(turns: TurnMeta[], opts: HistoryPlanOptions): HistoryPlan {
  const { budgetTokens, counter } = opts;
  const coveredSeq = opts.coveredSeq ?? 0;
  const keepVerbatim = Math.max(0, opts.keepVerbatim ?? 0);
  const usable = (turns || []).filter((t) => t && typeof t.content === 'string' && t.content.trim().length > 0);
  if (usable.length === 0) {
    return {
      kept: [],
      droppedByCoverage: 0,
      droppedByBudget: 0,
      tokens: 0,
      truncated: false,
      coverageApplied: false,
    };
  }
  const covered: TurnMeta[] = [];
  const fresh: TurnMeta[] = [];
  for (const t of usable) {
    if (isCovered(t, coveredSeq)) covered.push(t);
    else fresh.push(t);
  }
  const coveredBySeq = [...covered].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  const keepCovered = keepVerbatim > 0 ? coveredBySeq.slice(-keepVerbatim) : [];
  const keepCoveredSet = new Set(keepCovered);
  const candidates = [...keepCovered, ...fresh];
  const kept: TurnMeta[] = [];
  const keptSet = new Set<TurnMeta>();
  let used = 0;
  for (let i = candidates.length - 1; i >= 0; i--) {
    const turn = candidates[i];
    const tokens = counter(turn.content);
    if (used + tokens > budgetTokens) break;
    used += tokens;
    kept.unshift(turn);
    keptSet.add(turn);
  }
  let droppedByCoverage = 0;
  let droppedByBudget = 0;
  for (const t of covered) {
    if (keptSet.has(t)) continue;
    if (keepCoveredSet.has(t)) droppedByBudget++;
    else droppedByCoverage++;
  }
  for (const t of fresh) {
    if (keptSet.has(t)) continue;
    droppedByBudget++;
  }
  const truncated = droppedByCoverage + droppedByBudget > 0;
  return {
    kept,
    droppedByCoverage,
    droppedByBudget,
    tokens: used,
    truncated,
    coverageApplied: droppedByCoverage > 0,
  };
}
