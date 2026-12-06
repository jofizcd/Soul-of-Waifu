import type {
  StudioCompleteness,
  StudioDraft,
  StudioIssue,
} from './types';

function filled(value: string | null | undefined): boolean {
  return Boolean(value && value.trim());
}

function ratio(done: number, total: number): StudioCompleteness {
  const safeTotal = Math.max(1, total);
  const safeDone = Math.max(0, Math.min(safeTotal, done));
  return {
    percent: Math.round((safeDone / safeTotal) * 100),
    filled: safeDone,
    total: safeTotal,
  };
}

function characterCompleteness(draft: Extract<StudioDraft, { kind: 'character' }>): StudioCompleteness {
  const checks = [
    filled(draft.brief.concept),
    filled(draft.data.name),
    filled(draft.data.description),
    filled(draft.data.personality),
    filled(draft.data.first_message),
    draft.data.tags.length > 0,
  ];
  return ratio(checks.filter(Boolean).length, checks.length);
}

function lorebookCompleteness(draft: Extract<StudioDraft, { kind: 'lorebook' }>): StudioCompleteness {
  const entries = draft.data.entries;
  const checks = [
    filled(draft.brief.concept),
    filled(draft.data.bookName),
    filled(draft.data.description),
    entries.length > 0,
    entries.length > 0 && entries.every((entry) => filled(entry.content)),
    entries.length > 0 && entries.every((entry) => entry.keys.length > 0),
  ];
  return ratio(checks.filter(Boolean).length, checks.length);
}

function stageCompleteness(draft: Extract<StudioDraft, { kind: 'stage' }>): StudioCompleteness {
  const checks = [
    filled(draft.brief.concept),
    filled(draft.data.title),
    filled(draft.data.description),
    filled(draft.data.startingLocation),
    filled(draft.data.gmNarration),
    draft.data.npcs.length > 0 || draft.data.clocks.length > 0 || draft.data.quests.length > 0,
  ];
  return ratio(checks.filter(Boolean).length, checks.length);
}

export function computeCompleteness(draft: StudioDraft): StudioCompleteness {
  if (draft.kind === 'character') return characterCompleteness(draft);
  if (draft.kind === 'lorebook') return lorebookCompleteness(draft);
  return stageCompleteness(draft);
}

function characterIssues(draft: Extract<StudioDraft, { kind: 'character' }>): StudioIssue[] {
  const issues: StudioIssue[] = [];
  if (!filled(draft.brief.concept)) {
    issues.push({ code: 'missing-concept', severity: 'warning', sectionId: 'brief-concept', field: 'concept' });
  }
  if (!filled(draft.data.name)) {
    issues.push({ code: 'missing-name', severity: 'error', sectionId: 'draft-identity', field: 'name' });
  }
  if (!filled(draft.data.description)) {
    issues.push({ code: 'missing-description', severity: 'warning', sectionId: 'draft-identity', field: 'description' });
  }
  if (!filled(draft.data.first_message)) {
    issues.push({ code: 'missing-first-message', severity: 'warning', sectionId: 'draft-opening', field: 'first_message' });
  }
  if (draft.data.tags.length === 0) {
    issues.push({ code: 'missing-tags', severity: 'info', sectionId: 'draft-output', field: 'tags' });
  }
  const greetings = 1 + draft.data.alternate_greetings.filter(filled).length;
  if (draft.brief.greetingsCount > greetings) {
    issues.push({
      code: 'greetings-shortfall',
      severity: 'info',
      sectionId: 'draft-opening',
      field: 'alternate_greetings',
      meta: { expected: draft.brief.greetingsCount, actual: greetings },
    });
  }
  return issues;
}

