<script lang="ts">
  import { Plus, Trash2 } from 'lucide-svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudio, enAiStudio } from '../../../i18n/ai_studio';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';
  import type { AiStudioVar } from '../../../utils/ai-studio';
  import type { CharacterStudioDraft } from '../../../aistudio/types';
  import StudioSection from './fields/StudioSection.svelte';
  import StudioInput from './fields/StudioInput.svelte';
  import StudioTextarea from './fields/StudioTextarea.svelte';
  import StudioFacetPicker from './fields/StudioFacetPicker.svelte';
  import StudioButton from './fields/StudioButton.svelte';
  import StudioIconButton from './fields/StudioIconButton.svelte';
  import StudioSelect from './fields/StudioSelect.svelte';

  let {
    draft,
    onChange,
    onGenerateSection,
    generatingSection = null,
  }: {
    draft: CharacterStudioDraft;
    onChange: () => void;
    onGenerateSection?: (sectionId: string) => void;
    generatingSection?: string | null;
  } = $props();

  const t = $derived(i18n.pick(ruAiStudio, enAiStudio));
  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));

  const typeOptions: Array<{ value: AiStudioVar['type']; label: string }> = [
    { value: 'int', label: 'int' },
    { value: 'float', label: 'float' },
    { value: 'bool', label: 'bool' },
    { value: 'list', label: 'list' },
    { value: 'memo', label: 'memo' },
    { value: 'enum', label: 'enum' },
    { value: 'counter', label: 'counter' },
  ];

  function addGreeting(): void {
    draft.data.alternate_greetings = [...draft.data.alternate_greetings, ''];
    onChange();
  }

  function removeGreeting(index: number): void {
    draft.data.alternate_greetings = draft.data.alternate_greetings.filter((_, i) => i !== index);
    onChange();
  }

  function addVariable(): void {
    const id = `var_${Date.now().toString(36)}`;
    draft.data.variables = [
      ...draft.data.variables,
      {
        id,
        name: id,
        type: 'float',
        value: 0,
        category: 'general',
        owner: 'character',
        prompt_template: '',
      },
    ];
    onChange();
  }

  function removeVariable(index: number): void {
    draft.data.variables = draft.data.variables.filter((_, i) => i !== index);
    onChange();
  }
</script>

