<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { nav } from '../../stores/navigation.svelte';
  import { commandPalette } from '../../stores/command-palette.svelte';
  import { ArrowLeft, Play, FolderOpen, FileUp, Volume2, Layers, LayoutGrid, RefreshCw, ScanFace, PanelRightClose, PanelRightOpen, RotateCcw, SlidersHorizontal, Hand, Plus } from 'lucide-svelte';
  import { tooltip } from '../../utils/tooltip';
  import SoWLiveCanvas from '../visualization/SoWLiveCanvas.svelte';
  import FramingControl, { loadFraming } from '../visualization/FramingControl.svelte';
  import SoWLiveStudio2 from './SoWLiveStudio2.svelte';
  import SoWLiveGallery from './SoWLiveGallery.svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import { isTauri, listSowLiveModels, openVisualModelsFolder } from '../../ipc';
  import { CANONICAL_EMOTIONS } from '../../utils/chat-parsers';
  import type { SowDriver } from '../../sowlive/renderer';
  import type { VisualModelEntry } from '../../types/contracts';

  interface Props {
    onBack?: () => void;
  }
  let { onBack }: Props = $props();
  const t = $derived(i18n.t.creator);

  type Mode = 'studio' | 'player' | 'gallery';
  let mode = $state<Mode>('studio');
  $effect(() => {
    const id = { studio: 'sowlive.editor', player: 'sowlive.player', gallery: 'sowlive.models' }[mode];
    untrack(() => commandPalette.visit(id));
  });
  let studioImportPath = $state<string | null>(null);
  $effect(() => {
    if (mode !== 'studio') studioImportPath = null;
  });

  let previewSource = $state<Map<string, Blob> | File | string | null>(null);
  let playerFraming = $state<'full' | 'bust' | 'face' | null>(loadFraming('sowlive-framing-player'));
  let previewStatus = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
  let previewEmotion = $state('neutral');
  let mouthLevel = $state(0);
  let vowelLevel = $state(0);
  let talking = $state(false);
  let eyeTracking = $state(true);
  let talkTimer: ReturnType<typeof setInterval> | null = null;
  let canvasRef = $state<any>(null);
  let driverRemove: (() => void) | null = null;

  let yawValue = $state(0);
  let pitchValue = $state(0);
  let tiltValue = $state(0);
  let blushValue = $state(0);
  let armL = $state(0);
  let armR = $state(0);
  let motionList = $state<string[]>([]);
  let selectedMotion = $state('');
  let liveAction = $state<'none' | 'winkL' | 'winkR' | 'half' | 'smile'>('none');

  let library = $state<VisualModelEntry[]>([]);
  let libraryLoading = $state(false);
  let selectedPath = $state(
    (() => {
      try {
        return localStorage.getItem('sow_sowlive_last_model') || '';
      } catch {
        return '';
      }
    })(),
  );
  let manualName = $state('');

  let folderInput: HTMLInputElement | null = $state(null);
  let fileInput: HTMLInputElement | null = $state(null);
  let playerControlsOpen = $state(true);

  const playerModelName = $derived(
    manualName ||
      library.find((entry) => entry.path === selectedPath)?.name ||
      selectedPath.split(/[\\/]/).filter(Boolean).pop() ||
      t.sowlivePlayerSelect,
  );

  const libraryOptions = $derived(
    library.map((entry) => ({
      value: entry.path,
      label: entry.name,
      sublabel: /\.(sowlive|zip)$/i.test(entry.path) ? t.sowliveLoadFile : t.sowliveLoadFolder,
    })),
  );

  function stopTalk() {
    if (talkTimer) {
      clearInterval(talkTimer);
      talkTimer = null;
    }
    talking = false;
    mouthLevel = 0;
    vowelLevel = 0;
  }

  function resetPoseValues() {
    yawValue = 0;
    pitchValue = 0;
    tiltValue = 0;
    blushValue = 0;
    armL = 0;
    armR = 0;
    liveAction = 'none';
    try {
      canvasRef?.clearBonePose?.();
    } catch {}
  }

  function selectModel(path: string) {
    stopTalk();
    selectedPath = path;
    manualName = '';
    previewSource = path || null;
    previewEmotion = 'neutral';
    previewStatus = path ? 'loading' : 'idle';
    resetPoseValues();
    try {
      if (path) localStorage.setItem('sow_sowlive_last_model', path);
      else localStorage.removeItem('sow_sowlive_last_model');
    } catch {}
  }

  function showPreview(path: string) {
    selectModel(path);
    mode = 'player';
    void refreshLibrary();
  }

  function editInStudio(path: string) {
    studioImportPath = path;
    mode = 'studio';
  }

  async function refreshLibrary() {
    if (!isTauri()) {
      library = [];
      return;
    }
    libraryLoading = true;
    try {
      const list = await listSowLiveModels();
      list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
      library = list;
      const keep = list.find((entry) => entry.path === selectedPath);
      if (keep) {
        if (!previewSource) selectModel(keep.path);
      } else if (!previewSource && list.length > 0) {
        selectModel(list[0].path);
      } else if (list.length === 0 && typeof previewSource === 'string') {
        selectedPath = '';
        previewSource = null;
        previewStatus = 'idle';
      }
    } finally {
      libraryLoading = false;
    }
  }

  function openPlayer() {
    mode = 'player';
    void refreshLibrary();
  }

  function openModelsFolder() {
    void openVisualModelsFolder('sowlive');
  }

  function onFolderPicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const list = Array.from(input.files || []);
    input.value = '';
    if (list.length === 0) return;
    stopTalk();
    const map = new Map<string, Blob>();
    for (const f of list) {
      map.set((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, f);
    }
    selectedPath = '';
    manualName = list[0]?.name || '';
    previewSource = map;
    previewEmotion = 'neutral';
    previewStatus = 'loading';
    resetPoseValues();
  }

  function onFilePicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0] || null;
    input.value = '';
    if (!f) return;
    stopTalk();
    selectedPath = '';
    manualName = f.name;
    previewSource = f;
    previewEmotion = 'neutral';
    previewStatus = 'loading';
    resetPoseValues();
  }

  function toggleTalk() {
    if (talking) {
      stopTalk();
      return;
    }
    if (!previewSource) return;
    talking = true;
    const started = performance.now();
    talkTimer = setInterval(() => {
      const tnow = (performance.now() - started) / 1000;
      mouthLevel = Math.max(0, Math.min(1, 0.35 + 0.35 * Math.sin(tnow * 9) + 0.2 * Math.sin(tnow * 23)));
      vowelLevel = Math.max(-1, Math.min(1, Math.sin(tnow * 3.1) * 0.8));
    }, 50);
  }

  function pickEmotion(id: string) {
    liveAction = 'none';
    previewEmotion = id;
    void canvasRef?.setEmotion?.(id, true);
  }

  function toggleQuickAction(act: 'winkL' | 'winkR' | 'half' | 'smile') {
    liveAction = liveAction === act ? 'none' : act;
  }

  function pokeCenter() {
    try {
      const el = document.querySelector('[data-sowlive-stage] canvas') as HTMLCanvasElement | null;
      if (!el || !canvasRef) return;
      const rect = el.getBoundingClientRect();
      void canvasRef.pokeAt(rect.left + rect.width / 2, rect.top + rect.height * 0.3, 1.5);
    } catch {}
  }

  function resetPose() {
    resetPoseValues();
    pickEmotion('neutral');
  }

  $effect(() => {
    const pending = nav.pendingSoWLiveTab;
    if (!pending) return;
    nav.pendingSoWLiveTab = null;
    if (pending === 'studio') {
      mode = 'studio';
    } else if (pending === 'gallery') {
      mode = 'gallery';
    } else {
      openPlayer();
    }
  });

  $effect(() => {
    if (driverRemove) {
      driverRemove();
      driverRemove = null;
    }
    if (!canvasRef?.useDriver || previewStatus !== 'ready') return;
    const offsets: Record<string, number> = {};
    if (Math.abs(yawValue) > 0.001) offsets.SowAngleX = yawValue;
    if (Math.abs(pitchValue) > 0.001) offsets.SowAngleY = pitchValue;
    if (Math.abs(tiltValue) > 0.001) offsets.SowAngleZ = tiltValue;
    if (Math.abs(blushValue) > 0.001) offsets.SowCheek = blushValue;
    if (liveAction === 'winkL') {
      offsets.SowEyeLOpen = -0.95;
      offsets.SowEyeLSmile = 0.95;
      offsets.SowEyeROpen = 1;
    } else if (liveAction === 'winkR') {
      offsets.SowEyeROpen = -0.95;
      offsets.SowEyeRSmile = 0.95;
      offsets.SowEyeLOpen = 1;
    } else if (liveAction === 'half') {
      offsets.SowEyeLOpen = -0.42;
      offsets.SowEyeROpen = -0.42;
    } else if (liveAction === 'smile') {
      offsets.SowEyeLOpen = -0.95;
      offsets.SowEyeROpen = -0.95;
      offsets.SowEyeLSmile = 0.95;
      offsets.SowEyeRSmile = 0.95;
    }
    if (Object.keys(offsets).length === 0) return;
    const driver: SowDriver = {
      order: 5,
      update: (frame) => frame.add(offsets),
    };
    driverRemove = canvasRef.useDriver(driver);
  });

  $effect(() => {
    if (previewStatus !== 'ready' || !canvasRef) return;
    if (armL === 0 && armR === 0) canvasRef.clearBonePose?.();
    else canvasRef.setBonePose?.({ upperarm_L: armL, upperarm_R: armR });
  });

  $effect(() => {
    if (previewStatus !== 'ready' || !canvasRef?.listMotions) return;
    const list = canvasRef.listMotions() as string[];
    const nextMotions = Array.isArray(list) ? list : [];
    motionList = nextMotions;
    if (!selectedMotion || !nextMotions.includes(selectedMotion)) {
      selectedMotion = nextMotions[0] || '';
    }
  });

  function playPlayerMotion(): void {
    if (!selectedMotion) return;
    void canvasRef?.playMotion?.(selectedMotion);
  }

  function stopPlayerMotion(): void {
    canvasRef?.stopMotion?.();
  }

  onDestroy(() => {
    stopTalk();
    if (driverRemove) driverRemove();
  });
