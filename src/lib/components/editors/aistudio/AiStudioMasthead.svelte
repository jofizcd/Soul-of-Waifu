<script lang="ts">
  import { ArrowLeft, Command, Download, ExternalLink, History, PanelLeft, PanelRight, Play, Save, Square } from 'lucide-svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudio, enAiStudio } from '../../../i18n/ai_studio';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';
  import type { StudioDraft, StudioPhase } from '../../../aistudio/types';
  import type { StudioSaveState } from '../../../aistudio/store.svelte';
  import { tooltip } from '../../../utils/tooltip';
  import StudioTabs from './fields/StudioTabs.svelte';

  let {
    draft,
    saveState,
    phase,
    generating = false,
    saving = false,
    onBack,
    onPhaseChange,
    onChange,
    onGenerate,
    onStop,
    onSave,
    onExport,
    onHistory,
    onOpenEditor,
    onCommand,
    onToggleContents,
    onToggleMargin,
  }: {
    draft: StudioDraft;
    saveState: StudioSaveState;
    phase: StudioPhase;
    generating?: boolean;
    saving?: boolean;
    onBack: () => void;
    onPhaseChange: (phase: StudioPhase) => void;
    onChange: () => void;
    onGenerate: () => void;
    onStop: () => void;
    onSave: () => void;
    onExport: () => void;
    onHistory: () => void;
    onOpenEditor: () => void;
    onCommand: () => void;
    onToggleContents: () => void;
    onToggleMargin: () => void;
  } = $props();

  const t = $derived(i18n.pick(ruAiStudio, enAiStudio));
  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));
  const typeLabel = $derived(t.modes[draft.kind]);
  const saveLabel = $derived(
    saveState === 'saving'
      ? tf.workspace.saving
      : saveState === 'error'
        ? tf.workspace.saveError
        : tf.workspace.saved,
  );
  const phaseOptions = $derived([
    { value: 'brief', label: tf.workspace.brief },
    { value: 'draft', label: tf.workspace.draft },
  ]);
</script>

