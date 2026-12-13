export interface ImageGenSettings {
  enabled: boolean;
  provider: 'Automatic1111' | 'ComfyUI' | string;
  automatic1111ApiUrl: string;
  comfyUiApiUrl: string;
  reviewPrompt:boolean;
  autoGenerateAfterReply: boolean;
  checkpoint: string;
  workflowPath: string;
  apiKey: string;
  prefixPrompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  steps: number;
  sampler: string;
  cfgScale: number;
}
export const DEFAULT_A1111_IMAGE_API_URL = 'http://127.0.0.1:7860/';
export const DEFAULT_COMFYUI_IMAGE_API_URL = 'http://127.0.0.1:8188/';
const LEGACY_A1111_DEFAULT_URL = 'http://127.0.0.1:8188';
export function normalizeImageProvider(value: unknown): 'Automatic1111' | 'ComfyUI' | null {
  const norm = String(value ?? '').replace(/[^a-z0-9]/gi, '').toLowerCase();
  if (['automatic1111', 'a1111', 'sdwebui', 'forge', 'webui'].includes(norm)) return 'Automatic1111';
  if (['comfyui', 'comfy'].includes(norm)) return 'ComfyUI';
  return null;
}
export const DEFAULT_IMAGEGEN_SETTINGS: ImageGenSettings = {
  enabled: false,
  provider: 'Automatic1111',
  automatic1111ApiUrl: DEFAULT_A1111_IMAGE_API_URL,
  comfyUiApiUrl: DEFAULT_COMFYUI_IMAGE_API_URL,
  reviewPrompt:false,
  autoGenerateAfterReply: false,
  checkpoint: '',
  workflowPath: '',
  apiKey: '',
  prefixPrompt: 'masterpiece, best quality, vivid colors',
  negativePrompt: 'worst quality, low quality, bad anatomy, blurry',
  width: 512,
  height: 768,
  steps: 20,
  sampler: 'Euler a',
  cfgScale: 7,
};
function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}
export function normalizeImageGenSettings(
  value: unknown,
  fallback: ImageGenSettings = DEFAULT_IMAGEGEN_SETTINGS,
): ImageGenSettings {
  const source = asRecord(value);
  const provider = normalizeImageProvider(
    stringValue(source.provider) || stringValue(source.image_provider),
  ) ?? fallback.provider;
  const {
    apiUrl: _legacyCamelUrl,
    image_api_url: _legacyDiskUrl,
    image_a1111_api_url: _diskA1111Url,
    image_comfyui_api_url: _diskComfyUrl,
    image_auto_generate_after_reply: _diskAutoGenerate,
    image_gen_enabled: _diskEnabled,
    image_provider: _diskProvider,
    image_checkpoint: _diskCheckpoint,
    comfyui_custom_workflow_path: _diskWorkflowPath,
    image_api_key: _diskApiKey,
    image_prefix_prompt: _diskPrefix,
    image_negative_prompt: _diskNegative,
    image_width: _diskWidth,
    image_height: _diskHeight,
    image_steps: _diskSteps,
    ...rest
  } = source;
  const oldUrl = stringValue(source.apiUrl ?? source.image_api_url);
  const explicitA1111Url = stringValue(source.automatic1111ApiUrl ?? source.image_a1111_api_url);
  const explicitComfyUrl = stringValue(source.comfyUiApiUrl ?? source.image_comfyui_api_url);
  let automatic1111ApiUrl = explicitA1111Url ?? fallback.automatic1111ApiUrl;
  let comfyUiApiUrl = explicitComfyUrl ?? fallback.comfyUiApiUrl;
  if (oldUrl !== undefined) {
    if (provider === 'ComfyUI') {
      if (explicitComfyUrl === undefined) comfyUiApiUrl = oldUrl;
    } else if (explicitA1111Url === undefined) {
      const normalizedLegacy = oldUrl.trim().replace(/\/+$/, '');
      automatic1111ApiUrl = normalizedLegacy === LEGACY_A1111_DEFAULT_URL
        ? DEFAULT_A1111_IMAGE_API_URL
        : oldUrl;
    }
  }
  const autoGenerateValue = source.autoGenerateAfterReply ?? source.image_auto_generate_after_reply;
  const enabledValue = source.enabled ?? source.image_gen_enabled;
  const mappedRest = {
    ...rest,
    ...(stringValue(source.checkpoint ?? source.image_checkpoint) !== undefined
      ? { checkpoint: source.checkpoint ?? source.image_checkpoint }
      : {}),
    ...(stringValue(source.workflowPath ?? source.comfyui_custom_workflow_path) !== undefined
      ? { workflowPath: source.workflowPath ?? source.comfyui_custom_workflow_path }
      : {}),
    ...(stringValue(source.apiKey ?? source.image_api_key) !== undefined
      ? { apiKey: source.apiKey ?? source.image_api_key }
      : {}),
    ...(stringValue(source.prefixPrompt ?? source.image_prefix_prompt) !== undefined
      ? { prefixPrompt: source.prefixPrompt ?? source.image_prefix_prompt }
      : {}),
    ...(stringValue(source.negativePrompt ?? source.image_negative_prompt) !== undefined
      ? { negativePrompt: source.negativePrompt ?? source.image_negative_prompt }
      : {}),
    ...(typeof (source.width ?? source.image_width) === 'number'
      ? { width: source.width ?? source.image_width }
      : {}),
    ...(typeof (source.height ?? source.image_height) === 'number'
      ? { height: source.height ?? source.image_height }
      : {}),
    ...(typeof (source.steps ?? source.image_steps) === 'number'
      ? { steps: source.steps ?? source.image_steps }
      : {}),
    ...(stringValue(source.sampler ?? source.image_sampler) !== undefined
      ? { sampler: source.sampler ?? source.image_sampler }
      : {}),
    ...(typeof (source.cfgScale ?? source.image_cfg_scale) === 'number'
      ? { cfgScale: source.cfgScale ?? source.image_cfg_scale }
      : {}),
  };
  return {
    ...fallback,
    ...mappedRest,
    provider,
    automatic1111ApiUrl,
    comfyUiApiUrl,
    reviewPrompt: (source.reviewPrompt ?? source.image_review_prompt) === true,
    autoGenerateAfterReply: typeof autoGenerateValue === 'boolean'
      ? autoGenerateValue
      : fallback.autoGenerateAfterReply,
    enabled: typeof enabledValue === 'boolean' ? enabledValue : fallback.enabled,
  } as ImageGenSettings;
}
export function imageApiUrlForProvider(settings: ImageGenSettings): string {
  return normalizeImageProvider(settings.provider) === 'ComfyUI'
    ? settings.comfyUiApiUrl
    : settings.automatic1111ApiUrl;
}
