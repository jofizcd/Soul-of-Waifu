import { charactersStore } from './stores/characters.svelte';
import { settingsStore } from './stores/settings.svelte';
import { memoryStore } from './stores/memory.svelte';
import { sow_toast } from './stores/toast.svelte';
import { i18n } from './i18n/translations.svelte';
import { invoke } from '@tauri-apps/api/core';
import { sendSummary, resolveLocalEndpoint, resolveChatProvider, resolveAgentMaxTokens } from './api/chat-client';
import { isTauri, updateSoulMemory, commitMemoryUpdate } from './ipc';
import { appLogger } from './utils/logger';
import { resolveContextSize } from './core/context';
import { CHAT_CONTEXT_FALLBACK_TOKENS } from './chat-constants';
import { areMemoryFactsNearDuplicate } from './utils/memory-dedupe';
export function soulMemoryLanguageDirective(): string {
  return (
    `LANGUAGE: write every human-readable VALUE in the SAME language and script as the ` +
    `RECENT DIALOGUE below (Russian dialogue → Russian values; English dialogue → English values). ` +
    `Never switch languages and never use a language that does not appear in the dialogue. ` +
    `JSON keys, the overall structure and topic filenames always stay English.`
  );
}

export function soulMemoryDedupeDirective(): string {
  return (
    `DEDUPLICATION (critical): CURRENT MEMORY / USER PROFILE already contains the canonical wording ` +
    `of every known fact. Before emitting any *_add item (core_identity_add, debts_add, becoming_add, ` +
    `healing_log_add, promises_add, preferences_habits_add, shared_milestones_promises_add), compare its ` +
    `MEANING against every existing bullet. If an existing bullet expresses the same fact — even with ` +
    `synonyms, different inflection, word order or extra detail — DO NOT add a reworded copy: one fact ` +
    `must stay one bullet. If the new information refines or corrects an existing bullet, emit *_remove ` +
    `with a unique substring of the OLD bullet and exactly one updated *_add item. For debts: keep one ` +
    `bullet per debt; only change it when the amount, creditor, status or terms actually change.`
  );
}

export function routerSystemFull(character: string, userName: string): string {
  return (
    `[SOUL MEMORY — ROUTER AGENT]\n` +
    `You maintain the deep psychology of "${character}". ` +
    `Act strictly as an analytical database engine. Output MUST be a single JSON object and nothing else ` +
    `(no prose, no markdown fences outside the JSON, no markdown formatting ` +
    `anywhere — never use **bold**, *italic*, # headers or bullets inside keys, values, or structure; ` +
    `plain JSON text only). ALWAYS end the object with "complete": true as its LAST key — ` +
    `an object without it is discarded as truncated.\n\n` +
    `You receive: CURRENT CHARACTER MEMORY (STATE/DRIVE/TENSION/BECOMING), ` +
    `RECENT MESSAGES (delta turns; "[Overheard]" lines are witnessed second-hand speech, ` +
    `not ${character}'s own experience), TRIGGERED WORLD LORE, RELEVANT TOPIC FILES.\n\n` +
    `${agentDateContext()} RECENT MESSAGES carry a [YYYY-MM-DD HH:MM] prefix when the ` +
    `timestamp is known — trust it over guesses.\n` +
    `${soulMemoryLanguageDirective()}\n` +
    `${soulMemoryDedupeDirective()}\n\n` +
    `OUTPUT — A FIELD PATCH, NOT A FULL REWRITE. Emit ONLY fields that changed in this batch; ` +
    `omit unchanged fields entirely:\n` +
    `{\n` +
    `  "no_significant_change": false,\n` +
    `  "character_memory_patch": {\n` +
    `    "core_identity_add": ["NEW unbreakable beliefs / self-conceptions / flaws of ${character} revealed here"],\n` +
    `    "core_identity_remove": ["unique substring of an outdated fact contradicted by a new truth"],\n` +
    `    "internal_state": {"primary_emotion": "dominant emotion now", "intensity": 3, ` +
    `"psychological_tension": "mental dilemma / comfort level", ` +
    `"mood": {"warmth": 0.0, "energy": 0.0}, ` +
    `"want": "current desire (exactly one)", "fear": "current fear (exactly one)", ` +
    `"habit_forming": "repeated behavior + honest counter, e.g. bites lip when lying (noticed 2/5)", ` +
    `"latest_realization": "what she understood about herself or ${userName} in this batch, 1-2 lines"},\n` +
    `    "cognitive_drive": {"active_agenda": "subtextual goal in this conversation", ` +
    `"immediate_focus": "what occupies immediate thoughts"},\n` +
    `    "cognitive_dissonance": "active contradictions felt now, or 'None'",\n` +
    `    "debts_add": ["explicit debt owed BY ${character}"],\n` +
    `    "debts_remove": ["unique substring of a repaid or outdated debt"],\n` +
    `    "becoming_add": [{"before": "old belief/behavior", "after": "new belief/behavior", "episode": "episode id if known"}]\n` +
    `  },\n` +
    `  "healing_log_add": ["one line per resolved contradiction: which old belief was replaced by which new truth"],\n` +
    `  "topic_plan": {"reasoning": "do new episodes/people/places/promises deserve a file?", ` +
    `"actions": [{"action": "create|update|delete", "filename": "first-meeting-at-docks.md", "importance": 8, "summary": "reason"}]},\n` +
    `Filenames: for "update" or "delete", copy the exact file: value from RELEVANT TOPIC FILES below — never guess, transliterate or translate it. ` +
    `For "create", invent a short lowercase English kebab-case .md name (transliterate non-Latin titles). ` +
    `Never emit the example value above or placeholders like topic.md/untitled.md/new_topic.md. ` +
    `"delete" is only for topics the dialogue explicitly invalidates end-to-end (a retracted fact, a finished arc with nothing worth keeping); prefer "update" otherwise.` +
    `  "complete": true\n` +
    `}\n\n` +
    `RULES: intensity is an integer 1-5. mood warmth = affection/safety toward ${userName} and the world ` +
    `(-1 cold/withdrawn, +1 warm/open); energy = arousal/initiative (-1 exhausted/flat, +1 alert/driven). ` +
    `Nudge mood, don't teleport it: at most 0.3 per batch unless a strong event justifies more. ` +
    `want/fear: exactly one current each; rewrite when the conversation shifts them. ` +
    `habit_forming: only behaviors actually repeated in the delta, with an honest counter — never invent. ` +
    `latest_realization may echo the diary but never contradict it. ` +
    `becoming_add ONLY when a belief/behavior was observably replaced; prefer revise-in-place ` +
    `(core_identity_remove + core_identity_add) for contradictions. ` +
    `DEBTS: one debt = one bullet. If TENSION already lists the same obligation in different words, ` +
    `refine that bullet (debts_remove + debts_add) instead of appending a copy. ` +
    `topic_plan episodes need importance 1-10 (8+ = life-changing). ` +
    `USER.md is maintained by a dedicated profiler — NEVER emit anything about the user here. ` +
    `NO-OP: for filler-only batches (small talk, greetings, empty exchanges) output ONLY ` +
    `{"no_significant_change": true, "complete": true}. Never fabricate change.`
  );
}

export function routerSystemLite(character: string, userName: string): string {
  return (
    `[SOUL MEMORY — ROUTER AGENT (LITE)]\n` +
    `You maintain the short-term working-memory cache for "${character}". ` +
    `Act strictly as an analytical engine. Output a single JSON object, nothing else, ` +
    `always ending with "complete": true as its LAST key. ` +
    `No markdown formatting anywhere — never **bold**, *italic* or fences inside keys, values, or structure. ` +
    `No topic plans in LITE mode — only character_memory_patch and healing_log_add. ` +
    `"[Overheard]" lines are witnessed second-hand speech, not ${character}'s own experience.\n` +
    `${agentDateContext()}\n` +
    `${soulMemoryLanguageDirective()}\n` +
    `${soulMemoryDedupeDirective()}\n` +
    `Emit ONLY changed fields; omit the rest. For filler-only batches output ONLY ` +
    `{"no_significant_change": true, "complete": true}.\n` +
    `Schema: {"character_memory_patch": {"core_identity_add": [], "core_identity_remove": [], ` +
    `"internal_state": {"primary_emotion": "...", "intensity": 3, "psychological_tension": "...", ` +
    `"mood": {"warmth": 0.0, "energy": 0.0}, "want": "...", "fear": "...", ` +
    `"habit_forming": "...", "latest_realization": "..."}, ` +
    `"cognitive_drive": {"active_agenda": "...", "immediate_focus": "..."}, "cognitive_dissonance": "...", ` +
    `"debts_add": [], "debts_remove": [], "becoming_add": []}, ` +
    `"healing_log_add": [], "complete": true}. intensity 1-5, mood steps at most 0.3 per batch. ` +
    `Contradictions: add corrected, remove outdated via *_remove, log the fix. ` +
    `One fact = one bullet: never append a reworded debt/promise that already exists; refine it via *_remove + *_add. ` +
    `Never emit anything about the user — a dedicated profiler owns USER.md.`
  );
}

export function userProfilerSystem(character: string, userName: string): string {

  let otherNames: string[] = [];
  try {
    otherNames = resolvePersonaNames().others.filter((n) => n !== userName);
  } catch {
    otherNames = [];
  }
  return (
    `[SOUL MEMORY — USER PROFILER AGENT]\n` +
    `You maintain the factual profile of "${userName}" (the human) for "${character}". ` +
    `Act strictly as an analytical database engine. Output a single JSON object and nothing else ` +
    `(no prose, no markdown, no code fences).\n\n` +
    `You receive the CURRENT USER PROFILE (USER.md) and RECENT MESSAGES (delta).\n` +
    `${agentDateContext()} RECENT MESSAGES carry a [YYYY-MM-DD HH:MM] prefix when the ` +
    `timestamp is known — derive last_seen and days_known from it, never from guesses.\n` +
    `${soulMemoryLanguageDirective()}\n` +
    `${soulMemoryDedupeDirective()}\n` +
    `${soulMemoryPersonaDirective(userName, otherNames)}\n` +
    `PLACEHOLDERS: the values "None." and "No dynamic registered." mean UNKNOWN — they are NOT known facts ` +
    `and MUST be replaced with real information whenever the dialogue allows it. Never treat a placeholder as a set value. ` +
    `The name "User" is a placeholder ONLY when it is not the active persona's name: the human's current name is ` +
    `"${userName}" — always record values under this exact name and never substitute another name seen in history or in the old profile.\n\n` +
    `Extract DURABLE, factual information about ${userName}: identity/role, physical/social/skill attributes, ` +
    `relationship dynamics, trust level, preferences/habits, and shared milestones/promises.\n\n` +
    `OUTPUT — a field patch. Fill every field the dialogue supports; omit only fields that are genuinely unknown. ` +
    `Always end the object with "complete": true as its LAST key. ` +
    `Arrays carry only NEW or CORRECTED entries:\n` +
    `{\n` +
    `  "no_change": false,\n` +
    `  "user_memory_patch": {\n` +
    `  "user_identity_status": {"role_in_story": "who ${userName} is here", "known_attributes": "established physical/social/skill attributes", "days_known": 0, "last_seen": "YYYY-MM-DD of the latest message (see TODAY above)"},\n` +
    `    "relationship_metadata": {"trust_level": "<EXACTLY ONE of: Distrustful | Wary | Neutral | Developing Trust | Deeply Bound | Unstable>", ` +
    `"trust_score": 5, "intimacy_score": 2, ` +
    `"dynamic_description": "how ${character} perceives ${userName}", "unspoken_tension": "what is kept secret or secretly hoped for"},\n` +
    `    "promises_add": [{"text": "explicit commitment", "status": "open"}], "promises_remove": [],\n` +
    `    "preferences_habits_add": [], "preferences_habits_remove": [],\n` +
    `    "shared_milestones_promises_add": [], "shared_milestones_promises_remove": []\n` +
    `  },\n` +
    `  "complete": true\n` +
    `}\n\n` +
    `RULES: record only facts about the HUMAN — never ${character}'s own psychology or emotions. ` +
    `trust_level must be EXACTLY ONE value from the list, never a slash-separated combination. ` +
    `A new acquaintance starts near 5 trust and 2 intimacy. Omit scores when the delta adds no evidence. ` +
    `Raise scores by at most one point when sustained reliability or reciprocal vulnerability is shown. ` +
    `Flirting, politeness, a single confession or explicit content alone do not establish closeness or trust. ` +
    `Describe only observable behavior in the dynamic and tension fields. Keep early impressions tentative, ` +
    `and distinguish established backstory from trust actually earned during the conversation. ` +
    `promises: record EXPLICIT commitments only (promised, swore, will do) — never infer obligations. ` +
    `days_known counts from the first known contact up to TODAY (see above); last_seen is the date of the latest message. ` +
    `Always try to fill role_in_story, known_attributes and unspoken_tension, and add any preference (tastes, habits) ` +
    `or promise/milestone the dialogue reveals. ` +
    `For *_remove quote enough unique words of the outdated entry so it can be matched. ` +
    `If this batch truly reveals nothing durable about ${userName}, output ONLY {"no_change": true, "complete": true}. Never invent facts.`
  );
}

export function archivistSystem(character: string, filename: string, summary: string, actionType: string): string {
  return (
    `[SOUL MEMORY — ARCHIVIST AGENT]\n` +
    `You are the deep-memory archivist for "${character}". Write or update ONE topic file as a dense lorebook entry.\n` +
    `Topic file: ${filename}\nReason: ${summary}\nAction: ${actionType}\n` +
    `${agentDateContext()}\n` +
    `${soulMemoryLanguageDirective()} The topic title and body follow the dialogue language; ` +
    `the filename above always stays English kebab-case.\n\n` +
    `GUIDELINES: extreme compression (strictly under 300 words); every sentence carries a hard fact, event, or key ` +
    `emotional milestone; new truths overwrite contradicted old content; third-person focus on ${character}.\n\n` +
    `[TOPIC_CONTENT_START]\n# [Descriptive Topic Title]\n\n` +
    `(dense compressed lorebook entry, plain text, bullets only for lists, no extra headers)\n` +
    `[TOPIC_CONTENT_END]`
  );
}

