export const CALL_VAD_FRAME_MS = 20;
export const CALL_VAD_ANALYSER_SIZE = 2048;
export const CALL_VAD_SPEECH_FRAMES = 3; 
export function silenceFrames(ms: number, frameMs = CALL_VAD_FRAME_MS): number {
  return Math.max(1, Math.ceil(ms / frameMs));
}
export const CALL_VAD_BARGEIN_FRAMES = 3; 
export const CALL_VAD_PREROLL_MS = 400;

export const CALL_VAD_SPEECH_RMS = 0.016;
export const CALL_VAD_SILENCE_RMS = 0.009;

export function rmsFromPcm(frame: Float32Array): number {
  if (!frame.length) return 0;
  let sum = 0;
  for (let i = 0; i < frame.length; i++) {
    const v = frame[i];
    sum += v * v;
  }
  return Math.sqrt(sum / frame.length);
}

export function vadSilenceDurationMs(ms=800): number {
  return silenceFrames(ms) * CALL_VAD_FRAME_MS;
}

export interface VadGates {
  speech: number;
  silence: number;
}

export function vadGates(noiseFloor: number): VadGates {
  const speech = Math.max(CALL_VAD_SPEECH_RMS, noiseFloor * 2.2);
  const silence = Math.min(
    speech * 0.75,
    Math.max(CALL_VAD_SILENCE_RMS, noiseFloor * 1.5),
  );
  return { speech, silence };
}

export function vadBargeInGate(noiseFloor: number): number {
  return Math.max(CALL_VAD_SPEECH_RMS * 1.8, noiseFloor * 2.5);
}
