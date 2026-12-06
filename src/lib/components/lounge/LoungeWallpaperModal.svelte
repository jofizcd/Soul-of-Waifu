<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { loungeStore } from '../../lounge-store.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { listBackgroundImages, getInstallRootDir, makePortableStoredPath } from '../../ipc';
  import { tooltip } from '../../utils/tooltip';
  import { i18n } from '../../i18n/translations.svelte';
  import { Image, Check, RefreshCw } from 'lucide-svelte';
  import type { VisualModelEntry } from '../../types/contracts';
  const t = $derived(i18n.t.lounge);
  const isOpen = $derived(dialogStore.activeModal.type === 'lounge_wallpaper');
  let backgrounds = $state<VisualModelEntry[]>([]);
  let loading = $state(false);
  let sel = $state('');
  let op = $state(35);
  async function loadBackgrounds() {
    loading = true;
    try {
      backgrounds = await listBackgroundImages();
    } catch {
      backgrounds = [];
    } finally {
      loading = false;
    }
  }
  $effect(() => {
    if (isOpen) {
      sel = loungeStore.room?.wallpaper || '';
      op = loungeStore.room?.wallpaperOpacity ?? 35;
      void loadBackgrounds();
    }
  });
  const tiles = $derived(
    sel && !backgrounds.some((b) => b.path === sel)
      ? [{ name: sel, path: sel }, ...backgrounds]
      : backgrounds
  );
  async function save() {
    if (!loungeStore.room) {
      dialogStore.closeModal();
      return;
    }
    loungeStore.room.wallpaper = makePortableStoredPath(sel, await getInstallRootDir().catch(() => '')) || undefined;
    loungeStore.room.wallpaperOpacity = op;
    try {
      await loungeStore.persistRoom();
    } finally {
      dialogStore.closeModal();
    }
  }
</script>
{#if isOpen}
  <SowModal
    title={t.wpTitle}
    maxWidth="max-w-3xl"
    onclose={() => dialogStore.closeModal()}
  >
    <div class="flex flex-col gap-4 text-xs">
      <div class="flex items-center justify-between">
        <span class="text-[11px] text-white/50">{t.wpTitle} · {backgrounds.length}</span>
        <button
          type="button"
          onclick={() => loadBackgrounds()}
          disabled={loading}
          use:tooltip={{ text: t.wpRefresh, position: 'bottom' }}
          class="h-7 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw class="w-3 h-3 {loading ? 'animate-spin' : ''}" />
          <span>{t.wpRefresh}</span>
        </button>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3.5 max-h-[420px] overflow-y-auto pr-1 sow-scroll">
        <button
          onclick={() => (sel = '')}
          class="p-2.5 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer text-center group
                 {sel === ''
                   ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-bright)] font-bold shadow-lg shadow-[var(--accent)]/15'
                   : 'bg-white/[0.03] border-white/10 text-white/70 hover:bg-white/[0.07] hover:border-white/20'}"
        >
          <div class="aspect-video w-full rounded-xl border-2 border-dashed border-white/20 flex flex-col items-center justify-center text-white/40 group-hover:border-white/40 transition-colors">
            <Image class="w-7 h-7 mb-1" />
            <span class="text-[10px] opacity-70">{t.wpNoBg}</span>
          </div>
          <span class="text-xs font-semibold leading-tight">{t.wpNoBg}</span>
        </button>
        {#each tiles as tile (tile.path)}
          {@const url = resolveAvatarUrl(tile.path)}
          <button
            onclick={() => (sel = tile.path)}
            class="p-2.5 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer text-center relative overflow-hidden group
                   {sel === tile.path
                     ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-bright)] font-bold shadow-lg shadow-[var(--accent)]/15'
                     : 'bg-white/[0.03] border-white/10 text-white/80 hover:bg-white/[0.07] hover:border-white/20'}"
          >
            <div class="aspect-video w-full rounded-xl overflow-hidden bg-black/40 border border-white/10 relative shadow-sm">
              {#if url}
                <img src={url} alt={tile.name} loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
              {/if}
            </div>
            <span class="text-xs font-medium leading-tight truncate w-full px-1">{tile.name}</span>
            {#if sel === tile.path}
              <div class="absolute top-3.5 right-3.5 w-6 h-6 rounded-full bg-[var(--accent)] text-zinc-950 flex items-center justify-center shadow-md font-bold">
                <Check class="w-4 h-4" />
              </div>
            {/if}
          </button>
        {/each}
      </div>
      {#if !loading && backgrounds.length === 0}
        <p class="text-[11px] text-white/40 italic">{t.wpEmpty}</p>
      {/if}
      <div class="pt-2">
        <div class="flex justify-between font-bold text-white/70 mb-1 text-[11px]">
          <span>{t.wpOpacity}</span>
          <span class="font-mono text-[var(--accent-bright)]">{op}%</span>
        </div>
        <input type="range" min="10" max="80" step="5" bind:value={op} class="w-full accent-[var(--accent)] cursor-pointer" />
      </div>
      <div class="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
        <button
          onclick={() => dialogStore.closeModal()}
          class="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 font-bold text-white/70 transition-colors cursor-pointer"
        >
          {t.createCancel}
        </button>
        <button
          onclick={save}
          class="px-5 py-2 rounded-xl glass-button-primary font-bold cursor-pointer"
        >
          {t.wpApply}
        </button>
      </div>
    </div>
  </SowModal>
{/if}
