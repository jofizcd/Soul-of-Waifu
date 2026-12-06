import type { SowVariableSchema } from '../types/contracts';
import { sendSummaryDetailed, resolveAgentMaxTokens } from '../api/chat-client';
import {
  addItemToList,
  removeItemFromList,
  parseItemNameAndQty,
  registerCustomItemMetadata,
  type CustomItemMetadata,
} from '../utils/item-analyzer';
export interface VariableDiffItem {
  id: string;
  name: string;
  type: string;
  oldValue: any;
  newValue: any;
  changeDisplay: string;
}
export interface VariableEvaluationResult {
  updates: Record<string, any>;
  diffSummary: string;
  diffs: VariableDiffItem[];
  nextState: Record<string, any>;
  itemMetadata?: Record<string, CustomItemMetadata>;
}
export interface VariableEvaluationInput {
  characterName: string;
  userName: string;
  sowVariables: SowVariableSchema[];
  currentState: Record<string, any>;
  userMessage: string;
  characterResponse: string;
  recentHistory?: string;
  activeProviderSnapshot?: any;
  signal?: AbortSignal;
}
function ownerOf(v: any): string {
  const o = String(v?.owner || 'character').toLowerCase();
  if (o === 'player' || o === 'user') return 'player';
  if (o === 'shared' || o === 'relationship' || o === 'scene' || o === 'common') return 'shared';
  return 'character';
}
function typeOf(v: SowVariableSchema): string {
  if (v.type) return v.type;
  if (typeof v.default === 'number') return Number.isInteger(v.default) ? 'int' : 'float';
  if (typeof v.default === 'boolean') return 'bool';
  if (Array.isArray(v.default)) return 'list';
  return 'str';
}
export function buildVariableAgentSystemPrompt(
  characterName: string,
  userName: string,
  schemas: SowVariableSchema[],
  currentState: Record<string, any>,
): string {
  const groups: Record<string, string[]> = { character: [], player: [], shared: [] };
  for (const v of schemas) {
    const rawVal = currentState[v.id] ?? currentState[v.name] ?? v.default;
    const valDisplay = Array.isArray(rawVal) ? (rawVal.length ? JSON.stringify(rawVal) : '[]') : JSON.stringify(rawVal);
    const t = typeOf(v);
    let bounds = '';
    if (t === 'int' || t === 'float' || t === 'counter') {
      const min = v.min !== undefined ? v.min : '-inf';
      const max = v.max !== undefined ? v.max : '+inf';
      const step = (v as any).step ?? (t === 'float' ? 0.1 : 1);
      bounds = ` (range: ${min} to ${max}, step: ${step})`;
    }
    if (t === 'enum') {
      const opts = Array.isArray((v as any).options) ? (v as any).options.join(' | ') : '';
      bounds = ` (allowed: ${opts})`;
    }
    const desc = v.description || v.prompt_template || '';
    const priv = (v as any).hidden_from_prompt || (v as any).hidden_from_hud ? ' | PRIVATE: track silently, do not narrate directly' : '';
    const line = `- ID: "${v.id}" | Name: "${v.name}" | Type: ${t}${bounds} | Current Value: ${valDisplay}${desc ? ` | Context: ${desc}` : ''}${priv}`;
    groups[ownerOf(v)].push(line);
  }
  const section = (title: string, lines: string[]) =>
    lines.length ? `${title}:\n${lines.join('\n')}\n` : '';



  const now = new Date();
  const today =
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  return `[SOUL OF WAIFU — STORY STATE EVALUATOR]
You are a precise story-state tracker for a single one-on-one text roleplay between "${characterName}" (character) and "${userName}" (player).
TODAY is ${today} (local system date) — use it for 'date'-typed variables and any relative date reasoning (today, yesterday, "last week"). Never guess or fall back to training-data dates.

Your task: read the latest exchange (plus brief history) and decide whether any TRACKED variables changed as a direct consequence of this turn.

${section('CHARACTER STATE (condition of the character)', groups.character)}${section('PLAYER STATE (condition of the player)', groups.player)}${section('SHARED SCENE (common background both share)', groups.shared)}
ATTRIBUTION RULES (critical):
- Actions narrated by "${userName}:" affect PLAYER or SHARED variables by default.
- Actions narrated by "${characterName}:" affect CHARACTER or SHARED variables by default.
- A transfer (gave / stole / shared / moved to scene) needs TWO operations: remove from the giver, add to the receiver or scene.
- If the subject is ambiguous, DO NOT guess. Omit the variable.
- NEVER move a PLAYER state into a CHARACTER variable or vice versa.

EVALUATION RULES:
1. ONLY use variable IDs from the schema. Ignore anything untracked.
2. 'int' / 'counter': output a relative integer delta (e.g. 1, -2). Omit when unchanged. Counter never goes below 0 unless the story states removal.
3. 'float': output a relative decimal delta (e.g. 0.5, -1.2). Keep one decimal.
4. 'bool': output the new boolean value (true or false).
5. 'list' (neutral collection of notes/facts/belongings): output an array of operations: "+Entry" to add, "-Entry" to remove. Never invent weight/price/rarity.
6. 'str' / 'memo': output the new short text (1 line, max ~280 chars). Keep tone neutral; do not moralize.
7. 'enum': output EXACTLY one of the allowed values, or omit. Never invent a new option.
8. 'date': output YYYY-MM-DD (relative to TODAY above) or omit.
9. If nothing changed, return {"updates": {}, "diffSummary": ""}.
10. Private variables (marked PRIVATE) may be updated but must not be quoted in diffSummary verbatim — summarize vaguely.

STRICT OUTPUT FORMAT: a single JSON object, no markdown fences, no prose.
{
  "updates": { "variable_id": <delta_or_new_value> },
  "item_metadata": { "Entry name": { "lore": "<1 neutral sentence>" } },
  "diffSummary": "<short summary or empty>"
}

EXAMPLES (neutral, non-RPG):
{"updates": {"closeness": 0.5, "known_facts": ["+Met at the cafe"]}, "diffSummary": "Closeness +0.5; noted cafe meeting"}
{"updates": {"case_status": "deadlock"}, "diffSummary": "Case status -> deadlock"}
{"updates": {}, "diffSummary": ""}`;
}


