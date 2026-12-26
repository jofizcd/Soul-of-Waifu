<script lang="ts">
  import { promptText } from "../../i18n/prompt-system";
  import { memoryTasks, memoryLimit, normalizeLimits } from '../../utils/memory-limits';
  import { onMount } from 'svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import SowSlider from '../ui/SowSlider.svelte';
  import SowSpinBox from '../ui/SowSpinBox.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { ambientStore } from '../../stores/ambient.svelte';
  import { openFolder, openInBrowser } from '../../ipc';
  import { buildWebLink } from '../../utils/web-link';
  import QRCode from 'qrcode';
  import { i18n } from '../../i18n/translations.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { sow_toast } from '../../stores/toast.svelte';
  import SettingsHero from './ui/SettingsHero.svelte';
  import SettingsCard from './ui/SettingsCard.svelte';
  import SettingsSectionHeader from './ui/SettingsSectionHeader.svelte';
  import SettingsRow from './ui/SettingsRow.svelte';
  import {
    RotateCw,
    Volume2, 
    Music, 
    FolderOpen, 
    ExternalLink, 
    Copy, 
    Check, 
    CheckCircle2, 
    ChevronDown,
    Sliders, 
    Radio,
    ShieldCheck,
    Boxes,
    HelpCircle,
    Brain,
    ScrollText,
    Save,
    RotateCcw,
    MessagesSquare,
    PersonStanding,
  } from 'lucide-svelte';
  import { DEFAULT_LOUNGE_SYSTEM_PROMPT } from '../../lounge-prompt';
  import { countTokensHeuristic } from '../../utils/tokens';
  onMount(async () => {
    try {
      await settingsStore.syncWebServerStatus();
      if (!ambientStore.tracks.length) await ambientStore.refreshTracks();
    } catch (e) {
      console.warn('[ModulesTab] initial sync failed:', e);
    }
  });
  const ambientTrackOptions = $derived(
    ambientStore.tracks.map((t) => ({ value: t.file_name, label: t.title }))
  );
  async function handleAmbientEnabledChange() {
    settingsStore.saveModules();
    try {
      if (!settingsStore.modules.enableAmbient && ambientStore.isPlaying) {
        await ambientStore.stop();
      }
    } catch (e) {
      console.warn('[ModulesTab] ambient toggle failed:', e);
    }
  }
  function handleAmbientTrackChange(fileName: string) {
    settingsStore.modules.defaultAmbientTrack = fileName;
    settingsStore.saveModules();
  }
  async function handleAmbientVolumeChange(v: number) {
    settingsStore.modules.ambientVolume = Math.round(v);
    settingsStore.saveModules();
    try {
      await ambientStore.setVolume(v / 100);
    } catch (e) {
      console.warn('[ModulesTab] ambient volume failed:', e);
    }
  }
  let isCopied = $state(false);
  let isRegenerating = $state(false);
  let isTogglingServer = $state(false);
  async function handleToggleServer() {
    if (isTogglingServer) return;
    isTogglingServer = true;
    try {
      const status = await settingsStore.toggleWebServer(settingsStore.modules.webServerPort);
      if (status.is_running) {
        sow_toast(
          i18n.t.settings.modules.toast.serverStarted.replace('{port}', String(status.port)),
          i18n.t.settings.modules.toast.webBridgeTitle,
          'success'
        );
      } else {
        sow_toast(
          i18n.t.settings.modules.toast.serverStopped,
          i18n.t.settings.modules.toast.webBridgeTitle,
          'info'
        );
      }
    } catch (e) {
      sow_toast(
        i18n.t.settings.modules.toast.serverToggleError,
        i18n.t.settings.modules.toast.webBridgeTitle,
        'error'
      );
    } finally {
      isTogglingServer = false;
    }
  }
  function getActiveWebUrl(): string {
    if (settingsStore.webServerStatus.url) {
      return settingsStore.webServerStatus.url;
    }
    const host = settingsStore.webServerStatus.local_ip || '127.0.0.1';
    const port = settingsStore.modules.webServerPort || 8000;
    return buildWebLink(host, port, settingsStore.webServerStatus.token);
  }
  function getLanCandidates(): string[] {
    const st: any = settingsStore.webServerStatus || {};
    const port = settingsStore.modules.webServerPort || st.port || 8000;
    const raw: string[] = Array.isArray(st.lan_ips) && st.lan_ips.length ? st.lan_ips : (st.local_ip ? [st.local_ip] : []);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const ip of raw) {
      if (!ip || seen.has(ip)) continue;
      seen.add(ip);
      out.push(buildWebLink(ip, port, st.token));
    }
    const primary = getActiveWebUrl();
    return out.filter((u) => u !== primary);
  }
  const hasLanAddress = $derived(
    !!settingsStore.webServerStatus.local_ip && settingsStore.webServerStatus.local_ip !== '127.0.0.1'
  );
  let qrDataUrl = $state('');
  $effect(() => {
    if (!settingsStore.modules.isWebServerRunning || !hasLanAddress) {
      qrDataUrl = '';
      return;
    }
    const url = getActiveWebUrl();
    let cancelled = false;
    QRCode.toDataURL(url, {
      width: 256,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0b0e14', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (!cancelled) qrDataUrl = dataUrl;
      })
      .catch(() => {
        if (!cancelled) qrDataUrl = '';
      });
    return () => {
      cancelled = true;
    };
  });
  async function handleOpenBrowser() {
    if (!settingsStore.modules.isWebServerRunning) return;
    const { port, token } = settingsStore.webServerStatus;
    await openInBrowser(buildWebLink('127.0.0.1', port || 8000, token));
    sow_toast(
      i18n.t.settings.modules.toast.openingBrowser,
      i18n.t.settings.modules.toast.webBridgeTitle,
      'info'
    );
  }
  function handleCopyMobileLink() {
    if (!settingsStore.modules.isWebServerRunning || !hasLanAddress) return;
    const link = getActiveWebUrl();
    navigator.clipboard?.writeText(link);
    isCopied = true;
    setTimeout(() => { isCopied = false; }, 2000);
    sow_toast(
      i18n.t.settings.modules.toast.linkCopied,
      i18n.t.settings.modules.toast.webBridgeTitle,
      'success'
    );
  }
  async function handleRegenerateToken() {
    if (isRegenerating) return;
    isRegenerating = true;
    try {
      await settingsStore.regenerateWebServerToken();
      sow_toast(
        i18n.t.settings.modules.toast.tokenRegenerated,
        i18n.t.settings.modules.toast.webBridgeTitle,
        'success'
      );
    } catch {
      sow_toast(
        i18n.t.settings.modules.toast.tokenRegenerateError,
        i18n.t.settings.modules.toast.webBridgeTitle,
        'error'
      );
    } finally {
      isRegenerating = false;
    }
  }
  let loungePromptDraft = $state('');
  let loungePromptInitialized = $state(false);
  const loungePromptTokens = $derived(countTokensHeuristic(loungePromptDraft));
  $effect(() => {
    if (!loungePromptInitialized) {
      loungePromptInitialized = true;
      loungePromptDraft = settingsStore.userData?.prompt_lounge || DEFAULT_LOUNGE_SYSTEM_PROMPT;
    }
  });
  function saveLoungePrompt() {
    const clean = loungePromptDraft.trim();
    settingsStore.setLoungeSystemPrompt(clean === DEFAULT_LOUNGE_SYSTEM_PROMPT.trim() ? '' : clean);
    void settingsStore.flushNow().catch(() => {});
    sow_toast(i18n.t.lounge.promptSaved, i18n.t.lounge.title, 'success', 2200);
  }
  function resetLoungePromptDraft() {
    loungePromptDraft = DEFAULT_LOUNGE_SYSTEM_PROMPT;
  }

  async function handleReloadAmbientTracks() {
    try {
      await ambientStore.refreshTracks();
    } catch (e) {
      console.warn('[ModulesTab] ambient reload failed:', e);
    }
    sow_toast(
      i18n.t.settings.modules.toast.tracksRefreshed.replace('{count}', String(ambientStore.tracks.length)),
      i18n.t.settings.modules.toast.ambientTitle,
      'info'
    );
  }
  async function handleOpenAmbientFolder() {
    const opened = await openFolder('assets/ambient');
    if (opened) {
      sow_toast(
        i18n.t.settings.modules.toast.folderOpened.replace('{path}', opened),
        i18n.t.settings.modules.toast.ambientTitle,
        'success'
      );
    } else {
      sow_toast(
        i18n.t.settings.modules.toast.folderPath,
        i18n.t.settings.modules.toast.ambientTitle,
        'info'
      );
    }
  }
