<script lang="ts">
  import type { Snippet } from 'svelte';
  import { i18n } from '../../../../i18n/translations.svelte';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../../i18n/ai_studio_folio';

  let {
    id = '',
    index = '',
    title,
    description = '',
    statusLabel = '',
    statusTone = 'muted',
    onGenerate,
    generating = false,
    children,
    actions,
  }: {
    id?: string;
    index?: string | number;
    title: string;
    description?: string;
    statusLabel?: string;
    statusTone?: 'muted' | 'accent' | 'danger';
    onGenerate?: () => void;
    generating?: boolean;
    children?: Snippet;
    actions?: Snippet;
  } = $props();

  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));
</script>

<section {id} class="studio-section">
  <div class="studio-section-index" aria-hidden="true">{index}</div>
  <div class="studio-section-main">
    <header class="studio-section-head">
      <div class="studio-section-title-block">
        <h2 class="studio-section-title">{title}</h2>
        {#if description}<p class="studio-section-description">{description}</p>{/if}
      </div>
      <div class="studio-section-tools">
        {#if statusLabel}
          <span class="studio-section-status tone-{statusTone}">{statusLabel}</span>
        {/if}
        {@render actions?.()}
        {#if onGenerate}
          <button
            type="button"
            class="studio-section-generate"
            class:is-busy={generating}
            disabled={generating}
            onclick={onGenerate}
          >
            {generating ? tf.workspace.generatingSection : tf.workspace.generateSection}
          </button>
        {/if}
      </div>
    </header>
    <div class="studio-section-body">
      {@render children?.()}
    </div>
  </div>
</section>

<style>
  .studio-section {
    display: grid;
    grid-template-columns: 34px minmax(0, 1fr);
    gap: 14px;
    padding: 18px;
    border: 1px solid color-mix(in srgb, var(--glass-border-strong) 62%, transparent);
    border-radius: var(--ui-radius, 14px);
    background: color-mix(in srgb, var(--surface-glass-hover) 11%, var(--bg-primary));
  }

  .studio-section-index {
    color: var(--accent-bright, var(--accent));
    font-family: var(--font-mono);
    font-size: 11px;
    line-height: 1.45;
    padding-top: 3px;
    font-variant-numeric: tabular-nums;
  }

  .studio-section-main {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .studio-section-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    min-width: 0;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--glass-border);
  }

  .studio-section-title-block {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .studio-section-title {
    margin: 0;
    color: var(--text-primary);
    font-size: 15px;
    font-weight: 700;
    line-height: 1.25;
    letter-spacing: -0.01em;
  }

  .studio-section-description {
    margin: 0;
    color: var(--text-muted);
    font-size: 11.5px;
    line-height: 1.5;
  }

  .studio-section-tools {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
  }

  .studio-section-status {
    font-size: 10.5px;
    font-weight: 650;
    letter-spacing: 0.02em;
    white-space: nowrap;
  }

  .studio-section-status.tone-muted {
    color: var(--text-muted);
  }

  .studio-section-status.tone-accent {
    color: var(--accent-bright, var(--accent));
  }

  .studio-section-status.tone-danger {
    color: var(--danger);
  }

  .studio-section-generate {
    appearance: none;
    padding: 3px 0;
    border: 0;
    background: transparent;
    color: var(--text-muted);
    font-family: var(--font-ui);
    font-size: 10.5px;
    font-weight: 650;
    white-space: nowrap;
    cursor: pointer;
  }

  .studio-section-generate:hover:not(:disabled) {
    color: var(--accent-bright, var(--accent));
  }

  .studio-section-generate:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .studio-section-generate:disabled,
  .studio-section-generate.is-busy {
    color: var(--text-muted);
    cursor: wait;
    opacity: 0.7;
  }

  .studio-section-body {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  @media (max-width: 760px) {
    .studio-section {
      grid-template-columns: 1fr;
      gap: 8px;
      padding: 14px;
    }

    .studio-section-index {
      padding-top: 0;
    }

    .studio-section-head {
      flex-direction: column;
      gap: 8px;
    }

    .studio-section-tools {
      flex-wrap: wrap;
    }
  }
</style>
