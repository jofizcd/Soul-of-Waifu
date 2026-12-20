import {
  DEFAULT_CHAT_APPEARANCE,
  mergeChatAppearance,
  normalizeChatAppearance,
  type ChatAppearanceSettings,
} from '../utils/chat-appearance';

export type { ChatAppearanceSettings } from '../utils/chat-appearance';
export { DEFAULT_CHAT_APPEARANCE } from '../utils/chat-appearance';

export type SurfaceShadow = 'flat' | 'soft' | 'deep' | 'neon';
export type SurfaceBg =
  | 'aurora' | 'flat' | 'scanlines' | 'grid' | 'noise' | 'vignette'
  | 'snow' | 'petals' | 'rain' | 'starfield'
  | 'embers' | 'fireflies' | 'marine';
export type SurfaceFont = 'inter' | 'mono';
export interface SurfaceStyle {
  blur: number;
  glassAlpha: number;
  uiRadius: number;
  shadow: SurfaceShadow;
  glow: number;
  borderWidth: number;
  font: SurfaceFont;
  bg: SurfaceBg;
}
export interface WindowThemePreset {
  id: string;
  name: string;
  category: 'neutral' | 'cool' | 'purple' | 'nature' | 'special';
  bgPrimary: string;
  bgSecondary: string;
  borderColor: string;
  sidebarAccent: string;
  sidebarHover: string;
  sidebarText: string;
  accent: string;
  accentForeground?: string;
  surface: SurfaceStyle;
}
export interface ChatBubblePreset {
  id: string;
  name: string;
  user: string;
  char: string;
  text: string;
  quote: string;
  italic: string;
}
export const WINDOW_THEMES: WindowThemePreset[] = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    category: 'neutral',
    bgPrimary: '18,18,18',
    bgSecondary: '10,10,10',
    borderColor: '35,35,35',
    sidebarAccent: '#FFFFFF',
    sidebarHover: '#252525',
    sidebarText: '#E0E0E0',
    accent: '#FFFFFF',
    surface: { blur: 6, glassAlpha: 0.94, uiRadius: 10, shadow: 'deep', glow: 0, borderWidth: 1, font: 'inter', bg: 'noise' },
  },
  {
    id: 'nord',
    name: 'Nordic',
    category: 'cool',
    bgPrimary: '46,52,64',
    bgSecondary: '36,41,51',
    borderColor: '59,66,82',
    sidebarAccent: '#88C0D0',
    sidebarHover: '#434C5E',
    sidebarText: '#D8DEE9',
    accent: '#88C0D0',
    surface: { blur: 12, glassAlpha: 0.82, uiRadius: 10, shadow: 'soft', glow: 0, borderWidth: 1, font: 'inter', bg: 'snow' },
  },
  {
    id: 'tokyo_night',
    name: 'Tokyo Night',
    category: 'cool',
    bgPrimary: '26,27,38',
    bgSecondary: '36,40,59',
    borderColor: '65,68,95',
    sidebarAccent: '#7AA2F7',
    sidebarHover: '#2F3549',
    sidebarText: '#C0CAF5',
    accent: '#7AA2F7',
    surface: { blur: 16, glassAlpha: 0.78, uiRadius: 14, shadow: 'soft', glow: 0.1, borderWidth: 1, font: 'inter', bg: 'aurora' },
  },
  {
    id: 'oceanic',
    name: 'Oceanic',
    category: 'cool',
    bgPrimary: '15,23,42',
    bgSecondary: '10,15,30',
    borderColor: '30,41,59',
    sidebarAccent: '#38BDF8',
    sidebarHover: '#1E293B',
    sidebarText: '#E2E8F0',
    accent: '#38BDF8',
    surface: { blur: 18, glassAlpha: 0.8, uiRadius: 16, shadow: 'deep', glow: 0.15, borderWidth: 1, font: 'inter', bg: 'aurora' },
  },
  {
    id: 'rainy_night',
    name: 'Rainy Night',
    category: 'cool',
    bgPrimary: '18,24,38',
    bgSecondary: '10,14,24',
    borderColor: '35,50,75',
    sidebarAccent: '#7DD3FC',
    sidebarHover: '#16202F',
    sidebarText: '#D6E4F0',
    accent: '#7DD3FC',
    surface: { blur: 14, glassAlpha: 0.78, uiRadius: 14, shadow: 'soft', glow: 0.1, borderWidth: 1, font: 'inter', bg: 'rain' },
  },
  {
    id: 'abyss',
    name: 'Abyss',
    category: 'cool',
    bgPrimary: '6,14,16',
    bgSecondary: '2,8,10',
    borderColor: '20,50,55',
    sidebarAccent: '#2DD4BF',
    sidebarHover: '#0A1A18',
    sidebarText: '#C8F0E8',
    accent: '#2DD4BF',
    surface: { blur: 18, glassAlpha: 0.8, uiRadius: 16, shadow: 'deep', glow: 0.2, borderWidth: 1, font: 'inter', bg: 'marine' },
  },
  {
    id: 'synthwave',
    name: 'Synthwave',
    category: 'purple',
    bgPrimary: '36,27,47',
    bgSecondary: '25,18,35',
    borderColor: '60,40,70',
    sidebarAccent: '#F472B6',
    sidebarHover: '#453055',
    sidebarText: '#E9D5FF',
    accent: '#F472B6',
    surface: { blur: 12, glassAlpha: 0.72, uiRadius: 12, shadow: 'neon', glow: 0.8, borderWidth: 1, font: 'inter', bg: 'aurora' },
  },
  {
    id: 'cyberpunk',
    name: 'Cyberpunk',
    category: 'purple',
    bgPrimary: '10,10,18',
    bgSecondary: '20,5,30',
    borderColor: '50,10,80',
    sidebarAccent: '#00FF9F',
    sidebarHover: '#301040',
    sidebarText: '#FF9EBB',
    accent: '#00FF9F',
    surface: { blur: 8, glassAlpha: 0.82, uiRadius: 6, shadow: 'neon', glow: 1, borderWidth: 1, font: 'inter', bg: 'scanlines' },
  },
  {
    id: 'sakura_storm',
    name: 'Sakura Storm',
    category: 'purple',
    bgPrimary: '26,14,22',
    bgSecondary: '16,8,14',
    borderColor: '65,35,55',
    sidebarAccent: '#F9A8D4',
    sidebarHover: '#2E1624',
    sidebarText: '#F5D8E4',
    accent: '#F9A8D4',
    surface: { blur: 14, glassAlpha: 0.78, uiRadius: 16, shadow: 'soft', glow: 0.2, borderWidth: 1, font: 'inter', bg: 'petals' },
  },
  {
    id: 'dracula',
    name: 'Vampire',
    category: 'special',
    bgPrimary: '40,42,54',
    bgSecondary: '28,30,40',
    borderColor: '68,71,90',
    sidebarAccent: '#BD93F9',
    sidebarHover: '#343746',
    sidebarText: '#F8F8F2',
    accent: '#BD93F9',
    surface: { blur: 14, glassAlpha: 0.8, uiRadius: 14, shadow: 'deep', glow: 0.1, borderWidth: 1, font: 'inter', bg: 'aurora' },
  },
  {
    id: 'forest',
    name: 'Forest',
    category: 'nature',
    bgPrimary: '18,28,22',
    bgSecondary: '12,20,15',
    borderColor: '30,50,38',
    sidebarAccent: '#4ADE80',
    sidebarHover: '#142518',
    sidebarText: '#DCFCE7',
    accent: '#4ADE80',
    surface: { blur: 14, glassAlpha: 0.78, uiRadius: 16, shadow: 'soft', glow: 0, borderWidth: 1, font: 'inter', bg: 'fireflies' },
  },
  {
    id: 'amber',
    name: 'Amber',
    category: 'nature',
    bgPrimary: '30,25,20',
    bgSecondary: '22,18,14',
    borderColor: '55,40,30',
    sidebarAccent: '#FBBF24',
    sidebarHover: '#33251A',
    sidebarText: '#FEF3C7',
    accent: '#FBBF24',
    surface: { blur: 12, glassAlpha: 0.8, uiRadius: 14, shadow: 'soft', glow: 0.1, borderWidth: 1, font: 'inter', bg: 'noise' },
  },
  {
    id: 'matrix',
    name: 'Matrix',
    category: 'nature',
    bgPrimary: '5,8,5',
    bgSecondary: '0,0,0',
    borderColor: '0,60,0',
    sidebarAccent: '#00FF41',
    sidebarHover: '#0A1A0A',
    sidebarText: '#C8FFC8',
    accent: '#00FF41',
    surface: { blur: 0, glassAlpha: 1, uiRadius: 3, shadow: 'flat', glow: 0.55, borderWidth: 1, font: 'mono', bg: 'scanlines' },
  },
  {
    id: 'fallout',
    name: 'Fallout Terminal',
    category: 'nature',
    bgPrimary: '12,16,10',
    bgSecondary: '8,12,8',
    borderColor: '60,50,20',
    sidebarAccent: '#FFB000',
    sidebarHover: '#1A1508',
    sidebarText: '#FFE9B8',
    accent: '#FFB000',
    surface: { blur: 0, glassAlpha: 1, uiRadius: 3, shadow: 'flat', glow: 0.35, borderWidth: 1, font: 'mono', bg: 'scanlines' },
  },
  {
    id: 'discord',
    name: 'Discord',
    category: 'cool',
    bgPrimary: '49,51,56',
    bgSecondary: '30,31,34',
    borderColor: '60,63,70',
    sidebarAccent: '#5865F2',
    sidebarHover: '#2B2D31',
    sidebarText: '#DBDEE1',
    accent: '#5865F2',
    accentForeground: '#FFFFFF',
    surface: { blur: 10, glassAlpha: 0.88, uiRadius: 8, shadow: 'flat', glow: 0, borderWidth: 1, font: 'inter', bg: 'flat' },
  },
  {
    id: 'crimson',
    name: 'Crimson Shrine',
    category: 'special',
    bgPrimary: '20,8,8',
    bgSecondary: '12,4,4',
    borderColor: '70,25,25',
    sidebarAccent: '#FF3B30',
    sidebarHover: '#2A0E0E',
    sidebarText: '#F5D5D5',
    accent: '#FF3B30',
    accentForeground: '#1A0505',
    surface: { blur: 14, glassAlpha: 0.82, uiRadius: 14, shadow: 'deep', glow: 0.15, borderWidth: 1, font: 'inter', bg: 'embers' },
  },
  {
    id: 'ember',
    name: 'Ember',
    category: 'special',
    bgPrimary: '20,14,11',
    bgSecondary: '12,8,6',
    borderColor: '60,38,26',
    sidebarAccent: '#FF6B35',
    sidebarHover: '#241210',
    sidebarText: '#F5D9C8',
    accent: '#FF6B35',
    surface: { blur: 14, glassAlpha: 0.82, uiRadius: 12, shadow: 'deep', glow: 0.25, borderWidth: 1, font: 'inter', bg: 'embers' },
  },
  {
    id: 'noel',
    name: 'Noël',
    category: 'special',
    bgPrimary: '18,51,51',
    bgSecondary: '7,21,30',
    borderColor: '156,168,139',
    sidebarAccent: '#FFD18C',
    sidebarHover: '#214641',
    sidebarText: '#F6F2E3',
    accent: '#FFCF86',
    surface: { blur: 16, glassAlpha: 0.79, uiRadius: 16, shadow: 'soft', glow: 0.42, borderWidth: 1, font: 'inter', bg: 'snow' },
  },
  {
    id: 'starfield',
    name: 'Starfield',
    category: 'special',
    bgPrimary: '5,5,12',
    bgSecondary: '2,2,6',
    borderColor: '28,28,48',
    sidebarAccent: '#C4B5FD',
    sidebarHover: '#101018',
    sidebarText: '#E8E6F5',
    accent: '#C4B5FD',
    surface: { blur: 12, glassAlpha: 0.8, uiRadius: 14, shadow: 'soft', glow: 0.25, borderWidth: 1, font: 'inter', bg: 'starfield' },
  },
  {
    id: 'glados',
    name: 'GLaDOS',
    category: 'special',
    bgPrimary: '32,33,36',
    bgSecondary: '22,23,26',
    borderColor: '70,70,78',
    sidebarAccent: '#4FC3F7',
    sidebarHover: '#1E2A33',
    sidebarText: '#E8E8E8',
    accent: '#FF9E1B',
    accentForeground: '#1A1206',
    surface: { blur: 8, glassAlpha: 0.9, uiRadius: 10, shadow: 'soft', glow: 0, borderWidth: 1, font: 'inter', bg: 'flat' },
  },
];
export const CHAT_PRESETS: ChatBubblePreset[] = [
  { id: 'default', name: 'Default', user: '#292929', char: '#222222', text: '#E8E8E8', quote: '#E8A040', italic: '#A0A0A0' },
  { id: 'nord', name: 'Nord', user: '#2E3440', char: '#3B4252', text: '#E5E9F0', quote: '#88C0D0', italic: '#A3BE8C' },
  { id: 'dracula', name: 'Dracula', user: '#282A36', char: '#44475A', text: '#F8F8F2', quote: '#BD93F9', italic: '#FFB86C' },
  { id: 'onedark', name: 'One Dark', user: '#282C34', char: '#21252B', text: '#ABB2BF', quote: '#E5C07B', italic: '#98C379' },
  { id: 'material', name: 'Material', user: '#1D1B20', char: '#2B2930', text: '#E6E1E5', quote: '#D0BCFF', italic: '#9AA0A6' },
  { id: 'sakura', name: 'Sakura', user: '#2A1E24', char: '#35262D', text: '#F7E7E9', quote: '#F4A7B9', italic: '#D9B8C4' },
  { id: 'abyss', name: 'Abyss', user: '#151515', char: '#0F0F0F', text: '#C8C8C8', quote: '#909090', italic: '#787878' },
  { id: 'midnight', name: 'Midnight', user: '#1A1B26', char: '#24283B', text: '#C0CAF5', quote: '#E0AF68', italic: '#9ECE6A' },
  { id: 'emerald', name: 'Emerald', user: '#061006', char: '#0A1A0A', text: '#D0E0D0', quote: '#80C080', italic: '#60A060' },
  { id: 'crimson', name: 'Crimson', user: '#150505', char: '#200A0A', text: '#E0D0D0', quote: '#C06060', italic: '#A04040' },
  { id: 'sepia', name: 'Sepia', user: '#3B2F23', char: '#2E241A', text: '#EDE0C8', quote: '#D9A441', italic: '#A89880' },
  { id: 'ocean', name: 'Ocean Deep', user: '#0B2545', char: '#081A33', text: '#D6E9F8', quote: '#4CC9F0', italic: '#7FA8C9' },
  { id: 'matcha', name: 'Matcha', user: '#1E2B1F', char: '#16211A', text: '#E4EBDD', quote: '#A3C585', italic: '#7D8F6F' },
  { id: 'mono', name: 'Mono', user: '#1A1A1A', char: '#101010', text: '#F2F2F2', quote: '#B5B5B5', italic: '#8A8A8A' }
];
export interface UiAppearanceSettings {
  sidebarAccent: string;
  sidebarHover: string;
  sidebarText: string;
}
export {
  TEXT_COLORS,
  QUOTE_COLORS,
  ITALIC_COLORS,
  UI_ACCENT_COLORS,
  UI_HOVER_COLORS,
  NAV_TEXT_COLORS,
} from '../i18n/theme-labels';
export type { SwatchItem } from '../i18n/theme-labels';
export const DEFAULT_UI_APPEARANCE: UiAppearanceSettings = {
  sidebarAccent: '#FFFFFF',
  sidebarHover: '#252525',
  sidebarText: '#E0E0E0',
};
export const FONT_STACKS: Record<SurfaceFont, string> = {
  inter: `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`,
  mono: `'JetBrains Mono', 'Cascadia Code', Consolas, 'Courier New', monospace`,
};