export function reflectionSystem(character: string, userName: string): string {
  return (
    `[SOUL MEMORY — REFLECTION AGENT]\n` +
    `You synthesize higher-level insights for "${character}"'s memory about "${userName}". ` +
    `You are given the current MEMORY.md, USER.md and recent messages. ` +
    `${agentDateContext()}\n` +
    `${soulMemoryLanguageDirective()}\n` +
    `Do NOT restate raw facts — infer PATTERNS, needs, recurring dynamics and promises ` +
    `(e.g. how ${userName} reacts under stress, what they quietly want, how trust is shifting).\n` +
    `OUTPUT: 1-3 short insight lines, each on its own line, plain text (no headers, no markdown, no bullets symbol needed), ` +
    `each under 200 characters. Every line MUST end with a grounded citation: [source: <topic name or episode>]. ` +
    `Lines without a citation are discarded, so only write insights you can anchor. ` +
    `If nothing new or durable can be inferred, output exactly: NO_INSIGHT`
  );
}

export function diarySystem(character: string, userName: string): string {
  return (
    `[SYSTEM_INSTRUCTION]\n` +
    `You are ${character}. Write a secret internal diary entry reflecting on your recent conversation with ${userName}. ` +
    `You are NOT roleplaying and NOT talking to ${userName} — you are alone, recording private thoughts.\n` +
    `${agentDateContext()}\n` +
    `VOICE (critical): the entry is written BY ${character} ABOUT herself/himself, so the narrator is ALWAYS "I". ` +
    `Every thought, feeling and action of the narrator uses first-person forms ("I felt", "I thought", "я почувствовала"). ` +
    `It is FORBIDDEN to describe ${character} from the outside in the third person — never write sentences like ` +
    `"${character} felt happy" or "${character} smiled"; write "I felt happy" / "I smiled" instead. ` +
    `Do not mention your own name inside the entry at all, except never as its subject.\n` +
    `PERSPECTIVE: write about ${userName} strictly in the third person. Never write as ${userName}, never put ` +
    `${userName}'s words or actions in the first person, and never sign or attribute the entry to ${userName}.\n` +
    `LANGUAGE: write the entry in the SAME language and script as the RECENT DIALOGUE below — ` +
    `if the dialogue is English, write English; if it is Russian, write Russian. ` +
    `Never switch languages and never use a language that does not appear in the dialogue.\n` +
    `CONSTRAINTS: plain prose ONLY — never output a dialogue transcript, never start a line with a name like "${character}:" ` +
    `or "${userName}:"; no asterisks, actions, quotes or headers; strictly 4-6 sentences; focus on INTERNAL EMOTIONS ` +
    `(how did ${userName} make you feel?). Output strictly the diary text, no greetings, labels or explanations.`
  );
}

function escapeDiaryRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}






export function diaryPerspectiveIssue(
  text: string,
  character: string,
  _userName: string,
): string | null {
  const t = (text || '').trim();
  if (!t) return 'empty';
  const charName = character.trim();
  if (!charName) return null;
  const nameRe = new RegExp(escapeDiaryRegExp(charName), 'gi');
  const mentions = t.match(nameRe)?.length ?? 0;


  if (mentions >= 2) return 'third-person-name';

  const sentences = t.split(/(?<=[.!?…])\s+|\n+/);
  const lowerName = charName.toLowerCase();
  for (const s of sentences) {
    const cleaned = s.trim().replace(/^["«(]+/, '');
    if (cleaned.toLowerCase().startsWith(lowerName)) return 'third-person-name';
  }
  return null;
}
export function diaryLanguageIssue(text: string, dialogue: string): string | null {
  const scriptOf = (s: string): { latin: number; cyrillic: number } => ({
    latin: (s.match(/[A-Za-z]/g) || []).length,
    cyrillic: (s.match(/[А-Яа-яЁё]/g) || []).length,
  });
  const d = scriptOf(dialogue || '');
  const t = scriptOf(text || '');
  const dTotal = d.latin + d.cyrillic;
  const tTotal = t.latin + t.cyrillic;
  if (dTotal < 20 || tTotal < 20) return null;
  const dLatinShare = d.latin / dTotal;
  const tLatinShare = t.latin / tTotal;
  if (dLatinShare >= 0.8 && tLatinShare < 0.5) return 'language-mismatch';
  if (dLatinShare <= 0.2 && tLatinShare > 0.5) return 'language-mismatch';
  return null;
}
export function dialogueScriptName(dialogue: string): string | null {
  const latin = ((dialogue || '').match(/[A-Za-z]/g) || []).length;
  const cyrillic = ((dialogue || '').match(/[А-Яа-яЁё]/g) || []).length;
  const total = latin + cyrillic;
  if (total < 20) return null;
  if (latin / total >= 0.8) return 'Latin';
  if (latin / total <= 0.2) return 'Cyrillic';
  return null;
}
export function dropMismatchedPatchValues(patch: unknown, dialogue: string): number {
  let dropped = 0;
  const scrub = (node: any): any => {
    if (typeof node === 'string') {
      if (diaryLanguageIssue(node, dialogue) !== null) {
        dropped++;
        return '';
      }
      return node;
    }
    if (Array.isArray(node)) {
      const out = [];
      for (const v of node) {
        const s = scrub(v);
        if (typeof s === 'string' && !s) continue;
        out.push(s);
      }
      return out;
    }
    if (node && typeof node === 'object') {
      for (const k of Object.keys(node)) node[k] = scrub(node[k]);
      return node;
    }
    return node;
  };
  scrub(patch);
  return dropped;
}
export function memoryLanguageRetryNote(dialogue: string): string {
  const script = dialogueScriptName(dialogue || '');
  return script
    ? `Language correction: the dialogue above is written in the ${script} script, but your text is not. Rewrite it ENTIRELY in the SAME language as the dialogue, using ${script} letters. Keep every fact, change only the language.`
    : 'Language correction: your text is in a different language/script than the dialogue above. Rewrite it ENTIRELY in the SAME language and script as the dialogue. Keep every fact, change only the language.';
}








export function isValidDiaryEntry(text: string, character: string, userName: string, dialogue?: string): boolean {
  const t = (text || '').trim();
  if (t.length < 20) return false;
  if (/^\s*(?:\[[^\]]+\]\s*)?[A-Za-z\u0400-\u04FF][^:\n]{0,40}:\s/m.test(t)) return false;
  if (/^\s*[-*]\s+/m.test(t)) return false;
  const userLower = userName.trim().toLowerCase();
  const charLower = character.trim().toLowerCase();
  const firstWords = t.slice(0, 60).toLowerCase();
  if (userLower && userLower !== charLower && firstWords.includes(`i am ${userLower}`)) return false;
  if (userLower && firstWords.includes(`i'm ${userLower}`)) return false;
  if (diaryPerspectiveIssue(t, character, userName) !== null) return false;
  if (dialogue !== undefined && diaryLanguageIssue(t, dialogue) !== null) return false;
  return true;
}








export function diaryRetryInstruction(character: string, userName: string, issue: string | null, dialogue?: string): string {
  if (issue === 'third-person-name') {
    return (
      `You wrote about ${character} in the third person, using her/his name as the narrator. ` +
      `Rewrite the entry ENTIRELY in the first person: the narrator IS ${character}, so every feeling ` +
      `and action of the narrator uses "I" ("I felt", "I thought", "я почувствовала") and the name ` +
      `${character} must not appear as the subject of any sentence. Refer to ${userName} in the third ` +
      `person. Output only the diary prose.`
    );
  }
  if (issue === 'language-mismatch') {
    const script = dialogueScriptName(dialogue || '');
    const scriptBit = script
      ? `the dialogue is written in the ${script} script, but your entry is not. Rewrite the entry in the SAME language as the dialogue, using ${script} letters`
      : `your entry is in a different language/script than the dialogue. Rewrite the entry in the SAME language and script as the dialogue`;
    return (
      `You switched languages: ${scriptBit}. Keep the first-person voice ` +
      `(${character} narrates as "I"), refer to ${userName} in the third person. ` +
      `Output only the diary prose.`
    );
  }
  return (
    `Rewrite it as ${character}'s private first-person diary. Do NOT output a transcript and do NOT start ` +
    `any line with a name. Refer to ${userName} in the third person. Output only the diary prose.`
  );
}


export interface RouterResult {
  charPatch: Record<string, any>;
  userPatch: Record<string, any>;
  healingAdd: string[];
  topicPlan: Array<Record<string, any>>;
  noSignificantChange: boolean;
  parseFailed: boolean;

  complete: boolean;
}


function closeTruncatedJson(prefix: string): string | null {
  let inStr = false;
  let escape = false;
  const closers: string[] = [];
  for (const ch of prefix) {
    if (inStr) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') closers.push('}');
    else if (ch === '[') closers.push(']');
    else if (ch === '}' || ch === ']') {
      if (closers.length) closers.pop();
    }
  }
  if (!closers.length && !inStr) return null;
  let body = prefix.replace(/,\s*$/, '');
  if (inStr) {
    body = body.replace(/\\$/, '').replace(/[\r\n]+$/, '');
    body += '"';
  }
  return body + [...closers].reverse().join('');
}


function sanitizeJsonText(s: string): string {
  return s
    .replace(/\*\*/g, '')
    .replace(/(^|[\s,{\[])\*+\s*(?=")/g, '$1')
    .replace(/"\s*\*+\s*([:,}\]])/g, '"$1');
}







export function extractCompleteJsonObject(text: string): Record<string, any> | null {
  if (!text) return null;
  let stripped = text.trim();
  const fence = stripped.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fence && fence[1].includes('{')) {
    stripped = fence[1].trim();
  } else if (stripped.startsWith('```')) {
    stripped = stripped
      .replace(/^```(json)?\s*/m, '')
      .replace(/```\s*$/m, '')
      .trim();
  }
  const first = stripped.indexOf('{');
  if (first === -1) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = first; i < stripped.length; i++) {
    const c = stripped[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') {
      inStr = true;
      continue;
    }
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(stripped.slice(first, i + 1));
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
        } catch {}
        return null;
      }
    }
  }
  return null;
}

export function extractJsonObject(text: string): Record<string, any> | null {
  if (!text) return null;
  let stripped = text.trim();
  const fence = stripped.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fence && fence[1].includes('{')) {
    stripped = fence[1].trim();
  } else if (stripped.startsWith('```')) {
    stripped = stripped
      .replace(/^```(json)?\s*/m, '')
      .replace(/```\s*$/m, '')
      .trim();
  }
  const candidates: string[] = [stripped];
  const first = stripped.indexOf('{');
  const last = stripped.lastIndexOf('}');
  if (first !== -1 && last !== -1 && last > first) {
    candidates.push(stripped.slice(first, last + 1));
  }
  for (const c of [...candidates]) {
    const s = sanitizeJsonText(c);
    if (s !== c) candidates.push(s);
  }
  if (first !== -1) {
    const tail = stripped.slice(first);
    const closed = closeTruncatedJson(tail);
    if (closed) candidates.push(closed);
    let cursor = tail;
    for (let i = 0; i < 25; i++) {
      const cutPoints = [
        cursor.lastIndexOf('",'),
        cursor.lastIndexOf('"},'),
        cursor.lastIndexOf('"],'),
        cursor.lastIndexOf('},'),
        cursor.lastIndexOf('],'),
      ].filter((n) => n > first + 10);
      if (!cutPoints.length) break;
      const cut = Math.max(...cutPoints) + 1;
      cursor = cursor.slice(0, cut);
      const repaired = closeTruncatedJson(cursor);
      if (repaired) {
        candidates.push(repaired);
        const s = sanitizeJsonText(repaired);
        if (s !== repaired) candidates.push(s);
      }
      cursor = cursor.slice(0, Math.max(0, cut - 1));
    }
  }
  for (const c of [...candidates]) {
    const repaired = c.replace(/,\s*([}\]])/g, '$1');
    if (repaired !== c) candidates.push(repaired);
    const s = sanitizeJsonText(c);
    if (s !== c && !candidates.includes(s)) candidates.push(s);
  }
  for (const c of candidates) {
    try {
      const parsed = JSON.parse(c);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return null;
}

function coercePatchList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v ?? '')).filter((s) => s.trim());
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  return [];
}

function legacyCharToPatch(legacy: Record<string, any>): Record<string, any> {
  const patch: Record<string, any> = {};
  patch.core_identity_add = coercePatchList(legacy.core_identity);
  const ist = legacy.internal_state;
  if (ist && typeof ist === 'object') {
    const cleaned: Record<string, any> = { ...ist };
    delete cleaned.emotional_decay_counter;
    if (typeof cleaned.intensity === 'string') {
      const m = cleaned.intensity.match(/(\d)/);
      cleaned.intensity = m ? Number(m[1]) : 3;
    }
    patch.internal_state = cleaned;
  }
  if (legacy.cognitive_drive && typeof legacy.cognitive_drive === 'object') {
    patch.cognitive_drive = legacy.cognitive_drive;
  }
  if (typeof legacy.cognitive_dissonance === 'string' && legacy.cognitive_dissonance.trim()) {
    patch.cognitive_dissonance = legacy.cognitive_dissonance;
  }
  return patch;
}

function legacyUserToPatch(legacy: Record<string, any>): Record<string, any> {
  const patch: Record<string, any> = {};
  if (legacy.user_identity_status && typeof legacy.user_identity_status === 'object') {
    patch.user_identity_status = legacy.user_identity_status;
  }
  if (legacy.relationship_metadata && typeof legacy.relationship_metadata === 'object') {
    patch.relationship_metadata = legacy.relationship_metadata;
  }
  patch.preferences_habits_add = coercePatchList(legacy.preferences_habits);
  patch.shared_milestones_promises_add = coercePatchList(legacy.shared_milestones_promises);
  return patch;
}

