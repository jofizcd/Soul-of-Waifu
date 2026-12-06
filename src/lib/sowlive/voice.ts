export interface VoiceFrame {
  open: number;
  vowel: number;
}
export function analyzeFrame(samples: Float32Array | number[]): VoiceFrame {
  const n = samples.length;
  if (n === 0) return { open: 0, vowel: 0 };
  let sum = 0;
  let crossings = 0;
  let prev = Number(samples[0]) || 0;
  for (let i = 0; i < n; i++) {
    const v = Number(samples[i]) || 0;
    sum += v * v;
    if ((prev >= 0 && v < 0) || (prev < 0 && v >= 0)) crossings++;
    prev = v;
  }
  const rms = Math.sqrt(sum / n);
  const zcr = crossings / Math.max(1, n - 1);
  let open = Math.min(1, Math.pow(rms * 4.5, 0.82));
  if (open < 0.015) open = 0;
  let vowel = 0;
  if (open > 0.05) {
    const shaped = Math.max(0, Math.min(1, (zcr - 0.04) / 0.3));
    vowel = Math.max(-1, Math.min(1, (shaped - 0.45) * 2.4));
    vowel *= Math.min(1, open * 3);
  }
  return { open, vowel };
}
export function analyzeEnvelope(channel: Float32Array, sampleRate: number, fps: number): { open: Float32Array; vowel: Float32Array } {
  const step = Math.max(1, Math.floor(sampleRate / fps));
  const n = Math.ceil(channel.length / step);
  const open = new Float32Array(n);
  const vowel = new Float32Array(n);
  const frame = new Float32Array(step);
  for (let i = 0; i < n; i++) {
    const s = i * step;
    const e = Math.min(channel.length, s + step);
    const len = Math.max(1, e - s);
    for (let j = 0; j < len; j++) frame[j] = channel[s + j];
    const r = analyzeFrame(frame.subarray(0, len));
    open[i] = r.open;
    vowel[i] = r.vowel;
  }
  return { open, vowel };
}
