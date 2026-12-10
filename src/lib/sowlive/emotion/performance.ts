import type { SowAnchors, SowArmProfile, SowEmotionStyle, SowSkeleton } from '../types';
import { clampSowParam } from '../params';
import type { BodyParamId, BoneRole, RigTier } from './rig';
import { boneForRole, resolveRigRoles, type RigRoles } from './rig';
import { calibrateArmProfile, fallbackArmProfile } from './arm-profile';
import {
  addPose,
  armChannelsToBones,
  clonePose,
  emptyPose,
  lerpPose,
  smoothstep,
  type EmotionPoseSnapshot,
} from './channels';
import { EMOTION_ACTS, EMOTION_ACCENTS, actVariant, canonicalEmotion, type AccentId, type AccentSpec } from './acts';
import {
  anchorHead,
  chinY,
  emotionTorso,
  guardArmBones,
  type EmotionTorso,
  type HeadEllipse,
} from './safety';

export interface EmotionBodyContext {
  skeleton: SowSkeleton;
  roles: RigRoles;
  anchors?: SowAnchors | null;
  canvasW: number;
  canvasH: number;
  armsEnabled: { L: boolean; R: boolean };
  head: HeadEllipse;
  torso: EmotionTorso | null;
  chin: number;
  baseBones?: ReadonlyMap<string, number>;
}

export interface EmotionBodyOutput {
  bones: Record<string, number>;
  params: Record<string, number>;
  ik: Record<string, { x: number; y: number; weight: number; natural?: boolean; bend?: 1 | -1 }>;
  weight: number;
}

export interface EmotionBodyClaims {
  bones?: Map<string, number>;
  params?: Map<string, number>;
  ik?: Map<string, number>;
}

export interface EmotionBodyDebugState {
  current: string;
  pending: string | null;
  blend: number;
  intensity: number;
  accent: AccentId | null;
  tier: RigTier;
  variant: 'A' | 'B' | 'C';
  profileSource: 'auto' | 'manual' | 'fallback';
}

