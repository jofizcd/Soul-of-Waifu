import type { DiceRollResult } from '../../utils/chat-parsers';
import type { RollRecord, StageDifficulty, StageRuleset, CheckOutcomeKind } from '../schema/contracts';
import { difficultyLadder } from '../schema/constants';
let testSeedGenerator: (() => number) | null = null;
export function setTestRandomSeed(fn: (() => number) | null) {
  testSeedGenerator = fn;
}
export function getRandomInt(min: number, max: number): number {
  if (min > max) [min, max] = [max, min];
  if (testSeedGenerator) {
    const val = testSeedGenerator();
    return Math.floor(val * (max - min + 1)) + min;
  }
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const range = max - min + 1;
    const maxUint32 = 0xffffffff;
    const limit = maxUint32 - (maxUint32 % range);
    const arr = new Uint32Array(1);
    let rand = 0;
    do {
      crypto.getRandomValues(arr);
      rand = arr[0];
    } while (rand >= limit);
    return min + (rand % range);
  }
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
const DC_MIN = 2;
const DC_MAX = 30;
export function resolveDcFromDifficulty(
  difficulty: StageDifficulty = 'normal',
  dcWord?: 'easy' | 'normal' | 'hard',
  explicitDc?: number,
): number {
  const ladder = difficultyLadder(difficulty);
  if (typeof explicitDc === 'number' && Number.isFinite(explicitDc) && explicitDc >= 1 && explicitDc <= 40) {
    return Math.max(DC_MIN, Math.min(DC_MAX, Math.round(explicitDc)));
  }
  if (dcWord === 'easy') return ladder[0];
  if (dcWord === 'hard') return ladder[2];
  return ladder[1];
}
export type CheckOutcome = CheckOutcomeKind;
export interface RulesetCheckRequest {
  ruleset?: StageRuleset;
  statValue?: number;
  dc?: number;
  modifier?: number;
  difficulty?: StageDifficulty;
  statName?: string;
  label?: string;
}
export interface RulesetCheckResult {
  record: RollRecord;
  outcome: CheckOutcome;
  narration: string;
  diceFree: boolean;
}
const D100_FALLBACK_TARGETS: Record<string, number> = {
  trivial: 50,
  easy: 65,
  moderate: 75,
  hard: 85,
  extreme: 95,
};
function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}
function makeRecord(
  formula: string,
  dice: number,
  extra: number,
  statName: string | undefined,
  label: string | undefined,
  success: boolean,
  isCritSuccess = false,
  isCritFail = false,
): RollRecord {
  return {
    id: `roll_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    formula,
    statName,
    statBonus: extra,
    diceRoll: dice,
    total: dice + extra,
    success,
    isCritSuccess,
    isCritFail,
    label,
  };
}


export function resolveRulesetCheck(req: RulesetCheckRequest): RulesetCheckResult {
  const ruleset: StageRuleset = req.ruleset || 'd20';
  const modifier = clampInt(req.modifier, -10, 10, 0);
  const statName = req.statName;
  const label = req.label || (statName ? `${statName} Check` : 'Check');

  if (ruleset === 'narrative') {
    return {
      record: makeRecord('narrative', 0, 0, statName, label, true),
      outcome: 'strong',
      narration: `${label}: narrative ruleset — no dice. Resolve narratively and state the outcome in prose.`,
      diceFree: true,
    };
  }

  if (ruleset === 'pbta') {
    const a = getRandomInt(1, 6);
    const b = getRandomInt(1, 6);
    const sum = a + b;
    const bandShift = clampInt(req.statValue, -2, 2, 0) + modifier;
    let outcome: CheckOutcome = sum >= 10 ? 'strong' : sum >= 7 ? 'weak' : 'failure';
    for (let i = 0; i < Math.abs(bandShift); i++) {
      if (bandShift > 0) outcome = outcome === 'failure' ? 'weak' : 'strong';
      else outcome = outcome === 'strong' ? 'weak' : 'failure';
    }
    return {
      record: { ...makeRecord('2d6', sum, bandShift, statName, label, outcome !== 'failure'), total: sum },
      outcome,
      narration:
        `${label}: 2d6 = ${a}+${b} = ${sum}` +
        `${bandShift ? ` (${bandShift > 0 ? '+' : ''}${bandShift} band shift)` : ''} → ` +
        `${outcome === 'strong' ? 'full success' : outcome === 'weak' ? 'mixed success — the GM must impose a complication, cost or compromise' : 'failure — the GM makes a move and advances a threat'}.`,
      diceFree: false,
    };
  }

  if (ruleset === 'd100') {
    const difficulty = (req.difficulty || 'normal').toLowerCase();
    const difficultyMod = difficulty === 'easy' ? 10 : difficulty === 'hard' ? -10 : difficulty === 'deadly' ? -20 : 0;
    const hasSkill = Number.isFinite(req.statValue ?? NaN) && (req.statValue as number) > 0;
    const baseTarget = hasSkill
      ? clampInt(req.statValue as number, 1, 100, D100_FALLBACK_TARGETS[difficulty] ?? 75)
      : (D100_FALLBACK_TARGETS[difficulty] ?? 75);
    const target = clampInt(baseTarget + difficultyMod, 1, 100, 75);
    const roll = getRandomInt(1, 100);
    const extremeAt = Math.max(1, Math.floor(target / 5));
    const outcome: CheckOutcome =
      roll >= 96 ? 'fumble' : roll <= extremeAt ? 'extreme' : roll <= target ? 'strong' : 'failure';
    return {
      record: makeRecord('1d100', roll, 0, statName, label, outcome === 'strong' || outcome === 'extreme'),
      outcome,
      narration:
        `${label}: d100 = ${roll} vs skill ${target} (extreme at ${extremeAt}) → ` +
        `${outcome === 'fumble' ? 'fumble' : outcome === 'extreme' ? 'extreme success' : outcome === 'strong' ? 'success' : 'failure'}.`,
      diceFree: false,
    };
  }

  const statBonus = clampInt(req.statValue, -20, 20, 0);
  const dc = clampInt(req.dc, DC_MIN, DC_MAX, difficultyLadder(req.difficulty)[1]);
  const d20 = getRandomInt(1, 20);
  const total = d20 + statBonus + modifier;
  const isNat20 = d20 === 20;
  const isNat1 = d20 === 1;
  const outcome: CheckOutcome = isNat20 ? 'extreme' : isNat1 ? 'fumble' : total >= dc ? 'strong' : 'failure';
  const shownBonus = statBonus + modifier;
  const formula = `1d20${shownBonus ? (shownBonus > 0 ? `+${shownBonus}` : `${shownBonus}`) : ''}`;
  return {
    record: {
      ...makeRecord(formula, d20, shownBonus, statName, label, outcome === 'strong' || outcome === 'extreme', isNat20, isNat1),
      dc,
      total,
    },
    outcome,
    narration:
      `${label}: ${formula} = ${d20}${statBonus ? (statBonus > 0 ? ` + ${statBonus}` : ` - ${-statBonus}`) : ''}` +
      `${modifier ? ` ${modifier > 0 ? '+' : '-'} ${Math.abs(modifier)} (situational)` : ''} = ${total} vs DC ${dc} → ` +
      `${isNat20 ? 'natural 20 — critical triumph' : isNat1 ? 'natural 1 — critical fumble' : outcome === 'strong' ? 'success' : 'failure'}.`,
    diceFree: false,
  };
}


export function rollRecordToResult(record: RollRecord): DiceRollResult {
  const lbl = record.label || (record.statName ? `${statNameLabel(record.statName)} Check` : 'Check');
  const isPool = /^\d*d\d+$/.test(record.formula) && !record.formula.includes('+') && !record.formula.includes('-');
  const is2d6Band = record.formula === '2d6';
  const math = is2d6Band
    ? `🎲 ${lbl}: 2d6 = ${record.total}${record.statBonus ? ` (band ${record.statBonus > 0 ? '+' : ''}${record.statBonus})` : ''}`
    : isPool
      ? `🎲 ${lbl}: ${record.formula} = ${record.total}`
      : `🎲 ${lbl}: [${record.diceRoll}] ${record.statBonus >= 0 ? '+' : '-'} ${Math.abs(record.statBonus)} = ${record.total}`;
  return {
    label: lbl,
    notation: record.formula,
    rolls: [record.diceRoll],
    modifier: record.statBonus,
    total: record.total,
    dc: record.dc,
    success: record.success,
    is_critical_success: record.isCritSuccess,
    is_critical_failure: record.isCritFail,
    outcome: record.outcome,
    formatted_text: `${math}${record.dc !== undefined ? ` vs DC ${record.dc}` : ''}`,
  };
}

function statNameLabel(statName?: string): string {
  if (!statName) return 'Check';
  return statName.charAt(0).toUpperCase() + statName.slice(1);
}
