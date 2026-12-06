import type {
  StageFaction,
  FactionStanding,
  InterFactionDiplomacy,
  StageSessionState,
  StageFactionLedgerEntry,
  WorldZoneNode,
  ZoneAlertLevel,
} from '../schema/contracts';
import {
  FACTION_REPUTATION_MIN,
  FACTION_REPUTATION_MAX,
  MAX_FACTIONS_LIMIT,
  MAX_FACTION_LEDGER_LIMIT,
} from '../schema/constants';
import { fuzzyFindName } from '../../utils/stage-tags';
export function getFactionStanding(reputation: number): FactionStanding {
  const r = Math.max(FACTION_REPUTATION_MIN, Math.min(FACTION_REPUTATION_MAX, Math.round(reputation)));
  if (r <= -50) return 'hostile';
  if (r <= -15) return 'unfriendly';
  if (r <= 24) return 'neutral';
  if (r <= 64) return 'friendly';
  return 'allied';
}
const STANDING_RANKS: Record<FactionStanding, number> = {
  hostile: 0,
  unfriendly: 1,
  neutral: 2,
  friendly: 3,
  allied: 4,
};
export function standingRank(standing: FactionStanding): number {
  return STANDING_RANKS[standing] ?? 2;
}
export function isStandingAtLeast(current: FactionStanding, required: FactionStanding): boolean {
  return standingRank(current) >= standingRank(required);
}
export const MAX_FACTION_CHECK_BONUS = 3;
const STANDING_CHECK_BONUS: Record<FactionStanding, number> = {
  hostile: -2,
  unfriendly: -1,
  neutral: 0,
  friendly: 1,
  allied: 2,
};
export function factionCheckBonus(
  session: StageSessionState,
  scene?: { factions?: StageFaction[] } | null,
  context?: string,
): { bonus: number; sources: string[] } {
  const haystack = String(context || '').trim().toLowerCase();
  if (!haystack) return { bonus: 0, sources: [] };
  let bonus = 0;
  const sources: string[] = [];
  const factions = (session as any)?.factions || scene?.factions || [];
  for (const f of factions as StageFaction[]) {
    if (!f) continue;
    const name = f.name.trim().toLowerCase();
    const id = f.id.trim().toLowerCase();
    if (!(name && haystack.includes(name)) && !(id && haystack.includes(id))) continue;
    const standing = getFactionStanding(Number(f.reputation) || 0);
    const b = STANDING_CHECK_BONUS[standing] ?? 0;
    if (b === 0) continue;
    bonus += b;
    sources.push(`${f.name} (${standing} ${b > 0 ? '+' : ''}${b})`);
  }
  bonus = Math.max(-MAX_FACTION_CHECK_BONUS, Math.min(MAX_FACTION_CHECK_BONUS, bonus));
  return { bonus, sources };
}

export function getFactionByIdOrName(
  factionsOrSession: StageFaction[] | StageSessionState | undefined | null,
  idOrName: string,
): StageFaction | null {
  if (!idOrName) return null;
  const list: StageFaction[] = Array.isArray(factionsOrSession)
    ? factionsOrSession
    : (factionsOrSession as StageSessionState)?.factions || [];
  if (list.length === 0) return null;

  const target = idOrName.trim().toLowerCase();

  const hitId = list.find((f) => f.id.toLowerCase() === target);
  if (hitId) return hitId;


  const hitName = list.find((f) => f.name.toLowerCase() === target);
  if (hitName) return hitName;


  const { name: fuzzyHit } = fuzzyFindName(
    idOrName,
    list.map((f) => f.name),
  );
  if (fuzzyHit) {
    return list.find((f) => f.name === fuzzyHit) || null;
  }

  return null;
}

