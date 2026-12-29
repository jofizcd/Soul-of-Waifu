import { invoke } from '@tauri-apps/api/core';
import type { SttTranscribeResult } from '../ipc';
import type { SpeakOpts } from '../stores/tts.svelte';

export function companionReply(raw: string) {
  const tag = raw.match(/^\s*\[animation\s*:\s*([\w-]+)\s*\]\s*/i);
  if (tag) return { text: raw.slice(tag[0].length), animation: tag[1].toLowerCase() };
  if (/^\s*\[animation\s*:[^\]]*$/i.test(raw)) return { text: '', animation: '' };
  if (/^\s*\{/.test(raw) && /"animation"\s*:/.test(raw)) {
    try {
      const data = JSON.parse(raw);
      if (typeof data?.animation === 'string' && typeof data?.text === 'string' && Object.keys(data).every(key => key === 'text' || key === 'animation')) {
        return { text: data.text as string, animation: String(data.animation).toLowerCase() };
      }
    } catch { return { text: '', animation: '' }; }
  }
  return { text: raw, animation: '' };
}

export class SpeechTrace {
  id = crypto.randomUUID();
  start = performance.now();
  times: Record<string, number> = {};
  constructor(trailing = 0) { this.start -= trailing; this.mark(trailing ? 'endpoint' : 'enter'); }
  mark(name: string) { this.times[name] ??= Math.round(performance.now() - this.start); }
  summary() { return JSON.stringify({ id: this.id, ...this.times }); }
}

export async function cloudTranscript(samples: Float32Array, sampleRate: number, key: string) {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let raw = '';
  for (let i = 0; i < bytes.length; i += 16384)raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return invoke<SttTranscribeResult>('companion_cloud_stt', { samplesBase64: btoa(raw), sampleRate, key });
}

type Voice = NonNullable<SpeakOpts['speak']>;
export function preparePhrase(text: string, speak: Voice) {
  const id = crypto.randomUUID(), signature = JSON.stringify(speak);
  const ready = invoke('companion_prepare', { id, text, engine: speak.engine, voice: speak.voice || '', extra: speak.extra || {} }).then(() => true, () => false);
  let discarded = false;
  return {
    async consume(segment: string, voice?: Voice) {
      if (segment === text && JSON.stringify(voice) === signature && await ready && !discarded) return id;
      return undefined;
    },
    discard() {
      if (discarded) return;
      discarded = true;
      void ready.then(ok => ok && invoke('companion_discard', { id })).catch(() => { });
    }
  };
}
