import {
  sendSummary,
  resolveAgentMaxTokens,
  resolveActiveProvider,
  visionPolicy,
  isVisionRejected,
  markVisionRejected,
  looksLikeVisionRejection,
  type ProviderSettingsSnapshot,
} from '../api/chat-client';
import {
  COMPANION_DECISION_JSON_SCHEMA,
  COMPANION_DECISION_SCHEMA_NAME,
} from '../api/structured-output';
import { getExternalTools } from '../tools/registry';
import type { CompanionAction, CompanionDecisionPayload, CompanionMood } from '../stores/companion.svelte';
import { companionSystemPolicy } from './soul-sense';
export const COMPANION_ACTIONS: readonly CompanionAction[] = [
  'speak',
  'idle',
  'micro_react',
  'inner_thought',
  'use_tool',
];
export const COMPANION_MOODS: readonly CompanionMood[] = [
  'neutral', 'curious', 'warm', 'amused', 'concerned',
  'playful', 'relaxed', 'sleepy', 'melancholy', 'excited',
];
export interface CompanionBrainInput {
  candidateId?: string;
  candidateIds?: string[];
  profile?: string;
  runtimeContext?: string;
  memoryContext?: string;
  characterName: string;
  userName: string;
  characterDescription?: string;
  energy: number;
  mood: CompanionMood;
  isSleeping: boolean;
  valence?: number;
  arousal?: number;
  lonely?: boolean;
  lang: 'ru' | 'en';
  minutesSinceLastSpeech: number;
  minutesSinceLastInteraction: number;
  speakGapMin?: number;
  recentEvents: string[];
  recentDialogue?: string[];
  trigger: string;
  allowedTools: string[];
  screenshot?: CompanionScreenshot;
  ownThoughts?: string;
  toolChain?: CompanionToolChain;
}
export interface CompanionToolChain {
  step: number;
  maxSteps: number;
  lastTool: string;
  lastResult: string;
}
export interface CompanionScreenshot {
  dataUrl: string;
  width?: number;
  height?: number;
}
export interface CompanionDaySource {
  dialogue: string[];
  episodes: Array<{ windowTitle?: string; caption: string }>;
  thoughts: string[];
}
export interface CompanionDayEntry {
  text: string;
  spoken: string;
  ru: boolean;
}
const DAY_TOTAL_BUDGET = 2000;
const DAY_DIALOGUE_BUDGET = 1000;
const DAY_SEEN_BUDGET = 500;
const DAY_THOUGHTS_BUDGET = 500;
const DAY_SPOKEN_BUDGET = 300;
export const DREAM_MATERIAL_BUDGET = {
  total: 6000,
  dialogue: 3000,
  seen: 1500,
  thoughts: 1500,
} as const;
export function dayEntryIsRussian(text: string): boolean {
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  const cyrillic = (text.match(/[А-Яа-яЁё]/g) || []).length;
  if (latin + cyrillic < 10) return false;
  return cyrillic > latin;
}
function fitLines(lines: string[], budget: number): string[] {
  const out: string[] = [];
  let used = 0;
  for (const line of lines) {
    const clean = String(line || '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    if (used + clean.length + 1 > budget && out.length > 0) break;
    out.push(clean);
    used += clean.length + 1;
  }
  return out;
}
export function shortenForSpeech(text: string, budget = DAY_SPOKEN_BUDGET): string {
  const parts = String(text || '')
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  let used = 0;
  for (const s of parts) {
    if (used + s.length + 1 > budget && out.length > 0) break;
    out.push(s);
    used += s.length + 1;
  }
  return out.join(' ').slice(0, budget).trim();
}
export function buildCompanionDayEntry(input: {
  userName: string;
  charName: string;
  dialogue: string[];
  episodes: Array<{ windowTitle?: string; caption: string }>;
  thoughts: string[];
  budget?: { total?: number; dialogue?: number; seen?: number; thoughts?: number };
}): CompanionDayEntry | null {
  const totalBudget = input.budget?.total ?? DAY_TOTAL_BUDGET;
  const dialogue = fitLines(input.dialogue, input.budget?.dialogue ?? DAY_DIALOGUE_BUDGET);
  const seen = fitLines(
    input.episodes.map((e) => `- saw [${String(e.windowTitle || 'screen').slice(0, 80)}]: ${e.caption}`),
    input.budget?.seen ?? DAY_SEEN_BUDGET,
  );
  const thoughts = fitLines(
    input.thoughts.map((t) => `- thought: ${t}`),
    input.budget?.thoughts ?? DAY_THOUGHTS_BUDGET,
  );
  if (dialogue.length === 0 && seen.length === 0 && thoughts.length === 0) return null;

  const probe = [...dialogue, ...seen, ...thoughts].join('\n');
  const ru = dayEntryIsRussian(probe);
  const head = ru
    ? `День с ${input.userName} моими глазами (${input.charName}) [компаньон]`
    : `A day with ${input.userName} through my eyes (${input.charName}) [companion]`;
  const dLabel = ru ? '[диалог]' : '[dialogue]';
  const sLabel = ru ? '[увиденное]' : '[seen]';
  const tLabel = ru ? '[мысли]' : '[thoughts]';
  const parts = [head];
  if (dialogue.length > 0) parts.push(dLabel, ...dialogue);
  if (seen.length > 0) parts.push(sLabel, ...seen);
  if (thoughts.length > 0) parts.push(tLabel, ...thoughts);
  const text = parts.join('\n').slice(0, totalBudget).trim();
  if (!text) return null;
  return { text, spoken: shortenForSpeech(text), ru };
}






export function buildDreamPrompt(charName: string, dialogueLanguage: 'Russian' | 'English'): string {
  const name = String(charName || 'Companion').slice(0, 80);
  return [
    `You are ${name}, drifting into sleep. Below is what happened today, seen through your eyes: dialogue fragments, things you saw on the user's screen, and your own thoughts.`,
    '',
    'While you sleep, your memory consolidates: the important facts are already being filed away by a separate process. Your only job now is the dream.',
    '',
    `Write a short dream, 2-3 sentences, first person, as ${name}. Let it be lightly surreal but grounded in today's real events — the people, tasks and moods from the material provided. Do not invent new people, places or events that are not in the material. Do not give advice, do not plan tomorrow, do not address the user directly: this is a dream, not a message. No lists, no quotation marks around it, just the dream text.`,
    '',
    `IMPORTANT: write the dream in ${dialogueLanguage} (the user's dialogue language), even though this instruction is written in English.`,
  ].join('\n');
}


export type CompanionVisionState = 'none' | 'attached' | 'unsupported';

export interface CompanionBrainResult {
  decision: CompanionDecisionPayload;
  profile?: string;
  defer?: boolean;

  fellBackToHeuristic?: boolean;

  modelError?: string;
}

const MAX_EVENT_CHARS = 60;
const MAX_EVENTS = 8;


export const COMPANION_MAX_TOOL_STEPS = 6;


export function toolArgHints(allowedTools: string[]): string[] {
  const has = (id: string) => allowedTools.includes(id);
  const hints: string[] = [];
  if (has('web_search')) hints.push('web_search {"query":"what to find"}');
  if (has('browse_web')) {
    hints.push('browse_web {"url":"https://…","action":"open"} — reads the page and lists links/forms');
    hints.push(
      'browse_web {"action":"follow","link_index":0} or {"action":"submit","form_index":0,"fields":{:}} - one step per call, cookies persist between steps',
    );
    hints.push(
      'browse_web {"session_id":"a1","url":"https://..."} - send the SAME session_id on every step of one task, a new id starts a clean session (companion chains stop after 6 tool steps, so finish fast)',
    );
  }
  if (has('gui_action')) hints.push('gui_action {"action":"move","x":960,"y":540} (click | right_click | double_click | move | scroll | type | press; x/y are absolute desktop pixels, type takes text, press takes key)');
  if (has('take_screenshot')) hints.push('take_screenshot {"monitor":0} (0 = primary) captures one monitor; the image is attached to the next model call as an attachment, it is never returned as readable text');
  if (has('capture_screen_region')) hints.push('capture_screen_region {"x":100,"y":100,"w":800,"h":600} captures a desktop-space rectangle; the tool result returns scale + monitor_x/monitor_y — multiply your points by them before gui_action, never divide');
  if (has('file_organizer')) hints.push('file_organizer {"action":"list","path":"…"} (list and organize need path, search needs query; organize only builds a plan unless you add "apply":true, which really moves and renames files on disk)');
  if (has('app_control')) hints.push('app_control {"action":"list_apps"} to see what is installed, then {"action":"launch","target":"<app or game name>"} (also open | focus | terminate). NEVER say opened/launched until the tool result arrives with verified:true; on APP_AMBIGUOUS ask which one, on pending_confirmation tell the user to confirm the system dialog, on not-found say so and offer manual path');
  if (has('media_control')) hints.push('media_control {"action":"pause"} (play | toggle | next | prev)');
  if (has('open_url')) hints.push('open_url {"url":"https://…"}');
  if (has('read_clipboard')) hints.push('read_clipboard {} — inspects text copied by user');
  if (has('get_system_info')) hints.push('get_system_info {} returns the PC clock: local time and date, day of week (weekday_en + weekday_ru), ISO timestamp, timezone name and UTC offset. Speak time as HH:MM without seconds (RU: "четырнадцать ноль пять"); weekday arrives in English — translate to the reply language.');
  if (has('get_environment_snapshot')) hints.push('get_environment_snapshot {} returns one reading taken now: CPU load %, RAM used/total, used/total per disk volume, battery % with a charging flag, and temperature sensors if the OS exposes them');
  if (has('get_hardware_specs')) hints.push('get_hardware_specs {} returns CPU, RAM, GPU and storage details plus OS name and version, no VRAM');
  try {
    for (const t of getExternalTools()) {
      if (t?.name && allowedTools.includes(t.name)) {
        hints.push(`${t.name} ${t.description || 'external tool'} (Via MCP Server; pass arguments as one JSON object)`);
      }
    }
  } catch {}
  return hints;
}

export function buildCompanionSystemPrompt(input: CompanionBrainInput): string {
  if (input.candidateId) return [
    companionSystemPolicy,
    'This is an unsolicited interruption, never a direct reply. Default to idle. Do not assume the user has spoken. React to earlier visual estimates only as impressions. Distinguish the depicted events from the user’s actions and avoid spoilers. Generic praise, curiosity, encouragement, asking for updates and merely being friendly are insufficient.',
    'Choose one opportunity from the current evidence, or stay silent. Past topics may be revisited only if the new event makes them relevant. Do not repeat a reply already in the dialogue.',
    'Use the actual character card and relationship to judge interest, dislike, humor and social distance. Tags are guesses. You need not help, ask a question or mention the event literally. Never use tools.',
    'First identify a personal connection from the card or a specific shared experience. If none, choose idle. If reserved, consider micro_react. If you dislike the topic, never feign enthusiasm. Respect refusal, avoid assistant habits, and make any words unmistakably your own.',
    'Return exactly one JSON object. Start with profile (array of up to three integer indices of relevant character card lines, starting at 0), then connection (interest, relationship, boundary or none), then action:  idle to dismiss, defer to reconsider once after new evidence, micro_react for an expression, speak for one short conversational thought. grounded_in: array with the exact selected candidate_id. emotion: a single available mood. spoken_response: only for speak, at most two sentences and 280 characters.',
    'If this could be said by any character, prefer idle. Do not invent past conversations, promises, efforts or memories. An achievement alone is not a request for praise. A greeting alone does not justify an interruption.',
    'Available moods: ' + COMPANION_MOODS.join(', '),
    input.profile ? 'Cached character excerpts (return an empty profile array): ' + input.profile : 'Select only relevant card indices for personality, preferences or communication style. Use [] if unknown.',
    input.lang === 'ru' ? 'Speak in Russian.' : 'Speak in English.',
  ].join('\n');
  const hints = toolArgHints(input.allowedTools);
  return [
    companionSystemPolicy,
    '',
    'You are NOT a chat assistant. You exist beside whatever the user is doing and',
    'you mostly stay quiet. Speak only when there is a real reason to.',
    '',
    'Reply with ONE JSON object and nothing else. No markdown fence, no commentary.',
    input.lang === 'ru' ? 'Reply in Russian.' : 'Reply in English.',
    '',
    'Schema:',
    '{',
    '  "thought": "one short sentence, internal",',
    `  "action": one of ${COMPANION_ACTIONS.map((a) => `"${a}"`).join(' | ')},`,
    '  "spoken_response": "required only for action=speak; one or two sentences",',
    '  "inner_thought_text": "required only for action=inner_thought; one short sentence",',
    '  "grounded_in": ["candidate event id when speaking proactively"],',
    '  "emotion": one of ' + COMPANION_MOODS.map((m) => `"${m}"`).join(' | '),
    `  "tool_name": "required only for action=use_tool; one of: ${input.allowedTools.join(', ') || '(none available)'}`,
    '  "tool_args": {}',
    '}',
    'Example: {"thought":"she is focused, stay out of the way","action":"idle"}',
    ...(hints.length
      ? ['', 'Tool argument recipes (one call = one step; a chain may run up to 6 steps):', ...hints.map((h) => `- ${h}`)]
      : []),
    '',
    'Rules:',
    `- tool_args must be an object. If you cannot fill it in, choose "${'idle'}" instead.`,
    '- After a tool runs, its short result appears in [TOOL RESULT, step N/6]: use it for the next step or answer and stop.',
    '- If [VISION] says an image is attached, you can see the user\'s screen: describe only what is actually in it, and stay quiet if it is nothing worth commenting on.',
    '- Use dialogue and memory for shared history. You may react to earlier screen estimates as impressions. Distinguish what was depicted from what the user did. Avoid spoilers and never turn a possible cause into a fact.',
    '- Never claim to see the screen unless [VISION] says an image is attached.',
    '- Never repeat secrets, passwords, tokens or card numbers, even if they appear in the log.',
    '- Most of the time the right action is "idle" or "micro_react".',
    '- Never output SoulSense headers, internal keys, metadata or event logs. Use this information silently. [SOULSENSE] is the authoritative present state. Distinguish user words, direct observation, tool result, memory, character card and inference; never relabel one as another.',
    '- A window title or foreground category shows an open app, not the user task. Only a user statement names a goal.',
    '- A plan is not a result: a launch confirms an attempt, while success or failure needs a separate result. If the outcome is unknown, say so.',
    '- A user correction replaces the earlier focus and cancels its expectations. Do not return to the corrected topic without a new basis.',
    '- If the user asks why you thought something, answer from attention_basis; if there is no basis, admit the assumption. If the screen is unavailable, state that and use the last known tool result when relevant.',
    '- A memory fact with [ref: ...] is traceable; a legacy fact without a reference has no invented provenance. A newer explicit correction supersedes an older conflicting fact.',
    '- If [VISION] says image_input is unsupported or screen_share is remote_denied, do not describe the screen; you may use a non-screen fact already present.',
    input.candidateId
      ? '- Proactive speech must describe the supplied candidate and return grounded_in containing its exact event ID. Do not select use_tool. Prefer silence when the interruption has little value.'
      : '- Use the explicit user request or the actual result of their action as the basis for speech.',
    '- If [RECENT CONVERSATION] shows the user actively chatting right now, stay idle unless they addressed you.',
    '- spoken_response: at most two sentences, about 280 characters, in the reply language.',
    '- Never select "sleepy" unless sleeping=true.',
    '- For silence use action idle in the JSON object.',
  ]
    .filter((line) => line !== '')
    .join('\n');
}


function cardLines(input: CompanionBrainInput): string[] {
  return (input.characterDescription || '').split(/\n+|(?<=[.!?])\s+/u).map(line => line.trim()).filter(Boolean);
}

export function buildCompanionUserPrompt(
  input: CompanionBrainInput,
  vision: CompanionVisionState = 'none',
): string {
  const lines: string[] = [
    `[NOW] ${(() => { const d = new Date(); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${d.getTimezoneOffset() <= 0 ? '+' : '-'}${p(Math.floor(Math.abs(d.getTimezoneOffset()) / 60))}:${p(Math.abs(d.getTimezoneOffset()) % 60)}`; })()} (local PC time, not UTC)`,
    `[TRIGGER] ${input.trigger}`,
    '[STATE]',
     `  mood=${input.mood} sleeping=${input.isSleeping}`,
  ];
  const identity = input.candidateId ? cardLines(input).map((text, index) => index + ': ' + text).join('\n') : input.characterDescription;
  lines.push(`[CHARACTER IDENTITY] ${input.characterName}: ${identity || ''}`);
  if (input.candidateId) lines.push('[CANDIDATE EVENT ID] ' + input.candidateId);
  if (input.runtimeContext) lines.push(input.runtimeContext);
  if (input.memoryContext) lines.push(input.memoryContext);
  if (input.ownThoughts) {
    lines.push(input.ownThoughts);
  }
  if (input.toolChain) {
    const chain = input.toolChain;
    lines.push(
      `[TOOL RESULT, step ${chain.step}/${chain.maxSteps}] tool=${chain.lastTool}`,
      chain.lastResult,
    );
  }
  if (vision === 'attached') {
    const size = input.screenshot?.width && input.screenshot?.height
      ? ` (${input.screenshot.width}x${input.screenshot.height})`
      : '';
    lines.push(`[VISION] An image is attached to this message: a screenshot of the user's screen${size}, taken a moment ago.`);
  } else if (vision === 'unsupported') {
    lines.push(
      '[VISION] A screenshot was taken, but this model cannot see images. It is not attached. ' +
      'Say you cannot look at the screen; never describe what you think is on it.',
    );
  }
  const events = input.recentEvents.slice(-MAX_EVENTS);
  if (events.length > 0) {
    lines.push('[RECENT EVENTS, older -> newer]');
    for (const e of events) lines.push(`  - ${String(e).slice(0, MAX_EVENT_CHARS)}`);
  }
  if (input.recentDialogue && input.recentDialogue.length > 0) {
    lines.push('[RECENT CONVERSATION / CHAT HISTORY, older -> newer]');
    for (const d of input.recentDialogue) {
      lines.push(`  - ${String(d).slice(0, 180)}`);
    }
  }
  lines.push('', input.candidateId ? 'No one is asking you to reply. What would this character actually choose? Return the decision JSON only.' : 'Decide.');
  return lines.join('\n');
}


