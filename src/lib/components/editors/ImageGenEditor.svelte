<script lang="ts">
  import { onMount } from 'svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { imageStore, SUPPORTED_IMAGE_PROVIDERS } from '../../stores/image.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import SowSpinBox from '../ui/SowSpinBox.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { IMAGE_PROMPT_SYSTEM_PROMPT } from '../../utils/image-prompt';
  import { normalizeImageProvider, DEFAULT_IMAGEGEN_SETTINGS } from '../../utils/imagegen-settings';
  import { pickFile } from '../../utils/fileDialog';
  import { listGeneratedImages, deleteGeneratedImage, type GeneratedImageEntry } from '../../ipc';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { tooltip } from '../../utils/tooltip';
  import {
    Image as ImageIcon,
    FlaskConical,
    AlertTriangle,
    Check,
    ArrowLeft,
    Save,
    Palette,
    Sliders,
    FileJson,
    RotateCcw,
    Trash2,
    RefreshCw,
  } from 'lucide-svelte';
  interface Props {
    onBack?: () => void;
  }
  let { onBack }: Props = $props();
  const PROVIDERS = SUPPORTED_IMAGE_PROVIDERS.slice();
  let testPrompt = $state('');
  let lastImage = $state<string | null>(null);
  let gallery = $state<GeneratedImageEntry[]>([]);
  let galleryBusy = $state(false);
  const galleryChar = $derived(
    charactersStore.activeCharacter?.name || charactersStore.activeCharacterId || 'Test',
  );
  async function loadGallery(): Promise<void> {
    galleryBusy = true;
    try {
      gallery = await listGeneratedImages(galleryChar);
    } catch {
      gallery = [];
    } finally {
      galleryBusy = false;
    }
  }
  async function removeGalleryImage(entry: GeneratedImageEntry): Promise<void> {
    const ok = await dialogStore.confirm(
      i18n.t.editorImagegen.galleryDelete,
      i18n.t.editorImagegen.galleryDeleteConfirm,
      i18n.t.editorImagegen.galleryDelete,
      undefined,
      true,
    );
    if (!ok) return;
    try {
      await deleteGeneratedImage(galleryChar, entry.relativePath);
      gallery = gallery.filter((e) => e.relativePath !== entry.relativePath);
    } catch (err) {
      sow_toast(String((err as any)?.message || err), i18n.t.editorImagegen.toastSection, 'error', 5000);
    }
  }
  onMount(() => {
    void loadGallery();
  });
  let lastGalleryChar = '';
  let lastGalleryPath: string | null = null;
  $effect(() => {
    const char = galleryChar;
    const path = imageStore.lastGeneratedPath;
    if (char !== lastGalleryChar || (path && path !== lastGalleryPath)) {
      lastGalleryChar = char;
      lastGalleryPath = path;
      void loadGallery();
    }
  });
  let saved = $state(false);
  const cfg = $derived(settingsStore.imageGen);
  const isLocal = $derived(cfg.provider === 'Automatic1111' || cfg.provider === 'ComfyUI');
  const isComfy = $derived(normalizeImageProvider(cfg.provider) === 'ComfyUI');
  const currentApiUrl = $derived(isComfy ? cfg.comfyUiApiUrl : cfg.automatic1111ApiUrl);
  const currentApiPlaceholder = $derived(
    isComfy ? 'http://127.0.0.1:8188/' : 'http://127.0.0.1:7860/',
  );
  function updateCurrentApiUrl(event: Event) {
    const value = (event.currentTarget as HTMLInputElement).value;
    if (isComfy) cfg.comfyUiApiUrl = value;
    else cfg.automatic1111ApiUrl = value;
  }
  async function pickWorkflowFile() {
    const path = await pickFile({
      title: i18n.t.editorImagegen.workflowPickTitle,
      filters: [{ name: 'ComfyUI API workflow', extensions: ['json'] }],
    });
    if (path) cfg.workflowPath = path;
  }
  function clampDim(v: number): number {
    const n = Math.max(64, Math.round(Number(v) || 512));
    const rem = n % 64;
    if (rem === 0) return n;
    return rem >= 32 ? n + (64 - rem) : Math.max(64, n - rem);
  }
  function handleSave() {
    cfg.width = clampDim(cfg.width);
    cfg.height = clampDim(cfg.height);
    cfg.steps = Math.max(1, Math.min(150, Math.round(cfg.steps) || 20));
    cfg.sampler = (cfg.sampler || '').trim() || 'Euler a';
    cfg.cfgScale = Math.min(30, Math.max(1, Number(cfg.cfgScale) || 7));
    settingsStore.saveImageGen();
    saved = true;
    sow_toast(i18n.t.editorImagegen.toastSaved, i18n.t.editorImagegen.toastSection, 'success', 2000);
    setTimeout(() => (saved = false), 2000);
  }
  function handleReset() {
    const d = DEFAULT_IMAGEGEN_SETTINGS;
    cfg.checkpoint = d.checkpoint;
    cfg.workflowPath = d.workflowPath;
    cfg.prefixPrompt = d.prefixPrompt;
    cfg.negativePrompt = d.negativePrompt;
    cfg.width = d.width;
    cfg.height = d.height;
    cfg.steps = d.steps;
    cfg.sampler = d.sampler;
    cfg.cfgScale = d.cfgScale;
    settingsStore.saveImageGen();
    sow_toast(i18n.t.editorImagegen.toastReset, i18n.t.editorImagegen.toastSection, 'success', 2000);
  }
  async function handleTest() {
    if (!testPrompt.trim()) {
      sow_toast(i18n.t.editorImagegen.toastNeedPrompt, i18n.t.editorImagegen.toastSection, 'info');
      return;
    }
    if (!cfg.enabled) {
      sow_toast(i18n.t.editorImagegen.toastEnableFirst, i18n.t.editorImagegen.toastSection, 'info');
      return;
    }
    handleSave();
    imageStore.clearPromptRequest();
    const charName = charactersStore.activeCharacter?.name || charactersStore.activeCharacterId || 'Test';
    const res = await imageStore.generate(testPrompt.trim(), charName, {
      provider: cfg.provider,
      width: cfg.width,
      height: cfg.height,
      steps: cfg.steps,
      samplerName: cfg.sampler,
      cfgScale: cfg.cfgScale,
    })
      .then((r) => {
        lastImage = r.relative_path;
        void loadGallery();
        sow_toast(i18n.t.editorImagegen.toastGenerated, i18n.t.editorImagegen.toastSection, 'success', 2500);
        return r;
      })
      .catch((err: any) => {
        lastImage = null;
        sow_toast(
          imageStore.error || String(err?.message || err),
          i18n.t.editorImagegen.toastSection,
          'error',
          8000
        );
        throw err;
      });
    return res;
  }
