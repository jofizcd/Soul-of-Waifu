<script lang="ts">
  import { Plus, Trash2 } from 'lucide-svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudio, enAiStudio } from '../../../i18n/ai_studio';
  import { ruAiStudioStageDraft, enAiStudioStageDraft } from '../../../i18n/ai_studio_stage';
  import type { StageStudioDraft } from '../../../aistudio/types';
  import type { StudioDifficulty } from '../../../aistudio/types';
  import StudioSection from './fields/StudioSection.svelte';
  import StudioInput from './fields/StudioInput.svelte';
  import StudioTextarea from './fields/StudioTextarea.svelte';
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
    draft: StageStudioDraft;
    onChange: () => void;
    onGenerateSection?: (sectionId: string) => void;
    generatingSection?: string | null;
  } = $props();

  const t = $derived(i18n.pick(ruAiStudio, enAiStudio));
  const sf = $derived(i18n.pick(ruAiStudioStageDraft, enAiStudioStageDraft));
  let expandedRows = $state<Record<string, boolean>>({});

  function setExpanded(rowKey: string, open: boolean): void {
    expandedRows[rowKey] = open;
  }

  const difficultyOptions = $derived([
    { value: 'easy', label: t.config.difficultyEasy },
    { value: 'standard', label: t.config.difficultyStandard },
    { value: 'hard', label: t.config.difficultyHard },
    { value: 'deadly', label: t.config.difficultyDeadly },
  ]);
  const rulesetOptions = [
    { value: 'd20', label: 'd20' },
    { value: 'pbta', label: 'PbtA' },
    { value: 'd100', label: 'd100' },
  ];
  const actionOptions = [
    { value: 'dialogue', label: 'dialogue' },
    { value: 'action', label: 'action' },
    { value: 'investigate', label: 'investigate' },
    { value: 'skill_check', label: 'skill_check' },
  ];

  function setDifficulty(value: string): void {
    draft.data.difficulty = value;
    draft.brief.difficulty = value as StudioDifficulty;
    onChange();
  }

  function setSolo(value: boolean): void {
    draft.data.soloMode = value;
    draft.brief.soloMode = value;
    onChange();
  }

  function addNpc(): void {
    draft.data.npcs = [
      ...draft.data.npcs,
      { id: `npc_${Date.now().toString(36)}`, name: '', role: '', personality: '', brief: '' },
    ];
    onChange();
  }

  function addFaction(): void {
    draft.data.factions = [
      ...(draft.data.factions || []),
      { id: `faction_${Date.now().toString(36)}`, name: '', description: '', reputation: 0, leader: '', headquarters: '', ideology: '' },
    ];
    onChange();
  }

  function addLocation(): void {
    draft.data.locations = [
      ...(draft.data.locations || []),
      { name: '', description: '', tier: 1, alertLevel: 'low', controllingFaction: '' },
    ];
    onChange();
  }

  function addAbility(): void {
    draft.data.abilities = [
      ...(draft.data.abilities || []),
      { id: `ability_${Date.now().toString(36)}`, name: '', description: '', category: 'utility', cooldownTurns: 0 },
    ];
    onChange();
  }

  function addClock(): void {
    draft.data.clocks = [
      ...draft.data.clocks,
      { id: `clock_${Date.now().toString(36)}`, name: '', maxSegments: 6, currentSegments: 0, triggerCondition: '' },
    ];
    onChange();
  }

  function addQuest(): void {
    draft.data.quests = [
      ...draft.data.quests,
      { id: `quest_${Date.now().toString(36)}`, name: '', description: '', reward: '', required: false },
    ];
    onChange();
  }

  function addChoice(): void {
    draft.data.choices = [
      ...draft.data.choices,
      { id: `choice_${Date.now().toString(36)}`, text: '', prompt: '', actionType: 'action' },
    ];
    onChange();
  }

  function addResource(): void {
    draft.data.customResources = [
      ...(draft.data.customResources || []),
      { id: `resource_${Date.now().toString(36)}`, name: '', value: 0, min: 0, max: 10 },
    ];
    onChange();
  }
