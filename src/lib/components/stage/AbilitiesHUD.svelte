<script lang="ts">
  import { stageStore } from '../../stores/stage.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { canUseAbility } from '../../stage/engine/abilities';
  import type { StageAbility, AbilityCategory } from '../../stage/schema/contracts';
  import {
    Zap, Plus, Clock, Heart, Coins, ChevronRight
  } from 'lucide-svelte';
  interface Props {
    embedded?: boolean;
    compact?: boolean;
    hideTitle?: boolean;
    onopen?: () => void;
  }
  let { embedded = false, compact = false, hideTitle = false, onopen }: Props = $props();
  const session = $derived(stageStore.session);
  const scene = $derived(stageStore.activeScene);
  const abilities = $derived.by<StageAbility[]>(() => {
    return session?.abilities || scene?.abilities || [];
  });
  let selectedCategory = $state<string>('all');
  let isAdding = $state(false);
  let newName = $state('');
  let newDescription = $state('');
  let newCategory = $state<AbilityCategory>('combat');
  let newCooldown = $state(2);
  let newEffect = $state('');
  let newEffectType = $state('');
  let newEffectValue = $state('');
  let newHpCost = $state(0);
  let newGoldCost = $state(0);
  const filteredAbilities = $derived.by(() => {
    if (selectedCategory === 'all') return abilities;
    return abilities.filter((a) => a.category === selectedCategory);
  });
  const categories = $derived([
    { id: 'all', label: i18n.t.stage.filterAll || 'All' },
    { id: 'combat', label: i18n.t.stage.categoryCombat || 'Combat' },
    { id: 'magic', label: i18n.t.stage.categoryMagic || 'Magic' },
    { id: 'tech', label: i18n.t.stage.categoryTech || 'Tech' },
    { id: 'social', label: i18n.t.stage.categorySocial || 'Social' },
    { id: 'stealth', label: i18n.t.stage.categoryStealth || 'Stealth' },
    { id: 'survival', label: i18n.t.stage.categorySurvival || 'Survival' },
    { id: 'perk', label: i18n.t.stage.categoryPerk || 'Perks' },
  ]);
  function categoryLabel(cat: AbilityCategory): string {
    switch (cat) {
      case 'combat': return i18n.t.stage.categoryCombat;
      case 'magic': return i18n.t.stage.categoryMagic;
      case 'tech': return i18n.t.stage.categoryTech;
      case 'social': return i18n.t.stage.categorySocial;
      case 'stealth': return i18n.t.stage.categoryStealth;
      case 'survival': return i18n.t.stage.categorySurvival;
      case 'perk': return i18n.t.stage.categoryPerk;
      default: return cat;
    }
  }
  function isOnCooldown(ability: StageAbility): boolean {
    return typeof ability.currentCooldown === 'number' && ability.currentCooldown > 0;
  }
  function statusColor(ability: StageAbility): string {
    if (isOnCooldown(ability)) return 'text-[var(--warning)]';
    if (ability.cooldownTurns > 0) return 'text-[var(--success)]';
    return 'text-[var(--text-muted)]';
  }
  function statusLabel(ability: StageAbility): string {
    if (isOnCooldown(ability)) {
      return `${ability.currentCooldown} ${i18n.t.stage.turnWord.slice(0, 1)}.`;
    }
    if (ability.cooldownTurns > 0) return i18n.t.stage.abilityReady;
    return i18n.t.stage.abilityPassive;
  }

  function handleActivate(ability: StageAbility) {
    if (!session) return;
    stageStore.useAbility(ability.id);
  }

  const effectTypeOptions = ['', 'heal_hp', 'damage', 'mod_tracker', 'apply_status', 'custom'] as const;
  function handleCreateAbility() {
    const clean = newName.trim();
    if (!clean) return;
    const evNum = Number(newEffectValue);
    stageStore.createAbility({
      name: clean,
      description: newDescription.trim(),
      category: newCategory,
      cooldownTurns: Math.max(0, newCooldown),
      effect: newEffect.trim() || undefined,
      effectType: (newEffectType || undefined) as any,
      effectValue: newEffectValue.trim() === '' ? undefined : (Number.isFinite(evNum) && /^-?\d+(\.\d+)?$/.test(newEffectValue.trim()) ? evNum : newEffectValue.trim()),
      cost: (newHpCost > 0 || newGoldCost > 0) ? { hp: newHpCost > 0 ? newHpCost : undefined, gold: newGoldCost > 0 ? newGoldCost : undefined } : undefined,
    });
    newName = '';
    newDescription = '';
    newEffect = '';
    newEffectType = '';
    newEffectValue = '';
    newCooldown = 2;
    newHpCost = 0;
    newGoldCost = 0;
    isAdding = false;
  }