export interface EmotionPerformanceSettings {
  style?: SowEmotionStyle;
  gestureDensity?: number;
  variant?: 'A' | 'B' | 'C';
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

function styleAmplitude(style: SowEmotionStyle): number {
  switch (style) {
    case 'calm': return 0.72;
    case 'expressive': return 1.22;
    case 'playful': return 1.12;
    default: return 1;
  }
}

function styleSpeed(style: SowEmotionStyle): number {
  switch (style) {
    case 'calm': return 0.78;
    case 'expressive': return 1.35;
    case 'playful': return 1.2;
    default: return 1;
  }
}

function scaleArms(pose: EmotionPoseSnapshot, scale: number): EmotionPoseSnapshot {
  if (Math.abs(scale - 1) < 0.0001) return pose;
  for (const side of ['L', 'R'] as const) {
    const a = pose.arms[side];
    pose.arms[side] = {
      lift: a.lift * scale,
      spread: a.spread * scale,
      elbow: a.elbow * scale,
      wrist: a.wrist * scale,
      shoulder: a.shoulder * scale,
    };
  }
  return pose;
}

const NEUTRAL_OUTPUT: EmotionBodyOutput = { bones: {}, params: {}, ik: {}, weight: 0 };

export function renderPose(
  pose: EmotionPoseSnapshot,
  ctx: EmotionBodyContext,
  profile: SowArmProfile,
  intensity: number,
  baseBones?: ReadonlyMap<string, number>,
): EmotionBodyOutput {
  const weight = Math.max(0, Math.min(1, intensity));
  if (weight <= 0.001) return NEUTRAL_OUTPUT;
  const base = baseBones || ctx.baseBones;
  const boneDeltas = new Map<string, number>();
  if (base) {
    for (const [id, value] of base) boneDeltas.set(id, value);
  }
  for (const [role, value] of Object.entries(pose.bones) as Array<[BoneRole, number]>) {
    const bone = boneForRole(ctx.roles, role);
    if (!bone || !Number.isFinite(value)) continue;
    boneDeltas.set(bone.id, (boneDeltas.get(bone.id) || 0) + value);
  }
  for (const side of ['L', 'R'] as const) {
    if (!ctx.armsEnabled[side] || !profile[side].enabled) continue;
    const armBones = armChannelsToBones(profile, ctx.roles, side, pose.arms[side]);
    for (const [id, value] of Object.entries(armBones)) {
      if (!Number.isFinite(value)) continue;
      boneDeltas.set(id, (boneDeltas.get(id) || 0) + value);
    }
  }
  for (const side of ['L', 'R'] as const) {
    if (!ctx.armsEnabled[side] || !profile[side].enabled) continue;
    guardArmBones(
      ctx.skeleton,
      ctx.roles,
      side,
      boneDeltas,
      ctx.head,
      ctx.torso,
      ctx.canvasW,
      ctx.canvasH,
      profile[side],
      ctx.chin,
    );
  }
  const bones: Record<string, number> = {};
  for (const [id, value] of boneDeltas) {
    const authored = base?.get(id) ?? 0;
    const v = (value - authored) * weight;
    if (Math.abs(v) > 0.001) bones[id] = v;
  }
  const params: Record<string, number> = {};
  for (const [id, value] of Object.entries(pose.params) as Array<[BodyParamId, number]>) {
    if (!Number.isFinite(value)) continue;
    const v = value * weight;
    if (Math.abs(v) > 0.0001) params[id] = clampSowParam(id, v);
  }
  if (!ctx.armsEnabled.L && !ctx.armsEnabled.R) delete params.SowShoulderY;
  const hasOutput = Object.keys(bones).length > 0 || Object.keys(params).length > 0;
  return { bones, params, ik: {}, weight: hasOutput ? weight : 0 };
}

function contextFor(skeleton: SowSkeleton, anchors: SowAnchors | null, canvasW: number, canvasH: number): EmotionBodyContext {
  const roles = resolveRigRoles(skeleton);
  const w = Math.max(1, canvasW);
  const h = Math.max(1, canvasH);
  const head = anchorHead(anchors, skeleton, w, h);
  const torso = emotionTorso(anchors, skeleton);
  return {
    skeleton,
    roles,
    anchors,
    canvasW: w,
    canvasH: h,
    armsEnabled: { L: true, R: true },
    head,
    torso,
    chin: chinY(anchors, head),
  };
}

export class EmotionBodyEngine {
  private ctx: EmotionBodyContext | null = null;
  private roles: RigRoles | null = null;
  private baseBones = new Map<string, number>();
  private profile: SowArmProfile = fallbackArmProfile();
  private manualProfile: SowArmProfile | null = null;
  private current = 'neutral';
  private armSafety = { L: true, R: true };
  private fromPose: EmotionPoseSnapshot = emptyPose();
  private toPose: EmotionPoseSnapshot = emptyPose();
  private fromIntensity = 1;
  private toIntensity = 1;
  private blend = 1;
  private blendDuration = 0.4;
  private holdUntil = 0;
  private pending: { emotion: string; intensity: number } | null = null;
  private accent: { id: AccentId; start: number; duration: number; pose: EmotionPoseSnapshot; spec: AccentSpec } | null = null;
  private nextAccentAt = 0;
  private lastAccent: AccentId | null = null;
  private enabled = true;
  private smoothedBones = new Map<string, number>();
  private smoothedParams = new Map<string, number>();
  private style: SowEmotionStyle = 'natural';
  private gestureDensity = 0.65;
  private variant: 'A' | 'B' | 'C' = 'A';
  private rand: () => number;

