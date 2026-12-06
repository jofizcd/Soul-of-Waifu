<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { fade } from 'svelte/transition';
  import {
    Gauge,
    Activity,
    CheckCircle2,
    AlertCircle,
    Clock,
    FileText,
    RotateCcw,
    SlidersHorizontal,
    Cpu,
  } from 'lucide-svelte';
  import { modelsStore, pickLoadedModel } from '../../stores/models.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruModalBenchmark, enModalBenchmark } from '../../i18n/modal_benchmark';
  import { runLlamaBenchmark, resolveEngineKey, type BenchResult } from '../../ipc';
  import type { StoredBenchmark } from '../../types/models';
  import SowSelect from '../ui/SowSelect.svelte';
  import SowSpinBox from '../ui/SowSpinBox.svelte';
  interface Props {
    onSaved?: () => void;
  }
  let { onSaved }: Props = $props();
  const t = $derived(i18n.pick(ruModalBenchmark, enModalBenchmark));
  const STORAGE_KEY_BENCH = 'sow_last_benchmark_result';
  type BenchStage = 'idle' | 'stopping' | 'benchmarking' | 'done' | 'error';
  let selectedModelPath = $state('');
  let promptTokens = $state(512);
  let genTokens = $state(128);
  let isRunning = $state(false);
  let currentStage = $state<BenchStage>('idle');
  let statusMessage = $state('');
  let liveBenchMessage = $state('');
  let errorMessage = $state<string | null>(null);
  let lastResult = $state<StoredBenchmark | null>(null);
  let resultIsFresh = $state(false);
  let stoppedModelPath = $state('');
  const selectedModel = $derived(
    modelsStore.models.find((m) => m.fullPath === selectedModelPath) || null,
  );
  const modelSelectOptions = $derived.by(() => {
    if (modelsStore.models.length === 0) {
      return [{ value: '', label: t.noLocalModels, disabled: true }];
    }
    return modelsStore.models.map((m) => ({
      value: m.fullPath || m.fileName,
      label: m.fileName,
      sublabel: `${m.quantization} • ${m.sizeFormatted}`,
    }));
  });

  const serverBusy = $derived(
    modelsStore.serverStatus.status === 'running' || modelsStore.serverStatus.status === 'starting',
  );

  const llm = $derived(settingsStore.localLlm);
  const gpuLayersLabel = $derived(llm.gpuLayers >= 99 ? t.paramAll : String(llm.gpuLayers));
  const mainGpuLabel = $derived(llm.mainGpu >= 0 ? String(llm.mainGpu) : t.paramAuto);
  const tensorSplitLabel = $derived(llm.tensorSplit?.trim() ? llm.tensorSplit.trim() : t.paramAuto);

  $effect(() => {
    if (selectedModelPath) return;
    if (modelsStore.models.length === 0) return;
    const loaded = pickLoadedModel(modelsStore.models, modelsStore.serverStatus.activeModelPath);
    selectedModelPath = loaded?.fullPath || modelsStore.models[0]?.fullPath || '';
  });

  onMount(() => {
    loadSavedBenchmark();
    let benchUnlisten: (() => void) | null = null;
    let disposed = false;
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      import('@tauri-apps/api/event')
        .then(({ listen }) => {
          return listen<{ stage: string; message: string }>('bench://progress', (event) => {
            if (event.payload.stage === 'running') liveBenchMessage = event.payload.message;
          });
        })
        .then((u) => {
          if (disposed) {
            try {
              const r = (u as any)?.();
              if (r && typeof r.catch === 'function') r.catch(() => {});
            } catch {}
          } else {
            benchUnlisten = u;
          }
        })
        .catch(() => {});
    }
    return () => {
      disposed = true;
      try {
        const r = (benchUnlisten as any)?.();
        if (r && typeof r.catch === 'function') r.catch(() => {});
      } catch {}
      benchUnlisten = null;
    };
  });

  function loadSavedBenchmark() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY_BENCH);
      if (raw) lastResult = JSON.parse(raw);
    } catch {}
  }

  function saveBenchmarkResult(res: StoredBenchmark) {
    lastResult = res;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY_BENCH, JSON.stringify(res));
      } catch {}
    }
    onSaved?.();
  }

  async function handleStartBenchmark() {
    if (isRunning) return;
    if (!modelsStore.isEngineInstalled) {
      sow_toast(
        i18n.t.settings.llm.engine.notInstalled.replace('{key}', modelsStore.engineKey),
        t.title,
        'warning',
        6000,
      );
      return;
    }
    if (!selectedModelPath) {
      sow_toast(t.toasts.selectModelFirst, t.title, 'warning');
      return;
    }

    const model = selectedModel;
    const fileName = model?.fileName || selectedModelPath.split(/[\\/]/).pop() || 'Model';
    const quant = model?.quantization || 'GGUF';
    const wasBusy = serverBusy;
    const resumePath = wasBusy
      ? modelsStore.serverStatus.activeModelPath || model?.fullPath || selectedModelPath
      : '';

    if (wasBusy) {
      const ok = await dialogStore.confirm(
        t.confirmStopTitle,
        t.confirmStopText.replace('{name}', fileName),
        t.confirmStopConfirm,
        t.cancel,
        true,
      );
      if (!ok) return;
    }

    isRunning = true;
    currentStage = 'stopping';
    errorMessage = null;
    resultIsFresh = false;
    statusMessage = t.stoppingServer;
    liveBenchMessage = '';
    stoppedModelPath = '';

    try {
      if (wasBusy) {
        await modelsStore.stopServer();
        await new Promise((r) => setTimeout(r, 600));
      }
      currentStage = 'benchmarking';
      statusMessage = t.runningLlamaBench;
      const engine = resolveEngineKey(llm.computeDevice, llm.gpuBackend);
      const res: BenchResult = await runLlamaBenchmark(selectedModelPath, {
        engine,
        gpuLayers: llm.gpuLayers ?? 99,
        promptTokens,
        genTokens,
        mainGpu: llm.mainGpu ?? -1,
        tensorSplit: llm.tensorSplit || '',
      });
      const stored: StoredBenchmark = {
        modelPath: selectedModelPath,
        fileName,
        quantization: quant,
        ppS: res.ppS,
        ppStd: res.ppStd,
        ppTest: res.ppTest || `pp${promptTokens}`,
        tgS: res.tgS,
        tgStd: res.tgStd,
        tgTest: res.tgTest || `tg${genTokens}`,
        backend: res.backend || llm.gpuBackend,
        timestamp: Date.now(),
        gpuLayers: llm.gpuLayers ?? 99,
      };
      saveBenchmarkResult(stored);
      currentStage = 'done';
      statusMessage = t.benchmarkFinished;
      resultIsFresh = true;
      if (wasBusy) stoppedModelPath = resumePath;
      sow_toast(t.toasts.benchmarkSuccess, t.title, 'success', 3000);
    } catch (err) {
      currentStage = 'error';
      const msg = err instanceof Error ? err.message : String(err);
      errorMessage = msg;
      statusMessage = t.benchmarkError;
      sow_toast(t.toasts.benchmarkError.replace('{error}', msg), t.title, 'error', 5000);
    } finally {
      isRunning = false;
      liveBenchMessage = '';
    }
  }

  async function handleRelaunch() {
    const path = stoppedModelPath || selectedModelPath;
    if (!path || isRunning) return;
    try {
      await modelsStore.startServer(path);
      const name = path.split(/[\\/]/).pop() || path;
      sow_toast(t.toasts.relaunched.replace('{name}', name), t.title, 'success');
      stoppedModelPath = '';
    } catch (e) {
      sow_toast(t.toasts.relaunchFailed.replace('{error}', String(e)), t.title, 'error');
    }
  }

  function formatTime(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
  }

  function getPerformanceBadge(tg: number) {
    if (tg >= 35) return t.badges.ultraFast;
    if (tg >= 18) return t.badges.comfortable;
    if (tg >= 9) return t.badges.moderate;
    return t.badges.slow;
  }

  const result = $derived(lastResult);
  const badge = $derived(result ? getPerformanceBadge(result.tgS) : null);
  const statusTone = $derived(
    currentStage === 'error'
      ? 'text-rose-300'
      : currentStage === 'done'
        ? 'text-emerald-300'
        : 'text-white/60',
  );
  const stageLabel = $derived(
    currentStage === 'benchmarking' || currentStage === 'stopping'
      ? t.statusRunning
      : currentStage === 'done'
        ? t.statusDone
        : currentStage === 'error'
          ? t.statusError
          : t.statusIdle,
  );
