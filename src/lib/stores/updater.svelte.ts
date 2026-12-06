import { invoke } from '@tauri-apps/api/core';
import { relaunch } from '@tauri-apps/plugin-process';
import { isTauri } from '../ipc';
import { appLogger } from '../utils/logger';
export type UpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'error'
  | 'unsupported'
  | 'up-to-date';
export interface UpdateInfo {
  currentVersion: string;
  availableVersion: string;
  notes: string;
  date: string;
}
const LAST_CHECK_KEY = 'sow_updater_last_check';
const BACKGROUND_INTERVAL_MS = 24 * 60 * 60 * 1000;
class UpdaterStore {
  state = $state<UpdateState>('idle');
  info = $state<UpdateInfo | null>(null);
  progress = $state(0);
  errorMessage = $state('');
  #pending: unknown = null;
  get busy(): boolean {
    return this.state === 'checking' || this.state === 'downloading';
  }
  async check(silent = false): Promise<void> {
    if (this.busy) return;
    if (!isTauri()) {
      this.state = 'unsupported';
      return;
    }
    this.state = 'checking';
    this.errorMessage = '';
    try {
      const mod = await import('@tauri-apps/plugin-updater');
      const { check } = await mod;
      const update = await check();
      if (!update) {
        this.state = 'up-to-date';
        this.info = null;
        this.#pending = null;
        appLogger.info('updater', 'No update available.');
        return;
      }
      this.#pending = update;
      this.info = {
        currentVersion: update.currentVersion,
        availableVersion: update.version,
        notes: update.body ?? '',
        date: update.date ?? ''
      };
      this.state = 'available';
      this.progress = 0;
      try {
        localStorage.setItem(LAST_CHECK_KEY, String(Date.now()));
      } catch {}
      appLogger.info('updater', `Update available: ${update.version}`);
    } catch (e) {
      this.state = 'error';
      this.errorMessage = e instanceof Error ? e.message : String(e);
      if (silent) {


        appLogger.warn('updater', `Background update check failed: ${this.errorMessage}`);
      } else {
        appLogger.error('updater', `Update check failed: ${this.errorMessage}`);
      }
    }
  }

  async downloadAndInstall(): Promise<void> {
    const update = this.#pending as
      | { downloadAndInstall(onEvent?: (e: { event: string; data?: { contentLength?: number; chunkLength?: number } }) => void): Promise<void> }
      | null;
    if (!update || this.state !== 'available') return;

    this.state = 'downloading';
    this.progress = 0;
    try {
      await update.downloadAndInstall((e) => {
        if (e.event === 'Started') {
          this.progress = 0;
        } else if (e.event === 'Progress' && e.data) {
          const total = e.data.contentLength ?? 0;
          const done = e.data.chunkLength ?? 0;
          this.progress = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
        } else if (e.event === 'Finished') {
          this.progress = 100;
        }
      });
      this.state = 'ready';
      appLogger.info('updater', 'Update staged. Restart to apply.');
    } catch (e) {
      this.state = 'error';
      this.errorMessage = e instanceof Error ? e.message : String(e);
      appLogger.error('updater', `Update install failed: ${this.errorMessage}`);
    }
  }

  async restartNow(): Promise<void> {
    await relaunch();
  }

  reset(): void {
    this.state = 'idle';
    this.info = null;
    this.progress = 0;
    this.errorMessage = '';
    this.#pending = null;
  }


  async backgroundTick(): Promise<void> {
    if (!isTauri()) return;
    let last = 0;
    try {
      last = Number(localStorage.getItem(LAST_CHECK_KEY) ?? 0);
    } catch {
      last = 0;
    }
    if (Date.now() - last < BACKGROUND_INTERVAL_MS) return;
    try {
      await invoke('get_system_status');
    } catch {
      return;
    }
    await this.check(true);
    if (this.state === 'error') {

      this.state = 'idle';
    }
  }
}

export const updater = new UpdaterStore();