</script>

<div class="rp-draft-form">
  <StudioSection
    id="draft-premise"
    index="01"
    title={sf.sections.premise}
    onGenerate={onGenerateSection ? () => onGenerateSection('premise') : undefined}
    generating={generatingSection === 'premise'}
  >
    <StudioInput label={t.draft.stage.title} bind:value={draft.data.title} oninput={onChange} />
    <StudioTextarea label={t.draft.stage.description} bind:value={draft.data.description} minHeight={100} oninput={onChange} />
    <StudioTextarea label={t.draft.stage.worldContext} bind:value={draft.data.worldContext} minHeight={90} oninput={onChange} />
    <StudioInput label={t.draft.stage.startingLocation} bind:value={draft.data.startingLocation} oninput={onChange} />
    <StudioTextarea label={t.draft.stage.gmNarration} bind:value={draft.data.gmNarration} minHeight={130} oninput={onChange} />
  </StudioSection>

  <StudioSection
    id="draft-rules"
    index="02"
    title={sf.sections.rules}
    onGenerate={onGenerateSection ? () => onGenerateSection('rules') : undefined}
    generating={generatingSection === 'rules'}
  >
    <div class="rp-draft-grid">
      <StudioInput label={sf.fields.genre} bind:value={draft.data.genre} oninput={onChange} />
      <StudioSelect
        label={sf.fields.ruleset}
        value={draft.data.ruleset || 'd20'}
        options={rulesetOptions}
        onchange={(value) => {
          draft.data.ruleset = String(value);
          onChange();
        }}
      />
      <StudioSelect
        label={sf.fields.difficulty}
        value={draft.data.difficulty || draft.brief.difficulty}
        options={difficultyOptions}
        onchange={(value) => setDifficulty(String(value))}
      />
      <StudioToggle label={sf.fields.soloMode} checked={draft.data.soloMode} onchange={setSolo} />
    </div>
  </StudioSection>

  <StudioSection
    id="draft-cast"
    index="03"
    title={sf.sections.cast}
    onGenerate={onGenerateSection ? () => onGenerateSection('cast') : undefined}
    generating={generatingSection === 'cast'}
  >
    <div class="rp-stage-list">
      {#each draft.data.npcs as npc, index (npc.id || index)}
        {@const rowKey = `npc:${npc.id || index}`}
        <details class="rp-stage-row" bind:open={() => expandedRows[rowKey] ?? (index === 0), (open) => setExpanded(rowKey, open)}>
          <summary>
            <span class="rp-stage-row-title">{npc.name || sf.fields.npcName}</span>
            <span class="rp-stage-row-meta">{npc.role}</span>
          </summary>
          <div class="rp-stage-row-body">
            <div class="rp-draft-grid">
              <StudioInput label={sf.fields.npcName} value={npc.name} oninput={(value) => { npc.name = value; onChange(); }} />
              <StudioInput label={sf.fields.npcRole} value={npc.role} oninput={(value) => { npc.role = value; onChange(); }} />
            </div>
            <StudioTextarea label={sf.fields.npcPersonality} value={npc.personality} minHeight={80} oninput={(value) => { npc.personality = value; onChange(); }} />
            <StudioTextarea label={sf.fields.npcBrief} value={npc.brief} minHeight={80} oninput={(value) => { npc.brief = value; onChange(); }} />
            <div class="rp-stage-row-actions">
              <StudioIconButton label={sf.fields.remove} size="sm" onclick={() => { draft.data.npcs = draft.data.npcs.filter((_, i) => i !== index); onChange(); }}>
                <Trash2 />
              </StudioIconButton>
            </div>
          </div>
        </details>
      {/each}
    </div>
    <StudioButton size="sm" variant="secondary" onclick={addNpc}><Plus class="w-3.5 h-3.5" />{t.draft.stage.addNpc}</StudioButton>
  </StudioSection>

  <StudioSection
    id="draft-factions"
    index="04"
    title={sf.sections.factions}
    onGenerate={onGenerateSection ? () => onGenerateSection('factions') : undefined}
    generating={generatingSection === 'factions'}
  >
    <div class="rp-stage-list">
      {#each draft.data.factions || [] as faction, index (faction.id || index)}
        {@const rowKey = `faction:${faction.id || index}`}
        <details class="rp-stage-row" bind:open={() => expandedRows[rowKey] ?? false, (open) => setExpanded(rowKey, open)}>
          <summary>
            <span class="rp-stage-row-title">{faction.name || sf.fields.factionName}</span>
            <span class="rp-stage-row-meta">{faction.reputation}</span>
          </summary>
          <div class="rp-stage-row-body">
            <StudioInput label={sf.fields.factionName} value={faction.name} oninput={(value) => { faction.name = value; onChange(); }} />
            <StudioTextarea label={sf.fields.factionDescription} value={faction.description} minHeight={80} oninput={(value) => { faction.description = value; onChange(); }} />
            <div class="rp-draft-grid">
              <StudioNumber label={sf.fields.factionReputation} value={faction.reputation} min={-100} max={100} onchange={(value) => { faction.reputation = value; onChange(); }} />
              <StudioInput label={sf.fields.factionLeader} value={faction.leader || ''} oninput={(value) => { faction.leader = value; onChange(); }} />
              <StudioInput label={sf.fields.factionHq} value={faction.headquarters || ''} oninput={(value) => { faction.headquarters = value; onChange(); }} />
              <StudioInput label={sf.fields.factionIdeology} value={faction.ideology || ''} oninput={(value) => { faction.ideology = value; onChange(); }} />
            </div>
            <div class="rp-stage-row-actions">
              <StudioIconButton label={sf.fields.remove} size="sm" onclick={() => { draft.data.factions = (draft.data.factions || []).filter((_, i) => i !== index); onChange(); }}>
                <Trash2 />
              </StudioIconButton>
            </div>
          </div>
        </details>
      {/each}
    </div>
    <StudioButton size="sm" variant="secondary" onclick={addFaction}><Plus class="w-3.5 h-3.5" />{t.draft.stage.addFaction}</StudioButton>
  </StudioSection>

  <StudioSection
    id="draft-locations"
    index="05"
    title={sf.sections.locations}
    onGenerate={onGenerateSection ? () => onGenerateSection('locations') : undefined}
    generating={generatingSection === 'locations'}
  >
    <div class="rp-stage-list">
      {#each draft.data.locations || [] as location, index (index)}
        {@const rowKey = `location:${index}`}
        <details class="rp-stage-row" bind:open={() => expandedRows[rowKey] ?? false, (open) => setExpanded(rowKey, open)}>
          <summary>
            <span class="rp-stage-row-title">{location.name || sf.fields.locationName}</span>
            <span class="rp-stage-row-meta">{location.alertLevel}</span>
          </summary>
          <div class="rp-stage-row-body">
            <StudioInput label={sf.fields.locationName} value={location.name} oninput={(value) => { location.name = value; onChange(); }} />
            <StudioTextarea label={sf.fields.locationDescription} value={location.description || ''} minHeight={80} oninput={(value) => { location.description = value; onChange(); }} />
            <div class="rp-draft-grid">
              <StudioNumber label={sf.fields.locationTier} value={location.tier ?? 1} min={1} max={10} onchange={(value) => { location.tier = value; onChange(); }} />
              <StudioInput label={sf.fields.locationAlert} value={location.alertLevel || ''} oninput={(value) => { location.alertLevel = value; onChange(); }} />
              <StudioInput label={sf.fields.locationFaction} value={location.controllingFaction || ''} oninput={(value) => { location.controllingFaction = value; onChange(); }} />
            </div>
            <div class="rp-stage-row-actions">
              <StudioIconButton label={sf.fields.remove} size="sm" onclick={() => { draft.data.locations = (draft.data.locations || []).filter((_, i) => i !== index); onChange(); }}>
                <Trash2 />
              </StudioIconButton>
            </div>
          </div>
        </details>
      {/each}
    </div>
    <StudioButton size="sm" variant="secondary" onclick={addLocation}><Plus class="w-3.5 h-3.5" />{t.draft.stage.addLocation}</StudioButton>
  </StudioSection>

  <StudioSection
    id="draft-abilities"
    index="06"
    title={sf.sections.abilities}
    onGenerate={onGenerateSection ? () => onGenerateSection('abilities') : undefined}
    generating={generatingSection === 'abilities'}
  >
    <div class="rp-stage-list">
      {#each draft.data.abilities || [] as ability, index (ability.id || index)}
        {@const rowKey = `ability:${ability.id || index}`}
        <details class="rp-stage-row" bind:open={() => expandedRows[rowKey] ?? false, (open) => setExpanded(rowKey, open)}>
          <summary>
            <span class="rp-stage-row-title">{ability.name || sf.fields.abilityName}</span>
            <span class="rp-stage-row-meta">{ability.category}</span>
          </summary>
          <div class="rp-stage-row-body">
            <StudioInput label={sf.fields.abilityName} value={ability.name} oninput={(value) => { ability.name = value; onChange(); }} />
            <StudioTextarea label={sf.fields.abilityDescription} value={ability.description} minHeight={80} oninput={(value) => { ability.description = value; onChange(); }} />
            <div class="rp-draft-grid">
              <StudioInput label={sf.fields.abilityCategory} value={ability.category} oninput={(value) => { ability.category = value; onChange(); }} />
              <StudioNumber label={sf.fields.abilityCooldown} value={ability.cooldownTurns} min={0} max={20} onchange={(value) => { ability.cooldownTurns = value; onChange(); }} />
              <StudioInput label={sf.fields.abilityCostType} value={ability.costType || ''} oninput={(value) => { ability.costType = value; onChange(); }} />
              <StudioNumber label={sf.fields.abilityCostHp} value={ability.costHp ?? 0} min={0} max={100} onchange={(value) => { ability.costHp = value; onChange(); }} />
              <StudioNumber label={sf.fields.abilityCostGold} value={ability.costGold ?? 0} min={0} max={9999} onchange={(value) => { ability.costGold = value; onChange(); }} />
            </div>
            <div class="rp-stage-row-actions">
              <StudioIconButton label={sf.fields.remove} size="sm" onclick={() => { draft.data.abilities = (draft.data.abilities || []).filter((_, i) => i !== index); onChange(); }}>
                <Trash2 />
              </StudioIconButton>
            </div>
          </div>
        </details>
      {/each}
    </div>
    <StudioButton size="sm" variant="secondary" onclick={addAbility}><Plus class="w-3.5 h-3.5" />{t.draft.stage.addAbility}</StudioButton>
  </StudioSection>

  <StudioSection
    id="draft-clocks"
    index="07"
    title={sf.sections.clocks}
    onGenerate={onGenerateSection && draft.brief.includeClocks ? () => onGenerateSection('clocks') : undefined}
    generating={generatingSection === 'clocks'}
  >
    <div class="rp-stage-list">
      {#each draft.data.clocks as clock, index (clock.id || index)}
        {@const rowKey = `clock:${clock.id || index}`}
        <details class="rp-stage-row" bind:open={() => expandedRows[rowKey] ?? false, (open) => setExpanded(rowKey, open)}>
          <summary>
            <span class="rp-stage-row-title">{clock.name || sf.fields.clockName}</span>
            <span class="rp-stage-row-meta">{clock.currentSegments}/{clock.maxSegments}</span>
          </summary>
          <div class="rp-stage-row-body">
            <StudioInput label={sf.fields.clockName} value={clock.name} oninput={(value) => { clock.name = value; onChange(); }} />
            <div class="rp-draft-grid">
              <StudioNumber label={sf.fields.clockSegments} value={clock.maxSegments} min={1} max={12} onchange={(value) => { clock.maxSegments = value; onChange(); }} />
              <StudioNumber label={sf.fields.clockSegments} value={clock.currentSegments} min={0} max={clock.maxSegments} onchange={(value) => { clock.currentSegments = value; onChange(); }} />
            </div>
            <StudioTextarea label={sf.fields.clockTrigger} value={clock.triggerCondition} minHeight={80} oninput={(value) => { clock.triggerCondition = value; onChange(); }} />
            <div class="rp-stage-row-actions">
              <StudioIconButton label={sf.fields.remove} size="sm" onclick={() => { draft.data.clocks = draft.data.clocks.filter((_, i) => i !== index); onChange(); }}>
                <Trash2 />
              </StudioIconButton>
            </div>
          </div>
        </details>
      {/each}
    </div>
    <StudioButton size="sm" variant="secondary" onclick={addClock}><Plus class="w-3.5 h-3.5" />{t.draft.stage.addClock}</StudioButton>
  </StudioSection>

  <StudioSection
    id="draft-quests"
    index="08"
    title={sf.sections.quests}
    onGenerate={onGenerateSection && draft.brief.includeQuests ? () => onGenerateSection('quests') : undefined}
    generating={generatingSection === 'quests'}
  >
    <div class="rp-stage-list">
      {#each draft.data.quests as quest, index (quest.id || index)}
        {@const rowKey = `quest:${quest.id || index}`}
        <details class="rp-stage-row" bind:open={() => expandedRows[rowKey] ?? false, (open) => setExpanded(rowKey, open)}>
          <summary>
            <span class="rp-stage-row-title">{quest.name || sf.fields.questName}</span>
            <span class="rp-stage-row-meta">{quest.reward || ''}</span>
          </summary>
          <div class="rp-stage-row-body">
            <StudioInput label={sf.fields.questName} value={quest.name} oninput={(value) => { quest.name = value; onChange(); }} />
            <StudioTextarea label={sf.fields.questDescription} value={quest.description} minHeight={80} oninput={(value) => { quest.description = value; onChange(); }} />
            <StudioInput label={t.draft.stage.rewardLabel} value={quest.reward || ''} oninput={(value) => { quest.reward = value; onChange(); }} />
            <StudioToggle label={sf.fields.questRequired} checked={quest.required} onchange={(value) => { quest.required = value; onChange(); }} />
            <div class="rp-stage-row-actions">
              <StudioIconButton label={sf.fields.remove} size="sm" onclick={() => { draft.data.quests = draft.data.quests.filter((_, i) => i !== index); onChange(); }}>
                <Trash2 />
              </StudioIconButton>
            </div>
          </div>
        </details>
      {/each}
    </div>
    <StudioButton size="sm" variant="secondary" onclick={addQuest}><Plus class="w-3.5 h-3.5" />{t.draft.stage.addQuest}</StudioButton>
  </StudioSection>

  <StudioSection
    id="draft-choices"
    index="09"
    title={sf.sections.choices}
    onGenerate={onGenerateSection ? () => onGenerateSection('choices') : undefined}
    generating={generatingSection === 'choices'}
  >
    <div class="rp-stage-list">
      {#each draft.data.choices as choice, index (choice.id || index)}
        {@const rowKey = `choice:${choice.id || index}`}
        <details class="rp-stage-row" bind:open={() => expandedRows[rowKey] ?? false, (open) => setExpanded(rowKey, open)}>
          <summary>
            <span class="rp-stage-row-title">{choice.text || sf.sections.choices}</span>
            <span class="rp-stage-row-meta">{choice.actionType}</span>
          </summary>
          <div class="rp-stage-row-body">
            <StudioTextarea label={t.draft.stage.choiceText} value={choice.text} minHeight={80} oninput={(value) => { choice.text = value; onChange(); }} />
            <div class="rp-draft-grid">
              <StudioSelect label={t.draft.stage.choiceText} value={choice.actionType} options={actionOptions} onchange={(value) => { choice.actionType = value as typeof choice.actionType; onChange(); }} />
              <StudioNumber label={t.draft.stage.choiceDc} value={choice.dc ?? 10} min={0} max={30} onchange={(value) => { choice.dc = value; onChange(); }} />
              <StudioInput label={t.draft.stage.choiceSkill} value={choice.skill || ''} oninput={(value) => { choice.skill = value; onChange(); }} />
            </div>
            <div class="rp-stage-row-actions">
              <StudioIconButton label={sf.fields.remove} size="sm" onclick={() => { draft.data.choices = draft.data.choices.filter((_, i) => i !== index); onChange(); }}>
                <Trash2 />
              </StudioIconButton>
            </div>
          </div>
        </details>
      {/each}
    </div>
    <StudioButton size="sm" variant="secondary" onclick={addChoice}><Plus class="w-3.5 h-3.5" />{t.draft.stage.addChoice}</StudioButton>
  </StudioSection>

  <StudioSection
    id="draft-resources"
    index="10"
    title={sf.sections.resources}
    onGenerate={onGenerateSection ? () => onGenerateSection('resources') : undefined}
    generating={generatingSection === 'resources'}
  >
    <div class="rp-stage-list">
      {#each draft.data.customResources || [] as resource, index (resource.id || index)}
        {@const rowKey = `resource:${resource.id || index}`}
        <details class="rp-stage-row" bind:open={() => expandedRows[rowKey] ?? false, (open) => setExpanded(rowKey, open)}>
          <summary>
            <span class="rp-stage-row-title">{resource.name || sf.fields.resourceName}</span>
            <span class="rp-stage-row-meta">{resource.value}</span>
          </summary>
          <div class="rp-stage-row-body">
            <StudioInput label={sf.fields.resourceName} value={resource.name} oninput={(value) => { resource.name = value; onChange(); }} />
            <div class="rp-draft-grid">
              <StudioNumber label={sf.fields.resourceValue} value={resource.value} min={resource.min} max={resource.max} onchange={(value) => { resource.value = value; onChange(); }} />
              <StudioNumber label={sf.fields.resourceMin} value={resource.min} min={-9999} max={9999} onchange={(value) => { resource.min = value; onChange(); }} />
              <StudioNumber label={sf.fields.resourceMax} value={resource.max} min={-9999} max={9999} onchange={(value) => { resource.max = value; onChange(); }} />
            </div>
            <div class="rp-stage-row-actions">
              <StudioIconButton label={sf.fields.remove} size="sm" onclick={() => { draft.data.customResources = (draft.data.customResources || []).filter((_, i) => i !== index); onChange(); }}>
                <Trash2 />
              </StudioIconButton>
            </div>
          </div>
        </details>
      {/each}
    </div>
    <StudioButton size="sm" variant="secondary" onclick={addResource}><Plus class="w-3.5 h-3.5" />{sf.fields.addResource}</StudioButton>
  </StudioSection>
</div>

<style>
  .rp-draft-form {
    width: 100%;
    max-width: 940px;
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

  .rp-stage-list {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--glass-border);
  }

  .rp-stage-row {
    border-bottom: 1px solid var(--glass-border);
  }

  .rp-stage-row summary {
    display: flex;
    align-items: baseline;
    gap: 12px;
    padding: 10px 4px;
    color: var(--text-secondary);
    cursor: pointer;
    list-style: none;
  }

  .rp-stage-row summary::-webkit-details-marker {
    display: none;
  }

  .rp-stage-row[open] summary {
    color: var(--text-primary);
  }

  .rp-stage-row-title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-primary);
    font-size: 12.5px;
    font-weight: 600;
  }

  .rp-stage-row-meta {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
  }

  .rp-stage-row-body {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 6px 4px 18px 20px;
  }

  .rp-stage-row-actions {
    display: flex;
    justify-content: flex-end;
  }

  @media (max-width: 760px) {
    .rp-draft-form {
      padding: 20px 16px 48px;
    }

    .rp-draft-grid {
      grid-template-columns: 1fr;
    }

    .rp-stage-row-body {
      padding-left: 4px;
    }
  }
</style>
