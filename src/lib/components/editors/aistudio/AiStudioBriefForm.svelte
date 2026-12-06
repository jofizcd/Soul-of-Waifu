<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudio, enAiStudio } from '../../../i18n/ai_studio';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';
  import { DEFAULT_LORE_CATEGORIES } from '../../../aistudio/types';
  import { SUGGESTED_GENRES, SUGGESTED_ROLES } from '../../../aistudio/facets';
  import type { StudioDifficulty, StudioDraft } from '../../../aistudio/types';
  import StudioSection from './fields/StudioSection.svelte';
  import StudioTextarea from './fields/StudioTextarea.svelte';
  import StudioInput from './fields/StudioInput.svelte';
  import StudioFacetPicker from './fields/StudioFacetPicker.svelte';
  import StudioSelect from './fields/StudioSelect.svelte';
  import StudioNumber from './fields/StudioNumber.svelte';
  import StudioToggle from './fields/StudioToggle.svelte';

  let {
    draft,
    onChange,
  }: {
    draft: StudioDraft;
    onChange: () => void;
  } = $props();

  const t = $derived(i18n.pick(ruAiStudio, enAiStudio));
  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));

  const toneOptions = $derived([
    { value: 'Atmospheric & Immersive', label: t.tones.atmospheric },
    { value: 'Warm, Tender & Romantic', label: t.tones.romantic },
    { value: 'Dark, Gritty & Tense', label: t.tones.dark },
    { value: 'Epic & Heroic', label: t.tones.epic },
    { value: 'Playful & Comedic', label: t.tones.playful },
    { value: 'Mysterious & Cryptic', label: t.tones.mysterious },
  ]);

  const detailOptions = $derived([
    { value: 'brief', label: t.config.detailBrief },
    { value: 'standard', label: t.config.detailStandard },
    { value: 'rich', label: t.config.detailRich },
  ]);

  const difficultyOptions = $derived([
    { value: 'easy', label: t.config.difficultyEasy },
    { value: 'standard', label: t.config.difficultyStandard },
    { value: 'hard', label: t.config.difficultyHard },
    { value: 'deadly', label: t.config.difficultyDeadly },
  ]);

  const conceptPlaceholder = $derived(
    draft.kind === 'character'
      ? t.config.conceptCharPh
      : draft.kind === 'lorebook'
        ? t.config.conceptLorePh
        : t.config.conceptStagePh,
  );
</script>

