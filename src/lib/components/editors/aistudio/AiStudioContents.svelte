<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';

  let {
    sections,
    active = '',
    onPick,
  }: {
    sections: Array<{ id: string; title: string }>;
    active?: string;
    onPick: (id: string) => void;
  } = $props();

  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));
</script>

<nav class="rp-contents" aria-label={tf.workspace.contents}>
  <p class="rp-contents-title">{tf.workspace.contents}</p>
  <div class="rp-contents-list">
    {#each sections as section, index (section.id)}
      <button
        type="button"
        class="rp-contents-item"
        class:is-active={section.id === active}
        aria-current={section.id === active ? 'true' : undefined}
        onclick={() => onPick(section.id)}
      >
        <span class="rp-contents-index">{String(index + 1).padStart(2, '0')}</span>
        <span class="rp-contents-label">{section.title}</span>
      </button>
    {/each}
  </div>
</nav>

<style>
  .rp-contents {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 22px 16px 24px 24px;
    border-right: 1px solid var(--glass-border);
    overflow-y: auto;
    scrollbar-gutter: stable;
  }

  .rp-contents-title {
    margin: 0;
    color: var(--text-muted);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .rp-contents-list {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .rp-contents-item {
    appearance: none;
    display: flex;
    align-items: baseline;
    gap: 9px;
    width: 100%;
    padding: 7px 8px 7px 0;
    border: 0;
    border-left: 1px solid transparent;
    background: transparent;
    color: var(--text-muted);
    font-family: var(--font-ui);
    font-size: 12px;
    line-height: 1.35;
    text-align: left;
    cursor: pointer;
  }

  .rp-contents-item:hover {
    color: var(--text-primary);
  }

  .rp-contents-item.is-active {
    border-left-color: var(--accent);
    padding-left: 9px;
    color: var(--text-primary);
  }

  .rp-contents-item:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }

  .rp-contents-index {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-variant-numeric: tabular-nums;
  }

  .rp-contents-item.is-active .rp-contents-index {
    color: var(--accent-bright, var(--accent));
  }

  .rp-contents-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 1100px) {
    .rp-contents {
      display: none;
    }
  }
</style>
