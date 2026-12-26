import { CANONICAL_EMOTIONS } from '../utils/chat-parsers';


export interface EmotionEyeProfile {
  gazeX: number;
  gazeY: number;
  glanceX: number;
  glanceY: number;
  glancePeriod: [number, number];
  pupil: number;
  blinkRate: number;
}

export interface EmotionEyeFrame {
  gazeX: number;
  gazeY: number;
  pupil: number;
  blinkRate: number;
  blinkNow: boolean;
  weight: number;
}

const PROFILE = (
  gazeX: number,
  gazeY: number,
  glanceX: number,
  glanceY: number,
  period: [number, number],
  pupil: number,
  blinkRate: number,
): EmotionEyeProfile => ({ gazeX, gazeY, glanceX, glanceY, glancePeriod: period, pupil, blinkRate });

export const EMOTION_EYE_PROFILES: Readonly<Record<string, EmotionEyeProfile>> = {
  admiration: PROFILE(0.04, 0.06, 0.14, 0.08, [5, 8], 1.08, 0.95),
  amusement: PROFILE(0.04, 0.02, 0.2, 0.05, [4, 7], 1.05, 0.85),
  anger: PROFILE(0, -0.02, 0.05, 0.02, [6, 9], 0.86, 1.2),
  annoyance: PROFILE(-0.22, -0.04, -0.36, 0.02, [4, 7], 0.9, 1.1),
  approval: PROFILE(0, 0.03, 0.1, 0.04, [6, 9], 1.02, 1.0),
  caring: PROFILE(0, 0.04, 0.1, 0.02, [5, 8], 1.08, 1.0),
  confusion: PROFILE(-0.1, 0.12, -0.34, 0.18, [3, 6], 1.04, 0.95),
  curiosity: PROFILE(0.1, 0.08, 0.36, 0.12, [3, 6], 1.1, 0.9),
  desire: PROFILE(0, 0.08, 0.08, 0.05, [5, 8], 1.12, 1.0),
  disappointment: PROFILE(-0.25, -0.22, -0.42, -0.14, [5, 9], 0.95, 1.35),
  disapproval: PROFILE(-0.14, 0, -0.28, 0.04, [4, 7], 0.9, 1.1),
  disgust: PROFILE(0.28, -0.12, 0.46, -0.05, [3, 6], 0.92, 1.0),
  embarrassment: PROFILE(0.18, -0.18, 0.46, -0.24, [3, 6], 1.12, 0.7),
  excitement: PROFILE(0, 0.1, 0.22, 0.08, [3, 6], 1.08, 0.8),
  fear: PROFILE(0.09, 0.05, 0.19, 0.1, [3, 6], 1.12, 0.82),
  gratitude: PROFILE(0, -0.02, 0.1, 0.04, [5, 8], 1.04, 1.0),
  grief: PROFILE(-0.22, -0.48, -0.42, -0.4, [6, 10], 0.92, 1.5),
  love: PROFILE(0, 0.08, 0.06, 0.04, [5, 8], 1.12, 1.0),
  nervousness: PROFILE(0.12, -0.05, 0.48, 0.14, [2, 4], 1.08, 0.55),
  neutral: PROFILE(0, 0, 0.08, 0.04, [7, 12], 1.0, 1.0),
  optimism: PROFILE(0, 0.06, 0.18, 0.05, [5, 8], 1.05, 0.9),
  pride: PROFILE(0, 0.1, 0.1, 0.04, [6, 9], 1.02, 1.1),
  realization: PROFILE(0.05, 0.14, 0.1, 0.1, [4, 7], 1.15, 0.8),
  relief: PROFILE(0, -0.03, 0.1, 0.04, [6, 10], 1.0, 1.15),
  remorse: PROFILE(-0.18, -0.24, -0.36, -0.2, [5, 9], 0.94, 1.3),
  sadness: PROFILE(-0.14, -0.34, -0.36, -0.3, [5, 9], 0.94, 1.4),
  surprise: PROFILE(0, 0.14, 0.1, 0.14, [3, 5], 1.18, 0.75),
  joy: PROFILE(0, 0.04, 0.14, 0.05, [5, 8], 1.06, 0.9),
};

const NEUTRAL_PROFILE = EMOTION_EYE_PROFILES.neutral;
const NEUTRAL_FRAME: EmotionEyeFrame = { gazeX: 0, gazeY: 0, pupil: 1, blinkRate: 1, blinkNow: false, weight: 1 };

