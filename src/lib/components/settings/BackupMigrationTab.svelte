<script lang="ts">
  import { onMount } from 'svelte';
  import { backupStore, BACKUP_GROUPS, formatBytes, type BackupGroupKey, type SafetySnapshot } from '../../stores/backup.svelte';
  const openLocalLlmFolder = () => backupStore.openLocalLlmFolder();
  import { i18n } from '../../i18n/translations.svelte';
  import SettingsSectionHeader from './ui/SettingsSectionHeader.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { 
    FolderArchive, 
    Package, 
    HardDriveDownload, 
    HardDriveUpload, 
    HardDrive, 
    RotateCcw, 
    History, 
    Undo2, 
    FileArchive, 
    Users, 
    UserCheck, 
    KeyRound, 
    Brain, 
    Dices,
    BookOpen,
    Image, 
    Music, 
    Layers, 
    AudioLines, 
    Mic, 
    Cpu, 
    RefreshCw, 
    Lock, 
    AlertTriangle, 
    FolderOpen, 
    Check, 
    CheckCircle2, 
    Info, 
    ShieldCheck, 
    ArchiveRestore,
    Calendar,
    Files,
    ArrowRight,
    HelpCircle,
    Trash2
  } from 'lucide-svelte';
  onMount(() => {
    void backupStore.loadSnapshots();
  });
  const LOCALES = { ru: 'ru-RU', en: 'en-US' } as const;
  const iconMap: Record<string, any> = {
    Users,
    UserCheck,
    KeyRound,
    Brain,
    Dices,
    BookOpen,
    Image,
    Music,
    Layers,
    AudioLines,
    Mic,
    Cpu
  };
  function formatDate(isoString: string): string {
    try {
      const d = new Date(isoString);
      return d.toLocaleString(LOCALES[i18n.currentLanguage], {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoString;
    }
  }
</script>
{#snippet categoryIcon(name: string, className = "w-4 h-4")}
  {@const Comp = iconMap[name] || Package}
  <Comp class={className} />
{/snippet}
<div class="flex flex-col gap-6 select-none font-['Inter_Tight',sans-serif]">
  <div class="relative overflow-hidden bg-gradient-to-br from-[rgba(26,29,38,0.7)] via-[rgba(20,20,28,0.6)] to-[rgba(15,15,22,0.8)] border border-white/[0.08] rounded-2xl p-6 md:p-7 backdrop-blur-xl shadow-2xl transition-all hover:border-white/[0.14]">
    <div class="absolute -top-16 -right-16 w-64 h-64 bg-sky-500/10 rounded-full blur-3xl pointer-events-none"></div>
    <div class="absolute -bottom-16 -left-16 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>
    <div class="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
      <div class="flex items-start gap-4">
        <div class="w-13 h-13 rounded-2xl bg-gradient-to-br from-sky-500/25 to-indigo-500/25 border border-sky-400/30 flex items-center justify-center text-sky-300 shadow-lg shadow-sky-500/10 shrink-0 mt-0.5">
          <FolderArchive class="w-7 h-7" />
        </div>
        <div>
          <div class="flex items-center gap-2.5 flex-wrap">
            <h2 class="text-lg md:text-xl font-black tracking-tight text-white">
              {i18n.t.settings.backup.hero.title}
            </h2>
          </div>
          <p class="text-xs text-white/60 mt-1 max-w-2xl leading-relaxed">
            {i18n.t.settings.backup.hero.subtitle}
          </p>
        </div>
      </div>
    </div>
  </div>
  <div class="bg-[rgba(22,22,26,0.5)] border border-white/[0.08] rounded-2xl p-6 md:p-7 flex flex-col gap-6 backdrop-blur-md shadow-lg transition-all hover:border-white/[0.12]">
    <SettingsSectionHeader
      icon={Package}
      title={i18n.t.settings.backup.create.title}
      description={i18n.t.settings.backup.create.subtitle}
    >
      {#snippet toolbar()}
        <button
          onclick={() => backupStore.recalculateSizes()}
          class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
          use:tooltip={i18n.t.settings.backup.create.recalculateTip}
        >
          <RefreshCw class="w-3 h-3 text-[var(--accent)]" />
          <span>{i18n.t.settings.backup.create.recalculate}</span>
        </button>
        <button
          onclick={() => backupStore.resetDefaults()}
          class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
          use:tooltip={i18n.t.settings.backup.create.defaultsTip}
        >
          <RotateCcw class="w-3 h-3 text-amber-400" />
          <span>{i18n.t.settings.backup.create.defaults}</span>
        </button>
        <button
          onclick={() => backupStore.selectAll(true)}
          class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
        >
          <span>{i18n.t.settings.backup.create.selectAll}</span>
        </button>
        <button
          onclick={() => backupStore.selectAll(false)}
          class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
        >
          <span>{i18n.t.settings.backup.create.clear}</span>
        </button>
      {/snippet}
    </SettingsSectionHeader>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      {#each BACKUP_GROUPS as group (group.key)}
        {@const isSelected = backupStore.selectedKeys[group.key]}
        {@const groupBytes = backupStore.groupSizes[group.key] || group.estimatedBytes}
        <div
          role="button"
          tabindex="0"
          onclick={() => backupStore.toggleGroup(group.key)}
          onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); backupStore.toggleGroup(group.key); } }}
          class="group relative rounded-xl border p-4 transition-all duration-200 cursor-pointer flex flex-col justify-between gap-3 text-left
                 {isSelected 
                   ? 'bg-[var(--accent-soft)] border-[var(--accent)] shadow-md' 
                   : 'bg-[rgba(16,16,20,0.45)] border-white/[0.06] hover:border-[var(--accent)] hover:bg-white/[0.03]'}
                 {group.locked ? 'cursor-default' : ''}"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div 
                class="w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-all
                       {group.locked 
                         ? 'bg-[var(--accent-soft)] border border-[var(--accent)] text-[var(--accent)]' 
                         : isSelected 
                           ? 'bg-[var(--accent)] border border-[var(--accent)] text-[var(--accent-foreground)]' 
                           : 'bg-white/5 border border-white/20 group-hover:border-white/40'}"
              >
                {#if group.locked}
                  <Lock class="w-3 h-3" />
                {:else if isSelected}
                  <Check class="w-3.5 h-3.5 stroke-[3]" />
                {/if}
              </div>
              <div class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0
                          {isSelected ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]' : 'bg-white/5 text-white/50 border border-white/10'}">
                {@render categoryIcon(group.icon, "w-4 h-4")}
              </div>
              <div class="min-w-0">
                <span class="text-xs md:text-sm font-bold flex items-center gap-1.5 flex-wrap {isSelected ? 'text-white' : 'text-white/80'}">
                  <span class="truncate">{i18n.t.settings.backup.groups[group.key].title}</span>
                  {#if group.locked}
                    <span class="shrink-0 px-1.5 py-px rounded-md bg-white/10 border border-white/15 text-[10px] font-semibold text-white/70" title={i18n.t.settings.backup.create.mandatory}>{i18n.t.settings.backup.create.mandatory}</span>
                  {/if}
                </span>
                <span class="text-[10px] text-white/40 font-mono block truncate">
                  {group.paths.join(', ')}
                </span>
              </div>
            </div>
            <div class="px-2 py-0.5 rounded-md bg-black/40 border border-white/[0.08] text-[11px] font-mono font-semibold shrink-0 {isSelected ? 'text-[var(--accent)]' : 'text-white/40'}">
              {formatBytes(groupBytes)}
            </div>
          </div>
          <p class="text-[11px] text-white/60 leading-relaxed">
            {i18n.t.settings.backup.groups[group.key].desc}
          </p>
        </div>
      {/each}
    </div>
    <div class="flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] p-4">
      <div class="flex items-start gap-3 min-w-0">
        <Info class="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
        <div class="min-w-0">
          <p class="text-xs font-bold text-white">{i18n.t.settings.backup.localModelsNotice.title}</p>
          <p class="text-[11px] text-white/60 leading-relaxed mt-1">
            {i18n.t.settings.backup.localModelsNotice.body}
          </p>
          <code class="inline-block mt-2 px-2 py-0.5 rounded-md bg-black/40 border border-white/[0.08] text-[11px] font-mono text-[var(--accent)]">
            {i18n.t.settings.backup.localModelsNotice.path}
          </code>
        </div>
      </div>
      <button
        type="button"
        onclick={() => void openLocalLlmFolder()}
        class="h-10 px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] hover:brightness-110 border border-[var(--accent)] font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer shrink-0 transition-all"
      >
        <FolderOpen class="w-4 h-4" />
        {i18n.t.settings.backup.localModelsNotice.openFolder}
      </button>
    </div>
    <div class="flex flex-col gap-4 pt-4 border-t border-white/[0.08]">
      <div class="flex flex-col sm:flex-row sm:items-center gap-3">
        <label for="backup-target-path" class="text-xs font-bold text-white/70 sm:w-48 shrink-0 flex items-center gap-1.5">
          <span>{i18n.t.settings.backup.create.targetLabel}</span>
          <span
            class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center"
            use:tooltip={{
              text: i18n.t.settings.backup.create.targetTip,
              position: 'top'
            }}
          >
            <HelpCircle class="w-3.5 h-3.5" />
          </span>
        </label>
        <div class="flex-1 flex items-center gap-2">
          <input
            id="backup-target-path"
            type="text"
            bind:value={backupStore.targetPath}
            disabled={backupStore.isExporting || backupStore.isRestoring}
            class="flex-1 h-10 px-3.5 bg-[rgba(15,15,18,0.6)] border border-white/10 rounded-xl text-xs text-white placeholder-white/30 focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent-soft)] transition-all font-mono disabled:opacity-50"
            placeholder="Backups/SoulOfWaifu_Backup.sowpack"
          />
          <button
            onclick={() => backupStore.browseExportPath()}
            disabled={backupStore.isExporting || backupStore.isRestoring}
            class="h-10 px-4 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-white transition-all cursor-pointer flex items-center gap-2 shrink-0 disabled:opacity-50"
          >
            <FolderOpen class="w-4 h-4 text-[var(--accent)]" />
            <span>{i18n.t.settings.backup.create.browse}</span>
          </button>
        </div>
      </div>
      {#if backupStore.isExporting}
        <div class="p-4 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)] flex flex-col gap-2.5 animate-fadeIn">
          <div class="flex items-center justify-between text-xs font-semibold">
            <span class="text-[var(--accent)] flex items-center gap-2">
              <RefreshCw class="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
              {backupStore.exportStatus}
            </span>
            <span class="text-white font-mono font-bold">{backupStore.exportProgress}%</span>
          </div>
          <div class="w-full h-2 rounded-full bg-black/40 overflow-hidden">
            <div 
              class="h-full bg-gradient-to-r from-sky-500 to-indigo-500 rounded-full transition-all duration-300"
              style="width: {backupStore.exportProgress}%"
            ></div>
          </div>
        </div>
      {/if}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
        <div class="flex items-center gap-2.5">
          <span class="text-xs text-white/60">
            {i18n.t.settings.backup.create.totalSize}
          </span>
          <span class="text-sm font-bold text-white font-mono px-2.5 py-1 rounded-lg bg-black/40 border border-white/10">
            ~{formatBytes(backupStore.totalSelectedBytes)}
          </span>
        </div>
        <button
          onclick={() => backupStore.startExport()}
          disabled={backupStore.isExporting || backupStore.isRestoring}
          class="px-6 py-3 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-2.5
                 bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] shadow-lg active:scale-[0.98]
                 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
        >
          {#if backupStore.isExporting}
            <RefreshCw class="w-4 h-4 animate-spin" />
            <span>{i18n.t.settings.backup.create.buildingBtn}</span>
          {:else}
            <HardDriveDownload class="w-4 h-4" />
            <span>{i18n.t.settings.backup.create.createBtn}</span>
          {/if}
        </button>
      </div>
    </div>
  </div>
  <div class="bg-[rgba(22,22,26,0.5)] border border-white/[0.08] rounded-2xl p-6 md:p-7 flex flex-col gap-6 backdrop-blur-md shadow-lg transition-all hover:border-white/[0.12]">
    <SettingsSectionHeader
      icon={HardDriveUpload}
      title={i18n.t.settings.backup.restore.title}
      description={i18n.t.settings.backup.restore.subtitle}
    />
    {#if !backupStore.selectedPackPath}
      <div 
        role="button"
        tabindex="0"
        onclick={() => backupStore.pickPackFile()}
        onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); backupStore.pickPackFile(); } }}
        class="border-2 border-dashed border-white/15 hover:border-[var(--accent)] rounded-2xl p-8 flex flex-col items-center justify-center gap-3 text-center transition-all bg-white/[0.01] hover:bg-[var(--accent-soft)] cursor-pointer group"
      >
        <div class="w-12 h-12 rounded-xl bg-white/5 group-hover:bg-[var(--accent-soft)] border border-white/10 group-hover:border-[var(--accent)] flex items-center justify-center text-white/60 group-hover:text-[var(--accent)] transition-all">
          <FileArchive class="w-6 h-6" />
        </div>
        <div>
          <span class="text-sm font-bold text-white block">
            {i18n.t.settings.backup.restore.pickTitle}
          </span>
          <span class="text-xs text-white/50 block mt-0.5">
            {i18n.t.settings.backup.restore.pickHint}
          </span>
        </div>
        <button
          class="mt-2 px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 group-hover:bg-[var(--accent-soft)] border border-white/10 group-hover:border-[var(--accent)] text-white transition-all pointer-events-none flex items-center gap-2"
        >
          <FolderOpen class="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>{i18n.t.settings.backup.restore.pickBtn}</span>
        </button>
      </div>
    {:else}
      <div class="rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-5 flex flex-col gap-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)] flex items-center justify-center text-[var(--accent)] shrink-0">
              <FileArchive class="w-5 h-5" />
            </div>
            <div class="min-w-0">
              <span class="text-sm font-bold text-white block truncate">
                {backupStore.selectedPackPath.split(/[/\\]/).pop()}
              </span>
              <span class="text-xs text-white/50 font-mono block truncate">
                {backupStore.selectedPackPath}
              </span>
            </div>
          </div>
          <div class="flex items-center gap-3 shrink-0">
            <span class="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-black/40 border border-white/10 text-[var(--accent)]">
              {formatBytes(backupStore.packSize)}
            </span>
            <button
              onclick={() => backupStore.pickPackFile()}
              disabled={backupStore.isRestoring}
              class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white transition-all cursor-pointer disabled:opacity-50"
            >
              {i18n.t.settings.backup.restore.changeFile}
            </button>
          </div>
        </div>
        {#if backupStore.packManifest}
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div class="p-3 rounded-xl bg-black/30 border border-white/[0.06]">
              <span class="text-white/50 block text-[10px] uppercase font-bold tracking-wider">{i18n.t.settings.backup.restore.appVersion}</span>
              <span class="text-white font-mono font-bold mt-0.5 block">{backupStore.packManifest.app_version}</span>
            </div>
            <div class="p-3 rounded-xl bg-black/30 border border-white/[0.06]">
              <span class="text-white/50 block text-[10px] uppercase font-bold tracking-wider">{i18n.t.settings.backup.restore.schemaVersion}</span>
              <span class="text-white font-mono font-bold mt-0.5 block">v{backupStore.packManifest.schema_version}</span>
            </div>
            <div class="p-3 rounded-xl bg-black/30 border border-white/[0.06]">
              <span class="text-white/50 block text-[10px] uppercase font-bold tracking-wider">{i18n.t.settings.backup.restore.characters}</span>
              <span class="text-emerald-300 font-mono font-bold mt-0.5 block">{backupStore.packManifest.counts?.characters ?? 0}</span>
            </div>
            <div class="p-3 rounded-xl bg-black/30 border border-white/[0.06]">
              <span class="text-white/50 block text-[10px] uppercase font-bold tracking-wider">{i18n.t.settings.backup.restore.exportedAt}</span>
              <span class="text-white font-mono font-bold mt-0.5 block">{formatDate(backupStore.packManifest.created_at)}</span>
            </div>
          </div>
          <div class="flex flex-col gap-1.5">
            <span class="text-[11px] font-bold text-white/70 uppercase tracking-wider">
              {i18n.t.settings.backup.restore.contentsTitle}
            </span>
            <div class="flex flex-wrap gap-1.5">
              {#each Object.entries(backupStore.packManifest.contents || {}) as [catKey, included]}
                {#if included}
                  {@const groupTitle = (i18n.t.settings.backup.groups as unknown as Record<string, { title: string; desc: string }>)[catKey]?.title ?? catKey}
                  <span class="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)] text-[var(--accent)] flex items-center gap-1.5">
                    <CheckCircle2 class="w-3 h-3 text-[var(--accent)]" />
                    {groupTitle}
                  </span>
                {/if}
              {/each}
            </div>
          </div>
        {/if}
        {#if backupStore.isNewerVersion}
          <div class="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 flex items-start gap-3 text-xs">
            <AlertTriangle class="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span class="font-bold block">{i18n.t.settings.backup.restore.newerTitle}</span>
              <span class="text-white/70 block mt-0.5">
                {i18n.t.settings.backup.restore.newerText}
              </span>
            </div>
          </div>
        {/if}
      </div>
    {/if}
    <div class="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-3 text-xs text-emerald-200">
      <ShieldCheck class="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
      <div class="leading-relaxed">
        <span class="font-bold block text-white">
          {i18n.t.settings.backup.restore.safetyTitle}
        </span>
        <span class="text-white/70 block mt-0.5">
          {i18n.t.settings.backup.restore.safetyText}
        </span>
      </div>
    </div>
    {#if backupStore.isRestoring}
      <div class="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col gap-2.5 animate-fadeIn">
        <div class="flex items-center justify-between text-xs font-semibold">
          <span class="text-amber-300 flex items-center gap-2">
            <RefreshCw class="w-3.5 h-3.5 animate-spin text-amber-400" />
            {backupStore.restoreStatus}
          </span>
          <span class="text-white font-mono font-bold">{backupStore.restoreProgress}%</span>
        </div>
        <div class="w-full h-2 rounded-full bg-black/40 overflow-hidden">
          <div 
            class="h-full bg-gradient-to-r from-amber-500 to-rose-500 rounded-full transition-all duration-300"
            style="width: {backupStore.restoreProgress}%"
          ></div>
        </div>
      </div>
    {/if}
    <div class="flex justify-end pt-2">
      <button
        onclick={() => backupStore.startRestore()}
        disabled={!backupStore.selectedPackPath || !backupStore.packManifest || backupStore.packInspectError !== null || backupStore.isRestoring || backupStore.isExporting}
        class="px-6 py-3 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-2.5
               bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] shadow-lg active:scale-[0.98]
               disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
        title={backupStore.packInspectError ?? undefined}
      >
        {#if backupStore.isRestoring}
          <RefreshCw class="w-4 h-4 animate-spin" />
          <span>{i18n.t.settings.backup.restore.restoringBtn}</span>
        {:else}
          <ArchiveRestore class="w-4 h-4" />
          <span>{i18n.t.settings.backup.restore.restoreBtn}</span>
        {/if}
      </button>
    </div>
  </div>
  <div class="bg-[rgba(22,22,26,0.5)] border border-white/[0.08] rounded-2xl p-6 md:p-7 flex flex-col gap-5 backdrop-blur-md shadow-lg transition-all hover:border-white/[0.12]">
    <SettingsSectionHeader
      icon={History}
      title={i18n.t.settings.backup.snapshots.title}
      description={i18n.t.settings.backup.snapshots.subtitle}
    >
      {#snippet toolbar()}
        <button
          onclick={() => backupStore.loadSnapshots()}
          class="p-1.5 rounded-lg text-white/60 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-all cursor-pointer active:scale-95"
          use:tooltip={i18n.t.settings.backup.snapshots.refresh}
        >
          <RefreshCw class="w-3.5 h-3.5 text-[var(--accent)]" />
        </button>
        <button
          onclick={() => backupStore.openSnapshotsFolder()}
          class="p-1.5 rounded-lg text-white/60 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-all cursor-pointer active:scale-95"
          use:tooltip={i18n.t.settings.backup.snapshots.openFolder}
        >
          <FolderOpen class="w-3.5 h-3.5 text-amber-400" />
        </button>
        <span class="text-xs text-white/50 font-mono ml-1">
          {i18n.t.settings.backup.snapshots.retained.replace('{count}', String(backupStore.safetySnapshots.length))}
        </span>
      {/snippet}
    </SettingsSectionHeader>
    {#if backupStore.safetySnapshots.length === 0}
      <div class="p-6 rounded-xl bg-black/20 border border-white/[0.06] text-center text-xs text-white/40 flex flex-col items-center gap-2">
        <ShieldCheck class="w-6 h-6 text-white/20" />
        <span>{i18n.t.settings.backup.snapshots.empty}</span>
      </div>
    {:else}
      <div class="flex flex-col gap-2.5">
        {#each backupStore.safetySnapshots as snapshot (snapshot.id)}
          <div class="p-4 rounded-xl bg-black/30 border border-white/[0.08] hover:border-white/[0.15] flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all group">
            <div class="flex items-center gap-3 min-w-0">
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-xs font-bold text-white font-mono truncate">
                    {snapshot.filename}
                  </span>
                  <span class="text-[10px] px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white/60 font-mono">
                    {formatDate(snapshot.createdAt)}
                  </span>
                </div>
                <div class="flex items-center gap-3 mt-1 text-[11px] text-white/50">
                  <span class="flex items-center gap-1 font-mono">
                    <HardDrive class="w-3 h-3 text-white/40" />
                    {formatBytes(snapshot.sizeBytes)}
                  </span>
                  <span class="flex items-center gap-1 font-mono">
                    <Files class="w-3 h-3 text-white/40" />
                    {i18n.t.settings.backup.snapshots.filesCount.replace('{count}', String(snapshot.filesCount))}
                  </span>
                </div>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button
                onclick={() => backupStore.rollbackSnapshot(snapshot)}
                disabled={backupStore.isRestoring || backupStore.isExporting}
                class="px-4 py-2 rounded-xl text-xs font-bold bg-white/5 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-500/40 text-white hover:text-emerald-300 transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
              >
                <Undo2 class="w-3.5 h-3.5" />
                <span>{i18n.t.settings.backup.snapshots.rollback}</span>
              </button>
              <button
                onclick={() => backupStore.deleteSnapshot(snapshot)}
                disabled={backupStore.isRestoring || backupStore.isExporting}
                class="p-2 rounded-xl text-xs font-bold bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/40 text-white/60 hover:text-rose-300 transition-all cursor-pointer flex items-center justify-center active:scale-95 disabled:opacity-50"
                use:tooltip={i18n.t.settings.backup.snapshots.delete}
              >
                <Trash2 class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>
