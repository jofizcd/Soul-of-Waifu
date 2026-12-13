import { i18n } from '../i18n/translations.svelte';
import { ruSettingsBackup, enSettingsBackup } from '../i18n/settings_backup';
import { sow_toast } from './toast.svelte';
import { dialogStore } from './dialog.svelte';
import { pickSavePath, pickFile } from '../utils/fileDialog';
import { materializeStudioProjects, markStudioRestorePending, importRestoredStudioProjects } from '../sowlive/project-mirror';
import { materializeAiStudioDrafts, markAiStudioRestorePending, importRestoredAiStudioDrafts } from '../aistudio/backup-mirror';
  import {
    createBackup,
    restoreBackup,
    listBackups,
    rollbackSnapshot as ipcRollbackSnapshot,
    deleteSafetySnapshot,
    openFolder,
    relaunchApp,
  } from '../ipc';
export type BackupGroupKey =
  | 'characters'
  | 'user_data'
  | 'api_keys'
  | 'soul_memory'
  | 'soul_stage'
  | 'soul_lounge'
  | 'avatars_cache'
  | 'media_assets'
  | 'chat_media'
  | 'character_assets'
  | 'sowlive_projects'
  | 'ai_studio'
  | 'tts_voices'
  | 'stt_models';
export interface BackupGroupDef {
  key: BackupGroupKey;
  titleRu: string;
  titleEn: string;
  descRu: string;
  descEn: string;
  paths: string[];
  defaultOn: boolean;
  locked: boolean;
  warning?: 'sensitive' | 'large';
  alwaysInSafety: boolean;
  icon: string;
  estimatedBytes: number;
}
export interface PackManifest {
  schema_version: number;
  app_version: string;
  format: string;
  created_at: string;
  contents: Partial<Record<BackupGroupKey, boolean>> & Record<string, boolean | undefined>;
  counts?: Partial<Record<string, number>>;
}
export interface SafetySnapshot {
  id: string;
  filename: string;
  path: string;
  createdAt: string;
  sizeBytes: number;
  filesCount: number;
}
export const BACKUP_GROUPS: BackupGroupDef[] = [
  {
    key: 'characters',
    titleRu: ruSettingsBackup.groups.characters.title,
    titleEn: enSettingsBackup.groups.characters.title,
    descRu: ruSettingsBackup.groups.characters.desc,
    descEn: enSettingsBackup.groups.characters.desc,
    paths: ['app/configuration/characters.json', 'app/configuration/characters'],
    defaultOn: true,
    locked: true,
    alwaysInSafety: true,
    icon: 'Users',
    estimatedBytes: 4_250_000
  },
  {
    key: 'user_data',
    titleRu: ruSettingsBackup.groups.user_data.title,
    titleEn: enSettingsBackup.groups.user_data.title,
    descRu: ruSettingsBackup.groups.user_data.desc,
    descEn: enSettingsBackup.groups.user_data.desc,
    paths: ['app/configuration/settings.json', 'app/data/ui_kv.json'],
    defaultOn: true,
    locked: false,
    alwaysInSafety: true,
    icon: 'Sliders',
    estimatedBytes: 320_000
  },
  {
    key: 'api_keys',
    titleRu: ruSettingsBackup.groups.api_keys.title,
    titleEn: enSettingsBackup.groups.api_keys.title,
    descRu: ruSettingsBackup.groups.api_keys.desc,
    descEn: enSettingsBackup.groups.api_keys.desc,
    paths: ['app/configuration/api.json'],
    defaultOn: false,
    locked: false,
    warning: 'sensitive',
    alwaysInSafety: true,
    icon: 'KeyRound',
    estimatedBytes: 4_800
  },
  {
    key: 'soul_memory',
    titleRu: ruSettingsBackup.groups.soul_memory.title,
    titleEn: enSettingsBackup.groups.soul_memory.title,
    descRu: ruSettingsBackup.groups.soul_memory.desc,
    descEn: enSettingsBackup.groups.soul_memory.desc,
    paths: ['app/data/soul_memory'],
    defaultOn: true,
    locked: false,
    alwaysInSafety: true,
    icon: 'Brain',
    estimatedBytes: 1_850_000
  },
  {
    key: 'soul_stage',
    titleRu: ruSettingsBackup.groups.soul_stage.title,
    titleEn: enSettingsBackup.groups.soul_stage.title,
    descRu: ruSettingsBackup.groups.soul_stage.desc,
    descEn: enSettingsBackup.groups.soul_stage.desc,
    paths: ['app/data/soul_stage'],
    defaultOn: true,
    locked: false,
    alwaysInSafety: true,
    icon: 'Dices',
    estimatedBytes: 780_000
  },
  {
    key: 'soul_lounge',
    titleRu: ruSettingsBackup.groups.soul_lounge.title,
    titleEn: enSettingsBackup.groups.soul_lounge.title,
    descRu: ruSettingsBackup.groups.soul_lounge.desc,
    descEn: enSettingsBackup.groups.soul_lounge.desc,
    paths: ['app/data/soul_lounge'],
    defaultOn: true,
    locked: false,
    alwaysInSafety: true,
    icon: 'MessagesSquare',
    estimatedBytes: 1_200_000
  },
  {
    key: 'avatars_cache',
    titleRu: ruSettingsBackup.groups.avatars_cache.title,
    titleEn: enSettingsBackup.groups.avatars_cache.title,
    descRu: ruSettingsBackup.groups.avatars_cache.desc,
    descEn: enSettingsBackup.groups.avatars_cache.desc,
    paths: ['app/cache'],
    defaultOn: true,
    locked: false,
    alwaysInSafety: true,
    icon: 'Image',
    estimatedBytes: 12_400_000
  },
  {
    key: 'media_assets',
    titleRu: ruSettingsBackup.groups.media_assets.title,
    titleEn: enSettingsBackup.groups.media_assets.title,
    descRu: ruSettingsBackup.groups.media_assets.desc,
    descEn: enSettingsBackup.groups.media_assets.desc,
    paths: ['assets/backgrounds', 'assets/ambient'],
    defaultOn: true,
    locked: false,
    alwaysInSafety: true,
    icon: 'Music',
    estimatedBytes: 38_600_000
  },
  {
    key: 'chat_media',
    titleRu: ruSettingsBackup.groups.chat_media.title,
    titleEn: enSettingsBackup.groups.chat_media.title,
    descRu: ruSettingsBackup.groups.chat_media.desc,
    descEn: enSettingsBackup.groups.chat_media.desc,
    paths: ['app/data/generated_images', 'app/data/attachments', 'app/data/cache/message_images', 'app/data/tts_audio'],
    defaultOn: true,
    locked: false,
    warning: 'large',
    alwaysInSafety: false,
    icon: 'Image',
    estimatedBytes: 64_000_000
  },
  {
    key: 'character_assets',
    titleRu: ruSettingsBackup.groups.character_assets.title,
    titleEn: enSettingsBackup.groups.character_assets.title,
    descRu: ruSettingsBackup.groups.character_assets.desc,
    descEn: enSettingsBackup.groups.character_assets.desc,
    paths: ['assets/emotions'],
    defaultOn: true,
    locked: false,
    warning: 'large',
    alwaysInSafety: false,
    icon: 'Layers',
    estimatedBytes: 145_000_000
  },
  {
    key: 'sowlive_projects',
    titleRu: ruSettingsBackup.groups.sowlive_projects.title,
    titleEn: enSettingsBackup.groups.sowlive_projects.title,
    descRu: ruSettingsBackup.groups.sowlive_projects.desc,
    descEn: enSettingsBackup.groups.sowlive_projects.desc,
    paths: ['app/data/sowlive_projects'],
    defaultOn: true,
    locked: false,
    warning: 'large',
    alwaysInSafety: true,
    icon: 'PersonStanding',
    estimatedBytes: 60_000_000
  },
  {
    key: 'ai_studio',
    titleRu: ruSettingsBackup.groups.ai_studio.title,
    titleEn: enSettingsBackup.groups.ai_studio.title,
    descRu: ruSettingsBackup.groups.ai_studio.desc,
    descEn: enSettingsBackup.groups.ai_studio.desc,
    paths: ['app/data/ai_studio'],
    defaultOn: true,
    locked: false,
    alwaysInSafety: true,
    icon: 'BookOpen',
    estimatedBytes: 1_200_000
  },
  {
    key: 'tts_voices',
    titleRu: ruSettingsBackup.groups.tts_voices.title,
    titleEn: enSettingsBackup.groups.tts_voices.title,
    descRu: ruSettingsBackup.groups.tts_voices.desc,
    descEn: enSettingsBackup.groups.tts_voices.desc,
    paths: ['app/voices', 'app/models/tts'],
    defaultOn: false,
    locked: false,
    warning: 'large',
    alwaysInSafety: false,
    icon: 'AudioLines',
    estimatedBytes: 86_000_000
  },
  {
    key: 'stt_models',
    titleRu: ruSettingsBackup.groups.stt_models.title,
    titleEn: enSettingsBackup.groups.stt_models.title,
    descRu: ruSettingsBackup.groups.stt_models.desc,
    descEn: enSettingsBackup.groups.stt_models.desc,
    paths: ['app/models/stt'],
    defaultOn: false,
    locked: false,
    warning: 'large',
    alwaysInSafety: false,
    icon: 'Mic',
    estimatedBytes: 120_000_000
  }
];
export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let unitIndex = 0;
  while (val >= 1024 && unitIndex < units.length - 1) {
    val /= 1024;
    unitIndex++;
  }
  if (unitIndex === 0) return `${Math.round(val)} B`;
  return `${val.toFixed(1)} ${units[unitIndex]}`;
}

