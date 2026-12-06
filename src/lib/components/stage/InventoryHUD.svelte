<script lang="ts">
  import { stageStore, type InventoryItem } from '../../stores/stage.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { getStageItemIcon } from '../../stage/ui/stage-icons';
  import { categoryLabel, ITEM_CATEGORY_FILTERS } from '../../stage/ui/format';
  import StageInventoryModal from './StageInventoryModal.svelte';
  import { Trash2, Package, FlaskConical, ArrowRightLeft, Layers } from 'lucide-svelte';
  interface Props {
    onopeninventory?: () => void;
  }
  let { onopeninventory }: Props = $props();
  let filter = $state<string>('all');
  let owner = $state<string | null>(null);
  let localShowInventoryModal = $state(false);
  function triggerOpenInventory() {
    if (onopeninventory) {
      onopeninventory();
    } else {
      localShowInventoryModal = true;
    }
  }
  const owners = $derived.by(() => {
    const list: Array<{ id: string | null; label: string }> = [{ id: null, label: i18n.t.stage.hero }];
    for (const a of Object.values(stageStore.session?.actors || {})) {
      list.push({ id: a.characterId, label: a.displayName });
    }
    return list;
  });
  const currentList = $derived.by((): InventoryItem[] => {
    const s = stageStore.session;
    if (!s) return [];
    if (!owner) return s.playerInventory || [];
    return s.actors[owner]?.inventory || [];
  });
  const filteredItems = $derived.by(() => {
    if (filter === 'all') return currentList;
    return currentList.filter((item) => item.category === filter);
  });
  function handleUse(item: InventoryItem) {
    if (stageStore.gmThinking) {
      sow_toast(i18n.t.stage.turnBusy, 'Soul Stage', 'info', 2500);
      return;
    }
    stageStore.useItem(item.id, owner);
  }
  async function handleDrop(item: InventoryItem) {
    const questItem = item.category === 'quest';
    if (questItem) {
      const ok = await dialogStore.confirm(
        i18n.t.stage.drop,
        i18n.t.stage.dropQuestConfirm.replace('{name}', item.name),
        i18n.t.stage.dropQuestConfirm,
        i18n.t.stage.cancel,
        true,
      );
      if (!ok) return;
      stageStore.removeItem(item.id, owner, true);
      return;
    }
    const ok = await dialogStore.confirm(
      i18n.t.stage.drop,
      i18n.t.stage.dropItemConfirm.replace('{name}', item.name),
      i18n.t.stage.dropItemConfirm,
      i18n.t.stage.cancel,
      false,
    );
    if (ok) stageStore.removeItem(item.id, owner);
  }
  function handleTransfer(item: InventoryItem) {
    const options = owners.filter((o) => o.id !== owner);
    if (options.length === 0) return;
    void (async () => {
      const labels = options.map((o) => o.label);
      const picked = await dialogStore.select(
        i18n.t.stage.transferTo.replace('{name}', item.name),
        item.name,
        labels,
        ''
      );
      if (!picked) return;
      const target = options[labels.indexOf(picked)];
      if (!target || !stageStore.session) return;
      stageStore.transferItem(item.id, owner, target.id);
    })();
  }
