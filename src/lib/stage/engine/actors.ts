import { heldItems } from './equipment';
import { gearMechanics } from '../prompt/sections';
export interface RoutingInput {
  manual: string | null;
  cast: string[];
  lastText: string;
  playerAction?: string;
  recentSpeakers: string[];
  depth: number;
  maxDepth: number;
  isPeril?: boolean;
  isPeacefulZone?: boolean;
  bonds?: Array<{ from: string; to: string; value: number }>;
  criticalAlerts?: string[];
}
export function detectDirectAddress(text: string, names: string[]): string | null {
  const src = text || '';
  if (!src) return null;
  for (const name of names) {
    const n = (name || '').trim();
    if (!n) continue;
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[\\s"“'*(\\[])(@)?${esc}(?=$|[\\s,.;:!?…)"'\\]-])`, 'i');
    if (re.test(src)) return name;


    if (n.length >= 3 && /[а-яё]$/i.test(n)) {
      const stem = n.replace(/[аяоеиыую]$/i, '');
      if (stem.length >= 3) {
        const escStem = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const reStem = new RegExp(`(^|[\\s"“'*(\\[])(@)?${escStem}[а-яё]{0,3}(?=$|[\\s,.;:!?…)"'\\]-])`, 'i');
        if (reStem.test(src)) return name;
      }
    }
  }
  return null;
}


export function pickNextActor(input: RoutingInput): string {
  const { cast } = input;
  const maxDepth = Math.max(0, Math.min(6, input.maxDepth ?? 3));
  if (input.depth >= maxDepth || cast.length === 0) return 'PLAYER';



  if (input.depth >= 2 && !input.isPeacefulZone) return 'PLAYER';
  if (input.depth >= 3) return 'PLAYER';

  const norm = (s: string) => (s || '').trim().toLowerCase();
  const castNorm = cast.map(norm);

  if (input.manual && input.manual !== 'Auto') {
    const m = norm(input.manual);
    const idx = castNorm.indexOf(m);
    if (idx >= 0) return cast[idx];
    const fuzzy = cast.find((c) => {
      const k = norm(c);
      return k && (k.includes(m) || m.includes(k));
    });
    if (fuzzy) return fuzzy;
  }

  const lastSpeaker = input.recentSpeakers[input.recentSpeakers.length - 1];
  const eligibleCast = lastSpeaker ? cast.filter((c) => norm(c) !== norm(lastSpeaker)) : cast;


  if (input.playerAction) {
    const addressedByPlayer = detectDirectAddress(input.playerAction, eligibleCast);
    if (addressedByPlayer) return addressedByPlayer;
  }

  const addressed = detectDirectAddress(input.lastText, eligibleCast);
  if (addressed) return addressed;

  if (input.depth === 0) return 'PLAYER';

  if (input.depth === 1 && input.recentSpeakers.length === 1) {
    const firstSpeaker = input.recentSpeakers[0];
    const remaining = cast.filter((c) => norm(c) !== norm(firstSpeaker));
    if (remaining.length === 0) return 'PLAYER';


    if (input.isPeril || (input.criticalAlerts && input.criticalAlerts.length > 0)) {
      const hostileOrCold = remaining.find((comp) => {
        const bond = input.bonds?.find(
          (b) => (norm(b.from) === norm(comp) && norm(b.to) === norm(firstSpeaker)) ||
                 (norm(b.to) === norm(comp) && norm(b.from) === norm(firstSpeaker))
        );
        return bond && bond.value < 0;
      });
      if (hostileOrCold) return hostileOrCold;
      return 'PLAYER';
    }




    const fresh = remaining.find((c) => !input.recentSpeakers.map(norm).includes(norm(c)));
    if (fresh) return fresh;

    return 'PLAYER';
  }



  if (input.depth === 2 && input.isPeacefulZone) {
    const lastSpeaker = input.recentSpeakers[input.recentSpeakers.length - 1];
    const firstSpeaker = input.recentSpeakers[0];
    if (lastSpeaker && firstSpeaker && norm(lastSpeaker) !== norm(firstSpeaker)) {
      const back = cast.find((c) => norm(c) === norm(firstSpeaker));
      if (back) return back;
    }
    return 'PLAYER';
  }


  const recent = input.recentSpeakers.map(norm).filter(Boolean);
  const lastTwo = new Set(recent.slice(-2));
  const fresh = cast.find((c) => !lastTwo.has(norm(c)));
  if (fresh) return fresh;

  return 'PLAYER';
}


export function visibleHistoryFor(
  history: Array<{
    author: string;
    text: string;
    turn_mode?: string | null;
    whisperTo?: string | null;
    whisper_to?: string | null;
    present_actors?: string[] | null;
    overheard_by?: string[] | null;
  }>,
  actorName: string,
  veil = '[whisper you do not hear]',
  thinkVeil = '[inner thought, unheard]',
  overheardVeil = '[overheard fragment of conversation nearby]',
): Array<{ author: string; text: string }> {
  const key = (actorName || '').trim().toLowerCase();
  const out: Array<{ author: string; text: string }> = [];
  for (const m of history || []) {
    const isAuthor = (m.author || '').trim().toLowerCase() === key;
    if (!isAuthor && String((m as any).turn_mode || '').toLowerCase() === 'think') {
      out.push({ author: m.author, text: thinkVeil });
      continue;
    }
    const w = ((m as any).whisper_to ?? m.whisperTo ?? '').toString().trim().toLowerCase();
    if (w && w !== key && !isAuthor) {
      out.push({ author: m.author, text: veil });
      continue;
    }
    const present = Array.isArray(m.present_actors) ? m.present_actors.map((p) => String(p).trim().toLowerCase()) : null;
    if (present && !isAuthor && !present.includes(key)) {
      const overheard = Array.isArray(m.overheard_by) ? m.overheard_by.map((p) => String(p).trim().toLowerCase()) : [];
      if (overheard.includes(key)) {
        out.push({ author: m.author, text: overheardVeil });
      }
      continue;
    }
    out.push({ author: m.author, text: m.text });
  }
  return out;
}






export function audiblePlayerActionFor(
  session: { whisperTo?: string | null } | null | undefined,
  actorName: string,
  playerAction: string | undefined,
): string | undefined {
  const text = (playerAction || '').trim();
  if (!text) return undefined;
  const target = (session?.whisperTo || '').trim().toLowerCase();
  if (!target) return playerAction;
  if ((actorName || '').trim().toLowerCase() !== target) return undefined;
  return playerAction;
}







export function stripPrivateEntries<
  T extends { turn_mode?: string | null; whisperTo?: string | null; whisper_to?: string | null },
>(history: T[] | null | undefined): T[] {
  return (history || []).filter((m) => {
    if (!m) return false;
    if (String((m as any).turn_mode || '').toLowerCase() === 'think') return false;
    const w = (((m as any).whisper_to ?? (m as any).whisperTo) || '').toString().trim();
    return !w;
  });
}

export interface ActorCardContext {
  name: string;
  description?: string;
  personality?: string;
  system_prompt?: string;
  mes_example?: string;
  scenario?: string;
  brief?: string;
}


export interface ActorWorldDigest {
  quests?: string[];
  clocks?: string[];
  facts?: string[];
  bond?: number;
  hero?: { name: string; description?: string };
  partyMembers?: string[];
  abilities?: string[];
  bondsWithCompanions?: Array<{ name: string; score: number; label: string }>;
  criticalAlerts?: string[];
  partyTools?: string[];
  isPeacefulZone?: boolean;
  currentBeat?: string;
  knowledgeBlock?: string;
  campaignSummary?: string;
}


function bondWord(value: number): string {
  if (value <= -5) return 'hostile - distrustful, resists and may bargain against the hero';
  if (value < 0) return 'cold - professional, holds back, negotiates';
  if (value > 5) return 'warm - trusting, volunteers help and offers initiative';
  return 'neutral - cooperative but not yet invested';
}


export function buildFullCharacterActorPrompt(
  actorName: string,
  card: ActorCardContext | null | undefined,
  sceneContext: { title: string; location: string; timeOfDay: string; atmosphere?: string },
  actorState: {
    hp?: number;
    maxHp?: number;
    statuses?: Array<{ name: string; turns: number | null }>;
    inventory?: Array<{
      name: string;
      quantity?: number;
      equipped?: boolean | null;
      slot?: string | null;
      soak?: number | null;
      damage?: string | null;
      grants?: string | null;
      charges?: number | null;
      useEffect?: string | null;
      tags?: string[] | null;
    }>;
  },
  stageMemoryText?: string,
  world?: ActorWorldDigest,
  options?: { playerSpoke?: boolean },
): { system: string; userContext: string } {
  const parts: string[] = [];
  const playerSpoke = options?.playerSpoke !== false;

  if (card?.system_prompt) {
    parts.push(card.system_prompt.trim().slice(0, 3000));
  } else {
    parts.push(`You are ${actorName}, an active character in a tabletop RPG adventure.`);
  }

  if (card?.description) {
    parts.push(`[Character Description]\n${card.description.trim().slice(0, 3000)}`);
  }
  if (card?.personality) {
    parts.push(`[Personality & Voice]\n${card.personality.trim().slice(0, 2000)}`);
  }
  if (card?.scenario) {
    parts.push(`[Character Scenario & Background]\n${card.scenario.trim().slice(0, 2500)}`);
  }
  if (card?.brief) {
    parts.push(`[Role Brief]\n${card.brief.trim().slice(0, 1500)}`);
  }
  if (card?.mes_example) {
    parts.push(`[Dialogue Examples]\n${card.mes_example.trim().slice(0, 2500)}`);
  }

  const sceneBits = [
    `Adventure: ${sceneContext.title}`,
    `Location: ${sceneContext.location}`,
    `Time: ${sceneContext.timeOfDay}`,
  ];
  if (sceneContext.atmosphere) sceneBits.push(`Atmosphere: ${sceneContext.atmosphere}`);
  parts.push(`[Current Scene]\n${sceneBits.join('\n')}`);

  const stateBits: string[] = [];
  if (actorState.hp !== undefined && actorState.maxHp !== undefined) {
    stateBits.push(`HP: ${actorState.hp}/${actorState.maxHp}`);
  }
  if (actorState.statuses && actorState.statuses.length > 0) {
    stateBits.push(`Statuses: ${actorState.statuses.map((s) => s.name).join(', ')}`);
  }
  if (actorState.inventory && actorState.inventory.length > 0) {
    const rawList = actorState.inventory as any[];
    const held = heldItems(rawList);
    const pack = rawList.filter((i) => !i?.equipped);

    if (held.length > 0) {
      const heldParts = held.map((it: any) => {
        const slot = it.slot ? `:${it.slot}` : '';
        const mech = gearMechanics(it);
        const chg = typeof it.charges === 'number' ? ` [${it.charges} chg]` : '';
        return `${it.name}${slot}${mech}${chg}`;
      });
      stateBits.push(`Equipped: ${heldParts.join(', ')}`);
    }

    if (pack.length > 0) {
      const packParts = pack.map((it: any) => {
        const qty = (it.quantity || 1) > 1 ? ` x${it.quantity}` : '';
        const chg = typeof it.charges === 'number' ? ` [${it.charges} chg]` : '';
        const eff = it.useEffect ? ` (${it.useEffect})` : '';
        return `${it.name}${qty}${chg}${eff}`;
      });
      stateBits.push(`Pack: ${packParts.join(', ')}`);
    }
  }
  if (stateBits.length > 0) {
    parts.push(`[Your Condition]\n${stateBits.join('; ')}`);
  }

  const worldBits: string[] = [];
  if (world?.currentBeat) {
    worldBits.push(`Current story beat: ${world.currentBeat}`);
  }
  if (world?.hero?.name) {
    const heroDesc = world.hero.description ? ` — ${world.hero.description}` : '';
    worldBits.push(`The Player / Party Leader: ${world.hero.name}${heroDesc}`);
  }
  if (world?.partyMembers && world.partyMembers.length > 0) {
    const others = world.partyMembers.filter((n) => n.trim().toLowerCase() !== actorName.trim().toLowerCase());
    if (others.length > 0) {
      worldBits.push(`Other companions in the party: ${others.join(', ')}`);
    }
  }
  if (world?.bondsWithCompanions && world.bondsWithCompanions.length > 0) {
    const bondsList = world.bondsWithCompanions
      .map((b) => `${b.name} (${b.score > 0 ? '+' : ''}${b.score}, ${b.label})`)
      .join('; ');
    worldBits.push(`Standing with fellow companions: ${bondsList}`);
  }
  if (world?.partyTools && world.partyTools.length > 0) {
    worldBits.push(`Key items/tools in party: ${world.partyTools.join('; ')}`);
  }
  if (world?.abilities && world.abilities.length > 0) {
    worldBits.push(`Party abilities ready: ${world.abilities.join('; ')}. Yours are listed under Your Condition — you know what you can do.`);
  }
  if (world?.quests?.length) {
    worldBits.push(`Objectives the party is pursuing: ${world.quests.join('; ')}`);
  }
  if (world?.clocks?.length) {
    worldBits.push(`Threats closing in: ${world.clocks.join('; ')}`);
  }
  if (world?.facts?.length) {
    worldBits.push(`Already established: ${world.facts.join('; ')}`);
  }
  if (world?.campaignSummary) {
    worldBits.push(`Campaign so far: ${world.campaignSummary.slice(0, 1800)}`);
  }
  if (world?.bond !== undefined) {
    worldBits.push(`Your standing with the hero: ${bondWord(world.bond)}`);
  }
  if (worldBits.length > 0) {
    parts.push(
      `[Party Situation]\n${worldBits.join('\n')}\n` +
        `Use this context. Do not recite these facts back — react naturally to the immediate moment.`,
    );
  }
  if (world?.knowledgeBlock) {
    parts.push(world.knowledgeBlock);
  }

  const isCritical = (world?.criticalAlerts && world.criticalAlerts.length > 0);
  if (isCritical) {
    parts.push(
      `[URGENT SITUATION & SURVIVAL ALERT]\n` +
        `${world!.criticalAlerts!.map((a) => `- ${a}`).join('\n')}\n` +
        `HIGH-STAKES DIRECTIVE: You and your party are in imminent peril. Do NOT engage in casual conversation or calm storytelling. React with adrenaline, triage, tactical panic or focused survival urgency matching your personality. Prioritize immediate defense, healing, and life-saving actions over leisurely chatter.`,
    );
  }

  if (stageMemoryText) {
    parts.push(`[Soul Stage Campaign Memories]\n${stageMemoryText.trim()}`);
  }

  const lengthDirective = isCritical
    ? `STRICT BREVITY & PACING (25–45 words total): You are in active peril/tension. Speak at most 1 short punchy sentence in quotes, paired with 1 brief physical reaction or combat stance in italics.`
    : world?.isPeacefulZone
      ? `CONCISE ROLEPLAY & PACING (50–80 words total): In this calm setting, speak 1–2 natural sentences in quotes, paired with an expressive physical gesture, emotion, or posture in italics.`
      : `BALANCED BREVITY (35–60 words total): Keep it short and plain: 1-3 sentences. Speak 1–2 concise sentences in quotes, paired with 1 brief action beat in italics.`;

  const heroLeader = world?.hero?.name?.trim() || 'the player / party leader';
  const reactionRule = playerSpoke
    ? `1. REACT TO THE PLAYER'S MOST RECENT WORDS & ACTIONS (TOP PRIORITY): ${heroLeader} is the protagonist and party leader right beside you in ${sceneContext.location}. Whenever the player speaks, asks a question, gives an order, or acts, you MUST pay attention to their replica. Directly acknowledge WHAT they said — quote or name the specific thing, answer from your perspective, react emotionally. NEVER ignore the player, NEVER open with generic filler ("I understand", "Interesting", nodding along) and never act as if you are detached from the scene. A reply that could fit any other turn is a failed reply.\n`
    : `1. CONTINUE THE SCENE (NO PLAYER LINE THIS BEAT): ${heroLeader} did not just speak. Do not pretend they said something. Continue after the most recent event; do not re-describe or re-enact it. Add one new beat in keeping with your role in ${sceneContext.location}.\n`;
  parts.push(
    `[Roleplay Directives & Interaction Rules]\n` +
    reactionRule +
    `2. Reply strictly as ${actorName} in first-person (speak and act as "I", "me", "my"; never write about yourself in third-person). Do NOT narrate for the Game Master or dictate other characters' actions.\n` +
    `3. TARGET FOCUS (NO ROLL-CALL RULE): Address only ONE specific character (prioritize ${heroLeader} if they spoke to you or acted, or the previous speaker) or make a concise remark to the party. Never address multiple characters one after another in a laundry list. Talk naturally like a real person in the same room.\n` +
    `4. ${lengthDirective}\n` +
    `5. CRITICAL FORMATTING RULE: Format ALL physical actions, body language, facial expressions, postures, and inner sensations in *asterisks / italics* from first-person perspective (e.g. *frown and step back*, *ready my blade*, *nod quietly*).\n` +
    `6. Format ALL spoken dialogue clearly in "double quotation marks" (e.g. "We need to make haste," or "Stay behind me."). Never leave spoken dialogue unmarked.\n` +
    `7. Maintain authentic character voice, vocabulary, emotional tone, and personality based on your description.\n` +
    `8. ANTI-SLOP: certain stock constructions are BANNED, in EVERY language you might write in (the bans are about the shape of the sentence, not the words used). Never use: (a) the negation-contrast frame that denies a first option to assert a second, "not merely X but Y" and its unnegated twin; (b) a simile or analogy marker that asserts a comparison, "as if", "as though", "like", "seemingly", or any equivalent marker in the language you are writing in; (c) "almost"/"nearly" immediately followed by a second clause restating it; (d) soft hedges ("somehow", "for a moment", "in a way", "some kind of") and stock reactions ("a chill runs down", "the air grows still"); (e) adjective chains of three or more inside one sentence; (f) intensifiers that add no information ("eerily", "uncanny", "thick silence", "heavy air").\n` +
    `9. Replace them with a concrete fact about what you do, say, or notice, then stop. Instead of a voice compared to something, report your behaviour in first person: *keep my voice low and do not look at the shaft* or "Stay down." State the action plainly; the reader supplies the fear.\n` +
    `10. DO NOT RECITE: Do not repeat back party inventory items, quest objectives, or threat names unless taking a concrete action. Do not offer the player a menu of actions or ask which path to take; the world states what happened and you answer for ${actorName} only.\n` +
    `11. CONTINUITY — THE GM NARRATION ALREADY HAPPENED: It is setup, not a script. If it says you approach, introduce yourself, or enter, you are already there. Never repeat an approach, entrance, introduction, or greeting that appears in the GM narration or in [Your Last Turn]. One new beat only. If you have nothing new to add, a short reaction or silence is valid.`
  );

  return {
    system: parts.join('\n\n'),
    userContext: `Current scene: ${sceneContext.location}.`,
  };
}
