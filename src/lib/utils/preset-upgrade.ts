import type { SystemPromptPreset } from '../types/contracts';
import { LEGACY_RP_EN_TEMPLATE, LEGACY_RP_RU_TEMPLATE } from './legacy-rp';
import { STANDARD_RP_EN_TEMPLATE, STANDARD_RP_RU_TEMPLATE } from './prompt-engine';

export function upgradePresets(presets: Record<string, SystemPromptPreset>): Record<string, SystemPromptPreset> {
  const res = { ...presets };
  for (const id of ['Standard RP', 'Standart RP', 'preset_rp', 'Standard RP RU', 'Standart RP RU']) {
    const ru = id.endsWith(' RU');
    const preset = res[id];
    const old = preset?.prompt || preset?.content || '';
    const legacy = ru ? LEGACY_RP_RU_TEMPLATE : LEGACY_RP_EN_TEMPLATE;
    if (preset && (preset.templateVersion || old.replace(/\r\n/g, '\n') !== legacy)) continue;
    const prompt = ru ? STANDARD_RP_RU_TEMPLATE : STANDARD_RP_EN_TEMPLATE;
    res[id] = { id, name: id, ...preset, prompt, content: prompt, previousPrompt: old, templateVersion: 2 };
  }
  return res;
}