export function applyFactionDelta(
  session: StageSessionState,
  factionIdOrName: string,
  delta: number,
  reason = 'Narrative consequence',
  visitedFactionIds: Set<string> = new Set(),
): { faction: StageFaction; delta: number; prevRep: number; newRep: number } | null {
  if (!session || !factionIdOrName || !Number.isFinite(delta) || delta === 0) return null;
  if (!session.factions) session.factions = [];

  let faction = getFactionByIdOrName(session, factionIdOrName);
  if (!faction) {
    const cleanName = factionIdOrName.trim();
    if (!cleanName) return null;
    if (session.factions.length >= MAX_FACTIONS_LIMIT) return null;

    faction = {
      id: `fac_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      reputation: 0,
      standing: 'neutral',
    };
    session.factions.push(faction);
  }

  if (visitedFactionIds.has(faction.id)) return null;
  visitedFactionIds.add(faction.id);

  const prevRep = faction.reputation ?? 0;
  const newRep = Math.max(
    FACTION_REPUTATION_MIN,
    Math.min(FACTION_REPUTATION_MAX, Math.round(prevRep + delta)),
  );
  faction.reputation = newRep;
  faction.standing = getFactionStanding(newRep);

  const entry: StageFactionLedgerEntry = {
    id: `facled_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    turn: session.turnNumber || 0,
    factionId: faction.id,
    factionName: faction.name,
    delta: newRep - prevRep,
    newReputation: newRep,
    reason: String(reason || '').trim().slice(0, 160),
  };

  if (!session.factionLedger) session.factionLedger = [];
  session.factionLedger.push(entry);
  if (session.factionLedger.length > MAX_FACTION_LEDGER_LIMIT) {
    session.factionLedger.splice(0, session.factionLedger.length - MAX_FACTION_LEDGER_LIMIT);
  }


  if (faction.relations && Math.abs(delta) >= 2) {
    for (const [targetId, rel] of Object.entries(faction.relations)) {
      if (visitedFactionIds.has(targetId)) continue;
      if (rel === 'war') {
        const rippleDelta = Math.round(-0.5 * delta);
        if (rippleDelta !== 0) {
          applyFactionDelta(
            session,
            targetId,
            rippleDelta,
            `War backlash with ${faction.name}`,
            visitedFactionIds,
          );
        }
      } else if (rel === 'alliance') {
        const rippleDelta = Math.round(0.25 * delta);
        if (rippleDelta !== 0) {
          applyFactionDelta(
            session,
            targetId,
            rippleDelta,
            `Alliance support for ${faction.name}`,
            visitedFactionIds,
          );
        }
      }
    }
  }

  session.revision += 1;
  return {
    faction,
    delta: newRep - prevRep,
    prevRep,
    newRep,
  };
}

export function setFactionReputation(
  session: StageSessionState,
  factionIdOrName: string,
  reputation: number,
  reason = 'Reputation update',
): { faction: StageFaction; newRep: number } | null {
  if (!session || !factionIdOrName || !Number.isFinite(reputation)) return null;
  const faction = getFactionByIdOrName(session, factionIdOrName);
  if (!faction) return null;

  const prevRep = faction.reputation ?? 0;
  const newRep = Math.max(
    FACTION_REPUTATION_MIN,
    Math.min(FACTION_REPUTATION_MAX, Math.round(reputation)),
  );
  faction.reputation = newRep;
  faction.standing = getFactionStanding(newRep);

  const entry: StageFactionLedgerEntry = {
    id: `facled_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    turn: session.turnNumber || 0,
    factionId: faction.id,
    factionName: faction.name,
    delta: newRep - prevRep,
    newReputation: newRep,
    reason: String(reason || '').trim().slice(0, 160),
  };

  if (!session.factionLedger) session.factionLedger = [];
  session.factionLedger.push(entry);
  if (session.factionLedger.length > MAX_FACTION_LEDGER_LIMIT) {
    session.factionLedger.splice(0, session.factionLedger.length - MAX_FACTION_LEDGER_LIMIT);
  }

  session.revision += 1;
  return { faction, newRep };
}

export function getInterFactionRelation(
  factionsOrSession: StageFaction[] | StageSessionState | undefined | null,
  factionAId: string,
  factionBId: string,
): InterFactionDiplomacy {
  if (!factionAId || !factionBId || factionAId === factionBId) return 'alliance';
  const fa = getFactionByIdOrName(factionsOrSession, factionAId);
  if (fa?.relations?.[factionBId]) return fa.relations[factionBId];
  const fb = getFactionByIdOrName(factionsOrSession, factionBId);
  if (fb?.relations?.[factionAId]) return fb.relations[factionAId];
  return 'neutral';
}

export function canAccessFactionZone(
  factionsOrSession: StageFaction[] | StageSessionState | undefined | null,
  zoneOrFactionId?: WorldZoneNode | string,
  requiresReputation?: FactionStanding,
  alertLevel?: ZoneAlertLevel,
): { allowed: boolean; reason?: string } {
  if (!zoneOrFactionId) return { allowed: true };

  let zoneName = 'Zone';
  let controllingFaction: string | undefined;
  let requiredStanding: FactionStanding | undefined = requiresReputation;
  let currentAlert: ZoneAlertLevel | undefined = alertLevel;

  if (typeof zoneOrFactionId === 'object') {
    zoneName = zoneOrFactionId.name || 'Zone';
    controllingFaction = zoneOrFactionId.controllingFaction;
    if (typeof zoneOrFactionId.requiresReputation === 'object' && zoneOrFactionId.requiresReputation) {
      requiredStanding = (zoneOrFactionId.requiresReputation as any).minStanding;
      if (!controllingFaction) {
        controllingFaction = (zoneOrFactionId.requiresReputation as any).factionId;
      }
    } else if (typeof zoneOrFactionId.requiresReputation === 'string') {
      requiredStanding = zoneOrFactionId.requiresReputation as FactionStanding;
    }
    currentAlert = zoneOrFactionId.alertLevel || currentAlert;


    if (zoneOrFactionId.parentId && (factionsOrSession as StageSessionState)?.zoneGraph?.nodes) {
      const nodes = (factionsOrSession as StageSessionState).zoneGraph!.nodes;
      let currParentId: string | undefined = zoneOrFactionId.parentId;
      const visitedParents = new Set<string>();
      while (currParentId && nodes[currParentId] && !visitedParents.has(currParentId)) {
        visitedParents.add(currParentId);
        const parentNode: WorldZoneNode = nodes[currParentId];
        if (parentNode.alertLevel === 'lockdown') {
          const pFaction = parentNode.controllingFaction ? getFactionByIdOrName(factionsOrSession, parentNode.controllingFaction) : null;
          const pStanding = pFaction ? (pFaction.standing || getFactionStanding(pFaction.reputation)) : 'neutral';
          if (pStanding !== 'allied') {
            return { allowed: false, reason: `Parent zone "${parentNode.name}" is on total lockdown` };
          }
        }
        if (!currentAlert && parentNode.alertLevel) {
          currentAlert = parentNode.alertLevel;
        }
        currParentId = parentNode.parentId;
      }
    }
  } else {
    controllingFaction = zoneOrFactionId;
  }

  const faction = controllingFaction ? getFactionByIdOrName(factionsOrSession, controllingFaction) : null;
  const currentStanding = faction ? (faction.standing || getFactionStanding(faction.reputation)) : 'neutral';


  if (currentAlert === 'lockdown') {
    if (currentStanding !== 'allied') {
      return { allowed: false, reason: `Zone "${zoneName}" is on total lockdown` };
    }
  }

  if (requiredStanding) {
    if (!faction) {
      return {
        allowed: false,
        reason: `Requires ${requiredStanding} standing with ${controllingFaction || 'an unknown faction'}`,
      };
    }
    if (!isStandingAtLeast(currentStanding, requiredStanding)) {
      return {
        allowed: false,
        reason: `Requires ${requiredStanding} standing with ${faction.name} (current: ${currentStanding})`,
      };
    }
  }

  if (faction && currentStanding === 'hostile' && (currentAlert === 'heightened' || currentAlert === 'lockdown' || currentAlert === 'hostile')) {
    return {
      allowed: false,
      reason: `Zone is controlled by hostile faction "${faction.name}"`,
    };
  }

  return { allowed: true };
}

export function normalizeFactionList(raw: unknown): StageFaction[] {
  if (!Array.isArray(raw)) return [];
  const out: StageFaction[] = [];
  const seen = new Set<string>();

  for (const [idx, item] of raw.entries()) {
    if (!item || typeof item !== 'object') continue;
    const name = String((item as any).name || '').trim();
    if (!name) continue;

    let id = String((item as any).id || '').trim();
    if (!id || seen.has(id)) {
      id = `fac_${idx}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    }
    seen.add(id);

    const rawRep = Number((item as any).reputation);
    const reputation = Number.isFinite(rawRep)
      ? Math.max(FACTION_REPUTATION_MIN, Math.min(FACTION_REPUTATION_MAX, Math.round(rawRep)))
      : 0;

    const standing = (item as any).standing || getFactionStanding(reputation);

    const relations: Record<string, InterFactionDiplomacy> = {};
    if ((item as any).relations && typeof (item as any).relations === 'object') {
      for (const [otherId, rel] of Object.entries((item as any).relations)) {
        if (['war', 'rivalry', 'neutral', 'alliance'].includes(String(rel))) {
          relations[otherId] = rel as InterFactionDiplomacy;
        }
      }
    }

    const rawPerks = (item as any).perks;
    const perks = Array.isArray(rawPerks)
      ? rawPerks.map((p: any) => String(p).trim().slice(0, 200)).filter(Boolean)
      : typeof rawPerks === 'string' && rawPerks.trim()
        ? [rawPerks.trim().slice(0, 200)]
        : undefined;

    const rawPenalties = (item as any).penalties;
    const penalties = Array.isArray(rawPenalties)
      ? rawPenalties.map((p: any) => String(p).trim().slice(0, 200)).filter(Boolean)
      : typeof rawPenalties === 'string' && rawPenalties.trim()
        ? [rawPenalties.trim().slice(0, 200)]
        : undefined;

    out.push({
      id,
      name,
      reputation,
      standing,
      description: (item as any).description ? String((item as any).description).trim().slice(0, 500) : undefined,
      color: (item as any).color ? String((item as any).color).trim() : undefined,
      icon: (item as any).icon ? String((item as any).icon).trim() : undefined,
      leader: (item as any).leader ? String((item as any).leader).trim().slice(0, 100) : undefined,
      headquarters: (item as any).headquarters ? String((item as any).headquarters).trim().slice(0, 120) : undefined,
      ideology: (item as any).ideology ? String((item as any).ideology).trim().slice(0, 500) : undefined,
      controlledZones: Array.isArray((item as any).controlledZones)
        ? (item as any).controlledZones.map((z: any) => String(z).trim()).filter(Boolean)
        : undefined,
      relations: Object.keys(relations).length > 0 ? relations : undefined,
      perks,
      penalties,
    });

    if (out.length >= MAX_FACTIONS_LIMIT) break;
  }

  return out;
}

