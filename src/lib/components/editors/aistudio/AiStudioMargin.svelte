<script lang="ts">
  import { ChevronRight } from 'lucide-svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudio, enAiStudio } from '../../../i18n/ai_studio';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';
  import { collectIssues, computeCompleteness } from '../../../aistudio/completeness';
  import type { StudioDraft, StudioIssue, StudioMarginTab } from '../../../aistudio/types';
  import { charactersStore } from '../../../stores/characters.svelte';
  import { settingsStore } from '../../../stores/settings.svelte';
  import { wizardProviderOptions } from '../../../utils/character-wizard';
  import StudioTabs from './fields/StudioTabs.svelte';
  import StudioSelect from './fields/StudioSelect.svelte';
  import StudioRange from './fields/StudioRange.svelte';

  let {
    draft,
    tab,
    onTab,
    onChange,
    onJump,
    onGenerateRemaining,
    missingCount = 0,
    generating = false,
  }: {
    draft: StudioDraft;
    tab: StudioMarginTab;
    onTab: (tab: StudioMarginTab) => void;
    onChange: () => void;
    onJump?: (sectionId: string) => void;
    onGenerateRemaining?: () => void;
    missingCount?: number;
    generating?: boolean;
  } = $props();

  const t = $derived(i18n.pick(ruAiStudio, enAiStudio));
  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));
  const completeness = $derived(computeCompleteness(draft));
  const issues = $derived(collectIssues(draft));

  function issueLabel(issue: StudioIssue): string {
    const labels = tf.issues;
    const name = String(issue.meta?.name || '').trim() || '—';
    const key = String(issue.meta?.key || '').trim() || '—';
    const expected = issue.meta?.expected ?? '—';
    const actual = issue.meta?.actual ?? '—';
    const map: Record<string, string> = {
      'missing-concept': labels.missingConcept,
      'missing-name': labels.missingName,
      'missing-description': labels.missingDescription,
      'missing-first-message': labels.missingFirstMessage,
      'missing-tags': labels.missingTags,
      'greetings-shortfall': labels.greetingsShortfall.replace('{expected}', String(expected)).replace('{actual}', String(actual)),
      'missing-book-name': labels.missingBookName,
      'empty-entries': labels.emptyEntries,
      'entry-empty-content': labels.entryEmptyContent.replace('{name}', name),
      'entry-no-keys': labels.entryNoKeys.replace('{name}', name),
      'duplicate-entry-key': labels.duplicateEntryKey.replace('{key}', key),
      'missing-stage-title': labels.missingStageTitle,
      'missing-stage-description': labels.missingStageDescription,
      'missing-stage-location': labels.missingStageLocation,
      'missing-stage-narration': labels.missingStageNarration,
      'empty-stage-cast': labels.emptyStageCast,
      'clock-empty-name': labels.clockEmptyName,
      'clock-zero-segments': labels.clockZeroSegments,
      'quest-empty-name': labels.questEmptyName,
      'npc-empty-name': labels.npcEmptyName,
      'choice-empty-text': labels.choiceEmptyText,
    };
    return map[issue.code] || issue.code;
  }

  const tabOptions = $derived([
    { value: 'context', label: tf.workspace.context },
    { value: 'assist', label: tf.workspace.assist },
    { value: 'settings', label: tf.workspace.settings },
  ]);

  const lorebookOptions = $derived([
    { value: '', label: tf.workspace.none },
    ...Object.keys(settingsStore.userData?.lorebooks || {}).map((key) => ({ value: key, label: key })),
  ]);

  const characterOptions = $derived([
    { value: '', label: tf.workspace.none },
    ...(charactersStore.characters || []).map((character) => ({
      value: character.id,
      label: character.name,
    })),
  ]);

  const providerOptions = $derived([
    { value: '', label: '—' },
    ...wizardProviderOptions().map((provider) => ({ value: provider, label: provider })),
  ]);

  const tokenOptions = $derived([
    { value: 0, label: t.config.maxTokensAuto },
    { value: 2048, label: '2048' },
    { value: 4096, label: '4096' },
    { value: 8192, label: '8192' },
    { value: 16384, label: '16384' },
  ]);
</script>

