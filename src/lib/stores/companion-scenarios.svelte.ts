import { companionStorage } from '../stores/companion-storage.svelte';
import { executeTool, isCompanionToolAllowed, validateToolArgs } from '../tools/registry';
import { isPlainProcessName } from '../utils/platform';
import { normalizeRussian } from '../i18n/lexicon';
export type ScenarioStepKind =
  | 'open_app'
  | 'focus_window'
  | 'close_app'
  | 'open_folder'
  | 'open_url'
  | 'type'
  | 'hotkey'
  | 'media'
  | 'say'
  | 'delay';
export interface ScenarioStep {
  kind: ScenarioStepKind;
  value: string;
  ms?: number;
}
export interface ScenarioEntry {
  id: string;
  name: string;
  trigger: string;
  steps: ScenarioStep[];
  enabled: boolean;
  createdAt: number;
}
const STORAGE_KEY = 'sow_companion_scenarios_v1';
const MAX_ENTRIES = 64;
const MAX_STEPS = 12;
function nextId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeTrigger(s: string): string {
  return normalizeRussian(s)
    .trim()
    .replace(/[«»""„“]/g, '"')
    .replace(/\s+/g, ' ')
    .slice(0, 80);
}


export function triggerMatches(input: string, trigger: string): boolean {
  const text = normalizeTrigger(input);
  const t = normalizeTrigger(trigger);
  if (!text || !t) return false;
  if (text === t) return true;

  const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  try {
    const re = new RegExp(`(^|[\\s,.;:!?—\\-])${esc}($|[\\s,.;:!?—\\-])`, 'i');
    return re.test(text);
  } catch {
    return text.includes(t);
  }
}

export const SCENARIO_MEDIA_ACTIONS = ['play', 'pause', 'stop', 'toggle', 'next', 'prev'] as const;

function sanitizeStep(raw: any): ScenarioStep | null {
  if (!raw || typeof raw !== 'object') return null;
  const kind = String(raw.kind || '').trim() as ScenarioStepKind;
  if (!['open_app', 'focus_window', 'close_app', 'open_folder', 'open_url', 'type', 'hotkey', 'media', 'say', 'delay'].includes(kind)) return null;
  if (kind === 'delay') {
    const ms = Math.max(200, Math.min(30_000, Number(raw.ms) || 1000));
    return { kind, value: '', ms };
  }
  if (kind === 'media') {
    const action = String(raw.value || '').trim().toLowerCase();
    if (!(SCENARIO_MEDIA_ACTIONS as readonly string[]).includes(action)) return null;
    return { kind, value: action };
  }
  const value = String(raw.value || '').trim();
  if (!value) return null;
  if (kind === 'hotkey' && value.length > 60) return null;
  if (kind === 'open_url' && value.length > 2048) return null;


  if (kind === 'open_app' || kind === 'focus_window' || kind === 'close_app' || kind === 'open_folder') {
    if (value.length > 256) return null;
    if (kind === 'close_app' && !isPlainProcessName(value)) return null;
  }
  if (kind === 'open_url' && !/^https?:\/\/[^\s]+$/i.test(value)) return null;
  return { kind, value: value.slice(0, 500) };
}

export interface ScenarioProposal {
  name: string;
  trigger: string;
  steps: ScenarioStep[];
}

export function sanitizeScenarioProposal(raw: unknown): ScenarioProposal | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.steps) || obj.steps.length === 0) return null;
  const steps = obj.steps.slice(0, MAX_STEPS).map(sanitizeStep);
  if (steps.some((s) => !s)) return null;
  const validSteps = steps.filter((s): s is ScenarioStep => !!s);
  if (validSteps.length === 0) return null;
  const trigger = normalizeTrigger(String(obj.trigger ?? obj.name ?? ''));
  if (!trigger || trigger.length < 4) return null;
  const name = String(obj.name ?? '').trim().slice(0, 80) || trigger;
  return { name, trigger, steps: validSteps };
}

export interface ScenarioRunHooks {
  signal?: AbortSignal;
  speak?: (text: string) => void;
  approve?: (summary: string) => Promise<boolean>;
  onStep?: (info: { phase: 'attempt' | 'result'; tool: string; args: Record<string, unknown>; ok?: boolean; detail?: string }) => void;
}


