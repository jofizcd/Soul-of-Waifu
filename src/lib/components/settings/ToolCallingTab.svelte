<script lang="ts">
  import { onMount } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { settingsStore } from '../../stores/settings.svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import SowSwitch from '../ui/SowSwitch.svelte';
  import { mcpStore } from '../../mcp/store.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { sow_toast } from '../../stores/toast.svelte';
import { TOOL_SPECS, isSafeTool } from '../../tools/registry';
  import SowSelect from '../ui/SowSelect.svelte';
  import {
    listInstalledApps,
    refreshInstalledApps,
    addManualApp,
    removeManualApp,
    listManualApps,
    setBlockedApps,
    type DiscoveredApp
  } from '../../ipc';
  import SettingsHero from './ui/SettingsHero.svelte';
  import SettingsCard from './ui/SettingsCard.svelte';
  import SettingsSectionHeader from './ui/SettingsSectionHeader.svelte';
  import SettingsRow from './ui/SettingsRow.svelte';
  import SettingsMetric from './ui/SettingsMetric.svelte';
  import { 
    Wrench, 
    Check, 
    X, 
    Search, 
    AlertTriangle, 
    Radio, 
    ExternalLink, 
    Layers, 
    RefreshCw, 
    ShieldCheck, 
    ShieldAlert, 
    CheckCircle2,
    Sliders,
    Globe,
    Compass,
    MousePointer,
    Code2,
    Folder,
    ListTree,
    AppWindow,
    Activity,
    HardDrive,
    Clipboard,
    Calendar,
    Music,
    Eye,
    Gamepad2,
    Boxes,
    Users,
    Plus
  } from 'lucide-svelte';
  let searchQuery = $state('');
  let activeCategory = $state<'all' | 'safe' | 'web' | 'os' | 'system'>('all');
  let isTestingMcp = $state(false);
  let mcpStatus = $state<'idle' | 'online' | 'offline'>('idle');
  let mcpLatency = $state<number | null>(null);
  let isTestingSearx = $state(false);
  let searxStatus = $state<'idle' | 'online' | 'offline'>('idle');
  let searxLatency = $state<number | null>(null);
  let searxCount = $state<number | null>(null);
  let searxDetail = $state('');
  const LEVELS = ['auto', 'ask', 'deny'] as const;
  type Level = (typeof LEVELS)[number];
  function levelOf(id: string): Level {
    const v = settingsStore.tools.toolPermissions?.[id];
    return v === 'auto' || v === 'ask' || v === 'deny' ? v : 'auto';
  }
  function levelLabel(lvl: Level): string {
    if (lvl === 'auto') return i18n.t.settings.tools.levelAuto;
    if (lvl === 'ask') return i18n.t.settings.tools.levelAsk;
    return i18n.t.settings.tools.levelDeny;
  }
  function levelTip(lvl: Level): string {
    if (lvl === 'auto') return i18n.t.settings.tools.levelAutoTip;
    if (lvl === 'ask') return i18n.t.settings.tools.levelAskTip;
    return i18n.t.settings.tools.levelDenyTip;
  }
  function levelClass(lvl: Level, active: boolean): string {
    if (!active) return 'bg-white/[0.04] text-white/50 hover:text-white hover:bg-white/10';
    if (lvl === 'auto') return 'bg-emerald-500 text-black font-bold shadow-md';
    if (lvl === 'ask') return 'bg-amber-400 text-black font-bold shadow-md';
    return 'bg-red-500 text-white font-bold shadow-md';
  }
  function actionIsOn(key: string): boolean {
    const v = settingsStore.tools.actionPermissions?.[key];
    return typeof v === 'boolean' ? v : true;
  }
  let apps = $state<DiscoveredApp[]>([]);
  let appsTotal = $state(0);
  let appsGames = $state(0);
  let appsLoading = $state(false);
  let appQuery = $state('');
  let aliasPhrase = $state('');
  let aliasTarget = $state('');
  let appsAmbiguous = $state<string[]>([]);
  let appsLoadedOnce = false;
  let manualApps = $state<DiscoveredApp[]>([]);
  let manualLoading = $state(false);
  let manualIsGame = $state(true);
  let manualBusy = $state(false);
  const filteredApps = $derived.by(() => {
    const q = appQuery.trim().toLowerCase();
    const list = q
      ? apps.filter(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            (a.aliases || []).some((x) => x.toLowerCase().includes(q))
        )
      : apps;
    return [...list].sort((a, b) => {
      const pa = settingsStore.tools.appPinned.includes(a.id) ? 0 : 1;
      const pb = settingsStore.tools.appPinned.includes(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      const ga = a.is_game ? 0 : 1;
      const gb = b.is_game ? 0 : 1;
      if (ga !== gb) return ga - gb;
      return a.name.localeCompare(b.name);
    });
  });
  const appOptions = $derived(
    apps
      .map((a) => ({ id: a.id, label: a.name }))
      .sort((x, y) => x.label.localeCompare(y.label))
  );
  const aliasSelectOptions = $derived(
    apps
      .map((a) => ({
        value: a.id,
        label: a.name,
        sublabel: a.is_game
          ? i18n.t.settings.tools.appsSection.kindGame
          : a.kind === 'uwp'
            ? i18n.t.settings.tools.appsSection.kindUwp
            : a.kind === 'protocol'
              ? i18n.t.settings.tools.appsSection.kindProtocol
              : i18n.t.settings.tools.appsSection.kindApp
      }))
      .sort((x, y) => x.label.localeCompare(y.label))
  );
  const aliasEntries = $derived(
    Object.entries(settingsStore.tools.appAliases).map(([phrase, id]) => ({
      phrase,
      id,
      label: apps.find((a) => a.id === id)?.name || id
    }))
  );
  async function loadApps(force: boolean) {
    appsLoading = true;
    try {
      const res = force ? await refreshInstalledApps() : await listInstalledApps();
      if (res) {
        apps = res.apps || [];
        appsTotal = res.total ?? apps.length;
        appsGames = res.games ?? apps.filter((a) => a.is_game).length;
        appsAmbiguous = (res.ambiguous || []).filter((s) => !!s);
      }
    } catch (e) {
      console.warn('[ToolsTab] app catalog failed:', e);
    } finally {
      appsLoading = false;
      appsLoadedOnce = true;
    }
  }
  async function handleRefreshApps() {
    await loadApps(true);
    await loadManual();
  }
  async function loadManual() {
    manualLoading = true;
    try {
      manualApps = await listManualApps();
    } catch (e) {
      console.warn('[ToolsTab] manual apps failed:', e);
    } finally {
      manualLoading = false;
    }
    try {
      await setBlockedApps([...settingsStore.tools.appBlocked]);
    } catch {}
  }
  async function handlePickPath() {
    if (manualBusy) return;
    manualBusy = true;
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const { programFileFilters } = await import('../../utils/platform');
      const picked = await open({
        multiple: false,
        filters: programFileFilters(),
      });
      const path = Array.isArray(picked) ? picked[0] : picked;
      if (typeof path === 'string' && path.trim()) {
        const added = await addManualApp(path.trim(), manualIsGame);
        if (added) {
          await loadApps(false);
          await loadManual();
          sow_toast(i18n.t.settings.tools.appsSection.manualAdded, 'AppControl', 'success');
        }
      }
    } catch (e: any) {
      const detail = String(e?.message || e);
      sow_toast(
        i18n.t.settings.tools.appsSection.manualAddFailed.replace('{detail}', detail),
        'AppControl',
        'error'
      );
    } finally {
      manualBusy = false;
    }
  }
  async function handleRemoveManual(id: string) {
    try {
      await removeManualApp(id);
      await loadManual();
      await loadApps(false);
    } catch (e) {
      console.warn('[ToolsTab] remove manual failed:', e);
    }
  }
  function handleAddAlias() {
    const phrase = aliasPhrase.trim().toLowerCase();
    const target = aliasTarget.trim();
    if (!phrase || !target) return;
    settingsStore.setAppAlias(phrase, target);
    aliasPhrase = '';
    aliasTarget = '';
  }
  $effect(() => {
    if (appsLoadedOnce) return;
    void loadApps(false);
    void loadManual();
  });
  interface ToolDefinition {
    id: string;
    icon: any;
    category: 'web' | 'os' | 'system';
  }
  const TOOL_ICONS: Record<string, any> = {
    web_search: Search,
    browse_web: Compass,
    gui_action: MousePointer,
    file_organizer: Folder,
    app_control: AppWindow,
    get_environment_snapshot: Activity,
    get_hardware_specs: HardDrive,
    read_clipboard: Clipboard,
    open_url: ExternalLink,
    get_system_info: Globe,
    media_control: Music,
    take_screenshot: Eye,
    capture_screen_region: Eye
  };
  function toolInfo(id: string): { title: string; desc: string } {
    return i18n.t.settings.tools.tools[id] ?? { title: id, desc: '' };
  }
  const TOOLS_LIST: ToolDefinition[] = TOOL_SPECS.map((spec) => ({
    id: spec.id,
    icon: TOOL_ICONS[spec.id] || Sliders,
    category: spec.category
  }));
  const enabledCount = $derived(
    Object.values(settingsStore.tools.enabledTools).filter(Boolean).length
  );
  const safeToolCount = $derived(TOOLS_LIST.filter((t) => isSafeTool(t.id)).length);
  const filteredTools = $derived(
    TOOLS_LIST.filter(tool => {
      if (activeCategory === 'safe' && !isSafeTool(tool.id)) return false;
      if (activeCategory === 'web' && tool.category !== 'web') return false;
      if (activeCategory === 'os' && tool.category !== 'os') return false;
      if (activeCategory === 'system' && tool.category !== 'system') return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      const info = toolInfo(tool.id);
      const title = info.title.toLowerCase();
      const desc = info.desc.toLowerCase();
      return title.includes(q) || desc.includes(q) || tool.id.toLowerCase().includes(q);
    })
  );
  async function testMcpConnection() {
    isTestingMcp = true;
    mcpStatus = 'idle';
    const start = performance.now();
    try {
      const url = settingsStore.tools.mcpServerUrl.trim();
      if (!url) {
        sow_toast(i18n.t.settings.tools.toastNoUrl, i18n.t.settings.tools.toastNoUrlTitle, 'warning');
        isTestingMcp = false;
        return;
      }
      const toolCount = await mcpStore.connect(url);
      mcpLatency = Math.round(performance.now() - start);
      mcpStatus = 'online';
      sow_toast(
        i18n.t.settings.tools.toastOk.replace('{count}', String(toolCount)).replace('{ms}', String(mcpLatency)),
        i18n.t.settings.tools.toastOkTitle,
        'success'
      );
    } catch (err: any) {
      mcpLatency = Math.round(performance.now() - start);
      mcpStatus = 'offline';
      const detail = String(err?.message || err);
      sow_toast(
        i18n.t.settings.tools.toastFail.replace('{detail}', detail),
        i18n.t.settings.tools.toastFailTitle,
        'error'
      );
    } finally {
      isTestingMcp = false;
    }
  }
  async function handleMcpToggle() {
    settingsStore.saveToolCalling();
    if (!settingsStore.tools.enableMcp) {
      mcpStore.disconnect();
      mcpStatus = 'idle';
      mcpLatency = 0;
      return;
    }
    if (settingsStore.tools.mcpServerUrl.trim()) await testMcpConnection();
  }

  onMount(() => {
    if (
      settingsStore.tools.enableMcp &&
      settingsStore.tools.mcpServerUrl.trim() &&
      mcpStore.status === 'idle'
    ) {
      void testMcpConnection();
    }
  });

  function applyMcpPreset(url: string) {
    if (mcpStore.status !== 'idle') mcpStore.disconnect();
    mcpStatus = 'idle';
    settingsStore.tools.mcpServerUrl = url;
    settingsStore.saveToolCalling();
    sow_toast(
      i18n.t.settings.tools.toastPreset.replace('{url}', url),
      i18n.t.settings.tools.toastPresetTitle,
      'info'
    );
  }
  function applySearxPreset(url: string) {
    settingsStore.tools.searxng_url = url;
    settingsStore.saveToolCalling();
    sow_toast(
      i18n.t.settings.tools.toastPreset.replace('{url}', url),
      i18n.t.settings.tools.toastPresetTitle,
      'info'
    );
  }
  async function testSearxConnection() {
    const url = settingsStore.tools.searxng_url.trim();
    if (!url) {
      sow_toast(i18n.t.settings.tools.searxNoUrl, i18n.t.settings.tools.searxNoUrlTitle, 'warning');
      return;
    }
    isTestingSearx = true;
    searxStatus = 'idle';
    const start = performance.now();
    try {
      const res = await invoke<{
        ok: boolean;
        latency_ms: number;
        count: number;
        mode: string;
        error?: string;
      }>('searxng_ping', { url });
      searxLatency = Math.round(performance.now() - start);
      if (res && res.ok) {
        searxCount = res.count;
        searxDetail = '';
        searxStatus = 'online';
        sow_toast(
          i18n.t.settings.tools.searxOk
            .replace('{count}', String(res.count))
            .replace('{ms}', String(res.latency_ms)),
          i18n.t.settings.tools.searxOkTitle,
          'success'
        );
      } else {
        searxCount = null;
        searxDetail = String(res?.error || 'unreachable');
        searxStatus = 'offline';
        sow_toast(
          i18n.t.settings.tools.searxFail.replace('{detail}', searxDetail),
          i18n.t.settings.tools.searxFailTitle,
          'error'
        );
      }
    } catch (err: unknown) {
      searxLatency = Math.round(performance.now() - start);
      searxCount = null;
      searxDetail = err instanceof Error ? err.message : String(err);
      searxStatus = 'offline';
      sow_toast(
        i18n.t.settings.tools.searxFail.replace('{detail}', searxDetail),
        i18n.t.settings.tools.searxFailTitle,
        'error'
      );
    } finally {
      isTestingSearx = false;
    }
  }
