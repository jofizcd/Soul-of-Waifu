import type { SowMotionEase, SowMotionFile, SowMotionKey, SowMotionTrack } from './types';

export const LAYER_SRT_FIELDS = ['x', 'y', 'rot', 'sx', 'sy', 'opacity'] as const;
export type LayerSRT = { x: number; y: number; rot: number; sx: number; sy: number; opacity: number };
export const IDENTITY_SRT: LayerSRT = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, opacity: 1 };

export function ease01(ease: SowMotionEase | undefined, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  switch (ease) {
    case 'step': return 0;
    case 'linear': return k;
    case 'in': return k * k;
    case 'out': return 1 - (1 - k) * (1 - k);
    case 'inout': return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    default: return k * k * (3 - 2 * k);
  }
}

function numKeys(keys: SowMotionKey[]): Array<{ t: number; v: number; ease: SowMotionEase }> {
  return keys
    .filter((k) => typeof k.v === 'number' && Number.isFinite(k.v))
    .map((k) => ({ t: Math.max(0, Number(k.t) || 0), v: k.v as number, ease: k.ease || 'smooth' }))
    .sort((a, b) => a.t - b.t);
}

export function evalNumberTrack(keys: SowMotionKey[], time: number): number | null {
  return sampleNumbers(numKeys(keys), time);
}

function sampleNumbers(ks: ReturnType<typeof numKeys>, time: number): number | null {
  if (ks.length === 0) return null;
  if (time <= ks[0].t) return ks[0].v;
  for (let i = 0; i < ks.length - 1; i++) {
    const a = ks[i];
    const b = ks[i + 1];
    if (time >= a.t && time <= b.t) {
      if (b.t <= a.t) return b.v;
      const k = ease01(b.ease, (time - a.t) / (b.t - a.t));
      return a.v + (b.v - a.v) * k;
    }
  }
  return ks[ks.length - 1].v;
}

export function evalLayerTrack(keys: SowMotionKey[], time: number): Partial<LayerSRT> | null {
  return sampleLayer(prepareLayer(keys), time);
}

function prepareLayer(keys: SowMotionKey[]) {
  return LAYER_SRT_FIELDS.map(f => {
    const sub = keys.map((k) => {
      const v = k.v as Record<string, number>;
      const n = typeof v === 'object' && v !== null ? Number(v[f]) : NaN;
      return { t: Number(k.t) || 0, v: n, ease: k.ease };
    }).filter((k) => Number.isFinite(k.v));
    return {f, values: numKeys(sub as SowMotionKey[])};
  }).filter(channel => channel.values.length);
}

function sampleLayer(channels: ReturnType<typeof prepareLayer>, time: number) {
  let hits = 0;
  const acc: Record<string, number> = {};
  for (const {f, values} of channels) {
    const val = sampleNumbers(values, time);
    if (val !== null) {
      acc[f] = val;
      hits++;
    }
  }
  return hits > 0 ? (acc as Partial<LayerSRT>) : null;
}

export function evalIkTrack(keys: SowMotionKey[], time: number): { x: number; y: number; weight: number } | null {
  if (!Array.isArray(keys) || keys.length === 0) return null;
  const read = (v: SowMotionKey['v']): { x: number; y: number; weight: number } | null => {
    if (typeof v !== 'object' || v === null) return null;
    const rec = v as Record<string, unknown>;
    const x = Number(rec.x);
    const y = Number(rec.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y, weight: Number.isFinite(Number(rec.weight)) ? Number(rec.weight) : 1 };
  };
  const first = read(keys[0].v);
  if (!first) return null;
  if (time <= keys[0].t) return first;
  for (let i = 1; i < keys.length; i++) {
    if (time <= keys[i].t) {
      const b = read(keys[i].v);
      if (!b) return null;
      const a = read(keys[i - 1].v) || first;
      const span = Math.max(1e-6, keys[i].t - keys[i - 1].t);
      const e = ease01(keys[i - 1].ease, Math.max(0, Math.min(1, (time - keys[i - 1].t) / span)));
      return {
        x: a.x + (b.x - a.x) * e,
        y: a.y + (b.y - a.y) * e,
        weight: a.weight + (b.weight - a.weight) * e,
      };
    }
  }
  const last = read(keys[keys.length - 1].v);
  return last || first;
}

export function motionDuration(m: SowMotionFile): number {
  let d = Math.max(0.1, Number(m.duration) || 0.1);
  for (const tr of m.tracks || []) {
    for (const k of tr.keys || []) d = Math.max(d, Number(k.t) || 0);
  }
  return d;
}

export interface ActiveMotion {
  id: string;
  motion: SowMotionFile;
  cursor: number;
  prevCursor: number;
  weight: number;
  target: number;
  priority: number;
  groups: string[];
  loop: boolean;
  done: boolean;
}

export interface MotionOutput {
  params: Record<string, number>;
  paramWeights: Map<string, number>;
  layers: Map<string, Partial<LayerSRT>>;
  layerWeights: Map<string, number>;
  parts: Map<string, number>;
  bones: Map<string, number>;
  boneWeights: Map<string, number>;
  ik: Map<string, { x: number; y: number; weight: number }>;
  effects: Map<string, number>;
  events: Array<{ id: string; value: string }>;
}

export function emptyMotionOutput(): MotionOutput {
  return {
    params: {},
    paramWeights: new Map(),
    layers: new Map(),
    layerWeights: new Map(),
    parts: new Map(),
    bones: new Map(),
    boneWeights: new Map(),
    ik: new Map(),
    effects: new Map(),
    events: [],
  };
}

export class MotionMixer {
  private active: Array<ActiveMotion & {
    duration: number;
    tracks: Array<{track: SowMotionTrack; numbers: ReturnType<typeof numKeys>; layer: ReturnType<typeof prepareLayer>}>;
  }> = [];
  speed = 1;
  onEvent: ((id: string, value: string) => void) | null = null;

  clear(): void {
    this.active = [];

  }

  stop(id: string): void {
    for (const a of this.active) {
      if (a.id === id) a.target = 0;
    }
  }

  stopAll(): void {
    for (const a of this.active) a.target = 0;
  }