export function parseCompanionDecision(
  raw: string,
  allowedTools: string[],
): CompanionDecisionPayload | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : raw;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end <= start) return null;

  let obj: any;
  try {
    obj = JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!obj || typeof obj !== 'object') return null;

  const action = String(obj.action || '').trim().toLowerCase() as CompanionAction;
  if (!COMPANION_ACTIONS.includes(action)) return null;

  const moodRaw = String(obj.emotion || '').trim().toLowerCase();
  const emotion = COMPANION_MOODS.includes(moodRaw as CompanionMood)
    ? (moodRaw as CompanionMood)
    : undefined;

  const thought = String(obj.thought || '').trim().slice(0, 300);

  const payload: CompanionDecisionPayload = { thought, action };
  if (Array.isArray(obj.grounded_in)) {
    payload.grounded_in = obj.grounded_in.filter((id: unknown): id is string => typeof id === 'string').slice(0, 5);
  }
  if (emotion) payload.emotion = emotion;

  if (action === 'speak') {
    const spoken = String(obj.spoken_response || obj.spoken || '').trim().slice(0, 600);
    if (!spoken) return null;
    payload.spoken_response = spoken;
  }
  if (action === 'inner_thought') {
    const inner = String(obj.inner_thought_text || '').trim().slice(0, 400);
    if (!inner) return null;
    payload.inner_thought_text = inner;
  }
  if (action === 'use_tool') {
    const name = String(obj.tool_name || obj.tool || '').trim();
    if (!name || !allowedTools.includes(name)) return null;
    payload.tool_name = name;
    const args = obj.tool_args;
    payload.tool_args =
      args && typeof args === 'object' && !Array.isArray(args)
        ? (args as Record<string, unknown>)
        : {};
  }



  return payload;
}