</script>

<div class="flex flex-col gap-5" transition:fade={{ duration: 150 }}>
  <div class="glass-card rounded-2xl border border-[var(--glass-border)] p-6 flex items-start gap-4">
    <div class="w-11 h-11 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/70 shrink-0">
      <Gauge class="w-5 h-5" />
    </div>
    <div class="flex flex-col gap-1 min-w-0">
      <h2 class="text-sm font-bold text-white">{t.title}</h2>
      <p class="text-xs text-white/50 leading-relaxed">{t.subtitle}</p>
    </div>
  </div>

  <div class="glass-card rounded-2xl border border-[var(--glass-border)] p-6 flex flex-col gap-6">
    <div class="flex flex-col gap-2">
      <label class="text-[11px] font-semibold uppercase tracking-wider text-white/50 flex items-center gap-2" for="bench-model">
        <FileText class="w-3.5 h-3.5" />
        <span>{t.selectModelLabel}</span>
      </label>
      <SowSelect
        id="bench-model"
        value={selectedModelPath}
        options={modelSelectOptions}
        onchange={(val) => { selectedModelPath = val; }}
        disabled={isRunning || modelsStore.models.length === 0}
        placeholder={modelsStore.models.length === 0 ? t.noLocalModels : t.selectModelPlaceholder}
      />
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
      <div class="flex flex-col gap-2">
        <span class="text-[11px] font-semibold uppercase tracking-wider text-white/50">{t.promptTokensLabel}</span>
        <SowSpinBox bind:value={promptTokens} min={64} max={4096} step={64} disabled={isRunning} />
        <span class="text-[10px] text-white/35">{t.contextSizeHint}</span>
      </div>
      <div class="flex flex-col gap-2">
        <span class="text-[11px] font-semibold uppercase tracking-wider text-white/50">{t.genTokensLabel}</span>
        <SowSpinBox bind:value={genTokens} min={32} max={1024} step={32} disabled={isRunning} />
        <span class="text-[10px] text-white/35">{t.replyLengthHint}</span>
      </div>
    </div>

    <div class="rounded-xl border border-white/10 bg-white/[0.02] p-4 flex flex-col gap-3">
      <div class="flex items-center gap-2 text-white/55">
        <SlidersHorizontal class="w-3.5 h-3.5" />
        <span class="text-[11px] font-semibold uppercase tracking-wider">{t.paramsTitle}</span>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div class="flex flex-col gap-0.5">
          <span class="text-[10px] text-white/35 flex items-center gap-1"><Cpu class="w-3 h-3" />{t.paramGpuLayers}</span>
          <span class="text-xs font-mono text-white/85">{gpuLayersLabel}</span>
        </div>
        <div class="flex flex-col gap-0.5">
          <span class="text-[10px] text-white/35">{t.paramMainGpu}</span>
          <span class="text-xs font-mono text-white/85">{mainGpuLabel}</span>
        </div>
        <div class="flex flex-col gap-0.5">
          <span class="text-[10px] text-white/35">{t.paramTensorSplit}</span>
          <span class="text-xs font-mono text-white/85 truncate" title={tensorSplitLabel}>{tensorSplitLabel}</span>
        </div>
        <div class="flex flex-col gap-0.5">
          <span class="text-[10px] text-white/35">{t.paramBackend}</span>
          <span class="text-xs font-mono text-white/85 uppercase">{modelsStore.engineKey}</span>
        </div>
      </div>
      <p class="text-[10px] text-white/35 leading-relaxed">{t.paramsHint}</p>
    </div>

    {#if !modelsStore.isEngineInstalled}
      <div class="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] p-3 text-[11px] text-rose-200/90 leading-relaxed">
        {i18n.t.settings.llm.engine.notInstalled.replace('{key}', modelsStore.engineKey)}
      </div>
    {/if}

    <div class="flex items-center justify-between gap-4 flex-wrap">
      <div class="flex items-center gap-2 text-[11px] {statusTone}">
        <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
        <span class="font-medium">{statusMessage || stageLabel}</span>
      </div>
      <button
        type="button"
        onclick={handleStartBenchmark}
        disabled={isRunning || !selectedModelPath || !modelsStore.isEngineInstalled}
        class="px-5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Gauge class="w-4 h-4 {isRunning ? 'animate-spin' : ''}" />
        <span>{isRunning ? t.benchmarking : t.startBenchmark}</span>
      </button>
    </div>
  </div>

  {#if isRunning}
    <div class="glass-card rounded-2xl border border-[var(--glass-border)] p-5 flex flex-col gap-3">
      <div class="flex items-center gap-2.5">
        <Activity class="w-4 h-4 text-white/60 animate-pulse" />
        <span class="text-xs font-semibold text-white/80">{statusMessage}</span>
      </div>
      {#if liveBenchMessage}
        <p class="text-[11px] text-white/55 font-mono bg-black/30 px-3 py-2 rounded-lg border border-white/5 truncate">
          {liveBenchMessage}
        </p>
      {/if}
      <div class="w-full bg-black/40 rounded-full h-1 overflow-hidden">
        <div class="bg-white/30 h-full rounded-full animate-pulse w-full"></div>
      </div>
      <p class="text-[10px] text-white/35 leading-relaxed">{t.progressNotice}</p>
    </div>
  {/if}

  {#if errorMessage}
    <div class="glass-card rounded-2xl border border-rose-500/25 bg-rose-500/[0.05] p-5 flex items-start gap-3">
      <AlertCircle class="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
      <div class="flex flex-col gap-1 min-w-0">
        <span class="text-xs font-semibold text-rose-200">{t.benchmarkError}</span>
        <p class="text-[11px] font-mono text-rose-200/75 break-words">{errorMessage}</p>
      </div>
    </div>
  {/if}

  {#if stoppedModelPath && !isRunning && !serverBusy}
    <div class="glass-card rounded-2xl border border-[var(--glass-border)] p-5 flex items-center justify-between gap-4 flex-wrap">
      <div class="flex items-center gap-3 min-w-0">
        <RotateCcw class="w-4 h-4 text-white/50 shrink-0" />
        <p class="text-[11px] text-white/55 leading-relaxed">{t.relaunchHint}</p>
      </div>
      <button
        type="button"
        onclick={handleRelaunch}
        class="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer shrink-0"
      >
        <RotateCcw class="w-3.5 h-3.5" />
        <span>{t.relaunchModel}</span>
      </button>
    </div>
  {/if}

  {#if result}
    <div class="glass-card rounded-2xl border border-[var(--glass-border)] p-6 flex flex-col gap-5">
      <div class="flex items-center justify-between gap-3 flex-wrap border-b border-white/10 pb-4">
        <div class="flex items-center gap-2.5 min-w-0">
          <CheckCircle2 class="w-4 h-4 text-emerald-400/90 shrink-0" />
          <span class="text-xs font-semibold text-white">{resultIsFresh ? t.measuredResultLabel : t.lastResultLabel}</span>
          <span class="text-xs font-mono text-white/70 truncate max-w-[220px]">{result.fileName}</span>
          <span class="text-[10px] font-mono text-white/45 border border-white/10 rounded px-1.5 py-0.5">{result.quantization}</span>
        </div>
        <span class="text-[10px] font-mono text-white/40 flex items-center gap-1.5">
          <Clock class="w-3 h-3" />
          <span>{formatTime(result.timestamp)}</span>
        </span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="rounded-xl border border-white/10 bg-white/[0.02] p-5 flex flex-col gap-1.5">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-white/55">{t.promptProcessingTitle}</span>
            <span class="text-[10px] font-mono text-white/40">{result.ppTest}</span>
          </div>
          <div class="flex items-baseline gap-2">
            <span class="text-3xl font-bold font-mono text-white tracking-tight">{result.ppS.toFixed(1)}</span>
            <span class="text-xs text-white/50">{t.tokensPerSec}</span>
            {#if result.ppStd > 0}
              <span class="text-[11px] font-mono text-white/40">± {result.ppStd.toFixed(1)}</span>
            {/if}
          </div>
          <p class="text-[11px] text-white/45 leading-relaxed">{t.promptProcessingDesc}</p>
        </div>

        <div class="rounded-xl border border-white/10 bg-white/[0.02] p-5 flex flex-col gap-1.5">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-white/55">{t.tokenGenerationTitle}</span>
            <span class="text-[10px] font-mono text-white/40">{result.tgTest}</span>
          </div>
          <div class="flex items-baseline gap-2">
            <span class="text-3xl font-bold font-mono text-white tracking-tight">{result.tgS.toFixed(1)}</span>
            <span class="text-xs text-white/50">{t.tokensPerSec}</span>
            {#if result.tgStd > 0}
              <span class="text-[11px] font-mono text-white/40">± {result.tgStd.toFixed(1)}</span>
            {/if}
          </div>
          <p class="text-[11px] text-white/45 leading-relaxed">{t.tokenGenerationDesc}</p>
        </div>
      </div>

      {#if badge}
        <div class="rounded-xl border border-white/10 bg-white/[0.02] p-4 flex flex-col gap-1">
          <span class="text-xs font-semibold text-white/85">{badge.text}</span>
          <p class="text-[11px] text-white/50 leading-relaxed">{badge.desc}</p>
        </div>
      {/if}

      <div class="flex items-center gap-5 text-[11px] text-white/40 font-mono flex-wrap">
        <span>{t.backendLabel}: <b class="text-white/75">{result.backend}</b></span>
        <span>{t.layersLabel}: <b class="text-white/75">{result.gpuLayers}</b></span>
      </div>
    </div>
  {:else if !isRunning}
    <div class="glass-card rounded-2xl border border-[var(--glass-border)] p-10 flex flex-col items-center justify-center text-center gap-2">
      <Gauge class="w-8 h-8 text-white/15" />
      <p class="text-xs text-white/45">{t.noResultHint}</p>
    </div>
  {/if}
</div>
