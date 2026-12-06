import type { CommonTranslations } from '../i18n/common';
import { i18n } from '../i18n/translations.svelte';

const FEATURE_KEYS: Record<string, keyof CommonTranslations> = {
  foreground_window: 'platformFeatureForeground',
  window_list: 'platformFeatureWindowList',
  idle_time: 'platformFeatureIdle',
  cursor_position: 'platformFeatureCursor',
  global_hotkey: 'platformFeatureHotkey',
  click_through: 'platformFeatureClickThrough',
  uwp: 'platformFeatureUwp',
  window_focus: 'platformFeatureWindowFocus',
  lnk_shortcut: 'platformFeatureShortcut',
};

const OS_LABELS: Record<string, string> = {
  windows: 'Windows',
  win: 'Windows',
  macos: 'macOS',
  darwin: 'macOS',
  linux: 'Linux',
};

export function platformLabel(os: string | undefined | null): string {
  const raw = String(os || '').trim().toLowerCase();
  return OS_LABELS[raw] || (raw ? raw : '…');
}

export function platformUnsupportedMessage(error: unknown): string | null {
  const raw =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : String(error ?? '');
  const match = /PLATFORM_UNSUPPORTED:([a-z_]+)(?::([a-z0-9_]+))?/i.exec(raw);
  if (!match) return null;
  const featureKey = FEATURE_KEYS[match[1].toLowerCase()];
  const common = i18n.t.common;
  const feature = featureKey
    ? String(common[featureKey])
    : match[1].replace(/_/g, ' ');
  const platform = platformLabel(
    match[2] || raw.match(/(?:macos|darwin|linux|windows)\b/i)?.[0],
  );
  return common.platformUnsupported
    .replace('{feature}', feature)
    .replace('{platform}', platform);
}

export function isPlatformUnsupported(error: unknown): boolean {
  const raw =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : String(error ?? '');
  return /PLATFORM_UNSUPPORTED:/i.test(raw);
}
