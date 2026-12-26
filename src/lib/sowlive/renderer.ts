import type { SowArmProfile, SowBlushConfig, SowBodyEmotionConfig, SowEffectDef, SowEmotionStyle, SowExpressionFile, SowFraming, SowIkChain, SowLayer, SowLoadedModel, SowModel, SowMotionFile, SowPartGroup, SowPhysics, SowPhysicsChain, SowPreviewEffects, SowSkeleton } from './types';
import { clampSowParam, SOW_PARAM_DEFAULTS } from './params';
import { resolveSowEmotion } from '../avatar/emotion';
import { clampScale, loadTransform, saveTransform } from '../components/visualization/model-transform';
import { closeBitmaps } from './image';
import { createChain, stepChains, type ChainState } from './physics';
import { IDENTITY_SRT, MotionMixer, evalMotionAt, validateSowMotion, type LayerSRT } from './motion';
import { applyAffine, computeBonePose, ensureArmIkChains, inferBoneForLayer, jointBlendWeight, limbJointRadius, type Affine2 } from './skeleton';
import {
  computeVertexBaseWeights,
  deformBasePoint,
  deformHead25D,
  deriveRigGeometry,
  mouthInnerWeight,
  shouldLockFaceToHead,
  sstep,
  type DeformFrameState,
  type Head25DParams,
  type RigGeometry,
  type VertexBaseWeights,
} from './rig-math';
import {
  createEyeTransitionTracker,
  EYE_CLOSED_MAX,
  resolveIrisDrawState,
  selectEyeTargetState,
  selectMouthSpriteChoice,
  stepEyeTransition,
  type EyeDrawOrderItem,
  type EyeTransitionTracker,
  type SowEyeStateId,
} from './sprites';
import {
  detectArmSafety,
  EmotionBodyEngine,
  filterEmotionFrameForRig,
  sanitizeBodyEmotionConfig,
  type ArmSafetyInfo,
  type EmotionBodyOutput,
  type RigTier,
} from './emotion-body';
import { EmotionEyeEngine, NEUTRAL_EYE_FRAME } from './emotion-eyes';

export const SOWLIVE_DPR_CAP = 2;
export const SOWLIVE_FIT_PAD = 0.92;
export type SoWLiveRendererStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface SowDriverFrame {
  params: Record<string, number>;
  dt: number;
  time: number;
  add: (offsets: Partial<Record<string, number>>) => void;
}
export interface SowDriver {
  order?: number;
  update: (frame: SowDriverFrame) => void;
  dispose?: () => void;
}

export interface SoWLiveLayerRuntime {
  def: SowLayer;
  texture: WebGLTexture | null;
  frameTextures: WebGLTexture[];
  frameVisemes: string[];
  w: number;
  h: number;
  cols: number;
  rows: number;
  baseX: Float32Array;
  baseY: Float32Array;
  weights: VertexBaseWeights[];
  mouthInner: Float32Array;
  packed: Float32Array;
  uv: Float32Array;
  index: Uint16Array;
  vbo: WebGLBuffer | null;
  ibo: WebGLBuffer | null;
  count: number;
  springX: number;
  springV: number;
  motionOpacity: number;
  boneId: string | null;
  boneParentId: string | null;
  boneChildId: string | null;
  boneMix: Float32Array;
  boneParentMix: Float32Array;
}

interface ActiveExpression {
  id: string;
  file: SowExpressionFile;
  weight: number;
  target: number;
  fadeIn: number;
  fadeOut: number;
  intensity: number;
}

const EYE_OPEN_DEFAULT = 1;

function paramDefault(id: string): number {
  const known = SOW_PARAM_DEFAULTS[id];
  if (typeof known === 'number') return known;
  return 0;
}

function gridSize(w: number, h: number, role?: string): { cols: number; rows: number } {
  const isFine = role === 'eye_L' || role === 'eye_R' || role === 'eyes' || role === 'mouth';
  const cell = isFine ? Math.max(4, Math.round(Math.max(w, h) / 28)) : Math.max(6, Math.round(Math.max(w, h) / 96));
  return {
    cols: Math.max(2, Math.min(56, Math.round(w / cell) + 1)),
    rows: Math.max(2, Math.min(56, Math.round(h / cell) + 1)),
  };
}

const VERT_SRC = `attribute vec2 aPos;attribute vec2 aUv;varying vec2 vUv;void main(){vUv=aUv;gl_Position=vec4(aPos,0.0,1.0);}`;

const FRAG_SRC = `precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uAlpha;
uniform float uCutout;
uniform float uFaceMode;
uniform float uBlush;
uniform float uBlushStyle;
uniform float uSparkle;
uniform vec3 uAmbientColor;
uniform float uAmbientStrength;
uniform vec4 uCheekL;
uniform vec4 uCheekR;
uniform vec4 uLayerRect;

void main() {
  vec2 uv = vUv;
  vec4 c = texture2D(uTex, uv);
  if (uCutout > 0.5 && c.a < 0.5) discard;
  if (uCutout > 1.5 && c.g < 0.53) discard;
  vec3 rgb = c.rgb;

  // Face blush: seamlessly applied across base portrait (1.0), eye overlays & skin patches (2.0), and mouth (3.0)
  if (uFaceMode > 0.5 && uFaceMode < 3.5 && c.a > 0.001) {
    if (uBlush > 0.01 && uBlushStyle < 1.5) {
      vec2 faceUv = uLayerRect.xy + uv * uLayerRect.zw;
      vec2 dL = (faceUv - uCheekL.xy) / max(vec2(0.005), uCheekL.zw);
      vec2 dR = (faceUv - uCheekR.xy) / max(vec2(0.005), uCheekR.zw);
      float b = max(exp(-0.5 * dot(dL, dL)), exp(-0.5 * dot(dR, dR))) * uBlush * 0.55;
      if (uBlushStyle > 0.5) {
        float hatch = step(0.42, fract((faceUv.x * 28.0 - faceUv.y * 38.0) * 8.0));
        b = b * hatch * 1.35;
      }
      rgb = mix(rgb, rgb * vec3(1.04, 0.60, 0.64), clamp(b, 0.0, 0.65));
    }
  }

  // Eye effects: Sparkle / Shimmer in iris for happy / excited / loving expressions
  if (uFaceMode > 1.5 && uFaceMode < 2.5 && uSparkle > 0.01 && c.a > 0.8) {
    vec2 pDist = (uv - vec2(0.5, 0.52)) * vec2(1.0, 1.3);
    float inIris = smoothstep(0.24, 0.04, length(pDist));
    float glint = inIris * uSparkle * 0.28;
    rgb += vec3(glint * 1.0, glint * 0.95, glint * 1.05);
  }

  // Ambient scene lighting tint
  if (uAmbientStrength > 0.005) {
    rgb = mix(rgb, rgb * uAmbientColor, uAmbientStrength);
  }

  gl_FragColor = vec4(rgb * uAlpha, c.a * uAlpha);
}`;

const FRAME_STATE_TOKENS = [
  'a_half',
  'closed',
  'shut',
  'half',
  'smile',
  'open',
  'blink',
  'wink',
  'joy',
  'sad',
  'angry',
  'a',
  'i',
  'u',
  'e',
  'o',
  'n',
];

export interface PortraitBaseProbe {
  id?: string;
  group?: string;
  role?: string;
  y?: number;
  h?: number;
}

export function isPortraitBaseLayer(
  def: PortraitBaseProbe,
  modelPortrait: boolean,
  neckY: number,
  modelH: number,
): boolean {
  const looksLikeBase =
    modelPortrait || def.id === 'portrait' || def.id === 'base' || (def.role as string) === 'portrait';
  if (!looksLikeBase) return false;
  if (def.group === 'body' && !modelPortrait) return false;
  const y = typeof def.y === 'number' ? def.y : 0;
  const h = typeof def.h === 'number' ? def.h : modelH;
  return y < neckY && y + h > neckY + 12;
}

export function inferFrameState(path: string): string {
  const base = String(path || '')
    .split('/')
    .pop()!
    .replace(/\.(png|webp|jpe?g)$/i, '')
    .toLowerCase();
  const tokens = base.split(/[^a-z0-9_]+/);
  return (
    FRAME_STATE_TOKENS.find((state) =>
      tokens.some((token) => token === state || token.includes(`_${state}_`) || token.endsWith(`_${state}`) || token.startsWith(`${state}_`)),
    ) || ''
  );
}

export function effectiveLayerDepth(def: Pick<SowLayer, 'id'> & Partial<SowLayer>): number {  const bands: Record<string, number> = {
    behind_all: -100,
    behind_body: 0,
    behind_face: 2,
    above_face: 6,
    above_hair: 17,
    above_all: 100,
  };
  if (def.zMode && def.zMode in bands) return bands[def.zMode] + (def.zOffset ?? 0);
  if (def.role === 'accessory') return bands.above_hair + (def.depth ?? 0);
  if (def.id === 'portrait' || def.id === 'base') return 0;
  if (def.group === 'body') return 0;
  if (def.group === 'hair_back') return 1;
  if (def.group === 'hair_side') return 2;
  if (def.role === 'mouth') return 3;
  if (def.role === 'eye_L' || def.role === 'eye_R' || def.role === 'eyes') return 5;
  if (def.role === 'iris_L' || def.role === 'iris_R') return 6;
  if (def.role === 'brow_L' || def.role === 'brow_R') return 7;
  if (def.role === 'lid_L' || def.role === 'lid_R') return 9;
  if (def.role === 'expr') return 6;
  if (def.role === 'blush' || def.id === 'fx_blush') return 8;
  if (def.role === 'sweat' || def.id === 'fx_sweat') return 11;
  if (def.role === 'tears' || def.id === 'fx_tears') return 12;
  if (def.role === 'shadow' || def.id === 'fx_shadow') return 14;
  if (def.group === 'hair_front') return 16;
  if (def.role === 'foreground') return 18;
  return def.depth ?? 0;
}

export class SoWLiveRenderer {
  readonly canvas: HTMLCanvasElement;
  onStatus: ((s: SoWLiveRendererStatus, text?: string) => void) | null = null;
  disposed = false;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private locPos = -1;
  private locUv = -1;
  private locTex: WebGLUniformLocation | null = null;
  private locAlpha: WebGLUniformLocation | null = null;
  private locCutout: WebGLUniformLocation | null = null;
  private locFaceMode: WebGLUniformLocation | null = null;
  private locBlush: WebGLUniformLocation | null = null;
  private locBlushStyle: WebGLUniformLocation | null = null;
  private locSparkle: WebGLUniformLocation | null = null;
  private locAmbientColor: WebGLUniformLocation | null = null;
  private locAmbientStrength: WebGLUniformLocation | null = null;
  private locCheekL: WebGLUniformLocation | null = null;
  private locCheekR: WebGLUniformLocation | null = null;
  private locLayerRect: WebGLUniformLocation | null = null;
  private sparkleCurrent = 0;
  private ambientColor: [number, number, number] = [1, 1, 1];
  private ambientStrength = 0;
  blushConfig: SowBlushConfig | null = null;
  previewEffects: SowPreviewEffects = {};
  previewHideIrises = false;
  forcedEyeState: SowEyeStateId | null = null;
  forcedMouthState: string | null = null;
  private rand: () => number = mulberry32(0x51f15e);
  private emotionClock = 0;
  private idleActionTimer = 22 + this.rand() * 20;
  private idleActionType = 0;
  private idleActionT = 5.0;
  private layers: SoWLiveLayerRuntime[] = [];
  private maskIndex = new Map<string, SoWLiveLayerRuntime>();
  private activeMask: string | null = null;
  private canvasW = 1;
  private canvasH = 1;
  private renderScale = 1;
  private modelW = 1;
  private modelH = 1;
  private mouth = 0;
  private smoothMouth = 0;
  private vowel = 0;
  private smoothVowel = 0;
  private gazeX = 0;
  private gazeY = 0;
  private gazeVX = 0;
  private gazeVY = 0;
  private gazeTX = 0;
  private gazeTY = 0;
  private saccadeTimer = 1.8 + this.rand() * 2.0;
  private saccadeTX = 0;
  private saccadeTY = 0;
  private microSaccadeX = 0;
  private microSaccadeY = 0;
  private microSaccadeTimer = 0.8 + this.rand() * 1.5;
  private microSaccadeTargetX = 0;
  private microSaccadeTargetY = 0;
  private microSaccadeVX = 0;
  private microSaccadeVY = 0;
  private headGazeX = 0;
  private headGazeY = 0;
  private livingGazeX = 0;
  private livingGazeY = 0;
  private irisPupilScale = 1;
  private manualGazeTimer = 0;
  private lastEmotionApplied = '';
  private breathT = 0;
  private breathPhase = 0;
  private lastT = 0;
  private speechWeight = 0;
  private speechTime = 0;
  private motionRequest = 0;
  private blinkT = 2.5;
  private blinkPhase = 0;
  private eyeTrackerL: EyeTransitionTracker = createEyeTransitionTracker();
  private eyeTrackerR: EyeTransitionTracker = createEyeTransitionTracker();
  private eyeDrawL: EyeDrawOrderItem[] = [{ state: 'open', alpha: 1 }];
  private eyeDrawR: EyeDrawOrderItem[] = [{ state: 'open', alpha: 1 }];
  private expressions: ActiveExpression[] = [];
  private drivers: SowDriver[] = [];
  private exprCache = new Map<string, SowExpressionFile>();
  private exprToken = 0;
  private bundleExpressions = new Map<string, SowExpressionFile>();
  private expBaseUrl = '';
  private bundleMotions = new Map<string, SowMotionFile>();
  private motionBaseUrl = '';
  private motionCache = new Map<string, SowMotionFile>();
  private motionsIndex: Array<{ id: string; groups?: string[] }> = [];
  private mixer = new MotionMixer();
  private motionLayers = new Map<string, Partial<LayerSRT>>();
  private effectLevels = new Map<string, number>();
  private effectPulses = new Map<string, { level: number; until: number }>();

  pulseEffect(id: string, level = 1, holdMs = 1500): void {
    this.effectPulses.set(id, { level: Math.max(0, Math.min(1, level)), until: performance.now() + Math.max(200, holdMs) });
  }

  private modelAnchors: import('./types').SowAnchors | null = null;
  private rigGeo: RigGeometry | null = null;
  private modelRig: import('./types').SowRig | null = null;
  private modelEmotionMap: Record<string, { expression?: string; motion?: string; intensity?: number; params?: Record<string, number> }> = {};
  private emotionIntensity = 1;
  private activeCalibration = new Map<string, { weight: number; value: number }>();
  private emotionCalibration = new Map<string, number>();
  private splitPortrait = false;
  private modelPortrait = false;
  private portraitBaseId: string | null = null;
  private waistY = 0;
  private faceLockToHead = false;
  private turnLimit = 22;
  private physics: SowPhysics | null = null;
  private physicsKey = '';
  private chains = new Map<string, ChainState>();
  private chainDefs: SowPhysicsChain[] = [];
  private parts: SowPartGroup[] = [];
  private skeleton: SowSkeleton | null = null;
  private boneDelta = new Map<string, Affine2>();
  private boneChildren = new Map<string, string[]>();
  private editorBonePose = new Map<string, number>();
  private defaultBonePose = new Map<string, number>();
  private defaultIk = new Map<string, { x: number; y: number; weight: number }>();
  private editorIk = new Map<string, { x: number; y: number; weight: number }>();
  private displayedPose = new Map<string, Affine2>();
  private lastEditorBonePose = new Map<string, number>();
  private lastEditorParams: Record<string, number> = {};
  private emotionBody = new EmotionBodyEngine();
  private emotionEyes = new EmotionEyeEngine();
  private emotionBodyEnabled = true;
  private emotionBodyProjectEnabled = true;
  private emotionBodyStrength = 1;
  private emotionBodyConfig: SowBodyEmotionConfig = {};
  private emotionPupil = 1;
  private emotionBlinkRate = 1;
  private lastEmotionBody: EmotionBodyOutput = { bones: {}, params: {}, ik: {}, weight: 0 };
  private armSafety: ArmSafetyInfo = { L: true, R: true, reasons: [] };
  private framing: SowFraming = 'full';
  private framingExplicit = false;
  private modelCamera: SowFraming | null = null;
  private drawnLayers = 0;
  private effectDefs: SowEffectDef[] = [];
  private effectTextures = new Map<string, WebGLTexture>();
  private effectVBO: WebGLBuffer | null = null;
  private textureBytes = 0;
  private statFrames = 0;
  private statTime = 0;
  private appliedParams: Record<string, number> = {};
  private lastStats = { fps: 0, layers: 0, drawCalls: 0, textureMb: 0 };
  private raf = 0;
  private running = false;
  private targetFps = 60;
  private fpsAccum = 0;
  private baseScale = 1;
  private baseCX = 0;
  private baseCY = 0;
  private user = { x: 0, y: 0, scale: 1 };
  private transformKey: string | null = null;
  private transformScope = '';
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingW = 0;
  private pendingH = 0;
  private resizeScheduled = false;
  private loadToken = 0;

  private constructor(canvas: HTMLCanvasElement, targetFps: number) {
    this.canvas = canvas;
    this.targetFps = Math.max(15, Math.min(144, Math.round(targetFps) || 60));
  }

