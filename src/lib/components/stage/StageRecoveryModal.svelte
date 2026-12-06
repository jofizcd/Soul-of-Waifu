<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import { stageStore } from '../../stores/stage.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { stageStorage, type CorruptSessionBackup } from '../../stage/io/storage';
  import SowModal from '../common/SowModal.svelte';
  import { AlertTriangle, LifeBuoy, RotateCcw, Trash2 } from 'lucide-svelte';

  interface Props {
    onclose: () => void;
  }
  let { onclose }: Props = $props();
  let backups = $state<CorruptSessionBackup[]>(stageStorage.listCorruptBackups());
  let busyId = $state('');

  function sceneLabel(sceneId: string): string {
    return stageStore.scenes[sceneId]?.title || i18n.t.stage.recoveryUnknownScene;
  }
  function sceneExists(sceneId: string): boolean {
    return !!stageStore.scenes[sceneId];
  }
  function backupDate(ts: number): string {
    if (!ts) return '—';
    try {
      return new Date(ts).toLocaleString();
    } catch {
      return '—';
    }
  }

  async function restore(backup: CorruptSessionBackup) {
    if (busyId) return;
    const ok = await dialogStore.confirm(
      i18n.t.stage.recoveryTitle,
      `${i18n.t.stage.recoveryHint}\n\n${sceneLabel(backup.sceneId)} · ${backupDate(backup.createdAt)}`,
      i18n.t.stage.recoveryRestore,
      i18n.t.stage.cancel,
    );
    if (!ok) return;
    busyId = backup.id;
    const restored = await stageStore.restoreCorruptBackup(backup.id);
    busyId = '';
    if (restored) {
      sow_toast(i18n.t.stage.recoveryRestored, 'Soul Stage', 'success', 3000);
      onclose();
    } else {
      sow_toast(i18n.t.stage.recoveryFailed, 'Soul Stage', 'error', 4000);
    }
  }

  async function remove(backup: CorruptSessionBackup) {
    if (busyId) return;
    const ok = await dialogStore.confirm(
      i18n.t.stage.recoveryDelete,
      `${sceneLabel(backup.sceneId)} · ${backupDate(backup.createdAt)}`,
      i18n.t.stage.delete,
      i18n.t.stage.cancel,
    );
    if (!ok) return;
    busyId = backup.id;
    await stageStorage.deleteCorruptBackup(backup.id);
    backups = stageStorage.listCorruptBackups();
    busyId = '';
  }
</script>

<SowModal title={i18n.t.stage.recoveryTitle} maxWidth="max-w-2xl" {onclose}>
  <div class="flex flex-col gap-3">
    <div class="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning)]/10 text-[var(--warning)]">
      <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5" />
      <p class="text-xs leading-relaxed">{i18n.t.stage.recoveryHint}</p>
    </div>

    {#if backups.length === 0}
      <div class="py-10 text-center text-xs text-[var(--text-muted)] flex flex-col items-center gap-2">
        <LifeBuoy class="w-8 h-8 opacity-40" />
        <span>{i18n.t.stage.recoveryEmpty}</span>
      </div>
    {:else}
      <div class="flex flex-col gap-2 max-h-[420px] overflow-y-auto pr-1 sow-scroll">
        {#each backups as backup (backup.id)}
          <div class="p-3 rounded-xl border border-[var(--glass-border)] bg-[var(--surface-glass-card)] flex items-start gap-3">
            <div class="w-8 h-8 rounded-lg bg-[var(--warning)]/10 text-[var(--warning)] flex items-center justify-center shrink-0">
              <LifeBuoy class="w-4 h-4" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-xs font-bold text-[var(--text-primary)] truncate">{sceneLabel(backup.sceneId)}</div>
              <div class="text-[10px] font-mono text-[var(--text-muted)] truncate">{backup.id}</div>
              <div class="text-[10px] text-[var(--text-muted)] mt-0.5">{backupDate(backup.createdAt)}</div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[var(--accent)] text-[var(--accent-foreground)] hover:brightness-110 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1"
                disabled={!!busyId || !sceneExists(backup.sceneId)}
                title={!sceneExists(backup.sceneId) ? i18n.t.stage.recoveryUnknownScene : i18n.t.stage.recoveryRestore}
                onclick={() => restore(backup)}
              >
                <RotateCcw class="w-3 h-3" /> {i18n.t.stage.recoveryRestore}
              </button>
              <button
                type="button"
                class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger)]/10 transition-colors cursor-pointer disabled:opacity-40"
                disabled={!!busyId}
                title={i18n.t.stage.recoveryDelete}
                aria-label={i18n.t.stage.recoveryDelete}
                onclick={() => remove(backup)}
              >
                <Trash2 class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</SowModal>
