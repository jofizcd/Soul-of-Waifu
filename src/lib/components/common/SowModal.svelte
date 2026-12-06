<script lang="ts">
  import type { Snippet } from 'svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { X } from 'lucide-svelte';
  import { fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { pushModal, isTopModal, trapFocus, focusOnOpen } from './modalStack.svelte';
  interface Props {
    title?: string;
    maxWidth?: string;
    seamless?: boolean;
    scrollable?: boolean;
    onclose?: () => void;
    children?: Snippet;
  }
  let { title = '', maxWidth = 'max-w-lg', seamless = false, scrollable = true, onclose, children }: Props = $props();
  const id = Symbol('sow-modal');
  let dialogEl = $state<HTMLElement | null>(null);
  let titleId = `sow-modal-title-${Math.random().toString(36).slice(2, 9)}`;
  $effect(() => pushModal(id));
  function handleBackdropClick(e: MouseEvent) {
    if (e.target === e.currentTarget && onclose) {
      onclose();
    }
  }
  function handleKeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !onclose || !isTopModal(id)) return;
    e.preventDefault();
    e.stopPropagation();
    onclose();
  }
  $effect(() => {
    if (dialogEl) focusOnOpen(dialogEl);
  });
</script>
<svelte:window onkeydown={handleKeydown} />
<div
  transition:fade={{ duration: 180, easing: cubicOut }}
  class="fixed inset-0 z-50 glass-modal-overlay flex items-center justify-center p-4"
  onclick={handleBackdropClick}
  role="presentation"
>
  {#if seamless}
    <div
      bind:this={dialogEl}
      tabindex="-1"
      transition:scale={{ start: 0.96, duration: 200, easing: cubicOut }}
      class="w-full {maxWidth} flex flex-col text-[var(--text-primary)] shadow-2xl overflow-hidden min-h-0 outline-none"
      role="dialog"
      aria-modal="true"
      aria-label={title || undefined}
      onfocusin={trapFocus(dialogEl)}
    >
      {@render children?.()}
    </div>
  {:else}
    <div
      bind:this={dialogEl}
      tabindex="-1"
      transition:scale={{ start: 0.95, duration: 200, easing: cubicOut }}
      class="sow-dialog-card w-full {maxWidth} p-6 flex flex-col gap-4 text-[var(--text-primary)] shadow-2xl min-h-0 outline-none {scrollable
        ? 'max-h-[85vh] overflow-y-auto sow-scroll'
        : 'h-[85vh] overflow-hidden'}"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      onfocusin={trapFocus(dialogEl)}
    >
      {#if title}
        <div class="flex items-center justify-between border-b border-[var(--glass-border)] pb-3">
          <h3 id={titleId} class="text-sm font-bold tracking-tight text-white">{title}</h3>
          {#if onclose}
            <button
              type="button"
              onclick={onclose}
              aria-label={i18n.t.common.close}
              class="p-1 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X class="w-4 h-4" />
            </button>
          {/if}
        </div>
      {/if}
      <div class="flex flex-col {scrollable ? '' : 'flex-1 min-h-0'}">
        {@render children?.()}
      </div>
    </div>
  {/if}
</div>
