import type { SoulStageScene, StageSessionState, StageModulesConfig, Beat, StageFaction, StageAbility, TurnMode } from '../schema/contracts';
import { MAX_PROMPT_FACTS, MAX_PROMPT_LEDGER, MAX_RECENT_MESSAGES, MAX_PROMPT_FACTIONS, MAX_PROMPT_ABILITIES, DC_LADDERS, isDiceActive } from '../schema/constants';
import { getFactionByIdOrName, getFactionStanding } from '../engine/factions';
import { getZoneBreadcrumbs } from '../engine/world-zones';
import { readWorldFacts } from '../schema/world-facts';
import { buildGmEpistemicContrastBlock } from '../schema/epistemic';
import { buildStageLoreTriggered } from './lore';
import { settingsStore } from '../../stores/settings.svelte';
import { stripReasoningForPrompt } from '../../utils/reasoning-tags';
import { isQuestGateLocked, DEFAULT_STAGE_ATTRIBUTES } from '../engine/manual';
import { beatChronicle } from '../engine/spine';
import { heldItems, effectiveSkills, parseItemGrant, MAX_EQUIPMENT_BONUS, MAX_TOTAL_SOAK } from '../engine/equipment';
import { companionAidHints, renderCompanionAid } from '../engine/companion-aid';
import { currentZoneNode, getVisibleExits } from '../engine/world-zones';
import { computeTension, rhythmDirective } from '../engine/tension';
import { enStagePrompt } from '../../i18n/stage_prompt';
import { countTokensHeuristic } from './budget';
import type { TokenCounter } from '../../core/context';
const P = enStagePrompt.p;
function stripSpokenDialogue(text: string): string {
  const src = String(text || '');
  if (!src.trim()) return '';
  const lines = src.split('\n').map((line) => {
    if (!/[“"«]/.test(line)) return line;


    return line
      .replace(/[“"«][^”"»\n]*[”"»]/g, '')
      .replace(/^\s*[\p{L}][^\n:]{0,40}:\s*/u, '')
      .trim();
  });
  return lines
    .join('\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
export interface SharedStagePrefix {
  systemPrefix: string;
  userPrefix: string;
  parts: {
    persona: string;
    scene: string;
    cast: string;
    hero: string;
    facts: string;
    clocks: string;
    quests: string;
    beats: string;
    pacing: string;
    lore: string;
    summary: string;
    history: string;
    changes: string;
    playerTurn: string;
    bonds: string;
  };
  breakdown: StagePromptBreakdown;
}
export interface StagePromptBudget {
  maxContext: number;
  reserve: number;
  counter?: TokenCounter;
}
export interface StagePromptBreakdown {
  system: number;
  user: number;
  total: number;
  maxContext: number;
  reserve: number;
  free: number;
  dropped: string[];
  droppedHistory: number;
}
export function prettyStageBg(path: string): string {
  const file = (path || '').split('/').pop()?.split('\\').pop() || '';
  return file.replace(/\.(png|jpe?g|webp)$/i, '').replace(/^Horizontal\s+/i, '');
}
const DIRECTIVE_CONFLICT_PATTERNS: Array<{ re: RegExp; what: string }> = [
  { re: /(write|speak|voice|narrate).{0,60}(dialog|speech|lines?|реплик|диалог)/i, what: 'writing dialogue for characters' },
  { re: /(говори|пиши|озвуч).{0,60}(за|реплик|диалог|персонаж|геро)/i, what: 'writing dialogue for characters' },
  { re: /you (are|act as).{0,40}(arbiter|director|game master)/i, what: 'claiming arbiter/director authority' },
  { re: /ты .{0,40}(арбитр|директор|мастер игры)/i, what: 'claiming arbiter/director authority' },
  { re: /\b(no|never|without)\b.{0,40}\b(rest|respite|downtime|breather|calm moments?|quiet moments?)/i, what: 'forbidding rest and quiet beats' },
  { re: /(без|никаких|никакой)\s+(передышк|отдыха|отдых|покоя|тишины|паузы)/i, what: 'forbidding rest and quiet beats' },
  { re: /always.{0,30}(escalat|combat|fight|ambush|attack|враг|сражен|атак|засад|эскалац)/i, what: 'forcing constant escalation' },
  { re: /always.{0,30}new.{0,30}(enem|threat|challeng|враг|угроз|испытан)/i, what: 'forcing new threats every turn' },
];
export function detectDirectiveConflicts(directive: string): string[] {
  const t = String(directive || '');
  if (!t.trim()) return [];
  const hits: string[] = [];
  for (const { re, what } of DIRECTIVE_CONFLICT_PATTERNS) {
    if (re.test(t) && !hits.includes(what)) hits.push(what);
  }
  return hits;
}
function beatTriggerHint(beat: Beat): string {
  const raw = (beat.condition || '').trim();
  if (!raw) return 'when the story naturally arrives there';
  return raw
    .replace(/^when\s+/i, '')
    .replace(/^if\s+/i, '')
    .replace(/^quest\s+/i, 'the quest ')
    .replace(/^clock\s+/i, 'the clock ')
    .replace(/^fact\s+/i, 'the fact ')
    .replace(/\s+done$/i, ' is resolved')
    .replace(/\s+completed$/i, ' is resolved')
    .replace(/\s+active$/i, ' is running')
    .replace(/\s+failed$/i, ' fails')
    .replace(/\s+filled$/i, ' fills')
    .replace(/\s+resolved$/i, ' resolves')
    .replace(/^above\s+/i, 'rises past ')
    .replace(/^exists$/i, 'exists')
    .replace(/^missing$/i, 'is gone');
}
const BEAT_KIND_PACING: Record<string, string> = {
  discovery: 'a beat built on looking closely — reveal through detail, not declaration',
  encounter: 'a confrontation — force a choice, let something be risked',
  revelation: 'a truth landing — let what was already known change meaning',
  turn: 'a reversal — the situation re-reads itself, and nothing is what it was',
  climax: 'the peak — no holding back, spend everything the scene has',
  quiet: 'a breath that still moves - slow it down, let the world breathe for a moment, but stage one domestic anchor + one environmental detail + one visible next step (exit/rumor/quest pointer)',
};
function buildNarrativeDirectionBlock(live: Beat[], chronicle: Beat[]): string {
  if (live.length === 0) {
    const last = chronicle[chronicle.length - 1];
    const tail = last ? `\nMost recently passed: "${last.text}".` : '';
    return `### Narrative Direction:\nNo milestone is set yet — advance the story from whatever the party is in the middle of, and set the next milestone with the beat verb once it is clear.${tail}`;
  }

  const lines: string[] = [];
  const [current, ...upcoming] = live;
  lines.push(`Now: ${current.text}`);
  const pacing = current.kind ? BEAT_KIND_PACING[current.kind] : undefined;
  if (pacing) lines.push(`Play it as ${pacing}.`);
  lines.push(`Reach it when: ${beatTriggerHint(current)}.`);
  if (upcoming.length > 0) {
    lines.push('Then, in order:');
    for (const b of upcoming) lines.push(`- ${b.text}`);
  }
  lines.push('Steer the narration toward these, but never force them: the player chooses the route, the cost and the order. Do not announce them as objectives and do not reference this block.');
  const recent = chronicle.slice(-2);
  if (recent.length > 0) {
    lines.push(`Already passed: ${recent.map((b) => `"${b.text}"`).join('; ')}.`);
  }
  return `### Narrative Direction:\n${lines.join('\n')}`;
}







export function resolveStagePersonaKey(preferred: string | undefined | null): string {
  if (preferred === 'none' || preferred === 'None') return 'none';
  const personas = settingsStore.userData?.personas || {};
  if (preferred && personas[preferred]) return preferred;
  const defKey = settingsStore.userData?.default_persona;
  if (defKey && personas[defKey]) return defKey;
  const first = Object.keys(personas)[0];
  return first || 'default';
}

export function getStagePersona(personaKey: string | undefined): { name: string; description: string } | null {
  if (!personaKey || personaKey === 'none') return null;
  const personas: Record<string, { name?: string; description?: string } | undefined> = settingsStore.userData?.personas || {};
  let current = personas[personaKey];
  if (!current) {
    const fallbackKey = resolveStagePersonaKey(personaKey);
    current = (fallbackKey !== 'none' && fallbackKey !== personaKey) ? personas[fallbackKey] : undefined;
  }
  if (!current?.description && !current?.name) return null;
  return {
    name: current.name || personaKey,
    description: (current.description || '').slice(0, 300),
  };
}

export function buildStagePersonaBlock(personaKey: string | undefined): string {
  const p = getStagePersona(personaKey);
  if (!p || !p.description) return '';
  return `Player Persona (${p.name}): ${p.description}`;
}

export function buildStageAudienceBlock(target: string, whisperTo: string): string {
  if (whisperTo) {
    return `Important: The last player action is a private whisper for ${whisperTo} only. Other characters do NOT hear it.`;
  }
  if (target && target !== 'Auto') {
    return `The player directly addresses: ${target}.`;
  }
  return '';
}

export function buildStageActorsBlock(session: StageSessionState): string {
  const actors = Object.values(session.actors || {});
  const npcs = (session.npcs || []).filter((n) => n.active);
  if (actors.length === 0 && npcs.length === 0) return '';

  const lines: string[] = [];
  for (const a of actors) {
    const statBits: string[] = [`HP ${a.hp}/${a.maxHp}`];
    if (a.statuses?.length > 0) {
      statBits.push(`Statuses: ${a.statuses.map((s) => `${s.name}${s.turns !== null ? `(${s.turns})` : ''}`).join(', ')}`);
    }
    if (a.position) statBits.push(`@${a.position}`);
    const brief = a.brief ? ` — ${a.brief.slice(0, 180)}` : '';
    lines.push(`- ${a.displayName} [${statBits.join('; ')}]${brief}`);
  }

  for (const n of npcs) {
    const bits: string[] = [n.archetype || 'NPC'];
    if (n.position) bits.push(`@${n.position}`);
    lines.push(`- ${n.name} (${bits.join(', ')})`);
  }

  return `### Companions & Cast:\n${lines.join('\n')}`;
}

export function buildStageHeroStateBlock(
  session: StageSessionState,
  modules?: StageModulesConfig,
  ruleset?: string,
): string {
  const statBits: string[] = [];
  const trackersOn = (modules as StageModulesConfig | undefined)?.custom_trackers !== false;
  const inventoryOn = (modules as StageModulesConfig | undefined)?.inventory !== false;

  const r = session.resources || {};
  const hp = r.hp ?? 20;
  const maxHp = r.maxHp ?? 20;
  const gold = r.gold ?? 0;
  statBits.push(`HP ${hp}/${maxHp}`, `Gold: ${gold}`);

  if (trackersOn && session.customResources && session.customResources.length > 0) {
    const customBits = session.customResources
      .filter((r) => !r.hidden)
      .map((r) => `${r.name}: ${r.value}${r.max != null ? `/${r.max}` : ''}${r.unit ? ` ${r.unit}` : ''}`);
    statBits.push(...customBits);
  }

  if ((session.playerStatuses || []).length > 0) {
    statBits.push(`Statuses: ${session.playerStatuses.map((s) => `${s.name}${s.turns !== null ? `(${s.turns})` : ''}`).join(', ')}`);
  }
  const rs = (ruleset || 'd20').toLowerCase();
  if (inventoryOn) {
    const skills = Object.entries(effectiveSkills(session.playerSkills || {}, session.playerInventory));
    if (skills.length > 0) {
      const fmt = (k: string, v: number) =>
        rs === 'd100' ? `${k} ${v}` : rs === 'pbta' ? `${k} ${v >= 0 ? `+${v}` : v} (shifts the band)` : `${k} ${v >= 0 ? `+${v}` : v}`;
      statBits.push(`Skills: ${skills.map(([k, v]) => fmt(k, v)).join(', ')}`);
    }
  } else if (session.playerSkills && Object.keys(session.playerSkills).length > 0) {
    const skills = Object.entries(session.playerSkills);
    const fmt = (k: string, v: number) =>
      rs === 'd100' ? `${k} ${v}` : rs === 'pbta' ? `${k} ${v >= 0 ? `+${v}` : v} (shifts the band)` : `${k} ${v >= 0 ? `+${v}` : v}`;
    statBits.push(`Skills: ${skills.map(([k, v]) => fmt(k, v)).join(', ')}`);
  }
  if (inventoryOn && (session.playerInventory || []).length > 0) {
    statBits.push(`Items: ${renderHeroGear(session.playerInventory)}`);
    const questNames = session.playerInventory.filter((i) => i.category === 'quest').map((i) => i.name);
    if (questNames.length > 0) {
      statBits.push(`Quest items (plot-critical, do not let them vanish unremarked): ${questNames.join(', ')}`);
    }
  }
  if (inventoryOn) {
    const companionGear = Object.entries(session.actors || {})
      .map(([id, a]: [string, any]) => {
        const name = a.displayName || 'Companion';
        if (a.down) return `${name}: DOWN (0 HP) — do not act or speak until revived`;
        const held = heldItems(a.inventory || []);
        if (held.length === 0) return '';
        const parts = held.map((it: any) => `${it.name}:${it.slot}${gearMechanics(it)}`);
        return `${name}: ${parts.join(', ')}`;
      })
      .filter(Boolean)
      .slice(0, 6);
    if (companionGear.length > 0) statBits.push(`Companions wield: ${companionGear.join('; ')}`);

    const carriedQuestItems: string[] = [];
    for (const [, a] of Object.entries(session.actors || {}) as [string, any][]) {
      for (const i of a?.inventory || []) {
        if (i?.category === 'quest' && i?.name) carriedQuestItems.push(`${a.displayName || 'companion'}: ${i.name}`);
      }
    }
    if (carriedQuestItems.length > 0) {
      statBits.push(
        `Plot-critical items held by companions (do not let these vanish unremarked): ${carriedQuestItems.slice(0, 6).join(', ')}`,
      );
    }
  }

  const aidText = renderCompanionAid(companionAidHints(session));
  if (aidText) statBits.push(aidText);

  return `### Hero Condition:\n${statBits.join('; ')}`;
}


export function gearMechanics(i: {
  equipped?: boolean | null;
  slot?: string | null;
  soak?: number | null;
  damage?: string | null;
  grants?: string | null;
}): string {
  if (!i.equipped) return '';
  const bits: string[] = [];
  if (i.damage && i.slot !== 'off_hand') bits.push(String(i.damage).slice(0, 40));
  const soak = Number(i.soak);
  if (Number.isFinite(soak) && soak > 0) {
    const declared = Math.trunc(soak);
    const effective = Math.min(MAX_TOTAL_SOAK, declared);
    bits.push(declared > effective ? `soak ${declared} (effective ${effective})` : `soak ${effective}`);
  }
  const grant = parseItemGrant(i.grants);
  if (grant) {
    const capped = Math.max(-MAX_EQUIPMENT_BONUS, Math.min(MAX_EQUIPMENT_BONUS, grant.delta));
    const sign = capped >= 0 ? '+' : '-';
    bits.push(
      Math.abs(capped) < Math.abs(grant.delta)
        ? `${grant.stat} ${grant.delta >= 0 ? '+' : '-'}${Math.abs(grant.delta)} (effective ${sign}${Math.abs(capped)})`
        : `${grant.stat} ${sign}${Math.abs(capped)}`,
    );
  }
  return bits.length > 0 ? ` <${bits.join(', ')}>` : '';
}


export function renderHeroGear(items: Array<{ name: string; quantity?: number; equipped?: boolean; slot?: string | null; description?: string | null; tags?: string[] | null; soak?: number | null; damage?: string | null; grants?: string | null }>): string {
  const slotWord = (s?: string | null) => {
    switch ((s || '').toLowerCase()) {
      case 'main_hand': return 'main hand';
      case 'off_hand': return 'off hand';
      case 'armor': return 'armor';
      case 'head': return 'head';
      case 'accessory': return 'accessory';
      case 'ring': return 'ring';
      default: return (s || '').trim();
    }
  };
  return (items || [])
    .map((i) => {
      const qty = (i.quantity || 0) > 1 ? ` x${i.quantity}` : '';
      const slot = i.equipped && slotWord(i.slot) ? `:${slotWord(i.slot)}` : '';
      const wield = i.equipped ? ` [wielded${slot}]` : '';
      const mech = gearMechanics(i);
      const desc = i.equipped && (i.description || '').trim() ? ` (${i.description!.trim().slice(0, 80)})` : '';
      const tags = (i.tags || []).filter(Boolean).slice(0, 4);
      const tagStr = tags.length > 0 ? ` {${tags.join(', ')}}` : '';
      return `${i.name}${qty}${wield}${mech}${tagStr}${desc}`;
    })
    .join(', ');
}

export function buildStageFactsBlock(session: StageSessionState): string {
  const facts = readWorldFacts(session);
  const contrast = buildGmEpistemicContrastBlock(session.beliefs, facts);
  if (facts.length === 0 && !contrast) return '';
  const tail = facts.slice(-MAX_PROMPT_FACTS);
  const list = tail.map((f) => `- ${f.key} = ${f.value}`).join('\n');
  const canon = list ? `### Established World Facts (Canon):\n${list}` : '';
  return [canon, contrast].filter(Boolean).join('\n\n');
}


export function bondLabel(value: number): 'hostile' | 'cold' | 'neutral' | 'warm' {
  if (value <= -5) return 'hostile';
  if (value < 0) return 'cold';
  if (value > 5) return 'warm';
  return 'neutral';
}

export function bondValueFor(session: StageSessionState, name: string): number {
  const key = (name || '').trim().toLowerCase();
  const hit = (session.relations || []).find(
    (r) => String(r.from).toLowerCase() === 'hero' && String(r.to).toLowerCase() === key,
  );
  return hit ? hit.value : 0;
}

export function bondValueBetween(session: StageSessionState, fromName: string, toName: string): number {
  const fromKey = (fromName || '').trim().toLowerCase();
  const toKey = (toName || '').trim().toLowerCase();
  if (!fromKey || !toKey || fromKey === toKey) return 0;

  const direct = (session.relations || []).find(
    (r) => String(r.from).toLowerCase() === fromKey && String(r.to).toLowerCase() === toKey,
  );
  if (direct && Number.isFinite(Number(direct.value))) return Number(direct.value);

  const inverse = (session.relations || []).find(
    (r) => String(r.from).toLowerCase() === toKey && String(r.to).toLowerCase() === fromKey,
  );
  if (inverse && Number.isFinite(Number(inverse.value))) return Number(inverse.value);

  return 0;
}

const SEVERE_STATUS_RE = /(poison|bleed|burn|stun|terr|dying|unconscious|curse|blind|frozen|choke|wound|corrupt)/i;



export function buildStageThreatsBlock(session: StageSessionState | undefined | null): string {
  if (!session) return '';
  const threats = (session.threats || []).filter((t) => t && t.hp > 0);
  if (threats.length === 0) return '';
  const lines = threats.map((t) => {
    const stList = t.statuses || [];
    const statuses = stList.length > 0 ? ` [Statuses: ${stList.map((s) => `${s.name}(${s.turns})`).join(', ')}]` : '';
    const note = t.note ? ` — ${t.note}` : '';
    return `- ${t.name} (HP: ${t.hp}/${t.maxHp})${statuses}${note}`;
  });
  return `### Active Threats & Enemies in the Scene:\n${lines.join('\n')}\n*Reflect these active threats directly in the scene's tension, positioning, and tactical environment.*`;
}

export function buildStageFactionsBlock(sessionOrFactions: StageSessionState | StageFaction[] | undefined | null, scene?: SoulStageScene): string {
  if (!sessionOrFactions) return '';
  const factions = Array.isArray(sessionOrFactions)
    ? sessionOrFactions
    : (sessionOrFactions.factions && sessionOrFactions.factions.length > 0)
      ? sessionOrFactions.factions
      : (scene?.factions || []);
  if (!factions || factions.length === 0) return '';

  const lines: string[] = [];
  for (const f of factions.slice(0, MAX_PROMPT_FACTIONS)) {
    const standing = f.standing || getFactionStanding(f.reputation ?? 0);
    const repStr = `${(f.reputation ?? 0) >= 0 ? '+' : ''}${f.reputation ?? 0}`;
    const desc = f.description ? ` — ${f.description.slice(0, 140)}` : '';
    const leader = f.leader ? ` [Leader: ${f.leader}]` : '';
    const hq = f.headquarters ? ` [HQ: ${f.headquarters}]` : '';

    const rels: string[] = [];
    if (f.relations) {
      for (const [otherId, rel] of Object.entries(f.relations)) {
        if (rel !== 'neutral') {
          const otherFac = getFactionByIdOrName(factions, otherId);
          rels.push(`${rel} with ${otherFac?.name || otherId}`);
        }
      }
    }
    const relStr = rels.length > 0 ? ` (Diplomacy: ${rels.join(', ')})` : '';

    let perkStr = '';
    if ((standing === 'friendly' || standing === 'allied') && f.perks && f.perks.length > 0) {
      perkStr = ` [Active Benefits: ${f.perks.slice(0, 3).join('; ')}]`;
    } else if ((standing === 'hostile' || standing === 'unfriendly') && f.penalties && f.penalties.length > 0) {
      perkStr = ` [Active Sanctions/Threats: ${f.penalties.slice(0, 3).join('; ')}]`;
    }

    lines.push(`- ${f.name} [Hero Standing: ${standing} (${repStr})]${leader}${hq}${relStr}${perkStr}${desc}`);
  }

  return `### Factions & Political Landscape:\n${lines.join('\n')}\n*Reflect faction attitudes and active benefits/threats in the WORLD, not in people: patrol routes and density, which doors stand open or barred, what help or prices are on offer, what the streets look and sound like. Never describe a named being's voice, face, or feelings, and never write spoken lines for any character — describe only observable facts of the environment.*`;
}

export function buildStageAbilitiesBlock(sessionOrAbilities: StageSessionState | StageAbility[] | undefined | null, scene?: SoulStageScene): string {
  if (!sessionOrAbilities) return '';
  const list = Array.isArray(sessionOrAbilities)
    ? sessionOrAbilities
    : (sessionOrAbilities.abilities && sessionOrAbilities.abilities.length > 0)
      ? sessionOrAbilities.abilities
      : (scene?.abilities || []);
  const abilities = list.filter((a) => a.unlocked !== false);
  if (!abilities || abilities.length === 0) return '';

  const lines: string[] = [];
  for (const a of abilities.slice(0, MAX_PROMPT_ABILITIES)) {
    const cd = a.cooldownTurns > 0
      ? (typeof a.currentCooldown === 'number' && a.currentCooldown > 0
        ? `[Cooldown: ${a.currentCooldown}/${a.cooldownTurns} turns remaining]`
        : `[Ready | CD: ${a.cooldownTurns} turns]`)
      : '[Passive/At-will]';

    const costBits: string[] = [];
    if (a.cost?.hp) costBits.push(`${a.cost.hp} HP`);
    if (a.cost?.gold) costBits.push(`${a.cost.gold} Gold`);
    if (a.cost?.tracker) costBits.push(`${a.cost.tracker.amount} ${a.cost.tracker.id}`);
    const costStr = costBits.length > 0 ? ` (Cost: ${costBits.join(', ')})` : '';

    let effectStr = '';
    if (a.effectType) {
      if (a.effectType === 'heal_hp') effectStr = ` [Effect: Heal +${a.effectValue || 0} HP]`;
      else if (a.effectType === 'damage') effectStr = ` [Effect: ${a.effectValue || 'Deal'} Damage]`;
      else if (a.effectType === 'mod_tracker' && a.effectTrackerId) effectStr = ` [Effect: ${Number(a.effectValue) >= 0 ? '+' : ''}${a.effectValue} ${a.effectTrackerId}]`;
      else if (a.effectType === 'apply_status' && a.effectStatusName) effectStr = ` [Effect: Status ${a.effectStatusName} (${a.effectStatusTurns || 3}t)]`;
      else if (a.effect) effectStr = ` [Effect: ${a.effect}]`;
    } else if (a.effect) {
      effectStr = ` [Effect: ${a.effect}]`;
    }

    const tagStr = (a.tags && a.tags.length > 0) ? ` [Tags: ${a.tags.join(', ')}]` : '';
    const desc = a.description ? ` — ${a.description.slice(0, 140)}` : '';
    lines.push(`- ${a.name} [${a.category}] ${cd}${costStr}${effectStr}${tagStr}${desc}`);
  }

  return `### Hero Abilities & Special Perks:\n${lines.join('\n')}\n*The Hero can activate ready abilities during tactical situations and problem solving.*`;
}

export function evaluateCriticalStageConditions(session: StageSessionState): string[] {
  const alerts: string[] = [];
  if (!session) return alerts;

  const r = session.resources || {};
  const heroHp = r.hp ?? 20;
  const heroMaxHp = r.maxHp ?? 20;

  if (heroHp <= 0) {
    alerts.push('CRITICAL: Player / Hero is DOWN (0 HP) and unconscious!');
  } else if (heroHp <= 5 || (heroMaxHp > 0 && heroHp / heroMaxHp <= 0.25)) {
    alerts.push(`CRITICAL: Player / Hero is severely wounded (HP ${heroHp}/${heroMaxHp})!`);
  }

  for (const s of session.playerStatuses || []) {
    if (SEVERE_STATUS_RE.test(s.name)) {
      alerts.push(`CRITICAL: Player / Hero suffers from severe affliction: ${s.name}!`);
    }
  }

  for (const a of Object.values(session.actors || {})) {
    if (a.down || a.hp <= 0) {
      alerts.push(`CRITICAL: Companion ${a.displayName} is DOWN (0 HP) and incapacitated!`);
    } else if (a.hp <= 5 || (a.maxHp > 0 && a.hp / a.maxHp <= 0.25)) {
      alerts.push(`CRITICAL: Companion ${a.displayName} is severely injured (HP ${a.hp}/${a.maxHp})!`);
    }
    for (const s of a.statuses || []) {
      if (SEVERE_STATUS_RE.test(s.name)) {
        alerts.push(`CRITICAL: Companion ${a.displayName} suffers from severe affliction: ${s.name}!`);
      }
    }
  }

  for (const c of session.activeClocks || []) {
    if (c.is_active === false) continue;
    if (c.segments > 1 && c.filled >= c.segments - 1 && c.filled < c.segments) {
      alerts.push(`IMMINENT THREAT: Threat Clock '${c.name}' is almost filled (${c.filled}/${c.segments})!`);
    } else if (c.filled >= c.segments) {
      alerts.push(`CATASTROPHE TRIGGERED: Threat Clock '${c.name}' has filled (${c.filled}/${c.segments})!`);
    }
  }

  return alerts;
}

export function buildStageBondsBlock(session: StageSessionState): string {
  const heroRels = (session.relations || []).filter((r) => String(r.from).toLowerCase() === 'hero');
  const interRels = (session.relations || []).filter((r) => String(r.from).toLowerCase() !== 'hero');
  if (heroRels.length === 0 && interRels.length === 0) return '';

  const lines: string[] = [];
  for (const r of heroRels) {
    const v = Math.max(-10, Math.min(10, Number(r.value) || 0));
    lines.push(`- ${r.to}: ${v > 0 ? '+' : ''}${v} (${bondLabel(v)})`);
  }
  if (interRels.length > 0) {
    lines.push('Inter-companion dynamics:');
    for (const r of interRels.slice(-6)) {
      const v = Math.max(-10, Math.min(10, Number(r.value) || 0));
      lines.push(`- ${r.from} -> ${r.to}: ${v > 0 ? '+' : ''}${v} (${bondLabel(v)})`);
    }
  }

  return (
    '### Bonds With Companions (accumulated trust; -10 hostile to +10 devoted):\n' +
    `${lines.join('\n')}\n` +
    'Bonds are context for the companions\' OWN turns, not material for your prose: ' +
    'never narrate what a bond makes anyone do, say, or feel. If a bond matters right now, ' +
    'state the worldly fact that carries it (an open door, a held-back blade, an unpaid debt on the table) ' +
    'and let the companion act on it in their own turn. Companions always speak only in their own turns, never through you.'
  );
}






export function buildStagePacingBlock(
  session: StageSessionState,
  modules?: Record<string, boolean | undefined>,
): string {
  const t = computeTension(session);
  const clocksOn = !modules || modules.clocks !== false;


  const drivers = clocksOn ? t.drivers : t.drivers.filter((d) => !/clock/i.test(d));
  const lines: string[] = [
    `### Narrative Rhythm (system — this overrides any escalation instinct):`,
    `- Tension: ${t.level}/100 (${t.band}). Drivers: ${drivers.length > 0 ? drivers.join('; ') : 'no visible pressure'}.`,
    rhythmDirective(t),
  ];
  if (t.turnsSinceCrisis != null && t.turnsSinceCrisis <= 2) {
    lines.push(
      `Victory cooldown ACTIVE (${t.turnsSinceCrisis} turn(s) since a MAJOR crisis resolved, max 2 turns): do NOT open an UNPREPARED front out of nowhere — no surprise ambushes, no instant replacement enemies, no untelegraphed clocks/trials. Telegraphed continuations and natural fallout are REQUIRED (not just welcome): foreshadow the next threat, surface a quest consequence, or stage a friendly arrival / rumor / find so the story keeps moving. A silent valley with nothing happening is a pacing bug.`,
    );
  }
  if (t.resting) {
    lines.push(
      'Rest IN PROGRESS this turn: the party is catching its breath. Freeze ESCALATION only — no clock advances, no new threats, no ambushes, no danger of any kind. Story still moves: you MUST stage one quiet hook (non-danger quest step, environmental trace, useful find, calm sensory detail, loose end) and one visible next step (exit, rumor, or open quest pointer). Rest means no danger — not no story.',
    );
  }
  return lines.join('\n');
}

export function buildStageChangesBlock(session: StageSessionState): string {
  const ledger = session.ledger || [];
  const tail = ledger.slice(-MAX_PROMPT_LEDGER);
  const queue = session.announce_queue || [];
  if (tail.length === 0 && queue.length === 0) return '';

  const bits: string[] = [];
  if (queue.length > 0) {
    bits.push(`Announce Now:\n${queue.map((q) => `! ${q}`).join('\n')}`);
  }
  if (tail.length > 0) {
    bits.push(`Recent State Changes:\n${tail.map((e) => `* [Turn ${e.turn}] ${e.text}`).join('\n')}`);
  }
  return bits.join('\n');
}


export function buildStageStatsLine(session: StageSessionState): string {
  const entries = Object.entries(session.playerSkills || {}).filter(([k]) => k.trim().length > 0);
  if (entries.length === 0) {
    return `Hero check stats (baseline): ${DEFAULT_STAGE_ATTRIBUTES.join(', ')}. The hero has no custom sheet, so use ONLY one of these names for a check "stat" (matching is case-insensitive); each resolves at its baseline value.`;
  }
  const display = entries
    .slice(0, 10)
    .map(([k, v]) => `${k} ${Number(v) >= 0 ? '+' : ''}${Number(v)}`);
  return `Hero check stats: ${display.join(', ')}. Use ONLY these names for a check "stat" (matching is case-insensitive).`;
}


export function buildStageDifficultyLine(difficulty: string | undefined, ruleset?: string): string {
  const diff = (difficulty || 'normal').toLowerCase();
  const ladder = DC_LADDERS[diff] || DC_LADDERS.normal;
  const rs = (ruleset || 'd20').toLowerCase();
  if (rs === 'narrative') {
    return 'Difficulty: narrative free. No dice, no DCs. Resolve everything in prose; success is a storytelling choice, not a roll.';
  }
  if (rs === 'pbta') {
    return `Difficulty: ${diff}. Ruleset 2d6 PbtA: roll 2d6, 10+ full success, 7-9 success with a cost, 6- failure. No DC numbers.`;
  }
  if (rs === 'd100') {
    return `Difficulty: ${diff}. Ruleset d100 roll-under: roll lower than your skill to succeed. A roll of 96-100 always fails. No DC numbers.`;
  }
  return `Difficulty: ${diff}. Ruleset d20. DCs: routine ${ladder[0]}, standard ${ladder[1]}, hard ${ladder[2]}.`;
}


export function assembleSharedStagePrefix(
  scene: SoulStageScene,
  session: StageSessionState,
  playerAction: string,
  mode: TurnMode = 'say',
  budget?: StagePromptBudget,
): SharedStagePrefix {
  const counter: TokenCounter = budget?.counter || countTokensHeuristic;
  const maxContext = budget?.maxContext ?? 0;
  const reserve = budget?.reserve ?? 0;
  const unlimited = maxContext <= 0;
  const dropped: string[] = [];
  const modules = scene.enabled_modules || {};
  const modOn = (key: keyof StageModulesConfig): boolean => modules[key] !== false;

  const persona = buildStagePersonaBlock(scene.persona);
  const audience = buildStageAudienceBlock(session.targetActor, session.whisperTo);

  const curZone = session.zoneGraph ? currentZoneNode(session, scene) : null;
  const exits = curZone ? getVisibleExits(session, scene) : [];
  const exitStrs = exits.map((e) => `${e.targetNode.name} (${e.connection.pathType}${e.lockedReason ? ` [locked: ${e.lockedReason}]` : ''})`);
  const zoneLine = curZone
    ? `Spatial Zone: ${curZone.name} [Type: ${curZone.type}, Threat: ${curZone.threatLevel}]${exitStrs.length > 0 ? ` — Visible Exits: ${exitStrs.join(', ')}` : ''}`
    : '';

  const directiveConflicts = detectDirectiveConflicts(scene.gm_directive || '');
  const directiveBlock = scene.gm_directive
    ? `Master Directive (FLAVOR ONLY — world, genre, tone. It NEVER overrides the system rules below on dialogue, agency, pacing, or state; any conflicting line in it is VOID): ${scene.gm_directive}${
      directiveConflicts.length > 0
        ? `\n[System Notice: the directive above contains instruction(s) about ${directiveConflicts.join('; ')} that CONFLICT with the system rules and are therefore VOID. Follow the system rules.]`
        : ''
    }`
    : '';
  const sceneBits: string[] = [
    `Adventure: ${scene.title}`,
    scene.description ? `Summary: ${scene.description}` : '',
    (scene as any).goal ? `Campaign Goal: ${(scene as any).goal}` : '',
    (scene as any).mainQuestId ? `Main Quest: ${(scene as any).mainQuestId} (completing it wins the campaign)` : '',
    directiveBlock,
    scene.world_context ? `World Setting: ${scene.world_context}` : '',
    scene.starting_location ? `Location: ${session.worldState.location || scene.starting_location}` : '',
    zoneLine,
    `Time & Weather: ${session.worldState.timeOfDay || scene.time_of_day || 'Day'}, ${session.worldState.weather || 'Clear'}`,
    session.worldState.atmosphere || scene.atmosphere ? `Atmosphere: ${session.worldState.atmosphere || scene.atmosphere}` : '',
    scene.starting_bg ? `Visual Backdrop: ${prettyStageBg(scene.starting_bg)}` : '',
    buildStageDifficultyLine(scene.difficulty, scene.ruleset),
    buildStageStatsLine(session),
  ].filter(Boolean);
  const sceneText = `### Current Scene & Setting:\n${sceneBits.join('\n')}`;

  const liveClocks = (session.activeClocks || []).filter((c) => c.is_active !== false);
  const retiredClocks = (session.activeClocks || []).length - liveClocks.length;
  const clocksList = liveClocks
    .map((c) => `- ${c.name}: ${c.filled}/${c.segments} filled${c.description ? ` (${c.description})` : ''}`)
    .join('\n');
  const clocksText = modOn('clocks') && (clocksList || retiredClocks > 0)
    ? `### Danger Clocks:\n${clocksList}${retiredClocks > 0 ? `\n- (${retiredClocks} earlier clocks resolved)` : ''}`
    : '';

  const openQuests = (session.activeQuests || []).filter((q) => (q.status || 'active') === 'active');
  const closedQuests = (session.activeQuests || []).length - openQuests.length;
  const questsList = openQuests
    .map((q) => {
      const objs = Array.isArray((q as any).objectives) && (q as any).objectives.length > 0
        ? ` [steps: ${(q as any).objectives.map((o: any) => `${o.completed ? '✓' : '○'} ${o.text}`).join('; ')}]`
        : '';
      const base = `- ${q.title}${q.description ? `: ${q.description}` : ''}${objs}`;
      const gate = (q.requiresItem || '').trim();
      if (!gate) return base;
      return `${base} — GATE: requires "${gate}" (${!isQuestGateLocked(session, q) ? 'HELD, quest may now resolve' : 'NOT YET FOUND, do not complete this quest — hint where it can be found'})`;
    })
    .join('\n');
  const questsText = modOn('quests') && (questsList || closedQuests > 0)
    ? `### Active Quests:\n${questsList}${closedQuests > 0 ? `\n- (${closedQuests} earlier quests closed)` : ''}`
    : '';

  const arcBeats = (session.storyArcs || []).flatMap((a) => a?.beats || []);
  const beatSource = Array.isArray(session.storyArcs) ? arcBeats : (scene.beats || []);
  const liveBeats = beatSource.filter((b) => b.status === 'active');
  const chronicle = beatChronicle(session);
  const beatsText = buildNarrativeDirectionBlock(liveBeats, chronicle);
  const pacingText = buildStagePacingBlock(session, modules as Record<string, boolean | undefined>);

  const factsText = buildStageFactsBlock(session);
  const castText = buildStageActorsBlock(session);
  const heroText = buildStageHeroStateBlock(session, modules, scene.ruleset);
  const bondsText = buildStageBondsBlock(session);

  const rulesetDirective =
    scene.ruleset === 'pbta'
      ? P.rulesetPbta
      : scene.ruleset === 'd100'
        ? P.rulesetD100
        : '';
  const genreDirective = scene.genre ? P.genreGuideline.replace('{genre}', scene.genre) : '';
  const rulesText = [
    P.gmMoves,
    rulesetDirective,
    genreDirective,
    isDiceActive(scene)
      ? 'Dice checks enabled.'
      : 'Dice are disabled in this campaign: never emit check commands.',
  ].filter(Boolean).join('\n\n');

  const loreProbe = [
    ...(session.chatLog || []).slice(-3).map((m) => stripReasoningForPrompt(m.text)),
    playerAction,
    session.worldState.location,
  ].join(' ');
  const loreText = buildStageLoreTriggered(scene.lorebooks, loreProbe, P);

  const summaryText = session.summary?.text
    ? `### Cumulative Story Chronicle:\n${session.summary.text}`
    : '';





  const coveredUntil = session.summary?.covered_until || 0;
  const chatLog = session.chatLog || [];
  const safeCoveredUntil = Math.min(coveredUntil, chatLog.length);
  const hasSummary = !!String(session.summary?.text || '').trim();
  const uncoveredLog = safeCoveredUntil < chatLog.length
    ? chatLog.slice(safeCoveredUntil)
    : (hasSummary ? [] : (chatLog.length > 0 ? chatLog.slice(-MAX_RECENT_MESSAGES) : chatLog));

  const gmHistory = uncoveredLog.filter(
    (m) => m.author === 'Game Master' && m.kind !== 'roll' && m.kind !== 'system',
  );
  const speechHistory = uncoveredLog
    .filter((m) => m.author !== 'SYSTEM' && m.author !== 'Game Master')
    .map((m) => {
      const privateWhisper = !!(m as any).whisper_to || !!(m as any).whisperTo;
      const privateThought = String((m as any).turn_mode || '').toLowerCase() === 'think';
      return privateWhisper || privateThought
        ? { ...m, text: privateThought ? '[inner thought, private]' : '[private whisper, content withheld]' }
        : m;
    });

  const narrationEntries = gmHistory
    .slice(-MAX_RECENT_MESSAGES)
    .map((m) => stripSpokenDialogue(stripReasoningForPrompt(m.text)))
    .filter((line) => line.length > 0);
  const speechEntries = speechHistory
    .slice(-MAX_RECENT_MESSAGES)
    .map((m) => {
      const text = String((m as any).turn_mode || '').toLowerCase() === 'think'
        ? '[inner thought, unheard]'
        : stripReasoningForPrompt(m.text);
      return `${m.is_user ? 'Player' : m.author}: ${text}`;
    })
    .filter((line) => line.trim().length > 0);

  const changesText = buildStageChangesBlock(session);

  const isMetaAction = /^\s*\[(director|scene event|check (?:result|skipped))/i.test(playerAction);
  const playerTurnText =
    mode === 'think'
      ? `Player (private inner thought — nobody else can hear this and nobody may react to it): ${playerAction}`
      : mode === 'director' || isMetaAction
        ? playerAction
        : `Player: ${playerAction}`;








  const threatsText = buildStageThreatsBlock(session);
  const factionsText = buildStageFactionsBlock(session, scene);
  const abilitiesText = buildStageAbilitiesBlock(session, scene);

  const systemBlocks: { key: string; text: string }[] = [
    { key: 'header', text: '# Tabletop RPG Campaign Environment' },
    { key: 'persona', text: persona },
    { key: 'rules', text: rulesText },
    { key: 'scene', text: sceneText },
    { key: 'audience', text: audience },
    { key: 'facts', text: factsText },
    { key: 'clocks', text: clocksText },
    { key: 'threats', text: threatsText },
    { key: 'factions', text: factionsText },
    { key: 'abilities', text: abilitiesText },
    { key: 'quests', text: questsText },
    { key: 'beats', text: beatsText },
    { key: 'pacing', text: pacingText },
    { key: 'cast', text: castText },
    { key: 'hero', text: heroText },
    { key: 'bonds', text: bondsText },
  ].filter((b) => b.text && b.text.trim());

  const SYSTEM_DROP_ORDER = ['abilities', 'factions', 'clocks', 'quests', 'bonds', 'facts', 'threats', 'beats', 'cast', 'hero', 'pacing'];
  const systemTarget = unlimited ? Number.POSITIVE_INFINITY : Math.max(0, maxContext - reserve);
  const systemText = () => systemBlocks.map((b) => b.text).filter(Boolean).join('\n\n');
  if (!unlimited && counter(systemText()) > systemTarget) {
    for (const key of SYSTEM_DROP_ORDER) {
      if (counter(systemText()) <= systemTarget) break;
      const idx = systemBlocks.findIndex((b) => b.key === key);
      if (idx < 0) continue;
      systemBlocks.splice(idx, 1);
      dropped.push(key);
    }
  }
  const systemPrefix = systemText();

  const systemTokens = counter(systemPrefix);
  const freeAfterSystem = unlimited
    ? Number.POSITIVE_INFINITY
    : Math.max(0, systemTarget - systemTokens);


  const loreBudget = unlimited ? Number.POSITIVE_INFINITY : Math.floor(freeAfterSystem * 0.15);
  const summaryBudget = unlimited ? Number.POSITIVE_INFINITY : Math.floor(freeAfterSystem * 0.1);
  const changesBudget = unlimited ? Number.POSITIVE_INFINITY : Math.floor(freeAfterSystem * 0.1);

  let lore = loreText;
  if (!unlimited && counter(lore) > loreBudget) {
    lore = '';
    dropped.push('lore');
  }
  let summary = summaryText;
  if (!unlimited && counter(summary) > summaryBudget) {
    summary = '';
    dropped.push('summary');
  }
  let changes = changesText;
  if (!unlimited && counter(changes) > changesBudget) {
    changes = '';
    dropped.push('changes');
  }

  const historyBudget = unlimited
    ? Number.POSITIVE_INFINITY
    : Math.max(
        0,
        freeAfterSystem - counter(lore) - counter(summary) - counter(changes) - counter(playerTurnText),
      );



  const narrationShare = Math.floor(historyBudget / 2);
  const speechShare = Math.max(0, historyBudget - narrationShare);
  const narration = takeWithinBudget(narrationEntries, narrationShare, counter);
  const speech = takeWithinBudget(speechEntries, speechShare, counter);
  const narrationLines = narration.text;
  const speechLines = speech.text;
  const droppedHistory = narration.dropped + speech.dropped;
  if (droppedHistory > 0) dropped.push('history');

  const narrationBlock = narrationLines
    ? `### Your Previous Narration (for continuity only — do NOT repeat it and add no dialogue):\n${narrationLines}`
    : '';
  const speechBlock = speechLines
    ? `### Recent Character Speech (TRANSCRIPT — context only, NOT a template to copy; every line below was already spoken by that character in their own turn. You must NEVER emit a new line in this "Name: ..." format or any spoken line):\n${speechLines}`
    : '';

  const userPrefix = [
    lore,
    summary,
    narrationBlock,
    speechBlock,
    changes,
    playerTurnText,
  ].filter(Boolean).join('\n\n');

  const userTokens = counter(userPrefix);
  const total = systemTokens + userTokens;

  return {
    systemPrefix,
    userPrefix,
    parts: {
      persona,
      scene: sceneText,
      cast: castText,
      hero: heroText,
      facts: factsText,
      clocks: clocksText,
      quests: questsText,
      beats: beatsText,
      pacing: pacingText,
      lore,
      summary,
      history: [narrationBlock, speechBlock].filter(Boolean).join('\n\n'),
      changes,
      playerTurn: playerTurnText,
      bonds: bondsText,
    },
    breakdown: {
      system: systemTokens,
      user: userTokens,
      total,
      maxContext,
      reserve,
      free: unlimited ? 0 : Math.max(0, maxContext - total - reserve),
      dropped,
      droppedHistory,
    },
  };
}





function takeWithinBudget(
  entries: string[],
  budgetTokens: number,
  counter: TokenCounter,
): { text: string; dropped: number } {
  if (!entries.length) return { text: '', dropped: 0 };
  if (budgetTokens === Number.POSITIVE_INFINITY) {
    return { text: entries.join('\n\n'), dropped: 0 };
  }
  const kept: string[] = [];
  let used = 0;
  for (let i = entries.length - 1; i >= 0; i--) {
    const t = counter(entries[i]);
    if (used + t > budgetTokens) break;
    used += t;
    kept.unshift(entries[i]);
  }
  return { text: kept.join('\n\n'), dropped: entries.length - kept.length };
}
