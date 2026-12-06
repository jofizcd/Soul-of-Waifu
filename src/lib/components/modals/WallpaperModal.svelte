<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { listBackgroundImages, getInstallRootDir, makePortableStoredPath } from '../../ipc';
  import type { VisualModelEntry } from '../../types/contracts';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruModalWallpaper, enModalWallpaper } from '../../i18n/modal_wallpaper';
  import { Image, Check, RefreshCw, MessagesSquare, Box } from 'lucide-svelte';
  const t = $derived(i18n.pick(ruModalWallpaper, enModalWallpaper));
  const isOpen = $derived(dialogStore.activeModal.type === 'wallpaper');
  type BgTab = 'chat' | 'stage';
  let tab = $state<BgTab>('chat');
  let backgrounds = $state<VisualModelEntry[]>([]);
  let loading = $state(false);
  let chatSel = $state('');
  let chatOpacity = $state(35);
  let stageSel = $state('');
  let stageOpacity = $state(100);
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
      chatSel = chatStore.chatWallpaper || '';
      chatOpacity = chatStore.chatWallpaperOpacity ?? 35;
      stageSel = chatStore.stageBackground || '';
      stageOpacity = chatStore.stageBackgroundOpacity ?? 100;
      void loadBackgrounds();
    }
  });
  const chatExtra = $derived(
    chatSel && !backgrounds.some((b) => b.path === chatSel)
      ? [{ name: t.customCurrent, path: chatSel }]
      : [],
  );
  const stageExtra = $derived(
    stageSel && !backgrounds.some((b) => b.path === stageSel)
      ? [{ name: t.customCurrent, path: stageSel }]
      : [],
  );
  async function save() {
    const root = await getInstallRootDir().catch(() => '');
    chatStore.setWallpaper(makePortableStoredPath(chatSel, root), chatOpacity);
    chatStore.setStageBackground(makePortableStoredPath(stageSel, root), stageOpacity);
    sow_toast(t.toastSaved, 'Background', 'success');
    dialogStore.closeModal();
  }