function generateDefaultBackupPath(): string {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  const dateStr = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `SoulOfWaifu_Backup_${dateStr}.sowpack`;
}

class BackupStoreManager {
  selectedKeys = $state<Record<BackupGroupKey, boolean>>({
    characters: true,
    user_data: true,
    api_keys: false,
    soul_memory: true,
    soul_stage: true,
    soul_lounge: true,
    avatars_cache: true,
    media_assets: true,
    chat_media: true,
    character_assets: true,
    sowlive_projects: true,
    ai_studio: true,
    tts_voices: false,
    stt_models: false
  });

  groupSizes = $state<Record<BackupGroupKey, number>>({
    characters: 4_250_000,
    user_data: 320_000,
    api_keys: 4_800,
    soul_memory: 1_850_000,
    soul_stage: 780_000,
    soul_lounge: 1_200_000,
    avatars_cache: 12_400_000,
    media_assets: 38_600_000,
    chat_media: 64_000_000,
    character_assets: 145_000_000,
    sowlive_projects: 60_000_000,
    ai_studio: 1_200_000,
    tts_voices: 86_000_000,
    stt_models: 120_000_000
  });

  targetPath = $state<string>(generateDefaultBackupPath());

  isExporting = $state<boolean>(false);
  exportProgress = $state<number>(0);
  exportStatus = $state<string>('');

