<script lang="ts">
  import { onMount } from 'svelte';
  import { Copy, X } from 'lucide-svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudio, enAiStudio } from '../../../i18n/ai_studio';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';
  import { tokenStore } from '../../../stores/tokens.svelte';
  import { sow_toast } from '../../../stores/toast.svelte';
  import type { StudioActivityTab } from '../../../aistudio/store.svelte';
  import StudioTabs from './fields/StudioTabs.svelte';
  import StudioButton from './fields/StudioButton.svelte';
  import StudioIconButton from './fields/StudioIconButton.svelte';

  let {
    tab,
    text,
    thought,
    error,
    parseError,
    usage,
    elapsed,
    generating,
    onTab,
    onClose,
    onStop,
    onRepair,
    onManualApply,
  }: {
    tab: StudioActivityTab;
    text: string;
    thought: string;
    error: string;
    parseError: string;
    usage: { output: number; speed: number; server: boolean } | null;
    elapsed: number;
    generating: boolean;
    onTab: (tab: StudioActivityTab) => void;
    onClose: () => void;
    onStop: () => void;
    onRepair: () => void;
    onManualApply: (raw: string) => Promise<boolean>;
  } = $props();

  const t = $derived(i18n.pick(ruAiStudio, enAiStudio));
  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));
  const tabOptions = $derived([
    { value: 'progress', label: tf.activity.progress },
    { value: 'thought', label: tf.activity.thought },
    { value: 'raw', label: tf.activity.raw },
  ]);
  const tokens = $derived(usage?.output ?? tokenStore.heuristic(`${text}\n${thought}`));
  const speed = $derived(usage ? usage.speed.toFixed(1) : elapsed > 0 ? (tokens / elapsed).toFixed(1) : '0.0');
  const elapsedLabel = $derived(
    `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`,
  );

  let manualOpen = $state(false);
  let manualText = $state('');
  let applying = $state(false);

  $effect(() => {
    if (parseError && !manualOpen) manualText = parseError;
  });

  function copyRaw(): void {
    const value = parseError || text;
    if (!value) return;
    void navigator.clipboard.writeText(value);
    sow_toast(t.streaming.rawCopied, t.title, 'success');
  }

  async function applyManual(): Promise<void> {
    if (!manualText.trim() || applying) return;
    applying = true;
    try {
      const applied = await onManualApply(manualText);
      if (applied) {
        manualOpen = false;
        manualText = '';
      }
    } finally {
      applying = false;
    }
  }

  onMount(() => {
    if (parseError) manualText = parseError;
  });
</script>