function stepToolCall(step: ScenarioStep): { id: string; args: Record<string, unknown> } | null {
  switch (step.kind) {
    case 'open_app':
      return { id: 'app_control', args: { action: 'launch', target: step.value } };
    case 'focus_window':
      return { id: 'app_control', args: { action: 'focus', target: step.value } };
    case 'close_app':
      return { id: 'app_control', args: { action: 'terminate', target: step.value } };
    case 'open_folder':
      return { id: 'app_control', args: { action: 'open', target: step.value } };
    case 'open_url':
      return { id: 'open_url', args: { url: step.value } };
    case 'type':
      return { id: 'gui_action', args: { action: 'type', text: step.value } };
    case 'hotkey':
      return { id: 'gui_action', args: { action: 'press', key: step.value } };
    case 'media':
      return { id: 'media_control', args: { action: step.value } };
    default:
      return null;
  }
}

async function runStep(step: ScenarioStep, hooks?: ScenarioRunHooks): Promise<{ ok: boolean; detail?: string; pending?: boolean }> {
  const okWith = (r: any): { ok: boolean; detail?: string; pending?: boolean } => {
    if (!r || r.ok === false || r.error || r.result?.ok === false || r.result?.error) {
      return {ok:false,detail:String(r?.error || r?.result?.error || 'TOOL_FAILED').slice(0,200)};
    }
    const pending = (r as any)?.result?.pending_confirmation === true;
    return pending ? { ok: true, pending: true } : { ok: true };
  };
  try {
    switch (step.kind) {
      case 'open_app':
        return await executeTool('app_control', { action: 'launch', target: step.value }, { approved: true }).then(okWith);
      case 'focus_window':
        return await executeTool('app_control', { action: 'focus', target: step.value }, { approved: true }).then(okWith);
      case 'close_app':
        return await executeTool('app_control', { action: 'terminate', target: step.value }, { approved: true }).then(okWith);
      case 'open_folder':
        return await executeTool('app_control', { action: 'open', target: step.value }, { approved: true }).then(okWith);
      case 'open_url':
        return await executeTool('open_url', { url: step.value }, { approved: true }).then(okWith);
      case 'type':
        return await executeTool('gui_action', { action: 'type', text: step.value }, { approved: true }).then(okWith);
      case 'hotkey':
        return await executeTool('gui_action', { action: 'press', key: step.value }, { approved: true }).then(okWith);
      case 'media':
        return await executeTool('media_control', { action: step.value }, { approved: true }).then(okWith);
      case 'say':
        try {
          hooks?.speak?.(step.value);
        } catch {}
        return { ok: true };
      case 'delay':
        await new Promise((res) => setTimeout(res, step.ms ?? 1000));
        return { ok: true };
      default:
        break;
    }
  } catch (err) {
    return { ok: false, detail: String((err as Error)?.message || err).slice(0, 200) };
  }
  return { ok: false, detail: 'unknown step' };
}

export interface ScenarioRunResult {
  scenario: ScenarioEntry;
  stepsOk: number;
  stepsFailed: number;
  details: string[];

  pending: string[];
}

