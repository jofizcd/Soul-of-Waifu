const WORKLET_SOURCE = `
class SowCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buf = new Float32Array(2048);
    this._n = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this._buf[this._n++] = ch[i];
        if (this._n >= this._buf.length) {
          this.port.postMessage(this._buf.slice(0));
          this._n = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('sow-capture', SowCaptureProcessor);
`;

export type CaptureKind = 'worklet' | 'script-processor';


export class AudioRingBuffer {
  private buf: Float32Array;
  private write = 0;
  private filled = 0;

  constructor(readonly capacity: number) {
    this.buf = new Float32Array(Math.max(1, capacity));
  }


  get totalWritten(): number {
    return this.write;
  }

  get available(): number {
    return this.filled;
  }

  push(chunk: Float32Array): void {
    if (chunk.length === 0) return;
    for (let i = 0; i < chunk.length; i++) {
      this.buf[this.write % this.capacity] = chunk[i];
      this.write++;
    }
    this.filled = Math.min(this.filled + chunk.length, this.capacity);
  }

  clear(): void {
    this.write = 0;
    this.filled = 0;
  }


  slice(fromSample: number, toSample: number): Float32Array {
    const oldest = Math.max(0, this.write - this.capacity);
    const from = Math.max(oldest, Math.floor(fromSample));
    const to = Math.min(this.write, Math.floor(toSample));
    if (to <= from) return new Float32Array(0);

    const out = new Float32Array(to - from);
    for (let i = 0; i < out.length; i++) {
      out[i] = this.buf[(from + i) % this.capacity];
    }
    return out;
  }
}



export const DEFAULT_CAPACITY_SAMPLES = 48000 * 30;

export interface CaptureTap {
  kind: CaptureKind;

  dispose(): void;
}


export async function attachCapture(
  ctx: AudioContext,
  stream: MediaStream,
  ring: AudioRingBuffer,
  onChunk?: (chunk: Float32Array) => void
): Promise<CaptureTap | null> {
  const source = ctx.createMediaStreamSource(stream);

  const Ctor = (globalThis as any).AudioWorkletNode;
  if (Ctor && ctx.audioWorklet && typeof Blob !== 'undefined' && typeof URL?.createObjectURL === 'function') {
    try {
      const blob = new Blob([WORKLET_SOURCE], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      try {
        await ctx.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      const node = new Ctor(ctx, 'sow-capture', {
        numberOfInputs: 1,
        numberOfOutputs: 0,
        channelCount: 1,
      });
      node.port.onmessage = (e: MessageEvent) => {
        const chunk = e.data as Float32Array;
        if (chunk && chunk.length) {
          ring.push(chunk);
          onChunk?.(chunk);
        }
      };
      source.connect(node);
      return {
        kind: 'worklet',
        dispose() {
          node.port.onmessage = null;
          try {
            node.disconnect();
          } catch {}
          try {
            source.disconnect();
          } catch {}
        },
      };
    } catch (err) {
      console.warn('[AudioCapture] AudioWorklet unavailable, falling back:', err);
      try {
        source.disconnect();
      } catch {}
    }
  }

  const anyCtx = ctx as any;
  if (typeof anyCtx.createScriptProcessor === 'function') {
    try {
      const node = ctx.createScriptProcessor(4096, 1, 1);
      node.onaudioprocess = (e: AudioProcessingEvent) => {
        const chunk = new Float32Array(e.inputBuffer.getChannelData(0));
        ring.push(chunk);
        onChunk?.(chunk);
      };
      source.connect(node);
      const sink = ctx.createGain();
      sink.gain.value = 0;
      node.connect(sink);
      sink.connect(ctx.destination);
      return {
        kind: 'script-processor',
        dispose() {
          node.onaudioprocess = null;
          for (const n of [node, sink, source]) {
            try {
              n.disconnect();
            } catch {}
          }
        },
      };
    } catch (err) {
      console.warn('[AudioCapture] ScriptProcessor unavailable:', err);
    }
  }

  return null;
}


export function encodeFloat32Base64(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.length * 4);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < samples.length; i++) {
    view.setFloat32(i * 4, samples[i], true);
  }
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
  }
  return btoa(binary);
}
