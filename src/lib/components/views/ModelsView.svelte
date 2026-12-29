<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import SowSwitch from '../ui/SowSwitch.svelte';
  import { fade, slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { 
    Download, 
    Play,
    Square,
    Gauge, 
    Trash2, 
    FolderOpen,
    Search,
    ExternalLink,
    RefreshCw,
    Info,
    Flame,
    Star,
    Folder,
    X,
    Zap,
    Heart,
    Loader2,
    RotateCcw,
    SlidersHorizontal,
    ChevronDown,
    Cpu
  } from 'lucide-svelte';
  import SowSelect, { type SelectOption } from '../ui/SowSelect.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { MODEL_DESCRIPTIONS_RU } from '../../i18n/model-descriptions';
  import { pickDirectory } from '../../utils/fileDialog';
  import { tooltip } from '../../utils/tooltip';
  import { buildDownloadStatusText } from '../../utils/bytes';
  import { matchesSizeClass, type ModelSizeClass } from '../../utils/model-filters';
  import {
    deleteLocalModel,
    detectGpuVram,
    detectSystemGpuInfo,
    downloadHfModel,
    openModelsDir,
    openInBrowser,
    getContentPackStatus,
    downloadContentPack,
    cancelContentPackDownload,
    type ModelDownloadProgress,
    type ContentPackStatus,
    type ContentPackProgress,
  } from '../../ipc';
  import { modelsStore, pickLoadedModel } from '../../stores/models.svelte';
  import QuantSelectorModal from '../models/QuantSelectorModal.svelte';
  import ModelInfoModal from '../models/ModelInfoModal.svelte';
  import BenchmarkTab from '../models/BenchmarkTab.svelte';
  import type { LocalGgufModel, RecommendedModel, HuggingFaceModelItem, StoredBenchmark } from '../../types/models';
  type ModelsSubtab = 'local' | 'recommended' | 'popular' | 'search' | 'favorites' | 'benchmark';
  let activeTab = $state<ModelsSubtab>('local');
  const tModels = $derived(i18n.t.models.view);
  const tPack = $derived(i18n.t.models.contentPack);
  let contentPack = $state<ContentPackStatus | null>(null);
  let packBusy = $state(false);
  let packProgress = $state<ContentPackProgress | null>(null);
  let packError = $state('');
  let viewUnlistens: Array<() => void> = [];
  onDestroy(() => {
    for (const stop of viewUnlistens) {
      try {
        const r = (stop as any)?.();
        if (r && typeof r.catch === 'function') r.catch(() => {});
      } catch {}
    }
    viewUnlistens = [];
  });
  async function refreshContentPack() {
    try {
      contentPack = await getContentPackStatus();
    } catch {
      contentPack = null;
    }
  }
  async function startPackDownload() {
    if (packBusy) return;
    packBusy = true;
    packError = '';
    packProgress = null;
    try {
      await downloadContentPack();
    } catch (e) {
      packError = String((e as Error)?.message || e);
      packBusy = false;
    }
  }
  async function cancelPackDownload() {
    try {
      await cancelContentPackDownload();
    } catch (e) {
      packError = String((e as Error)?.message || e);
    }
  }
  function packStageLabel(stage: string): string {
    if (stage === 'verifying') return tPack.verifying;
    if (stage === 'extracting') return tPack.extracting;
    return tPack.downloading;
  }
  onMount(() => {
    void refreshContentPack();
    void (async () => {
      try {
        if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
          const { listen } = await import('@tauri-apps/api/event');
          viewUnlistens.push(await listen<ContentPackProgress>('content-pack://progress', (event) => {
            const p = event.payload;
            if (p.stage === 'downloading' || p.stage === 'verifying' || p.stage === 'extracting') {
              packProgress = p;
              packBusy = true;
              packError = '';
            } else if (p.stage === 'done') {
              packProgress = null;
              packBusy = false;
              sow_toast(tPack.done, tModels.toastHub, 'success', 3000);
              void refreshContentPack();
            } else if (p.stage === 'cancelled') {
              packProgress = null;
              packBusy = false;
              sow_toast(tPack.cancelled, tModels.toastHub, 'info', 2500);
            } else if (p.stage === 'error') {
              packProgress = null;
              packBusy = false;
              packError = p.message;
            }
          }));
        }
      } catch {}
    })();
  });
  let isServerRunning = $state(false);
  let serverPort = $state(48596);
  let activeModelInVram = $state<string | null>(null);
  let vramLayersOffloaded = $state(0);
  let totalLayers = $state(0);
  let serverStage = $state<string | null>(null);
  let serverProgress = $state<string>('');
  let serverError = $state<string | null>(null);
  let serverReachable = $state<boolean | null>(null);
  const modelsDirectory = $derived(modelsStore.modelsDir);
  let localModels = $state<LocalGgufModel[]>([]);
  let localQuery = $state('');
  const filteredLocalModels = $derived.by(() => {
    const q = localQuery.trim().toLowerCase();
    if (!q) return localModels;
    return localModels.filter((m) =>
      `${m.name} ${m.fileName} ${m.quantization}`.toLowerCase().includes(q),
    );
  });
  let userRamGb = $state(16);
  let userVramGb = $state(0);
  let recommendedModels = $state<RecommendedModel[]>([]);
  let isLoadingRecommended = $state(false);
  const FALLBACK_RECOMMENDED: RecommendedModel[] = [
    {
      hf_id: 'zai-org/GLM-4.7',
      name: 'GLM-4.6 / GLM-4.7 (355B-A32B MoE)',
      author: 'zai-org (Zhipu)',
      downloads: 101804,
      likes: 2056,
      min_ram_gb: 192,
      recommended_ram_gb: 384,
      min_vram_gb: 0,
      recommended_vram_gb: 24,
      optimal_quant: 'Q2_K – Q3_K_M',
      description_en: 'One of the best multilingual MoE bases for roleplay and the top favourite of the Russian-speaking local scene. In decent quants it handles coding and agentic tasks, plays RP and ERP at a high level, and its Russian is among the best in the open class — it stays usable for roleplay even at Q2. Killer trick: with reasoning off, its UGI jumps to 58.6, because nearly all of the built-in caution lives inside the thinking mode. Blind comparisons between 4.5, 4.6 and 4.7 never produced a clear winner, so pick whichever fits your hardware.',
      description_ru: MODEL_DESCRIPTIONS_RU['zai-org/GLM-4.7'] ?? '',
    },
    {
      hf_id: 'TheDrummer/Cydonia-24B-v4.3-GGUF',
      name: 'Cydonia-24B-v4.3',
      author: 'TheDrummer',
      downloads: 15640,
      likes: 58,
      min_ram_gb: 12,
      recommended_ram_gb: 16,
      min_vram_gb: 0,
      recommended_vram_gb: 16,
      optimal_quant: 'Q4_K_M',
      description_ru: MODEL_DESCRIPTIONS_RU['TheDrummer/Cydonia-24B-v4.3-GGUF'] ?? '',
      description_en: 'King of 24B RP. Outstanding initiative, natural dialogue flow, and immersive narrative style.'
    },
    {
      hf_id: 'TheDrummer/Rocinante-X-12B-v1-GGUF',
      name: 'Rocinante-X-12B-v1',
      author: 'TheDrummer',
      downloads: 24200,
      likes: 86,
      min_ram_gb: 8,
      recommended_ram_gb: 12,
      min_vram_gb: 0,
      recommended_vram_gb: 10,
      optimal_quant: 'Q4_K_M',
      description_ru: MODEL_DESCRIPTIONS_RU['TheDrummer/Rocinante-X-12B-v1-GGUF'] ?? '',
      description_en: 'Top-tier 12B storytelling model with rich prose, high swipe usability, and expressive character acting.'
    },
    {
      hf_id: 'mradermacher/Famino-12B-Model_Stock-i1-GGUF',
      name: 'Famino-12B-Model_Stock',
      author: 'DreadPoor',
      downloads: 8940,
      likes: 42,
      min_ram_gb: 8,
      recommended_ram_gb: 12,
      min_vram_gb: 0,
      recommended_vram_gb: 10,
      optimal_quant: 'Q4_K_M',
      description_ru: MODEL_DESCRIPTIONS_RU['mradermacher/Famino-12B-Model_Stock-i1-GGUF'] ?? '',
      description_en: 'Highly rated prose merge on Ward/Nemo. Consistent narrative pacing, coherent and expressive character reactions.'
    },
    {
      hf_id: 'bartowski/Meta-Llama-3.1-8B-Instruct-GGUF',
      name: 'Llama-3.1-8B-Instruct',
      author: 'Meta',
      downloads: 382000,
      likes: 1240,
      min_ram_gb: 8,
      recommended_ram_gb: 12,
      min_vram_gb: 0,
      recommended_vram_gb: 8,
      optimal_quant: 'Q4_K_M',
      description_ru: MODEL_DESCRIPTIONS_RU['bartowski/Meta-Llama-3.1-8B-Instruct-GGUF'] ?? '',
      description_en: 'The industry benchmark for 8B models. 128k context support, strict prompt adherence, and solid reasoning.'
    },
    {
      hf_id: 'bartowski/Qwen2.5-7B-Instruct-GGUF',
      name: 'Qwen2.5-7B-Instruct',
      author: 'Qwen',
      downloads: 410000,
      likes: 1510,
      min_ram_gb: 8,
      recommended_ram_gb: 12,
      min_vram_gb: 0,
      recommended_vram_gb: 8,
      optimal_quant: 'Q4_K_M',
      description_ru: MODEL_DESCRIPTIONS_RU['bartowski/Qwen2.5-7B-Instruct-GGUF'] ?? '',
      description_en: 'Exceptional multilingual fluency, rich vocabulary, and sharp emotional understanding.'
    },
    {
      hf_id: 'HauhauCS/Gemma-4-E4B-Uncensored-HauhauCS-Aggressive',
      name: 'Gemma-4-E4B-Uncensored',
      author: 'HauhauCS',
      downloads: 12800,
      likes: 74,
      min_ram_gb: 4,
      recommended_ram_gb: 6,
      min_vram_gb: 0,
      recommended_vram_gb: 4,
      optimal_quant: 'Q4_K_M',
      description_ru: MODEL_DESCRIPTIONS_RU['HauhauCS/Gemma-4-E4B-Uncensored-HauhauCS-Aggressive'] ?? '',
      description_en: 'Compact uncensored 4B model. Lightning-fast response times, fits entirely into low-end VRAM.'
    }
  ];
  let searchQuery = $state('');
  let searchResults = $state<HuggingFaceModelItem[]>([]);
  let isSearching = $state(false);
  let searchFilter = $state<string>('all');
  let popularModels = $state<HuggingFaceModelItem[]>([]);
  let isLoadingPopular = $state(false);
  const activeDownload = $derived(modelsStore.activeDownload);
  const favoriteList = $derived(modelsStore.favoriteList);
  let selectedModelForQuant = $state<string | null>(null);
  let isQuantModalOpen = $state(false);
  let selectedModelForInfo = $state<string | null>(null);
  let isInfoModalOpen = $state(false);
  let lastBenchmark = $state<StoredBenchmark | null>(null);
  function loadStoredBenchmark() {
    try {
      const raw = localStorage.getItem('sow_last_benchmark_result');
      if (raw) {
        lastBenchmark = JSON.parse(raw);
      }
    } catch {
      lastBenchmark = null;
    }
  }
  onMount(async () => {
    loadStoredBenchmark();
    if (settingsStore.system?.hardware) {
      if (settingsStore.system.hardware.ramGb) userRamGb = settingsStore.system.hardware.ramGb;
      if (settingsStore.system.hardware.vramGb) userVramGb = settingsStore.system.hardware.vramGb;
    }
    try {
      const sys = await detectSystemGpuInfo();
      if (sys && sys.gpuName) {
        settingsStore.system.hardware.gpuName = sys.gpuName;
        if (sys.vramGb > 0) {
          userVramGb = sys.vramGb;
          settingsStore.system.hardware.vramGb = sys.vramGb;
        }
        settingsStore.save();
      }
    } catch {}
    try {
      const mapping = JSON.parse(localStorage.getItem('sow_hf_model_mapping') || '{}');
      for (const rec of FALLBACK_RECOMMENDED) {
        mapping[rec.name] = rec.hf_id;
        const base = rec.hf_id.split('/')[1] || rec.name;
        mapping[base] = rec.hf_id;
      }
      localStorage.setItem('sow_hf_model_mapping', JSON.stringify(mapping));
      hfMappingVersion += 1;
    } catch {}
    fetchRecommended();
    await modelsStore.refreshModels();
    await modelsStore.refreshStatus();
    syncServerState();
    try {
      if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
        const { listen } = await import('@tauri-apps/api/event');
        viewUnlistens.push(await listen<{ stage: string; message: string; progress?: number; processedTokens?: number; warning?: string }>('local-server://stage', (event) => {
          serverStage = event.payload.stage;
          if (event.payload.stage === 'PROMPT_PROCESSING') {
            if (typeof event.payload.progress === 'number' && event.payload.progress > 0) {
              serverProgress = `${Math.round(event.payload.progress * 100)}%`;
            } else if (typeof event.payload.processedTokens === 'number') {
              serverProgress = `${event.payload.processedTokens} tok`;
            }
          } else {
            serverProgress = '';
          }
          if (event.payload.stage === 'ERROR') {
            serverError = event.payload.message;
          } else if (event.payload.stage === 'ONLINE') {
            serverError = null;
          }
          if (event.payload.stage === 'ONLINE' || event.payload.stage === 'ERROR') {
            modelsStore.refreshStatus().then(syncServerState);
          }
        }));
        viewUnlistens.push(await listen<ModelDownloadProgress>('download://progress', (event) => {
          const p = event.payload;
          if (p.stage === 'downloading') {
            applyDownloadProgress(p);
          } else if (p.stage === 'done') {
            applyDownloadProgress(p);
            modelsStore.refreshModels().then(syncServerState);
          } else if (p.stage === 'cancelled' || p.stage === 'error') {
            const cur = modelsStore.activeDownload;
            if (cur && (p.fileName === cur.fileName || p.id === cur.modelId)) {
              if (p.stage === 'error') {
                sow_toast(i18n.t.models.view.toastDownloadFailedEvent.replace('{msg}', p.message), i18n.t.models.view.toastDlManager, 'error', 5000);
              }
              modelsStore.finishDownload();
            }
          }
        }));
      }
    } catch {}
  });
  const runningModel = $derived.by(() => {
    const { status, activeModelPath } = modelsStore.serverStatus;
    if (status !== 'running') return undefined;
    const path = activeModelPath?.replace(/\\/g, '/');
    const exact = path && modelsStore.models.find(m => m.fullPath?.replace(/\\/g, '/') === path);
    return exact || pickLoadedModel(modelsStore.models, activeModelPath);
  });

  function syncServerState() {
    const st = modelsStore.serverStatus;
    isServerRunning = st.status === 'running';
    if (st.port && Number.isFinite(st.port)) serverPort = st.port;
    activeModelInVram = runningModel?.fileName ?? null;
    if (typeof st.gpuLayers === 'number') vramLayersOffloaded = st.gpuLayers;
    if (typeof st.offloadedLayers === 'number') vramLayersOffloaded = st.offloadedLayers;
    if (typeof st.totalLayers === 'number' && st.totalLayers > 0) totalLayers = st.totalLayers;
    serverStage = st.loadingStage ?? serverStage;
    if (st.loadingStage === 'PROMPT_PROCESSING') {
      if (typeof st.promptProgress === 'number' && st.promptProgress > 0) {
        serverProgress = `${Math.round(st.promptProgress * 100)}%`;
      } else if (typeof st.processedTokens === 'number' && st.processedTokens > 0) {
        serverProgress = `${st.processedTokens} tok`;
      }
    } else if (st.loadingStage) {
      serverProgress = '';
    }
    serverError = st.errorMessage ?? null;
    serverReachable = typeof st.reachable === 'boolean' ? st.reachable : serverReachable;
  }
  $effect(() => {
    syncServerState();
    const selectedId = modelsStore.selectedModelId;
    if (modelsStore.models.length > 0) {
      localModels = modelsStore.models.map((m) => ({
        id: m.id,
        name: m.fileName.replace(/\.gguf$/i, ''),
        fileName: m.fileName,
        fullPath: m.fullPath,
        sizeBytes: m.sizeBytes,
        sizeFormatted: m.sizeFormatted,
        quantization: m.quantization,
        isLoaded: m.id === runningModel?.id,
        isActive: m.id === selectedId,
        estimatedVramGb: Number((m.sizeBytes / (1024 ** 3) * 1.15).toFixed(1)),
        recommendedFor: i18n.t.models.view.localRecommendedFor,
        gguf: m.gguf,
      }));
    } else {
      localModels = [];
    }
  });
  type RecommendedSortOption = 'compat' | 'downloads' | 'likes' | 'ram_asc' | 'ram_desc' | 'name';
  let recommendedSort = $state<RecommendedSortOption>('compat');
  const recommendedSortOptions = $derived<SelectOption[]>([
    {
      value: 'compat',
      label: tModels.sortCompatLabel,
      sublabel: tModels.sortCompatSub,
    },
    {
      value: 'downloads',
      label: tModels.sortDownloadsLabel,
      sublabel: tModels.sortDownloadsSub,
    },
    {
      value: 'likes',
      label: tModels.sortLikesLabel,
      sublabel: tModels.sortLikesSub,
    },
    {
      value: 'ram_asc',
      label: tModels.sortRamAscLabel,
      sublabel: tModels.sortRamAscSub,
    },
    {
      value: 'ram_desc',
      label: tModels.sortRamDescLabel,
      sublabel: tModels.sortRamDescSub,
    },
    {
      value: 'name',
      label: tModels.sortNameLabel,
      sublabel: tModels.sortNameSub,
    },
  ]);
  const sortedRecommendedModels = $derived.by(() => {
    const list = [...recommendedModels];
    switch (recommendedSort) {
      case 'compat': {
        const rank = (m: RecommendedModel) => getCompatibility(m).priority;
        return list.sort((a, b) => {
          const diff = rank(b) - rank(a);
          if (diff !== 0) return diff;
          return (b.downloads || 0) - (a.downloads || 0);
        });
      }
      case 'downloads':
        return list.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
      case 'likes':
        return list.sort((a, b) => (b.likes || 0) - (a.likes || 0));
      case 'ram_asc':
        return list.sort((a, b) => {
          const ramA = a.recommended_ram_gb || a.min_ram_gb || 0;
          const ramB = b.recommended_ram_gb || b.min_ram_gb || 0;
          return ramA - ramB;
        });
      case 'ram_desc':
        return list.sort((a, b) => {
          const ramA = a.recommended_ram_gb || a.min_ram_gb || 0;
          const ramB = b.recommended_ram_gb || b.min_ram_gb || 0;
          return ramB - ramA;
        });
      case 'name':
        return list.sort((a, b) => a.name.localeCompare(b.name));
      default:
        return list;
    }
  });
  function getCompatibility(model: RecommendedModel): { text: string; status: 'ok' | 'warn' | 'error'; priority: number } {
    const minRam = model.min_ram_gb || 4;
    const recRam = model.recommended_ram_gb || 8;
    const recVram = model.recommended_vram_gb || 4;
    if (userRamGb < minRam) {
      return {
        text: i18n.t.models.view.compatMinRam.replace('{min}', String(minRam)).replace('{have}', String(userRamGb)),
        status: 'error',
        priority: 0
      };
    } else if (userRamGb < recRam) {
      return {
        text: i18n.t.models.view.compatRecRam.replace('{rec}', String(recRam)).replace('{have}', String(userRamGb)),
        status: 'warn',
        priority: 1
      };
    } else if (userVramGb > 0 && userVramGb >= recVram) {
      return {
        text: i18n.t.models.view.compatFullGpu.replace('{vram}', String(recVram)),
        status: 'ok',
        priority: 4
      };
    } else if (userVramGb > 0) {
      return {
        text: i18n.t.models.view.compatPartialGpu.replace('{vram}', String(userVramGb)),
        status: 'ok',
        priority: 3
      };
    } else {
      return {
        text: i18n.t.models.view.compatVramUnknown.replace('{vram}', String(recVram)),
        status: 'warn',
        priority: 2
      };
    }
  }
  async function enrichRecommendedStats(models: RecommendedModel[]) {
    await Promise.allSettled(
      models.map(async (m) => {
        try {
          const resp = await fetch(`https://huggingface.co/api/models/${m.hf_id}`);
          if (resp.ok) {
            const data = await resp.json();
            if (typeof data.downloads === 'number') m.downloads = data.downloads;
            if (typeof data.likes === 'number') m.likes = data.likes;
          }
        } catch {}
      })
    );
    recommendedModels = [...recommendedModels];
  }
  async function fetchRecommended() {
    isLoadingRecommended = true;
    try {
      const resp = await fetch('https://raw.githubusercontent.com/jofizcd/sow-data/main/curated_models.json');
      if (resp.ok) {
        const data = await resp.json();
        if (data && Array.isArray(data.models) && data.models.length > 0) {
          recommendedModels = data.models;
        } else {
          recommendedModels = [...FALLBACK_RECOMMENDED];
        }
      } else {
        recommendedModels = [...FALLBACK_RECOMMENDED];
      }
    } catch (e) {
      console.warn('Network error loading recommended models, using built-in curated models:', e);
      recommendedModels = [...FALLBACK_RECOMMENDED];
    } finally {
      isLoadingRecommended = false;
      enrichRecommendedStats(recommendedModels);
    }
  }
  async function fetchPopular() {
    if (popularModels.length > 0) return;
    isLoadingPopular = true;
    try {
      const resp = await fetch('https://huggingface.co/api/models?search=gguf&limit=30&sort=downloads&direction=-1');
      if (resp.ok) {
        const data = await resp.json();
        popularModels = (data || []).map((m: any) => ({
          id: m.id,
          author: m.id.split('/')[0] || 'Community',
          downloads: m.downloads || 0,
          likes: m.likes || 0,
          pipeline_tag: m.pipeline_tag || 'text-generation',
          tags: (m.tags || []).slice(0, 6)
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch popular GGUFs:', e);
    } finally {
      isLoadingPopular = false;
    }
  }
  const TEXT_FILTER_TERMS: Record<string, string> = {
    rp: 'roleplay waifu',
    code: 'coder instruct',
  };
  function activeSizeClass(): ModelSizeClass | null {
    return searchFilter === '7b' || searchFilter === '12b' || searchFilter === 'small'
      ? searchFilter
      : null;
  }
  async function fetchHfPool(query: string, limit: number): Promise<HuggingFaceModelItem[]> {
    try {
      const resp = await fetch(`https://huggingface.co/api/models?search=${encodeURIComponent(query)}&limit=${limit}&sort=downloads&direction=-1`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data || []).map((m: any) => ({
        id: m.id,
        author: m.id.split('/')[0] || 'Community',
        downloads: m.downloads || 0,
        likes: m.likes || 0,
        pipeline_tag: m.pipeline_tag || 'text-generation',
        tags: (m.tags || []).slice(0, 6)
      }));
    } catch (e) {
      console.warn('Hugging Face pool fetch error:', e);
      return [];
    }
  }
  function mergePools(pools: HuggingFaceModelItem[][]): HuggingFaceModelItem[] {
    const seen = new Set<string>();
    const out: HuggingFaceModelItem[] = [];
    for (const pool of pools) {
      for (const m of pool) {
        if (!m.id || seen.has(m.id)) continue;
        seen.add(m.id);
        out.push(m);
      }
    }
    return out.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
  }
  async function executeSearch(filterTag?: string) {
    if (filterTag) searchFilter = filterTag;
    const sizeCls = activeSizeClass();
    const userQ = searchQuery.trim();
    const withUser = (term: string) => (userQ ? `${userQ} ${term} gguf` : `${term} gguf`);
    let queries: string[];
    let poolLimit = 30;
    if (sizeCls) {
      const tokens = sizeCls === '7b' ? ['7b', '8b'] : sizeCls === '12b' ? ['12b', '13b', '14b'] : ['1b', '2b', '3b', '4b'];
      queries = tokens.map((t) => withUser(t));
      poolLimit = 50;
    } else if (searchFilter === 'rp') {
      queries = [withUser('roleplay'), withUser('waifu')];
      poolLimit = 50;
    } else {
      const textTerm = TEXT_FILTER_TERMS[searchFilter] || '';
      const q = textTerm ? (userQ ? `${userQ} ${textTerm}` : textTerm) : userQ;
      queries = [q ? `${q} gguf` : 'gguf'];
    }
    isSearching = true;
    try {
      const pools = await Promise.all(queries.map((qq) => fetchHfPool(qq, poolLimit)));
      let list = mergePools(pools);
      if (sizeCls) {
        list = list.filter((m) => matchesSizeClass(m.id || '', sizeCls));
      }
      if (sizeCls || searchFilter === 'rp') {
        list = list.filter((m) => !/video|image/i.test((m as any).pipeline_tag || ''));
      }
      searchResults = list.slice(0, 120);
      if (searchResults.length === 0) {
        sow_toast(
          i18n.t.models.view.toastNoResults,
          i18n.t.models.view.toastHub,
          'info',
          2500
        );
      }
    } catch (e) {
      console.warn('Hugging Face search error:', e);
      sow_toast(i18n.t.models.view.toastHfConnError, i18n.t.models.view.toastHub, 'warning');
      searchResults = [];
    } finally {
      isSearching = false;
    }
  }
  async function startDownload(modelId: string, fileName: string, sizeBytes: number) {
    if (modelsStore.activeDownload) {
      sow_toast(tModels.toastBusy, tModels.toastHub, 'warning');
      return;
    }
    const base = fileName.split('/').pop() || fileName;
    try {
      const mapping = JSON.parse(localStorage.getItem('sow_hf_model_mapping') || '{}');
      mapping[base] = modelId;
      mapping[fileName] = modelId;
      mapping[base.replace(/\.gguf$/i, '')] = modelId;
      localStorage.setItem('sow_hf_model_mapping', JSON.stringify(mapping));
      hfMappingVersion += 1;
    } catch {}
    const total = sizeBytes > 0 ? sizeBytes : 0;
    modelsStore.beginDownload({ modelId, fileName: base, totalBytes: total, statusText: tModels.connecting });
    sow_toast(
      tModels.dlStarted.replace('{file}', base),
      tModels.toastDlManager,
      'info',
      2500
    );
    try {
      await downloadHfModel(modelId, fileName, modelsDirectory);
      await modelsStore.refreshModels();
      syncServerState();
      modelsStore.finishDownload();
      sow_toast(
        tModels.dlDone.replace('{file}', base).replace('{dir}', modelsDirectory),
        tModels.toastDlComplete,
        'success',
        4000
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('CANCELLED')) {
        modelsStore.finishDownload();
        return;
      }
      modelsStore.finishDownload();
      sow_toast(
        tModels.dlFailed.replace('{msg}', msg),
        tModels.toastDlManager,
        'error',
        5000
      );
    }
  }
  function applyDownloadProgress(p: ModelDownloadProgress) {
    if (!modelsStore.activeDownload) {
      if (p.stage === 'downloading') {
        modelsStore.beginDownload({ modelId: p.id, fileName: p.fileName, totalBytes: p.total });
      } else {
        return;
      }
    }
    modelsStore.applyStoreDownloadProgress(p);
    const cur = modelsStore.activeDownload;
    if (!cur) return;
    cur.statusText = buildDownloadStatusText(p.downloaded, p.total, p.speedBps, i18n.currentLanguage === 'ru');
    if (p.stage === 'done') {
      modelsStore.refreshModels().then(syncServerState);
    }
  }
  async function cancelDownload() {
    const name = await modelsStore.cancelActiveDownload();
    if (!name) return;
    sow_toast(tModels.dlCancelled.replace('{name}', name), tModels.toastDlManager, 'info', 2000);
  }
  function toggleFavRecommended(model: RecommendedModel) {
    const added = modelsStore.toggleFavoriteFromRecommended(model);
    sow_toast(
      added ? tModels.favAdded : tModels.favRemoved,
      tModels.toastHub,
      added ? 'success' : 'info',
      2000
    );
  }
  function toggleFavHf(model: HuggingFaceModelItem) {
    const added = modelsStore.toggleFavoriteFromHfItem(model);
    sow_toast(
      added ? tModels.favAdded : tModels.favRemoved,
      tModels.toastHub,
      added ? 'success' : 'info',
      2000
    );
  }
  let hfMappingVersion = $state(0);
  const downloadedFavIds = $derived.by(() => {
    void hfMappingVersion;
    const ids = new Set<string>();
    const localNames = new Set(localModels.map((model) => model.fileName));
    const localAliases = new Set(localModels.flatMap((model) => [
      model.name,
      model.fileName.replace(/\.gguf$/i, ''),
    ]));
    try {
      const mapping = JSON.parse(localStorage.getItem('sow_hf_model_mapping') || '{}');
      for (const [key, id] of Object.entries(mapping)) {
        if (typeof id === 'string' && (
          localNames.has(key) || localAliases.has(key) ||
          localNames.has(key.replace(/\.gguf$/i, '') + '.gguf')
        )) {
          ids.add(id);
        }
      }
    } catch {}
    return ids;
  });
  async function toggleModelVram(model: LocalGgufModel) {
    if (!model.isLoaded && !modelsStore.isEngineInstalled) {
      sow_toast(
        i18n.t.settings.llm.engine.notInstalled.replace('{key}', modelsStore.engineKey),
        tModels.toastVramMgmt,
        'warning',
        6000
      );
      return;
    }
    if (model.isLoaded) {
      try {
        await modelsStore.stopServer();
      } catch {}
      await modelsStore.refreshModels();
      syncServerState();
      sow_toast(tModels.unloaded.replace('{name}', model.name), tModels.toastVramMgmt, 'info');
    } else {
      const target = model.fullPath || model.fileName;
      try {
        await modelsStore.startServer(target);
        await modelsStore.refreshModels();
        syncServerState();
        sow_toast(
          tModels.loaded
            .replace('{name}', model.name)
            .replace('{off}', String(vramLayersOffloaded))
            .replace('{total}', String(totalLayers)),
          tModels.toastVramMgmt,
          'success'
        );
      } catch (err) {
        await modelsStore.refreshStatus();
        syncServerState();
        const msg = err instanceof Error ? err.message : String(err);
        sow_toast(tModels.launchFailed.replace('{msg}', msg), tModels.toastVramMgmt, 'error', 5000);
      }
    }
  }
  function setActiveChatModel(model: LocalGgufModel) {
    modelsStore.setSelectedModel(model.id);
    localModels.forEach((m) => (m.isActive = m.id === model.id));
    sow_toast(
      tModels.setActive.replace('{name}', model.name),
      tModels.toastActiveModel,
      'success',
      2000
    );
  }
  async function handleDeleteModel(model: LocalGgufModel) {
    const confirmed = await dialogStore.confirm(
      tModels.delTitle,
      tModels.delBody
        .replace('{file}', model.fileName)
        .replace('{size}', model.sizeFormatted),
      tModels.delConfirm,
      tModels.delCancel,
      true
    );
    if (confirmed) {
      const target = model.fullPath || model.fileName;
      try {
        await deleteLocalModel(target, modelsDirectory);
        await modelsStore.refreshModels();
        syncServerState();
        sow_toast(tModels.fileDeleted.replace('{file}', model.fileName), tModels.toastHub, 'info');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        sow_toast(tModels.deleteFailed.replace('{msg}', msg), tModels.toastHub, 'error', 5000);
      }
    }
  }
  async function handleChangeDirectory() {
    const chosen = await pickDirectory({
      title: tModels.pickDirTitle,
      defaultPath: modelsStore.modelsDir
    });
    if (chosen && chosen.trim()) {
      await modelsStore.setModelsDir(chosen.trim());
      syncServerState();
      sow_toast(tModels.dirChanged.replace('{dir}', modelsStore.modelsDir), tModels.toastHub, 'success', 2500);
    }
  }
  async function handleResetDirectory() {
    await modelsStore.resetModelsDir();
    syncServerState();
    sow_toast(
      tModels.dirReset.replace('{dir}', modelsStore.modelsDir),
      tModels.toastHub,
      'info',
      2500
    );
  }
  const autoStartLocal = $derived(
    (settingsStore.localLlm as { autoStartLocal?: boolean }).autoStartLocal !== false,
  );
  function toggleAutoStart() {
    (settingsStore.localLlm as { autoStartLocal?: boolean }).autoStartLocal = !autoStartLocal;
    settingsStore.save();
  }
  let isRefreshingLocal = $state(false);
  async function handleRefreshLocal() {
    if (isRefreshingLocal) return;
    isRefreshingLocal = true;
    try {
      await modelsStore.refreshModels();
      await modelsStore.refreshStatus();
      syncServerState();
      const n = modelsStore.models.length;
      sow_toast(
        tModels.refreshDone.replace('{n}', String(n)),
        tModels.toastHub,
        'success',
        2500
      );
    } finally {
      isRefreshingLocal = false;
    }
  }
  async function handleOpenDirectory() {
    try {
      const opened = await openModelsDir(modelsDirectory);
      if (!opened) {
        sow_toast(tModels.dirShown.replace('{dir}', modelsDirectory), tModels.toastExplorer, 'info', 2500);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sow_toast(tModels.dirOpenFailed.replace('{msg}', msg), tModels.toastExplorer, 'error', 4000);
    }
  }
  function getModelDescription(model: RecommendedModel): string {
    return i18n.currentLanguage === 'ru'
      ? (model.description_ru || model.description_en)
      : (model.description_en || model.description_ru);
  }
  let clampedDescriptions = $state<Record<string, boolean>>({});
  let expandedDescriptions = $state<Record<string, boolean>>({});

  function toggleDescExpanded(id: string) {
    expandedDescriptions[id] = !expandedDescriptions[id];
  }

  function measureClamp(node: HTMLElement, params: { id: string; text: string }) {
    let currentId = params.id;
    let frame: number | undefined;

    function scheduleCheck() {
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        if (expandedDescriptions[currentId] || node.clientHeight === 0) return;
        const isClamped = node.scrollHeight > node.clientHeight + 1;
        if (!!clampedDescriptions[currentId] !== isClamped) {
          clampedDescriptions[currentId] = isClamped;
        }
      });
    }

    const resizeObserver = new ResizeObserver(scheduleCheck);
    resizeObserver.observe(node);
    scheduleCheck();

    return {
      update(newParams: { id: string; text: string }) {
        currentId = newParams.id;
        scheduleCheck();
      },
      destroy() {
        resizeObserver.disconnect();
        if (frame !== undefined) cancelAnimationFrame(frame);
      }
    };
  }
  function openQuantSelector(modelId: string) {
    selectedModelForQuant = modelId;
    isQuantModalOpen = true;
  }
  function openModelInfo(modelId: string) {
    selectedModelForInfo = modelId;
    isInfoModalOpen = true;
  }
</script>
<div class="flex-1 h-full overflow-hidden flex flex-col select-none text-[var(--text-primary)]">
  <div class="p-5 border-b border-[var(--glass-border)] bg-black/15 flex items-center justify-between shrink-0 backdrop-blur-md">
    <div class="min-w-0">
      <h1 class="text-xl font-black tracking-tight text-white flex items-center gap-2">
        <Cpu class="w-5 h-5 text-[var(--accent)] shrink-0" />
        <span class="truncate">{tModels.title}</span>
      </h1>
      <p class="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
        <span>{tModels.subtitle}</span>
      </p>
    </div>
  </div>
  <div class="flex-1 overflow-y-auto min-h-0 sow-scroll">
  <div class="p-6 flex flex-col gap-5">
  <div class="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-center gap-2.5 min-w-0">
      <div class="min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <span role="status" class="rounded-[var(--ui-radius-sm)] px-2 py-1 bg-[color-mix(in_srgb,currentColor_10%,transparent)] text-xs font-bold {isServerRunning ? 'text-emerald-300' : modelsStore.serverStatus.status === 'starting' ? 'text-amber-300' : modelsStore.serverStatus.status === 'error' ? 'text-rose-300' : 'text-white/50'}">
            {isServerRunning
              ? tModels.engineOnline.replace('{port}', String(serverPort))
              : modelsStore.serverStatus.status === 'starting'
                ? (serverStage
                    ? tModels.engineStartingStage.replace('{stage}', serverProgress ? `${serverStage} ${serverProgress}` : serverStage)
                    : tModels.engineStarting)
                : modelsStore.serverStatus.status === 'error'
                  ? tModels.engineError
                  : tModels.engineStopped}
          </span>
          {#if activeModelInVram}
            <span class="text-[11px] font-mono text-white/75 truncate max-w-[220px]" use:tooltip={{ text: totalLayers > 0 ? tModels.offloadedTitle.replace('{off}', String(vramLayersOffloaded)).replace('{total}', String(totalLayers)) : '', position: 'top' }}>{activeModelInVram}</span>
            <span class="text-[11px] font-mono text-white/40">{totalLayers > 0 ? `${vramLayersOffloaded}/${totalLayers}` : ''}</span>
          {/if}
        </div>
        {#if !modelsStore.isEngineInstalled}
          <p class="text-[11px] text-rose-300/90 mt-0.5">
            {i18n.t.settings.llm.engine.notInstalled.replace('{key}', modelsStore.engineKey)}
          </p>
        {:else if serverError}
          <p class="text-[11px] text-rose-300/80 font-mono truncate mt-0.5" use:tooltip={{ text: serverError, position: 'top' }}>{serverError}</p>
        {:else if lastBenchmark}
          <button
            type="button"
            onclick={() => (activeTab = 'benchmark')}
            class="text-[11px] font-mono truncate mt-0.5 flex items-center gap-1.5 flex-wrap cursor-pointer hover:opacity-80 transition-opacity"
          >
            <span class="text-white/40">{tModels.benchLabel}</span>
            <span class="text-white/90 font-bold">{lastBenchmark.fileName}</span>
            <span class="text-sky-400 font-bold">PP {lastBenchmark.ppS.toFixed(1)} t/s</span>
            <span class="text-emerald-400 font-bold">TG {lastBenchmark.tgS.toFixed(1)} t/s</span>
            <span class="text-white/30 text-[10px]">({new Date(lastBenchmark.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})</span>
          </button>
        {:else}
          <p class="text-[11px] text-white/35 mt-0.5">{tModels.loadHint}</p>
        {/if}
      </div>
    </div>
    <div class="flex items-center gap-3 shrink-0 self-start sm:self-center" use:tooltip={{ text: tModels.autoStartTitle, position: 'top' }}>
      <div class="flex items-center gap-2.5 shrink-0">
        <SowSwitch
          checked={autoStartLocal}
          onchange={(v) => {
            (settingsStore.localLlm as { autoStartLocal?: boolean }).autoStartLocal = v;
            settingsStore.save();
          }}
          ariaLabel={tModels.autoStart}
        />
        <button
          type="button"
          onclick={toggleAutoStart}
          class="text-xs font-semibold text-white/70 hover:text-white transition-colors cursor-pointer"
        >
          {tModels.autoStart}
        </button>
      </div>
      <button
        onclick={() => (activeTab = 'benchmark')}
        disabled={!modelsStore.isEngineInstalled}
        aria-pressed={activeTab === 'benchmark'}
        class="px-4 py-2 rounded-xl font-semibold text-xs flex items-center gap-2 cursor-pointer shrink-0 transition-all disabled:opacity-40 disabled:cursor-not-allowed
               {activeTab === 'benchmark'
                 ? 'bg-sky-500/25 text-white border border-sky-400/40 shadow-md shadow-sky-500/20'
                 : 'bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white/80'}"
        use:tooltip={{ text: modelsStore.isEngineInstalled ? tModels.benchBtnTitle : i18n.t.settings.llm.engine.notInstalled.replace('{key}', modelsStore.engineKey), position: 'top' }}
      >
        <Gauge class="w-4 h-4 {activeTab === 'benchmark' ? 'text-sky-300' : 'text-white/60'}" />
        <span>{tModels.benchBtn}</span>
      </button>
    </div>
  </div>
  {#if activeDownload}
    <div
      class="p-4 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-glow)] flex flex-col gap-3 shadow-lg backdrop-blur-md"
      transition:slide={{ duration: 250, easing: cubicOut }}
    >
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-glow)] flex items-center justify-center text-[var(--accent-bright)] shrink-0">
            <Download class="w-5 h-5" />
          </div>
          <div class="flex flex-col">
            <div class="flex items-center gap-2">
              <span class="text-xs font-bold text-white">{tModels.downloadingLabel}</span>
              <span class="font-mono text-xs text-[var(--accent-bright)] font-bold">{activeDownload.fileName}</span>
            </div>
            <span class="text-[11px] font-mono text-white/60">{activeDownload.statusText}</span>
          </div>
        </div>
        <div class="flex items-center gap-3 self-end sm:self-center">
          <span class="font-mono text-base font-black text-[var(--accent-bright)]">{activeDownload.percent}%</span>
          <button
            onclick={cancelDownload}
            class="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
          >
            <Square class="w-3 h-3 fill-current" />
            <span>{tModels.cancelBtn}</span>
          </button>
        </div>
      </div>
      <div class="w-full bg-black/50 rounded-full h-2.5 overflow-hidden p-0.5 border border-white/5">
        <div
          class="h-full rounded-full transition-all duration-200"
          style="width: {activeDownload.percent}%; background: linear-gradient(90deg, var(--accent), var(--accent-bright)); box-shadow: 0 0 12px var(--accent-glow);"
        ></div>
      </div>
    </div>
  {/if}
  {#if contentPack && !contentPack.installed}
    <div class="px-4 py-3 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex flex-col gap-2">
      <div class="flex items-center gap-3">
        <div class="min-w-0 flex-1">
          <div class="text-xs font-bold text-white/90">{tPack.title}</div>
          <p class="text-[11px] text-white/45 mt-0.5">{tPack.missing.replace('{n}', String(contentPack.missing.length))}</p>
        </div>
        {#if !packProgress}
          <button
            onclick={startPackDownload}
            disabled={packBusy}
            class="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white/85 transition-all cursor-pointer active:scale-95 disabled:opacity-50 shrink-0"
          >
            <span>{tPack.downloadBtn}</span>
          </button>
        {/if}
      </div>
      {#if packProgress}
        <div class="flex items-center gap-2.5">
          <span class="text-[11px] text-white/50 shrink-0">{packStageLabel(packProgress.stage)}</span>
          <div class="flex-1 h-1 rounded-full bg-white/10 overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-200"
              style="width: {packProgress.percent}%; background: linear-gradient(90deg, var(--accent), var(--accent-bright));"
            ></div>
          </div>
          <span class="font-mono text-[11px] text-white/60 shrink-0">{packProgress.percent}%</span>
          <button
            onclick={cancelPackDownload}
            class="text-[11px] font-semibold text-white/40 hover:text-white/80 transition-colors cursor-pointer shrink-0"
          >
            <span>{tPack.cancelBtn}</span>
          </button>
        </div>
      {/if}
      {#if packError}
        <p class="text-[11px] text-rose-300/80 font-mono break-words">{packError}</p>
      {/if}
    </div>
  {/if}
  <div class="w-full flex items-center gap-2 border-b border-white/10 pb-3 pt-1 overflow-x-auto">
    <div class="inline-flex p-1.5 rounded-2xl bg-black/40 border border-white/10 backdrop-blur-md gap-1.5 overflow-x-auto">
      <button
        onclick={() => (activeTab = 'local')}
        use:tooltip={{ text: tModels.tabLocalTitle, position: 'top' }}
        class="px-4 py-2 rounded-xl text-left flex items-center gap-2.5 transition-all cursor-pointer select-none shrink-0
               {activeTab === 'local'
                 ? 'bg-sky-500/25 text-white border border-sky-400/40 shadow-md shadow-sky-500/20'
                 : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}"
      >
        <div class="w-7 h-7 rounded-lg flex items-center justify-center {activeTab === 'local' ? 'bg-sky-400/25 text-sky-300' : 'bg-white/5 text-white/50'}">
          <Folder class="w-4 h-4" />
        </div>
        <div class="leading-tight pr-1">
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-bold">{tModels.tabLocalLabel}</span>
            <span class="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold {activeTab === 'local' ? 'bg-sky-400/30 text-sky-200' : 'bg-white/10 text-white/60'}">{localModels.length}</span>
          </div>
          <span class="block text-[10px] font-normal opacity-60">{tModels.tabLocalSub}</span>
        </div>
      </button>
      <button
        onclick={() => { activeTab = 'recommended'; fetchRecommended(); }}
        use:tooltip={{ text: tModels.tabRecTitle, position: 'top' }}
        class="px-4 py-2 rounded-xl text-left flex items-center gap-2.5 transition-all cursor-pointer select-none shrink-0
               {activeTab === 'recommended'
                 ? 'bg-amber-500/25 text-white border border-amber-400/40 shadow-md shadow-amber-500/20'
                 : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}"
      >
        <div class="w-7 h-7 rounded-lg flex items-center justify-center {activeTab === 'recommended' ? 'bg-amber-400/25 text-amber-300' : 'bg-white/5 text-white/50'}">
          <Star class="w-4 h-4" />
        </div>
        <div class="leading-tight pr-1">
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-bold">{tModels.tabRecLabel}</span>
            <span class="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold {activeTab === 'recommended' ? 'bg-amber-400/30 text-amber-200' : 'bg-white/10 text-white/60'}">{recommendedModels.length}</span>
          </div>
          <span class="block text-[10px] font-normal opacity-60">{tModels.tabRecSub}</span>
        </div>
      </button>
      <button
        onclick={() => { activeTab = 'popular'; fetchPopular(); }}
        use:tooltip={{ text: tModels.tabPopTitle, position: 'top' }}
        class="px-4 py-2 rounded-xl text-left flex items-center gap-2.5 transition-all cursor-pointer select-none shrink-0
               {activeTab === 'popular'
                 ? 'bg-orange-500/25 text-white border border-orange-400/40 shadow-md shadow-orange-500/20'
                 : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}"
      >
        <div class="w-7 h-7 rounded-lg flex items-center justify-center {activeTab === 'popular' ? 'bg-orange-400/25 text-orange-300' : 'bg-white/5 text-white/50'}">
          <Flame class="w-4 h-4" />
        </div>
        <div class="leading-tight pr-1">
          <span class="block text-xs font-bold">{tModels.tabPopLabel}</span>
          <span class="block text-[10px] font-normal opacity-60">{tModels.hfSub}</span>
        </div>
      </button>
      <button
        onclick={() => { activeTab = 'search'; if (searchResults.length === 0) executeSearch(); }}
        use:tooltip={{ text: tModels.tabSearchTitle, position: 'top' }}
        class="px-4 py-2 rounded-xl text-left flex items-center gap-2.5 transition-all cursor-pointer select-none shrink-0
               {activeTab === 'search'
                 ? 'bg-emerald-500/25 text-white border border-emerald-400/40 shadow-md shadow-emerald-500/20'
                 : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}"
      >
        <div class="w-7 h-7 rounded-lg flex items-center justify-center {activeTab === 'search' ? 'bg-emerald-400/25 text-emerald-300' : 'bg-white/5 text-white/50'}">
          <Search class="w-4 h-4" />
        </div>
        <div class="leading-tight pr-1">
          <span class="block text-xs font-bold">{tModels.tabSearchLabel}</span>
          <span class="block text-[10px] font-normal opacity-60">{tModels.hfSub}</span>
        </div>
      </button>
      <button
        onclick={() => (activeTab = 'favorites')}
        use:tooltip={{ text: tModels.tabFavTitle, position: 'top' }}
        class="px-4 py-2 rounded-xl text-left flex items-center gap-2.5 transition-all cursor-pointer select-none shrink-0
               {activeTab === 'favorites'
                 ? 'bg-rose-500/25 text-white border border-rose-400/40 shadow-md shadow-rose-500/20'
                 : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}"
      >
        <div class="w-7 h-7 rounded-lg flex items-center justify-center {activeTab === 'favorites' ? 'bg-rose-400/25 text-rose-300' : 'bg-white/5 text-white/50'}">
          <Heart class="w-4 h-4" />
        </div>
        <div class="leading-tight pr-1">
          <div class="flex items-center gap-1.5">
            <span class="block text-xs font-bold">{tModels.tabFavLabel}</span>
            <span class="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold {activeTab === 'favorites' ? 'bg-rose-400/30 text-rose-200' : 'bg-white/10 text-white/60'}">{favoriteList.length}</span>
          </div>
          <span class="block text-[10px] font-normal opacity-60">{tModels.tabFavSub}</span>
        </div>
      </button>
    </div>
  </div>
  {#if activeTab === 'local'}
    <div class="flex flex-col gap-5" transition:fade={{ duration: 150 }}>
      <div class="glass-card rounded-2xl p-4 border border-[var(--glass-border)] flex flex-col gap-3">
        <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="flex flex-col min-w-0">
              <span class="text-xs font-bold text-white uppercase tracking-wider">{tModels.dirTitle}</span>
              <span class="text-xs text-white/60 font-mono truncate max-w-md" use:tooltip={{ text: modelsDirectory, position: 'top' }}>{modelsDirectory}</span>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            <button
              onclick={handleOpenDirectory}
              class="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
              use:tooltip={{ text: tModels.openTitle, position: 'top' }}
            >
              <FolderOpen class="w-3.5 h-3.5 text-white/60" />
              <span>{tModels.openBtn}</span>
            </button>
            <button
              onclick={handleChangeDirectory}
              class="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
              use:tooltip={{ text: tModels.changeDirBtn, position: 'top' }}
            >
              <Folder class="w-3.5 h-3.5 text-white/60" />
              <span>{tModels.changeDirBtn}</span>
            </button>
            <button
              onclick={handleResetDirectory}
              disabled={modelsStore.isDefaultDir}
              class="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              use:tooltip={{ text: modelsStore.isDefaultDir ? tModels.alreadyDefaultDir : tModels.resetDirTitle, position: 'top' }}
            >
              <RotateCcw class="w-3.5 h-3.5 text-white/60" />
              <span>{tModels.resetDirBtn}</span>
            </button>
            <button
              onclick={handleRefreshLocal}
              disabled={isRefreshingLocal}
              class="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              use:tooltip={{ text: tModels.refreshTitle, position: 'top' }}
            >
              <RefreshCw class="w-3.5 h-3.5 text-white/60 {isRefreshingLocal ? 'animate-spin' : ''}" />
              <span>{tModels.refreshBtn}</span>
            </button>
          </div>
        </div>
        {#if localModels.length > 0}
          <SowSearch bind:value={localQuery} placeholder={tModels.filterPh} class="w-full" />
        {/if}
      </div>
      {#if localModels.length === 0}
        <div class="glass-card rounded-2xl p-12 border border-[var(--glass-border)] flex flex-col items-center justify-center text-center gap-3">
          <Folder class="w-12 h-12 text-white/20" />
          <h3 class="text-base font-bold text-white">{tModels.emptyTitle}</h3>
          <p class="text-xs text-white/50 max-w-md">
            {tModels.emptyDesc}
          </p>
          <div class="flex items-center gap-3 mt-2">
            <button
              onclick={() => { activeTab = 'recommended'; fetchRecommended(); }}
              class="px-4 py-2 rounded-xl bg-[var(--accent-soft)] hover:brightness-110 text-[var(--accent-bright)] border border-[var(--accent-glow)] text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Star class="w-3.5 h-3.5" />
              <span>{tModels.recBtn}</span>
            </button>
            <button
              onclick={() => { activeTab = 'search'; executeSearch(); }}
              class="px-4 py-2 rounded-xl glass-button-primary text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Search class="w-3.5 h-3.5" />
              <span>{tModels.searchBtn}</span>
            </button>
          </div>
        </div>
      {:else if filteredLocalModels.length === 0}
        <div class="glass-card rounded-2xl p-10 border border-[var(--glass-border)] flex flex-col items-center justify-center text-center gap-2">
          <Search class="w-8 h-8 text-white/20" />
          <p class="text-xs text-white/50">{tModels.filterEmpty}</p>
        </div>
      {:else}
        <div class="flex flex-col gap-2">
          {#each filteredLocalModels as model}
            <div class="glass-card sow-list-card rounded-xl px-3.5 py-3 flex items-center gap-3 border border-[var(--glass-border)] hover:border-white/20 transition-colors" class:running-model={model.isLoaded}>
              <div class="flex flex-col min-w-0 flex-1">
                <div class="flex items-center gap-2 min-w-0">
                  <button
                    onclick={() => openModelInfo(model.fileName)}
                    class="text-[13px] font-bold text-white hover:text-white/80 transition-colors truncate text-left cursor-pointer min-w-0"
                    use:tooltip={{ text: tModels.cardInfoTitle, position: 'top' }}
                  >
                    <span class="truncate">{model.name}</span>
                  </button>
                  {#if model.isActive}
                    <span
                      class="shrink-0 inline-flex items-center"
                      use:tooltip={{ text: tModels.chatBadge, position: 'top' }}
                      role="img"
                      aria-label={tModels.chatBadge}
                    >
                      <Star class="w-4 h-4 text-amber-400 fill-amber-400 drop-shadow-[0_0_4px_rgba(251,191,36,0.5)]" />
                    </span>
                  {/if}
                </div>
                <span class="font-mono text-[11px] text-white/40 truncate mt-0.5" use:tooltip={{ text: model.fileName, position: 'top' }}>{model.fileName}</span>
                <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 font-mono text-[10px] text-white/40 min-w-0" use:tooltip={{ text: [model.sizeFormatted, model.quantization, model.gguf?.architecture, model.gguf?.contextLength ? tModels.ggufContext.replace('{n}', String(model.gguf.contextLength)) : '', model.gguf?.blockCount ? tModels.ggufLayers.replace('{n}', String(model.gguf.blockCount)) : '', tModels.vramEstimate.replace('{v}', String(model.estimatedVramGb))].filter(Boolean).join(' / '), position: 'top' }}>
                  <span>{model.sizeFormatted}</span>
                  <span>{model.quantization}</span>
                  {#if model.gguf?.architecture}<span>{model.gguf.architecture}</span>{/if}
                  {#if model.gguf?.contextLength}<span>{tModels.ggufContext.replace('{n}', String(model.gguf.contextLength))}</span>{/if}
                  {#if model.gguf?.blockCount}<span>{tModels.ggufLayers.replace('{n}', String(model.gguf.blockCount))}</span>{/if}
                  <span>{tModels.vramEstimate.replace('{v}', String(model.estimatedVramGb))}</span>
                </div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button
                  onclick={() => handleDeleteModel(model)}
                  class="p-2 rounded-lg bg-transparent hover:bg-rose-500/20 text-white/30 hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                  use:tooltip={{ text: tModels.deleteBtnTitle, position: 'top' }}
                >
                  <Trash2 class="w-4 h-4" />
                </button>
                {#if !model.isActive}
                  <button
                    onclick={() => setActiveChatModel(model)}
                    class="px-3 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-white/80 border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
                    use:tooltip={{ text: tModels.setDefaultTitle, position: 'top' }}
                  >
                    <span>{tModels.setDefaultBtn}</span>
                  </button>
                {/if}
                <button
                  onclick={() => toggleModelVram(model)}
                  disabled={!model.isLoaded && !modelsStore.isEngineInstalled}
                  class="px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 whitespace-nowrap
                         {model.isLoaded
                           ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40'
                           : 'glass-button-primary'}"
                >
                  {#if model.isLoaded}
                    <Square class="w-3.5 h-3.5 fill-current" />
                    <span>{tModels.unloadBtn}</span>
                  {:else}
                    <Play class="w-3.5 h-3.5 fill-current" />
                    <span>{tModels.loadBtn}</span>
                  {/if}
                </button>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
  {#if activeTab === 'recommended'}
    <div class="flex flex-col gap-4" transition:fade={{ duration: 150 }}>
      <div class="p-4 rounded-2xl bg-amber-500/[0.08] border border-amber-500/20 flex items-start justify-between gap-4">
        <div class="flex items-start gap-3">
          <Star class="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div class="text-xs leading-relaxed">
            <span class="font-bold text-amber-300">
              {tModels.recBannerTitle}
            </span>
            <p class="text-white/70 mt-0.5">
              {tModels.recBannerDesc}
            </p>
          </div>
        </div>
        <button
          onclick={fetchRecommended}
          disabled={isLoadingRecommended}
          class="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors cursor-pointer shrink-0"
          use:tooltip={{ text: tModels.refreshTitle, position: 'top' }}
        >
          <RefreshCw class="w-4 h-4 {isLoadingRecommended ? 'animate-spin' : ''}" />
        </button>
      </div>
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.06]">
        <div class="flex items-center gap-2 text-xs text-white/70">
          <SlidersHorizontal class="w-4 h-4 text-amber-400 shrink-0" />
          <span class="font-bold text-white">{tModels.sortByLabel}:</span>
        </div>
        <div class="w-full sm:w-80 shrink-0">
          <SowSelect
            bind:value={recommendedSort}
            options={recommendedSortOptions}
          />
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        {#each sortedRecommendedModels as model}
          {@const compat = getCompatibility(model)}
          <div class="glass-card sow-grid-card rounded-2xl p-4.5 border border-[var(--glass-border)] flex flex-col justify-between gap-3.5 hover:border-white/20 transition-colors">
            <div class="flex flex-col gap-2">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <h3 class="text-sm font-bold text-white flex items-center gap-1.5">
                    <span>{model.name}</span>
                  </h3>
                  <span class="text-[11px] text-white/50 font-mono">{model.author}</span>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    onclick={() => toggleFavRecommended(model)}
                    aria-pressed={modelsStore.isFavorite(model.hf_id)}
                    class="p-1.5 rounded-lg border transition-colors cursor-pointer {modelsStore.isFavorite(model.hf_id) ? 'bg-rose-500/20 border-rose-500/40 text-rose-300 hover:bg-rose-500/30' : 'bg-white/5 border-white/10 text-white/50 hover:text-rose-300 hover:bg-rose-500/10'}"
                    use:tooltip={{ text: modelsStore.isFavorite(model.hf_id) ? tModels.favRemoveTitle : tModels.favAddTitle, position: 'top' }}
                  >
                    <Heart class="w-3.5 h-3.5 {modelsStore.isFavorite(model.hf_id) ? 'fill-current' : ''}" />
                  </button>
                  <a
                    href={`https://huggingface.co/${model.hf_id}`}
                    target="_blank"
                    rel="noreferrer"
                    onclick={(e) => {
                      e.preventDefault();
                      void openInBrowser(`https://huggingface.co/${model.hf_id}`);
                    }}
                    class="p-1.5 rounded-lg bg-white/5 hover:bg-amber-500/20 text-white/50 hover:text-amber-300 border border-white/10 transition-colors"
                    use:tooltip={{ text: tModels.hfOpenTitle, position: 'top' }}
                  >
                    <ExternalLink class="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
              <div class="px-2.5 py-1 rounded-lg text-xs font-semibold border flex items-center gap-1.5
                          {compat.status === 'ok' 
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' 
                            : compat.status === 'warn' 
                              ? 'bg-amber-500/10 border-amber-500/30 text-amber-300' 
                              : 'bg-rose-500/10 border-rose-500/30 text-rose-400'}">
                <span>{compat.text}</span>
              </div>
              {#if getModelDescription(model)}
                {@const desc = getModelDescription(model)}
                {@const isExpanded = !!expandedDescriptions[model.hf_id]}
                {@const isClamped = !!clampedDescriptions[model.hf_id]}
                <div class="flex flex-col">
                  <p
                    use:measureClamp={{ id: model.hf_id, text: desc }}
                    class="text-xs text-white/70 leading-relaxed overflow-hidden"
                    style={isExpanded
                      ? ''
                      : 'display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden;'}
                  >
                    {desc}
                  </p>
                  {#if isClamped}
                    <button
                      type="button"
                      onclick={() => toggleDescExpanded(model.hf_id)}
                      class="mt-1 self-start inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300 transition-colors cursor-pointer select-none"
                    >
                      <span>{isExpanded ? tModels.collapseDesc : tModels.expandDesc}</span>
                      <ChevronDown class="w-3 h-3 transition-transform duration-200 {isExpanded ? 'rotate-180' : ''}" />
                    </button>
                  {/if}
                </div>
              {/if}
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-white/5 gap-2 flex-wrap">
              <div class="flex items-center gap-2 text-[11px] font-mono text-white/50 flex-wrap">
                <span class="text-sky-400 flex items-center gap-1 font-semibold" use:tooltip={{ text: tModels.downloadsTooltip, position: 'top' }}><Download class="w-3 h-3" />{model.downloads.toLocaleString()}</span>
                {#if model.likes}
                  <span class="text-rose-400 flex items-center gap-1 font-semibold" use:tooltip={{ text: tModels.likesTooltip, position: 'top' }}><Heart class="w-3 h-3 fill-current" />{model.likes.toLocaleString()}</span>
                {/if}
                <span class="px-1.5 py-0.5 rounded bg-white/5 text-white/70 border border-white/10 font-bold">{model.optimal_quant}</span>
              </div>
              <div class="flex items-center gap-2">
                <button
                  onclick={() => openModelInfo(model.hf_id)}
                  class="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 border border-white/10 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Info class="w-3.5 h-3.5" />
                </button>
                <button
                  onclick={() => openQuantSelector(model.hf_id)}
                  class="px-3.5 py-1.5 rounded-xl bg-[var(--accent-soft)] hover:brightness-110 text-[var(--accent-bright)] border border-[var(--accent-glow)] text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                >
                  <Download class="w-3.5 h-3.5" />
                  <span>{tModels.downloadBtn}</span>
                </button>
              </div>
            </div>
          </div>
        {/each}
      </div>
    </div>
  {/if}
  {#if activeTab === 'popular'}
    <div class="flex flex-col gap-4" transition:fade={{ duration: 150 }}>
      <div class="p-4 rounded-2xl bg-orange-500/[0.08] border border-orange-500/20 flex items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <Flame class="w-5 h-5 text-orange-400 shrink-0" />
          <div class="text-xs">
            <span class="font-bold text-orange-300">
              {tModels.popBannerTitle}
            </span>
            <p class="text-white/60 mt-0.5">
              {tModels.popBannerDesc}
            </p>
          </div>
        </div>
        <button
          onclick={() => { popularModels = []; fetchPopular(); }}
          class="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <RefreshCw class="w-4 h-4 {isLoadingPopular ? 'animate-spin' : ''}" />
        </button>
      </div>
      {#if isLoadingPopular}
        <div class="flex flex-col items-center justify-center py-20 text-white/60 gap-3">
          <Loader2 class="w-8 h-8 animate-spin text-orange-400" />
          <span class="text-xs font-medium">{tModels.popLoading}</span>
        </div>
      {:else}
        <div class="space-y-3">
          {#each popularModels as model}
            <div class="glass-card sow-list-card rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-[var(--glass-border)] hover:border-white/20 transition-colors">
              <div class="flex items-start gap-3 min-w-0">
                <div class="flex flex-col min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-sm font-bold text-white break-all">{model.id}</span>
                  </div>
                  <div class="flex items-center gap-3 text-xs text-white/50 font-mono mt-1 flex-wrap">
                    <span class="text-sky-400 font-bold flex items-center gap-1">
                      <Download class="w-3 h-3" />
                      <span>{(model.downloads ?? 0).toLocaleString()}</span>
                    </span>
                    <span class="text-rose-400 font-bold flex items-center gap-1">
                      <Heart class="w-3 h-3 fill-current" />
                      <span>{(model.likes ?? 0).toLocaleString()}</span>
                    </span>
                    <span class="truncate">{model.author}</span>
                  </div>
                </div>
              </div>
              <div class="flex items-center gap-2 self-end sm:self-center shrink-0">
                <button
                  type="button"
                  onclick={() => toggleFavHf(model)}
                  aria-pressed={modelsStore.isFavorite(model.id)}
                  class="px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer {modelsStore.isFavorite(model.id) ? 'bg-rose-500/20 border-rose-500/40 text-rose-300 hover:bg-rose-500/30' : 'bg-white/5 border-white/10 text-white/80 hover:bg-rose-500/10 hover:text-rose-300'}"
                  use:tooltip={{ text: modelsStore.isFavorite(model.id) ? tModels.favRemoveTitle : tModels.favAddTitle, position: 'top' }}
                >
                  <Heart class="w-3.5 h-3.5 {modelsStore.isFavorite(model.id) ? 'fill-current' : ''}" />
                </button>
                <button
                  onclick={() => openModelInfo(model.id)}
                  class="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 border border-white/10 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Info class="w-3.5 h-3.5" />
                </button>
                <a
                  href={`https://huggingface.co/${model.id}`}
                  target="_blank"
                  rel="noreferrer"
                  onclick={(e) => {
                    e.preventDefault();
                    void openInBrowser(`https://huggingface.co/${model.id}`);
                  }}
                  class="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-medium flex items-center gap-1.5 border border-white/10 transition-colors"
                >
                  <ExternalLink class="w-3.5 h-3.5" />
                  <span>HF</span>
                </a>
                <button
                  onclick={() => openQuantSelector(model.id)}
                  class="px-4 py-2 rounded-xl bg-[var(--accent-soft)] hover:brightness-110 text-[var(--accent-bright)] border border-[var(--accent-glow)] text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                >
                  <Download class="w-3.5 h-3.5" />
                  <span>{tModels.downloadBtn}</span>
                </button>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
  {#if activeTab === 'search'}
    <div class="flex flex-col gap-4" transition:fade={{ duration: 150 }}>
      <div class="glass-card rounded-2xl p-4 border border-[var(--glass-border)] flex flex-col gap-3">
        <form
          onsubmit={(e) => { e.preventDefault(); executeSearch(); }}
          class="flex items-center gap-2"
        >
          <SowSearch bind:value={searchQuery} placeholder={tModels.searchPh} class="flex-1" />
          <button
            type="submit"
            disabled={isSearching}
            class="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-2 transition-all shadow-md active:scale-95 cursor-pointer shrink-0"
          >
            {#if isSearching}
              <Loader2 class="w-3.5 h-3.5 animate-spin" />
              <span>{tModels.searchingBtn}</span>
            {:else}
              <Search class="w-3.5 h-3.5" />
              <span>{tModels.searchBtnLabel}</span>
            {/if}
          </button>
        </form>
        <div class="flex items-center gap-2 overflow-x-auto pt-1">
          <button
            type="button"
            onclick={() => executeSearch('all')}
            class="px-3 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer shrink-0
                   {searchFilter === 'all' ? 'bg-sky-500/20 text-sky-300 border-sky-500/40' : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10'}"
          >
            {tModels.filterAll}
          </button>
          <button
            type="button"
            onclick={() => executeSearch('7b')}
            class="px-3 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer shrink-0
                   {searchFilter === '7b' ? 'bg-sky-500/20 text-sky-300 border-sky-500/40' : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10'}"
          >
            {tModels.filter7b}
          </button>
          <button
            type="button"
            onclick={() => executeSearch('12b')}
            class="px-3 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer shrink-0
                   {searchFilter === '12b' ? 'bg-sky-500/20 text-sky-300 border-sky-500/40' : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10'}"
          >
            {tModels.filter12b}
          </button>
          <button
            type="button"
            onclick={() => executeSearch('small')}
            class="px-3 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer shrink-0
                   {searchFilter === 'small' ? 'bg-sky-500/20 text-sky-300 border-sky-500/40' : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10'}"
          >
            {tModels.filterSmall}
          </button>
          <button
            type="button"
            onclick={() => executeSearch('rp')}
            class="px-3 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer shrink-0
                   {searchFilter === 'rp' ? 'bg-sky-500/20 text-sky-300 border-sky-500/40' : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10'}"
          >
            {tModels.filterRp}
          </button>
          <button
            type="button"
            onclick={() => executeSearch('code')}
            class="px-3 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer shrink-0
                   {searchFilter === 'code' ? 'bg-sky-500/20 text-sky-300 border-sky-500/40' : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10'}"
          >
            {tModels.filterCode}
          </button>
        </div>
      </div>
      {#if isSearching}
        <div class="flex flex-col items-center justify-center py-20 text-white/60 gap-3">
          <Loader2 class="w-8 h-8 animate-spin text-sky-400" />
          <span class="text-xs font-medium">{tModels.searchLoading}</span>
        </div>
      {:else if searchResults.length === 0}
        <div class="glass-card rounded-2xl p-12 border border-[var(--glass-border)] flex flex-col items-center justify-center text-center gap-2">
          <Search class="w-10 h-10 text-white/20" />
          <h3 class="text-sm font-bold text-white">{tModels.searchEmptyTitle}</h3>
          <p class="text-xs text-white/50">{tModels.searchEmptyDesc}</p>
        </div>
      {:else}
        <div class="flex items-center gap-2 text-xs text-white/50 px-1">
          <Search class="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>{tModels.foundCount.replace('{n}', String(searchResults.length))}</span>
        </div>
        <div class="space-y-3">
          {#each searchResults as model}
            <div class="glass-card sow-list-card rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-[var(--glass-border)] hover:border-white/20 transition-colors">
              <div class="flex items-start gap-3 min-w-0">
                <div class="flex flex-col min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-sm font-bold text-white break-all">{model.id}</span>
                  </div>
                  <div class="flex items-center gap-3 text-xs text-white/50 font-mono mt-1 flex-wrap">
                    <span class="text-sky-400 font-bold flex items-center gap-1">
                      <Download class="w-3 h-3" />
                      <span>{(model.downloads ?? 0).toLocaleString()}</span>
                    </span>
                    <span class="text-rose-400 font-bold flex items-center gap-1">
                      <Heart class="w-3 h-3 fill-current" />
                      <span>{(model.likes ?? 0).toLocaleString()}</span>
                    </span>
                    <span class="truncate">{model.author}</span>
                  </div>
                </div>
              </div>
              <div class="flex items-center gap-2 self-end sm:self-center shrink-0">
                <button
                  type="button"
                  onclick={() => toggleFavHf(model)}
                  aria-pressed={modelsStore.isFavorite(model.id)}
                  class="px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer {modelsStore.isFavorite(model.id) ? 'bg-rose-500/20 border-rose-500/40 text-rose-300 hover:bg-rose-500/30' : 'bg-white/5 border-white/10 text-white/80 hover:bg-rose-500/10 hover:text-rose-300'}"
                  use:tooltip={{ text: modelsStore.isFavorite(model.id) ? tModels.favRemoveTitle : tModels.favAddTitle, position: 'top' }}
                >
                  <Heart class="w-3.5 h-3.5 {modelsStore.isFavorite(model.id) ? 'fill-current' : ''}" />
                </button>
                <button
                  onclick={() => openModelInfo(model.id)}
                  class="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 border border-white/10 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Info class="w-3.5 h-3.5" />
                </button>
                <a
                  href={`https://huggingface.co/${model.id}`}
                  target="_blank"
                  rel="noreferrer"
                  onclick={(e) => {
                    e.preventDefault();
                    void openInBrowser(`https://huggingface.co/${model.id}`);
                  }}
                  class="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-medium flex items-center gap-1.5 border border-white/10 transition-colors"
                >
                  <ExternalLink class="w-3.5 h-3.5" />
                  <span>HF</span>
                </a>
                <button
                  onclick={() => openQuantSelector(model.id)}
                  class="px-4 py-2 rounded-xl bg-[var(--accent-soft)] hover:brightness-110 text-[var(--accent-bright)] border border-[var(--accent-glow)] text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                >
                  <Download class="w-3.5 h-3.5" />
                  <span>{tModels.downloadBtn}</span>
                </button>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
  {#if activeTab === 'favorites'}
    <div class="flex flex-col gap-4" transition:fade={{ duration: 150 }}>
      <div class="p-4 rounded-2xl bg-rose-500/[0.08] border border-rose-500/20 flex items-center gap-3">
        <Heart class="w-5 h-5 text-rose-400 shrink-0 fill-current" />
        <div class="text-xs">
          <span class="font-bold text-rose-300">{tModels.tabFavTitle}</span>
          <p class="text-white/60 mt-0.5">{tModels.favEmptyDesc}</p>
        </div>
      </div>
      {#if favoriteList.length === 0}
        <div class="glass-card rounded-2xl p-12 border border-[var(--glass-border)] flex flex-col items-center justify-center text-center gap-2">
          <Heart class="w-10 h-10 text-white/20" />
          <h3 class="text-sm font-bold text-white">{tModels.favEmptyTitle}</h3>
          <p class="text-xs text-white/50 max-w-md">{tModels.favEmptyDesc}</p>
          <div class="flex items-center gap-2 mt-2 flex-wrap justify-center">
            <button
              type="button"
              onclick={() => { activeTab = 'recommended'; fetchRecommended(); }}
              class="px-4 py-2 rounded-xl bg-[var(--accent-soft)] hover:brightness-110 text-[var(--accent-bright)] border border-[var(--accent-glow)] text-xs font-bold transition-all cursor-pointer"
            >
              {tModels.favBrowseRec}
            </button>
            <button
              type="button"
              onclick={() => { activeTab = 'search'; if (searchResults.length === 0) executeSearch(); }}
              class="px-4 py-2 rounded-xl bg-[var(--accent-soft)] hover:brightness-110 text-[var(--accent-bright)] border border-[var(--accent-glow)] text-xs font-bold transition-all cursor-pointer"
            >
              {tModels.favBrowseSearch}
            </button>
          </div>
        </div>
      {:else}
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          {#each favoriteList as fav (fav.hf_id)}
            {@const downloaded = downloadedFavIds.has(fav.hf_id)}
            <div class="glass-card sow-grid-card rounded-2xl p-4 border border-[var(--glass-border)] flex flex-col justify-between gap-3 hover:border-rose-500/30 transition-colors">
              <div class="flex flex-col gap-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h3 class="text-sm font-bold text-white truncate">{fav.name}</h3>
                    <span class="text-[11px] text-white/50 font-mono">{fav.author}</span>
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onclick={() => { modelsStore.removeFavorite(fav.hf_id); sow_toast(tModels.favRemoved, tModels.toastHub, 'info', 2000); }}
                      class="p-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 hover:bg-rose-500/30 transition-colors cursor-pointer"
                      use:tooltip={{ text: tModels.favRemoveTitle, position: 'top' }}
                    >
                      <Heart class="w-3.5 h-3.5 fill-current" />
                    </button>
                    <a
                      href={`https://huggingface.co/${fav.hf_id}`}
                      target="_blank"
                      rel="noreferrer"
                      onclick={(e) => {
                        e.preventDefault();
                        void openInBrowser(`https://huggingface.co/${fav.hf_id}`);
                      }}
                      class="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/50 hover:text-white border border-white/10 transition-colors"
                      use:tooltip={{ text: tModels.hfOpenTitle, position: 'top' }}
                    >
                      <ExternalLink class="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
                {#if downloaded}
                  <span class="self-start px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-bold text-emerald-300">{tModels.favDownloadedBadge}</span>
                {/if}
                {#if fav.optimal_quant}
                  <span class="self-start px-1.5 py-0.5 rounded bg-white/5 text-white/70 border border-white/10 text-[11px] font-mono font-bold">{fav.optimal_quant}</span>
                {/if}
                <div class="flex items-center gap-2 text-[11px] font-mono text-white/50">
                  <span class="text-sky-400 flex items-center gap-1 font-semibold"><Download class="w-3 h-3" />{(fav.downloads ?? 0).toLocaleString()}</span>
                  {#if fav.likes}
                    <span class="text-rose-400 flex items-center gap-1 font-semibold"><Heart class="w-3 h-3 fill-current" />{(fav.likes ?? 0).toLocaleString()}</span>
                  {/if}
                </div>
              </div>
              <div class="flex items-center gap-2 pt-2 border-t border-white/5">
                <button
                  type="button"
                  onclick={() => openModelInfo(fav.hf_id)}
                  class="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 border border-white/10 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Info class="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onclick={() => openQuantSelector(fav.hf_id)}
                  class="flex-1 px-3.5 py-1.5 rounded-xl bg-[var(--accent-soft)] hover:brightness-110 text-[var(--accent-bright)] border border-[var(--accent-glow)] text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                >
                  <Download class="w-3.5 h-3.5" />
                  <span>{tModels.downloadBtn}</span>
                </button>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
  {#if activeTab === 'benchmark'}
    <BenchmarkTab onSaved={loadStoredBenchmark} />
  {/if}
  </div> 
  </div> 
  <QuantSelectorModal
    isOpen={isQuantModalOpen}
    modelId={selectedModelForQuant || ''}
    onClose={() => { isQuantModalOpen = false; selectedModelForQuant = null; }}
    onDownload={(mId, fName, sz) => startDownload(mId, fName, sz)}
  />
  <ModelInfoModal
    isOpen={isInfoModalOpen}
    modelId={selectedModelForInfo || ''}
    onClose={() => { isInfoModalOpen = false; selectedModelForInfo = null; }}
    onDownload={(mId) => openQuantSelector(mId)}
  />
</div>

<style>
  .glass-card.running-model {
    --model-surface: var(--surface-glass-card);
    --model-tint: color-mix(in srgb, var(--success) 68%, var(--accent));
    background:
      radial-gradient(ellipse 52% 145% at 0% 0%, color-mix(in srgb, var(--model-tint) 27%, transparent), transparent 95%),
      linear-gradient(108deg, color-mix(in srgb, var(--success) 14%, transparent), color-mix(in srgb, var(--accent) 12%, transparent) 55%, transparent 98%),
      var(--model-surface);
    border-color: color-mix(in srgb, var(--model-tint) 52%, var(--glass-border));
  }

  .glass-card.running-model:hover {
    --model-surface: var(--surface-glass-hover);
    border-color: var(--model-tint);
  }
</style>