</script>

{#if compact}
  <div class="rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] p-3.5 flex flex-col gap-2.5 shadow-sm backdrop-blur-md">
    <div class="flex items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border)]">
      <span class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5 min-w-0">
        <Zap class="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
        <span class="truncate">{i18n.t.stage.abilitiesTitle}</span>
      </span>
      <button
        type="button"
        class="flex items-center gap-1 shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        onclick={() => onopen?.()}
        aria-label={i18n.t.stage.openDetails}
      >
        <span class="text-[11px] font-mono font-semibold">{abilities.length}</span>
        <ChevronRight class="w-3.5 h-3.5" />
      </button>
    </div>

    {#if abilities.length === 0}
      <p class="text-[11px] text-[var(--text-muted)] italic text-center py-2">{i18n.t.stage.noAbilities}</p>
    {:else}
      <div class="flex flex-col">
        {#each abilities.slice(0, 4) as ability (ability.id)}
          <button
            type="button"
            class="w-full text-left px-2 py-1.5 rounded-[var(--ui-radius-sm,8px)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer group"
            onclick={() => onopen?.()}
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-semibold text-[var(--text-primary)] truncate group-hover:text-[var(--accent)] transition-colors">
                {ability.name}
              </span>
              <span class="flex items-center gap-1.5 shrink-0 text-[10px] font-medium {statusColor(ability)}">
                <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                {statusLabel(ability)}
              </span>
            </div>
            {#if ability.cooldownTurns > 0}
              {@const compactTotal = Math.max(1, ability.cooldownTurns)}
              {@const compactLeft = Math.max(0, Math.min(compactTotal, ability.currentCooldown || 0))}
              <div class="h-[3px] rounded-full bg-white/10 overflow-hidden mt-1">
                <div
                  class="h-full rounded-full {compactLeft > 0 ? 'bg-[var(--warning)]' : 'bg-[var(--success)]'}"
                  style="width: {compactLeft > 0 ? Math.round((compactLeft / compactTotal) * 100) : 100}%"
                ></div>
              </div>
            {/if}
            <span class="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
              {categoryLabel(ability.category)}
            </span>
          </button>
        {/each}
      </div>
      {#if abilities.length > 4}
        <button
          type="button"
          class="text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text-secondary)] text-center transition-colors cursor-pointer"
          onclick={() => onopen?.()}
        >
          +{abilities.length - 4}
        </button>
      {/if}
    {/if}
  </div>
{:else}
  <div class="abilities-hud {embedded ? 'embedded' : ''} flex flex-col h-full gap-3 p-3">
    
    <div class="flex items-center gap-2 border-b border-[var(--glass-border)] pb-2 {hideTitle ? 'justify-end' : 'justify-between'}">
      {#if !hideTitle}
        <div class="flex items-center gap-2 min-w-0">
          <Zap class="w-4 h-4 text-[var(--accent)] shrink-0" />
          <span class="font-bold text-xs uppercase tracking-wider text-[var(--text-secondary)] truncate">
            {i18n.t.stage.abilitiesTitle}
          </span>
          <span class="text-[11px] font-mono text-[var(--text-muted)] shrink-0">{abilities.length}</span>
        </div>
      {/if}

      <button
        type="button"
        class="flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] font-bold transition-all cursor-pointer shrink-0"
        onclick={() => (isAdding = !isAdding)}
      >
        <Plus class="w-3.5 h-3.5" />
        <span>{i18n.t.stage.addAbility}</span>
      </button>
    </div>

    
    <div class="flex items-center gap-3 flex-wrap overflow-x-auto pb-1 border-b border-[var(--glass-border)] no-scrollbar">
      {#each categories as cat}
        <button
          type="button"
          class="pb-0.5 border-b-2 text-[11px] whitespace-nowrap cursor-pointer transition-colors {selectedCategory === cat.id
            ? 'border-[var(--accent)] text-[var(--text-primary)] font-semibold'
            : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
          aria-pressed={selectedCategory === cat.id}
          onclick={() => (selectedCategory = cat.id)}
        >
          {cat.label}
        </button>
      {/each}
    </div>

    
    {#if isAdding}
      <div class="add-form p-3.5 rounded-xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] flex flex-col gap-2.5 animate-fadeIn">
        <span class="text-xs font-bold text-[var(--text-primary)]">{i18n.t.stage.addAbility}</span>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            placeholder={i18n.t.stage.abilityNamePh}
            bind:value={newName}
            class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
          />
          <select
            bind:value={newCategory}
            class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none cursor-pointer"
          >
            {#each categories.filter((c) => c.id !== 'all') as cat}
              <option value={cat.id}>{cat.label}</option>
            {/each}
          </select>
          <input
            type="number"
            min="0"
            placeholder={i18n.t.stage.abilityCooldownPh}
            bind:value={newCooldown}
            class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
          />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            placeholder={i18n.t.stage.abilityHpCostPh}
            bind:value={newHpCost}
            class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
          />
          <input
            type="number"
            min="0"
            placeholder={i18n.t.stage.abilityGoldCostPh}
            bind:value={newGoldCost}
            class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
          />
        </div>
        <input
          type="text"
          placeholder={i18n.t.stage.abilityEffectPh}
          bind:value={newEffect}
          class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
        />
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            bind:value={newEffectType}
            title={i18n.t.stage.abilityEffectTypePh}
            class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none cursor-pointer"
          >
            {#each effectTypeOptions as et}
              <option value={et}>{et === '' ? i18n.t.stage.abilityEffectTypeNone : et}</option>
            {/each}
          </select>
          <input
            type="text"
            placeholder={i18n.t.stage.abilityEffectValuePh}
            bind:value={newEffectValue}
            class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
          />
        </div>
        <textarea
          placeholder={i18n.t.stage.abilityDescPh}
          bind:value={newDescription}
          rows="2"
          class="px-3 py-1.5 text-xs rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none resize-none"
        ></textarea>
        <div class="flex justify-end gap-2">
          <button
            type="button"
            class="px-3 py-1 text-xs rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] cursor-pointer transition-colors"
            onclick={() => (isAdding = false)}
          >
            {i18n.t.stage.cancel}
          </button>
          <button
            type="button"
            class="px-3 py-1 text-xs rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)] font-bold hover:brightness-110 cursor-pointer"
            onclick={handleCreateAbility}
          >
            {i18n.t.stage.abilitySave}
          </button>
        </div>
      </div>
    {/if}

    
    {#if abilities.length === 0}
      <div class="flex flex-col items-center justify-center py-12 text-center text-xs text-[var(--text-muted)] gap-2">
        <Zap class="w-8 h-8 text-[var(--text-muted)] opacity-40" />
        <span>{i18n.t.stage.abilityEmptyTitle}</span>
        <button
          type="button"
          class="mt-2 px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)] font-bold hover:brightness-110 cursor-pointer"
          onclick={() => (isAdding = true)}
        >
          {i18n.t.stage.abilityCreateFirst}
        </button>
      </div>
    {:else if filteredAbilities.length === 0}
      <div class="text-center py-8 text-xs text-[var(--text-muted)]">
        {i18n.t.stage.abilityEmptyCat.replace('{cat}', selectedCategory)}
      </div>
    {:else}
      <div class="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3 overflow-y-auto pr-1 sow-scroll">
        {#each filteredAbilities as ability (ability.id)}
          {@const check = session ? canUseAbility(session, ability) : { canUse: true }}
          {@const onCd = isOnCooldown(ability)}

          <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass)] border border-[var(--glass-border)] flex flex-col justify-between gap-2.5 transition-colors hover:bg-[var(--surface-glass-hover)] {onCd ? 'opacity-85' : ''}">
            
            <div class="space-y-2">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-[10px] text-[var(--text-muted)] uppercase font-bold tracking-wider">
                    {categoryLabel(ability.category)}
                  </p>
                  <h4 class="text-xs font-bold text-[var(--text-primary)] leading-snug mt-0.5">
                    {ability.name}
                  </h4>
                </div>

                <span class="flex items-center gap-1.5 text-[10px] font-medium shrink-0 {statusColor(ability)}">
                  <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                  {#if onCd}
                    <Clock class="w-3 h-3" />
                  {/if}
                  {statusLabel(ability)}
                </span>
              </div>
              {#if ability.cooldownTurns > 0}
                {@const cdTotal = Math.max(1, ability.cooldownTurns)}
                {@const cdLeft = Math.max(0, Math.min(cdTotal, ability.currentCooldown || 0))}
                {@const cdPct = Math.round((cdLeft / cdTotal) * 100)}
                <div
                  class="h-1 rounded-full bg-white/10 overflow-hidden"
                  role="progressbar"
                  aria-valuenow={cdLeft}
                  aria-valuemin={0}
                  aria-valuemax={cdTotal}
                  title={onCd ? `${cdLeft} / ${cdTotal}` : statusLabel(ability)}
                >
                  <div
                    class="h-full rounded-full transition-all {onCd ? 'bg-[var(--warning)]' : 'bg-[var(--success)]'}"
                    style="width: {onCd ? cdPct : 100}%"
                  ></div>
                </div>
              {/if}

              
              {#if ability.description}
                <p class="text-xs text-[var(--text-secondary)] leading-relaxed italic border-l-2 border-[var(--glass-border)] pl-2.5">
                  {ability.description}
                </p>
              {/if}

              
              {#if ability.effect}
                <div class="flex items-start gap-1.5 text-[11px] text-[var(--text-secondary)] leading-relaxed">
                  <span class="text-[var(--text-muted)] shrink-0">→</span>
                  <span>{ability.effect}</span>
                </div>
              {/if}
            </div>

            
            <div class="flex items-center justify-between gap-2 pt-2 border-t border-[var(--glass-border)] flex-wrap">
              
              <div class="flex items-center gap-2 flex-wrap text-[11px] font-mono">
                {#if ability.cost?.hp}
                  <span class="font-semibold text-[var(--danger)] flex items-center gap-1">
                    <Heart class="w-3 h-3" /> {ability.cost.hp} HP
                  </span>
                {/if}
                {#if ability.cost?.gold}
                  <span class="font-semibold text-[var(--warning)] flex items-center gap-1">
                    <Coins class="w-3 h-3" /> {ability.cost.gold} G
                  </span>
                {/if}
                {#if ability.cost?.tracker}
                  <span class="font-semibold text-[var(--text-secondary)]">
                    {ability.cost.tracker.amount} {ability.cost.tracker.id}
                  </span>
                {/if}
                {#if ability.requiredFactionStanding}
                  <span class="text-[10px] text-[var(--text-muted)]">
                    {i18n.t.stage.abilityReqLabel}: {ability.requiredFactionStanding.minStanding} ({ability.requiredFactionStanding.factionId})
                  </span>
                {/if}
              </div>

              
              {#if ability.cooldownTurns > 0 || ability.effect || ability.cost}
                <button
                  type="button"
                  disabled={!check.canUse}
                  title={!check.canUse ? check.reason : `${i18n.t.stage.abilityActivate} ${ability.name}`}
                  class="px-3.5 py-1.5 rounded-[var(--ui-radius-sm,6px)] text-xs font-bold transition-all cursor-pointer {check.canUse ? 'bg-[var(--accent)] text-[var(--accent-foreground)] hover:brightness-110 active:scale-95' : 'bg-[var(--surface-glass)] text-[var(--text-muted)] cursor-not-allowed border border-[var(--glass-border)]'}"
                  onclick={() => handleActivate(ability)}
                >
                  {onCd ? `${ability.currentCooldown} ${i18n.t.stage.turnWord.slice(0, 1)}.` : i18n.t.stage.abilityActivate}
                </button>
              {/if}
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .abilities-hud.embedded {
    padding: 0;
  }
</style>