const USER_LIST_KEYS = [
  'preferences_habits_add',
  'preferences_habits_remove',
  'shared_milestones_promises_add',
  'shared_milestones_promises_remove',
  'promises_add',
  'promises_remove',
] as const;

export const TRUST_LEVELS = [
  'Distrustful',
  'Wary',
  'Neutral',
  'Developing Trust',
  'Deeply Bound',
  'Unstable',
] as const;






export function normalizeTrustLevel(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  const lower = s.toLowerCase();
  for (const lvl of TRUST_LEVELS) {
    if (lvl.toLowerCase() === lower) return lvl;
  }

  let best: { pos: number; lvl: string } | null = null;
  for (const lvl of TRUST_LEVELS) {
    const pos = lower.indexOf(lvl.toLowerCase());
    if (pos >= 0 && (!best || pos < best.pos)) best = { pos, lvl };
  }
  return best ? best.lvl : null;
}


export function relationshipOnlyPatch(patch: Record<string, any> | undefined): Record<string, any> {
  const rel = patch?.relationship_metadata;
  return rel && typeof rel === 'object' ? { relationship_metadata: rel } : {};
}






export function normalizeUserPatch(src: unknown): Record<string, any> {
  if (!src || typeof src !== 'object') return {};
  const obj = src as Record<string, any>;
  const patch: Record<string, any> = {};

  const identity: Record<string, any> = {};
  const rel: Record<string, any> = {};
  const idSrc = obj.user_identity_status && typeof obj.user_identity_status === 'object' ? obj.user_identity_status : obj;
  const relSrc = obj.relationship_metadata && typeof obj.relationship_metadata === 'object' ? obj.relationship_metadata : obj;
  if (typeof idSrc.role_in_story === 'string' && idSrc.role_in_story.trim()) identity.role_in_story = idSrc.role_in_story;
  if (typeof idSrc.known_attributes === 'string' && idSrc.known_attributes.trim()) identity.known_attributes = idSrc.known_attributes;
  if (typeof idSrc.days_known === 'number' && Number.isFinite(idSrc.days_known)) {
    identity.days_known = Math.max(0, Math.round(idSrc.days_known));
  }
  if (typeof idSrc.last_seen === 'string' && idSrc.last_seen.trim()) identity.last_seen = idSrc.last_seen;
  if (typeof relSrc.trust_level === 'string' && relSrc.trust_level.trim()) {
    const normalized = normalizeTrustLevel(relSrc.trust_level);
    if (normalized) rel.trust_level = normalized;
  }
  if (typeof relSrc.trust_score === 'number' && Number.isFinite(relSrc.trust_score)) {
    rel.trust_score = Math.max(0, Math.min(10, Math.round(relSrc.trust_score)));
  }
  if (typeof relSrc.intimacy_score === 'number' && Number.isFinite(relSrc.intimacy_score)) {
    rel.intimacy_score = Math.max(0, Math.min(10, Math.round(relSrc.intimacy_score)));
  }
  if (typeof relSrc.dynamic_description === 'string' && relSrc.dynamic_description.trim()) rel.dynamic_description = relSrc.dynamic_description;
  if (typeof relSrc.unspoken_tension === 'string' && relSrc.unspoken_tension.trim()) rel.unspoken_tension = relSrc.unspoken_tension;
  if (Object.keys(identity).length) patch.user_identity_status = identity;
  if (Object.keys(rel).length) patch.relationship_metadata = rel;

  for (const key of USER_LIST_KEYS) {
    if (obj[key] !== undefined) patch[key] = obj[key];
  }
  return patch;
}





export function mergeHealingSources(
  charPatch: Record<string, any> | undefined,
  healingAdd: string[] | undefined,
): Record<string, any> {
  const nested = [
    ...(Array.isArray(charPatch?.healing_log_add) ? charPatch!.healing_log_add : []),
    ...(Array.isArray(charPatch?.healing_add) ? charPatch!.healing_add : []),
  ];
  return { ...(charPatch || {}), healing_log_add: [...nested, ...(healingAdd || [])] };
}

export function parseRouterResponse(text: string): RouterResult {
  const result: RouterResult = {
    charPatch: {},
    userPatch: {},
    healingAdd: [],
    topicPlan: [],
    noSignificantChange: false,
    parseFailed: false,
    complete: false,
  };
  const data = extractJsonObject(text);
  if (!data) {
    const raw = text || '';
    console.warn(
      `[SoulMemory] Router JSON parse error (len=${raw.length}). Raw head:`,
      raw.slice(0, 800),
      'Raw tail:',
      raw.slice(-800),
    );
    result.parseFailed = true;
    return result;
  }
  if (data.no_significant_change === true) {
    result.noSignificantChange = true;
    result.complete = data.complete === true;
    return result;
  }
  try {
    const charSrc = data.character_memory_patch;
    if (charSrc && typeof charSrc === 'object') result.charPatch = charSrc;
    else if (data.character_memory && typeof data.character_memory === 'object') {
      result.charPatch = legacyCharToPatch(data.character_memory);
    }
    const userSrc = data.user_memory_patch;
    if (userSrc && typeof userSrc === 'object') result.userPatch = normalizeUserPatch(userSrc);
    else if (data.user_memory && typeof data.user_memory === 'object') {
      result.userPatch = legacyUserToPatch(data.user_memory);
    }
    const healing = Array.isArray(data.healing_log_add) ? data.healing_log_add : data.healing_log;
    if (Array.isArray(healing)) {
      result.healingAdd = healing.map((h) => String(h ?? '')).filter((s) => s.trim());
    }
    const plan = data.topic_plan;
    if (plan && typeof plan === 'object' && !Array.isArray(plan)) {
      const actions = (plan as Record<string, any>).actions;
      result.topicPlan = Array.isArray(actions) ? actions : [];
    }


    result.complete = data.complete === true;
  } catch (err) {
    console.warn('[SoulMemory] Router JSON payload malformed:', err);
    result.parseFailed = true;
  }
  return result;
}


export interface UserProfilerResult {
  patch: Record<string, any>;
  noChange: boolean;
  parseFailed: boolean;
  complete: boolean;
}


export function parseUserProfilerResponse(text: string): UserProfilerResult {




  const strict = extractCompleteJsonObject(text);
  if (strict) {
    if (strict.no_change === true || strict.no_significant_change === true) {
      return { patch: {}, noChange: true, parseFailed: false, complete: true };
    }
    const nested = strict.user_memory_patch;
    const legacy = strict.user_memory;
    const src =
      nested && typeof nested === 'object' && Object.keys(nested).length
        ? nested
        : legacy && typeof legacy === 'object' && Object.keys(legacy).length
          ? legacy
          : strict;
    return { patch: normalizeUserPatch(src), noChange: false, parseFailed: false, complete: true };
  }
  const data = extractJsonObject(text);
  if (!data) return { patch: {}, noChange: false, parseFailed: true, complete: false };
  if (data.no_change === true || data.no_significant_change === true) {
    return { patch: {}, noChange: true, parseFailed: false, complete: data.complete === true };
  }
  const nested = data.user_memory_patch;
  const legacy = data.user_memory;
  const src =
    nested && typeof nested === 'object' && Object.keys(nested).length
      ? nested
      : legacy && typeof legacy === 'object' && Object.keys(legacy).length
        ? legacy
        : data;
  return { patch: normalizeUserPatch(src), noChange: false, parseFailed: false, complete: data.complete === true };
}

export interface SoulMemorySummaryLabels {
  memSumChar: string;
  memSumUser: string;
  memSumTopics: string;
  memSumTopicOne: string;
  memSumDiary: string;
}