</script>
<div class="flex flex-col gap-6 select-none font-['Inter_Tight',sans-serif] min-w-0">
  <SettingsHero
    icon={Wrench}
    iconClass="text-orange-300"
    accent="orange"
    title={i18n.t.settings.tools.heroTitle}
    description={settingsStore.tools.enableToolCalling
      ? i18n.t.settings.tools.heroDescEnabled.replace('{enabled}', String(enabledCount)).replace('{total}', String(TOOLS_LIST.length))
      : i18n.t.settings.tools.heroDescDisabled}
  >
    {#snippet metrics()}
      <SettingsMetric
        label={i18n.t.settings.tools.enabledLabel}
        value={`${enabledCount}/${TOOLS_LIST.length}`}
      />
    {/snippet}
    {#snippet toolbar()}
      <div class="flex items-center gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08] min-w-0">
        <button
          type="button"
          onclick={() => settingsStore.resetDefaultTools()}
          class="px-2.5 py-1.5 rounded-lg text-xs font-medium text-white/70 hover:text-white hover:bg-white/10 transition-all flex items-center gap-1.5 cursor-pointer"
          use:tooltip={{
            text: i18n.t.settings.tools.defaultsTip,
            position: 'top'
          }}
        >
          <span>{i18n.t.settings.tools.defaultsBtn}</span>
        </button>
        <button
          type="button"
          onclick={() => settingsStore.setAllTools(true)}
          class="px-2.5 py-1.5 rounded-lg text-xs font-medium text-white/70 hover:text-white hover:bg-white/10 transition-all flex items-center gap-1.5 cursor-pointer"
          use:tooltip={{
            text: i18n.t.settings.tools.allTip,
            position: 'top'
          }}
        >
          <Check class="w-3.5 h-3.5 text-emerald-400" />
          <span>{i18n.t.settings.tools.allBtn}</span>
        </button>
        <button
          type="button"
          onclick={() => settingsStore.setAllTools(false)}
          class="px-2.5 py-1.5 rounded-lg text-xs font-medium text-white/70 hover:text-white hover:bg-white/10 transition-all flex items-center gap-1.5 cursor-pointer"
          use:tooltip={{
            text: i18n.t.settings.tools.noneTip,
            position: 'top'
          }}
        >
          <X class="w-3.5 h-3.5 text-red-400" />
          <span>{i18n.t.settings.tools.noneBtn}</span>
        </button>
      </div>

    {/snippet}
  </SettingsHero>
  <SettingsCard>
    <SettingsSectionHeader
      icon={Wrench}
      title={i18n.t.settings.tools.permTitle}
      description={i18n.t.settings.sections.tools.permissions}
    />
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] min-w-0">
      <label class="flex items-center gap-3 cursor-pointer select-none min-w-0">
        <input
          type="checkbox"
          bind:checked={settingsStore.tools.enableToolCalling}
          onchange={() => settingsStore.saveToolCalling()}
          class="sr-only peer"
        />
        <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner shrink-0">
          {#if settingsStore.tools.enableToolCalling}
            <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          {/if}
        </div>
        <div class="flex flex-col min-w-0">
          <span class="text-xs font-bold text-white tracking-wide">
            {i18n.t.settings.tools.masterTitle}
          </span>
          <span class="text-[11px] text-white/50">
            {i18n.t.settings.tools.masterDesc}
          </span>
          <span class="text-[11px] text-amber-200/70">
            {i18n.t.settings.tools.scopeNote}
          </span>
        </div>
      </label>
      <div class="flex items-center gap-2 min-w-0 w-full sm:w-auto">
        <SowSearch
          bind:value={searchQuery}
          placeholder={i18n.t.settings.tools.searchPh}
          class="w-full sm:max-w-64"
        />
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-2 pt-1 border-b border-white/5 pb-3 min-w-0">
      <button
        type="button"
        onclick={() => activeCategory = 'all'}
        class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer {activeCategory === 'all' ? 'bg-[var(--accent)] text-[var(--accent-foreground)] font-bold shadow-md' : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/10'}"
      >
        {i18n.t.settings.tools.filterAll.replace('{n}', String(TOOLS_LIST.length))}
      </button>
      <button
        type="button"
        onclick={() => activeCategory = 'safe'}
        class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 {activeCategory === 'safe' ? 'bg-emerald-500 text-black font-bold shadow-md' : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/10'}"
      >
        <ShieldCheck class="w-3 h-3" />
        <span>{i18n.t.settings.tools.filterSafe.replace('{n}', String(safeToolCount))}</span>
      </button>
      <button
        type="button"
        onclick={() => activeCategory = 'web'}
        class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer {activeCategory === 'web' ? 'bg-blue-500 text-white font-bold shadow-md' : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/10'}"
      >
        {i18n.t.settings.tools.filterWeb}
      </button>
      <button
        type="button"
        onclick={() => activeCategory = 'os'}
        class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer {activeCategory === 'os' ? 'bg-purple-500 text-white font-bold shadow-md' : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/10'}"
      >
        {i18n.t.settings.tools.filterOs}
      </button>
      <button
        type="button"
        onclick={() => activeCategory = 'system'}
        class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer {activeCategory === 'system' ? 'bg-indigo-500 text-white font-bold shadow-md' : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/10'}"
      >
        {i18n.t.settings.tools.filterSystem}
      </button>
    </div>
    <div class="transition-all duration-200 min-w-0 {settingsStore.tools.enableToolCalling ? 'opacity-100' : 'opacity-35 pointer-events-none select-none grayscale'}">
      {#if filteredTools.length === 0}
        <div class="py-12 flex flex-col items-center justify-center text-center gap-2 text-white/40 min-w-0">
          <Search class="w-8 h-8 stroke-1" />
          <p class="text-xs">{i18n.t.settings.tools.emptyResult}</p>
        </div>
      {:else}
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5 min-w-0">
          {#each filteredTools as tool (tool.id)}
            {@const isChecked = !!settingsStore.tools.enabledTools[tool.id]}
            {@const ToolIcon = tool.icon}
            <button
              type="button"
              aria-pressed={isChecked}
              onclick={() => settingsStore.toggleTool(tool.id)}
class="text-left rounded-2xl p-4 flex flex-col gap-3 transition-all duration-200 cursor-pointer select-none group relative overflow-hidden min-w-0
               {isChecked
                 ? 'bg-white/[0.05] border border-[var(--accent)]'
                 : 'bg-white/[0.03] hover:bg-white/[0.055] border border-white/[0.08] hover:border-white/15'}"
            >
              <div class="flex items-start justify-between gap-3 w-full min-w-0">
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 {isChecked ? 'bg-[var(--accent-soft)] border border-[var(--accent)] text-[var(--accent)]' : 'bg-white/5 border border-white/10 text-white/70'}">
                    <ToolIcon class="w-4 h-4" />
                  </div>
                  <div class="flex flex-col gap-0.5 min-w-0">
                    <span class="text-xs font-bold font-['Inter_Tight',sans-serif] tracking-wide text-[#F1F5F9]">
                      {toolInfo(tool.id).title}
                    </span>
                    <span class="text-[10px] font-mono text-white/40 truncate">
                      fn: {tool.id}
                    </span>
                  </div>
                </div>
                <SowSwitch checked={isChecked} interactive={false} />
              </div>
              <p class="text-xs leading-relaxed min-w-0 text-[#94A3B8]">
                {toolInfo(tool.id).desc}
              </p>
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </SettingsCard>
  <SettingsCard>
    <SettingsSectionHeader
      icon={ShieldCheck}
      title={i18n.t.settings.tools.actTitle}
      description={i18n.t.settings.tools.actDesc}
    />
    <div class="flex flex-col gap-2 min-w-0 {settingsStore.tools.enableToolCalling ? 'opacity-100' : 'opacity-35 pointer-events-none select-none grayscale'}">
      <div class="flex items-center justify-between gap-3 px-1 text-[10px] font-mono uppercase tracking-wider text-white/35 min-w-0">
        <span>{i18n.t.settings.tools.actColTool}</span>
        <span class="shrink-0">{i18n.t.settings.tools.actColLevel}</span>
      </div>
      {#each TOOLS_LIST as tool (tool.id)}
        {@const current = levelOf(tool.id)}
        {@const ToolRowIcon = tool.icon}
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] min-w-0">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-white/5 border border-white/10 text-white/70">
              <ToolRowIcon class="w-3.5 h-3.5" />
            </div>
            <div class="flex flex-col gap-0.5 min-w-0">
              <span class="text-xs font-bold text-white tracking-wide truncate">
                {toolInfo(tool.id).title}
              </span>
              <span class="text-[10px] font-mono text-white/35 truncate">fn: {tool.id}</span>
            </div>
          </div>
          <div class="flex items-center gap-1 p-1 rounded-xl bg-black/30 border border-white/10 shrink-0 self-start sm:self-auto">
            {#each LEVELS as lvl (lvl)}
              <button
                type="button"
                onclick={() => settingsStore.setToolPermission(tool.id, lvl)}
                use:tooltip={{ text: levelTip(lvl), position: 'top' }}
                class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer {levelClass(lvl, current === lvl)}"
              >
                {levelLabel(lvl)}
              </button>
            {/each}
          </div>
        </div>
      {/each}
      <div class="flex items-center gap-3 pt-3 mt-1 border-t border-white/5 min-w-0">
        <AlertTriangle class="w-4 h-4 text-[var(--accent)] shrink-0" />
        <span class="text-[var(--accent)] font-bold text-xs uppercase tracking-wider font-['Inter_Tight',sans-serif]">
          {i18n.t.settings.tools.actActionsLabel}
        </span>
      </div>
      {#each [
        { key: 'file_organizer.apply', label: i18n.t.settings.tools.actFileApplyLabel, desc: i18n.t.settings.tools.actFileApplyDesc },
        { key: 'app_control.launch', label: i18n.t.settings.tools.actLaunchLabel, desc: i18n.t.settings.tools.actLaunchDesc },
        { key: 'app_control.terminate', label: i18n.t.settings.tools.actTerminateLabel, desc: i18n.t.settings.tools.actTerminateDesc }
      ] as action (action.key)}
        {@const on = actionIsOn(action.key)}
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] min-w-0">
          <div class="flex flex-col gap-0.5 min-w-0">
            <span class="text-xs font-bold text-white tracking-wide">{action.label}</span>
            <span class="text-[11px] text-white/45 leading-relaxed min-w-0">{action.desc}</span>
          </div>
          <div class="flex items-center gap-1 p-1 rounded-xl bg-black/30 border border-white/10 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onclick={() => settingsStore.setActionPermission(action.key, true)}
              class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer {on ? 'bg-amber-400 text-black font-bold shadow-md' : 'bg-white/[0.04] text-white/50 hover:text-white hover:bg-white/10'}"
            >
              {i18n.t.settings.tools.actConfirm}
            </button>
            <button
              type="button"
              onclick={() => settingsStore.setActionPermission(action.key, false)}
              class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer {!on ? 'bg-emerald-500 text-black font-bold shadow-md' : 'bg-white/[0.04] text-white/50 hover:text-white hover:bg-white/10'}"
            >
              {i18n.t.settings.tools.actAuto}
            </button>
          </div>
        </div>
      {/each}
    </div>
  </SettingsCard>
  <SettingsCard>
    <SettingsSectionHeader
      icon={Users}
      title={i18n.t.settings.sections.tools.companionTitle}
      description={i18n.t.settings.sections.tools.companionDesc}
    />
    <label class="flex items-center gap-3 cursor-pointer select-none p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] min-w-0">
      <input
        type="checkbox"
        bind:checked={settingsStore.tools.companion_require_approval}
        onchange={() => settingsStore.saveToolCalling()}
        class="sr-only peer"
      />
      <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner shrink-0">
        {#if settingsStore.tools.companion_require_approval}
          <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        {/if}
      </div>
      <div class="flex flex-col min-w-0">
        <span class="text-xs font-bold text-white tracking-wide">
          {i18n.t.settings.sections.tools.companionToggle}
        </span>
        <span class="text-[11px] text-white/50">
          {settingsStore.tools.companion_require_approval
            ? i18n.t.settings.sections.tools.companionOn
            : i18n.t.settings.sections.tools.companionOff}
        </span>
      </div>
    </label>
  </SettingsCard>

  
  <SettingsCard>
    <SettingsSectionHeader
      icon={AppWindow}
      title={i18n.t.settings.tools.appsSection.title}
      description={i18n.t.settings.tools.appsSection.subtitle}
    />

    <div class="flex flex-col sm:flex-row sm:items-center gap-3 pt-1 min-w-0">
      <div class="flex items-center gap-2 min-w-0 flex-1">
        <SowSearch
          bind:value={appQuery}
          placeholder={i18n.t.settings.tools.appsSection.search}
          class="w-full sm:max-w-72"
        />
        <span class="text-[11px] font-mono text-white/40 shrink-0">
          {i18n.t.settings.tools.appsSection.summary
            .replace('{total}', String(appsTotal))
            .replace('{games}', String(appsGames))}
        </span>
      </div>
      <button
        type="button"
        onclick={handleRefreshApps}
        disabled={appsLoading}
        class="h-9 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all shrink-0 disabled:opacity-50"
      >
        <RefreshCw class="w-3.5 h-3.5 text-[var(--accent)] {appsLoading ? 'animate-spin' : ''}" />
        {appsLoading ? i18n.t.settings.tools.appsSection.refreshing : i18n.t.settings.tools.appsSection.refresh}
      </button>
    </div>

    {#if appsLoading && apps.length === 0}
      <div class="py-8 flex items-center justify-center gap-2 text-xs text-white/40">
        <RefreshCw class="w-4 h-4 animate-spin" />
        {i18n.t.settings.tools.appsSection.loading}
      </div>
    {:else if filteredApps.length === 0}
      <div class="py-8 flex flex-col items-center justify-center gap-1 text-center text-xs text-white/40">
        <span>{i18n.t.settings.tools.appsSection.empty}</span>
        <span class="text-[11px] text-white/25">{i18n.t.settings.tools.appsSection.emptyHint}</span>
      </div>
    {:else}
      <div class="flex flex-col gap-2 max-h-96 overflow-y-auto pr-1 min-w-0">
        {#each filteredApps as app (app.id)}
          {@const pinned = settingsStore.tools.appPinned.includes(app.id)}
          {@const blocked = settingsStore.tools.appBlocked.includes(app.id)}
          {@const KindIcon = app.is_game ? Gamepad2 : app.kind === 'uwp' ? Boxes : AppWindow}
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] min-w-0">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-8 h-8 rounded-lg bg-white/5 border border-white/10 text-white/60 flex items-center justify-center shrink-0">
                <KindIcon class="w-4 h-4" />
              </div>
              <div class="flex flex-col gap-0.5 min-w-0">
                <span class="text-xs font-bold text-white truncate">{app.name}</span>
                <span class="text-[10px] text-white/35 font-mono truncate">
                  {app.is_game
                    ? i18n.t.settings.tools.appsSection.kindGame
                    : app.kind === 'uwp'
                      ? i18n.t.settings.tools.appsSection.kindUwp
                      : app.kind === 'protocol'
                        ? i18n.t.settings.tools.appsSection.kindProtocol
                        : i18n.t.settings.tools.appsSection.kindApp}
                </span>
              </div>
            </div>
            <div class="flex items-center gap-1 p-1 rounded-xl bg-black/30 border border-white/10 shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onclick={() => settingsStore.toggleAppPinned(app.id, app.name)}
                use:tooltip={{ text: pinned ? i18n.t.settings.tools.appsSection.pinned : i18n.t.settings.tools.appsSection.pinnedHint, position: 'top' }}
                class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer {pinned ? 'bg-[var(--accent)] text-[var(--accent-foreground)] font-bold shadow-md' : 'bg-white/[0.04] text-white/50 hover:text-white hover:bg-white/10'}"
              >
                {i18n.t.settings.tools.appsSection.pinned}
              </button>
              <button
                type="button"
                onclick={() => settingsStore.toggleAppBlocked(app.id, app.name)}
                use:tooltip={{ text: blocked ? i18n.t.settings.tools.appsSection.block : i18n.t.settings.tools.appsSection.blockHint, position: 'top' }}
                class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer {blocked ? 'bg-rose-500 text-white font-bold shadow-md' : 'bg-white/[0.04] text-white/50 hover:text-white hover:bg-white/10'}"
              >
                {i18n.t.settings.tools.appsSection.block}
              </button>
            </div>
          </div>
        {/each}
      </div>
    {/if}

    
    <div class="flex flex-col gap-3 pt-5 mt-4 border-t border-white/[0.08] min-w-0">
      <div>
        <h3 class="text-xs font-bold text-white">{i18n.t.settings.tools.appsSection.aliasTitle}</h3>
      </div>
      <div class="flex flex-col sm:flex-row gap-2 min-w-0">
        <input
          type="text"
          bind:value={aliasPhrase}
          placeholder={i18n.t.settings.tools.appsSection.aliasPlaceholder}
          class="flex-1 h-9 px-3 rounded-lg bg-[rgba(15,15,20,0.6)] text-xs text-white placeholder:text-white/30 border border-white/10 outline-none focus:border-[var(--accent)] transition-all font-sans min-w-0"
        />
        <SowSelect
          bind:value={aliasTarget}
          options={aliasSelectOptions}
          placeholder={i18n.t.settings.tools.appsSection.aliasSelectPlaceholder}
          searchable
          disabled={appOptions.length === 0}
          class="flex-1 min-w-0"
        />
        <button
          type="button"
          onclick={handleAddAlias}
          disabled={!aliasPhrase.trim() || !aliasTarget}
          class="h-9 px-4 rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)] hover:brightness-110 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all shrink-0 disabled:opacity-40"
        >
          <Plus class="w-3.5 h-3.5" />
          {i18n.t.settings.tools.appsSection.aliasAdd}
        </button>
      </div>
      {#if aliasEntries.length > 0}
        <div class="flex flex-wrap gap-2">
          {#each aliasEntries as a (a.phrase)}
            <span class="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)] text-[11px] font-medium text-white min-w-0">
              <span class="truncate">"{a.phrase}" → <span class="text-[var(--accent)] truncate">{a.label}</span></span>
              <button
                type="button"
                onclick={() => settingsStore.removeAppAlias(a.phrase)}
                use:tooltip={{ text: i18n.t.settings.tools.appsSection.aliasRemove, position: 'top' }}
                class="text-white/50 hover:text-white cursor-pointer shrink-0"
              >
                <X class="w-3 h-3" />
              </button>
            </span>
          {/each}
        </div>
      {:else}
        <p class="text-[11px] text-white/25">{i18n.t.settings.tools.appsSection.aliasEmpty}</p>
      {/if}
    </div>

    
    <div class="flex flex-col gap-3 pt-5 mt-4 border-t border-white/[0.08] min-w-0">
      <div>
        <h3 class="text-xs font-bold text-white">{i18n.t.settings.tools.appsSection.manualTitle}</h3>
        <p class="text-[11px] text-white/45 leading-relaxed mt-1">
          {i18n.t.settings.tools.appsSection.manualDesc}
        </p>
      </div>
      <div class="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
        <label class="flex items-center gap-2 text-[11px] text-white/60 cursor-pointer select-none shrink-0">
          <input
            type="checkbox"
            bind:checked={manualIsGame}
            class="w-4 h-4 accent-[var(--accent)]"
          />
          <span>{i18n.t.settings.tools.appsSection.manualIsGame}</span>
        </label>
        <button
          type="button"
          onclick={handlePickPath}
          disabled={manualBusy}
          use:tooltip={{ text: i18n.t.settings.tools.appsSection.pickPathHint, position: 'top' }}
          class="h-9 px-4 rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)] hover:brightness-110 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all shrink-0 disabled:opacity-40"
        >
          <Plus class="w-3.5 h-3.5" />
          {manualBusy ? i18n.t.settings.tools.appsSection.refreshing : i18n.t.settings.tools.appsSection.pickPath}
        </button>
      </div>
      {#if manualLoading}
        <p class="text-[11px] text-white/35">{i18n.t.settings.tools.appsSection.loading}</p>
      {:else if manualApps.length === 0}
        <p class="text-[11px] text-white/25">{i18n.t.settings.tools.appsSection.manualEmpty}</p>
      {:else}
        <div class="flex flex-wrap gap-2">
          {#each manualApps as m (m.id)}
            <span class="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)] text-[11px] font-medium text-white min-w-0">
              <span class="truncate">{m.name} <span class="text-white/40 font-mono">· {m.is_game ? i18n.t.settings.tools.appsSection.kindGame : i18n.t.settings.tools.appsSection.kindManual}</span></span>
              <button
                type="button"
                onclick={() => handleRemoveManual(m.id)}
                use:tooltip={{ text: i18n.t.settings.tools.appsSection.manualRemove, position: 'top' }}
                class="text-white/50 hover:text-white cursor-pointer shrink-0"
              >
                <X class="w-3 h-3" />
              </button>
            </span>
          {/each}
        </div>
      {/if}
    </div>
  </SettingsCard>

  <SettingsCard>
    <SettingsSectionHeader
      icon={Search}
      title={i18n.t.settings.tools.searxTitle}
      description={i18n.t.settings.tools.searxDesc}
    />
    <SettingsRow
      forId="searxng-url-input"
      tooltip={i18n.t.settings.tools.searxUrlTip}
    >
      {#snippet label()}
        {i18n.t.settings.tools.searxUrlLabel}
      {/snippet}
      {#snippet control()}
        <div class="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
          <input
            id="searxng-url-input"
            type="text"
            bind:value={settingsStore.tools.searxng_url}
            oninput={() => settingsStore.saveToolCalling()}
            placeholder={i18n.t.settings.tools.searxUrlPh}
            class="flex-1 w-full min-w-0 h-10 px-3.5 rounded-xl bg-[rgba(10,10,15,0.6)] text-[#E2E8F0] border border-white/15 outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/30 text-xs font-mono placeholder:font-sans placeholder:text-white/25"
          />
          <button
            type="button"
            onclick={testSearxConnection}
            disabled={isTestingSearx || !settingsStore.tools.searxng_url.trim()}
            class="w-full sm:w-auto h-10 px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 hover:text-white border border-emerald-500/30 hover:border-emerald-500/60 text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <RefreshCw class="w-3.5 h-3.5 {isTestingSearx ? 'animate-spin text-emerald-400' : ''}" />
            <span>{i18n.t.settings.tools.searxTestBtn}</span>
          </button>
        </div>
      {/snippet}
    </SettingsRow>
    <SettingsRow tooltip={i18n.t.settings.tools.searxUrlTip}>
      {#snippet label()}
        <span class="text-xs font-bold text-white tracking-wide">{i18n.t.settings.tools.searxPresetLocal}</span>
      {/snippet}
      {#snippet control()}
        <button
          type="button"
          onclick={() => applySearxPreset('http://127.0.0.1:8888')}
          class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white border border-white/10 text-[11px] font-mono transition-all cursor-pointer"
        >
          {i18n.t.settings.tools.searxUrlPh}
        </button>
      {/snippet}
    </SettingsRow>
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] min-w-0">
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-white/5 border border-white/10 text-white/70">
          <Radio class="w-3.5 h-3.5" />
        </div>
        <div class="flex flex-col gap-0.5 min-w-0">
          <span class="text-xs font-bold text-white tracking-wide">{i18n.t.settings.tools.searxPublicTitle}</span>
          <span class="text-[11px] text-white/50 min-w-0">{i18n.t.settings.tools.searxPublicDesc}</span>
        </div>
      </div>
      <SowSwitch
        checked={settingsStore.tools.searxng_public}
        onchange={(v) => {
          settingsStore.tools.searxng_public = v;
          settingsStore.saveToolCalling();
        }}
        ariaLabel={i18n.t.settings.tools.searxPublicTitle}
      />
    </div>
    {#if searxStatus !== 'idle'}
      <div class="p-3 rounded-xl border flex items-center gap-3 text-xs min-w-0 {searxStatus === 'online' ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' : 'bg-red-500/10 border-red-500/25 text-red-300'}">
        {#if searxStatus === 'online'}
          <CheckCircle2 class="w-4 h-4 text-emerald-400 shrink-0" />
          <span class="min-w-0">{i18n.t.settings.tools.searxOnline.replace('{ms}', String(searxLatency)).replace('{count}', String(searxCount))}</span>
        {:else}
          <AlertTriangle class="w-4 h-4 text-red-400 shrink-0" />
          <span class="min-w-0">{i18n.t.settings.tools.searxOffline.replace('{detail}', searxDetail)}</span>
        {/if}
      </div>
    {/if}
  </SettingsCard>
  <SettingsCard>
    <SettingsSectionHeader
      icon={Globe}
      title={i18n.t.settings.tools.mcpTitle}
      description={i18n.t.settings.tools.mcpDesc}
    />
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] min-w-0">
      <label class="flex items-center gap-3 cursor-pointer select-none min-w-0">
        <input
          type="checkbox"
          bind:checked={settingsStore.tools.enableMcp}
          onchange={handleMcpToggle}
          class="sr-only peer"
        />
        <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner shrink-0">
          {#if settingsStore.tools.enableMcp}
            <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          {/if}
        </div>
        <div class="flex flex-col min-w-0">
          <span class="text-xs font-bold text-white tracking-wide">
            {i18n.t.settings.tools.mcpEnableTitle}
          </span>
          <span class="text-[11px] text-white/50">
            {i18n.t.settings.tools.mcpEnableDesc}
          </span>
        </div>
      </label>
      <span class="flex items-center gap-2 text-[11px] font-bold self-start sm:self-auto shrink-0 {settingsStore.tools.enableMcp && mcpStore.status === 'ready' ? 'text-cyan-300' : 'text-white/50'}">
        <span class="w-2 h-2 rounded-full shrink-0 {settingsStore.tools.enableMcp && mcpStore.status === 'ready' ? 'bg-cyan-400' : 'bg-white/25'}"></span>
        {settingsStore.tools.enableMcp && mcpStore.status === 'ready' ? i18n.t.settings.tools.mcpActive : i18n.t.settings.tools.mcpStandby}
      </span>
    </div>
    <div class="flex flex-col gap-4 transition-all duration-200 min-w-0 {settingsStore.tools.enableMcp ? 'opacity-100' : 'opacity-35 pointer-events-none select-none grayscale'}">
      <SettingsRow
        forId="mcp-server-url-input"
        tooltip={i18n.t.settings.tools.mcpUrlTip}
      >
        {#snippet label()}
          {i18n.t.settings.tools.mcpUrlLabel}
        {/snippet}
        {#snippet control()}
          <div class="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
            <input
              id="mcp-server-url-input"
              type="text"
              bind:value={settingsStore.tools.mcpServerUrl}
              oninput={() => settingsStore.saveToolCalling()}
              placeholder={i18n.t.settings.tools.mcpUrlPh}
              class="flex-1 w-full min-w-0 h-10 px-3.5 rounded-xl bg-[rgba(10,10,15,0.6)] text-[#E2E8F0] border border-white/15 outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/30 text-xs font-mono placeholder:font-sans placeholder:text-white/25"
            />
            <button
              type="button"
              onclick={testMcpConnection}
              disabled={isTestingMcp || !settingsStore.tools.mcpServerUrl}
              class="w-full sm:w-auto h-10 px-4 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-300 hover:text-white border border-cyan-500/30 hover:border-cyan-500/60 text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RefreshCw class="w-3.5 h-3.5 {isTestingMcp ? 'animate-spin text-cyan-400' : ''}" />
              <span>{i18n.t.settings.tools.testPing}</span>
            </button>
          </div>
        {/snippet}
      </SettingsRow>
      <SettingsRow
        tooltip={i18n.t.settings.tools.presetsTip}
      >
        {#snippet label()}
          {i18n.t.settings.tools.presetsLabel}
        {/snippet}
        {#snippet control()}
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              onclick={() => applyMcpPreset('http://127.0.0.1:8000')}
              class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white border border-white/10 text-[11px] font-mono transition-all cursor-pointer"
            >
              {i18n.t.settings.tools.presetLocal}
            </button>
            <button
              type="button"
              onclick={() => applyMcpPreset('http://127.0.0.1:8888')}
              class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white border border-white/10 text-[11px] font-mono transition-all cursor-pointer"
            >
              {i18n.t.settings.tools.presetSearxng}
            </button>
            <button
              type="button"
              onclick={() => applyMcpPreset('http://127.0.0.1:3000')}
              class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white border border-white/10 text-[11px] font-mono transition-all cursor-pointer"
            >
              {i18n.t.settings.tools.presetGithub}
            </button>
          </div>
        {/snippet}
      </SettingsRow>
      {#if mcpStatus !== 'idle'}
        <div class="p-3 rounded-xl border flex items-center gap-3 text-xs min-w-0 {mcpStatus === 'online' ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' : 'bg-red-500/10 border-red-500/25 text-red-300'}">
          {#if mcpStatus === 'online'}
            <CheckCircle2 class="w-4 h-4 text-emerald-400 shrink-0" />
            <span class="min-w-0">{i18n.t.settings.tools.mcpOnline.replace('{ms}', String(mcpLatency))}</span>
          {:else}
            <AlertTriangle class="w-4 h-4 text-red-400 shrink-0" />
            <span class="min-w-0">{i18n.t.settings.tools.mcpOffline}</span>
          {/if}
        </div>
      {/if}
    </div>
  </SettingsCard>
</div>
