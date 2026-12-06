<script lang="ts">
  import { X } from 'lucide-svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';
  import type { StudioVersion } from '../../../aistudio/types';
  import StudioButton from './fields/StudioButton.svelte';
  import StudioIconButton from './fields/StudioIconButton.svelte';

  let {
    open,
    versions,
    onClose,
    onCreate,
    onRestore,
  }: {
    open: boolean;
    versions: StudioVersion[];
    onClose: () => void;
    onCreate: () => void;
    onRestore: (version: StudioVersion) => void;
  } = $props();

  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));

  function formatDate(value: string): string {
    try {
      return new Date(value).toLocaleString(i18n.localeCode === 'ru' ? 'ru-RU' : 'en-US', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return value;
    }
  }

  $effect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  });
</script>

{#if open}
  <div class="rp-version-scrim" role="presentation" onclick={onClose}></div>
  <div class="rp-version-sheet" role="dialog" tabindex="-1" aria-modal="true" aria-label={tf.workspace.history}>
    <header class="rp-version-head">
      <h2>{tf.workspace.history}</h2>
      <StudioIconButton label={tf.activity.close} size="sm" onclick={onClose}>
        <X />
      </StudioIconButton>
    </header>
    <div class="rp-version-actions">
      <StudioButton size="sm" variant="secondary" onclick={onCreate}>
        {tf.workspace.historyCreate}
      </StudioButton>
    </div>
    <div class="rp-version-list">
      {#each versions as version (version.id)}
        <div class="rp-version-row">
          <div class="rp-version-copy">
            <span class="rp-version-label">{version.label}</span>
            <span class="rp-version-date">{formatDate(version.createdAt)}</span>
          </div>
          <StudioButton size="sm" variant="ghost" onclick={() => onRestore(version)}>
            {tf.workspace.historyRestore}
          </StudioButton>
        </div>
      {/each}
      {#if versions.length === 0}
        <p class="rp-version-empty">{tf.workspace.historyEmpty}</p>
      {/if}
    </div>
  </div>
{/if}

<style>
  .rp-version-scrim {
    position: fixed;
    inset: 0;
    z-index: 80;
    background: rgba(0, 0, 0, 0.42);
  }

  .rp-version-sheet {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 81;
    width: min(380px, 92vw);
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 18px;
    border-left: 1px solid var(--glass-border-strong, var(--glass-border));
    background: var(--bg-primary);
    box-shadow: var(--glass-shadow, 0 24px 60px rgba(0, 0, 0, 0.55));
  }

  .rp-version-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .rp-version-head h2 {
    margin: 0;
    color: var(--text-primary);
    font-size: 14px;
    font-weight: 700;
  }

  .rp-version-actions {
    display: flex;
    justify-content: flex-start;
  }

  .rp-version-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    scrollbar-gutter: stable;
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--glass-border);
  }

  .rp-version-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 2px;
    border-bottom: 1px solid var(--glass-border);
  }

  .rp-version-copy {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .rp-version-label {
    color: var(--text-primary);
    font-size: 12px;
    font-weight: 600;
  }

  .rp-version-date {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
  }

  .rp-version-empty {
    margin: 0;
    padding: 18px 0;
    color: var(--text-muted);
    font-size: 11.5px;
  }
</style>
