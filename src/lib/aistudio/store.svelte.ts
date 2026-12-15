import {
  deleteStudioDrafts,
  getStudioDraft,
  listStudioDrafts,
  listStudioVersions,
  putStudioDrafts,
  putStudioVersion,
  pruneStudioVersions,
} from './db';
import { collectIssues, computeCompleteness } from './completeness';
import { applyStudioBriefConstraints, parseStudioResponse, runStudioGeneration, type StudioGenerationContext } from './generator';
import { mergeStudioSections, type StudioSectionKey } from './sections';
import type { ProviderSettingsSnapshot } from '../api/chat-client';
import {
  createStudioDraft,
  newStudioId,
  restoreSnapshot,
  snapshotDraft,
  type StudioCompleteness,
  type StudioDraft,
  type StudioDraftData,
  type StudioDraftSummary,
  type StudioIssue,
  type StudioKind,
  type StudioPhase,
  type StudioVersion,
} from './types';

export type StudioSaveState = 'idle' | 'saving' | 'saved' | 'error';
export type StudioActivityTab = 'progress' | 'thought' | 'raw';

const EMPTY_COMPLETENESS: StudioCompleteness = { percent: 0, filled: 0, total: 6 };

function summaryOf(draft: StudioDraft): StudioDraftSummary {
  return {
    id: draft.id,
    kind: draft.kind,
    title: draft.title,
    updatedAt: draft.updatedAt,
    progress: computeCompleteness(draft).percent,
  };
}