  isRestoring = $state<boolean>(false);
  restoreProgress = $state<number>(0);
  restoreStatus = $state<string>('');
  selectedPackPath = $state<string | null>(null);
  packSize = $state<number>(0);
  packManifest = $state<PackManifest | null>(null);

  packInspectError = $state<string | null>(null);
  isNewerVersion = $state<boolean>(false);

  safetySnapshots = $state<SafetySnapshot[]>([]);

  totalSelectedBytes = $derived.by(() => {
    let sum = 0;
    for (const g of BACKUP_GROUPS) {
      if (this.selectedKeys[g.key]) {
        sum += this.groupSizes[g.key] || 0;
      }
    }
    return sum;
  });

  selectedCount = $derived.by(() => {
    return BACKUP_GROUPS.filter((g) => this.selectedKeys[g.key]).length;
  });

  constructor() {
    this.loadSnapshots();
  }

  toggleGroup(key: BackupGroupKey) {
    if (key === 'characters') {
      sow_toast(
        i18n.t.settings.backup.runtime.charactersLocked,
        i18n.t.settings.backup.runtime.backupTitle,
        'warning'
      );
      return;
    }
    this.selectedKeys[key] = !this.selectedKeys[key];
  }

  selectAll(enable: boolean) {
    for (const g of BACKUP_GROUPS) {
      if (g.locked) {
        this.selectedKeys[g.key] = true;
      } else {
        this.selectedKeys[g.key] = enable;
      }
    }
  }