<section class="rp-activity" aria-label={tf.activity.title}>
  <header class="rp-activity-head">
    <div class="rp-activity-title">
      <span>{tf.activity.title}</span>
      {#if generating}
        <span class="rp-activity-meta">{elapsedLabel} · {usage ? '' : '≈'}{tokens.toLocaleString()} {tf.status.tokens} · {usage?.server ? '' : '≈'}{speed} tok/s</span>
      {/if}
    </div>
    <div class="rp-activity-actions">
      {#if generating}
        <StudioButton size="sm" variant="secondary" onclick={onStop}>{t.toolbar.cancel}</StudioButton>
      {/if}
      <StudioIconButton label={tf.activity.close} size="sm" onclick={onClose}>
        <X />
      </StudioIconButton>
    </div>
  </header>

  <div class="rp-activity-tabs">
    <StudioTabs
      value={tab}
      options={tabOptions}
      ariaLabel={tf.activity.title}
      onchange={(value) => onTab(value as StudioActivityTab)}
    />
  </div>

  <div class="rp-activity-body">
    {#if error}<p class="rp-activity-error rp-activity-error-body">{error}</p>{/if}
    {#if tab === 'progress'}
      {#if generating}
        <p class="rp-activity-copy">{t.streaming.title} · {t.streaming.elapsed}: {elapsedLabel}</p>
        <p class="rp-activity-copy">{t.streaming.liveTokens}: {usage ? '' : '≈'}{tokens.toLocaleString()}</p>
      {:else if !error}
        <p class="rp-activity-empty">{tf.activity.empty}</p>
      {/if}
    {:else if tab === 'thought'}
      {#if thought}
        <pre class="rp-activity-pre">{thought}</pre>
      {:else}
        <p class="rp-activity-empty">{tf.activity.empty}</p>
      {/if}
    {:else}
      <div class="rp-activity-raw-actions">
        <StudioButton size="sm" variant="ghost" disabled={!parseError && !text} onclick={copyRaw}>
          {t.streaming.copyRaw}
        </StudioButton>
        {#if parseError}
          <StudioButton size="sm" variant="secondary" onclick={onRepair}>{t.streaming.tryRepair}</StudioButton>
          <StudioButton size="sm" variant="secondary" onclick={() => (manualOpen = !manualOpen)}>
            {manualOpen ? t.streaming.cancelManualEdit : t.streaming.manualEdit}
          </StudioButton>
        {/if}
      </div>
      {#if manualOpen}
        <textarea
          class="rp-activity-manual"
          bind:value={manualText}
          spellcheck="false"
          aria-label={t.streaming.manualEdit}
        ></textarea>
        <div class="rp-activity-manual-actions">
          <StudioButton size="sm" variant="secondary" onclick={() => (manualOpen = false)}>
            {t.streaming.cancelManualEdit}
          </StudioButton>
          <StudioButton size="sm" variant="primary" disabled={applying || !manualText.trim()} onclick={() => void applyManual()}>
            {t.streaming.applyManualEdit}
          </StudioButton>
        </div>
      {:else}
        <pre class="rp-activity-pre">{parseError || text || tf.activity.empty}</pre>
      {/if}
    {/if}
  </div>
</section>

<style>
  .rp-activity {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: min(340px, 42vh);
    border-top: 1px solid var(--glass-border);
    background: color-mix(in srgb, var(--surface-glass-card) 32%, var(--bg-primary));
    flex: none;
  }

  .rp-activity-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 10px 14px 8px 24px;
    flex: none;
  }

  .rp-activity-title {
    display: flex;
    align-items: baseline;
    gap: 10px;
    min-width: 0;
    color: var(--text-primary);
    font-size: 12px;
    font-weight: 700;
  }

  .rp-activity-meta,
  .rp-activity-error {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 500;
    white-space: nowrap;
  }

  .rp-activity-error {
    color: var(--danger);
    font-family: var(--font-ui);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .rp-activity-error-body {
    margin: 0;
    font-size: 11.5px;
    line-height: 1.5;
    white-space: normal;
  }

  .rp-activity-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: none;
  }

  .rp-activity-tabs {
    padding: 0 24px;
    flex: none;
  }

  .rp-activity-tabs :global(.studio-tabs) {
    border-bottom: 1px solid var(--glass-border);
  }

  .rp-activity-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    scrollbar-gutter: stable;
    padding: 12px 24px 18px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .rp-activity-copy {
    margin: 0;
    color: var(--text-secondary);
    font-size: 12px;
    line-height: 1.5;
  }

  .rp-activity-empty {
    margin: 0;
    color: var(--text-muted);
    font-size: 11.5px;
  }

  .rp-activity-pre {
    margin: 0;
    max-width: 980px;
    color: var(--text-secondary);
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.55;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .rp-activity-raw-actions,
  .rp-activity-manual-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .rp-activity-manual {
    width: 100%;
    min-height: 140px;
    padding: 10px 12px;
    border: 1px solid var(--glass-border);
    border-radius: var(--ui-radius-sm, 9px);
    background: var(--bg-primary);
    color: var(--text-primary);
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.55;
    resize: vertical;
    outline: none;
  }

  .rp-activity-manual:focus {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 18%, transparent);
  }

  .rp-activity-manual-actions {
    justify-content: flex-end;
  }

  @media (max-width: 640px) {
    .rp-activity-head,
    .rp-activity-tabs,
    .rp-activity-body {
      padding-left: 12px;
      padding-right: 12px;
    }
  }
</style>
