import { estimateTokenCount } from '../utils/chat-parsers';
class GenSpeedStore {
  active = $state(false);
  provider = $state('');
  tps = $state(0);
  private tokens = 0;
  private startedAt = 0;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  begin(provider: string): void {
    if (!this.active) {
      this.active = true;
      this.tokens = 0;
      this.startedAt = performance.now();
      this.tps = 0;
    }
    if (provider) this.provider = provider;
  }
  add(text: string): void {
    if (!text) return;
    const n = estimateTokenCount(text);
    if (n <= 0) return;
    if (!this.active) this.begin(this.provider);
    this.tokens += n;
    const elapsed = Math.max(0.001, (performance.now() - this.startedAt) / 1000);
    this.tps = this.tokens / elapsed;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.reset(), 1500);
  }
  reset(): void {
    this.active = false;
    this.tps = 0;
    this.tokens = 0;
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }
}
export const genSpeedStore = new GenSpeedStore();
