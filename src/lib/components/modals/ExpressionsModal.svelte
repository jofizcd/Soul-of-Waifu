<script lang="ts">
  import { dialogStore } from '../../stores/dialog.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruModalExpressions, enModalExpressions } from '../../i18n/modal_expressions';
  import { getCharacterShard } from '../../ipc';
  import {
    listSowLiveModels,
    listVrmModels,
    listEmotionImageFolders,
    openVisualModelsFolder,
  } from '../../ipc';
  import type { VisualModelEntry } from '../../types/contracts';
  import { resolveAvatarUrl, getAvatarUrlAsync } from '../../utils/avatar';
  import { avatarPreview } from '../../sowlive/preview';
  let revision = $state(0);
  function thumbnail(node: HTMLImageElement, options: {path:string; kind:'images' | 'sowlive' | 'vrm'}) {
    const controller = new AbortController();
    let url = '';
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      void avatarPreview(options.path, options.kind, controller.signal).then(blob => {
        if (!blob || controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        node.src = url;
      }).catch(() => {});
    });
    observer.observe(node);
    return { destroy() {
      observer.disconnect();
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    }};
  }
  import { tooltip } from '../../utils/tooltip';
  import { fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import {
    EyeOff,
    Image,
    Smile,
    Box,
    FolderOpen,
    Check,
    X,
    Layers,
    Copy,
    RefreshCw,
  } from 'lucide-svelte';
  const t = $derived(i18n.pick(ruModalExpressions, enModalExpressions));
  const isOpen = $derived(dialogStore.activeModal.type === 'expressions');
  const charData = $derived(dialogStore.activeModal.data?.character);
  type VisualMode = 'Nothing' | 'Expressions Images' | 'SoW Live' | 'VRM';
  let activeMode = $state<VisualMode>('Nothing');
  let expressionImagesFolder = $state('');
  let sowliveModel = $state('');
  import SowSelect from '../ui/SowSelect.svelte';
  import { styles } from '../visualization/vrm-motion';
  let motionStyle = $state('natural');
  const motionOptions=$derived(styles.map((value,i)=>({value,label:t.motionProfiles.split('|')[i]})));
  let vrmModelFile = $state('');
  let vrmOptions = $state<VisualModelEntry[]>([]);
  let sowliveOptions = $state<VisualModelEntry[]>([]);
  let spriteOptions = $state<VisualModelEntry[]>([]);
  let visualListsLoading = $state(false);
  import { EMOTION_SPECS, type EmotionSpec } from '../../i18n/emotion-specs';
  let copiedFilename = $state<string | null>(null);
  let copiedTimer: ReturnType<typeof setTimeout> | null = null;
  async function handleCopyFilename(file: string) {
    try {
      await navigator.clipboard.writeText(file);
      copiedFilename = file;
      if (copiedTimer) clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => {
        copiedFilename = null;
      }, 1800);
      sow_toast(
        t.modes.expressions.copiedToast.replace('{file}', file),
        'Sprites',
        'success',
        2000
      );
    } catch {}
  }
  async function loadBundledModelLists() {
    visualListsLoading = true;
    try {
      const [sowlive, vrm, sprites] = await Promise.all([
        listSowLiveModels(),
        listVrmModels(),
        listEmotionImageFolders(),
      ]);
      sowliveOptions = sowlive;
      vrmOptions = vrm;
      spriteOptions = sprites;
      revision++;
    } catch {} finally {
      visualListsLoading = false;
    }
  }
  $effect(() => {
    if (isOpen && charData) {
      activeMode = (charData.current_sow_system_mode || 'Nothing') as VisualMode;
      expressionImagesFolder = charData.expression_images_folder || '';
      sowliveModel = charData.sowlive_model || '';
      motionStyle = charData.vrm_motion_style || 'natural';
      vrmModelFile = charData.vrm_model_file || '';
      void loadBundledModelLists();
    }
  });
  let pillAvatarSrc = $state('');
  $effect(() => {
    const src = (isOpen && charData?.avatar) || '';
    pillAvatarSrc = resolveAvatarUrl(src);
    if (!src) return;
    let cancelled = false;
    void getAvatarUrlAsync(src).then((u) => {
      if (!cancelled && u) pillAvatarSrc = u;
    });
    return () => {
      cancelled = true;
    };
  });
  const visualModes = $derived([
    { 
      id: 'Nothing' as VisualMode, 
      label: t.modes.nothing.label,
      desc: t.modes.nothing.desc,
      icon: EyeOff 
    },
    { 
      id: 'Expressions Images' as VisualMode, 
      label: t.modes.expressions.label,
      desc: t.modes.expressions.desc,
      icon: Image 
    },
    {
      id: 'SoW Live' as VisualMode,
      label: t.modes.sowlive.label,
      desc: t.modes.sowlive.desc,
      icon: Smile
    },
    { 
      id: 'VRM' as VisualMode, 
      label: t.modes.vrm.label,
      desc: t.modes.vrm.desc,
      icon: Box 
    }
  ]);
  async function saveSettings() {
    const charName = charData?.name || '';
    const charId = charData?.id || '';
    if (!charName && !charId) return;
    const patch = {
      current_sow_system_mode: activeMode,
      expression_images_folder: expressionImagesFolder,
      sowlive_model: sowliveModel,
      vrm_motion_style: motionStyle,
      vrm_model_file: vrmModelFile
    };
    if (charId) chatStore.updateCharacter(charId, patch);
    try {
      const shard: any = await getCharacterShard(charName || charId);
      if (!shard) throw new Error('shard not found');
      Object.assign(shard, patch);
      const saveName = shard.character_name || charName;
      await charactersStore.saveCharacter(shard, saveName, { originalName: saveName });
      if (charId) chatStore.updateCharacter(charId, patch);
    } catch (err) {
      console.warn('[ExpressionsModal] shard persist failed, in-memory only:', err);
    }
    sow_toast(
      t.toasts.modeSaved.replace('{name}', charData?.name || ''),
      t.toasts.visualSettingsTitle,
      'success'
    );
    dialogStore.closeModal();
  }
  function close() {
    dialogStore.closeModal();
  }
  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') close();
  }
  import { gestures, library, parseMotion } from '../visualization/vrm-library';
  import { resolveVrmModelPath } from '../visualization/model-paths';
  let clips=$state<Record<string,string>>({});
  let caps=$state<number[]>([]);
  let motionError=$state(false);
  let busy=$state(false);
  const slots=$derived([...gestures,...EMOTION_SPECS.map(e=>e.id)]);
  $effect(()=>{
    if(activeMode!=='VRM') return;
    let active=true;
    caps=[];
    void resolveVrmModelPath(vrmModelFile).then(path=>{
      if(active && path) caps=JSON.parse(localStorage.getItem('vrm.cap.'+path)||'[]');
    }).catch(()=>{});
    for(const slot of slots) void library(slot).then(file=>{
      if(active && file) clips[slot]=file.name;
    }).catch(()=>motionError=true);
    return ()=>{active=false};
  });
  async function assign(slot:string,file?:File){
    motionError=false;
    busy=true;
    try{
      const data=await file?.arrayBuffer();
      if(data) await parseMotion(data);
      await library(slot,file && data?{name:file.name,data}:null);
      clips[slot]=file?.name||'';
    }catch{motionError=true}finally{busy=false}
  }
