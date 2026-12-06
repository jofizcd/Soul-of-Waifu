<script lang="ts">
  import { stageStore, type InventoryItem, type EquipmentSlot } from '../../stores/stage.svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { getStageItemIcon } from '../../stage/ui/stage-icons';
  import { categoryLabel, isEquippableCategory, ITEM_CATEGORY_FILTERS } from '../../stage/ui/format';
  import SowModal from '../common/SowModal.svelte';
  import {
    Sword, Shield, FlaskConical, Package, Crown, CircleDot, Trash2, ArrowRightLeft, Search, Layers, Shirt, Sparkles, Heart
  } from 'lucide-svelte';
  import { companionAidHints } from '../../stage/engine/companion-aid';
  interface Props {
    onclose?: () => void;
  }
  let { onclose }: Props = $props();
  let selectedOwner = $state<string | null>(null);
  let filterCategory = $state<string>('all');
  let searchQuery = $state('');
  let aidBusy = $state(false);
  let actionBusy = $state(false);
  $effect(() => {
    void stageStore.session?.sceneId;
    selectedOwner = null;
    filterCategory = 'all';
    searchQuery = '';
  });
  const aidHint = $derived.by(() => {
    const s = stageStore.session;
    if (!s || !selectedOwner) return undefined;
    return companionAidHints(s).find((h) => h.characterId === selectedOwner);
  });
  async function useAid(hint: NonNullable<typeof aidHint>) {
    if (aidBusy) return;
    aidBusy = true;
    try {
      await stageStore.useCompanionAid(hint.characterId, hint.item.id);
    } finally {
      aidBusy = false;
    }
  }
  const owners = $derived.by(() => {
    const list: Array<{ id: string | null; label: string }> = [{ id: null, label: i18n.t.stage.hero }];
    for (const a of Object.values(stageStore.session?.actors || {})) {
      list.push({ id: a.characterId, label: a.displayName });
    }
    return list;
  });
  const currentInventory = $derived.by((): InventoryItem[] => {
    const s = stageStore.session;
    if (!s) return [];
    if (!selectedOwner) return s.playerInventory || [];
    return s.actors[selectedOwner]?.inventory || [];
  });
  const slotsDefinition: Array<{ id: EquipmentSlot; label: string; icon: any; category: string }> = [
    { id: 'head', label: i18n.t.stage.slotHead, icon: Crown, category: 'armor' },
    { id: 'armor', label: i18n.t.stage.slotArmor, icon: Shirt, category: 'armor' },
    { id: 'main_hand', label: i18n.t.stage.slotMainHand, icon: Sword, category: 'weapon' },
    { id: 'off_hand', label: i18n.t.stage.slotOffHand, icon: Shield, category: 'armor' },
    { id: 'accessory', label: i18n.t.stage.slotAccessory, icon: Sparkles, category: 'misc' },
    { id: 'ring', label: i18n.t.stage.slotRing, icon: CircleDot, category: 'misc' },
  ];
  function getEquippedItem(slot: EquipmentSlot): InventoryItem | undefined {
    return currentInventory.find((i) => i.equipped && i.slot === slot);
  }
  const filteredBagItems = $derived.by(() => {
    let list = currentInventory;
    if (filterCategory !== 'all') {
      list = list.filter((i) => i.category === filterCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((i) =>
        i.name.toLowerCase().includes(q) ||
        (i.description || '').toLowerCase().includes(q)
      );
    }
    return list;
  });
  function handleEquip(item: InventoryItem, slot?: EquipmentSlot) {
    if (actionBusy) return;
    actionBusy = true;
    try {
      stageStore.equipItem(item.id, slot, selectedOwner);
    } finally {
      actionBusy = false;
    }
  }
  function handleUnequip(item: InventoryItem) {
    if (actionBusy) return;
    actionBusy = true;
    try {
      stageStore.unequipItem(item.id, selectedOwner);
    } finally {
      actionBusy = false;
    }
  }
  function handleUse(item: InventoryItem) {
    if (actionBusy || stageStore.gmThinking) return;
    actionBusy = true;
    try {
      stageStore.useItem(item.id, selectedOwner);
    } finally {
      actionBusy = false;
    }
  }
  async function handleDrop(item: InventoryItem) {
    const questItem = item.category === 'quest';
    const ok = await dialogStore.confirm(
      i18n.t.stage.drop,
      (questItem ? i18n.t.stage.dropQuestConfirm : i18n.t.stage.dropItemConfirm).replace('{name}', item.name),
      i18n.t.stage.drop,
      i18n.t.stage.cancel,
      questItem,
    );
    if (ok) {
      stageStore.removeItem(item.id, selectedOwner, questItem);
    }
  }
  async function handleEditEffect(item: InventoryItem) {
    const next = await dialogStore.prompt(
      i18n.t.stage.useEffectTitle,
      item.name,
      item.useEffect || '',
      i18n.t.stage.useEffectPh,
    );
    if (next === null || next === undefined) return;
    stageStore.setItemEffect(item.id, selectedOwner, next.trim());
  }
  async function handleEditTags(item: InventoryItem) {
    const next = await dialogStore.prompt(
      i18n.t.stage.itemTagsTitle,
      item.name,
      (item.tags || []).join(', '),
      i18n.t.stage.itemTagsPh,
    );
    if (next === null || next === undefined) return;
    stageStore.setItemTags(item.id, next, selectedOwner);
  }
  async function handleEditCharge(item: InventoryItem) {
    const next = await dialogStore.prompt(
      i18n.t.stage.itemChargeTitle,
      item.name,
      item.charges != null ? String(item.charges) : '',
      i18n.t.stage.itemChargePh,
    );
    if (next === null || next === undefined) return;
    const raw = Number(next.trim());
    item.charges = Number.isFinite(raw) ? Math.max(0, Math.min(99, Math.trunc(raw))) : undefined;
    stageStore.persistSession();
  }
  async function handleTransfer(item: InventoryItem) {
    const otherOwners = owners.filter((o) => o.id !== selectedOwner);
    if (otherOwners.length === 0) return;
    const labels = otherOwners.map((o) => o.label);
    const picked = await dialogStore.select(
      i18n.t.stage.transferTo.replace('{name}', item.name),
      item.name,
      labels,
      ''
    );
    if (!picked) return;
    const target = otherOwners[labels.indexOf(picked)];
    if (target) {
      stageStore.transferItem(item.id, selectedOwner, target.id);
    }
  }
</script>
<SowModal title={i18n.t.stage.openEquipment} maxWidth="max-w-4xl" onclose={onclose}>
  <div class="flex flex-col gap-4 text-xs font-sans">
    {#if owners.length > 1}
      <div class="flex items-center gap-3 flex-wrap border-b border-[var(--glass-border)] pb-2">
        {#each owners as o}
          <button
            type="button"
            class="pb-0.5 border-b-2 text-xs font-semibold cursor-pointer transition-colors {selectedOwner === o.id
              ? 'border-[var(--accent)] text-[var(--text-primary)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
            aria-pressed={selectedOwner === o.id}
            onclick={() => (selectedOwner = o.id)}
          >
            {o.label}
          </button>
        {/each}
      </div>
    {/if}
    {#if aidHint}
      <div class="flex items-center gap-3 flex-wrap px-3 py-2 rounded-[var(--ui-radius-sm,8px)] bg-[var(--danger)]/10 border border-[var(--danger)]/30">
        <Heart class="w-4 h-4 text-[var(--danger)] shrink-0" />
        <span class="text-[var(--text-primary)] font-semibold">
          {i18n.t.stage.aidBannerTitle}: {aidHint.name} {aidHint.hp}/{aidHint.maxHp}
        </span>
        <span class="text-[var(--text-muted)]">
          {aidHint.item.name} · +{aidHint.amount} {i18n.t.stage.catHp}
        </span>
        <button
          type="button"
          class="ml-auto px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={aidBusy}
          onclick={() => useAid(aidHint)}
        >
          {i18n.t.stage.aidButton.replace('{name}', aidHint.name).replace('{item}', aidHint.item.name)}
        </button>
      </div>
    {/if}
    <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-start min-h-[440px]">
      <div class="md:col-span-5 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] p-4 flex flex-col gap-3 shadow-sm">
        <div class="flex items-center justify-between border-b border-[var(--glass-border)] pb-2">
          <span class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <Layers class="w-4 h-4 text-[var(--accent)]" />
            {i18n.t.stage.equipmentPaperdoll}
          </span>
          <span class="text-[11px] text-[var(--text-muted)] font-mono">
            {currentInventory.filter((i) => i.equipped).length} / {slotsDefinition.length}
          </span>
        </div>
        <div class="space-y-2">
          {#each slotsDefinition as slotDef}
            {@const equipped = getEquippedItem(slotDef.id)}
            {@const SlotIcon = slotDef.icon}
            <div
              class="p-2.5 rounded-[var(--ui-radius-sm,8px)] border transition-all flex items-center justify-between gap-2.5 {equipped
                ? 'bg-[var(--surface-glass-card)] border-[var(--accent)]/40 shadow-sm'
                : 'bg-[var(--surface-glass)]/40 border-dashed border-[var(--glass-border)]'}"
            >
              <div class="flex items-center gap-2.5 min-w-0 flex-1">
                <div class="w-8 h-8 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] flex items-center justify-center shrink-0 text-[var(--accent)] overflow-hidden p-1">
                  {#if equipped}
                    <img src={getStageItemIcon(equipped)} alt="" class="w-5 h-5 object-contain brightness-110 drop-shadow-sm" />
                  {:else}
                    <SlotIcon class="w-4 h-4" />
                  {/if}
                </div>
                <div class="min-w-0 flex-1">
                  <span class="text-[11px] font-semibold text-[var(--text-muted)] block">
                    {slotDef.label}
                  </span>
                  {#if equipped}
                    <span class="text-xs font-bold text-[var(--text-primary)] truncate block">
                      {equipped.name}
                    </span>
                    {#if equipped.description}
                      <p class="text-[10px] text-[var(--text-secondary)] italic truncate mt-0.5">
                        {equipped.description}
                      </p>
                    {/if}
                  {:else}
                    <span class="text-[11px] text-[var(--text-muted)] italic block">
                      {i18n.t.stage.emptySlot}
                    </span>
                  {/if}
                </div>
              </div>
              {#if equipped}
                <button
                  type="button"
                  class="px-2.5 py-1 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer shrink-0 shadow-sm"
                  onclick={() => handleUnequip(equipped)}
                >
                  {i18n.t.stage.unequip}
                </button>
              {/if}
            </div>
          {/each}
        </div>
      </div>
      <div class="md:col-span-7 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] p-4 flex flex-col gap-3 shadow-sm">
        <div class="flex items-center justify-between border-b border-[var(--glass-border)] pb-2 flex-wrap gap-2">
          <span class="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-1.5">
            <Package class="w-4 h-4 text-[var(--accent)]" />
            {i18n.t.stage.bag} ({currentInventory.length})
          </span>
          <SowSearch
            bind:value={searchQuery}
            placeholder={i18n.t.stage.searchPlaceholder}
            class="w-40"
          />
        </div>
        <div class="flex flex-wrap gap-x-3 gap-y-1 border-b border-[var(--glass-border)] pb-2">
          {#each ITEM_CATEGORY_FILTERS as cat}
            <button
              type="button"
              class="pb-0.5 border-b-2 text-[11px] cursor-pointer transition-colors {filterCategory === cat
                ? 'border-[var(--accent)] text-[var(--text-primary)] font-semibold'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
              aria-pressed={filterCategory === cat}
              onclick={() => (filterCategory = cat)}
            >
              {categoryLabel(cat)}
            </button>
          {/each}
        </div>
        <div class="space-y-2 max-h-[380px] overflow-y-auto pr-1 sow-scroll">
          {#if filteredBagItems.length === 0}
            <div class="p-6 text-center text-[var(--text-muted)] italic">
              {i18n.t.stage.noResults}
            </div>
          {:else}
            {#each filteredBagItems as item}
              <div class="p-3 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] hover:border-[var(--accent)]/30 transition-colors flex flex-col gap-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0 flex-1">
                    <span class="w-7 h-7 rounded-[var(--ui-radius-sm,6px)] flex items-center justify-center shrink-0 text-[var(--accent)] bg-[var(--surface-glass)] border border-[var(--glass-border)] overflow-hidden p-0.5">
                      <img src={getStageItemIcon(item)} alt="" class="w-4 h-4 object-contain brightness-110 drop-shadow-sm" />
                    </span>
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-2">
                        <span class="text-xs font-bold text-[var(--text-primary)] truncate">{item.name}</span>
                        {#if item.quantity > 1}
                          <span class="text-[11px] font-mono text-[var(--text-muted)] shrink-0">x{item.quantity}</span>
                        {/if}
                        {#if item.equipped}
                          <span class="text-[11px] text-[var(--accent)] shrink-0">· {i18n.t.stage.equipped}</span>
                        {/if}
                      </div>
                      <span class="text-[11px] text-[var(--text-muted)] block mt-0.5">
                        {categoryLabel(item.category)}
                      </span>
                    </div>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    {#if item.equipped}
                      <button
                        type="button"
                        class="px-2.5 py-1 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                        onclick={() => handleUnequip(item)}
                      >
                        {i18n.t.stage.unequip}
                      </button>
                    {:else if isEquippableCategory(item.category)}
                      <button
                        type="button"
                        class="px-2.5 py-1 rounded-[var(--ui-radius-sm,6px)] bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] text-[11px] font-semibold transition-colors cursor-pointer"
                        onclick={() => handleEquip(item)}
                      >
                        {i18n.t.stage.equip}
                      </button>
                    {/if}
                    {#if item.category === 'consumable' || item.useEffect}
                      <span
                        class="text-[10px] font-mono text-[var(--text-muted)]/80 whitespace-nowrap"
                        aria-label={typeof item.charges === 'number'
                          ? (typeof item.rechargeIn === 'number' && item.rechargeIn > 0
                            ? i18n.t.stage.chargesRecharging.replace('{n}', String(item.rechargeIn))
                            : i18n.t.stage.chargesLabel.replace('{n}', String(item.charges)))
                          : ''}
                      >
                        {#if typeof item.charges === 'number'}
                          ⚡{item.charges}{#if typeof item.rechargeIn === 'number' && item.rechargeIn > 0}<span class="opacity-60"> (+{item.rechargeIn})</span>{/if}
                        {/if}
                      </span>
                      <button
                        type="button"
                        class="p-1.5 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass)] hover:bg-[var(--success)]/20 border border-[var(--glass-border)] text-[var(--text-muted)] hover:text-[var(--success)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        onclick={() => handleUse(item)}
                        disabled={typeof item.charges === 'number' && item.charges <= 0}
                        aria-label={i18n.t.stage.useItemLabel.replace('{name}', item.name)}
                        use:tooltip={{ text: i18n.t.stage.useItem, position: 'top' }}
                      >
                        <FlaskConical class="w-3.5 h-3.5" />
                      </button>
                    {/if}
                    {#if owners.length > 1}
                      <button
                        type="button"
                        class="p-1.5 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                        onclick={() => handleTransfer(item)}
                        aria-label={i18n.t.stage.transfer}
                        use:tooltip={{ text: i18n.t.stage.transfer, position: 'top' }}
                      >
                        <ArrowRightLeft class="w-3.5 h-3.5" />
                      </button>
                    {/if}
                    <button
                      type="button"
                      class="p-1.5 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass)] hover:bg-[var(--danger)]/20 border border-[var(--glass-border)] text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors cursor-pointer"
                      onclick={() => handleDrop(item)}
                      aria-label={i18n.t.stage.drop}
                      use:tooltip={{ text: i18n.t.stage.drop, position: 'top' }}
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {#if item.description}
                  <p class="text-[11px] text-[var(--text-secondary)] italic leading-relaxed pl-9">
                    {item.description}
                  </p>
                {/if}
                <div class="pl-9">
                  <button
                    type="button"
                    onclick={() => handleEditEffect(item)}
                    title={i18n.t.stage.useEffectTitle}
                    class="text-[11px] font-mono px-2 py-0.5 rounded-md border transition-colors cursor-pointer {item.useEffect
                      ? 'text-[var(--accent)] border-[var(--accent)]/40 bg-[var(--accent)]/10 hover:bg-[var(--accent)]/20'
                      : 'text-[var(--text-muted)] border-dashed border-[var(--glass-border)] hover:text-[var(--text-secondary)] hover:border-[var(--text-muted)]'}"
                  >
                    {item.useEffect ? `⚡ ${item.useEffect}` : `+ ${i18n.t.stage.useEffectTitle}`}
                  </button>
                  {#if typeof item.charges === 'number'}
                    <button
                      type="button"
                      onclick={() => handleEditCharge(item)}
                      title={i18n.t.stage.itemChargeTitle}
                      class="ml-2 text-[11px] px-2 py-0.5 rounded-md border transition-colors cursor-pointer align-middle {item.charges > 0
                        ? 'text-[var(--accent)] border-[var(--accent)]/40 bg-[var(--accent)]/10'
                        : 'text-[var(--danger)] border-[var(--danger)]/40 bg-[var(--danger)]/10'}"
                    >
                      {i18n.t.stage.itemChargeLabel.replace('{n}', String(item.charges))}
                      {#if item.rechargeIn}
                        <span class="text-[var(--text-muted)]"> (+1/{item.rechargeIn})</span>
                      {/if}
                    </button>
                  {/if}
                  {#if item.requiresItem}
                    <span
                      class="ml-2 text-[10px] px-1.5 py-0.5 rounded-md border border-[var(--warning)]/40 bg-[var(--warning)]/10 text-[var(--warning)] align-middle inline-block"
                      title={i18n.t.stage.itemGatePh}
                    >
                      🔒 {i18n.t.stage.itemGateNeeds.replace('{item}', item.requiresItem)}
                    </span>
                  {/if}
                  {#if (item.tags || []).length > 0}
                    <span class="ml-2 inline-flex flex-wrap gap-1 align-middle">
                      {#each item.tags as tag (tag)}
                        <button
                          type="button"
                          onclick={() => handleEditTags(item)}
                          title={i18n.t.stage.itemTagsTitle}
                          class="text-[10px] px-1.5 py-0.5 rounded-md border border-[var(--glass-border)] bg-[var(--surface-glass)] text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:border-[var(--text-muted)] transition-colors cursor-pointer"
                        >
                          #{tag}
                        </button>
                      {/each}
                    </span>
                  {:else}
                    <button
                      type="button"
                      onclick={() => handleEditTags(item)}
                      title={i18n.t.stage.itemTagsTitle}
                      class="ml-2 text-[11px] px-2 py-0.5 rounded-md border border-dashed border-[var(--glass-border)] text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:border-[var(--text-muted)] transition-colors cursor-pointer align-middle"
                    >
                      + {i18n.t.stage.itemTagsTitle}
                    </button>
                  {/if}
                </div>
              </div>
            {/each}
          {/if}
        </div>
      </div>
    </div>
  </div>
</SowModal>
