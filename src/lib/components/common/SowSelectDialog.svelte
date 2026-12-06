<script lang="ts">
  import { dialogStore } from '../../stores/dialog.svelte';
  import { Check } from 'lucide-svelte';
  import { fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  let selected = $state('');
  $effect(() => {
    if (dialogStore.selectState.isOpen) {
      const first = dialogStore.selectState.items[0];
      const defaultVal = typeof first === 'object' ? first.value : (first || '');
      selected = dialogStore.selectState.selectedItem || defaultVal;
    }
  });
  function handleSubmit() {
    dialogStore.resolveSelect(selected || null);
  }
  function cancel() {
    dialogStore.resolveSelect(null);
  }
  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && dialogStore.selectState.isOpen) {
      e.stopPropagation();
      cancel();
    }
  }
</script>
<svelte:window onkeydown={onKeydown} />
{#if dialogStore.selectState.isOpen}
  <div
    transition:fade={{ duration: 180, easing: cubicOut }}
    class="fixed inset-0 z-[60] glass-modal-overlay flex items-center justify-center p-4"
    role="presentation"
    onkeydown={() => {}}
    onclick={(e) => { if (e.target === e.currentTarget) cancel(); }}
  >
    <div
      transition:scale={{ start: 0.94, duration: 200, easing: cubicOut }}
      class="sow-dialog-card w-[400px] max-w-full p-6 flex flex-col gap-4 shadow-2xl"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
    >
      <div class="flex flex-col gap-1 text-center">
        <h3 class="text-base font-bold text-white">{dialogStore.selectState.title}</h3>
        {#if dialogStore.selectState.label}
          <p class="text-xs text-white/60">{dialogStore.selectState.label}</p>
        {/if}
      </div>
      <div class="flex flex-col gap-2 max-h-60 overflow-y-auto pr-1 sow-scroll">
        {#each dialogStore.selectState.items as rawItem}
          {@const itemVal = typeof rawItem === 'object' ? rawItem.value : rawItem}
          {@const itemLabel = typeof rawItem === 'object' ? rawItem.label : rawItem}
          <button
            onclick={() => selected = itemVal}
            class="flex items-center justify-between p-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer text-left
                   {selected === itemVal 
                     ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-bright)]' 
                     : 'bg-white/5 border-white/10 text-white/80 hover:bg-white/10'}"
          >
            <span>{itemLabel}</span>
            {#if selected === itemVal}
              <Check class="w-4 h-4 text-[var(--accent)]" />
            {/if}
          </button>
        {/each}
      </div>
      <div class="flex items-center justify-center gap-3 pt-2">
        <button
          onclick={() => dialogStore.resolveSelect(null)}
          class="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-white/80 border border-white/10 transition-colors cursor-pointer"
        >
          {dialogStore.selectState.cancelText}
        </button>
        <button
          onclick={handleSubmit}
          class="flex-1 py-2.5 rounded-xl glass-button-primary text-xs font-bold transition-all cursor-pointer"
        >
          {dialogStore.selectState.confirmText}
        </button>
      </div>
    </div>
  </div>
{/if}
