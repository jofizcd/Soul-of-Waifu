import { estimateTokenCount } from '../utils/chat-parsers';
class GenSpeedStore {
  active = $state(false);
  provider = $state('');
  tps = $state(0);
  private sample = '';
  private startedAt = 0;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  begin(provider: string): void {
    if (!this.active) {
      this.active = true;
      this.sample = '';
      this.startedAt = performance.now();
      this.tps = 0;
    }
    if (provider) this.provider = provider;
  }
  add(text: string): void {
    if (!text) return;
    if (!this.active) this.begin(this.provider);
    this.sample += text;
    const elapsed = (performance.now() - this.startedAt) / 1000;
    if (elapsed >= 0.5) this.tps = estimateTokenCount(this.sample) / elapsed;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.reset(), 1500);
  }
  reset(): void {
    this.active = false;
    this.tps = 0;
    this.sample = '';
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }
}
export const genSpeedStore = new GenSpeedStore();