const NOISE_BG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)' opacity='0.055'/%3E%3C/svg%3E")`;

function bgPatternFor(bg: SurfaceBg): { image: string; size: string; opacity: string } {
  switch (bg) {
    case 'scanlines':
      return {
        image: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.06) 0 1px, transparent 1px 4px)',
        size: 'auto',
        opacity: '0.4',
      };
    case 'grid':
      return {
        image: 'linear-gradient(rgba(255,255,255,0.022) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.022) 1px, transparent 1px)',
        size: '40px 40px',
        opacity: '1',
      };
    case 'noise':
      return { image: NOISE_BG, size: '180px 180px', opacity: '1' };
    case 'vignette':
      return {
        image: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.5) 100%)',
        size: 'auto',
        opacity: '1',
      };
    case 'snow':
    case 'petals':
    case 'rain':
    case 'embers':
    case 'fireflies':
    case 'marine':
      return { image: 'none', size: 'auto', opacity: '0' };
    case 'starfield':
      return { image: NOISE_BG, size: '180px 180px', opacity: '1' };
    case 'flat':
    case 'aurora':
    default:
      return { image: 'none', size: 'auto', opacity: '0' };
  }
}

function shadowFor(shadow: SurfaceShadow): string {
  switch (shadow) {
    case 'flat':
      return 'none';
    case 'deep':
      return '0 24px 60px rgba(0, 0, 0, 0.65)';
    case 'neon':
    case 'soft':
    default:
      return '0 16px 40px rgba(0, 0, 0, 0.5)';
  }
}

