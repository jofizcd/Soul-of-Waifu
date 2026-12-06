<script lang="ts">
  import { toastStore } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-svelte';
  import { fly, fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
</script>
{#if toastStore.toasts.length > 0}
  <aside 
    aria-label={i18n.t.common.notifications}
    class="fixed bottom-6 right-6 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
  >
    {#each toastStore.toasts as toast (toast.id)}
      <div 
        role="status"
        aria-live="polite"
        transition:fly={{ y: 24, duration: 260, easing: cubicOut }}
        class="pointer-events-auto p-4 rounded-xl shadow-2xl border flex items-start gap-3 backdrop-blur-xl
               {toast.type === 'success' ? 'bg-zinc-950/90 border-emerald-500/40 text-emerald-300' :
                toast.type === 'error' ? 'bg-zinc-950/90 border-rose-500/40 text-rose-300' :
                toast.type === 'warning' ? 'bg-zinc-950/90 border-amber-500/40 text-amber-300' :
                'bg-zinc-950/90 border-sky-500/40 text-sky-300'}"
      >
        <div class="shrink-0 mt-0.5">
          {#if toast.type === 'success'}
            <CheckCircle2 class="w-5 h-5 text-emerald-400" />
          {:else if toast.type === 'error'}
            <XCircle class="w-5 h-5 text-rose-400" />
          {:else if toast.type === 'warning'}
            <AlertTriangle class="w-5 h-5 text-amber-400" />
          {:else}
            <Info class="w-5 h-5 text-sky-400" />
          {/if}
        </div>
        <div class="flex-1 flex flex-col gap-0.5 text-xs">
          {#if toast.title}
            <span class="font-bold tracking-tight text-white">{toast.title}</span>
          {/if}
          <span class="text-white/80 leading-relaxed">{toast.text}</span>
        </div>
        <button 
          onclick={() => toastStore.dismiss(toast.id)}
          aria-label={i18n.t.common.closeNotification}
          class="shrink-0 p-1 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X class="w-4 h-4" />
        </button>
      </div>
    {/each}
  </aside>
{/if}