export const NEUTRAL_EYE_FRAME: Readonly<EmotionEyeFrame> = NEUTRAL_FRAME;

const ALIASES: Record<string, string> = {
  happy: 'joy',
  smug: 'joy',
  angry: 'anger',
  sad: 'sadness',
  surprised: 'surprise',
  blush: 'embarrassment',
};

function canonicalEyeEmotion(emotion: string): string {
  const key = String(emotion || 'neutral').toLowerCase();
  return EMOTION_EYE_PROFILES[key] ? key : ALIASES[key] || 'neutral';
}

function smoothstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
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

export class EmotionEyeEngine {
  private current = 'neutral';
  private from: EmotionEyeProfile = NEUTRAL_PROFILE;
  private to: EmotionEyeProfile = NEUTRAL_PROFILE;
  private blend = 1;
  private glance: { start: number; duration: number; x: number; y: number } | null = null;
  private nextGlanceAt = 0;
  private pupilPulse = 0;
  private blinkOnChange = false;
  private readonly rand: () => number;

  constructor(seed = 0x51ed270b) {
    this.rand = mulberry32(seed >>> 0);
  }

  reset(): void {
    this.current = 'neutral';
    this.from = NEUTRAL_PROFILE;
    this.to = NEUTRAL_PROFILE;
    this.blend = 1;
    this.glance = null;
    this.nextGlanceAt = 0;
    this.pupilPulse = 0;
    this.blinkOnChange = false;
  }

  setEmotion(emotion: string, now: number): void {
    const key = canonicalEyeEmotion(emotion);
    if (key === this.current) return;
    this.from = this.currentProfile();
    this.to = EMOTION_EYE_PROFILES[key] || NEUTRAL_PROFILE;
    this.current = key;
    this.blend = 0;
    this.glance = null;
    this.nextGlanceAt = now + this.delay(this.to);
    this.pupilPulse = Math.max(-0.08, Math.min(0.1, (this.to.pupil - 1) * 0.9));
    this.blinkOnChange = ['surprise', 'realization', 'fear', 'embarrassment'].includes(key);
  }

  private delay(profile: EmotionEyeProfile): number {
    const [min, max] = profile.glancePeriod;
    return Math.max(0.5, min + this.rand() * Math.max(0, max - min));
  }

  private currentProfile(): EmotionEyeProfile {
    const t = smoothstep(this.blend);
    return {
      gazeX: lerp(this.from.gazeX, this.to.gazeX, t),
      gazeY: lerp(this.from.gazeY, this.to.gazeY, t),
      glanceX: lerp(this.from.glanceX, this.to.glanceX, t),
      glanceY: lerp(this.from.glanceY, this.to.glanceY, t),
      glancePeriod: this.to.glancePeriod,
      pupil: lerp(this.from.pupil, this.to.pupil, t),
      blinkRate: lerp(this.from.blinkRate, this.to.blinkRate, t),
    };
  }

  update(dt: number, now: number): EmotionEyeFrame {
    const step = Math.max(0, Math.min(0.5, Number(dt) || 0));
    this.blend = Math.min(1, this.blend + step / 0.42);
    const profile = this.currentProfile();
    if (!this.glance && now >= this.nextGlanceAt) {
      this.glance = { start: now, duration: 0.9, x: profile.glanceX, y: profile.glanceY };
      this.nextGlanceAt = now + this.delay(this.to);
    }
    let gx = 0;
    let gy = 0;
    if (this.glance) {
      const phase = (now - this.glance.start) / this.glance.duration;
      if (phase >= 1) {
        this.glance = null;
      } else {
        const envelope = smoothstep(phase / 0.22) * (1 - smoothstep((phase - 0.72) / 0.28));
        gx = this.glance.x * envelope;
        gy = this.glance.y * envelope;
      }
    }
    this.pupilPulse *= Math.max(0, 1 - step * 3.8);
    const blinkNow = this.blinkOnChange;
    this.blinkOnChange = false;
    return {
      gazeX: Math.max(-1, Math.min(1, profile.gazeX + gx)),
      gazeY: Math.max(-1, Math.min(1, profile.gazeY + gy)),
      pupil: Math.max(0.8, Math.min(1.26, profile.pupil + this.pupilPulse)),
      blinkRate: Math.max(0.45, Math.min(1.8, profile.blinkRate)),
      blinkNow,
      weight: 1,
    };
  }
}

export function missingEyeProfiles(): string[] {
  return CANONICAL_EMOTIONS.filter((id) => !EMOTION_EYE_PROFILES[id]);
}