</script>
<div class="h-full flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] overflow-hidden font-sans">
  <header
    class="h-14 border-b border-[var(--glass-border)] bg-[var(--surface-glass)] backdrop-blur-xl px-4 flex items-center justify-between shrink-0 z-20 shadow-md gap-3"
  >
    <div class="flex items-center gap-3 min-w-0">
      <button
        type="button"
        onclick={() => onBack?.()}
        class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/80 hover:text-white flex items-center gap-2 transition-all cursor-pointer shrink-0"
        use:tooltip={{ text: i18n.t.editorImagegen.backTitle, position: 'bottom' }}
      >
        <ArrowLeft class="w-4 h-4 text-[var(--accent)]" />
        <span class="hidden sm:inline">{i18n.t.editorImagegen.back}</span>
      </button>
      <div class="h-5 w-px bg-white/10 hidden sm:block shrink-0"></div>
      <div class="min-w-0">
        <h1 class="text-sm font-bold tracking-wide text-white/95 truncate">
          {i18n.t.editorImagegen.title}
        </h1>
        <p class="text-[11px] text-white/45 truncate hidden sm:block">
          {i18n.t.editorImagegen.subtitle}
        </p>
      </div>
    </div>
    <div class="flex items-center gap-3 shrink-0">
      <label class="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 cursor-pointer text-xs font-semibold text-white">
        <input
          type="checkbox"
          bind:checked={cfg.enabled}
          class="w-4 h-4 rounded accent-[var(--accent)] cursor-pointer"
        />
        <span>{cfg.enabled ? i18n.t.editorImagegen.enabledOn : i18n.t.editorImagegen.enabledOff}</span>
      </label>
      <button
        type="button"
        onclick={handleReset}
        use:tooltip={{ text: i18n.t.editorImagegen.resetHint, position: 'bottom' }}
        class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/80 hover:text-white flex items-center gap-2 transition-all cursor-pointer"
      >
        <RotateCcw class="w-4 h-4" />
        <span class="hidden sm:inline">{i18n.t.editorImagegen.resetBtn}</span>
      </button>
      <button
        type="button"
        onclick={handleSave}
        class="h-9 px-4 rounded-xl bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
      >
        {#if saved}
          <Check class="w-4 h-4 animate-scale" />
          <span>{i18n.t.editorImagegen.saved}</span>
        {:else}
          <Save class="w-4 h-4" />
          <span>{i18n.t.editorImagegen.save}</span>
        {/if}
      </button>
    </div>
  </header>
  <main class="flex-1 overflow-y-auto p-6 sow-scroll">
    <div class="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
      <div class="space-y-5">
        <div
          class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg space-y-4"
        >
          <div class="flex items-center gap-2">
            <h2 class="text-xs font-bold uppercase tracking-[1px] text-white/80">
              {i18n.t.editorImagegen.connTitle}
            </h2>
          </div>
          <div>
            <span class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
              {i18n.t.editorImagegen.providerLabel}
            </span>
            <SowSelect
              bind:value={cfg.provider}
              options={PROVIDERS.map((p) => ({ value: p, label: p }))}
            />
          </div>
          <div>
            <label for="img-api-url" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
              {i18n.t.editorImagegen.apiUrlLabel}
            </label>
            <input
              id="img-api-url"
              type="text"
              value={currentApiUrl}
              oninput={updateCurrentApiUrl}
              placeholder={currentApiPlaceholder}
              class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[var(--accent)] text-xs font-mono text-white outline-none"
            />
            <p class="text-[10px] text-white/40 mt-1.5">
              {isComfy ? i18n.t.editorImagegen.apiUrlComfyHint : i18n.t.editorImagegen.apiUrlA1111Hint}
            </p>
          </div>
          {#if isComfy}
            <div>
            <label for="img-checkpoint" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
              {i18n.t.editorImagegen.checkpointLabel}
            </label>
            <input
              id="img-checkpoint"
              type="text"
              bind:value={cfg.checkpoint}
              placeholder={i18n.t.editorImagegen.checkpointPh}
              class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[var(--accent)] text-xs text-white outline-none"
            />
          </div>
            <div>
              <div class="flex items-center justify-between gap-2 mb-1.5">
                <label for="img-workflow-path" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50">
                  {i18n.t.editorImagegen.workflowLabel}
                </label>
                <button
                  type="button"
                  onclick={pickWorkflowFile}
                  class="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 text-[10px] font-semibold text-white/75 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileJson class="w-3 h-3" />
                  <span>{i18n.t.editorImagegen.workflowPick}</span>
                </button>
              </div>
              <textarea
                id="img-workflow-path"
                bind:value={cfg.workflowPath}
                placeholder={i18n.t.editorImagegen.workflowPh}
                rows="5"
                spellcheck="false"
                class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[var(--accent)] text-xs font-mono text-white outline-none resize-y"
              ></textarea>
              <p class="text-[10px] text-white/40 leading-relaxed mt-1.5">
                {i18n.t.editorImagegen.workflowHint}
              </p>
            </div>
          {:else}
            <p class="text-[10px] text-white/40 leading-relaxed">{i18n.t.editorImagegen.checkpointA1111Hint}</p>
          {/if}
          {#if !isLocal}
            <div>
              <label for="img-api-key" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
                {i18n.t.editorImagegen.apiKeyLabel}
              </label>
              <input
                id="img-api-key"
                type="password"
                bind:value={cfg.apiKey}
                placeholder={i18n.t.editorImagegen.apiKeyPh}
                class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[var(--accent)] text-xs font-mono text-white outline-none"
              />
            </div>
          {/if}
        </div>
        <div
          class="rounded-2xl bg-rose-500/10 border border-rose-500/20 p-4 flex gap-3 text-xs text-rose-300 leading-relaxed"
        >
          <AlertTriangle class="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <p>
            {i18n.t.editorImagegen.vramWarning}
          </p>
        </div>
      </div>
      <div class="space-y-5">
        <div
          class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg space-y-4"
        >
          <div class="flex items-center gap-2">
            <Palette class="w-4 h-4 text-[var(--accent)]" />
            <h2 class="text-xs font-bold uppercase tracking-[1px] text-white/80">
              {i18n.t.editorImagegen.promptsTitle}
            </h2>
          </div>
          <div>
            <label for="img-prefix-prompt" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
              {i18n.t.editorImagegen.prefixLabel}
            </label>
            <input
              id="img-prefix-prompt"
              type="text"
              bind:value={cfg.prefixPrompt}
              class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[var(--accent)] text-xs text-white outline-none"
            />
          </div>
          <div>
            <label for="img-negative-prompt" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
              {i18n.t.editorImagegen.negativeLabel}
            </label>
            <input
              id="img-negative-prompt"
              type="text"
              bind:value={cfg.negativePrompt}
              class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[var(--accent)] text-xs text-white outline-none"
            />
          </div>
          <details class="rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
            <summary class="text-[11px] font-semibold text-white/65 cursor-pointer">
              {i18n.t.editorImagegen.promptInstructionsTitle}
            </summary>
            <pre class="mt-3 whitespace-pre-wrap break-words text-[10px] leading-relaxed text-white/45 font-mono">{IMAGE_PROMPT_SYSTEM_PROMPT}</pre>
          </details>
          <label class="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-3.5 cursor-pointer">
            <input
              type="checkbox"
              bind:checked={cfg.autoGenerateAfterReply}
              disabled={!cfg.enabled}
              class="mt-0.5 w-4 h-4 accent-[var(--accent)] cursor-pointer disabled:cursor-not-allowed"
            />
            <span class="flex flex-col gap-1">
              <span class="text-xs font-semibold text-white/85">{i18n.t.editorImagegen.autoGenerateLabel}</span>
              <span class="text-[10px] text-white/45 leading-relaxed">{i18n.t.editorImagegen.autoGenerateHint}</span>
            </span>
          </label>
<label class="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-3.5 cursor-pointer">
            <input
              type="checkbox"
              bind:checked={cfg.reviewPrompt}
              disabled={!cfg.enabled}
              class="mt-0.5 w-4 h-4 accent-[var(--accent)] cursor-pointer disabled:cursor-not-allowed"
            />
            <span class="flex flex-col gap-1">
              <span class="text-xs font-semibold text-white/85">{i18n.t.voiceTools.reviewPrompt}</span>
              <span class="text-[10px] text-white/45 leading-relaxed">{i18n.t.voiceTools.reviewHelp}</span>
            </span>
          </label>
        </div>
        <div
          class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg space-y-4"
        >
          <div class="flex items-center gap-2">
            <Sliders class="w-4 h-4 text-[var(--accent)]" />
            <h2 class="text-xs font-bold uppercase tracking-[1px] text-white/80">
              {i18n.t.editorImagegen.paramsTitle}
            </h2>
          </div>
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label for="img-width" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1">
                {i18n.t.editorImagegen.widthLabel}
              </label>
              <SowSpinBox
                id="img-width"
                min={256}
                max={2048}
                step={64}
                bind:value={cfg.width}
                ariaLabel={i18n.t.editorImagegen.widthLabel}
                class="max-w-36"
              />
            </div>
            <div>
              <label for="img-height" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1">
                {i18n.t.editorImagegen.heightLabel}
              </label>
              <SowSpinBox
                id="img-height"
                min={256}
                max={2048}
                step={64}
                bind:value={cfg.height}
                ariaLabel={i18n.t.editorImagegen.heightLabel}
                class="max-w-36"
              />
            </div>
            <div>
              <label for="img-steps" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1">
                {i18n.t.editorImagegen.stepsLabel}
              </label>
              <SowSpinBox
                id="img-steps"
                min={1}
                max={150}
                step={1}
                bind:value={cfg.steps}
                ariaLabel={i18n.t.editorImagegen.stepsLabel}
                class="max-w-36"
              />
            </div>
          </div>
          <p class="text-[10px] text-white/35">{i18n.t.editorImagegen.dimsNote}</p>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="img-sampler" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1">
                {i18n.t.editorImagegen.samplerLabel}
              </label>
              <input
                id="img-sampler"
                type="text"
                list="img-sampler-list"
                bind:value={cfg.sampler}
                placeholder={i18n.t.editorImagegen.samplerPh}
                aria-label={i18n.t.editorImagegen.samplerLabel}
                class="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 focus:border-sky-500/50 text-xs text-white placeholder:text-white/30 outline-none transition-all"
              />
              <datalist id="img-sampler-list">
                {#each ['Euler a', 'Euler', 'LMS', 'Heun', 'DPM2', 'DPM2 a', 'DPM++ 2S a', 'DPM++ 2M', 'DPM++ SDE', 'DPM++ 2M SDE', 'DPM++ 2M SDE Heun', 'DPM++ 3M SDE', 'DPM fast', 'DPM adaptive', 'LMS Karras', 'DPM2 Karras', 'DPM2 a Karras', 'DPM++ 2S a Karras', 'DPM++ 2M Karras', 'DPM++ SDE Karras', 'DPM++ 2M SDE Karras', 'DDIM', 'PLMS', 'UniPC'] as s}
                  <option value={s}></option>
                {/each}
              </datalist>
            </div>
            <div>
              <label for="img-cfg" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1">
                {i18n.t.editorImagegen.cfgLabel}
              </label>
              <SowSpinBox
                id="img-cfg"
                min={1}
                max={30}
                step={0.5}
                bind:value={cfg.cfgScale}
                ariaLabel={i18n.t.editorImagegen.cfgLabel}
                class="max-w-36"
              />
            </div>
          </div>
          <p class="text-[10px] text-white/35">{i18n.t.editorImagegen.samplerHint}</p>
        </div>
        <div
          class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg space-y-4"
        >
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold uppercase tracking-[1px] text-white/80 flex items-center gap-2">
              <FlaskConical class="w-4 h-4 text-[var(--accent)]" />
              {i18n.t.editorImagegen.testTitle}
            </span>
          </div>
          <div class="flex gap-2">
            <input
              type="text"
              bind:value={testPrompt}
              placeholder={i18n.t.editorImagegen.testPh}
              class="flex-1 px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[var(--accent)] text-xs text-white placeholder:text-white/30 outline-none"
            />
            <button
              type="button"
              onclick={handleTest}
              disabled={imageStore.isGenerating || imageStore.isPreparingPrompt}
              class="px-4 py-2 rounded-xl bg-[var(--accent-soft)] hover:brightness-125 border border-[var(--accent-glow)] text-[var(--accent-bright)] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all"
            >
              <FlaskConical class="w-3.5 h-3.5" />
              <span>{imageStore.isGenerating || imageStore.isPreparingPrompt ? i18n.t.editorImagegen.generating : i18n.t.editorImagegen.testBtn}</span>
            </button>
          </div>
          {#if lastImage}
            <div
              class="rounded-xl overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center min-h-[140px] p-2"
            >
              <img
                src={resolveAvatarUrl(lastImage)}
                alt={i18n.t.editorImagegen.testImageAlt}
                class="max-h-72 rounded-lg object-contain shadow-md"
              />
            </div>
            <p class="text-[10px] font-mono text-white/40 break-all">{lastImage}</p>
          {:else}
            <div
              class="rounded-xl border border-dashed border-white/10 min-h-[100px] flex flex-col items-center justify-center gap-1.5 text-white/30 text-xs"
            >
              <ImageIcon class="w-5 h-5" />
              <span>{i18n.t.editorImagegen.testEmpty}</span>
            </div>
          {/if}
          {#if imageStore.lastPromptRequest}
            <details class="rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <summary class="text-[11px] font-semibold text-white/65 cursor-pointer">
                {i18n.t.editorImagegen.lastLlmRequestTitle}
              </summary>
              <div class="mt-3 flex flex-col gap-3">
                <div>
                  <p class="text-[10px] uppercase tracking-wider text-white/35 mb-1">{i18n.t.editorImagegen.promptRequestSystemLabel}</p>
                  <pre class="whitespace-pre-wrap break-words text-[10px] leading-relaxed text-white/50 font-mono">{imageStore.lastPromptRequest.system}</pre>
                </div>
                <div>
                  <p class="text-[10px] uppercase tracking-wider text-white/35 mb-1">{i18n.t.editorImagegen.promptRequestInputLabel}</p>
                  <pre class="whitespace-pre-wrap break-words text-[10px] leading-relaxed text-white/50 font-mono">{imageStore.lastPromptRequest.user}</pre>
                </div>
              </div>
            </details>
          {/if}
          {#if imageStore.lastPrompt}
            <details class="rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <summary class="text-[11px] font-semibold text-white/65 cursor-pointer">
                {i18n.t.editorImagegen.lastImagePromptTitle}
              </summary>
              <pre class="mt-3 whitespace-pre-wrap break-words text-[10px] leading-relaxed text-white/50 font-mono">{imageStore.lastPrompt}</pre>
            </details>
          {/if}
        </div>
      </div>
    </div>
    <div class="max-w-5xl mx-auto mt-6 rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg space-y-4">
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-2">
          <ImageIcon class="w-4 h-4 text-[var(--accent)]" />
          <span class="text-xs font-bold uppercase tracking-[1px] text-white/80">{i18n.t.editorImagegen.galleryTitle}</span>
          <span class="text-[10px] font-mono text-white/40">
            {i18n.t.editorImagegen.galleryCount.replace('{n}', String(gallery.length))}
          </span>
        </div>
        <button
          type="button"
          onclick={() => void loadGallery()}
          disabled={galleryBusy}
          use:tooltip={{ text: i18n.t.editorImagegen.galleryRefresh, position: 'left' }}
          class="h-8 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[11px] font-semibold text-white/70 hover:text-white flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
        >
          <RefreshCw class="w-3.5 h-3.5 {galleryBusy ? 'animate-spin' : ''}" />
          {i18n.t.editorImagegen.galleryRefresh}
        </button>
      </div>
      {#if gallery.length === 0}
        <div class="rounded-xl border border-dashed border-white/10 min-h-[110px] flex flex-col items-center justify-center gap-1.5 text-white/30 text-xs">
          <ImageIcon class="w-5 h-5" />
          <span>{i18n.t.editorImagegen.galleryEmpty}</span>
        </div>
      {:else}
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {#each gallery as entry (entry.relativePath)}
            <div class="group relative rounded-xl overflow-hidden border border-white/10 bg-black/40">
              <img
                src={resolveAvatarUrl(entry.absolutePath)}
                alt={entry.fileName}
                loading="lazy"
                class="w-full aspect-square object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div class="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent">
                <p class="text-[10px] font-mono text-white/75 truncate">{entry.fileName}</p>
              </div>
              <button
                type="button"
                onclick={() => void removeGalleryImage(entry)}
                use:tooltip={{ text: i18n.t.editorImagegen.galleryDelete, position: 'left' }}
                class="absolute top-2 right-2 w-7 h-7 rounded-lg bg-black/60 hover:bg-rose-600 text-white/70 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
              >
                <Trash2 class="w-3.5 h-3.5" />
              </button>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </main>
</div>
