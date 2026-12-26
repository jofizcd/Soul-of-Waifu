<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import SowSwitch from '../ui/SowSwitch.svelte';
  import { settingsStore, CONTEXT_VALUES } from '../../stores/settings.svelte';
  import { genSpeedStore } from '../../stores/gen-speed.svelte';
  import { modelsStore } from '../../stores/models.svelte';
  import { customArgsConflictSlotIsolation } from '../../api/local-llama';
  import { i18n } from '../../i18n/translations.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { tooltip } from '../../utils/tooltip';
  import {
    checkEngineUpdate,
    getEngineVersions,
    getSystemHardwareInfo,
    normalizeCudaVariant,
    CUDA_VARIANTS,
    resolveEngineKey,
    updateEngine,
    listSystemGpus,
    type EngineProgress,
    type EngineUpdateInfo,
    type SystemGpuInfo,
  } from '../../ipc';
  import { validateTensorSplit, evenTensorSplit, formatGpuLabel } from '../../utils/gpu';
  import {
    Info,
    Save,
    Plus,
    Edit2,
    Trash2,
    DownloadCloud,
    Cpu,
    Sliders,
    Terminal,
    RefreshCw,
    HelpCircle,
    Zap,
    Code,
    Gauge,
    Sparkles,
    Layers,
    Eye,
    X
  } from 'lucide-svelte';
  import { auto_grow } from '../../utils/autogrow';
  import SowSelect from '../ui/SowSelect.svelte';
  import SowSlider from '../ui/SowSlider.svelte';
  import SowSpinBox from '../ui/SowSpinBox.svelte';
  import SettingsHero from './ui/SettingsHero.svelte';
  import SettingsCard from './ui/SettingsCard.svelte';
  import SettingsSectionHeader from './ui/SettingsSectionHeader.svelte';
  import SettingsMetric from './ui/SettingsMetric.svelte';
  let activeSubtab = $state<'general' | 'advanced'>('general');
  let contextIndex = $derived(() => {
    const val = settingsStore.localLlm.contextSize;
    const idx = CONTEXT_VALUES.indexOf(val);
    return idx >= 0 ? idx : 4;
  });
  function setContextByIndex(idx: number) {
    const safeIdx = Math.max(0, Math.min(idx, CONTEXT_VALUES.length - 1));
    settingsStore.localLlm.contextSize = CONTEXT_VALUES[safeIdx];
    settingsStore.saveLocalLlm();
  }
  function handleSavePreset() {
    settingsStore.saveCurrentPreset();
    sow_toast(
      i18n.t.settings.llm.preset.saved.replace('{name}', settingsStore.localLlm.activePreset),
      i18n.t.settings.llm.preset.toastTitle,
      'success',
      1500
    );
  }
  async function handleNewPreset() {
    const name = await dialogStore.prompt(
      i18n.t.settings.llm.preset.newTitle,
      i18n.t.settings.llm.preset.newMessage,
      '',
      i18n.t.settings.llm.preset.newPlaceholder
    );
    if (name && name.trim()) {
      settingsStore.createPreset(name.trim());
      sow_toast(
        i18n.t.settings.llm.preset.created.replace('{name}', name.trim()),
        i18n.t.settings.llm.preset.toastTitle,
        'success',
        2000
      );
    }
  }
  async function handleRenamePreset() {
    const current = settingsStore.localLlm.activePreset;
    if (current === 'Default') {
      sow_toast(
        i18n.t.settings.llm.preset.cannotRename,
        i18n.t.settings.llm.preset.toastTitle,
        'warning',
        2000
      );
      return;
    }
    const newName = await dialogStore.prompt(
      i18n.t.settings.llm.preset.renameTitle,
      i18n.t.settings.llm.preset.renameMessage,
      current,
      current
    );
    if (newName && newName.trim() && newName.trim() !== current) {
      settingsStore.renamePreset(current, newName.trim());
      sow_toast(
        i18n.t.settings.llm.preset.renamedTo.replace('{name}', newName.trim()),
        i18n.t.settings.llm.preset.toastTitle,
        'info',
        2000
      );
    }
  }
  async function handleDeletePreset() {
    const current = settingsStore.localLlm.activePreset;
    if (current === 'Default') {
      sow_toast(
        i18n.t.settings.llm.preset.cannotDelete,
        i18n.t.settings.llm.preset.toastTitle,
        'warning',
        2000
      );
      return;
    }
    const confirmed = await dialogStore.confirm(
      i18n.t.settings.llm.preset.deleteTitle,
      i18n.t.settings.llm.preset.deleteMessage.replace('{name}', current),
      i18n.t.settings.llm.preset.confirmDelete,
      i18n.t.settings.llm.preset.cancel,
      true
    );
    if (confirmed) {
      settingsStore.deletePreset(current);
      sow_toast(
        i18n.t.settings.llm.preset.deleted.replace('{name}', current),
        i18n.t.settings.llm.preset.toastTitle,
        'info',
        2000
      );
    }
  }
  type EngineState = 'idle' | 'checking' | 'available' | 'busy' | 'uptodate' | 'error';
  let engineState = $state<EngineState>('idle');
  let engineInfo = $state<EngineUpdateInfo | null>(null);
  let engineProgress = $state<EngineProgress | null>(null);
  let installedVersions = $state<Record<string, string>>({});
  let engineKey = $derived(resolveEngineKey(settingsStore.localLlm.computeDevice, settingsStore.localLlm.gpuBackend));
  let cudaVariant = $derived(normalizeCudaVariant(settingsStore.localLlm.cudaVariant));
  const backendStatus = $derived(modelsStore.engineStatus[engineKey]);
  const backendInstalled = $derived(backendStatus ? backendStatus.installed : true);
  const backendMissing = $derived(backendStatus?.missing ?? []);
  const backendDevices = $derived(modelsStore.backendDevices[engineKey] ?? []);
  const backendDevicesKnown = $derived(Object.prototype.hasOwnProperty.call(modelsStore.backendDevices, engineKey));
  const backendDeviceWarning = $derived(
    settingsStore.localLlm.computeDevice === 'GPU' && backendDevicesKnown && backendDevices.length === 0
  );
  $effect(() => {
    const key = engineKey;
    const compute = settingsStore.localLlm.computeDevice;
    void modelsStore.refreshEngineStatus();
    if (compute === 'GPU') {
      void modelsStore.refreshBackendDevices(key);
    }
  });
  async function handleCheckEngine() {
    await modelsStore.refreshEngineStatus();
    installedVersions = await getEngineVersions();
    if (settingsStore.localLlm.computeDevice === 'GPU') {
      await modelsStore.refreshBackendDevices(engineKey);
    }
    const status = modelsStore.engineStatus[engineKey];
    if (status?.installed) {
      sow_toast(
        i18n.t.settings.llm.engine.checkOk.replace('{key}', engineKey).replace('{ver}', status.version || '—'),
        i18n.t.settings.llm.engine.toastTitle,
        'success',
        2500
      );
    } else {
      sow_toast(
        i18n.t.settings.llm.engine.notInstalled.replace('{key}', engineKey),
        i18n.t.settings.llm.engine.toastTitle,
        'warning',
        6000
      );
    }
  }
  async function copyDiagnostics() {
    try {
      const [hardware, status] = await Promise.all([
        getSystemHardwareInfo(),
        Promise.resolve(modelsStore.serverStatus),
      ]);
      const payload = {
        engineKey,
        engineInstalled: backendInstalled,
        engineMissing: backendMissing,
        backendDevices,
        computeDevice: settingsStore.localLlm.computeDevice,
        gpuBackend: settingsStore.localLlm.gpuBackend,
        serverEndpoint: settingsStore.localLlm.serverEndpoint,
        serverStatus: status,
        hardware,
      };
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      sow_toast(i18n.t.settings.llm.engine.diagnosticsCopied, i18n.t.settings.llm.engine.toastTitle, 'success', 2500);
    } catch (err) {
      sow_toast(
        i18n.t.settings.llm.engine.diagnosticsFailed.replace('{msg}', String((err as any)?.message || err)),
        i18n.t.settings.llm.engine.toastTitle,
        'error',
        4000
      );
    }
  }
  let engineUnlisten: (() => void) | null = null;
  onDestroy(() => {
    try {
      const r = (engineUnlisten as any)?.();
      if (r && typeof r.catch === 'function') r.catch(() => {});
    } catch {}
    engineUnlisten = null;
  });
  onMount(async () => {
    void modelsStore.refreshModels();
    installedVersions = await getEngineVersions();
    void refreshGpuList();
    void modelsStore.refreshStatus();
    try {
      if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
        const { listen } = await import('@tauri-apps/api/event');
        engineUnlisten = await listen<EngineProgress>('engine://progress', (event) => {
          if (event.payload.backend !== engineKey) return;
          engineProgress = event.payload;
          if (event.payload.stage === 'done') {
            engineState = 'idle';
            engineInfo = null;
            getEngineVersions().then((v) => (installedVersions = v));
          }
        });
      }
    } catch {}
  });
  const llmConfig = $derived(settingsStore.localLlm);
  const automaticV = $derived(!llmConfig.enableFlashAttention ||
    (llmConfig.computeDevice === 'GPU' && llmConfig.gpuBackend === 'Vulkan') ? 'f16' : llmConfig.kvCacheType);
  const serverRunning = $derived(modelsStore.serverStatus?.status === 'running');
  let restartingServer = $state(false);
  async function handleRestartServer() {
    if (restartingServer) return;
    if (!backendInstalled) {
      await handleUpdateEngine();
      return;
    }
    restartingServer = true;
    try {
      await modelsStore.restartServer();
      sow_toast(
        i18n.t.settings.llm.hardware.restartDone,
        i18n.t.settings.llm.hardware.restartTitle,
        'success',
        2000
      );
    } catch (err) {
      sow_toast(
        i18n.t.settings.llm.hardware.restartFailed.replace('{err}', String((err as any)?.message || err)),
        i18n.t.settings.llm.hardware.restartTitle,
        'error',
        3000
      );
    } finally {
      restartingServer = false;
    }
  }
  let gpuList = $state<SystemGpuInfo[]>([]);
  let gpuListLoading = $state(false);
  let splitDraft = $state(settingsStore.localLlm.tensorSplit || '');
  const gpuDeviceOptions = $derived([
    { value: -1, label: i18n.t.settings.llm.hardware.deviceAuto },
    { value: -2, label: i18n.t.settings.llm.hardware.allGpus },
    ...gpuList.map((g) => ({ value: g.index, label: formatGpuLabel(g.index, g.gpuName, g.vramGb) })),
  ]);
  const splitValid = $derived(
    splitDraft.trim() === '' ? true : validateTensorSplit(splitDraft) !== null
  );
  async function refreshGpuList() {
    gpuListLoading = true;
    try {
      gpuList = await listSystemGpus();
      const cur = settingsStore.localLlm.mainGpu ?? -1;
      if (cur !== -1 && cur !== -2 && !gpuList.some((g) => g.index === cur)) {
        settingsStore.localLlm.mainGpu = -1;
        settingsStore.saveLocalLlm();
      }
    } catch {
      gpuList = [];
    } finally {
      gpuListLoading = false;
    }
  }
  function handleDeviceChange(val: unknown) {
    const n = Number(val);
    settingsStore.localLlm.mainGpu = Number.isFinite(n) ? Math.floor(n) : -1;
    settingsStore.saveLocalLlm();
  }
  function handleSplitInput(val: string) {
    splitDraft = val;
    if (val.trim() === '') {
      settingsStore.localLlm.tensorSplit = '';
      settingsStore.saveLocalLlm();
      return;
    }
    const canonical = validateTensorSplit(val);
    if (canonical !== null) {
      settingsStore.localLlm.tensorSplit = canonical;
      settingsStore.saveLocalLlm();
    }
  }
  function applyEvenSplit() {
    if (gpuList.length < 2) return;
    const even = evenTensorSplit(gpuList.length);
    if (!even) return;
    splitDraft = even;
    settingsStore.localLlm.tensorSplit = even;
    settingsStore.saveLocalLlm();
  }
  function formatEngineBytes(n: number): string {    if (!n || n <= 0) return '';
    const gb = n / 1024 ** 3;
    if (gb >= 1) return `${gb.toFixed(2)} GB`;
    return `${(n / 1024 ** 2).toFixed(1)} MB`;
  }
  async function handleUpdateEngine() {
    if (engineState === 'checking' || engineState === 'busy') return;
    engineState = 'checking';
    engineProgress = null;
    try {
      const info = await checkEngineUpdate(engineKey, engineKey === 'cuda' ? cudaVariant : null);
      engineInfo = info;
      installedVersions = await getEngineVersions();
      if (info.note) {
        engineState = 'error';
        sow_toast(info.note, i18n.t.settings.llm.engine.toastTitle, 'warning', 5000);
        return;
      }
      if (!info.updateAvailable) {
        engineState = 'uptodate';
        sow_toast(
          i18n.t.settings.llm.engine.upToDate
            .replace('{key}', engineKey)
            .replace('{ver}', info.current || info.latest),
          i18n.t.settings.llm.engine.toastTitle,
          'success',
          2500
        );
        return;
      }
      engineState = 'available';
      const isCuda = engineKey === 'cuda';
      const effectiveCudaVariant = isCuda ? normalizeCudaVariant(info.cudaVariant ?? cudaVariant) : null;
      if (isCuda && settingsStore.localLlm.cudaVariant !== effectiveCudaVariant) {
        settingsStore.localLlm.cudaVariant = effectiveCudaVariant!;
        settingsStore.saveLocalLlm();
      }
      const heavy = isCuda || engineKey === 'hip';
      const companion = isCuda && info.companionName
        ? i18n.t.settings.llm.engine.companionNote.replace('{companion}', info.companionName)
        : '';
      const confirmed = await dialogStore.confirm(
        i18n.t.settings.llm.engine.updateTitle,
        i18n.t.settings.llm.engine.updateMessage
          .replace('{latest}', info.latest)
          .replace('{key}', isCuda ? `${engineKey} (CUDA ${effectiveCudaVariant})` : engineKey)
          .replace('{current}', info.current || '—')
          .replace('{asset}', `${info.assetName || '—'}${companion}`)
          .replace('{heavy}', heavy ? (isCuda ? i18n.t.settings.llm.engine.updateMessageHeavyCuda : i18n.t.settings.llm.engine.updateMessageHeavy) : ''),
        i18n.t.settings.llm.engine.downloadInstall,
        i18n.t.settings.llm.engine.cancel,
        false
      );
      if (!confirmed) {
        engineState = 'idle';
        return;
      }
      engineState = 'busy';
      const installed = await updateEngine(engineKey, effectiveCudaVariant);
      installedVersions = await getEngineVersions();
      await modelsStore.refreshEngineStatus();
      if (settingsStore.localLlm.computeDevice === 'GPU') {
        await modelsStore.refreshBackendDevices(engineKey);
      }
      engineState = 'idle';
      engineInfo = null;
      engineProgress = null;
      sow_toast(
        i18n.t.settings.llm.engine.updated
          .replace('{key}', engineKey)
          .replace('{installed}', installed),
        i18n.t.settings.llm.engine.toastTitle,
        'success',
        3500
      );
    } catch (err) {
      engineState = 'error';
      const msg = err instanceof Error ? err.message : String(err);
      sow_toast(
        i18n.t.settings.llm.engine.failed.replace('{msg}', msg),
        i18n.t.settings.llm.engine.toastTitle,
        'error',
        5000
      );
    }
  }

  const tDv = $derived(i18n.t.settings.llm.draftVision);


  const activeMainFile = $derived.by(() => {
    const models = modelsStore.models;
    return (
      models.find((m) => m.id === modelsStore.selectedModelId)?.fileName ??
      models.find((m) => m.isLoaded)?.fileName ??
      ''
    );
  });
  const selectedGgufModel = $derived.by(() =>
    modelsStore.models.find((m) => m.id === modelsStore.selectedModelId) ?? null,
  );
  const loadedGgufModel = $derived.by(() => {
    const activePath = modelsStore.serverStatus.activeModelPath;
    const normalized = activePath ? activePath.replace(/\\/g, '/') : '';
    return modelsStore.models.find((m) =>
      m.isLoaded || (normalized && m.fullPath && m.fullPath.replace(/\\/g, '/') === normalized),
    ) ?? null;
  });
  const activeGgufModel = $derived(selectedGgufModel ?? loadedGgufModel);
  const activeGguf = $derived(activeGgufModel?.gguf ?? null);
  const loadedModelDiffers = $derived(
    Boolean(selectedGgufModel && loadedGgufModel && selectedGgufModel.id !== loadedGgufModel.id),
  );
  const confirmedServerContext = $derived.by(() => {
    const st = modelsStore.serverStatus;
    const props = modelsStore.serverProps;
    if (st.status !== 'running' || !props?.confirmed || props.port !== st.port || !props.contextSize) {
      return null;
    }
    const loadedName = loadedGgufModel?.fileName ||
      (st.activeModelPath ? st.activeModelPath.split(/[/\\]/).pop() || '' : '');
    return {
      tokens: props.contextSize,
      modelName: loadedName,
      differs: loadedModelDiffers,
    };
  });
  const slotIsolationState = $derived.by(() => {
    if (!llmConfig.isolateBackgroundSlots) return '';
    const t = i18n.t.settings.llm.optimizations;
    if (modelsStore.restartRequired) return t.slotIsolationRestartRequired;
    const st = modelsStore.serverStatus;
    if (!st || st.status === 'stopped' || st.status === 'starting' || st.status === 'error') {
      return t.slotIsolationWaiting;
    }
    if (customArgsConflictSlotIsolation(llmConfig.customArgs || '')) {
      return t.slotIsolationCustomArgs;
    }
    if (st.slotIsolationActive === false) return t.slotIsolationUnsupported;
    const props = modelsStore.serverProps;
    if (st.slotIsolationActive === true && props?.confirmed && props.port === st.port && props.slots >= 2) {
      return t.slotIsolationActive;
    }
    return t.slotIsolationUnconfirmed;
  });

  const draftOptions = $derived(
    modelsStore.models.map((m) => ({
      value: modelsStore.models.some(x=>x!==m && x.fileName===m.fileName)?m.fullPath:m.fileName,
      label: m.fileName,
      sublabel: m.fileName === activeMainFile && activeMainFile ? tDv.mtpSameAsMain : undefined,
      disabled: !!activeMainFile && m.fileName === activeMainFile
    }))
  );

  const mmprojOptions = $derived(
    modelsStore.models
      .filter((m) => /mm[-_]?proj|vision[-_]?proj|projector/i.test(m.fileName))
      .map((m) => ({ value: modelsStore.models.some(x=>x!==m && x.fileName===m.fileName)?m.fullPath:m.fileName, label: m.fileName, sublabel:m.fullPath }))
  );



  const mmprojAutoFile = $derived.by(() => {
    if (settingsStore.localLlm.mmprojFile?.trim()) return '';
    return modelsStore.resolveMmprojAutoFile();
  });

  function clearDraftFile() {
    settingsStore.localLlm.draftFile = '';
    settingsStore.saveLocalLlm();
  }

  function clearMmprojFile() {
    settingsStore.localLlm.mmprojFile = '';
    settingsStore.saveLocalLlm();
  }

  interface ParsedArg {
    flag: string;
    val?: string;
  }

  function parseCustomArgs(raw: string): ParsedArg[] {
    if (!raw || !raw.trim()) return [];
    const regex = /[^\s"']+|"([^"]*)"|'([^']*)'/g;
    const tokens: string[] = [];
    let match;
    while ((match = regex.exec(raw)) !== null) {
      if (match[1] !== undefined) tokens.push(match[1]);
      else if (match[2] !== undefined) tokens.push(match[2]);
      else tokens.push(match[0]);
    }
    const result: ParsedArg[] = [];
    let i = 0;
    while (i < tokens.length) {
      const token = tokens[i];
      if (token.startsWith('-')) {
        if (i + 1 < tokens.length && !tokens[i + 1].startsWith('-')) {
          result.push({ flag: token, val: tokens[i + 1] });
          i += 2;
        } else {
          result.push({ flag: token });
          i += 1;
        }
      } else {
        result.push({ flag: token });
        i += 1;
      }
    }
    return result;
  }
  const parsedCustomArgs = $derived(parseCustomArgs(settingsStore.localLlm.customArgs));
</script>

{#snippet samplerGroup(key: Parameters<typeof settingsStore.setSamplerEnabled>[0], title: string, help: string, controls: import('svelte').Snippet)}
  {@const enabled = settingsStore.localLlm[key]}
  <div class="grid min-w-0 gap-3 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-6 py-4 first:pt-0 last:pb-0">
    <div class="flex items-center gap-3 md:min-h-10 self-start">
      <SowSwitch
        checked={enabled}
        disabled={!settingsStore.localLlm.enableAdvancedSampling}
        onchange={(v) => settingsStore.setSamplerEnabled(key, v)}
        ariaLabel={title}
      />
      <span class="text-xs font-semibold text-[#D4D4D4]">{title}</span>
      <span class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex shrink-0"
        use:tooltip={{ text: help, position: 'top' }}>
        <HelpCircle class="w-3.5 h-3.5" />
      </span>
    </div>
    <div inert={!enabled} class="flex flex-col gap-3 min-w-0 transition-opacity duration-200 {enabled || !settingsStore.localLlm.enableAdvancedSampling ? '' : 'opacity-45 grayscale'}">
      {@render controls()}
    </div>
  </div>
{/snippet}
<div class="flex flex-col gap-6 select-none font-['Inter_Tight',sans-serif] min-w-0">
  <SettingsHero
    icon={Cpu}
    iconClass="text-sky-300"
    accent="blue"
    title={i18n.t.settings.llm.hero.title}
    description={i18n.t.settings.llm.hero.description}
  >
    {#snippet metrics()}
      <SettingsMetric
        label={i18n.t.settings.llm.hero.engineLabel}
        value={installedVersions[engineKey] ? `${engineKey} ${installedVersions[engineKey]}` : engineKey}
        pulse={engineState === 'checking' || engineState === 'busy'}
      />
    {/snippet}
  </SettingsHero>
  <div class="bg-[var(--surface-glass)] border border-[var(--glass-border)] rounded-xl p-3 flex flex-wrap items-center gap-3 backdrop-blur-md min-w-0">
    <span class="text-[var(--text-secondary)] font-bold tracking-wider text-xs font-['Inter_Tight',sans-serif] select-none shrink-0">
      {i18n.t.settings.llm.preset.label}
    </span>
    <div class="w-full sm:max-w-60 min-w-0">
      <SowSelect
        value={settingsStore.localLlm.activePreset}
        options={settingsStore.presetNames}
        onchange={(val) => {
          settingsStore.applyPreset(val);
          sow_toast(i18n.t.settings.llm.preset.applied.replace('{name}', val), i18n.t.settings.llm.preset.toastTitle, 'info', 1200);
        }}
      />
    </div>
    <div class="flex items-center gap-2 ml-auto flex-wrap min-w-0">
      <button
        type="button"
        onclick={handleSavePreset}
        aria-label={i18n.t.settings.llm.preset.saveAria}
        class="h-[38px] w-[38px] rounded-lg bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] border border-transparent transition-all cursor-pointer flex items-center justify-center shrink-0"
        use:tooltip={{
          text: i18n.t.settings.llm.preset.saveTooltip,
          position: 'top'
        }}
      >
        <Save class="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onclick={handleNewPreset}
        aria-label={i18n.t.settings.llm.preset.newAria}
        class="h-[38px] w-[38px] rounded-lg bg-[var(--surface-glass)] hover:bg-[var(--accent-soft)] text-[var(--text-secondary)] hover:text-[var(--accent-bright)] border border-[var(--glass-border)] hover:border-[var(--accent-glow)] transition-colors cursor-pointer flex items-center justify-center shrink-0"
        use:tooltip={{
          text: i18n.t.settings.llm.preset.newTooltip,
          position: 'top'
        }}
      >
        <Plus class="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onclick={handleRenamePreset}
        aria-label={i18n.t.settings.llm.preset.renameAria}
        class="h-[38px] w-[38px] rounded-lg bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--glass-border)] hover:border-[var(--glass-border-strong)] transition-colors cursor-pointer flex items-center justify-center shrink-0"
        use:tooltip={{
          text: i18n.t.settings.llm.preset.renameTooltip,
          position: 'top'
        }}
      >
        <Edit2 class="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onclick={handleDeletePreset}
        disabled={settingsStore.localLlm.activePreset === 'Default'}
        aria-label={i18n.t.settings.llm.preset.deleteAria}
        class="h-[38px] w-[38px] rounded-lg bg-[var(--surface-glass)] hover:bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--text-secondary)] hover:text-[var(--danger)] border border-[var(--glass-border)] hover:border-[color-mix(in_srgb,var(--danger)_35%,transparent)] transition-colors cursor-pointer flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
        use:tooltip={{
          text: i18n.t.settings.llm.preset.deleteTooltip,
          position: 'top'
        }}
      >
        <Trash2 class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
  <div class="h-12 bg-[var(--surface-glass)] border border-[var(--glass-border)] rounded-xl p-1 flex gap-1 select-none min-w-0">
    <button
      type="button"
      onclick={() => activeSubtab = 'general'}
      class="flex-1 h-10 px-4 rounded-lg flex items-center justify-between transition-all cursor-pointer outline-none focus:outline-none focus-visible:outline-none focus:ring-0
             {activeSubtab === 'general' 
               ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--text-primary)]'
               : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] border border-transparent'}"
    >
      <span class="text-xs font-bold tracking-wide">{i18n.t.settings.llm.tabs.general}</span>
      <span class="text-[11px] text-[var(--text-muted)] font-medium">{i18n.t.settings.llm.tabs.generalHint}</span>
    </button>
    <button
      type="button"
      onclick={() => activeSubtab = 'advanced'}
      class="flex-1 h-10 px-4 rounded-lg flex items-center justify-between transition-all cursor-pointer outline-none focus:outline-none focus-visible:outline-none focus:ring-0
             {activeSubtab === 'advanced' 
               ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--text-primary)]'
               : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] border border-transparent'}"
    >
      <span class="text-xs font-bold tracking-wide">{i18n.t.settings.llm.tabs.advanced}</span>
      <span class="text-[11px] text-[var(--text-muted)] font-medium">{i18n.t.settings.llm.tabs.advancedHint}</span>
    </button>
  </div>
  {#if serverRunning}
    <div class="my-3 space-y-3 text-xs text-[var(--text-secondary)]">
      {#if modelsStore.restartRequired}
        <div role="status" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-amber-300">
          {i18n.t.settings.llm.hardware.settingsChanged}
          <button type="button" class="cursor-pointer rounded-lg border border-amber-300/30 bg-amber-300/15 hover:bg-amber-300/25 px-3 py-2 font-semibold disabled:opacity-50" disabled={restartingServer} onclick={() => void handleRestartServer()}>
            {i18n.t.settings.llm.hardware.restartServerBtn}
          </button>
        </div>
      {/if}
      {#if modelsStore.serverStatus.launchArgs?.length}
        <details>
          <summary class="cursor-pointer">{i18n.t.settings.llm.hardware.runningArgs}</summary>
          <code class="block break-all py-2">{modelsStore.serverStatus.launchArgs.map(arg => /\s/.test(arg) ? JSON.stringify(arg) : arg).join(' ')}</code>
        </details>
      {/if}
      {#if genSpeedStore.lastLocal}
        {@const m = genSpeedStore.lastLocal}
        {@const hw = i18n.t.settings.llm.hardware}
        <section class="rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] p-4">
          <h3 class="flex items-center gap-2 font-semibold text-[var(--text-primary)] mb-3"><Gauge class="size-4 text-[var(--accent)]" />{hw.lastRequestLabel}</h3>
          <dl class="grid grid-cols-2 xl:grid-cols-4 gap-2">
            {#each [[hw.tokenUnit,m.tokens.toLocaleString()], [hw.promptRate,(m.prompt?.toFixed(1) ?? '—') + ' ' + i18n.t.sidebar.engine.tpsUnit], [hw.generationRate,m.generation.toFixed(1) + ' ' + i18n.t.sidebar.engine.tpsUnit], [hw.firstTokenLabel,Math.round(m.ttft) + ' ' + hw.msUnit]] as metric}
              <div class="rounded-lg bg-[var(--accent-soft)] p-3 flex flex-col justify-between gap-1">
                <dt class="text-[11px] text-[var(--text-secondary)]">{metric[0]}</dt>
                <dd class="font-semibold tabular-nums text-sm text-[var(--text-primary)]">{metric[1]}</dd>
              </div>
            {/each}
          </dl>
        </section>
      {/if}
    </div>
  {/if}
  {#if activeSubtab === 'general'}
    <div class="flex flex-col gap-6 animate-in fade-in duration-150 min-w-0">
      <SettingsCard>
        <SettingsSectionHeader
          icon={Gauge}
          title={i18n.t.settings.llm.context.cardTitle}
        />
        <div class="flex flex-col sm:flex-row items-center gap-4 min-w-0">
          <label 
            for="context-slider"
            class="w-full sm:w-44 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] shrink-0 flex items-center gap-1.5 min-w-0"
          >
            <span class="truncate">{i18n.t.settings.llm.context.label}</span>
            <span
              class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
              use:tooltip={{
                text: i18n.t.settings.llm.context.tooltip,
                position: 'top'
              }}
            >
              <HelpCircle class="w-3.5 h-3.5" />
            </span>
          </label>
          <div class="flex-1 w-full min-w-0">
            <SowSlider
              min={0}
              max={CONTEXT_VALUES.length - 1}
              step={1}
              value={contextIndex()}
              oninput={(val) => setContextByIndex(val)}
              formatDisplay={() => settingsStore.localLlm.contextSize === -1 ? i18n.t.settings.llm.context.unlimited : `${settingsStore.localLlm.contextSize} tok`}
            />
          </div>
        </div>
        {#if activeGguf || activeGgufModel}
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] font-mono text-white/45 min-w-0">
            {#if activeGguf?.architecture}<span>{activeGguf.architecture}</span>{/if}
            {#if activeGgufModel}<span>{activeGgufModel.quantization}</span><span>{activeGgufModel.sizeFormatted}</span>{/if}
            {#if activeGguf?.contextLength}<span>{i18n.t.settings.llm.context.originalGguf.replace('{n}', String(activeGguf.contextLength))}</span>{/if}
            {#if activeGguf?.blockCount}<span>{i18n.t.settings.llm.context.layers.replace('{n}', String(activeGguf.blockCount))}</span>{/if}
            <span>{i18n.t.settings.llm.context.selectedContext.replace('{n}', settingsStore.localLlm.contextSize === -1 ? i18n.t.settings.llm.context.unlimited : String(settingsStore.localLlm.contextSize))}</span>
            {#if confirmedServerContext}
              <span>
                {confirmedServerContext.differs && confirmedServerContext.modelName
                  ? i18n.t.settings.llm.context.runningContextForModel
                      .replace('{name}', confirmedServerContext.modelName)
                      .replace('{n}', String(confirmedServerContext.tokens))
                  : i18n.t.settings.llm.context.runningContext.replace('{n}', String(confirmedServerContext.tokens))}
              </span>
            {/if}
          </div>
        {/if}
      </SettingsCard>
      <SettingsCard>
        <SettingsSectionHeader
          icon={Sparkles}
          title={i18n.t.settings.llm.general.cardTitle}
        />
        <div class="flex flex-col gap-4 min-w-0">
          <div class="flex flex-col sm:flex-row items-center gap-4 min-w-0">
            <label 
              for="max-tokens-slider"
              class="w-full sm:w-44 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] shrink-0 flex items-center gap-1.5 min-w-0"
            >
              <span class="truncate">{i18n.t.settings.llm.general.maxTokensLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.general.maxTokensTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="flex-1 w-full min-w-0">
              <SowSlider
                min={16}
                max={131072}
                step={1}
                showInput={true}
                bind:value={settingsStore.localLlm.maxTokens}
                onchange={() => settingsStore.saveLocalLlm()}
              />
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <label 
              for="reasoning-effort-select"
              class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0"
            >
              <span class="truncate">{i18n.t.settings.llm.general.reasoningLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.general.reasoningTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="md:col-span-8 flex flex-wrap items-center gap-4 min-w-0">
              <div class="flex-1 min-w-[10rem]">
                <SowSelect
                  value={settingsStore.localLlm.reasoningEffort}
                  options={[
                    { value: 'none', label: i18n.t.settings.llm.general.reasoningOff },
                    { value: 'low', label: i18n.t.settings.llm.general.reasoningLow },
                    { value: 'medium', label: i18n.t.settings.llm.general.reasoningMedium },
                    { value: 'high', label: i18n.t.settings.llm.general.reasoningHigh }
                  ]}
                  onchange={(val) => {
                    settingsStore.localLlm.reasoningEffort = val;
                    settingsStore.localLlm.enableReasoningMode = val !== 'none';
                    settingsStore.saveLocalLlm();
                  }}
                />
              </div>
              <label class="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={llmConfig.enableReasoningMode && llmConfig.reasoningEffort !== 'none'}
                  onchange={(event) => {
                    settingsStore.localLlm.enableReasoningMode = event.currentTarget.checked;
                    if (event.currentTarget.checked && llmConfig.reasoningEffort === 'none') {
                      settingsStore.localLlm.reasoningEffort = 'medium';
                    }
                    settingsStore.saveLocalLlm();
                  }}
                  class="sr-only peer"
                />
                <div class="w-5 h-5 shrink-0 peer-focus-visible:ring-2 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner">
                  {#if llmConfig.enableReasoningMode && llmConfig.reasoningEffort !== 'none'}
                    <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  {/if}
                </div>
                <span class="text-xs font-medium text-white/90">{i18n.t.settings.llm.hardware.thinkLabel}</span>
                <span
                  class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                  use:tooltip={{
                    text: i18n.t.settings.llm.hardware.reasoningTooltip,
                    position: 'top'
                  }}
                >
                  <HelpCircle class="w-3.5 h-3.5" />
                </span>
              </label>
            </div>
          </div>
        </div>
        <div class="flex flex-col gap-4 min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <label class="flex items-center gap-2 text-xs text-white/90 cursor-pointer min-w-0">
              <input type="checkbox" checked={llmConfig.useEndpointSamplers}
                onchange={(event) => {
                  settingsStore.localLlm.useEndpointSamplers = event.currentTarget.checked;
                  settingsStore.saveLocalLlm();
                }}
              />
              {i18n.t.settings.llm.general.endpointSamplers}
            </label>
            <span
              class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
              use:tooltip={{ text: i18n.t.settings.llm.general.endpointSamplersTooltip, position: 'top' }}
            >
              <HelpCircle class="w-3.5 h-3.5" />
            </span>
          </div>
          <div class="flex flex-col sm:flex-row items-center gap-4 min-w-0">
            <label 
              for="temp-slider"
              class="w-full sm:w-44 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] shrink-0 flex items-center gap-1.5 min-w-0"
            >
              <span class="truncate">{i18n.t.settings.llm.general.tempLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.general.temperatureTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="flex-1 w-full min-w-0">
              <SowSlider
                min={0}
                max={2}
                step={0.05}
                showInput={true}
                bind:value={settingsStore.localLlm.temperature}
                onchange={() => settingsStore.saveLocalLlm()}
              />
            </div>
          </div>
          <div class="flex flex-col sm:flex-row items-center gap-4 min-w-0">
            <label 
              for="topp-slider"
              class="w-full sm:w-44 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] shrink-0 flex items-center gap-1.5 min-w-0"
            >
              <span class="truncate">{i18n.t.settings.llm.general.topPLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.general.topPTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="flex-1 w-full min-w-0">
              <SowSlider
                min={0}
                max={1}
                step={0.05}
                showInput={true}
                bind:value={settingsStore.localLlm.topP}
                onchange={() => settingsStore.saveLocalLlm()}
              />
            </div>
          </div>
        </div>
        <div class="flex flex-col gap-4 min-w-0">
          <div class="flex flex-col sm:flex-row items-center gap-4 min-w-0">
            <label 
              for="freq-penalty-slider"
              class="w-full sm:w-44 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] shrink-0 flex items-center gap-1.5 min-w-0"
            >
              <span class="truncate">{i18n.t.settings.llm.general.freqLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.general.freqTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="flex-1 w-full min-w-0">
              <SowSlider
                min={0}
                max={2}
                step={0.05}
                showInput={true}
                bind:value={settingsStore.localLlm.frequencyPenalty}
                onchange={() => settingsStore.saveLocalLlm()}
              />
            </div>
          </div>
          <div class="flex flex-col sm:flex-row items-center gap-4 min-w-0">
            <label 
              for="pres-penalty-slider"
              class="w-full sm:w-44 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] shrink-0 flex items-center gap-1.5 min-w-0"
            >
              <span class="truncate">{i18n.t.settings.llm.general.presenceLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.general.presenceTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="flex-1 w-full min-w-0">
              <SowSlider
                min={0}
                max={2}
                step={0.05}
                showInput={true}
                bind:value={settingsStore.localLlm.presencePenalty}
                onchange={() => settingsStore.saveLocalLlm()}
              />
            </div>
          </div>
        </div>
      </SettingsCard>
    </div>
  {/if}
  {#if activeSubtab === 'advanced'}
    <div class="flex flex-col gap-6 animate-in fade-in duration-150 min-w-0">
      <div class="bg-amber-500/10 border border-amber-500/25 rounded-xl p-3.5 text-amber-300 text-xs flex items-start gap-3 shadow-inner min-w-0">
        <Info class="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <p class="leading-relaxed min-w-0">
          {i18n.t.settings.llm.advancedBanner}
        </p>
      </div>
      <SettingsCard>
        <SettingsSectionHeader icon={Cpu} title={i18n.t.settings.llm.hardware.inferenceEngine} />
        <div class="flex flex-col gap-4 min-w-0">
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <label for="server-endpoint-input" class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0">
              <span class="truncate">{i18n.t.settings.llm.hardware.endpointLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.hardware.endpointTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="md:col-span-8 min-w-0">
              <input
                id="server-endpoint-input"
                type="text"
                readonly
                value={settingsStore.localLlm.serverEndpoint}
                class="w-full h-10 px-3.5 rounded-xl bg-[rgba(15,15,18,0.4)] text-white/60 border border-white/10 text-xs font-mono select-all outline-none cursor-not-allowed"
              />
            </div>
          </div>
          
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <label for="compute-device-select" class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0">
              <span class="truncate">{i18n.t.settings.llm.hardware.computeLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.hardware.computeTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="md:col-span-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 min-w-0">
              <div class="w-full sm:w-44 min-w-0 shrink-0" id="compute-device-select">
                <SowSelect
                  value={settingsStore.localLlm.computeDevice}
                  options={['GPU', 'CPU']}
                  onchange={(val) => {
                    settingsStore.localLlm.computeDevice = val;
                    settingsStore.saveLocalLlm();
                  }}
                />
              </div>
              {#if settingsStore.localLlm.computeDevice === 'CPU'}
                <div class="flex-1 flex items-center justify-between gap-2 min-w-0">
                  <span class="text-xs text-white/50 truncate">
                    {installedVersions['cpu'] ? `CPU: ${installedVersions['cpu']}` : i18n.t.settings.llm.hardware.versionUnknown.replace('{key}', 'CPU')}
                  </span>
                  <button
                    type="button"
                    onclick={handleUpdateEngine}
                    disabled={engineState === 'checking' || engineState === 'busy'}
                    class="h-10 px-4 rounded-xl bg-blue-500/15 hover:bg-blue-500/30 text-[#93C5FD] hover:text-white border border-blue-500/30 hover:border-blue-500/60 text-xs font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-wait flex items-center justify-center gap-1.5 shrink-0"
                    use:tooltip={{
                      text: i18n.t.settings.llm.hardware.updateTooltip,
                      position: 'top'
                    }}
                  >
                    <DownloadCloud class="w-3.5 h-3.5 {engineState === 'checking' || engineState === 'busy' ? 'animate-pulse' : ''}" />
                    <span>{engineState === 'checking'
                      ? i18n.t.settings.llm.hardware.checking
                      : engineState === 'busy'
                        ? (engineProgress && engineProgress.total > 0
                          ? `${engineProgress.percent}%`
                          : i18n.t.settings.llm.hardware.installing)
                        : engineState === 'available' && engineInfo
                          ? i18n.t.settings.llm.hardware.getLatest.replace('{latest}', engineInfo.latest)
                          : i18n.t.settings.llm.hardware.update}</span>
                  </button>
                </div>
              {/if}
            </div>
          </div>

          
          {#if settingsStore.localLlm.computeDevice === 'GPU'}
            <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
              <label for="gpu-backend-select" class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0">
                <span class="truncate">{i18n.t.settings.llm.hardware.backendLabel}</span>
                <span
                  class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                  use:tooltip={{
                    text: i18n.t.settings.llm.hardware.backendTooltip,
                    position: 'top'
                  }}
                >
                  <HelpCircle class="w-3.5 h-3.5" />
                </span>
              </label>
              <div class="md:col-span-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 min-w-0">
                <div class="flex-1 min-w-[180px]" id="gpu-backend-select">
                  <SowSelect
                    value={settingsStore.localLlm.gpuBackend}
                    options={['Vulkan', 'CUDA (NVIDIA)', 'HIP (AMD)', 'SYCL (Intel)']}
                    onchange={(val) => {
                      settingsStore.localLlm.gpuBackend = val;
                      settingsStore.saveLocalLlm();
                    }}
                  />
                </div>
                {#if engineKey === 'cuda'}
                  <div
                    class="w-full sm:w-36 min-w-0 shrink-0"
                    use:tooltip={{
                      text: `${i18n.t.settings.llm.hardware.cudaVariantLabel}: ${i18n.t.settings.llm.hardware.cudaVariantTooltip}`,
                      position: 'top'
                    }}
                  >
                    <SowSelect
                      value={cudaVariant}
                      options={CUDA_VARIANTS.map((v) => ({ value: v, label: `CUDA ${v}` }))}
                      onchange={(val) => {
                        settingsStore.localLlm.cudaVariant = normalizeCudaVariant(String(val));
                        settingsStore.saveLocalLlm();
                      }}
                    />
                  </div>
                {/if}
                <button
                  type="button"
                  onclick={handleUpdateEngine}
                  disabled={engineState === 'checking' || engineState === 'busy'}
                  class="w-full sm:w-auto h-10 px-4 rounded-xl bg-blue-500/15 hover:bg-blue-500/30 text-[#93C5FD] hover:text-white border border-blue-500/30 hover:border-blue-500/60 text-xs font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-wait flex items-center justify-center gap-1.5 shrink-0"
                  use:tooltip={{
                    text: i18n.t.settings.llm.hardware.updateTooltip,
                    position: 'top'
                  }}
                >
                  <DownloadCloud class="w-3.5 h-3.5 {engineState === 'checking' || engineState === 'busy' ? 'animate-pulse' : ''}" />
                  <span>{engineState === 'checking'
                    ? i18n.t.settings.llm.hardware.checking
                    : engineState === 'busy'
                      ? (engineProgress && engineProgress.total > 0
                        ? `${engineProgress.percent}%`
                        : i18n.t.settings.llm.hardware.installing)
                      : engineState === 'available' && engineInfo
                        ? i18n.t.settings.llm.hardware.getLatest.replace('{latest}', engineInfo.latest)
                        : i18n.t.settings.llm.hardware.update}</span>
                </button>
              </div>
            </div>
          {/if}
          {#if settingsStore.localLlm.computeDevice === 'GPU'}
            <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
              <label for="gpu-device-select" class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0">
                <span class="truncate">{i18n.t.settings.llm.hardware.deviceLabel}</span>
                <span
                  class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                  use:tooltip={{
                    text: i18n.t.settings.llm.hardware.deviceTooltip,
                    position: 'top'
                  }}
                >
                  <HelpCircle class="w-3.5 h-3.5" />
                </span>
              </label>
              <div class="md:col-span-8 flex flex-col gap-2 min-w-0">
                <div class="flex items-center gap-2 min-w-0">
                  <div class="flex-1 min-w-0" id="gpu-device-select">
                    <SowSelect
                      value={settingsStore.localLlm.mainGpu ?? -1}
                      options={gpuDeviceOptions}
                      onchange={handleDeviceChange}
                    />
                  </div>
                  <button
                    type="button"
                    onclick={() => void refreshGpuList()}
                    disabled={gpuListLoading}
                    class="h-10 w-10 shrink-0 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                    use:tooltip={{ text: i18n.t.settings.llm.hardware.deviceLabel, position: 'top' }}
                  >
                    <RefreshCw class="w-4 h-4 {gpuListLoading ? 'animate-spin' : ''}" />
                  </button>
                </div>
                {#if gpuList.length === 0 && !gpuListLoading}
                  <p class="text-[11px] text-white/35 leading-snug">{i18n.t.settings.llm.hardware.deviceUndetected}</p>
                {/if}
              </div>
            </div>
            {#if gpuList.length >= 1}
              <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
                <label for="gpu-split-input" class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0">
                  <span class="truncate">{i18n.t.settings.llm.hardware.splitLabel}</span>
                  <span
                    class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                    use:tooltip={{
                      text: i18n.t.settings.llm.hardware.splitTooltip,
                      position: 'top'
                    }}
                  >
                    <HelpCircle class="w-3.5 h-3.5" />
                  </span>
                </label>
                <div class="md:col-span-8 flex flex-col gap-2 min-w-0">
                  <div class="flex items-center gap-2 min-w-0">
                    <div class="flex-1 min-w-0">
                      <input
                        id="gpu-split-input"
                        type="text"
                        value={splitDraft}
                        oninput={(e) => handleSplitInput(e.currentTarget.value)}
                        placeholder={i18n.t.settings.llm.hardware.splitPlaceholder}
                        spellcheck={false}
                        class="w-full h-10 px-3.5 rounded-xl bg-black/30 border text-xs font-mono text-white placeholder:text-white/25 outline-none transition-colors {splitValid ? 'border-white/10 focus:border-[var(--accent)]' : 'border-rose-500/60 focus:border-rose-400'}"
                      />
                    </div>
                    {#if gpuList.length >= 2}
                      <button
                        type="button"
                        onclick={applyEvenSplit}
                        class="h-10 px-3 shrink-0 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-[11px] font-bold text-white/70 hover:text-white transition-colors cursor-pointer"
                      >
                        {i18n.t.settings.llm.hardware.splitEven}
                      </button>
                    {/if}
                  </div>
                  {#if !splitValid}
                    <p class="text-[11px] text-rose-300/90 leading-snug">{i18n.t.settings.llm.hardware.splitInvalid}</p>
                  {/if}
                </div>
              </div>
            {/if}
          {/if}
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <div class="md:col-span-4 flex items-center gap-1.5 min-w-0">
              <span class="text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] truncate">
                {i18n.t.settings.llm.hardware.versionLabel}
              </span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.hardware.versionTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </div>
            <div class="md:col-span-8 flex flex-col gap-2 min-w-0">
              <span class="text-[11px] font-mono text-white/50">
                {installedVersions[engineKey]
                  ? `${engineKey}: ${installedVersions[engineKey]}${engineInfo?.latest && engineInfo.latest !== installedVersions[engineKey] ? ` → ${engineInfo.latest}` : ''}`
                  : i18n.t.settings.llm.hardware.versionUnknown.replace('{key}', engineKey)}
              </span>
              {#if engineProgress && (engineProgress.stage === 'downloading' || engineProgress.stage === 'extracting')}
                <div class="w-full bg-black/50 rounded-full h-2 overflow-hidden border border-white/5">
                  <div
                    class="bg-gradient-to-r from-blue-500 to-sky-400 h-full rounded-full transition-all duration-200"
                    style="width: {engineProgress.total > 0 ? engineProgress.percent : 0}%"
                  ></div>
                </div>
                <span class="text-[11px] font-mono text-sky-300/80">
                  {engineProgress.message}
                  {#if engineProgress.total > 0}
                    {` • ${formatEngineBytes(engineProgress.downloaded)} / ${formatEngineBytes(engineProgress.total)}`}
                  {/if}
                </span>
              {/if}
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onclick={() => void handleCheckEngine()}
                  class="h-7 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-[10px] font-bold text-white/60 hover:text-white transition-colors cursor-pointer"
                >
                  {i18n.t.settings.llm.engine.checkEngine}
                </button>
                <button
                  type="button"
                  onclick={() => void copyDiagnostics()}
                  class="h-7 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-[10px] font-bold text-white/60 hover:text-white transition-colors cursor-pointer"
                >
                  {i18n.t.settings.llm.engine.copyDiagnostics}
                </button>
              </div>
            </div>
          </div>
          {#if !backendInstalled}
            <div class="grid grid-cols-1 md:grid-cols-12 items-start gap-2 md:gap-6 min-w-0">
              <span class="hidden md:block md:col-span-4"></span>
              <div class="md:col-span-8 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-col gap-1.5 min-w-0">
                <span class="text-xs font-bold text-rose-200">
                  {i18n.t.settings.llm.engine.notInstalled.replace('{key}', engineKey)}
                </span>
                {#if backendMissing.length > 0}
                  <span class="text-[11px] font-mono text-rose-200/80 break-words">{backendMissing.join(', ')}</span>
                {/if}
              </div>
            </div>
          {:else if backendDeviceWarning}
            <div class="grid grid-cols-1 md:grid-cols-12 items-start gap-2 md:gap-6 min-w-0">
              <span class="hidden md:block md:col-span-4"></span>
              <div class="md:col-span-8 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col gap-1.5 min-w-0">
                <span class="text-xs font-bold text-amber-200">
                  {i18n.t.settings.llm.engine.noDevices.replace('{key}', engineKey)}
                </span>
              </div>
            </div>
          {/if}
        </div>
      </SettingsCard>
      <SettingsCard>
        <SettingsSectionHeader icon={Gauge} title={i18n.t.settings.llm.performance.section} />
        <div class="flex flex-col gap-4 min-w-0">
          <div class="flex flex-col sm:flex-row items-center gap-4 min-w-0">
            <label
              for="gpu-layers-slider"
              class="w-full sm:w-44 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] shrink-0 flex items-center gap-1.5 min-w-0"
            >
              <span class="truncate">{i18n.t.settings.llm.performance.gpuLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.performance.gpuTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="flex-1 w-full min-w-0">
              <SowSlider
                min={0}
                max={100}
                step={1}
                showInput={true}
                bind:value={settingsStore.localLlm.gpuLayers}
                onchange={() => settingsStore.saveLocalLlm()}
              />
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <label 
              for="kv-cache-select"
              class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0"
            >
              <span class="truncate">{i18n.t.settings.llm.hardware.kvLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.hardware.kvTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="md:col-span-8 min-w-0">
              <SowSelect
                id="kv-cache-select"
                value={settingsStore.localLlm.kvCacheType}
                options={[
                  { value: 'f16', label: i18n.t.settings.llm.hardware.kvF16 },
                  { value: 'q8_0', label: i18n.t.settings.llm.hardware.kvQ8 },
                  { value: 'q4_1', label: i18n.t.settings.llm.hardware.kvQ41 },
                  { value: 'q4_0', label: i18n.t.settings.llm.hardware.kvQ40 }
                ]}
                onchange={(val) => {
                  settingsStore.localLlm.kvCacheType = val;
                  settingsStore.saveLocalLlm();
                }}
              />
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <label
              for="value-cache-select"
              class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0"
            >
              <span class="truncate">{i18n.t.settings.llm.hardware.valueCacheLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.hardware.valueCacheTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="md:col-span-8 min-w-0">
              <SowSelect
                id="value-cache-select"
                value={llmConfig.valueCacheType || 'auto'}
                options={[
                  {value:'auto', label:i18n.t.settings.llm.hardware.autoValueCache + ' · ' + automaticV.toUpperCase()},
                  {value:'f16', label:'F16'},
                  ...(llmConfig.enableFlashAttention ? ['q8_0','q4_1','q4_0'].map(value => ({value, label:value.toUpperCase()})) : [])
                ]}
                onchange={(val) => { settingsStore.localLlm.valueCacheType = val; settingsStore.saveLocalLlm(); }}
              />
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 pt-1 min-w-0">
            <span class="hidden md:block md:col-span-4"></span>
            <div class="md:col-span-8 flex flex-wrap items-center gap-5 min-w-0">
              <label class="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  bind:checked={settingsStore.localLlm.enableMlock}
                  onchange={() => settingsStore.saveLocalLlm()}
                  class="sr-only peer"
                />
                <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner">
                  {#if settingsStore.localLlm.enableMlock}
                    <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  {/if}
                </div>
                <span class="text-xs font-medium text-white/90">MLock</span>
                <span
                  class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                  use:tooltip={{
                    text: i18n.t.settings.llm.hardware.mlockTooltip,
                    position: 'top'
                  }}
                >
                  <HelpCircle class="w-3.5 h-3.5" />
                </span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={llmConfig.enableFlashAttention}
                  onchange={(event) => {
                    settingsStore.localLlm.enableFlashAttention = event.currentTarget.checked;
                    if (!event.currentTarget.checked && llmConfig.valueCacheType?.startsWith('q')) settingsStore.localLlm.valueCacheType = 'auto';
                    settingsStore.saveLocalLlm();
                  }}
                  class="sr-only peer"
                />
                <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner">
                  {#if settingsStore.localLlm.enableFlashAttention}
                    <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  {/if}
                </div>
                <span class="text-xs font-medium text-white/90">Flash Attention</span>
                <span
                  class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                  use:tooltip={{
                    text: i18n.t.settings.llm.hardware.flashTooltip,
                    position: 'top'
                  }}
                >
                  <HelpCircle class="w-3.5 h-3.5" />
                </span>
              </label>
              {#if serverRunning}
                <button
                  type="button"
                  onclick={() => void handleRestartServer()}
                  disabled={restartingServer}
                  use:tooltip={{ text: i18n.t.settings.llm.hardware.restartServerTip, position: 'top' }}
                  class="h-7 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-[11px] font-bold text-white/70 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <RefreshCw class="w-3 h-3 {restartingServer ? 'animate-spin' : ''}" />
                  <span>{i18n.t.settings.llm.hardware.restartServerBtn}</span>
                </button>
              {/if}
            </div>
          </div>
        <div class="flex flex-col sm:flex-row items-center gap-4 min-w-0">
            <label
              for="batch-size-slider"
              class="w-full sm:w-44 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] shrink-0 flex items-center gap-1.5 min-w-0"
            >
              <span class="truncate">{i18n.t.settings.llm.performance.batchLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.performance.batchTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="flex-1 w-full min-w-0">
              <SowSlider
                min={128}
                max={8192}
                step={128}
                showInput={true}
                bind:value={settingsStore.localLlm.promptBatchSize}
                onchange={() => {
                  settingsStore.localLlm.microBatchSize = Math.min(llmConfig.microBatchSize || 512, llmConfig.promptBatchSize);
                  settingsStore.saveLocalLlm();
                }}
              />
            </div>
          </div>
          <div class="flex flex-col sm:flex-row items-center gap-4 min-w-0">
            <span class="w-full sm:w-44 text-xs font-semibold shrink-0 flex items-center gap-1.5 min-w-0">
              <span class="truncate">{i18n.t.settings.llm.hardware.microBatchLabel} (ubatch)</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{ text: i18n.t.settings.llm.performance.microBatchTooltip, position: 'top' }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </span>
            <div class="flex-1 w-full min-w-0">
              <SowSlider min={32} max={llmConfig.promptBatchSize} step={32} showInput={true}
                bind:value={settingsStore.localLlm.microBatchSize} onchange={() => settingsStore.saveLocalLlm()} />
            </div>
          </div>
          <div class="flex flex-col sm:flex-row items-center gap-4 min-w-0">
            <label 
              for="cpu-threads-slider"
              class="w-full sm:w-44 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] shrink-0 flex items-center gap-1.5 min-w-0"
            >
              <span class="truncate">{i18n.t.settings.llm.performance.threadsLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.performance.threadsTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="flex-1 w-full min-w-0">
              <SowSlider
                min={0}
                max={32}
                step={1}
                showInput={true}
                bind:value={settingsStore.localLlm.cpuThreads}
                onchange={() => settingsStore.saveLocalLlm()}
              />
            </div>
          </div>
        </div>
      </SettingsCard>
      <SettingsCard>
        <SettingsSectionHeader icon={Cpu} title={i18n.t.settings.llm.performance.moeSection} description={i18n.t.voiceTools.moeHelp} />
        <div class="flex flex-col gap-4 min-w-0">
          <div class="flex flex-col sm:flex-row items-center gap-4 min-w-0">
            <label 
              for="cpu-moe-slider"
              class="w-full sm:w-44 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] shrink-0 flex items-center gap-1.5 min-w-0"
            >
              <span class="truncate">{i18n.t.settings.llm.performance.moeLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.performance.moeTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="flex-1 w-full min-w-0">
              <SowSlider
                min={0}
                max={100}
                step={1}
                showInput={true}
                bind:value={settingsStore.localLlm.cpuMoeLayers}
                onchange={() => settingsStore.saveLocalLlm()}
              />
            </div>
          </div>
        {#each ['moeCacheMib','moeCacheCpuShare'] as field}
        <div class="flex flex-col sm:flex-row sm:items-center gap-4">
          <span class="sm:w-44 shrink-0 flex items-center gap-1.5 text-xs font-semibold text-[#D4D4D4]">
            {field==='moeCacheMib'?'MoE cache · MiB':i18n.t.voiceTools.cpuMisses}
            <span
              class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
              use:tooltip={{
                text: field === 'moeCacheMib'
                  ? i18n.t.settings.llm.performance.moeCacheMibTooltip
                  : i18n.t.settings.llm.performance.moeCacheCpuShareTooltip,
                position: 'top'
              }}
            >
              <HelpCircle class="w-3.5 h-3.5" />
            </span>
          </span>
          <div class="flex-1"><SowSlider min={0} max={field==='moeCacheMib'?65536:1} step={field==='moeCacheMib'?1:0.01} showInput={true}
            bind:value={settingsStore.localLlm[field as 'moeCacheMib'|'moeCacheCpuShare']} onchange={()=>settingsStore.saveLocalLlm()}/></div>
        </div>
        {/each}
        </div>
      </SettingsCard>
      <SettingsCard>
        <SettingsSectionHeader
          icon={Layers}
          title={i18n.t.settings.llm.optimizations.cardTitle}
          description={i18n.t.settings.llm.optimizations.cardHint}
        />
        <div class="flex flex-col divide-y divide-white/[0.06] min-w-0">
          <div class="flex items-center gap-3 py-3.5 first:pt-0 min-w-0">
            <SowSwitch
              checked={llmConfig.contextOrderOptimization}
              onchange={(v) => {
                settingsStore.localLlm.contextOrderOptimization = v;
                settingsStore.saveLocalLlm();
              }}
              ariaLabel={i18n.t.settings.llm.optimizations.contextOrderOptimization}
            />
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-xs font-medium text-white/90">{i18n.t.settings.llm.optimizations.contextOrderOptimization}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{ text: i18n.t.settings.llm.optimizations.contextOrderOptimizationTooltip, position: 'top' }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
          <div class="flex flex-col gap-1.5 py-3.5 last:pb-0 min-w-0">
            <div class="flex items-center gap-3 min-w-0">
              <SowSwitch
                checked={llmConfig.isolateBackgroundSlots}
                onchange={(v) => {
                  settingsStore.localLlm.isolateBackgroundSlots = v;
                  settingsStore.saveLocalLlm();
                }}
                ariaLabel={i18n.t.settings.llm.optimizations.backgroundSlotIsolation}
              />
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="text-xs font-medium text-white/90">{i18n.t.settings.llm.optimizations.backgroundSlotIsolation}</span>
                <span
                  class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                  use:tooltip={{ text: i18n.t.settings.llm.optimizations.backgroundSlotIsolationTooltip, position: 'top' }}
                >
                  <HelpCircle class="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
            {#if llmConfig.isolateBackgroundSlots && slotIsolationState}
              <p class="pl-10 text-[11px] leading-snug text-white/45">{slotIsolationState}</p>
            {/if}
          </div>
        </div>
      </SettingsCard>
      <SettingsCard>
        <SettingsSectionHeader
          icon={Terminal}
          title={i18n.t.settings.llm.prompting.cardTitle}
        />
        <div class="flex flex-col gap-4 min-w-0">
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <label for="chat-template-select" class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0">
              <span class="truncate">{i18n.t.settings.llm.prompting.chatTemplateLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.prompting.chatTemplateTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="md:col-span-8 min-w-0">
              <SowSelect
                value={settingsStore.localLlm.chatTemplate}
                options={[
                  { value: 'Auto', label: i18n.t.settings.llm.prompting.chatAuto },
                  { value: 'ChatML', label: 'ChatML' },
                  { value: 'Llama-3', label: 'Llama-3' },
                  { value: 'DeepSeek', label: 'DeepSeek' },
                  { value: 'Qwen', label: 'Qwen' },
                  { value: 'Mistral', label: 'Mistral' },
                  { value: 'Alpaca', label: 'Alpaca' }
                ]}
                onChange={(v) => { settingsStore.localLlm.chatTemplate = v; settingsStore.saveLocalLlm(); }}
              />
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <label for="stop-strings-input" class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0">
              <span class="truncate">{i18n.t.settings.llm.prompting.stopLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.prompting.stopTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="md:col-span-8 min-w-0">
              <input
                id="stop-strings-input"
                type="text"
                bind:value={settingsStore.localLlm.stopStrings}
                oninput={() => settingsStore.saveLocalLlm()}
                placeholder="\nUser:, </s>, <|eot_id|>, <|im_end|>"
                class="w-full h-10 px-3.5 rounded-xl bg-[rgba(15,15,18,0.6)] text-[#e0e0e0] border border-white/15 outline-none focus:border-[var(--accent)] text-xs font-mono placeholder:font-sans placeholder:text-white/25"
              />
            </div>
          </div>
        </div>
      </SettingsCard>
      <SettingsCard>
        <SettingsSectionHeader
          icon={Sliders}
          title={i18n.t.settings.llm.sampling.cardTitle}
        >
          {#snippet toolbar()}
          <div class="flex items-center gap-2 shrink-0 min-w-0">
          <button
            type="button"
            onclick={() => {
              settingsStore.resetAdvancedSampling();
              sow_toast(i18n.t.settings.llm.sampling.resetDone, i18n.t.settings.llm.sampling.cardTitle, 'success', 2500);
            }}
            use:tooltip={{
              text: i18n.t.settings.llm.sampling.resetTooltip,
              position: 'top'
            }}
            class="h-7 px-2.5 rounded-lg bg-white/[0.04] hover:bg-[var(--accent-soft)] border border-white/10 hover:border-[var(--accent-glow)] text-[11px] font-semibold text-white/70 hover:text-[var(--accent-bright)] flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <RefreshCw class="w-3.5 h-3.5" />
            <span>{i18n.t.settings.llm.sampling.resetLabel}</span>
          </button>
          <label class="flex items-center gap-2.5 cursor-pointer select-none shrink-0 min-w-0">
            <input
              type="checkbox"
              bind:checked={settingsStore.localLlm.enableAdvancedSampling}
              onchange={() => settingsStore.saveLocalLlm()}
              class="sr-only peer"
            />
            <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner">
              {#if settingsStore.localLlm.enableAdvancedSampling}
                <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              {/if}
            </div>
            <span class="text-xs font-semibold text-white/90 truncate">
              {i18n.t.settings.llm.sampling.enableLabel}
            </span>
            <span
              class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
              use:tooltip={{
                text: i18n.t.settings.llm.sampling.enableTooltip,
                position: 'top'
              }}
            >
              <HelpCircle class="w-3.5 h-3.5" />
            </span>
          </label>
          </div>
          {/snippet}
        </SettingsSectionHeader>
        <div inert={!settingsStore.localLlm.enableAdvancedSampling} class="divide-y divide-white/[0.06] min-w-0 transition-opacity duration-200 {settingsStore.localLlm.enableAdvancedSampling ? '' : 'opacity-40 grayscale'}">
          {#snippet topKEnabledControls()}
            <SowSlider
              ariaLabel="Top-K"
              class="lg:pl-48"
              showInput={true}
              bind:value={settingsStore.localLlm.topK}
              min={0}
              max={512}
              step={1}
              precision={0}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
          {/snippet}
          {@render samplerGroup('topKEnabled', 'Top-K', i18n.t.settings.llm.sampling.topKTip, topKEnabledControls)}
          {#snippet repeatEnabledControls()}
            <SowSlider
              label={i18n.t.settings.llm.sampling.penaltyStrength}
              tooltip={i18n.t.settings.llm.sampling.repeatTip}
              bind:value={settingsStore.localLlm.repeatPenalty}
              min={1}
              max={2}
              step={0.01}
              precision={2}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
            <SowSlider
              label="Repeat Last N"
              tooltip={i18n.t.settings.llm.sampling.repeatWindowTip}
              bind:value={settingsStore.localLlm.repeatLastN}
              min={1}
              max={32768}
              step={1}
              precision={0}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
          {/snippet}
          {@render samplerGroup('repeatEnabled', 'Repetition Penalty', i18n.t.settings.llm.sampling.repeatTip, repeatEnabledControls)}
          {#snippet minPEnabledControls()}
            <SowSlider
              ariaLabel="Min-P"
              class="lg:pl-48"
              showInput={true}
              bind:value={settingsStore.localLlm.minP}
              min={0}
              max={1}
              step={0.01}
              precision={2}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
          {/snippet}
          {@render samplerGroup('minPEnabled', i18n.t.settings.llm.sampling.minPLabel, i18n.t.settings.llm.sampling.minPTooltip, minPEnabledControls)}
          {#snippet adaptivePEnabledControls()}
            <SowSlider
              label={i18n.t.settings.llm.sampling.adaptiveTargetLabel}
              tooltip={i18n.t.settings.llm.sampling.adaptiveTargetTip}
              bind:value={settingsStore.localLlm.adaptiveTarget}
              min={0}
              max={1}
              step={0.01}
              precision={2}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
            <SowSlider
              label={i18n.t.settings.llm.sampling.adaptiveDecayLabel}
              tooltip={i18n.t.settings.llm.sampling.adaptiveDecayTip}
              bind:value={settingsStore.localLlm.adaptiveDecay}
              min={0}
              max={0.99}
              step={0.01}
              precision={2}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
          {/snippet}
          {@render samplerGroup('adaptivePEnabled', 'Adaptive-P', i18n.t.settings.llm.sampling.adaptiveTip, adaptivePEnabledControls)}
          {#snippet topNSigmaEnabledControls()}
            <SowSlider
              ariaLabel="Top-nσ"
              class="lg:pl-48"
              showInput={true}
              bind:value={settingsStore.localLlm.topNSigma}
              min={0.1}
              max={10}
              step={0.1}
              precision={1}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
          {/snippet}
          {@render samplerGroup('topNSigmaEnabled', 'Top-nσ', i18n.t.settings.llm.sampling.sigmaValueTip, topNSigmaEnabledControls)}
          {#snippet dynamicTempEnabledControls()}
            <SowSlider
              label={i18n.t.settings.llm.sampling.dynMinLabel}
              tooltip={i18n.t.settings.llm.sampling.dynMinTooltip}
              bind:value={settingsStore.localLlm.dynamicTempMin}
              min={0}
              max={2}
              step={0.05}
              precision={2}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
            <SowSlider
              label={i18n.t.settings.llm.sampling.dynMaxLabel}
              tooltip={i18n.t.settings.llm.sampling.dynMaxTooltip}
              bind:value={settingsStore.localLlm.dynamicTempMax}
              min={0}
              max={2}
              step={0.05}
              precision={2}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
          {/snippet}
          {@render samplerGroup('dynamicTempEnabled', i18n.t.settings.llm.sampling.tempSection, i18n.t.settings.llm.sampling.dynMinTooltip, dynamicTempEnabledControls)}
          {#snippet xtcEnabledControls()}
            <SowSlider
              label={i18n.t.settings.llm.sampling.xtcProbLabel}
              tooltip={i18n.t.settings.llm.sampling.xtcProbTooltip}
              bind:value={settingsStore.localLlm.xtcProbability}
              min={0}
              max={1}
              step={0.01}
              precision={2}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
            <SowSlider
              label={i18n.t.settings.llm.sampling.xtcThreshLabel}
              tooltip={i18n.t.settings.llm.sampling.xtcThreshTooltip}
              bind:value={settingsStore.localLlm.xtcThreshold}
              min={0}
              max={1}
              step={0.01}
              precision={2}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
          {/snippet}
          {@render samplerGroup('xtcEnabled', 'XTC', i18n.t.settings.llm.sampling.xtcProbTooltip, xtcEnabledControls)}
          {#snippet dryEnabledControls()}
            <SowSlider
              label={i18n.t.settings.llm.sampling.dryMultLabel}
              tooltip={i18n.t.settings.llm.sampling.dryMultTooltip}
              bind:value={settingsStore.localLlm.dryMultiplier}
              min={0}
              max={2}
              step={0.05}
              precision={2}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
            <SowSlider
              label={i18n.t.settings.llm.sampling.dryBaseLabel}
              tooltip={i18n.t.settings.llm.sampling.dryBaseTooltip}
              bind:value={settingsStore.localLlm.dryBase}
              min={1}
              max={3}
              step={0.05}
              precision={2}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
            <SowSlider
              label={i18n.t.settings.llm.sampling.dryLenLabel}
              tooltip={i18n.t.settings.llm.sampling.dryLenTooltip}
              bind:value={settingsStore.localLlm.dryAllowedLength}
              min={1}
              max={10}
              step={1}
              precision={0}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
            <SowSlider
              label="DRY Penalty Last N"
              tooltip={i18n.t.settings.llm.sampling.dryWindowTip}
              bind:value={settingsStore.localLlm.dryPenaltyLastN}
              min={0}
              max={32768}
              step={1}
              precision={0}
              accentColor="cyan"
              onChange={() => settingsStore.saveLocalLlm()}
            />
          {/snippet}
          {@render samplerGroup('dryEnabled', 'DRY', i18n.t.settings.llm.sampling.dryMultTooltip, dryEnabledControls)}
        </div>
      </SettingsCard>
      <SettingsCard>
        <SettingsSectionHeader icon={Zap} title={tDv.mtpSection} />
        <div class="flex flex-col gap-4 min-w-0">
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <span class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0">
              <span class="truncate">{tDv.mtpEnable}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{ text: tDv.mtpEnableTip, position: 'top' }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </span>
            <div class="md:col-span-8 min-w-0">
              <SowSwitch
                checked={settingsStore.localLlm.draftEnabled}
                onchange={(v) => {
                  settingsStore.localLlm.draftEnabled = v;
                  settingsStore.saveLocalLlm();
                }}
                ariaLabel={tDv.mtpEnable}
              />
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <label for="mtp-draft-select" class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0">
              <span class="truncate">{tDv.mtpFileLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{ text: tDv.mtpFileTip, position: 'top' }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="md:col-span-8 min-w-0 flex items-center gap-2">
              <div class="flex-1 min-w-0">
                <SowSelect
                  id="mtp-draft-select"
                  bind:value={settingsStore.localLlm.draftFile}
                  options={draftOptions}
                  placeholder={tDv.mtpFilePh}
                  disabled={!settingsStore.localLlm.draftEnabled}
                  searchable={true}
                  onchange={() => settingsStore.saveLocalLlm()}
                />
              </div>
              {#if settingsStore.localLlm.draftFile}
                <button
                  type="button"
                  onclick={clearDraftFile}
                  disabled={!settingsStore.localLlm.draftEnabled}
                  class="p-2 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                  use:tooltip={{ text: tDv.clearFile, position: 'top' }}
                >
                  <X class="w-4 h-4" />
                </button>
              {/if}
            </div>
          </div>
          {#if settingsStore.localLlm.draftEnabled && !settingsStore.localLlm.draftFile?.trim()}
            <p class="text-[11px] text-amber-300/80 italic">{tDv.mtpNoFileHint}</p>
          {/if}
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <label for="mtp-draft-max" class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0">
              <span class="truncate">{tDv.mtpMaxLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{ text: tDv.mtpMaxTip, position: 'top' }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="md:col-span-8 min-w-0 max-w-56">
              <SowSpinBox
                id="mtp-draft-max"
                min={1}
                max={64}
                step={1}
                bind:value={settingsStore.localLlm.draftMax}
                disabled={!settingsStore.localLlm.draftEnabled}
                onchange={() => settingsStore.saveLocalLlm()}
              />
            </div>
          </div>
        </div>
        <SettingsSectionHeader icon={Eye} title={tDv.mmprojSection} />
        <div class="flex flex-col gap-4 min-w-0">
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <span class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0">
              <span class="truncate">{tDv.mmprojEnable}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{ text: tDv.mmprojEnableTip, position: 'top' }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </span>
            <div class="md:col-span-8 min-w-0">
              <SowSwitch
                checked={settingsStore.localLlm.mmprojEnabled}
                onchange={(v) => {
                  settingsStore.localLlm.mmprojEnabled = v;
                  settingsStore.saveLocalLlm();
                }}
                ariaLabel={tDv.mmprojEnable}
              />
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-6 min-w-0">
            <label for="mmproj-file-select" class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0">
              <span class="truncate">{tDv.mmprojFileLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{ text: tDv.mmprojFileTip, position: 'top' }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="md:col-span-8 min-w-0 flex items-center gap-2">
              <div class="flex-1 min-w-0">
                <SowSelect
                  id="mmproj-file-select"
                  bind:value={settingsStore.localLlm.mmprojFile}
                  options={mmprojOptions}
                  placeholder={mmprojAutoFile || tDv.mmprojFilePh}
                  disabled={!settingsStore.localLlm.mmprojEnabled}
                  searchable={true}
                  onchange={() => settingsStore.saveLocalLlm()}
                />
              </div>
              {#if mmprojAutoFile && !settingsStore.localLlm.mmprojFile?.trim()}
                <span class="px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300 shrink-0" use:tooltip={{ text: mmprojAutoFile, position: 'top' }}>{tDv.mmprojAutoBadge}</span>
              {/if}
              {#if settingsStore.localLlm.mmprojFile}
                <button
                  type="button"
                  onclick={clearMmprojFile}
                  disabled={!settingsStore.localLlm.mmprojEnabled}
                  class="p-2 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                  use:tooltip={{ text: tDv.clearFile, position: 'top' }}
                >
                  <X class="w-4 h-4" />
                </button>
              {/if}
            </div>
          </div>
          {#if settingsStore.localLlm.mmprojEnabled && !settingsStore.localLlm.mmprojFile?.trim() && !mmprojAutoFile}
            <p class="text-[11px] text-amber-300/80 italic">{tDv.mmprojNoFileHint}</p>
          {/if}
        </div>
      </SettingsCard>
      <SettingsCard>
        <SettingsSectionHeader
          icon={Code}
          title={i18n.t.settings.llm.performance.customLabel}
        />
        <div class="flex flex-col gap-4 min-w-0">
          <div class="grid grid-cols-1 md:grid-cols-12 items-start gap-2 md:gap-6 pt-2 min-w-0">
            <label for="custom-args-input" class="md:col-span-4 text-xs font-semibold text-[#D4D4D4] font-['Inter_Tight',sans-serif] flex items-center gap-1.5 min-w-0 pt-2">
              <span class="truncate">{i18n.t.settings.llm.performance.customLabel}</span>
              <span
                class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
                use:tooltip={{
                  text: i18n.t.settings.llm.performance.customTooltip,
                  position: 'top'
                }}
              >
                <HelpCircle class="w-3.5 h-3.5" />
              </span>
            </label>
            <div class="md:col-span-8 min-w-0 flex flex-col gap-3">

              <div class="relative w-full min-w-0">
                <textarea
                  id="custom-args-input"
                  use:auto_grow={{ min: 64, max: 280, value: settingsStore.localLlm.customArgs }}
                  bind:value={settingsStore.localLlm.customArgs}
                  oninput={() => settingsStore.saveLocalLlm()}
                  placeholder={i18n.t.settings.llm.performance.customPlaceholder}
                  class="w-full min-h-[64px] p-3 rounded-xl bg-[rgba(10,10,15,0.6)] text-[#e0e0e0] border border-white/15 outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent-glow)] text-xs font-mono leading-relaxed placeholder:font-sans placeholder:text-white/25 transition-all"
                ></textarea>
              </div>


              <div class="flex flex-col gap-1.5 pt-1">
                <div class="text-[11px] font-medium text-white/50 flex items-center gap-1.5">
                  <Code class="w-3 h-3 text-emerald-400" />
                  <span>{i18n.t.settings.llm.performance.customPreviewLabel}</span>
                </div>
                <div class="min-h-[32px] p-2 rounded-xl bg-black/30 border border-white/10 flex flex-wrap gap-1.5 items-center">
                  {#if parsedCustomArgs.length > 0}
                    {#each parsedCustomArgs as arg}
                      <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-xs font-mono">
                        <span class="font-bold text-[var(--accent)]">{arg.flag}</span>
                        {#if arg.val !== undefined}
                          <span class="text-white/90">{arg.val}</span>
                        {/if}
                      </span>
                    {/each}
                  {:else}
                    <span class="text-[11px] text-white/30 italic px-1 font-sans">
                      {i18n.t.settings.llm.performance.customNoArgs}
                    </span>
                  {/if}
                </div>
              </div>
            </div>
          </div>
        </div>
      </SettingsCard>
    </div>
  {/if}
</div>
