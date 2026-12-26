<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import { modelsStore, pickLoadedModel } from '../../stores/models.svelte';
  import { nav } from '../../stores/navigation.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import type { LocalGgufModelItem } from '../../types/contracts';
  import {
    AlertTriangle,
    Boxes,
    Cpu,
    Loader2,
    Play,
    RefreshCw,
    Search,
    Settings,
    Square,
    Star,
    X,
  } from 'lucide-svelte';

  let { anchor, onclose }: { anchor: HTMLElement | null; onclose: () => void } = $props();

  const MENU_WIDTH = 392;
  let panelEl = $state<HTMLDivElement | null>(null);
  let panelStyle = $state('');
  let filter = $state('');
  let busyAction = $state<'' | 'refresh' | 'unload' | 'restart'>('');
  let busyModelId = $state('');

  const tMenu = $derived(i18n.t.sidebar.quickMenu);
  const tModels = $derived(i18n.t.models.view);
  const status = $derived(modelsStore.serverStatus.status || 'stopped');
  const isRunning = $derived(status === 'running');
  const isStarting = $derived(status === 'starting');
  const isError = $derived(status === 'error');
  const activePath = $derived(modelsStore.serverStatus.activeModelPath || '');
  const engineInstalled = $derived(modelsStore.isEngineInstalled);
  const engineKey = $derived(modelsStore.engineKey);
  const busyAny = $derived(busyAction !== '' || busyModelId !== '');
  const layersInfo = $derived.by(() => {
    const off = modelsStore.serverStatus.offloadedLayers;
    const total = modelsStore.serverStatus.totalLayers;
    return typeof off === 'number' && typeof total === 'number' && total > 0 ? { off, total } : null;
  });

  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return {
      destroy() {
        node.remove();
      },
    };
  }

  function modelLabel(model: LocalGgufModelItem): string {
    return (model.fileName || '').replace(/\.gguf$/i, '') || model.id;
  }

  function normalizePath(path: string): string {
    return (path || '').replace(/\\/g, '/');
  }

  function matchesActive(model: LocalGgufModelItem): boolean {
    if (!activePath) return false;
    const active = normalizePath(activePath);
    const full = normalizePath(model.fullPath);
    return full === active || active === model.fileName || active.endsWith('/' + model.fileName);
  }

  const currentModel = $derived.by(() => {
    const found =
      modelsStore.models.find((m) => matchesActive(m)) ||
      pickLoadedModel(modelsStore.models, activePath);
    if (found) {
      return {
        name: modelLabel(found),
        meta: [found.quantization, found.sizeFormatted].filter(Boolean).join(' · '),
        model: found as LocalGgufModelItem | undefined,
      };
    }
    if (!activePath) return null;
    const fileName = activePath.split(/[\\/]/).pop() || activePath;
    const base = fileName.replace(/\.gguf$/i, '');
    const quantMatch = base.match(/[-.]?(IQ[1-4]_[A-Z0-9_]+|Q[0-9]_[A-Z0-9_]+|Q[0-9]_[0-9]|F16|F32|BF16)$/i);
    const quant = quantMatch ? quantMatch[1].toUpperCase() : '';
    const name = quant ? base.replace(new RegExp(`[-.]?${quantMatch![1]}$`, 'i'), '') : base;
    return { name: name || base, meta: quant, model: undefined as LocalGgufModelItem | undefined };
  });

  function isRowLoaded(model: LocalGgufModelItem): boolean {
    if (!isRunning) return false;
    return matchesActive(model) || (!!currentModel?.model && currentModel.model.id === model.id);
  }

  function isRowStarting(model: LocalGgufModelItem): boolean {
    if (!isStarting) return false;
    return matchesActive(model) || (!!currentModel?.model && currentModel.model.id === model.id);
  }

  const defaultModel = $derived(
    modelsStore.models.find((m) => m.id === modelsStore.selectedModelId) ||
      pickLoadedModel(modelsStore.models, activePath) ||
      modelsStore.models[0] ||
      null,
  );

  const orderedModels = $derived.by(() => {
    const q = filter.trim().toLowerCase();
    const list = modelsStore.models.filter((m) => {
      if (!q) return true;
      const hay = `${m.fileName} ${m.quantization || ''} ${m.gguf?.architecture || ''}`.toLowerCase();
      return hay.includes(q);
    });
    const selectedId = modelsStore.selectedModelId;
    return [...list].sort((a, b) => {
      const aLoaded = isRowLoaded(a) ? 1 : 0;
      const bLoaded = isRowLoaded(b) ? 1 : 0;
      if (aLoaded !== bLoaded) return bLoaded - aLoaded;
      const aDefault = a.id === selectedId ? 1 : 0;
      const bDefault = b.id === selectedId ? 1 : 0;
      if (aDefault !== bDefault) return bDefault - aDefault;
      return modelLabel(a).localeCompare(modelLabel(b), undefined, { sensitivity: 'base' });
    });
  });

  function updatePosition() {
    if (!anchor || typeof window === 'undefined') return;
    const rect = anchor.getBoundingClientRect();
    const gap = 10;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const left = Math.min(
      Math.max(8, rect.right + gap),
      Math.max(8, viewportW - MENU_WIDTH - 12),
    );
    const width = Math.min(MENU_WIDTH, Math.max(240, viewportW - left - 12));
    const bottom = Math.max(8, viewportH - rect.bottom);
    const maxHeight = Math.max(260, viewportH - bottom - 44);
    panelStyle = `left:${Math.round(left)}px; bottom:${Math.round(bottom)}px; width:${Math.round(width)}px; max-height:${Math.round(maxHeight)}px;`;
  }

  async function refreshAll() {
    if (busyAction === 'refresh') return;
    busyAction = 'refresh';
    try {
      await Promise.allSettled([
        modelsStore.refreshStatus(),
        modelsStore.refreshModels(),
        modelsStore.refreshEngineStatus(),
      ]);
    } finally {
      busyAction = '';
    }
  }

  function setDefault(model: LocalGgufModelItem) {
    modelsStore.setSelectedModel(model.id);
    sow_toast(
      tModels.setActive.replace('{name}', modelLabel(model)),
      tModels.toastActiveModel,
      'success',
      2200,
    );
  }

  async function loadModel(model: LocalGgufModelItem) {
    if (busyAny || isStarting) return;
    if (!engineInstalled) {
      sow_toast(
        i18n.t.settings.llm.engine.notInstalled.replace('{key}', engineKey),
        tModels.toastHub,
        'warning',
        5000,
      );
      return;
    }
    const label = modelLabel(model);
    busyModelId = model.id;
    sow_toast(tMenu.startingToast.replace('{name}', label), tModels.toastHub, 'info', 2200);
    try {
      const target = model.fullPath || model.fileName;
      await modelsStore.startServer(target);
      await modelsStore.refreshModels();
    } catch (err) {
      await modelsStore.refreshStatus();
      const msg = err instanceof Error ? err.message : String(err);
      sow_toast(tModels.launchFailed.replace('{msg}', msg), tModels.toastVramMgmt, 'error', 5000);
    } finally {
      busyModelId = '';
    }
  }

  async function unloadCurrent() {
    if (busyAny) return;
    busyAction = 'unload';
    try {
      const name = currentModel?.name || '';
      await modelsStore.stopServer();
      await modelsStore.refreshModels();
      if (name) {
        sow_toast(tModels.unloaded.replace('{name}', name), tModels.toastVramMgmt, 'info');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sow_toast(msg, tModels.toastVramMgmt, 'error', 5000);
    } finally {
      busyAction = '';
    }
  }

  async function restartCurrent() {
    if (busyAny) return;
    busyAction = 'restart';
    try {
      await modelsStore.restartServer();
      await modelsStore.refreshModels();
      if (currentModel?.name) {
        sow_toast(
          tMenu.startingToast.replace('{name}', currentModel.name),
          tModels.toastHub,
          'info',
          2200,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sow_toast(tModels.launchFailed.replace('{msg}', msg), tModels.toastVramMgmt, 'error', 5000);
    } finally {
      busyAction = '';
    }
  }

  function openHub() {
    nav.setTab('models');
    onclose();
  }

  function openSettings() {
    nav.openSettings('llm');
    onclose();
  }

  function handlePointerDown(e: PointerEvent) {
    const target = e.target as Node | null;
    if (!target) return;
    if (panelEl?.contains(target) || anchor?.contains(target)) return;
    onclose();
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    onclose();
  }

  onMount(() => {
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    void refreshAll();
    void tick().then(() => panelEl?.focus());
  });

  onDestroy(() => {
    window.removeEventListener('resize', updatePosition);
    window.removeEventListener('scroll', updatePosition, true);
  });
</script>

<svelte:window onpointerdown={handlePointerDown} onkeydown={handleKeyDown} />

<div
  bind:this={panelEl}
  use:portal
  role="dialog"
  aria-label={tMenu.title}
  tabindex="-1"
  class="mqm-panel"
  style={panelStyle}
>
  <div class="mqm-header">
    <div class="flex items-center gap-2 min-w-0">
      <span class="mqm-header-icon flex items-center justify-center shrink-0">
        <Cpu class="w-4 h-4" />
      </span>
      <div class="flex flex-col min-w-0">
        <span class="mqm-title">{tMenu.title}</span>
        <span class="mqm-subtitle">{tMenu.subtitle}</span>
      </div>
    </div>
    <div class="flex items-center gap-1 shrink-0">
      <button
        type="button"
        class="mqm-icon-btn"
        onclick={() => void refreshAll()}
        disabled={busyAction === 'refresh'}
        title={tMenu.refresh}
        aria-label={tMenu.refresh}
      >
        <RefreshCw class="w-3.5 h-3.5 {busyAction === 'refresh' ? 'animate-spin' : ''}" />
      </button>
      <button
        type="button"
        class="mqm-icon-btn"
        onclick={onclose}
        title={i18n.t.common.close}
        aria-label={i18n.t.common.close}
      >
        <X class="w-4 h-4" />
      </button>
    </div>
  </div>

  <div class="mqm-body">
    {#if !engineInstalled}
      <div class="mqm-warn">
        <div class="flex items-start gap-2 min-w-0">
          <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5" style="color: var(--warning);" />
          <div class="flex flex-col gap-0.5 min-w-0">
            <span class="mqm-warn-title">{tMenu.engineMissing.replace('{key}', engineKey)}</span>
            <span class="mqm-hint">{tMenu.engineMissingHint}</span>
          </div>
        </div>
        <button type="button" class="mqm-btn ghost shrink-0" onclick={openSettings}>
          <Settings class="w-3.5 h-3.5" />
          <span>{tMenu.openSettings}</span>
        </button>
      </div>
    {/if}

    <div class="mqm-current {isRunning ? 'running' : isStarting ? 'starting' : isError ? 'error' : ''}">
      <div class="flex items-center justify-between gap-2">
        <span class="mqm-status {isRunning ? 'on' : isStarting ? 'starting' : isError ? 'error' : ''}">
          <span class="mqm-status-dot"></span>
          <span>{isRunning ? tMenu.running : isStarting ? tMenu.starting : isError ? tMenu.error : tMenu.stopped}</span>
        </span>
        {#if isRunning}
          <span class="mqm-current-meta">
            {tMenu.portLabel.replace('{port}', String(modelsStore.serverStatus.port))}
            {#if modelsStore.serverStatus.contextSize > 0}
              · {tMenu.contextLabel.replace('{n}', String(modelsStore.serverStatus.contextSize))}
            {/if}
          </span>
        {/if}
      </div>

      {#if isRunning}
        <div class="flex items-end justify-between gap-3">
          <div class="flex flex-col gap-0.5 min-w-0">
            <span class="mqm-current-name" title={activePath}>{currentModel?.name || '—'}</span>
            <span class="mqm-row-meta">
              {#if currentModel?.meta}<span>{currentModel.meta}</span>{/if}
              {#if layersInfo}
                <span>{tMenu.layersLabel.replace('{off}', String(layersInfo.off)).replace('{total}', String(layersInfo.total))}</span>
              {/if}
            </span>
          </div>
          <button
            type="button"
            class="mqm-btn danger shrink-0"
            onclick={() => void unloadCurrent()}
            disabled={busyAction !== ''}
          >
            {#if busyAction === 'unload'}
              <Loader2 class="w-3.5 h-3.5 animate-spin" />
            {:else}
              <Square class="w-3 h-3 fill-current" />
            {/if}
            <span>{tModels.unloadBtn}</span>
          </button>
        </div>
      {:else if isStarting}
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2 min-w-0">
            <Loader2 class="w-4 h-4 animate-spin shrink-0" style="color: var(--warning);" />
            <div class="flex flex-col min-w-0">
              <span class="mqm-current-name" title={activePath}>{currentModel?.name || tMenu.starting}</span>
              {#if modelsStore.serverStatus.loadingStage}
                <span class="mqm-row-meta"><span>{modelsStore.serverStatus.loadingStage}</span></span>
              {/if}
            </div>
          </div>
          <button
            type="button"
            class="mqm-btn ghost shrink-0"
            onclick={() => void unloadCurrent()}
            disabled={busyAction !== ''}
          >
            {#if busyAction === 'unload'}
              <Loader2 class="w-3.5 h-3.5 animate-spin" />
            {:else}
              <Square class="w-3 h-3 fill-current" />
            {/if}
            <span>{tMenu.stop}</span>
          </button>
        </div>
      {:else if isError}
        <div class="flex flex-col gap-1 min-w-0">
          <span class="mqm-current-name">{currentModel?.name || tMenu.error}</span>
          {#if modelsStore.serverStatus.errorMessage}
            <span class="mqm-error-text" title={modelsStore.serverStatus.errorMessage}>
              {modelsStore.serverStatus.errorMessage}
            </span>
          {/if}
        </div>
      {:else}
        <div class="flex items-center justify-between gap-3">
          <span class="mqm-stopped-text">{tMenu.noModel}</span>
          {#if defaultModel}
            <button
              type="button"
              class="mqm-btn primary shrink-0"
              onclick={() => void loadModel(defaultModel!)}
              disabled={busyAny || !engineInstalled}
            >
              {#if busyModelId === defaultModel.id}
                <Loader2 class="w-3.5 h-3.5 animate-spin" />
              {:else}
                <Play class="w-3 h-3 fill-current" />
              {/if}
              <span>{tMenu.start}</span>
            </button>
          {/if}
        </div>
      {/if}
    </div>

    {#if isRunning && modelsStore.restartRequired}
      <div class="mqm-restart">
        <span class="flex items-center gap-2 min-w-0">
          <RefreshCw class="w-3.5 h-3.5 shrink-0" style="color: var(--warning);" />
          <span class="mqm-restart-text">{tMenu.restartRequired}</span>
        </span>
        <button
          type="button"
          class="mqm-btn ghost shrink-0"
          onclick={() => void restartCurrent()}
          disabled={busyAny}
        >
          {#if busyAction === 'restart'}
            <Loader2 class="w-3.5 h-3.5 animate-spin" />
          {/if}
          <span>{tMenu.restart}</span>
        </button>
      </div>
    {/if}

    <div class="flex items-center justify-between gap-2">
      <span class="mqm-section-title">{tMenu.modelsInFolder.replace('{n}', String(modelsStore.models.length))}</span>
    </div>

    {#if modelsStore.models.length > 5}
      <div class="mqm-search">
        <Search class="w-3.5 h-3.5 shrink-0" style="color: var(--text-muted);" />
        <input
          type="text"
          bind:value={filter}
          placeholder={tMenu.searchPh}
          aria-label={tMenu.searchPh}
          autocomplete="off"
          spellcheck="false"
          class="mqm-input"
        />
        {#if filter}
          <button
            type="button"
            class="mqm-search-clear"
            onclick={() => (filter = '')}
            aria-label={i18n.t.common.searchClear}
          >
            <X class="w-3 h-3" />
          </button>
        {/if}
      </div>
    {/if}

    {#if modelsStore.models.length === 0}
      <div class="mqm-empty">
        <Cpu class="w-6 h-6" style="color: var(--text-muted);" />
        <span>{tMenu.noModels}</span>
        <button type="button" class="mqm-btn primary" onclick={openHub}>
          <Boxes class="w-3.5 h-3.5" />
          <span>{tMenu.openHub}</span>
        </button>
      </div>
    {:else if orderedModels.length === 0}
      <div class="mqm-empty">
        <span>{tModels.filterEmpty}</span>
      </div>
    {:else}
      <div class="mqm-list">
        {#each orderedModels as model (model.id)}
          {@const loaded = isRowLoaded(model)}
          {@const rowStarting = isRowStarting(model)}
          {@const isDefault = model.id === modelsStore.selectedModelId}
          {@const rowBusy = busyModelId === model.id}
          <div class="mqm-row {loaded ? 'loaded' : ''}">
            <span class="mqm-row-dot {loaded ? 'on' : rowStarting ? 'starting' : ''}"></span>
            <div class="flex flex-col min-w-0 flex-1">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="mqm-row-name" title={model.fileName}>{modelLabel(model)}</span>
                {#if isDefault}
                  <span class="mqm-badge" title={tModels.setDefaultTitle}>{tMenu.defaultBadge}</span>
                {/if}
                {#if loaded}
                  <span class="mqm-badge on">{tMenu.running}</span>
                {/if}
              </div>
              <div class="mqm-row-meta">
                {#if model.quantization}<span>{model.quantization}</span>{/if}
                {#if model.sizeFormatted}<span>{model.sizeFormatted}</span>{/if}
                {#if model.gguf?.contextLength}
                  <span>{tModels.ggufContext.replace('{n}', String(model.gguf.contextLength))}</span>
                {/if}
              </div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              {#if !isDefault}
                <button
                  type="button"
                  class="mqm-icon-btn"
                  onclick={() => setDefault(model)}
                  title={tModels.setDefaultTitle}
                  aria-label={tModels.setDefaultBtn}
                >
                  <Star class="w-3.5 h-3.5" />
                </button>
              {/if}
              {#if loaded}
                <button
                  type="button"
                  class="mqm-btn danger"
                  onclick={() => void unloadCurrent()}
                  disabled={busyAny}
                >
                  {#if busyAction === 'unload'}
                    <Loader2 class="w-3.5 h-3.5 animate-spin" />
                  {:else}
                    <Square class="w-3 h-3 fill-current" />
                  {/if}
                  <span>{tModels.unloadBtn}</span>
                </button>
              {:else}
                <button
                  type="button"
                  class="mqm-btn primary"
                  onclick={() => void loadModel(model)}
                  disabled={busyAny || isStarting || !engineInstalled}
                >
                  {#if rowBusy || rowStarting}
                    <Loader2 class="w-3.5 h-3.5 animate-spin" />
                  {:else}
                    <Play class="w-3 h-3 fill-current" />
                  {/if}
                  <span>{rowStarting ? tMenu.startingAction : isRunning ? tMenu.switchModel : tMenu.start}</span>
                </button>
              {/if}
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>

  <div class="mqm-footer">
    <button type="button" class="mqm-link" onclick={openHub}>
      <Boxes class="w-3.5 h-3.5" />
      <span>{tMenu.openHub}</span>
    </button>
    <button type="button" class="mqm-link" onclick={openSettings}>
      <Settings class="w-3.5 h-3.5" />
      <span>{tMenu.openSettings}</span>
    </button>
  </div>
</div>

<style>
  .mqm-panel {
    position: fixed;
    z-index: 9999;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    outline: none;
    font-family: var(--font-ui);
    color: var(--text-primary);
    background: var(--bg-secondary);
    border: 1px solid var(--glass-border-strong);
    border-radius: calc(var(--ui-radius-sm) + 4px);
    box-shadow: var(--glass-shadow);
    animation: mqm-in 0.16s cubic-bezier(0.16, 1, 0.3, 1);
  }
  @keyframes mqm-in {
    from {
      opacity: 0;
      transform: translateX(-8px);
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }
  .mqm-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--glass-border);
    flex-shrink: 0;
  }
  .mqm-header-icon {
    width: 30px;
    height: 30px;
    border-radius: calc(var(--ui-radius-sm) + 1px);
    background: color-mix(in srgb, var(--bg-primary) 86%, var(--accent) 14%);
    color: var(--accent-bright);
  }
  .mqm-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
  }
  .mqm-subtitle {
    font-size: 11px;
    color: var(--text-muted);
  }
  .mqm-body {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 12px 10px;
    overflow-y: auto;
    min-height: 0;
    flex: 1;
  }
  .mqm-warn {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
    flex-wrap: wrap;
    background: color-mix(in srgb, var(--bg-primary) 88%, var(--warning) 12%);
    border: 1px solid color-mix(in srgb, var(--warning) 40%, var(--glass-border));
    border-radius: calc(var(--ui-radius-sm) + 1px);
  }
  .mqm-warn-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-primary);
  }
  .mqm-hint {
    font-size: 11px;
    line-height: 1.45;
    color: var(--text-muted);
  }
  .mqm-current {
    display: flex;
    flex-direction: column;
    gap: 9px;
    padding: 11px 12px;
    background: var(--bg-primary);
    border: 1px solid var(--glass-border);
    border-radius: calc(var(--ui-radius-sm) + 2px);
  }
  .mqm-current.running {
    border-color: color-mix(in srgb, var(--success) 38%, var(--glass-border));
  }
  .mqm-current.starting {
    border-color: color-mix(in srgb, var(--warning) 38%, var(--glass-border));
  }
  .mqm-current.error {
    border-color: color-mix(in srgb, var(--danger) 42%, var(--glass-border));
  }
  .mqm-status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-weight: 600;
    color: var(--text-muted);
  }
  .mqm-status.on {
    color: var(--success);
  }
  .mqm-status.starting {
    color: var(--warning);
  }
  .mqm-status.error {
    color: var(--danger);
  }
  .mqm-status-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: currentColor;
    flex-shrink: 0;
  }
  .mqm-status.on .mqm-status-dot,
  .mqm-status.starting .mqm-status-dot {
    animation: mqm-pulse 1.6s ease-in-out infinite;
  }
  @keyframes mqm-pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.4;
    }
  }
  .mqm-current-meta {
    font-size: 10.5px;
    font-family: 'JetBrains Mono', monospace;
    color: var(--text-muted);
    white-space: nowrap;
  }
  .mqm-current-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  .mqm-stopped-text {
    font-size: 11.5px;
    line-height: 1.4;
    color: var(--text-muted);
  }
  .mqm-error-text {
    font-size: 11px;
    line-height: 1.45;
    color: var(--text-secondary);
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    word-break: break-word;
  }
  .mqm-restart {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    background: color-mix(in srgb, var(--bg-primary) 88%, var(--warning) 12%);
    border: 1px solid color-mix(in srgb, var(--warning) 35%, var(--glass-border));
    border-radius: calc(var(--ui-radius-sm) + 1px);
  }
  .mqm-restart-text {
    font-size: 11px;
    line-height: 1.4;
    color: var(--text-primary);
  }
  .mqm-section-title {
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  .mqm-search {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 32px;
    padding: 0 10px;
    background: var(--bg-primary);
    border: 1px solid var(--glass-border);
    border-radius: calc(var(--ui-radius-sm) + 1px);
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }
  .mqm-search:focus-within {
    border-color: color-mix(in srgb, var(--accent) 60%, var(--glass-border));
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .mqm-input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: none;
    outline: none;
    font-size: 12px;
    color: var(--text-primary);
  }
  .mqm-input::placeholder {
    color: color-mix(in srgb, var(--text-primary) 35%, transparent);
  }
  .mqm-search-clear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: 999px;
    flex-shrink: 0;
    cursor: pointer;
    color: var(--text-muted);
    transition: color 0.15s ease, background-color 0.15s ease;
  }
  .mqm-search-clear:hover {
    color: var(--text-primary);
    background: color-mix(in srgb, var(--text-primary) 10%, transparent);
  }
  .mqm-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .mqm-row {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 8px 8px 8px 10px;
    border: 1px solid transparent;
    border-radius: calc(var(--ui-radius-sm) + 1px);
    background: transparent;
    transition: background-color 0.12s ease, border-color 0.12s ease;
  }
  .mqm-row:hover {
    background: color-mix(in srgb, var(--text-primary) 4%, transparent);
  }
  .mqm-row.loaded {
    background: color-mix(in srgb, var(--bg-primary) 88%, var(--success) 12%);
    border-color: color-mix(in srgb, var(--success) 35%, var(--glass-border));
  }
  .mqm-row-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    flex-shrink: 0;
    background: color-mix(in srgb, var(--text-muted) 55%, transparent);
  }
  .mqm-row-dot.on {
    background: var(--success);
  }
  .mqm-row-dot.starting {
    background: var(--warning);
    animation: mqm-pulse 1.6s ease-in-out infinite;
  }
  .mqm-row-name {
    font-size: 12px;
    font-weight: 500;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  .mqm-row-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 8px;
    font-size: 10px;
    font-family: 'JetBrains Mono', monospace;
    color: var(--text-muted);
    min-width: 0;
  }
  .mqm-badge {
    flex-shrink: 0;
    padding: 1px 5px;
    border-radius: calc(var(--ui-radius-sm) - 1px);
    font-size: 9.5px;
    font-weight: 600;
    line-height: 1.35;
    background: color-mix(in srgb, var(--text-primary) 7%, transparent);
    color: var(--text-secondary);
  }
  .mqm-badge.on {
    background: color-mix(in srgb, var(--success) 16%, transparent);
    color: var(--success);
  }
  .mqm-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 28px;
    padding: 0 9px;
    border-radius: var(--ui-radius-sm);
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
  }
  .mqm-btn.primary {
    color: var(--text-primary);
    background: color-mix(in srgb, var(--bg-primary) 86%, var(--accent) 14%);
    border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--glass-border));
  }
  .mqm-btn.primary:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--accent) 70%, var(--glass-border));
  }
  .mqm-btn.danger {
    color: var(--text-primary);
    background: color-mix(in srgb, var(--bg-primary) 86%, var(--danger) 14%);
    border: 1px solid color-mix(in srgb, var(--danger) 45%, var(--glass-border));
  }
  .mqm-btn.danger:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--danger) 70%, var(--glass-border));
  }
  .mqm-btn.ghost {
    color: var(--text-secondary);
    background: transparent;
    border: 1px solid var(--glass-border);
  }
  .mqm-btn.ghost:hover:not(:disabled) {
    color: var(--text-primary);
    border-color: var(--glass-border-strong);
    background: color-mix(in srgb, var(--text-primary) 5%, transparent);
  }
  .mqm-btn:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .mqm-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: var(--ui-radius-sm);
    color: var(--text-muted);
    cursor: pointer;
    transition: color 0.15s ease, background-color 0.15s ease;
  }
  .mqm-icon-btn:hover:not(:disabled) {
    color: var(--text-primary);
    background: color-mix(in srgb, var(--text-primary) 8%, transparent);
  }
  .mqm-icon-btn:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .mqm-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 8px;
    padding: 18px 12px;
    font-size: 12px;
    line-height: 1.45;
    color: var(--text-muted);
    border: 1px dashed var(--glass-border);
    border-radius: calc(var(--ui-radius-sm) + 1px);
  }
  .mqm-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 12px;
    border-top: 1px solid var(--glass-border);
    flex-shrink: 0;
  }
  .mqm-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px;
    border-radius: var(--ui-radius-sm);
    font-size: 11px;
    font-weight: 500;
    color: var(--text-muted);
    cursor: pointer;
    transition: color 0.15s ease, background-color 0.15s ease;
  }
  .mqm-link:hover {
    color: var(--text-primary);
    background: color-mix(in srgb, var(--text-primary) 6%, transparent);
  }
</style>
