export type EngineKind =
  | 'generating'
  | 'error'
  | 'starting'
  | 'background'
  | 'nokey'
  | 'ready'
  | 'offline';
export type EngineServerState = 'stopped' | 'starting' | 'running' | 'error';
export type EngineBackgroundJob = 'image' | 'diary';
export interface EngineStatusInput {
  server: EngineServerState;
  loadingStage?: string;
  loadProgress?: string;
  errorMessage?: string;
  generating: boolean;
  genProvider: string;
  background: EngineBackgroundJob | null;
  selectedProvider: string;
  selectedProviderHasKey: boolean;
  modelName: string;
  modelQuant: string;
}
export interface EngineStatusView {
  kind: EngineKind;
  dotClass: string;
  textClass: string;
  iconProvider: string | null;
  background: EngineBackgroundJob | null;
  model: { name: string; quant: string } | null;
  viaProvider: string | null;
  note: string | null;
}
export function isOnDeviceProvider(provider?: string | null): boolean {
  const n = (provider || '').trim().toLowerCase();
  return n.includes('local') || n.includes('player2') || n.includes('llama');
}
export function providerNeedsKey(provider?: string | null): boolean {
  return !isOnDeviceProvider(provider);
}
export function resolveEngineStatus(input: EngineStatusInput): EngineStatusView {
  const base = {
    iconProvider: null as string | null,
    background: null as EngineBackgroundJob | null,
    model: null as { name: string; quant: string } | null,
    viaProvider: null as string | null,
    note: null as string | null,
  };
  if (input.generating) {
    const local = isOnDeviceProvider(input.genProvider);
    return {
      ...base,
      kind: 'generating',
      dotClass: local ? 'bg-emerald-400 animate-pulse' : 'bg-sky-400 animate-pulse',
      textClass: local ? 'text-emerald-400' : 'text-sky-400',
      iconProvider: local ? null : input.genProvider,
      model: local ? { name: input.modelName, quant: input.modelQuant } : null,
      viaProvider: local ? null : input.genProvider,
    };
  }
  if (input.server === 'error') {
    return {
      ...base,
      kind: 'error',
      dotClass: 'bg-rose-400',
      textClass: 'text-rose-400',
      note: (input.errorMessage || '').trim() || null,
    };
  }
  if (input.server === 'starting') {
    return {
      ...base,
      kind: 'starting',
      dotClass: 'bg-amber-400 animate-pulse',
      textClass: 'text-amber-400',
      note: (input.loadProgress || '').trim() || null,
    };
  }
  if (input.background) {
    return {
      ...base,
      kind: 'background',
      background: input.background,
      dotClass: 'bg-violet-400 animate-pulse',
      textClass: 'text-violet-400',
    };
  }
  if (providerNeedsKey(input.selectedProvider) && !input.selectedProviderHasKey) {
    return {
      ...base,
      kind: 'nokey',
      dotClass: 'bg-amber-400',
      textClass: 'text-amber-400',
      note: input.selectedProvider,
    };
  }
  if (input.server === 'running') {
    return {
      ...base,
      kind: 'ready',
      dotClass: 'bg-emerald-400',
      textClass: 'text-emerald-400',
      model: { name: input.modelName, quant: input.modelQuant },
    };
  }
  const cloudReady =
    providerNeedsKey(input.selectedProvider) && input.selectedProviderHasKey;
  const showVia =
    cloudReady || (input.selectedProvider || '').trim().toLowerCase() === 'player2';
  return {
    ...base,
    kind: 'offline',
    dotClass: 'bg-white/30',
    textClass: 'text-white/30',
    viaProvider: showVia ? input.selectedProvider : null,
  };
}
