<script lang="ts">
  import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudio, enAiStudio } from '../../../i18n/ai_studio';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';
  import { uniqueFacets } from '../../../aistudio/facets';
  import type { LorebookStudioDraft } from '../../../aistudio/types';
  import { tokenStore } from '../../../stores/tokens.svelte';
  import StudioSection from './fields/StudioSection.svelte';
  import StudioInput from './fields/StudioInput.svelte';
  import StudioTextarea from './fields/StudioTextarea.svelte';
  import StudioFacetPicker from './fields/StudioFacetPicker.svelte';
  import StudioSelect from './fields/StudioSelect.svelte';
  import StudioNumber from './fields/StudioNumber.svelte';
  import StudioToggle from './fields/StudioToggle.svelte';
  import StudioButton from './fields/StudioButton.svelte';
  import StudioIconButton from './fields/StudioIconButton.svelte';

  let {
    draft,
    onChange,
    onGenerateSection,
    generatingSection = null,
  }: {
    draft: LorebookStudioDraft;
    onChange: () => void;
    onGenerateSection?: (sectionId: string) => void;
    generatingSection?: string | null;
  } = $props();

  const t = $derived(i18n.pick(ruAiStudio, enAiStudio));
  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));
  let expanded = $state<string | null>(null);

  const categoryOptions = $derived(
    uniqueFacets(
      [
        ...draft.brief.categories,
        ...draft.data.categories,
        ...draft.data.entries.map((entry) => entry.category).filter(Boolean),
      ],
      ['General'],
    ).map((category) => ({ value: category, label: category })),
  );

  function entryTokens(content: string): number {
    return tokenStore.count(content);
  }

  function addEntry(): void {
    const id = `entry_${Date.now().toString(36)}`;
    draft.data.entries = [
      ...draft.data.entries,
      {
        id,
        name: '',
        keys: [],
        exclude_keys: [],
        content: '',
        category: draft.brief.categories[0] || 'General',
        order: 100 + draft.data.entries.length * 10,
        enabled: true,
        constant: false,
        probability: 100,
      },
    ];
    expanded = id;
    onChange();
  }

  function removeEntry(index: number): void {
    const entry = draft.data.entries[index];
    draft.data.entries = draft.data.entries.filter((_, i) => i !== index);
    if (entry && expanded === entry.id) expanded = null;
    onChange();
  }

  function updateCategories(): void {
    draft.data.categories = [...draft.brief.categories];
    onChange();
  }
</script>