  constructor(seed = 0x9e3779b9) {
    this.rand = mulberry32(seed >>> 0);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  setArmSafety(safety: { L: boolean; R: boolean }): void {
    this.armSafety = { L: safety.L !== false, R: safety.R !== false };
    if (this.ctx) {
      this.ctx.armsEnabled = { ...this.armSafety };
      this.profile = this.resolveProfile();
    }
  }

  setArmProfile(profile: SowArmProfile | null): void {
    this.manualProfile = profile;
    if (this.ctx) this.profile = this.resolveProfile();
  }

  setBaseBonePose(base: ReadonlyMap<string, number> | Record<string, number> | null): void {
    this.baseBones = base instanceof Map ? new Map(base) : new Map(Object.entries(base || {}));
    if (this.ctx) this.ctx.baseBones = this.baseBones;
  }

  setPerformance(settings: EmotionPerformanceSettings): void {
    const prevStyle = this.style;
    const prevVariant = this.variant;
    if (settings.style) this.style = settings.style;
    if (settings.variant) this.variant = settings.variant;
    if (settings.gestureDensity !== undefined) {
      this.gestureDensity = clamp01(Number(settings.gestureDensity));
    }
    if (!this.ctx) return;
    const act = EMOTION_ACTS[this.current];
    if (!act) return;
    if (prevVariant !== this.variant) {
      this.toPose = scaleArms(clonePose(actVariant(act, this.variant).base), styleAmplitude(this.style));
      this.fromPose = this.currentPose();
      this.blend = 0;
      this.blendDuration = Math.min(this.blendDuration, 0.3);
    } else if (prevStyle !== this.style) {
      this.toPose = scaleArms(clonePose(actVariant(act, this.variant).base), styleAmplitude(this.style));
      this.fromPose = scaleArms(clonePose(this.fromPose), 1);
    }
  }

  setContext(
    skeleton: SowSkeleton | null,
    anchors: SowAnchors | null,
    canvasW: number,
    canvasH: number,
    profile?: SowArmProfile | null,
    baseBones?: ReadonlyMap<string, number> | Record<string, number> | null,
  ): void {
    this.roles = resolveRigRoles(skeleton);
    this.manualProfile = profile || null;
    this.baseBones = baseBones instanceof Map ? new Map(baseBones) : new Map(Object.entries(baseBones || {}));
    if (skeleton && Array.isArray(skeleton.bones) && skeleton.bones.length > 0) {
      const w = Math.max(1, canvasW);
      const h = Math.max(1, canvasH);
      const head = anchorHead(anchors, skeleton, w, h);
      const torso = emotionTorso(anchors, skeleton);
      this.ctx = {
        skeleton,
        roles: this.roles,
        anchors,
        canvasW: w,
        canvasH: h,
        armsEnabled: { ...this.armSafety },
        head,
        torso,
        chin: chinY(anchors, head),
        baseBones: this.baseBones,
      };
      this.profile = this.resolveProfile();
    } else {
      this.ctx = null;
      this.profile = fallbackArmProfile();
    }
    this.reset();
  }

  private resolveProfile(): SowArmProfile {
    if (this.manualProfile) {
      const p: SowArmProfile = JSON.parse(JSON.stringify(this.manualProfile));
      p.L.enabled = p.L.enabled && this.armSafety.L;
      p.R.enabled = p.R.enabled && this.armSafety.R;
      p.source = this.manualProfile.source;
      return p;
    }
    if (!this.ctx) return fallbackArmProfile();
    return calibrateArmProfile(this.ctx.skeleton, this.ctx.anchors, this.ctx.canvasW, this.ctx.canvasH, this.armSafety);
  }

  getArmProfile(): SowArmProfile {
    return JSON.parse(JSON.stringify(this.profile)) as SowArmProfile;
  }

  reset(): void {
    const neutral = scaleArms(clonePose(EMOTION_ACTS.neutral.variants[0].base), styleAmplitude(this.style));
    this.current = 'neutral';
    this.fromPose = neutral;
    this.toPose = clonePose(neutral);
    this.fromIntensity = 1;
    this.toIntensity = 1;
    this.blend = 1;
    this.blendDuration = 0.4;
    this.holdUntil = 0;
    this.pending = null;
    this.accent = null;
    this.nextAccentAt = 0;
    this.lastAccent = null;
    this.smoothedBones.clear();
    this.smoothedParams.clear();
  }

  get tier(): RigTier {
    return this.roles?.tier ?? 0;
  }

  setTarget(emotion: string, intensity: number, now: number, immediate = false): void {
    if (!this.ctx || !this.enabled) {
      this.pending = null;
      return;
    }
    const key = canonicalEmotion(emotion);
    const clamped = Math.max(0.05, Math.min(1, Number(intensity) || 0.85));
    if (this.pending && this.pending.emotion === key) {
      this.pending.intensity = clamped;
      return;
    }
    if (this.current === key && !this.pending) {
      this.toIntensity = clamped;
      return;
    }
    if (key === 'neutral') {
      this.pending = null;
      const prev = EMOTION_ACTS[this.current] || EMOTION_ACTS.neutral;
      this.startTransition('neutral', clamped, now, prev.variants[0].exitDuration);
      return;
    }
    if (now < this.holdUntil && !immediate) {
      this.pending = { emotion: key, intensity: clamped };
      return;
    }
    this.startTransition(key, clamped, now);
  }

  private startTransition(emotion: string, intensity: number, now: number, durationOverride?: number): void {
    if (!this.ctx) return;
    const act = EMOTION_ACTS[canonicalEmotion(emotion)] || EMOTION_ACTS.neutral;
    const variant = actVariant(act, this.variant);
    this.fromPose = this.currentPose();
    this.toPose = scaleArms(clonePose(variant.base), styleAmplitude(this.style));
    this.fromIntensity = this.intensityNow();
    this.toIntensity = intensity;
    this.blend = 0;
    const duration = Number(durationOverride) > 0 ? Number(durationOverride) : variant.entryDuration;
    this.blendDuration = Math.max(0.16, Math.min(1.05, duration / styleSpeed(this.style)));
    this.current = act.id;
    this.pending = null;
    this.accent = null;
    this.holdUntil = act.id === 'neutral' ? now : now + 1.5;
    this.nextAccentAt = act.id === 'neutral' ? now + 8 : now + 0.08;
    this.lastAccent = null;
  }

  private intensityNow(): number {
    return this.fromIntensity + (this.toIntensity - this.fromIntensity) * smoothstep(this.blend);
  }

  private currentPose(): EmotionPoseSnapshot {
    if (!this.ctx) return emptyPose();
    return scaleArms(lerpPose(this.fromPose, this.toPose, smoothstep(this.blend)), 1);
  }

  private accentIds(): AccentId[] {
    const act = EMOTION_ACTS[this.current] || EMOTION_ACTS.neutral;
    return actVariant(act, this.variant).accents;
  }

  private accentDelay(): number {
    const act = EMOTION_ACTS[this.current] || EMOTION_ACTS.neutral;
    const period = actVariant(act, this.variant).accentPeriod;
    const min = Math.max(0.45, Math.min(period[0], period[1]));
    const max = Math.max(min, Math.max(period[0], period[1]));
    const density = 0.18 + clamp01(this.gestureDensity) * 1.1;
    const speed = density * styleSpeed(this.style);
    return (min + this.rand() * (max - min)) / Math.max(0.2, speed);
  }

  private startAccent(now: number): void {
    const ids = this.accentIds();
    if (ids.length === 0) return;
    const candidates = ids.filter((id) => id !== this.lastAccent);
    const pool = candidates.length > 0 ? candidates : ids;
    const id = pool[Math.floor(this.rand() * pool.length) % pool.length] || 'soft_sway';
    const spec = EMOTION_ACCENTS[id] || EMOTION_ACCENTS.soft_sway;
    this.accent = {
      id,
      start: now,
      duration: Math.max(0.2, spec.duration / Math.max(0.7, styleSpeed(this.style) * 0.9)),
      pose: clonePose(spec.pose),
      spec,
    };
    this.lastAccent = id;
    this.nextAccentAt = now + this.accent.duration + this.accentDelay();
  }

  update(dt: number, now: number): EmotionBodyOutput {
    if (!this.ctx || !this.enabled || this.ctx.roles.tier === 0) return NEUTRAL_OUTPUT;
    const step = Math.max(0, Math.min(0.5, Number(dt) || 0));
    if (this.pending && now >= this.holdUntil) {
      const pending = this.pending;
      this.startTransition(pending.emotion, pending.intensity, now);
    }
    this.blend = Math.min(1, this.blend + step / Math.max(0.01, this.blendDuration));
    let pose = this.currentPose();
    const intensity = this.intensityNow();
    if (this.accent && now >= this.accent.start + this.accent.duration) this.accent = null;
    if (!this.accent && this.current !== 'neutral' && intensity > 0.25 && now >= this.nextAccentAt) {
      this.startAccent(now);
    }
    let envelope = 0;
    if (this.accent) {
      const elapsed = Math.max(0, now - this.accent.start);
      const attack = Math.min(0.34, this.accent.duration * 0.34);
      const release = Math.min(0.42, this.accent.duration * 0.4);
      const rise = smoothstep(elapsed / Math.max(0.05, attack));
      const fall = smoothstep((this.accent.duration - elapsed) / Math.max(0.05, release));
      envelope = Math.max(0, Math.min(rise, fall));
      const amp = envelope * Math.min(1.15, intensity + 0.18);
      pose = addPose(pose, this.accent.pose, amp);
      const hfGain = step <= 1 / 50 ? 1 : Math.max(0.35, Math.min(1, 1 / 50 / step));
      if (this.accent.spec.tremble) {
        const tremble = this.accent.spec.tremble * envelope * hfGain;
        const wave = Math.sin(now * Math.PI * 2 * 2.6);
        pose.bones.spine = (pose.bones.spine ?? 0) + wave * tremble;
        pose.bones.neck = (pose.bones.neck ?? 0) + wave * tremble * 0.65;
        pose.bones.head = (pose.bones.head ?? 0) + wave * tremble * 0.4;
      }
      if (this.accent.spec.shake) {
        const wave = Math.sin(now * Math.PI * 2 * 2.0);
        pose.params.SowAngleX = (pose.params.SowAngleX ?? 0) + wave * this.accent.spec.shake * envelope * hfGain;
      }
      if (this.accent.spec.wristOsc) {
        const wave = Math.sin(now * Math.PI * 2 * 1.9) * this.accent.spec.wristOsc * envelope * hfGain;
        for (const side of ['L', 'R'] as const) {
          if (Math.abs(pose.arms[side].wrist) < 0.001) continue;
          pose.arms[side] = { ...pose.arms[side], wrist: pose.arms[side].wrist + wave };
        }
      }
    }
    this.applyArmLife(pose, now, intensity);
    return this.smoothOutput(this.toOutput(pose, this.ctx, intensity), step);
  }

  private smoothOutput(raw: EmotionBodyOutput, dt: number): EmotionBodyOutput {
    if (dt <= 0) return raw;
    const alpha = 1 - Math.exp(-dt * 55);
    const blendMap = (
      prev: Map<string, number>,
      target: Record<string, number>,
      epsilon: number,
    ): Record<string, number> => {
      const out: Record<string, number> = {};
      const keys = new Set([...prev.keys(), ...Object.keys(target)]);
      const next = new Map<string, number>();
      for (const key of keys) {
        const goal = target[key] ?? 0;
        const value = (prev.get(key) ?? 0) + (goal - (prev.get(key) ?? 0)) * alpha;
        if (Math.abs(value) > epsilon) {
          out[key] = value;
          next.set(key, value);
        }
      }
      prev.clear();
      for (const [key, value] of next) prev.set(key, value);
      return out;
    };
    const bones = blendMap(this.smoothedBones, raw.bones, 0.001);
    const params = blendMap(this.smoothedParams, raw.params, 0.0001);
    const hasOutput = Object.keys(bones).length > 0 || Object.keys(params).length > 0;
    return { bones, params, ik: raw.ik, weight: hasOutput ? raw.weight : 0 };
  }

  private applyArmLife(pose: EmotionPoseSnapshot, now: number, intensity: number): void {
    if (!this.ctx) return;
    const amount = Math.max(0, Math.min(1, intensity));
    const styleLife = this.style === 'calm' ? 0.45 : this.style === 'expressive' ? 1.5 : this.style === 'playful' ? 1.25 : 1;
    for (const side of ['L', 'R'] as const) {
      const phase = side === 'L' ? 0 : 1.7;
      const wave = Math.sin(now * 0.72 + phase) * amount * styleLife;
      const slow = Math.sin(now * 0.41 + phase + 0.8) * amount * styleLife;
      const a = pose.arms[side];
      pose.arms[side] = {
        lift: a.lift + (0.012 * wave + 0.004 * slow),
        spread: a.spread + 0.008 * slow,
        elbow: a.elbow + 0.008 * wave,
        wrist: a.wrist + 0.01 * slow,
        shoulder: a.shoulder + 0.004 * slow,
      };
    }
    const sway = Math.sin(now * 0.36) * amount * 0.35 * styleLife;
    pose.bones.head = (pose.bones.head ?? 0) + sway;
    pose.bones.neck = (pose.bones.neck ?? 0) + sway * 0.55;
  }

  private toOutput(pose: EmotionPoseSnapshot, ctx: EmotionBodyContext, intensity: number): EmotionBodyOutput {
    return renderPose(pose, ctx, this.profile, intensity, this.baseBones);
  }

  debugState(): EmotionBodyDebugState {
    return {
      current: this.current,
      pending: this.pending?.emotion ?? null,
      blend: this.blend,
      intensity: this.intensityNow(),
      accent: this.accent?.id ?? null,
      tier: this.tier,
      variant: this.variant,
      profileSource: this.profile.source,
    };
  }
}

export function buildEmotionPose(
  emotion: string,
  skeleton: SowSkeleton,
  anchors: SowAnchors | null,
  canvasW: number,
  canvasH: number,
  intensity = 1,
  variant: 'A' | 'B' | 'C' = 'A',
): EmotionBodyOutput {
  const ctx = contextFor(skeleton, anchors, canvasW, canvasH);
  const profile = calibrateArmProfile(skeleton, anchors, canvasW, canvasH);
  const act = EMOTION_ACTS[canonicalEmotion(emotion)] || EMOTION_ACTS.neutral;
  return renderPose(clonePose(actVariant(act, variant).base), ctx, profile, intensity);
}

export function buildAccentPose(
  accent: AccentId,
  skeleton: SowSkeleton,
  anchors: SowAnchors | null,
  canvasW: number,
  canvasH: number,
  intensity = 1,
): EmotionBodyOutput {
  const ctx = contextFor(skeleton, anchors, canvasW, canvasH);
  const profile = calibrateArmProfile(skeleton, anchors, canvasW, canvasH);
  return renderPose(clonePose(EMOTION_ACCENTS[accent]?.pose || EMOTION_ACCENTS.soft_sway.pose), ctx, profile, intensity);
}

export { canonicalEmotion };
