<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';
  import { tokenStore } from '../../../stores/tokens.svelte';
  import type { StudioDraft } from '../../../aistudio/types';

  let {
    draft,
    generating,
    elapsed,
    activityOpen,
    issueCount = 0,
    onActivity,
    onReview,
  }: {
    draft: StudioDraft;
    generating: boolean;
    elapsed: number;
    activityOpen: boolean;
    issueCount?: number;
    onActivity: () => void;
    onReview: () => void;
  } = $props();

  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));

  const tokenSource = $derived.by(() => {
    if (draft.kind === 'character') {
      const data = draft.data;
      return [
        data.name,
        data.description,
        data.personality,
        data.scenario,
        data.first_message,
        data.alternate_greetings.join('\n'),
        data.example_messages,
      ].join('\n');
    }
    if (draft.kind === 'lorebook') {
      return draft.data.entries.map((entry) => entry.content).join('\n');
    }
    return `${draft.data.title}\n${draft.data.description}\n${draft.data.gmNarration}`;
  });
  const tokenCount = $derived(tokenStore.count(tokenSource));
  const tokenApproximate = $derived(tokenStore.approximate(tokenSource));

  const elapsedLabel = $derived(
    `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`,
  );
</script>

<footer class="rp-status">
  <div class="rp-status-left">
    <span class="rp-status-provider">{draft.settings.provider || '—'}</span>
    {#if generating}
      <span class="rp-status-divider" aria-hidden="true"></span>
      <span class="rp-status-mono">{elapsedLabel}</span>
    {/if}
    <span class="rp-status-divider" aria-hidden="true"></span>
    <span class="rp-status-mono" title={tokenApproximate ? i18n.t.common.approxHint : undefined}>{tokenApproximate ? '≈' : ''}{tokenCount.toLocaleString()} {tf.status.tokens}</span>
  </div>
  <div class="rp-status-right">
    <button
      type="button"
      class="rp-status-btn"
      class:is-active={activityOpen}
      onclick={onActivity}
    >
      {tf.status.activity}
    </button>
    <button type="button" class="rp-status-btn" onclick={onReview}>
      {tf.workspace.assist}
      {#if issueCount > 0}<span class="rp-status-count">{issueCount}</span>{/if}
    </button>
  </div>
</footer>

<style>
  .rp-status {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 44px;
    padding: 0 16px 0 24px;
    border-top: 1px solid var(--glass-border);
    background: var(--bg-primary);
    flex: none;
  }

  .rp-status-left,
  .rp-status-right {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .rp-status-provider {
    max-width: 240px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-secondary);
    font-size: 11px;
    font-weight: 600;
  }

  .rp-status-divider {
    width: 1px;
    height: 10px;
    background: var(--glass-border);
    flex: none;
  }

  .rp-status-mono {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .rp-status-btn {
    appearance: none;
    height: 28px;
    padding: 0 9px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm, 9px);
    background: transparent;
    color: var(--text-muted);
    font-family: var(--font-ui);
    font-size: 10.5px;
    font-weight: 650;
    cursor: pointer;
  }

  .rp-status-btn:hover,
  .rp-status-btn.is-active {
    background: color-mix(in srgb, var(--surface-glass-hover) 48%, transparent);
    color: var(--text-primary);
  }

  .rp-status-btn:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .rp-status-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 16px;
    height: 16px;
    margin-left: 5px;
    padding: 0 4px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--warning) 20%, transparent);
    color: var(--warning);
    font-family: var(--font-mono);
    font-size: 9px;
    line-height: 1;
    vertical-align: 1px;
  }

  @media (max-width: 640px) {
    .rp-status {
      padding: 0 12px;
    }

    .rp-status-provider {
      max-width: 120px;
    }
  }
</style>