</script>
{#snippet cards(kind: 'images' | 'sowlive' | 'vrm', options: VisualModelEntry[], selected: string, choose: (path: string) => void)}
  <div class="grid min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-3">
    {#each options as option (revision + kind + option.path)}
      {@const active = selected === option.path}
      <button type="button" aria-pressed={active} title={option.path} onclick={() => choose(option.path)}
        class="group relative min-w-0 rounded-[var(--ui-radius)] overflow-hidden border text-left cursor-pointer transition-colors {active ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--glass-border)] bg-[var(--surface-glass-card)] hover:border-[var(--accent)]'}">
        <span class="relative grid place-items-center aspect-[4/5] overflow-hidden bg-gradient-to-b from-white/5 to-black/35">
          <Image class="size-7 text-white/20" />
          <img alt="" use:thumbnail={{path:option.path,kind}} onload={e => e.currentTarget.previousElementSibling?.classList.add('invisible')}
            class="absolute inset-0 w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-105" />
          {#if active}<span class="absolute top-2 right-2 rounded-full p-1 bg-[var(--accent)] text-black"><Check class="size-3.5" /></span>{/if}
        </span>
        <span class="block px-3 py-2 truncate font-semibold text-xs">{option.name}</span>
      </button>
    {:else}
      <span class="col-span-full text-xs text-[var(--text-muted)]">{visualListsLoading ? t.scanning : t.noBundled}</span>
    {/each}
  </div>
{/snippet}

<svelte:window onkeydown={handleKeydown} />
{#if isOpen}
  <div 
    transition:fade={{ duration: 200, easing: cubicOut }}
    class="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
    onclick={(e) => { if (e.target === e.currentTarget) close(); }}
    onkeydown={(e) => { if (e.key === 'Escape') close(); }}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <div 
      transition:scale={{ start: 0.95, duration: 220, easing: cubicOut }}
      class="w-[880px] max-w-[95vw] h-[620px] max-h-[92vh] rounded-2xl overflow-hidden bg-[#0c0c10]/95 border border-white/10 shadow-[0_25px_70px_rgba(0,0,0,0.85)] flex flex-col md:flex-row select-none"
    >
      <div class="w-full md:w-[220px] shrink-0 bg-black/40 border-b md:border-b-0 md:border-r border-white/10 flex flex-col justify-between p-3.5">
        <div class="flex flex-col gap-2">
          <div class="px-2.5 pt-2 pb-1 text-[10.5px] font-extrabold tracking-widest text-white/40 uppercase">
            {t.sidebarTitle}
          </div>
          <div class="flex flex-col gap-1.5">
            {#each visualModes as mode}
              {@const active = activeMode === mode.id}
              {@const Icon = mode.icon}
              <button
                type="button"
                onclick={() => activeMode = mode.id}
                class="w-full h-11 px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-all cursor-pointer text-left
                       {active 
                         ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] font-bold shadow-sm' 
                         : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}"
              >
                <Icon class="w-4 h-4 {active ? 'text-[var(--accent)]' : 'text-white/40'} shrink-0" />
                <span class="truncate">{mode.label}</span>
              </button>
            {/each}
          </div>
        </div>
        <div class="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 flex items-center gap-2.5 text-xs">
          {#if pillAvatarSrc}
            <img src={pillAvatarSrc} alt={charData?.name || ''} class="w-7 h-7 rounded-lg object-cover" />
          {/if}
          <div class="flex flex-col min-w-0">
            <span class="text-[9.5px] text-white/40 font-bold uppercase tracking-wider">{t.characterLabel}</span>
            <span class="text-xs font-bold text-white truncate">{charData?.name || t.characterDefault}</span>
          </div>
        </div>
      </div>
      <div class="flex-1 flex flex-col min-w-0 bg-[#121218]/90 overflow-hidden">
        <div class="h-14 px-6 border-b border-white/10 flex items-center justify-between shrink-0">
          <div class="flex items-center gap-2.5">
            <h2 class="text-sm font-bold text-white">
              {t.headerTitle}
            </h2>
          </div>
          <button 
            onclick={close}
            aria-label={t.closeAria}
            class="p-1.5 rounded-xl text-white/40 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
        <div class="flex-1 p-6 overflow-y-auto flex flex-col gap-4 text-xs sow-scroll">
          {#if activeMode === 'Nothing'}
            <div class="p-6 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-3">
              <div class="flex items-center gap-2 text-sky-400 font-bold text-xs">
                <EyeOff class="w-4 h-4" />
                <span>{t.modes.nothing.cardTitle}</span>
              </div>
              <p class="text-white/70 leading-relaxed text-[11.5px]">
                {t.modes.nothing.cardBody}
              </p>
              <div class="mt-2 p-3 rounded-xl bg-black/30 border border-white/5 text-white/50 text-[11px] leading-relaxed">
                {t.modes.nothing.cardTip}
              </div>
            </div>
          {:else if activeMode === 'Expressions Images'}
            <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-4">
              <div class="flex flex-col gap-1.5">
                <span class="block font-bold text-white/60 uppercase tracking-wider text-[10px]">
                  {t.quickPickBundled} (ASSETS/EMOTIONS/IMAGES)
                </span>
                <div class="flex items-start gap-2">
                  {@render cards('images', spriteOptions, expressionImagesFolder, path => expressionImagesFolder = path)}
                  <button
                    type="button"
                    onclick={() => loadBundledModelLists()}
                    disabled={visualListsLoading}
                    use:tooltip={{ text: t.refreshListTitle, position: 'top' }}
                    class="h-10 w-10 shrink-0 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw class="w-4 h-4 {visualListsLoading ? 'animate-spin' : ''}" />
                  </button>
                  <button
                    type="button"
                    onclick={() => openVisualModelsFolder('images')}
                    use:tooltip={{ text: t.openFolderTitle, position: 'top' }}
                    class="h-10 w-10 shrink-0 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <FolderOpen class="w-4 h-4" />
                  </button>
                </div>
              </div>

              
              <div class="flex flex-col gap-3 pt-3 border-t border-white/5">
                <span class="text-xs font-bold text-white">
                  {t.modes.expressions.expectedFilenamesTitle}
                </span>

                <p class="text-[11px] text-white/50 leading-relaxed bg-black/20 p-2.5 rounded-xl border border-white/5">
                  {t.modes.expressions.spritesFormatHint}
                </p>

                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-72 overflow-y-auto sow-scroll pr-1">
                  {#each EMOTION_SPECS as item (item.id)}
                    {@const isCopied = copiedFilename === item.filename}
                    <div
                      class="flex items-center justify-between p-2.5 rounded-xl bg-black/30 hover:bg-white/[0.04] border border-white/5 hover:border-white/15 transition-all group select-text"
                    >
                      <div class="flex items-center gap-2.5 min-w-0 mr-1.5">
                        <span class="text-base select-none shrink-0">{item.emoji}</span>
                        <div class="flex flex-col min-w-0">
                          <code class="text-[11px] font-mono font-bold text-white group-hover:text-[var(--accent)] transition-colors">
                            {item.filename}
                          </code>
                          <span class="text-[10px] text-white/50 truncate">
                            {i18n.pick(item.ru, item.en)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onclick={() => void handleCopyFilename(item.filename)}
                        title={t.modes.expressions.copyFilename}
                        class="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer {isCopied ? 'bg-emerald-500/20 text-emerald-400' : 'text-white/40 hover:text-white hover:bg-white/10'}"
                      >
                        {#if isCopied}
                          <Check class="w-3.5 h-3.5" />
                        {:else}
                          <Copy class="w-3.5 h-3.5" />
                        {/if}
                      </button>
                    </div>
                  {/each}
                </div>
              </div>
            </div>
          {:else if activeMode === 'SoW Live'}
            <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-4">
              <div class="flex flex-col gap-1.5">
                <span class="block font-bold text-white/60 uppercase tracking-wider text-[10px]">
                  {t.quickPickBundled} (ASSETS/EMOTIONS/SOWLIVE)
                </span>
                <div class="flex items-start gap-2">
                  {@render cards('sowlive', sowliveOptions, sowliveModel, path => sowliveModel = path)}
                  <button
                    type="button"
                    onclick={() => loadBundledModelLists()}
                    disabled={visualListsLoading}
                    use:tooltip={{ text: t.refreshListTitle, position: 'top' }}
                    class="h-10 w-10 shrink-0 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw class="w-4 h-4 {visualListsLoading ? 'animate-spin' : ''}" />
                  </button>
                  <button
                    type="button"
                    onclick={() => openVisualModelsFolder('sowlive')}
                    use:tooltip={{ text: t.openFolderTitle, position: 'top' }}
                    class="h-10 w-10 shrink-0 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <FolderOpen class="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div class="p-3.5 rounded-xl bg-black/30 border border-white/5 flex flex-col gap-2">
                <span class="font-bold text-white text-xs flex items-center gap-1.5 text-teal-300">
                  <Smile class="w-4 h-4" />
                  <span>{t.modes.sowlive.cardTitle}</span>
                </span>
                <p class="text-white/60 text-[11px] leading-relaxed">
                  {t.modes.sowlive.cardBody}
                </p>
              </div>
            </div>
          {:else if activeMode === 'VRM'}
            <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-4">
              <div class="flex flex-col gap-1.5">
                <span class="block font-bold text-white/60 uppercase tracking-wider text-[10px]">
                  {t.quickPickBundled} (ASSETS/EMOTIONS/VRM)
                </span>
                <div class="flex items-start gap-2">
                  {@render cards('vrm', vrmOptions, vrmModelFile, path => vrmModelFile = path)}
                  <button
                    type="button"
                    onclick={() => loadBundledModelLists()}
                    disabled={visualListsLoading}
                    use:tooltip={{ text: t.refreshListTitle, position: 'top' }}
                    class="h-10 w-10 shrink-0 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw class="w-4 h-4 {visualListsLoading ? 'animate-spin' : ''}" />
                  </button>
                  <button
                    type="button"
                    onclick={() => openVisualModelsFolder('vrm')}
                    use:tooltip={{ text: t.openFolderTitle, position: 'top' }}
                    class="h-10 w-10 shrink-0 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <FolderOpen class="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div class="space-y-2">
                <label for="vrm-motion" class="text-xs font-bold">{t.motionStyle}</label>
                <SowSelect id="vrm-motion" bind:value={motionStyle} options={motionOptions} />
                <p class="text-[11px] text-white/60">{t.motionHelp.split('|')[Math.max(0,motionOptions.findIndex(o=>o.value===motionStyle))]}</p>
              </div>
              {#if caps.length}
                <div class="text-xs text-[var(--accent)]">{'ARKit'} {caps[0]}/52 · {t.vowels} {caps[1]}/5</div>
              {/if}
              <details class="rounded-xl border border-white/10 bg-black/20 p-3 text-xs">
                <summary class="cursor-pointer font-bold">{t.motionTitle}</summary>
                <p class="my-2 text-white/60">{t.motionHint}</p>
                {#if motionError}<p role="alert" class="text-red-400">{t.motionError}</p>{/if}
                <div class="max-h-52 overflow-y-auto">
                  {#each slots as slot,i}
                    {@const spec=EMOTION_SPECS[i-gestures.length]}
                    <div class="flex items-center gap-2 py-2 border-t border-white/5">
                      <span class="flex-1">{spec?i18n.pick(spec.ru,spec.en):t.motionNames.split('|')[i]}</span>
                      <label class="relative cursor-pointer text-[var(--accent)] max-w-[45%] truncate focus-within:underline">
                        {clips[slot] || t.motionLoad}
                        <input type="file" accept=".vrma" class="absolute inset-0 w-full opacity-0 cursor-pointer" disabled={busy}
                          onchange={e=>{const el=e.currentTarget;if(el.files?.[0]) void assign(slot,el.files[0]);el.value=''}} />
                      </label>
                      {#if clips[slot]}<button type="button" class="text-white/60 hover:text-red-300" disabled={busy} onclick={()=>assign(slot)}>{t.motionDelete}</button>{/if}
                    </div>
                  {/each}
                </div>
              </details>
              <div class="p-3.5 rounded-xl bg-black/30 border border-white/5 flex flex-col gap-2">
                <span class="font-bold text-white text-xs flex items-center gap-1.5 text-sky-400">
                  <Layers class="w-4 h-4" />
                  <span>{t.modes.vrm.featuresTitle}</span>
                </span>
                <p class="text-white/60 text-[11px] leading-relaxed">
                  {t.modes.vrm.featuresDesc}
                </p>
              </div>
            </div>
          {/if}
        </div>

        <div class="h-16 px-6 border-t border-white/10 flex items-center justify-end gap-3 shrink-0 bg-black/20">
          <button
            type="button"
            onclick={close}
            class="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 font-bold text-white/70 transition-colors cursor-pointer text-xs"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onclick={saveSettings}
            class="h-10 px-6 rounded-xl glass-button-primary font-bold flex items-center gap-2 cursor-pointer text-xs shadow-lg"
          >
            <Check class="w-4 h-4" />
            <span>{t.saveSelection}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}