export function shouldSkipEvaluation(
  userMessage: string,
  characterResponse: string,
  schemas: SowVariableSchema[],
): boolean {
  if (!schemas || schemas.length === 0) return true;
  const u = (userMessage || '').trim();
  const c = (characterResponse || '').trim();
  if (!u && !c) return true;
  const combined = `${u}\n${c}`.trim();
  if (!combined) return true;
  const lower = combined.toLowerCase();

  const hasBoolEnumDate = schemas.some((s) => {
    const t = String((s as any).type || '');
    return t === 'bool' || t === 'enum' || t === 'date';
  });
  if (hasBoolEnumDate) {
    const namesHit = schemas.some((s) => {
      const n = String(s.name || '').toLowerCase();
      const id = String(s.id || '').toLowerCase();
      return (n && n.length > 2 && lower.includes(n)) || (id && id.length > 2 && lower.includes(id));
    });
    if (namesHit) return false;
    const opts = schemas.flatMap((s) => (Array.isArray((s as any).options) ? (s as any).options.map(String) : []));
    if (opts.some((o) => o && lower.includes(String(o).toLowerCase()))) return false;
    if (/^(yes|no|y|n|true|false|да|нет|ага|угу|конечно|соглас|отказываюсь|はい|うん|いいえ)/i.test(combined.trim())) return false;
    if (/\d{4}-\d{2}-\d{2}/.test(combined)) return false;
  }

  if (combined.length < 8) return true;
  if (combined.length < 40) {
    const lower2 = lower;
    const hasSchemaName = schemas.some((s) => {
      const n = String(s.name || '').toLowerCase();
      const id = String(s.id || '').toLowerCase();
      return (n && n.length > 2 && lower2.includes(n)) || (id && id.length > 2 && lower2.includes(id));
    });
    if (hasSchemaName) return false;
    const changeHint = /(took|take|gave|give|found|lost|bought|paid|day|night|met|agreed|promised|felt|became|moved|arrived|left|взял|взяла|дал|дала|наш[её]л|потерял|купил|оплатил|день|ночь|встретил|договорил|пообещал|почувствовал|стал|переехал|приш[её]л|уш[её]л|устал|довер)/i;
    return !changeHint.test(combined);
  }
  return false;
}