  play(id: string, motion: SowMotionFile, _now = 0, opts: { priority?: number; loop?: boolean } = {}): void {
    const priority = Math.max(0, Math.min(9, Math.round(opts.priority ?? motion.priority ?? 1)));
    for (const a of this.active) {
      if (a.id === id) {
        if (a.target > 0 && !a.done && a.loop && a.motion === motion && (opts.loop ?? motion.loop)) return;
        a.target = 0;
      }
      if (a.priority < priority && a.target > 0) a.target = 0;
      if (a.priority === priority && a.target && a.groups.some(group => motion.groups?.includes(group))) a.target = 0;
    }
    this.active.push({
      id,
      motion,
      duration: motionDuration(motion),
      tracks: motion.tracks.map(track => ({
        track,
        numbers: ['bone','part','param','effect'].includes(track.target) ? numKeys(track.keys) : [],
        layer: track.target === 'layer' ? prepareLayer(track.keys) : []
      })),
      cursor: 0,
      prevCursor: -1,
      weight: 0.001,
      target: 1,
      priority,
      groups: motion.groups || [],
      loop: opts.loop ?? !!motion.loop,
      done: false,
    });
  }

  update(dt: number): MotionOutput {
    const out = emptyMotionOutput();
    const step = Math.max(0.001, Math.min(0.1, dt)) * Math.max(0.05, Math.min(4, this.speed || 1));
    const byPriority = this.active;
    for (const a of byPriority) {
      const fadeIn = Math.max(0.05, Number(a.motion.fadeIn) || 0.3);
      const fadeOut = Math.max(0.05, Number(a.motion.fadeOut) || 0.4);
      const rate = a.target > a.weight ? fadeIn : fadeOut;
      const dv = step / Math.max(0.01, rate);
      a.weight += Math.sign(a.target - a.weight) * Math.min(Math.abs(a.target - a.weight), dv);
      if (a.target === 0 && a.weight <= 0.002) a.weight = 0;
    }
    this.active = this.active.filter((a) => a.weight > 0.0005 || a.target > 0);
    const ordered = this.active.sort((a, b) => a.priority - b.priority);
    for (const a of ordered) {
      if (a.weight <= 0.001 || (a.cursor === 0 && a.prevCursor === -1 && a.target === 0)) continue;
      const dur = a.duration;
      const motionStep = step * Math.max(0.25, Math.min(4, Number(a.motion.speed) || 1));
      a.prevCursor = a.cursor === 0 && a.prevCursor === -1 ? -1 : a.cursor;
      if (!a.done && a.target > 0) a.cursor += motionStep;
      const wrapped = a.loop && a.cursor >= dur;
      if (a.loop && dur > 0) {
        if (a.cursor >= dur) {
          a.cursor = a.cursor % dur;
        }
      } else if (a.cursor >= dur) {
        a.done = true;
        a.target = 0;
        a.cursor = dur;
      }
      const t = a.cursor;
      const span = a.loop && a.motion.loopFade !== false ? Math.min(0.25, dur / 3) : 0;
      const mix = span > 0 ? ease01('smooth', Math.max(0, (t - dur + span) / span)) : 0;
      const w = ease01('smooth', a.weight);
      const blend = (v: number, start: number | null) => v + ((start ?? v) - v) * mix;
      for (const {track:tr, numbers, layer} of a.tracks) {
        if (tr.mute) continue;
        const id = tr.id;
        if (tr.target === 'layer') {
          const part = sampleLayer(layer, t);
          if (!part) continue;
          const start = mix ? sampleLayer(layer, 0) : null;
          const old = out.layers.get(id) ?? {};
          const prev = out.layerWeights.get(id) ?? 0;
          const total = prev + w;
          for (const f of LAYER_SRT_FIELDS) {
            const v = part[f];
            if (v === undefined && old[f] === undefined) continue;
            const base = IDENTITY_SRT[f];
            old[f] = ((old[f] ?? base) * prev + blend(v ?? base, start?.[f] ?? null) * w) / total;
          }
          out.layers.set(id, old);
          out.layerWeights.set(id, total);
        } else if (tr.target === 'ik') {
          const v = evalIkTrack(tr.keys, t);
          if (!v) continue;
          const start = mix ? evalIkTrack(tr.keys, 0) : null;
          const old = out.ik.get(id);
          const weight = blend(v.weight, start?.weight ?? null) * w;
          const total = (old?.weight ?? 0) + weight;
          if (total > 0) out.ik.set(id, {
            x: ((old ? old.x * old.weight : 0) + blend(v.x, start?.x ?? null) * weight) / total,
            y: ((old ? old.y * old.weight : 0) + blend(v.y, start?.y ?? null) * weight) / total,
            weight: total
          });
        } else if (tr.target !== 'event') {
          const raw = sampleNumbers(numbers, t);
          if (raw === null) continue;
          const v = blend(raw, mix ? sampleNumbers(numbers, 0) : null);
          if (tr.target === 'param') {
            const prev = out.paramWeights.get(id) ?? 0;
            out.params[id] = ((out.params[id] ?? 0) * prev + v * w) / (prev + w);
            out.paramWeights.set(id, prev + w);
          } else if (tr.target === 'bone') {
            out.bones.set(id, (out.bones.get(id) ?? 0) + v * w);
            out.boneWeights.set(id, (out.boneWeights.get(id) ?? 0) + w);
          } else if (tr.target === 'part') out.parts.set(id, (out.parts.get(id) ?? 0) + v * w);
          else if (tr.target === 'effect') out.effects.set(id, Math.max(out.effects.get(id) ?? 0, Math.min(1, v * w)));
        } else if (tr.target === 'event') {
          const prev = a.prevCursor;
          for (const k of tr.keys) {
            const kt = Number(k.t) || 0;
            if (wrapped ? kt > prev || kt <= t : kt > prev && kt <= t) {
              const value = typeof k.v === 'string' ? k.v : String((k.v as Record<string, unknown>)?.value ?? '');
              out.events.push({ id: tr.id, value });
              try {
                this.onEvent?.(tr.id, value);
              } catch {}
            }
          }
        }
      }
    }
    for (const [id, weight] of out.boneWeights) {
      if (weight > 1) {
        out.bones.set(id, out.bones.get(id)! / weight);
        out.boneWeights.set(id, 1);
      }
    }
    for (const weights of [out.paramWeights, out.layerWeights]) {
      for (const [id, weight] of weights) if (weight > 1) weights.set(id, 1);
    }
    for (const target of out.ik.values()) target.weight = Math.min(1, target.weight);
    return out;
  }

