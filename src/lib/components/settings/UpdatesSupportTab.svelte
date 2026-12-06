<script lang="ts">
  import { onMount } from 'svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import SettingsSectionHeader from './ui/SettingsSectionHeader.svelte';
  import {
    buildSupportReport,
    getSupportBuildInfo,
    openInBrowser,
    type SupportReport,
    type SupportBuildInfo
  } from '../../ipc';
  import { updater } from '../../stores/updater.svelte';
  import { wizardStore } from '../../stores/wizard.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import {
    Download,
    RefreshCw,
    ShieldCheck,
    ExternalLink,
    ClipboardCopy,
    Check,
    AlertTriangle,
    FileText,
    MessageSquareWarning,
    LifeBuoy,
    RotateCcw
  } from 'lucide-svelte';
  const SUPPORT_DISCORD_INVITE = 'https://discord.com/invite/6vFtQGVfxM';
  let report = $state<SupportReport | null>(null);
  let buildInfo = $state<SupportBuildInfo | null>(null);
  let building = $state(false);
  let copied = $state(false);
  onMount(() => {
    void (async () => {
      buildInfo = await getSupportBuildInfo().catch(() => null);
    })();
  });
  async function buildReport() {
    building = true;
    try {
      report = await buildSupportReport(200);
    } catch {
      report = null;
      sow_toast(i18n.t.settings.support.report.empty, '', 'error');
    } finally {
      building = false;
    }
  }
  async function copyReport() {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report.markdown);
      copied = true;
      setTimeout(() => (copied = false), 1800);
    } catch {
      sow_toast(i18n.t.settings.support.report.empty, '', 'error');
    }
  }
  function openUrl(url: string) {
    void openInBrowser(url);
  }
