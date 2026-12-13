<script lang="ts">
  import { dialogStore } from '../../stores/dialog.svelte';
  import { fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  let inputVal = $state('');
  $effect(() => {
    if (dialogStore.inputState.isOpen) {
      inputVal = dialogStore.inputState.value || '';
    }
  });
  function handleSubmit() {
    dialogStore.resolvePrompt(inputVal.trim() || null);
  }
  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.isComposing && (!dialogStore.inputState.multiline || e.ctrlKey || e.metaKey)) {
      handleSubmit();
    } else if (e.key === 'Escape') {
      dialogStore.resolvePrompt(null);
    }
  }
</script>
{#if dialogStore.inputState.isOpen}
  <div 
    transition:fade={{ duration: 180, easing: cubicOut }}
    class="fixed inset-0 z-[60] glass-modal-overlay flex items-center justify-center p-4"
    role="dialog"
    aria-modal="true"
  >
    <div 
      transition:scale={{ start: 0.94, duration: 200, easing: cubicOut }}
      style:width={dialogStore.inputState.multiline?"min(620px,95vw)":undefined} class="sow-dialog-card w-[400px] max-w-full p-6 flex flex-col gap-4 shadow-2xl"
    >
      <div class="flex flex-col gap-1 text-center">
        <h3 class="text-base font-bold text-white">{dialogStore.inputState.title}</h3>
        {#if dialogStore.inputState.label}
          <p class="text-xs text-white/60">{dialogStore.inputState.label}</p>
        {/if}
      </div>
      <div>
        {#if dialogStore.inputState.multiline}
        <textarea bind:value={inputVal} onkeydown={handleKeydown} aria-label={dialogStore.inputState.title} class="w-full h-48 resize-y p-3 rounded-xl bg-black/40 border border-white/15 text-xs leading-relaxed text-white outline-none focus:border-[var(--accent)]"></textarea>
        {:else}
        <input
          type="text"
          bind:value={inputVal}
          placeholder={dialogStore.inputState.placeholder}
          onkeydown={handleKeydown}
          autocomplete="off"
          autocorrect="off"
          autocapitalize="off"
          class="w-full h-10 px-3 rounded-xl bg-black/40 border border-white/15 text-xs text-white outline-none focus:border-[var(--accent)] transition-colors"
        />
        {/if}
      </div>
      <div class="flex items-center justify-center gap-3 pt-2">
        <button
          onclick={() => dialogStore.resolvePrompt(null)}
          class="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-white/80 border border-white/10 transition-colors cursor-pointer"
        >
          {dialogStore.inputState.cancelText}
        </button>
        <button
          onclick={handleSubmit}
          class="flex-1 py-2.5 rounded-xl glass-button-primary text-xs font-bold transition-all cursor-pointer"
        >
          {dialogStore.inputState.confirmText}
        </button>
      </div>
    </div>
  </div>
{/if}