  position(id: string): number | null {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const current = this.active[i];
      if (current.id === id && current.target > 0) return current.cursor;
    }
    return null;
  }

  weights(): Record<string, number> {
    const o: Record<string, number> = {};
    for (const a of this.active) o[a.id] = Math.round(a.weight * 1000) / 1000;
    return o;
  }
}

export function validateSowMotion(raw: unknown): string[] {
  const errors: string[] = [];
  if (typeof raw !== 'object' || raw === null) return ['root must be an object'];
  const m = raw as Record<string, unknown>;
  if (m.Type !== 'SoWLive Motion') errors.push('Type must be "SoWLive Motion"');
  if (m.version !== undefined && m.version !== 1 && m.version !== 2) errors.push('version must be 1 or 2');
  if (typeof m.name !== 'string' || !m.name || m.name.length > 64) errors.push('name must be 1..64 chars');
  if (m.speed !== undefined && (typeof m.speed !== 'number' || !Number.isFinite(m.speed) || m.speed < 0.25 || m.speed > 4)) {
    errors.push('speed must be 0.25..4');
  }
  if (m.markers !== undefined) {
    if (!Array.isArray(m.markers) || m.markers.length > 128) errors.push('markers must be an array of up to 128');
    else {
      m.markers.forEach((marker, i) => {
        if (typeof marker !== 'object' || marker === null) {
          errors.push(`markers[${i}] must be an object`);
          return;
        }
        const mk = marker as Record<string, unknown>;
        if (typeof mk.t !== 'number' || !Number.isFinite(mk.t) || mk.t < 0 || mk.t > 120) errors.push(`markers[${i}].t invalid`);
        if (typeof mk.label !== 'string' || !mk.label || mk.label.length > 64) errors.push(`markers[${i}].label invalid`);
      });
    }
  }
  if (typeof m.duration !== 'number' || !(m.duration > 0) || m.duration > 120) errors.push('duration must be 0..120s');
  if (m.loop !== undefined && typeof m.loop !== 'boolean') errors.push('loop must be boolean');
  if (m.fadeIn !== undefined && (typeof m.fadeIn !== 'number' || m.fadeIn < 0 || m.fadeIn > 10)) errors.push('fadeIn must be 0..10s');
  if (m.fadeOut !== undefined && (typeof m.fadeOut !== 'number' || m.fadeOut < 0 || m.fadeOut > 10)) errors.push('fadeOut must be 0..10s');
  if (m.priority !== undefined && (!Number.isInteger(m.priority) || Number(m.priority) < 0 || Number(m.priority) > 9)) errors.push('priority must be 0..9');
  if (!Array.isArray(m.tracks)) errors.push('tracks must be an array');
  else {
    if (m.tracks.length > 256) errors.push('tracks too many (max 256)');
    let keys = 0;
    m.tracks.forEach((t, i) => {
      if (typeof t !== 'object' || t === null) {
        errors.push(`tracks[${i}] must be an object`);
        return;
      }
      const tr = t as Record<string, unknown>;
      if (!['param', 'layer', 'part', 'effect', 'event', 'bone', 'ik'].includes(String(tr.target))) errors.push(`tracks[${i}].target unknown`);
      if (typeof tr.id !== 'string' || !tr.id || tr.id.length > 64) errors.push(`tracks[${i}].id invalid`);
      if (tr.mute !== undefined && typeof tr.mute !== 'boolean') errors.push(`tracks[${i}].mute must be boolean`);
      if (!Array.isArray(tr.keys) || tr.keys.length === 0) {
        errors.push(`tracks[${i}].keys must be non-empty`);
        return;
      }
      if (tr.keys.length > 512) errors.push(`tracks[${i}] too many keys`);
      keys += tr.keys.length;
      let prev = -1;
      tr.keys.forEach((k, ki) => {
        if (typeof k !== 'object' || k === null) {
          errors.push(`tracks[${i}].keys[${ki}] must be an object`);
          return;
        }
        const key = k as Record<string, unknown>;
        if (typeof key.t !== 'number' || key.t < 0 || key.t > 120) errors.push(`tracks[${i}].keys[${ki}].t invalid`);
        else if (key.t < prev) errors.push(`tracks[${i}].keys[${ki}].t must be sorted`);
        else prev = key.t;
        if (tr.target === 'event') {
          if (typeof key.v !== 'string' && typeof (key.v as Record<string, unknown>)?.value !== 'string') {
            errors.push(`tracks[${i}].keys[${ki}].v must be a string`);
          }
        } else if (tr.target === 'layer') {
          if (typeof key.v !== 'object' || key.v === null) errors.push(`tracks[${i}].keys[${ki}].v must be an SRT object`);
          else {
            for (const [f, n] of Object.entries(key.v as Record<string, unknown>)) {
              if (!LAYER_SRT_FIELDS.includes(f as (typeof LAYER_SRT_FIELDS)[number])) errors.push(`tracks[${i}].keys[${ki}].v.${f} unknown`);
              else if (typeof n !== 'number' || !Number.isFinite(n)) errors.push(`tracks[${i}].keys[${ki}].v.${f} must be a number`);
            }
          }
        } else if (tr.target === 'ik') {
          if (typeof key.v !== 'object' || key.v === null) errors.push(`tracks[${i}].keys[${ki}].v must be an IK object`);
          else {
            const v = key.v as Record<string, unknown>;
            if (typeof v.x !== 'number' || typeof v.y !== 'number') errors.push(`tracks[${i}].keys[${ki}].v must have x/y`);
            if (v.weight !== undefined && (typeof v.weight !== 'number' || v.weight < 0 || v.weight > 1)) {
              errors.push(`tracks[${i}].keys[${ki}].v.weight must be 0..1`);
            }
          }
        } else if (typeof key.v !== 'number' || !Number.isFinite(key.v)) {
          errors.push(`tracks[${i}].keys[${ki}].v must be a number`);
        }
        if (key.ease !== undefined && !['linear', 'smooth', 'in', 'out', 'inout', 'step'].includes(String(key.ease))) {
          errors.push(`tracks[${i}].keys[${ki}].ease unknown`);
        }
      });
    });
    if (keys > 4096) errors.push('too many keys (max 4096)');
  }
  return errors;
}

