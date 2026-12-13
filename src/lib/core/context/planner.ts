export const MIN_RESPONSE_RESERVE = 512;
export const PROMPT_SHARE_FLOOR_RATIO = 0.4;
export const RESERVE_MAX_RATIO = 0.6;
export const RESERVE_MARGIN = 1.3;
export const RESERVE_MIN_SAMPLES = 4;
export const RESERVE_SAMPLE_WINDOW = 24;
export const RESERVE_UNKNOWN_SHARE = 0.25;
export const RESERVE_ADAPTIVE_SHARE = 0.5;
function percentile(sortedAsc: number[], p: number): number {
  if (!sortedAsc.length) return 0;
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, Math.ceil(p * sortedAsc.length) - 1));
  return sortedAsc[idx];
}
export function computeResponseReserve(
  maxContext: number,
  maxOutputTokens: number,
  observedReplyTokens: number[] = [],
): number {
  const desired =
    Number.isFinite(maxOutputTokens) && maxOutputTokens > 0 ? Math.floor(maxOutputTokens) : 0;
  if (maxContext <= 0) {
    return desired > 0 ? desired : MIN_RESPONSE_RESERVE;
  }
  const hardCap = Math.floor(maxContext * RESERVE_MAX_RATIO);
  const floor = Math.min(MIN_RESPONSE_RESERVE, Math.floor(maxContext * 0.12));
  if (desired > 0) return Math.min(desired, Math.max(0, maxContext - Math.min(512, Math.ceil(maxContext * 0.1))));
  const samples = observedReplyTokens
    .filter((n) => Number.isFinite(n) && n > 0)
    .slice(-RESERVE_SAMPLE_WINDOW)
    .sort((a, b) => a - b);
  let predicted: number;
  if (samples.length >= RESERVE_MIN_SAMPLES) {
    const adaptiveCap = Math.floor(maxContext * RESERVE_ADAPTIVE_SHARE);
    predicted = Math.min(
      Math.ceil(percentile(samples, 0.9) * RESERVE_MARGIN),
      desired > 0 ? desired : adaptiveCap,
      adaptiveCap,
    );
  } else {
    const unknown = Math.floor(maxContext * RESERVE_UNKNOWN_SHARE);
    predicted = desired > 0 ? Math.min(desired, unknown) : unknown;
  }
  return Math.max(floor, Math.min(predicted, hardCap));
}
export function clampMaxTokens(
  maxContext: number,
  promptTokens: number,
  desiredMaxTokens: number,
): number {
  const desired =
    Number.isFinite(desiredMaxTokens) && desiredMaxTokens > 0 ? Math.floor(desiredMaxTokens) : 0;
  if (maxContext <= 0) return desired;
  const room = Math.floor(maxContext - promptTokens);
  if (room <= 0) return 1;
  return Math.max(1, Math.min(desired > 0 ? desired : room, room));
}
export interface SummaryChunkBudget {
  chunkTokens: number;
  available: boolean;
  reason?: 'context_too_small';
}
export interface SummaryChunkBudgetInput {
  maxContext: number;
  systemTokens: number;
  previousSummaryTokens: number;
  outputTokens: number;
  maxChunkTokens: number;
  minChunkTokens: number;
}
export function computeSummaryChunkBudget(input: SummaryChunkBudgetInput): SummaryChunkBudget {
  if (input.maxContext <= 0) {
    return { chunkTokens: Math.max(0, input.maxChunkTokens), available: true };
  }
  const safety = Math.floor(input.maxContext * 0.1);
  const free =
    input.maxContext -
    input.systemTokens -
    input.previousSummaryTokens -
    input.outputTokens -
    safety;
  const chunkTokens = Math.min(input.maxChunkTokens, free);
  if (chunkTokens < input.minChunkTokens) {
    return { chunkTokens: Math.max(0, chunkTokens), available: false, reason: 'context_too_small' };
  }
  return { chunkTokens, available: true };
}
export interface ContextAllocationInput {
  maxContext: number;
  desiredMaxTokens: number;
  mandatoryTokens: number;
  desiredReserve?: number;
}
export interface ContextAllocation {
  maxContext: number;
  reserve: number;
  historyBudget: number;
  overflow: boolean;
}
export function allocateContext(input: ContextAllocationInput): ContextAllocation {
  const { maxContext, desiredMaxTokens, mandatoryTokens } = input;
  const requested = input.desiredReserve && input.desiredReserve > 0
    ? Math.floor(input.desiredReserve)
    : 0;
  if (maxContext <= 0) {
    return {
      maxContext,
      reserve: requested > 0 ? requested : computeResponseReserve(maxContext, desiredMaxTokens),
      historyBudget: Number.POSITIVE_INFINITY,
      overflow: false,
    };
  }
  let reserve = requested > 0 ? requested : computeResponseReserve(maxContext, desiredMaxTokens);
  const minReserve = Math.max(64, Math.min(MIN_RESPONSE_RESERVE, Math.floor(maxContext * 0.08)));
  if (mandatoryTokens + reserve > maxContext) {
    reserve = Math.max(minReserve, maxContext - mandatoryTokens);
    if (mandatoryTokens + reserve > maxContext) {
      reserve = Math.max(0, maxContext - mandatoryTokens);
    }
  }
  const historyBudget = Math.max(0, maxContext - mandatoryTokens - reserve);
  return {
    maxContext,
    reserve,
    historyBudget,
    overflow: mandatoryTokens + reserve > maxContext,
  };
}
