import { resolveEmotionImage, resolveStoredPathAsync } from '../../ipc';
import { resolveSpriteEmotion } from '../../avatar/emotion';

export class EmotionImageSource {
  private seq = 0;
  private current = $state<string | null>(null);

  get src(): string | null {
    return this.current;
  }

  async resolve(folder: string, emotion: string): Promise<void> {
    const raw = (folder || '').trim();
    if (!raw) {
      this.clear();
      return;
    }
    const mine = ++this.seq;
    try {
      const f = raw.startsWith('{app}') ? await resolveStoredPathAsync(raw) : raw;
      const url = await resolveEmotionImage(f, resolveSpriteEmotion(emotion));
      if (mine === this.seq) this.current = url || null;
    } catch {
      if (mine === this.seq) this.current = null;
    }
  }

  clear(): void {
    this.seq++;
    this.current = null;
  }
}