export function emptyMotion(name: string, duration = 2): SowMotionFile {
  return { Type: 'SoWLive Motion', version: 2, name, duration, fps: 60, loop: false, fadeIn: 0.3, fadeOut: 0.4, groups: ['tap'], priority: 2, tracks: [] };
}
export function evalMotionAt(motion: SowMotionFile, time: number): MotionOutput {
  const out = emptyMotionOutput();
  const t = Math.max(0, time);
  for (const tr of motion.tracks || []) {
    if (tr.target === 'param') {
      const v = evalNumberTrack(tr.keys, t);
      if (v !== null) out.params[tr.id] = v;
    } else if (tr.target === 'layer') {
      const part = evalLayerTrack(tr.keys, t);
      if (part) out.layers.set(tr.id, { ...part });
    } else if (tr.target === 'part') {
      const v = evalNumberTrack(tr.keys, t);
      if (v !== null) out.parts.set(tr.id, v);
    } else if (tr.target === 'bone') {
      const v = evalNumberTrack(tr.keys, t);
      if (v !== null) out.bones.set(tr.id, v);
    } else if (tr.target === 'ik') {
      const v = evalIkTrack(tr.keys, t);
      if (v) out.ik.set(tr.id, v);
    } else if (tr.target === 'effect') {
      const v = evalNumberTrack(tr.keys, t);
      if (v !== null) out.effects.set(tr.id, Math.max(0, Math.min(1, v)));
    }
  }
  return out;
}

function key(time: number, v: number | Record<string, number | string>, ease: SowMotionEase = 'smooth'): SowMotionKey {
  return { t: time, v, ease };
}

