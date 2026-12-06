<script lang="ts">
  import { fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { X, ExternalLink, Download, Heart, ArrowDownToLine, Tag, ShieldCheck, Loader2, FileText } from 'lucide-svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { openInBrowser } from '../../ipc';
  import { renderModelReadmeMarkdown } from '../../utils/model-readme-markdown';
  import { tooltip } from '../../utils/tooltip';
  let {
    isOpen = false,
    modelId = '',
    onClose = () => {},
    onDownload = (_mId: string) => {}
  } = $props<{
    isOpen: boolean;
    modelId: string;
    onClose: () => void;
    onDownload: (modelId: string) => void;
  }>();
  const tInfo = $derived(i18n.t.models.infoModal);
  let isLoading = $state(false);
  let modelData = $state<any>(null);
  let resolvedHfRepo = $state<string | null>(null);
  $effect(() => {
    if (isOpen && modelId) {
      fetchModelDetails(modelId);
    } else {
      modelData = null;
      isLoading = false;
      resolvedHfRepo = null;
    }
  });
  async function resolveRepoForLocal(rawId: string): Promise<string | null> {
    if (rawId.includes('/')) return rawId;
    try {
      const mapping = JSON.parse(localStorage.getItem('sow_hf_model_mapping') || '{}');
      if (mapping[rawId]) return mapping[rawId];
      const baseClean = rawId
        .replace(/\.gguf$/i, '')
        .replace(/[-_]q[0-9]+.*$/i, '')
        .replace(/[-_]i[0-9]+.*$/i, '')
        .trim();
      if (mapping[baseClean]) return mapping[baseClean];
    } catch {}
    const CURATED: Record<string, string> = {
      cydonia: 'TheDrummer/Cydonia-24B-v4.3-GGUF',
      rocinante: 'TheDrummer/Rocinante-X-12B-v1-GGUF',
      famino: 'mradermacher/Famino-12B-Model_Stock-i1-GGUF',
      starcoder: 'bigcode/starcoder2-15b',
      mistral: 'mistralai/Mistral-7B-Instruct-v0.3',
      qwen: 'Qwen/Qwen2.5-7B-Instruct',
    };
    const lower = rawId.toLowerCase();
    for (const [k, v] of Object.entries(CURATED)) {
      if (lower.includes(k)) return v;
    }
    try {
      const cleanSearch = rawId
        .replace(/\.gguf$/i, '')
        .replace(/[-_]q[0-9]+.*$/i, '')
        .replace(/[-_]i[0-9]+.*$/i, '')
        .trim();
      if (cleanSearch.length >= 3) {
        const sResp = await fetch(
          `https://huggingface.co/api/models?search=${encodeURIComponent(cleanSearch)}&limit=3`,
          { signal: AbortSignal.timeout(3500) }
        );
        if (sResp.ok) {
          const hits = await sResp.json();
          if (Array.isArray(hits) && hits.length > 0) {
            const ggufHit = hits.find((h: any) => h.id?.toLowerCase().includes('gguf') || (h.tags || []).includes('gguf'));
            return ggufHit ? ggufHit.id : hits[0].id;
          }
        }
      }
    } catch {}
    return null;
  }
  async function fetchModelDetails(id: string) {
    isLoading = true;
    modelData = null;
    try {
      let targetRepo = id;
      if (!id.includes('/')) {
        const foundRepo = await resolveRepoForLocal(id);
        if (foundRepo) {
          targetRepo = foundRepo;
          resolvedHfRepo = foundRepo;
        } else {
          resolvedHfRepo = null;
        }
      } else {
        resolvedHfRepo = id;
      }
      let readmeHtml: string | null = null;
      let rawReadme: string | null = null;
      if (targetRepo.includes('/')) {
        try {
          const readmeResp = await fetch(
            `https://huggingface.co/${targetRepo}/raw/main/README.md`,
            { signal: AbortSignal.timeout(6000) }
          );
          if (readmeResp.ok) {
            rawReadme = await readmeResp.text();
            if (rawReadme && rawReadme.length > 20) {
              readmeHtml = renderModelReadmeMarkdown(rawReadme, targetRepo);
            }
          }
        } catch {}
      }
      if (targetRepo.includes('/')) {
        const resp = await fetch(
          `https://huggingface.co/api/models/${targetRepo}`,
          { signal: AbortSignal.timeout(4000) }
        );
        if (resp.ok) {
          const d = await resp.json();
          const desc = readmeHtml || (d.cardData?.description || d.description 
            ? renderModelReadmeMarkdown(d.cardData?.description || d.description, targetRepo)
            : null);
          modelData = {
            id: d.id,
            originalId: id,
            author: d.author || targetRepo.split('/')[0] || 'Unknown',
            downloads: d.downloads || 0,
            likes: d.likes || 0,
            license: d.cardData?.license || 'Unknown license',
            pipeline: d.pipeline_tag || 'text-generation',
            tags: (d.tags || []).slice(0, 12),
            readmeHtml: desc
          };
        } else {
          modelData = {
            id: targetRepo,
            originalId: id,
            author: targetRepo.split('/')[0] || 'Community',
    downloads: 0,
    likes: 0,
    license: 'Unknown license',
            pipeline: 'text-generation',
            tags: ['gguf', 'llm'],
            readmeHtml
          };
        }
      } else {
        modelData = {
          id,
          originalId: id,
          author: 'Local File',
          downloads: 0,
          likes: 0,
          license: 'Local GGUF',
          pipeline: 'text-generation',
          tags: ['local', 'gguf'],
          readmeHtml: renderModelReadmeMarkdown(
            `# ${id}\n\n` +
            i18n.t.models.infoModal.localFallbackBody.replace('{id}', id)
          )
        };
      }
    } catch (e) {
      console.warn('Failed to fetch HF model details:', e);
      modelData = {
        id,
        originalId: id,
        author: id.split('/')[0] || 'Local',
        downloads: 0,
        likes: 0,
        license: 'GGUF',
        pipeline: 'text-generation',
        tags: ['gguf', 'llm'],
        readmeHtml: null
      };
    } finally {
      isLoading = false;
    }
  }
</script>
{#if isOpen}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-md"
    transition:fade={{ duration: 200, easing: cubicOut }}
    onclick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    onkeydown={(e) => { if (e.key === 'Escape') onClose(); }}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <div
      class="w-full max-w-4xl max-h-[90vh] flex flex-col bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl shadow-2xl overflow-hidden"
      transition:scale={{ start: 0.94, duration: 220, easing: cubicOut }}
    >
      <div class="relative px-6 py-5 border-b border-[var(--glass-border)] flex items-start justify-between gap-4">
        <div class="absolute inset-x-0 top-0 h-0.5" style="background: linear-gradient(90deg, transparent, var(--accent), transparent);"></div>
        <div class="min-w-0 flex-1">
          <span class="text-xs font-semibold text-[var(--accent-bright)]">
            {tInfo.title}
          </span>
          <h2 class="text-base sm:text-lg font-bold text-white mt-1 break-all flex items-center gap-2">
            <span>{modelId}</span>
          </h2>
        </div>
        <button
          onclick={onClose}
          class="p-2 rounded-xl text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
        >
          <X class="w-5 h-5" />
        </button>
      </div>
      <div class="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 sow-scroll">
        {#if isLoading}
          <div class="flex flex-col items-center justify-center py-20 text-white/60 gap-3">
            <Loader2 class="w-8 h-8 animate-spin text-[var(--accent-bright)]" />
            <span class="text-xs font-medium">{tInfo.loading}</span>
          </div>
        {:else if modelData}
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div class="p-3 rounded-xl bg-white/[0.025] border border-[var(--glass-border)] flex flex-col">
              <span class="text-[10px] text-white/40 uppercase font-bold">{tInfo.authorLabel}</span>
              <span class="text-xs font-bold text-white truncate mt-0.5" use:tooltip={{ text: modelData.author, position: 'top' }}>{modelData.author}</span>
            </div>
            <div class="p-3 rounded-xl bg-white/[0.025] border border-[var(--glass-border)] flex flex-col">
              <span class="text-[10px] text-white/40 uppercase font-bold">{tInfo.downloadsLabel}</span>
              <span class="text-xs font-bold text-[var(--accent-bright)] mt-0.5 flex items-center gap-1">
                <ArrowDownToLine class="w-3.5 h-3.5" />
                <span>{modelData.downloads.toLocaleString()}</span>
              </span>
            </div>
            <div class="p-3 rounded-xl bg-white/[0.025] border border-[var(--glass-border)] flex flex-col">
              <span class="text-[10px] text-white/40 uppercase font-bold">{tInfo.likesLabel}</span>
              <span class="text-xs font-bold text-[var(--accent-bright)] mt-0.5 flex items-center gap-1">
                <Heart class="w-3.5 h-3.5 fill-current" />
                <span>{modelData.likes.toLocaleString()}</span>
              </span>
            </div>
            <div class="p-3 rounded-xl bg-white/[0.025] border border-[var(--glass-border)] flex flex-col">
              <span class="text-[10px] text-white/40 uppercase font-bold">{tInfo.licenseLabel}</span>
              <span class="text-xs font-bold text-white/90 mt-0.5 truncate">{modelData.license}</span>
            </div>
          </div>
          {#if modelData.tags && modelData.tags.length > 0}
            <div class="flex flex-col gap-2">
              <span class="text-xs font-bold uppercase tracking-wider text-white/40">{tInfo.tagsLabel}</span>
              <div class="flex flex-wrap gap-1.5">
                {#each modelData.tags as tag}
                  <span class="px-2.5 py-1 rounded-lg text-[11px] font-mono bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)]">
                    #{tag}
                  </span>
                {/each}
              </div>
            </div>
          {/if}
          <div class="flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold uppercase tracking-wider text-white/40 flex items-center gap-1.5">
                <FileText class="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                <span>{tInfo.readmeLabel}</span>
              </span>
              {#if resolvedHfRepo}
                <span class="text-[11px] text-white/40">
                  {resolvedHfRepo}/README.md
                </span>
              {/if}
            </div>
            <div class="p-5 sm:p-6 rounded-2xl bg-black/25 border border-[var(--glass-border)] text-white/85 text-xs leading-relaxed max-h-[60vh] overflow-y-auto font-sans sow-scroll select-text">
              {#if modelData.readmeHtml}
                <div class="space-y-3">
                  {@html modelData.readmeHtml}
                </div>
              {:else}
                <p class="text-white/60 italic">
                  {tInfo.readmeMissing.replace('{id}', modelData.id)}
                </p>
              {/if}
            </div>
          </div>
        {/if}
      </div>
      <div class="px-6 py-4 border-t border-[var(--glass-border)] bg-black/20 flex items-center justify-between gap-3">
        {#if resolvedHfRepo || modelId.includes('/')}
          <a
            href={`https://huggingface.co/${resolvedHfRepo || modelId}`}
            target="_blank"
            rel="noreferrer"
            onclick={(e) => {
              e.preventDefault();
              void openInBrowser(`https://huggingface.co/${resolvedHfRepo || modelId}`);
            }}
            class="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-[var(--glass-border)] text-white/80 hover:text-[var(--accent-bright)] text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <ExternalLink class="w-3.5 h-3.5" />
            <span>Hugging Face</span>
          </a>
        {:else}
          <div></div>
        {/if}
        <div class="flex items-center gap-2">
          <button
            onclick={onClose}
            class="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-medium transition-colors cursor-pointer"
          >
            {tInfo.closeBtn}
          </button>
          {#if resolvedHfRepo || modelId.includes('/')}
            <button
              onclick={() => {
                const targetId = resolvedHfRepo || modelId;
                onClose();
                onDownload(targetId);
              }}
              class="px-5 py-2 rounded-xl bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] border border-[var(--accent)] text-xs font-bold flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <Download class="w-4 h-4" />
              <span>{tInfo.downloadBtn}</span>
            </button>
          {/if}
        </div>
      </div>
    </div>
  </div>
{/if}