  static async create(canvas: HTMLCanvasElement, targetFps = 60): Promise<SoWLiveRenderer> {
    const renderer = new SoWLiveRenderer(canvas, targetFps);
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, stencil: true, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    renderer.gl = gl;
    const compile = (type: number, src: string): WebGLShader => {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('shader alloc failed');
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader) || 'compile failed';
        gl.deleteShader(shader);
        throw new Error(log);
      }
      return shader;
    };
    const program = gl.createProgram();
    if (!program) throw new Error('program alloc failed');
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT_SRC));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'link failed');
    }
    gl.useProgram(program);
    renderer.program = program;
    renderer.locPos = gl.getAttribLocation(program, 'aPos');
    renderer.locUv = gl.getAttribLocation(program, 'aUv');
    renderer.locTex = gl.getUniformLocation(program, 'uTex');
    renderer.locAlpha = gl.getUniformLocation(program, 'uAlpha');
    renderer.locCutout = gl.getUniformLocation(program, 'uCutout');
    renderer.locFaceMode = gl.getUniformLocation(program, 'uFaceMode');
    renderer.locBlush = gl.getUniformLocation(program, 'uBlush');
    renderer.locBlushStyle = gl.getUniformLocation(program, 'uBlushStyle');
    renderer.locSparkle = gl.getUniformLocation(program, 'uSparkle');
    renderer.locAmbientColor = gl.getUniformLocation(program, 'uAmbientColor');
    renderer.locAmbientStrength = gl.getUniformLocation(program, 'uAmbientStrength');
    renderer.locCheekL = gl.getUniformLocation(program, 'uCheekL');
    renderer.locCheekR = gl.getUniformLocation(program, 'uCheekR');
    renderer.locLayerRect = gl.getUniformLocation(program, 'uLayerRect');
    gl.uniform4f(renderer.locLayerRect, 0, 0, 1, 1);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    return renderer;
  }

  setTargetFps(fps: number): void {
    const n = Math.round(Number(fps));
    if (Number.isFinite(n) && n > 0) this.targetFps = Math.max(15, Math.min(144, n));
  }

  setExpressionSource(expBaseUrl: string, bundle?: Map<string, SowExpressionFile>): void {
    this.exprCache.clear();
    this.expBaseUrl = (expBaseUrl || '').replace(/\/+$/, '');
    this.bundleExpressions = bundle || new Map();
  }

  setEmotionMap(map: Record<string, { expression?: string; motion?: string; intensity?: number; params?: Record<string, number> }>): void {
    this.modelEmotionMap = { ...(map || {}) };
  }

  setMouth(v: number): void {
    const n = Number(v);
    this.mouth = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
  }

  setMotionSource(motionBaseUrl: string, motions: Array<{ id: string; groups?: string[] }>, bundle?: Map<string, SowMotionFile>): void {
    this.motionCache.clear();
    this.motionBaseUrl = (motionBaseUrl || '').replace(/\/+$/, '');
    this.motionsIndex = [...motions];
    this.bundleMotions = bundle || new Map();
  }

  async playMotion(idOrGroup: string, index = 0, loop?: boolean): Promise<boolean> {
    const request = ++this.motionRequest;
    const key = String(idOrGroup || '').toLowerCase();
    this.scrubState = null;
    if (!key || key === 'neutral') {
      this.mixer.stopAll();
      return true;
    }
    let id = key;
    const known = this.bundleMotions.has(id) || this.motionsIndex.some((m) => m.id === id);
    if (!known) {
      const byGroup = this.motionsIndex.filter((m) => (m.groups || []).includes(id));
      if (byGroup.length > 0) {
        const pick = Math.max(0, Math.min(byGroup.length - 1, Math.floor(Number(index) || 0)));
        id = byGroup[pick].id;
      }
    }
    const generation = this.loadToken;
    const file = await this.fetchMotion(id);
    if (!file || request !== this.motionRequest || generation !== this.loadToken || this.disposed) return false;
    const priority = Number(file.priority) || 1;
    this.mixer.play(id, file, 0, { priority, loop: loop ?? !!file.loop });
    return true;
  }

  motionPosition(id: string): number | null {
    return this.mixer.position(id.toLowerCase());
  }

  stopMotion(id?: string): void {
    this.motionRequest++;
    if (id) this.mixer.stop(String(id).toLowerCase());
    else this.mixer.stopAll();
  }

  listMotionGroups(): string[] {
    const out = new Set<string>();
    for (const m of this.motionsIndex) {
      for (const g of m.groups || []) out.add(g);
    }
    return [...out];
  }

  listMotions(): string[] {
    return this.motionsIndex.map((m) => m.id);
  }

  setVowel(v: number): void {
    const n = Number(v);
    this.vowel = Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0;
  }

  focusAt(nx: number, ny: number): void {
    this.gazeTX = Math.max(-1, Math.min(1, Number(nx) || 0));
    this.gazeTY = Math.max(-1, Math.min(1, Number(ny) || 0));
    this.manualGazeTimer = 2.0;
  }

  async load(loaded: SowLoadedModel, key: string, transformScope = ''): Promise<void> {
    const my = ++this.loadToken;
    const gl = this.gl;
    if (!gl || this.disposed) return;
    this.setStatus('loading');
    try {
      this.freeLayers();
      this.drivers = [];
      this.expressions = [];
      this.exprCache.clear();
      this.motionCache.clear();
      this.scrubState = null;
      this.exprToken++;
      this.activeCalibration.clear();
      this.emotionCalibration.clear();
      this.headGazeX = this.headGazeY = 0;
      this.saccadeTX = this.saccadeTY = 0;
      this.microSaccadeX = this.microSaccadeY = 0;
      this.microSaccadeTargetX = this.microSaccadeTargetY = 0;
      this.fpsAccum = this.speechWeight = this.speechTime = 0;
      this.gazeX = 0;
      this.gazeY = 0;
      this.gazeVX = 0;
      this.gazeVY = 0;
      this.microSaccadeVX = 0;
      this.microSaccadeVY = 0;
      this.eyeTrackerL = createEyeTransitionTracker();
      this.eyeTrackerR = createEyeTransitionTracker();
      this.eyeDrawL = [{ state: 'open', alpha: 1 }];
      this.eyeDrawR = [{ state: 'open', alpha: 1 }];
      this.irisPupilScale = 1;
      this.blinkPhase = 0;
      this.emotionEyes.reset();
      this.emotionPupil = 1;
      this.emotionBlinkRate = 1;
      this.displayedPose.clear();
      this.lastEditorBonePose.clear();
      this.lastEditorParams = {};
      this.rand = mulberry32(0x51f15e);
      this.emotionClock = 0;
      this.idleActionTimer = 22 + this.rand() * 20;
      this.idleActionType = 0;
      this.idleActionT = 5;
      this.saccadeTimer = 1.8 + this.rand() * 2;
      this.microSaccadeTimer = 0.8 + this.rand() * 1.5;
      this.blinkT = 2.5;
      if (my !== this.loadToken || this.disposed) return;
      this.modelW = Math.max(1, loaded.model.canvas[0]);
      this.modelH = Math.max(1, loaded.model.canvas[1]);
      this.modelAnchors = loaded.model.anchors ?? null;
      this.rigGeo = this.modelAnchors ? deriveRigGeometry(this.modelW, this.modelH, this.modelAnchors) : null;
      this.modelRig = loaded.model.rig ?? null;
      this.modelEmotionMap = (loaded.model.emotionMap || {}) as Record<string, { expression?: string; motion?: string; intensity?: number }>;
      this.splitPortrait = loaded.model.autoRig?.splitPortrait === true;
      this.modelPortrait = loaded.model.portrait === true;
      this.emotionBodyConfig = sanitizeBodyEmotionConfig(loaded.model.bodyEmotion) || {};
      this.emotionBodyProjectEnabled = this.emotionBodyConfig.enabled !== false;
      this.faceLockToHead = shouldLockFaceToHead(loaded.model.layers, this.modelPortrait);
      const turnLimitVal = Number(loaded.model.physics?.maxTurn ?? loaded.model.rig?.yaw);
      this.turnLimit = Math.max(4, Math.min(30, Number.isFinite(turnLimitVal) && turnLimitVal > 0 ? turnLimitVal : 14));
      this.parts = Array.isArray(loaded.model.rig?.parts) ? (loaded.model.rig!.parts as SowPartGroup[]) : [];
      this.setSkeleton(loaded.model);
      this.applyModelDefaults(loaded.model);
      this.modelCamera = loaded.model.camera ?? null;
      if (!this.framingExplicit) this.framing = this.modelCamera ?? 'bust';
      this.buildPhysics(loaded.model.physics ?? null);
      this.effectDefs = Array.isArray(loaded.model.effects) ? [...loaded.model.effects] : [];
      this.mixer.clear();
      this.motionLayers.clear();
      this.effectLevels.clear();
      this.mixer.onEvent = (id, value) => this.handleMotionEvent(id, value);
      for (const def of loaded.model.layers) {
        const bmp = loaded.images.get(def.texture);
        if (!bmp) throw new Error(`missing texture: ${def.texture}`);
        const rt = this.buildLayer(gl, def, bmp);
        this.layers.push(rt);
        if (my !== this.loadToken || this.disposed) {
          this.freeLayers();
          closeBitmaps(loaded.images);
          return;
        }
      }
      this.layers.sort((a, b) => effectiveLayerDepth(a.def) - effectiveLayerDepth(b.def));
      for (const rt of this.layers) this.prepareBoneBinding(rt);
      this.armSafety = detectArmSafety(
        this.skeleton,
        this.layers.map((rt) => ({ ...rt.def, resolvedBone: rt.boneId || undefined })),
      );
      this.emotionBody.setArmSafety(this.armSafety);
      this.emotionBody.setContext(this.skeleton, this.modelAnchors, this.modelW, this.modelH, this.emotionBodyConfig.profile || null, this.defaultBonePose);
      this.emotionBody.setPerformance({
        style: this.emotionBodyConfig.style || 'natural',
        gestureDensity: this.emotionBodyConfig.gestureDensity ?? 0.65,
        variant: this.emotionBodyConfig.variant || 'A',
      });
      this.syncEmotionBodyEnabled();
      this.emotionBody.setTarget(this.lastEmotionApplied || 'neutral', this.emotionIntensity, this.emotionNow());
      this.emotionEyes.setEmotion(this.lastEmotionApplied || 'neutral', this.emotionNow());
      this.blushConfig = loaded.model.blushConfig ?? null;
      this.transformKey = key;
      this.transformScope = transformScope;
      this.attachMouthFrames(loaded.images);
      this.textureBytes = 0;
      for (const bmp of loaded.images.values()) this.textureBytes += bmp.width * bmp.height * 4;
      closeBitmaps(loaded.images);
      this.maskIndex = new Map();
      for (const rt of this.layers) this.maskIndex.set(rt.def.id, rt);
      const saved = loadTransform(key, transformScope);
      this.user = { x: saved.x, y: saved.y, scale: saved.scale };
      this.syncViewport();
      this.fit();
      this.lastT = performance.now();
      this.breathT = 0;
      this.breathPhase = 0;
      this.startLoop();
      this.setStatus('ready');
    } catch (e) {
      if (my !== this.loadToken) return;
      closeBitmaps(loaded.images);
      this.freeLayers();
      this.setStatus('error', e instanceof Error ? e.message : String(e));
    }
  }

  private setSkeleton(model: SowModel): void {
    const skeleton = model.skeleton;
    const anchors = this.modelAnchors;
    const base = anchors && model.layers.find(l => {
      if (!(l.w > 0 && l.h > 0) || l.y > anchors.head.cy || l.y + l.h < anchors.head.cy) return false;
      const named = l.id === 'portrait' || l.id === 'base' || (l.role as string) === 'portrait';
      const canvas = l.group === 'body' && !l.role && l.w >= this.modelW * 0.9 && l.h >= this.modelH * 0.9;
      if (!named && !canvas) return false;
      if (!this.modelPortrait && !model.autoRig && l.id !== 'portrait') return false;
      return !model.layers.some(other => other !== l && other.visible !== false &&
        (other.part === 'head_base' || other.id === 'head_base' || other.part === 'torso' || other.id === 'torso'));
    });
    this.portraitBaseId = base?.id ?? null;
    this.waistY = anchors ? Math.min(this.modelH, anchors.chest.cy + Math.max(anchors.head.ry * 1.8, (anchors.chest.cy - anchors.neck_y) * 1.35)) : this.modelH;
    if (base) this.faceLockToHead = true;
    this.skeleton = skeleton && Array.isArray(skeleton.bones) && skeleton.bones.length > 0 ? skeleton : null;
    if (this.skeleton && base && anchors) {
      this.skeleton = { ...this.skeleton, bones: this.skeleton.bones.map(b => {
        if (b.id === 'neck' || b.id === 'head') return { ...b, x: anchors.head.cx, y: anchors.neck_y };
        if (b.id === 'spine') return { ...b, x: anchors.chest.cx, y: this.waistY };
        return b;
      }) };
    }
    if (this.skeleton) ensureArmIkChains(this.skeleton);
    this.boneChildren = new Map();
    if (this.skeleton) {
      for (const bone of this.skeleton.bones) {
        if (!bone.parent) continue;
        const list = this.boneChildren.get(bone.parent) || [];
        list.push(bone.id);
        this.boneChildren.set(bone.parent, list);
      }
    }
    this.boneDelta.clear();
    this.displayedPose.clear();
  }

  private applyModelDefaults(model: SowModel): void {
    this.editorBonePose.clear();
    this.editorIk.clear();
    this.defaultBonePose.clear();
    this.defaultIk.clear();
    if (model.defaultPose) {
      for (const [id, value] of Object.entries(model.defaultPose)) {
        if (typeof value === 'number' && Number.isFinite(value)) this.defaultBonePose.set(id, value);
      }
    }
    if (model.defaultIk) {
      for (const [id, value] of Object.entries(model.defaultIk)) {
        if (!value || typeof value.x !== 'number' || typeof value.y !== 'number') continue;
        this.defaultIk.set(id, {
          x: Math.max(0, Math.min(1, value.x)),
          y: Math.max(0, Math.min(1, value.y)),
          weight: Math.max(0, Math.min(1, value.weight ?? 1)),
        });
      }
    }
  }

  private buildPhysics(physics: SowPhysics | null): void {
    const key = physics ? JSON.stringify(physics) : '';
    if (key === this.physicsKey) return;
    this.physicsKey = key;
    this.physics = physics;
    this.chains.clear();
    this.chainDefs = [];
    for (const def of physics?.chains ?? []) {
      if (!Array.isArray(def.points) || def.points.length < 2) continue;
      this.chainDefs.push(def);
      this.chains.set(
        def.id,
        createChain(def.points.map(([x, y]) => ({ x, y })), {
          k: def.k ?? def.stiffness,
          damp: def.damp ?? def.damping,
          drive: def.drive,
          limit: def.limit,
        }),
      );
    }
  }

  clearFraming(): void {
    this.framingExplicit = false;
    const next = this.modelCamera ?? 'bust';
    if (this.framing === next) return;
    this.framing = next;
    this.fit();
  }

  setFraming(framing: SowFraming): void {
    const next: SowFraming = framing === 'bust' || framing === 'face' ? framing : 'full';
    this.framingExplicit = true;
    if (this.framing === next) return;
    this.framing = next;
    this.fit();
    this.scheduleSave();
  }

  getFraming(): SowFraming {
    return this.framing;
  }

  stats(): { fps: number; layers: number; drawCalls: number; textureMb: number } {
    return { ...this.lastStats };
  }

  currentParams(): Record<string, number> {
    return { ...this.lastEditorParams };
  }

  currentBonePose(): Record<string, number> {
    return Object.fromEntries(this.lastEditorBonePose);
  }

  layerScreenRect(id: string): { x: number; y: number; w: number; h: number } | null {
    const rt = this.maskIndex.get(id);
    if (!rt) return null;
    const scale = this.baseScale * this.user.scale;
    const inv = 1 / (this.renderScale || 1);
    const x = (this.baseCX + this.user.x + (rt.def.x - this.modelW / 2) * scale) * inv;
    const y = (this.baseCY + this.user.y + (rt.def.y - this.modelH / 2) * scale) * inv;
    return { x, y, w: rt.def.w * scale * inv, h: rt.def.h * scale * inv };
  }

  pickLayerAt(clientX: number, clientY: number): string | null {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const rt = this.layers[i];
      if (rt.def.visible === false) continue;
      const r = this.layerScreenRect(rt.def.id);
      if (!r) continue;
      if (x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h) return rt.def.id;
    }
    return null;
  }

  getViewportScale(): number {
    return Math.max(0.0001, (this.baseScale * this.user.scale) / (this.renderScale || 1));
  }

  modelDelta(dx: number, dy: number): [number, number] {
    const scale = this.getViewportScale();
    return [dx / scale, dy / scale];
  }

  screenToModel(clientX: number, clientY: number): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    const scale = this.getViewportScale();
    const inv = 1 / (this.renderScale || 1);
    const x = (clientX - rect.left - (this.baseCX + this.user.x) * inv) / scale + this.modelW / 2;
    const y = (clientY - rect.top - (this.baseCY + this.user.y) * inv) / scale + this.modelH / 2;
    return [x, y];
  }

  screenToModelNormalized(clientX: number, clientY: number): [number, number] {
    const [x, y] = this.screenToModel(clientX, clientY);
    return [
      Math.max(0, Math.min(1, x / Math.max(1, this.modelW))),
      Math.max(0, Math.min(1, y / Math.max(1, this.modelH))),
    ];
  }

  modelToScreen(x: number, y: number): [number, number] {
    const scale = this.getViewportScale();
    const inv = 1 / (this.renderScale || 1);
    return [
      (this.baseCX + this.user.x) * inv + (x - this.modelW / 2) * scale,
      (this.baseCY + this.user.y) * inv + (y - this.modelH / 2) * scale,
    ];
  }

  boneScreenPoints(): Array<{ id: string; parent?: string; x: number; y: number; angle: number }> {
    if (!this.skeleton) return [];
    const pose = this.displayedPose.size ? this.displayedPose : computeBonePose(this.skeleton, this.editorBonePose).pose;
    const out: Array<{ id: string; parent?: string; x: number; y: number; angle: number }> = [];
    for (const bone of this.skeleton.bones) {
      const m = pose.get(bone.id);
      if (!m) continue;
      const [x, y] = this.modelToScreen(m.e, m.f);
      out.push({ id: bone.id, parent: bone.parent, x, y, angle: Math.atan2(m.b, m.a) });
    }
    return out;
  }

  ikScreenTargets(): Array<{ id: string; x: number; y: number; weight: number }> {
    const out: Array<{ id: string; x: number; y: number; weight: number }> = [];
    for (const [id, target] of this.editorIk) {
      const [x, y] = this.modelToScreen(target.x * this.modelW, target.y * this.modelH);
      out.push({ id, x, y, weight: target.weight });
    }
    return out;
  }

  pickBoneAt(clientX: number, clientY: number, radius = 16): string | null {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best: { id: string; d: number } | null = null;
    for (const bone of this.boneScreenPoints()) {
      const d = Math.hypot(x - bone.x, y - bone.y);
      if (d <= radius && (!best || d < best.d)) best = { id: bone.id, d };
    }
    return best?.id ?? null;
  }

  applyLayout(model: SowModel): boolean {
    if (this.disposed) return false;
    if (this.layers.length !== model.layers.length) return false;
    const current = new Map(this.layers.map((rt) => [rt.def.id, rt]));
    if (current.size !== model.layers.length) return false;
    for (const def of model.layers) {
      const rt = current.get(def.id);
      if (!rt || rt.w !== def.w || rt.h !== def.h) return false;
      if (rt.def.role !== def.role) return false;
      if ((rt.def.frames?.length || 0) !== (def.frames?.length || 0)) return false;
    }
    this.modelW = Math.max(1, model.canvas[0]);
    this.modelH = Math.max(1, model.canvas[1]);
    this.modelAnchors = model.anchors ?? this.modelAnchors;
    this.rigGeo = this.modelAnchors ? deriveRigGeometry(this.modelW, this.modelH, this.modelAnchors) : null;
    this.modelRig = model.rig ?? this.modelRig;
    this.splitPortrait = model.autoRig?.splitPortrait === true;
    this.modelPortrait = model.portrait === true;
    this.faceLockToHead = shouldLockFaceToHead(model.layers, this.modelPortrait);
    this.modelEmotionMap = (model.emotionMap || {}) as Record<string, { expression?: string; motion?: string; intensity?: number }>;
    this.blushConfig = model.blushConfig ?? null;
    const turnLimitVal = Number(model.physics?.maxTurn ?? model.rig?.yaw);
    this.turnLimit = Math.max(4, Math.min(30, Number.isFinite(turnLimitVal) && turnLimitVal > 0 ? turnLimitVal : 14));
    this.effectDefs = Array.isArray(model.effects) ? [...model.effects] : this.effectDefs;
    this.parts = Array.isArray(model.rig?.parts) ? (model.rig!.parts as SowPartGroup[]) : [];
    this.setSkeleton(model);
    this.emotionBodyConfig = sanitizeBodyEmotionConfig(model.bodyEmotion) || {};
    this.emotionBodyProjectEnabled = this.emotionBodyConfig.enabled !== false;
    const nextSafety = detectArmSafety(
      this.skeleton,
      this.layers.map((rt) => ({ ...rt.def, resolvedBone: rt.boneId || undefined })),
    );
    this.armSafety = nextSafety;
    this.emotionBody.setArmSafety(nextSafety);
    this.emotionBody.setContext(this.skeleton, this.modelAnchors, this.modelW, this.modelH, this.emotionBodyConfig.profile || null, this.defaultBonePose);
    this.emotionBody.setPerformance({
      style: this.emotionBodyConfig.style || 'natural',
      gestureDensity: this.emotionBodyConfig.gestureDensity ?? 0.65,
      variant: this.emotionBodyConfig.variant || 'A',
    });
    this.syncEmotionBodyEnabled();
    this.modelCamera = model.camera ?? null;
    if (model.physics !== undefined) this.buildPhysics(model.physics ?? null);
    const next: SoWLiveLayerRuntime[] = [];
    for (const def of model.layers) {
      const rt = current.get(def.id)!;
      rt.def = { ...def };
      this.rebuildLayerWeights(rt);
      next.push(rt);
    }
    next.sort((a, b) => effectiveLayerDepth(a.def) - effectiveLayerDepth(b.def));
    this.layers = next;
    this.maskIndex = new Map();
    for (const rt of this.layers) this.maskIndex.set(rt.def.id, rt);
    this.fit();
    return true;
  }

  applyAssets(model: SowModel, images: Map<string, ImageBitmap>): boolean {
    const gl = this.gl;
    if (!gl || this.disposed) return false;
    if (!this.applyLayout(model)) return false;
    for (const def of model.layers) {
      const rt = this.maskIndex.get(def.id);
      if (!rt) return false;
      const bmp = images.get(def.texture);
      if (bmp) {
        const next = this.uploadTexture(gl, bmp);
        if (rt.texture) {
          try {
            gl.deleteTexture(rt.texture);
          } catch {}
        }
        rt.texture = next;
      }
      const frames = def.frames || [];
      for (let i = 0; i < frames.length; i++) {
        const f = images.get(frames[i]);
        if (!f) continue;
        const next = this.uploadTexture(gl, f);
        if (rt.frameTextures[i]) {
          try {
            gl.deleteTexture(rt.frameTextures[i]);
          } catch {}
        }
        rt.frameTextures[i] = next;
        rt.frameVisemes[i] = def.visemes?.[i] || inferFrameState(frames[i]);
      }
    }
    this.setStatus('ready');
    return true;
  }

  private focusRect(): [number, number, number, number] {
    const a = this.modelAnchors;
    if (!a || this.framing === 'full') return [0, 0, this.modelW, this.modelH];
    const head = a.head;
    let x0: number;
    let y0: number;
    let x1: number;
    let y1: number;
    if (this.framing === 'face') {
      x0 = head.cx - head.rx * 2.1;
      x1 = head.cx + head.rx * 2.1;
      y0 = head.cy - head.ry * 1.9;
      y1 = head.cy + head.ry * 2.3;
    } else {
      x0 = head.cx - Math.max(head.rx * 2.3, a.chest.rx * 2.1);
      x1 = head.cx + Math.max(head.rx * 2.3, a.chest.rx * 2.1);
      y0 = head.cy - head.ry * 1.7;
      y1 = a.chest.cy + a.chest.ry * 1.5;
    }
    x0 = Math.max(0, Math.min(this.modelW - 16, x0));
    x1 = Math.max(x0 + 16, Math.min(this.modelW, x1));
    y0 = Math.max(0, Math.min(this.modelH - 16, y0));
    y1 = Math.max(y0 + 16, Math.min(this.modelH, y1));
    return [x0, y0, x1, y1];
  }

  private rebuildLayerWeights(rt: SoWLiveLayerRuntime): void {
    const { def, cols, rows } = rt;
    const g = this.rigGeo;
    const lcx = def.x + def.w / 2;
    const lcy = def.y + def.h / 2;
    const isFacialSprite = def.role === 'eye_L' || def.role === 'eye_R' || def.role === 'mouth' || def.role === 'eyes';
    const ang = typeof def.angle === 'number'
      ? def.angle
      : !isFacialSprite && def.role === 'accessory'
        ? (this.modelAnchors?.head?.angle ?? 0)
        : 0;
    const hasAng = Math.abs(ang) > 1e-4;
    const cosA = hasAng ? Math.cos(ang) : 1;
    const sinA = hasAng ? Math.sin(ang) : 0;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        let bx = def.x + (def.w * c) / (cols - 1);
        let by = def.y + (def.h * r) / (rows - 1);
        if (hasAng) {
          const dx0 = bx - lcx;
          const dy0 = by - lcy;
          bx = lcx + dx0 * cosA - dy0 * sinA;
          by = lcy + dx0 * sinA + dy0 * cosA;
        }
        rt.baseX[i] = bx;
        rt.baseY[i] = by;
        if (g) {
          rt.weights[i] = computeVertexBaseWeights(bx, by, g);
        }
        
        
        rt.mouthInner[i] =
          def.role === 'mouth' && g
            ? mouthInnerWeight(bx, by, g.mouthCx, g.mouthCy, g.mouthInnerRx, g.mouthInnerRy, g.mouthAngle)
            : 0;
      }
    }
    this.prepareBoneBinding(rt);
  }

  private inferSideArmBone(def: SowLayer): string | null {
    const n = `${def.id} ${def.role || ''}`.toLowerCase();
    if (!/hand|palm|fist|wrist|кисть|ладонь|кулак|запясть/.test(n)) return null;
    if (/(?:^|[_\s-])l(?:$|[_\s-])|left|лев/.test(n)) return null;
    if (/(?:^|[_\s-])r(?:$|[_\s-])|right|прав/.test(n)) return null;
    const side = def.x + def.w / 2 < this.modelW / 2 ? 'L' : 'R';
    return `hand_${side}`;
  }

  private prepareBoneBinding(rt: SoWLiveLayerRuntime): void {
    const bones = this.skeleton?.bones || [];
    const weighted = (rt.def.boneWeights || [])
      .filter((w) => w.bone && Number.isFinite(w.weight) && w.weight > 0)
      .sort((a, b) => b.weight - a.weight)[0]?.bone;
    const wanted = rt.def.bone || weighted || inferBoneForLayer(rt.def.id, rt.def.role, rt.def.group) || this.inferSideArmBone(rt.def);
    const bone = wanted ? bones.find((b) => b.id === wanted) : null;
    if (!bone) {
      rt.boneId = null;
      rt.boneParentId = null;
      rt.boneChildId = null;
      rt.boneMix.fill(0);
      rt.boneParentMix.fill(0);
      return;
    }
    const isArm = /^(shoulder|upperarm|forearm|hand)_[LR]$/.test(bone.id);
    const parentBone = isArm && bone.parent ? bones.find((b) => b.id === bone.parent) || null : null;
    const childBone = isArm ? bones.find((b) => b.id === (this.boneChildren.get(bone.id)?.[0] || '')) || null : null;
    const hasDedicatedChildLayer =
      !!childBone &&
      this.layers.some(
        (l) => l.def.id !== rt.def.id && (l.def.bone || l.boneId || inferBoneForLayer(l.def.id, l.def.role, l.def.group)) === childBone.id,
      );
    let maxReach = 0;
    for (let i = 0; i < rt.baseX.length; i++) {
      maxReach = Math.max(maxReach, Math.hypot(rt.baseX[i] - bone.x, rt.baseY[i] - bone.y));
    }
    const segment = childBone ? Math.hypot(childBone.x - bone.x, childBone.y - bone.y) : 0;
    const spansChild = !!childBone && segment > 1 && maxReach > segment * 1.25;
    const separateElbow = bone.id.startsWith('upperarm_') && hasDedicatedChildLayer;
    const separateSleeve = bone.id.startsWith('forearm_') && this.layers.some(l =>
      l !== rt && (l.def.bone || l.boneId || inferBoneForLayer(l.def.id, l.def.role, l.def.group)) === parentBone?.id);
    const childMax = separateElbow ? 0.12 : hasDedicatedChildLayer && !spansChild ? 0.5 : 1.0;
    const proximalR = parentBone ? limbJointRadius(parentBone, bone) : 0;
    const distalR = childBone ? limbJointRadius(bone, childBone) : 0;
    rt.boneId = bone.id;
    rt.boneParentId = parentBone?.id || null;
    rt.boneChildId = childBone?.id || null;
    for (let i = 0; i < rt.baseX.length; i++) {
      const bx = rt.baseX[i];
      const by = rt.baseY[i];
      let wp = parentBone
        ? jointBlendWeight(Math.hypot(bx - bone.x, by - bone.y), proximalR, separateSleeve ? 0.12 : 0.5)
        : 0;
      let wc = childBone
        ? jointBlendWeight(Math.hypot(bx - childBone.x, by - childBone.y), distalR, childMax)
        : 0;
      const sum = wp + wc;
      if (sum > 1) {
        wp /= sum;
        wc /= sum;
      }
      rt.boneParentMix[i] = wp;
      rt.boneMix[i] = wc;
    }
  }

  private buildLayer(gl: WebGL2RenderingContext, def: SowLayer, bmp: ImageBitmap): SoWLiveLayerRuntime {
    const { cols, rows } = gridSize(def.w, def.h, def.role);
    const count = cols * rows;
    const baseX = new Float32Array(count);
    const baseY = new Float32Array(count);
    const mouthInner = new Float32Array(count);
    const weights: VertexBaseWeights[] = new Array(count);
    const packed = new Float32Array(count * 4);
    const uv = new Float32Array(count * 2);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        uv[i * 2] = c / (cols - 1);
        uv[i * 2 + 1] = r / (rows - 1);
      }
    }
    const quads = (cols - 1) * (rows - 1);
    const index = new Uint16Array(quads * 6);
    let k = 0;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        index[k++] = a;
        index[k++] = d;
        index[k++] = b;
        index[k++] = b;
        index[k++] = d;
        index[k++] = e;
      }
    }
    const texture = this.uploadTexture(gl, bmp);
    const frameTextures: WebGLTexture[] = [];
    const frameVisemes: string[] = [];
    const rt: SoWLiveLayerRuntime = {
      def,
      texture,
      frameTextures,
      frameVisemes,
      w: def.w,
      h: def.h,
      cols,
      rows,
      baseX,
      baseY,
      weights,
      mouthInner,
      packed,
      uv,
      index,
      vbo: gl.createBuffer(),
      ibo: gl.createBuffer(),
      count: index.length,
      springX: 0,
      springV: 0,
      motionOpacity: 1,
      boneId: null,
      boneParentId: null,
      boneChildId: null,
      boneMix: new Float32Array(count),
      boneParentMix: new Float32Array(count),
    };
    this.rebuildLayerWeights(rt);
    gl.bindBuffer(gl.ARRAY_BUFFER, rt.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, packed.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rt.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    return rt;
  }

  private uploadTexture(gl: WebGL2RenderingContext, bmp: ImageBitmap): WebGLTexture {
    const texture = gl.createTexture();
    if (!texture) throw new Error('texture alloc failed');
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  attachMouthFrames(images: Map<string, ImageBitmap>): void {
    const gl = this.gl;
    if (!gl) return;
    for (const rt of this.layers) {
      const role = rt.def.role;
      if ((role !== 'mouth' && role !== 'eyes' && role !== 'eye_L' && role !== 'eye_R') || !rt.def.frames) continue;
      for (let i = 0; i < rt.def.frames.length; i++) {
        const bmp = images.get(rt.def.frames[i]);
        if (!bmp) continue;
        rt.frameTextures[i] = this.uploadTexture(gl, bmp);
        rt.frameVisemes[i] = rt.def.visemes?.[i] || inferFrameState(rt.def.frames[i]);
      }
    }
  }

  setForcedEyeState(state: SowEyeStateId | null): void {
    this.forcedEyeState = state;
  }

  setForcedMouthState(state: string | null): void {
    this.forcedMouthState = state;
  }

  setBlushConfig(cfg: SowBlushConfig | null): void {
    this.blushConfig = cfg;
  }

  setPreviewEffects(effects: SowPreviewEffects): void {
    this.previewEffects = { ...effects };
  }

  setTurnLimit(limit: number): void {
    this.turnLimit = Math.max(4, Math.min(30, Number(limit) || 14));
  }

  private emotionNow(): number {
    return this.emotionClock;
  }

  setEmotionBodyEnabled(enabled: boolean): void {
    this.emotionBodyEnabled = !!enabled;
    this.syncEmotionBodyEnabled();
  }

  setEmotionBodyProjectEnabled(enabled: boolean): void {
    this.emotionBodyProjectEnabled = !!enabled;
    this.syncEmotionBodyEnabled();
  }

  private syncEmotionBodyEnabled(): void {
    const enabled = this.emotionBodyEnabled && this.emotionBodyProjectEnabled;
    this.emotionBody.setEnabled(enabled);
    if (enabled) {
      this.emotionBody.setTarget(this.lastEmotionApplied || 'neutral', this.emotionIntensity, this.emotionNow());
      this.emotionEyes.setEmotion(this.lastEmotionApplied || 'neutral', this.emotionNow());
    }
  }

  setEmotionBodyStrength(strength: number): void {
    const value = Number(strength);
    this.emotionBodyStrength = Number.isFinite(value) ? Math.max(0, Math.min(1.5, value)) : 1;
  }

  private effectiveEmotionBodyStrength(): number {
    const model = Number(this.emotionBodyConfig.strength);
    if (Number.isFinite(model)) return Math.max(0, Math.min(1.5, model * this.emotionBodyStrength));
    return this.emotionBodyStrength;
  }

  setEmotionBodyConfig(config: SowBodyEmotionConfig | null | undefined): void {
    this.emotionBodyConfig = sanitizeBodyEmotionConfig(config) || {};
    this.emotionBodyProjectEnabled = this.emotionBodyConfig.enabled !== false;
    this.emotionBody.setArmProfile(this.emotionBodyConfig.profile || null);
    this.emotionBody.setPerformance({
      style: this.emotionBodyConfig.style || 'natural',
      gestureDensity: this.emotionBodyConfig.gestureDensity ?? 0.65,
      variant: this.emotionBodyConfig.variant || 'A',
    });
    this.syncEmotionBodyEnabled();
  }

  setEmotionBodyStyle(style: SowEmotionStyle): void {
    this.emotionBodyConfig = { ...this.emotionBodyConfig, style };
    this.emotionBody.setPerformance({ style });
  }

  setEmotionBodyVariant(variant: 'A' | 'B'): void {
    this.emotionBodyConfig = { ...this.emotionBodyConfig, variant };
    this.emotionBody.setPerformance({ variant });
  }

  setEmotionBodyGestureDensity(density: number): void {
    const value = Math.max(0, Math.min(1, Number(density)));
    this.emotionBodyConfig = { ...this.emotionBodyConfig, gestureDensity: Number.isFinite(value) ? value : 0.65 };
    this.emotionBody.setPerformance({ gestureDensity: this.emotionBodyConfig.gestureDensity });
  }

  setArmProfile(profile: SowArmProfile | null): void {
    this.emotionBodyConfig = { ...this.emotionBodyConfig, profile: profile || undefined };
    this.emotionBody.setArmProfile(profile);
  }

  getArmProfile(): SowArmProfile {
    return this.emotionBody.getArmProfile();
  }

  getEmotionBodyTier(): RigTier {
    return this.emotionBody.tier;
  }

  getArmSafety(): ArmSafetyInfo {
    return { L: this.armSafety.L, R: this.armSafety.R, reasons: [...this.armSafety.reasons] };
  }

  getEmotionBodyDebugState(): ReturnType<EmotionBodyEngine['debugState']> {
    return this.emotionBody.debugState();
  }

  snapshotDataUrl(maxSide = 256, mime = 'image/png'): string | null {
    if (!this.gl || !this.canvas || typeof document === 'undefined') return null;
    this.update(1 / 60);
    this.draw();
    const gl = this.gl;
    const w = Math.max(1, this.canvas.width);
    const h = Math.max(1, this.canvas.height);
    const pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const full = document.createElement('canvas');
    full.width = w;
    full.height = h;
    const fctx = full.getContext('2d');
    if (!fctx) return null;
    const img = fctx.createImageData(w, h);
    const row = w * 4;
    for (let y = 0; y < h; y++) {
      const src = (h - 1 - y) * row;
      img.data.set(pixels.subarray(src, src + row), y * row);
    }
    fctx.putImageData(img, 0, 0);
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(w * scale));
    out.height = Math.max(1, Math.round(h * scale));
    const octx = out.getContext('2d');
    if (!octx) return null;
    octx.drawImage(full, 0, 0, out.width, out.height);
    return out.toDataURL(mime, 0.92);
  }

  setBonePose(pose: Record<string, number>): void {
    this.editorBonePose.clear();
    for (const [id, value] of Object.entries(pose || {})) {
      if (typeof value === 'number' && Number.isFinite(value)) this.editorBonePose.set(id, value);
    }
  }

  clearBonePose(): void {
    this.editorBonePose.clear();
  }

  setModelDefaults(pose: Record<string, number>, ik: Record<string, { x: number; y: number; weight?: number }>): void {
    this.defaultBonePose.clear();

    for (const [id, value] of Object.entries(pose || {})) {
      if (typeof value === 'number' && Number.isFinite(value)) this.defaultBonePose.set(id, value);
    }
    this.defaultIk.clear();
    for (const [id, value] of Object.entries(ik || {})) {
      if (!value || typeof value.x !== 'number' || typeof value.y !== 'number') continue;
      this.defaultIk.set(id, {
        x: Math.max(0, Math.min(1, value.x)),
        y: Math.max(0, Math.min(1, value.y)),
        weight: Math.max(0, Math.min(1, value.weight ?? 1)),
      });
    }
    this.editorBonePose.clear();
    this.editorIk.clear();
    this.emotionBody.setBaseBonePose(this.defaultBonePose);
  }

  private editorPoseDiffers(): boolean {
    if (this.editorBonePose.size === 0 && this.editorIk.size === 0) return false;
    if (this.editorBonePose.size !== this.defaultBonePose.size) return true;
    for (const [id, value] of this.editorBonePose) {
      if (Math.abs(value - (this.defaultBonePose.get(id) ?? 0)) > 1e-4) return true;
    }
    if (this.editorIk.size !== this.defaultIk.size) return true;
    for (const [id, target] of this.editorIk) {
      const base = this.defaultIk.get(id);
      if (!base) return true;
      if (Math.abs(target.x - base.x) > 1e-4 || Math.abs(target.y - base.y) > 1e-4 || Math.abs(target.weight - base.weight) > 1e-4) return true;
    }
    return false;
  }

  setIkTargets(targets: Record<string, { x: number; y: number; weight?: number }>): void {
    this.editorIk.clear();
    for (const [id, value] of Object.entries(targets || {})) {
      if (!value || typeof value.x !== 'number' || typeof value.y !== 'number') continue;
      this.editorIk.set(id, {
        x: Math.max(0, Math.min(1, value.x)),
        y: Math.max(0, Math.min(1, value.y)),
        weight: Math.max(0, Math.min(1, value.weight ?? 1)),
      });
    }
  }

  clearIkTargets(): void {
    this.editorIk.clear();
  }

  async setExpression(id: string, intensity = 1, keepCalibration = false): Promise<boolean> {
    const key = String(id || 'neutral').toLowerCase();
    const token = ++this.exprToken;
    if (!keepCalibration) {
      this.emotionCalibration.clear();
      this.emotionIntensity = 1;
    }
    if (key === 'neutral' || !key) {
      for (const e of this.expressions) e.target = 0;
      this.emotionCalibration.clear();
      this.emotionIntensity = 1;
      return true;
    }
    const file = await this.fetchExpression(key);
    if (token !== this.exprToken || this.disposed) return false;
    if (!file) return false;
    for (const e of this.expressions) {
      if (e.id !== key) e.target = 0;
    }
    const clamped = Math.max(0.05, Math.min(1, Number(intensity) || 1));
    const existing = this.expressions.find((e) => e.id === key);
    if (existing) {
      existing.target = 1;
      existing.intensity = clamped;
      return true;
    }
    this.expressions.push({
      id: key,
      file,
      weight: 0,
      target: 1,
      fadeIn: Math.max(0.05, file.FadeInTime),
      fadeOut: Math.max(0.05, file.FadeOutTime),
      intensity: clamped,
    });
    return true;
  }

  async setEmotion(nextEmotion: string, immediate = false): Promise<void> {
    const key = String(nextEmotion || 'neutral').toLowerCase();
    const binding = this.modelEmotionMap[key] || resolveSowEmotion(key);
    this.emotionIntensity = Math.max(0.05, Math.min(1, Number(binding.intensity) || 0.85));
    this.emotionBody.setTarget(key, this.emotionIntensity, this.emotionNow(), immediate);
    this.emotionEyes.setEmotion(key, this.emotionNow());
    this.emotionCalibration.clear();
    for (const [id, value] of Object.entries(binding.params || {})) {
      if (typeof value === 'number' && Number.isFinite(value)) this.emotionCalibration.set(id, value);
    }
    this.lastEmotionApplied = key;
    const pending = this.setExpression(binding.expression || key, this.emotionIntensity, true);
    const token = this.exprToken;
    if (!(await pending.catch(() => false)) && token === this.exprToken && !this.disposed) {
      for (const expression of this.expressions) expression.target = 0;
    }
  }

  use(driver: SowDriver): () => void {
    this.drivers.push(driver);
    this.drivers.sort((a, b) => (a.order || 0) - (b.order || 0));
    let removed = false;
    return () => {
      if (removed) return;
      removed = true;
      const at = this.drivers.indexOf(driver);
      if (at >= 0) this.drivers.splice(at, 1);
      try {
        driver.dispose?.();
      } catch {}
    };
  }

  exprWeight(id: string): number {
    const key = String(id || '').toLowerCase();
    let w = 0;
    for (const e of this.expressions) {
      if (e.id === key && e.weight > w) w = e.weight;
    }
    return w;
  }

  private expressionLayerAlpha(layerId: string): number {
    let alpha = 1;
    for (const e of this.expressions) {
      if (e.weight <= 0.001 || !Array.isArray(e.file.layers)) continue;
      for (const override of e.file.layers) {
        if (override.id !== layerId) continue;
        const target = override.visible ? Math.max(0, Math.min(1, override.opacity ?? 1)) : 0;
        alpha = alpha * (1 - e.weight) + target * e.weight;
      }
    }
    return Math.max(0, Math.min(1, alpha));
  }

  poke(mx: number, my: number, strength = 1): boolean {
    const s = Math.max(0, Math.min(3, Number(strength) || 0));
    if (s <= 0) return false;
    let moved = 0;
    for (const rt of this.layers) {
      const cx = rt.def.x + rt.w / 2;
      const cy = rt.def.y + rt.h / 2;
      const dist = Math.hypot(mx - cx, my - cy);
      const radius = Math.max(rt.w, rt.h) * 1.5 + 60;
      if (dist > radius) continue;
      const dir = mx >= cx ? 1 : -1;
      rt.springV += dir * s * 26 * (1 - dist / radius);
      moved++;
    }
    return moved > 0;
  }

  private async fetchExpression(id: string): Promise<SowExpressionFile | null> {
    const hit = this.exprCache.get(id);
    if (hit) return hit;
    const bundled = this.bundleExpressions.get(id);
    if (bundled) {
      this.exprCache.set(id, bundled);
      return bundled;
    }
    if (!this.expBaseUrl) return null;
    try {
      const res = await fetch(`${this.expBaseUrl}/${id}.sowexp.json`);
      if (!res.ok) return null;
      const raw = (await res.json()) as SowExpressionFile;
      if (raw.Type !== 'SoWLive Expression' || !Array.isArray(raw.Parameters)) return null;
      this.exprCache.set(id, raw);
      return raw;
    } catch {
      return null;
    }
  }

  private async fetchMotion(id: string): Promise<SowMotionFile | null> {
    const key = String(id || '').toLowerCase();
    if (!key) return null;
    const hit = this.motionCache.get(key);
    if (hit) return hit;
    const bundled = this.bundleMotions.get(key);
    if (bundled) {
      this.motionCache.set(key, bundled);
      return bundled;
    }
    if (this.motionsIndex.some((m) => m.id === key) && this.motionBaseUrl) {
      try {
        const res = await fetch(`${this.motionBaseUrl}/${key}.sowmotion.json`);
        if (res.ok) {
          const raw = (await res.json()) as SowMotionFile;
          if (validateSowMotion(raw).length === 0) {
            this.motionCache.set(key, raw);
            return raw;
          }
        }
      } catch {}
    }
    const byGroup = this.motionsIndex.filter((m) => (m.groups || []).includes(key));
    if (byGroup.length > 0) {
      let hash = 0;
      for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
      const pick = byGroup[hash % byGroup.length];
      return this.fetchMotion(pick.id);
    }
    return null;
  }

  isPointOnModel(clientX: number, clientY: number): boolean {
    try {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      if (x < 0 || x > rect.width || y < 0 || y > rect.height) return false;
      const px = (x / rect.width) * this.canvasW;
      const py = (y / rect.height) * this.canvasH;
      const lx = (px - this.baseCX - this.user.x) / (this.baseScale * this.user.scale) + this.modelW / 2;
      const ly = (py - this.baseCY - this.user.y) / (this.baseScale * this.user.scale) + this.modelH / 2;
      return lx >= 0 && lx <= this.modelW && ly >= 0 && ly <= this.modelH;
    } catch {
      return false;
    }
  }

  setAmbientLighting(color: [number, number, number] | string, strength = 0.25): void {
    if (Array.isArray(color) && color.length >= 3) {
      this.ambientColor = [color[0], color[1], color[2]];
    } else if (typeof color === 'string') {
      const s = color.trim().toLowerCase();
      if (s.startsWith('#')) {
        const hex = s.slice(1);
        const r = parseInt(hex.slice(0, 2), 16) / 255;
        const g = parseInt(hex.slice(2, 4), 16) / 255;
        const b = parseInt(hex.slice(4, 6), 16) / 255;
        if (!isNaN(r) && !isNaN(g) && !isNaN(b)) this.ambientColor = [r, g, b];
      }
    }
    this.ambientStrength = Math.max(0, Math.min(1, Number(strength) || 0));
  }

  handleTouch(clientX: number, clientY: number): { zone: 'head' | 'cheek' | 'eye' | 'body' | 'miss'; action: string } {
    try {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return { zone: 'miss', action: '' };
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const px = (x / rect.width) * this.canvasW;
      const py = (y / rect.height) * this.canvasH;
      const scale = this.baseScale * this.user.scale;
      if (!Number.isFinite(scale) || scale <= 0) return { zone: 'miss', action: '' };
      const lx = (px - this.baseCX - this.user.x) / scale + this.modelW / 2;
      const ly = (py - this.baseCY - this.user.y) / scale + this.modelH / 2;

      this.poke(lx, ly, 1.2);
      const anchors = this.modelAnchors;
      const geo = this.rigGeo;
      if (!anchors || !geo) return { zone: 'body', action: 'poke' };

      const eyeY = (geo.eyeLCy + geo.eyeRCy) * 0.5;
      const headTop = anchors.head.cy - anchors.head.ry;

      
      if (ly < eyeY - (geo.eyeLRy || 20) * 0.5 && ly >= headTop - 60) {
        void this.playMotion('pet_happy', 0).catch(() => false);
        this.appliedParams.SowCheek = Math.min(1, (this.appliedParams.SowCheek ?? 0) + 0.4);
        return { zone: 'head', action: 'pet_happy' };
      }

      
      const distL = Math.hypot(lx - geo.eyeLCx, ly - geo.eyeLCy);
      const distR = Math.hypot(lx - geo.eyeRCx, ly - geo.eyeRCy);
      if (distL < (geo.eyeLRx || 30) * 1.3 || distR < (geo.eyeRRx || 30) * 1.3) {
        this.blinkPhase = 0.16;
        return { zone: 'eye', action: 'blink' };
      }

      
      const cheekY = eyeY + (geo.mouthCy - eyeY) * 0.45;
      const distCheekL = Math.hypot(lx - (geo.eyeLCx - geo.eyeLRx * 0.2), ly - cheekY);
      const distCheekR = Math.hypot(lx - (geo.eyeRCx + geo.eyeRRx * 0.2), ly - cheekY);
      const cheekR = Math.max(25, (geo.eyeLRx || 25) * 1.35);
      if (distCheekL < cheekR || distCheekR < cheekR) {
        this.appliedParams.SowCheek = Math.min(1, (this.appliedParams.SowCheek ?? 0) + 0.55);
        void this.playMotion('shy_fidget', 0).catch(() => false);
        return { zone: 'cheek', action: 'blush_shy' };
      }

      return { zone: 'body', action: 'poke' };
    } catch {
      return { zone: 'miss', action: '' };
    }
  }

  pokeAt(clientX: number, clientY: number, strength = 1): boolean {
    try {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const px = (x / rect.width) * this.canvasW;
      const py = (y / rect.height) * this.canvasH;
      const scale = this.baseScale * this.user.scale;
      if (!Number.isFinite(scale) || scale <= 0) return false;
      const lx = (px - this.baseCX - this.user.x) / scale + this.modelW / 2;
      const ly = (py - this.baseCY - this.user.y) / scale + this.modelH / 2;
      return this.poke(lx, ly, strength);
    } catch {
      return false;
    }
  }

  addPan(dxPx: number, dyPx: number): void {
    const s = this.renderScale || 1;
    this.user.x += (Number(dxPx) || 0) * s;
    this.user.y += (Number(dyPx) || 0) * s;
  }

  zoomByFactor(factor: number): void {
    const f = Number(factor);
    if (!Number.isFinite(f) || f <= 0) return;
    this.user.scale = clampScale(this.user.scale * f);
    this.scheduleSave();
  }

  resetUser(): void {
    this.user = { x: 0, y: 0, scale: 1 };
    this.persistTransform();
  }

  endGesture(): void {
    this.persistTransform();
  }

  requestResize(w: number, h: number): void {
    if (this.disposed || !this.gl) return;
    if (!w || !h || w <= 10 || h <= 10) return;
    this.pendingW = Math.round(w);
    this.pendingH = Math.round(h);
    if (this.resizeScheduled) return;
    this.resizeScheduled = true;
    requestAnimationFrame(() => {
      this.resizeScheduled = false;
      if (this.disposed || !this.gl) return;
      this.doResize(this.pendingW, this.pendingH);
    });
  }

  doResize(w: number, h: number): void {
    const gl = this.gl;
    if (!gl || this.disposed) return;
    if (!w || !h || w <= 10 || h <= 10) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const res = Math.max(1, Math.min(dpr, SOWLIVE_DPR_CAP));
    this.renderScale = res;
    const bw = Math.round(w * res);
    const bh = Math.round(h * res);
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
    }
    this.canvasW = bw;
    this.canvasH = bh;
    this.syncViewport();
    this.fit();
  }

  fit(): void {
    if (!this.canvasW || !this.canvasH) return;
    const [x0, y0, x1, y1] = this.focusRect();
    const rw = Math.max(1, x1 - x0);
    const rh = Math.max(1, y1 - y0);
    const s = Math.min((this.canvasW * SOWLIVE_FIT_PAD) / rw, (this.canvasH * SOWLIVE_FIT_PAD) / rh);
    this.baseScale = s;
    const rcx = (x0 + x1) / 2;
    const rcy = (y0 + y1) / 2;
    this.baseCX = this.canvasW / 2 - (rcx - this.modelW / 2) * s;
    this.baseCY = this.canvasH / 2 - (rcy - this.modelH / 2) * s;
  }

  private syncViewport(): void {
    const gl = this.gl;
    if (!gl) return;
    gl.viewport(0, 0, this.canvasW, this.canvasH);
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persistTransform();
    }, 400);
  }

  private persistTransform(): void {
    saveTransform(this.transformKey, { x: this.user.x, y: this.user.y, scale: this.user.scale }, this.transformScope);
  }

  private startLoop(): void {
    if (this.running || this.disposed) return;
    this.running = true;
    const frame = (now: number) => {
      if (this.disposed) {
        this.running = false;
        return;
      }
      this.raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastT) / 1000));
      this.lastT = now;
      this.fpsAccum += dt;
      const interval = 1 / this.targetFps;
      if (this.fpsAccum + 0.0005 < interval) return;
      const step = Math.max(1, Math.floor((this.fpsAccum + 0.0005) / interval)) * interval;
      this.fpsAccum = Math.max(0, this.fpsAccum - step);
      const slices = Math.min(6, Math.max(1, Math.ceil(step * 60 - 1e-6)));
      for (let i = 0; i < slices; i++) this.update(step / slices);
      this.draw();
    };
    this.lastT = performance.now();
    this.raf = requestAnimationFrame(frame);
  }

  private springAxis(value: number, velocity: number, target: number, dt: number, omega: number, zeta: number): [number, number] {
    const steps = Math.max(1, Math.min(16, Math.ceil(dt / (1 / 120))));
    const h = dt / steps;
    let x = value;
    let v = velocity;
    for (let i = 0; i < steps; i++) {
      const a = omega * omega * (target - x) - 2 * zeta * omega * v;
      v += a * h;
      x += v * h;
    }
    return [x, v];
  }

  private update(dt: number): void {
    
    
    
    const wallDt = dt;
    this.smoothMouth += (this.mouth - this.smoothMouth) * (1 - Math.exp(-(this.mouth > this.smoothMouth ? 28 : 17) * dt));
    const speaking = this.mouth > 0.045;
    this.speechWeight += ((speaking ? 1 : 0) - this.speechWeight) * (1 - Math.exp(-(speaking ? 6 : 3.2) * dt));
    if (this.speechWeight < 0.005) this.speechTime = 0;
    else this.speechTime += dt;
    if (Math.abs(this.smoothMouth) < 0.005 && this.mouth <= 0.005) this.smoothMouth = 0;
    this.smoothVowel += (this.vowel - this.smoothVowel) * (1 - Math.exp(-26 * dt));
    if (Math.abs(this.smoothVowel) < 0.01 && Math.abs(this.vowel) <= 0.01) this.smoothVowel = 0;
    
    if (this.manualGazeTimer > 0) {
      this.manualGazeTimer -= dt;
    } else {
      this.saccadeTimer -= dt;
      if (this.saccadeTimer <= 0) {
        if (this.saccadeTX !== 0 || this.saccadeTY !== 0) {
          this.saccadeTX = 0;
          this.saccadeTY = 0;
          this.saccadeTimer = 2.2 + this.rand() * 2.8;
        } else {
          const angle = this.rand() * Math.PI * 2;
          const dist = 0.12 + this.rand() * 0.22;
          this.saccadeTX = Math.cos(angle) * dist;
          this.saccadeTY = Math.sin(angle) * dist * 0.6;
          this.saccadeTimer = 1.2 + this.rand() * 1.4;
        }
      }
      this.gazeTX = this.saccadeTX;
      this.gazeTY = this.saccadeTY;
    }
    [this.gazeX, this.gazeVX] = this.springAxis(this.gazeX, this.gazeVX, this.gazeTX, dt, 20, 1.05);
    [this.gazeY, this.gazeVY] = this.springAxis(this.gazeY, this.gazeVY, this.gazeTY, dt, 20, 1.05);

    this.microSaccadeTimer -= dt;
    if (this.microSaccadeTimer <= 0) {
      if (Math.abs(this.microSaccadeTargetX) > 0.001 || Math.abs(this.microSaccadeTargetY) > 0.001) {
        this.microSaccadeTargetX = 0;
        this.microSaccadeTargetY = 0;
        this.microSaccadeTimer = 1.4 + this.rand() * 2.2;
      } else {
        const msAngle = this.rand() * Math.PI * 2;
        const msDist = 0.02 + this.rand() * 0.035;
        this.microSaccadeTargetX = Math.cos(msAngle) * msDist;
        this.microSaccadeTargetY = Math.sin(msAngle) * msDist * 0.65;
        this.microSaccadeTimer = 0.6 + this.rand() * 1.1;
      }
    }
    [this.microSaccadeX, this.microSaccadeVX] = this.springAxis(this.microSaccadeX, this.microSaccadeVX, this.microSaccadeTargetX, dt, 34, 1.0);
    [this.microSaccadeY, this.microSaccadeVY] = this.springAxis(this.microSaccadeY, this.microSaccadeVY, this.microSaccadeTargetY, dt, 34, 1.0);

    const microTremorX = Math.sin(this.breathT * 19.0) * 0.0035 + Math.cos(this.breathT * 7.5) * 0.002;
    const microTremorY = Math.cos(this.breathT * 15.0) * 0.0025;

    const follow = 1 - Math.exp(-5 * dt);
    this.headGazeX += (this.gazeX - this.headGazeX) * follow;
    this.headGazeY += (this.gazeY - this.headGazeY) * follow;
    this.livingGazeX = this.gazeX + this.microSaccadeX + microTremorX * 0.15;
    this.livingGazeY = this.gazeY + this.microSaccadeY + microTremorY * 0.15;

    this.emotionClock += dt;
    this.breathT += dt;

    
    
    for (const e of this.expressions) {
      const target = e.target;
      const rate = target > e.weight ? e.fadeIn : e.fadeOut;
      const step = wallDt / Math.max(0.01, rate);
      e.weight += Math.sign(target - e.weight) * Math.min(Math.abs(target - e.weight), step);
    }
    this.expressions = this.expressions.filter((e) => e.weight > 0.001 || e.target > 0);

    const blend = 1 - Math.exp(-8 * dt);
    for (const [id, value] of this.emotionCalibration) {
      if (!this.activeCalibration.has(id)) this.activeCalibration.set(id, { value, weight: 0 });
    }
    for (const [id, state] of this.activeCalibration) {
      const target = this.emotionCalibration.get(id);
      const weight = target === undefined ? 0 : this.emotionIntensity;
      state.weight += (weight - state.weight) * blend;
      if (target !== undefined) state.value += (target - state.value) * blend;
      else if (state.weight < 0.001) this.activeCalibration.delete(id);
    }
    const baseParams = this.composeParams(1.0);
    const eyeLBase = baseParams.SowEyeLOpen ?? 1.0;
    const eyeRBase = baseParams.SowEyeROpen ?? 1.0;
    const smileLBase = baseParams.SowEyeLSmile ?? 0.0;
    const smileRBase = baseParams.SowEyeRSmile ?? 0.0;
    const eyesAlreadyClosed =
      (eyeLBase < EYE_CLOSED_MAX && eyeRBase < EYE_CLOSED_MAX) ||
      (smileLBase >= 0.75 && smileRBase >= 0.75);

    const BLINK_DUR = 0.16;
    const effectiveBodyStrength = this.effectiveEmotionBodyStrength();
    const eyeActive =
      this.emotionBodyEnabled &&
      this.emotionBodyProjectEnabled &&
      !this.scrubState &&
      effectiveBodyStrength > 0.001;
    const eyeFrame = eyeActive ? this.emotionEyes.update(dt, this.emotionNow()) : NEUTRAL_EYE_FRAME;
    const eyeStrength = eyeActive ? effectiveBodyStrength : 0;
    this.emotionPupil = 1 + (eyeFrame.pupil - 1) * eyeStrength;
    this.emotionBlinkRate = Math.max(0.45, Math.min(1.8, 1 + (eyeFrame.blinkRate - 1) * eyeStrength));
    if (eyeFrame.blinkNow && !eyesAlreadyClosed) {
      this.blinkPhase = BLINK_DUR;
      this.blinkT = (3.7 + this.rand() * 4.6) * this.emotionBlinkRate;
    }
    if (eyesAlreadyClosed) {
      this.blinkPhase = 0;
      this.blinkT = Math.max(this.blinkT, 3.0);
    } else {
      this.blinkT -= wallDt;
      if (this.blinkT <= 0) {
        this.blinkPhase = BLINK_DUR;
        this.blinkT = (3.7 + this.rand() * 4.6) * this.emotionBlinkRate;
      }
      if (this.blinkPhase > 0) this.blinkPhase = Math.max(0, this.blinkPhase - wallDt);
    }

    const elapsed = BLINK_DUR - this.blinkPhase;
    const blinkOpen =
      this.blinkPhase <= 0
        ? 1
        : elapsed < 0.055
          ? 0.5 + 0.5 * Math.cos(Math.PI * elapsed / 0.055)
          : 0.5 - 0.5 * Math.cos(Math.PI * (elapsed - 0.055) / 0.105);
    const params = eyesAlreadyClosed ? baseParams : this.composeParams(blinkOpen);

    
    this.idleActionTimer -= dt;
    if (this.idleActionTimer <= 0) {
      this.idleActionType = (this.idleActionType + 1) % 3;
      this.idleActionT = 0;
      this.idleActionTimer = 24 + this.rand() * 24;
    }
    let idleBreathBonus = 0;
    let idleAngleX = 0;
    let idleAngleZ = 0;
    if (this.idleActionT < 4.0) {
      this.idleActionT += dt;
      const env = Math.sin(Math.min(1, this.idleActionT / 4) * Math.PI) ** 2;
      if (this.idleActionType === 0) idleBreathBonus = env * 0.45;
      else if (this.idleActionType === 1) { idleAngleX = env * 3.0; idleAngleZ = env * 3.5; }
      else { idleAngleX = -env * 2.2; idleAngleZ = -env * 2.8; }
    }

    
    const emo = String(this.lastEmotionApplied || 'neutral').toLowerCase();
    const isSparkling = ['joy', 'amusement', 'excitement', 'love', 'caring', 'admiration'].includes(emo);
    const targetSparkle = isSparkling ? 0.90 : 0.0;
    this.sparkleCurrent += (targetSparkle - this.sparkleCurrent) * Math.min(1, dt * 3.5);
    const boneDeltas = new Map<string, number>();
    const ikTargets = new Map<string, { x: number; y: number; weight: number; natural?: boolean; bend?: 1 | -1 }>();
    const motionBoneClaims = new Map<string, number>();
    const motionParamClaims = new Map<string, number>();
    const motionIkClaims = new Map<string, number>();
    let emotionWeight = 0;
    let emotionFrame: EmotionBodyOutput = { bones: {}, params: {}, ik: {}, weight: 0 };
    for (const [id, value] of this.defaultBonePose) boneDeltas.set(id, value);
    for (const [id, target] of this.defaultIk) {
      ikTargets.set(id, { x: target.x * this.modelW, y: target.y * this.modelH, weight: target.weight });
    }
    if (this.scrubState) {
      const scrub = evalMotionAt(this.scrubState.motion, this.scrubState.time);
      this.motionLayers = scrub.layers;
      this.effectLevels = scrub.effects;
      for (const [id, v] of Object.entries(scrub.params)) {
        params[id] = clampSowParam(id, v);
        motionParamClaims.set(id, 1);
      }
      for (const [partId, v] of scrub.parts) {
        params[`SowPart_${partId}`] = Math.max(0, v);
      }
      for (const [id, v] of scrub.bones) {
        boneDeltas.set(id, v);
        motionBoneClaims.set(id, 1);
      }
      for (const [id, v] of scrub.ik) {
        ikTargets.set(id, { x: v.x * this.modelW, y: v.y * this.modelH, weight: v.weight });
        motionIkClaims.set(id, 1);
      }
    } else {
      const motion = this.mixer.update(dt);
      const mergedLayers = new Map<string, Partial<LayerSRT>>();
      for (const [id, part] of motion.layers) {
        const w = motion.layerWeights.get(id) ?? 1;
        const cur = mergedLayers.get(id) || {};
        const merged: Partial<LayerSRT> = { ...cur };
        for (const f of ['x', 'y', 'rot', 'sx', 'sy', 'opacity'] as const) {
          const n = (part as Record<string, number>)[f];
          if (typeof n !== 'number' || !Number.isFinite(n)) continue;
          if (f === 'sx' || f === 'sy') merged[f] = (cur[f] ?? 1) + (n - 1) * w;
          else if (f === 'opacity') merged[f] = (cur[f] ?? 1) + (n - 1) * w;
          else merged[f] = (cur[f] ?? 0) + n * w;
        }
        mergedLayers.set(id, merged);
      }
      this.motionLayers = mergedLayers;
      this.effectLevels = new Map(motion.effects);
      const nowPulse = performance.now();
      for (const [id, p] of this.effectPulses) {
        if (nowPulse > p.until) {
          this.effectPulses.delete(id);
          continue;
        }
        this.effectLevels.set(id, Math.max(this.effectLevels.get(id) ?? 0, p.level));
      }
      for (const [id, v] of Object.entries(motion.params)) {
        const w = motion.paramWeights.get(id) ?? 1;
        params[id] = clampSowParam(id, params[id] + (v - params[id]) * w);
        motionParamClaims.set(id, Math.max(motionParamClaims.get(id) ?? 0, w));
      }
      for (const [partId, v] of motion.parts) {
        params[`SowPart_${partId}`] = Math.max(0, (params[`SowPart_${partId}`] ?? paramDefault(`SowPart_${partId}`)) + v);
      }
      for (const [id, v] of motion.bones) {
        boneDeltas.set(id, v + (this.defaultBonePose.get(id) ?? 0) * (1 - (motion.boneWeights.get(id) ?? 1)));
        motionBoneClaims.set(id, Math.max(motionBoneClaims.get(id) ?? 0, motion.boneWeights.get(id) ?? 1));
      }
      for (const [id, v] of motion.ik) {
        ikTargets.set(id, { x: v.x * this.modelW, y: v.y * this.modelH, weight: v.weight });
        motionIkClaims.set(id, Math.max(motionIkClaims.get(id) ?? 0, v.weight));
      }
    }
    for (const [id, v] of this.editorBonePose) boneDeltas.set(id, v);
    for (const [id, t] of this.editorIk) {
      ikTargets.set(id, { x: t.x * this.modelW, y: t.y * this.modelH, weight: t.weight });
    }
    this.lastEditorBonePose = new Map(boneDeltas);
    this.lastEditorParams = { ...params };
    const editorActive = this.editorPoseDiffers();
    if (this.emotionBodyEnabled && !this.scrubState && !editorActive && effectiveBodyStrength > 0.001) {
      const raw = this.emotionBody.update(dt, this.emotionNow());
      emotionFrame = filterEmotionFrameForRig(raw, this.skeleton, {
        bones: motionBoneClaims,
        params: motionParamClaims,
        ik: motionIkClaims,
      });
      const strength = effectiveBodyStrength;
      emotionWeight = Math.min(1, emotionFrame.weight * strength);
      for (const [id, v] of Object.entries(emotionFrame.bones)) {
        boneDeltas.set(id, (boneDeltas.get(id) || 0) + v * strength);
      }
      for (const [id, v] of Object.entries(emotionFrame.params)) {
        params[id] = clampSowParam(id, (params[id] ?? paramDefault(id)) + v * strength);
      }
    }
    if (eyeStrength > 0.001) {
      if ((motionParamClaims.get('SowEyeBallX') ?? 0) < 1) {
        params.SowEyeBallX = clampSowParam('SowEyeBallX', (params.SowEyeBallX ?? 0) + eyeFrame.gazeX * eyeStrength * (1 - (motionParamClaims.get('SowEyeBallX') ?? 0)));
      }
      if ((motionParamClaims.get('SowEyeBallY') ?? 0) < 1) {
        params.SowEyeBallY = clampSowParam('SowEyeBallY', (params.SowEyeBallY ?? 0) + eyeFrame.gazeY * eyeStrength * (1 - (motionParamClaims.get('SowEyeBallY') ?? 0)));
      }
    }
    this.lastEmotionBody = emotionFrame;
    if (!editorActive && !this.scrubState && eyeActive && this.speechWeight > 0.005) {
      const phrase = this.speechTime;
      const weight = this.speechWeight * effectiveBodyStrength;
      const nod = Math.max(0, Math.sin(phrase * 2.45 + 0.45 * Math.sin(phrase * 1.6))) ** 3;
      const lean = Math.sin(phrase * 1.2) * Math.sin(phrase * 0.58);
      params.SowAngleY = clampSowParam('SowAngleY', (params.SowAngleY ?? 0) + nod * 1.55 * weight * (1 - (motionParamClaims.get('SowAngleY') ?? 0)));
      params.SowAngleZ = clampSowParam('SowAngleZ', (params.SowAngleZ ?? 0) + lean * 1.45 * weight * (1 - (motionParamClaims.get('SowAngleZ') ?? 0)));
      params.SowBodyAngleY = clampSowParam('SowBodyAngleY', (params.SowBodyAngleY ?? 0) + 0.55 * nod * weight * (1 - (motionParamClaims.get('SowBodyAngleY') ?? 0)));
    }
    if (this.skeleton) {
      const solved = computeBonePose(this.skeleton, boneDeltas, ikTargets);
      this.displayedPose = solved.pose;
      this.boneDelta = solved.delta;
    } else {
      this.displayedPose.clear();
      this.boneDelta.clear();
    }
    if (this.drivers.length > 0) {
      const frame: SowDriverFrame = {
        params,
        dt,
        time: this.breathT,
        add: (offsets) => {
          for (const [id, v] of Object.entries(offsets)) {
            if (typeof v !== 'number' || !Number.isFinite(v)) continue;
            params[id] = clampSowParam(id, (params[id] ?? paramDefault(id)) + v);
          }
        },
      };
      for (const d of [...this.drivers]) {
        try {
          d.update(frame);
        } catch {}
      }
    }
    const sizeRef = Math.max(1, Math.max(this.modelW, this.modelH) / 900);
    const rigSway = Math.max(0, this.modelRig?.sway ?? 1);
    const rigBreath = Math.max(0, this.modelRig?.breath ?? 1);

    
    const deepBreathCycle = Math.max(0, Math.sin(this.breathT * 0.14 - 1.0) - 0.72) * 2.5;
    const breathDuration = 5.6 + Math.sin(this.breathT * 0.08) * 0.5;
    this.breathPhase = (this.breathPhase + dt / breathDuration) % 1.0;
    const bPhase = this.breathPhase;
    let bNorm = 0;
    if (bPhase < 0.38) {
      const t = bPhase / 0.38;
      bNorm = t * t * (3 - 2 * t);
    } else if (bPhase < 0.48) {
      bNorm = 1.0;
    } else if (bPhase < 0.88) {
      const t = (bPhase - 0.48) / 0.40;
      bNorm = 1.0 - t * t * (3 - 2 * t);
    } else {
      bNorm = 0.0;
    }
    const breathAmp = Math.max(0, params.SowBreath ?? 0) * (1 + deepBreathCycle * 0.4) * rigBreath;
    const breath = bNorm * (breathAmp + (breathAmp > 0.02 ? idleBreathBonus : 0));

    const lagPhase = (bPhase + 0.92) % 1.0;
    const lagWave = lagPhase < 0.42 ? Math.sin((lagPhase / 0.42) * Math.PI * 0.5) : Math.cos(((lagPhase - 0.42) / 0.58) * Math.PI * 0.5);
    const headBreathY = (lagWave - 0.5) * (1.35 + deepBreathCycle * 0.55) * sizeRef * rigBreath;
    const idleScale = 1 - 0.7 * emotionWeight;
    const stillness = 0.25 + 0.75 * Math.sin(this.breathT * 0.19) ** 2;
    const driftX = stillness * (Math.sin(this.breathT * 0.24) * 0.85 + Math.sin(this.breathT * 0.12 + 1.2) * 0.45) * rigSway * (1 - 0.5 * emotionWeight);
    const driftZ = (stillness * Math.sin(this.breathT * 0.18 + 0.8) * 1.15 + this.headGazeX * 1.55) * rigSway * (1 - 0.5 * emotionWeight);

    const yawLimit = Math.max(1, Number(this.turnLimit ?? this.modelRig?.yaw) || 14);
    const pitchLimit = Math.max(1, Number(this.modelRig?.pitch) || 20);
    const rollLimit = Math.max(1, Number(this.modelRig?.roll) || 15);
    const angleX = Math.max(-yawLimit, Math.min(yawLimit, (params.SowAngleX || 0) + driftX + idleAngleX * idleScale + this.headGazeX * 4.0 * sizeRef * (1 - 0.4 * emotionWeight)));
    const angleY = Math.max(-pitchLimit, Math.min(pitchLimit, (params.SowAngleY || 0) - headBreathY - this.headGazeY * 3.0 * sizeRef * (1 - 0.4 * emotionWeight)));
    const angleZ = Math.max(-rollLimit, Math.min(rollLimit, (params.SowAngleZ || 0) + driftZ + idleAngleZ * idleScale));
    this.appliedParams = params;

    
    if (this.forcedEyeState) {
      this.eyeDrawL = [{ state: this.forcedEyeState, alpha: 1 }];
      this.eyeDrawR = [{ state: this.forcedEyeState, alpha: 1 }];
    } else {
      const isBlinking = this.blinkPhase > 0;
      const wantL = selectEyeTargetState(params.SowEyeLOpen ?? 1, params.SowEyeLSmile ?? 0, params.SowEyeForm ?? 0, isBlinking);
      const wantR = selectEyeTargetState(params.SowEyeROpen ?? 1, params.SowEyeRSmile ?? 0, params.SowEyeForm ?? 0, isBlinking);
      const eyeFadeSec = isBlinking ? 0.035 : 0.06;
      this.eyeDrawL = stepEyeTransition(this.eyeTrackerL, wantL, wallDt, eyeFadeSec);
      this.eyeDrawR = stepEyeTransition(this.eyeTrackerR, wantR, wallDt, eyeFadeSec);
    }

    const pupilForm = Math.max(-1, Math.min(1, params.SowEyeForm ?? 0));
    let pupilTarget = this.emotionPupil * (1 + pupilForm * 0.055);
    pupilTarget = Math.max(0.8, Math.min(1.3, pupilTarget));
    this.irisPupilScale += (pupilTarget - this.irisPupilScale) * Math.min(1, dt * 5);

    this.statFrames++;
    this.statTime += dt;
    if (this.statTime >= 0.5) {
      this.lastStats = {
        fps: Math.round(this.statFrames / this.statTime),
        layers: this.layers.length,
        drawCalls: this.drawnLayers,
        textureMb: Math.round((this.textureBytes / (1024 * 1024)) * 10) / 10,
      };
      this.statFrames = 0;
      this.statTime = 0;
    }
    if (this.chains.size > 0) {
      stepChains(this.chains, dt, {
        angleX,
        angleY,
        gravity: (this.physics?.gravity ?? 0.35) * 120,
        wind: (this.physics?.wind ?? 0) * 120,
      });
    }
    const portrait = this.portraitBaseId ? this.maskIndex.get(this.portraitBaseId) : undefined;
    const frame = { angleX, angleY, angleZ, breath, params, dt, blinkOpen };
    if (portrait) this.deformLayer(portrait, frame);
    for (const rt of this.layers) {
      if (rt !== portrait) this.deformLayer(rt, frame);
    }
  }

  private composeParams(blinkOpen: number): Record<string, number> {
    const params: Record<string, number> = {};
    for (const [id, value] of Object.entries(SOW_PARAM_DEFAULTS)) params[id] = value;
    for (const e of this.expressions) {
      if (e.weight <= 0.001 || e.intensity <= 0.001) continue;
      for (const p of e.file.Parameters) {
        const id = p.Id;
        const w = e.weight * e.intensity;
        const current = params[id] ?? paramDefault(id);
        if (p.Blend === 'Add') params[id] = current + p.Value * w;
        else if (p.Blend === 'Multiply') params[id] = current * (p.Value * w + (1 - w));
        else params[id] = current * (1 - w) + p.Value * w;
      }
    }
    for (const [id, state] of this.activeCalibration) {
      const current = params[id] ?? paramDefault(id);
      params[id] = current + (state.value - current) * state.weight;
    }
    params.SowEyeLOpen = (params.SowEyeLOpen ?? EYE_OPEN_DEFAULT) * blinkOpen;
    params.SowEyeROpen = (params.SowEyeROpen ?? EYE_OPEN_DEFAULT) * blinkOpen;
    for (const id of Object.keys(params)) params[id] = clampSowParam(id, params[id]);
    const lim = this.turnLimit || 14;
    params.SowAngleX = Math.max(-lim, Math.min(lim, params.SowAngleX ?? 0));
    params.SowAngleY = Math.max(-lim, Math.min(lim, params.SowAngleY ?? 0));
    params.SowAngleZ = Math.max(-lim, Math.min(lim, params.SowAngleZ ?? 0));
    return params;
  }

  private layerPivot(def: SowLayer): [number, number] {
    const p = def.pivot;
    const fx = p && Number.isFinite(p[0]) ? Math.max(0, Math.min(1, p[0])) : 0.5;
    const fy = p && Number.isFinite(p[1]) ? Math.max(0, Math.min(1, p[1])) : 0.5;
    return [def.x + fx * def.w, def.y + fy * def.h];
  }

  private localSRT(id: string): LayerSRT {
    const p = this.motionLayers.get(id);
    return {
      x: p?.x ?? 0,
      y: p?.y ?? 0,
      rot: p?.rot ?? 0,
      sx: p?.sx ?? 1,
      sy: p?.sy ?? 1,
      opacity: p?.opacity ?? 1,
    };
  }

  private srtChainFor(id: string): Array<{ id: string; srt: LayerSRT; px: number; py: number }> {
    const chain: Array<{ id: string; srt: LayerSRT; px: number; py: number }> = [];
    const seen = new Set<string>();
    let cur: string | undefined = id;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const node: SowLayer | undefined = this.maskIndex.get(cur)?.def;
      if (!node) break;
      chain.push({ id: cur, srt: this.localSRT(cur), px: this.layerPivot(node)[0], py: this.layerPivot(node)[1] });
      cur = node.parent;
    }
    const self: SowLayer | undefined = this.maskIndex.get(id)?.def;
    const follow = self?.follow;
    if (follow && !seen.has(follow)) {
      let fcur: string | undefined = follow;
      const fseen = new Set<string>(seen);
      while (fcur && !fseen.has(fcur)) {
        fseen.add(fcur);
        const fnode: SowLayer | undefined = this.maskIndex.get(fcur)?.def;
        if (!fnode) break;
        chain.push({ id: fcur, srt: this.localSRT(fcur), px: this.layerPivot(fnode)[0], py: this.layerPivot(fnode)[1] });
        fcur = fnode.parent;
      }
    }
    return chain;
  }

  private applySRT(x: number, y: number, srt: LayerSRT, px: number, py: number): [number, number] {
    const sx = Number.isFinite(srt.sx) ? srt.sx : 1;
    const sy = Number.isFinite(srt.sy) ? srt.sy : 1;
    const rot = ((Number.isFinite(srt.rot) ? srt.rot : 0) * Math.PI) / 180;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const dx = (x - px) * sx;
    const dy = (y - py) * sy;
    return [px + dx * cos - dy * sin + (srt.x || 0), py + dx * sin + dy * cos + (srt.y || 0)];
  }

  private deformLayer(
    rt: SoWLiveLayerRuntime,
    s: { angleX: number; angleY: number; angleZ: number; breath: number; params: Record<string, number>; dt: number; blinkOpen: number },
  ): void {
    const def = rt.def;
    const group = def.group;
    const isHair =
      group === 'hair_back' ||
      group === 'hair_side' ||
      group === 'hair_front' ||
      def.id.toLowerCase().includes('hair') ||
      def.id.toLowerCase().includes('bang');
    const params = s.params;
    const weight = Math.max(0, Math.min(2, def.weight ?? 1));
    const sizeRef = Math.max(1, Math.max(this.modelW, this.modelH) / 900);

    
    const chainDef = this.chainDefFor(group, def.chain || def.id);
    const chain = chainDef ? this.chains.get(chainDef.id) ?? null : null;
    rt.springV += ((-90 * rt.springX - 9 * rt.springV) + s.angleX * 2.2 + Math.sin(this.breathT * 1.15) * 1.3) * s.dt;
    rt.springX += rt.springV * s.dt;
    rt.springX = Math.max(-12, Math.min(12, rt.springX));
    const hairParam =
      group === 'hair_back'
        ? (params.SowHairBack ?? 0)
        : group === 'hair_side'
          ? (params.SowHairSide ?? 0)
          : group === 'hair_front'
            ? (params.SowHairFront ?? 0)
            : (params.SowHairFront ?? 0) * 0.5;
    let swing = rt.springX;
    if (chain) swing = chain.tip.x;
    swing += hairParam * 16 * sizeRef;

    const mouthVowel = Math.max(-1, Math.min(1, this.smoothVowel + (params.SowVowel ?? 0)));
    const mouthOpen = Math.max(this.smoothMouth, params.SowMouthOpen ?? 0, Math.abs(mouthVowel) * 0.25);
    const mouthChoice =
      def.role === 'mouth'
        ? selectMouthSpriteChoice(mouthOpen, params.SowMouthForm ?? 0, params.SowMouthShape ?? 0.2, mouthVowel)
        : null;

    const srtChain = this.srtChainFor(def.id);
    let srtOpacity = 1;
    for (const link of srtChain) srtOpacity *= link.srt.opacity ?? 1;
    rt.motionOpacity = Math.max(0, Math.min(1.5, srtOpacity));

    const g = this.rigGeo;
    const anchors = this.modelAnchors;
    const frameState: DeformFrameState | null =
      g && anchors
        ? {
            bodyX: Math.max(-1, Math.min(1, (params.SowBodyAngleX ?? 0) / 10)),
            bodyY: Math.max(-1, Math.min(1, (params.SowBodyAngleY ?? 0) / 10)),
            bodyZRad: (((params.SowBodyAngleZ ?? 0) * 0.5) * Math.PI) / 180,
            breath: Math.max(0, Math.min(1, s.breath)),
            browLY: params.SowBrowLY ?? 0,
            browRY: params.SowBrowRY ?? 0,
            browLAngle: params.SowBrowLAngle ?? 0,
            browRAngle: params.SowBrowRAngle ?? 0,
            browLForm: params.SowBrowLForm ?? 0,
            browRForm: params.SowBrowRForm ?? 0,
            mouthOpen,
            hairSwayX: swing * 0.55,
            sizeRef,
            chestCx: anchors.chest.cx,
            chestCy: anchors.chest.cy,
            headAngle: anchors.bindPose?.headAngle ?? (anchors.head.angle || 0),
            chestAngle: anchors.bindPose?.chestAngle ?? (anchors.chest.angle || 0),
            includeBrowJaw: !isHair,
            includeBrow: !isHair,
            includeJaw: !isHair,
          }
        : null;

    const isEyeL = def.role === 'eye_L';
    const isEyeR = def.role === 'eye_R';
    const isEye = isEyeL || isEyeR || def.role === 'eyes';
    const isLid = def.role === 'lid_L' || def.role === 'lid_R';
    const isBrow = def.role === 'brow_L' || def.role === 'brow_R';
    const isNeckLayer = def.part === 'neck' || def.bone === 'neck';
    const neckRef = anchors?.neck_y ?? this.modelH * 0.42;
    const isCombinedPortrait = def.id === this.portraitBaseId || (!this.portraitBaseId && isPortraitBaseLayer(def, this.modelPortrait, neckRef, this.modelH));
    const torso = rt.boneId === 'spine' || def.id === 'torso' || def.part === 'torso';
    const pinLower = !!anchors && (isCombinedPortrait || torso) && def.y + def.h > this.waistY;
    const fadeStart = this.waistY - Math.max(12, (this.waistY - neckRef) * 0.42);
    const isDedicatedHeadLayer =
      def.group === 'head' ||
      def.group === 'hair_front' ||
      def.group === 'hair_side' ||
      def.group === 'hair_back' ||
      def.bone === 'head' ||
      isNeckLayer ||
      isEye ||
      isLid ||
      isBrow ||
      def.role === 'mouth' ||
      def.role === 'iris_L' ||
      def.role === 'iris_R' ||
      def.role === 'blush' ||
      def.role === 'shadow' ||
      def.role === 'tears' ||
      def.role === 'sweat' ||
      def.role === 'accessory' ||
      isCombinedPortrait;
    const headCx = anchors?.head.cx ?? this.modelW / 2;
    const headCy = anchors?.head.cy ?? this.modelH * 0.26;
    const headRx = anchors?.head.rx ?? this.modelW * 0.18;
    const headRy = anchors?.head.ry ?? this.modelH * 0.14;
    const headAngle = anchors?.bindPose?.headAngle ?? (anchors?.head.angle || 0);
    const headPivotY = anchors?.neck_y ?? this.modelH * 0.42;
    const headYawN = anchors ? Math.max(-1, Math.min(1, s.angleX / Math.max(1, this.turnLimit || 14))) : 0;
    const headPitchN = anchors ? Math.max(-1, Math.min(1, s.angleY / Math.max(1, this.turnLimit || 14))) : 0;
    const headRollRad = (s.angleZ * Math.PI) / 180;
    const isFacialFeature =
      isEye ||
      isLid ||
      isBrow ||
      def.role === 'mouth' ||
      def.role === 'iris_L' ||
      def.role === 'iris_R' ||
      def.role === 'blush' ||
      def.role === 'shadow' ||
      def.role === 'tears' ||
      def.role === 'sweat';
    const facialLocked = isFacialFeature && this.faceLockToHead;
    const surface = isFacialFeature && !isCombinedPortrait && this.portraitBaseId ? this.maskIndex.get(this.portraitBaseId) : undefined;
    const surfaceAngle = surface?.def.angle ?? 0;
    const cosSurface = Math.cos(surfaceAngle);
    const sinSurface = Math.sin(surfaceAngle);
    const joined = this.splitPortrait && (def.part === 'head_base' || def.part === 'torso' || def.part === 'neck');
    const sharedPose = joined || (this.portraitBaseId !== null && isCombinedPortrait);
    const headPose = sharedPose ? this.boneDelta.get('head') : undefined;
    const bodyPose = sharedPose ? this.boneDelta.get('spine') : undefined;
    const planeMode: Head25DParams['planeMode'] =
      group === 'hair_back'
        ? 'back'
        : group === 'hair_front' || def.role === 'accessory' || def.role === 'foreground' || def.id.toLowerCase().includes('bang')
          ? 'front'
          : group === 'hair_side'
            ? 'side'
            : facialLocked
              ? 'dome'
              : isFacialFeature
                ? 'feature'
                : 'dome';
    const headParallaxMul = Math.max(0, Math.min(3, def.parallax ?? 1));
    let eyeScaleY = 1.0;
    let eyeShiftY = 0.0;
    const eyeCy = def.y + def.h / 2;
    if (isEye) {
      const eyeH = def.h;
      const eyeOpenVal = isEyeL
        ? (params.SowEyeLOpen ?? 1.0)
        : isEyeR
          ? (params.SowEyeROpen ?? 1.0)
          : Math.min(params.SowEyeLOpen ?? 1.0, params.SowEyeROpen ?? 1.0);

      const isBlinkingAnimation = !this.forcedEyeState && (this.blinkPhase > 0 || s.blinkOpen < 0.999);
      if (isBlinkingAnimation) {
        const v = Math.max(0, Math.min(1, s.blinkOpen));
        if (v >= 0.45) {
          const t = (v - 0.45) / 0.55;
          eyeScaleY = 0.1 + 0.9 * t;
          eyeShiftY = 0.15 * eyeH * (1.0 - t);
        } else {
          const t = v / 0.45;
          eyeScaleY = 1.0 - 0.9 * t;
          eyeShiftY = 0.15 * eyeH * t;
        }
      }
    }

    const irisSide = def.role === 'iris_L' ? 'L' : def.role === 'iris_R' ? 'R' : '';
    const separateGaze = isEye && this.layers.some(l=>l.def.mask===def.id && l.def.iris?.separateStates?.length);
    const irisMeta = def.iris;
    const irisRadiusPx = Math.max(2, Math.min(def.w, def.h) * (irisMeta?.radius ?? 0.3));
    const irisCx = def.x + (irisMeta?.cx ?? 0.5) * def.w;
    const irisCy = def.y + (irisMeta?.cy ?? 0.5) * def.h;
    let irisDX = 0;
    let irisDY = 0;
    if (irisSide && anchors) {
      const rangeX = Math.max(1, Math.min(def.w * 0.18, def.w * 0.5 - irisRadiusPx * 0.82));
      const rangeY = Math.max(1, Math.min(def.h * 0.16, def.h * 0.5 - irisRadiusPx * 0.82));
      const ballX = Math.max(-1, Math.min(1, (params.SowEyeBallX ?? 0) + this.livingGazeX));
      const ballY = Math.max(-1, Math.min(1, (params.SowEyeBallY ?? 0) - this.livingGazeY));
      irisDX = ballX * (irisMeta?.separateStates?.length ? Math.min(rangeX,irisRadiusPx*.48) : rangeX);
      irisDY = ballY * (irisMeta?.separateStates?.length ? Math.min(rangeY,irisRadiusPx*.32) : rangeY);
    }

    const mCx = this.rigGeo?.mouthCx ?? this.modelAnchors?.mouthCenter?.[0] ?? def.x + def.w / 2;
    const mCy = this.rigGeo?.mouthCy ?? this.modelAnchors?.mouthCenter?.[1] ?? def.y + def.h / 2;
    const mRx = this.rigGeo?.mouthRx ?? Math.max(12, def.w / 2);
    const mAng = this.modelAnchors?.mouthAngle ?? this.modelAnchors?.mouthLine?.angle ?? this.modelAnchors?.head?.angle ?? 0;
    const eyeCx = def.x + def.w / 2;
    const eyeAng = isEyeL
      ? (anchors?.eyesAngle?.[0] ?? 0)
      : isEyeR
        ? (anchors?.eyesAngle?.[1] ?? 0)
        : 0;

    for (let i = 0; i < rt.baseX.length; i++) {
      const bx = rt.baseX[i];
      const by = rt.baseY[i];
      let x = bx;
      let y = by;

      const shoulderShift = (params.SowShoulderY ?? 0) * 3.2 * sizeRef;
      if (Math.abs(shoulderShift) > 1e-4 && /^(shoulder|upperarm|forearm|hand)_/.test(String(def.bone || rt.boneId || def.id))) {
        y -= shoulderShift;
      }

      if (eyeScaleY !== 1.0 || eyeShiftY !== 0.0) {
        if (Math.abs(eyeAng) > 1e-4) {
          const cosA = Math.cos(-eyeAng);
          const sinA = Math.sin(-eyeAng);
          const cosB = Math.cos(eyeAng);
          const sinB = Math.sin(eyeAng);
          const dx = x - eyeCx;
          const dy = y - eyeCy;
          const lx = dx * cosA - dy * sinA;
          let ly = dx * sinA + dy * cosA;
          ly = ly * eyeScaleY + eyeShiftY;
          x = eyeCx + lx * cosB - ly * sinB;
          y = eyeCy + lx * sinB + ly * cosB;
        } else {
          y = eyeCy + (y - eyeCy) * eyeScaleY + eyeShiftY;
        }
      }

      if (mouthChoice && rt.mouthInner.length > 0) {
        const mw = rt.mouthInner[i];
        if (mw > 0.001) {
          if (Math.abs(mAng) > 1e-4) {
            const cosA = Math.cos(-mAng);
            const sinA = Math.sin(-mAng);
            const cosB = Math.cos(mAng);
            const sinB = Math.sin(mAng);
            const dx = x - mCx;
            const dy = y - mCy;
            let lx = dx * cosA - dy * sinA;
            let ly = dx * sinA + dy * cosA;
            lx = lx * (1 + (mouthChoice.widthX - 1) * mw);
            ly = ly * (1 + (mouthChoice.squashY - 1) * mw);
            const smileForm = params.SowMouthForm ?? 0;
            if (Math.abs(smileForm) > 0.05) {
              const cornerNorm = Math.min(1.4, Math.abs(lx) / mRx);
              const lift = -cornerNorm * cornerNorm * smileForm * 3.8 * mw;
              ly += lift;
            }
            x = mCx + lx * cosB - ly * sinB;
            y = mCy + lx * sinB + ly * cosB;
          } else {
            x = mCx + (x - mCx) * (1 + (mouthChoice.widthX - 1) * mw);
            y = mCy + (y - mCy) * (1 + (mouthChoice.squashY - 1) * mw);
            const smileForm = params.SowMouthForm ?? 0;
            if (Math.abs(smileForm) > 0.05) {
              const cornerNorm = Math.min(1.4, Math.abs(x - mCx) / mRx);
              const lift = -cornerNorm * cornerNorm * smileForm * 3.8 * mw;
              y += lift;
            }
          }
        }
      }

      const skipRigidFaceDeform = isEye || isLid || isBrow || irisSide;
      if (!surface && frameState && rt.weights[i] && !skipRigidFaceDeform) {
        const [dx, dy] = deformBasePoint(x, y, rt.weights[i], frameState);
        x = dx;
        y = dy;
      }

      if (isEye && !separateGaze && Math.abs(eyeScaleY - 1.0) < 0.25) {
        const pivotX = isEyeL && g ? g.pupilLCx : isEyeR && g ? g.pupilRCx : eyeCx;
        const pivotY = isEyeL && g ? g.pupilLCy : isEyeR && g ? g.pupilRCy : def.y + def.h / 2;
        const distCenter = Math.hypot(bx - pivotX, by - pivotY);
        const rad = Math.max(8, Math.min(def.w, def.h) * 0.45);
        const pupilW = Math.max(0, 1.0 - distCenter / rad);
        if (pupilW > 0.05) {
          const shiftScale = pupilW * pupilW * sizeRef;
          x += (this.livingGazeX + (params.SowEyeBallX ?? 0)) * 2.8 * shiftScale;
          y -= (this.livingGazeY + (params.SowEyeBallY ?? 0)) * 2.2 * shiftScale;
        }
      }

      if (isHair || def.chain || chain || def.role === 'accessory') {
        const pinY = chainDef?.pin ? chainDef.pin[1] : def.y;
        const tipness = Math.min(1, Math.max(0, (by - pinY) / Math.max(1, def.h)));
        const swingMul =
          group === 'hair_back'
            ? 0.95
            : group === 'hair_side'
              ? 0.72
              : group === 'hair_front'
                ? 0.42
                : 0.52;
        x += swing * tipness * swingMul;
      }

      if (irisSide) {
        const pupilScale = this.irisPupilScale;
        x = irisCx + (x - irisCx) * pupilScale + irisDX;
        y = irisCy + (y - irisCy) * pupilScale + irisDY;
      }

      for (const link of srtChain) {
        if (surface && link.id === surface.def.id) break;
        const r = this.applySRT(x, y, link.srt, link.px, link.py);
        x = r[0];
        y = r[1];
      }

      if (sharedPose && (headPose || bodyPose)) {
        const blend = rt.weights[i]?.headSplit ?? 1;
        const [tx, ty] = bodyPose ? applyAffine(bodyPose, x, y) : [x, y];
        const [hx, hy] = headPose ? applyAffine(headPose, x, y) : [tx, ty];
        x = tx + (hx - tx) * blend;
        y = ty + (hy - ty) * blend;
      } else if (!surface && rt.boneId) {
        const upper = this.boneDelta.get(rt.boneId);
        if (upper) {
          const [ux, uy] = applyAffine(upper, x, y);
          const mixC = rt.boneChildId ? rt.boneMix[i] : 0;
          const mixP = rt.boneParentId ? rt.boneParentMix[i] : 0;
          if (mixC > 0.001 || mixP > 0.001) {
            let fx = ux;
            let fy = uy;
            if (mixC > 0.001) {
              const child = this.boneDelta.get(rt.boneChildId!);
              if (child) {
                const [cx, cy] = applyAffine(child, x, y);
                fx += (cx - ux) * mixC;
                fy += (cy - uy) * mixC;
              }
            }
            if (mixP > 0.001) {
              const parent = this.boneDelta.get(rt.boneParentId!);
              if (parent) {
                const [px, py] = applyAffine(parent, x, y);
                fx += (px - ux) * mixP;
                fy += (py - uy) * mixP;
              }
            }
            x = fx;
            y = fy;
          } else {
            x = ux;
            y = uy;
          }
        }
      }

      if (isBrow && g) {
        const side = def.role === 'brow_L' ? 'L' : 'R';
        const byOff = params[`SowBrow${side}Y`] ?? 0;
        const bxOff = params[`SowBrow${side}X`] ?? 0;
        const ang = params[`SowBrow${side}Angle`] ?? 0;
        const form = params[`SowBrow${side}Form`] ?? 0;
        const centerX = side === 'L' ? g.browLCx : g.browRCx;
        const centerY = side === 'L' ? g.browLCy : g.browRCy;
        const rot = ang * 0.10;
        const dx = (x - centerX) * (1 + form * 0.08);
        const dy = y - centerY;
        const ca = Math.cos(rot);
        const sa = Math.sin(rot);
        x = centerX + dx * ca - dy * sa + bxOff * 3 * sizeRef;
        y = centerY + dx * sa + dy * ca - byOff * 5.5 * sizeRef;
      }

      if (surface) {
        const { cols, rows, packed, def: base } = surface;
        const dx = x - base.x - base.w / 2;
        const dy = y - base.y - base.h / 2;
        const u = (0.5 + (dx * cosSurface + dy * sinSurface) / base.w) * (cols - 1);
        const v = (0.5 + (dy * cosSurface - dx * sinSurface) / base.h) * (rows - 1);
        const col = Math.max(0, Math.min(cols - 2, Math.floor(u)));
        const row = Math.max(0, Math.min(rows - 2, Math.floor(v)));
        const du = u - col;
        const dv = v - row;
        const second = du + dv > 1;
        const a = 4 * (row * cols + col + (second ? cols + 1 : 0));
        const b = a + (second ? -4 : 4);
        const c = a + (second ? -4 : 4) * cols;
        const wb = second ? 1 - du : du;
        const wc = second ? 1 - dv : dv;
        const wa = 1 - wb - wc;
        rt.packed[i * 4] = packed[a] * wa + packed[b] * wb + packed[c] * wc;
        rt.packed[i * 4 + 1] = packed[a + 1] * wa + packed[b + 1] * wb + packed[c + 1] * wc;
        rt.packed[i * 4 + 2] = rt.uv[i * 2];
        rt.packed[i * 4 + 3] = rt.uv[i * 2 + 1];
        continue;
      }

      if (isDedicatedHeadLayer) {
        const headW = joined || isCombinedPortrait || isNeckLayer || facialLocked ? (rt.weights[i]?.headSplit ?? 1) : 1;
        if (headW > 0.001) {
          const [hx25, hy25] = deformHead25D(x, y, {
            headCx,
            headCy,
            headRx,
            headRy,
            headPivotY,
            headAngle,
            yawN: headYawN,
            pitchN: headPitchN,
            rollRad: headRollRad,
            planeMode,
            parallaxMul: headParallaxMul,
            headWeight: headW,
          });
          x = hx25;
          y = hy25;
        }
      }

      const influence = pinLower ? weight * (1 - sstep(fadeStart, this.waistY, by)) : weight;
      if (influence !== 1) {
        x = bx + (x - bx) * influence;
        y = by + (y - by) * influence;
      }

      const scale = this.baseScale * this.user.scale;
      const px = this.baseCX + this.user.x + (x - this.modelW / 2) * scale;
      const py = this.baseCY + this.user.y + (y - this.modelH / 2) * scale;
      rt.packed[i * 4] = (px / this.canvasW) * 2 - 1;
      rt.packed[i * 4 + 1] = 1 - (py / this.canvasH) * 2;
      rt.packed[i * 4 + 2] = rt.uv[i * 2];
      rt.packed[i * 4 + 3] = rt.uv[i * 2 + 1];
    }
  }

  private chainDefFor(group: string, chainId?: string): SowPhysicsChain | null {
    if (chainId) {
      const exact = this.chainDefs.find((d) => d.id === chainId || d.target === chainId);
      if (exact) return exact;
    }
    return this.chainDefs.find((d) => d.group === group && (!d.target || d.target === `chain_${group}`)) ?? null;
  }

  private pickEyeTextureForState(rt: SoWLiveLayerRuntime, state: string): WebGLTexture | null {
    const base = rt.texture;
    if (rt.frameTextures.length === 0) return base;
    const pick = (name: string): WebGLTexture | null => {
      const i = rt.frameVisemes.indexOf(name);
      return i >= 0 ? rt.frameTextures[i] : null;
    };
    if (state === 'closed') {
      return pick('closed') || pick('shut') || pick('smile') || pick('half') || base;
    }
    if (state === 'smile') {
      return pick('smile') || pick('closed') || pick('half') || base;
    }
    return pick(state) || pick('open') || base;
  }

  private pickMouthFrames(rt: SoWLiveLayerRuntime): { a: WebGLTexture | null; b: WebGLTexture | null; t: number } {
    const base = rt.texture;
    if (this.forcedMouthState) {
      const pick = (name: string): WebGLTexture | null => {
        const i = rt.frameVisemes.indexOf(name);
        return i >= 0 ? rt.frameTextures[i] : null;
      };
      const forced = pick(this.forcedMouthState) || base;
      return { a: forced, b: null, t: 0 };
    }
    if (rt.frameTextures.length === 0) return { a: base, b: null, t: 0 };
    const pick = (name: string): WebGLTexture | null => {
      const i = rt.frameVisemes.indexOf(name);
      return i >= 0 ? rt.frameTextures[i] : null;
    };
    const mouthVowel = Math.max(-1, Math.min(1, this.smoothVowel + (this.appliedParams.SowVowel ?? 0)));
    const m = Math.max(0, Math.min(1, Math.max(this.smoothMouth, this.appliedParams.SowMouthOpen ?? 0)));
    const choice = selectMouthSpriteChoice(
      m,
      this.appliedParams.SowMouthForm ?? 0,
      this.appliedParams.SowMouthShape ?? 0.2,
      mouthVowel,
    );
    const restTex = pick(choice.restState) || pick('closed') || rt.frameTextures[0] || base;
    if (choice.blendAlpha <= 0.01 || choice.activeState === choice.restState) {
      return { a: restTex, b: null, t: 0 };
    }
    const activeTex =
      pick(choice.activeState) ||
      pick('a_half') ||
      pick('half') ||
      pick('a') ||
      pick('open') ||
      restTex;
    return { a: restTex, b: activeTex, t: choice.blendAlpha };
  }

  private partWeight(def: SowLayer): number {
    if (!def.part) return 1;
    const group = this.parts.find((p) => p.id === def.part);
    if (!group || group.options.length === 0) return 1;
    const me = group.options.indexOf(def.id);
    if (me < 0) return 1;
    const n = group.options.length;
    const raw = this.appliedParams[`SowPart_${group.id}`];
    const fallback = Math.max(0, group.options.indexOf(group.default || group.options[0]));
    const v = Math.max(0, Math.min(n - 1, Number.isFinite(raw) ? raw : fallback));
    const i = Math.floor(v);
    const t = v - i;
    if (me === i) return 1 - t;
    if (me === i + 1) return t;
    return 0;
  }

  private drawMesh(rt: SoWLiveLayerRuntime): void {
    const gl = this.gl;
    if (!gl) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, rt.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, rt.packed);
    gl.enableVertexAttribArray(this.locPos);
    gl.vertexAttribPointer(this.locPos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(this.locUv);
    gl.vertexAttribPointer(this.locUv, 2, gl.FLOAT, false, 16, 8);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rt.ibo);
    gl.drawElements(gl.TRIANGLES, rt.count, gl.UNSIGNED_SHORT, 0);
  }

  private hash01(n: number): number {
    let x = (n + 1) * 2654435761;
    x ^= x >>> 15;
    x = (x * 2246822519) >>> 0;
    return (x % 10000) / 10000;
  }

  private effectTexture(kind: string): WebGLTexture | null {
    const gl = this.gl;
    if (!gl) return null;
    const hit = this.effectTextures.get(kind);
    if (hit) return hit;
    const S = 64;
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const g = ctx.createRadialGradient(S / 2, S / 2, 1, S / 2, S / 2, S / 2);
    if (kind === 'petals') {
      g.addColorStop(0, 'rgba(255,190,215,1)');
      g.addColorStop(0.55, 'rgba(255,150,190,0.85)');
      g.addColorStop(1, 'rgba(255,150,190,0)');
    } else if (kind === 'notes') {
      g.addColorStop(0, 'rgba(180,220,255,1)');
      g.addColorStop(0.55, 'rgba(150,200,255,0.85)');
      g.addColorStop(1, 'rgba(150,200,255,0)');
    } else if (kind === 'glow') {
      g.addColorStop(0, 'rgba(255,255,240,0.9)');
      g.addColorStop(0.5, 'rgba(255,250,220,0.35)');
      g.addColorStop(1, 'rgba(255,250,220,0)');
    } else {
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,245,210,0.9)');
      g.addColorStop(1, 'rgba(255,245,210,0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    const tex = gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.effectTextures.set(kind, tex);
    this.textureBytes += S * S * 4;
    return tex;
  }

  private drawEffects(): void {
    const gl = this.gl;
    if (!gl || !this.program || this.effectDefs.length === 0) return;
    if (!this.effectVBO) this.effectVBO = gl.createBuffer();
    if (!this.effectVBO) return;
    gl.uniform1f(this.locFaceMode, 0);
    const t = this.breathT;
    const scale = this.baseScale * this.user.scale;
    for (const def of this.effectDefs) {
      const level = Math.max(0, Math.min(1, this.effectLevels.get(def.id) ?? 0));
      if (level < 0.01) continue;
      const tex = this.effectTexture(def.kind);
      if (!tex) continue;
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(this.locTex, 0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (def.blend === 'multiply') gl.blendFuncSeparate(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      else if (def.blend === 'normal') gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      else gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE);
      const count = def.kind === 'glow' ? 1 : Math.max(1, Math.min(64, Math.round(def.count ?? 12)));
      for (let i = 0; i < count; i++) {
        const h1 = this.hash01(i * 4 + def.id.length);
        const h2 = this.hash01(i * 4 + 1 + def.id.length * 7);
        const h3 = this.hash01(i * 4 + 2 + def.id.length * 13);
        let mx: number;
        let my: number;
        let size: number;
        let alpha = level;
        if (def.kind === 'glow') {
          mx = def.x + def.w / 2;
          my = def.y + def.h / 2;
          const pulse = 1 + 0.08 * Math.sin(t * 2 + h1 * 6.28);
          size = Math.max(def.w, def.h) * 1.1 * pulse;
          alpha = level * 0.5;
        } else if (def.kind === 'petals') {
          const speed = def.h / Math.max(0.5, def.period ?? 4);
          my = def.y + ((h1 * def.h + t * speed) % Math.max(1, def.h));
          mx = def.x + h2 * def.w + Math.sin(t * 1.6 + h3 * 6.28) * def.w * 0.06;
          size = Math.max(8, def.w / 9);
          alpha = level * (0.55 + 0.45 * Math.sin(t * 2.2 + h3 * 6.28));
        } else if (def.kind === 'notes') {
          const speed = def.h / Math.max(0.5, def.period ?? 5);
          my = def.y + def.h - ((h1 * def.h + t * speed) % Math.max(1, def.h));
          mx = def.x + h2 * def.w + Math.sin(t * 1.2 + h3 * 6.28) * def.w * 0.05;
          size = Math.max(8, def.w / 10);
          const life = 1 - Math.abs(my - (def.y + def.h / 2)) / (def.h / 2 + 1);
          alpha = level * Math.max(0, Math.min(1, life)) * 0.9;
        } else {
          mx = def.x + h1 * def.w;
          my = def.y + h2 * def.h;
          const tw = 0.5 + 0.5 * Math.sin(t * 3 + h3 * 6.28);
          size = Math.max(6, def.w / 12) * (0.7 + 0.6 * tw);
          alpha = level * (0.25 + 0.75 * tw * tw);
        }
        if (alpha < 0.02) continue;
        const hw = size / 2;
        const corners: Array<[number, number, number, number]> = [
          [mx - hw, my - hw, 0, 0],
          [mx + hw, my - hw, 1, 0],
          [mx - hw, my + hw, 0, 1],
          [mx + hw, my + hw, 1, 1],
        ];
        const buf = new Float32Array(16);
        for (let k = 0; k < 4; k++) {
          const pxx = this.baseCX + this.user.x + (corners[k][0] - this.modelW / 2) * scale;
          const pyy = this.baseCY + this.user.y + (corners[k][1] - this.modelH / 2) * scale;
          buf[k * 4] = (pxx / this.canvasW) * 2 - 1;
          buf[k * 4 + 1] = 1 - (pyy / this.canvasH) * 2;
          buf[k * 4 + 2] = corners[k][2];
          buf[k * 4 + 3] = corners[k][3];
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, this.effectVBO);
        gl.bufferData(gl.ARRAY_BUFFER, buf, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(this.locPos);
        gl.vertexAttribPointer(this.locPos, 2, gl.FLOAT, false, 16, 0);
        gl.enableVertexAttribArray(this.locUv);
        gl.vertexAttribPointer(this.locUv, 2, gl.FLOAT, false, 16, 8);
        gl.uniform1f(this.locAlpha, Math.max(0, Math.min(1, alpha)));
        gl.uniform1f(this.locCutout, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  private setupStencil(mask: SoWLiveLayerRuntime, invert: boolean, state: SowEyeStateId | null = null, scleraOnly = false): void {
    const gl = this.gl;
    if (!gl || !this.program) return;
    gl.disable(gl.BLEND);
    gl.enable(gl.STENCIL_TEST);
    gl.clearStencil(0);
    gl.clear(gl.STENCIL_BUFFER_BIT);
    gl.stencilFunc(gl.ALWAYS, 1, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    gl.colorMask(false, false, false, false);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.locTex, 0);
    const maskTexture = state ? this.pickEyeTextureForState(mask, state) : mask.texture;
    gl.bindTexture(gl.TEXTURE_2D, maskTexture);
    gl.uniform1f(this.locAlpha, 1);
    gl.uniform1f(this.locCutout, scleraOnly ? 2 : 1);
    gl.uniform1f(this.locFaceMode, 0);
    const smw = Math.max(1, this.modelW);
    const smh = Math.max(1, this.modelH);
    gl.uniform4f(this.locLayerRect, (mask.def.x || 0) / smw, (mask.def.y || 0) / smh, (mask.def.w || smw) / smw, (mask.def.h || smh) / smh);
    this.drawMesh(mask);
    gl.uniform1f(this.locCutout, 0);
    gl.colorMask(true, true, true, true);
    gl.stencilFunc(gl.EQUAL, invert ? 0 : 1, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
    gl.enable(gl.BLEND);
  }

  private draw(): void {
    const gl = this.gl;
    if (!gl || !this.program) return;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.STENCIL_TEST);
    this.activeMask = null;
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.locTex, 0);

    
    const ballX = Math.max(-1, Math.min(1, (this.appliedParams.SowEyeBallX ?? 0) + this.gazeX));
    const ballY = Math.max(-1, Math.min(1, (this.appliedParams.SowEyeBallY ?? 0) - this.gazeY));
    const blushOpacity = this.blushConfig?.opacity ?? 1;
    const blushLevel = Math.max(0, Math.min(1, this.appliedParams.SowCheek ?? 0)) * blushOpacity;
    gl.uniform1f(this.locBlush, blushLevel);
    const styleVal = this.blushConfig?.style === 'off' ? 2 : this.blushConfig?.style === 'hatching' ? 1 : 0;
    if (this.locBlushStyle) gl.uniform1f(this.locBlushStyle, styleVal);
    gl.uniform1f(this.locSparkle, this.sparkleCurrent);
    gl.uniform3f(this.locAmbientColor, this.ambientColor[0], this.ambientColor[1], this.ambientColor[2]);
    gl.uniform1f(this.locAmbientStrength, this.ambientStrength);
    if (this.rigGeo) {
      const g = this.rigGeo;
      const eyeBottomY = Math.max(g.eyeLCy + g.eyeLRy, g.eyeRCy + g.eyeRRy);
      const cheekY = eyeBottomY + Math.max(8, (g.mouthCy - eyeBottomY) * 0.38) + (this.blushConfig?.offsetY ?? 0);
      const radiusScale = this.blushConfig?.radius ?? 1;
      const rx = Math.max(0.02, (g.eyeLRx * 0.85 * radiusScale) / this.modelW);
      const ry = Math.max(0.012, (g.eyeLRy * 0.55 * radiusScale) / this.modelH);
      const offX = (this.blushConfig?.offsetX ?? 0) / this.modelW;
      gl.uniform4f(this.locCheekL, (g.eyeLCx - g.eyeLRx * 0.15) / this.modelW - offX, cheekY / this.modelH, rx, ry);
      gl.uniform4f(this.locCheekR, (g.eyeRCx + g.eyeRRx * 0.15) / this.modelW + offX, cheekY / this.modelH, rx, ry);
    }

    let drawCalls = 0;
    for (const rt of this.layers) {
      if (rt.def.visible === false) continue;
      if (rt.def.expression && this.exprWeight(rt.def.expression) < 0.02) continue;
      const part = this.partWeight(rt.def);
      if (part < 0.01) continue;
      const role = rt.def.role;
      const irisSide = role === 'iris_L' ? 'L' : role === 'iris_R' ? 'R' : '';
      const irisDraw = irisSide
        ? resolveIrisDrawState(irisSide === 'L' ? this.eyeDrawL : this.eyeDrawR,rt.def.iris?.separateStates)
        : null;
      if (irisSide && (this.previewHideIrises || !irisDraw || irisDraw.visible <= 0.01)) continue;
      const irisVisibility = irisDraw?.visible ?? 1;
      let needMask = typeof rt.def.mask === 'string' && rt.def.mask ? rt.def.mask : null;
      if (!needMask) {
        if (rt.def.role === 'iris_L') {
          if (this.maskIndex.has('eye_L')) needMask = 'eye_L';
          else if (this.maskIndex.has('eye_mask_L')) needMask = 'eye_mask_L';
        } else if (rt.def.role === 'iris_R') {
          if (this.maskIndex.has('eye_R')) needMask = 'eye_R';
          else if (this.maskIndex.has('eye_mask_R')) needMask = 'eye_mask_R';
        }
      }
      const maskRt = needMask ? this.maskIndex.get(needMask) || null : null;
      if (
        irisSide &&
        maskRt &&
        (maskRt.def.visible === false ||
          (maskRt.def.expression && this.exprWeight(maskRt.def.expression) < 0.02) ||
          this.partWeight(maskRt.def) < 0.01)
      ) {
        continue;
      }
      const irisMaskState = irisSide && maskRt && (maskRt.def.role === 'eye_L' || maskRt.def.role === 'eye_R')
        ? irisDraw?.maskState ?? null
        : null;
      const maskKey = needMask ? `${needMask}:${rt.def.maskInvert ? 1 : 0}:${irisMaskState || ''}` : null;
      if (maskRt && maskRt !== rt) {
        if (this.activeMask !== maskKey) {
          this.setupStencil(maskRt, !!rt.def.maskInvert, irisMaskState, !!irisMaskState && !!rt.def.iris?.separateStates?.length);
          this.activeMask = maskKey;
        }
      } else if (this.activeMask !== null) {
        gl.disable(gl.STENCIL_TEST);
        this.activeMask = null;
      }
      const expressionAlpha = rt.def.expression ? Math.min(1, this.exprWeight(rt.def.expression) * 2) : 1;
      const emo = String(this.lastEmotionApplied || 'neutral').toLowerCase();
      const effectRole =
        rt.def.role === 'tears' || rt.def.id === 'fx_tears'
          ? 'tears'
          : rt.def.role === 'sweat' || rt.def.id === 'fx_sweat'
            ? 'sweat'
            : rt.def.role === 'shadow' || rt.def.id === 'fx_shadow'
              ? 'shadow'
              : rt.def.role === 'blush' || rt.def.id === 'fx_blush'
                ? 'blush'
                : null;
      const customEffectTriggers =
        effectRole && rt.def.emotionTags && rt.def.emotionTags.length > 0
          ? rt.def.emotionTags.map((t) => String(t).toLowerCase())
          : null;
      let effectMultiplier = 1;
      if (effectRole) {
        const forced = !!this.previewEffects[effectRole];
        if (customEffectTriggers) {
          const matched = forced || customEffectTriggers.includes(emo);
          if (effectRole === 'blush') {
            const blushOff = this.blushConfig?.style === 'off';
            effectMultiplier = matched && !blushOff ? (this.blushConfig?.opacity ?? 1) : 0;
          } else {
            effectMultiplier = matched ? 1 : 0;
          }
        } else if (effectRole === 'tears') {
          const isTearsEmo = ['sadness', 'grief', 'remorse', 'disappointment'].includes(emo);
          effectMultiplier = isTearsEmo || forced ? 1 : 0;
        } else if (effectRole === 'sweat') {
          const isSweatEmo = ['nervousness', 'embarrassment', 'fear', 'confusion'].includes(emo);
          effectMultiplier = isSweatEmo || forced ? 1 : 0;
        } else if (effectRole === 'shadow') {
          const isShadowEmo = ['fear', 'anger', 'disapproval', 'disgust'].includes(emo);
          effectMultiplier = isShadowEmo || forced ? 1 : 0;
        } else {
          const isBlushEmo = ['love', 'embarrassment', 'joy', 'caring', 'admiration'].includes(emo);
          const emoBlush = isBlushEmo || forced ? 1 : 0;
          const blushOff = this.blushConfig?.style === 'off';
          effectMultiplier = emoBlush && !blushOff ? (this.blushConfig?.opacity ?? 1) : 0;
        }
      }
      if (!customEffectTriggers && rt.def.emotionTags && rt.def.emotionTags.length > 0) {
        const tags = rt.def.emotionTags.map((t) => String(t).toLowerCase());
        const hits = tags.filter((t) => t === emo).length;
        const mode = rt.def.emotionMode || 'any';
        const matches = mode === 'all' ? hits === tags.length : mode === 'not' ? hits === 0 : hits > 0;
        if (!matches) effectMultiplier = 0;
      }
      if (rt.def.alwaysOn) effectMultiplier = 1;
      const lidSide = rt.def.role === 'lid_L' ? 'L' : rt.def.role === 'lid_R' ? 'R' : '';
      const lidClosed = lidSide
        ? 1 - Math.max(0, Math.min(1, lidSide === 'L' ? (this.appliedParams.SowEyeLOpen ?? 1) : (this.appliedParams.SowEyeROpen ?? 1)))
        : 1;
      if (lidSide && lidClosed < 0.01) continue;
      const alpha =
        (rt.def.opacity ?? 1) *
        expressionAlpha *
        this.expressionLayerAlpha(rt.def.id) *
        part *
        effectMultiplier *
        lidClosed *
        irisVisibility *
        (rt.motionOpacity ?? 1);
      if (alpha < 0.01) continue;
      const blend = rt.def.blend || 'normal';
      if (blend === 'add') gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE);
      else if (blend === 'multiply') gl.blendFuncSeparate(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      else gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      const mw = Math.max(1, this.modelW);
      const mh = Math.max(1, this.modelH);
      gl.uniform4f(
        this.locLayerRect,
        (rt.def.x || 0) / mw,
        (rt.def.y || 0) / mh,
        (rt.def.w || mw) / mw,
        (rt.def.h || mh) / mh,
      );

      if (role === 'eye_L' || role === 'eye_R' || role === 'eyes') {
        const items = role === 'eye_R' ? this.eyeDrawR : this.eyeDrawL;
        for (const item of items) {
          const tex = this.pickEyeTextureForState(rt, item.state);
          if (!tex) continue;
          gl.uniform1f(this.locFaceMode, 2);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.uniform1f(this.locAlpha, alpha * item.alpha);
          this.drawMesh(rt);
          drawCalls++;
        }
      } else if (role === 'mouth') {
        gl.uniform1f(this.locFaceMode, 3);
        const { a, b, t } = this.pickMouthFrames(rt);
        if (!a && !b) continue;
        if (a) {
          gl.bindTexture(gl.TEXTURE_2D, a);
          gl.uniform1f(this.locAlpha, alpha * (1 - t));
          this.drawMesh(rt);
          drawCalls++;
        }
        if (b && t > 0.01) {
          gl.bindTexture(gl.TEXTURE_2D, b);
          gl.uniform1f(this.locAlpha, alpha * t);
          this.drawMesh(rt);
          drawCalls++;
        }
      } else {
        const isFace =
          (rt.def.id === 'portrait' ||
            rt.def.id === 'base' ||
            (rt.def.role as string) === 'portrait' ||
            (this.modelPortrait && rt.def.group === 'head' && !rt.def.role && rt.def.id !== 'foreground')) &&
          rt.def.role !== 'foreground' &&
          rt.def.role !== 'accessory' &&
          rt.def.role !== 'tears' &&
          rt.def.role !== 'sweat' &&
          rt.def.role !== 'blush' &&
          rt.def.role !== 'shadow' &&
          !rt.def.group?.startsWith('hair');
        gl.uniform1f(this.locFaceMode, isFace ? 1 : 0);
        gl.bindTexture(gl.TEXTURE_2D, rt.texture);
        gl.uniform1f(this.locAlpha, alpha);
        this.drawMesh(rt);
        drawCalls++;
      }
    }
    gl.uniform1f(this.locFaceMode, 0);
    gl.uniform4f(this.locLayerRect, 0, 0, 1, 1);
    this.drawnLayers = drawCalls;
    this.drawEffects();
    gl.disableVertexAttribArray(this.locPos);
    gl.disableVertexAttribArray(this.locUv);
    gl.disable(gl.STENCIL_TEST);
    this.activeMask = null;
  }

  private scrubState: { motion: SowMotionFile; time: number } | null = null;

  scrubMotion(motion: SowMotionFile, time: number): void {
    this.scrubState = { motion, time: Math.max(0, time) };
    this.motionRequest++;
    this.mixer.clear();
  }

  clearScrub(): void {
    this.scrubState = null;
  }

  private handleMotionEvent(id: string, value: string): void {
    try {
      if (id === 'expression' && value) {
        void this.setExpression(value);
      } else if (id === 'emotion' && value) {
        void this.setEmotion(value);
      } else if (id === 'camera' && (value === 'full' || value === 'bust' || value === 'face')) {
        this.setFraming(value);
      } else if (id === 'motion' && value) {
        void this.playMotion(value);
      } else if (id === 'stop_motion') {
        this.stopMotion(value || undefined);
      } else if (id === 'effect' && value) {
        const [effectId, rawLevel] = value.split(':');
        const level = Number(rawLevel);
        this.pulseEffect(effectId, Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 1, 1600);
      }
    } catch {}
  }

  private freeLayers(): void {
    const gl = this.gl;
    if (gl) {
      for (const rt of this.layers) {
        const texs = [rt.texture, ...rt.frameTextures].filter(Boolean) as WebGLTexture[];
        for (const t of texs) {
          try {
            gl.deleteTexture(t);
          } catch {}
        }
        try {
          if (rt.vbo) gl.deleteBuffer(rt.vbo);
          if (rt.ibo) gl.deleteBuffer(rt.ibo);
        } catch {}
      }
      for (const t of this.effectTextures.values()) {
        try {
          gl.deleteTexture(t);
        } catch {}
      }
      this.effectTextures.clear();
      if (this.effectVBO) {
        try {
          gl.deleteBuffer(this.effectVBO);
        } catch {}
        this.effectVBO = null;
      }
    }
    this.layers = [];
    this.maskIndex = new Map();
    this.activeMask = null;
    this.mixer.clear();
    this.motionLayers.clear();
    this.effectLevels.clear();
  }

  pause(): void {
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.running = false;
  }

  resume(): void {
    if (this.disposed || this.running || this.layers.length === 0) return;
    this.lastT = performance.now();
    this.fpsAccum = 0;
    this.startLoop();
  }

  get paused(): boolean {
    return !this.running;
  }

  destroy(): void {
    this.disposed = true;
    this.loadToken++;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.pause();
    this.freeLayers();
    this.onStatus = null;
    this.gl = null;
    this.program = null;
  }

  private setStatus(s: SoWLiveRendererStatus, text?: string): void {
    try {
      this.onStatus?.(s, text);
    } catch {}
  }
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