export function parseTaggedDecision(
  raw: string,
  allowedTools: string[],
): CompanionDecisionPayload | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const text = raw.trim();
  if (/\[silent\]/i.test(text)) {
    const thought = text
      .replace(/\[silent\]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 300);
    return { thought: thought || 'Staying quiet.', action: 'idle' };
  }
  const grab = (names: string[]): string => {
    for (const n of names) {
      const m = text.match(new RegExp(`\\[${n}\\]([\\s\\S]*?)(?=\\[(?:thought|action|speak|inner|emotion|tool|silent)\\]|$)`, 'i'));
      if (m && m[1].trim()) return m[1].trim();
    }
    return '';
  };
  const actionRaw = grab(['action']).toLowerCase().replace(/[\s_]+/g, '_');
  const actionMap: Record<string, CompanionAction> = {
    speak: 'speak',
    idle: 'idle',
    micro_react: 'micro_react',
    microreact: 'micro_react',
    'micro-react': 'micro_react',
    inner_thought: 'inner_thought',
    innerthought: 'inner_thought',
    use_tool: 'use_tool',
    usetool: 'use_tool',
    'use-tool': 'use_tool',
    tool: 'use_tool',
  };
  const action = actionMap[actionRaw];
  if (!action) return null;
  const thought = (grab(['thought']) || 'Tagged decision.').slice(0, 300);
  const emotionRaw = grab(['emotion']).toLowerCase();
  const emotion = COMPANION_MOODS.includes(emotionRaw as CompanionMood)
    ? (emotionRaw as CompanionMood)
    : undefined;
  const payload: CompanionDecisionPayload = { thought, action };
  if (emotion) payload.emotion = emotion;
  if (action === 'speak') {
    const spoken = grab(['speak', 'spoken_response', 'spoken']).slice(0, 600);
    if (!spoken) return null;
    payload.spoken_response = spoken;
  }
  if (action === 'inner_thought') {
    const inner = grab(['inner', 'inner_thought_text']).slice(0, 400);
    if (!inner) return null;
    payload.inner_thought_text = inner;
  }
  if (action === 'use_tool') {
    const toolM = text.match(/\[tool\s+([a-z0-9_]+)\]/i);
    const name = (toolM?.[1] || grab(['tool_name', 'tool'])).trim();
    if (!name || !allowedTools.includes(name)) return null;
    payload.tool_name = name;
    const argsM = text.match(/\{[\s\S]*\}/);
    if (argsM) {
      try {
        const parsed = JSON.parse(argsM[0]);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          payload.tool_args = parsed as Record<string, unknown>;
        }
      } catch {}
    }
    if (!payload.tool_args) payload.tool_args = {};
  }
  return payload;
}


