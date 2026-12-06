import type { StageSessionState } from '../schema/contracts';
export type TensionBand = 'calm' | 'rising' | 'high' | 'critical';
export interface TensionReport {
  level: number;
  band: TensionBand;
  drivers: string[];
  turnsSinceCrisis: number | null;
  resting: boolean;
}
const SEVERE_RE = /(poison|bleed|burn|stun|terr|dying|unconscious|curse|blind|frozen|choke|wound|corrupt)/i;
const RELIEF_FRESH_TURNS = 2;
const RELIEF_FADED_TURNS = 4;
export function computeTension(session: StageSessionState): TensionReport {
  const turn = session?.turnNumber ?? 0;
  const drivers: string[] = [];
  const r = session?.resources || ({} as any);
  const heroMax = Number(r.maxHp ?? 20) || 20;
  const heroHp = Math.max(0, Math.min(heroMax, Number(r.hp ?? heroMax)));
  const heroFrac = heroMax > 0 ? heroHp / heroMax : 1;
  let worstAllyFrac = 1;
  let allyCount = 0;
  for (const a of Object.values(session?.actors || {})) {
    if (!a || a.down || a.left) continue;
    const m = Number(a.maxHp ?? 20) || 20;
    const hp = Math.max(0, Math.min(m, Number(a.hp ?? m)));
    worstAllyFrac = Math.min(worstAllyFrac, m > 0 ? hp / m : 1);
    allyCount++;
  }
  let maxClockFill = 0;
  let hottestClock = '';
  for (const c of session?.activeClocks || []) {
    if (!c || c.is_active === false || c.hidden) continue;
    const segs = Number(c.segments || 0);
    if (segs <= 0) continue;
    const fill = Math.max(0, Math.min(1, Number(c.filled || 0) / segs));
    if (fill > maxClockFill) {
      maxClockFill = fill;
      hottestClock = c.name || '';
    }
  }
  let severe = 0;
  for (const s of session?.playerStatuses || []) {
    if (s && SEVERE_RE.test(s.name || '')) severe++;
  }
  for (const a of Object.values(session?.actors || {})) {
    if (!a || a.down) continue;
    for (const s of a.statuses || []) {
      if (s && SEVERE_RE.test(s.name || '')) severe++;
    }
  }
  severe = Math.min(severe, 2);
  let level =
    35 * (1 - heroFrac) +
    (allyCount > 0 ? 15 * (1 - worstAllyFrac) : 0) +
    30 * maxClockFill +
    10 * severe;
  if (heroFrac < 1) drivers.push(`Hero HP ${heroHp}/${heroMax}`);
  if (allyCount > 0 && worstAllyFrac < 1) drivers.push(`worst ally at ${Math.round(worstAllyFrac * 100)}% HP`);
  if (maxClockFill > 0) drivers.push(`clock '${hottestClock}' ${Math.round(maxClockFill * 100)}% filled`);
  if (severe > 0) drivers.push(`${severe} severe affliction(s)`);

  const last = typeof session?.lastCrisisResolvedTurn === 'number' ? session.lastCrisisResolvedTurn : null;
  const turnsSinceCrisis = last == null ? null : Math.max(0, turn - last);
  if (turnsSinceCrisis != null && turnsSinceCrisis <= RELIEF_FRESH_TURNS) {
    level -= 50;
    drivers.push(`crisis resolved ${turnsSinceCrisis} turn(s) ago (victory cooldown)`);
  } else if (turnsSinceCrisis != null && turnsSinceCrisis <= RELIEF_FADED_TURNS) {
    level -= 25;
    drivers.push(`crisis resolved ${turnsSinceCrisis} turn(s) ago`);
  }

  let resting = false;
  const ledger = session?.ledger || [];
  for (let i = ledger.length - 1; i >= Math.max(0, ledger.length - 8); i--) {
    const e: any = ledger[i];
    if (!e || e.kind !== 'rest') continue;
    const age = turn - Number(e.turn ?? turn);
    if (age <= 1) {
      resting = true;
      level -= 30;
      drivers.push('rest in progress');
      break;
    } else if (age <= 3) {
      level -= 15;
      drivers.push(`rested ${age} turn(s) ago`);
      break;
    }
  }

  const liveThreats = (session?.threats || []).filter((t) => t && t.hp > 0);
  if (liveThreats.length > 0) {
    level += Math.min(40, liveThreats.length * 15);
    drivers.push(`${liveThreats.length} active enemy threat(s) facing the party`);
  }

  level = Math.max(0, Math.min(100, Math.round(level)));
  const band: TensionBand = level < 25 ? 'calm' : level < 55 ? 'rising' : level < 80 ? 'high' : 'critical';
  if (drivers.length === 0) drivers.push('no active threats, party healthy');

  return { level, band, drivers, turnsSinceCrisis, resting };
}







export function applyRestTurn(session: StageSessionState): string {
  if (!session) return 'rested';
  const healed: string[] = [];

  const r = session.resources || ({} as any);
  const heroMax = Number(r.maxHp ?? 20) || 20;
  const heroHp = Math.max(0, Math.min(heroMax, Number(r.hp ?? heroMax)));
  if (heroHp < heroMax) {
    const gain = Math.max(1, Math.round(heroMax * 0.25));
    r.hp = Math.min(heroMax, heroHp + gain);
    healed.push(`hero +${Math.min(gain, heroMax - heroHp)} HP`);
  }

  for (const a of Object.values(session.actors || {})) {
    if (!a || a.down || a.left) continue;
    const m = Number(a.maxHp ?? 20) || 20;
    const hp = Math.max(0, Math.min(m, Number(a.hp ?? m)));
    if (hp < m) {
      const gain = Math.max(1, Math.round(m * 0.25));
      a.hp = Math.min(m, hp + gain);
      healed.push(`${a.displayName || 'ally'} +${Math.min(gain, m - hp)} HP`);
    }
  }

  const summary = healed.length > 0 ? healed.join(', ') : 'no wounds to tend';
  const entry = {
    id: `rest_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    turn: session.turnNumber ?? 0,
    kind: 'rest',
    text: `Party rested (${summary}); clocks held.`,
  };
  session.ledger = [...(session.ledger || []), entry as any].slice(-60);
  return summary;
}




export function rhythmDirective(t: TensionReport): string {
  switch (t.band) {
    case 'calm':
      return 'RHYTHM: BREATHE. This is a valley (max 2 turns after a resolved crisis) — no new threats, no ambushes, no ticking clocks advancing for drama, no replacement enemies. You MUST still move the story: stage exactly ONE quiet hook this turn (pick one: a distant environmental trace / rumor or clue pointing to an open quest / useful find / sensory detail) AND name one visible exit or next step (where the party could go next). Offer quiet/downtime/rest choices (camp, talk things over, tend wounds, scout the next step, tie loose ends). Let consequences of past victories land. A valley with no hook and no exit is a pacing bug — never output pure stillness.';
    case 'rising':
      return 'RHYTHM: STEADY. Advance existing threads; telegraph any new danger at least one turn before it lands (a distant howl, a warned-about patrol, a clock that starts ticking). No ambushes out of nowhere. Every calm turn must end with a visible thread forward: an open quest, a ticking clock, or a scouted exit.';
    case 'high':
      return 'RHYTHM: PRESS. Existing perils may escalate, but open NO new fronts: no new clocks, no new hostile moves, no new trials.';
    case 'critical':
      return 'RHYTHM: SURVIVE. All focus on the immediate peril; survival, triage, and retreat options first. Nothing else matters until the party is out.';
  }
}
