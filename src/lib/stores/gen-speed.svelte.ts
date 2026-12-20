import { estimateTokenCount } from '../utils/chat-parsers';
class GenSpeedStore {
  private pending = $state.raw<{id: symbol; provider: string}[]>([]);
  get pendingProvider() { return this.pending.at(-1)?.provider; }
  beginRequest(provider: string) {
    const id = Symbol();
    this.pending = [...this.pending, { id, provider }];
    return () => { this.pending = this.pending.filter(request => request.id !== id); };
  }
  active = $state(false);
  provider = $state('');
  tps = $state(0);
  lastLocal = $state<{ prompt: number | null; generation: number; ttft: number; tokens: number } | null>(null);
  recordLocal(raw: unknown, ttft: number) {
    if (!raw || typeof raw !== 'object') return;
    const timing = raw as Record<string, number>;
    if (!Number.isFinite(timing.predicted_n) || timing.predicted_n < 1) return;
    if (!(timing?.predicted_per_second > 0) || !Number.isFinite(timing.predicted_per_second)) return;
    this.lastLocal = {
      prompt: Number.isFinite(timing.prompt_per_second) ? timing.prompt_per_second : null,
      generation: timing.predicted_per_second,
      tokens: timing.predicted_n,
      ttft
    };
    this.tps = timing.predicted_per_second;
  }
  lastUsage = $state<{provider: string; input: number | null; output: number; cost: number | null; speed: number; server: boolean} | null>(null);
  private current = 0;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  measure(provider: string) {
    const start = performance.now();
    let first = -1, last = -1, updated = -1, sample = '', id = 0;
    let input: number | null = null, output: number | null = null, cost: number | null = null;
    const valid = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
    const expire = () => {
      if (this.idleTimer) clearTimeout(this.idleTimer);
      this.idleTimer = setTimeout(() => { this.active = false; }, 1800);
    };
    return {
      usage: (usage?: Record<string, number>) => {
        if (!usage) return;
        const prompt = usage.prompt_tokens ?? usage.input_tokens;
        const completion = usage.completion_tokens ?? usage.output_tokens;
        if (valid(prompt)) input = prompt + (usage.cache_creation_input_tokens || 0) + (usage.cache_read_input_tokens || 0);
        if (valid(completion)) output = completion;
        if (valid(usage.cost)) cost = usage.cost;
      },
      add: (text: string) => {
        last = performance.now();
        if (first < 0) {
          first = updated = last;
          id = ++this.current;
          this.provider = provider;
          this.tps = 0;
          this.lastUsage = null;
        }
        if (id !== this.current) return;
        sample += text;
        this.active = true;
        if (last - first >= 500 && last - updated >= 250) {
          updated = last;
          this.tps = estimateTokenCount(sample) * 1000 / (last - first);
        }
        expire();
      },
      finish: (timings?: unknown) => {
        if (!id || id !== this.current) return;
        const previous = this.lastLocal;
        if (timings) this.recordLocal(timings, first - start);
        const local = this.lastLocal !== previous ? this.lastLocal : null;
        const tokens = local?.tokens ?? output;
        const elapsed = last - first >= 100 ? last - first : last - start;
        if (tokens === null) return;
        const speed = local?.generation ?? (elapsed > 0 ? tokens * 1000 / elapsed : 0);
        const result = { provider, input, output: tokens, cost, speed, server: !!local };
        this.lastUsage = result;
        this.tps = speed;
        this.active = false;
        if (this.idleTimer) clearTimeout(this.idleTimer);
        return result;
      },
    };
  }
}
export const genSpeedStore = new GenSpeedStore();
