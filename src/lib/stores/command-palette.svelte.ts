function readIds(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : [];
  } catch {
    return [];
  }
}

const recentKey = 'sow_palette_recent_v1';
const pinnedKey = 'sow_palette_pinned_v1';


class CommandPaletteStore {
  open = $state(false);
  recent = $state(readIds(recentKey).slice(0, 6));
  pinned = $state(readIds(pinnedKey));

  visit(id: string) {
    if (this.recent[0] === id) return;
    this.recent = [id, ...this.recent.filter((item) => item !== id)].slice(0, 6);
    try { localStorage.setItem(recentKey, JSON.stringify(this.recent)); } catch {}
  }

  togglePin(id: string) {
    this.pinned = this.pinned.includes(id)
      ? this.pinned.filter((item) => item !== id)
      : [...this.pinned, id];
    try { localStorage.setItem(pinnedKey, JSON.stringify(this.pinned)); } catch {}
  }

  show() {
    this.open = true;
  }

  hide() {
    this.open = false;
  }

  toggle() {
    this.open = !this.open;
  }
}

export const commandPalette = new CommandPaletteStore();