<div class="rp-brief-form">
  <StudioSection id="brief-concept" index="01" title={tf.workspace.sectionConcept}>
    <StudioTextarea
      label={t.config.concept}
      placeholder={conceptPlaceholder}
      bind:value={draft.brief.concept}
      minHeight={112}
      oninput={onChange}
    />
    <p class="rp-brief-note">{tf.workspace.briefHint}</p>
  </StudioSection>

  <StudioSection id="brief-facets" index="02" title={tf.workspace.sectionFacets}>
    <div class="rp-brief-grid">
      <StudioFacetPicker
        label={t.config.genres}
        placeholder={t.config.customGenrePh}
        searchPlaceholder={t.config.genres}
        customPlaceholder={t.config.customGenrePh}
        addLabel={t.tooltips.addGenre}
        emptyLabel={t.config.genres}
        bind:values={draft.brief.genres}
        suggestions={SUGGESTED_GENRES}
        onchange={onChange}
      />
      {#if draft.kind === 'character'}
        <StudioFacetPicker
          label={t.config.roles}
          placeholder={t.config.customRolePh}
          searchPlaceholder={t.config.roles}
          customPlaceholder={t.config.customRolePh}
          addLabel={t.tooltips.addRole}
          emptyLabel={t.config.roles}
          bind:values={draft.brief.roles}
          suggestions={SUGGESTED_ROLES}
          onchange={onChange}
        />
      {/if}
    </div>
  </StudioSection>

  <StudioSection id="brief-details" index="03" title={tf.workspace.sectionDetails}>
    {#if draft.kind === 'character'}
      <div class="rp-brief-grid">
        <StudioInput
          label={t.config.ageSpecies}
          placeholder={t.config.ageSpeciesPh}
          bind:value={draft.brief.ageSpecies}
          oninput={onChange}
        />
        <StudioInput
          label={t.config.motive}
          placeholder={t.config.motivePh}
          bind:value={draft.brief.motive}
          oninput={onChange}
        />
      </div>
      <StudioTextarea
        label={t.config.worldSetting}
        placeholder={t.config.worldSettingPh}
        bind:value={draft.brief.world}
        minHeight={86}
        oninput={onChange}
      />
      <StudioTextarea
        label={t.config.appearance}
        placeholder={t.config.appearancePh}
        bind:value={draft.brief.appearance}
        minHeight={86}
        oninput={onChange}
      />
      <StudioTextarea
        label={t.config.backstory}
        placeholder={t.config.backstoryPh}
        bind:value={draft.brief.backstory}
        minHeight={96}
        oninput={onChange}
      />
      <div class="rp-brief-grid">
        <StudioInput
          label={t.config.relationship}
          placeholder={t.config.relationshipPh}
          bind:value={draft.brief.relationship}
          oninput={onChange}
        />
        <StudioInput
          label={t.config.meeting}
          placeholder={t.config.meetingPh}
          bind:value={draft.brief.meeting}
          oninput={onChange}
        />
      </div>
    {:else if draft.kind === 'lorebook'}
      <div class="rp-brief-grid">
        <StudioFacetPicker
          label={t.config.loreCategories}
          placeholder={t.config.loreCategoriesPh}
          searchPlaceholder={t.config.loreCategories}
          customPlaceholder={t.config.loreCategoriesPh}
          addLabel={t.config.addCustom}
          emptyLabel={t.config.loreCategories}
          bind:values={draft.brief.categories}
          suggestions={DEFAULT_LORE_CATEGORIES}
          onchange={onChange}
        />
        <StudioNumber
          label={t.config.entriesCount}
          min={3}
          max={20}
          step={1}
          bind:value={draft.brief.entriesCount}
          onchange={onChange}
        />
      </div>
    {:else}
      <div class="rp-brief-grid">
        <StudioSelect
          label={t.config.difficulty}
          value={draft.brief.difficulty}
          options={difficultyOptions}
          onchange={(value) => {
            draft.brief.difficulty = value as StudioDifficulty;
            draft.data.difficulty = String(value);
            onChange();
          }}
        />
        <StudioToggle
          label={t.config.soloMode}
          checked={draft.brief.soloMode}
          onchange={(value) => {
            draft.brief.soloMode = value;
            draft.data.soloMode = value;
            onChange();
          }}
        />
      </div>
    {/if}
  </StudioSection>

  <StudioSection id="brief-context" index="04" title={tf.workspace.sectionContext}>
    <div class="rp-brief-grid">
      <StudioSelect
        label={t.config.tone}
        value={draft.brief.tone}
        options={toneOptions}
        onchange={(value) => {
          draft.brief.tone = String(value);
          onChange();
        }}
      />
      {#if draft.kind === 'character'}
        <StudioSelect
          label={t.config.detail}
          value={draft.brief.detail}
          options={detailOptions}
          onchange={(value) => {
            draft.brief.detail = value as typeof draft.brief.detail;
            onChange();
          }}
        />
      {/if}
    </div>

    {#if draft.kind === 'character'}
      <div class="rp-brief-grid">
        <StudioNumber
          label={t.config.greetingsCount}
          min={0}
          max={4}
          step={1}
          bind:value={draft.brief.greetingsCount}
          onchange={onChange}
        />
        <div class="rp-brief-toggle-stack">
          <StudioToggle
            label={t.draft.char.variables}
            checked={draft.brief.generateVariables}
            onchange={(value) => {
              draft.brief.generateVariables = value;
              onChange();
            }}
          />
          <StudioToggle
            label={t.draft.char.avatarPrompt}
            checked={draft.brief.generateAvatarPrompt}
            onchange={(value) => {
              draft.brief.generateAvatarPrompt = value;
              onChange();
            }}
          />
        </div>
      </div>
    {:else if draft.kind === 'stage'}
      <div class="rp-brief-toggle-stack">
        <StudioToggle
          label={t.config.clocksToggle}
          checked={draft.brief.includeClocks}
          onchange={(value) => {
            draft.brief.includeClocks = value;
            onChange();
          }}
        />
        <StudioToggle
          label={t.config.questsToggle}
          checked={draft.brief.includeQuests}
          onchange={(value) => {
            draft.brief.includeQuests = value;
            onChange();
          }}
        />
      </div>
    {/if}
  </StudioSection>
</div>

<style>
  .rp-brief-form {
    width: 100%;
    max-width: 900px;
    margin: 0 auto;
    padding: 26px 28px 64px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .rp-brief-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }

  .rp-brief-toggle-stack {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
  }

  .rp-brief-note {
    margin: 0;
    color: var(--text-muted);
    font-size: 11.5px;
    line-height: 1.5;
  }

  @media (max-width: 760px) {
    .rp-brief-form {
      padding: 20px 16px 48px;
    }

    .rp-brief-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