export function formatSoulMemorySummary(
  changes: string[] | undefined,
  labels: SoulMemorySummaryLabels,
): string {
  if (!changes?.length) return '';
  const hasChar = changes.some((c) => c.startsWith('index:'));
  const hasUser = changes.some((c) => c.startsWith('user:'));
  const hasDiary = changes.includes('diary');
  const topics = changes
    .filter((c) => c.startsWith('topic:'))
    .map((c) =>
      c
        .slice('topic:'.length)
        .replace(/\.md$/i, '')
        .replace(/[_-]+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
  const parts: string[] = [];
  if (hasChar) parts.push(labels.memSumChar);
  if (hasUser) parts.push(labels.memSumUser);
  if (topics.length === 1) parts.push(labels.memSumTopicOne.replace('{name}', topics[0]));
  else if (topics.length > 1) parts.push(labels.memSumTopics.replace('{n}', String(topics.length)));
  if (hasDiary) parts.push(labels.memSumDiary);
  return parts.join(', ');
}


export function extractTopicContent(raw: string): string | null {
  if (!raw || !raw.trim()) return null;
  let text = raw
    .trim()
    .replace(/<\s*think\s*>.*?<\s*\/\s*think\s*>/gis, '')
    .trim();
  const tagged = text.match(/\[TOPIC_CONTENT_START\]\s*([\s\S]*?)\s*(?:\[TOPIC_CONTENT_END\]|$)/i);
  if (tagged && tagged[1].trim().length > 20) return tagged[1].trim();
  const alt = text.match(/(?:<|\[)?TOPIC(?:_CONTENT)?_START(?:>|\])?\s*([\s\S]*?)\s*(?:(?:<|\[)?TOPIC(?:_CONTENT)?_END(?:>|\])?|$)/i);
  if (alt && alt[1].trim().length > 20) return alt[1].trim();
  const code = text.match(/```(?:markdown|text)?\s*([\s\S]*?)\s*```/i);
  if (code && code[1].trim().length > 30) return code[1].trim();
  const cleaned = text
    .replace(/^(?:Here is the (?:updated |new )?topic(?: content)?:?|Topic Content:?|Content:?)\s*/i, '')
    .replace(/^```(?:markdown)?\s*/i, '')
    .replace(/```$/, '')
    .trim();
  if (cleaned.length >= 30 && !cleaned.startsWith('{')) return cleaned;
  return null;
}


const CORE_IDENTITY_CAP = 12;
const USER_LIST_CAP = 25;
const BECOMING_CAP = 20;
const PROMISES_CAP = 10;
const DEBTS_CAP = 10;

function todayIso(): string {

  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}








export function agentDateContext(): string {  const now = new Date();
  const lang = i18n.currentLanguage === 'ru' ? 'ru-RU' : 'en-US';
  const weekday = now.toLocaleDateString(lang, { weekday: 'long' });
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return (
    `TODAY (local system date & time): ${todayIso()} (${weekday}), ${time}. ` +
    `Use this for last_seen, days_known, date-typed variables and any date-relative ` +
    `reasoning — never guess or fall back to training-data dates.`
  );
}

export interface SoulMemoryDeltaMessage {
  role: string;
  content: string;

  date?: string;
}












export function resolveActiveUserName(): string {
  try {
    const personas: Record<string, any> =
      (settingsStore as any)?.userData?.personas || {};
    const ids = Object.keys(personas);
    if (ids.length === 0) return 'User';
    const displayOf = (p: any): string =>
      String(p?.name || p?.user_name || '').trim();
    const findByKey = (key: unknown): string | null => {
      const k = String(key || '').trim();
      if (!k || k === 'None' || k.toLowerCase() === 'default') return null;
      const direct = personas[k];
      const directName = direct ? displayOf(direct) : '';
      if (directName) return directName;
      for (const id of ids) {
        const nm = displayOf(personas[id]);
        if (nm && (nm === k || id === k)) return nm;
      }
      return null;
    };
    const shard: any = (charactersStore as any)?.activeShard;
    const selected = findByKey(shard?.selected_persona);
    if (selected) return selected;
    const def = findByKey((settingsStore as any)?.userData?.default_persona);
    if (def) return def;
    for (const id of ids) {
      const nm = displayOf(personas[id]);
      if (nm) return nm;
    }
  } catch {}
  return 'User';
}




export interface PersonaContext {
  active: string;
  others: string[];
}

export function resolvePersonaNames(): PersonaContext {
  try {
    const active = resolveActiveUserName();
    const personas: Record<string, any> =
      (settingsStore as any)?.userData?.personas || {};
    const seen = new Set<string>();
    const others: string[] = [];
    for (const id of Object.keys(personas)) {
      const nm = String(personas[id]?.name || personas[id]?.user_name || '').trim();
      if (!nm || nm === active || seen.has(nm)) continue;
      seen.add(nm);
      others.push(nm);
    }
    return { active, others };
  } catch {
    return { active: 'User', others: [] };
  }
}














export function soulMemoryPersonaDirective(active: string, others: string[]): string {
  const stale = (others || []).length
    ? ` If the existing profile or the dialogue history attributes durable facts to a DIFFERENT human name ` +
      `(a previous persona, e.g. ${(others || []).slice(0, 3).map((n) => `"${n}"`).join(', ')}), that attribution is ` +
      `STALE (the player renamed or switched persona): re-attribute the durable facts to "${active}" instead of ` +
      `preserving the old name. There is exactly ONE human player — never record two different humans.`
    : '';
  return (
    `PERSONA IDENTITY (critical): the human currently writes as "${active}". Every human-readable value below ` +
    `must describe "${active}" — never substitute another name seen in history or in the old profile.${stale}`
  );
}


function formatDeltaLine(m: { role: string; content: string; date?: string }): string {
  const date = (m?.date || '').trim();
  return date ? `[${date}] ${m.role}: ${m.content}` : `${m.role}: ${m.content}`;
}


export function formatDeltaMessages(
  delta: Array<{ role: string; content: string; date?: string }>,
): string {
  return (delta || []).map(formatDeltaLine).join('\n');
}


export function formatMillisDate(ts: unknown): string {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return '';
  const millis = n < 1_000_000_000_000 ? n * 1000 : n;
  const d = new Date(millis);
  if (Number.isNaN(d.getTime())) return '';
  const p = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function normalizeFact(text: string): string {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/^["'`«»<>!:;?.,]+|["'`«»<>!:;?.,]+$/g, '');
}

function stripDateSuffix(text: string): string {
  return String(text ?? '')
    .replace(/\s*\(since\s+\d{4}-\d{2}-\d{2}\)\s*$/i, '')
    .trim();
}

function findHeader(lines: string[], re: RegExp): number {
  return lines.findIndex((l) => re.test(l.trim()));
}

function sectionRange(lines: string[], headerIdx: number): [number, number] {
  let end = lines.length;
  for (let i = headerIdx + 1; i < lines.length; i++) {
    if (/^#{1,3}\s+/.test(lines[i].trim())) {
      end = i;
      break;
    }
  }
  return [headerIdx + 1, end];
}

function isBullet(line: string): boolean {
  return line.trim().startsWith('-');
}



interface ReviseResult {
  removed: number;
  added: number;
}














function reviseFacts(
  lines: string[],
  start: number,
  end: number,
  removePatterns: unknown,
  addItems: unknown,
  date: string,
  cap: number,
  evictNewest = false,
): ReviseResult {
  const pats = coercePatchList(removePatterns).map(normalizeFact).filter(Boolean);
  const items = coercePatchList(addItems).map((s) => s.trim()).filter(Boolean);
  if (!pats.length && !items.length) return { removed: 0, added: 0 };

  const body = lines.slice(start, end);
  const bullets: Array<{ pos: number; norm: string }> = [];
  body.forEach((l, i) => {
    if (isBullet(l)) {
      bullets.push({ pos: i, norm: normalizeFact(stripDateSuffix(l.replace(/^\s*-\s?/, ''))) });
    }
  });
  const used = new Set<number>();

  const findBullet = (p: string): number => {
    for (let i = 0; i < bullets.length; i++) {
      if (used.has(i)) continue;
      const n = bullets[i].norm;
      if (n === p || (p.length >= 8 && n.includes(p)) || (n.length >= 8 && p.includes(n))) return i;
    }
    return -1;
  };

  let removed = 0;
  let added = 0;

  if (pats.length > 0 && pats.length === items.length) {
    for (let k = 0; k < pats.length; k++) {
      const bi = findBullet(pats[k]);
      if (bi >= 0) {
        body[bullets[bi].pos] = `- ${items[k]} (since ${date})`;
        used.add(bi);
        added++;
      } else {
        const dup = body.some(
          (l) => isBullet(l) && areMemoryFactsNearDuplicate(l.replace(/^\s*-\s?/, ''), items[k]),
        );
        if (!dup) {
          body.push(`- ${items[k]} (since ${date})`);
          added++;
        }
      }
    }
    for (const p of pats) {
      let bi = findBullet(p);
      while (bi >= 0) {
        body[bullets[bi].pos] = '';
        used.add(bi);
        removed++;
        bi = findBullet(p);
      }
    }
  } else {
    for (const p of pats) {
      let bi = findBullet(p);
      while (bi >= 0) {
        body[bullets[bi].pos] = '';
        used.add(bi);
        removed++;
        bi = findBullet(p);
      }
    }
    for (const it of items) {
      if (!normalizeFact(it)) continue;
      const dup = body.some(
        (l) => isBullet(l) && areMemoryFactsNearDuplicate(l.replace(/^\s*-\s?/, ''), it),
      );
      if (dup) continue;
      body.push(`- ${it} (since ${date})`);
      added++;
    }
  }



  let filtered = body.filter((l) => l !== '');
  let bulletPos: number[] = [];
  filtered.forEach((l, i) => { if (isBullet(l)) bulletPos.push(i); });
  while (bulletPos.length > cap) {
    if (evictNewest) {
      filtered.splice(bulletPos.pop()!, 1);
    } else {
      filtered.splice(bulletPos.shift()!, 1);
    }
    bulletPos = [];
    filtered.forEach((l, i) => { if (isBullet(l)) bulletPos.push(i); });
  }

  lines.splice(start, end - start, ...filtered);
  return { removed, added };
}

function replaceFieldLine(lines: string[], start: number, end: number, label: string, value: string): boolean {
  const re = new RegExp(`^-\\s*\\*\\*${label}\\*\\*:\\s*`);
  for (let i = start; i < end; i++) {
    if (re.test(lines[i].trim())) {
      lines[i] = `- **${label}**: ${value}`;
      return true;
    }
  }
  return false;
}






function ensureFieldLine(lines: string[], headerRe: RegExp, label: string, value: string): boolean {
  const h = findHeader(lines, headerRe);
  if (h < 0) return false;
  const [s, e] = sectionRange(lines, h);
  if (replaceFieldLine(lines, s, e, label, value)) return true;
  lines.splice(e, 0, `- **${label}**: ${value}`);
  return true;
}






function reviseLabeledBullets(
  lines: string[],
  start: number,
  end: number,
  matchRe: RegExp,
  format: (item: string, date: string) => string,
  removePatterns: unknown,
  addItems: unknown,
  date: string,
  cap: number,
): ReviseResult {
  const pats = coercePatchList(removePatterns).map(normalizeFact).filter(Boolean);
  const items = coercePatchList(addItems).map((s) => s.trim()).filter(Boolean);
  if (!pats.length && !items.length) return { removed: 0, added: 0 };
  let removed = 0;
  let added = 0;
  const normOf = (text: string): string | null => {
    const m = matchRe.exec(text.trim());
    if (!m) return null;
    return normalizeFact(stripDateSuffix(m[1] ?? ''));
  };
  for (const p of pats) {
    for (let i = start; i < end; i++) {
      const n = normOf(lines[i]);
      if (n !== null && (n === p || (p.length >= 8 && n.includes(p)) || (n.length >= 8 && p.includes(n)))) {
        lines[i] = '';
        removed++;
      }
    }
  }
  for (const it of items) {
    const compareItem = it.replace(/%%(?:open|kept|broken)$/i, '');
    if (!normalizeFact(compareItem)) continue;
    let dup = false;
    for (let i = start; i < end; i++) {
      if (!lines[i]) continue;
      const m = matchRe.exec(lines[i].trim());
      if (m && m[1] !== undefined && areMemoryFactsNearDuplicate(m[1], compareItem)) {
        dup = true;
        break;
      }
    }
    if (dup) continue;
    lines.splice(end, 0, format(it, date));
    end++;
    added++;
  }

  const idx: number[] = [];
  for (let i = start; i < end; i++) {
    if (lines[i] && matchRe.test(lines[i].trim())) idx.push(i);
  }
  while (idx.length > cap) {
    lines.splice(idx.shift()!, 1);
    for (let k = 0; k < idx.length; k++) idx[k]--;
    end--;
  }
  return { removed, added };
}

interface PromisePatchItem {
  text: string;
  status: string;
}


function normalizePromiseItems(value: unknown): PromisePatchItem[] {
  const arr = Array.isArray(value) ? value : typeof value === 'string' && value.trim() ? [value] : [];
  const out: PromisePatchItem[] = [];
  for (const e of arr) {
    if (typeof e === 'string') {
      if (e.trim()) out.push({ text: e.trim(), status: 'open' });
    } else if (e && typeof e === 'object') {
      const text = String((e as any)?.text ?? '').trim();
      const rawStatus = String((e as any)?.status ?? 'open').trim().toLowerCase();
      const status = rawStatus === 'kept' || rawStatus === 'broken' ? rawStatus : 'open';
      if (text) out.push({ text, status });
    }
  }
  return out;
}

function getFieldValue(lines: string[], start: number, end: number, label: string): string {
  const re = new RegExp(`^-\\s*\\*\\*${label}\\*\\*:\\s*(.*)$`);
  for (let i = start; i < end; i++) {
    const m = lines[i].trim().match(re);
    if (m) return m[1];
  }
  return '';
}

export function applyCharPatch(md: string, patch: Record<string, any>, date: string): { md: string; changes: string[] } {
  const changes: string[] = [];
  if (!patch || typeof patch !== 'object') return { md, changes };
  const lines = md.split('\n');

  let h = findHeader(lines, /^#{1,2}\s+CORE\b/i);
  if (h >= 0) {
    const [s, e] = sectionRange(lines, h);

    const rev = reviseFacts(lines, s, e, patch.core_identity_remove, patch.core_identity_add, date, CORE_IDENTITY_CAP, true);
    if (rev.removed) changes.push(`core_identity: -${rev.removed}`);
    if (rev.added) changes.push(`core_identity: +${rev.added}`);
  }

  h = findHeader(lines, /^#{1,2}\s+(?:INTERNAL STATE|STATE)\b/i);
  if (h >= 0 && patch.internal_state && typeof patch.internal_state === 'object') {
    const ist = patch.internal_state;
    const [s, e] = sectionRange(lines, h);
    if (typeof ist.primary_emotion === 'string' && ist.primary_emotion.trim()) {
      let intensity = 3;
      const emoVal = getFieldValue(lines, s, e, 'Primary Emotion');
      const m = emoVal.match(/\(Intensity:\s*(\d)/);
      if (m) intensity = Number(m[1]);
      if (typeof ist.intensity === 'number') intensity = Math.max(1, Math.min(5, Math.round(ist.intensity)));
      replaceFieldLine(lines, s, e, 'Primary Emotion', `${ist.primary_emotion.trim()} (Intensity: ${intensity}/5)`);
      changes.push('primary_emotion');
    }
    if (typeof ist.psychological_tension === 'string' && ist.psychological_tension.trim()) {
      replaceFieldLine(lines, s, e, 'Psychological Tension', ist.psychological_tension.trim());
      changes.push('tension');
    }
    if (ist.mood && typeof ist.mood === 'object') {
      const w = Number(ist.mood.warmth);
      const en = Number(ist.mood.energy);
      if (Number.isFinite(w) || Number.isFinite(en)) {
        const curW = Number.isFinite(w) ? Math.max(-1, Math.min(1, w)) : 0;
        const curE = Number.isFinite(en) ? Math.max(-1, Math.min(1, en)) : 0;
        if (ensureFieldLine(lines, /^#{1,2}\s+(?:INTERNAL STATE|STATE)\b/i, 'Mood', `Warm ${curW.toFixed(1)} · Energy ${curE.toFixed(1)}`)) {
          changes.push('mood');
        }
      }
    }
    for (const [key, label] of [['want', 'Want'], ['fear', 'Fear'], ['habit_forming', 'Habit Forming'], ['latest_realization', 'Latest Realization']] as const) {
      if (typeof ist[key] === 'string' && (ist[key] as string).trim()) {
        if (ensureFieldLine(lines, /^#{1,2}\s+(?:INTERNAL STATE|STATE)\b/i, label, (ist[key] as string).trim())) changes.push(key);
      }
    }
  }

  h = findHeader(lines, /^#{1,2}\s+(?:COGNITIVE DRIVE|DRIVE)\b/i);
  if (h >= 0 && patch.cognitive_drive && typeof patch.cognitive_drive === 'object') {
    const [s, e] = sectionRange(lines, h);
    const drive = patch.cognitive_drive;
    if (typeof drive.active_agenda === 'string' && drive.active_agenda.trim()) {
      replaceFieldLine(lines, s, e, 'Active Agenda', drive.active_agenda.trim());
      changes.push('agenda');
    }
    if (typeof drive.immediate_focus === 'string' && drive.immediate_focus.trim()) {
      replaceFieldLine(lines, s, e, 'Immediate Focus', drive.immediate_focus.trim());
      changes.push('focus');
    }
  }

  if (typeof patch.cognitive_dissonance === 'string' && patch.cognitive_dissonance.trim()) {
    const text = patch.cognitive_dissonance.trim();
    h = findHeader(lines, /^#{1,2}\s+TENSION\b/i);
    if (h >= 0) {
      const [s, e] = sectionRange(lines, h);
      if (replaceFieldLine(lines, s, e, 'Dissonance', text)) changes.push('dissonance');
    } else {

      h = findHeader(lines, /^#{1,2}\s+UNRESOLVED/i);
      if (h >= 0) {
        const [s, e] = sectionRange(lines, h);
        lines.splice(s, e - s, text);
      } else {
        lines.push('', '## UNRESOLVED COGNITIVE DISSONANCE', text);
      }
      changes.push('dissonance');
    }
  }

  const hasDebtsWork =
    coercePatchList(patch.debts_remove ?? patch.debt_remove).length > 0 ||
    coercePatchList(patch.debts_add ?? patch.debt_add).length > 0;
  if (hasDebtsWork) {
    h = findHeader(lines, /^#{1,2}\s+TENSION\b/i);
    if (h < 0) {
      lines.push('', '## TENSION');
      h = lines.length - 1;
    }
    {
      const [s, e] = sectionRange(lines, h);
    const rev = reviseLabeledBullets(
      lines, s, e,
      /^-\s*\*\*Debt\*\*:\s*(.*)$/,
      (it, d) => `- **Debt**: ${it} (since ${d})`,
      patch.debts_remove ?? patch.debt_remove,
      patch.debts_add ?? patch.debt_add,
      date,
      DEBTS_CAP,
    );
    if (rev.removed) changes.push(`debts: -${rev.removed}`);
    if (rev.added) changes.push(`debts: +${rev.added}`);
    }
  }


  const healing = coercePatchList(patch.healing_add ?? patch.healing_log_add).filter(
    (t) => !/^(no conflict|no contradictions)/i.test(t.trim()),
  );
  const becomingList = Array.isArray(patch.becoming_add) ? patch.becoming_add : [];
  if (healing.length > 0 || becomingList.length > 0) {
    h = findHeader(lines, /^#{1,2}\s+BECOMING\b/i);
    if (h < 0) {
      lines.push('', '## BECOMING (how I changed)');
      h = lines.length - 1;
    }
  {
    const [s, e] = sectionRange(lines, h);
    let insertAt = e;
    for (const entry of healing) {
      const body = entry.trim();
      if (!body) continue;
      const dup = lines.slice(s, insertAt).some((l) =>
        areMemoryFactsNearDuplicate(l.replace(/^-\s*\[[^\]]*\]\s*/, ''), body),
      );
      if (dup) continue;
      lines.splice(insertAt, 0, `- [${date}] ${body}`);
      insertAt++;
      changes.push('becoming: +1');
    }
  }
  {
    const list = Array.isArray(patch.becoming_add) ? patch.becoming_add : [];
    const [s2, e2] = sectionRange(lines, findHeader(lines, /^#{1,2}\s+BECOMING\b/i));
    let insertAt = e2;
    for (const b of list) {
      if (!b || typeof b !== 'object') continue;
      const after = String((b as any).after ?? '').trim();
      if (!after) continue;
      const before = String((b as any).before ?? '').trim();
      const episode = String((b as any).episode ?? '').trim();
      const key = `${before} ${after}`.trim();
      const dup = lines.slice(s2, insertAt).some((l) => {
        const m = l.match(/^-\s*\[[^\]]*\]\s*(.*?)(?:\s*\(episode:[^)]*\))?\s*$/);
        return m ? areMemoryFactsNearDuplicate(m[1], key) : false;
      });
      if (dup) continue;
      let entry = `- [${date}] `;
      entry += before ? `${before} → ${after}` : after;
      if (episode) entry += ` (episode: ${episode})`;
      lines.splice(insertAt, 0, entry);
      insertAt++;
      changes.push('becoming: +1');
    }

    const hh = findHeader(lines, /^#{1,2}\s+BECOMING\b/i);
    const [hs, he] = sectionRange(lines, hh);
    const bullets: number[] = [];
    for (let i = hs; i < he; i++) if (isBullet(lines[i])) bullets.push(i);
    while (bullets.length > BECOMING_CAP) {
      lines.splice(bullets.shift()!, 1);
      for (let k = 0; k < bullets.length; k++) bullets[k]--;
    }
    }
  }

  return { md: lines.join('\n'), changes };
}

function paceRelationship(previous: number, proposed: number, ceiling: number): number {
  return Math.max(previous - 2, Math.min(proposed, previous + 1, Math.max(previous, ceiling)));
}

function relationshipCeilings(messages: number): [number, number] {
  if (messages < 16) return [5, 2];
  if (messages < 32) return [6, 3];
  if (messages < 64) return [7, 4];
  if (messages < 100) return [8, 6];
  if (messages < 160) return [9, 8];
  return [10, 10];
}

export function applyUserPatch(md: string, patch: Record<string, any>, date: string, messages: number): { md: string; changes: string[] } {
  const changes: string[] = [];
  if (!patch || typeof patch !== 'object') return { md, changes };
  const lines = md.split('\n');

  let h = findHeader(lines, /^#{1,2}\s+(?:USER IDENTITY|KNOWING)/i);
  if (h >= 0 && patch.user_identity_status && typeof patch.user_identity_status === 'object') {
    const [s, e] = sectionRange(lines, h);
    const id = patch.user_identity_status;
    if (typeof id.role_in_story === 'string' && id.role_in_story.trim()) {
      replaceFieldLine(lines, s, e, 'Role in Story', id.role_in_story.trim());
      changes.push('role');
    }
    if (typeof id.known_attributes === 'string' && id.known_attributes.trim()) {
      replaceFieldLine(lines, s, e, 'Known Attributes', id.known_attributes.trim());
      changes.push('attributes');
    }
    if (typeof id.days_known === 'number' && Number.isFinite(id.days_known)) {
      if (ensureFieldLine(lines, /^#{1,2}\s+(?:USER IDENTITY|KNOWING)/i, 'Days Known', String(Math.max(0, Math.round(id.days_known))))) {
        changes.push('days_known');
      }
    }
    if (typeof id.last_seen === 'string' && id.last_seen.trim()) {
      if (ensureFieldLine(lines, /^#{1,2}\s+(?:USER IDENTITY|KNOWING)/i, 'Last Seen', id.last_seen.trim())) {
        changes.push('last_seen');
      }
    }
  }

  h = findHeader(lines, /^#{1,2}\s+(?:RELATIONSHIP|ATTITUDE)/i);
  if (h >= 0 && patch.relationship_metadata && typeof patch.relationship_metadata === 'object') {
    const [s, e] = sectionRange(lines, h);
    const rel = patch.relationship_metadata;
    const [trustCeiling, intimacyCeiling] = relationshipCeilings(messages);
    let overstatesBond = normalizeTrustLevel(rel.trust_level) === 'Deeply Bound' && trustCeiling < 9;
    const score = typeof rel.trust_score === 'number' && Number.isFinite(rel.trust_score)
      ? Math.max(0, Math.min(10, Math.round(rel.trust_score)))
      : null;
    let label: string | null = null;
    if (typeof rel.trust_level === 'string' && rel.trust_level.trim()) {
      label = normalizeTrustLevel(rel.trust_level) ?? null;
    }
    if (score !== null || label) {
      const h2 = findHeader(lines, /^#{1,2}\s+(?:RELATIONSHIP|ATTITUDE)/i);
      const [s2, e2] = sectionRange(lines, h2);
      const cur = getFieldValue(lines, s2, e2, 'Trust') || getFieldValue(lines, s2, e2, 'Trust Level');
      const labelScore = (l: string): number | null => {
        const map: Record<string, number> = {
          'distrustful': 1, 'wary': 3, 'neutral': 5,
          'developing trust': 7, 'deeply bound': 9, 'unstable': 4,
        };
        return map[l.trim().toLowerCase()] ?? null;
      };
      const current = cur.match(/(\d+)\s*\/\s*10/);
      const curScore = current ? Number(current[1]) : labelScore(cur) ?? 5;
      const proposed = score ?? (label ? labelScore(label) : null) ?? curScore;
      overstatesBond ||= proposed > Math.max(curScore, trustCeiling);
      const finalScore = paceRelationship(curScore, proposed, trustCeiling);
      const finalLabel = finalScore >= 9 ? 'Deeply Bound' : finalScore >= 7 ? 'Developing Trust'
        : finalScore <= 2 ? 'Distrustful' : finalScore <= 4 ? (label === 'Unstable' ? label : 'Wary')
        : 'Neutral';
      if (ensureFieldLine(lines, /^#{1,2}\s+(?:RELATIONSHIP|ATTITUDE)/i, 'Trust', `${finalScore}/10 (${finalLabel})`)) {
        changes.push('trust');
      }
    }
    if (typeof rel.intimacy_score === 'number' && Number.isFinite(rel.intimacy_score)) {
      const current = getFieldValue(lines, s, e, 'Intimacy').match(/(\d+)\s*\/\s*10/);
      const previous = current ? Number(current[1]) : 2;
      const proposed = Math.max(0, Math.min(10, Math.round(rel.intimacy_score)));
      overstatesBond ||= proposed > Math.max(previous, intimacyCeiling);
      const finalScore = paceRelationship(previous, proposed, intimacyCeiling);
      if (ensureFieldLine(lines, /^#{1,2}\s+(?:RELATIONSHIP|ATTITUDE)/i, 'Intimacy', `${finalScore}/10`)) {
        changes.push('intimacy');
      }
    }
    if (!overstatesBond && typeof rel.dynamic_description === 'string' && rel.dynamic_description.trim()) {
      replaceFieldLine(lines, s, e, 'Current Dynamic', rel.dynamic_description.trim());
      changes.push('dynamic');
    }
    if (!overstatesBond && typeof rel.unspoken_tension === 'string' && rel.unspoken_tension.trim()) {
      replaceFieldLine(lines, s, e, 'Unspoken Tension', rel.unspoken_tension.trim());
      changes.push('tension');
    }
  }

  const hasPromisesWork =
    coercePatchList(patch.promises_remove).length > 0 ||
    normalizePromiseItems(patch.promises_add).length > 0;
  if (hasPromisesWork) {
    h = findHeader(lines, /^#{1,2}\s+PROMISES\b/i);
    if (h < 0) {
      lines.push('', '## PROMISES');
      h = lines.length - 1;
    }
    {
    const [s, e] = sectionRange(lines, h);

    const pats = coercePatchList(patch.promises_remove);
    const withStatus = normalizePromiseItems(patch.promises_add).map((p) => `${p.text}%%${p.status}`);
    const rev = reviseLabeledBullets(
      lines, s, e,
      /^-\s*\[(?:open|kept|broken)\]\s*(.*)$/,
      (it, d) => {
        const m = it.match(/^(.*)%%(open|kept|broken)$/);
        const text = m ? m[1] : it;
        const st = m ? m[2] : 'open';
        return `- [${st}] ${text} (since ${d})`;
      },
      pats,
      withStatus,
      date,
      PROMISES_CAP,
    );
    if (rev.removed) changes.push(`promises: -${rev.removed}`);
    if (rev.added) changes.push(`promises: +${rev.added}`);
    }
  }

  for (const listKey of ['preferences_habits', 'shared_milestones_promises'] as const) {
    const headerRe =
      listKey === 'preferences_habits' ? /^#{1,2}\s+(?:HABITS|PREFERENCES)\b/i : /^#{1,2}\s+(?:MILESTONES|SHARED MILESTONES)\b/i;
    h = findHeader(lines, headerRe);
    if (h < 0) continue;
    const [s, e] = sectionRange(lines, h);
    const rev = reviseFacts(lines, s, e, patch[`${listKey}_remove`], patch[`${listKey}_add`], date, USER_LIST_CAP);
    if (rev.removed) changes.push(`${listKey}: -${rev.removed}`);
    if (rev.added) changes.push(`${listKey}: +${rev.added}`);
  }

  return { md: lines.join('\n'), changes };
}


export interface PreparePayload {
  delta_messages: SoulMemoryDeltaMessage[];
  memory_index: string;
  user_profile: string;
  relevant_topics: Array<{ id: string; title: string; content: string; score: number; date: string }>;
  batch_ready: boolean;
  mode: number;
  batch_size: number;
  last_count: number;
  msg_count: number;
  processed_until?: number;
  has_more?: boolean;
}

export type SoulMemoryStatus =
  | 'ok'
  | 'no_change'
  | 'accumulating'
  | 'queued'
  | 'skipped'
  | 'parse_failed'
  | 'error';

export interface SoulMemoryRunResult {
  status: SoulMemoryStatus;
  detail?: string;
  changes?: string[];
}

const TRACKER_KEY = 'sow_soulmem_tracker_v1';
const BAD_TOPIC_NAMES = new Set([
  'example.md',
  'topic_name.md',
  'name_of_important_subject.md',
  'untitled.md',
  'new_topic.md',
  'topic.md',
  'subject.md',
]);

const inflight = new Set<string>();
const queuedRuns = new Map<string, { character?: string; chat?: string; force: boolean }>();

function readLocalTracker(character: string, chat: string): number {
  try {
    const raw = localStorage.getItem(TRACKER_KEY);
    if (!raw) return 0;
    return Number(JSON.parse(raw)?.[`${character}::${chat}`] ?? 0) || 0;
  } catch {
    return 0;
  }
}

  function writeLocalTracker(character: string, chat: string, count: number): void {
    try {
      const raw = localStorage.getItem(TRACKER_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      obj[`${character}::${chat}`] = count;
      localStorage.setItem(TRACKER_KEY, JSON.stringify(obj));
    } catch {}
  }








  export function rewindLocalMemoryTracker(character: string, chat: string, remainingCount: number): void {
    try {
      const tracked = readLocalTracker(character, chat);
      if (tracked > remainingCount) writeLocalTracker(character, chat, remainingCount);
    } catch {}
  }

  export function resetLocalMemoryTracker(character: string, chat: string): void {
    try {
      writeLocalTracker(character, chat, 0);
    } catch {}
  }

const REFLECTION_METER_KEY = 'sow_soulmem_reflect_meter_v1';
export const SOUL_MEMORY_REFLECTION_THRESHOLD = 20;
export const REFLECTIONS_TOPIC = 'reflections';




const FAILURE_METER_KEY = 'sow_soulmem_fail_meter_v1';
const FAILURE_BREAKER_LIMIT = 3;
function noteAgentFailure(character: string, chat: string): void {
  writeMeter(FAILURE_METER_KEY, character, chat, readMeter(FAILURE_METER_KEY, character, chat) + 1);
}
function noteAgentSuccess(character: string, chat: string): void {
  writeMeter(FAILURE_METER_KEY, character, chat, 0);
}



let lastAutoSoulMemoryFailToast = 0;
function toastAutoSoulMemoryFail(reason: string): void {
  try {
    const now = Date.now();
    if (now - lastAutoSoulMemoryFailToast < 5 * 60 * 1000) return;
    lastAutoSoulMemoryFailToast = now;
    sow_toast(
      i18n.t.chat.soulMemoryFailText.replace('{error}', reason || '—'),
      i18n.t.chat.soulMemoryFailTitle,
      'warning',
      6000,
    );
  } catch {}
}



let lastBreakerToast = 0;
function toastBreakerOpen(): void {
  try {
    const now = Date.now();
    if (now - lastBreakerToast < 30 * 60 * 1000) return;
    lastBreakerToast = now;
    sow_toast(
      i18n.t.chat.soulMemoryBreakerText,
      i18n.t.chat.soulMemoryBreakerTitle,
      'warning',
      8000,
    );
  } catch {}
}




function reportAutoRun(status: string, detail: string): void {
  try {
    memoryStore.lastAutoRun = { at: Date.now(), status, detail };
  } catch {}
  try {
    appLogger.debug('soulmem', `auto ${status}: ${detail}`);
  } catch {}
}

function ruPlural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}


export function formatAutoRunAgo(at: number, now = Date.now(), lang: 'ru' | 'en' = 'en'): string {
  const s = Math.max(0, Math.floor((now - at) / 1000));
  if (s < 45) return lang === 'ru' ? 'только что' : 'just now';
  const m = Math.floor(s / 60);
  if (m < 1) return lang === 'ru' ? 'только что' : 'just now';
  if (m < 60) {
    return lang === 'ru' ? `${m} ${ruPlural(m, 'минуту', 'минуты', 'минут')} назад` : `${m} min ago`;
  }
  const h = Math.floor(m / 60);
  if (h < 24) {
    return lang === 'ru' ? `${h} ${ruPlural(h, 'час', 'часа', 'часов')} назад` : `${h} h ago`;
  }
  const d = Math.floor(h / 24);
  return lang === 'ru' ? `${d} ${ruPlural(d, 'день', 'дня', 'дней')} назад` : `${d} d ago`;
}


const DIARY_SKIP_KEY = 'sow_soulmem_diary_skip_v1';
const DIARY_MAX_SKIPS = 3;

function readMeter(key: string, character: string, chat: string): number {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return 0;
    return Number(JSON.parse(raw)?.[`${character}::${chat}`] ?? 0) || 0;
  } catch {
    return 0;
  }
}

function writeMeter(key: string, character: string, chat: string, value: number): void {
  try {
    const raw = localStorage.getItem(key);
    const obj = raw ? JSON.parse(raw) : {};
    obj[`${character}::${chat}`] = value;
    localStorage.setItem(key, JSON.stringify(obj));
  } catch {}
}

export interface SoulMemoryParts {
  character: boolean;
  user: boolean;
  topics: boolean;
  reflection: boolean;
  diary: boolean;
}

function parseModeLabel(label: unknown): number {
  if (typeof label === 'number') return Math.max(0, Math.min(3, Math.floor(label)));
  if (typeof label === 'string') {
    const m = label.match(/mode\s*([0-3])/i);
    if (m) return Number(m[1]);
    const first = label.trim()[0];
    if (first >= '0' && first <= '3') return Number(first);
  }
  return 0;
}

export function soulMemoryPartsFromLegacyMode(n: number): SoulMemoryParts {
  if (n === 3) return { character: false, user: false, topics: false, reflection: false, diary: true };
  if (n === 2) return { character: true, user: true, topics: false, reflection: false, diary: false };
  if (n === 1) return { character: true, user: true, topics: false, reflection: false, diary: true };
  return { character: true, user: true, topics: true, reflection: true, diary: true };
}

export function resolveSoulMemoryParts(modules: unknown): SoulMemoryParts {
  const m = (modules || {}) as Record<string, unknown>;
  const raw = m.soulMemoryParts;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const p = raw as Record<string, unknown>;
    const parts: SoulMemoryParts = {
      character: p.character !== false,
      user: p.user !== false,
      topics: p.topics !== false,
      reflection: p.reflection !== false,
      diary: p.diary !== false,
    };
    if (!parts.topics) parts.reflection = false;
    return parts;
  }
  const n = parseModeLabel((m as Record<string, unknown>).soulMemoryMode);
  return soulMemoryPartsFromLegacyMode(n);
}






export function agentContextLimit(): number {
  const llm: any = (settingsStore as any)?.localLlm;
  const bd: any = llm?.breakdown || llm;
  return resolveContextSize({
    configured: llm?.contextSize,
    modelMaxContext: bd?.max_context,
    fallback: CHAT_CONTEXT_FALLBACK_TOKENS,
  }).tokens;
}






export function fitAgentPrompt(sections: { text: string; weight: number }[], maxTokens: number): string {
  const counter = (s: string) => Math.ceil(s.length / 4);
  const total = () => sections.reduce((a, s) => a + counter(s.text), 0);
  if (maxTokens <= 0 || total() <= maxTokens) return sections.map((s) => s.text).join('\n\n');

  const ordered = [...sections].sort((a, b) => b.weight - a.weight);
  for (const section of ordered) {
    if (total() <= maxTokens) break;
    if (section.weight <= 0) continue;
    const limit = Math.max(200, Math.floor(counter(section.text) * 0.5));
    section.text = section.text.slice(0, limit * 4) + '\n…[truncated to fit the context window]';
  }
  return sections.map((s) => s.text).join('\n\n');
}

export function buildAgentSnapshot() {
  const api: any = (settingsStore as any).apiProviders;
  const llm: any = (settingsStore as any).localLlm;
  const char: any = (charactersStore as any).activeCharacter;
  return {
    activeProvider: resolveChatProvider(char?.provider, api?.activeProvider),
    apiKeys: api?.apiKeys || {},
    baseUrls: api?.baseUrls || {},
    models: api?.models || {},
    localEndpoint: resolveLocalEndpoint(llm?.serverEndpoint),
    temperature: 0.5,
    topP: 0.9,
    maxTokens: resolveAgentMaxTokens(llm?.maxTokens, 2048),
    frequencyPenalty: 0.8,
    presencePenalty: 0.3,
    stopStrings: '',

    contextSize: agentContextLimit(),
  };
}

export const ROUTER_MAX_TOKENS = 2048;
export const ARCHIVIST_MAX_TOKENS = 1024;
export const DIARY_MAX_TOKENS = 800;




export const SOUL_MEMORY_MAX_BATCHES_PER_RUN = 6;


export function routerMaxTokens(): number {
  const llm: any = (settingsStore as any)?.localLlm;
  return resolveAgentMaxTokens(llm?.maxTokens, ROUTER_MAX_TOKENS);
}


export function archivistMaxTokens(): number {
  const llm: any = (settingsStore as any)?.localLlm;
  return resolveAgentMaxTokens(llm?.maxTokens, ARCHIVIST_MAX_TOKENS);
}


export function diaryMaxTokens(): number {
  const llm: any = (settingsStore as any)?.localLlm;
  return resolveAgentMaxTokens(llm?.maxTokens, DIARY_MAX_TOKENS);
}


export function topicImportanceMarker(importance: unknown): string {
  const n = Number(importance);
  if (!Number.isFinite(n) || n <= 0) return '';
  const clamped = Math.max(1, Math.min(10, Math.round(n)));
  return `<!--sow-importance:${clamped}-->\n`;
}

function sanitizeTopicName(filename: string): string | null {
  const safe = String(filename || '')
    .trim()
    .split('')
    .filter((c) => /[A-Za-z0-9._-]/.test(c))
    .join('')
    .toLowerCase();
  if (!safe) return null;
  const stem = safe.endsWith('.md') ? safe.slice(0, -3) : safe;
  if (!stem) return null;
  if (stem.replace(/[._-]+/g, '') === '') return null;
  const withExt = safe.endsWith('.md') ? safe : `${safe}.md`;
  if (BAD_TOPIC_NAMES.has(withExt) || withExt.startsWith('diary_')) return null;
  if (withExt.replace(/\.md$/, '').replace(/[._-]+/g, '') === '') return null;
  return withExt;
}








export function resolveTopicFile(
  topics: Array<{ file_name: string }>,
  rawName: string
): string | null {
  const want = String(rawName || '').trim().toLowerCase();
  if (!want) return null;
  const slug = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  const byKey = new Map<string, string>();
  const register = (key: string, real: string) => {
    if (key && !byKey.has(key)) byKey.set(key, real);
  };
  for (const t of topics) {
    const real = String(t?.file_name || '');
    const fn = real.toLowerCase();
    if (!fn) continue;
    register(fn, real);
    const stem = fn.replace(/\.md$/, '');
    register(stem, real);
    register(slug(stem), real);
    const san = (s: string) =>
      s
        .split('')
        .filter((c) => /[a-z0-9._-]/.test(c))
        .join('');
    const sanStem = san(stem);
    if (sanStem) {
      register(sanStem, real);
      register(`${sanStem}.md`, real);
    }
  }
  const withExt = want.endsWith('.md') ? want : `${want}.md`;
  const sanWant = want
    .replace(/\.md$/, '')
    .split('')
    .filter((c) => /[a-z0-9._-]/.test(c))
    .join('');
  const slugWant = slug(want.replace(/\.md$/, ''));
  return (
    byKey.get(withExt) ??
    byKey.get(want) ??
    (sanWant ? (byKey.get(sanWant) ?? byKey.get(`${sanWant}.md`) ?? null) : null) ??
    (slugWant ? (byKey.get(slugWant) ?? byKey.get(`${slugWant}.md`) ?? null) : null)
  );
}


export async function updateAfterResponse(
  character?: string,
  chat?: string,
  opts?: { force?: boolean },
): Promise<SoulMemoryRunResult> {
  const force = opts?.force === true;



  const autoNote = (status: SoulMemoryStatus, detail: string): SoulMemoryRunResult => {
    if (!force) reportAutoRun(status, detail);
    return { status, detail };
  };
  if (!isTauri()) return autoNote('skipped', 'browser (desktop-only pipeline)');

  const shard: any = charactersStore.activeShard;
  const charName = character || shard?.character_name || '';
  const chatId = chat || shard?.current_chat || 'default';
  if (!charName) return autoNote('skipped', 'no active character');

  const modules: any = (settingsStore as any).modules;
  if (!force && !modules?.enableSoulMemory) return autoNote('skipped', 'soul memory disabled');

  const key = `${charName}::${chatId}`;
  if (inflight.has(key)) {
    queuedRuns.set(key, { character: charName, chat: chatId, force });
    return autoNote('queued', 'queued until the current reflection finishes');
  }




  if (!force) {
    try {
      const { memoryStore } = await import('./stores/memory.svelte');
      if (memoryStore.manualEditActive) {
        return autoNote('skipped', 'deferred: manual edit in progress');
      }
    } catch {}
  }


  if (!force && readMeter(FAILURE_METER_KEY, charName, chatId) >= FAILURE_BREAKER_LIMIT) {
    toastBreakerOpen();
    return autoNote('skipped', 'breaker open: repeated agent failures — run a manual Reflect to retry');
  }

  if (!force) {
    const batch = Number(modules?.soulMemoryBatchSize ?? 5) || 0;
    if (batch <= 0) {


      return autoNote('accumulating', 'batch size is 0 (manual-only mode)');
    }
    const session = shard?.chats?.[chatId];
    const count = session?.chat_content ? Object.keys(session.chat_content).length : 0;




    const tracked = readLocalTracker(charName, chatId);
    const effectiveTracked = tracked > count ? count : tracked;
    if (count - effectiveTracked < batch) {
      return autoNote('accumulating', `batch not accumulated (local pre-check ${count - effectiveTracked}/${batch})`);
    }
  }

  inflight.add(key);


  const autoNotify = !force;
  const finishAuto = <T extends SoulMemoryRunResult>(r: T): T => {
    if (!autoNotify) return r;
    reportAutoRun(r.status, String((r as any).detail || r.status));
    try {
      if (r.status === 'ok') {
        const n = Array.isArray((r as any).changes) ? (r as any).changes.length : 0;
        sow_toast(
          i18n.t.chat.soulMemoryDoneText.replace('{count}', String(n)),
          i18n.t.chat.soulMemoryDoneTitle,
          'success',
          3000,
        );
      } else if (r.status === 'no_change') {
        sow_toast(i18n.t.chat.soulMemoryNoChangeText, i18n.t.chat.soulMemoryNoChangeTitle, 'info', 3000);
      } else if (r.status === 'error' || r.status === 'parse_failed') {
        toastAutoSoulMemoryFail(String((r as any).detail || r.status));
      }
    } catch {}
    return r;
  };
  try {
    const userName = resolveActiveUserName();

    let prep: PreparePayload | null;
    try {
      prep = await updateSoulMemory(charName, chatId, force);
    } catch (err) {
      return autoNote('error', String(err));
    }
    if (!prep) {
      return autoNote('skipped', 'desktop pipeline unavailable');
    }
    if (!prep.batch_ready && !force) {
      return autoNote('accumulating', `batch ${prep.msg_count - prep.last_count}/${prep.batch_size}`);
    }
    if (!prep.delta_messages?.length) {
      return autoNote('skipped', 'empty delta');
    }




    if (autoNotify) {
      try {
        sow_toast(i18n.t.chat.soulMemoryStartText, i18n.t.chat.soulMemoryStartTitle, 'info', 3000);
      } catch {}
    }

    let payload: PreparePayload = prep;
    const parts = resolveSoulMemoryParts(modules);
    const runRouter = parts.character || parts.topics;
    const runUser = parts.user;
    const runTopics = parts.topics;
    const runReflection = parts.reflection && parts.topics;
    const runDiary = parts.diary;
    const snapshot = buildAgentSnapshot();
    const date = todayIso();
    const allChanges: string[] = [];
    const pendingTopicActions: Array<Record<string, any>> = [];
    let lastDelta: PreparePayload['delta_messages'] = [];
    let lastMemoryIndex = '';

    let allDeltas: PreparePayload['delta_messages'] = [];
    let hadChange = false;

    const commit = async (until: number) => {
      try {
        await commitMemoryUpdate(charName, chatId, until);
      } catch (err) {
        console.warn('[SoulMemory] commit tracker failed:', err);
      }
      writeLocalTracker(charName, chatId, until);
    };

    if (!runRouter && !runUser) {


      lastDelta = payload.delta_messages || [];
      lastMemoryIndex = payload.memory_index || '';
      await commit(payload.processed_until ?? payload.msg_count);
    } else {


      let batches = 0;
      while (true) {
        const delta = payload.delta_messages || [];
        lastDelta = delta;
        lastMemoryIndex = payload.memory_index || '';
        allDeltas.push(...delta);
        let batchSaveFailed = false;
        let router: RouterResult | null = null;

        if (runRouter) {
        const system =
          runTopics ? routerSystemFull(charName, userName) : routerSystemLite(charName, userName);
        const topicSection =
          payload.relevant_topics?.length > 0
            ? payload.relevant_topics.map((t) => `--- ${t.title || t.id} [file: ${t.id}] ---\n${t.content}`).join('\n\n')
            : '(none — no topic files exist yet)';
        const chatSummary = String((shard as any)?.chats?.[chatId]?.summary_text || '').trim().slice(0, 2500);
        const routerLimit = agentContextLimit();
        const routerBudget = routerLimit > 0
          ? routerLimit - Math.ceil(system.length / 4) - routerMaxTokens() - 64
          : 0;
        const userContent = fitAgentPrompt(
          [
            { text: `=== CURRENT CHARACTER MEMORY (MEMORY.md) ===\n${payload.memory_index || '(empty)'}`, weight: 3 },
            { text: `=== CURRENT USER PROFILE & RELATIONSHIP STATE (USER.md) ===\n${payload.user_profile || '(empty)'}`, weight: 2 },
            { text: `=== RELEVANT TOPIC FILES (RAG-selected) ===\n${topicSection}`, weight: 2 },
            { text: `=== CHAT SUMMARY (compressed older history, may overlap delta) ===\n${chatSummary || '(none)'}`, weight: 1 },
            { text: `=== RECENT MESSAGES (delta; each line carries a [YYYY-MM-DD HH:MM] prefix when the timestamp is known) ===\n${formatDeltaMessages(delta)}`, weight: 1 },
            { text: '=== TRIGGERED WORLD LORE ===\n(none)', weight: 0 },
          ],
          routerBudget,
        );
        const raw = await sendSummary(
          [
            { role: 'system', content: system },
            { role: 'user', content: userContent },
          ] as any,
          snapshot as any,
          undefined,
          { maxTokens: routerMaxTokens(), stop: [] },
        );
        if (!raw || !raw.trim()) {
          noteAgentFailure(charName, chatId);
          return finishAuto({ status: 'parse_failed', detail: 'empty router output' });
        }
        router = parseRouterResponse(raw);
        if (!router || router.parseFailed) {
          noteAgentFailure(charName, chatId);
          return finishAuto({ status: 'parse_failed', detail: 'unparsable router JSON' });
        }


        if (!router.complete && !router.noSignificantChange) {
          noteAgentFailure(charName, chatId);
          return finishAuto({ status: 'parse_failed', detail: 'incomplete router output (missing complete sentinel)' });
        }




        try {
          const deltaText = formatDeltaMessages(delta);
          const droppedChar = dropMismatchedPatchValues(router.charPatch, deltaText);
          const droppedHeal = dropMismatchedPatchValues(router.healingAdd, deltaText);
          const droppedTopics = dropMismatchedPatchValues(router.topicPlan, deltaText);
          const dropped = droppedChar + droppedHeal + droppedTopics;
          if (dropped > 0) {
            console.warn(`[SoulMemory] router: dropped ${dropped} patch value(s) in the wrong language (char=${droppedChar} heal=${droppedHeal} topics=${droppedTopics}).`);
          }
        } catch (err) {
          console.warn('[SoulMemory] router language check failed (patch kept as-is):', err);
        }

        if (router.noSignificantChange) {
          console.info('[SoulMemory] router: no significant change for this batch.');
        } else {
          if (parts.character) {
            console.info(
              `[SoulMemory] router patch: char=[${Object.keys(router.charPatch || {}).join(',') || '—'}] ` +
                `healing=${router.healingAdd.length} topicActions=${router.topicPlan.length}`,
            );
            memoryStore.charName = charName;
            memoryStore.chatId = chatId;
            await memoryStore.loadMemory(charName, chatId);
            const charApplied = applyCharPatch(
              memoryStore.memoryMd,
              mergeHealingSources(router.charPatch, router.healingAdd),
              date,
            );
            if (charApplied.md.trim() !== memoryStore.memoryMd.trim()) {
              const ok = await memoryStore.saveMemoryMd(charApplied.md, true);
              if (ok) allChanges.push(...charApplied.changes.map((c) => `index:${c}`));
              else {
                console.warn('[SoulMemory] MEMORY.md save FAILED (backend rejected, see logs above) — MEMORY.json not synced.');
                batchSaveFailed = true;
              }
              hadChange = true;
            } else {
              console.info('[SoulMemory] MEMORY.md unchanged (Router sent no character fields) — save skipped.');
            }
          }
          if (runTopics && router.topicPlan?.length) {
            pendingTopicActions.push(...router.topicPlan);
          }
        }
        }




        let profilerWroteUser = false;
        if (runUser) {
        try {
          const profRaw = await sendSummary(
            [
              { role: 'system', content: userProfilerSystem(charName, userName) },
              {
                role: 'user',
                content:
                  `=== CURRENT USER PROFILE & RELATIONSHIP STATE (USER.md) ===\n${payload.user_profile || '(empty)'}\n\n` +
                  `=== RECENT MESSAGES (delta; each line carries a [YYYY-MM-DD HH:MM] prefix when the timestamp is known) ===\n${formatDeltaMessages(delta)}`,
              },
            ] as any,
            snapshot as any,
            undefined,
            { maxTokens: routerMaxTokens(), stop: [] },
          );
            if (profRaw && profRaw.trim()) {
              const prof = parseUserProfilerResponse(profRaw);
              const profLen = profRaw.length;
              if (prof.parseFailed) {
                console.warn(`[SoulMemory] user profiler: unparsable JSON (rawLen=${profLen}) — USER.md unchanged for this batch.`);
              } else if (!prof.complete && !prof.noChange) {
                console.warn(`[SoulMemory] user profiler: incomplete output (missing complete sentinel, rawLen=${profLen}) — USER.md unchanged.`);
              } else if (prof.noChange) {
              console.info('[SoulMemory] user profiler: no durable user facts in this batch.');
            } else if (!Object.keys(prof.patch).length) {
              console.info('[SoulMemory] user profiler: empty patch — USER.md unchanged.');
            } else if (!prof.parseFailed && !prof.noChange && Object.keys(prof.patch).length) {
              console.info(`[SoulMemory] user profiler patch: ${Object.keys(prof.patch).join(', ')}`);
              try {
                const dropped = dropMismatchedPatchValues(prof.patch, formatDeltaMessages(delta));
                if (dropped > 0) console.warn(`[SoulMemory] user profiler: dropped ${dropped} patch value(s) in the wrong language.`);
              } catch (err) {
                console.warn('[SoulMemory] profiler language check failed (patch kept as-is):', err);
              }
              memoryStore.charName = charName;
              memoryStore.chatId = chatId;
              await memoryStore.loadMemory(charName, chatId);
              const applied = applyUserPatch(memoryStore.userMd, prof.patch, date, payload.processed_until ?? payload.msg_count);
              if (applied.md.trim() !== memoryStore.userMd.trim()) {
                const ok = await memoryStore.saveUserMd(applied.md, true);
                if (ok) allChanges.push(...applied.changes.map((c) => `user:${c}`));
                else {
                  console.warn('[SoulMemory] USER.md save FAILED (profiler) — USER.json not synced.');
                  batchSaveFailed = true;
                }
                hadChange = true;
                profilerWroteUser = ok;
              } else {
                console.info('[SoulMemory] user profiler patch matched existing USER.md — save skipped.');
                profilerWroteUser = true;
              }
            }
          }
        } catch (err) {
          console.warn('[SoulMemory] user profiler failed:', err);
        }
        }

        if (runUser && !profilerWroteUser && router && router.userPatch && Object.keys(router.userPatch).length > 0) {
          console.info('[SoulMemory] profiler produced nothing — applying legacy router user patch as fallback.');
          try {
            const dropped = dropMismatchedPatchValues(router.userPatch, formatDeltaMessages(delta));
            if (dropped > 0) console.warn(`[SoulMemory] router fallback: dropped ${dropped} patch value(s) in the wrong language.`);
          } catch (err) {
            console.warn('[SoulMemory] router fallback language check failed (patch kept as-is):', err);
          }
          memoryStore.charName = charName;
          memoryStore.chatId = chatId;
          await memoryStore.loadMemory(charName, chatId);
          const userApplied = applyUserPatch(memoryStore.userMd, relationshipOnlyPatch(router.userPatch), date, payload.processed_until ?? payload.msg_count);
          if (userApplied.md.trim() !== memoryStore.userMd.trim()) {
            const ok = await memoryStore.saveUserMd(userApplied.md, true);
            if (ok) allChanges.push(...userApplied.changes.map((c) => `user:${c}`));
            else {
              console.warn('[SoulMemory] USER.md save FAILED (router fallback) — USER.json not synced.');
              batchSaveFailed = true;
            }
            hadChange = true;
          }
        }


        if (batchSaveFailed) {
          noteAgentFailure(charName, chatId);
          return finishAuto({ status: 'error', detail: 'memory save failed; batch left uncommitted for retry' });
        }

        const until = payload.processed_until ?? payload.msg_count;
        await commit(until);
        batches++;

        if (payload.has_more !== true || batches >= SOUL_MEMORY_MAX_BATCHES_PER_RUN) break;

        let next: PreparePayload | null = null;
        try {
          next = await updateSoulMemory(charName, chatId, true);
        } catch (err) {
          console.warn('[SoulMemory] next batch prepare failed:', err);
          break;
        }
        if (!next || !next.delta_messages?.length) break;
        payload = next;
      }
    }

    if (!runTopics) {
      console.info('[SoulMemory] topics skipped: episode topics part disabled (Archivist runs only with topics on).');
    }
    if (pendingTopicActions.length) {
      memoryStore.charName = charName;
      memoryStore.chatId = chatId;
      await memoryStore.loadMemory(charName, chatId);
      const handled = new Set<string>();
      for (const action of pendingTopicActions) {
        try {
          const rawName = String(action?.filename || '');
          const actionType = String(action?.action || 'update').toUpperCase();



          const resolved = resolveTopicFile(memoryStore.topics, rawName);
          if (actionType === 'DELETE') {
            if (!resolved) {
              console.warn('[SoulMemory] topic delete skipped: no such file:', JSON.stringify(rawName));
              continue;
            }
            if (handled.has(resolved)) continue;
            handled.add(resolved);
            const ok = await memoryStore.deleteTopic(resolved);
            if (ok) allChanges.push(`topic:${resolved}`);
            else console.warn(`[SoulMemory] topic delete FAILED: ${resolved} (backend rejected).`);
            continue;
          }
          const filename = resolved ?? sanitizeTopicName(rawName);
          if (!filename) {
            console.warn('[SoulMemory] topic action dropped: bad/placeholder filename:', JSON.stringify(rawName));
            continue;
          }
          if (handled.has(filename)) continue;
          handled.add(filename);
          const summary = String(action?.summary || '');
          const existing =
            memoryStore.topics.find((t) => t.file_name.toLowerCase() === filename)?.content || '';
          const raw = await sendSummary(
            [
              { role: 'system', content: archivistSystem(charName, filename, summary, actionType) },
              {
                role: 'user',
                content:
                  `=== MEMORY INDEX (context) ===\n${(memoryStore.memoryMd || '').slice(0, 2500)}\n\n` +
                  `=== EXISTING TOPIC CONTENT ===\n${existing || '(new topic — no existing content)'}\n\n` +
                  `=== RECENT MESSAGES (each line carries a [YYYY-MM-DD HH:MM] prefix when the timestamp is known) ===\n${formatDeltaMessages(lastDelta)}`,
              },
            ] as any,
            snapshot as any,
            undefined,
            { maxTokens: archivistMaxTokens(), stop: [] },
          );
          const content = extractTopicContent(raw || '');
          if (content) {
            const deltaText = formatDeltaMessages(lastDelta);
            let finalContent = content;



            if (diaryLanguageIssue(finalContent, deltaText) !== null) {
              console.warn(`[SoulMemory] archivist: topic ${filename} drafted in the wrong language — retrying once.`);
              try {
                const retryRaw = await sendSummary(
                  [
                    { role: 'system', content: archivistSystem(charName, filename, summary, actionType) },
                    {
                      role: 'user',
                      content:
                        `=== MEMORY INDEX (context) ===\n${(memoryStore.memoryMd || '').slice(0, 2500)}\n\n` +
                        `=== EXISTING TOPIC CONTENT ===\n${existing || '(new topic — no existing content)'}\n\n` +
                        `=== RECENT MESSAGES (each line carries a [YYYY-MM-DD HH:MM] prefix when the timestamp is known) ===\n${deltaText}\n\n` +
                        memoryLanguageRetryNote(deltaText),
                    },
                  ] as any,
                  snapshot as any,
                  undefined,
                  { maxTokens: archivistMaxTokens(), stop: [] },
                );
                const retryContent = extractTopicContent(retryRaw || '');
                finalContent = retryContent && diaryLanguageIssue(retryContent, deltaText) === null ? retryContent : '';
                if (!finalContent) console.warn(`[SoulMemory] archivist: topic ${filename} still in the wrong language — dropped.`);
              } catch (err) {
                console.warn('[SoulMemory] archivist language retry failed (keeping first draft):', err);
              }
            }
            if (!finalContent) continue;
            const marked = topicImportanceMarker(action?.importance) + finalContent;
            const ok = await memoryStore.saveTopic(filename.replace(/\.md$/, ''), marked, true);
            if (ok) allChanges.push(`topic:${filename}`);
            else console.warn(`[SoulMemory] topic save FAILED: ${filename} (backend rejected).`);
          } else {
            console.warn(`[SoulMemory] topic dropped: Archivist output for ${filename} unusable (len=${(raw || '').length}).`);
          }
        } catch (err) {
          console.warn('[SoulMemory] archivist action failed:', err);
        }
      }
    }

    if (runReflection) {


      try {
        const topicImportanceSum = pendingTopicActions.reduce(
          (sum, a) => sum + (Number(a?.importance) || 5),
          0,
        );
        const appliedSignals = allChanges.filter(
          (c) => c.startsWith('index:') || c.startsWith('user:') || c.startsWith('healing:'),
        ).length;
        const meter = readMeter(REFLECTION_METER_KEY, charName, chatId) + topicImportanceSum + appliedSignals;
        if (meter >= SOUL_MEMORY_REFLECTION_THRESHOLD) {
          memoryStore.charName = charName;
          memoryStore.chatId = chatId;
          await memoryStore.loadMemory(charName, chatId);
          const reflectRaw = await sendSummary(
            [
              { role: 'system', content: reflectionSystem(charName, userName) },
              {
                role: 'user',
                content:
                  `=== CHARACTER MEMORY (MEMORY.md) ===\n${(memoryStore.memoryMd || '').slice(0, 3000)}\n\n` +
                  `=== USER PROFILE (USER.md) ===\n${(memoryStore.userMd || '').slice(0, 2000)}\n\n` +
                  `=== RECENT MESSAGES (each line carries a [YYYY-MM-DD HH:MM] prefix when the timestamp is known) ===\n${formatDeltaMessages(lastDelta)}`,
              },
            ] as any,
            snapshot as any,
            undefined,
            { maxTokens: routerMaxTokens(), stop: [] },
          );
          const insight = (reflectRaw || '').replace(/^```.*$/gm, '').trim();
          if (insight && !/^no_insight\b/i.test(insight)) {


            const deltaText = formatDeltaMessages(lastDelta);
            const cited = insight
              .split('\n')
              .map((l) => l.trim())
              .filter((l) => l && /\[source:\s*[^\]]+\]/i.test(l))
              .filter((l) => {


                if (diaryLanguageIssue(l, deltaText) !== null) {
                  console.info('[SoulMemory] reflection: dropped wrong-language line.');
                  return false;
                }
                return true;
              });
            if (cited.length === 0) {
              console.info('[SoulMemory] reflection dropped: no cited sources.');
            } else {
              if (cited.length < insight.split('\n').filter((l) => l.trim()).length) {
                console.info('[SoulMemory] reflection: dropped uncited lines.');
              }
              const existing =
                memoryStore.standardTopics.find((t) => t.name.toLowerCase() === REFLECTIONS_TOPIC)?.content || '';
              const mergedRaw = `${existing.trimEnd()}\n\n## ${todayIso()}\n${cited.join('\n')}`.trim();
              const merged = mergedRaw.length > 6000 ? mergedRaw.slice(-6000) : mergedRaw;
              const ok = await memoryStore.saveTopic(REFLECTIONS_TOPIC, topicImportanceMarker(9) + merged, true);
              if (ok) allChanges.push('reflection');
            }
          }
          writeMeter(REFLECTION_METER_KEY, charName, chatId, 0);
        } else {
          writeMeter(REFLECTION_METER_KEY, charName, chatId, meter);
        }
      } catch (err) {
        console.warn('[SoulMemory] reflection failed:', err);
      }
    }

    if (runDiary) {



      const diaryMode = String((modules as any)?.soulMemoryDiaryMode || 'always');
      const maxTopicImportance = pendingTopicActions.reduce(
        (m, a) => Math.max(m, Number((a as any)?.importance) || 0),
        0,
      );
      const substantiveBatch =
        maxTopicImportance >= 7 ||
        allChanges.some((c) => /core_identity|becoming|healing|trust|promises|debts|mood|want|fear/.test(c));
      const diarySkips = readMeter(DIARY_SKIP_KEY, charName, chatId);
      if (diaryMode === 'meaningful' && !force && !substantiveBatch && diarySkips < DIARY_MAX_SKIPS) {
        writeMeter(DIARY_SKIP_KEY, charName, chatId, diarySkips + 1);
        console.info(`[SoulMemory] diary skipped: batch not substantive (skip ${diarySkips + 1}/${DIARY_MAX_SKIPS}).`);
      } else {
        writeMeter(DIARY_SKIP_KEY, charName, chatId, 0);
      try {
        const backlogDialogue = (allDeltas.length > 0 ? allDeltas : lastDelta)
          .map((m) => {
            const dateStr = (m.date || '').trim();
            const datePrefix = dateStr ? `[${dateStr}] ` : '';
            return `${datePrefix}${m.role === 'user' ? userName : charName}: ${m.content}`.trim();
          })
          .filter((l) => l.length > 2)
          .join('\n')
          .slice(-6000);
        const dialogue = backlogDialogue;
        const cleanEntry = (t: string) =>
          (t || '').replace(/^```(json|markdown|text)?\s*|```$/gim, '').trim();
        const base: any[] = [
          { role: 'system', content: diarySystem(charName, userName) },
          {
            role: 'user',
            content:
              `=== YOUR CORE MEMORY ===\n${(lastMemoryIndex || '').slice(0, 1500)}\n\n` +
              `=== RECENT DIALOGUE (Reflect on this) ===\n${dialogue}`,
          },
        ];
        let diaryText = cleanEntry(
          await sendSummary(base as any, snapshot as any, undefined, { maxTokens: diaryMaxTokens(), stop: [] }),
        );
        if (!isValidDiaryEntry(diaryText, charName, userName, dialogue)) {
          const langBad = diaryLanguageIssue(diaryText, dialogue) !== null;
          const retryRaw = await sendSummary(
            [
              ...base,
              {
                role: 'user',
                content: diaryRetryInstruction(
                  charName,
                  userName,
                  langBad ? 'language-mismatch' : diaryPerspectiveIssue(diaryText, charName, userName),
                  dialogue,
                ),
              },
            ] as any,
            snapshot as any,
            undefined,
            { maxTokens: diaryMaxTokens(), stop: [] },
          );
          const retryText = cleanEntry(retryRaw);
          diaryText = isValidDiaryEntry(retryText, charName, userName, dialogue) ? retryText : '';
        }
        memoryStore.charName = charName;
        memoryStore.chatId = chatId;
        if (diaryText) {
          await memoryStore.generateDiary(diaryText, true);
        } else {

          await memoryStore.generateDiary(undefined, true);
        }
        allChanges.push('diary');
      } catch (err) {
        console.warn('[SoulMemory] diary agent failed:', err);
      }
      }
    }

    if (!hadChange && allChanges.length === 0) {
      noteAgentSuccess(charName, chatId);
      return finishAuto({ status: 'no_change', detail: 'router: no significant change (batch marked processed)' });
    }
    noteAgentSuccess(charName, chatId);
    return finishAuto({ status: 'ok', changes: allChanges });
  } catch (err) {


    try {
      noteAgentFailure(charName, chatId);
    } catch {}
    return finishAuto({ status: 'error', detail: String((err as Error)?.message || err || 'unknown error') });
  } finally {
    inflight.delete(key);
    const next = queuedRuns.get(key);
    if (next) {
      queuedRuns.delete(key);
      setTimeout(() => {
        void updateAfterResponse(next.character, next.chat, { force: next.force });
      }, 400);
    }
  }
}


export async function generateDiaryWithLlm(charName: string, chatId?: string): Promise<string | null> {
  const shard: any = charactersStore.activeShard;
  const targetChatId = chatId || shard?.current_chat || 'default';
  const session = shard?.chats?.[targetChatId];

  const userName = resolveActiveUserName();

  let dialogue = '';
  if (session?.chat_content && Object.keys(session.chat_content).length > 0) {
    const rawMsgs = Object.values(session.chat_content) as any[];
    const sorted = [...rawMsgs].sort(
      (a, b) => (Number(a?.sequence_number) || 0) - (Number(b?.sequence_number) || 0),
    );
    const recent = sorted.slice(-10);
    dialogue = recent
      .map((m) => {
        const text = String(
          m?.variants?.find((v: any) => v.variant_id === m.current_variant_id)?.text || '',
        ).trim();
        if (!text) return '';
        const datePrefix = formatMillisDate(m?.timestamp) ? `[${formatMillisDate(m?.timestamp)}] ` : '';
        const speaker = m?.is_user ? userName : charName;
        return `${datePrefix}${speaker}: ${text}`;
      })
      .filter((l) => l.length > 2)
      .join('\n');
  }

  const snapshot = buildAgentSnapshot();
  const sysPrompt = diarySystem(charName, userName);

  let coreMemory = '';
  let todayTail = '';
  try {
    const memData = await invoke<any>('get_soul_memory', {
      charName,
      chatId: targetChatId,
    });
    if (memData?.memory_md) {
      coreMemory = memData.memory_md;
    }


    try {
      const topics = (memData as any)?.topics;
      if (Array.isArray(topics)) {
        const d = new Date();
        const todayKey = `diary_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.md`;
        const todayFile = topics.find(
          (t: any) => String(t?.file_name || '').toLowerCase() === todayKey,
        );
        const content = String(todayFile?.content || '').trim();
        if (content) todayTail = content.slice(-800);
      }
    } catch {}
  } catch (err) {
    console.warn('[SoulMemory] Failed to read core memory for diary:', err);
  }

  const userContent =
    `=== YOUR CORE MEMORY ===\n${coreMemory.slice(0, 1500)}\n\n` +
    (todayTail
      ? `=== ALREADY RECORDED TODAY (do not repeat — continue or add only what is new) ===\n${todayTail}\n\n`
      : '') +
    `=== RECENT DIALOGUE (Reflect on this) ===\n${dialogue || 'Quiet moments of reflection and observation.'}`;

  const base: any[] = [
    { role: 'system', content: sysPrompt },
    { role: 'user', content: userContent },
  ];
  const raw = await sendSummary(base as any, snapshot as any, undefined, {
    maxTokens: diaryMaxTokens(),
    stop: [],
  });
  const clean = (raw || '').replace(/^```(json|markdown|text)?\s*|```$/gim, '').trim();
  if (isValidDiaryEntry(clean, charName, userName, dialogue)) return clean;



  const langBad = diaryLanguageIssue(clean, dialogue) !== null;
  const retry: any[] = [
    ...base,
    {
      role: 'user',
      content: diaryRetryInstruction(
        charName,
        userName,
        langBad ? 'language-mismatch' : diaryPerspectiveIssue(clean, charName, userName),
        dialogue,
      ),
    },
  ];
  const raw2 = await sendSummary(retry as any, snapshot as any, undefined, {
    maxTokens: diaryMaxTokens(),
    stop: [],
  });
  const clean2 = (raw2 || '').replace(/^```(json|markdown|text)?\s*|```$/gim, '').trim();
  if (isValidDiaryEntry(clean2, charName, userName, dialogue)) return clean2;
  return null;
}

export async function runSoulMemoryPipeline(charName: string, force = true, chatId?: string) {
  return updateAfterResponse(charName, chatId, { force });
}










export async function applyStageDigestToCoreMemory(
  charName: string,
  chatId: string | undefined,
  digest: string,
  sceneTitle: string,
): Promise<SoulMemoryRunResult> {
  if (!isTauri()) return { status: 'skipped', detail: 'browser (desktop-only pipeline)' };
  const name = (charName || '').trim();
  if (!name) return { status: 'skipped', detail: 'no active character' };
  if (!digest?.trim()) return { status: 'skipped', detail: 'empty digest' };

  const modules: any = (settingsStore as any).modules;
  if (!modules?.enableSoulMemory) return { status: 'skipped', detail: 'soul memory disabled' };

  const key = `stage-transfer::${name}`;
  if (inflight.has(key)) return { status: 'skipped', detail: 'already running' };
  inflight.add(key);
  try {
    const shard: any = charactersStore.activeShard;
    const userName = resolveActiveUserName();
    const targetChatId = chatId || shard?.current_chat || 'default';
    const snapshot = buildAgentSnapshot();
    const date = todayIso();

    memoryStore.charName = name;
    memoryStore.chatId = targetChatId;
    await memoryStore.loadMemory(name, targetChatId);

    const system = routerSystemFull(name, userName);
    const userContent =
      `=== CURRENT CHARACTER MEMORY (MEMORY.md) ===\n${memoryStore.memoryMd || '(empty)'}\n\n` +
      `=== CURRENT USER PROFILE & RELATIONSHIP STATE (USER.md) ===\n${memoryStore.userMd || '(empty)'}\n\n` +
      `=== FINISHED SOUL STAGE SCENE "${sceneTitle || 'Untitled'}" — expedition digest ===\n` +
      `Compress ONLY the durable consequences for ${name} and the user relationship into memory patches ` +
      `(lasting bonds, traumas, promises, revealed truths). Stage-chronicle details stay in the scene ` +
      `topic file — do NOT copy the whole log. If nothing is durable, output {"no_change": true}.\n\n` +
      digest.slice(0, 6000);

    const raw = await sendSummary(
      [
        { role: 'system', content: system },
        { role: 'user', content: userContent },
      ] as any,
      snapshot as any,
      undefined,
      { maxTokens: routerMaxTokens(), stop: [] },
    );
    if (!raw || !raw.trim()) return { status: 'parse_failed', detail: 'empty router output' };
    const router = parseRouterResponse(raw);
    if (router.parseFailed || !router) return { status: 'parse_failed', detail: 'unparsable router JSON' };
    if (!router.complete && !router.noSignificantChange) {
      return { status: 'parse_failed', detail: 'incomplete router output (missing complete sentinel)' };
    }
    if (router.noSignificantChange) {
      return { status: 'no_change', detail: 'stage digest: no durable change' };
    }

    const changes: string[] = [];
    const charApplied = applyCharPatch(
      memoryStore.memoryMd,
      mergeHealingSources(router.charPatch, router.healingAdd),
      date,
    );
    if (charApplied.md.trim() !== memoryStore.memoryMd.trim()) {
      if (await memoryStore.saveMemoryMd(charApplied.md, true)) {
        changes.push(...charApplied.changes.map((c) => `index:${c}`));
      }
    }


    const fallbackUserPatch = relationshipOnlyPatch(router.userPatch);
    if (fallbackUserPatch && Object.keys(fallbackUserPatch).length > 0) {
      const userApplied = applyUserPatch(memoryStore.userMd, fallbackUserPatch, date, Object.keys(shard?.chats?.[targetChatId]?.chat_content ?? {}).length);
      if (userApplied.md.trim() !== memoryStore.userMd.trim()) {
        if (await memoryStore.saveUserMd(userApplied.md, true)) {
          changes.push(...userApplied.changes.map((c) => `user:${c}`));
        }
      }
    }
    if (changes.length === 0) {
      return { status: 'no_change', detail: 'stage digest: patches match existing memory' };
    }
    return { status: 'ok', changes };
  } finally {
    inflight.delete(key);
  }
}