export function getActiveFactionPerks(
  factionsOrSession: StageFaction[] | StageSessionState | undefined | null,
): Array<{ factionName: string; perk: string }> {
  const list: StageFaction[] = Array.isArray(factionsOrSession)
    ? factionsOrSession
    : (factionsOrSession as StageSessionState)?.factions || [];
  const results: Array<{ factionName: string; perk: string }> = [];

  for (const f of list) {
    const standing = f.standing || getFactionStanding(f.reputation ?? 0);
    if (standing === 'friendly' || standing === 'allied') {
      for (const p of f.perks || []) {
        if (p.trim()) {
          results.push({ factionName: f.name, perk: p.trim() });
        }
      }
    }
  }

  return results;
}

export function getActiveFactionPenalties(
  factionsOrSession: StageFaction[] | StageSessionState | undefined | null,
): Array<{ factionName: string; penalty: string }> {
  const list: StageFaction[] = Array.isArray(factionsOrSession)
    ? factionsOrSession
    : (factionsOrSession as StageSessionState)?.factions || [];
  const results: Array<{ factionName: string; penalty: string }> = [];

  for (const f of list) {
    const standing = f.standing || getFactionStanding(f.reputation ?? 0);
    if (standing === 'hostile' || standing === 'unfriendly') {
      for (const p of f.penalties || []) {
        if (p.trim()) {
          results.push({ factionName: f.name, penalty: p.trim() });
        }
      }
    }
  }

  return results;
}