  resetDefaults() {
    for (const g of BACKUP_GROUPS) {
      this.selectedKeys[g.key] = g.defaultOn;
    }
    sow_toast(
      i18n.t.settings.backup.runtime.defaultsReset,
      i18n.t.settings.backup.runtime.backupTitle,
      'info',
      1500
    );
  }

  recalculateSizes() {
    for (const g of BACKUP_GROUPS) {
      this.groupSizes[g.key] = g.estimatedBytes;
    }
    void this.loadSnapshots();
    sow_toast(
      i18n.t.settings.backup.runtime.sizesRecalculated,
      i18n.t.settings.backup.runtime.backupTitle,
      'info',
      1200
    );
  }

  async browseExportPath() {
    const filename = this.targetPath.split(/[/\\]/).pop() || generateDefaultBackupPath();
    const chosen = await pickSavePath({
      title: i18n.t.settings.backup.runtime.chooseSaveTitle,
      defaultPath: this.targetPath || filename,
      filters: [{ name: 'Soul of Waifu Package (*.sowpack)', extensions: ['sowpack'] }]
    });
    if (chosen && chosen.trim()) {
      let finalPath = chosen.trim();
      if (!finalPath.toLowerCase().endsWith('.sowpack')) {
        finalPath += '.sowpack';
      }
      this.targetPath = finalPath;
      sow_toast(
        i18n.t.settings.backup.runtime.savePathChosen.replace('{path}', finalPath),
        i18n.t.settings.backup.runtime.backupTitle,
        'info',
        2000
      );
    }
  }

  async loadSnapshots() {
    try {
      const list = await listBackups();
      this.safetySnapshots = (list || []).map((s) => ({
        id: s.id,
        filename: s.filename,
        path: s.path,
        createdAt: s.created_at,
        sizeBytes: s.size_bytes,
        filesCount: s.files_count,
      }));
    } catch (err) {
      console.warn('[BackupStore] Failed to load safety snapshots:', err);
      this.safetySnapshots = [];
    }
  }

  async openSnapshotsFolder() {
    await openFolder('Backups/snapshots');
  }


  async openLocalLlmFolder() {
    await openFolder('assets/local_llm');
  }

  async deleteSnapshot(snapshot: SafetySnapshot) {
    const confirmed = await dialogStore.confirm(
      i18n.t.settings.backup.snapshots.deleteConfirm.replace('{name}', snapshot.filename),
      i18n.t.settings.backup.runtime.snapshotDeleteTitle
    );
    if (!confirmed) return;

    try {
      await deleteSafetySnapshot(snapshot.path || snapshot.filename);
      await this.loadSnapshots();
      sow_toast(
        i18n.t.settings.backup.snapshots.deletedToast.replace('{name}', snapshot.filename),
        'Backup',
        'info',
        2500
      );
    } catch (err: any) {
      sow_toast(err?.message || String(err), 'Backup', 'error');
    }
  }

