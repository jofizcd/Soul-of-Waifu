<script lang="ts">
  import { theme } from '../../stores/theme.svelte';
  import NoelSprig from '../common/NoelSprig.svelte';
  import { memoryTasks } from '../../utils/memory-limits';
  import { promptText } from '../../i18n/prompt-system';
  import { i18n } from '../../i18n/translations.svelte';
  import { nav, type NavTab } from '../../stores/navigation.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { openInBrowser } from '../../ipc';
  import {
    LayoutGrid,
    Dices,
    BookOpen,
    Globe,
    Cpu,
    Settings,
    MessageSquare,
    MessagesSquare,
    Info,
    Download,
    X
  } from 'lucide-svelte';
  import { buildDownloadStatusText } from '../../utils/bytes';
  import { sow_toast } from '../../stores/toast.svelte';
  interface NavItem {
    id: NavTab;
    label: string;
    icon: any;
    tooltipText: string;
  }
  const allNavItems = $derived<NavItem[]>([
    {
      id: 'hub' as NavTab,
      label: i18n.t.nav.hub,
      icon: LayoutGrid,
      tooltipText: i18n.t.sidebar.hints.hub
    },
    {
      id: 'chat' as NavTab,
      label: i18n.t.nav.chat,
      icon: MessageSquare,
      tooltipText: i18n.t.sidebar.hints.chat
    },
    {
      id: 'lounge' as NavTab,
      label: i18n.t.nav.lounge,
      icon: MessagesSquare,
      tooltipText: i18n.t.sidebar.hints.lounge
    },
    {
      id: 'stage' as NavTab,
      label: i18n.t.nav.stage,
      icon: Dices,
      tooltipText: i18n.t.sidebar.hints.stage
    },
    {
      id: 'create' as NavTab,
      label: i18n.t.nav.create,
      icon: BookOpen,
      tooltipText: i18n.t.sidebar.hints.create
    },
    {
      id: 'gateway' as NavTab,
      label: i18n.t.nav.gateway,
      icon: Globe,
      tooltipText: i18n.t.sidebar.hints.gateway
    },
    {
      id: 'models' as NavTab,
      label: i18n.t.nav.models,
      icon: Cpu,
      tooltipText: i18n.t.sidebar.hints.models
    },
    {
      id: 'settings' as NavTab,
      label: i18n.t.nav.settings,
      icon: Settings,
      tooltipText: i18n.t.sidebar.hints.settings
    }
  ]);
  const coreNavItems = $derived<NavItem[]>(allNavItems.filter((it) => it.id !== 'lounge' || (settingsStore as any).modules?.enableLounge !== false));
  function openExternal(url: string) {
    void openInBrowser(url);
  }
  import { modelsStore } from '../../stores/models.svelte';
  import { stageStore } from '../../stores/stage.svelte';
  import { callingStore } from '../../stores/calling.svelte';
  import { imageStore } from '../../stores/image.svelte';
  import { memoryStore } from '../../stores/memory.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { resolveEngineStatus } from '../../utils/engine-status';
  import { genSpeedStore } from '../../stores/gen-speed.svelte';
  import { getProviderMeta } from '../../utils/providers';
  import { fade, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  const usage = $derived(genSpeedStore.lastUsage);
  const genSpeedActive = $derived(Boolean(usage) || (genSpeedStore.active && genSpeedStore.tps >= 0.5));
  const genSpeedLabel = $derived(`${usage?.server ? '' : '≈'}${genSpeedStore.tps.toFixed(1)} ${i18n.t.sidebar.engine.tpsUnit}`);
  const speedHint = $derived(usage
    ? [usage.provider, usage.input !== null ? '↑ ' + usage.input : '', '↓ ' + usage.output + ' tok',
        usage.cost !== null && usage.provider === 'OpenRouter' ? 'USD ' + usage.cost : '',
        usage.server ? '' : i18n.t.sidebar.engine.usageHint].filter(Boolean).join(' · ')
    : i18n.t.sidebar.engine.genSpeedHint);
  const serverSt = $derived(modelsStore.serverStatus);
  const llmStatus = $derived(serverSt.status || 'stopped');
  const loadingStage = $derived(serverSt.loadingStage || '');
  const activeModelInfo = $derived.by(() => {
    const p = serverSt.activeModelPath;
    if (!p) return { name: '—', quant: '—' };
    const fileName = p.split('/').pop()?.split('\\').pop() || p;
    const base = fileName.replace(/\.gguf$/i, '');
    const qMatch = base.match(/[-.]?(IQ[1-4]_[A-Z0-9_]+|Q[0-9]_[A-Z0-9_]+|Q[0-9]_[0-9]|F16|F32|BF16)$/i);
    const quant = qMatch ? qMatch[1].toUpperCase() : '';
    const name = quant ? base.replace(new RegExp(`[-.]?${qMatch![1]}$`, 'i'), '') : base;
    return { name: name || base, quant: quant || '—' };
  });
  const chatGen = $derived(chatStore.isStreaming);
  const stageGen = $derived(stageStore.gmThinking);
  const callGen = $derived(callingStore.streamingAiText !== '');
  const memoryTask = $derived(memoryStore.currentTask ?? (memoryStore.isGeneratingDiary ? 'diary' : memoryStore.isAnalyzing ? 'router' : undefined));
  const isGenerating = $derived(chatGen || stageGen || callGen || chatStore.summarizeInFlight || !!memoryTask || !!genSpeedStore.pendingProvider);
  const genProvider = $derived.by<string>(() => {
    if (genSpeedStore.pendingProvider) return genSpeedStore.pendingProvider;
    if (chatGen || callGen) return chatStore.activeProviderName || 'Local LLM';
    const sc = stageStore.activeSceneId ? stageStore.scenes[stageStore.activeSceneId] : null;
    return (sc as any)?.conversation_method || chatStore.activeProviderName || 'Local LLM';
  });
  const backgroundJob = $derived.by<'image' | 'diary' | null>(() => {
    if (imageStore.isGenerating) return 'image';
    if (memoryStore.isGeneratingDiary) return 'diary';
    return null;
  });
  const selectedProvider = $derived(nav.activeTab === 'chat' && chatStore.activeCharacterId ? chatStore.activeProviderName || 'Local LLM' : 'Local LLM');
  const selectedProviderHasKey = $derived.by<boolean>(() => {
    const keys = (settingsStore as any).apiProviders?.apiKeys || {};
    const key = keys[selectedProvider];
    if (selectedProvider === 'Local LLM' || selectedProvider === 'Player2') return true;
    return !!String(key || '').trim();
  });
  const loadProgress = $derived.by<string>(() => {
    const off = (serverSt as any).offloadedLayers;
    const total = (serverSt as any).totalLayers;
    return typeof off === 'number' && typeof total === 'number' && total > 0
      ? `${off}/${total}`
      : '';
  });


  const promptProgress = $derived.by<string>(() => {
    const p = (serverSt as any).promptProgress;
    const n = (serverSt as any).processedTokens;
    if (typeof p === 'number' && p > 0) return `${Math.round(p * 100)}%`;
    if (typeof n === 'number' && n > 0) return `${n} tok`;
    return '';
  });
  const engine = $derived(
    resolveEngineStatus({
      server: llmStatus,
      loadingStage,
      loadProgress,
      errorMessage: (serverSt as any).errorMessage || '',
      generating: isGenerating,
      genProvider,
      background: backgroundJob,
      selectedProvider,
      selectedProviderHasKey,
      modelName: activeModelInfo.name,
      modelQuant: activeModelInfo.quant,
    }),
  );
  const statusDotClass = $derived(engine.dotClass);
  const statusColor = $derived(engine.textClass);
  const genIcon = $derived(engine.iconProvider ? getProviderMeta(engine.iconProvider).icon : '');
  let genIconFailed = $state(false);
  $effect(() => {
    void engine.iconProvider;
    genIconFailed = false;
  });
  const statusText = $derived.by(() => {
    const t = i18n.t.sidebar.engine;
    if (chatStore.summarizeInFlight) return promptText[i18n.localeCode].summary;
    if (memoryTask) return promptText[i18n.localeCode].tasks[memoryTasks.indexOf(memoryTask)];
    switch (engine.kind) {
      case 'generating': return t.generating;
      case 'error': return t.error;
      case 'starting':
        return loadingStage ? t.loadingStage.replace('{stage}', loadingStage) : t.loading;
      case 'background': return engine.background === 'image' ? t.imageGen : t.diary;
      case 'nokey': return t.noKey;
      case 'ready': return t.ready;
      case 'offline': return t.offline;
    }
  });
  const statusDetail = $derived.by(() => {
    const t = i18n.t.sidebar.engine;
    if (loadingStage === 'PROMPT_PROCESSING' && promptProgress) {
      return `Prompt ${promptProgress}`;
    }
    if (engine.viaProvider) return t.via.replace('{p}', engine.viaProvider);
    return '';
  });
  const engineDetailKey = $derived(
    engine.kind +
      '|' +
      (engine.model
        ? `m:${engine.model.name}${engine.model.quant}`
        : engine.viaProvider || engine.note || ''),
  );
  const engineTooltip = $derived.by(() => {
    const second = engine.model
      ? `${engine.model.name} ${engine.model.quant}`.trim()
      : statusDetail || engine.note || '';
    const base = second ? `${statusText} • ${second}` : statusText;
    return genSpeedActive ? `${base} • ${genSpeedLabel} • ${speedHint}` : base;
  });
  const mode = $derived(nav.effectiveSidebarMode);
  const barWidth = $derived(mode === 'full' ? 210 : mode === 'mini' ? 64 : 0);
  const tModels = $derived(i18n.t.models.view);
  const dl = $derived(modelsStore.activeDownload);
  const dlStatus = $derived(
    dl ? buildDownloadStatusText(dl.downloadedBytes, dl.totalBytes, dl.speedBytesPerSec, i18n.currentLanguage === 'ru') : ''
  );
  async function cancelSidebarDownload() {
    const name = await modelsStore.cancelActiveDownload();
    if (!name) return;
    sow_toast(tModels.dlCancelled.replace('{name}', name), tModels.toastDlManager, 'info', 2000);
  }
  let sidebarStarting = $state(false);
  async function handleEnginePanelClick() {
    const st = modelsStore.serverStatus.status;
    if (st === 'starting' || sidebarStarting) return;
    if (st === 'running') {
      nav.setTab('models');
      return;
    }
    if (!modelsStore.isEngineInstalled) {
      sow_toast(
        i18n.t.settings.llm.engine.notInstalled.replace('{key}', modelsStore.engineKey),
        tModels.toastHub,
        'warning',
        5000,
      );
      nav.setTab('models');
      return;
    }
    const def =
      modelsStore.models.find((m) => m.id === modelsStore.selectedModelId) ??
      modelsStore.models.find((m) => m.isLoaded) ??
      modelsStore.models[0];
    if (!def) {
      nav.setTab('models');
      return;
    }
    const target = def.fullPath || def.fileName;
    sidebarStarting = true;
    sow_toast(`${def.fileName}: ${tModels.engineStarting}`, tModels.toastHub, 'info', 2500);
    try {
      await modelsStore.startServer(target);
      await modelsStore.refreshModels();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sow_toast(tModels.launchFailed.replace('{msg}', msg), tModels.toastHub, 'error', 5000);
      nav.setTab('models');
    } finally {
      sidebarStarting = false;
    }
  }
  function handleGlobalKey(e: KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'b') return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    e.preventDefault();
    nav.toggleSidebar();
  }
