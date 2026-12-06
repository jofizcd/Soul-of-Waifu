export const CONTEXT_UNLIMITED = 0;
export const CONTEXT_FALLBACK_TOKENS = 8192;
export type ContextSizeSource = 'user_setting' | 'model_metadata' | 'fallback' | 'unlimited';
export interface ContextSizeResolution {
  tokens: number;
  unlimited: boolean;
  source: ContextSizeSource;
}
function toFiniteNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : undefined;
}
export function resolveContextSize(opts: {
  configured?: unknown;
  modelMaxContext?: unknown;
  fallback?: number;
}): ContextSizeResolution {
  const fallback =
    Number.isFinite(opts.fallback) && (opts.fallback as number) > 0
      ? Math.floor(opts.fallback as number)
      : CONTEXT_FALLBACK_TOKENS;
  const configured = toFiniteNumber(opts.configured);
  if (configured !== undefined) {
    if (configured > 0) {
      return { tokens: Math.floor(configured), unlimited: false, source: 'user_setting' };
    }
    if (configured < 0) {
      return { tokens: CONTEXT_UNLIMITED, unlimited: true, source: 'unlimited' };
    }
  }
  const fromModel = toFiniteNumber(opts.modelMaxContext);
  if (fromModel !== undefined && fromModel > 0) {
    return { tokens: Math.floor(fromModel), unlimited: false, source: 'model_metadata' };
  }
  return { tokens: fallback, unlimited: false, source: 'fallback' };
}
export function describeContextSource(source: ContextSizeSource): 'user' | 'model' | 'fallback' | 'unlimited' {
  if (source === 'user_setting') return 'user';
  if (source === 'model_metadata') return 'model';
  if (source === 'unlimited') return 'unlimited';
  return 'fallback';
}