  async startExport() {
    if (this.isExporting || this.isRestoring) return;

    if (!this.selectedKeys.characters) {
      sow_toast(
        i18n.t.settings.backup.runtime.charactersRequired,
        i18n.t.settings.backup.runtime.backupTitle,
        'warning'
      );
      return;
    }

    this.isExporting = true;
    this.exportProgress = 5;
    this.exportStatus = i18n.t.settings.backup.runtime.exportGathering;

    const activeGroups = (Object.keys(this.selectedKeys) as BackupGroupKey[])
      .filter((k) => this.selectedKeys[k]);

    try {
      this.exportProgress = 30;
      this.exportStatus = i18n.t.settings.backup.runtime.exportGathering;
      if (this.selectedKeys.sowlive_projects) {
        try {
          const mirror = await materializeStudioProjects();
          if (mirror.failed > 0) {
            console.warn(`[Backup] ${mirror.failed} SoW Live project(s) could not be mirrored`);
          }
        } catch (e) {
          console.warn('[Backup] SoW Live project mirror failed:', e);
        }
      }
      if (this.selectedKeys.ai_studio) {
        try {
          const mirror = await materializeAiStudioDrafts();
          if (mirror.failed > 0) {
            console.warn('[Backup] AI Studio drafts could not be mirrored');
          }
        } catch (e) {
          console.warn('[Backup] AI Studio mirror failed:', e);
        }
      }
      this.exportProgress = 40;
      this.exportStatus = i18n.t.settings.backup.runtime.exportBuilding;
      await createBackup(this.targetPath, activeGroups);
      await this.loadSnapshots();
    } catch (err: any) {
      this.isExporting = false;
      sow_toast(err?.message || String(err), 'Backup', 'error');
      return;
    }

    this.exportProgress = 100;
    this.exportStatus = i18n.t.settings.backup.runtime.exportSuccessStatus;
    this.isExporting = false;

    sow_toast(
      i18n.t.settings.backup.runtime.exportSavedToast.replace('{path}', this.targetPath),
      i18n.t.settings.backup.runtime.exportCompleteTitle,
      'success',
      4000
    );

    this.targetPath = generateDefaultBackupPath();
  }

  async pickPackFile() {
    if (this.isRestoring) return;

    const filePath = await pickFile({
      title: i18n.t.settings.backup.runtime.chooseRestoreTitle,
      defaultPath: 'Backups',
      filters: [
        { name: 'Soul of Waifu Package (*.sowpack, *.zip)', extensions: ['sowpack', 'zip'] }
      ]
    });

    if (!filePath || !filePath.trim()) return;

    const path = filePath.trim();
    this.selectedPackPath = path;

    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const info = await invoke<{ size_bytes: number; manifest: PackManifest }>('inspect_pack', {
        archivePath: path
      });
      this.packSize = info.size_bytes;
      if (info.manifest?.contents) {
        if (info.manifest.contents['live2d_assets'] && !info.manifest.contents['character_assets']) {
          info.manifest.contents['character_assets'] = true;
        }
      }
      this.packManifest = info.manifest;
      this.packInspectError = null;
      this.isNewerVersion = (info.manifest?.schema_version ?? 1) > 2;
    } catch (err: any) {
      this.packSize = 0;
      this.packManifest = null;
      this.isNewerVersion = false;
      this.packInspectError = err?.message || String(err);
      sow_toast(
        i18n.t.settings.backup.runtime.readPackFailed.replace('{error}', this.packInspectError || ''),
        i18n.t.settings.backup.runtime.backupTitle,
        'error',
        7000
      );
      return;
    }

