import { generateImage, type GenerateImageOptions } from '../ipc';
import { settingsStore } from './settings.svelte';
import { i18n } from '../i18n/translations.svelte';
import type { ImageGenResponse } from '../types/contracts';
import { imageApiUrlForProvider } from '../utils/imagegen-settings';
export const SUPPORTED_IMAGE_PROVIDERS = ['Automatic1111', 'ComfyUI'] as const;
export type SupportedImageProvider = (typeof SUPPORTED_IMAGE_PROVIDERS)[number];
export function isSupportedImageProvider(name: string | undefined | null): name is SupportedImageProvider {
  if (!name) return false;
  const norm = name.replace(/[^a-z0-9]/gi, '').toLowerCase();
  return SUPPORTED_IMAGE_PROVIDERS.some(
    (p) => p.replace(/[^a-z0-9]/gi, '').toLowerCase() === norm,
  );
}
export interface GenerateForCharacterOptions extends GenerateImageOptions {
  characterName: string;
  messageId?: string;
  onError?: (message: string) => void;
}
type InternalGenerateOptions = GenerateImageOptions & { fromPipeline?: boolean };
class ImageStore {
  isGenerating = $state<boolean>(false);
  isPreparingPrompt = $state<boolean>(false);
  lastGeneratedPath = $state<string | null>(null);
  lastPrompt = $state<string | null>(null);
  lastPromptRequest = $state<{ system: string; user: string } | null>(null);
  lastProvider = $state<string | null>(null);
  lastSeed = $state<number | null>(null);
  error = $state<string | null>(null);
  private idleWaiters: Array<() => void> = [];
  private backendIdleWaiters: Array<() => void> = [];
  private pipelineQueue: Promise<void> = Promise.resolve();
  private pipelineBusy = false;
  private optionsFromSettings(overrides: InternalGenerateOptions): GenerateImageOptions {
    const g = settingsStore.imageGen;
    return {
      provider: g.provider,
      apiUrl: imageApiUrlForProvider(g),
      apiKey: g.apiKey,
      checkpoint: g.checkpoint,
      workflowJson: g.workflowPath,
      prefixPrompt: g.prefixPrompt,
      negativePrompt: g.negativePrompt,
      width: g.width,
      height: g.height,
      steps: g.steps,
      samplerName: g.sampler,
      cfgScale: g.cfgScale,
      ...overrides,
    };
  }
  async generate(prompt: string, characterName: string, options: InternalGenerateOptions = {}): Promise<ImageGenResponse> {
    const scene = (prompt || '').trim();
    if (!scene) {
      const err = 'IMAGE_PROMPT_EMPTY: the prompt is empty.';
      this.error = err;
      throw new Error(err);
    }
    if (!(characterName || '').trim()) {
      const err = 'IMAGE_NO_CHARACTER: image generation is per-character.';
      this.error = err;
      throw new Error(err);
    }
    const merged = this.optionsFromSettings(options);
    if (!isSupportedImageProvider(merged.provider)) {
      const err =
        `IMAGE_PROVIDER_UNSUPPORTED: "${merged.provider ?? ''}". ` +
        `This build can drive ${SUPPORTED_IMAGE_PROVIDERS.join(' and ')}; pick one in Settings → Image generation.`;
      this.error = err;
      throw new Error(err);
    }
    if (this.isGenerating || (this.pipelineBusy && options.fromPipeline !== true)) {
      const err = 'IMAGE_BUSY: a generation is already running for this window.';
      this.error = err;
      throw new Error(err);
    }

    this.isGenerating = true;
    this.error = null;
    try {
      const res = await generateImage(scene, characterName, merged);
      this.lastGeneratedPath = res.relative_path;
      this.lastPrompt = res.prompt_sent || scene;
      this.lastProvider = res.provider;
      this.lastSeed = res.seed;
      return res;
    } catch (err: any) {
      const raw = String(err?.message || err);
      this.error = raw;
      console.error('[ImageStore] Generation failed:', raw);
      throw err;
    } finally {
      this.isGenerating = false;
      const backendWaiters = this.backendIdleWaiters.splice(0);
      for (const resolve of backendWaiters) resolve();
      this.resolveIdleWaiters();
    }
  }







  async runExclusive<T>(task: () => Promise<T>): Promise<T> {
    const previous = this.pipelineQueue.catch(() => {});
    let release!: () => void;
    this.pipelineQueue = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    this.pipelineBusy = true;
    this.isPreparingPrompt = true;
    try {
      await this.whenBackendIdle();
      return await task();
    } finally {
      this.isPreparingPrompt = false;
      this.pipelineBusy = false;
      release();
      this.resolveIdleWaiters();
    }
  }


  setPromptRequest(system: string, user: string): void {
    this.lastPromptRequest = { system, user };
  }

  clearPromptRequest(): void {
    this.lastPromptRequest = null;
  }


  whenIdle(): Promise<void> {
    if (!this.isGenerating && !this.pipelineBusy) return Promise.resolve();
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  private whenBackendIdle(): Promise<void> {
    if (!this.isGenerating) return Promise.resolve();
    return new Promise((resolve) => this.backendIdleWaiters.push(resolve));
  }

  private resolveIdleWaiters(): void {
    if (this.isGenerating || this.pipelineBusy) return;
    const waiters = this.idleWaiters.splice(0);
    for (const resolve of waiters) resolve();
  }


  async generateForMessage(
    prompt: string,
    characterName: string,
    messageId: string,
    attach: (path: string, promptSent: string) => Promise<void> | void,
    options: GenerateImageOptions = {},
  ): Promise<ImageGenResponse> {
    try {
      const res = await this.generate(prompt, characterName, { ...options, messageId });
      await attach(res.relative_path, res.prompt_sent);
      return res;
    } catch (err: any) {
      throw err;
    }
  }

  clearError() {
    this.error = null;
  }


  get statusLabel(): string {
    if (this.isGenerating || this.isPreparingPrompt) return i18n.t.editorImagegen.generating;
    if (this.error) return i18n.t.editorImagegen.statusFailed;
    return i18n.t.editorImagegen.statusIdle;
  }
}

export const imageStore = new ImageStore();