</script>
<svelte:window onkeydown={handleGlobalKey} />
<aside
  class="h-full shrink-0 flex flex-col justify-between overflow-hidden select-none z-40 relative border-r shadow-2xl backdrop-blur-xl transition-[width,border-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]
         {mode === 'hidden' ? 'border-transparent' : 'border-[var(--glass-border)]'}"
  style="width: {barWidth}px; background-color: var(--sidebar-bg);"
  aria-hidden={mode === 'hidden'}
>
  {#if mode === 'full'}
    <div class="flex flex-col items-center pt-3 pb-1 px-2 shrink-0">
      <div class="flex items-center justify-center px-1 py-1 w-full">
        <img
          src="/icons/logotitle.png"
          alt="Soul of Waifu"
          class="w-[240px] h-auto max-h-[88px] object-contain
                drop-shadow-[0_0_8px_rgba(255,235,205,0.28)]
                transition-[filter] duration-500
                hover:drop-shadow-[0_0_11px_rgba(255,235,205,0.5)]"
        />
      </div>
      {#if theme.currentThemeId === 'noel'}
        <NoelSprig />
      {:else}
        <div class="w-[170px] h-[1px] bg-white/[0.06] mt-2"></div>
      {/if}
    </div>
    <nav class="flex-1 overflow-y-auto px-2 py-2 flex flex-col gap-1 sow-scroll">
      {#each coreNavItems as item (item.id)}
        {@const active = nav.activeTab === item.id}
        {@const Icon = item.icon}
        <button
          type="button"
          onclick={() => nav.setTab(item.id)}
          use:tooltip={{ text: item.tooltipText, position: 'right' }}
          class="sidebar-nav-btn w-full h-[46px] px-3 rounded-xl flex items-center gap-3 transition-all duration-150 relative cursor-pointer font-medium
                 {active ? 'active' : ''}"
          style:background-color={active ? 'rgba(255, 255, 255, 0.08)' : 'transparent'}
          style:color={active ? '#FFFFFF' : 'var(--sidebar-text)'}
        >

          <span
            class="w-8 h-8 flex items-center justify-center shrink-0 transition-all duration-200"
            style="background: {active ? 'var(--accent-soft)' : 'transparent'}; border-radius: var(--ui-radius-sm);"
          >
            <Icon
              class="w-[18px] h-[18px] shrink-0 transition-colors duration-200"
              style="color: {active ? 'var(--accent)' : 'var(--sidebar-text)'};"
            />
          </span>
          <span class="text-xs truncate flex-1 text-left" style="color: {active ? '#FFFFFF' : 'var(--sidebar-text)'};">
            {item.label}
          </span>
        </button>
      {/each}
    </nav>
    <div class="flex flex-col items-center gap-2 px-2 pt-2 pb-4 shrink-0">
      {#if dl}
        <div
          role="button"
          tabindex="0"
          onclick={() => nav.setTab('models')}
          onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nav.setTab('models'); } }}
          use:tooltip={{ text: `${tModels.downloadingLabel} ${dl.fileName} — ${dl.percent}%`, position: 'right' }}
          class="w-[185px] p-2.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-glow)] flex flex-col gap-1.5 cursor-pointer hover:brightness-110 transition-all"
        >
          <div class="flex items-center gap-1.5 min-w-0">
            <Download class="w-3.5 h-3.5 text-[var(--accent-bright)] shrink-0 animate-pulse" />
            <span class="text-[10px] font-mono font-bold text-[var(--accent-bright)] truncate flex-1">{dl.fileName}</span>
            <span class="text-[10px] font-mono font-black text-[var(--accent-bright)] shrink-0">{dl.percent}%</span>
            <button
              type="button"
              onclick={(e) => { e.stopPropagation(); void cancelSidebarDownload(); }}
              onkeydown={(e) => e.stopPropagation()}
              aria-label={tModels.cancelBtn}
              class="p-1 rounded-md text-[var(--accent-bright)] opacity-70 hover:opacity-100 hover:text-rose-300 hover:bg-rose-500/20 transition-all cursor-pointer shrink-0"
            >
              <X class="w-3 h-3" />
            </button>
          </div>
          <div class="w-full bg-black/50 rounded-full h-1.5 overflow-hidden border border-white/5">
            <div
              class="h-full rounded-full transition-all duration-200"
              style="width: {Math.max(0, Math.min(100, dl.percent))}%; background: linear-gradient(90deg, var(--accent), var(--accent-bright)); box-shadow: 0 0 10px var(--accent-glow);"
            ></div>
          </div>
          {#if dlStatus}
            <div class="text-[9.5px] font-mono text-white/50 truncate">{dlStatus}</div>
          {/if}
        </div>
      {/if}
      {#if genSpeedActive}
            <span
              class="font-mono text-[9.5px] block text-center text-white/50 whitespace-nowrap shrink-0 "
              title={speedHint}
            >
              {genSpeedLabel}
            </span>
          {/if}
<button
        type="button"
        onclick={handleEnginePanelClick}
        use:tooltip={{ text: engineTooltip, position: 'right' }}
        class="w-[185px] p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.05] flex flex-col gap-1 text-xs cursor-pointer hover:bg-white/[0.05] transition-colors"
      >
        <div class="flex items-center justify-center gap-1.5 text-[10.5px] min-h-[15px]">
          {#key genIcon && !genIconFailed ? genIcon : 'none'}
            <span class="flex items-center shrink-0" in:fade={{ duration: 160 }}>
              {#if genIcon && !genIconFailed}
                <img
                  src={genIcon}
                  alt=""
                  class="w-3 h-3 object-contain"
                  onerror={() => { genIconFailed = true; }}
                />
              {/if}
            </span>
          {/key}
          <span class="{statusColor} font-bold text-[10px] whitespace-nowrap transition-colors duration-500">
            {#key statusText}
              <span class="inline-block" in:fade={{ duration: 160 }}>{statusText}</span>
            {/key}
          </span>

        </div>
        <div class="min-h-[14px] flex flex-col justify-center">
          {#key engineDetailKey}
            <div in:fly={{ y: 4, duration: 200, easing: cubicOut }}>
              {#if memoryTask && !chatStore.summarizeInFlight}
                <div class="text-[10px] text-white/60 text-center">Soul Memory</div>
              {:else if engine.model}
                <div class="flex items-center justify-between text-[10px] font-mono text-white/60">
                  <span class="truncate max-w-[100px]">{engine.model.name}</span>
                  <span class="text-[var(--sidebar-accent)] font-semibold">{engine.model.quant}</span>
                </div>
              {:else if engine.viaProvider}
                <div class="text-[10px] font-mono text-white/60 truncate text-center">{statusDetail}</div>
              {:else if engine.note}
                <div class="text-[10px] truncate text-center {engine.kind === 'error' ? 'text-rose-300/70' : 'text-white/50'}">{engine.note}</div>
              {:else if engine.kind === 'offline'}
                <div class="text-[10px] text-white/30 italic text-center">{i18n.t.sidebar.engine.tapToStart}</div>
              {/if}
            </div>
          {/key}
        </div>
      </button>
      <div class="w-[165px] h-[1px] bg-white/[0.06] my-1"></div>
      <div class="h-[46px] w-[170px] rounded-[23px] bg-black/50 border border-white/[0.08] shadow-[0_5px_20px_rgba(0,0,0,0.4)] flex items-center justify-around px-2">
        <button
          type="button"
          onclick={() => openExternal('https://github.com/jofizcd/Soul-of-Waifu')}
          use:tooltip={{ text: i18n.t.sidebar.social.github, position: 'top' }}
          aria-label="GitHub"
          class="w-[30px] h-[30px] rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
          </svg>
        </button>
        <button
          type="button"
          onclick={() => openExternal('https://discord.gg/6vFtQGVfxM')}
          use:tooltip={{ text: i18n.t.sidebar.social.discord, position: 'top' }}
          aria-label="Discord"
          class="w-[30px] h-[30px] rounded-full flex items-center justify-center text-white/70 hover:text-[#5865F2] hover:bg-[#5865F2]/15 transition-colors cursor-pointer"
        >
          <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
          </svg>
        </button>
        <button
          type="button"
          onclick={() => openExternal('https://www.reddit.com/r/SoulOfWaifuAI/')}
          use:tooltip={{ text: i18n.t.sidebar.social.reddit, position: 'top' }}
          aria-label="Reddit"
          class="w-[30px] h-[30px] rounded-full flex items-center justify-center text-white/70 hover:text-[#FF4500] hover:bg-[#FF4500]/15 transition-colors cursor-pointer"
        >
          <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.598a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-6.994 4.87-3.865 0-6.994-2.176-6.994-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12.5c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z"/>
          </svg>
        </button>
        <button
          type="button"
          onclick={() => dialogStore.openModal('about')}
          use:tooltip={{ text: i18n.t.sidebar.social.about, position: 'top' }}
          aria-label={i18n.t.sidebar.social.aboutAria}
          class="w-[30px] h-[30px] rounded-full flex items-center justify-center text-white/70 hover:text-[#00BFFF] hover:bg-[#00BFFF]/15 transition-colors cursor-pointer"
        >
          <Info class="w-4 h-4" />
        </button>
      </div>
    </div>
  {:else if mode === 'mini'}
    <div class="flex flex-col items-center pt-3 pb-1 shrink-0">
      <img
        src="/icons/logotype.png"
        alt="Soul of Waifu"
        class="w-[34px] h-[34px] object-contain
              drop-shadow-[0_0_6px_rgba(255,235,205,0.35)]
              transition-[filter] duration-500
              hover:drop-shadow-[0_0_9px_rgba(255,235,205,0.5)]"
      />
      <div class="w-[34px] h-[1px] bg-white/[0.06] mt-2"></div>
    </div>
    <nav class="flex-1 overflow-y-auto py-2 flex flex-col items-center gap-1 sow-scroll">
      {#each coreNavItems as item (item.id)}
        {@const active = nav.activeTab === item.id}
        {@const Icon = item.icon}
        <button
          type="button"
          onclick={() => nav.setTab(item.id)}
          use:tooltip={{ text: item.tooltipText, position: 'right' }}
          aria-label={item.label}
          class="sidebar-nav-btn w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-150 relative cursor-pointer font-medium
                 {active ? 'active' : ''}"
          style:background-color={active ? 'rgba(255, 255, 255, 0.08)' : 'transparent'}
          style:color={active ? '#FFFFFF' : 'var(--sidebar-text)'}
        >
          <span
            class="w-8 h-8 flex items-center justify-center transition-all duration-200"
            style="background: {active ? 'var(--accent-soft)' : 'transparent'}; border-radius: var(--ui-radius-sm);"
          >
            <Icon
              class="w-[18px] h-[18px] transition-colors duration-200"
              style="color: {active ? 'var(--accent)' : 'var(--sidebar-text)'};"
            />
          </span>
        </button>
      {/each}
    </nav>
    <div class="flex flex-col items-center pb-2 gap-2 shrink-0">
      {#if dl}
        <button
          type="button"
          onclick={() => nav.setTab('models')}
          use:tooltip={{ text: `${tModels.downloadingLabel} ${dl.fileName} — ${dl.percent}%`, position: 'right' }}
          aria-label={`${tModels.downloadingLabel} ${dl.fileName}`}
          class="w-11 rounded-xl flex flex-col items-center gap-1 py-2 bg-[var(--accent-soft)] border border-[var(--accent-glow)] hover:brightness-110 transition-all cursor-pointer"
        >
          <Download class="w-4 h-4 text-[var(--accent-bright)] animate-pulse" />
          <span class="text-[9px] font-mono font-black text-[var(--accent-bright)]">{dl.percent}%</span>
          <span class="w-8 bg-black/50 rounded-full h-1 overflow-hidden">
            <span
              class="block h-full rounded-full transition-all duration-200"
              style="width: {Math.max(0, Math.min(100, dl.percent))}%; background: linear-gradient(90deg, var(--accent), var(--accent-bright));"
            ></span>
          </span>
        </button>
      {/if}
      <button
        type="button"
        onclick={handleEnginePanelClick}
        use:tooltip={{ text: engineTooltip, position: 'right' }}
        aria-label={i18n.t.sidebar.engine.statusAria}
        class="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-white/[0.05] transition-colors cursor-pointer"
      >
        <span class="w-2.5 h-2.5 rounded-full transition-colors duration-500 {statusDotClass}"></span>
      </button>
    </div>
  {/if}
</aside>
<style>
  .sidebar-nav-btn:not(.active):hover {
    background-color: var(--sidebar-hover) !important;
    color: #ffffff !important;
  }
  .sidebar-nav-btn:not(.active):hover :global(svg) {
    color: #ffffff !important;
  }
  .sidebar-nav-btn:not(.active):hover span {
    color: #ffffff !important;
  }
</style>
