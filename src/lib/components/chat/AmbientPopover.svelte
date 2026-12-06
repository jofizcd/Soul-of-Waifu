<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { Play, Pause, Volume2, FolderOpen, RefreshCw } from 'lucide-svelte';
  import { ambientStore } from '../../stores/ambient.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { openFolder } from '../../ipc';
  import { tooltip } from '../../utils/tooltip';
  import SowSelect from '../ui/SowSelect.svelte';
  import SowSlider from '../ui/SowSlider.svelte';
  let {
    anchorTop = 0,
    anchorRight = 0,
    onClose = () => {},
  }: {
    anchorTop?: number;
    anchorRight?: number;
    onClose?: () => void;
  } = $props();
  let loading = $state(false);
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return {
      destroy() {
        if (node.parentNode) node.parentNode.removeChild(node);
      },
    };
  }
  onMount(async () => {
    if (!ambientStore.tracks.length) {
      loading = true;
      try {
        await ambientStore.refreshTracks();
      } finally {
        loading = false;
      }
    }
  });
  const trackOptions = $derived(
    ambientStore.tracks.map((t) => ({ value: t.file_name, label: t.title }))
  );
  const selectedTrack = $derived(
    ambientStore.tracks.find((t) => t.file_name === ambientStore.currentTrack)?.file_name
      ?? ambientStore.tracks.find((t) => t.title === ambientStore.currentTrack)?.file_name
      ?? ambientStore.tracks[0]?.file_name
      ?? ''
  );
  let volumePct = $state(Math.round(ambientStore.volume * 100));
  $effect(() => {
    volumePct = Math.round(ambientStore.volume * 100);
  });
  async function handleToggle() {
    try {
      if (ambientStore.isPlaying) {
        await ambientStore.stop();
      } else {
        if (!ambientStore.tracks.length) await ambientStore.refreshTracks();
        const target = selectedTrack || settingsStore.modules.defaultAmbientTrack;
        if (!target) {
          sow_toast(
            i18n.t.chatwidgets.ambient.noTracks,
            i18n.t.chatwidgets.ambient.title,
            'warning'
          );
          return;
        }
        await ambientStore.play(target, undefined, settingsStore.system.audioOutputDevice);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      sow_toast(msg, i18n.t.chatwidgets.ambient.title, 'error', 4000);
    }
  }
  async function handleTrackChange(fileName: string) {
    if (!fileName) return;
    try {
      if (ambientStore.isPlaying) {
        await ambientStore.play(fileName, undefined, settingsStore.system.audioOutputDevice);
      } else {
        ambientStore.currentTrack = fileName;
      }
      settingsStore.modules.defaultAmbientTrack = fileName;
      settingsStore.saveModules();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      sow_toast(msg, i18n.t.chatwidgets.ambient.title, 'error', 4000);
    }
  }
  async function handleVolume(v: number) {
    await ambientStore.setVolume(v / 100);
    settingsStore.modules.ambientVolume = Math.round(v);
    settingsStore.saveModules();
  }
  async function handleOpenFolder() {
    const opened = await openFolder('assets/ambient');
    if (!opened) {
      sow_toast(
        i18n.t.chatwidgets.ambient.folderHint,
        i18n.t.chatwidgets.ambient.title,
        'info',
        2500
      );
    }
  }
  async function handleReload() {
    await ambientStore.refreshTracks();
    sow_toast(
      i18n.t.chatwidgets.ambient.listRefreshed.replace('{n}', String(ambientStore.tracks.length)),
      i18n.t.chatwidgets.ambient.title,
      'info',
      2000
    );
  }
</script>
<div
  use:portal
  class="fixed inset-0 z-[60]"
  onclick={onClose}
  onkeydown={(e) => { if (e.key === 'Escape') onClose(); }}
  role="presentation"
></div>
<div
  use:portal
  class="fixed z-[70] w-[320px]"
  style="top: {anchorTop}px; right: {anchorRight}px;"
  transition:fade={{ duration: 150, easing: cubicOut }}
  role="dialog"
  aria-label={i18n.t.chatwidgets.ambient.dialogTitle}
>
  <div class="rounded-2xl bg-[#16161c]/95 backdrop-blur-xl border border-white/15 shadow-2xl p-4 flex flex-col gap-3">
    <div class="flex items-center justify-between gap-2.5">
      <span class="text-xs font-bold text-white flex-1">
        {i18n.t.chatwidgets.ambient.dialogTitle}
      </span>
      <button
        type="button"
        onclick={handleToggle}
        use:tooltip={{ text: ambientStore.isPlaying ? i18n.t.chatwidgets.ambient.stop : i18n.t.chatwidgets.ambient.play, position: 'top' }}
        class="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors shrink-0
               {ambientStore.isPlaying
                 ? 'bg-sky-500/25 hover:bg-sky-500/40 text-sky-200 border border-sky-500/40'
                 : 'bg-white/5 hover:bg-white/10 text-white/70 border border-white/15'}"
      >
        {#if ambientStore.isPlaying}
          <Pause class="w-4 h-4 fill-current" />
        {:else}
          <Play class="w-4 h-4 fill-current ml-0.5" />
        {/if}
      </button>
    </div>
    <div class="flex flex-col gap-1.5">
      <span class="text-[10px] font-bold uppercase tracking-wider text-white/40">
        {i18n.t.chatwidgets.ambient.trackLabel}
      </span>
      {#if loading}
        <span class="text-xs text-white/50">{i18n.t.chatwidgets.ambient.loading}</span>
      {:else if trackOptions.length}
        <div class="flex items-center gap-2">
          <div class="flex-1 min-w-0">
            <SowSelect value={selectedTrack} options={trackOptions} onchange={handleTrackChange} />
          </div>
          <button
            type="button"
            onclick={handleReload}
            use:tooltip={{ text: i18n.t.chatwidgets.ambient.refreshList, position: 'top' }}
            class="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 border border-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw class="w-4 h-4" />
          </button>
        </div>
      {:else}
        <span class="text-xs text-amber-300/90 leading-relaxed">
          {i18n.t.chatwidgets.ambient.emptyHint}
        </span>
      {/if}
    </div>
    <div class="flex flex-col gap-1.5">
      <span class="text-[10px] font-bold uppercase tracking-wider text-white/40">
        {i18n.t.chatwidgets.ambient.volume}
      </span>
      <SowSlider
        label=""
        value={volumePct}
        min={0}
        max={100}
        step={1}
        precision={0}
        unit="%"
        accentColor="cyan"
        onChange={handleVolume}
      />
    </div>
    <div class="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
      <span class="text-[11px] text-white/50 truncate flex items-center gap-1.5 min-w-0">
        <Volume2 class="w-3.5 h-3.5 shrink-0 {ambientStore.isPlaying ? 'text-sky-300 animate-pulse' : ''}" />
        <span class="truncate font-mono">
          {ambientStore.isPlaying
            ? (ambientStore.currentTrack || i18n.t.chatwidgets.ambient.playing)
            : i18n.t.chatwidgets.ambient.muted}
        </span>
      </span>
      <button
        type="button"
        onclick={handleOpenFolder}
        use:tooltip={{ text: i18n.t.chatwidgets.ambient.openFolder, position: 'top' }}
        class="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white/5 hover:bg-white/10 text-white/70 border border-white/10 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
      >
        <FolderOpen class="w-3.5 h-3.5" />
        <span>{i18n.t.chatwidgets.ambient.folderBtn}</span>
      </button>
    </div>
  </div>
</div>