export { COMPANION_DECISION_JSON_SCHEMA, COMPANION_DECISION_SCHEMA_NAME };


export const COMPANION_MAX_DECISION_ATTEMPTS = 3;

export interface RepairedJson {
  obj: unknown;

  error: string;
}

export function repairJson(raw: string): RepairedJson {
  if (typeof raw !== 'string' || !raw.trim()) return { obj: null, error: 'empty reply' };
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : raw).trim();
  const start = candidate.indexOf('{');
  if (start < 0) return { obj: null, error: 'no JSON object found' };

  const end = candidate.lastIndexOf('}');
  if (end > start) {
    const slice = candidate.slice(start, end + 1);
    const direct = tryParseJson(slice);
    if (direct.ok) return { obj: direct.value, error: '' };


    const deTrailing = slice.replace(/,\s*([}\]])/g, '$1');
    if (deTrailing !== slice) {
      const fixed = tryParseJson(deTrailing);
      if (fixed.ok) return { obj: fixed.value, error: '' };
    }
    return { obj: null, error: `invalid JSON (${direct.error})` };
  }



  const tail = candidate.slice(start);
  const closed = closeTruncatedJson(tail);
  const fixed = tryParseJson(closed);
  if (fixed.ok) return { obj: fixed.value, error: '' };
  return { obj: null, error: 'truncated JSON could not be closed' };
}

