<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { Search, Plus, Trash2, Package } from 'lucide-svelte';
  const t = $derived(i18n.t.chatview.inventoryModal);
  const tc = $derived(i18n.t.chatview);
  const variables = $derived(chatStore.activeVariables);
  const stateValues = $derived(chatStore.activeVariablesState);
  let searchQuery = $state('');
  let newEntryInputs = $state<Record<string, string>>({});
  function ownerOf(v: any): string {
    const o = String(v?.owner || 'character').toLowerCase();
    if (o === 'player' || o === 'user') return tc.ownerPlayer;
    if (o === 'shared') return tc.ownerShared;
    return tc.ownerCharacter;
  }
  const collectionVars = $derived(
    (variables || []).filter((v) => (v.type === 'list' || (!v.type && Array.isArray((v as any).default))) && !(v as any).hidden_from_hud)
  );
  const slotVars = $derived(
    (variables || []).filter((v) => (v as any).category === 'slot' && !(v as any).hidden_from_hud)
  );
  function entriesOf(v: any): string[] {
    const raw = stateValues[v.id] ?? stateValues[v.name] ?? (v as any).default ?? [];
    if (!Array.isArray(raw)) return [];
    return raw
      .map((it: any) => (typeof it === 'string' ? it : String(it?.name ?? '')))
      .map((s: string) => s.trim())
      .filter(Boolean);
  }
  function visibleEntriesOf(v: any): string[] {
    const all = entriesOf(v);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter((s) => s.toLowerCase().includes(q));
  }
  function totalCountOf(v: any): number {
    return entriesOf(v).length;
  }
  async function addEntry(v: any) {
    const text = (newEntryInputs[v.id] || '').trim();
    if (!text) return;
    await chatStore.addInventoryItem(text, 1, v.id);
    newEntryInputs[v.id] = '';
  }
  async function removeEntry(v: any, entry: string) {
    await chatStore.removeInventoryItem(entry, 1, v.id);
  }
  async function useEntry(v: any, entry: string) {
    await chatStore.useInventoryItem(entry, v.id);
  }
  async function setSlot(v: any, next: string) {
    await chatStore.mutateActiveVariable(v.id, next, 'set');
  }
</script>
{#if dialogStore.activeModal.type === 'inventory'}
<SowModal
  onclose={() => dialogStore.closeModal()}
  title={t.title}
  maxWidth="max-w-2xl"
>
  <div class="flex flex-col gap-4">
    <SowSearch bind:value={searchQuery} placeholder={t.searchPlaceholder} class="w-full" />
    {#if slotVars.length > 0}
      <div class="flex flex-col gap-2">
        <div class="text-[10px] font-bold uppercase tracking-wider text-white/50">{t.slotsTitle}</div>
        {#each slotVars as v (v.id)}
          {@const cur = String(stateValues[v.id] ?? stateValues[v.name] ?? (v as any).default ?? '')}
          <div class="flex items-center gap-2 p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
            <span class="text-xs text-white/80 w-32 truncate">{v.name}</span>
            <span class="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-white/50 font-bold">{ownerOf(v)}</span>
            <input
              type="text"
              value={cur}
              onchange={(e) => setSlot(v, (e.target as HTMLInputElement).value)}
              onkeydown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
              class="flex-1 px-2 py-1 rounded-lg bg-black/40 border border-white/10 text-xs text-white outline-none"
            />
            {#if cur}
              <button
                type="button"
                onclick={() => setSlot(v, '')}
                class="p-1.5 rounded-lg text-white/40 hover:text-rose-300 cursor-pointer"
                title={t.clearTitle}
              >
                <Trash2 class="w-3.5 h-3.5" />
              </button>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
    {#if collectionVars.length === 0}
      <div class="py-10 text-center text-white/40 text-xs flex flex-col items-center gap-2">
        <Package class="w-8 h-8 text-white/20" />
        <span>{t.emptyTitle}</span>
      </div>
    {:else}
      {#each collectionVars as v (v.id)}
        {@const entries = visibleEntriesOf(v)}
        {@const total = totalCountOf(v)}
        <div class="flex flex-col gap-2 p-3 rounded-xl bg-white/[0.03] border border-white/5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-white/90">{v.name}</span>
            <span class="flex items-center gap-1.5">
              <span class="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-white/50 font-bold">{ownerOf(v)}</span>
              <span class="text-[10px] font-mono text-white/40">({searchQuery.trim() ? `${entries.length}/${total}` : total})</span>
            </span>
          </div>
          {#if entries.length === 0}
            <span class="text-[11px] text-white/30 italic">{t.emptyCollection}</span>
          {:else}
            <div class="flex flex-wrap gap-1.5">
              {#each entries as entry}
                <span class="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/[0.08] border border-white/10 text-xs text-white">
                  <button type="button" onclick={() => useEntry(v, entry)} class="hover:text-emerald-300 cursor-pointer truncate max-w-[160px]" title={t.useEntry}>
                    {entry}
                  </button>
                  <button
                    type="button"
                    onclick={() => removeEntry(v, entry)}
                    class="opacity-50 hover:opacity-100 hover:text-rose-400 cursor-pointer"
                    title={t.removeTitle}
                  >
                    <Trash2 class="w-3 h-3" />
                  </button>
                </span>
              {/each}
            </div>
          {/if}
          <form
            onsubmit={(e) => {
              e.preventDefault();
              addEntry(v);
            }}
            class="flex items-center gap-1.5"
          >
            <input
              type="text"
              bind:value={newEntryInputs[v.id]}
              placeholder={t.addEntryPh}
              class="flex-1 px-2.5 py-1 rounded-lg bg-black/40 border border-white/10 text-xs text-white placeholder:text-white/30 outline-none"
            />
            <button type="submit" class="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer" title={t.addTitle}>
              <Plus class="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      {/each}
    {/if}
  </div>
</SowModal>
{/if}
