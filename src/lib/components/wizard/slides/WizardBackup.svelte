<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { wizardStore } from '../../../stores/wizard.svelte';
  import { backupStore } from '../../../stores/backup.svelte';
  import { sow_toast } from '../../../stores/toast.svelte';
  import { restoreBackup, relaunchApp, isTauri, getSettings, saveSettings } from '../../../ipc';
  import { materializeStudioProjects, markStudioRestorePending, importRestoredStudioProjects } from '../../../sowlive/project-mirror';
  import { FileArchive, Loader2 } from 'lucide-svelte';
  const t = $derived(i18n.t.wizard);
  let failed = $state('');
  let confirmArmed = $state(false);
  const fileName = $derived(
    backupStore.selectedPackPath ? backupStore.selectedPackPath.split(/[/\\]/).pop() : ''
  );
  $effect(() => {
    wizardStore.setFooterAction({
      label: t.continue,
      disabled: backupStore.isRestoring,
      run: () => wizardStore.next(),
    });
  });
  async function restore() {
    if (!backupStore.selectedPackPath || backupStore.isRestoring) return;
    if (!isTauri()) return;
    if (!confirmArmed) {
      confirmArmed = true;
      return;
    }
    confirmArmed = false;
    failed = '';
    backupStore.isRestoring = true;
    backupStore.restoreProgress = 10;
    try {
      backupStore.restoreStatus = t.backupApplying;
      try {
        await materializeStudioProjects();
      } catch {}
      await restoreBackup(backupStore.selectedPackPath);
      markStudioRestorePending();
      try {
        await importRestoredStudioProjects();
      } catch {}
      backupStore.restoreProgress = 100;
      backupStore.restoreStatus = t.backupDone;
      try {
        const disk = await getSettings();
        if (disk?.main_settings) {
          const ms = disk.main_settings as Record<string, any>;
          ms.ui_state = { ...(ms.ui_state || {}), wizardDone: true };
          await saveSettings(disk);
        }
      } catch {}
      const err = await relaunchApp();
      if (err) {
        failed = String(err);
        sow_toast(
          t.backupRestartFail.replace('{err}', String(err)),
          'Soul of Waifu',
          'error',
          8000
        );
      }
    } catch (e) {
      failed = e instanceof Error ? e.message : String(e);
      sow_toast(
        t.backupFail.replace('{err}', failed),
        'Soul of Waifu',
        'error',
        7000
      );
    } finally {
      backupStore.isRestoring = false;
    }
  }
</script>
<div class="flex flex-col items-center text-center gap-6 max-w-2xl mx-auto w-full">
  <div>
    <h2 class="text-2xl md:text-3xl font-black tracking-tight text-[var(--text-primary)]">{t.backupTitle}</h2>
    <p class="mt-3 text-sm md:text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-xl mx-auto">{t.backupSubtitle}</p>
  </div>
  {#if !fileName}
    <button
      type="button"
      onclick={() => void backupStore.pickPackFile()}
      disabled={backupStore.isRestoring}
      class="h-12 px-8 rounded-2xl glass-button-primary text-sm font-bold tracking-wide cursor-pointer disabled:opacity-50"
    >
      {t.backupPick}
    </button>
  {:else}
    <div class="w-full rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-5 flex flex-col gap-4 text-left">
      <div class="flex items-center gap-3 min-w-0">
        <span class="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)] flex items-center justify-center text-[var(--accent-bright)] shrink-0">
          <FileArchive class="w-5 h-5" />
        </span>
        <div class="min-w-0">
          <span class="text-sm font-bold text-[var(--text-primary)] block truncate">{fileName}</span>
          <span class="text-xs text-[var(--text-muted)] font-mono block truncate">{backupStore.selectedPackPath}</span>
        </div>
      </div>
      {#if backupStore.packManifest}
        <div class="flex items-center gap-4 flex-wrap text-xs text-[var(--text-secondary)]">
          <span class="font-mono font-bold text-[var(--text-primary)]">{backupStore.packManifest.app_version}</span>
          <span class="font-mono">v{backupStore.packManifest.schema_version}</span>
          <span class="font-mono text-emerald-300 font-bold">
            {backupStore.packManifest.counts?.characters ?? 0} · {t.backupChars}
          </span>
        </div>
      {/if}
      {#if backupStore.isRestoring}
        <div class="flex flex-col gap-2">
          <div class="w-full h-2 rounded-full bg-[var(--text-muted)]/20 overflow-hidden">
            <div
              class="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
              style="width: {Math.max(0, Math.min(100, backupStore.restoreProgress))}%"
            ></div>
          </div>
          <p class="text-[11px] text-[var(--text-muted)]">{backupStore.restoreStatus}</p>
        </div>
      {:else}
        <div class="flex flex-wrap items-center gap-2.5">
          {#if confirmArmed}
            <button
              type="button"
              onclick={() => void restore()}
              class="h-11 px-7 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold tracking-wide cursor-pointer inline-flex items-center gap-2 transition-colors"
            >
              {t.backupConfirmRestore}
            </button>
            <button
              type="button"
              onclick={() => (confirmArmed = false)}
              class="h-11 px-5 rounded-2xl text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {t.back}
            </button>
          {:else}
            <button
              type="button"
              onclick={() => void restore()}
              class="h-11 px-7 rounded-2xl glass-button-primary text-sm font-bold tracking-wide cursor-pointer inline-flex items-center gap-2"
            >
              {#if backupStore.isRestoring}<Loader2 class="w-4 h-4 animate-spin" />{/if}
              {t.backupRestore}
            </button>
            <button
              type="button"
              onclick={() => void backupStore.pickPackFile()}
              class="h-11 px-5 rounded-2xl text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {t.backupPick}
            </button>
          {/if}
        </div>
      {/if}
      {#if failed}
        <p class="text-[11px] text-rose-300 leading-relaxed">{failed}</p>
      {/if}
    </div>
  {/if}
  <p class="text-[11px] text-[var(--text-muted)] leading-relaxed max-w-md">{t.backupNote}</p>
</div>
