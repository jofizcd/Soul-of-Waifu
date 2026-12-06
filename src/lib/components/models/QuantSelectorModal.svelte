<script lang="ts">
  import { fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { Download, ExternalLink, X, AlertCircle, Loader2, Search } from 'lucide-svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { openInBrowser } from '../../ipc';
  import { tooltip } from '../../utils/tooltip';
  import type { GgufFileInfo } from '../../types/models';
  let {
    isOpen = false,
    modelId = '',
    onClose = () => {},
    onDownload = (_mId: string, _fileName: string, _sizeBytes: number) => {}
  } = $props<{
    isOpen: boolean;
    modelId: string;
    onClose: () => void;
    onDownload: (modelId: string, fileName: string, sizeBytes: number) => void;
  }>();
  const tQuant = $derived(i18n.t.models.quantModal);
  let isLoading = $state(false);
  let errorMessage = $state<string | null>(null);
  let files = $state<GgufFileInfo[]>([]);
  let isFallback = $state(false);
  let fileQuery = $state('');
  const filteredFiles = $derived.by(() => {
    const q = fileQuery.trim().toLowerCase();
    if (!q) return files;
    return files.filter((file) =>
      file.fileName.toLowerCase().includes(q) || file.quantName.toLowerCase().includes(q),
    );
  });
  $effect(() => {
    if (isOpen && modelId) {
      fileQuery = '';
      fetchRepoFiles(modelId);
    } else {
      files = [];
      errorMessage = null;
      isLoading = false;
      isFallback = false;
      fileQuery = '';
    }
  });
  function formatBytes(bytes: number): string {
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let val = bytes;
    let u = 0;
    while (val >= 1024 && u < units.length - 1) {
      val /= 1024;
      u++;
    }
    return `${val.toFixed(2)} ${units[u]}`;
  }
  function parseQuant(fileName: string): { quant: string; isRec: boolean; isHigh: boolean } {
    const lower = fileName.toLowerCase();
    let quant = 'GGUF';
    const m = fileName.match(/[._-](q[0-9]+[a-z0-9_]*|iq[0-9]+[a-z0-9_]*|fp16|bf16)[._-]/i)
           || fileName.match(/[._-](q[0-9]+[a-z0-9_]*|iq[0-9]+[a-z0-9_]*|fp16|bf16)\.gguf$/i);
    if (m && m[1]) {
      quant = m[1].toUpperCase();
    } else if (lower.includes('q4_k_m')) {
      quant = 'Q4_K_M';
    } else if (lower.includes('q5_k_m')) {
      quant = 'Q5_K_M';
    } else if (lower.includes('q8_0')) {
      quant = 'Q8_0';
    } else if (lower.includes('q4_0')) {
      quant = 'Q4_0';
    }
    const isRec = quant.includes('Q4_K_M') || quant.includes('Q4_K');
    const isHigh = quant.includes('Q5_K_M') || quant.includes('Q5_K') || quant.includes('Q6_K');
    return { quant, isRec, isHigh };
  }
  async function fetchRepoFiles(repoId: string) {
    isLoading = true;
    errorMessage = null;
    isFallback = false;
    files = [];
    try {
      const resp = await fetch(`https://huggingface.co/api/models/${repoId}/tree/main?recursive=true`);
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} ${resp.statusText}`);
      }
      const data = await resp.json();
      if (!Array.isArray(data)) {
        throw new Error('Invalid response format');
      }
      const ggufs = data
        .filter((item: any) => item.type === 'file' && typeof item.path === 'string' && item.path.toLowerCase().endsWith('.gguf'))
        .map((item: any) => {
          const fn = item.path;
          const sz = item.size || 0;
          const { quant, isRec, isHigh } = parseQuant(fn);
          return {
            fileName: fn,
            sizeBytes: sz,
            sizeFormatted: formatBytes(sz),
            quantName: quant,
            isRecommended: isRec,
            isHighQuality: isHigh
          } as GgufFileInfo;
        });
      if (ggufs.length === 0) {
        files = generateFallbackQuants(repoId);
        isFallback = true;
      } else {
        ggufs.sort((a, b) => {
          if (a.isRecommended && !b.isRecommended) return -1;
          if (!a.isRecommended && b.isRecommended) return 1;
          if (a.isHighQuality && !b.isHighQuality) return -1;
          if (!a.isHighQuality && b.isHighQuality) return 1;
          return a.sizeBytes - b.sizeBytes;
        });
        files = ggufs;
      }
    } catch (e: any) {
      console.warn('Failed to fetch HF repo tree, using fallback quants:', e);
      files = generateFallbackQuants(repoId);
      isFallback = true;
    } finally {
      isLoading = false;
    }
  }
  function generateFallbackQuants(repoId: string): GgufFileInfo[] {
    const baseName = repoId.split('/').pop()?.replace(/-GGUF$/i, '') || 'Model';
    return [
      {
        fileName: `${baseName}.Q4_K_M.gguf`,
        sizeBytes: 4.68 * 1024 * 1024 * 1024,
        sizeFormatted: '4.68 GB',
        quantName: 'Q4_K_M',
        isRecommended: true,
        isHighQuality: false
      },
      {
        fileName: `${baseName}.Q5_K_M.gguf`,
        sizeBytes: 5.34 * 1024 * 1024 * 1024,
        sizeFormatted: '5.34 GB',
        quantName: 'Q5_K_M',
        isRecommended: false,
        isHighQuality: true
      },
      {
        fileName: `${baseName}.Q8_0.gguf`,
        sizeBytes: 7.92 * 1024 * 1024 * 1024,
        sizeFormatted: '7.92 GB',
        quantName: 'Q8_0',
        isRecommended: false,
        isHighQuality: false
      },
      {
        fileName: `${baseName}.Q3_K_M.gguf`,
        sizeBytes: 3.82 * 1024 * 1024 * 1024,
        sizeFormatted: '3.82 GB',
        quantName: 'Q3_K_M',
        isRecommended: false,
        isHighQuality: false
      }
    ];
  }
  function handleSelect(file: GgufFileInfo) {
    onDownload(modelId, file.fileName, file.sizeBytes);
    onClose();
  }
</script>
{#if isOpen}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
    transition:fade={{ duration: 180, easing: cubicOut }}
    onclick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    onkeydown={(e) => { if (e.key === 'Escape') onClose(); }}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <div
      class="w-full max-w-3xl max-h-[86vh] flex flex-col bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl shadow-2xl overflow-hidden"
      transition:scale={{ start: 0.96, duration: 200, easing: cubicOut }}
    >
      <div class="relative px-6 py-5 border-b border-[var(--glass-border)]">
        <div class="absolute inset-x-0 top-0 h-0.5" style="background: linear-gradient(90deg, transparent, var(--accent), transparent);"></div>
        <div class="flex items-start justify-between gap-4">
          <div class="min-w-0">
            <p class="text-xs font-semibold text-[var(--accent-bright)]">
              {tQuant.title}
            </p>
            <h2 class="text-lg font-bold text-white mt-1 flex items-center gap-2 min-w-0">
              <span class="truncate">{modelId}</span>
              <a
                href={`https://huggingface.co/${modelId}`}
                target="_blank"
                rel="noreferrer"
                onclick={(e) => {
                  e.preventDefault();
                  void openInBrowser(`https://huggingface.co/${modelId}`);
                }}
                class="text-white/35 hover:text-[var(--accent-bright)] transition-colors shrink-0"
                use:tooltip={{ text: tQuant.hfOpenTitle, position: 'top' }}
              >
                <ExternalLink class="w-4 h-4" />
              </a>
            </h2>
            <p class="text-xs text-white/45 mt-1.5 leading-relaxed">
              {tQuant.hint}
            </p>
          </div>
          <button
            onclick={onClose}
            class="p-2 rounded-xl text-white/45 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
            aria-label={tQuant.closeBtn}
          >
            <X class="w-5 h-5" />
          </button>
        </div>
        <div class="mt-4 flex items-center gap-2 max-w-md">
          <label class="flex-1 h-9 flex items-center gap-2 px-3 rounded-xl bg-black/25 border border-[var(--glass-border)] focus-within:border-[var(--accent-glow)]">
            <Search class="w-3.5 h-3.5 text-white/30 shrink-0" />
            <input
              bind:value={fileQuery}
              placeholder={tQuant.searchPlaceholder}
              class="flex-1 min-w-0 bg-transparent border-0 outline-none text-xs text-white/85 placeholder:text-white/25"
            />
            {#if fileQuery}
              <button
                type="button"
                onclick={() => (fileQuery = '')}
                class="p-0.5 rounded text-white/35 hover:text-white cursor-pointer"
                aria-label={tQuant.closeBtn}
              >
                <X class="w-3.5 h-3.5" />
              </button>
            {/if}
          </label>
          <span class="text-[10px] font-mono text-white/35 shrink-0">{filteredFiles.length}/{files.length}</span>
        </div>
      </div>

      <div class="flex-1 overflow-y-auto p-4 space-y-2 sow-scroll">
        {#if isFallback}
          <div class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 flex items-start gap-2.5">
            <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
            <span class="text-[11px] leading-relaxed">{tQuant.fallbackWarn}</span>
          </div>
        {/if}
        {#if isLoading}
          <div class="flex flex-col items-center justify-center py-16 text-white/60 gap-3">
            <Loader2 class="w-8 h-8 animate-spin text-[var(--accent-bright)]" />
            <span class="text-xs font-medium">{tQuant.loading}</span>
          </div>
        {:else if errorMessage}
          <div class="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 flex items-start gap-3">
            <AlertCircle class="w-5 h-5 shrink-0 mt-0.5" />
            <div class="text-xs">
              <span class="font-bold">{tQuant.errorLabel}</span>
              <p class="mt-1 text-white/70">{errorMessage}</p>
            </div>
          </div>
        {:else if files.length === 0}
          <div class="text-center py-12 text-white/40 text-xs">{tQuant.empty}</div>
        {:else if filteredFiles.length === 0}
          <div class="text-center py-12 text-white/40 text-xs">{tQuant.noMatches}</div>
        {:else}
          {#each filteredFiles as file}
            <div
              class="group px-4 py-3 rounded-xl border transition-colors duration-150 flex flex-col sm:flex-row sm:items-center justify-between gap-3
                     {file.isRecommended
                       ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)]'
                       : 'bg-white/[0.025] border-white/10 hover:bg-white/[0.05]'}"
            >
              <div class="flex flex-col gap-1.5 min-w-0">
                <span class="font-mono text-[12.5px] font-bold text-white break-all">{file.fileName}</span>
                <div class="flex items-center gap-3 text-[10px] text-white/45 font-mono flex-wrap">
                  <span class="font-bold text-white/75">{file.sizeFormatted}</span>
                  <span class="text-white/20">·</span>
                  <span>{file.quantName}</span>
                  {#if file.isRecommended}
                    <span class="inline-flex items-center gap-1 text-[var(--accent-bright)] font-sans font-semibold">
                      <span class="w-1.5 h-1.5 rounded-full bg-[var(--accent)]"></span>
                      {tQuant.recBadge}
                    </span>
                  {:else if file.isHighQuality}
                    <span class="inline-flex items-center gap-1 text-white/55 font-sans font-semibold">
                      <span class="w-1.5 h-1.5 rounded-full bg-white/35"></span>
                      {tQuant.hqBadge}
                    </span>
                  {/if}
                </div>
              </div>
              <button
                onclick={() => handleSelect(file)}
                class="h-9 px-4 rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shrink-0 transition-all active:scale-[0.98] border
                       {file.isRecommended
                         ? 'bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] border-[var(--accent)]'
                         : 'bg-[var(--accent-soft)] hover:brightness-110 text-[var(--accent-bright)] border-[var(--accent-glow)]'}"
              >
                <Download class="w-4 h-4" />
                <span>{tQuant.downloadBtn}</span>
              </button>
            </div>
          {/each}
        {/if}
      </div>

      <div class="px-6 py-3.5 border-t border-[var(--glass-border)] bg-black/20 flex items-center justify-between text-xs text-white/45">
        <span>{tQuant.filesAvailable.replace('{n}', String(filteredFiles.length))}</span>
        <button
          onclick={onClose}
          class="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/75 hover:text-white font-medium transition-colors cursor-pointer"
        >
          {tQuant.closeBtn}
        </button>
      </div>
    </div>
  </div>
{/if}
