import type {
  StageAbility,
  StageSessionState,
  AbilityCategory,
  AbilityCost,
} from '../schema/contracts';
import { MAX_ABILITIES_LIMIT } from '../schema/constants';
import { getFactionByIdOrName, getFactionStanding, isStandingAtLeast } from './factions';
import { strikeThreat, liveThreats } from './threats';
export function getAbilityByIdOrName(
  sessionOrList: StageSessionState | StageAbility[],
  abilityId: string,
): StageAbility | undefined {
  if (!sessionOrList || !abilityId) return undefined;
  const list = Array.isArray(sessionOrList) ? sessionOrList : (sessionOrList as StageSessionState).abilities || [];
  const query = abilityId.toLowerCase().trim();
  return list.find((a) => a.id === abilityId || a.name.toLowerCase() === query);
}
export function canUseAbility(
  sessionOrAbility: StageSessionState | StageAbility | string,
  abilityOrSession: StageAbility | StageSessionState | string,
): { canUse: boolean; reason?: string; ability?: StageAbility } {
  const session =
    typeof sessionOrAbility === 'object' &&
    ((sessionOrAbility as any)?.abilities !== undefined ||
      (sessionOrAbility as any)?.resources !== undefined ||
      (sessionOrAbility as any)?.revision !== undefined ||
      (sessionOrAbility as any)?.customResources !== undefined)
      ? (sessionOrAbility as StageSessionState)
      : typeof abilityOrSession === 'object' &&
        ((abilityOrSession as any)?.abilities !== undefined ||
          (abilityOrSession as any)?.resources !== undefined ||
          (abilityOrSession as any)?.revision !== undefined ||
          (abilityOrSession as any)?.customResources !== undefined)
        ? (abilityOrSession as StageSessionState)
        : undefined;
  let ability: StageAbility | undefined;
  if (typeof sessionOrAbility === 'string' && session) {
    ability = getAbilityByIdOrName(session, sessionOrAbility);
  } else if (typeof abilityOrSession === 'string' && session) {
    ability = getAbilityByIdOrName(session, abilityOrSession);
  } else if (
    typeof sessionOrAbility === 'object' &&
    ((sessionOrAbility as any)?.category !== undefined ||
      (sessionOrAbility as any)?.cooldownTurns !== undefined)
  ) {
    ability = sessionOrAbility as StageAbility;
  } else if (
    typeof abilityOrSession === 'object' &&
    ((abilityOrSession as any)?.category !== undefined ||
      (abilityOrSession as any)?.cooldownTurns !== undefined)
  ) {
    ability = abilityOrSession as StageAbility;
  }
  if (!ability) return { canUse: false, reason: 'Ability not found' };
  if (ability.unlocked === false) {
    return { canUse: false, ability, reason: `Ability "${ability.name}" is locked` };
  }

  if (typeof ability.currentCooldown === 'number' && ability.currentCooldown > 0) {
    return {
      canUse: false,
      ability,
      reason: `Ability "${ability.name}" is on cooldown (${ability.currentCooldown} turn${ability.currentCooldown > 1 ? 's' : ''} remaining)`,
    };
  }

  if (ability.requiredFactionStanding && session) {
    const { factionId, minStanding } = ability.requiredFactionStanding;
    const faction = getFactionByIdOrName(session, factionId);
    const standing = faction ? getFactionStanding(faction.reputation) : 'neutral';
    if (!isStandingAtLeast(standing, minStanding)) {
      const factionName = faction?.name || factionId;
      return {
        canUse: false,
        ability,
        reason: `Requires ${minStanding} standing with ${factionName}`,
      };
    }
  }

  const cost = ability.cost;
  if (cost && session) {
    if (typeof cost.hp === 'number' && cost.hp > 0) {
      const curHp = session.resources?.hp ?? session.playerHp ?? 20;
      if (curHp <= cost.hp) {
        return { canUse: false, ability, reason: `Not enough HP (requires ${cost.hp} HP)` };
      }
    }

    if (typeof cost.gold === 'number' && cost.gold > 0) {
      const curGold = session.resources?.gold ?? session.playerGold ?? 0;
      if (curGold < cost.gold) {
        return { canUse: false, ability, reason: `Not enough gold (requires ${cost.gold} gold)` };
      }
    }

    if (cost.tracker && cost.tracker.id && cost.tracker.amount > 0) {
      const tracker = (session.customResources || []).find(
        (t) => t.id === cost.tracker!.id || t.name.toLowerCase() === cost.tracker!.id.toLowerCase(),
      );
      const curVal = tracker?.value ?? 0;
      if (curVal < cost.tracker.amount) {
        const trackerName = tracker?.name || cost.tracker.id;
        return {
          canUse: false,
          ability,
          reason: `Not enough ${trackerName} (requires ${cost.tracker.amount})`,
        };
      }
    }
  }

  return { canUse: true, ability };
}


