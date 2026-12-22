import type { SystemPromptPreset } from '../types/contracts';
import { V2_RP_EN_TEMPLATE, V2_RP_RU_TEMPLATE, LEGACY_RP_EN_TEMPLATE, LEGACY_RP_RU_TEMPLATE } from './legacy-rp';
import { normalizePromptOrder, STANDARD_RP_EN_TEMPLATE, STANDARD_RP_RU_TEMPLATE } from './prompt-engine';

export function upgradePresets(presets: Record<string, SystemPromptPreset>): Record<string, SystemPromptPreset> {
  const res = { ...presets };
  for (const id of ['Standard RP', 'Standart RP', 'preset_rp', 'Standard RP RU', 'Standart RP RU']) {
    const ru = id.endsWith(' RU');
    const preset = res[id];
    const old = preset?.prompt || preset?.content || '';
    const legacy = ru ? LEGACY_RP_RU_TEMPLATE : LEGACY_RP_EN_TEMPLATE;
    const previous = ru ? V2_RP_RU_TEMPLATE : V2_RP_EN_TEMPLATE;
    if (preset && ((preset.templateVersion ?? 0) >= 3 || ![legacy, previous].includes(old.replace(/\r\n/g, '\n')))) continue;
    const prompt = ru ? STANDARD_RP_RU_TEMPLATE : STANDARD_RP_EN_TEMPLATE;
    res[id] = { id, name: id, ...preset, prompt, content: prompt, previousPrompt: old, templateVersion: 3 };
  }
  for (const [id, preset] of Object.entries(res)) {
    if (!preset) continue;
    const order = normalizePromptOrder(Array.isArray(preset.order) ? preset.order : []).titles;
    res[id] = { ...preset, order };
  }
  return res;
}