    sow_toast(
      i18n.t.settings.backup.runtime.packLoaded.replace('{name}', path.split(/[/\\]/).pop() || ''),
      i18n.t.settings.backup.runtime.backupTitle,
      'info',
      2000
    );
  }

  async startRestore() {
    if (!this.selectedPackPath || this.isRestoring) return;

    const b = i18n.t.settings.backup.runtime;

    const confirmed = await dialogStore.confirm(
      b.restoreTitle,
      b.restoreConfirm,
      b.restoreReplace,
      i18n.t.common.dialogCancel,
      true
    );

    if (!confirmed) return;

    this.isRestoring = true;
    this.restoreProgress = 10;
    this.restoreStatus = b.restoreValidating;

    try {
      this.restoreProgress = 30;
      this.restoreStatus = b.restoreValidating;
      try {
        await materializeStudioProjects();
      } catch (e) {
        console.warn('[Backup] Could not stage current SoW Live projects:', e);
      }
      try {
        await materializeAiStudioDrafts();
      } catch (e) {
        console.warn('[Backup] Could not stage current AI Studio drafts:', e);
      }
      this.restoreProgress = 40;
      this.restoreStatus = b.restoreApplying;
      const {settingsStore} = await import('./settings.svelte');
      await settingsStore.flushNow();
      const result = await restoreBackup(this.selectedPackPath);
      await settingsStore.initFromDisk();
      markStudioRestorePending();
      try {
        const restored = await importRestoredStudioProjects();
        if (restored.failed > 0) {
          console.warn(`[Backup] ${restored.failed} SoW Live project(s) could not be imported`);
        }
      } catch (e) {
        console.warn('[Backup] SoW Live project import failed:', e);
      }
      if (this.packManifest?.contents?.['ai_studio']) {
        markAiStudioRestorePending();
        try {
          const restored = await importRestoredAiStudioDrafts();
          if (restored.failed > 0) {
            console.warn('[Backup] AI Studio drafts could not be imported');
          }
        } catch (e) {
          console.warn('[Backup] AI Studio import failed:', e);
        }
      }
      this.restoreProgress = 100;
      this.restoreStatus = b.restoreSuccessStatus;
      this.isRestoring = false;

      const applied = result?.applied ?? 0;
      const relocated = result?.relocated ?? 0;
      const migratedSteps = result?.migrated_steps ?? [];
      const migrationNotes = (result?.migration_notes ?? []).filter((n) => n && !n.startsWith('data already'));
      const legacyLine = relocated > 0 || migratedSteps.length > 0
        ? b.legacyMigrated
          .replace('{relocated}', String(relocated))
          .replace('{steps}', migratedSteps.length > 0 ? migratedSteps.join(', ') : '—')
        : '';
      const notesLine = migrationNotes.length > 0
        ? b.notesLine.replace('{notes}', migrationNotes.join('; '))
        : '';

      const shouldRestart = await dialogStore.confirm(
        b.restoreCompleteTitle,
        b.restoreCompleteText
          .replace('{applied}', String(applied))
          .replace('{legacy}', legacyLine)
          .replace('{notes}', notesLine),
        b.restartNow,
        b.later,
        false
      );

      if (shouldRestart) {
        const err = await relaunchApp();
        if (err) {
          sow_toast(
            b.restartFailed.replace('{error}', err),
            'Soul of Waifu',
            'error',
            8000
          );
        }
      } else {
        sow_toast(
          b.restartManually,
          'Soul of Waifu',
          'error',
          8000
        );
      }
      return;
    } catch (err: any) {
      this.isRestoring = false;
      sow_toast(err?.message || String(err), 'Restore', 'error', 8000);
      return;
    }
  }

  async rollbackSnapshot(snapshot: SafetySnapshot) {
    const b = i18n.t.settings.backup.runtime;
    const confirmed = await dialogStore.confirm(
      b.rollbackTitle,
      b.rollbackConfirm
        .replace('{name}', snapshot.filename)
        .replace('{date}', new Date(snapshot.createdAt).toLocaleString()),
      b.rollbackAction,
      i18n.t.common.dialogCancel,
      true
    );

    if (!confirmed) return;

    try {
      await ipcRollbackSnapshot(snapshot.path || snapshot.filename);
      await this.loadSnapshots();
    } catch (err: any) {
      sow_toast(err?.message || String(err), 'Rollback', 'error');
      return;
    }

    sow_toast(
      b.rollbackDone.replace('{name}', snapshot.filename),
      'Rollback',
      'success',
      3000
    );
  }
}

export const backupStore = new BackupStoreManager();