export function presetMotions(): SowMotionFile[] {
  return [
    {
      Type: 'SoWLive Motion', name: 'wave', duration: 2.2, fps: 60, loop: false,
      fadeIn: 0.3, fadeOut: 0.5, groups: ['tap', 'greet'], priority: 2,
      tracks: [
        { target: 'bone', id: 'upperarm_R', keys: [key(0, 0), key(0.52, -42), key(1.42, -39), key(2.12, 0)] },
        { target: 'bone', id: 'forearm_R', keys: [key(0, 0), key(0.12, -6), key(0.58, -119), key(0.84, -108), key(1.12, -122), key(1.4, -109), key(1.62, -98), key(2.16, 0)] },
        { target: 'bone', id: 'hand_R', keys: [key(0, 0), key(0.46, 8), key(0.67, -16), key(0.94, 13), key(1.2, -15), key(1.48, 10), key(1.9, 0)] },
        { target: 'param', id: 'SowMouthForm', keys: [key(0, 0), key(0.5, 0.55), key(1.8, 0.55), key(2.2, 0)] },
        { target: 'param', id: 'SowEyeLSmile', keys: [key(0, 0), key(0.5, 0.4), key(1.8, 0.4), key(2.2, 0)] },
        { target: 'param', id: 'SowEyeRSmile', keys: [key(0, 0), key(0.5, 0.4), key(1.8, 0.4), key(2.2, 0)] },
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.5, 4.5), key(1.5, 3.0), key(2.2, 0)] },
        { target: 'event', id: 'expression', keys: [{ t: 0, v: 'joy' }] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'point', duration: 1.8, fps: 60, loop: false,
      fadeIn: 0.2, fadeOut: 0.4, groups: ['talk', 'gesture'], priority: 2,
      tracks: [
        { target: 'bone', id: 'upperarm_R', keys: [key(0, 0), key(0.4, -62, 'out'), key(1.35, -55), key(1.8, 0)] },
        { target: 'bone', id: 'forearm_R', keys: [key(0, 0), key(0.4, 8, 'out'), key(1.35, 4), key(1.8, 0)] },
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.4, 3.5), key(1.5, 2.5), key(1.8, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'shrug', duration: 1.6, fps: 60, loop: false,
      fadeIn: 0.2, fadeOut: 0.4, groups: ['react', 'gesture'], priority: 2,
      tracks: [
        { target: 'bone', id: 'upperarm_L', keys: [key(0, 0), key(0.35, 22, 'out'), key(1.15, 20), key(1.6, 0)] },
        { target: 'bone', id: 'upperarm_R', keys: [key(0, 0), key(0.35, -22, 'out'), key(1.15, -20), key(1.6, 0)] },
        { target: 'bone', id: 'spine', keys: [key(0, 0), key(0.35, -2.5), key(1.15, -2), key(1.6, 0)] },
        { target: 'param', id: 'SowBrowLY', keys: [key(0, 0), key(0.35, 0.7), key(1.15, 0.7), key(1.6, 0)] },
        { target: 'param', id: 'SowBrowRY', keys: [key(0, 0), key(0.35, 0.7), key(1.15, 0.7), key(1.6, 0)] },
        { target: 'param', id: 'SowMouthForm', keys: [key(0, 0), key(0.35, -0.25), key(1.3, -0.25), key(1.6, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'hands_on_hips', duration: 2.0, fps: 60, loop: false,
      fadeIn: 0.25, fadeOut: 0.45, groups: ['gesture', 'react'], priority: 2,
      tracks: [
        { target: 'bone', id: 'upperarm_L', keys: [key(0, 0), key(0.45, 32, 'out'), key(1.45, 30), key(2.0, 0)] },
        { target: 'bone', id: 'forearm_L', keys: [key(0, 0), key(0.45, -64, 'out'), key(1.45, -60), key(2.0, 0)] },
        { target: 'bone', id: 'upperarm_R', keys: [key(0, 0), key(0.45, -32, 'out'), key(1.45, -30), key(2.0, 0)] },
        { target: 'bone', id: 'forearm_R', keys: [key(0, 0), key(0.45, 64, 'out'), key(1.45, 60), key(2.0, 0)] },
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.45, -2.5), key(1.5, -2), key(2.0, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'reach', duration: 2.0, fps: 60, loop: false,
      fadeIn: 0.2, fadeOut: 0.45, groups: ['gesture', 'greet'], priority: 2,
      tracks: [
        { target: 'bone', id: 'upperarm_R', keys: [key(0, 0), key(0.55, -29), key(1.34, -26), key(1.94, 0)] },
        { target: 'bone', id: 'forearm_R', keys: [key(0, 0), key(0.36, -52), key(0.69, -40), key(1.4, -42), key(2, 0)] },
        { target: 'bone', id: 'hand_R', keys: [key(0, 0), key(0.38, 12), key(0.72, -7), key(1.45, -5), key(1.92, 0)] },
        { target: 'param', id: 'SowAngleX', keys: [key(0, 0), key(0.5, 5), key(1.4, 5), key(2.0, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'arms_crossed', duration: 2.2, fps: 60, loop: false,
      fadeIn: 0.25, fadeOut: 0.5, groups: ['gesture', 'react'], priority: 2,
      tracks: [
        { target: 'bone', id: 'upperarm_L', keys: [key(0, 0), key(0.5, 7, 'inout'), key(1.6, 5), key(2.2, 0)] },
        { target: 'bone', id: 'forearm_L', keys: [key(0, 0), key(0.5, -126, 'inout'), key(1.6, -124), key(2.2, 0)] },
        { target: 'bone', id: 'upperarm_R', keys: [key(0, 0), key(0.5, -7, 'inout'), key(1.6, -5), key(2.2, 0)] },
        { target: 'bone', id: 'forearm_R', keys: [key(0, 0), key(0.5, 126, 'inout'), key(1.6, 124), key(2.2, 0)] },
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.5, 2.5), key(1.7, 2), key(2.2, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'dance_sway', duration: 3.2, fps: 60, loop: true,
      fadeIn: 0.3, fadeOut: 0.5, groups: ['gesture', 'idle'], priority: 1,
      tracks: [
        { target: 'bone', id: 'spine', keys: [key(0, 0), key(0.8, 5, 'inout'), key(1.6, 0), key(2.4, -5, 'inout'), key(3.2, 0)] },
        { target: 'bone', id: 'upperarm_L', keys: [key(0, 0), key(0.8, 18, 'inout'), key(1.6, 0), key(2.4, -12, 'inout'), key(3.2, 0)] },
        { target: 'bone', id: 'upperarm_R', keys: [key(0, 0), key(0.8, -18, 'inout'), key(1.6, 0), key(2.4, 12, 'inout'), key(3.2, 0)] },
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.8, 5), key(1.6, 0), key(2.4, -5), key(3.2, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'nod', duration: 1.3, fps: 60, loop: false,
      fadeIn: 0.15, fadeOut: 0.35, groups: ['talk', 'react'], priority: 1,
      tracks: [
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.15, -2.5, 'out'), key(0.45, 10.0, 'inout'), key(0.85, -1.5), key(1.3, 0)] },
        { target: 'param', id: 'SowBodyAngleY', keys: [key(0, 0), key(0.45, 3.5, 'inout'), key(0.85, -0.8), key(1.3, 0)] },
        { target: 'param', id: 'SowEyeBallY', keys: [key(0, 0), key(0.15, 0.2), key(0.45, -0.35), key(1.3, 0)] },
        { target: 'param', id: 'SowEyeLOpen', keys: [key(0, 0), key(0.45, -0.25), key(0.85, 0), key(1.3, 0)] },
        { target: 'param', id: 'SowEyeROpen', keys: [key(0, 0), key(0.45, -0.25), key(0.85, 0), key(1.3, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'deep_nod', duration: 1.8, fps: 60, loop: false,
      fadeIn: 0.2, fadeOut: 0.4, groups: ['greet', 'react'], priority: 2,
      tracks: [
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.2, -3.0), key(0.65, 14.0, 'inout'), key(1.2, 14.0), key(1.8, 0)] },
        { target: 'param', id: 'SowBodyAngleY', keys: [key(0, 0), key(0.65, 6.0, 'inout'), key(1.2, 6.0), key(1.8, 0)] },
        { target: 'param', id: 'SowShoulderY', keys: [key(0, 0), key(0.65, 0.35), key(1.2, 0.35), key(1.8, 0)] },
        { target: 'param', id: 'SowEyeLOpen', keys: [key(0, 0), key(0.65, -0.6), key(1.2, -0.6), key(1.8, 0)] },
        { target: 'param', id: 'SowEyeROpen', keys: [key(0, 0), key(0.65, -0.6), key(1.2, -0.6), key(1.8, 0)] },
        { target: 'param', id: 'SowMouthForm', keys: [key(0, 0), key(0.65, 0.3), key(1.5, 0.3), key(1.8, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'shake_head', duration: 1.5, fps: 60, loop: false,
      fadeIn: 0.15, fadeOut: 0.35, groups: ['talk', 'react'], priority: 1,
      tracks: [
        { target: 'param', id: 'SowAngleX', keys: [key(0, 0), key(0.35, -11.0, 'inout'), key(0.70, 10.0, 'inout'), key(1.05, -4.0), key(1.5, 0)] },
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.35, -4.0), key(0.70, 3.5), key(1.05, -1.5), key(1.5, 0)] },
        { target: 'param', id: 'SowBodyAngleX', keys: [key(0, 0), key(0.35, -3.0), key(0.70, 2.5), key(1.5, 0)] },
        { target: 'param', id: 'SowEyeBallX', keys: [key(0, 0), key(0.12, -0.5), key(0.35, -0.2), key(0.70, 0.4), key(1.5, 0)] },
        { target: 'param', id: 'SowBrowLAngle', keys: [key(0, 0), key(0.35, 0.3), key(1.05, 0.3), key(1.5, 0)] },
        { target: 'param', id: 'SowBrowRAngle', keys: [key(0, 0), key(0.35, 0.3), key(1.05, 0.3), key(1.5, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'bounce', duration: 1.6, fps: 60, loop: false,
      fadeIn: 0.15, fadeOut: 0.35, groups: ['tap', 'react'], priority: 2,
      tracks: [
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.12, 3.0), key(0.40, -6.0, 'out'), key(0.75, 4.0), key(1.10, -2.0), key(1.6, 0)] },
        { target: 'param', id: 'SowBodyAngleY', keys: [key(0, 0), key(0.12, 1.5), key(0.40, -3.0, 'out'), key(0.75, 2.0), key(1.6, 0)] },
        { target: 'param', id: 'SowShoulderY', keys: [key(0, 0), key(0.12, -0.25), key(0.40, 0.65, 'out'), key(0.75, -0.3), key(1.10, 0.25), key(1.6, 0)] },
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.40, 4.5), key(1.10, -2.0), key(1.6, 0)] },
        { target: 'param', id: 'SowEyeLSmile', keys: [key(0, 0), key(0.40, 0.85), key(1.20, 0.85), key(1.6, 0)] },
        { target: 'param', id: 'SowEyeRSmile', keys: [key(0, 0), key(0.40, 0.85), key(1.20, 0.85), key(1.6, 0)] },
        { target: 'param', id: 'SowCheek', keys: [key(0, 0), key(0.40, 0.55), key(1.20, 0.55), key(1.6, 0)] },
        { target: 'param', id: 'SowMouthForm', keys: [key(0, 0), key(0.40, 0.65), key(1.20, 0.65), key(1.6, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'giggle', duration: 1.6, fps: 60, loop: false,
      fadeIn: 0.15, fadeOut: 0.35, groups: ['tap', 'react'], priority: 2,
      tracks: [
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.35, -8.0, 'out'), key(1.2, -6.0), key(1.6, 0)] },
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.35, -3.0), key(0.55, 1.5), key(0.75, -2.0), key(0.95, 1.0), key(1.6, 0)] },
        { target: 'param', id: 'SowShoulderY', keys: [key(0, 0), key(0.35, 0.5), key(0.55, 0.2), key(0.75, 0.45), key(1.6, 0)] },
        { target: 'param', id: 'SowEyeLOpen', keys: [key(0, 0), key(0.35, -0.85), key(1.2, -0.85), key(1.6, 0)] },
        { target: 'param', id: 'SowEyeLSmile', keys: [key(0, 0), key(0.35, 0.95), key(1.2, 0.95), key(1.6, 0)] },
        { target: 'param', id: 'SowEyeRSmile', keys: [key(0, 0), key(0.35, 0.45), key(1.2, 0.45), key(1.6, 0)] },
        { target: 'param', id: 'SowCheek', keys: [key(0, 0), key(0.35, 0.65), key(1.2, 0.65), key(1.6, 0)] },
        { target: 'param', id: 'SowMouthForm', keys: [key(0, 0), key(0.35, 0.65), key(1.2, 0.65), key(1.6, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'pet_happy', duration: 1.8, fps: 60, loop: false,
      fadeIn: 0.2, fadeOut: 0.4, groups: ['tap', 'react'], priority: 2,
      tracks: [
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.45, 9.5, 'out'), key(1.3, 8.0), key(1.8, 0)] },
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.45, -4.0), key(1.3, -3.0), key(1.8, 0)] },
        { target: 'param', id: 'SowAngleX', keys: [key(0, 0), key(0.45, -5.0), key(1.3, -4.0), key(1.8, 0)] },
        { target: 'param', id: 'SowShoulderY', keys: [key(0, 0), key(0.45, 0.5), key(1.3, 0.45), key(1.8, 0)] },
        { target: 'param', id: 'SowEyeLSmile', keys: [key(0, 0), key(0.35, 0.95), key(1.4, 0.95), key(1.8, 0)] },
        { target: 'param', id: 'SowEyeRSmile', keys: [key(0, 0), key(0.35, 0.95), key(1.4, 0.95), key(1.8, 0)] },
        { target: 'param', id: 'SowEyeLOpen', keys: [key(0, 0), key(0.35, -0.85), key(1.4, -0.85), key(1.8, 0)] },
        { target: 'param', id: 'SowEyeROpen', keys: [key(0, 0), key(0.35, -0.85), key(1.4, -0.85), key(1.8, 0)] },
        { target: 'param', id: 'SowCheek', keys: [key(0, 0), key(0.35, 0.85), key(1.4, 0.85), key(1.8, 0)] },
        { target: 'param', id: 'SowMouthForm', keys: [key(0, 0), key(0.35, 0.65), key(1.4, 0.65), key(1.8, 0)] },
        { target: 'param', id: 'SowBreath', keys: [key(0, 0), key(0.60, 0.7), key(1.4, 0.5), key(1.8, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'curious_tilt', duration: 1.8, fps: 60, loop: false,
      fadeIn: 0.2, fadeOut: 0.4, groups: ['talk', 'react'], priority: 2,
      tracks: [
        { target: 'param', id: 'SowEyeBallX', keys: [key(0, 0), key(0.18, 0.65), key(1.2, 0.65), key(1.8, 0)] },
        { target: 'param', id: 'SowEyeBallY', keys: [key(0, 0), key(0.18, 0.2), key(1.2, 0.2), key(1.8, 0)] },
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.50, 9.5, 'out'), key(1.3, 8.5), key(1.8, 0)] },
        { target: 'param', id: 'SowAngleX', keys: [key(0, 0), key(0.50, 6.0), key(1.3, 5.0), key(1.8, 0)] },
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.50, -2.5), key(1.3, -2.0), key(1.8, 0)] },
        { target: 'param', id: 'SowBrowLY', keys: [key(0, 0), key(0.40, 0.6), key(1.3, 0.6), key(1.8, 0)] },
        { target: 'param', id: 'SowBrowRY', keys: [key(0, 0), key(0.40, 0.1), key(1.3, 0.1), key(1.8, 0)] },
        { target: 'param', id: 'SowMouthForm', keys: [key(0, 0), key(0.40, 0.25), key(1.3, 0.25), key(1.8, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'shy_fidget', duration: 2.0, fps: 60, loop: false,
      fadeIn: 0.25, fadeOut: 0.45, groups: ['react', 'tap'], priority: 2,
      tracks: [
        { target: 'param', id: 'SowAngleX', keys: [key(0, 0), key(0.40, -9.0), key(1.4, -7.0), key(2.0, 0)] },
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.40, 7.0), key(1.4, 5.0), key(2.0, 0)] },
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.40, -6.0), key(1.4, -4.5), key(2.0, 0)] },
        { target: 'param', id: 'SowShoulderY', keys: [key(0, 0), key(0.40, 0.6), key(1.4, 0.5), key(2.0, 0)] },
        { target: 'param', id: 'SowEyeBallX', keys: [key(0, 0), key(0.30, -0.45), key(1.2, 0.25), key(2.0, 0)] },
        { target: 'param', id: 'SowEyeBallY', keys: [key(0, 0), key(0.30, -0.6), key(1.2, -0.1), key(2.0, 0)] },
        { target: 'param', id: 'SowEyeLOpen', keys: [key(0, 0), key(0.35, -0.45), key(1.4, -0.45), key(2.0, 0)] },
        { target: 'param', id: 'SowEyeROpen', keys: [key(0, 0), key(0.35, -0.45), key(1.4, -0.45), key(2.0, 0)] },
        { target: 'param', id: 'SowCheek', keys: [key(0, 0), key(0.40, 0.95), key(1.5, 0.85), key(2.0, 0)] },
        { target: 'param', id: 'SowMouthForm', keys: [key(0, 0), key(0.40, -0.25), key(1.4, -0.2), key(2.0, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'surprise_recoil', duration: 1.5, fps: 60, loop: false,
      fadeIn: 0.1, fadeOut: 0.35, groups: ['react'], priority: 3,
      tracks: [
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.22, -8.0, 'out'), key(0.70, -7.0), key(1.5, 0)] },
        { target: 'param', id: 'SowBodyAngleY', keys: [key(0, 0), key(0.22, -5.0, 'out'), key(0.70, -4.0), key(1.5, 0)] },
        { target: 'param', id: 'SowShoulderY', keys: [key(0, 0), key(0.22, 0.75, 'out'), key(0.70, 0.65), key(1.5, 0)] },
        { target: 'param', id: 'SowBrowLY', keys: [key(0, 0), key(0.20, 0.8), key(0.80, 0.8), key(1.5, 0)] },
        { target: 'param', id: 'SowBrowRY', keys: [key(0, 0), key(0.20, 0.8), key(0.80, 0.8), key(1.5, 0)] },
        { target: 'param', id: 'SowEyeLOpen', keys: [key(0, 0), key(0.20, 0.3), key(0.80, 0.3), key(1.5, 0)] },
        { target: 'param', id: 'SowEyeROpen', keys: [key(0, 0), key(0.20, 0.3), key(0.80, 0.3), key(1.5, 0)] },
        { target: 'param', id: 'SowMouthOpen', keys: [key(0, 0), key(0.22, 0.35), key(0.75, 0.35), key(1.5, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'angry_shake', duration: 1.5, fps: 60, loop: false,
      fadeIn: 0.15, fadeOut: 0.35, groups: ['tap', 'react'], priority: 2,
      tracks: [
        { target: 'param', id: 'SowAngleX', keys: [key(0, 0), key(0.52, -1.6), key(1.05, -1.3), key(1.5, 0)] },
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.55, 0.85), key(1.05, 0.6), key(1.5, 0)] },
        { target: 'param', id: 'SowShoulderY', keys: [key(0, 0), key(0.22, 0.5), key(1.10, 0.45), key(1.5, 0)] },
        { target: 'param', id: 'SowBrowLAngle', keys: [key(0, 0), key(0.20, 0.75), key(1.10, 0.75), key(1.5, 0)] },
        { target: 'param', id: 'SowBrowRAngle', keys: [key(0, 0), key(0.20, 0.75), key(1.10, 0.75), key(1.5, 0)] },
        { target: 'param', id: 'SowBrowLY', keys: [key(0, 0), key(0.20, -0.45), key(1.10, -0.45), key(1.5, 0)] },
        { target: 'param', id: 'SowBrowRY', keys: [key(0, 0), key(0.20, -0.45), key(1.10, -0.45), key(1.5, 0)] },
        { target: 'param', id: 'SowMouthForm', keys: [key(0, 0), key(0.20, -0.55), key(1.10, -0.55), key(1.5, 0)] },
        { target: 'event', id: 'expression', keys: [{ t: 0, v: 'anger' }] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'pout', duration: 1.7, fps: 60, loop: false,
      fadeIn: 0.15, fadeOut: 0.35, groups: ['react', 'tap'], priority: 2,
      tracks: [
        { target: 'param', id: 'SowAngleX', keys: [key(0, 0), key(0.35, -15.0, 'out'), key(1.2, -14.0), key(1.7, 0)] },
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.35, -5.0), key(1.2, -4.0), key(1.7, 0)] },
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.35, -3.0), key(1.2, -2.5), key(1.7, 0)] },
        { target: 'param', id: 'SowEyeBallX', keys: [key(0, 0), key(0.30, 0.65), key(1.2, 0.65), key(1.7, 0)] },
        { target: 'param', id: 'SowEyeBallY', keys: [key(0, 0), key(0.30, -0.15), key(1.2, -0.15), key(1.7, 0)] },
        { target: 'param', id: 'SowShoulderY', keys: [key(0, 0), key(0.35, 0.45), key(1.2, 0.4), key(1.7, 0)] },
        { target: 'param', id: 'SowEyeLOpen', keys: [key(0, 0), key(0.35, -0.35), key(1.2, -0.35), key(1.7, 0)] },
        { target: 'param', id: 'SowEyeROpen', keys: [key(0, 0), key(0.35, -0.35), key(1.2, -0.35), key(1.7, 0)] },
        { target: 'param', id: 'SowMouthForm', keys: [key(0, 0), key(0.30, -0.45), key(1.2, -0.45), key(1.7, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'sad_nod', duration: 1.8, fps: 60, loop: false,
      fadeIn: 0.25, fadeOut: 0.45, groups: ['tap', 'react'], priority: 2,
      tracks: [
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.45, 11.5, 'in'), key(1.0, 11.5), key(1.8, 0)] },
        { target: 'param', id: 'SowBodyAngleY', keys: [key(0, 0), key(0.45, 4.0, 'in'), key(1.0, 4.0), key(1.8, 0)] },
        { target: 'param', id: 'SowAngleZ', keys: [key(0, 0), key(0.45, -3.5), key(1.0, -3.5), key(1.8, 0)] },
        { target: 'param', id: 'SowShoulderY', keys: [key(0, 0), key(0.45, -0.4), key(1.0, -0.4), key(1.8, 0)] },
        { target: 'param', id: 'SowEyeBallY', keys: [key(0, 0), key(0.40, -0.65), key(1.1, -0.65), key(1.8, 0)] },
        { target: 'param', id: 'SowBrowLY', keys: [key(0, 0), key(0.40, -0.5), key(1.2, -0.5), key(1.8, 0)] },
        { target: 'param', id: 'SowBrowRY', keys: [key(0, 0), key(0.40, -0.5), key(1.2, -0.5), key(1.8, 0)] },
        { target: 'param', id: 'SowBrowLAngle', keys: [key(0, 0), key(0.40, -0.6), key(1.2, -0.6), key(1.8, 0)] },
        { target: 'param', id: 'SowBrowRAngle', keys: [key(0, 0), key(0.40, -0.6), key(1.2, -0.6), key(1.8, 0)] },
        { target: 'param', id: 'SowMouthForm', keys: [key(0, 0), key(0.40, -0.55), key(1.2, -0.55), key(1.8, 0)] },
        { target: 'param', id: 'SowBreath', keys: [key(0, 0), key(0.80, 0.7), key(1.4, 0.4), key(1.8, 0)] },
        { target: 'event', id: 'expression', keys: [{ t: 0, v: 'sadness' }] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'bow', duration: 2.0, fps: 60, loop: false,
      fadeIn: 0.35, fadeOut: 0.5, groups: ['greet'], priority: 2,
      tracks: [
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.7, 16, 'inout'), key(1.3, 16), key(2.0, 0)] },
        { target: 'param', id: 'SowBodyAngleY', keys: [key(0, 0), key(0.7, 7, 'inout'), key(1.3, 7), key(2.0, 0)] },
        { target: 'param', id: 'SowEyeLOpen', keys: [key(0, 0), key(0.7, -0.5), key(1.3, -0.5), key(2.0, 0)] },
        { target: 'param', id: 'SowEyeROpen', keys: [key(0, 0), key(0.7, -0.5), key(1.3, -0.5), key(2.0, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'look_left', duration: 1.6, fps: 60, loop: false,
      fadeIn: 0.25, fadeOut: 0.4, groups: ['talk'], priority: 1,
      tracks: [
        { target: 'param', id: 'SowAngleX', keys: [key(0, 0), key(0.5, -12, 'inout'), key(1.1, -12), key(1.6, 0)] },
        { target: 'param', id: 'SowEyeBallX', keys: [key(0, 0), key(0.5, -0.7, 'inout'), key(1.1, -0.7), key(1.6, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'look_right', duration: 1.6, fps: 60, loop: false,
      fadeIn: 0.25, fadeOut: 0.4, groups: ['talk'], priority: 1,
      tracks: [
        { target: 'param', id: 'SowAngleX', keys: [key(0, 0), key(0.5, 12, 'inout'), key(1.1, 12), key(1.6, 0)] },
        { target: 'param', id: 'SowEyeBallX', keys: [key(0, 0), key(0.5, 0.7, 'inout'), key(1.1, 0.7), key(1.6, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'idle_sway', duration: 4.0, fps: 60, loop: true,
      fadeIn: 0.8, fadeOut: 0.8, groups: ['idle'], priority: 0,
      tracks: [
        { target: 'param', id: 'SowAngleX', keys: [key(0, 0), key(1.0, 2.5), key(2.0, 0), key(3.0, -2.5), key(4.0, 0)] },
        { target: 'param', id: 'SowBreath', keys: [key(0, 0), key(2.0, 0.5), key(4.0, 0)] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'greet', duration: 2.4, fps: 60, loop: false,
      fadeIn: 0.3, fadeOut: 0.5, groups: ['greet', 'tap'], priority: 2,
      tracks: [
        { target: 'layer', id: 'arm_R', keys: [key(0, { rot: 0, y: 0 }), key(0.4, { rot: -25, y: -18 }, 'out'), key(0.8, { rot: -35, y: -24 }), key(1.2, { rot: -25, y: -18 }, 'inout'), key(1.8, { rot: 0, y: 0 })] },
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(0.5, 5, 'inout'), key(1.2, 5), key(1.8, 0)] },
        { target: 'param', id: 'SowMouthForm', keys: [key(0, 0), key(0.4, 0.5), key(1.6, 0.5), key(2.2, 0)] },
        { target: 'event', id: 'expression', keys: [{ t: 0, v: 'joy' }] },
      ],
    },
    {
      Type: 'SoWLive Motion', name: 'sleep', duration: 4.0, fps: 60, loop: true,
      fadeIn: 1.0, fadeOut: 1.0, groups: ['idle'], priority: 0,
      tracks: [
        { target: 'param', id: 'SowEyeLOpen', keys: [key(0, 0), key(1.0, -0.9), key(3.5, -0.9), key(4.0, 0)] },
        { target: 'param', id: 'SowEyeROpen', keys: [key(0, 0), key(1.0, -0.9), key(3.5, -0.9), key(4.0, 0)] },
        { target: 'param', id: 'SowAngleY', keys: [key(0, 0), key(1.5, 6, 'inout'), key(3.5, 6), key(4.0, 0)] },
        { target: 'param', id: 'SowBreath', keys: [key(0, 0.2), key(2.0, 0.7), key(4.0, 0.2)] },
      ],
    },
  ];
}