</script>
{#if isOpen}
  <SowModal
    title={t.title}
    maxWidth="max-w-3xl"
    onclose={() => dialogStore.closeModal()}
  >
    <div class="flex flex-col gap-4 text-xs">
      <div class="flex gap-1.5 p-1 rounded-xl bg-black/40 border border-white/10">
        <button
          type="button"
          onclick={() => (tab = 'chat')}
          class="flex-1 h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer
                 {tab === 'chat' ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}"
        >
          <MessagesSquare class="w-3.5 h-3.5" />
          <span>{t.tabChat}</span>
        </button>
        <button
          type="button"
          onclick={() => (tab = 'stage')}
          class="flex-1 h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer
                 {tab === 'stage' ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}"
        >
          <Box class="w-3.5 h-3.5" />
          <span>{t.tabStage}</span>
        </button>
      </div>
      {#if tab === 'chat'}
        {@const sel = chatSel}
        {@const tiles = [...chatExtra, ...backgrounds]}
        <div class="flex items-center justify-between">
          <span class="text-[11px] text-white/50">{t.chatAssetsFolder.replace('{count}', String(backgrounds.length))}</span>
          <button
            type="button"
            onclick={() => loadBackgrounds()}
            disabled={loading}
            class="h-7 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw class="w-3 h-3 {loading ? 'animate-spin' : ''}" />
            <span>{t.refresh}</span>
          </button>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3.5 max-h-[420px] overflow-y-auto pr-1 sow-scroll">
          <button
            onclick={() => (chatSel = '')}
            class="p-2.5 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer text-center group
                   {sel === ''
                     ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-bright)] font-bold shadow-lg shadow-[var(--accent)]/15'
                     : 'bg-white/[0.03] border-white/10 text-white/70 hover:bg-white/[0.07] hover:border-white/20'}"
          >
            <div class="aspect-video w-full rounded-xl border-2 border-dashed border-white/20 flex flex-col items-center justify-center text-white/40 group-hover:border-white/40 transition-colors">
              <Image class="w-7 h-7 mb-1" />
              <span class="text-[10px] opacity-70">{t.noBackground}</span>
            </div>
            <span class="text-xs font-semibold leading-tight">{t.defaultBackground}</span>
          </button>
          {#each tiles as tItem}
            {@const url = resolveAvatarUrl(tItem.path)}
            <button
              onclick={() => (chatSel = tItem.path)}
              class="p-2.5 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer text-center relative overflow-hidden group
                     {sel === tItem.path
                       ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-bright)] font-bold shadow-lg shadow-[var(--accent)]/15'
                       : 'bg-white/[0.03] border-white/10 text-white/80 hover:bg-white/[0.07] hover:border-white/20'}"
            >
              <div class="aspect-video w-full rounded-xl overflow-hidden bg-black/40 border border-white/10 relative shadow-sm">
                {#if url}
                  <img src={url} alt={tItem.name} loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                {/if}
              </div>
              <span class="text-xs font-medium leading-tight truncate w-full px-1">{tItem.name}</span>
              {#if sel === tItem.path}
                <div class="absolute top-3.5 right-3.5 w-6 h-6 rounded-full bg-[var(--accent)] text-zinc-950 flex items-center justify-center shadow-md font-bold">
                  <Check class="w-4 h-4" />
                </div>
              {/if}
            </button>
          {/each}
        </div>
        {#if !loading && backgrounds.length === 0}
          <p class="text-[11px] text-white/40 italic">{t.emptyFolder}</p>
        {/if}
        <div class="pt-2">
          <div class="flex justify-between font-bold text-white/70 mb-1 text-[11px]">
            <span>{t.chatOpacityLabel}</span>
            <span class="font-mono text-[var(--accent-bright)]">{chatOpacity}%</span>
          </div>
          <input type="range" min="10" max="80" step="5" bind:value={chatOpacity} class="w-full accent-[var(--accent)] cursor-pointer" />
        </div>
      {:else}
        {@const sel = stageSel}
        {@const tiles = [...stageExtra, ...backgrounds]}
        <div class="flex items-center justify-between">
          <span class="text-[11px] text-white/50">{t.stageAssetsFolder.replace('{count}', String(backgrounds.length))}</span>
          <button
            type="button"
            onclick={() => loadBackgrounds()}
            disabled={loading}
            class="h-7 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw class="w-3 h-3 {loading ? 'animate-spin' : ''}" />
            <span>{t.refresh}</span>
          </button>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3.5 max-h-[420px] overflow-y-auto pr-1 sow-scroll">
          <button
            onclick={() => (stageSel = '')}
            class="p-2.5 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer text-center group
                   {sel === ''
                     ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-bright)] font-bold shadow-lg shadow-[var(--accent)]/15'
                     : 'bg-white/[0.03] border-white/10 text-white/70 hover:bg-white/[0.07] hover:border-white/20'}"
          >
            <div class="aspect-video w-full rounded-xl border-2 border-dashed border-white/20 flex flex-col items-center justify-center text-white/40 group-hover:border-white/40 transition-colors">
              <Image class="w-7 h-7 mb-1" />
              <span class="text-[10px] opacity-70">{t.noBackground}</span>
            </div>
            <span class="text-xs font-semibold leading-tight">{t.defaultBackground}</span>
          </button>
          {#each tiles as tItem}
            {@const url = resolveAvatarUrl(tItem.path)}
            <button
              onclick={() => (stageSel = tItem.path)}
              class="p-2.5 rounded-2xl border flex flex-col items-center gap-2 transition-all cursor-pointer text-center relative overflow-hidden group
                     {sel === tItem.path
                       ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-bright)] font-bold shadow-lg shadow-[var(--accent)]/15'
                       : 'bg-white/[0.03] border-white/10 text-white/80 hover:bg-white/[0.07] hover:border-white/20'}"
            >
              <div class="aspect-video w-full rounded-xl overflow-hidden bg-black/40 border border-white/10 relative shadow-sm">
                {#if url}
                  <img src={url} alt={tItem.name} loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                {/if}
              </div>
              <span class="text-xs font-medium leading-tight truncate w-full px-1">{tItem.name}</span>
              {#if sel === tItem.path}
                <div class="absolute top-3.5 right-3.5 w-6 h-6 rounded-full bg-[var(--accent)] text-zinc-950 flex items-center justify-center shadow-md font-bold">
                  <Check class="w-4 h-4" />
                </div>
              {/if}
            </button>
          {/each}
        </div>
        {#if !loading && backgrounds.length === 0}
          <p class="text-[11px] text-white/40 italic">{t.emptyFolder}</p>
        {/if}
        <div class="pt-2">
          <div class="flex justify-between font-bold text-white/70 mb-1 text-[11px]">
            <span>{t.stageOpacityLabel}</span>
            <span class="font-mono text-[var(--accent-bright)]">{stageOpacity}%</span>
          </div>
          <input type="range" min="10" max="100" step="5" bind:value={stageOpacity} class="w-full accent-[var(--accent)] cursor-pointer" />
        </div>
      {/if}
      <div class="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
        <button
          onclick={() => dialogStore.closeModal()}
          class="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 font-bold text-white/70 transition-colors cursor-pointer"
        >
          {t.cancel}
        </button>
        <button
          onclick={save}
          class="px-5 py-2 rounded-xl glass-button-primary font-bold cursor-pointer"
        >
          {t.apply}
        </button>
      </div>
    </div>
  </SowModal>
{/if}
