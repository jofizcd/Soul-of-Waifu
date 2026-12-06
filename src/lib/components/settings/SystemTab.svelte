<script lang="ts">
  import { settingsStore } from '../../stores/settings.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import SettingsHero from './ui/SettingsHero.svelte';
  import SettingsCard from './ui/SettingsCard.svelte';
  import SettingsSectionHeader from './ui/SettingsSectionHeader.svelte';
  import SettingsRow from './ui/SettingsRow.svelte';
  import SttSection from './SttSection.svelte';
  import { appLogger } from '../../utils/logger';
  import { tooltip } from '../../utils/tooltip';
  import { getLogsDir } from '../../ipc';
  import {
    HelpCircle,
    RefreshCw,
    CircuitBoard,
    Layers,
    Volume2,
    Globe,
    Languages,
    AudioLines,
    Activity,
    FolderOpen,
    ScrollText,
    Trash2,
    Sliders,
    Copy
  } from 'lucide-svelte';
  let showTranslateTooltip = $state(false);
  let logsDir = $state('');
  let logLines = $state<string[]>([]);
  let logsExpanded = $state(false);
  let logsLoading = $state(false);
  async function handleOpenLogsDir() {
    const path = await appLogger.openLogsDir();
    if (path) {
      logsDir = path;
    } else {
      const dir = await getLogsDir();
      sow_toast(
        dir || i18n.t.settings.system.logs.unavailableMessage,
        i18n.t.settings.system.logs.title,
        'info',
        3000
      );
    }
  }
  async function handleToggleLogs() {
    logsExpanded = !logsExpanded;
    if (logsExpanded) {
      logsLoading = true;
      try {
        logLines = await appLogger.getFileLogs(300);
        const dir = await getLogsDir();
        if (dir) logsDir = dir;
      } finally {
        logsLoading = false;
      }
    }
  }
  async function handleClearLogs() {
    await appLogger.clearLogs();
    logLines = [];
    sow_toast(
      i18n.t.settings.system.logs.clearedMessage,
      i18n.t.settings.system.logs.title,
      'info',
      2500
    );
  }
  async function handleCopyLogs() {
    const text = logLines.join('\n');
    if (!text.trim()) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    sow_toast(
      ok ? i18n.t.settings.system.logs.copiedMessage : i18n.t.settings.system.logs.copyFailMessage,
      i18n.t.settings.system.logs.title,
      ok ? 'success' : 'error',
      2500
    );
  }
  const voicingModes = [
    { id: 'Voice Everything', key: 'voiceEverything' as const },
    { id: 'Voice Only Quotes', key: 'voiceOnlyQuotes' as const },
    { id: 'Voice Dialogue Lines', key: 'voiceDialogueLines' as const },
    { id: 'Ignore Asterisks', key: 'ignoreAsterisks' as const },
    { id: 'Voice Outside Quotes', key: 'voiceOutsideQuotes' as const },
    { id: 'Custom Regex', key: 'customRegex' as const },
    { id: 'Custom Regex (Keep)', key: 'customRegexKeep' as const }
  ];
  async function handleRefreshDevices() {
    await settingsStore.refreshAudioDevices(true);
    sow_toast(
      i18n.t.settings.system.audio.refreshedMessage,
      i18n.t.settings.system.audio.refreshedTitle,
      'info',
      2000
    );
  }