<div class="rp-draft-form">
  <StudioSection
    id="draft-book"
    index="01"
    title={tf.workspace.sectionBook}
    onGenerate={onGenerateSection ? () => onGenerateSection('book') : undefined}
    generating={generatingSection === 'book'}
  >
    <StudioInput label={t.draft.lore.bookName} bind:value={draft.data.bookName} oninput={onChange} />
    <StudioTextarea
      label={t.draft.lore.description}
      bind:value={draft.data.description}
      minHeight={100}
      oninput={onChange}
    />
  </StudioSection>

  <StudioSection
    id="draft-coverage"
    index="02"
    title={tf.workspace.sectionCoverage}
    onGenerate={onGenerateSection ? () => onGenerateSection('coverage') : undefined}
    generating={generatingSection === 'coverage'}
  >
    <StudioFacetPicker
      label={t.config.loreCategories}
      placeholder={t.config.loreCategoriesPh}
      searchPlaceholder={t.config.loreCategories}
      customPlaceholder={t.config.loreCategoriesPh}
      addLabel={t.config.addCustom}
      emptyLabel={t.config.loreCategories}
      bind:values={draft.brief.categories}
      suggestions={[]}
      onchange={updateCategories}
    />
    <div class="rp-lore-coverage">
      {#each draft.brief.categories as category (category)}
        {@const count = draft.data.entries.filter((entry) => entry.category === category).length}
        <span class="rp-lore-coverage-item">
          <span>{category}</span>
          <span class="rp-lore-coverage-count">{count}</span>
        </span>
      {/each}
    </div>
  </StudioSection>

  <StudioSection
    id="draft-entries"
    index="03"
    title={tf.workspace.sectionEntries}
    onGenerate={onGenerateSection ? () => onGenerateSection('entries') : undefined}
    generating={generatingSection === 'entries'}
  >
    <div class="rp-lore-list">
      {#each draft.data.entries as entry, index (entry.id || index)}
        {@const open = expanded === entry.id}
        <div class="rp-lore-entry" class:is-open={open}>
          <div class="rp-lore-entry-head">
            <button type="button" class="rp-lore-entry-main" onclick={() => (expanded = open ? null : entry.id)}>
              {#if open}<ChevronDown class="w-3.5 h-3.5" />{:else}<ChevronRight class="w-3.5 h-3.5" />{/if}
              <span class="rp-lore-entry-name">{entry.name || '—'}</span>
              <span class="rp-lore-entry-category">{entry.category}</span>
              <span class="rp-lore-entry-meta">{entry.keys.length} keys</span>
              <span class="rp-lore-entry-meta">{entryTokens(entry.content)} tokens</span>
            </button>
            <StudioIconButton
              label={t.tooltips.removeLoreEntry}
              size="sm"
              onclick={() => removeEntry(index)}
            >
              <Trash2 />
            </StudioIconButton>
          </div>
          {#if open}
            <div class="rp-lore-entry-body">
              <div class="rp-draft-grid">
                <StudioInput
                  label={t.draft.lore.entryName}
                  value={entry.name}
                  oninput={(value) => {
                    entry.name = value;
                    onChange();
                  }}
                />
                <StudioSelect
                  label={t.draft.lore.categoryLabel}
                  value={entry.category}
                  options={categoryOptions}
                  onchange={(value) => {
                    entry.category = String(value);
                    onChange();
                  }}
                />
              </div>
              <div class="rp-draft-grid">
                <StudioFacetPicker
                  label={t.draft.lore.keyLabel}
                  placeholder={t.draft.lore.keyPh}
                  searchPlaceholder={t.draft.lore.keyLabel}
                  customPlaceholder={t.draft.lore.keyPh}
                  addLabel={t.config.addCustom}
                  emptyLabel={t.draft.lore.keyLabel}
                  values={entry.keys}
                  suggestions={[]}
                  onchange={(values) => {
                    entry.keys = values;
                    onChange();
                  }}
                />
                <StudioFacetPicker
                  label={t.draft.lore.excludeKeyLabel}
                  placeholder={t.draft.lore.excludeKeyPh}
                  searchPlaceholder={t.draft.lore.excludeKeyLabel}
                  customPlaceholder={t.draft.lore.excludeKeyPh}
                  addLabel={t.config.addCustom}
                  emptyLabel={t.draft.lore.excludeKeyLabel}
                  values={entry.exclude_keys}
                  suggestions={[]}
                  onchange={(values) => {
                    entry.exclude_keys = values;
                    onChange();
                  }}
                />
              </div>
              <StudioTextarea
                label={t.draft.lore.content}
                value={entry.content}
                minHeight={120}
                oninput={(value) => {
                  entry.content = value;
                  onChange();
                }}
              />
              <div class="rp-draft-grid">
                <StudioNumber
                  label={t.draft.lore.orderLabel}
                  min={0}
                  max={10000}
                  step={10}
                  value={entry.order}
                  onchange={(value) => {
                    entry.order = value;
                    onChange();
                  }}
                />
                <StudioNumber
                  label={t.draft.lore.probability}
                  min={0}
                  max={100}
                  step={1}
                  value={entry.probability}
                  onchange={(value) => {
                    entry.probability = value;
                    onChange();
                  }}
                />
              </div>
              <div class="rp-lore-entry-toggles">
                <StudioToggle
                  label={t.draft.lore.enabled}
                  checked={entry.enabled}
                  onchange={(value) => {
                    entry.enabled = value;
                    onChange();
                  }}
                />
                <StudioToggle
                  label={t.draft.lore.constantLabel}
                  checked={entry.constant}
                  onchange={(value) => {
                    entry.constant = value;
                    onChange();
                  }}
                />
              </div>
            </div>
          {/if}
        </div>
      {/each}
    </div>
    <div>
      <StudioButton size="sm" variant="secondary" onclick={addEntry}>
        <Plus class="w-3.5 h-3.5" />
        {t.draft.lore.addEntry}
      </StudioButton>
    </div>
  </StudioSection>
</div>

<style>
  .rp-draft-form {
    width: 100%;
    max-width: 920px;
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

  .rp-lore-coverage {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }

  .rp-lore-coverage-item {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    color: var(--text-secondary);
    font-size: 11.5px;
  }

  .rp-lore-coverage-count {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
  }

  .rp-lore-list {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--glass-border);
  }

  .rp-lore-entry {
    border-bottom: 1px solid var(--glass-border);
  }

  .rp-lore-entry.is-open {
    background: color-mix(in srgb, var(--surface-glass-card) 24%, transparent);
  }

  .rp-lore-entry-head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-right: 4px;
  }

  .rp-lore-entry-main {
    appearance: none;
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: 16px minmax(120px, 1fr) 120px 72px 86px;
    align-items: center;
    gap: 10px;
    padding: 10px 4px;
    border: 0;
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-ui);
    text-align: left;
    cursor: pointer;
  }

  .rp-lore-entry-main:hover {
    color: var(--text-primary);
  }

  .rp-lore-entry-main:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }

  .rp-lore-entry-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-primary);
    font-size: 12.5px;
    font-weight: 600;
  }

  .rp-lore-entry-category {
    color: var(--text-muted);
    font-size: 11px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rp-lore-entry-meta {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
    white-space: nowrap;
  }

  .rp-lore-entry-body {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 8px 4px 18px 34px;
  }

  .rp-lore-entry-toggles {
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
  }

  @media (max-width: 760px) {
    .rp-draft-form {
      padding: 20px 16px 48px;
    }

    .rp-draft-grid {
      grid-template-columns: 1fr;
    }

    .rp-lore-entry-main {
      grid-template-columns: 16px minmax(100px, 1fr) 80px;
    }

    .rp-lore-entry-meta {
      display: none;
    }

    .rp-lore-entry-body {
      padding-left: 4px;
    }
  }
</style>