function clampNum(n: number, v: any): number {
  let out = n;
  if ((v as any).min !== undefined && typeof (v as any).min === 'number') out = Math.max((v as any).min, out);
  if ((v as any).max !== undefined && typeof (v as any).max === 'number') out = Math.min((v as any).max, out);
  return out;
}


export function resolveVariableUpdates(
  currentState: Record<string, any>,
  rawUpdates: Record<string, any>,
  schemas: SowVariableSchema[],
): VariableEvaluationResult {
  const schemaMap = new Map<string, SowVariableSchema>();
  for (const s of schemas) {
    schemaMap.set(s.id, s);
    schemaMap.set(s.name, s);
    schemaMap.set(String(s.id).toLowerCase(), s);
    schemaMap.set(String(s.name).toLowerCase(), s);
  }

  const nextState: Record<string, any> = { ...currentState };
  const resolvedUpdates: Record<string, any> = {};
  const diffs: VariableDiffItem[] = [];

  for (const [rawKey, rawVal] of Object.entries(rawUpdates || {})) {
    const schema = schemaMap.get(rawKey) ?? schemaMap.get(String(rawKey).toLowerCase());
    if (!schema) continue;

    const varId = schema.id;
    const t = typeOf(schema);
    const oldVal = nextState[varId] ?? nextState[schema.name] ?? schema.default;

    if (t === 'int' || t === 'counter') {
      let delta = 0;
      if (typeof rawVal === 'number' && Number.isFinite(rawVal)) delta = Math.trunc(rawVal);
      else if (typeof rawVal === 'string') {
        const parsed = parseInt(String(rawVal).replace(/^\+/, ''), 10);
        if (!isNaN(parsed)) delta = parsed;
      }
      if (t === 'counter' && delta < 0) {
        const cur = typeof oldVal === 'number' ? oldVal : parseInt(String(oldVal), 10) || 0;
        if (cur + delta < 0) continue;
      }
      if (delta !== 0) {
        const currentNum = typeof oldVal === 'number' ? Math.trunc(oldVal) : parseInt(String(oldVal), 10) || 0;
        const nextNum = clampNum(currentNum + delta, schema);
        if (nextNum !== currentNum) {
          nextState[varId] = nextNum;
          resolvedUpdates[varId] = nextNum;
          diffs.push({ id: varId, name: schema.name, type: t, oldValue: currentNum, newValue: nextNum, changeDisplay: delta > 0 ? `+${delta}` : `${delta}` });
        }
      }
    } else if (t === 'float') {
      let delta = 0;
      if (typeof rawVal === 'number' && Number.isFinite(rawVal)) delta = rawVal;
      else if (typeof rawVal === 'string') {
        const parsed = parseFloat(String(rawVal).replace(/^\+/, ''));
        if (!isNaN(parsed)) delta = parsed;
      }
      if (delta !== 0) {
        const step = Number((schema as any).step) > 0 ? Number((schema as any).step) : 0.1;
        const currentNum = typeof oldVal === 'number' ? oldVal : parseFloat(String(oldVal)) || 0;
        let nextNum = currentNum + delta;
        nextNum = Math.round(nextNum / step) * step;
        nextNum = Math.round(nextNum * 10) / 10;
        nextNum = clampNum(nextNum, schema);
        if (nextNum !== currentNum) {
          nextState[varId] = nextNum;
          resolvedUpdates[varId] = nextNum;
          diffs.push({ id: varId, name: schema.name, type: t, oldValue: currentNum, newValue: nextNum, changeDisplay: delta > 0 ? `+${delta}` : `${delta}` });
        }
      }
    } else if (t === 'bool') {
      let nextBool: boolean = Boolean(oldVal);
      if (typeof rawVal === 'boolean') nextBool = rawVal;
      else if (typeof rawVal === 'string') {
        const lower = rawVal.trim().toLowerCase();
        if (['true', '1', 'yes', 'y', 'on', 'да', 'ага', 'есть', 'вкл', 'はい', 'うん'].includes(lower)) nextBool = true;
        else if (['false', '0', 'no', 'n', 'off', 'нет', 'выкл', 'いいえ', 'いや'].includes(lower)) nextBool = false;
        else continue;
      } else if (typeof rawVal === 'number') nextBool = rawVal !== 0;
      else continue;
      if (nextBool !== Boolean(oldVal)) {
        nextState[varId] = nextBool;
        resolvedUpdates[varId] = nextBool;
        diffs.push({ id: varId, name: schema.name, type: 'bool', oldValue: Boolean(oldVal), newValue: nextBool, changeDisplay: nextBool ? 'On' : 'Off' });
      }
    } else if (t === 'list') {
      const currentList: string[] = Array.isArray(oldVal) ? [...oldVal].map(String) : [];
      const ops: string[] = Array.isArray(rawVal) ? rawVal.map(String) : typeof rawVal === 'string' ? [rawVal] : [];
      const added: string[] = [];
      const removed: string[] = [];
      for (const op of ops) {
        const trimmed = op.trim();
        if (!trimmed) continue;
        if (trimmed.startsWith('+')) {
          const item = trimmed.slice(1).trim();
          if (item) {
            const next = addItemToList(currentList, item);
            currentList.length = 0;
            currentList.push(...next);
            added.push(item);
          }
        } else if (trimmed.startsWith('-')) {
          const item = trimmed.slice(1).trim();
          if (item) {
            const next = removeItemFromList(currentList, item);
            if (next.length !== currentList.length || currentList.some((x) => x.toLowerCase() === item.toLowerCase())) removed.push(item);
            currentList.length = 0;
            currentList.push(...next);
          }
        } else {
          const next = addItemToList(currentList, trimmed);
          currentList.length = 0;
          currentList.push(...next);
          added.push(trimmed);
        }
      }
      if (added.length > 0 || removed.length > 0) {
        nextState[varId] = [...currentList];
        resolvedUpdates[varId] = [...currentList];
        const displays: string[] = [];
        if (added.length > 0) displays.push(`+${added.join(', +')}`);
        if (removed.length > 0) displays.push(`-${removed.join(', -')}`);
        diffs.push({ id: varId, name: schema.name, type: 'list', oldValue: oldVal, newValue: [...currentList], changeDisplay: displays.join('; ') });
      }
    } else if (t === 'enum') {
      const opts = Array.isArray((schema as any).options) ? (schema as any).options.map(String) : [];
      const nextOpt = String(rawVal ?? '').trim();
      if (!nextOpt || !opts.includes(nextOpt)) continue;
      if (nextOpt !== String(oldVal ?? '')) {
        nextState[varId] = nextOpt;
        resolvedUpdates[varId] = nextOpt;
        diffs.push({ id: varId, name: schema.name, type: 'enum', oldValue: oldVal, newValue: nextOpt, changeDisplay: nextOpt });
      }
    } else if (t === 'date') {
      const nextDate = String(rawVal ?? '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) continue;
      if (nextDate !== String(oldVal ?? '')) {
        nextState[varId] = nextDate;
        resolvedUpdates[varId] = nextDate;
        diffs.push({ id: varId, name: schema.name, type: 'date', oldValue: oldVal, newValue: nextDate, changeDisplay: nextDate });
      }
    } else {
      const maxLen = Number((schema as any).maxLen) > 0 ? Number((schema as any).maxLen) : 280;
      const nextStr = String(rawVal ?? '').trim().slice(0, maxLen);
      if (!nextStr || nextStr === String(oldVal ?? '')) continue;
      nextState[varId] = nextStr;
      resolvedUpdates[varId] = nextStr;
      diffs.push({ id: varId, name: schema.name, type: t, oldValue: oldVal, newValue: nextStr, changeDisplay: nextStr.length > 60 ? `${nextStr.slice(0, 60)}…` : nextStr });
    }
  }

  const diffSummary = diffs.map((d) => `${d.name}: ${d.changeDisplay}`).join(' | ');

  return { updates: resolvedUpdates, diffSummary, diffs, nextState };
}


export function parseVariableAgentResponse(rawText: string): {
  updates: Record<string, any>;
  diffSummary?: string;
  itemMetadata?: Record<string, CustomItemMetadata>;
} {
  if (!rawText || !rawText.trim()) return { updates: {} };
  let clean = rawText.trim();
  const fenceMatch = clean.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch) clean = fenceMatch[1].trim();
  const startIdx = clean.indexOf('{');
  const endIdx = clean.lastIndexOf('}');
  if (startIdx >= 0 && endIdx > startIdx) clean = clean.slice(startIdx, endIdx + 1);
  else return { updates: {} };
  try {
    const parsed = JSON.parse(clean);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const itemMetadata =
        (parsed.item_metadata && typeof parsed.item_metadata === 'object' && !Array.isArray(parsed.item_metadata)
          ? parsed.item_metadata
          : parsed.itemMetadata && typeof parsed.itemMetadata === 'object' && !Array.isArray(parsed.itemMetadata)
            ? parsed.itemMetadata
            : undefined) as Record<string, CustomItemMetadata> | undefined;
      if (parsed.updates && typeof parsed.updates === 'object' && !Array.isArray(parsed.updates)) {
        return { updates: parsed.updates, diffSummary: typeof parsed.diffSummary === 'string' ? parsed.diffSummary : undefined, itemMetadata };
      }
      const updates: Record<string, any> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (k !== 'diffSummary' && k !== 'no_change' && k !== 'summary' && k !== 'item_metadata' && k !== 'itemMetadata') updates[k] = v;
      }
      return { updates, diffSummary: typeof parsed.diffSummary === 'string' ? parsed.diffSummary : undefined, itemMetadata };
    }
  } catch (err) {
    console.warn('[VariableAgent] JSON parse failed:', err);
  }
  return { updates: {} };
}


