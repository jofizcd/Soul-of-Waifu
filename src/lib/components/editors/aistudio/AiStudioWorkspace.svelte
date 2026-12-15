<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { X } from 'lucide-svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudio, enAiStudio } from '../../../i18n/ai_studio';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';
  import { ruAiStudioStageDraft, enAiStudioStageDraft } from '../../../i18n/ai_studio_stage';
  import type { StudioDraft, StudioPhase } from '../../../aistudio/types';
  import type { StudioSaveState } from '../../../aistudio/store.svelte';
  import { aiStudioStore } from '../../../aistudio/store.svelte';
  import { missingStudioSections, type StudioSectionKey } from '../../../aistudio/sections';
  import { buildStudioSnapshot } from '../../../aistudio/provider';
  import { studioContextFor } from '../../../aistudio/context';
  import { saveCharacterDraft, saveLorebookDraft, saveStageDraft, saveStudioExport } from '../../../aistudio/actions';
  import { dialogStore } from '../../../stores/dialog.svelte';
  import { sow_toast } from '../../../stores/toast.svelte';
  import { nav } from '../../../stores/navigation.svelte';
  import { stageStore } from '../../../stores/stage.svelte';
  import AiStudioMasthead from './AiStudioMasthead.svelte';
  import AiStudioBriefRibbon from './AiStudioBriefRibbon.svelte';
  import AiStudioContents from './AiStudioContents.svelte';
  import AiStudioBriefForm from './AiStudioBriefForm.svelte';
  import AiStudioMargin from './AiStudioMargin.svelte';
  import CharacterDraft from './CharacterDraft.svelte';
  import LorebookDraft from './LorebookDraft.svelte';
  import StageDraft from './StageDraft.svelte';
  import AiStudioStatusLine from './AiStudioStatusLine.svelte';
  import AiStudioActivity from './AiStudioActivity.svelte';
  import AiStudioVersionSheet from './AiStudioVersionSheet.svelte';
  import AiStudioCommandPalette from './AiStudioCommandPalette.svelte';
  import StudioIconButton from './fields/StudioIconButton.svelte';

  interface CommandAction {
    id: string;
    label: string;
    hint?: string;
    disabled?: boolean;
    run: () => void;
  }

  let {
    draft,
    saveState,
    phase,
    onBack,
    onPhaseChange,
    onChange,
    onOpenCharacterEditor,
    onOpenLorebooksEditor,
  }: {
    draft: StudioDraft;
    saveState: StudioSaveState;
    phase: StudioPhase;
    onBack: () => void;
    onPhaseChange: (phase: StudioPhase) => void;
    onChange: () => void;
    onOpenCharacterEditor?: (name: string) => void;
    onOpenLorebooksEditor?: (name: string) => void;
  } = $props();

  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));
  const t = $derived(i18n.pick(ruAiStudio, enAiStudio));
  const stageT = $derived(i18n.pick(ruAiStudioStageDraft, enAiStudioStageDraft));
  let activeSection = $state('brief-concept');
  let generatingSection = $state<StudioSectionKey | null>(null);
  let generatingRemaining = $state(false);
  let commandOpen = $state(false);
  let contentsOpen = $state(false);
  let marginOpen = $state(false);
  let marginPanel: { showReview(): void };
  let marginDrawer: { showReview(): void } | undefined = $state();
  const missingSections = $derived(missingStudioSections(draft));

  const briefSections = $derived([
    { id: 'brief-concept', title: tf.workspace.sectionConcept },
    { id: 'brief-facets', title: tf.workspace.sectionFacets },
    { id: 'brief-details', title: tf.workspace.sectionDetails },
    { id: 'brief-context', title: tf.workspace.sectionContext },
  ]);
  const characterDraftSections = $derived([
    { id: 'draft-identity', title: tf.workspace.sectionIdentity },
    { id: 'draft-voice', title: tf.workspace.sectionVoice },
    { id: 'draft-opening', title: tf.workspace.sectionOpening },
    { id: 'draft-examples', title: tf.workspace.sectionExamples },
    { id: 'draft-output', title: tf.workspace.sectionOutput },
  ]);
  const draftSections = $derived(
    draft.kind === 'character'
      ? characterDraftSections
      : draft.kind === 'lorebook'
        ? [
            { id: 'draft-book', title: tf.workspace.sectionBook },
            { id: 'draft-coverage', title: tf.workspace.sectionCoverage },
            { id: 'draft-entries', title: tf.workspace.sectionEntries },
          ]
        : [
            { id: 'draft-premise', title: stageT.sections.premise },
            { id: 'draft-rules', title: stageT.sections.rules },
            { id: 'draft-cast', title: stageT.sections.cast },
            { id: 'draft-factions', title: stageT.sections.factions },
            { id: 'draft-locations', title: stageT.sections.locations },
            { id: 'draft-abilities', title: stageT.sections.abilities },
            { id: 'draft-clocks', title: stageT.sections.clocks },
            { id: 'draft-quests', title: stageT.sections.quests },
            { id: 'draft-choices', title: stageT.sections.choices },
            { id: 'draft-resources', title: stageT.sections.resources },
          ],
  );
  const sections = $derived(phase === 'brief' ? briefSections : draftSections);

  function jumpTo(sectionId: string, highlight = false): void {
    activeSection = sectionId;
    const element = document.getElementById(sectionId);
    if (!element) return;
    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (highlight) {
      element.classList.add('is-review-target');
      window.setTimeout(() => element.classList.remove('is-review-target'), 1600);
    }
  }

  async function revealSection(sectionId: string): Promise<void> {
    const nextPhase: StudioPhase = sectionId.startsWith('brief-') ? 'brief' : 'draft';
    if (phase !== nextPhase) {
      changePhase(nextPhase);
      await tick();
    }
    jumpTo(sectionId, true);
  }

  function changePhase(next: StudioPhase): void {
    contentsOpen = false;
    activeSection = next === 'brief'
      ? 'brief-concept'
      : draft.kind === 'character'
        ? 'draft-identity'
        : draft.kind === 'lorebook'
          ? 'draft-book'
          : 'draft-premise';
    onPhaseChange(next);
  }

  function toggleContents(): void {
    contentsOpen = !contentsOpen;
    if (contentsOpen) marginOpen = false;
  }

  function toggleMargin(): void {
    marginOpen = !marginOpen;
    if (marginOpen) contentsOpen = false;
  }

  function openCommand(): void {
    commandOpen = true;
  }

  function hasData(): boolean {
    if (draft.kind === 'character') {
      return Boolean(
        draft.data.name.trim()
        || draft.data.description.trim()
        || draft.data.first_message.trim()
        || draft.data.alternate_greetings.length,
      );
    }
    if (draft.kind === 'lorebook') {
      return Boolean(draft.data.bookName.trim() || draft.data.entries.length);
    }
    return Boolean(draft.data.title.trim() || draft.data.description.trim() || draft.data.gmNarration.trim());
  }

  async function generate(): Promise<void> {
    if (aiStudioStore.generating) return;
    if (!draft.brief.concept.trim()) {
      sow_toast(t.toasts.fillConcept, t.title, 'warning');
      return;
    }
    if (hasData()) {
      const ok = await dialogStore.confirm(
        t.toasts.replaceDraftTitle,
        t.toasts.replaceDraftMessage,
        t.toasts.replaceDraftConfirm,
        t.toasts.replaceDraftCancel,
        true,
      );
      if (!ok) return;
    }
    const snapshot = buildStudioSnapshot(draft.settings.provider || undefined);
    await aiStudioStore.generate({
      lang: i18n.localeCode === 'ru' ? 'ru' : 'en',
      snapshot,
      context: studioContextFor(draft),
      versionLabel: tf.workspace.generatedVersion,
      preserveDraft: hasData(),
      maxTokens: draft.settings.maxTokens,
    });
  }

  async function generateSection(section: StudioSectionKey): Promise<void> {
    if (aiStudioStore.generating) return;
    if (!draft.brief.concept.trim() && !hasData()) {
      sow_toast(t.toasts.fillConcept, t.title, 'warning');
      return;
    }
    generatingSection = section;
    try {
      const snapshot = buildStudioSnapshot(draft.settings.provider || undefined);
      await aiStudioStore.generate({
        lang: i18n.localeCode === 'ru' ? 'ru' : 'en',
        snapshot,
        context: studioContextFor(draft),
        versionLabel: tf.workspace.generatedSectionVersion,
        maxTokens: draft.settings.maxTokens,
        merge: { sections: [section] },
      });
    } finally {
      generatingSection = null;
    }
  }

  async function generateRemaining(): Promise<void> {
    if (aiStudioStore.generating) return;
    if (missingSections.length === 0) {
      sow_toast(tf.workspace.nothingToGenerate, t.title, 'info', 2500);
      return;
    }
    if (!draft.brief.concept.trim() && !hasData()) {
      sow_toast(t.toasts.fillConcept, t.title, 'warning');
      return;
    }
    generatingRemaining = true;
    try {
      const snapshot = buildStudioSnapshot(draft.settings.provider || undefined);
      await aiStudioStore.generate({
        lang: i18n.localeCode === 'ru' ? 'ru' : 'en',
        snapshot,
        context: studioContextFor(draft),
        versionLabel: tf.workspace.generatedRemainingVersion,
        maxTokens: draft.settings.maxTokens,
        merge: { sections: missingSections, onlyEmpty: true },
      });
    } finally {
      generatingRemaining = false;
    }
  }

  function stop(): void {
    aiStudioStore.stopGeneration();
  }

  function toggleActivity(): void {
    if (aiStudioStore.activityOpen) aiStudioStore.closeActivity();
    else aiStudioStore.openActivity(aiStudioStore.activityTab);
  }

  async function review(): Promise<void> {
    if (window.matchMedia('(max-width: 1180px)').matches) {
      contentsOpen = false;
      marginOpen = true;
      await tick();
    }
    (marginDrawer ?? marginPanel)?.showReview();
  }

  async function applyManual(raw: string): Promise<boolean> {
    return aiStudioStore.applyManualJson(raw, tf.workspace.manualVersion);
  }

  let saving = $state(false);
  let historyOpen = $state(false);

  async function saveToLibrary(): Promise<string | null> {
    if (saving) return null;
    saving = true;
    try {
      if (draft.kind === 'character') {
        const shard = await saveCharacterDraft(draft);
        const savedName = shard.character_name || draft.data.name || tf.workspace.untitled;
        if (!draft.title.trim()) draft.title = savedName;
        onChange();
        await aiStudioStore.flush();
        sow_toast(t.toasts.savedChar.replace('{name}', savedName), t.title, 'success', 3000);
        return savedName;
      }
      if (draft.kind === 'lorebook') {
        const savedName = await saveLorebookDraft(draft);
        if (!draft.title.trim()) draft.title = savedName;
        onChange();
        await aiStudioStore.flush();
        sow_toast(t.toasts.savedLore.replace('{name}', savedName), t.title, 'success', 3000);
        return savedName;
      }
      const scene = saveStageDraft(draft);
      if (!draft.title.trim()) draft.title = scene.title;
      onChange();
      await aiStudioStore.flush();
      sow_toast(t.toasts.savedStage.replace('{name}', scene.title), t.title, 'success', 3000);
      return scene.title;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      sow_toast(t.toasts.genError.replace('{error}', message), t.title, 'error', 4000);
      return null;
    } finally {
      saving = false;
    }
  }

  async function openInEditor(): Promise<void> {
    if (saving) return;
    const savedName = await saveToLibrary();
    if (!savedName) return;
    if (draft.kind === 'character') {
      if (onOpenCharacterEditor) onOpenCharacterEditor(savedName);
      else nav.openCharacterEditor(savedName);
    } else if (draft.kind === 'lorebook') {
      if (onOpenLorebooksEditor) onOpenLorebooksEditor(savedName);
      else nav.openLorebookEditor(savedName);
    } else if (draft.savedId) {
      stageStore.editingSceneId = draft.savedId;
      stageStore.viewMode = 'editor';
      nav.setTab('stage');
    }
  }

  async function openHistory(): Promise<void> {
    await aiStudioStore.loadVersions();
    historyOpen = true;
  }

  async function restoreVersion(version: Parameters<typeof aiStudioStore.restoreVersion>[0]): Promise<void> {
    await aiStudioStore.createVersion(tf.workspace.manualVersion);
    const restored = await aiStudioStore.restoreVersion(version);
    if (restored) {
      sow_toast(tf.workspace.historyRestored, t.title, 'success', 2500);
      historyOpen = false;
    }
  }

  async function exportDraft(): Promise<void> {
    if (saving) return;
    saving = true;
    try {
      const saved = await saveStudioExport(draft, t.toolbar.export);
      if (saved) {
        sow_toast(t.toolbar.exportedToast.replace('{file}', saved), t.title, 'success');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      sow_toast(t.toasts.genError.replace('{error}', message), t.title, 'error', 4000);
    } finally {
      saving = false;
    }
  }

  const commandActions: CommandAction[] = $derived([
    {
      id: 'generate',
      label: aiStudioStore.generating ? tf.command.stop : tf.command.generate,
      hint: tf.command.hintGenerate,
      run: () => (aiStudioStore.generating ? stop() : void generate()),
    },
    {
      id: 'save',
      label: tf.command.save,
      hint: tf.command.hintSave,
      disabled: saving || phase !== 'draft',
      run: () => void saveToLibrary(),
    },
    {
      id: 'export',
      label: tf.command.export,
      disabled: saving,
      run: () => void exportDraft(),
    },
    {
      id: 'remaining',
      label: tf.workspace.generateRemaining,
      disabled: aiStudioStore.generating || missingSections.length === 0,
      run: () => void generateRemaining(),
    },
    {
      id: 'history',
      label: tf.command.history,
      run: () => void openHistory(),
    },
    {
      id: 'open-editor',
      label: tf.command.openEditor,
      disabled: phase !== 'draft' || saving,
      run: () => void openInEditor(),
    },
    {
      id: 'brief',
      label: tf.command.brief,
      run: () => changePhase('brief'),
    },
    {
      id: 'draft',
      label: tf.command.draft,
      run: () => changePhase('draft'),
    },
    {
      id: 'contents',
      label: tf.command.contents,
      run: toggleContents,
    },
    {
      id: 'margin',
      label: tf.command.margin,
      run: toggleMargin,
    },
  ]);

  onMount(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (mod && key === 'k') {
        event.preventDefault();
        commandOpen = !commandOpen;
        return;
      }
      if (mod && event.key === 'Enter') {
        event.preventDefault();
        if (aiStudioStore.generating) stop();
        else void generate();
        return;
      }
      if (mod && key === 's') {
        event.preventDefault();
        if (phase === 'draft') void saveToLibrary();
        return;
      }
      if (event.key === 'Escape') {
        if (commandOpen) {
          commandOpen = false;
          return;
        }
        if (historyOpen) {
          historyOpen = false;
          return;
        }
        if (contentsOpen) {
          contentsOpen = false;
          return;
        }
        if (marginOpen) {
          marginOpen = false;
          return;
        }
        if (aiStudioStore.activityOpen) {
          aiStudioStore.closeActivity();
        }
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  });
</script>

<div class="rp-workspace">
  <AiStudioMasthead
    {draft}
    {saveState}
    {phase}
    generating={aiStudioStore.generating}
    {saving}
    {onBack}
    onPhaseChange={changePhase}
    {onChange}
    onGenerate={() => void generate()}
    onStop={stop}
    onSave={() => void saveToLibrary()}
    onExport={() => void exportDraft()}
    onHistory={() => void openHistory()}
    onOpenEditor={() => void openInEditor()}
    onCommand={openCommand}
    onToggleContents={toggleContents}
    onToggleMargin={toggleMargin}
  />
  <AiStudioBriefRibbon {draft} onJump={jumpTo} />
  <div class="rp-workspace-body">
    <AiStudioContents {sections} active={activeSection} onPick={jumpTo} />
    <div class="rp-folio-scroll">
      {#if phase === 'brief'}
        <AiStudioBriefForm {draft} {onChange} />
      {:else if draft.kind === 'character'}
        <CharacterDraft
          {draft}
          {onChange}
          onGenerateSection={(section) => void generateSection(section as StudioSectionKey)}
          {generatingSection}
        />
      {:else if draft.kind === 'lorebook'}
        <LorebookDraft
          {draft}
          {onChange}
          onGenerateSection={(section) => void generateSection(section as StudioSectionKey)}
          {generatingSection}
        />
      {:else}
        <StageDraft
          {draft}
          {onChange}
          onGenerateSection={(section) => void generateSection(section as StudioSectionKey)}
          {generatingSection}
        />
      {/if}
    </div>
    <AiStudioMargin
      {draft}
      bind:this={marginPanel}
      {onChange}
      onJump={(section) => void revealSection(section)}
      onGenerateRemaining={() => void generateRemaining()}
      missingCount={missingSections.length}
      generating={aiStudioStore.generating || generatingRemaining}
    />
  </div>
  {#if aiStudioStore.activityOpen}
    <AiStudioActivity
      usage={aiStudioStore.streamUsage}
      tab={aiStudioStore.activityTab}
      text={aiStudioStore.streamText}
      thought={aiStudioStore.streamThought}
      error={aiStudioStore.generationError}
      parseError={aiStudioStore.parseError}
      elapsed={aiStudioStore.streamElapsed}
      generating={aiStudioStore.generating}
      onTab={(tab) => aiStudioStore.setActivityTab(tab)}
      onClose={() => aiStudioStore.closeActivity()}
      onStop={stop}
      onRepair={() => void aiStudioStore.applyManualJson(aiStudioStore.parseError, tf.workspace.generatedVersion)}
      onManualApply={applyManual}
    />
  {/if}
  <AiStudioStatusLine
    {draft}
    generating={aiStudioStore.generating}
    elapsed={aiStudioStore.streamElapsed}
    activityOpen={aiStudioStore.activityOpen}
    issueCount={aiStudioStore.issues.length}
    onActivity={toggleActivity}
    onReview={review}
  />
  {#if contentsOpen || marginOpen}
    <div
      class="rp-drawer-scrim"
      role="presentation"
      onclick={() => {
        contentsOpen = false;
        marginOpen = false;
      }}
    ></div>
  {/if}
  {#if contentsOpen}
    <div class="rp-drawer rp-drawer-left" role="dialog" aria-modal="true" aria-label={tf.workspace.contents}>
      <div class="rp-drawer-head">
        <span>{tf.workspace.contents}</span>
        <StudioIconButton label={tf.activity.close} size="sm" onclick={() => (contentsOpen = false)}>
          <X />
        </StudioIconButton>
      </div>
      <div class="rp-drawer-content">
        <AiStudioContents
          {sections}
          active={activeSection}
          onPick={(section) => {
            contentsOpen = false;
            jumpTo(section);
          }}
        />
      </div>
    </div>
  {/if}
  {#if marginOpen}
    <div class="rp-drawer rp-drawer-right" role="dialog" aria-modal="true" aria-label={tf.workspace.margin}>
      <div class="rp-drawer-head">
        <span>{tf.workspace.margin}</span>
        <StudioIconButton label={tf.activity.close} size="sm" onclick={() => (marginOpen = false)}>
          <X />
        </StudioIconButton>
      </div>
      <div class="rp-drawer-content">
        <AiStudioMargin
          {draft}
          bind:this={marginDrawer}
          {onChange}
          onJump={(section) => {
            marginOpen = false;
            void revealSection(section);
          }}
          onGenerateRemaining={() => void generateRemaining()}
          missingCount={missingSections.length}
          generating={aiStudioStore.generating || generatingRemaining}
        />
      </div>
    </div>
  {/if}
  <AiStudioCommandPalette
    open={commandOpen}
    actions={commandActions}
    onClose={() => (commandOpen = false)}
  />
  <AiStudioVersionSheet
    open={historyOpen}
    versions={aiStudioStore.versions}
    onClose={() => (historyOpen = false)}
    onCreate={() => void aiStudioStore.createVersion(tf.workspace.manualVersion)}
    onRestore={(version) => void restoreVersion(version)}
  />
</div>

<style>
  .rp-workspace {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    overflow: hidden;
    background: var(--bg-primary);
    color: var(--text-primary);
  }

  .rp-workspace-body {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 224px minmax(0, 1fr) 288px;
    overflow: hidden;
  }

  .rp-folio-scroll {
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    scrollbar-gutter: stable;
    background: var(--bg-primary);
  }

  .rp-folio-scroll :global(.studio-section.is-review-target) {
    border-color: color-mix(in srgb, var(--accent) 55%, var(--glass-border));
    background: color-mix(in srgb, var(--accent) 5%, var(--bg-primary));
  }

  .rp-drawer-scrim {
    position: absolute;
    inset: 56px 0 0;
    z-index: 28;
    background: rgba(0, 0, 0, 0.46);
  }

  .rp-drawer {
    position: absolute;
    top: 56px;
    bottom: 0;
    z-index: 29;
    width: min(320px, 88vw);
    display: flex;
    flex-direction: column;
    background: var(--bg-primary);
  }

  .rp-drawer-left {
    left: 0;
    border-right: 1px solid var(--glass-border-strong, var(--glass-border));
  }

  .rp-drawer-right {
    right: 0;
    border-left: 1px solid var(--glass-border-strong, var(--glass-border));
  }

  .rp-drawer-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 42px;
    padding: 0 12px 0 18px;
    border-bottom: 1px solid var(--glass-border);
    color: var(--text-muted);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .rp-drawer-content {
    flex: 1;
    min-height: 0;
    display: flex;
  }

  .rp-drawer-content :global(.rp-contents) {
    display: flex;
    flex: 1;
    width: 100%;
    border-right: 0;
  }

  .rp-drawer-content :global(.rp-contents-title) {
    display: none;
  }

  .rp-drawer-content :global(.rp-margin) {
    display: flex;
    flex: 1;
    width: 100%;
    border-left: 0;
  }

  @media (max-width: 1180px) {
    .rp-workspace-body {
      grid-template-columns: 224px minmax(0, 1fr);
    }
  }

  @media (max-width: 1100px) {
    .rp-workspace-body {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
