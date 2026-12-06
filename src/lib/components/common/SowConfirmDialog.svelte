<script lang="ts">
  import { dialogStore } from '../../stores/dialog.svelte';
  import { AlertTriangle, Info } from 'lucide-svelte';
  import { fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { pushModal, isTopModal, trapFocus, focusOnOpen } from './modalStack.svelte';
  const confirm = $derived(dialogStore.confirmState);
  const id = Symbol('sow-confirm');
  let dialogEl = $state<HTMLElement | null>(null);
  let titleId = `sow-confirm-title-${Math.random().toString(36).slice(2, 9)}`;
  let bodyId = `sow-confirm-body-${Math.random().toString(36).slice(2, 9)}`;
  $effect(() => {
    if (!confirm.isOpen) return;
    const unregister = pushModal(id);
    return () => unregister();
  });
  $effect(() => {
    if (confirm.isOpen) focusOnOpen(dialogEl);
  });
  function cancel() {
    dialogStore.resolveConfirmChoice('cancel');
  }
  function onKeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !confirm.isOpen) return;
    if (!isTopModal(id)) return;
    e.preventDefault();
    e.stopPropagation();
    cancel();
  }
</script>
<svelte:window onkeydown={onKeydown} />
{#if confirm.isOpen}
  <div
    transition:fade={{ duration: 180, easing: cubicOut }}
    class="fixed inset-0 z-[60] glass-modal-overlay flex items-center justify-center p-4"
    role="presentation"
    onclick={(e) => { if (e.target === e.currentTarget) cancel(); }}
  >
    <div
      bind:this={dialogEl}
      transition:scale={{ start: 0.94, duration: 200, easing: cubicOut }}
      class="sow-dialog-card w-[400px] max-w-full p-6 flex flex-col gap-4 text-center shadow-2xl outline-none"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={confirm.text ? bodyId : undefined}
      tabindex="-1"
      onfocusin={trapFocus(dialogEl)}
    >
      <div class="w-12 h-12 rounded-full mx-auto flex items-center justify-center {confirm.danger ? 'bg-[var(--danger)]/20 text-[var(--danger)] border border-[var(--danger)]/30' : 'bg-[var(--accent)]/20 text-[var(--accent)] border border-[var(--accent)]/30'}">
        {#if confirm.danger}
          <AlertTriangle class="w-6 h-6" />
        {:else}
          <Info class="w-6 h-6" />
        {/if}
      </div>
      <div class="flex flex-col gap-1.5">
        <h3 id={titleId} class="text-base font-bold text-white">{confirm.title}</h3>
        <p id={bodyId} class="text-xs text-white/70 leading-relaxed">{confirm.text}</p>
      </div>
      <div class="flex items-center justify-center gap-3 pt-2">
        <button
          onclick={() => dialogStore.resolveConfirmChoice('cancel')}
          class="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-white/80 border border-white/10 transition-colors cursor-pointer"
        >
          {confirm.cancelText}
        </button>
        <button
          onclick={() => dialogStore.resolveConfirmChoice('confirm')}
          class="flex-1 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-lg
                 {confirm.danger
                   ? 'bg-[var(--danger)] hover:brightness-110 text-white'
                   : 'glass-button-primary'}"
        >
          {confirm.confirmText}
        </button>
      </div>
      {#if confirm.extraText}
        <button
          onclick={() => dialogStore.resolveConfirmChoice('extra')}
          class="w-full py-2.5 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 hover:bg-[var(--danger)]/20 text-[var(--danger)] text-xs font-bold transition-colors cursor-pointer"
        >
          {confirm.extraText}
        </button>
      {/if}
    </div>
  </div>
{/if}