export class CompanionScenarios {
  private entries: ScenarioEntry[] = [];
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.load();
  }

  list(): ScenarioEntry[] {
    return this.entries.map((e) => ({ ...e, steps: e.steps.map((s) => ({ ...s })) }));
  }

  listEnabled(): ScenarioEntry[] {
    return this.list().filter((e) => e.enabled);
  }

  add(input: { name: string; trigger: string; steps: ScenarioStep[] }): ScenarioEntry {
    const name = String(input.name || '').trim().slice(0, 80) || normalizeTrigger(input.trigger) || 'Scenario';
    const trigger = normalizeTrigger(input.trigger) || normalizeTrigger(name);
    if (!trigger || trigger.length < 4) {
      throw new Error('TRIGGER_TOO_SHORT: use at least 4 characters');
    }
    if (this.hasTrigger(trigger)) {
      throw new Error('TRIGGER_DUPLICATE: this trigger word is already used');
    }
    const steps = (input.steps || []).map(sanitizeStep).filter((s): s is ScenarioStep => !!s).slice(0, MAX_STEPS);
    const entry: ScenarioEntry = { id: nextId(), name, trigger, steps, enabled: true, createdAt: Date.now() };
    this.entries.push(entry);
    this.prune();
    this.saveSoon();
    return { ...entry };
  }

  update(id: string, patch: Partial<Pick<ScenarioEntry, 'name' | 'trigger' | 'enabled'>> & { steps?: ScenarioStep[] }): boolean {
    const e = this.entries.find((x) => x.id === id);
    if (!e) return false;
    if (typeof patch.name === 'string' && patch.name.trim()) e.name = patch.name.trim().slice(0, 80);
    if (typeof patch.trigger === 'string' && patch.trigger.trim()) {
      const t = normalizeTrigger(patch.trigger);
      if (!t || t.length < 4 || this.hasTrigger(t, id)) return false;
      e.trigger = t;
    }
    if (typeof patch.enabled === 'boolean') e.enabled = patch.enabled;
    if (Array.isArray(patch.steps)) {
      e.steps = patch.steps.map(sanitizeStep).filter((s): s is ScenarioStep => !!s).slice(0, MAX_STEPS);
    }
    this.saveSoon();
    return true;
  }

  remove(id: string): boolean {
    const before = this.entries.length;
    this.entries = this.entries.filter((x) => x.id !== id);
    if (this.entries.length !== before) this.saveSoon();
    return this.entries.length !== before;
  }


  match(input: string): ScenarioEntry | null {
    const text = normalizeTrigger(input);
    if (!text) return null;
    for (const e of this.entries) {
      if (!e.enabled || e.steps.length === 0) continue;


      if (e.trigger.length < 4) continue;
      if (triggerMatches(text, e.trigger)) return { ...e, steps: e.steps.map((s) => ({ ...s })) };
    }
    return null;
  }


  hasTrigger(trigger: string, exceptId?: string): boolean {
    const t = normalizeTrigger(trigger);
    if (!t) return false;
    return this.entries.some((e) => e.id !== exceptId && e.trigger === t);
  }

  async run(entry: ScenarioEntry, hooks?: ScenarioRunHooks): Promise<ScenarioRunResult> {
    const steps = entry.steps.slice(0, MAX_STEPS);

    if (hooks?.approve) {
      const approved = await hooks.approve(
        `Scenario "${entry.name}" (${steps.length} step${steps.length === 1 ? '' : 's'})`,
      );
      if (!approved) {
        return {
          scenario: entry,
          stepsOk: 0,
          stepsFailed: steps.length,
          details: ['APPROVAL_DECLINED: scenario was not approved'],
          pending: [],
        };
      }
    }

    for (const step of steps) {
      const call = stepToolCall(step);
      if (!call) continue;
      if (!isCompanionToolAllowed(call.id)) {
        return {
          scenario: entry,
          stepsOk: 0,
          stepsFailed: steps.length,
          details: [`PERMISSION_DENIED: ${call.id} is turned off in Settings › Tools`],
          pending: [],
        };
      }
      const invalid = validateToolArgs(call.id, call.args);
      if (invalid) {
        return {
          scenario: entry,
          stepsOk: 0,
          stepsFailed: steps.length,
          details: [`INVALID_ARGS: ${call.id}: ${invalid}`],
          pending: [],
        };
      }
    }
    let ok = 0;
    let failed = 0;
    const details: string[] = [];
    const pending: string[] = [];
    for (const step of steps) {
      if (hooks?.signal?.aborted) {
        details.push('ABORTED: companion session ended');
        failed = steps.length - ok;
        break;
      }
      const call = stepToolCall(step);
      if (call && !isCompanionToolAllowed(call.id)) {
        details.push('PERMISSION_DENIED: ' + call.id);
        failed = steps.length - ok;
        break;
      }
      if (call) hooks?.onStep?.({ phase: 'attempt', tool: call.id, args: call.args });
      const r = await runStep(step, hooks);
      if (call) hooks?.onStep?.({ phase: 'result', tool: call.id, args: call.args, ok: r.ok, detail: r.detail });
      if (r.ok) {
        ok++;
        if (r.pending) pending.push(step.value);
      } else {
        failed++;
        if (r.detail) details.push(r.detail);
      }
    }
    return { scenario: entry, stepsOk: ok, stepsFailed: failed, details, pending };
  }

  toPromptBlock(): string {
    const list = this.listEnabled().slice(0, 12);
    if (list.length === 0) return '';
    const lines = list.map((e) => `- "${e.trigger}" → ${e.name} (${e.steps.length} steps)`);
    return ['[USER SCENARIOS — the app runs a matching scenario automatically before your reply; never re-run or paraphrase it]', ...lines].join('\n');
  }






  replaceAll(rawList: unknown): number {
    if (!Array.isArray(rawList)) return 0;
    const next: ScenarioEntry[] = [];
    for (const e of rawList) {
      if (!e || typeof e !== 'object') continue;
      const trigger = normalizeTrigger((e as any).trigger);
      if (!trigger || trigger.length < 4) continue;
      const steps = Array.isArray((e as any).steps)
        ? (e as any).steps.map(sanitizeStep).filter((s: ScenarioStep | null): s is ScenarioStep => !!s).slice(0, MAX_STEPS)
        : [];
      if (steps.length === 0) continue;
      next.push({
        id: typeof (e as any).id === 'string' && (e as any).id ? (e as any).id : nextId(),
        name: String((e as any).name || trigger).slice(0, 80),
        trigger,
        steps,
        enabled: (e as any).enabled !== false,
        createdAt: typeof (e as any).createdAt === 'number' ? (e as any).createdAt : Date.now(),
      });
    }
    this.entries = next.slice(-MAX_ENTRIES);
    this.saveNow();
    return this.entries.length;
  }

  exportJson(): string {
    return JSON.stringify(this.list(), null, 2);
  }

  importJson(raw: string): { imported: number; skipped: number } {
    let arr: any;
    try {
      arr = JSON.parse(String(raw || ''));
    } catch {
      return { imported: 0, skipped: 0 };
    }
    if (!Array.isArray(arr)) return { imported: 0, skipped: 0 };
    let imported = 0;
    let skipped = 0;
    for (const item of arr) {
      const steps = Array.isArray(item?.steps) ? item.steps.map(sanitizeStep).filter(Boolean) : [];
      const trigger = normalizeTrigger(item?.trigger || item?.name || '');
      if (!trigger || trigger.length < 4 || steps.length === 0) {
        skipped++;
        continue;
      }
      if (this.entries.some((e) => e.trigger === trigger)) {
        skipped++;
        continue;
      }
      this.entries.push({
        id: nextId(),
        name: String(item?.name || trigger).slice(0, 80),
        trigger,
        steps: steps as ScenarioStep[],
        enabled: item?.enabled !== false,
        createdAt: Date.now(),
      });
      imported++;
    }
    this.prune();
    this.saveSoon();
    return { imported, skipped };
  }

  private prune(): void {
    this.entries = this.entries.slice(-MAX_ENTRIES);
  }

  private saveSoon(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveNow();
    }, 800);
  }

  saveNow(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    try {
      companionStorage.set(STORAGE_KEY, JSON.stringify(this.entries));
    } catch {}
  }







  sync(): void {
    try {
      this.saveNow();
    } catch {}
    try {
      this.load();
    } catch {}
  }

  private load(): void {
    let raw: string | null = null;
    try {
      raw = companionStorage.get(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      this.entries = parsed
        .filter((e) => e && typeof e.trigger === 'string' && Array.isArray(e.steps))
        .map((e) => ({
          id: typeof e.id === 'string' && e.id ? e.id : nextId(),
          name: String(e.name || e.trigger).slice(0, 80),
          trigger: normalizeTrigger(e.trigger),
          steps: (e.steps as any[]).map(sanitizeStep).filter((s): s is ScenarioStep => !!s).slice(0, MAX_STEPS),
          enabled: e.enabled !== false,
          createdAt: typeof e.createdAt === 'number' ? e.createdAt : Date.now(),
        }))
        .filter((e) => e.trigger && e.steps.length > 0);
      this.prune();
    } catch {

      try {
        if (raw) companionStorage.set(`${STORAGE_KEY}.corrupt-${Date.now()}`, raw);
      } catch {}
      this.entries = [];
    }
  }
}

export const companionScenarios = new CompanionScenarios();