</script>

<div class="sowlive-app-shell h-full flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] overflow-hidden font-sans">
  <header
    class="sowlive-app-header h-14 border-b border-[var(--glass-border)] px-4 flex items-center justify-between shrink-0 z-20 gap-3"
  >
    <div class="flex items-center gap-3 min-w-0">
      <button
        type="button"
        onclick={() => onBack?.()}
        class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/80 hover:text-white flex items-center gap-2 transition-all cursor-pointer shrink-0"
        use:tooltip={{ text: t.sowliveBackTitle, position: 'bottom' }}
      >
        <ArrowLeft class="w-4 h-4 text-[var(--accent)]" />
        <span class="hidden sm:inline">{t.sowliveBack}</span>
      </button>
      <div class="h-5 w-px bg-white/10 hidden sm:block shrink-0"></div>
      <div class="min-w-0">
        <h1 class="text-sm font-bold tracking-wide text-white/95 truncate">
          {t.sowliveTitle}
        </h1>
        <p class="text-[11px] text-white/45 truncate hidden sm:block">
          {t.sowliveSubtitle}
        </p>
      </div>
    </div>

    <div class="sowlive-mode-tabs flex items-center p-1 rounded-xl shrink-0">
      <button
        type="button"
        onclick={() => (mode = 'studio')}
        class="h-7 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 {mode === 'studio' ? 'bg-[var(--accent)] text-[var(--accent-foreground)] shadow-sm' : 'text-white/60 hover:text-white'}"
      >
        <Layers class="w-3.5 h-3.5" />
        <span>{t.sowliveStudioTab}</span>
      </button>
      <button
        type="button"
        onclick={openPlayer}
        class="h-7 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 {mode === 'player' ? 'bg-[var(--accent)] text-[var(--accent-foreground)] shadow-sm' : 'text-white/60 hover:text-white'}"
      >
        <Play class="w-3.5 h-3.5" />
        <span>{t.sowlivePlayerTab}</span>
      </button>
      <button
        type="button"
        onclick={() => (mode = 'gallery')}
        class="h-7 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 {mode === 'gallery' ? 'bg-[var(--accent)] text-[var(--accent-foreground)] shadow-sm' : 'text-white/60 hover:text-white'}"
      >
        <LayoutGrid class="w-3.5 h-3.5" />
        <span>{t.sowliveGalleryTab}</span>
      </button>
    </div>
  </header>

  <main class="sowlive-app-main flex-1 p-3 md:p-4 {mode === 'studio' ? 'sowlive-app-main-studio overflow-hidden' : mode === 'player' ? 'sowlive-app-main-player overflow-hidden' : 'overflow-y-auto sow-scroll'}">
    {#if mode === 'studio'}
      <SoWLiveStudio2 initialPath={studioImportPath} />
    {:else if mode === 'gallery'}
      <SoWLiveGallery onPreview={showPreview} onCreate={() => (mode = 'studio')} onEdit={editInStudio} />
    {:else}
            <div class="sowlive-player-view">
        <header class="sowlive-player-top">
          <div class="sowlive-player-picker">
            <div class="sowlive-player-picker-copy">
              <p class="sowlive-player-kicker">{t.sowlivePlayerAvatar}</p>
              <SowSelect
                value={selectedPath}
                options={libraryOptions}
                placeholder={playerModelName}
                searchable
                onchange={(v: string) => selectModel(v)}
              />
            </div>
            <button
              type="button"
              class="sowlive-player-icon-btn"
              onclick={() => void refreshLibrary()}
              disabled={libraryLoading}
              use:tooltip={{ text: t.sowliveGalleryRefresh, position: 'bottom' }}
              aria-label={t.sowliveGalleryRefresh}
            >
              <RefreshCw class="w-4 h-4 {libraryLoading ? 'animate-spin' : ''}" />
            </button>
          </div>
          <div class="sowlive-player-tools">
            <button type="button" class="sowlive-player-tool" onclick={() => folderInput?.click()}>
              <FolderOpen class="w-3.5 h-3.5" />
              <span class="hidden sm:inline">{t.sowliveLoadFolder}</span>
            </button>
            <button type="button" class="sowlive-player-tool" onclick={() => fileInput?.click()}>
              <FileUp class="w-3.5 h-3.5" />
              <span class="hidden sm:inline">{t.sowliveLoadFile}</span>
            </button>
            <button type="button" class="sowlive-player-tool sowlive-player-tool-accent" onclick={() => (mode = 'gallery')}>
              <LayoutGrid class="w-3.5 h-3.5" />
              <span>{t.sowliveGalleryTab}</span>
            </button>
          </div>
        </header>
        <input bind:this={folderInput} type="file" class="hidden" webkitdirectory onchange={onFolderPicked} />
        <input bind:this={fileInput} type="file" class="hidden" accept=".sowlive,.zip" onchange={onFilePicked} />

        {#if !previewSource}
          <div class="sowlive-player-empty">
            <div class="sowlive-player-empty-glow"></div>
            <div class="sowlive-player-empty-icon"><ScanFace class="w-9 h-9" /></div>
            <p class="sowlive-player-kicker">SOW LIVE</p>
            <h2>{t.sowlivePlayerEmptyTitle}</h2>
            <p class="sowlive-player-empty-desc">{t.sowlivePlayerEmptyHint}</p>
            <div class="sowlive-player-empty-actions">
              <button type="button" class="sowlive-player-empty-primary" onclick={() => (mode = 'studio')}>
                <Plus class="w-4 h-4" />
                {t.sowlivePlayerCreate}
              </button>
              <button type="button" class="sowlive-player-empty-secondary" onclick={() => (mode = 'gallery')}>
                <LayoutGrid class="w-4 h-4" />
                {t.sowliveGalleryTab}
              </button>
              <button type="button" class="sowlive-player-empty-secondary" onclick={openModelsFolder}>
                <FolderOpen class="w-4 h-4" />
                {t.sowliveGalleryOpenFolder}
              </button>
            </div>
          </div>
        {:else}
          <div class="sowlive-player-workspace" class:panel-closed={!playerControlsOpen}>
            <section class="sowlive-player-stage-card">
              <div class="sowlive-player-stage-head">
                <span class="sowlive-player-model-name" title={playerModelName}>{playerModelName}</span>
                <button
                  type="button"
                  class="sowlive-player-panel-toggle"
                  onclick={() => (playerControlsOpen = !playerControlsOpen)}
                  use:tooltip={{ text: playerControlsOpen ? t.sowlivePlayerHidePanel : t.sowlivePlayerShowPanel, position: 'bottom' }}
                  aria-label={playerControlsOpen ? t.sowlivePlayerHidePanel : t.sowlivePlayerShowPanel}
                  aria-pressed={playerControlsOpen}
                >
                  {#if playerControlsOpen}<PanelRightClose class="w-4 h-4" />{:else}<PanelRightOpen class="w-4 h-4" />{/if}
                  <span class="hidden lg:inline">{playerControlsOpen ? t.sowlivePlayerHidePanel : t.sowlivePlayerShowPanel}</span>
                </button>
              </div>
              <div class="sowlive-player-stage" data-sowlive-stage>
                <div class="sowlive-player-canvas-wrap">
                  <SoWLiveCanvas
                    bind:this={canvasRef}
                    modelSource={previewSource}
                    emotion={previewEmotion}
                    mouthOpen={mouthLevel}
                    mouthVowel={vowelLevel}
                    {eyeTracking}
                    framing={playerFraming}
                    transformScope="player"
                    bind:status={previewStatus}
                    onRetry={() => {
                      const cur = previewSource;
                      previewSource = null;
                      queueMicrotask(() => {
                        previewSource = cur;
                        if (cur) previewStatus = 'loading';
                      });
                    }}
                  />
                </div>
              </div>
              <div class="sowlive-player-dock">
                <button type="button" class="sowlive-player-talk" class:active={talking} onclick={toggleTalk}>
                  <Volume2 class="w-4 h-4" />
                  {talking ? t.sowliveStopTalk : t.sowliveTalk}
                </button>
                <div class="sowlive-player-reactions">
                  {#each [
                    { id: 'winkL' as const, label: t.sowliveWinkL },
                    { id: 'winkR' as const, label: t.sowliveWinkR },
                    { id: 'half' as const, label: t.sowliveHalfLid },
                    { id: 'smile' as const, label: t.sowliveSmileEyes },
                  ] as reaction}
                    <button type="button" class="sowlive-player-reaction" class:active={liveAction === reaction.id} onclick={() => toggleQuickAction(reaction.id)}>
                      {reaction.label}
                    </button>
                  {/each}
                </div>
                <button type="button" class="sowlive-player-reset" onclick={resetPose}>
                  <RotateCcw class="w-3.5 h-3.5" />
                  {t.sowliveReset}
                </button>
              </div>
            </section>

            {#if playerControlsOpen}
              <aside class="sowlive-player-panel">
                <section class="sowlive-player-card">
                  <div class="sowlive-player-card-head">
                    <div class="min-w-0">
                      <p class="sowlive-player-card-title">{t.sowlivePlayerLook}</p>
                      <p class="sowlive-player-card-hint">{t.sowliveEmotionPick}</p>
                    </div>
                    <span class="sowlive-player-count">{CANONICAL_EMOTIONS.length}</span>
                  </div>
                  <div class="sowlive-player-emotions">
                    {#each CANONICAL_EMOTIONS as emo}
                      <button
                        type="button"
                        class="sowlive-player-emotion"
                        class:active={previewEmotion === emo && liveAction === 'none'}
                        onclick={() => pickEmotion(emo)}
                      >
                        <span class="dot"></span>
                        <span class="truncate">{emo}</span>
                      </button>
                    {/each}
                  </div>
                </section>

                <section class="sowlive-player-card">
                  <div class="sowlive-player-card-head">
                    <div class="flex items-center gap-2 min-w-0">
                      <SlidersHorizontal class="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                      <p class="sowlive-player-card-title">{t.sowlivePlayerPose}</p>
                    </div>
                  </div>
                  <div class="sowlive-player-sliders">
                    <label class="sowlive-player-slider">
                      <span><span>{t.sowliveYawSlider}</span><span class="mono">{yawValue}°</span></span>
                      <input type="range" min="-20" max="20" step="1" bind:value={yawValue} class="w-full accent-[var(--accent)]" />
                    </label>
                    <label class="sowlive-player-slider">
                      <span><span>{t.sowlivePitchSlider}</span><span class="mono">{pitchValue}°</span></span>
                      <input type="range" min="-18" max="18" step="1" bind:value={pitchValue} class="w-full accent-[var(--accent)]" />
                    </label>
                    <label class="sowlive-player-slider">
                      <span><span>{t.sowliveTilt}</span><span class="mono">{tiltValue}°</span></span>
                      <input type="range" min="-15" max="15" step="1" bind:value={tiltValue} class="w-full accent-[var(--accent)]" />
                    </label>
                    <label class="sowlive-player-slider">
                      <span><span>{t.sowliveCheek}</span><span class="mono">{blushValue.toFixed(2)}</span></span>
                      <input type="range" min="0" max="1" step="0.01" bind:value={blushValue} class="w-full accent-[var(--accent)]" />
                    </label>
                    <label class="sowlive-player-slider">
                      <span><span>{t.sowlivePlayerArmL}</span><span class="mono">{armL}°</span></span>
                      <input type="range" min="-70" max="70" step="1" bind:value={armL} class="w-full accent-[var(--accent)]" />
                    </label>
                    <label class="sowlive-player-slider">
                      <span><span>{t.sowlivePlayerArmR}</span><span class="mono">{armR}°</span></span>
                      <input type="range" min="-70" max="70" step="1" bind:value={armR} class="w-full accent-[var(--accent)]" />
                    </label>
                  </div>
                </section>

                <section class="sowlive-player-card">
                  <div class="sowlive-player-card-head">
                    <div class="min-w-0">
                      <p class="sowlive-player-card-title">{t.sowlivePlayerMotions}</p>
                      <p class="sowlive-player-card-hint">{t.sowliveMotionsDesc}</p>
                    </div>
                    <span class="sowlive-player-count">{motionList.length}</span>
                  </div>
                  {#if motionList.length > 0}
                    <div class="space-y-2">
                      <SowSelect
                        value={selectedMotion}
                        options={motionList.map((id) => ({ value: id, label: id }))}
                        class="w-full text-xs"
                        onchange={(v: string) => (selectedMotion = v)}
                      />
                      <div class="flex items-center gap-2">
                        <button type="button" class="sowlive-player-poke flex-1" onclick={playPlayerMotion}>
                          <Play class="w-3.5 h-3.5" />
                          {t.sowliveMotionPlay}
                        </button>
                        <button type="button" class="sowlive-player-poke flex-1" onclick={stopPlayerMotion}>
                          {t.sowliveMotionStop}
                        </button>
                      </div>
                    </div>
                  {:else}
                    <p class="text-[10px] text-white/40">{t.sowliveMotionEmpty}</p>
                  {/if}
                </section>

                <section class="sowlive-player-card">
                  <div class="sowlive-player-card-head">
                    <div class="min-w-0">
                      <p class="sowlive-player-card-title">{t.sowlivePlayerFrame}</p>
                      <p class="sowlive-player-card-hint">{t.sowliveFraming}</p>
                    </div>
                  </div>
                  <FramingControl bind:value={playerFraming} storageKey="sowlive-framing-player" />
                  <div class="sowlive-player-behavior">
                    <label class="sowlive-player-switch">
                      <input type="checkbox" class="sr-only peer" bind:checked={eyeTracking} />
                      <span class="track"></span>
                      <span>{t.sowliveEyeTrackToggle}</span>
                    </label>
                    <button type="button" class="sowlive-player-poke" onclick={pokeCenter}>
                      <Hand class="w-3.5 h-3.5" />
                      {t.sowlivePoke}
                    </button>
                  </div>
                </section>
              </aside>
            {/if}
          </div>
        {/if}
      </div>

    {/if}
  </main>
</div>

<style>
  .sowlive-app-shell { background: var(--bg-gradient); }
  .sowlive-app-header {
    background: var(--sidebar-bg);
    border-color: var(--glass-border);
    box-shadow: none;
  }
  .sowlive-mode-tabs {
    background: var(--surface-glass);
    border: 1px solid var(--glass-border);
  }
  .sowlive-app-main { background: transparent; }

  .sowlive-player-view {
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .sowlive-player-top {
    flex: none;
    display: flex;
    align-items: flex-end;
    gap: 12px;
    flex-wrap: wrap;
    padding: 10px 12px;
    border: 1px solid var(--glass-border);
    border-radius: 14px;
    background: var(--surface-glass-card);
  }
  .sowlive-player-picker {
    flex: 1;
    min-width: 260px;
    display: flex;
    align-items: flex-end;
    gap: 10px;
  }
  .sowlive-player-picker-copy { flex: 1; min-width: 0; }
  .sowlive-player-kicker {
    margin: 0 0 3px;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: rgba(255,255,255,0.35);
  }
  .sowlive-player-icon-btn {
    width: 37px;
    height: 37px;
    flex: none;
    display: grid;
    place-items: center;
    border-radius: 10px;
    border: 1px solid rgba(255,255,255,0.1);
    background: rgba(255,255,255,0.045);
    color: rgba(255,255,255,0.65);
    cursor: pointer;
  }
  .sowlive-player-icon-btn:hover:not(:disabled) { background: rgba(255,255,255,0.09); color: #fff; }
  .sowlive-player-icon-btn:disabled { opacity: 0.45; cursor: default; }
  .sowlive-player-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .sowlive-player-tool {
    height: 37px;
    padding: 0 11px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-radius: 10px;
    border: 1px solid rgba(255,255,255,0.1);
    background: rgba(255,255,255,0.045);
    color: rgba(255,255,255,0.68);
    font-size: 10px;
    font-weight: 800;
    white-space: nowrap;
    cursor: pointer;
  }
  .sowlive-player-tool:hover { background: rgba(255,255,255,0.09); color: #fff; }
  .sowlive-player-tool-accent {
    border-color: var(--accent-glow);
    background: var(--accent-soft);
    color: var(--accent-bright);
  }
  .sowlive-player-tool-accent:hover { filter: brightness(1.1); background: var(--accent-soft); color: var(--accent-bright); }

  .sowlive-player-empty {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 32px;
    text-align: center;
    border: 1px dashed rgba(255,255,255,0.15);
    border-radius: 20px;
    background: var(--bg-primary);
  }
  .sowlive-player-empty-glow {
    position: absolute;
    width: min(520px, 80vw);
    height: min(520px, 80vw);
    border-radius: 50%;
    background: radial-gradient(circle, color-mix(in srgb, var(--accent) 18%, transparent), transparent 65%);
    opacity: 0.8;
    pointer-events: none;
  }
  .sowlive-player-empty-icon {
    position: relative;
    width: 88px;
    height: 88px;
    margin-bottom: 16px;
    display: grid;
    place-items: center;
    border-radius: 26px;
    border: 1px solid var(--accent-glow);
    background: var(--accent-soft);
    color: var(--accent-bright);
    box-shadow: 0 18px 50px color-mix(in srgb, var(--accent) 16%, transparent);
  }
  .sowlive-player-empty h2 {
    position: relative;
    margin: 2px 0 8px;
    font-size: clamp(22px, 3vw, 32px);
    font-weight: 900;
    color: #fff;
  }
  .sowlive-player-empty-desc {
    position: relative;
    margin: 0;
    max-width: 440px;
    color: rgba(255,255,255,0.5);
    font-size: 12px;
    line-height: 1.6;
  }
  .sowlive-player-empty-actions {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin-top: 20px;
  }
  .sowlive-player-empty-primary,
  .sowlive-player-empty-secondary {
    height: 38px;
    padding: 0 14px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    border-radius: 10px;
    font-size: 11px;
    font-weight: 800;
    cursor: pointer;
  }
  .sowlive-player-empty-primary {
    background: var(--accent);
    border: 1px solid var(--accent-glow);
    color: var(--accent-foreground, #07100d);
    box-shadow: 0 10px 26px color-mix(in srgb, var(--accent) 20%, transparent);
  }
  .sowlive-player-empty-secondary {
    background: rgba(255,255,255,0.045);
    border: 1px solid rgba(255,255,255,0.1);
    color: rgba(255,255,255,0.72);
  }
  .sowlive-player-empty-secondary:hover { background: rgba(255,255,255,0.09); color: #fff; }

  .sowlive-player-workspace {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 320px;
    gap: 12px;
  }
  .sowlive-player-workspace.panel-closed { grid-template-columns: minmax(0, 1fr); }
  .sowlive-player-stage-card {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--glass-border);
    border-radius: 16px;
    background: var(--bg-primary);
  }
  .sowlive-player-stage-head {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-bottom: 1px solid rgba(255,255,255,0.06);
    background: color-mix(in srgb, var(--bg-secondary) 90%, transparent);
  }
  .sowlive-player-model-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: rgba(255,255,255,0.5);
    font-size: 10px;
    font-family: ui-monospace, monospace;
  }
  .sowlive-player-panel-toggle {
    height: 29px;
    padding: 0 8px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border-radius: 8px;
    border: 1px solid rgba(255,255,255,0.09);
    background: rgba(255,255,255,0.04);
    color: rgba(255,255,255,0.6);
    font-size: 9px;
    font-weight: 700;
    cursor: pointer;
  }
  .sowlive-player-panel-toggle:hover { background: rgba(255,255,255,0.08); color: #fff; }
  .sowlive-player-stage {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    background:
      radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--accent) 10%, transparent), transparent 44%),
      var(--bg-primary);
  }
  .sowlive-player-canvas-wrap { position: absolute; inset: 0; }
  .sowlive-player-dock {
    flex: none;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    padding: 9px 12px;
    border-top: 1px solid rgba(255,255,255,0.07);
    background: color-mix(in srgb, var(--bg-secondary) 94%, transparent);
  }
  .sowlive-player-talk,
  .sowlive-player-reset {
    height: 33px;
    padding: 0 11px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-radius: 9px;
    font-size: 10px;
    font-weight: 800;
    cursor: pointer;
  }
  .sowlive-player-talk {
    border: 1px solid var(--accent-glow);
    background: var(--accent-soft);
    color: var(--accent-bright);
  }
  .sowlive-player-talk.active { background: var(--accent); color: var(--accent-foreground, #07100d); }
  .sowlive-player-reactions { display: flex; flex-wrap: wrap; gap: 4px; }
  .sowlive-player-reaction {
    height: 30px;
    padding: 0 8px;
    border-radius: 8px;
    border: 1px solid rgba(255,255,255,0.08);
    background: rgba(255,255,255,0.04);
    color: rgba(255,255,255,0.58);
    font-size: 9px;
    font-weight: 700;
    cursor: pointer;
  }
  .sowlive-player-reaction:hover { background: rgba(255,255,255,0.09); color: #fff; }
  .sowlive-player-reaction.active { border-color: var(--accent-glow); background: var(--accent-soft); color: var(--accent-bright); }
  .sowlive-player-reset {
    margin-left: auto;
    border: 1px solid rgba(255,255,255,0.09);
    background: rgba(255,255,255,0.04);
    color: rgba(255,255,255,0.55);
  }
  .sowlive-player-reset:hover { background: rgba(255,255,255,0.09); color: #fff; }

  .sowlive-player-panel {
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow-y: auto;
    padding-right: 2px;
    scrollbar-width: thin;
    scrollbar-color: rgba(255,255,255,0.14) transparent;
  }
  .sowlive-player-card {
    flex: none;
    padding: 12px;
    border: 1px solid var(--glass-border);
    border-radius: 14px;
    background: var(--surface-glass-card);
  }
  .sowlive-player-card-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 9px;
  }
  .sowlive-player-card-title { margin: 0; color: rgba(255,255,255,0.9); font-size: 11px; font-weight: 800; }
  .sowlive-player-card-hint { margin: 2px 0 0; color: rgba(255,255,255,0.35); font-size: 9px; line-height: 1.4; }
  .sowlive-player-count {
    flex: none;
    min-width: 24px;
    height: 20px;
    padding: 0 5px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 6px;
    background: rgba(255,255,255,0.045);
    color: rgba(255,255,255,0.35);
    font: 700 9px ui-monospace, monospace;
  }
  .sowlive-player-emotions { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }
  .sowlive-player-emotion {
    min-width: 0;
    height: 30px;
    padding: 0 7px;
    display: flex;
    align-items: center;
    gap: 5px;
    border-radius: 8px;
    border: 1px solid rgba(255,255,255,0.07);
    background: rgba(255,255,255,0.025);
    color: rgba(255,255,255,0.55);
    font-size: 9.5px;
    font-weight: 700;
    cursor: pointer;
  }
  .sowlive-player-emotion .dot {
    width: 4px;
    height: 4px;
    flex: none;
    border-radius: 999px;
    background: rgba(255,255,255,0.2);
  }
  .sowlive-player-emotion:hover { background: rgba(255,255,255,0.06); color: #fff; }
  .sowlive-player-emotion.active { background: var(--accent-soft); border-color: var(--accent-glow); color: var(--accent-bright); }
  .sowlive-player-emotion.active .dot { background: var(--accent); box-shadow: 0 0 6px var(--accent); }
  .sowlive-player-sliders { display: flex; flex-direction: column; gap: 7px; }
  .sowlive-player-slider {
    display: block;
    padding: 6px 8px 7px;
    border-radius: 9px;
    border: 1px solid rgba(255,255,255,0.055);
    background: rgba(255,255,255,0.02);
  }
  .sowlive-player-slider > span {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
    color: rgba(255,255,255,0.55);
    font-size: 9.5px;
  }
  .sowlive-player-slider .mono { color: rgba(255,255,255,0.72); font-family: ui-monospace, monospace; }
  .sowlive-player-behavior {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 10px;
    padding-top: 9px;
    border-top: 1px solid rgba(255,255,255,0.05);
  }
  .sowlive-player-switch {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    color: rgba(255,255,255,0.55);
    font-size: 9.5px;
    font-weight: 700;
    cursor: pointer;
  }
  .sowlive-player-switch .track {
    position: relative;
    width: 30px;
    height: 17px;
    flex: none;
    border-radius: 999px;
    border: 1px solid rgba(255,255,255,0.1);
    background: rgba(255,255,255,0.07);
    transition: background 150ms ease, border-color 150ms ease;
  }
  .sowlive-player-switch .track::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 11px;
    height: 11px;
    border-radius: 999px;
    background: rgba(255,255,255,0.55);
    transition: transform 150ms ease, background 150ms ease;
  }
  .sowlive-player-switch input:checked ~ .track {
    border-color: var(--accent-glow);
    background: var(--accent-soft);
  }
  .sowlive-player-switch input:checked ~ .track::after {
    transform: translateX(13px);
    background: var(--accent-bright);
  }
  .sowlive-player-poke {
    height: 29px;
    padding: 0 9px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border-radius: 8px;
    border: 1px solid rgba(255,255,255,0.1);
    background: rgba(255,255,255,0.045);
    color: rgba(255,255,255,0.62);
    font-size: 9.5px;
    font-weight: 700;
    cursor: pointer;
  }
  .sowlive-player-poke:hover { background: rgba(255,255,255,0.09); color: #fff; }

  @media (max-width: 1200px) {
    .sowlive-app-main-studio,
    .sowlive-app-main-player { overflow-y: auto; }
    .sowlive-player-view { height: auto; min-height: 100%; }
    .sowlive-player-workspace { grid-template-columns: minmax(0, 1fr); }
    .sowlive-player-workspace.panel-closed { grid-template-columns: minmax(0, 1fr); }
    .sowlive-player-stage-card { min-height: 480px; }
    .sowlive-player-panel { overflow: visible; }
  }
  @media (max-width: 760px) {
    .sowlive-player-picker { min-width: 100%; }
    .sowlive-player-tools { width: 100%; }
    .sowlive-player-tool { flex: 1; justify-content: center; }
    .sowlive-player-stage-card { min-height: 400px; }
    .sowlive-player-reset { margin-left: 0; }
    .sowlive-player-empty { padding: 24px; }
  }

</style>