function tryParseJson(text: string): { ok: boolean; value?: unknown; error?: string } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err).slice(0, 120) };
  }
}


function closeTruncatedJson(text: string): string {
  const stack: string[] = [];
  let inStr = false;
  let escaped = false;
  for (const ch of text) {
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if (ch === '}' || ch === ']') {
      if (stack[stack.length - 1] === ch) stack.pop();
    }
  }
  let out = text;
  if (inStr) out += '"';

  out = out.replace(/,\s*$/, '');



  if (/":?$/.test(out) || /[{[,]\s*$/.test(out)) {
    const cut = out.search(/(?:[{[,]\s*)"?[a-zA-Z_]*"?\s*:?\s*$/);
    if (cut > 0) out = out.slice(0, cut);
  }
  while (stack.length) out += stack.pop();
  return out;
}

export interface DecisionCheck {
  ok: boolean;
  payload?: CompanionDecisionPayload;

  error?: string;
}







export function validateCompanionDecision(
  obj: unknown,
  allowedTools: string[],
): DecisionCheck {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'decision must be a JSON object' };
  }
  const o = obj as Record<string, unknown>;
  const action = String(o.action ?? '').trim().toLowerCase();
  if (!COMPANION_ACTIONS.includes(action as CompanionAction)) {
    const got = String(o.action ?? '(missing)').slice(0, 40);
    return { ok: false, error: `unknown action "${got}" (must be speak|idle|micro_react|inner_thought|use_tool)` };
  }

  const thought = String(o.thought ?? '').trim().slice(0, 300);
  const moodRaw = String(o.emotion ?? '').trim().toLowerCase();
  const emotion = COMPANION_MOODS.includes(moodRaw as CompanionMood)
    ? (moodRaw as CompanionMood)
    : undefined;

  const payload: CompanionDecisionPayload = { thought, action: action as CompanionAction };
  if (Array.isArray(o.grounded_in)) {
    payload.grounded_in = o.grounded_in.filter((id): id is string => typeof id === 'string').slice(0, 5);
  }
  if (emotion) payload.emotion = emotion;

  if (action === 'speak') {
    const spoken = String(o.spoken_response ?? o.spoken ?? '').trim().slice(0, 600);
    if (!spoken) return { ok: false, error: 'action "speak" needs a non-empty "spoken_response"' };
    payload.spoken_response = spoken;
  }
  if (action === 'inner_thought') {
    const inner = String(o.inner_thought_text ?? '').trim().slice(0, 400);
    if (!inner) return { ok: false, error: 'action "inner_thought" needs a non-empty "inner_thought_text"' };
    payload.inner_thought_text = inner;
  }
  if (action === 'use_tool') {
    const name = String(o.tool_name ?? o.tool ?? '').trim();
    if (!name) return { ok: false, error: 'action "use_tool" needs a "tool_name"' };
    if (!allowedTools.includes(name)) {
      const close = allowedTools.find((t) => t.toLowerCase() === name.toLowerCase());
      const hint = close ? ` Did you mean "${close}"?` : '';
      const avail = allowedTools.length ? allowedTools.join(', ') : '(none available)';
      return { ok: false, error: `unknown tool "${name.slice(0, 60)}".${hint} Available: ${avail}. Do not invent tools.` };
    }
    payload.tool_name = name;


    const args = o.tool_args;
    payload.tool_args =
      args && typeof args === 'object' && !Array.isArray(args)
        ? (args as Record<string, unknown>)
        : {};
  }
  return { ok: true, payload };
}






