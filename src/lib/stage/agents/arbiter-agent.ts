import type { SoulStageScene, StageSessionState, PendingCheck, StageChoice, ItemCategory, QuestStatus, TurnMode } from '../schema/contracts';
import type { StateCommand, Diagnostic, OptionalVerb } from '../../utils/stage-tags';
import { assembleSharedStagePrefix } from '../prompt/builder';
import type { StagePromptBudget } from '../prompt/sections';
import { makeDiagnostic, normalizeQuestStatus } from '../../utils/stage-tags';
import { difficultyLadder, isDiceActive } from '../schema/constants';
import { sanitizeItemName } from '../engine/apply';
import { stripReasoningForPrompt } from '../../utils/reasoning-tags';
import { isQuestGateLocked } from '../engine/manual';
import { normalizeItemTags } from '../engine/manual';
import { currentZoneNode, getVisibleExits } from '../engine/world-zones';
import { getFactionStanding } from '../engine/factions';
import { computeTension } from '../engine/tension';
import { appLogger } from '../../utils/logger';
export interface ArbiterPromptResult {
  messages: Array<{ role: 'system' | 'user'; content: string }>;
  systemPrompt: string;
  userPrompt: string;
}
export interface ArbiterParsedOutput {
  commands: StateCommand[];
  check: PendingCheck | null;
  choices: StageChoice[];
  bg?: string | null;
  ambient?: string | null;
  diagnostics: Diagnostic[];
}
function verbEnabled(scene: SoulStageScene, verb: OptionalVerb): boolean {
  const list = scene?.optional_verbs;
  return !Array.isArray(list) || list.includes(verb);
}
function enabledVerbLines(scene: SoulStageScene, verb: OptionalVerb, line: string): string[] {
  return verbEnabled(scene, verb) ? [line + ','] : [];
}
export function buildArbiterPrompt(
  scene: SoulStageScene,
  session: StageSessionState,
  playerAction: string,
  narratorNarration: string,
  mode: TurnMode = 'say',
  budget?: StagePromptBudget,
): ArbiterPromptResult {
  const shared = assembleSharedStagePrefix(scene, session, playerAction, mode, budget);
  const ruleset = scene.ruleset || 'd20';
  const difficulty = scene.difficulty || 'normal';
  const ladder = difficultyLadder(difficulty);
  const diceEnabled = isDiceActive(scene);
  const sceneStats = buildSceneStatsBlock(session, scene);
  const rulesetDirective =
    !diceEnabled || ruleset === 'narrative'
      ? 'Ruleset: Narrative Free (No dice checks. Do NOT output any checks in choices or check fields).'
      : ruleset === 'pbta'
        ? 'Ruleset: 2d6 PbtA (10+ full success, 7-9 mixed success with cost, 6- failure).'
        : ruleset === 'd100'
          ? 'Ruleset: D100 roll-under skill (<= 1/5 skill = Extreme, 96-100 = Fumble).'
          : `Ruleset: d20 vs DC. Difficulty ladder: Easy DC ${ladder[0]}, Normal DC ${ladder[1]}, Hard DC ${ladder[2]}.`;

  const schema = [
    '{',
    '  "state_commands": [',
    '    { "verb": "hp", "actor": "CompanionName or null for hero", "delta": -3 },',
    '    { "verb": "clock", "name": "Exact Clock Name", "delta": 1 },',
    '    { "verb": "newclock", "name": "New Clock Name", "segments": 4, "finisher": "Consequence text" },',
    '    { "verb": "resolveclock", "name": "Exact Clock Name" },',
    '    { "verb": "quest", "title": "Exact Quest Title", "status": "completed|failed|active (also accepts done|complete for completed)", "objective": "Exact objective text to mark complete (optional, for stepwise progress)", "objectiveIndex": 0 },',
    '    { "verb": "newquest", "title": "New Quest Title", "description": "Quest summary", "objectives": ["Find the key", "Open the vault"], "requiresItem": "Item Name (optional gate: the quest cannot resolve until the hero has this)", "rewardTitle": "Honorary title granted on completion (optional, grants a real check bonus)", "rewardBonusStat": "Stat it boosts, empty = all checks (optional)", "rewardBonusValue": 1, "rewardGold": 50, "rewardItem": "Item Name (optional)" },',
    '    { "verb": "threat", "name": "Enemy or Hazard Name", "hp": 12, "note": "short tactical note (optional)" },',
    '    { "verb": "strike", "name": "Exact Threat Name", "damage": 5 },',
    '    { "verb": "fell", "name": "Exact Threat Name" },',
    '    { "verb": "item", "actor": "hero or CompanionName", "name": "Exact Item Name", "qty": 1, "take": false, "category": "weapon|armor|tool|consumable|key|treasure|quest|misc", "description": "Lore flavor text", "slot": "head|armor|main_hand|off_hand|accessory|ring", "tags": "silent, glowing (optional soft flavor words)", "useEffect": "heal 6 | damage 4 | gold -10 | tracker Name -1 | status Name 3 (optional, consumable/tool/treasure only; may end with \'if poisoned\' or \'when hp below 8\')", "requiresItem": "Item Name (optional gate)", "charges": 3, "rechargeTurns": 4, "soak": 2, "grants": "Melee +1", "damage": "1d8+2" },',
    '    { "verb": "loc", "zone": "New Location Name" },',
    '    { "verb": "time", "zone": "Morning|Day|Evening|Night" },',
    '    { "verb": "weather", "zone": "Weather Description" }',
    ...enabledVerbLines(scene, 'status', '    { "verb": "status", "actor": null, "name": "Status Name", "turns": 3, "clear": false }'),
    ...enabledVerbLines(scene, 'skill', '    { "verb": "skill", "actor": null, "name": "SkillName", "delta": 1 }'),
    ...enabledVerbLines(scene, 'npc', '    { "verb": "npc", "name": "NPC Name", "description": "Archetype", "value": "Personality" }'),
    ...enabledVerbLines(scene, 'npcdel', '    { "verb": "npcdel", "name": "NPC Name" }'),
    ...enabledVerbLines(scene, 'move', '    { "verb": "move", "name": "CharacterName", "zone": "Location" }'),
    ...enabledVerbLines(scene, 'rel', '    { "verb": "rel", "actor": "hero", "name": "CompanionName", "delta": 1 }'),
    ...enabledVerbLines(scene, 'gold', '    { "verb": "gold", "delta": 15 }'),
    ...enabledVerbLines(scene, 'faction', '    { "verb": "faction", "name": "Faction Name", "delta": 15, "reason": "Aided faction member" }'),
    ...enabledVerbLines(scene, 'ability', '    { "verb": "ability", "name": "Ability Name", "mode": "unlock|use" }'),
    ...enabledVerbLines(scene, 'zone_alert', '    { "verb": "zone_alert", "zone": "Zone Name", "mode": "normal|heightened|lockdown|hostile" }'),
    '    { "verb": "newzone", "name": "New Location Name", "type": "safe|settlement|wilderness|dungeon|hazardous", "from": "Existing Zone Name (defaults to current zone)", "bg": "backdrop path (optional)" },',
    '    { "verb": "ability", "name": "New Ability Name", "mode": "create", "description": "What it does", "category": "combat|magic|tech|social|stealth|survival|perk", "cooldownTurns": 2, "effect": "Heal 6", "effectType": "heal_hp|damage|mod_tracker|apply_status", "effectValue": 6, "costHp": 0, "costGold": 0 },',
    '    { "verb": "fact", "key": "short_snake_case_key", "value": "Crucial canon fact established" },',
    '    { "verb": "beat", "action": "reach|skip", "text": "Exact milestone text (omit for the current one)" }',
    '  ],',
    '  "choices": [',
    '    {',
    '      "text": "Short actionable button label in current scene language (e.g. \'Ask the merchant about rare wares\')",',
    '      "prompt": "Immersive in-character role play action in current scene language posted to chat when chosen with *actions in italics* and dialogue in quotes (e.g. \'*Inspects the counter and speaks quietly to the merchant:* \\"Tell me, friend, do you carry anything unusual?\\"\')",',
    '      "type": "encounter|discovery|visitor|twist|romance|rest|none (rest = quiet downtime action: camp, talk, tend wounds, explore calmly)",',
    '      "companion": "CompanionName or null (optional: set when this tactical idea/initiative is suggested by a party member based on their personality)",',
    '      "recipient": "Exact name of the active companion or NPC addressed by this choice, or null",',
    '      "faction": { "factionId": "FactionName", "label": "Faction context" },',
    '      "ability": { "abilityId": "AbilityName", "label": "Ability activation" },',
    '      "check": { "stat": "Persuasion|Stealth|Athletics", "dc": 12, "dcWord": "easy|normal|hard" }',
    '    }',
    '  ],',
    '  "bg": "assets/backgrounds/tavern_hall.png" | null,',
    '  "ambient": "audio track path or name" | null',
    '}',
  ];
  const arbiterSystemDirective = [
    '### State Arbiter & Rules Engine',
    'You are the analytical Game Arbiter of this tabletop RPG session.',
    'Your task is to analyze the Player Action and the resulting Game Master Narration, evaluate all mechanical consequences, and output a single valid JSON object.',
    rulesetDirective,
    '',
    '### JSON Output Schema:',
    'Respond ONLY with a valid JSON object matching this schema:',
    ...schema,
    '',
    '<rules_for_state_commands>',
    '- Extract mechanical consequences from the narrative (damage, items, clocks, quests). NPC arrivals are decided by the NPC rules below; the narrator only describes the surroundings.',
    '- If no state changes occurred for a specific property, omit that command or leave state_commands empty.',
    '- Cap active danger clocks to at most 4 simultaneous threats (the engine hard-caps the live list at the same number and will archive the oldest live one if you exceed it). Advance existing clocks with `clock` ONLY if they are already present in Active Danger Clocks. To create a NEW clock or countdown, use `newclock`. To retire a threat the hero has already defused WITHOUT filling it (a bomb disarmed, a guard persuaded, a plot abandoned), use `resolveclock`.',
    '- Progress or complete existing quests when milestones are reached (use status "completed"; "done"/"complete" are accepted as aliases). Mark stepwise progress with "objective" (exact objective text) when only a sub-step is done — the engine completes the objective and only auto-completes the quest when all objectives are done. Introduce new quests with `newquest` only for significant new narrative objectives.',
    '- Quest gates: a quest marked "[gated: ... missing, do not complete]" requires an item the hero does not carry. Do NOT mark it completed. Keep the quest open and let the scene surface where that item could be found.',
    '- For items, do NOT output generic placeholder names like "Item", "Item Name", or "Unknown Item". Provide clean concrete names without quotation marks or "+N" suffixes. Include short descriptive lore text in "description". Use "take": false (boolean) for gaining/finding items, and "take": true ONLY for losing/spending items.',
    '</rules_for_state_commands>',
    '',
    '<equipment_rules>',
    '- Gear the hero WIELDS must declare its numbers so the table and the story agree: "soak" on armour/shield (damage absorbed while held), "grants" as "<Stat> +N" (skill bonus while held, capped), "damage" as "1d8+2" (what a hit is worth — the GM is told this, never rolled by code). "slot" decides where it is worn. Items with none of these are still perfectly valid — they just matter only in prose.',
    '- **item gating and charges (optional):**',
    '  - "requiresItem": "<Item Name>" makes a new item inert until the hero already carries that item. Use it for keys that need a lockpick, scrolls that need a sigil — it is how item chains form.',
    '  - "charges": N with "rechargeTurns": M gives gear a rhythm: N uses, then one charge returns every M turns. Use for torches, wands, grenades, anything that should be a decision rather than a single-use prop.',
    '  - Do NOT set "charges" on consumables — their stack size already limits them.',
    '- **tags rules (soft flavor, not rules):** use "tags" to tell the GM HOW an item feels or behaves in fiction: silent, glowing, holy, rusted, fragile, warm, humming, wet, cursed. Tags are words the GM weaves into narration — they never roll dice and never change numbers. Give 1-3 short lowercase tags per item.',
    '</equipment_rules>',
    '',
    '<use_effect_rules>',
    '- **useEffect rules (read carefully):**',
    '  - Declare "useEffect" ONLY when the item has a clear mechanical use that the player can trigger: healing, spending currency, consuming a tracker charge, or applying a status.',
    '  - DO NOT declare useEffect for: keys, quest items, lore documents, gifts, weapons, armor, or any item whose use is purely narrative or unknown.',
    '  - DO NOT invent tracker names. Use ONLY trackers listed in "Current Scene Stats" below. If no tracker matches the item\'s use, omit useEffect.',
    '  - DO NOT invent status names. Use ONLY statuses already active in the scene, or omit useEffect.',
    '  - Valid DSL: heal N, damage N, gold N, tracker Name N, status Name N. Effects are applied by the engine on use; the GM only narrates the outcome.',
    '  - Examples: a healing potion gets "heal 6"; a torch gets "tracker Torchlight -1"; a bribe gets "gold -10"; a blessing scroll gets "status Blessed 3".',
    '  - Counter-examples: a door key gets NO useEffect; a love letter gets NO useEffect; a sword gets NO useEffect (weapons do not self-activate).',
    '  - Effect rules by category: consumables, tools and treasures may carry ANY effect. Weapons and armour may only carry a COST or a BUFF — "tracker X -1" (spends a shared reserve) or "status Name N" (grants a condition). NEVER put "heal" or "damage" on a weapon or armour: that would mean the wielder hurts or heals themselves by using it, and the engine drops the declaration.',
    '  - Optional conditions: append "if <status>" or "when <tracker>" / "when hp below N" to make the effect conditional (e.g. "heal 6 if poisoned", "damage 4 when hp below 8", "gold -10 if has Torchlight"). A conditional effect that does not fire is narration, not failure.',
    '</use_effect_rules>',
    '',
    '<choice_generation_rules>',
    '- For dialogue addressed to a specific character, set "recipient" to their exact cast name and name them in the prompt. "companion" identifies who proposed the idea; it does not identify who should answer.',
    '- For choices, provide 2-4 tactically diverse options. For each choice provide both "text" (concise 3-7 word button label) AND "prompt" (detailed in-character roleplay action/dialogue with *actions in italics* and quotes for dialogue). When party companions are present, attribute 1 (or at most 2) choices to a specific companion via "companion": "CompanionName" if that idea reflects their unique expertise, class, or personality. If an upcoming choice involves a risky or uncertain action, attach "check": { "stat": "SkillName", "dc": number, "dcWord": "easy|normal|hard" } to that choice.',
    '- **CONTEXTUAL ITEM-DRIVEN CHOICES (Selective & Tactical):** Do NOT spam item options in ordinary conversation or peaceful exploration. ONLY when the immediate situation presents a specific physical obstacle, hazard, wound, darkness, lock, or tactical challenge that directly corresponds to an available tool, key, potion, or consumable in the party\'s pack, you may offer at most ONE (1) creative item-use choice (e.g., using lockpicks on a stuck mechanism, lighting a torch in pitch darkness, or applying a healing draught to a wounded ally). Keep standard dialogue, observation, and skill-based approaches as the primary options.',
    '- CRITICAL SITUATION CHOICES: when the party is in grave peril (Hero/ally <= 25% HP, downed ally, threat clock nearly full, or a live threat), ensure at least one choice provides an emergency survival, tactical defense, triage/healing, or retreat option.',
    '- REST CHOICES: when the Tension line says calm, or a rest is in progress, or a crisis was just resolved (victory cooldown), include at least one choice with "type": "rest" — a genuinely quiet action (make camp, talk things over, tend wounds, scout calmly, tie up loose ends). A rest choice must NEVER smuggle in danger: no ambush during camp, no stranger with a knife, no "quiet before the storm" twist hidden inside. Rest means rest.',
    '- CALM TRIO (MANDATORY in calm/rest/victory-cooldown): include a rest action, a conversation about a concrete topic if a character is present (set "recipient" to their exact name), and a next step linked to a visible exit, quest, clock, or clue.',
    '</choice_generation_rules>',
    '',
    '<pacing_rules>',
    ...(verbEnabled(scene, 'npc') ? [
      '- Introduce a new named NPC when the party seeks a plausible contact and no suitable character is present, or when a new local can naturally provide a clue or interaction. Register them this turn with an "npc" command giving their name, role and personality. The preset cast is only the starting roster. Use "npcdel" for NPCs who have actually left, where enabled. Respect the active NPC limit and never add a duplicate.',
    ] : []),
    '- Read the Tension line in Current Scene Stats as the campaign pulse and OBEY the Narrative Rhythm block. Calm after victory is a valley (max 2 turns), not a void to fill — a silent valley with no hook and no exit is a pacing bug.',
    '- VICTORY COOLDOWN (narrow, max 2 turns): within 2 turns of a resolved MAJOR crisis, NEVER open an UNPREPARED front out of nowhere: no surprise ambushes, no instant replacement enemies, no untelegraphed clocks/trials. But telegraphed continuations are REQUIRED: a foreshadowed threat arriving, a quest that naturally follows from what just happened, fallout that was set up earlier, a friendly arrival / rumor / find. The cooldown bans ambushes, not consequences — never answer victory with pure stillness.',
    '- REST TURNS: when the player action carries a "[Rest: ...]" marker, the engine already applied recovery. Freeze ESCALATION only: NO clock advances, NO new threats, NO danger of any kind. Story still moves: you MUST include one quiet hook (non-danger quest step, friendly NPC arrival, useful find, calm talk with a concrete topic, loose end) and point at one visible next step. Rest means no danger — not no story.',
    '- TELEGRAPHING: any NEW danger must be foreshadowed at least one full turn before it lands. Danger that appears with zero warning is a pacing bug, not drama. When in doubt during calm, telegraph instead of striking: a distant howl, a warned-about patrol, a clock that starts ticking. Every calm turn must end with a visible thread forward.',
    '- THREATS, not narration: flesh-and-blood opposition MUST be a "threat" entity (threat verb with HP) — never prose-only enemies. Damage-dealing abilities and strikes target threats by exact name; when the last live threat falls, the crisis is over: resolve clocks, complete quests, and start the victory cooldown instead of spawning replacements.',
    '- Quest rewards: grant a rewardTitle (with a small check bonus) only for genuinely significant quests, plus gold or an item when fitting. Titles are real mechanics, not flavor.',
    '- NEW ABILITIES are born, not improvised: you may create an ability ONLY as a quest reward or a story milestone (a trainer, a blessing, a mastered technique), using the "ability" verb with mode "create" and full fields. Never hand out combat powers mid-fight out of nowhere; cooldown 2+ turns for combat/magic, perks at most +2.',
    '- NEW ZONES are discovered, not teleported to: when the party pushes into the unknown or a telegraphed region opens up, use the "newzone" verb (name, type, from-where, optional threat/bg) so the map grows. The party still must travel there through exits — the verb only charts the land.',
    '</pacing_rules>',
    '',
    '<privacy_rules>',
    '- A player action marked as a private whisper (for one named character) or a private thought is FORBIDDEN material: never base state_commands, facts, quests, clocks, threats, or choices on its content. Treat it as context that the world never heard.',
    '- Never expose a whisper or thought through choices: no choice may quote, paraphrase, or act on the secret. Choices must be answerable by what happened openly.',
    '- When the player action carries a "[Rest: ...]" marker it is public party business, not a secret — normal rules apply.',
    '</privacy_rules>',
    '',
    '<critical_dice_rules>',
    '- CRITICAL DICE TIMING RULE: Dice rolls exist only on choices. There is NO top-level "check" in this schema; never emit one. If an upcoming choice involves a risky or uncertain action, attach "check" to that choice so the player rolls before the action is narrated. Do not create a check for an action the GM has already narrated.',
    '- CRITICAL ITEM EFFECT RULE: when the narration contains "[Uses Item: NAME (applied: ...)]", the engine has ALREADY applied that mechanical effect in code. Do NOT repeat it. Specifically: do NOT emit "hp" or "gold" for the applied amount, do NOT re-add the status it granted, and do NOT emit {"verb":"item","take":true} for that item — it was already consumed. Narrate around it, not on top of it. Only report NEW consequences the narration introduced (a side effect, a discovery, a complication).',
    '- CRITICAL BACKDROP RULE: "bg" moves the whole party to another mapped location WITHOUT travel — so output it ONLY when the narration explicitly describes the party arriving/entering a different location from the "Known locations" list above, and copy its bg path verbatim. In every other case output "bg": null. Never invent bg paths: an unknown path is ignored and the current backdrop stays.',
    '- Respond with valid JSON ONLY. No markdown formatting, no explanations outside the JSON object.',
    '</critical_dice_rules>',
  ].join('\n');
  const system = [shared.systemPrefix, sceneStats, arbiterSystemDirective].filter(Boolean).join('\n\n');
  const user = [
    shared.userPrefix,
    '',
    '### Game Master (Narration):',
    narratorNarration.trim(),
    '',
    '[State Arbiter Task]',
    'Analyze the above events and output the mechanical JSON state update and next choices.',
  ].join('\n');
  return {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    systemPrompt: system,
    userPrompt: user,
  };
}
function buildSceneStatsBlock(session: StageSessionState, scene: SoulStageScene): string {
  const lines: string[] = ['### Current Scene Stats (ground all effects in these facts):'];
  const r = session.resources || {};
  lines.push(`- Hero HP: ${r.hp ?? 20}/${r.maxHp ?? 20}, Gold: ${r.gold ?? 0}`);
  const activeNpcs = (session.npcs || []).filter((npc) => npc.active);
  const npcCap = Math.max(1, Math.min(8, Number(scene.npc_cap ?? 3) || 3));
  lines.push(`- Active NPCs (${activeNpcs.length}/${npcCap}): ${activeNpcs.map((npc) => npc.name).join(', ') || 'none'}.`);

  const trackers = (session.customResources || []).filter((t) => !t.hidden);
  if (trackers.length > 0) {
    lines.push(`- Trackers: ${trackers.map((t) => `${t.name} (${t.value}/${t.max ?? '∞'})`).join(', ')}`);
  } else {
    lines.push('- Trackers: none');
  }

  const statuses = [
    ...(session.playerStatuses || []).map((s) => s.name),
    ...Object.values(session.actors || {}).flatMap((a) => (a.statuses || []).map((s) => s.name)),
  ];
  if (statuses.length > 0) {
    lines.push(`- Active statuses: ${[...new Set(statuses)].join(', ')}`);
  } else {
    lines.push('- Active statuses: none');
  }

  const quests = (session.activeQuests || []).filter((q) => q.status === 'active');
  if (quests.length > 0) {
    lines.push(
      `- Open quests: ${quests
        .map((q) => {
          const gate = (q.requiresItem || '').trim();
          if (!gate) return q.title;
          const held = !isQuestGateLocked(session, q);
          return `${q.title} [gated: needs "${gate}" — ${held ? 'carried' : 'missing, do not complete'}]`;
        })
        .join(', ')}`,
    );
  }

  const clocks = (session.activeClocks || []).filter((c) => c.is_active !== false);
  if (clocks.length > 0) {
    lines.push(`- Ticking clocks: ${clocks.map((c) => `${c.name} (${c.filled}/${c.segments})`).join(', ')}`);
  }

  const tension = computeTension(session);
  const cool = tension.turnsSinceCrisis != null ? `crisis resolved ${tension.turnsSinceCrisis} turn(s) ago` : 'no crisis resolved recently';
  lines.push(`- Tension: ${tension.level}/100 (${tension.band}); ${tension.drivers.join('; ')}; ${cool}${tension.resting ? '; REST IN PROGRESS' : ''}.`);

  const threats = (session.threats || []).filter((t) => t && Number(t.hp) > 0);
  if (threats.length > 0) {
    lines.push(`- Live threats (the ONLY valid damage targets): ${threats.map((t) => `${t.name} (${t.hp}/${t.maxHp} HP)`).join(', ')}. Damage abilities auto-target the single live threat; strike by exact name otherwise.`);
  }

  const titles = session.titles || [];
  if (titles.length > 0) {
    lines.push(`- Earned titles (real check bonuses): ${titles.map((t) => `${t.name}${t.bonusValue ? ` (+${t.bonusValue}${t.bonusStat ? ` ${t.bonusStat}` : ''})` : ''}`).join(', ')}.`);
  }

  const factions = session.factions || scene?.factions || [];
  if (factions.length > 0) {
    lines.push(`- Factions: ${factions.map((f) => `${f.name} (${f.standing || getFactionStanding(f.reputation ?? 0)}, ${(f.reputation ?? 0) >= 0 ? '+' : ''}${f.reputation ?? 0})`).join(', ')}`);
  }

  const abilities = (session.abilities || scene?.abilities || []).filter((a) => a.unlocked !== false);
  if (abilities.length > 0) {
    const ready = abilities.filter((a) => (a.currentCooldown ?? 0) <= 0);
    const onCd = abilities.filter((a) => (a.currentCooldown ?? 0) > 0);
    const readyStr = ready.map((a) => a.name).join(', ') || 'none';
    const cdStr = onCd.map((a) => `${a.name} (${a.currentCooldown}t)`).join(', ');
    lines.push(`- Ready Abilities: ${readyStr}${cdStr ? ` | On CD: ${cdStr}` : ''}`);
  }

  const partyGear: string[] = [];
  for (const i of session.playerInventory || []) {
    if (i?.category === 'tool' || i?.category === 'consumable' || i?.category === 'key' || i?.useEffect || i?.charges || i?.category === 'quest') {
      const details = [i.name, i.useEffect, typeof i.charges === 'number' ? `${i.charges} chg` : ''].filter(Boolean);
      partyGear.push(`Hero: ${details.join(' - ')}`);
    }
  }
  for (const a of Object.values(session.actors || {})) {
    for (const i of a?.inventory || []) {
      if (i?.category === 'tool' || i?.category === 'consumable' || i?.category === 'key' || i?.useEffect || i?.charges || i?.category === 'quest') {
        const details = [i.name, i.useEffect, typeof i.charges === 'number' ? `${i.charges} chg` : ''].filter(Boolean);
        partyGear.push(`${a.displayName || 'Companion'}: ${details.join(' - ')}`);
      }
    }
  }
  if (partyGear.length > 0) {
    lines.push(`- Carried party tools & usable gear: ${partyGear.slice(0, 8).join('; ')}`);
  }

  const curZone = session.zoneGraph ? currentZoneNode(session, scene) : null;
  const exits = curZone ? getVisibleExits(session, scene) : [];
  if (curZone) {
    const exitStrs = exits.map((e) => `${e.targetNode.name} (${e.connection.pathType}${e.canTravel ? '' : ` [locked: ${e.lockedReason}]`})`);
    lines.push(`- Spatial Zone: ${curZone.name} [Type: ${curZone.type}, Threat: ${curZone.threatLevel}]${exitStrs.length > 0 ? ` — Exits: ${exitStrs.join(', ')}` : ''}`);
  }

  const mapEntries = (scene?.location_map || []).filter((l) => l?.name || l?.bg).slice(0, 10);
  if (mapEntries.length > 0) {
    lines.push(`- Known locations (current: ${session.worldState?.location || scene?.starting_location || 'unknown'}): ${mapEntries.map((l) => `"${l.name}" [bg: ${l.bg || scene?.starting_bg || 'none'}]`).join('; ')}`);
  }

  return lines.join('\n');
}