function rollDamageNotation(raw: unknown): number {
  const t = String(raw ?? '').trim();
  const m = t.match(/(\d+)\s*d\s*(\d+)\s*([+-]\s*\d+)?/i);
  if (m) {
    const n = Math.max(1, Math.min(20, parseInt(m[1], 10)));
    const sides = Math.max(2, Math.min(100, parseInt(m[2], 10)));
    const mod = m[3] ? parseInt(m[3].replace(/\s+/g, ''), 10) : 0;
    let total = Number.isFinite(mod) ? mod : 0;
    for (let i = 0; i < n; i++) total += 1 + Math.floor(Math.random() * sides);
    return Math.max(1, total);
  }
  const flat = parseInt(t, 10);
  return Number.isFinite(flat) && flat > 0 ? flat : 3;
}

export function useAbility(
  session: StageSessionState,
  abilityId: string,
  opts?: { targetThreatId?: string; targetActorId?: string },
): {
  success: boolean;
  ability?: StageAbility;
  reason?: string;
  effectSummary?: string;
} {
  if (!session || !session.abilities) {
    return { success: false, reason: 'No abilities in session' };
  }

  const ability = session.abilities.find(
    (a) => a.id === abilityId || a.name.toLowerCase() === abilityId.toLowerCase().trim(),
  );
  if (!ability) {
    return { success: false, reason: `Ability "${abilityId}" not found` };
  }

  const check = canUseAbility(session, ability);
  if (!check.canUse) {
    return { success: false, ability, reason: check.reason };
  }

  const enemyStatus = ability.effectType === 'apply_status' &&
    (ability.effectTarget === 'enemy' || ability.effectTarget === 'all_enemies');
  if ((ability.effectType === 'damage' || enemyStatus) && !opts?.targetThreatId) {
    const live = liveThreats(session);
    if (ability.effectTarget !== 'all_enemies' && live.length !== 1) {
      return {
        success: false,
        ability,
        reason: live.length === 0
          ? 'No valid target for this ability'
          : 'Choose a specific target for this ability',
      };
    }
    if (live.length === 0) {
      return { success: false, ability, reason: 'No valid target for this ability' };
    }
  }

  const cost = ability.cost;
  const costDetails: string[] = [];
  if (cost) {
    if (typeof cost.hp === 'number' && cost.hp > 0) {
      if (session.resources) session.resources.hp = Math.max(1, session.resources.hp - cost.hp);
      if (session.playerHp) session.playerHp = Math.max(1, session.playerHp - cost.hp);
      costDetails.push(`-${cost.hp} HP`);
    }

    if (typeof cost.gold === 'number' && cost.gold > 0) {
      if (session.resources) session.resources.gold = Math.max(0, session.resources.gold - cost.gold);
      if (session.playerGold) session.playerGold = Math.max(0, session.playerGold - cost.gold);
      costDetails.push(`-${cost.gold} Gold`);
    }

    if (cost.tracker && cost.tracker.id && cost.tracker.amount > 0) {
      const tracker = (session.customResources || []).find(
        (t) => t.id === cost.tracker!.id || t.name.toLowerCase() === cost.tracker!.id.toLowerCase(),
      );
      if (tracker && typeof tracker.value === 'number') {
        tracker.value = Math.max(tracker.min ?? 0, tracker.value - cost.tracker.amount);
        costDetails.push(`-${cost.tracker.amount} ${tracker.name}`);
      }
    }
  }


  if (ability.cooldownTurns > 0) {
    ability.currentCooldown = ability.cooldownTurns;
  }


  const allyTarget = (() => {
    if (!session.actors) return null;
    if (opts?.targetActorId) {
      const direct = session.actors[opts.targetActorId];
      if (direct && !direct.down && !direct.left) return direct;
    }
    if (ability.effectTarget !== 'ally') return null;
    return Object.values(session.actors)
      .filter((a) => a && !a.down && !a.left)
      .sort((a, b) => (a.hp / Math.max(1, a.maxHp)) - (b.hp / Math.max(1, b.maxHp)))[0] || null;
  })();

  let effectSummary = ability.effect || '';
  if (ability.effectType) {
    if (ability.effectType === 'heal_hp') {
      const healAmt = Number(ability.effectValue) || 0;
      if (healAmt > 0 && allyTarget) {
        const newHp = Math.min(allyTarget.maxHp, allyTarget.hp + healAmt);
        allyTarget.hp = newHp;
        effectSummary = `Restored +${healAmt} HP to ${allyTarget.displayName} (${newHp}/${allyTarget.maxHp})`;
      } else if (healAmt > 0 && session.resources) {
        const curHp = session.resources.hp ?? session.playerHp ?? 20;
        const maxHp = session.resources.maxHp ?? session.playerMaxHp ?? 20;
        const newHp = Math.min(maxHp, curHp + healAmt);
        session.resources.hp = newHp;
        if (session.playerHp) session.playerHp = newHp;
        effectSummary = `Restored +${healAmt} HP (${newHp}/${maxHp})`;
      }
    } else if (ability.effectType === 'damage') {
      const dmg = rollDamageNotation(ability.effectValue ?? 3);
      const live = liveThreats(session);
      const targets = ability.effectTarget === 'all_enemies'
        ? live
        : [(opts?.targetThreatId
            ? live.find((t) => t.id === opts.targetThreatId || t.name.toLowerCase() === String(opts.targetThreatId).toLowerCase())
            : undefined) ?? (live.length === 1 ? live[0] : undefined)].filter((t): t is NonNullable<typeof t> => !!t);
      if (targets.length > 0) {
        const results: string[] = [];
        for (const target of targets) {
          const { defeated } = strikeThreat(session, target.name, dmg);
          results.push(defeated
            ? `${target.name}: ${dmg} damage — eliminated!`
            : `${target.name}: ${dmg} damage (${Math.max(0, target.hp)}/${target.maxHp} HP)`);
        }
        effectSummary = `Inflicted ${dmg} damage — ${results.join('; ')}`;
      } else {
        effectSummary = `Inflicted ${dmg} damage to target`;
      }
    } else if (ability.effectType === 'mod_tracker' && ability.effectTrackerId) {
      const delta = Number(ability.effectValue) || 0;
      const tracker = (session.customResources || []).find(
        (t) => t.id === ability.effectTrackerId || t.name.toLowerCase() === ability.effectTrackerId!.toLowerCase(),
      );
      if (tracker && typeof tracker.value === 'number') {
        const min = tracker.min ?? 0;
        const max = tracker.max ?? 999999;
        tracker.value = Math.max(min, Math.min(max, tracker.value + delta));
        effectSummary = `${delta >= 0 ? '+' : ''}${delta} ${tracker.name} (${tracker.value}/${tracker.max ?? '∞'})`;
      }
    } else if (ability.effectType === 'apply_status' && ability.effectStatusName) {
      const statusName = ability.effectStatusName.trim();
      const turns = typeof ability.effectStatusTurns === 'number' ? ability.effectStatusTurns : 3;
      const enemyTargets = (ability.effectTarget === 'enemy' || ability.effectTarget === 'all_enemies')
        ? liveThreats(session).filter((t) => !opts?.targetThreatId ||
            t.id === opts.targetThreatId ||
            t.name.toLowerCase() === String(opts.targetThreatId).toLowerCase())
        : [];
      if (enemyTargets.length > 0) {
        for (const threat of enemyTargets) {
          if (!threat.statuses) threat.statuses = [];
          const existing = threat.statuses.find((s) => s.name.toLowerCase() === statusName.toLowerCase());
          if (existing) existing.turns = turns;
          else threat.statuses.push({ name: statusName, turns });
        }
        effectSummary = `Applied status [${statusName}] to ${enemyTargets.map((t) => t.name).join(', ')} for ${turns} turns`;
      } else {
        const list = allyTarget ? allyTarget.statuses : (session.playerStatuses || (session.playerStatuses = []));
        const existing = list.find((s) => s.name.toLowerCase() === statusName.toLowerCase());
        if (existing) {
          existing.turns = turns;
        } else {
          list.push({ name: statusName, turns });
        }
        effectSummary = `Applied status [${statusName}] to ${allyTarget?.displayName || 'the hero'} for ${turns} turns`;
      }
    }
  }

  if (!effectSummary) {
    effectSummary = `Activated ${ability.name}`;
  }

  const costStr = costDetails.length > 0 ? ` (Cost: ${costDetails.join(', ')})` : '';

  if (!session.ledger) session.ledger = [];
  session.ledger.push({
    id: `led_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    turn: session.turnNumber || 0,
    kind: 'ability',
    text: `Hero activated [${ability.name}]${costStr}: ${effectSummary}`,
  });

  session.revision += 1;
  return {
    success: true,
    ability,
    effectSummary: `${effectSummary}${costStr}`,
  };
}

export function tickAbilityCooldowns(sessionOrList: StageSessionState | StageAbility[]): StageAbility[] {
  if (!sessionOrList) return [];
  const list = Array.isArray(sessionOrList) ? sessionOrList : sessionOrList.abilities || [];
  for (const ab of list) {
    if (typeof ab.currentCooldown === 'number' && ab.currentCooldown > 0) {
      ab.currentCooldown -= 1;
    }
  }
  return list;
}

export function unlockAbility(session: StageSessionState, abilityId: string): boolean {
  if (!session || !session.abilities) return false;
  const ability = session.abilities.find(
    (a) => a.id === abilityId || a.name.toLowerCase() === abilityId.toLowerCase().trim(),
  );
  if (!ability) return false;
  if (ability.unlocked !== true) {
    ability.unlocked = true;
    session.revision += 1;
    return true;
  }
  return false;
}

export function normalizeAbilityList(raw: unknown): StageAbility[] {
  if (!Array.isArray(raw)) return [];
  const out: StageAbility[] = [];
  const seen = new Set<string>();

  for (const [idx, item] of raw.entries()) {
    if (!item || typeof item !== 'object') continue;
    const name = String((item as any).name || '').trim();
    if (!name) continue;

    let id = String((item as any).id || '').trim();
    if (!id || seen.has(id)) {
      id = `abil_${idx}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    }
    seen.add(id);

    const rawCategory = String((item as any).category || 'combat').toLowerCase();
    const category: AbilityCategory = [
      'combat',
      'magic',
      'tech',
      'social',
      'stealth',
      'survival',
      'perk',
      'custom',
    ].includes(rawCategory)
      ? (rawCategory as AbilityCategory)
      : 'combat';

    const cooldownTurns = Math.max(0, Math.min(99, Math.trunc(Number((item as any).cooldownTurns ?? (item as any).cooldown)) || 0));
    const currentCooldown = Math.max(0, Math.min(cooldownTurns, Math.trunc(Number((item as any).currentCooldown)) || 0));

    let cost: AbilityCost | undefined;
    if ((item as any).cost && typeof (item as any).cost === 'object') {
      const rawCost = (item as any).cost;
      const hp = Number(rawCost.hp);
      const gold = Number(rawCost.gold);
      const trackerObj = rawCost.tracker && typeof rawCost.tracker === 'object' ? rawCost.tracker : undefined;

      cost = {
        hp: Number.isFinite(hp) && hp > 0 ? Math.round(hp) : undefined,
        gold: Number.isFinite(gold) && gold > 0 ? Math.round(gold) : undefined,
        tracker:
          trackerObj && trackerObj.id
            ? {
                id: String(trackerObj.id).trim(),
                amount: Math.max(1, Math.round(Number(trackerObj.amount) || 1)),
              }
            : undefined,
      };
      if (!cost.hp && !cost.gold && !cost.tracker) cost = undefined;
    }

    const effectType = (item as any).effectType;
    const effectValue = (item as any).effectValue;
    const effectTarget = (item as any).effectTarget;
    const effectTrackerId = (item as any).effectTrackerId ? String((item as any).effectTrackerId).trim() : undefined;
    const effectStatusName = (item as any).effectStatusName ? String((item as any).effectStatusName).trim() : undefined;
    const effectStatusTurns = typeof (item as any).effectStatusTurns === 'number' ? (item as any).effectStatusTurns : undefined;

    const costType = (item as any).costType;
    const costTrackerId = (item as any).costTrackerId ? String((item as any).costTrackerId).trim() : undefined;

    out.push({
      id,
      name,
      description: String((item as any).description || '').trim().slice(0, 400),
      category,
      cooldownTurns,
      currentCooldown,
      cost,
      costType,
      costTrackerId,
      effect: (item as any).effect ? String((item as any).effect).trim().slice(0, 200) : undefined,
      effectType,
      effectValue,
      effectTarget,
      effectTrackerId,
      effectStatusName,
      effectStatusTurns,
      unlocked: (item as any).unlocked !== false,
      requiredFactionStanding:
        (item as any).requiredFactionStanding && typeof (item as any).requiredFactionStanding === 'object'
          ? {
              factionId: String((item as any).requiredFactionStanding.factionId).trim(),
              minStanding: (item as any).requiredFactionStanding.minStanding || 'neutral',
            }
          : undefined,
      tags: Array.isArray((item as any).tags)
        ? (item as any).tags.map((t: any) => String(t).trim()).filter(Boolean)
        : undefined,
      icon: (item as any).icon ? String((item as any).icon).trim() : undefined,
    });

    if (out.length >= MAX_ABILITIES_LIMIT) break;
  }

  return out;
}

