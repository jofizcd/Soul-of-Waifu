<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudio, enAiStudio } from '../../../i18n/ai_studio';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';
  import type { StudioDraft } from '../../../aistudio/types';

  let {
    draft,
    onJump,
  }: {
    draft: StudioDraft;
    onJump: (sectionId: string) => void;
  } = $props();

  const t = $derived(i18n.pick(ruAiStudio, enAiStudio));
  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));

  function joinFacets(items: readonly string[]): string {
    if (items.length === 0) return tf.ribbon.empty;
    const visible = items.slice(0, 2).join(', ');
    return items.length > 2 ? `${visible} +${items.length - 2}` : visible;
  }

  function detailLabel(): string {
    if (draft.kind !== 'character') return '';
    if (draft.brief.detail === 'brief') return t.config.detailBrief;
    if (draft.brief.detail === 'rich') return t.config.detailRich;
    return t.config.detailStandard;
  }

  function difficultyLabel(): string {
    if (draft.kind !== 'stage') return '';
    if (draft.brief.difficulty === 'easy') return t.config.difficultyEasy;
    if (draft.brief.difficulty === 'hard') return t.config.difficultyHard;
    if (draft.brief.difficulty === 'deadly') return t.config.difficultyDeadly;
    return t.config.difficultyStandard;
  }

  const segments = $derived.by(() => {
    const linked = Number(Boolean(draft.context.lorebookKey)) + Number(Boolean(draft.context.characterKey));
    const output = draft.kind === 'character'
      ? `${detailLabel()} · ${draft.brief.greetingsCount}`
      : draft.kind === 'lorebook'
        ? `${t.config.entriesCount}: ${draft.brief.entriesCount}`
        : draft.brief.soloMode
          ? tf.ribbon.solo
          : tf.ribbon.party;
    const second = draft.kind === 'character'
      ? joinFacets(draft.brief.roles)
      : draft.kind === 'lorebook'
        ? joinFacets(draft.brief.categories)
        : difficultyLabel();
    return [
      { id: 'concept', label: tf.ribbon.concept, value: draft.brief.concept.trim() || tf.ribbon.empty, sectionId: 'brief-concept' },
      { id: 'genres', label: tf.ribbon.genres, value: joinFacets(draft.brief.genres), sectionId: 'brief-facets' },
      { id: 'second', label: draft.kind === 'character' ? tf.ribbon.roles : draft.kind === 'lorebook' ? t.config.loreCategories : t.config.difficulty, value: second, sectionId: 'brief-facets' },
      { id: 'tone', label: tf.ribbon.tone, value: draft.brief.tone || tf.ribbon.empty, sectionId: 'brief-context' },
      { id: 'context', label: tf.ribbon.context, value: linked > 0 ? String(linked) : tf.ribbon.empty, sectionId: 'brief-context' },
      { id: 'output', label: tf.ribbon.output, value: output, sectionId: 'brief-context' },
    ];
  });
</script>

<div class="rp-ribbon" aria-label={tf.workspace.brief}>
  {#each segments as segment (segment.id)}
    <button type="button" class="rp-ribbon-segment" onclick={() => onJump(segment.sectionId)}>
      <span class="rp-ribbon-label">{segment.label}</span>
      <span class="rp-ribbon-value" class:is-empty={segment.value === tf.ribbon.empty}>
        {segment.value}
      </span>
    </button>
  {/each}
</div>

<style>
  .rp-ribbon {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    gap: 0;
    padding: 0 24px;
    border-bottom: 1px solid var(--glass-border);
    background: color-mix(in srgb, var(--surface-glass-card) 28%, var(--bg-primary));
    flex: none;
  }

  .rp-ribbon-segment {
    appearance: none;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    max-width: 240px;
    padding: 8px 14px;
    border: 0;
    border-right: 1px solid var(--glass-border);
    background: transparent;
    color: inherit;
    font-family: var(--font-ui);
    text-align: left;
    cursor: pointer;
  }

  .rp-ribbon-segment:first-child {
    padding-left: 0;
  }

  .rp-ribbon-segment:last-child {
    border-right: 0;
  }

  .rp-ribbon-segment:hover {
    background: color-mix(in srgb, var(--surface-glass-hover) 34%, transparent);
  }

  .rp-ribbon-segment:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }

  .rp-ribbon-label {
    color: var(--text-muted);
    font-size: 9.5px;
    font-weight: 650;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .rp-ribbon-value {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-secondary);
    font-size: 11.5px;
    line-height: 1.4;
  }

  .rp-ribbon-value.is-empty {
    color: var(--text-muted);
  }

  @media (max-width: 760px) {
    .rp-ribbon {
      padding: 0 16px;
    }

    .rp-ribbon-segment {
      flex: 1 1 140px;
      padding: 8px 10px;
    }
  }
</style>