<div class="rp-draft-form">
  <StudioSection
    id="draft-identity"
    index="01"
    title={tf.workspace.sectionIdentity}
    onGenerate={onGenerateSection ? () => onGenerateSection('identity') : undefined}
    generating={generatingSection === 'identity'}
  >
    <div class="rp-draft-grid">
      <StudioInput label={t.draft.char.name} bind:value={draft.data.name} oninput={onChange} />
      <StudioInput label={t.draft.char.tagline} bind:value={draft.data.tagline} oninput={onChange} />
    </div>
    <StudioTextarea
      label={t.draft.char.description}
      bind:value={draft.data.description}
      minHeight={120}
      oninput={onChange}
    />
  </StudioSection>

  <StudioSection
    id="draft-voice"
    index="02"
    title={tf.workspace.sectionVoice}
    onGenerate={onGenerateSection ? () => onGenerateSection('voice') : undefined}
    generating={generatingSection === 'voice'}
  >
    <StudioTextarea
      label={t.draft.char.personality}
      bind:value={draft.data.personality}
      minHeight={110}
      oninput={onChange}
    />
    <StudioTextarea
      label={t.draft.char.scenario}
      bind:value={draft.data.scenario}
      minHeight={110}
      oninput={onChange}
    />
  </StudioSection>

  <StudioSection
    id="draft-opening"
    index="03"
    title={tf.workspace.sectionOpening}
    onGenerate={onGenerateSection ? () => onGenerateSection('opening') : undefined}
    generating={generatingSection === 'opening'}
  >
    <StudioTextarea
      label={t.draft.char.firstMessage}
      bind:value={draft.data.first_message}
      minHeight={140}
      oninput={onChange}
    />
    <div class="rp-draft-list-head">
      <span class="rp-draft-list-title">{t.draft.char.altGreetings} ({draft.data.alternate_greetings.length})</span>
      <StudioButton size="sm" variant="ghost" onclick={addGreeting}>
        <Plus class="w-3.5 h-3.5" />
        {t.draft.char.addAltGreeting}
      </StudioButton>
    </div>
    {#each draft.data.alternate_greetings as greeting, index (index)}
      <div class="rp-draft-list-row">
        <StudioTextarea
          value={greeting}
          minHeight={96}
          ariaLabel={`${t.draft.char.altGreetings} ${index + 1}`}
          oninput={(value) => {
            draft.data.alternate_greetings[index] = value;
            onChange();
          }}
        />
        <StudioIconButton
          label={t.tooltips.removeAltGreeting}
          size="sm"
          onclick={() => removeGreeting(index)}
        >
          <Trash2 />
        </StudioIconButton>
      </div>
    {/each}
  </StudioSection>

  <StudioSection
    id="draft-examples"
    index="04"
    title={tf.workspace.sectionExamples}
    onGenerate={onGenerateSection ? () => onGenerateSection('examples') : undefined}
    generating={generatingSection === 'examples'}
  >
    <StudioTextarea
      label={t.draft.char.examples}
      bind:value={draft.data.example_messages}
      minHeight={140}
      oninput={onChange}
    />
  </StudioSection>

  <StudioSection
    id="draft-output"
    index="05"
    title={tf.workspace.sectionOutput}
    onGenerate={onGenerateSection ? () => onGenerateSection('output') : undefined}
    generating={generatingSection === 'output'}
  >
    <StudioFacetPicker
      label={t.draft.char.tags}
      placeholder={t.draft.char.addTag}
      searchPlaceholder={t.draft.char.tags}
      customPlaceholder={t.draft.char.addTag}
      addLabel={t.tooltips.addTag}
      emptyLabel={t.draft.char.tags}
      bind:values={draft.data.tags}
      suggestions={[]}
      onchange={onChange}
    />

    <div class="rp-draft-list-head">
      <span class="rp-draft-list-title">{t.draft.char.variables} ({draft.data.variables.length})</span>
      <StudioButton size="sm" variant="ghost" onclick={addVariable}>
        <Plus class="w-3.5 h-3.5" />
        {t.draft.char.addVariable}
      </StudioButton>
    </div>
    {#each draft.data.variables as variable, index (variable.id || index)}
      <div class="rp-variable-row">
        <StudioInput
          value={variable.name}
          ariaLabel={t.draft.char.variables}
          oninput={(value) => {
            variable.name = value;
            onChange();
          }}
        />
        <StudioSelect
          value={variable.type}
          options={typeOptions}
          onchange={(value) => {
            variable.type = value as AiStudioVar['type'];
            if (value === 'bool') variable.value = false;
            else if (value === 'int' || value === 'float' || value === 'counter') variable.value = Number(variable.value) || 0;
            else if (typeof variable.value !== 'string') variable.value = String(variable.value ?? '');
            onChange();
          }}
        />
        <StudioInput
          value={String(variable.value ?? '')}
          ariaLabel={t.draft.char.variables}
          oninput={(value) => {
            variable.value = value;
            onChange();
          }}
        />
        <StudioIconButton
          label={t.tooltips.removeVariable}
          size="sm"
          onclick={() => removeVariable(index)}
        >
          <Trash2 />
        </StudioIconButton>
      </div>
    {/each}

    <StudioTextarea
      label={t.draft.char.avatarPrompt}
      bind:value={draft.data.avatar_prompt}
      minHeight={96}
      oninput={onChange}
    />
    <StudioTextarea
      label={t.draft.char.creatorNotes}
      bind:value={draft.data.creator_notes}
      minHeight={96}
      oninput={onChange}
    />
    <StudioInput
      label={t.draft.char.systemPrompt}
      bind:value={draft.data.system_prompt}
      oninput={onChange}
    />
  </StudioSection>
</div>

<style>
  .rp-draft-form {
    width: 100%;
    max-width: 900px;
    margin: 0 auto;
    padding: 26px 28px 64px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .rp-draft-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }

  .rp-draft-list-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 4px;
  }

  .rp-draft-list-title {
    color: var(--text-secondary);
    font-size: 12px;
    font-weight: 600;
  }

  .rp-draft-list-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 28px;
    align-items: start;
    gap: 8px;
  }

  .rp-variable-row {
    display: grid;
    grid-template-columns: minmax(90px, 1fr) 112px minmax(90px, 1fr) 28px;
    align-items: center;
    gap: 8px;
  }

  @media (max-width: 760px) {
    .rp-draft-form {
      padding: 20px 16px 48px;
    }

    .rp-draft-grid,
    .rp-variable-row {
      grid-template-columns: 1fr;
    }
  }
</style>
