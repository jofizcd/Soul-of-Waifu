import { getCurrentWebview } from '@tauri-apps/api/webview';

export const DEFAULT_INTERFACE_ZOOM = 100;
export const INTERFACE_ZOOM_LEVELS: readonly number[] = [80, 90, 100, 110, 125, 150];
const STORAGE_KEY = 'sow_interface_zoom_percent';

function readZoom(): number {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    if (INTERFACE_ZOOM_LEVELS.includes(stored)) return stored;
  } catch {}
  return DEFAULT_INTERFACE_ZOOM;
}

class InterfaceZoomStore {
  percent = $state(readZoom());
  failed = $state(false);
  #applied = DEFAULT_INTERFACE_ZOOM;
  #applying = false;

  set(percent: number): void {
    if (!INTERFACE_ZOOM_LEVELS.includes(percent)) return;
    this.percent = percent;
    this.failed = false;
    void this.apply();
  }

  async apply(): Promise<void> {
    if (this.#applying) return;
    this.#applying = true;
    try {
      while (this.percent !== this.#applied) {
        const next = this.percent;
        try {
          await getCurrentWebview().setZoom(next / 100);
        } catch {
          if (this.percent === next) {
            this.percent = this.#applied;
            this.failed = true;
          }
          continue;
        }
        this.#applied = next;
        try {
          localStorage.setItem(STORAGE_KEY, String(next));
        } catch {}
      }
    } finally {
      this.#applying = false;
    }
  }

  handleShortcut(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.isComposing) return;
    const key = event.key;
    if (!['+', '=', '-', '_', '0'].includes(key) && !['NumpadAdd', 'NumpadSubtract', 'Numpad0'].includes(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    if (key === '0' || event.code === 'Numpad0') {
      this.set(DEFAULT_INTERFACE_ZOOM);
      return;
    }
    const direction = key === '-' || key === '_' || event.code === 'NumpadSubtract' ? -1 : 1;
    const index = INTERFACE_ZOOM_LEVELS.indexOf(this.percent) + direction;
    const next = INTERFACE_ZOOM_LEVELS[index];
    if (next !== undefined) this.set(next);
  }
}

export const interfaceZoom = new InterfaceZoomStore();