</script>
<div class="flex flex-col gap-6 select-none font-['Inter_Tight',sans-serif]">
  <div class="relative overflow-hidden bg-gradient-to-br from-[rgba(26,29,38,0.7)] via-[rgba(20,20,28,0.6)] to-[rgba(15,15,22,0.8)] border border-white/[0.08] rounded-2xl p-6 md:p-7 backdrop-blur-xl shadow-2xl">
    <div class="absolute -top-16 -right-16 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
    <div class="relative z-10 flex items-start gap-4">
      <div class="w-13 h-13 rounded-2xl bg-gradient-to-br from-emerald-500/25 to-sky-500/25 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shadow-lg shrink-0 mt-0.5">
        <LifeBuoy class="w-7 h-7" />
      </div>
      <div>
        <h2 class="text-lg md:text-xl font-black tracking-tight text-white">
          {i18n.t.settings.support.hero.title}
        </h2>
        <p class="text-xs text-white/60 mt-1 max-w-2xl leading-relaxed">
          {i18n.t.settings.support.hero.subtitle}
        </p>
      </div>
    </div>
  </div>
  <section class="bg-[rgba(22,22,26,0.5)] border border-white/[0.08] rounded-2xl p-6 md:p-7 flex flex-col gap-5 backdrop-blur-md shadow-lg">
    <SettingsSectionHeader
      icon={Download}
      title={i18n.t.settings.support.updates.title}
      description={i18n.t.settings.sections.support.updates}
    />
    <div class="flex items-center justify-between gap-4 flex-wrap">
      {#if buildInfo}
        <span class="text-xs font-mono text-white/60">
          {buildInfo.app_version} · {buildInfo.channel}
        </span>
      {:else}
        <span class="text-xs text-white/40">—</span>
      {/if}
      <button
        onclick={() => updater.check()}
        disabled={updater.busy}
        class="px-4 py-2 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-white hover:text-white transition-all cursor-pointer flex items-center gap-2 active:scale-95 disabled:opacity-50"
      >
        <RefreshCw class="w-3.5 h-3.5 text-emerald-400 {updater.state === 'checking' ? 'animate-spin' : ''}" />
        <span>
          {updater.state === 'checking' ? i18n.t.settings.support.updates.checking : i18n.t.settings.support.updates.checkBtn}
        </span>
      </button>
    </div>
    {#if updater.state === 'unsupported'}
      <p class="text-xs text-white/50">{i18n.t.settings.support.updates.unsupported}</p>
    {:else if updater.state === 'up-to-date'}
      <p class="text-xs text-emerald-300 flex items-center gap-2">
        <Check class="w-3.5 h-3.5" />
        {i18n.t.settings.support.updates.upToDate}
      </p>
    {:else if updater.state === 'available' && updater.info}
      <div class="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex flex-col gap-3">
        <div class="flex items-center gap-2 text-xs text-emerald-200">
          <ShieldCheck class="w-4 h-4 text-emerald-400 shrink-0" />
          <span class="font-bold">{i18n.t.settings.support.updates.signed}</span>
        </div>
        <div class="text-xs text-white">
          <span class="font-mono font-bold text-emerald-300">{updater.info.availableVersion}</span>
          <span class="text-white/40 mx-1.5">←</span>
          <span class="font-mono text-white/60">{updater.info.currentVersion}</span>
        </div>
        <p class="text-[11px] text-white/60">{i18n.t.settings.support.updates.availableText}</p>
        {#if updater.info.notes}
          <div class="text-[11px] text-white/60 leading-relaxed border-t border-white/10 pt-2 max-h-40 overflow-y-auto">
            {updater.info.notes}
          </div>
        {/if}
        <div class="flex items-center gap-2 pt-1">
          <button
            onclick={() => updater.downloadAndInstall()}
            class="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer flex items-center gap-2 active:scale-95"
          >
            <Download class="w-3.5 h-3.5" />
            <span>{i18n.t.settings.support.updates.downloadBtn}</span>
          </button>
          <button
            onclick={() => updater.reset()}
            class="px-4 py-2 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white transition-all cursor-pointer active:scale-95"
          >
            <span>{i18n.t.settings.support.updates.laterBtn}</span>
          </button>
        </div>
      </div>
    {:else if updater.state === 'downloading'}
      <div class="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col gap-2.5">
        <div class="flex items-center justify-between text-xs font-semibold">
          <span class="text-emerald-300 flex items-center gap-2">
            <RefreshCw class="w-3.5 h-3.5 animate-spin text-emerald-400" />
            {i18n.t.settings.support.updates.downloading}
          </span>
          <span class="text-white font-mono font-bold">{updater.progress}%</span>
        </div>
        <div class="w-full h-2 rounded-full bg-black/40 overflow-hidden">
          <div class="h-full bg-gradient-to-r from-emerald-500 to-sky-500 rounded-full transition-all duration-300" style="width: {updater.progress}%"></div>
        </div>
      </div>
    {:else if updater.state === 'ready'}
      <div class="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex flex-col gap-3">
        <div class="text-xs font-bold text-white">{i18n.t.settings.support.updates.readyTitle}</div>
        <p class="text-[11px] text-white/70">{i18n.t.settings.support.updates.readyText}</p>
        <div>
          <button
            onclick={() => updater.restartNow()}
            class="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer flex items-center gap-2 active:scale-95"
          >
            <RefreshCw class="w-3.5 h-3.5" />
            <span>{i18n.t.settings.support.updates.restartBtn}</span>
          </button>
        </div>
      </div>
    {:else if updater.state === 'error'}
      <div class="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs">
        <AlertTriangle class="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <div class="font-bold text-amber-200">{i18n.t.settings.support.updates.errorTitle}</div>
          <div class="text-white/60 mt-0.5">{i18n.t.settings.support.updates.errorText}</div>
        </div>
      </div>
    {/if}
  </section>
  <section class="bg-[rgba(22,22,26,0.5)] border border-white/[0.08] rounded-2xl p-6 md:p-7 flex flex-col gap-5 backdrop-blur-md shadow-lg">
    <SettingsSectionHeader
      icon={MessageSquareWarning}
      title={i18n.t.settings.support.report.title}
      description={i18n.t.settings.support.report.subtitle}
    />
    <div class="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-3 text-xs text-emerald-200">
      <ShieldCheck class="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
      <div class="leading-relaxed">
        <span class="font-bold block text-white">{i18n.t.settings.support.report.privacyTitle}</span>
        <span class="text-white/70 block mt-0.5">{i18n.t.settings.support.report.privacyText}</span>
      </div>
    </div>
    <div class="flex items-center gap-2.5 flex-wrap">
      <button
        onclick={buildReport}
        disabled={building}
        class="px-5 py-2.5 rounded-xl text-xs font-bold bg-[var(--accent)] text-[var(--accent-foreground)] hover:brightness-110 transition-all cursor-pointer flex items-center gap-2 active:scale-95 disabled:opacity-50"
      >
        <FileText class="w-4 h-4" />
        <span>{building ? i18n.t.settings.support.report.generating : i18n.t.settings.support.report.generateBtn}</span>
      </button>
      {#if report}
        <button
          onclick={copyReport}
          class="px-4 py-2.5 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-white transition-all cursor-pointer flex items-center gap-2 active:scale-95"
        >
          {#if copied}
            <Check class="w-3.5 h-3.5 text-emerald-400" />
            <span>{i18n.t.settings.support.report.copiedBtn}</span>
          {:else}
            <ClipboardCopy class="w-3.5 h-3.5 text-emerald-400" />
            <span>{i18n.t.settings.support.report.copyBtn}</span>
          {/if}
        </button>
        <button
          onclick={() => openUrl(SUPPORT_DISCORD_INVITE)}
          class="px-4 py-2.5 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-white transition-all cursor-pointer flex items-center gap-2 active:scale-95"
        >
          <ExternalLink class="w-3.5 h-3.5 text-indigo-400" />
          <span>{i18n.t.settings.support.report.discordBtn}</span>
        </button>
      {/if}
    </div>
    {#if report}
      <div class="flex flex-col gap-2">
        <span class="text-[11px] font-bold text-white/70 uppercase tracking-wider">
          {i18n.t.settings.support.report.previewTitle}
        </span>
        <pre class="p-4 rounded-xl bg-black/40 border border-white/[0.08] text-[11px] font-mono text-white/70 whitespace-pre-wrap break-words max-h-72 overflow-y-auto [scrollbar-gutter:stable] sow-scroll">{report.markdown}</pre>
      </div>
      {#if report.redaction_notes.length > 0}
        <div class="p-4 rounded-xl bg-white/[0.03] border border-white/[0.06] text-xs">
          <span class="font-bold text-white block">{i18n.t.settings.support.report.redactedTitle}</span>
          <span class="text-white/60 block mt-0.5">{i18n.t.settings.support.report.redactedText}</span>
        </div>
      {/if}
    {:else}
      <div class="p-6 rounded-xl bg-black/20 border border-white/[0.06] text-center text-xs text-white/40">
        {i18n.t.settings.support.report.empty}
      </div>
    {/if}
  </section>
  <section class="bg-[rgba(22,22,26,0.5)] border border-white/[0.08] rounded-2xl p-6 md:p-7 flex flex-col gap-4 backdrop-blur-md shadow-lg">
    <SettingsSectionHeader
      icon={RotateCcw}
      title={i18n.t.wizard.rerunLabel}
      description={i18n.t.settings.sections.support.rerun}
    />
    <div class="flex items-center gap-2.5 flex-wrap">
      <button
        type="button"
        onclick={() => wizardStore.reopen()}
        class="px-4 py-2.5 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-white transition-all cursor-pointer flex items-center gap-2 active:scale-95"
      >
        <RotateCcw class="w-3.5 h-3.5 text-[var(--accent-bright)]" />
        <span>{i18n.t.wizard.rerunLabel}</span>
      </button>
    </div>
  </section>
</div>
