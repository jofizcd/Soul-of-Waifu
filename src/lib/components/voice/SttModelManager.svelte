<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { appLogger } from '../../utils/logger';
  import {
    isTauri,
    sttListModels,
    sttDownloadPack,
    sttCancelDownload,
    sttDeletePack,
    sttDownloadVad,
    sttVadStatus,
    type SttPackStatus,
  } from '../../ipc';
  import { STT_ENGINES, type SttEngine } from '../../utils/system-ext-settings-io';
  import SowSelect from '../ui/SowSelect.svelte';
  import { Download, Trash2, RefreshCw, Loader2, Check } from 'lucide-svelte';
  const t = $derived(i18n.t.settings.system.stt);
  let packs = $state<SttPackStatus[]>([]);
  let loading = $state(false);
  let vadInstalled = $state(false);
  let vadBusy = $state(false);
  let progress = $state<Record<string, number>>({});
  let unlisten: (() => void) | null = null;
  const engineOptions = $derived(
    STT_ENGINES.map((id) => ({
      value: id,
      label: (t.engines as Record<string, string>)[id] ?? id,
    }))
  );
  async function refresh(): Promise<SttPackStatus[]> {
    if (!isTauri()) {
      packs = [];
      return packs;
    }
    loading = true;
    try {
      packs = await sttListModels();
      syncEngineToInstalled();
      return packs;
    } catch (err) {
      appLogger.warn('stt', `listing models failed: ${err}`);
      packs = [];
      return packs;
    } finally {
      loading = false;
    }
  }
  function syncEngineToInstalled(preferred?: string) {
    if (!isTauri()) return;
    const current = packs.find((p) => p.id === settingsStore.system.sttEngine);
    const target =
      (preferred ? packs.find((p) => p.id === preferred && p.ready) : undefined) ||
      (current?.ready ? current : undefined) ||
      packs.find((p) => p.ready);
    if (target && target.id !== settingsStore.system.sttEngine) {
      settingsStore.setSttEngine(target.id as SttEngine);
    }
  }
  async function refreshVad() {
    if (!isTauri()) return;
    try {
      vadInstalled = (await sttVadStatus()).installed;
    } catch (err) {
      appLogger.warn('stt', `vad status failed: ${err}`);
    }
  }
  onMount(() => {
    void refresh();
    void refreshVad();
    if (isTauri()) {
      void (async () => {
        try {
          const { listen } = await import('@tauri-apps/api/event');
          const stop = await listen<any>('stt-download://progress', (e) => {
            const p = e.payload;
            if (!p?.packId) return;
            if (p.stage === 'done' || p.stage === 'error' || p.stage === 'cancelled') {
              const next = { ...progress };
              delete next[p.packId];
              progress = next;
              void refresh();
            } else {
              progress = { ...progress, [p.packId]: p.percent ?? 0 };
            }
          });
          unlisten = stop;
        } catch (err) {
          appLogger.warn('stt', `progress listener failed: ${err}`);
        }
      })();
    }
  });
  onDestroy(() => {
    try {
      const r = (unlisten as any)?.();
      if (r && typeof r.catch === 'function') r.catch(() => {});
    } catch {}
    unlisten = null;
  });
  async function download(packId: string) {
    try {
      await sttDownloadPack(packId);
      const fresh = await refresh();
      if (fresh.some((p) => p.id === packId && p.ready)) {
        settingsStore.setSttEngine(packId as SttEngine);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appLogger.warn('stt', `download failed: ${msg}`);
      const next = { ...progress };
      delete next[packId];
      progress = next;
      if (msg.startsWith('STT_ALREADY_EXISTS')) {
        const fresh = await refresh();
        if (fresh.some((p) => p.id === packId && p.ready)) {
          settingsStore.setSttEngine(packId as SttEngine);
        }
        return;
      }
      sow_toast(msg, t.card, 'error', 6000);
    }
  }
  async function cancel() {
    try {
      await sttCancelDownload();
      progress = {};
    } catch (err) {
      sow_toast(err instanceof Error ? err.message : String(err), t.card, 'warning');
    }
  }
  async function remove(pack: SttPackStatus) {
    const ok = await dialogStore.confirm(t.remove, t.removeConfirm, t.remove, undefined, true);
    if (!ok) return;
    try {
      await sttDeletePack(pack.id);
      const fresh = await refresh();
      if (settingsStore.system.sttEngine === pack.id) {
        const next = fresh.find((p) => p.ready);
        if (next) settingsStore.setSttEngine(next.id as SttEngine);
      }
    } catch (err) {
      sow_toast(err instanceof Error ? err.message : String(err), t.card, 'error', 6000);
    }
  }
  async function downloadVad() {
    vadBusy = true;
    try {
      await sttDownloadVad();
      await refreshVad();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appLogger.warn('stt', `vad download failed: ${msg}`);
      if (!msg.startsWith('STT_ALREADY_EXISTS')) sow_toast(msg, t.card, 'error', 6000);
      await refreshVad();
    } finally {
      vadBusy = false;
    }
  }
</script>
<div class="flex flex-col gap-3 min-w-0">
  <label class="flex flex-col gap-1">
    <span class="text-[10px] font-bold uppercase tracking-wider text-white/45">{t.engineLabel}</span>
    <SowSelect
      value={settingsStore.system.sttEngine}
      options={engineOptions}
      onChange={(v) => settingsStore.setSttEngine(v as SttEngine)}
    />
    <span class="text-[10px] leading-relaxed text-white/40">{(t.enginesDesc as Record<string, string>)[settingsStore.system.sttEngine] ?? ''}</span>
  </label>
  <div class="flex flex-col gap-2">
    <div class="flex items-center justify-between gap-2">
      <span class="text-[10px] font-bold uppercase tracking-wider text-white/45">{t.modelsHeader}</span>
      <button
        type="button"
        onclick={() => void refresh()}
        aria-label={t.refresh}
        class="text-white/40 hover:text-white transition-colors cursor-pointer"
      >
        <RefreshCw class="w-3 h-3 {loading ? 'animate-spin' : ''}" />
      </button>
    </div>
    {#if Object.keys(progress).length > 0}
      <button
        type="button"
        onclick={() => void cancel()}
        class="self-start text-[10px] text-rose-300/80 hover:text-rose-200 transition-colors cursor-pointer"
      >
        {t.cancelDownload} ({Object.values(progress).join('%, ')}%)
      </button>
    {/if}
    {#each packs as pack (pack.id)}
      {@const busy = progress[pack.id] !== undefined}
      <div class="rounded-xl border border-white/10 bg-white/[0.02] p-3 flex flex-col gap-1.5">
        <div class="flex items-center gap-2 min-w-0">
          {#if pack.ready}
            <Check class="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          {:else}
            <span class="w-3.5 h-3.5 shrink-0 rounded-full border border-white/25"></span>
          {/if}
          <span class="text-[11px] font-bold text-white/90 truncate">{pack.label}</span>
        </div>
        <div class="flex items-center gap-1.5">
          {#if busy}
            <Loader2 class="w-3 h-3 animate-spin text-white/50" />
            <div class="flex-1 h-1 rounded-full bg-white/10 overflow-hidden">
              <div class="h-full bg-[var(--accent)] transition-all" style="width: {progress[pack.id]}%"></div>
            </div>
            <span class="text-[9px] font-mono text-white/40">{progress[pack.id]}%</span>
          {:else if pack.ready}
            <span class="text-[10px] text-emerald-300/80">{t.installed}</span>
            <button
              type="button"
              onclick={() => void remove(pack)}
              class="ml-auto flex items-center gap-1 text-[10px] text-white/40 hover:text-rose-300 transition-colors cursor-pointer"
            >
              <Trash2 class="w-3 h-3" />
              {t.remove}
            </button>
          {:else}
            <button
              type="button"
              onclick={() => void download(pack.id)}
              class="flex items-center gap-1 text-[10px] text-white/70 hover:text-white transition-colors cursor-pointer"
            >
              <Download class="w-3 h-3" />
              {t.download}
            </button>
          {/if}
        </div>
      </div>
    {:else}
      <p class="text-[10px] text-white/30">{t.noModels}</p>
    {/each}
  </div>

  <div class="flex flex-col gap-1">
    <span class="text-[10px] font-bold uppercase tracking-wider text-white/45 flex items-center gap-2">{t.vadHeader}<span class="text-[9px] font-bold uppercase tracking-wider text-[var(--accent-bright)]"></span></span>
    <p class="text-[10px] leading-relaxed text-white/40">{t.vadHint}</p>
    <div class="pt-0.5">
      {#if vadInstalled}
        <span class="flex items-center gap-1 text-[10px] text-emerald-300/80">
          <Check class="w-3 h-3" />
          {t.vadInstalled}
        </span>
      {:else}
        <button
          type="button"
          onclick={() => void downloadVad()}
          disabled={vadBusy}
          class="flex items-center gap-1 text-[10px] text-white/70 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
        >
          {#if vadBusy}
            <Loader2 class="w-3 h-3 animate-spin" />
          {:else}
            <Download class="w-3 h-3" />
          {/if}
          {t.vadDownload}
        </button>
      {/if}
    </div>
  </div>
</div>
