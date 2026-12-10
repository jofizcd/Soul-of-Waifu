import type { StageSessionState, StageActorState, SoulStageScene } from '../schema/contracts';
import type { StateCommand, Diagnostic, OptionalVerb } from '../../utils/stage-tags';
import { fuzzyFindName, makeDiagnostic, normalizeQuestStatus } from '../../utils/stage-tags';
import { parseItemEffect, normalizeItemTags, addClockState, stepClockState, resolveClockState, addQuestState, completeQuestObjective, isQuestGateLocked, sanitizeClockName, applySkillDelta, itemMayCarryEffect, applyHpDelta } from './manual';
import { reachBeat, skipBeat } from './spine';
import { applyFactionDelta } from './factions';
import { spawnThreat, strikeThreat, fellThreat } from './threats';
import { useAbility, unlockAbility, createAbilityFull } from './abilities';
import { addZoneNode } from './world-zones';
import { normalizeHeldState, isEquippableCategory, claimSlot } from './equipment';
import { stageDiagTable, fillDiagTemplate } from '../../i18n/stage_diag';
import { factKey, readWorldFacts } from '../schema/world-facts';
import { MAX_FACTS_LIMIT, MAX_LEDGER_LIMIT, MAX_DIAGNOSTICS_LIMIT, GOLD_MIN, GOLD_MAX, MAX_STATUSES_LIMIT, MAX_RELATIONS_LIMIT, MAX_ACTIVE_CLOCKS, MAX_ACTIVE_QUESTS, MAX_NPCS_ROSTER, MAX_OBJECTIVES_LIMIT } from '../schema/constants';
import { i18n } from '../../i18n/translations.svelte';
import { sow_toast } from '../../stores/toast.svelte';
export interface ApplyCommandsContext {
  turn: number;
  scene?: SoulStageScene;
  findActorByName: (name: string) => StageActorState | null;
  logLedger: (kind: string, text: string) => void;
  announce: (line: string) => void;
  setQuestStatus: (questId: string, status: any) => void;
}
export function tickStatuses(session: StageSessionState): void {
  const tickList = (list: Array<{ name: string; turns: number | null }>) => {
    if (!list) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const st = list[i];
      if (typeof st.turns === 'number') {
        st.turns -= 1;
        if (st.turns <= 0) list.splice(i, 1);
      }
    }
  };
  tickList(session.playerStatuses);
  for (const a of Object.values(session.actors || {})) {
    tickList(a.statuses);
  }
}
const GENERIC_ITEM_PLACEHOLDERS = new Set([
  'item',
  'item name',
  'unknown',
  'unknown item',
  'unknown_item',
  'none',
  'null',
  'undefined',
  'n/a',
  'предмет',
  'название предмета',
  'неизвестный',
  'неизвестный предмет',
]);
export function sanitizeItemName(rawName: string): { name: string; qtyBonus?: number } {
  let name = (rawName || '').trim();
  name = name.replace(/^["'`«»“]+|["'`«»”]+$/g, '').trim();
  name = name.replace(/^[+-]\s*/, '').trim();
  name = name.replace(/^(?:\[\s*item\s*:\s*|item\s*:\s*)/i, '').trim();
  let qtyBonus: number | undefined;
  const qtyMatch = name.match(/[\s(]+(?:[x×]\s*(\d{1,3})|\+\s*(\d{1,3}))\)?$/i);
  if (qtyMatch) {
    const parsed = parseInt(qtyMatch[1] || qtyMatch[2], 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      qtyBonus = parsed;
      name = name.slice(0, qtyMatch.index).trim();
    }
  }
  name = name.replace(/\[[a-zA-Z]+\]\s*$/, '').trim();
  name = name.replace(/^["'`«»“]+|["'`«»”]+$/g, '').trim();
  if (!name || GENERIC_ITEM_PLACEHOLDERS.has(name.toLowerCase())) {
    return { name: '', qtyBonus };
  }
  return { name, qtyBonus };
}


function normalizeOwner(raw: string | undefined | null): string {
  const t = String(raw || '').trim().toLowerCase();
  if (!t || t === 'hero' || t === 'player') return 'hero';
  return t;
}


function canonicalActorKey(session: StageSessionState, raw: string | undefined | null): string {
  const norm = normalizeOwner(raw);
  if (norm === 'hero') return 'hero';
  const actors = session.actors || {};
  for (const [id, actor] of Object.entries(actors)) {
    if (!actor) continue;
    if (id.toLowerCase() === norm || (actor.characterId || '').toLowerCase() === norm) return `id:${id.toLowerCase()}`;
  }
  for (const actor of Object.values(actors)) {
    if (!actor) continue;
    if ((actor.displayName || '').toLowerCase() === norm) return `id:${(actor.characterId || '').toLowerCase() || norm}`;
  }
  return `str:${norm}`;
}


function matchAppliedEffect(
  session: StageSessionState,
  kind: 'hp' | 'gold',
  delta: number,
  recipient: string,
): string | null {
  const rec = session.appliedItemEffect;
  if (!rec || rec.turn !== session.turnNumber) return null;
  if (!delta) return null;
  if (!rec.item) return null;
  if (canonicalActorKey(session, rec.owner) !== canonicalActorKey(session, recipient)) return null;

  const declaredHp = rec.verb === 'heal' ? Math.abs(rec.amount ?? 0) : rec.verb === 'damage' ? -Math.abs(rec.amount ?? 0) : null;
  const declaredGold = rec.verb === 'gold' ? (rec.amount ?? 0) : null;

  let dup: boolean;
  let note: string;
  if (kind === 'hp' && declaredHp !== null) {
    dup = declaredHp === delta;
    note = `The ${delta >= 0 ? 'healing' : 'damage'} of "${rec.item}" was already applied by the engine this turn`;
  } else if (kind === 'gold' && declaredGold !== null) {
    dup = declaredGold === delta;
    note = `The ${delta >= 0 ? 'gain' : 'spend'} of "${rec.item}" was already applied by the engine this turn`;
  } else {
    return null;
  }
  if (!dup) return null;
  return `${note} (${rec.summary || rec.verb}); ignoring the duplicate ${kind} command.`;
}


function matchAppliedStatus(session: StageSessionState, name: string, recipient: string): string | null {
  const rec = session.appliedItemEffect;
  if (!rec || rec.turn !== session.turnNumber || !name) return null;
  if (rec.verb !== 'status') return null;
  if (canonicalActorKey(session, rec.owner) !== canonicalActorKey(session, recipient)) return null;
  const recName = (rec.summary || '').match(/^status:\s*(.+?)(?:\s*\(|→|$)/i)?.[1]?.trim();
  if (!recName || recName.toLowerCase() !== name.trim().toLowerCase()) return null;
  return `Status "${name}" was already applied by "${rec.item}" this turn; ignoring the duplicate.`;
}


const MAX_ACTOR_VARS = 24;


function isDisabledVerb(verb: StateCommand['verb'], scene?: SoulStageScene): boolean {
  const list = scene?.optional_verbs;
  if (!Array.isArray(list) || list.length === 0) return false;
  if (!ADV_VERBS.has(verb)) return false;
  return !list.includes(verb as OptionalVerb);
}


const ADV_VERBS: ReadonlySet<string> = new Set<OptionalVerb>([
  'gold', 'status', 'skill', 'rel', 'npc', 'npcdel', 'move', 'weather', 'var',
]);

export function applyStateCommands(
  session: StageSessionState,
  cmds: StateCommand[],
  ctx: ApplyCommandsContext,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  if (!session || !cmds || cmds.length === 0) return diagnostics;

  const { turn, scene, findActorByName, logLedger, announce, setQuestStatus } = ctx;
  const npcCap = Math.max(1, Math.min(8, Number(scene?.npc_cap ?? 3) || 3));
  const D = stageDiagTable();

  const modules = (scene as any)?.enabled_modules || {};
  const modOn = (key: string): boolean => modules[key] !== false;

  const diagNotFound = (entity: 'actor' | 'clock' | 'quest' | 'item' | 'threat', name: string): string => {
    const ent = entity === 'actor' ? D.entityActor
      : entity === 'clock' ? D.entityClock
      : entity === 'quest' ? D.entityQuest
      : entity === 'threat' ? D.entityThreat
      : D.entityItem;
    return fillDiagTemplate(D.notFound, { entity: ent, name });
  };

  const findClock = (name: string) => {
    const all = session.activeClocks || [];
    const { name: hit, ambiguous } = fuzzyFindName(name, all.map((c) => c.name));
    return { clock: hit ? all.find((c) => c.name === hit) || null : null, ambiguous };
  };

  const findQuest = (title: string) => {
    const all = session.activeQuests || [];
    const { name: hit, ambiguous } = fuzzyFindName(title, all.map((q) => q.title));
    return { quest: hit ? all.find((q) => q.title === hit) || null : null, ambiguous };
  };

  for (const c of cmds) {
    try {
      if (isDisabledVerb(c.verb, scene)) {
        diagnostics.push(makeDiagnostic(turn, 'warn', 'VERB_DISABLED', `Verb "${c.verb}" is disabled for this scene`, c.raw, true));
        continue;
      }
      switch (c.verb) {
        case 'hp': {
          const isHero = !c.actor || c.actor.toLowerCase() === 'hero' || c.actor.toLowerCase() === 'player';
          const dup = matchAppliedEffect(session, 'hp', c.delta || 0, isHero ? 'hero' : (c.actor || ''));
          if (dup) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'EFFECT_ALREADY_APPLIED', dup, c.raw, false));
            break;
          }
          if (!isHero && c.actor) {
            const a = findActorByName(c.actor);
            if (!a) {
              diagnostics.push(makeDiagnostic(turn, 'warn', 'ACTOR_NOT_FOUND', diagNotFound('actor', c.actor || ''), c.raw, true));
              continue;
            }
            const res = applyHpDelta(session, a.characterId || c.actor, c.delta || 0);
            if (!res) continue;
            if (res.absorbed > 0) {
              logLedger('armor', fillDiagTemplate(i18n.t.stage.ledArmorAbsorbed, { name: a.displayName, amount: String(res.absorbed) }));
            }
            if (res.before > 0 && res.after === 0) {
              logLedger('fate', i18n.t.stage.ledFate.replace('{name}', a.displayName));
            }
          } else {
            const res = applyHpDelta(session, 'hero', c.delta || 0);
            if (!res) continue;
            if (res.absorbed > 0) {
              logLedger('armor', fillDiagTemplate(i18n.t.stage.ledArmorAbsorbed, { name: i18n.t.stage.heroWordName, amount: String(res.absorbed) }));
            }
            if (res.before > 0 && res.after === 0) logLedger('fate', i18n.t.stage.ledHeroDown);
          }
          break;
        }
        case 'gold': {
          const dup = matchAppliedEffect(session, 'gold', c.delta || 0, 'hero');
          if (dup) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'EFFECT_ALREADY_APPLIED', dup, c.raw, false));
            break;
          }
          const before = session.resources.gold ?? 0;
          const requested = c.delta || 0;
          const next = Math.max(GOLD_MIN, Math.min(GOLD_MAX, before + requested));
          session.resources.gold = next;
          if (requested !== 0 && next !== before) {
            logLedger('gold', fillDiagTemplate(i18n.t.stage.ledGoldDelta, { before: String(before), next: String(next) }));
          }
          if (requested < 0 && before + requested < GOLD_MIN) {
            diagnostics.push(
              makeDiagnostic(
                turn,
                'warn',
                'GOLD_INSUFFICIENT',
                fillDiagTemplate(i18n.t.stage.diagGoldInsufficient, { needed: String(Math.abs(requested)), have: String(before) }),
                c.raw,
                true,
              ),
            );
          }
          break;
        }
        case 'status': {
          const isHero = !c.actor || c.actor.toLowerCase() === 'hero' || c.actor.toLowerCase() === 'player';
          const list = isHero ? session.playerStatuses : findActorByName(c.actor!)?.statuses;
          if (!list && !isHero && c.actor) {
            diagnostics.push(makeDiagnostic(turn, 'warn', 'ACTOR_NOT_FOUND', diagNotFound('actor', c.actor || ''), c.raw, true));
            continue;
          }
          const target = list || session.playerStatuses;
          const dupStatus = matchAppliedStatus(session, c.name || '', isHero ? 'hero' : (c.actor || ''));
          if (dupStatus && !c.clear) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'EFFECT_ALREADY_APPLIED', dupStatus, c.raw, false));
            break;
          }
          const idx = target.findIndex((x) => x.name.toLowerCase() === (c.name || '').toLowerCase());
          if (c.clear) {
            if (idx >= 0) target.splice(idx, 1);
          } else if (idx >= 0) {
            if (c.turns !== null && c.turns !== undefined) target[idx].turns = c.turns;
          } else if (c.name) {
            target.push({ name: c.name, turns: c.turns ?? null });
            if (target.length > MAX_STATUSES_LIMIT) target.splice(0, target.length - MAX_STATUSES_LIMIT);
          }
          break;
        }
        case 'skill': {
          const isHero = !c.actor || c.actor.toLowerCase() === 'hero' || c.actor.toLowerCase() === 'player';
          const ruleset = scene?.ruleset || 'd20';
          if (!isHero && c.actor) {
            const a = findActorByName(c.actor);
            if (!a) {
              diagnostics.push(makeDiagnostic(turn, 'warn', 'ACTOR_NOT_FOUND', diagNotFound('actor', c.actor || ''), c.raw, true));
              continue;
            }
            applySkillDelta(a.skills, c.name || '', c.delta || 0, ruleset);
          } else {
            applySkillDelta(session.playerSkills, c.name || '', c.delta || 0, ruleset);
          }
          break;
        }

        case 'item': {
          if (!modOn('inventory')) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'MODULE_DISABLED', 'The inventory module is disabled for this campaign; item command ignored.', c.raw, false));
            continue;
          }
          const isHero = !c.actor || c.actor.toLowerCase() === 'hero' || c.actor.toLowerCase() === 'player';
          const list = isHero ? session.playerInventory : findActorByName(c.actor!)?.inventory;
          if (!list && !isHero && c.actor) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'ACTOR_NOT_FOUND', diagNotFound('actor', c.actor || ''), c.raw, false));
            continue;
          }
          const target = list || session.playerInventory;
          const { name: cleanName, qtyBonus } = sanitizeItemName(c.name || '');
          if (!cleanName) {
            continue;
          }
          const baseQty = Math.max(1, Math.trunc(c.qty || 1));
          const qty = qtyBonus && !c.qty ? qtyBonus : baseQty;

          const parsedEffect = c.useEffect ? parseItemEffect(c.useEffect) : null;
          const usableCategory = itemMayCarryEffect(c.category, parsedEffect?.verb);

          const { name: matchedName } = fuzzyFindName(cleanName, target.map((i) => i.name));
          const idx = matchedName ? target.findIndex((i) => i.name === matchedName) : -1;

          if (c.take) {
            if (idx === -1) {
              diagnostics.push(makeDiagnostic(turn, 'info', 'ITEM_NOT_FOUND', diagNotFound('item', cleanName), c.raw, false));
              continue;
            }
            const victim = target[idx];
            if (
              session.appliedItemEffect?.turn === session.turnNumber &&
              victim.name.trim().toLowerCase() === session.appliedItemEffect.item.trim().toLowerCase()
            ) {
              diagnostics.push(
                makeDiagnostic(
                  turn,
                  'info',
                  'EFFECT_ALREADY_APPLIED',
                  `"${victim.name}" was already consumed by the engine this turn; ignoring the duplicate removal.`,
                  c.raw,
                  false,
                ),
              );
              break;
            }
            if (victim.category === 'quest') {
              diagnostics.push(
                makeDiagnostic(
                  turn,
                  'warn',
                  'QUEST_ITEM_PROTECTED',
                  fillDiagTemplate(i18n.t.stage.diagQuestItemProtected, { name: victim.name }),
                  c.raw,
                  true,
                ),
              );
              break;
            }
            victim.quantity -= qty;
            if (victim.quantity <= 0) target.splice(idx, 1);
          } else if (idx === -1) {
            const useEffect = parsedEffect ? c.useEffect! : undefined;
            if (parsedEffect?.verb === 'tracker' && parsedEffect.name) {
              const needle = parsedEffect.name.toLowerCase();
              const exists = (session.customResources || []).some(
                (t) => t.id.toLowerCase() === needle || t.name.toLowerCase() === needle,
              );
              if (!exists) {
                diagnostics.push(
                  makeDiagnostic(turn, 'warn', 'EFFECT_TRACKER_UNKNOWN', `useEffect references unknown tracker "${parsedEffect.name}" on item "${cleanName}"`, c.raw, true),
                );
              }
            }
            if (parsedEffect && !usableCategory) {
              diagnostics.push(
                makeDiagnostic(turn, 'warn', 'EFFECT_CATEGORY_INVALID', `useEffect "${parsedEffect.verb}" is not valid on category "${c.category}" for item "${cleanName}" — effect dropped`, c.raw, true),
              );
            }
            const created = {
              id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              name: cleanName,
              quantity: Math.max(1, Math.min(99, qty)),
              category: c.category || 'misc',
              description: c.description || undefined,
              useEffect: parsedEffect && usableCategory ? c.useEffect! : undefined,
              slot: c.slot,
              tags: normalizeItemTags(c.tags),
              requiresItem: c.requiresItem ? String(c.requiresItem).trim().slice(0, 80) : undefined,
              charges: typeof c.charges === 'number' ? Math.max(0, Math.min(99, Math.trunc(c.charges))) : undefined,
              rechargeTurns: typeof c.rechargeTurns === 'number' ? Math.max(0, Math.min(99, Math.trunc(c.rechargeTurns))) : undefined,
              soak: typeof c.soak === 'number' ? Math.max(0, Math.min(20, Math.trunc(c.soak))) : undefined,
              grants: c.grants ? String(c.grants).trim().slice(0, 40) : undefined,
              damage: c.damage ? String(c.damage).trim().slice(0, 40) : undefined,
              equipped: false,
            } as any;
            target.push(created);
            if ((c as any).equipped) {
              claimSlot(target, created, c.slot);
            }
            logLedger('item', fillDiagTemplate(i18n.t.stage.toastItemFound, { name: cleanName }));
            sow_toast(fillDiagTemplate(i18n.t.stage.toastItemFound, { name: cleanName }), 'Soul Stage', 'info', 3000);
          } else {
            const stack = target[idx];
            stack.quantity = Math.min(99, stack.quantity + qty);
            if (c.category && stack.category === 'misc') stack.category = c.category;
            if (c.description && !stack.description) stack.description = c.description;
            if (parsedEffect && usableCategory) {
              if (!stack.useEffect) stack.useEffect = c.useEffect!;
              else if (stack.useEffect !== c.useEffect) {
                diagnostics.push(
                  makeDiagnostic(turn, 'warn', 'EFFECT_STEP_CONFLICT', `Item "${cleanName}" already carries useEffect "${stack.useEffect}"; "${c.useEffect}" not applied`, c.raw, true),
                );
              }
            }
            if (c.slot && !stack.slot) stack.slot = c.slot;
            if (stack.soak === undefined && typeof c.soak === 'number') stack.soak = Math.max(0, Math.min(20, Math.trunc(c.soak)));
            if (!stack.grants && c.grants) stack.grants = String(c.grants).trim().slice(0, 40);
            if (!stack.damage && c.damage) stack.damage = String(c.damage).trim().slice(0, 40);
            const merged = normalizeItemTags([...(stack.tags || []), ...(c.tags || [])]);
            if (merged) stack.tags = merged;
            if ((c as any).equipped && !stack.equipped) claimSlot(target, stack, c.slot);
          }
          break;
        }
        case 'clock': {
          if (!modOn('clocks')) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'MODULE_DISABLED', 'Danger clocks are disabled for this campaign; clock step ignored.', c.raw, false));
            continue;
          }
          const clockName = (c.name || '').trim();
          if (!clockName) continue;
          const { clock, ambiguous } = findClock(clockName);
          if (ambiguous || !clock) {
            diagnostics.push(makeDiagnostic(turn, 'info', ambiguous ? 'AMBIGUOUS' : 'CLOCK_NOT_FOUND', diagNotFound('clock', clockName), c.raw, false));
            continue;
          }
          if (!clock.is_active) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'CLOCK_NOT_FOUND', diagNotFound('clock', clockName), c.raw, false));
            continue;
          }
          try {
            const res = stepClockState(session, clock.id, c.delta || 0, announce);
            if (res.triggered) {


              const finisherText = res.clock.finisher ? res.clock.finisher : `${res.clock.name} reaches its climax`;
              logLedger('clock', res.clock.finisher ? res.clock.finisher : res.clock.name);
              logLedger('fate', `CLOCK FILLED: "${res.clock.name}" — ${finisherText}. The world changes; the party pays a cost and a new path opens.`);
              announce(`CLOCK FILLED: "${res.clock.name}" — ${finisherText}`);
              diagnostics.push(
                makeDiagnostic(turn, 'warn', 'CLOCK_FILLED_FAILFORWARD', `Clock "${res.clock.name}" filled: "${finisherText}". Fail forward — offer a cost and a telegraphed continuation, not a dead end.`, c.raw, true),
              );
            }
          } catch (err) {
            diagnostics.push(makeDiagnostic(turn, 'warn', 'CLOCK_STEP_FAILED', String((err as Error)?.message || err).slice(0, 200), c.raw, false));
          }
          break;
        }
        case 'newclock': {
          if (!modOn('clocks')) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'MODULE_DISABLED', 'Danger clocks are disabled for this campaign; clock not created.', c.raw, false));
            continue;
          }
          const rawName = (c.name || '').trim();
          const name = sanitizeClockName(rawName);
          if (!name) {
            diagnostics.push(makeDiagnostic(turn, 'warn', 'ITEM_NAME_INVALID', `Rejected clock name "${rawName.slice(0, 40)}"`, c.raw, true));
            continue;
          }
          if (session.activeClocks.some((x) => x.name.toLowerCase() === name.toLowerCase())) continue;
          const created = addClockState(session, name, c.segments || 4, c.finisher, c.description);
          if (created) logLedger('clock', fillDiagTemplate(i18n.t.stage.clockNew, { name }));
          break;
        }
        case 'resolveclock': {
          if (!modOn('clocks')) continue;
          const clockName = (c.name || '').trim();
          if (!clockName) continue;
          const { clock, ambiguous } = findClock(clockName);
          if (ambiguous || !clock) {
            diagnostics.push(makeDiagnostic(turn, 'info', ambiguous ? 'AMBIGUOUS' : 'CLOCK_NOT_FOUND', diagNotFound('clock', clockName), c.raw, false));
            continue;
          }
          if (resolveClockState(session, clock.id)) {
            logLedger('clock', `${clock.name} resolved`);
          }
          break;
        }
        case 'beat': {
          const passed = c.beatAction === 'skip'
            ? skipBeat(session, c.name)
            : reachBeat(session, c.name);
          if (!passed) {
            diagnostics.push(
              makeDiagnostic(turn, 'info', 'BEAT_NONE', fillDiagTemplate(i18n.t.stage.diagBeatNone, { text: c.name || '' }), c.raw, false),
            );
            break;
          }
          logLedger('beat', `${passed.text}${c.beatAction === 'skip' ? ' (skipped)' : ''}`);
          break;
        }
        case 'quest': {
          if (!modOn('quests')) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'MODULE_DISABLED', 'Quests are disabled for this campaign; status change ignored.', c.raw, false));
            continue;
          }
          const { quest, ambiguous } = findQuest(c.title || '');
          if (ambiguous || !quest) {
            diagnostics.push(makeDiagnostic(turn, 'warn', ambiguous ? 'AMBIGUOUS' : 'QUEST_NOT_FOUND', diagNotFound('quest', c.title || ''), c.raw, true));
            continue;
          }

          if ((c.objective || typeof c.objectiveIndex === 'number') && (!c.status || c.status === 'active')) {
            const res = completeQuestObjective(session, quest, c.objective, c.objectiveIndex);
            if (res.completed) {
              logLedger('quest', `Objective done for "${quest.title}"${c.objective ? `: ${c.objective}` : ''}`);
              announce(`Quest progress: "${quest.title}" — objective complete`);
              if (res.allDone) {
                if (isQuestGateLocked(session, quest, { inventoryEnabled: modOn('inventory') })) {
                  diagnostics.push(
                    makeDiagnostic(
                      turn,
                      'warn',
                      'QUEST_GATE_LOCKED',
                      fillDiagTemplate(i18n.t.stage.diagQuestGateLocked, { title: quest.title, item: quest.requiresItem || '' }),
                      c.raw,
                      true,
                    ),
                  );
                } else {
                  setQuestStatus(quest.id, 'completed');
                }
              }
            } else {
              diagnostics.push(
                makeDiagnostic(turn, 'warn', 'QUEST_OBJECTIVE_NOT_FOUND', `Quest "${quest.title}": objective "${(c.objective || `#${c.objectiveIndex}`).slice(0, 80)}" matched nothing`, c.raw, true),
              );
            }
            break;
          }
          const normalizedStatus = c.status ? (normalizeQuestStatus(c.status) || (['active', 'completed', 'failed'].includes(String(c.status)) ? (c.status as any) : null)) : null;
          if (c.status && !normalizedStatus) {
            diagnostics.push(
              makeDiagnostic(turn, 'warn', 'QUEST_STATUS_INVALID', `Quest "${quest.title}" has invalid status "${String(c.status).slice(0, 40)}" — ignored (expected active|completed|failed)`, c.raw, true),
            );
            break;
          }
          if (normalizedStatus) {
            if (normalizedStatus === 'completed' && isQuestGateLocked(session, quest, { inventoryEnabled: modOn('inventory') })) {
              diagnostics.push(
                makeDiagnostic(
                  turn,
                  'warn',
                  'QUEST_GATE_LOCKED',
                  `${fillDiagTemplate(i18n.t.stage.diagQuestGateLocked, { title: quest.title, item: quest.requiresItem || '' })} Hint the party where "${quest.requiresItem}" can be found instead of stalling.`,
                  c.raw,
                  true,
                ),
              );
              break;
            }
            setQuestStatus(quest.id, normalizedStatus);
          }
          break;
        }
        case 'newquest': {
          if (!modOn('quests')) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'MODULE_DISABLED', 'Quests are disabled for this campaign; quest not created.', c.raw, false));
            continue;
          }
          const title = (c.title || '').trim();
          if (!title) continue;
          const created = addQuestState(session, title, c.description || '');
          if (!created) continue;
          if (Array.isArray(c.objectives)) {
            created.objectives = c.objectives
              .map((raw: any) => {
                const text = typeof raw === 'string' ? raw : raw?.text;
                return text && String(text).trim()
                  ? { text: String(text).trim().slice(0, 160), completed: raw?.completed === true }
                  : null;
              })
              .filter((o: any): o is { text: string; completed: boolean } => !!o)
              .slice(0, MAX_OBJECTIVES_LIMIT);
          }
          if (c.requiresItem) created.requiresItem = String(c.requiresItem).trim().slice(0, 80);
          if (c.rewardTitle || c.rewardGold || c.rewardItem) {
            created.reward = {
              title: c.rewardTitle?.trim().slice(0, 80) || undefined,
              titleDescription: c.rewardTitleDescription?.trim().slice(0, 200) || undefined,
              bonusStat: c.rewardBonusStat?.trim().slice(0, 40) || undefined,
              bonusValue: typeof c.rewardBonusValue === 'number' ? Math.max(0, Math.min(5, Math.trunc(c.rewardBonusValue))) : undefined,
              gold: typeof c.rewardGold === 'number' ? Math.max(0, Math.min(99999, Math.trunc(c.rewardGold))) : undefined,
              itemName: c.rewardItem?.trim().slice(0, 80) || undefined,
            };
          }
          logLedger('quest', created.title);
          announce(fillDiagTemplate(i18n.t.stage.toastQuestNew, { title: created.title }));
          sow_toast(fillDiagTemplate(i18n.t.stage.toastQuestNew, { title: created.title }), 'Soul Stage', 'info', 3500);
          break;
        }
        case 'loc': {
          const zone = (c.zone || '').trim();
          if (!zone || zone === session.worldState.location) break;
          const from = session.worldState.location;
          session.worldState.location = zone;
          const graph = session.zoneGraph;
          if (graph?.nodes) {
            const match = Object.values(graph.nodes).find(
              (n) => !!n && ((n.name || '').trim().toLowerCase() === zone.toLowerCase() || n.id.toLowerCase() === zone.toLowerCase()),
            );
            if (match) graph.currentZoneId = match.id;
          }
          for (const a of Object.values(session.actors || {})) {
            if (!a || a.down || a.left) continue;
            a.position = `loc:${zone}`;
          }
          for (const n of session.npcs || []) {
            if (!n || !n.active) continue;
            n.position = `loc:${zone}`;
          }
          logLedger('loc', fillDiagTemplate(i18n.t.stage.ledLocation, { from, to: zone }));
          break;
        }
        case 'time': {
          const zone = (c.zone || '').trim();
          if (!zone || zone === session.worldState.timeOfDay) break;
          const from = session.worldState.timeOfDay;
          session.worldState.timeOfDay = zone;
          logLedger('time', fillDiagTemplate(i18n.t.stage.ledTime, { from, to: zone }));
          break;
        }
        case 'weather': {
          const zone = (c.zone || '').trim();
          if (!zone || zone === session.worldState.weather) break;
          const from = session.worldState.weather || '';
          session.worldState.weather = zone;
          logLedger('weather', fillDiagTemplate(i18n.t.stage.ledWeather, { from, to: zone }));
          break;
        }
        case 'fact': {
          const key = factKey(c.key || '');
          if (!key) continue;
          if (key === 'fact' && (c.key || '').trim().toLowerCase() !== 'fact') continue;
          const value = (c.value || '').trim().slice(0, 300);
          if (!value) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'ITEM_NAME_INVALID', `Fact "${key}" had no value and was ignored`, c.raw, false));
            continue;
          }
          const facts = readWorldFacts(session);
          const idx = facts.findIndex((f) => factKey(String(f.key)) === key);
          if (idx >= 0) {
            facts[idx] = { key: facts[idx].key, value };
          } else {
            facts.push({ key, value });
          }
          session.worldFacts = facts;
          if (facts.length > MAX_FACTS_LIMIT) {
            const dropped = facts.splice(0, facts.length - MAX_FACTS_LIMIT);
            for (const d of dropped) {
              diagnostics.push(
                makeDiagnostic(turn, 'warn', 'FACT_ARCHIVED', fillDiagTemplate(i18n.t.stage.diagFactArchived, { key: d.key }), c.raw, false),
              );
            }
            logLedger('fact', fillDiagTemplate(i18n.t.stage.ledFactArchived, { key: dropped.map((d) => d.key).join(', ') }));
          }
          break;
        }
        case 'factdel': {
          const key = factKey(c.key || '');
          const facts = readWorldFacts(session);
          const idx = facts.findIndex((f) => factKey(String(f.key)) === key);
          if (idx >= 0) {
            facts.splice(idx, 1);
            session.worldFacts = facts;
          }
          break;
        }
        case 'fate': {
          if (c.value) logLedger('fate', c.value);
          break;
        }
        case 'rel': {
          const heroKeyOf = (raw: string): string => {
            const t = (raw || '').trim();
            if (!t) return 'hero';
            const l = t.toLowerCase();
            return l === 'hero' || l === 'герой' ? 'hero' : t;
          };
          const from = heroKeyOf(c.actor || '');
          const toTrimmed = (c.name || '').trim();
          const to = toTrimmed;
          const idx = session.relations.findIndex(
            (r) => heroKeyOf(r.from) === from && String(r.to || '').trim().toLowerCase() === to.toLowerCase(),
          );
          if (idx === -1) {
            session.relations.push({ from, to, value: Math.max(-10, Math.min(10, c.delta || 0)) });
            if (session.relations.length > MAX_RELATIONS_LIMIT) {
              session.relations.splice(0, session.relations.length - MAX_RELATIONS_LIMIT);
            }
          } else {
            session.relations[idx].value = Math.max(-10, Math.min(10, session.relations[idx].value + (c.delta || 0)));
          }
          break;
        }
        case 'var': {
          const a = c.actor ? findActorByName(c.actor) : null;
          if (!a) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'ACTOR_NOT_FOUND', diagNotFound('actor', c.actor || ''), c.raw));
            continue;
          }
          if (!a.varsSnapshot) a.varsSnapshot = {};
          const want = (c.variable || '').trim();
          const key = Object.keys(a.varsSnapshot).find(
            (id) => id.toLowerCase() === want.toLowerCase() ||
              String(a.varsSnapshot[id]?.name || '').toLowerCase() === want.toLowerCase(),
          );
          let entryKey = key;
          if (!entryKey) {
            if (!want) {
              diagnostics.push(makeDiagnostic(turn, 'info', 'VAR_NOT_FOUND', 'Variable name is required', c.raw));
              continue;
            }
            if (Object.keys(a.varsSnapshot).length >= MAX_ACTOR_VARS) {
              diagnostics.push(makeDiagnostic(turn, 'warn', 'VAR_NOT_FOUND', `Actor "${a.displayName}" already has ${MAX_ACTOR_VARS} variables`, c.raw));
              continue;
            }
            entryKey = `var_${want.toLowerCase().replace(/[^a-z0-9_]+/g, '_').slice(0, 40)}`;
            a.varsSnapshot[entryKey] = { name: want, value: 0 };
          }
          const entry = a.varsSnapshot[entryKey];
          if (c.varMode === 'delta') {
            const cur = Number(entry.value);
            const base = Number.isFinite(cur) ? cur : 0;
            entry.value = base + (c.delta || 0);
          } else if (c.value !== undefined) {
            const v = c.value as string;
            entry.value = v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v;
          }
          a.dirty = true;
          logLedger('var', `${a.displayName} ${entry.name} = ${String(entry.value)}`);
          break;
        }
        case 'move': {
          const lname = (c.name || '').toLowerCase();
          if (c.mode === 'exit') {
            const npc = session.npcs.find((n) => n.name.toLowerCase() === lname && n.active !== false);
            if (npc) {
              npc.active = false;
              logLedger('npc', i18n.t.stage.ledNpcOut.replace('{name}', npc.name));
            } else {
              const a = c.name ? findActorByName(c.name) : null;
              if (a) {
                a.position = '';
                a.left = true;
                logLedger('actor', i18n.t.stage.ledActorOut.replace('{name}', a.displayName || c.name || ''));
              }
            }
            continue;
          }
          const a = c.name ? findActorByName(c.name) : null;
          if (a) {
            const zone = String(c.zone || '').trim();
            if (zone) a.position = zone.startsWith('loc:') ? zone : `loc:${zone}`;
            a.left = false;
            continue;
          }
          const npc = session.npcs.find((n) => n.name.toLowerCase() === lname && n.active !== false);
          if (npc && c.zone) {
            const zone = String(c.zone).trim();
            npc.position = zone.startsWith('loc:') ? zone : `loc:${zone}`;
          }
          break;
        }
        case 'npc': {
          const name = (c.name || '').trim();
          if (!name) continue;

          const isPartyActor = Object.values(session.actors || {}).some(
            (a) => a.displayName.toLowerCase() === name.toLowerCase() || a.characterId.toLowerCase() === name.toLowerCase()
          );
          if (isPartyActor) continue;

          const known = session.npcs.find((n) => n.name.toLowerCase() === name.toLowerCase());
          if (known?.active) {
            if (c.description) known.archetype = c.description;
            if (c.value) known.personality = c.value;
            continue;
          }
          const activeCount = session.npcs.filter((n) => n.active).length;
          if (activeCount >= npcCap) {
            sow_toast(
              fillDiagTemplate(i18n.t.stage.npcCap, { name, cap: npcCap }),
              'Soul Stage', 'warning', 3500,
            );
            logLedger('npc', fillDiagTemplate(D.npcCap, { name, cap: npcCap }));
            diagnostics.push(makeDiagnostic(turn, 'warn', 'NPC_CAP_REACHED', fillDiagTemplate(D.npcCap, { name, cap: npcCap }), c.raw, false));
            continue;
          }
          if (known) {
            known.active = true;
            known.position = c.zone
              ? (c.zone.startsWith('loc:') ? c.zone : `loc:${c.zone}`)
              : session.worldState.location;
            logLedger('npc', i18n.t.stage.ledNpcIn.replace('{name}', known.name));
            break;
          }
          session.npcs.push({
            id: `npc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name,
            archetype: c.description || '',
            personality: c.value || '',
            position: c.zone
              ? (String(c.zone).trim().startsWith('loc:') ? String(c.zone).trim() : `loc:${String(c.zone).trim()}`)
              : session.worldState.location,
            active: true,
            notes: [],
          });
          logLedger('npc', i18n.t.stage.ledNpcIn.replace('{name}', name));
          announce(i18n.t.stage.ledNpcIn.replace('{name}', name));
          sow_toast(fillDiagTemplate(i18n.t.stage.toastNpcMet, { name }), 'Soul Stage', 'info', 3500);
          break;
        }
        case 'npcdel': {
          const known = session.npcs.find((n) => n.name.toLowerCase() === (c.name || '').toLowerCase());
          if (known && known.active) {
            known.active = false;
            logLedger('npc', i18n.t.stage.ledNpcOut.replace('{name}', known.name));
          }
          break;
        }
        case 'faction': {
          const facName = (c.name || c.factionId || '').trim();
          if (!facName) continue;
          const delta = c.delta || 0;
          const res = applyFactionDelta(session, facName, delta, c.reason || c.description);
          if (res) {
            logLedger('faction', `${res.faction.name} ${res.delta >= 0 ? '+' : ''}${res.delta} (${res.newRep})`);
          }
          break;
        }
        case 'ability': {
          const abName = (c.name || c.abilityId || '').trim();
          if (!abName) continue;
          if (c.abilityAction === 'unlock' || c.mode === 'unlock') {
            unlockAbility(session, abName);
            logLedger('ability', `Unlocked [${abName}]`);
            sow_toast(fillDiagTemplate(i18n.t.stage.toastAbilityLearned, { name: abName }), 'Soul Stage', 'success', 3000);
          } else if (c.abilityAction === 'create' || (c.mode as string) === 'create') {
            const { ability, notes } = createAbilityFull(session, {
              name: abName,
              description: c.abilityDescription,
              category: c.abilityCategory,
              cooldownTurns: c.abilityCooldown,
              effect: c.abilityEffect,
              effectType: c.abilityEffectType,
              effectValue: c.abilityEffectValue,
              costHp: c.abilityCostHp,
              costGold: c.abilityCostGold,
            });
          if (ability) {
            logLedger('ability', `Learned [${ability.name}]${notes.length ? ` (${notes.join('; ')})` : ''}`);
            announce(`Learned [${ability.name}]`);
            sow_toast(fillDiagTemplate(i18n.t.stage.toastAbilityLearned, { name: ability.name }), 'Soul Stage', 'success', 3000);
          } else {
              diagnostics.push(makeDiagnostic(turn, 'info', 'COMMAND_FAILED', `Ability "${abName}" was not created (duplicate or roster full).`, c.raw, false));
            }
          } else {
            const res = useAbility(session, abName);
            if (!res.success && res.reason) {
              diagnostics.push(makeDiagnostic(turn, 'info', 'COMMAND_FAILED', res.reason, c.raw));
            }
          }
          break;
        }
        case 'newzone': {
          const zName = (c.name || '').trim();
          if (!zName) continue;
          const node = addZoneNode(session, scene, {
            name: zName,
            type: c.zoneType,
            from: c.zoneFrom,
            bg: c.zoneBg,
            threat: c.zoneThreat,
          });
          if (!node) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'COMMAND_FAILED', `Zone "${zName}" was not charted (duplicate or map full).`, c.raw, false));
            continue;
          }
          logLedger('loc', `Charted new land: ${node.name}`);
          announce(`Charted new land: ${node.name}`);
          sow_toast(`Charted new land: ${node.name}`, 'Soul Stage', 'info', 3500);
          break;
        }
        case 'threat': {
          const tName = (c.name || '').trim();
          if (!tName) continue;
          const hp = typeof c.threatHp === 'number' && Number.isFinite(c.threatHp) ? Math.trunc(c.threatHp) : 10;
          const spawned = spawnThreat(session, tName, hp, c.threatNote || c.description);
          if (!spawned) {
            diagnostics.push(makeDiagnostic(turn, 'info', 'THREAT_CAP_REACHED', `Threat roster is full; "${tName}" was not added.`, c.raw, false));
            continue;
          }
          logLedger('threat', fillDiagTemplate(i18n.t.stage.threatEmerged, { name: spawned.name, hp: spawned.hp, max: spawned.maxHp }));
          announce(fillDiagTemplate(i18n.t.stage.threatEmerged, { name: spawned.name, hp: spawned.hp, max: spawned.maxHp }));
          sow_toast(fillDiagTemplate(i18n.t.stage.toastThreatSpawn, { name: spawned.name }), 'Soul Stage', 'warning', 3500);
          break;
        }
        case 'strike': {
          const tName = (c.name || '').trim();
          if (!tName) continue;
          const dmg = typeof c.delta === 'number' && Number.isFinite(c.delta)
            ? Math.trunc(Math.abs(c.delta))
            : typeof c.damage === 'string' && c.damage.trim()
              ? parseInt(c.damage, 10) || 0
              : 0;
          const { threat, defeated } = strikeThreat(session, tName, dmg);
          if (!threat) {
            diagnostics.push(makeDiagnostic(turn, 'warn', 'THREAT_NOT_FOUND', diagNotFound('threat', tName), c.raw, true));
            continue;
          }
          logLedger('threat', fillDiagTemplate(i18n.t.stage.threatDamaged, { name: threat.name, dmg, hp: Math.max(0, threat.hp), max: threat.maxHp }));
          if (defeated) {
            announce(fillDiagTemplate(i18n.t.stage.threatDefeatedAnnounce, { name: threat.name }));
          }
          break;
        }
        case 'fell': {
          const tName = (c.name || '').trim();
          if (!tName) continue;
          const removed = fellThreat(session, tName);
          if (!removed) {
            diagnostics.push(makeDiagnostic(turn, 'warn', 'THREAT_NOT_FOUND', diagNotFound('threat', tName), c.raw, true));
            continue;
          }
          logLedger('threat', fillDiagTemplate(i18n.t.stage.threatEliminated, { name: removed.name }));
          announce(fillDiagTemplate(i18n.t.stage.threatDefeatedAnnounce, { name: removed.name }));
          break;
        }
        case 'zone_alert': {
          const zName = (c.zone || c.name || '').trim();
          if (!zName || !session.zoneGraph || !session.zoneGraph.nodes) break;
          const target = Object.values(session.zoneGraph.nodes).find(
            (n) => n.name.toLowerCase() === zName.toLowerCase() || n.id.toLowerCase() === zName.toLowerCase()
          );
          if (target) {
            const rawAlert = String(c.zoneAlert || 'normal').toLowerCase();
            target.alertLevel = (['normal', 'heightened', 'lockdown', 'hostile'].includes(rawAlert) ? rawAlert : 'normal') as 'normal' | 'heightened' | 'lockdown' | 'hostile';
            logLedger('loc', `Alert in ${target.name}: ${target.alertLevel}`);
          }
          break;
        }
        case 'check':
          break;
      }
    } catch (err) {
      diagnostics.push(
        makeDiagnostic(turn, 'warn', 'COMMAND_FAILED', String((err as Error)?.message || err).slice(0, 200), (c as any)?.raw),
      );
    }
  }

  session.revision += 1;
  enforceActiveCaps(session, turn, logLedger, diagnostics);
  return diagnostics;
}


function enforceActiveCaps(
  session: StageSessionState,
  turn: number,
  logLedger: (kind: string, text: string) => void,
  diagnostics: Diagnostic[],
): void {
  const clocks = session.activeClocks || [];
  if (clocks.length > MAX_ACTIVE_CLOCKS) {
    const resolvedIdx = clocks.findIndex((c) => c.is_active === false);
    const victim = resolvedIdx >= 0 ? clocks[resolvedIdx] : clocks[0];
    if (victim) {
      session.activeClocks = clocks.filter((c) => c !== victim);
      const quiet = resolvedIdx >= 0;
      logLedger('clock', fillDiagTemplate(i18n.t.stage.clockArchived, { name: victim.name }));
      diagnostics.push(
        makeDiagnostic(turn, quiet ? 'info' : 'warn', quiet ? 'CLOCK_ARCHIVED' : 'CLOCK_CAP_REACHED', fillDiagTemplate(i18n.t.stage.clockArchived, { name: victim.name }), undefined, !quiet),
      );
      return enforceActiveCaps(session, turn, logLedger, diagnostics);
    }
  }
  const quests = session.activeQuests || [];
  if (quests.length > MAX_ACTIVE_QUESTS) {
    const resolvedIdx = quests.findIndex((q) => q.status === 'completed' || q.status === 'failed');
    const victim = resolvedIdx >= 0 ? quests[resolvedIdx] : quests[0];
    if (victim) {
      session.activeQuests = quests.filter((q) => q !== victim);
      const quiet = resolvedIdx >= 0;
      logLedger('quest', fillDiagTemplate(i18n.t.stage.questArchived, { name: victim.title }));
      diagnostics.push(
        makeDiagnostic(turn, quiet ? 'info' : 'warn', quiet ? 'QUEST_ARCHIVED' : 'QUEST_CAP_REACHED', fillDiagTemplate(i18n.t.stage.questArchived, { name: victim.title }), undefined, !quiet),
      );
      return enforceActiveCaps(session, turn, logLedger, diagnostics);
    }
  }
  const npcs = session.npcs || [];
  if (npcs.length > MAX_NPCS_ROSTER) {
    const goneIdx = npcs.findIndex((n) => !n.active);
    const victim = goneIdx >= 0 ? npcs[goneIdx] : npcs[0];
    if (victim) {
      session.npcs = npcs.filter((n) => n !== victim);
      const quiet = goneIdx >= 0;
      logLedger('npc', fillDiagTemplate(i18n.t.stage.npcArchived, { name: victim.name }));
      diagnostics.push(
        makeDiagnostic(turn, quiet ? 'info' : 'warn', quiet ? 'NPC_ARCHIVED' : 'NPC_ROSTER_CAP', fillDiagTemplate(i18n.t.stage.npcArchived, { name: victim.name }), undefined, !quiet),
      );
      return enforceActiveCaps(session, turn, logLedger, diagnostics);
    }
  }
}
