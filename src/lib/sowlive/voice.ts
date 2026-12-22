export interface VoiceFrame {
  open: number;
  vowel: number;
}
export function speechForm(hz:number, open:number) {
  if(open<=0.05 || !Number.isFinite(hz)) return 0;
  return Math.max(-1, Math.min(1, Math.log2(Math.max(100,hz)/900)*0.66))*Math.min(1,open*3);
}
export function analyzeFrame(samples: Float32Array | number[], sampleRate=44100): VoiceFrame {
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
  const vowel = speechForm(zcr * sampleRate / 2, open);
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
    const r = analyzeFrame(frame.subarray(0, len),sampleRate);
    open[i] = r.open;
    vowel[i] = r.vowel;
  }
  return { open, vowel };
}
