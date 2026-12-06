export interface NativeAudioDevice {
  key: string;
  name: string;
  kind: string;
  is_default: boolean;
}
export interface BrowserAudioDevice {
  kind: string;
  label: string;
  deviceId: string;
}
export interface MergedAudioDeviceOption {
  deviceId: string;
  label: string;
  openId?: string;
  nativeKey?: string;
}
export function normalizeAudioDeviceName(raw: string | undefined | null): string {
  return (raw || '')
    .toLowerCase()
    .replace(/^(default|communications)\s*[-–—:]\s*/, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}
function appendBrowserLeftovers(
  out: MergedAudioDeviceOption[],
  browser: BrowserAudioDevice[],
  kind: 'audioinput' | 'audiooutput',
  usedIds: Set<string>,
  unnamed: (kind: 'input' | 'output', n: number) => string,
  hasNative: boolean,
  emitted: Set<string>,
): void {
  const shortKind = kind === 'audioinput' ? 'input' : 'output';
  let n = 0;
  browser.forEach((b, i) => {
    if (b.kind !== kind) return;
    const rawId = (b.deviceId || '').trim();
    if (rawId && usedIds.has(rawId)) return;
    if (rawId === 'default') return;
    if (!b.label.trim() && hasNative) return;
    n += 1;
    const deviceId = rawId || `browser-${shortKind}-${i}`;


    if (emitted.has(deviceId)) return;
    emitted.add(deviceId);
    out.push({
      deviceId,
      label: b.label || unnamed(shortKind, n),
      openId: rawId || undefined,
    });
  });
}

export function mergeAudioDeviceLists(
  native: NativeAudioDevice[] | null,
  browser: BrowserAudioDevice[],
  unnamed: (kind: 'input' | 'output', n: number) => string,
): { inputs: MergedAudioDeviceOption[]; outputs: MergedAudioDeviceOption[] } {
  const inputs: MergedAudioDeviceOption[] = [];
  const outputs: MergedAudioDeviceOption[] = [];
  const usedIds = new Set<string>();


  const emittedInputs = new Set<string>();
  const emittedOutputs = new Set<string>();

  const matchBrowser = (name: string, kind: 'audioinput' | 'audiooutput'): BrowserAudioDevice | undefined => {
    const want = normalizeAudioDeviceName(name);
    if (!want) return undefined;
    return browser.find(
      (b) =>
        b.kind === kind &&
        normalizeAudioDeviceName(b.label) === want &&
        !(b.deviceId && usedIds.has(b.deviceId)),
    );
  };

  if (native) {
    for (const dev of native) {
      const kind = dev.kind === 'output' ? 'output' : 'input';
      const out = kind === 'output' ? outputs : inputs;
      const emitted = kind === 'output' ? emittedOutputs : emittedInputs;
      const deviceId = `native:${dev.key}`;
      if (emitted.has(deviceId)) continue;
      emitted.add(deviceId);
      const match = matchBrowser(dev.name, kind === 'output' ? 'audiooutput' : 'audioinput');
      if (match?.deviceId) usedIds.add(match.deviceId);
      out.push({
        deviceId,
        label: dev.name,
        openId: match?.deviceId || undefined,
        nativeKey: dev.key,
      });
    }
  }

  appendBrowserLeftovers(inputs, browser, 'audioinput', usedIds, unnamed, inputs.length > 0, emittedInputs);
  appendBrowserLeftovers(outputs, browser, 'audiooutput', usedIds, unnamed, outputs.length > 0, emittedOutputs);
  return { inputs, outputs };
}






export function migrateAudioSelection(
  stored: string | undefined,
  options: MergedAudioDeviceOption[],
): string {
  if (stored && options.some((o) => o.deviceId === stored)) return stored;
  const byOpen = stored ? options.find((o) => o.openId && o.openId === stored) : undefined;
  if (byOpen) return byOpen.deviceId;
  return options[0]?.deviceId || 'default';
}


export function isOpenableDeviceId(id: string | undefined): id is string {
  if (!id) return false;
  return !(
    id.startsWith('native:') ||
    id.startsWith('browser-') ||
    id.startsWith('input-') ||
    id.startsWith('output-')
  );
}








export async function probeAudioLabels(timeoutMs = 8000): Promise<void> {
  const md: any = (globalThis as any)?.navigator?.mediaDevices;
  if (!md?.getUserMedia) return;
  let probe: Promise<MediaStream> | null = null;
  try {
    probe = md.getUserMedia({ audio: true });
  } catch {
    return;
  }
  if (!probe || typeof (probe as any).then !== 'function') return;
  const stopTracks = (s: MediaStream | null | undefined) => {
    try {
      s?.getTracks?.().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
    } catch {}
  };
  const settled = await Promise.race([
    probe.then(
      (s) => ({ stream: s as MediaStream | null, done: true }),
      () => ({ stream: null as MediaStream | null, done: true }),
    ),
    new Promise<{ stream: null; done: boolean }>((resolve) =>
      setTimeout(() => resolve({ stream: null, done: false }), Math.max(0, timeoutMs)),
    ),
  ]);
  if (settled.stream) {
    stopTracks(settled.stream);
  } else if (!settled.done && probe) {

    void probe
      .then((s) => stopTracks(s))
      .catch(() => {});
  }
}