<aside class="rp-margin" aria-label={tf.workspace.settings}>
  <StudioTabs
    value={tab}
    options={tabOptions}
    ariaLabel={tf.workspace.settings}
    onchange={(value) => onTab(value as StudioMarginTab)}
  />

  <div class="rp-margin-scroll">
    {#if tab === 'context'}
      <section class="rp-margin-section">
        <h3>{tf.workspace.context}</h3>
        {#if draft.kind === 'character' || draft.kind === 'stage'}
          <StudioSelect
            label={tf.workspace.contextLorebook}
            value={draft.context.lorebookKey}
            options={lorebookOptions}
            searchable
            onchange={(value) => {
              draft.context.lorebookKey = String(value);
              onChange();
            }}
          />
        {/if}
        {#if draft.kind === 'lorebook' || draft.kind === 'stage'}
          <StudioSelect
            label={tf.workspace.contextCharacter}
            value={draft.context.characterKey}
            options={characterOptions}
            searchable
            onchange={(value) => {
              draft.context.characterKey = String(value);
              onChange();
            }}
          />
        {/if}
      </section>
    {:else if tab === 'assist'}
      <section class="rp-margin-section">
        <h3>{tf.workspace.assist}</h3>
        <p class="rp-margin-stat">{tf.workspace.assistProgress.replace('{percent}', String(completeness.percent))}</p>

        {#if onGenerateRemaining}
          <button
            type="button"
            class="rp-margin-generate"
            disabled={generating || missingCount === 0}
            onclick={onGenerateRemaining}
          >
            {tf.workspace.generateRemaining}{#if missingCount > 0}<span> · {missingCount}</span>{/if}
          </button>
          <p class="rp-margin-note">{tf.workspace.generateRemainingHint}</p>
        {/if}

        {#if issues.length > 0}
          <div class="rp-margin-issues">
            {#each issues as issue (issue.code + issue.field)}
              <button
                type="button"
                class="rp-margin-issue"
                onclick={() => onJump?.(issue.sectionId)}
              >
                <span
                  class="rp-margin-issue-dot"
                  class:is-error={issue.severity === 'error'}
                  class:is-warning={issue.severity === 'warning'}
                  aria-hidden="true"
                ></span>
                <span class="rp-margin-issue-label">{issueLabel(issue)}</span>
                <ChevronRight />
              </button>
            {/each}
          </div>
          <p class="rp-margin-note">{tf.workspace.reviewHint}</p>
        {:else}
          <p class="rp-margin-note">{tf.workspace.assistNoIssues}</p>
        {/if}
      </section>
    {:else}
      <section class="rp-margin-section">
        <h3>{tf.workspace.generation}</h3>
        <StudioSelect
          label={tf.workspace.provider}
          value={draft.settings.provider}
          options={providerOptions}
          searchable
          onchange={(value) => {
            draft.settings.provider = String(value);
            onChange();
          }}
        />
        <StudioRange
          label={tf.workspace.temperature}
          value={draft.settings.temperature}
          min={0.2}
          max={1.3}
          step={0.05}
          format={(value) => value.toFixed(2)}
          oninput={(value) => {
            draft.settings.temperature = value;
            onChange();
          }}
        />
        <StudioSelect
          label={tf.workspace.maxTokens}
          value={draft.settings.maxTokens}
          options={tokenOptions}
          onchange={(value) => {
            draft.settings.maxTokens = Number(value) || 0;
            onChange();
          }}
        />
      </section>
    {/if}
  </div>
</aside>

<style>
  .rp-margin {
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-left: 1px solid var(--glass-border);
    background: color-mix(in srgb, var(--surface-glass-card) 22%, var(--bg-primary));
  }

  .rp-margin-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    scrollbar-gutter: stable;
    padding: 18px 18px 40px;
  }

  .rp-margin-section {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .rp-margin-section h3 {
    margin: 0;
    color: var(--text-primary);
    font-size: 12px;
    font-weight: 700;
    line-height: 1.3;
  }

  .rp-margin-stat {
    margin: 0;
    color: var(--text-primary);
    font-size: 12.5px;
    font-weight: 600;
  }

  .rp-margin-note {
    margin: 0;
    color: var(--text-muted);
    font-size: 11.5px;
    line-height: 1.5;
  }

  .rp-margin-generate {
    appearance: none;
    width: 100%;
    min-height: 34px;
    padding: 0 12px;
    border: 1px solid color-mix(in srgb, var(--accent) 32%, var(--glass-border));
    border-radius: var(--ui-radius-sm, 9px);
    background: color-mix(in srgb, var(--accent) 7%, transparent);
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: 11.5px;
    font-weight: 650;
    text-align: left;
    cursor: pointer;
  }

  .rp-margin-generate:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--accent) 55%, var(--glass-border));
    background: color-mix(in srgb, var(--accent) 11%, transparent);
  }

  .rp-margin-generate:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .rp-margin-generate:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .rp-margin-issues {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--glass-border);
  }

  .rp-margin-issue {
    appearance: none;
    display: grid;
    grid-template-columns: 6px minmax(0, 1fr) 14px;
    align-items: center;
    gap: 9px;
    width: 100%;
    padding: 9px 2px;
    border: 0;
    border-bottom: 1px solid var(--glass-border);
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-ui);
    font-size: 11.5px;
    line-height: 1.4;
    text-align: left;
    cursor: pointer;
  }

  .rp-margin-issue:hover {
    color: var(--text-primary);
  }

  .rp-margin-issue:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }

  .rp-margin-issue :global(svg) {
    width: 13px;
    height: 13px;
    color: var(--text-muted);
  }

  .rp-margin-issue-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--text-muted);
  }

  .rp-margin-issue-dot.is-warning {
    background: var(--warning);
  }

  .rp-margin-issue-dot.is-error {
    background: var(--danger);
  }

  .rp-margin-issue-label {
    min-width: 0;
  }

  @media (max-width: 1180px) {
    .rp-margin {
      display: none;
    }
  }
</style>