</script>
<div class="flex flex-col gap-6 select-none font-['Inter_Tight',sans-serif] min-w-0">
  <SettingsHero
    icon={Sliders}
    iconClass="text-emerald-300"
    accent="emerald"
    title={i18n.t.settings.system.hero.title}
    description={i18n.t.settings.system.hero.description}
  />
  <SettingsCard>
    <SettingsSectionHeader
      icon={Globe}
      title={i18n.t.settings.languageControl.title}
      description={i18n.t.settings.languageControl.description}
    />
    <SettingsRow
      forId="settings-program-language"
      tooltip={i18n.t.settings.languageControl.hint}
    >
      {#snippet label()}{i18n.t.settings.languageControl.label}{/snippet}
      {#snippet control()}
        <SowSelect
          value={settingsStore.system.programLanguage}
          options={[
            { value: 'English', label: i18n.t.settings.languageControl.english },
            { value: 'Russian', label: i18n.t.settings.languageControl.russian }
          ]}
          onChange={(v) => settingsStore.setProgramLanguage(v as 'English' | 'Russian')}
        />
      {/snippet}
    </SettingsRow>
  </SettingsCard>
  <SettingsCard>
    <SettingsSectionHeader
      icon={Languages}
      title={i18n.t.settings.system.translation.card}
      description={i18n.t.settings.sections.system.translation}
    />
    <div class="flex flex-col gap-4 min-w-0">
      <SettingsRow
        forId="settings-translator-engine"
        tooltip={i18n.t.settings.system.translation.engineTooltip}
      >
        {#snippet label()}{i18n.t.settings.system.translation.engineLabel}{/snippet}
        {#snippet control()}
          <SowSelect
            value={settingsStore.system.translatorEngine}
            options={[
              { value: 'None', label: i18n.t.settings.system.translation.engineNone },
              { value: 'Google', label: i18n.t.settings.system.translation.engineGoogle },
              { value: 'AI Translator (Current Model)', label: i18n.t.settings.system.translation.engineAi }
            ]}
            onChange={(v) => settingsStore.setTranslatorEngine(v as any)}
          />
        {/snippet}
      </SettingsRow>
      <SettingsRow
        forId="settings-translator-target"
        tooltip={i18n.t.settings.system.translation.targetTooltip}
      >
        {#snippet label()}{i18n.t.settings.system.translation.targetLabel}{/snippet}
        {#snippet control()}
          <SowSelect
            value={settingsStore.system.translatorTargetLang}
            options={[
              { value: 'Russian', label: i18n.t.settings.system.translation.targetRussian },
              { value: 'English', label: i18n.t.settings.system.translation.targetEnglish }
            ]}
            onChange={(v) => settingsStore.setTranslatorTargetLang(v)}
          />
        {/snippet}
      </SettingsRow>
      <div class="pt-1">
        <div class="relative inline-flex items-center gap-3 group max-w-full">
          <label class="flex items-center gap-3 cursor-pointer select-none min-w-0">
            <input
              type="checkbox"
              checked={settingsStore.system.autoTranslateNewMessages}
              onchange={(e) => settingsStore.setAutoTranslateNewMessages(e.currentTarget.checked)}
              class="sr-only peer"
            />
            <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-hover:border-white/50 peer-hover:bg-white/[0.05] peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-[rgba(180,180,180,0.6)] flex items-center justify-center transition-all shadow-inner shrink-0">
              {#if settingsStore.system.autoTranslateNewMessages}
                <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              {/if}
            </div>
            <span class="text-xs font-semibold text-white/90 font-['Inter_Tight',sans-serif]">
              {i18n.t.settings.system.translation.autoLabel}
            </span>
          </label>
          <div 
            class="relative inline-flex items-center text-white/40 hover:text-[var(--accent)] cursor-help transition-colors shrink-0"
            onmouseenter={() => showTranslateTooltip = true}
            onmouseleave={() => showTranslateTooltip = false}
            role="tooltip"
          >
            <HelpCircle class="w-3.5 h-3.5" />
            {#if showTranslateTooltip}
              <div 
                class="absolute left-6 top-1/2 -translate-y-1/2 w-80 max-w-[70vw] p-3 rounded-lg bg-[rgba(25,25,30,0.95)] text-[#E0E0E0] border border-white/15 shadow-2xl backdrop-blur-md text-[11px] leading-relaxed z-50 pointer-events-none whitespace-pre-line animate-in fade-in zoom-in-95 duration-100"
              >
                {i18n.t.settings.system.translation.autoTooltip}
              </div>
            {/if}
          </div>
        </div>
      </div>
    </div>
  </SettingsCard>
  <SettingsCard>
    <SettingsSectionHeader
      icon={Volume2}
      title={i18n.t.settings.system.audio.card}
      description={i18n.t.settings.sections.system.audio}
    >
      {#snippet toolbar()}
        <button
          onclick={handleRefreshDevices}
          use:tooltip={{ text: i18n.t.settings.system.audio.refresh, position: 'top' }}
          aria-label={i18n.t.settings.system.audio.refresh}
          class="h-8 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 flex items-center gap-2 text-xs font-bold text-white/60 hover:text-[var(--accent)] transition-all cursor-pointer"
        >
          <RefreshCw class="w-3.5 h-3.5 {settingsStore.isDetectingDevices ? 'animate-spin text-[var(--accent)]' : ''}" />
          <span class="hidden md:inline">{i18n.t.settings.system.audio.refresh}</span>
        </button>
      {/snippet}
    </SettingsSectionHeader>
    <div class="flex flex-col gap-4 min-w-0">
      <SettingsRow
        forId="settings-audio-input"
        tooltip={i18n.t.settings.system.audio.micTooltip}
      >
        {#snippet label()}
          <span class="truncate">{i18n.t.settings.system.audio.micLabel}</span>
        {/snippet}
        {#snippet control()}
          <SowSelect
            value={settingsStore.system.audioInputDevice}
            placeholder={settingsStore.inputDevices.length === 0 ? i18n.t.settings.system.audio.micEmpty : undefined}
            options={settingsStore.inputDevices.map(d => ({ value: d.deviceId, label: d.label }))}
            onChange={(v) => settingsStore.setAudioInputDevice(v)}
          />
        {/snippet}
      </SettingsRow>
      <SettingsRow
        forId="settings-audio-output"
        tooltip={i18n.t.settings.system.audio.speakerTooltip}
      >
        {#snippet label()}
          <span class="truncate">{i18n.t.settings.system.audio.speakerLabel}</span>
        {/snippet}
        {#snippet control()}
          <SowSelect
            value={settingsStore.system.audioOutputDevice}
            placeholder={settingsStore.outputDevices.length === 0 ? i18n.t.settings.system.audio.speakerEmpty : undefined}
            options={settingsStore.outputDevices.map(d => ({ value: d.deviceId, label: d.label }))}
            onChange={(v) => settingsStore.setAudioOutputDevice(v)}
          />
        {/snippet}
      </SettingsRow>
    </div>
  </SettingsCard>
  <SettingsCard>
    <SettingsSectionHeader
      icon={AudioLines}
      title={i18n.t.settings.system.tts.card}
      description={i18n.t.settings.sections.system.tts}
    />
    <div class="flex flex-col gap-4 min-w-0">
      <SettingsRow
        forId="settings-tts-mode"
        tooltip={i18n.t.settings.system.tts.modeTooltip}
      >
        {#snippet label()}{i18n.t.settings.system.tts.modeLabel}{/snippet}
        {#snippet control()}
          <SowSelect
            value={settingsStore.system.ttsVoicingMode}
            options={voicingModes.map(mode => ({
              value: mode.id,
              label: i18n.t.settings.system.tts.modes[mode.key]
            }))}
            onChange={(v) => settingsStore.setTtsVoicingMode(v as any)}
          />
        {/snippet}
      </SettingsRow>
      <SettingsRow
        forId="settings-tts-autospeak"
        tooltip={i18n.t.settings.system.tts.autoSpeakTooltip}
      >
        {#snippet label()}{i18n.t.settings.system.tts.autoSpeakLabel}{/snippet}
        {#snippet control()}
          <label class="flex items-center gap-3 cursor-pointer select-none min-w-0">
            <input
              id="settings-tts-autospeak"
              type="checkbox"
              checked={settingsStore.system.ttsAutoSpeak}
              onchange={(e) => settingsStore.setTtsAutoSpeak(e.currentTarget.checked)}
              class="sr-only peer"
            />
            <div class="w-5 h-5 rounded-[5px] bg-[rgba(0,0,0,0.3)] border border-white/20 peer-hover:border-white/50 peer-hover:bg-white/[0.05] peer-checked:bg-[rgba(25,25,35,0.9)] peer-checked:border-[rgba(180,180,180,0.6)] flex items-center justify-center transition-all shadow-inner shrink-0">
              {#if settingsStore.system.ttsAutoSpeak}
                <svg class="w-3.5 h-3.5 text-white stroke-[2.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              {/if}
            </div>
          </label>
        {/snippet}
      </SettingsRow>
      <SettingsRow
        forId="settings-tts-regex"
        tooltip={i18n.t.settings.system.tts.customTooltip}
      >
        {#snippet label()}{i18n.t.settings.system.tts.customLabel}{/snippet}
        {#snippet control()}
          <input
            id="settings-tts-regex"
            type="text"
            value={settingsStore.system.ttsCustomRegex}
            oninput={(e) => settingsStore.setTtsCustomRegex(e.currentTarget.value)}
            placeholder={i18n.t.settings.system.tts.customPlaceholder}
            class="w-full h-10 px-3.5 rounded-xl bg-[rgba(15,15,18,0.6)] text-[#e0e0e0] border border-white/15 outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent-glow)] transition-all text-xs font-medium placeholder:text-white/25"
          />
        {/snippet}
      </SettingsRow>
    </div>
  </SettingsCard>
  <SttSection />
  <SettingsCard>
    <SettingsSectionHeader
      icon={Activity}
      title={i18n.t.settings.system.hardware.card}
      description={i18n.t.settings.sections.system.hardware}
    />
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
      <div class="p-4 rounded-xl bg-[rgba(15,15,18,0.5)] border border-white/10 flex items-center gap-4 transition-all hover:border-white/20 group min-w-0">
        <div class="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-glow)] flex items-center justify-center shrink-0 text-[var(--accent-bright)] group-hover:scale-105 transition-transform">
          <Layers class="w-5 h-5" />
        </div>
        <div class="flex flex-col min-w-0">
          <span class="text-[10px] font-bold text-white/50 uppercase tracking-wider">
            {i18n.t.settings.system.hardware.ram}
          </span>
          <span class="text-sm font-bold text-[#E2E8F0] tracking-wide truncate">
            {settingsStore.system.hardware.ramGb} GB RAM
          </span>
        </div>
      </div>
      <div class="p-4 rounded-xl bg-[rgba(15,15,18,0.5)] border border-white/10 flex items-center gap-4 transition-all hover:border-white/20 group min-w-0">
        <div class="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-glow)] flex items-center justify-center shrink-0 text-[var(--accent-bright)] group-hover:scale-105 transition-transform">
          <CircuitBoard class="w-5 h-5" />
        </div>
        <div class="flex flex-col min-w-0">
          <span class="text-[10px] font-bold text-white/50 uppercase tracking-wider">
            {i18n.t.settings.system.hardware.gpu}
          </span>
          <span class="text-sm font-bold text-[#E2E8F0] tracking-wide truncate">
            {settingsStore.system.hardware.gpuName}
          </span>
        </div>
      </div>
    </div>
  </SettingsCard>
  <SettingsCard>
    <SettingsSectionHeader
      icon={ScrollText}
      title={i18n.t.settings.system.logs.card}
      description={`${i18n.t.settings.system.logs.description}${logsDir ? ` ${logsDir}` : ''}`}
    />
    <div class="flex flex-wrap items-center gap-2 min-w-0">
      <button
        type="button"
        onclick={handleOpenLogsDir}
        class="px-3.5 py-2 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 text-white/85 border border-white/10 transition-colors cursor-pointer flex items-center gap-2"
      >
        <FolderOpen class="w-3.5 h-3.5" />
        <span>{i18n.t.settings.system.logs.openFolder}</span>
      </button>
      <button
        type="button"
        onclick={handleToggleLogs}
        class="px-3.5 py-2 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 text-white/85 border border-white/10 transition-colors cursor-pointer flex items-center gap-2"
      >
        <ScrollText class="w-3.5 h-3.5" />
        <span>{logsExpanded ? i18n.t.settings.system.logs.hide : i18n.t.settings.system.logs.show}</span>
      </button>
      <button
        type="button"
        onclick={handleCopyLogs}
        disabled={!logsExpanded || logLines.length === 0}
        class="px-3.5 py-2 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 text-white/85 border border-white/10 transition-colors cursor-pointer disabled:opacity-40 flex items-center gap-2"
      >
        <Copy class="w-3.5 h-3.5" />
        <span>{i18n.t.settings.system.logs.copy}</span>
      </button>
      <button
        type="button"
        onclick={handleClearLogs}
        class="px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 transition-colors cursor-pointer flex items-center gap-2"
      >
        <Trash2 class="w-3.5 h-3.5" />
        <span>{i18n.t.settings.system.logs.clear}</span>
      </button>
    </div>
    {#if logsExpanded}
      <div class="rounded-xl bg-black/60 border border-white/10 overflow-hidden min-w-0">
        {#if logsLoading}
          <div class="p-4 text-xs text-white/50 font-mono">…</div>
        {:else if logLines.length === 0}
          <div class="p-4 text-xs text-white/50 font-mono">
            {i18n.t.settings.system.logs.empty}
          </div>
        {:else}
          <pre class="p-4 text-[10.5px] leading-relaxed font-mono text-white/70 whitespace-pre-wrap break-words max-h-[320px] overflow-y-auto">{logLines.join('\n')}</pre>
        {/if}
      </div>
    {/if}
  </SettingsCard>
</div>