function lorebookIssues(draft: Extract<StudioDraft, { kind: 'lorebook' }>): StudioIssue[] {
  const issues: StudioIssue[] = [];
  if (!filled(draft.brief.concept)) {
    issues.push({ code: 'missing-concept', severity: 'warning', sectionId: 'brief-concept', field: 'concept' });
  }
  if (!filled(draft.data.bookName)) {
    issues.push({ code: 'missing-book-name', severity: 'error', sectionId: 'draft-book', field: 'bookName' });
  }
  if (!filled(draft.data.description)) {
    issues.push({ code: 'missing-description', severity: 'warning', sectionId: 'draft-book', field: 'description' });
  }
  if (draft.data.entries.length === 0) {
    issues.push({ code: 'empty-entries', severity: 'warning', sectionId: 'draft-entries', field: 'entries' });
  }
  const keyOwner = new Map<string, string>();
  draft.data.entries.forEach((entry, index) => {
    if (!filled(entry.content)) {
      issues.push({
        code: 'entry-empty-content',
        severity: 'warning',
        sectionId: 'draft-entries',
        field: `entries.${index}.content`,
        meta: { index, name: entry.name },
      });
    }
    if (entry.keys.length === 0) {
      issues.push({
        code: 'entry-no-keys',
        severity: 'warning',
        sectionId: 'draft-entries',
        field: `entries.${index}.keys`,
        meta: { index, name: entry.name },
      });
    }
    for (const key of entry.keys) {
      const normalized = key.trim().toLowerCase();
      if (!normalized) continue;
      const previous = keyOwner.get(normalized);
      if (previous && previous !== entry.id) {
        issues.push({
          code: 'duplicate-entry-key',
          severity: 'info',
          sectionId: 'draft-entries',
          field: `entries.${index}.keys`,
          meta: { key, name: entry.name },
        });
      } else {
        keyOwner.set(normalized, entry.id);
      }
    }
  });
  return issues;
}

function stageIssues(draft: Extract<StudioDraft, { kind: 'stage' }>): StudioIssue[] {
  const issues: StudioIssue[] = [];
  if (!filled(draft.brief.concept)) {
    issues.push({ code: 'missing-concept', severity: 'warning', sectionId: 'brief-concept', field: 'concept' });
  }
  if (!filled(draft.data.title)) {
    issues.push({ code: 'missing-stage-title', severity: 'error', sectionId: 'draft-premise', field: 'title' });
  }
  if (!filled(draft.data.description)) {
    issues.push({ code: 'missing-stage-description', severity: 'warning', sectionId: 'draft-premise', field: 'description' });
  }
  if (!filled(draft.data.startingLocation)) {
    issues.push({ code: 'missing-stage-location', severity: 'warning', sectionId: 'draft-premise', field: 'startingLocation' });
  }
  if (!filled(draft.data.gmNarration)) {
    issues.push({ code: 'missing-stage-narration', severity: 'warning', sectionId: 'draft-premise', field: 'gmNarration' });
  }
  if (draft.data.npcs.length === 0 && draft.data.clocks.length === 0 && draft.data.quests.length === 0) {
    issues.push({ code: 'empty-stage-cast', severity: 'info', sectionId: 'draft-cast', field: 'npcs' });
  }
  draft.data.clocks.forEach((clock, index) => {
    if (!filled(clock.name)) {
      issues.push({ code: 'clock-empty-name', severity: 'warning', sectionId: 'draft-clocks', field: `clocks.${index}.name`, meta: { index } });
    }
    if (!(clock.maxSegments > 0)) {
      issues.push({ code: 'clock-zero-segments', severity: 'error', sectionId: 'draft-clocks', field: `clocks.${index}.maxSegments`, meta: { index } });
    }
  });
  draft.data.quests.forEach((quest, index) => {
    if (!filled(quest.name)) {
      issues.push({ code: 'quest-empty-name', severity: 'warning', sectionId: 'draft-quests', field: `quests.${index}.name`, meta: { index } });
    }
  });
  draft.data.npcs.forEach((npc, index) => {
    if (!filled(npc.name)) {
      issues.push({ code: 'npc-empty-name', severity: 'warning', sectionId: 'draft-cast', field: `npcs.${index}.name`, meta: { index } });
    }
  });
  draft.data.choices.forEach((choice, index) => {
    if (!filled(choice.text)) {
      issues.push({ code: 'choice-empty-text', severity: 'warning', sectionId: 'draft-choices', field: `choices.${index}.text`, meta: { index } });
    }
  });
  return issues;
}

export function collectIssues(draft: StudioDraft): StudioIssue[] {
  if (draft.kind === 'character') return characterIssues(draft);
  if (draft.kind === 'lorebook') return lorebookIssues(draft);
  return stageIssues(draft);
}