</script>
<div class="flex flex-col gap-6 select-none font-['Inter_Tight',sans-serif] min-w-0">
  <SettingsHero
    icon={Boxes}
    iconClass="text-purple-300"
    accent="purple"
    title={i18n.t.settings.modules.hero.title}
    description={i18n.t.settings.modules.hero.description}
  />
  <div data-cmd-anchor="web-server">
  <SettingsCard>
    <SettingsSectionHeader icon={Radio} title={i18n.t.settings.modules.webServer.sectionHeader} />
    <div class="flex flex-col gap-4 min-w-0">
      <SettingsRow
        forId="web-server-port"
        tooltip={i18n.t.settings.modules.webServer.portTooltip}
      >
        {#snippet label()}
          {i18n.t.settings.modules.webServer.portLabel}
        {/snippet}
        {#snippet control()}
          <div class="w-32">
            <SowSpinBox
              id="web-server-port"
              bind:value={settingsStore.modules.webServerPort}
              min={1024}
              max={65535}
              step={1}
              disabled={settingsStore.modules.isWebServerRunning}
              onchange={() => settingsStore.saveModules()}
            />
          </div>
        {/snippet}
      </SettingsRow>
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] min-w-0">
        <div class="flex items-center gap-3 min-w-0">
          <span class="text-xs font-mono font-semibold truncate {settingsStore.modules.isWebServerRunning ? 'text-white/85' : 'text-white/40'}">
            {settingsStore.modules.isWebServerRunning 
              ? i18n.t.settings.modules.webServer.statusRunning.replace('{port}', String(settingsStore.modules.webServerPort)) 
              : i18n.t.settings.modules.webServer.statusStopped}
          </span>
        </div>
        <div class="flex flex-wrap items-center gap-3 w-full sm:w-auto min-w-0">
          <button
            type="button"
            onclick={handleToggleServer}
            disabled={isTogglingServer}
            class="flex-1 sm:flex-initial h-10 px-5 rounded-xl font-semibold text-xs transition-colors cursor-pointer disabled:cursor-wait disabled:opacity-60 flex items-center justify-center gap-2
              {settingsStore.modules.isWebServerRunning
                ? 'bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-300'
                : 'bg-[var(--accent)] hover:brightness-110 border border-transparent text-[var(--accent-foreground)]'}"
          >
            <Radio class="w-4 h-4" />
            <span>
              {settingsStore.modules.isWebServerRunning 
                ? i18n.t.settings.modules.webServer.stop 
                : i18n.t.settings.modules.webServer.start}
            </span>
          </button>
          <button
            type="button"
            onclick={handleOpenBrowser}
            disabled={!settingsStore.modules.isWebServerRunning}
            class="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 disabled:bg-white/[0.02] border border-white/10 disabled:border-white/5 text-white/80 hover:text-white disabled:text-white/20 text-xs font-semibold transition-all cursor-pointer disabled:cursor-not-allowed flex items-center gap-2"
          >
            <ExternalLink class="w-3.5 h-3.5" />
            <span>{i18n.t.settings.modules.webServer.openBrowser}</span>
          </button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-3 min-w-0">
        <button
          type="button"
          onclick={handleCopyMobileLink}
          disabled={!settingsStore.modules.isWebServerRunning || !hasLanAddress}
          class="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 disabled:bg-white/[0.02] border border-white/10 disabled:border-white/5 text-white/80 hover:text-white disabled:text-white/20 text-xs font-semibold transition-all cursor-pointer disabled:cursor-not-allowed flex items-center gap-2 shrink-0"
        >
          {#if isCopied}
            <Check class="w-3.5 h-3.5 text-emerald-400" />
            <span class="text-emerald-400">{i18n.t.settings.modules.webServer.linkCopied}</span>
          {:else}
            <Copy class="w-3.5 h-3.5" />
            <span>{i18n.t.settings.modules.webServer.copyLink}</span>
          {/if}
        </button>
        <button
          type="button"
          onclick={handleRegenerateToken}
          disabled={isRegenerating}
          use:tooltip={{
            text: i18n.t.settings.modules.webServer.regenerateTooltip,
            position: 'top'
          }}
          class="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 disabled:bg-white/[0.02] border border-white/10 disabled:border-white/5 text-white/80 hover:text-white disabled:text-white/20 text-xs font-semibold transition-all cursor-pointer disabled:cursor-not-allowed flex items-center gap-2 shrink-0"
        >
          <RotateCw class="w-3.5 h-3.5 {isRegenerating ? 'animate-spin' : ''}" />
          <span>{i18n.t.settings.modules.webServer.regenerate}</span>
        </button>
      </div>
      {#if settingsStore.modules.isWebServerRunning}
        <div class="p-4 rounded-2xl bg-black/40 border border-emerald-500/25 flex flex-col gap-3 animate-in fade-in duration-300 shadow-inner min-w-0">
          <div class="flex items-center gap-2 min-w-0">
            <CheckCircle2 class="w-4 h-4 text-emerald-400 shrink-0" />
            <span class="font-bold text-emerald-300 text-xs">
              {i18n.t.settings.modules.webServer.ready}
            </span>
          </div>
          <div class="flex flex-wrap items-start gap-4 min-w-0">
            {#if qrDataUrl}
              <div class="flex flex-col items-center gap-1.5 shrink-0">
                <img
                  src={qrDataUrl}
                  alt={i18n.t.settings.modules.webServer.qrTitle}
                  width="144"
                  height="144"
                  class="w-36 h-36 rounded-xl bg-white p-1.5 shadow-lg"
                  draggable="false"
                />
                <span class="text-[10px] text-white/40 text-center max-w-36 leading-snug">
                  {i18n.t.settings.modules.webServer.qrHint}
                </span>
              </div>
            {/if}
            <div class="flex flex-col gap-2 min-w-0 flex-1 basis-56">
              <span class="text-[11px] text-white/40">{i18n.t.settings.modules.webServer.localUrlLabel}</span>
              <code class="px-2 py-1 rounded bg-black/60 font-mono text-emerald-300 border border-emerald-500/20 text-[11px] select-all break-all min-w-0">
                {getActiveWebUrl()}
              </code>
              <p class="text-[11px] text-white/50 leading-relaxed">
                {i18n.t.settings.modules.webServer.copyHint}
              </p>
              <p class="text-[11px] text-white/50 leading-relaxed">
                {i18n.t.settings.modules.webServer.stableHint}
              </p>
            </div>
          </div>
          <details class="rounded-xl bg-white/[0.02] border border-white/[0.06] px-3 py-2 min-w-0">
            <summary class="text-[11px] font-semibold text-white/60 hover:text-white/85 transition-colors cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden flex items-center gap-1.5">
              <ChevronDown class="w-3.5 h-3.5 shrink-0" />
              {i18n.t.settings.modules.webServer.troubleshootTitle}
            </summary>
            <div class="pt-2 flex flex-col gap-2">
              {#if getLanCandidates().length}
                <div class="flex flex-wrap items-center gap-2 min-w-0">
                  <span class="text-[11px] text-white/40 shrink-0">{i18n.t.settings.modules.webServer.otherIpsLabel}</span>
                  {#each getLanCandidates().slice(0, 4) as u (u)}
                    <code class="px-2 py-0.5 rounded bg-black/60 font-mono text-emerald-300/80 border border-emerald-500/20 text-[11px] select-all break-all min-w-0">{u}</code>
                  {/each}
                </div>
              {/if}
              <ul class="list-disc pl-4 text-[11px] text-white/50 leading-relaxed">
                <li>{i18n.t.settings.modules.webServer.troubleshootSameWifi}</li>
                <li>{i18n.t.settings.modules.webServer.troubleshootVpn}</li>
                <li>{i18n.t.settings.modules.webServer.troubleshootFirewall}</li>
                <li>{i18n.t.settings.modules.webServer.troubleshootProxy}</li>
              </ul>
            </div>
          </details>
        </div>
      {/if}
    </div>
  </SettingsCard>
  </div>
  <SettingsCard>
    <div data-cmd-anchor="ambient" class="flex flex-col gap-6 min-w-0">
    <SettingsSectionHeader
      icon={Music}
      title={i18n.t.settings.modules.ambient.header}
      description={i18n.t.settings.sections.modules.ambient}
    />
    <div class="flex flex-col gap-4 min-w-0">
      <label class="flex items-center gap-3 cursor-pointer select-none min-w-0">
        <input
          type="checkbox"
          bind:checked={settingsStore.modules.enableAmbient}
          onchange={() => handleAmbientEnabledChange()}
          class="sr-only peer"
        />
        <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner shrink-0">
          {#if settingsStore.modules.enableAmbient}
            <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          {/if}
        </div>
        <span class="text-xs font-semibold text-white/90">
          {i18n.t.settings.modules.ambient.enableLabel}
        </span>
        <span
          class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
          use:tooltip={{
            text: i18n.t.settings.modules.ambient.enableTooltip,
            position: 'top'
          }}
        >
          <HelpCircle class="w-3.5 h-3.5" />
        </span>
      </label>
      <SettingsRow
        forId="ambient-track-select"
        tooltip={i18n.t.settings.modules.ambient.trackTooltip}
      >
        {#snippet label()}
          {i18n.t.settings.modules.ambient.trackLabel}
        {/snippet}
        {#snippet control()}
          <div class="flex items-center gap-3 min-w-0">
            <div class="flex-1 min-w-0">
              <SowSelect
                value={settingsStore.modules.defaultAmbientTrack}
                options={ambientTrackOptions.length ? ambientTrackOptions : [{ value: settingsStore.modules.defaultAmbientTrack, label: settingsStore.modules.defaultAmbientTrack }]}
                onChange={(v) => handleAmbientTrackChange(v)}
              />
            </div>
            <button
              type="button"
              onclick={handleReloadAmbientTracks}
              class="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/15 flex items-center justify-center transition-all cursor-pointer shrink-0"
              use:tooltip={{
                text: i18n.t.settings.modules.ambient.refreshTooltip,
                position: 'top'
              }}
            >
              <RotateCw class="w-4 h-4" />
            </button>
          </div>
        {/snippet}
      </SettingsRow>
      <SowSlider
        label={i18n.t.settings.modules.ambient.volumeLabel}
        tooltip={i18n.t.settings.modules.ambient.volumeTooltip}
        bind:value={settingsStore.modules.ambientVolume}
        min={0}
        max={100}
        step={1}
        precision={0}
        unit="%"
        accentColor="cyan"
        onChange={(v) => handleAmbientVolumeChange(v)}
      />
      <button
        type="button"
        onclick={handleOpenAmbientFolder}
        class="w-full h-10 rounded-xl bg-white/[0.03] hover:bg-blue-500/10 border border-dashed border-white/20 hover:border-blue-400 text-slate-300 hover:text-white text-xs font-semibold transition-all cursor-pointer flex flex-wrap items-center justify-center gap-2 mt-1 min-w-0"
      >
        <FolderOpen class="w-4 h-4 text-blue-400 shrink-0" />
        <span>{i18n.t.settings.modules.ambient.openFolder}</span>
      </button>
    </div>
    </div>
    <div data-cmd-anchor="emotionbody" class="flex flex-col gap-6 min-w-0">
      <SettingsSectionHeader
        icon={PersonStanding}
        title={i18n.t.settings.modules.emotionBody.header}
        description={i18n.t.settings.modules.emotionBody.description}
      />
      <div class="flex flex-col gap-4 min-w-0">
        <label class="flex items-center gap-3 cursor-pointer select-none min-w-0">
          <input
            type="checkbox"
            bind:checked={settingsStore.modules.emotionBodyEnabled}
            onchange={() => settingsStore.saveModules()}
            class="sr-only peer"
          />
          <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner shrink-0">
            {#if settingsStore.modules.emotionBodyEnabled}
              <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            {/if}
          </div>
          <span class="text-xs font-semibold text-white/90">
            {i18n.t.settings.modules.emotionBody.enableLabel}
          </span>
          <span
            class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
            use:tooltip={{ text: i18n.t.settings.modules.emotionBody.enableTooltip, position: 'top' }}
          >
            <HelpCircle class="w-3.5 h-3.5" />
          </span>
        </label>
        <SowSlider
          label={i18n.t.settings.modules.emotionBody.strengthLabel}
          tooltip={i18n.t.settings.modules.emotionBody.strengthTooltip}
          bind:value={settingsStore.modules.emotionBodyStrength}
          min={0}
          max={1.5}
          step={0.05}
          precision={2}
          accentColor="cyan"
          onChange={() => settingsStore.saveModules()}
        />
      </div>
    </div>
    <div data-cmd-anchor="cognitive" class="flex flex-col gap-6 min-w-0">
    <SettingsSectionHeader
      icon={Brain}
      title={i18n.t.settings.modules.cognitive.header}
      description={i18n.t.settings.sections.modules.cognitive}
    />
    <div class="flex flex-col gap-4 min-w-0">
      <div class="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] min-w-0">
        <label 
          class="flex items-center gap-3 cursor-pointer select-none min-w-0"
          use:tooltip={{
            text: i18n.t.settings.modules.cognitive.enableTooltip,
            position: 'top'
          }}
        >
          <input
            type="checkbox"
            bind:checked={settingsStore.modules.enableSoulMemory}
            onchange={() => settingsStore.saveModules()}
            class="sr-only peer"
          />
          <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner shrink-0">
            {#if settingsStore.modules.enableSoulMemory}
              <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            {/if}
          </div>
          <div class="flex flex-col min-w-0">
            <span class="text-xs font-bold text-white tracking-wide">
              {i18n.t.settings.modules.cognitive.enableTitle}
            </span>
            <span class="text-[11px] text-white/50">
              {i18n.t.settings.modules.cognitive.enableSubtitle}
            </span>
          </div>
        </label>
      </div>
      <div class="{settingsStore.modules.enableSoulMemory ? 'opacity-100' : 'opacity-35 pointer-events-none select-none'} min-w-0">
        <div
          class="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] min-w-0"
          role="group"
          aria-label={i18n.t.settings.modules.cognitive.partsLabel}
        >
          <div class="text-xs font-bold text-white tracking-wide mb-1">
            {i18n.t.settings.modules.cognitive.partsLabel}
          </div>
          <label class="flex items-center gap-3 cursor-pointer select-none min-w-0 py-2">
            <input
              type="checkbox"
              bind:checked={settingsStore.modules.soulMemoryParts.character}
              onchange={() => settingsStore.saveModules()}
              class="sr-only peer"
            />
            <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner shrink-0">
              {#if settingsStore.modules.soulMemoryParts.character}
                <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              {/if}
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-xs font-bold text-white tracking-wide">
                {i18n.t.settings.modules.cognitive.partCharacter}
              </span>
              <span class="text-[11px] text-white/50">
                {i18n.t.settings.modules.cognitive.partCharacterHint}
              </span>
            </div>
          </label>
          <label class="flex items-center gap-3 cursor-pointer select-none min-w-0 py-2">
            <input
              type="checkbox"
              bind:checked={settingsStore.modules.soulMemoryParts.user}
              onchange={() => settingsStore.saveModules()}
              class="sr-only peer"
            />
            <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner shrink-0">
              {#if settingsStore.modules.soulMemoryParts.user}
                <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              {/if}
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-xs font-bold text-white tracking-wide">
                {i18n.t.settings.modules.cognitive.partUser}
              </span>
              <span class="text-[11px] text-white/50">
                {i18n.t.settings.modules.cognitive.partUserHint}
              </span>
            </div>
          </label>
          <label class="flex items-center gap-3 cursor-pointer select-none min-w-0 py-2">
            <input
              type="checkbox"
              checked={settingsStore.modules.soulMemoryParts.topics}
              onchange={() => {
                const p = settingsStore.modules.soulMemoryParts;
                p.topics = !p.topics;
                if (!p.topics) p.reflection = false;
                settingsStore.saveModules();
              }}
              class="sr-only peer"
            />
            <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner shrink-0">
              {#if settingsStore.modules.soulMemoryParts.topics}
                <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              {/if}
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-xs font-bold text-white tracking-wide">
                {i18n.t.settings.modules.cognitive.partTopics}
              </span>
              <span class="text-[11px] text-white/50">
                {i18n.t.settings.modules.cognitive.partTopicsHint}
              </span>
            </div>
          </label>
          <div class="{settingsStore.modules.soulMemoryParts.topics ? 'opacity-100' : 'opacity-35 pointer-events-none select-none'}">
            <label class="flex items-center gap-3 cursor-pointer select-none min-w-0 py-2">
              <input
                type="checkbox"
                bind:checked={settingsStore.modules.soulMemoryParts.reflection}
                onchange={() => settingsStore.saveModules()}
                class="sr-only peer"
              />
              <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner shrink-0">
                {#if settingsStore.modules.soulMemoryParts.reflection}
                  <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                {/if}
              </div>
              <div class="flex flex-col min-w-0">
                <span class="text-xs font-bold text-white tracking-wide">
                  {i18n.t.settings.modules.cognitive.partReflection}
                </span>
                <span class="text-[11px] text-white/50">
                  {settingsStore.modules.soulMemoryParts.topics
                    ? i18n.t.settings.modules.cognitive.partReflectionHint
                    : i18n.t.settings.modules.cognitive.partReflectionNeedsTopics}
                </span>
              </div>
            </label>
          </div>
          <label class="flex items-center gap-3 cursor-pointer select-none min-w-0 py-2">
            <input
              type="checkbox"
              bind:checked={settingsStore.modules.soulMemoryParts.diary}
              onchange={() => settingsStore.saveModules()}
              class="sr-only peer"
            />
            <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner shrink-0">
              {#if settingsStore.modules.soulMemoryParts.diary}
                <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              {/if}
            </div>
            <div class="flex flex-col min-w-0">
              <span class="text-xs font-bold text-white tracking-wide">
                {i18n.t.settings.modules.cognitive.partDiary}
              </span>
              <span class="text-[11px] text-white/50">
                {i18n.t.settings.modules.cognitive.partDiaryHint}
              </span>
            </div>
          </label>
        </div>
      </div>
      <div class="{settingsStore.modules.enableSoulMemory ? 'opacity-100' : 'opacity-35 pointer-events-none select-none'} min-w-0">
        <SettingsRow
          forId="soul-memory-batch-input"
          tooltip={i18n.t.settings.modules.cognitive.batchTooltip}
        >
          {#snippet label()}
            {i18n.t.settings.modules.cognitive.batchLabel}
          {/snippet}
          {#snippet control()}
            <SowSpinBox
              id="soul-memory-batch-input"
              min={0}
              max={50}
              step={1}
              bind:value={settingsStore.modules.soulMemoryBatchSize}
              onchange={() => settingsStore.saveModules()}
              ariaLabel={i18n.t.settings.modules.cognitive.batchAria}
              class="max-w-36"
            />
          {/snippet}
        </SettingsRow>
      </div>
      <div class="{settingsStore.modules.enableSoulMemory ? 'opacity-100' : 'opacity-35 pointer-events-none select-none'} min-w-0">
        <SettingsRow
          forId="soul-memory-diary-mode-select"
          tooltip={i18n.t.settings.modules.cognitive.diaryModeTooltip}
        >
          {#snippet label()}
            {i18n.t.settings.modules.cognitive.diaryModeLabel}
          {/snippet}
          {#snippet control()}
            <SowSelect
              value={settingsStore.modules.soulMemoryDiaryMode === 'meaningful' ? 'meaningful' : 'always'}
              options={[
                { value: 'always', label: i18n.t.settings.modules.cognitive.diaryModeAlways },
                { value: 'meaningful', label: i18n.t.settings.modules.cognitive.diaryModeMeaningful }
              ]}
              onChange={(v) => { settingsStore.modules.soulMemoryDiaryMode = v === 'meaningful' ? 'meaningful' : 'always'; settingsStore.saveModules(); }}
            />
          {/snippet}
        </SettingsRow>
        <details class="p-3 rounded-xl bg-black/10 text-xs">
          <summary class="cursor-pointer font-semibold">{promptText[i18n.localeCode].limits}</summary>
          <p class="my-3 opacity-70">{promptText[i18n.localeCode].hint}</p>
          {#each memoryTasks as task, index}
            {@const limits = settingsStore.modules.soulMemoryOutputTokens}
            <div class="flex items-center gap-2 my-2">
              <label for={'limit-' + task} class="flex-1">{promptText[i18n.localeCode].tasks[index]}</label>
              <SowSpinBox id={'limit-' + task} class="w-32 shrink-0" min={1} max={Number.MAX_SAFE_INTEGER} nullable
                ariaLabel={promptText[i18n.localeCode].tasks[index]}
                placeholder={promptText[i18n.localeCode].auto} value={limits[task]}
                onchange={(value) => {
                  settingsStore.modules.soulMemoryOutputTokens = normalizeLimits({...limits, [task]:value});
                  settingsStore.saveModules();
                }} />
              <span class="w-16 text-right tabular-nums">≤ {memoryLimit(task, limits, Number(settingsStore.localLlm.maxTokens), Number(settingsStore.localLlm.contextSize))}</span>
            </div>
          {/each}
          <button type="button" class="underline cursor-pointer" onclick={() => { settingsStore.modules.soulMemoryOutputTokens = normalizeLimits(); settingsStore.saveModules(); }}>
            {promptText[i18n.localeCode].reset}
          </button>
        </details>
      </div>
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] mt-1 min-w-0">
        <label 
          class="flex items-center gap-3 cursor-pointer select-none min-w-0"
          use:tooltip={{
            text: i18n.t.settings.modules.cognitive.summaryTooltip,
            position: 'top'
          }}
        >
          <input
            type="checkbox"
            bind:checked={settingsStore.modules.enableSummary}
            onchange={() => settingsStore.saveModules()}
            class="sr-only peer"
          />
          <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-white/60 flex items-center justify-center transition-all shadow-inner shrink-0">
            {#if settingsStore.modules.enableSummary}
              <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            {/if}
          </div>
          <span class="text-xs font-semibold text-white/90">
            {i18n.t.settings.modules.cognitive.summaryToggle}
          </span>
        </label>
        <div class="flex items-center gap-3 min-w-0 {settingsStore.modules.enableSummary ? 'opacity-100' : 'opacity-35 pointer-events-none select-none'}">
          <label for="summary-interval-input" class="text-xs font-semibold text-white/60 shrink-0">
            {i18n.t.settings.modules.cognitive.summaryLabel}
          </label>
          <SowSpinBox
            id="summary-interval-input"
            min={5}
            max={100}
            step={1}
            bind:value={settingsStore.modules.summaryInterval}
            onchange={() => settingsStore.saveModules()}
            ariaLabel={i18n.t.settings.modules.cognitive.summaryAria}
            class="max-w-24"
          />
        </div>
      </div>
      {#each ['summaryOutputTokens', 'loreMaxTokens'] as field}
        {@const key = field === 'loreMaxTokens' ? 'loreMaxTokens' : 'summaryOutputTokens'}
        {@const labels = promptText[i18n.localeCode]}
        {@const title = key === 'loreMaxTokens' ? labels.loreLimit : labels.summaryLimit}
        <div class="flex items-center gap-4 rounded-xl border border-white/10 bg-black/10 p-3">
          <label for={key} class="flex-1 text-xs font-semibold">
            {title}
            <span class="block mt-1 text-[11px] leading-relaxed font-normal text-white/60">{key === 'loreMaxTokens' ? labels.loreHint : labels.summaryHint}</span>
          </label>
          <SowSpinBox id={key} min={1} max={Number.MAX_SAFE_INTEGER} nullable placeholder={labels.auto}
            class="w-32 shrink-0" ariaLabel={title} value={settingsStore.modules[key] || null}
            onchange={(value) => {
              settingsStore.modules[key] = value ?? 0;
              settingsStore.saveModules();
            }}/>
        </div>
      {/each}
    </div>
    </div>
  </SettingsCard>
  <SettingsCard>
    <div data-cmd-anchor="lounge" class="flex flex-col gap-6 min-w-0">
      <SettingsSectionHeader
        icon={MessagesSquare}
        title={i18n.t.lounge.title}
        description={i18n.t.lounge.promptDesc}
      />
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
        <label class="flex items-center gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] cursor-pointer select-none min-w-0">
          <input
            type="checkbox"
            bind:checked={settingsStore.modules.enableLounge}
            onchange={() => settingsStore.saveModules()}
            class="accent-[var(--accent)] w-4 h-4 shrink-0"
          />
          <span class="text-xs font-semibold text-white/85">{i18n.t.lounge.moduleEnable}</span>
        </label>
        <label class="flex items-center gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] cursor-pointer select-none min-w-0">
          <input
            type="checkbox"
            bind:checked={settingsStore.modules.loungeVoice}
            onchange={() => settingsStore.saveModules()}
            class="accent-[var(--accent)] w-4 h-4 shrink-0"
          />
          <span class="text-xs font-semibold text-white/85">{i18n.t.lounge.moduleVoice}</span>
        </label>
      </div>
      <div class="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] flex flex-col gap-2 min-w-0">
        <div class="flex items-center justify-between gap-3 min-w-0">
          <div class="flex items-start gap-2.5 min-w-0">
            <ScrollText class="w-4 h-4 text-[var(--accent-bright)] shrink-0 mt-0.5" />
            <div class="min-w-0">
              <div class="text-xs font-bold text-white/85">{i18n.t.lounge.promptTitle}</div>
              <p class="text-[11px] text-white/45 leading-relaxed mt-0.5">{i18n.t.lounge.promptVars}</p>
            </div>
          </div>
          <span class="px-2 py-1 rounded-md bg-black/40 border border-white/10 font-mono text-[10.5px] text-white/60 shrink-0" title={i18n.t.common.approxHint}>
            ≈{loungePromptTokens} tok
          </span>
        </div>
        <textarea
          bind:value={loungePromptDraft}
          aria-label={i18n.t.lounge.promptTitle}
          rows="9"
          class="w-full rounded-xl border border-white/10 bg-[var(--bg-secondary)] px-3 py-2.5 text-xs text-[var(--text-primary)] leading-relaxed outline-none focus:border-[var(--accent)] font-mono resize-y min-h-[170px] max-h-[340px] select-text"
        ></textarea>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-start gap-2 text-[11px] text-white/45 min-w-0 flex-1">
            <ShieldCheck class="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>{i18n.t.lounge.promptHardcodedHint}</span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onclick={resetLoungePromptDraft}
              class="h-9 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw class="w-3.5 h-3.5" />
              {i18n.t.lounge.promptReset}
            </button>
            <button
              type="button"
              onclick={saveLoungePrompt}
              class="h-9 px-3 rounded-xl bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Save class="w-3.5 h-3.5" />
              {i18n.t.lounge.save}
            </button>
          </div>
        </div>
      </div>
    </div>
  </SettingsCard>
</div>