<header class="h-14 border-b border-[var(--glass-border)] bg-[var(--surface-glass)] backdrop-blur-xl px-4 flex items-center justify-between shrink-0 z-20 shadow-md gap-3">
  <div class="flex items-center gap-3 min-w-0">
    <button
      type="button"
      onclick={onBack}
      class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/80 hover:text-white flex items-center gap-2 transition-all cursor-pointer shrink-0"
      use:tooltip={{ text: tf.workspace.backToDesk, position: 'bottom' }}
    >
      <ArrowLeft class="w-4 h-4 text-[var(--accent)]" />
      <span class="hidden sm:inline">{tf.workspace.backToDesk}</span>
    </button>
    <div class="h-5 w-px bg-white/10 hidden sm:block shrink-0"></div>
    <div class="min-w-0">
      <input
        class="rp-title-input"
        value={draft.title}
        placeholder={tf.workspace.untitled}
        aria-label={tf.workspace.untitled}
        oninput={(event) => {
          draft.title = (event.currentTarget as HTMLInputElement).value;
          onChange();
        }}
      />
      <div class="rp-masthead-meta">
        <span>{typeLabel}</span>
        <span class="rp-meta-divider" aria-hidden="true"></span>
        <span class:is-error={saveState === 'error'}>{saveLabel}</span>
      </div>
    </div>
  </div>
  <div class="rp-masthead-phase shrink-0">
    <StudioTabs
      value={phase}
      options={phaseOptions}
      ariaLabel={tf.workspace.brief}
      onchange={(value) => onPhaseChange(value as StudioPhase)}
    />
  </div>
  <div class="flex items-center gap-2 shrink-0">
    <button
      type="button"
      class="rp-masthead-icon rp-contents-toggle"
      onclick={onToggleContents}
      use:tooltip={{ text: tf.workspace.contents, position: 'bottom' }}
      aria-label={tf.workspace.contents}
    >
      <PanelLeft class="w-4 h-4" />
    </button>
    <button
      type="button"
      class="rp-masthead-icon rp-margin-toggle"
      onclick={onToggleMargin}
      use:tooltip={{ text: tf.workspace.margin, position: 'bottom' }}
      aria-label={tf.workspace.margin}
    >
      <PanelRight class="w-4 h-4" />
    </button>
    <button
      type="button"
      class="rp-masthead-icon rp-command-toggle"
      onclick={onCommand}
      use:tooltip={{ text: `${tf.command.title} · ${tf.command.hintCommand}`, position: 'bottom' }}
      aria-label={tf.command.title}
    >
      <Command class="w-4 h-4" />
    </button>
    <button
      type="button"
      onclick={onHistory}
      class="h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-white/70 hover:text-white flex items-center justify-center transition-all cursor-pointer"
      use:tooltip={{ text: tf.workspace.history, position: 'bottom' }}
      aria-label={tf.workspace.history}
    >
      <History class="w-4 h-4" />
    </button>
    {#if phase === 'draft'}
      <button
        type="button"
        disabled={saving}
        onclick={onOpenEditor}
        class="h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-white/70 hover:text-white flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        use:tooltip={{ text: t.toolbar.openInEditor, position: 'bottom' }}
        aria-label={t.toolbar.openInEditor}
      >
        <ExternalLink class="w-4 h-4" />
      </button>
      <button
        type="button"
        disabled={saving}
        onclick={onSave}
        class="h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-white/70 hover:text-white flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        use:tooltip={{ text: t.toolbar.saveToDb, position: 'bottom' }}
        aria-label={t.toolbar.saveToDb}
      >
        <Save class="w-4 h-4" />
      </button>
      <button
        type="button"
        disabled={saving}
        onclick={onExport}
        class="h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-white/70 hover:text-white flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        use:tooltip={{ text: t.toolbar.export, position: 'bottom' }}
        aria-label={t.toolbar.export}
      >
        <Download class="w-4 h-4" />
      </button>
    {/if}
    <button
      type="button"
      onclick={() => (generating ? onStop() : onGenerate())}
      class="h-9 px-4 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shrink-0 {generating
        ? 'bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white'
        : 'bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)]'}"
      use:tooltip={{ text: generating ? t.toolbar.cancel : t.toolbar.generate, position: 'bottom' }}
    >
      {#if generating}
        <Square class="w-3.5 h-3.5" />
      {:else}
        <Play class="w-3.5 h-3.5" />
      {/if}
      <span>{generating ? t.toolbar.cancel : t.toolbar.generate}</span>
    </button>
  </div>
</header>

<style>
  .rp-title-input {
    width: clamp(10rem, 24vw, 26rem);
    max-width: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: 14px;
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: -0.01em;
    outline: none;
  }

  .rp-title-input::placeholder {
    color: var(--text-muted);
  }

  .rp-title-input:focus-visible {
    outline: 1px solid var(--accent);
    outline-offset: 3px;
  }

  .rp-masthead-meta {
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--text-muted);
    font-size: 11px;
    font-weight: 500;
    line-height: 1.4;
    white-space: nowrap;
  }

  .rp-masthead-meta .is-error {
    color: var(--danger);
  }

  .rp-meta-divider {
    width: 1px;
    height: 10px;
    background: var(--glass-border);
  }

  .rp-masthead-phase {
    height: 100%;
    display: flex;
    align-items: flex-end;
  }

  .rp-masthead-phase :global(.studio-tabs) {
    border-bottom: 0;
    height: 100%;
    align-items: flex-end;
  }

  .rp-masthead-phase :global(.studio-tab) {
    min-height: 36px;
  }

  .rp-masthead-icon {
    display: none;
    width: 36px;
    height: 36px;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.04);
    color: rgba(255, 255, 255, 0.7);
    cursor: pointer;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      color 140ms ease;
  }

  .rp-masthead-icon:hover {
    border-color: rgba(255, 255, 255, 0.25);
    background: rgba(255, 255, 255, 0.09);
    color: #fff;
  }

  .rp-masthead-icon:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .rp-masthead-icon:global(.is-visible),
  .rp-command-toggle {
    display: inline-flex;
  }

  @media (max-width: 1180px) {
    .rp-margin-toggle {
      display: inline-flex;
    }
  }

  @media (max-width: 1100px) {
    .rp-contents-toggle {
      display: inline-flex;
    }
  }

  @media (max-width: 640px) {
    .rp-masthead-phase {
      display: none;
    }
  }
</style>
