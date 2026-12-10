import { untrack } from 'svelte';
import { ttsStore } from './tts.svelte';
import { settingsStore } from './settings.svelte';
import { updateDiscordRpc } from '../ipc';
export type NavTab =
  | 'hub'
  | 'gateway'
  | 'models'
  | 'create'
  | 'chat'
  | 'lounge'
  | 'stage'
  | 'lorebooks'
  | 'settings'
  | 'companion';
export function syncDiscordRpcForTab(tab: NavTab, subMode?: string) {
  if (!untrack(() => settingsStore.system.discordRpcEnabled)) return;
  try {
    const modeKey = subMode || tab;
    const tabDetails: Record<string, { state: string; details: string }> = {
      hub: { state: 'Browsing Character Collection', details: 'Main Hub' },
      gateway: { state: 'Exploring Community Creations', details: 'Soul Hub' },
      models: { state: 'Browsing local models', details: 'Models Hub' },
      create: { state: 'Crafting RP Content', details: 'Workshop' },
      aistudio: { state: 'AI Character Synthesis', details: 'RP AI Studio' },
      character: { state: 'Authoring Character Profile', details: 'Character Editor' },
      personas: { state: 'Customizing User Persona', details: 'User Personas' },
      prompts: { state: 'Refining System Prompts', details: 'Prompt Presets' },
      lorebooks: { state: 'Writing World Codex', details: 'World Lorebooks' },
      imagegen: { state: 'Configuring Image Generation', details: 'Image Studio' },
      discord: { state: 'Configuring Discord Gateway', details: 'Discord Gateway' },
      chat: { state: 'In Roleplay', details: 'Single Chat' },
      lounge: { state: 'In Soul Lounge', details: 'Group Chat' },
      stage: { state: 'Playing TTRPG Story', details: 'Soul Stage' },
      settings: { state: 'Configuring Application', details: 'Settings' },
      companion: { state: 'Desktop Companion Active', details: 'Soul Companion' },
      sowlive: { state: 'Rigging 2.5D Avatar', details: 'SoW Live Editor' },
      voice: { state: 'Voice Call in Progress', details: 'Soul of Waifu System' },
      call: { state: 'Voice Call in Progress', details: 'Soul of Waifu System' },
      system: { state: 'Voice Call in Progress', details: 'Soul of Waifu System' },
    };
    const info = tabDetails[modeKey] || { state: 'Browsing Character Collection', details: 'Main Hub' };
    void updateDiscordRpc(info.state, info.details, undefined, modeKey);
  } catch {}
}
export type SidebarMode = 'full' | 'mini' | 'hidden';
const SIDEBAR_MODE_KEY = 'sow_sidebar_mode_v3';
function loadSidebarMode(): SidebarMode {
  try {
    if (typeof localStorage !== 'undefined') {
      const v = localStorage.getItem(SIDEBAR_MODE_KEY);
      if (v === 'full' || v === 'mini' || v === 'hidden') return v;
    }
  } catch {}
  return 'full';
}
class NavigationManager {
  activeTab = $state<NavTab>('hub');
  pendingCharacterEdit = $state<string | null>(null);
  pendingLorebookEdit = $state<string | null>(null);
  pendingPersonasEdit = $state(false);
  pendingCreatorView = $state<string | null>(null);
  pendingSoWLiveTab = $state<'studio' | 'player' | 'gallery' | null>(null);
  pendingSettingsTab = $state<string | null>(null);
  pendingAppearanceTab = $state<string | null>(null);
  sidebarMode = $state<SidebarMode>(loadSidebarMode());
  sidebarOverride = $state<SidebarMode | null>(null);
  get effectiveSidebarMode(): SidebarMode {
    return this.sidebarOverride ?? this.sidebarMode;
  }
  private lastExpanded: 'full' | 'mini' = 'full';
  setTab(tab: NavTab) {
    if (tab !== this.activeTab) {
      try {
        void ttsStore.stop();
      } catch {}
      this.activeTab = tab;
      syncDiscordRpcForTab(tab);
    }
  }
  openCharacterEditor(name?: string | null) {
    this.pendingCharacterEdit = name?.trim() ? name.trim() : null;
    if (this.activeTab !== 'create') {
      try {
        void ttsStore.stop();
      } catch {}
      this.activeTab = 'create';
    }
  }
  openLorebookEditor(name?: string | null) {
    this.pendingLorebookEdit = name?.trim() ? name.trim() : null;
    if (this.activeTab !== 'create') {
      try {
        void ttsStore.stop();
      } catch {}
      this.activeTab = 'create';
    }
  }
  openPersonasEditor() {
    this.pendingPersonasEdit = true;
    if (this.activeTab !== 'create') {
      try {
        void ttsStore.stop();
      } catch {}
      this.activeTab = 'create';
    }
  }
  openCreatorView(view: string) {
    this.pendingCreatorView = view;
    if (this.activeTab !== 'create') {
      try {
        void ttsStore.stop();
      } catch {}
      this.activeTab = 'create';
    }
  }
  openSoWLiveTab(tab: 'studio' | 'player' | 'gallery') {
    this.pendingSoWLiveTab = tab;
    this.openCreatorView('sowlive');
  }
  openSettings(tab?: string | null) {
    this.pendingSettingsTab = tab?.trim() ? tab.trim() : null;
    if (this.activeTab !== 'settings') {
      try {
        void ttsStore.stop();
      } catch {}
      this.activeTab = 'settings';
    }
  }
  private persistSidebar() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SIDEBAR_MODE_KEY, this.sidebarMode);
      }
    } catch {}
  }
  setSidebarMode(mode: SidebarMode) {
    if (mode !== 'hidden') this.lastExpanded = mode;
    this.sidebarMode = mode;
    this.persistSidebar();
  }
  setSidebarOverride(mode: SidebarMode | null) {
    this.sidebarOverride = mode;
  }
  cycleSidebar() {
    const next: SidebarMode =
      this.sidebarMode === 'full' ? 'mini' : this.sidebarMode === 'mini' ? 'hidden' : 'full';
    this.setSidebarMode(next);
  }
  toggleSidebar() {
    this.setSidebarMode(this.sidebarMode === 'hidden' ? this.lastExpanded : 'hidden');
  }
}
export const nav = new NavigationManager();
