import { invoke } from '@tauri-apps/api/core';
import { CALL_VAD_FRAME_MS as frame, CALL_VAD_BARGEIN_FRAMES, vadBargeInGate } from './call-vad';

type Ring = { totalWritten: number; slice(from: number, to: number): Float32Array };

export class InterruptionGate {
  private epoch = 0;
  private loud = 0;
  private quiet = 0;
  private elapsed = 0;
  private nextProbe = 160;
  private pending = false;
  private confirmed = false;
  private retryAfter = 0;
  private restored = false;
  private release?: () => void;
  private playback = '';
  private start = 0;

  reset() {
    this.epoch++;
    this.release?.();
    this.release = undefined;
    this.loud = this.quiet = this.elapsed = 0;
    this.nextProbe = 160;
    this.pending = this.confirmed = this.restored = false;
    this.playback = '';
  }

  update(id: string, rms: number, floor: number, ring: Ring | null, rate: number, duck: () => () => void): number | null {
    if (this.playback !== id) {
      this.reset();
      this.playback = id;
    }
    const strong = rms > vadBargeInGate(floor);
    if (!this.elapsed && !strong) return null;
    if (!this.elapsed) this.start = Math.max(0, (ring?.totalWritten ?? 0) - Math.round(rate * 0.16));
    this.elapsed += frame;
    if (strong) this.loud += frame;
    this.quiet = rms < Math.max(0.012, floor * 1.6) ? this.quiet + frame : 0;
    if (this.quiet >= 160 || (!this.release && !this.restored && !strong)) {
      this.reset();
      return null;
    }
    if (this.loud < frame * CALL_VAD_BARGEIN_FRAMES) return null;
    if (!this.restored) this.release ??= duck();
    const available = !!ring && ring.totalWritten > 0 && performance.now() >= this.retryAfter;
    if (this.confirmed || (!this.restored && !available && this.loud >= 200 && this.quiet === 0)) {
      const start = Math.max(this.start, (ring?.totalWritten ?? 0) - Math.round(rate * 0.72));
      this.reset();
      return start;
    }
    if (!this.restored && this.elapsed >= 480) {
      this.release?.();
      this.release = undefined;
      this.restored = true;
    }
    if (!available || this.pending || this.elapsed < this.nextProbe) return null;
    const end = ring.totalWritten;
    const pcm = ring.slice(Math.max(this.start, end - Math.round(rate * Math.min(this.elapsed + 160, 480) / 1000)), end);
    if (pcm.length < rate * 0.14) return null;
    const bytes = new Uint8Array(4 + pcm.byteLength);
    new DataView(bytes.buffer).setUint32(0, rate, true);
    bytes.set(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), 4);
    const epoch = this.epoch;
    this.pending = true;
    this.nextProbe = this.elapsed + (this.restored ? 160 : 80);
    void invoke<boolean>('voice_confirm_speech', bytes).then(ok => {
      if (epoch === this.epoch) this.confirmed = ok;
    }).catch(() => {
      if (epoch === this.epoch) this.retryAfter = performance.now() + 5000;
    }).finally(() => {
      if (epoch === this.epoch) this.pending = false;
    });
    return null;
  }
}

export class SpeechEndpoint {
  get quietMs(){return this.pause}
  private voiced = 0;
  private pause = 0;
  private longest = 0;
  private pauses = 0;
  private peak = 0;
  private recent = 0;
  private resume = 0;

  begin(rms: number) {
    this.voiced = 60;
    this.pause = this.longest = this.pauses = this.resume = 0;
    this.peak = this.recent = rms;
  }

  update(rms: number, speech: number, silence: number, base: number): number {
    if (rms > speech || (rms >= silence && rms > this.peak * 0.6 && this.recent > speech && this.pause < 60)) {
      if (this.pause >= 120 && ++this.resume < 2) return 0;
      if (this.pause >= 160) {
        this.longest = Math.max(this.longest, this.pause);
        this.pauses++;
      }
      this.resume = this.pause = 0;
      this.voiced += frame;
      this.peak = Math.max(rms, this.peak * 0.985);
      this.recent += (rms - this.recent) * 0.25;
      return 0;
    }
    this.resume = 0;
    this.pause += frame;
    const fading = this.recent < this.peak * 0.48;
    const brief = this.voiced < 650 && this.pauses === 0;
    const scale = brief ? 0.75 : fading ? 0.85 : this.voiced > 1400 ? 1.25 : 1;
    const cadence = this.longest ? this.longest + Math.max(180, base * 0.35) : 0;
    const target = Math.max(320, Math.min(base * 1.65, Math.max(base * scale, cadence)));
    return this.pause >= target ? this.pause : 0;
  }
}