</script>
<div class="rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] p-3.5 flex flex-col gap-3 shadow-sm backdrop-blur-md">
  <div class="flex items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border)]">
    <span class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
      <Package class="w-3.5 h-3.5 text-[var(--accent)]" />
      {i18n.t.stage.inventory} ({currentList.length})
    </span>
    <button
      type="button"
      class="px-2.5 py-1 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass)] border border-[var(--glass-border)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface-glass-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer shadow-sm active:scale-95"
      onclick={triggerOpenInventory}
      use:tooltip={{ text: i18n.t.stage.openEquipment, position: 'top' }}
    >
      <Layers class="w-3.5 h-3.5 text-[var(--accent)]" />
      <span>{i18n.t.stage.equipmentPaperdoll}</span>
    </button>
  </div>
  {#if owners.length > 1}
    <div class="flex flex-wrap gap-x-1">
      {#each owners as o}
        <button
          type="button"
          class="pb-0.5 border-b-2 text-[11px] font-semibold cursor-pointer transition-colors {owner === o.id
            ? 'border-[var(--accent)] text-[var(--text-primary)]'
            : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
          aria-pressed={owner === o.id}
          onclick={() => (owner = o.id)}
        >
          {o.label}
        </button>
      {/each}
    </div>
  {/if}
  <div class="flex flex-wrap gap-x-3 gap-y-1 border-b border-[var(--glass-border)] pb-2">
    {#each ITEM_CATEGORY_FILTERS as cat}
      <button
        type="button"
        class="pb-0.5 border-b-2 text-[11px] cursor-pointer transition-colors {filter === cat
          ? 'border-[var(--accent)] text-[var(--text-primary)] font-semibold'
          : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
        aria-pressed={filter === cat}
        onclick={() => (filter = cat)}
      >
        {categoryLabel(cat)}
      </button>
    {/each}
  </div>
  <div class="space-y-1.5 max-h-52 overflow-y-auto pr-1 sow-scroll">
    {#if filteredItems.length === 0}
      <p class="text-[11px] text-[var(--text-muted)] italic text-center py-2">{i18n.t.stage.noResults}</p>
    {:else}
      {#each filteredItems as item}
        <div class="p-2.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass)] border border-[var(--glass-border)] hover:border-[var(--accent)]/40 flex items-center justify-between gap-2 group">
          <div
            class="min-w-0 flex-1 flex items-center gap-2.5 cursor-pointer"
            role="button"
            tabindex="0"
            onclick={triggerOpenInventory}
            onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); triggerOpenInventory(); } }}
            use:tooltip={{ text: i18n.t.stage.openEquipment, position: 'top' }}
          >
            <span class="w-6 h-6 rounded flex items-center justify-center shrink-0 text-[var(--accent)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] overflow-hidden p-0.5">
              <img src={getStageItemIcon(item)} alt="" class="w-4 h-4 object-contain brightness-110 drop-shadow-sm" />
            </span>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-semibold truncate text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">{item.name}</span>
                {#if item.quantity > 1}
                  <span class="text-[11px] font-mono text-[var(--text-muted)] shrink-0">x{item.quantity}</span>
                {/if}
                {#if item.equipped}
                  <span class="text-[11px] text-[var(--accent)] shrink-0">· {i18n.t.stage.equipped}</span>
                {/if}
              </div>
              {#if item.description}
                <p class="text-[11px] text-[var(--text-muted)] italic truncate">{item.description}</p>
              {/if}
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            {#if item.category === 'consumable' || item.useEffect}
              <button
                type="button"
                class="p-1 rounded text-[var(--text-muted)] hover:text-[var(--success)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer"
                aria-label={i18n.t.stage.useItemLabel.replace('{name}', item.name)}
                onclick={() => handleUse(item)}
                use:tooltip={{ text: i18n.t.stage.useItem, position: 'top' }}
              >
                <FlaskConical class="w-3 h-3" />
              </button>
            {/if}
            {#if owners.length > 1}
              <button
                type="button"
                class="p-1 rounded text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer"
                aria-label={i18n.t.stage.transferTo.replace('{name}', item.name)}
                onclick={() => void handleTransfer(item)}
                use:tooltip={{ text: i18n.t.stage.transfer, position: 'top' }}
              >
                <ArrowRightLeft class="w-3 h-3" />
              </button>
            {/if}
            <button
              type="button"
                class="p-1 rounded text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer"
              aria-label={i18n.t.stage.drop}
              onclick={() => void handleDrop(item)}
              use:tooltip={{ text: i18n.t.stage.drop, position: 'top' }}
            >
              <Trash2 class="w-3 h-3" />
            </button>
          </div>
        </div>
      {/each}
    {/if}
  </div>
</div>
{#if localShowInventoryModal}
  <StageInventoryModal onclose={() => (localShowInventoryModal = false)} />
{/if}
