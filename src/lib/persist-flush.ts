import { flushUiKv } from './native-store';
import { settingsStore } from './stores/settings.svelte';
import { isMainWindow } from './window-role';
const FLUSH_TIMEOUT_MS = 3000;
export async function flushAllToDisk(): Promise<void> {
  const stageFlush = import('./stores/stage.svelte')
    .then(({ stageStore }) => stageStore.flushSession())
    .catch(() => undefined);
  await Promise.allSettled([settingsStore.flushNow(), flushUiKv(), stageFlush]);
}
export async function installCloseFlush(): Promise<void> {
  if (!isMainWindow()) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    const win = getCurrentWindow();
    let closing = false;
    await win.onCloseRequested(async (event) => {
      if (closing) return;
      event.preventDefault();
      closing = true;
      try {
        await Promise.race([
          flushAllToDisk(),
          new Promise((resolve) => setTimeout(resolve, FLUSH_TIMEOUT_MS)),
        ]);
      } catch (e) {
        console.warn('[persist] flush before close failed', e);
      }
      try {
        await win.destroy();
      } catch {
        try {
          await win.close();
        } catch {}
      }
    });
  } catch (e) {
    console.warn('[persist] could not install the close flush', e);
  }
}
