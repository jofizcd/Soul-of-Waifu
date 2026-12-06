import { emit } from '@tauri-apps/api/event';
export const SETTINGS_REQUEST_EVENT = 'sow:settings-request';
export interface SettingsRequest {
  kind: 'tool-state';
  toolId: string;
  enabled: boolean;
}
export async function requestToolState(toolId: string, enabled: boolean): Promise<void> {
  if (!toolId) return;
  try {
    await emit(SETTINGS_REQUEST_EVENT, {
      kind: 'tool-state',
      toolId,
      enabled: enabled !== false,
    } satisfies SettingsRequest);
  } catch (e) {
    console.warn('[settings-bridge] could not ask the main window', e);
  }
}
