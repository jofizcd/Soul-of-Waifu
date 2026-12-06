<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { wizardStore } from '../../../stores/wizard.svelte';
  import { nav } from '../../../stores/navigation.svelte';
  import { modelsStore } from '../../../stores/models.svelte';
  import {
    isTauri,
    downloadHfModel,
    type ModelDownloadProgress,
  } from '../../../ipc';
  import { buildDownloadStatusText } from '../../../utils/bytes';
  import { Download, Check } from 'lucide-svelte';
  interface Props {
    onDone: () => void;
  }
  let { onDone }: Props = $props();
  const t = $derived(i18n.t.wizard);
  const REPO = 'bartowski/rpDungeon_Gemma-4-E4B-Luchador-GGUF';
  const WANT = 'IQ4_XS';
  let starting = $state(false);
  let error = $state('');
  let unlisten: (() => void) | null = null;
  const active = $derived(modelsStore.activeDownload);
  const statusLine = $derived(
    active
      ? buildDownloadStatusText(
          active.downloadedBytes,
          active.totalBytes,
          active.speedBytesPerSec,
          i18n.currentLanguage === 'ru'
        )
      : ''
  );
  const alreadyHave = $derived(
    modelsStore.models.some((m) => (m.fileName || '').toUpperCase().includes('LUCHADOR'))
  );
  $effect(() => {
    wizardStore.setFooterAction({ label: t.continue, run: () => wizardStore.next() });
  });
  onMount(() => {
    void (async () => {
      try {
        const { listen } = await import('@tauri-apps/api/event');
        unlisten = await listen<ModelDownloadProgress>('download://progress', (e) => {
          try {
            modelsStore.applyStoreDownloadProgress(e.payload);
          } catch {}
        });
      } catch {
        unlisten = null;
      }
    })();
  });
  onDestroy(() => {
    try {
      const r = (unlisten as any)?.();
      if (r && typeof r.catch === 'function') r.catch(() => {});
    } catch {}
    unlisten = null;
  });
  function pickOther() {
    onDone();
    try {
      nav.setTab('models');
    } catch {}
  }
  async function resolveQuantFile(): Promise<{ name: string; size: number } | null> {
    const res = await fetch(
      `https://huggingface.co/api/models/${REPO}/tree/main?recursive=true`
    );
    if (!res.ok) return null;
    const files: Array<{ type: string; path: string; size?: number; lfs?: { size?: number } }> =
      await res.json();
    const gguf = files.filter((f) => f?.type === 'file' && /\.gguf$/i.test(f.path || ''));
    const pick =
      gguf.find((f) => f.path.toUpperCase().includes(WANT)) ??
      gguf.find((f) => /Q4_K_M/i.test(f.path));
    if (!pick) return null;
    const base = pick.path.split('/').pop() || pick.path;
    return { name: base, size: pick.size ?? pick.lfs?.size ?? 0 };
  }

  async function startDownload() {
    if (starting) return;
    error = '';
    if (!isTauri()) {
      error = t.localDownloading;
      return;
    }
    if (modelsStore.activeDownload) {
      error = t.downloadBusy;
      return;
    }
    if (alreadyHave) {
      error = t.downloadExists;
      return;
    }
    starting = true;
    try {
      const file = await resolveQuantFile().catch(() => null);
      if (!file) {
        error = t.modelFetchFailed;
        return;
      }
      modelsStore.beginDownload({
        modelId: REPO,
        fileName: file.name,
        totalBytes: file.size,
        statusText: 'connecting',
      });
      await downloadHfModel(REPO, file.name, modelsStore.modelsDir);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      try {
        modelsStore.finishDownload();
      } catch {}
    } finally {
      starting = false;
    }
  }
</script>

<div class="flex flex-col items-center text-center gap-5 max-w-xl mx-auto w-full">
  <h2 class="text-xl md:text-2xl font-black tracking-tight text-[var(--text-primary)]">{t.localTitle}</h2>
  <p class="text-sm text-[var(--text-secondary)] leading-relaxed">{t.localBody}</p>
  {#if alreadyHave}
    <p class="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
      <Check class="w-4 h-4" />{t.downloadExists}
    </p>
  {:else if active}
    <div class="w-full max-w-md flex flex-col gap-2">
      <div class="w-full h-2 rounded-full bg-[var(--text-muted)]/20 overflow-hidden">
        <div
          class="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
          style="width: {Math.max(0, Math.min(100, active.percent || 0))}%"
        ></div>
      </div>
      <p class="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
        {Math.round(active.percent || 0)}% · {statusLine || active.statusText}
      </p>
    </div>
  {:else}
    <button
      type="button"
      onclick={() => void startDownload()}
      disabled={starting}
      class="h-12 px-8 rounded-2xl glass-button-primary text-sm font-bold tracking-wide cursor-pointer disabled:opacity-50 disabled:cursor-wait inline-flex items-center gap-2"
    >
      <Download class="w-4 h-4" />{starting ? t.localDownloading : t.localDownload}
    </button>
  {/if}
  {#if error && !active}
    <p class="text-[11px] text-amber-300/90 max-w-md leading-relaxed">{error}</p>
  {/if}
  <div class="flex flex-wrap items-center justify-center gap-2.5">
    <button
      type="button"
      onclick={pickOther}
      class="h-12 px-6 rounded-2xl text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors cursor-pointer"
    >
      {t.localPickOther}
    </button>
  </div>
</div>