class ThemeManager {
  currentThemeId = $state<string>(
    (typeof localStorage !== 'undefined' && localStorage.getItem('sow_window_theme')) || 'obsidian'
  );

  currentChatPresetId = $state<string>(
    (typeof localStorage !== 'undefined' && localStorage.getItem('sow_chat_preset')) || 'default'
  );

  customAccent = $state<string | null>(
    (typeof localStorage !== 'undefined' && localStorage.getItem('sow_custom_accent')) || null
  );

  chatSettings = $state<ChatAppearanceSettings>(
    (() => {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem('sow_chat_appearance');
        if (raw) {
          try {
            return normalizeChatAppearance(JSON.parse(raw));
          } catch {
            console.warn('[theme] could not parse chat appearance, using defaults');
          }
        }
      }
      return normalizeChatAppearance(null);
    })()
  );

  uiSettings = $state<UiAppearanceSettings>(
    (() => {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem('sow_ui_appearance');
        if (raw) {
          try {
            return { ...DEFAULT_UI_APPEARANCE, ...JSON.parse(raw) };
          } catch {
            console.warn('[theme] could not parse UI appearance, using defaults');
          }
        }
      }
      return { ...DEFAULT_UI_APPEARANCE };
    })()
  );

  surfaceOverrides = $state<Partial<SurfaceStyle>>(
    (() => {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem('sow_surface_style');
        if (raw) {
          try {
            return JSON.parse(raw) as Partial<SurfaceStyle>;
          } catch {}
        }
      }
      return {};
    })()
  );

  currentWindowTheme = $derived<WindowThemePreset>((() => {
    const base = WINDOW_THEMES.find(t => t.id === this.currentThemeId)
      || WINDOW_THEMES.find(t => t.id === 'obsidian')
      || WINDOW_THEMES[0];
    return { ...base, surface: { ...base.surface, ...this.surfaceOverrides } };
  })());

  get currentTheme(): WindowThemePreset {
    return this.currentWindowTheme;
  }

  constructor() {
    if (typeof window !== 'undefined') {
      if (!WINDOW_THEMES.some(t => t.id === this.currentThemeId)) {
        this.currentThemeId = 'obsidian';
        try {
          localStorage.setItem('sow_window_theme', 'obsidian');
        } catch {}
      }
      this.applyTheme();
    }
  }

  setWindowTheme(id: string) {
    const preset = WINDOW_THEMES.find(t => t.id === id);
    if (!preset) return;
    this.currentThemeId = id;
    this.uiSettings.sidebarAccent = preset.sidebarAccent;
    this.uiSettings.sidebarHover = preset.sidebarHover;
    this.uiSettings.sidebarText = preset.sidebarText;
    this.customAccent = null;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('sow_window_theme', id);
      localStorage.setItem('sow_ui_appearance', JSON.stringify(this.uiSettings));
      localStorage.removeItem('sow_custom_accent');
    }
    this.applyTheme();
  }

  setChatPreset(id: string) {
    const preset = CHAT_PRESETS.find(p => p.id === id);
    if (!preset) return;
    this.currentChatPresetId = id;
    this.chatSettings = mergeChatAppearance(this.chatSettings, {
      userBubbleColor: preset.user,
      charBubbleColor: preset.char,
      textColor: preset.text,
      quoteColor: preset.quote,
      italicColor: preset.italic,
    });
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('sow_chat_preset', id);
      localStorage.setItem('sow_chat_appearance', JSON.stringify(this.chatSettings));
    }
    this.applyTheme();
  }

  updateChatSettings(partial: Partial<ChatAppearanceSettings>) {
    this.chatSettings = mergeChatAppearance(this.chatSettings, partial);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('sow_chat_appearance', JSON.stringify(this.chatSettings));
    }
    this.applyTheme();
  }

  updateUiSettings(partial: Partial<UiAppearanceSettings>) {
    Object.assign(this.uiSettings, partial);
    if (partial.sidebarAccent) {
      this.customAccent = partial.sidebarAccent;
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('sow_ui_appearance', JSON.stringify(this.uiSettings));
      if (this.customAccent) {
        localStorage.setItem('sow_custom_accent', this.customAccent);
      }
    }
    this.applyTheme();
  }

  updateSurface(partial: Partial<SurfaceStyle>) {
    this.surfaceOverrides = { ...this.surfaceOverrides, ...partial };
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('sow_surface_style', JSON.stringify(this.surfaceOverrides));
    }
    this.applyTheme();
  }

  resetSurface() {
    this.surfaceOverrides = {};
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('sow_surface_style');
    }
    this.applyTheme();
  }

  resetChatSettings() {
    this.chatSettings = normalizeChatAppearance(null);
    this.currentChatPresetId = 'default';
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('sow_chat_preset', 'default');
      localStorage.setItem('sow_chat_appearance', JSON.stringify(this.chatSettings));
    }
    this.applyTheme();
  }

  saveSettings() {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('sow_window_theme', this.currentThemeId);
      localStorage.setItem('sow_chat_preset', this.currentChatPresetId);
      localStorage.setItem('sow_chat_appearance', JSON.stringify(this.chatSettings));
      localStorage.setItem('sow_ui_appearance', JSON.stringify(this.uiSettings));
      if (this.customAccent) {
        localStorage.setItem('sow_custom_accent', this.customAccent);
      }
    }
  }

  applyTheme() {
    if (typeof document === 'undefined') return;

    const wt = this.currentWindowTheme;
    const cs = normalizeChatAppearance(this.chatSettings);
    const us = this.uiSettings;
    const surface = wt.surface;

    const accent = this.customAccent || wt.accent;
    const sidebarAccent = us.sidebarAccent || wt.sidebarAccent;

    const [r1, g1, b1] = wt.bgPrimary.split(',').map(n => parseInt(n.trim(), 10));
    const [r2, g2, b2] = wt.bgSecondary.split(',').map(n => parseInt(n.trim(), 10));
    const [rb, gb, bb] = wt.borderColor.split(',').map(n => parseInt(n.trim(), 10));

    const root = document.documentElement;
    const alpha = surface.glassAlpha;

    root.style.setProperty('--bg-base', `rgb(${r2}, ${g2}, ${b2})`);
    root.style.setProperty('--bg-primary', `rgb(${r1}, ${g1}, ${b1})`);
    root.style.setProperty('--bg-secondary', `rgb(${r2}, ${g2}, ${b2})`);
    root.dataset.windowTheme = wt.id;
    if (wt.id === 'noel' && surface.bg !== 'flat') {
      root.style.setProperty('--bg-gradient', [
        'radial-gradient(ellipse at 82% 94%, #ac47422e, transparent 39%)',
        'radial-gradient(ellipse at 20% 5%, #45bd9026, transparent 49%)',
        'radial-gradient(ellipse at 75% -18%, #ddab5738, transparent 42%)',
        'linear-gradient(155deg, #102d31, #0b2129 48%, #091720)'
      ].join(','));
    } else if (surface.bg === 'flat') {
      root.style.setProperty('--bg-gradient', `linear-gradient(to bottom, rgb(${r1}, ${g1}, ${b1}), rgb(${r2}, ${g2}, ${b2}))`);
    } else {
      root.style.setProperty('--bg-gradient', `
      radial-gradient(1200px 600px at 15% -10%, ${this.hexToRgba(accent, 0.12)}, transparent 60%),
      radial-gradient(900px 600px at 85% 10%, rgba(${r1}, ${g1}, ${b1}, 0.6), transparent 70%),
      linear-gradient(to bottom, rgb(${r1}, ${g1}, ${b1}), rgb(${r2}, ${g2}, ${b2}))
    `);
    }

    root.style.setProperty('--surface-glass', `rgba(${r1}, ${g1}, ${b1}, ${alpha})`);
    root.style.setProperty('--surface-glass-card', `rgba(${r2}, ${g2}, ${b2}, ${Math.min(1, alpha)})`);
    root.style.setProperty('--surface-glass-hover', `rgba(${Math.min(255, r1 + 15)}, ${Math.min(255, g1 + 15)}, ${Math.min(255, b1 + 15)}, ${Math.min(1, alpha + 0.1)})`);
    root.style.setProperty('--surface-glass-active', `rgba(${Math.min(255, r1 + 25)}, ${Math.min(255, g1 + 25)}, ${Math.min(255, b1 + 25)}, ${Math.min(1, alpha + 0.15)})`);

    root.style.setProperty('--glass-blur', surface.blur <= 0 ? 'none' : `blur(${surface.blur}px)`);
    root.style.setProperty('--ui-radius', `${surface.uiRadius}px`);
    root.style.setProperty('--ui-radius-sm', `${Math.max(2, Math.round(surface.uiRadius * 0.6))}px`);
    root.style.setProperty('--glass-shadow', shadowFor(surface.shadow));
    root.style.setProperty('--border-width', `${surface.borderWidth}px`);
    root.style.setProperty('--font-ui', FONT_STACKS[surface.font]);
    const pattern = bgPatternFor(surface.bg);
    root.style.setProperty('--bg-pattern', pattern.image);
    root.style.setProperty('--bg-pattern-size', pattern.size);
    root.style.setProperty('--bg-pattern-opacity', pattern.opacity);
    root.dataset.shadow = surface.shadow;
    root.dataset.bg = surface.bg;
    root.dataset.font = surface.font;

    root.style.setProperty('--sidebar-bg', `rgba(${r2}, ${g2}, ${b2}, ${Math.min(1, alpha + 0.1)})`);
    root.style.setProperty('--sidebar-accent', sidebarAccent);
    root.style.setProperty('--sidebar-hover', us.sidebarHover || wt.sidebarHover);
    root.style.setProperty('--sidebar-text', us.sidebarText || wt.sidebarText);

    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-bright', this.lighten(accent, 0.35));
    root.style.setProperty('--accent-soft', this.hexToRgba(accent, 0.15));
    root.style.setProperty('--accent-glow', this.hexToRgba(accent, 0.35 * surface.glow));
    root.style.setProperty('--glow-shadow', `0 0 18px ${this.hexToRgba(accent, 0.45 * surface.glow)}`);
    root.style.setProperty('--accent-foreground', wt.accentForeground || this.pickForeground(accent));

    root.style.setProperty('--glass-border', `rgba(${rb}, ${gb}, ${bb}, 0.25)`);
    root.style.setProperty('--glass-border-hover', this.hexToRgba(accent, 0.45));
    root.style.setProperty('--glass-border-strong', `rgba(${rb}, ${gb}, ${bb}, 0.5)`);

    root.style.setProperty('--bubble-user', cs.userBubbleColor);
    root.style.setProperty('--bubble-char', cs.charBubbleColor);
    root.style.setProperty('--bubble-text', cs.textColor);
    root.style.setProperty('--quote-color', cs.quoteColor);
    root.style.setProperty('--italic-color', cs.italicColor);

    root.style.setProperty('--bubble-radius', `${cs.borderRadius}px`);
    root.style.setProperty('--bubble-max-width', `${cs.maxWidth}px`);
    root.style.setProperty('--bubble-font-size', `${cs.fontSize}px`);
    root.style.setProperty('--bubble-user-bg', this.hexToRgba(cs.userBubbleColor, cs.bubbleOpacity / 100));
    root.style.setProperty('--bubble-char-bg', this.hexToRgba(cs.charBubbleColor, cs.bubbleOpacity / 100));
  }

  hexToRgba(hex: string, alpha: number): string {
    const cleanHex = hex.replace('#', '');
    let r = 255, g = 255, b = 255;
    if (cleanHex.length === 3) {
      r = parseInt(cleanHex[0] + cleanHex[0], 16);
      g = parseInt(cleanHex[1] + cleanHex[1], 16);
      b = parseInt(cleanHex[2] + cleanHex[2], 16);
    } else if (cleanHex.length === 6) {
      r = parseInt(cleanHex.substring(0, 2), 16);
      g = parseInt(cleanHex.substring(2, 4), 16);
      b = parseInt(cleanHex.substring(4, 6), 16);
    }
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  lighten(hex: string, amount = 0.35): string {
    const { r, g, b } = this.hexToRgb(hex);
    const mix = (c: number) => Math.round(c + (255 - c) * amount);
    return `#${[mix(r), mix(g), mix(b)].map(c => c.toString(16).padStart(2, '0')).join('')}`;
  }

  pickForeground(hex: string): string {
    const { r, g, b } = this.hexToRgb(hex);
    const srgb = [r, g, b].map((c) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    const luminance = 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
    const contrastWhite = 1.05 / (luminance + 0.05);
    const contrastBlack = (luminance + 0.05) / 0.05;
    return contrastBlack >= contrastWhite ? '#070d14' : '#FFFFFF';
  }

  private hexToRgb(hex: string): { r: number; g: number; b: number } {
    const cleanHex = hex.replace('#', '');
    if (cleanHex.length === 3) {
      return {
        r: parseInt(cleanHex[0] + cleanHex[0], 16),
        g: parseInt(cleanHex[1] + cleanHex[1], 16),
        b: parseInt(cleanHex[2] + cleanHex[2], 16),
      };
    }
    return {
      r: parseInt(cleanHex.substring(0, 2), 16) || 0,
      g: parseInt(cleanHex.substring(2, 4), 16) || 0,
      b: parseInt(cleanHex.substring(4, 6), 16) || 0,
    };
  }
}

export const theme = new ThemeManager();