export interface NewAbilityDef {
  name: string;
  description?: string;
  category?: string;
  cooldownTurns?: number;
  effect?: string;
  effectType?: string;
  effectValue?: number | string;
  effectTarget?: string;
  effectTrackerId?: string;
  effectStatusName?: string;
  costHp?: number;
  costGold?: number;
}

const ABILITY_CREATE_NOTE = 'new-ability';







export function createAbilityFull(
  session: StageSessionState,
  def: NewAbilityDef,
): { ability: StageAbility | null; notes: string[] } {
  const notes: string[] = [];
  if (!session) return { ability: null, notes };
  const name = String(def?.name || '').trim().slice(0, 80);
  if (!name) return { ability: null, notes };
  if (!session.abilities) session.abilities = [];
  if (session.abilities.some((a) => a.name.toLowerCase() === name.toLowerCase())) {
    return { ability: null, notes };
  }
  if (session.abilities.length >= MAX_ABILITIES_LIMIT) {
    notes.push('ability roster is full');
    return { ability: null, notes };
  }

  const rawCategory = String(def.category || 'combat').toLowerCase();
  const category = (['combat', 'magic', 'tech', 'social', 'stealth', 'survival', 'perk', 'custom'] as const).includes(rawCategory as any)
    ? (rawCategory as StageAbility['category'])
    : 'combat';

  let cooldownTurns = Math.max(0, Math.min(99, Math.trunc(Number(def.cooldownTurns) || 0)));
  if ((category === 'combat' || category === 'magic') && cooldownTurns < 2) {
    cooldownTurns = 2;
    notes.push('combat cooldown raised to 2 turns');
  }

  let effectValue: number | string | undefined = def.effectValue;
  if (typeof effectValue === 'string') {

    const m = effectValue.match(/(\d+)\s*d\s*(\d+)\s*([+-]\s*\d+)?/i);
    if (m) {
      const n = Math.max(1, Math.min(4, parseInt(m[1], 10)));
      const sides = Math.max(2, Math.min(12, parseInt(m[2], 10)));
      const mod = m[3] ? Math.max(-10, Math.min(20, parseInt(m[3].replace(/\s+/g, ''), 10))) : 0;
      const capped = `${n}d${sides}${mod ? (mod > 0 ? `+${mod}` : `${mod}`) : ''}`;
      if (capped !== effectValue.trim()) notes.push(`damage capped to ${capped}`);
      effectValue = capped;
    }
  } else if (typeof effectValue === 'number') {
    effectValue = Math.max(0, Math.min(30, Math.trunc(effectValue)));
  }

  const validEffects = ['heal_hp', 'damage', 'mod_tracker', 'apply_status', 'custom'];
  const effectType = validEffects.includes(String(def.effectType || '')) ? def.effectType as any : undefined;
  if (effectType && ['heal_hp', 'damage', 'apply_status'].includes(effectType) && cooldownTurns < 1) {
    cooldownTurns = 1;
    notes.push('active effect cooldown raised to 1 turn');
  }

  const ability: StageAbility = {
    id: `abil_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    description: String(def.description || '').trim().slice(0, 400),
    category,
    cooldownTurns,
    currentCooldown: 0,
    cost: def.costHp || def.costGold
      ? { hp: def.costHp && def.costHp > 0 ? Math.trunc(def.costHp) : undefined, gold: def.costGold && def.costGold > 0 ? Math.trunc(def.costGold) : undefined }
      : undefined,
    effect: def.effect?.trim().slice(0, 200) || undefined,
    effectType,
    effectValue,
    effectTarget: (['self', 'ally', 'enemy', 'all_enemies', 'area'] as const).includes(def.effectTarget as any) ? (def.effectTarget as any) : undefined,
    effectTrackerId: def.effectTrackerId?.trim() || undefined,
    effectStatusName: def.effectStatusName?.trim().slice(0, 40) || undefined,
    unlocked: true,
  };
  session.abilities.push(ability);
  session.revision += 1;
  return { ability, notes };
}