function cloneDraft<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export class AiStudioStore {
  drafts = $state<StudioDraft[]>([]);
  active = $state<StudioDraft | null>(null);
  versions = $state<StudioVersion[]>([]);
  phase = $state<StudioPhase>('brief');
  loading = $state(false);
  saveState = $state<StudioSaveState>('idle');
  error = $state('');
  generating = $state(false);
  streamUsage = $state<{ output: number; speed: number; server: boolean } | null>(null);
  streamText = $state('');
  streamThought = $state('');
  streamElapsed = $state(0);
  generationError = $state('');
  parseError = $state('');
  activityOpen = $state(false);
  activityTab = $state<StudioActivityTab>('progress');

  #saveTimer: ReturnType<typeof setTimeout> | null = null;
  #generationTimer: ReturnType<typeof setInterval> | null = null;
  #aborter: AbortController | null = null;
  #pendingText: string | null = null;
  #pendingThought: string | null = null;
  #paintHandle: number | ReturnType<typeof setTimeout> | null = null;
  #disposed = false;

  summaries = $derived.by<StudioDraftSummary[]>(() =>
    this.drafts
      .map(summaryOf)
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))),
  );

  recentDrafts = $derived(this.summaries.slice(0, 8));
  completeness = $derived(this.active ? computeCompleteness(this.active) : EMPTY_COMPLETENESS);
  issues = $derived.by<StudioIssue[]>(() => (this.active ? collectIssues(this.active) : []));
  hasActive = $derived(Boolean(this.active));

  async init(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      this.drafts = await listStudioDrafts();
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    } finally {
      this.loading = false;
    }
  }

  async refresh(): Promise<void> {
    try {
      this.drafts = await listStudioDrafts();
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    }
  }

  async create(kind: StudioKind, provider = ''): Promise<StudioDraft> {
    this.resetGeneration();
    const draft = createStudioDraft(kind, provider);
    this.active = draft;
    this.phase = 'brief';
    this.versions = [];
    this.drafts = [draft, ...this.drafts.filter((item) => item.id !== draft.id)];
    await this.saveNow();
    return this.active ?? draft;
  }

  async open(id: string): Promise<StudioDraft | null> {
    this.resetGeneration();
    const local = this.drafts.find((draft) => draft.id === id) ?? null;
    const draft = local ?? (await getStudioDraft(id));
    this.active = draft ? cloneDraft(draft) : null;
    if (!this.active) return null;
    this.phase = 'brief';
    await this.loadVersions();
    return this.active;
  }

  close(): void {
    this.resetGeneration();
    void this.flush().finally(() => {
      this.active = null;
      this.versions = [];
      this.phase = 'brief';
    });
  }

  touch(): void {
    if (!this.active) return;
    this.active.updatedAt = new Date().toISOString();
    this.saveState = 'idle';
    this.scheduleSave();
  }

  scheduleSave(delay = 800): void {
    if (this.#disposed) return;
    if (this.#saveTimer) clearTimeout(this.#saveTimer);
    this.#saveTimer = setTimeout(() => {
      this.#saveTimer = null;
      void this.saveNow();
    }, delay);
  }

  async flush(): Promise<void> {
    if (this.#saveTimer) {
      clearTimeout(this.#saveTimer);
      this.#saveTimer = null;
    }
    if (this.active) await this.saveNow();
  }

  async saveNow(): Promise<void> {
    const draft = this.active;
    if (!draft) return;
    this.saveState = 'saving';
    this.error = '';
    try {
      draft.updatedAt = new Date().toISOString();
      await putStudioDrafts([draft]);
      const next = summaryOf(draft);
      const index = this.drafts.findIndex((item) => item.id === next.id);
      const row = cloneDraft(draft);
      if (index >= 0) this.drafts[index] = row;
      else this.drafts = [row, ...this.drafts];
      this.saveState = 'saved';
    } catch (error) {
      this.saveState = 'error';
      this.error = error instanceof Error ? error.message : String(error);
    }
  }

  async generate(args: {
    lang: 'ru' | 'en';
    snapshot: ProviderSettingsSnapshot;
    context?: StudioGenerationContext;
    versionLabel: string;
    preserveDraft?: boolean;
    maxTokens?: number;
    fieldsToGenerate?: Record<string, boolean>;
    merge?: {
      sections: readonly StudioSectionKey[];
      onlyEmpty?: boolean;
    };
  }): Promise<boolean> {
    const draft = this.active;
    if (!draft || this.generating) return false;
    this.generating = true;
    this.generationError = '';
    this.parseError = '';
    this.streamUsage = null;
    this.streamText = '';
    this.streamThought = '';
    this.streamElapsed = 0;
    this.activityOpen = true;
    this.activityTab = 'progress';
    this.#pendingText = null;
    this.#pendingThought = null;
    this.#aborter = new AbortController();
    const started = Date.now();
    this.#generationTimer = setInterval(() => {
      this.streamElapsed = Math.max(1, Math.floor((Date.now() - started) / 1000));
    }, 1000);
    try {
      const result = await runStudioGeneration({
        draft,
        lang: args.lang,
        snapshot: args.snapshot,
        context: args.context,
        maxTokens: args.maxTokens,
        sectionRequest: args.merge ? { sections: args.merge.sections } : undefined,
        options: {
          fieldsToGenerate: args.fieldsToGenerate,
          existingData: args.preserveDraft ? draft.data : undefined,
        },
        signal: this.#aborter.signal,
        callbacks: {
          onUsage: (usage) => { this.streamUsage = usage; },
          onText: (full) => {
            this.#pendingText = full;
            this.#queuePaint();
          },
          onThought: (full) => {
            this.#pendingThought = full;
            this.#queuePaint();
          },
        },
      });
      this.#flushPaint();
      if (!this.active || this.active.id !== draft.id) {
        return false;
      }
      if (result.aborted) {
        this.activityOpen = true;
        this.activityTab = this.streamText ? 'raw' : 'progress';
        return false;
      }
      if (result.ok && result.data) {
        const merged = args.merge
          ? mergeStudioSections(draft, result.data, args.merge.sections, args.merge.onlyEmpty)
          : (this.applyGeneratedData(result.data), 1);
        if (merged === 0) return false;
        if (args.merge && draft.kind === 'lorebook' && args.merge.sections.includes('coverage')) {
          draft.brief.categories = [...draft.data.categories];
        }
        if (args.merge && draft.kind === 'stage' && args.merge.sections.includes('rules')) {
          draft.brief.difficulty = draft.data.difficulty as typeof draft.brief.difficulty;
          draft.brief.soloMode = Boolean(draft.data.soloMode);
        }
        if (!draft.title.trim()) draft.title = this.suggestTitle(draft);
        this.phase = 'draft';
        this.activityOpen = false;
        await this.saveNow();
        await this.createVersion(args.versionLabel);
        return true;
      }
      this.generationError = result.error || '';
      this.parseError = result.raw || '';
      this.activityOpen = true;
      this.activityTab = this.parseError ? 'raw' : 'progress';
      return false;
    } finally {
      this.#clearGenerationTimer();
      this.generating = false;
      this.#aborter = null;
    }
  }

  stopGeneration(): void {
    if (this.#aborter) this.#aborter.abort();
    this.#clearGenerationTimer();
    this.generating = false;
    this.#flushPaint();
  }

  resetGeneration(): void {
    this.stopGeneration();
    this.generationError = '';
    this.parseError = '';
    this.streamUsage = null;
    this.streamText = '';
    this.streamThought = '';
    this.streamElapsed = 0;
    this.activityOpen = false;
    this.activityTab = 'progress';
  }

  async applyManualJson(raw: string, versionLabel: string): Promise<boolean> {
    const draft = this.active;
    if (!draft) return false;
    const data = parseStudioResponse(draft.kind, raw);
    if (!data) {
      this.parseError = raw;
      this.generationError = '';
      this.activityOpen = true;
      this.activityTab = 'raw';
      return false;
    }
    this.applyGeneratedData(applyStudioBriefConstraints(draft, data));
    if (!draft.title.trim()) draft.title = this.suggestTitle(draft);
    this.phase = 'draft';
    this.parseError = '';
    this.generationError = '';
    this.activityOpen = false;
    await this.saveNow();
    await this.createVersion(versionLabel);
    return true;
  }

  openActivity(tab: StudioActivityTab = 'progress'): void {
    this.activityTab = tab;
    this.activityOpen = true;
  }

  closeActivity(): void {
    this.activityOpen = false;
  }

  setActivityTab(tab: StudioActivityTab): void {
    this.activityTab = tab;
  }

  applyGeneratedData(data: StudioDraftData): void {
    const draft = this.active;
    if (!draft) return;
    if (draft.kind === 'character') draft.data = data as typeof draft.data;
    else if (draft.kind === 'lorebook') draft.data = data as typeof draft.data;
    else draft.data = data as typeof draft.data;
    draft.updatedAt = new Date().toISOString();
  }

  suggestTitle(draft: StudioDraft): string {
    const title = draft.kind === 'character'
      ? draft.data.name
      : draft.kind === 'lorebook'
        ? draft.data.bookName
        : draft.data.title;
    return title.trim().slice(0, 96);
  }

  #queuePaint(): void {
    if (this.#paintHandle !== null) return;
    const run = () => {
      this.#paintHandle = null;
      this.#flushPaint();
    };
    if (typeof requestAnimationFrame === 'function') {
      this.#paintHandle = requestAnimationFrame(run);
    } else {
      this.#paintHandle = setTimeout(run, 16);
    }
  }

  #flushPaint(): void {
    if (this.#paintHandle !== null) {
      if (typeof cancelAnimationFrame === 'function' && typeof this.#paintHandle === 'number') {
        cancelAnimationFrame(this.#paintHandle);
      } else {
        clearTimeout(this.#paintHandle as ReturnType<typeof setTimeout>);
      }
      this.#paintHandle = null;
    }
    if (this.#pendingText !== null) {
      this.streamText = this.#pendingText;
      this.#pendingText = null;
    }
    if (this.#pendingThought !== null) {
      this.streamThought = this.#pendingThought;
      this.#pendingThought = null;
    }
  }

  #clearGenerationTimer(): void {
    if (this.#generationTimer) {
      clearInterval(this.#generationTimer);
      this.#generationTimer = null;
    }
  }

  async duplicate(): Promise<StudioDraft | null> {
    if (!this.active) return null;
    const copy = cloneDraft(this.active);
    copy.id = newStudioId(copy.kind);
    copy.createdAt = new Date().toISOString();
    copy.updatedAt = copy.createdAt;
    this.active = copy;
    this.phase = 'brief';
    this.versions = [];
    await this.saveNow();
    return this.active ?? copy;
  }

  async importDrafts(items: { kind: StudioKind; data: StudioDraftData }[], provider: string): Promise<void> {
    if (!items.length) return;
    const drafts = items.map(({ kind, data }) => {
      const draft = createStudioDraft(kind, provider);
      draft.data = data;
      if (draft.kind === 'character') draft.brief.generateVariables = draft.data.variables.length > 0;
      if (draft.kind === 'stage') {
        const level = draft.data.difficulty;
        draft.brief.difficulty = level === 'easy' || level === 'hard' || level === 'deadly' ? level : 'standard';
        draft.brief.soloMode = Boolean(draft.data.soloMode);
        draft.brief.includeQuests = Boolean(draft.data.quests?.length);
        draft.brief.includeClocks = Boolean(draft.data.clocks?.length);
      }
      draft.title = this.suggestTitle(draft);
      return draft;
    });
    await putStudioDrafts(drafts);
    this.drafts = [...drafts, ...this.drafts];
    this.saveState = 'saved';
    this.error = '';
    if (drafts.length === 1) {
      this.resetGeneration();
      this.active = cloneDraft(drafts[0]);
      this.phase = 'draft';
      this.versions = [];
    }
  }

  async removeDrafts(ids: readonly string[]): Promise<void> {
    const removed = new Set(ids);
    await deleteStudioDrafts(ids);
    this.drafts = this.drafts.filter(draft => !removed.has(draft.id));
  }

  setPhase(phase: StudioPhase): void {
    this.phase = phase;
  }


  async loadVersions(): Promise<void> {
    if (!this.active) {
      this.versions = [];
      return;
    }
    try {
      this.versions = await listStudioVersions(this.active.id);
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
      this.versions = [];
    }
  }

  async createVersion(label: string): Promise<StudioVersion | null> {
    if (!this.active) return null;
    const version: StudioVersion = {
      id: newStudioId('version'),
      draftId: this.active.id,
      kind: this.active.kind,
      createdAt: new Date().toISOString(),
      label,
      snapshot: snapshotDraft(this.active),
    };
    await putStudioVersion(version);
    await pruneStudioVersions(this.active.id);
    await this.loadVersions();
    return version;
  }

  async restoreVersion(version: StudioVersion): Promise<boolean> {
    if (!this.active || version.draftId !== this.active.id || version.kind !== this.active.kind) {
      return false;
    }
    const restored = restoreSnapshot(this.active, version.snapshot);
    this.active = restored;
    this.touch();
    await this.flush();
    return true;
  }

  dispose(): void {
    this.#disposed = true;
    this.stopGeneration();
    if (this.#saveTimer) {
      clearTimeout(this.#saveTimer);
      this.#saveTimer = null;
    }
  }
}

export const aiStudioStore = new AiStudioStore();