export function extractAndParseJson(raw: string): any {
  if (!raw || typeof raw !== 'string') return null;

  let cleaned = stripReasoningForPrompt(raw).trim();

  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.substring(firstBrace, lastBrace + 1);
  }

  cleaned = cleaned.replace(/^\s*\/\/.*$/gm, '');

  cleaned = cleaned.replace(/,\s*([\}\]])/g, '$1');

  try {
    return JSON.parse(cleaned);
  } catch (firstErr) {
    try {
      const repaired = cleaned
        .replace(/(["'])(?:(?=(\\?))\2[\s\S])*?\1/g, (match) => {
          return match.replace(/\n/g, '\\n').replace(/\r/g, '\\r');
        })
        .replace(/,\s*([\}\]])/g, '$1');
      return JSON.parse(repaired);
    } catch {
      appLogger.warn('ArbiterAgent', `JSON parse failed on raw output: ${String(firstErr).slice(0, 200)}`);
      return null;
    }
  }
}


export function parseArbiterOutput(
  rawOutput: string,
  context: {
    turn: number;
    scene?: SoulStageScene;
  },
): ArbiterParsedOutput {
  const { turn, scene } = context;
  const diagnostics: Diagnostic[] = [];

  const parsed = extractAndParseJson(rawOutput);
  if (!parsed || typeof parsed !== 'object') {
    diagnostics.push(
      makeDiagnostic(
        turn,
        'warn',
        'ARBITER_JSON_INVALID',
        'State Arbiter returned unparseable JSON; state was preserved.',
        rawOutput.slice(0, 300),
      ),
    );
    return {
      commands: [],
      check: null,
      choices: [],
      bg: null,
      ambient: null,
      diagnostics,
    };
  }

  const commands: StateCommand[] = [];
  if (Array.isArray(parsed.state_commands)) {
    for (const rawCmd of parsed.state_commands) {
      if (!rawCmd || typeof rawCmd !== 'object' || !rawCmd.verb) continue;
      const verb = String(rawCmd.verb).trim().toLowerCase();

      try {
        let nameVal = rawCmd.name ? String(rawCmd.name).trim() : undefined;
        let qtyVal = typeof rawCmd.qty === 'number' ? Math.max(1, rawCmd.qty) : undefined;
        if (verb === 'beat' && !nameVal && typeof rawCmd.text === 'string') {
          nameVal = rawCmd.text.trim().slice(0, 200);
        }
        if (verb === 'item' && nameVal) {
          const sanitized = sanitizeItemName(nameVal);
          nameVal = sanitized.name;
          if (sanitized.qtyBonus && !qtyVal) qtyVal = sanitized.qtyBonus;
        }

        let isTake = false;
        if (typeof rawCmd.take === 'boolean') {
          isTake = rawCmd.take;
        } else if (typeof rawCmd.take === 'string') {
          const t = rawCmd.take.trim().toLowerCase();
          isTake = t === 'true' || t === 'take' || t === 'remove' || t === 'drop' || t === 'delete' || t === '-';
        } else if (typeof rawCmd.mode === 'string') {
          const m = rawCmd.mode.trim().toLowerCase();
          isTake = m === 'take' || m === 'remove' || m === 'drop' || m === 'delete' || m === '-';
        } else if (typeof rawCmd.action === 'string') {
          const a = rawCmd.action.trim().toLowerCase();
          isTake = a === 'take' || a === 'remove' || a === 'drop' || a === 'delete' || a === '-';
        } else if (typeof rawCmd.qty === 'number' && rawCmd.qty < 0) {
          isTake = true;
        } else if (typeof rawCmd.delta === 'number' && rawCmd.delta < 0) {
          isTake = true;
        }

        const cmd: StateCommand = {
          verb: verb as any,
          raw: JSON.stringify(rawCmd),
          actor: rawCmd.actor ? String(rawCmd.actor).trim() : null,
          name: nameVal,
          delta: typeof rawCmd.delta === 'number' ? rawCmd.delta : undefined,
          qty: qtyVal,
          take: isTake,
          category: rawCmd.category as ItemCategory,
          status: normalizeQuestStatus(rawCmd.status) ?? (typeof rawCmd.status === 'string' ? (rawCmd.status as QuestStatus) : undefined),
          title: rawCmd.title ? String(rawCmd.title).trim() : undefined,
          description: rawCmd.description ? String(rawCmd.description).trim() : undefined,
          objective: typeof rawCmd.objective === 'string' && rawCmd.objective.trim() ? String(rawCmd.objective).trim().slice(0, 200) : undefined,
          objectiveIndex: typeof rawCmd.objectiveIndex === 'number' && Number.isFinite(rawCmd.objectiveIndex) ? Math.max(0, Math.trunc(rawCmd.objectiveIndex)) : undefined,
          useEffect: rawCmd.useEffect ? String(rawCmd.useEffect).trim().slice(0, 120) : undefined,
          tags: normalizeItemTags(rawCmd.tags),
          slot: typeof rawCmd.slot === 'string' ? (rawCmd.slot as any) : undefined,
          requiresItem: rawCmd.requiresItem ? String(rawCmd.requiresItem).trim().slice(0, 80) : undefined,
          charges: typeof rawCmd.charges === 'number' ? Math.max(0, Math.min(99, Math.trunc(rawCmd.charges))) : undefined,
          rechargeTurns: typeof rawCmd.rechargeTurns === 'number' ? Math.max(0, Math.min(99, Math.trunc(rawCmd.rechargeTurns))) : undefined,
          soak: typeof rawCmd.soak === 'number' ? Math.max(0, Math.min(20, Math.trunc(rawCmd.soak))) : undefined,
          grants: rawCmd.grants ? String(rawCmd.grants).trim().slice(0, 40) : undefined,
          damage: rawCmd.damage ? String(rawCmd.damage).trim().slice(0, 40) : undefined,
          segments: typeof rawCmd.segments === 'number' ? rawCmd.segments : undefined,
          finisher: rawCmd.finisher ? String(rawCmd.finisher).trim() : undefined,
          key: rawCmd.key ? String(rawCmd.key).trim() : undefined,
          value: rawCmd.value !== undefined ? String(rawCmd.value) : undefined,
          stat: rawCmd.stat ? String(rawCmd.stat).trim() : undefined,
          beatAction: typeof rawCmd.beatAction === 'string'
            ? (rawCmd.beatAction.toLowerCase() === 'skip' ? 'skip' : 'reach')
            : typeof rawCmd.action === 'string'
              ? (rawCmd.action.toLowerCase() === 'skip' ? 'skip' : undefined)
              : undefined,
          dc: typeof rawCmd.dc === 'number' ? rawCmd.dc : undefined,
          dcWord: rawCmd.dcWord,
          reason: rawCmd.reason ? String(rawCmd.reason).trim() : undefined,
          zone: rawCmd.zone ? String(rawCmd.zone).trim() : undefined,
          mode: rawCmd.mode,
          variable: rawCmd.variable ? String(rawCmd.variable).trim() : undefined,
          varMode: rawCmd.varMode,
          turns: typeof rawCmd.turns === 'number' ? rawCmd.turns : rawCmd.turns === null ? null : undefined,
          clear: !!rawCmd.clear,
          factionId: rawCmd.factionId ? String(rawCmd.factionId).trim() : undefined,
          factionDelta: typeof rawCmd.delta === 'number' ? rawCmd.delta : undefined,
          factionReason: rawCmd.reason ? String(rawCmd.reason).trim() : undefined,
          threatHp: typeof rawCmd.hp === 'number' && Number.isFinite(rawCmd.hp) ? Math.max(1, Math.min(999, Math.trunc(rawCmd.hp))) : undefined,
          threatNote: typeof rawCmd.note === 'string' && rawCmd.note.trim() ? String(rawCmd.note).trim().slice(0, 160) : undefined,
          rewardTitle: typeof rawCmd.rewardTitle === 'string' && rawCmd.rewardTitle.trim() ? String(rawCmd.rewardTitle).trim().slice(0, 80) : undefined,
          rewardTitleDescription: typeof rawCmd.rewardTitleDescription === 'string' ? String(rawCmd.rewardTitleDescription).trim().slice(0, 200) : undefined,
          rewardBonusStat: typeof rawCmd.rewardBonusStat === 'string' ? String(rawCmd.rewardBonusStat).trim().slice(0, 40) : undefined,
          rewardBonusValue: typeof rawCmd.rewardBonusValue === 'number' ? Math.max(0, Math.min(5, Math.trunc(rawCmd.rewardBonusValue))) : undefined,
          rewardGold: typeof rawCmd.rewardGold === 'number' ? Math.max(0, Math.min(99999, Math.trunc(rawCmd.rewardGold))) : undefined,
          rewardItem: typeof rawCmd.rewardItem === 'string' && rawCmd.rewardItem.trim() ? String(rawCmd.rewardItem).trim().slice(0, 80) : undefined,
          abilityId: rawCmd.abilityId ? String(rawCmd.abilityId).trim() : undefined,
          abilityAction: typeof rawCmd.abilityAction === 'string'
            ? (['unlock', 'create'].includes(rawCmd.abilityAction.toLowerCase()) ? rawCmd.abilityAction.toLowerCase() : 'use')
            : typeof rawCmd.mode === 'string' && ['unlock', 'create'].includes(rawCmd.mode.toLowerCase()) ? rawCmd.mode.toLowerCase() as any : undefined,
          abilityDescription: typeof rawCmd.description === 'string' && rawCmd.description.trim() ? String(rawCmd.description).trim().slice(0, 300) : undefined,
          abilityCategory: typeof rawCmd.category === 'string' && rawCmd.category.trim() ? String(rawCmd.category).trim().slice(0, 20) : undefined,
          abilityCooldown: typeof rawCmd.cooldownTurns === 'number' && Number.isFinite(rawCmd.cooldownTurns) ? Math.max(0, Math.min(99, Math.trunc(rawCmd.cooldownTurns))) : undefined,
          abilityEffect: typeof rawCmd.effect === 'string' && rawCmd.effect.trim() ? String(rawCmd.effect).trim().slice(0, 200) : undefined,
          abilityEffectType: typeof rawCmd.effectType === 'string' && rawCmd.effectType.trim() ? String(rawCmd.effectType).trim().slice(0, 20) : undefined,
          abilityEffectValue: typeof rawCmd.effectValue === 'number' ? rawCmd.effectValue : (typeof rawCmd.effectValue === 'string' && rawCmd.effectValue.trim() ? rawCmd.effectValue.trim().slice(0, 20) : undefined),
          abilityCostHp: typeof rawCmd.costHp === 'number' && Number.isFinite(rawCmd.costHp) ? Math.max(0, Math.min(99, Math.trunc(rawCmd.costHp))) : undefined,
          abilityCostGold: typeof rawCmd.costGold === 'number' && Number.isFinite(rawCmd.costGold) ? Math.max(0, Math.min(9999, Math.trunc(rawCmd.costGold))) : undefined,
          zoneType: typeof rawCmd.type === 'string' && rawCmd.type.trim() ? String(rawCmd.type).trim().slice(0, 20) : undefined,
          zoneFrom: typeof rawCmd.from === 'string' && rawCmd.from.trim() ? String(rawCmd.from).trim().slice(0, 80) : undefined,
          zoneBg: typeof rawCmd.bg === 'string' && rawCmd.bg.trim() ? String(rawCmd.bg).trim().slice(0, 160) : undefined,
          zoneThreat: typeof rawCmd.threat === 'string' && rawCmd.threat.trim() ? String(rawCmd.threat).trim().slice(0, 40) : undefined,
          zoneAlert: rawCmd.zoneAlert || (['normal', 'heightened', 'lockdown', 'hostile'].includes(String(rawCmd.mode || '').toLowerCase()) ? rawCmd.mode.toLowerCase() as any : undefined),
        };
        if (verb === 'quest' && typeof rawCmd.status === 'string') {
          const rawStatus = String(rawCmd.status).trim();
          const normalized = normalizeQuestStatus(rawStatus);
          if (normalized && rawStatus.toLowerCase() !== normalized) {
            diagnostics.push(
              makeDiagnostic(turn, 'info', 'QUEST_STATUS_NORMALIZED', `Quest "${cmd.title || ''}": status "${rawStatus}" normalized to "${normalized}"`, cmd.raw, false),
            );
          } else if (!normalized) {
            diagnostics.push(
              makeDiagnostic(turn, 'warn', 'QUEST_STATUS_INVALID', `Quest "${cmd.title || ''}" has invalid status "${rawStatus.slice(0, 40)}" — expected active|completed|failed (done|fail accepted)`, cmd.raw, true),
            );
          }
        }
        commands.push(cmd);
      } catch (err) {
        diagnostics.push(
          makeDiagnostic(turn, 'info', 'ARBITER_CMD_SKIPPED', `Failed to parse command: ${String(err)}`),
        );
      }
    }
  }

  const check: PendingCheck | null = null;
  const diceEnabled = isDiceActive(scene);
  if (parsed.check) {
    diagnostics.push(
      makeDiagnostic(
        turn,
        'info',
        'ARBITER_TOP_LEVEL_CHECK_IGNORED',
        'Top-level check ignored; checks must be attached to a choice.',
        JSON.stringify(parsed.check).slice(0, 300),
        false,
      ),
    );
  }

  const choices: StageChoice[] = [];
  if (Array.isArray(parsed.choices)) {
    for (let i = 0; i < parsed.choices.length; i++) {
      const c = parsed.choices[i];
      if (!c || typeof c !== 'object' || !c.text) continue;
      const text = String(c.text).trim();
      if (!text) continue;

      const promptVal = typeof c.prompt === 'string' && c.prompt.trim() ? c.prompt.trim() : undefined;
      const companionVal = typeof c.companion === 'string' && c.companion.trim() ? c.companion.trim() : undefined;

      const type = ['encounter', 'discovery', 'visitor', 'twist', 'romance', 'rest', 'none'].includes(c.type)
        ? c.type
        : 'none';

      let choiceCheck: StageChoice['check'] = undefined;
      if (diceEnabled && c.check && typeof c.check === 'object' && c.check.stat) {
        choiceCheck = {
          stat: String(c.check.stat).trim(),
          dc: typeof c.check.dc === 'number' ? c.check.dc : undefined,
          dcWord: c.check.dcWord,
        };
      }

      let choiceFaction: StageChoice['faction'] = undefined;
      if (c.faction && typeof c.faction === 'object') {
        const fid = c.faction.factionId || c.faction.id || c.faction.name;
        if (fid && String(fid).trim()) {
          choiceFaction = {
            factionId: String(fid).trim(),
            label: typeof c.faction.label === 'string' && c.faction.label.trim() ? c.faction.label.trim() : undefined,
          };
        }
      }

      let choiceAbility: StageChoice['ability'] = undefined;
      if (c.ability && typeof c.ability === 'object') {
        const aid = c.ability.abilityId || c.ability.id || c.ability.name;
        if (aid && String(aid).trim()) {
          choiceAbility = {
            abilityId: String(aid).trim(),
            label: typeof c.ability.label === 'string' && c.ability.label.trim() ? c.ability.label.trim() : undefined,
          };
        }
      }

      choices.push({
        id: `choice_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        text,
        prompt: promptVal,
        type: type as any,
        companion: companionVal,
        recipient: typeof c.recipient === 'string' ? c.recipient.trim() || null : null,
        check: choiceCheck,
        faction: choiceFaction,
        ability: choiceAbility,
      });

      if (choices.length >= 4) break;
    }
  }

  const bg = parsed.bg && typeof parsed.bg === 'string' ? parsed.bg.trim() : null;
  const ambient = parsed.ambient && typeof parsed.ambient === 'string' ? parsed.ambient.trim() : null;

  return {
    commands,
    check,
    choices,
    bg,
    ambient,
    diagnostics,
  };
}