export async function evaluateVariableTurn(
  input: VariableEvaluationInput,
): Promise<VariableEvaluationResult> {
  const { characterName, userName, sowVariables, currentState, userMessage, characterResponse, recentHistory, activeProviderSnapshot, signal } = input;

  if (!sowVariables || sowVariables.length === 0) {
    return { updates: {}, diffSummary: '', diffs: [], nextState: { ...currentState } };
  }
  if (!userMessage?.trim() && !characterResponse?.trim()) {
    return { updates: {}, diffSummary: '', diffs: [], nextState: { ...currentState } };
  }
  if (shouldSkipEvaluation(userMessage, characterResponse, sowVariables)) {
    return { updates: {}, diffSummary: '', diffs: [], nextState: { ...currentState } };
  }

  const systemPrompt = buildVariableAgentSystemPrompt(characterName, userName, sowVariables, currentState);
  const historyBlock = recentHistory?.trim()
    ? `[RECENT HISTORY (older -> newer, context only)]\n${recentHistory.trim().slice(-1500)}\n\n`
    : '';
  const userTurnContent = `${historyBlock}[LATEST DIALOGUE TURN]\n${userName}: ${userMessage || '(silence / action only)'}\n${characterName}: ${characterResponse}\n\nEvaluate changes caused ONLY by the latest turn. Respond STRICTLY in JSON.`;

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userTurnContent },
  ];

  try {
    let rawResponse = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await sendSummaryDetailed(messages as any, activeProviderSnapshot, signal, {
        maxTokens: resolveAgentMaxTokens(activeProviderSnapshot?.maxTokens, 512, 1024),
        temperature: 0.1,
      });
      if (result.ok) {
        rawResponse = result.text;
        break;
      }
      if (result.reason === 'network' && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        continue;
      }
      return { updates: {}, diffSummary: '', diffs: [], nextState: { ...currentState } };
    }
    if (!rawResponse.trim()) {
      return { updates: {}, diffSummary: '', diffs: [], nextState: { ...currentState } };
    }
    const parsed = parseVariableAgentResponse(rawResponse);
    const result = resolveVariableUpdates(currentState, parsed.updates, sowVariables);
    if (parsed.itemMetadata && typeof parsed.itemMetadata === 'object') {
      result.itemMetadata = parsed.itemMetadata;
      for (const [name, meta] of Object.entries(parsed.itemMetadata)) {
        if (name && meta && typeof meta === 'object') {
          const cleanMeta: CustomItemMetadata = {};
          if (typeof (meta as any).lore === 'string') cleanMeta.lore = String((meta as any).lore).slice(0, 280);
          registerCustomItemMetadata(name, cleanMeta);
        }
      }
    }
    if (parsed.diffSummary && !result.diffSummary) result.diffSummary = parsed.diffSummary;
    return result;
  } catch (err) {
    console.warn('[VariableAgent] Evaluation error (swallowed):', err);
    return { updates: {}, diffSummary: '', diffs: [], nextState: { ...currentState } };
  }
}

export { parseItemNameAndQty };