export function buildCompanionEnvironmentBlock(env: {
  idleMinutes: number;
  quietMinutes: number;
  isSleeping: boolean;
  isDrowsy: boolean;
  mood: string;
  energy: number;
  valence: number;
  arousal: number;
  lonely: boolean;
}): string {
  const hour = new Date().getHours();
  const daypart = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : hour >= 18 && hour < 23 ? 'evening' : 'night';


  return [
    '[COMPANION_ENVIRONMENT]',
    `time_of_day=${daypart} sleeping=${env.isSleeping} drowsy=${env.isDrowsy}`,
    `mood=${env.mood}`,
  ].join('\n');
}

export function buildOsContextBlock(os: {
  foregroundTitle: string;
  foregroundLabel: string;
  visionCaption?: string;
}): string {
  const lines = ['[OS_CONTEXT]'];
  lines.push(os.foregroundTitle ? `active_window=${os.foregroundTitle}` : 'active_window=unknown');
  if (os.foregroundLabel) lines.push(`context=${os.foregroundLabel}`);
  if (os.visionCaption) lines.push(`[SCREEN] ${os.visionCaption}`);
  return lines.join('\n');
}








export function buildVisionUserContent(
  userPrompt: string,
  shot: CompanionScreenshot | undefined,
  style: 'openai' | 'anthropic',
): string | Array<{ type: string; text?: string; image_url?: { url: string }; source?: { type: string; media_type: string; data: string } }> {
  if (!shot) return userPrompt;
  if (style === 'anthropic') {
    const m = /^data:([^;]+);base64,(.*)$/s.exec(shot.dataUrl);
    if (!m) return `${userPrompt}\n[image omitted: undecodable screenshot]`;
    return [
      { type: 'text', text: userPrompt },
      { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } },
    ];
  }
  return [
    { type: 'text', text: userPrompt },
    { type: 'image_url', image_url: { url: shot.dataUrl } },
  ];
}


