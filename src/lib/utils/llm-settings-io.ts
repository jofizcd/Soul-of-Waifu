export type LlmDiskKind = 'number' | 'string' | 'boolean';
export const LLM_DISK_FIELDS: Array<[string, string, LlmDiskKind]> = [
  ['temperature', 'temperature', 'number'],
  ['top_p', 'topP', 'number'],
  ['max_tokens', 'maxTokens', 'number'],
  ['frequency_penalty', 'frequencyPenalty', 'number'],
  ['presence_penalty', 'presencePenalty', 'number'],
  ['context_size', 'contextSize', 'number'],
  ['reasoning_effort', 'reasoningEffort', 'string'],
  ['reasoning_mode', 'enableReasoningMode', 'boolean'],
  ['server_endpoint', 'serverEndpoint', 'string'],
  ['auto_start_local', 'autoStartLocal', 'boolean'],
  ['compute_device', 'computeDevice', 'string'],
  ['gpu_backend', 'gpuBackend', 'string'],
  ['cuda_variant', 'cudaVariant', 'string'],
  ['kv_cache_type', 'kvCacheType', 'string'],
  ['mlock_status', 'enableMlock', 'boolean'],
  ['flash_attention_status', 'enableFlashAttention', 'boolean'],
  ['gpu_layers', 'gpuLayers', 'number'],
  ['main_gpu', 'mainGpu', 'number'],
  ['tensor_split', 'tensorSplit', 'string'],
  ['cpu_moe_layers', 'cpuMoeLayers', 'number'],
  ['llm_batch_size', 'promptBatchSize', 'number'],
  ['cpu_threads', 'cpuThreads', 'number'],
  ['custom_args', 'customArgs', 'string'],
  ['chat_template', 'chatTemplate', 'string'],
  ['stop_strings', 'stopStrings', 'string'],
  ['draft_enabled', 'draftEnabled', 'boolean'],
  ['draft_file', 'draftFile', 'string'],
  ['draft_max', 'draftMax', 'number'],
  ['mmproj_enabled', 'mmprojEnabled', 'boolean'],
  ['mmproj_file', 'mmprojFile', 'string'],
  ['adv_sampling', 'enableAdvancedSampling', 'boolean'],
  ['min_p', 'minP', 'number'],
  ['dyn_temp_min', 'dynamicTempMin', 'number'],
  ['dyn_temp_max', 'dynamicTempMax', 'number'],
  ['xtc_probability', 'xtcProbability', 'number'],
  ['xtc_threshold', 'xtcThreshold', 'number'],
  ['dry_multiplier', 'dryMultiplier', 'number'],
  ['dry_base', 'dryBase', 'number'],
  ['dry_allowed_length', 'dryAllowedLength', 'number'],
  ['llm_preset', 'activePreset', 'string'],
];
function coerce(kind: LlmDiskKind, value: unknown): number | string | boolean | undefined {
  if (value === undefined || value === null) return undefined;
  if (kind === 'number') {
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? n : undefined;
  }
  if (kind === 'boolean') {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') {
      const low = value.trim().toLowerCase();
      if (['1', 'true', 'yes', 'on'].includes(low)) return true;
      if (['0', 'false', 'no', 'off', ''].includes(low)) return false;
      return undefined;
    }
    return undefined;
  }
  return String(value);
}
export function serializeLocalLlmForDisk(llm: Record<string, any>): Record<string, number | string | boolean> {
  const out: Record<string, number | string | boolean> = {};
  for (const [diskKey, prop, kind] of LLM_DISK_FIELDS) {
    const v = coerce(kind, llm?.[prop]);
    if (v !== undefined) out[diskKey] = v;
  }
  return out;
}
export function applyLocalLlmFromDisk<T extends Record<string, any>>(llm: T, ms: Record<string, any>): { llm: T; applied: number } {
  if (!ms || typeof ms !== 'object') return { llm, applied: 0 };
  let applied = 0;
  for (const [diskKey, prop, kind] of LLM_DISK_FIELDS) {
    if (!(diskKey in ms)) continue;
    const v = coerce(kind, (ms as Record<string, any>)[diskKey]);
    if (v !== undefined) {
      (llm as Record<string, any>)[prop] = v;
      applied++;
    }
  }
  return { llm, applied };
}
