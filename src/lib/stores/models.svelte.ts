import {
  scanLocalModels,
  startLocalServer,
  stopLocalServer,
  getLocalServerStatus,
  checkLocalServerHealth,
  getEngineStatus,
  probeBackendDevices,
  resolveEngineKey,
  type EngineStatus,
} from '../ipc';
import { genSpeedStore } from './gen-speed.svelte';
import type { LocalGgufModelItem, LocalServerStatus, LocalServerLaunchConfig } from '../types/contracts';
import type { ActiveDownload, FavoriteRemoteModel, HuggingFaceModelItem, RecommendedModel } from '../types/models';
import { cancelHfDownload, type ModelDownloadProgress } from '../ipc';
import { i18n } from '../i18n/translations.svelte';
import { DEFAULT_LLM_SETTINGS, settingsStore } from './settings.svelte';
import { appLogger } from '../utils/logger';
import { invalidateTokenCache } from '../utils/tokens';
import { probeLocalServerProps, resetLocalServerSlotCache, type LocalServerProps } from '../api/local-llama';
import { sow_toast } from './toast.svelte';
const MODELS_DIR_KEY = 'sow_models_dir';
const SELECTED_MODEL_KEY = 'sow_selected_model_id';
const FAVORITES_KEY = 'sow_hf_favorites_v1';
export const DEFAULT_MODELS_DIR = 'assets/local_llm';
const DEFAULT_ENDPOINT_PORT = 48596;
export function resolvePortFromEndpoint(endpoint: string | undefined): number {
  try {
    const parsed = new URL(endpoint || '');
    const port = Number(parsed.port);
    if (Number.isFinite(port) && port > 0) return port;
  } catch {}
  return DEFAULT_ENDPOINT_PORT;
}
function loadModelsDir(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(MODELS_DIR_KEY) || DEFAULT_MODELS_DIR;
    }
  } catch {}
  return DEFAULT_MODELS_DIR;
}
function loadSelectedModelId(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(SELECTED_MODEL_KEY) || '';
    }
  } catch {}
  return '';
}
export function pickLoadedModel(
  models: LocalGgufModelItem[],
  activeModelPath?: string | null,
): LocalGgufModelItem | undefined {
  const flagged = models.find((m) => m.isLoaded);
  if (flagged) return flagged;
  if (activeModelPath) {
    const norm = activeModelPath.replace(/\\/g, '/');
    const base = norm.split('/').pop();
    return models.find(
      (m) => (m.fullPath && m.fullPath.replace(/\\/g, '/') === norm) || (base !== undefined && m.fileName === base),
    );
  }
  return undefined;
}
class ModelsStore {
  models = $state<LocalGgufModelItem[]>([]);
  serverStatus = $state<LocalServerStatus>({
    status: 'stopped',
    port: 48596,
    gpuLayers: 33,
    contextSize: 8192,
  });
  serverProps = $state<LocalServerProps | null>(null);
  selectedModelId = $state<string>(loadSelectedModelId());
  isLoading = $state<boolean>(false);
  favorites = $state<Record<string, FavoriteRemoteModel>>({});
  activeDownload = $state<ActiveDownload | null>(null);
  modelsDir = $state<string>(loadModelsDir());
  engineStatus = $state<Record<string, EngineStatus>>({});
  backendDevices = $state<Record<string, string[]>>({});
  private pollingInterval: ReturnType<typeof setInterval> | null = null;
  private lastWarning: string | null = null;
  private lastServerModelPath: string | null = null;
  constructor() {
    this.loadFavorites();
    this.init();
  }
  private loadFavorites() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(FAVORITES_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        this.favorites = parsed as Record<string, FavoriteRemoteModel>;
      } else if (Array.isArray(parsed)) {
        const map: Record<string, FavoriteRemoteModel> = {};
        for (const f of parsed) {
          if (f?.hf_id) map[f.hf_id] = f;
        }
        this.favorites = map;
      }
    } catch {
      this.favorites = {};
    }
  }
  private saveFavorites() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(this.favorites));
    } catch {}
  }
  isFavorite(hfId: string | null | undefined): boolean {
    if (!hfId) return false;
    return !!this.favorites[hfId];
  }
  removeFavorite(hfId: string) {
    if (!hfId || !this.favorites[hfId]) return false;
    const next = { ...this.favorites };
    delete next[hfId];
    this.favorites = next;
    this.saveFavorites();
    return true;
  }
  toggleFavoriteFromRecommended(model: RecommendedModel): boolean {
    const id = model?.hf_id;
    if (!id) return false;
    if (this.favorites[id]) {
      this.removeFavorite(id);
      return false;
    }
    this.favorites = {
      ...this.favorites,
      [id]: {
        hf_id: id,
        name: model.name,
        author: model.author,
        downloads: model.downloads || 0,
        likes: model.likes,
        optimal_quant: model.optimal_quant,
        description_ru: model.description_ru,
        description_en: model.description_en,
        savedAt: Date.now(),
      },
    };
    this.saveFavorites();
    return true;
  }
  toggleFavoriteFromHfItem(model: HuggingFaceModelItem): boolean {
    const id = model?.id;
    if (!id) return false;
    if (this.favorites[id]) {
      this.removeFavorite(id);
      return false;
    }
    this.favorites = {
      ...this.favorites,
      [id]: {
        hf_id: id,
        name: id,
        author: model.author || id.split('/')[0] || 'Community',
        downloads: model.downloads || 0,
        likes: model.likes,
        savedAt: Date.now(),
      },
    };
    this.saveFavorites();
    return true;
  }
  get favoriteList(): FavoriteRemoteModel[] {
    return Object.values(this.favorites).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  }
  beginDownload(input: { modelId: string; fileName: string; totalBytes: number; statusText?: string }) {
    this.activeDownload = {
      modelId: input.modelId,
      fileName: input.fileName,
      percent: 0,
      downloadedBytes: 0,
      totalBytes: input.totalBytes || 0,
      speedBytesPerSec: 0,
      etaSeconds: 0,
      statusText: input.statusText || '',
      isCancelled: false,
    };
  }
  applyStoreDownloadProgress(p: ModelDownloadProgress) {
    const cur = this.activeDownload;
    if (!cur) return;
    if (p.fileName !== cur.fileName && p.id !== cur.modelId) return;
    cur.percent = p.percent;
    cur.downloadedBytes = p.downloaded;
    cur.totalBytes = p.total;
    cur.speedBytesPerSec = p.speedBps;
    if (p.total > 0 && p.speedBps > 0) {
      cur.etaSeconds = Math.ceil(Math.max(0, p.total - p.downloaded) / p.speedBps);
    }
  }
  finishDownload() {
    this.activeDownload = null;
  }
  async cancelActiveDownload(): Promise<string | null> {
    const cur = this.activeDownload;
    if (!cur) return null;
    cur.isCancelled = true;
    try {
      await cancelHfDownload();
    } catch {}
    this.activeDownload = null;
    return cur.fileName;
  }
  async init() {
    await this.refreshModels();
    await this.refreshStatus();
    await this.refreshEngineStatus();
  }
  get engineKey(): string {
    return resolveEngineKey(settingsStore.localLlm.computeDevice, settingsStore.localLlm.gpuBackend);
  }
  get isEngineInstalled(): boolean {
    const status = this.engineStatus[this.engineKey];
    return status ? status.installed : true;
  }
  get engineMissingFiles(): string[] {
    return this.engineStatus[this.engineKey]?.missing ?? [];
  }
  get selectedBackendDevices(): string[] {
    return this.backendDevices[this.engineKey] ?? [];
  }
  async refreshEngineStatus() {
    try {
      this.engineStatus = await getEngineStatus();
    } catch {
      this.engineStatus = {};
    }
  }
  async refreshBackendDevices(backend?: string) {
    const key = backend || this.engineKey;
    try {
      const devices = await probeBackendDevices(key);
      this.backendDevices = { ...this.backendDevices, [key]: devices };
    } catch {
      this.backendDevices = { ...this.backendDevices, [key]: [] };
    }
  }
  get isDefaultDir(): boolean {
    return !this.modelsDir || this.modelsDir === DEFAULT_MODELS_DIR;
  }
  async refreshModels() {
    this.isLoading = true;
    try {
      const scanned = await scanLocalModels(this.modelsDir);
      this.models = Array.isArray(scanned) ? scanned : [];
      if (this.selectedModelId && !this.models.some((m) => m.id === this.selectedModelId)) {
        this.selectedModelId = '';
      }
      if (!this.selectedModelId && this.models.length > 0) {
        this.selectedModelId = this.models[0].id;
      }
    } catch (err) {
      console.warn('[ModelsStore] Failed to scan models:', err);
      this.models = [];
    } finally {
      this.isLoading = false;
    }
  }
  setSelectedModel(id: string) {    this.selectedModelId = id;
    try {
      if (typeof localStorage !== 'undefined') {
        if (id) localStorage.setItem(SELECTED_MODEL_KEY, id);
        else localStorage.removeItem(SELECTED_MODEL_KEY);
      }
    } catch {}
  }
  async setModelsDir(dir: string) {
    const clean = (dir || '').trim();
    if (!clean) return;
    this.modelsDir = clean;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(MODELS_DIR_KEY, clean);
      }
    } catch {}
    await this.refreshModels();
    await this.refreshStatus();
  }
  async resetModelsDir() {
    this.modelsDir = DEFAULT_MODELS_DIR;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(MODELS_DIR_KEY);
      }
    } catch {}
    await this.refreshModels();
    await this.refreshStatus();
  }
  async refreshStatus() {
    try {
      const status = await getLocalServerStatus();
      if (status) {
        const warning = (status as LocalServerStatus).warningMessage;
        if (warning && warning !== this.lastWarning) {
          this.lastWarning = warning;
          sow_toast(warning, 'Local LLM', 'warning', 7000);
        } else if (!warning) {
          this.lastWarning = null;
        }
        const activePath = status.activeModelPath || null;
        if (activePath !== this.lastServerModelPath) {
          if (activePath || this.lastServerModelPath) {
            invalidateTokenCache();
            resetLocalServerSlotCache();
            this.serverProps = null;
          }
          this.lastServerModelPath = activePath;
        }
        if (status.status !== 'running' && status.status !== 'starting') {
          this.serverProps = null;
        }
        if (status.status === 'running' && status.reachable !== false) {
          try {
            const props = await probeLocalServerProps(`http://127.0.0.1:${status.port}`);
            this.serverProps = props.confirmed
              ? { slots: props.slots, contextSize: props.contextSize, confirmed: true, port: status.port }
              : null;
            if (props.confirmed) {
              status.slotCount = props.slots;
            }
          } catch {
            this.serverProps = null;
          }
        }
        this.serverStatus = status;
      }
    } catch (err) {
      console.warn('[ModelsStore] Failed to get server status:', err);
    }
  }
  resolveMmprojAutoFile(modelPath?: string): string {
    if (!this.models.length) return '';
    const path = modelPath ??
      this.models.find(m => m.id === this.selectedModelId)?.fullPath ??
      this.models.find(m => m.isLoaded)?.fullPath;
    if (!path) return '';
    const cands = this.models.filter((m) => /mm[-_]?proj|vision[-_]?proj|projector/i.test(m.fileName));
    const directory = (file: string) => file.replace(/[^/\\]+$/, '');
    const local = cands.filter(m => directory(m.fullPath) === directory(path));
    const base = path.split(/[/\\]/).pop()!.replace(/\.gguf$/i, '').toLowerCase();
    const family = base.replace(/(?:[-_.]i1)?[-_.](?:i?q\d[\w-]*|bf16|f16|f32)$/i, '');
    const candidates = local.length ? local : cands;
    const exact = candidates.filter(m => m.fileName.toLowerCase().includes(family));
    if (family && exact.length === 1) return exact[0].fullPath;
    const prefix = base.split(/[-_]/)[0];
    const siblings = this.models.filter(m => directory(m.fullPath) === directory(path) && !cands.includes(m));
    if (local.length === 1 && siblings.length === 1 && siblings[0].fullPath === path) return local[0].fullPath;
    const matches = candidates.filter(m => prefix && m.fileName.toLowerCase().includes(prefix));
    const sameFamily = siblings.filter(m => m.fileName.toLowerCase().split(/[-_]/)[0] === prefix);
    if (sameFamily.length > 1 || matches.length !== 1) return '';
    return matches[0].fullPath;
  }
  private resolveExtraFile(fileName: string | undefined, kind: 'draft' | 'mmproj'): string {
    const name = (fileName || '').trim();
    if (!name) return '';
    const hit = this.models.find((m) => m.fullPath === name || m.fileName === name || m.fileName.toLowerCase() === name.toLowerCase());
    if (hit?.fullPath) return hit.fullPath;
    sow_toast(
      i18n.t.models.runtime.extraFileMissing
        .replace('{kind}', kind === 'draft' ? 'MTP-draft' : 'mmproj')
        .replace('{name}', name),
      'Local LLM',
      'warning',
      4000,
    );
    return '';
  }

  private buildLaunchConfig(modelPath: string): LocalServerLaunchConfig {
    const llm = settingsStore.localLlm;
    const ctx = llm.contextSize ?? 8192;
    const promptBatchSize = llm.promptBatchSize ?? DEFAULT_LLM_SETTINGS.promptBatchSize;
    let draftModel = '';
    if ((llm as { draftEnabled?: boolean }).draftEnabled) {
      const file = (llm as { draftFile?: string }).draftFile;
      if (file?.trim()) {
        draftModel = this.resolveExtraFile(file, 'draft');
      }
    }
    let mmprojPath = '';
    if (llm.mmprojEnabled) {
      const manual = llm.mmprojFile?.trim();
      const file = manual || this.resolveMmprojAutoFile(modelPath);
      const matches = this.models.filter(m => m.fullPath === file || m.fileName.toLowerCase() === file.toLowerCase());
      if (!file || matches.length !== 1) {
        const message = i18n.t.settings.llm.draftVision.mmprojNoFileHint;
        sow_toast(message, 'Local LLM', 'warning', 6000);
        throw new Error(message);
      }
      mmprojPath = matches[0].fullPath;
    }
    return {
      modelPath,
      computeDevice: llm.computeDevice || 'GPU',
      gpuBackend: llm.gpuBackend || 'Vulkan',
      gpuLayers: llm.gpuLayers ?? 99,
      contextSize: ctx <= 0 ? 0 : ctx,
      enableFlashAttention: llm.enableFlashAttention ?? true,
      enableMlock: llm.enableMlock ?? false,
      kvCacheType: llm.kvCacheType || 'f16',
      microBatchSize: Math.min(llm.microBatchSize || DEFAULT_LLM_SETTINGS.microBatchSize, promptBatchSize),
      valueCacheType: llm.valueCacheType || 'auto',
      promptBatchSize,
      cpuThreads: llm.cpuThreads ?? 0,
      cpuMoeLayers: llm.cpuMoeLayers ?? 0, moeCacheMib:llm.moeCacheMib, moeCacheCpuShare:llm.moeCacheCpuShare,
      chatTemplate: llm.chatTemplate || 'Auto',
      enableReasoningMode: llm.enableReasoningMode ?? false,
      reasoningEffort: llm.reasoningEffort || 'none',
      draftModel,
      draftMax: (llm as { draftMax?: number }).draftMax ?? 16,
      mmprojPath,
      customArgs: llm.customArgs || '',
      mainGpu: llm.mainGpu ?? -1,
      tensorSplit: llm.tensorSplit || '',
      port: resolvePortFromEndpoint(llm.serverEndpoint),
      isolateBackgroundSlots: llm.isolateBackgroundSlots === true,
    };
  }

  private startedSettings = $state('');
  private launchSignature() {
    const s = settingsStore.localLlm;
    return JSON.stringify([s.computeDevice, s.gpuBackend, s.gpuLayers, s.contextSize, s.enableFlashAttention,
      s.enableMlock, s.kvCacheType, s.valueCacheType, s.promptBatchSize, s.microBatchSize, s.cpuThreads,
      s.cpuMoeLayers, s.moeCacheMib, s.moeCacheCpuShare, s.chatTemplate, s.enableReasoningMode,
      s.reasoningEffort, s.draftEnabled, s.draftFile, s.draftMax, s.mmprojEnabled, s.mmprojFile,
      s.customArgs, s.mainGpu, s.tensorSplit, resolvePortFromEndpoint(s.serverEndpoint),
      s.isolateBackgroundSlots]);
  }
  get restartRequired() {
    return this.serverStatus.status === 'running' && !!this.startedSettings && this.startedSettings !== this.launchSignature();
  }

  async startServer(modelPath?: string) {
    const targetModel = modelPath || this.models.find((m) => m.id === this.selectedModelId)?.fullPath;
    if (!targetModel) {
      throw new Error('No model selected to start local server');
    }



    const engineKey = this.engineKey;
    const engine = this.engineStatus[engineKey];
    if (engine && !engine.installed) {
      const missing = engine.missing.length ? ` Missing: ${engine.missing.join(', ')}.` : '';
      throw new Error(
        `ENGINE_NOT_INSTALLED: llama.cpp backend "${engineKey}" is not installed.${missing} Open Settings → LLM Settings and press "Update engine".`
      );
    }

    this.isLoading = true;
    try {
      if (settingsStore.localLlm.mmprojEnabled) this.models = await scanLocalModels(this.modelsDir);
      const config = this.buildLaunchConfig(targetModel);
      appLogger.info('local-llm', `start requested: model="${targetModel}" ctx=${config.contextSize} layers=${config.gpuLayers}`);
      const signature = this.launchSignature();
      resetLocalServerSlotCache();
      this.serverProps = null;
      const res = await startLocalServer(config);
      invalidateTokenCache();
      resetLocalServerSlotCache();
      this.serverProps = null;
      this.startedSettings = signature;
      genSpeedStore.lastLocal = null;
      if (res) {
        this.serverStatus = res;
      }
      this.startStatusPolling();
      await this.refreshModels();
    } catch (err) {
      appLogger.error('local-llm', `start failed: ${String((err as any)?.message || err)}`.slice(0, 1000));
      throw err;
    } finally {
      this.isLoading = false;
    }
  }

  async stopServer() {
    this.isLoading = true;
    try {
      await stopLocalServer();
      invalidateTokenCache();
      resetLocalServerSlotCache();
      this.serverProps = null;
      this.stopStatusPolling();
      await this.refreshStatus();
      await this.refreshModels();
    } finally {
      this.isLoading = false;
    }
  }


  async restartServer() {
    const targetPath = this.serverStatus.activeModelPath || this.models.find((m) => m.isLoaded)?.fullPath
      || this.models.find((m) => m.id === this.selectedModelId)?.fullPath;
    if (!targetPath) {
      throw new Error('No model selected to start local server');
    }
    await this.stopServer();
    await this.startServer(targetPath);
  }


  startStatusPolling() {
    this.stopStatusPolling();
    this.pollingInterval = setInterval(async () => {
      await this.refreshStatus();
      const st = this.serverStatus.status;
      if (st === 'stopped' || st === 'error') {
        this.stopStatusPolling();
      }
    }, 1500);
  }

  stopStatusPolling() {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
    }
  }


  async ensureServerRunning(): Promise<boolean> {
    await this.refreshStatus();



    if (this.serverStatus.status === 'running') return true;
    if (await this.isReachable()) return true;




    if ((settingsStore.localLlm as { autoStartLocal?: boolean }).autoStartLocal === false) {
      return false;
    }

    const defaultModel = this.models.find((m) => m.id === this.selectedModelId)?.fullPath
      || this.models.find((m) => m.isLoaded)?.fullPath
      || this.models[0]?.fullPath;
    if (!defaultModel) return false;

    try {
      await this.startServer(defaultModel);
    } catch {
      return false;
    }




    const deadline = Date.now() + 300_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2000));
      if (await this.isReachable()) return true;
      const currentStatus = (this.serverStatus as LocalServerStatus).status;
      if (currentStatus === 'error' || currentStatus === 'stopped') return false;
    }
    return false;
  }


  async isReachable(): Promise<boolean> {
    await this.refreshStatus();
    const st = this.serverStatus as LocalServerStatus;
    if (st.status === 'stopped' || st.status === 'error') return false;
    if (st.reachable === true) return true;


    try {
      const ok = await checkLocalServerHealth(st.port);
      if (ok) {
        this.serverStatus = {
          ...st,
          reachable: true,
          status: st.status === 'starting' ? 'running' : st.status,
          loadingStage: st.status === 'starting' ? 'ONLINE' : st.loadingStage,
        };
        return true;
      }
    } catch {}
    return false;
  }
}

export const modelsStore = new ModelsStore();