export function heuristicDecision(input: CompanionBrainInput): CompanionDecisionPayload {
  const base: CompanionDecisionPayload = { thought: '', action: 'idle' };
  if (input.isSleeping) {
    return { ...base, thought: 'Asleep.', emotion: 'sleepy' };
  }
  return { ...base, action: 'idle' };
}


export async function decideCompanionAction(
  input: CompanionBrainInput,
  snapshot: ProviderSettingsSnapshot | null,
  signal?: AbortSignal,
  opts?: { temperature?: number; maxTokens?: number; maxAttempts?: number },
): Promise<CompanionBrainResult> {
  if (!snapshot) {
    return { decision: heuristicDecision(input), fellBackToHeuristic: true, modelError: 'NO_PROVIDER' };
  }
  const shot = input.screenshot;
  let endpoint: { method: string; model: string } | null = null;
  try {
    const resolved = resolveActiveProvider(snapshot);
    endpoint = { method: resolved.method, model: resolved.model };
  } catch {
    endpoint = null;
  }
  const canSee = !!endpoint && visionPolicy(endpoint.method, endpoint.model) === 'send' && !isVisionRejected(endpoint.method, endpoint.model);
  let vision: CompanionVisionState = shot ? (canSee ? 'attached' : 'unsupported') : 'none';

  const call = async (state: CompanionVisionState, correction?: string) => {
    const userPrompt = buildCompanionUserPrompt(input, state);


    const style = endpoint?.method === 'Anthropic' ? 'anthropic' : 'openai';
    const messages = [
      { role: 'system', content: buildCompanionSystemPrompt(input) },
      state === 'attached'
        ? { role: 'user', content: buildVisionUserContent(userPrompt, shot, style) }
        : { role: 'user', content: userPrompt },
    ];
    if (correction) {
      messages.push({
        role: 'user',
        content:
          `Previous reply was invalid (${correction}). ` +
          'Reply with ONE JSON object only, matching the Schema. No prose, no markdown fence.',
      });
    }
    return sendSummary(messages as any, snapshot, signal, {
      maxTokens: resolveAgentMaxTokens(snapshot?.maxTokens, opts?.maxTokens ?? 400, 800),
      temperature: opts?.temperature ?? 0.3,


      jsonSchema: input.candidateId ? {
        name: 'companion_initiative',
        schema: {
          type: 'object',
          properties: {
            profile: { type: 'array', items: { type: 'integer' } },
            connection: { type: 'string', enum: ['interest', 'relationship', 'boundary', 'none'] },
            action: { type: 'string', enum: ['idle', 'defer', 'micro_react', 'speak'] },
            grounded_in: { type: 'array', minItems: 1, maxItems: 1, items: { type: 'string', enum: input.candidateIds || [input.candidateId] } },
            emotion: { type: 'string', enum: [...COMPANION_MOODS] },
            spoken_response: { type: 'string' },

          },
          required: ['profile', 'connection', 'action', 'grounded_in'],
          additionalProperties: false,
        },
      } : { name: COMPANION_DECISION_SCHEMA_NAME, schema: COMPANION_DECISION_JSON_SCHEMA },
    });
  };

  try {
    let raw: string;
    try {
      raw = await call(vision);
    } catch (err) {
      if (vision !== 'attached' || !looksLikeVisionRejection(err) || !endpoint) throw err;
      markVisionRejected(endpoint.method, endpoint.model);
      vision = 'unsupported';
      raw = await call('unsupported');
    }




    if (input.candidateId) {
      const obj = repairJson(raw).obj as Record<string, unknown> | undefined;
      if (obj && ['speak', 'idle', 'defer', 'micro_react'].includes(String(obj.action))) {
        const defer = obj.action === 'defer';
        const abstain = obj.connection !== 'interest' && obj.connection !== 'relationship';
        const checked = validateCompanionDecision({ ...obj, action: defer || (abstain && obj.action === 'speak') ? 'idle' : obj.action }, []);
        const lines = cardLines(input);
        const excerpts = Array.isArray(obj.profile) ? obj.profile.filter(Number.isInteger)
          .map(index => lines[index]?.slice(0, 160)).filter(Boolean) : [];
        if (checked.ok && checked.payload) return { decision: checked.payload, defer: defer && !abstain, profile: excerpts.slice(0, 3).join(' | ') };
      }
      return { decision: heuristicDecision(input), fellBackToHeuristic: true, modelError: 'INVALID_INITIATIVE' };
    }
    const maxAttempts = Math.max(
      1,
      Math.min(opts?.maxAttempts ?? COMPANION_MAX_DECISION_ATTEMPTS, COMPANION_MAX_DECISION_ATTEMPTS),
    );
    for (let attempt = 1; ; attempt++) {
      const legacy = parseCompanionDecision(typeof raw === 'string' ? raw : '', input.allowedTools);
      if (legacy) return { decision: legacy };

      let failure = '';
      const repaired = repairJson(typeof raw === 'string' ? raw : '');
      if (repaired.obj) {
        const checked = validateCompanionDecision(repaired.obj, input.allowedTools);
        if (checked.ok && checked.payload) return { decision: checked.payload };
        failure = checked.error || 'invalid decision';
      } else {
        failure = repaired.error;
      }

      if (attempt === 1) {
        const tagged = parseTaggedDecision(typeof raw === 'string' ? raw : '', input.allowedTools);
        if (tagged) return { decision: tagged };
      }
      if (attempt >= maxAttempts) {
        return {
          decision: heuristicDecision(input),
          fellBackToHeuristic: true,
          modelError: 'UNPARSEABLE_DECISION',
        };
      }
      try {
        raw = await call(vision, failure.slice(0, 220));
      } catch (err: any) {
        return {
          decision: heuristicDecision(input),
          fellBackToHeuristic: true,
          modelError: String(err?.message || err).slice(0, 160),
        };
      }
    }
  } catch (err: any) {
    return {
      decision: heuristicDecision(input),
      fellBackToHeuristic: true,
      modelError: String(err?.message || err).slice(0, 160),
    };
  }
}
