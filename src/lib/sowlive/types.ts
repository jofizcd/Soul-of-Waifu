export type SowGroup = 'head' | 'body' | 'hair_back' | 'hair_side' | 'hair_front';
export type SowRole = 'eye_L' | 'eye_R' | 'lid_L' | 'lid_R' | 'iris_L' | 'iris_R' | 'brow_L' | 'brow_R' | 'mouth' | 'expr' | 'blush' | 'shadow' | 'eyes' | 'foreground' | 'accessory' | 'tears' | 'sweat';
export type SowBlendMode = 'normal' | 'add' | 'multiply';
export type SowFraming = 'full' | 'bust' | 'face';
export type SowViseme = 'closed' | 'half' | 'open' | 'round' | 'wide' | 'shut' | 'a_half' | 'a' | 'i' | 'o' | 'angry' | 'sad' | 'smile' | 'surprise';
export type SowBlushStyle = 'soft' | 'gradient' | 'hatching' | 'off';

export interface SowBlushConfig {
  style?: SowBlushStyle;
  offsetX?: number;
  offsetY?: number;
  radius?: number;
  opacity?: number;
}
export interface SowAuthor {
  name: string;
  url?: string;
}
export interface SowLicense {
  id: string;
  url?: string;
  text?: string;
}
export interface SowGenerator {
  name: string;
  build: string;
}
export interface SowMeta {
  author: SowAuthor;
  license: SowLicense;
  created: string;
  generator: SowGenerator;
}
export interface SowEllipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angle?: number;
}
export type SowBox = [number, number, number, number];
export type SowPoint = [number, number];
export interface SowAnchors {
  head: SowEllipse;
  face: [number, number, number, number];
  neck_y: number;
  neckAngle?: number;
  eyes: [[number, number, number, number], [number, number, number, number]];
  eyesAngle?: [number, number];
  



  eyeContours?: [SowEyeContour, SowEyeContour];
  



  mouth?: [number, number, number, number];
  mouthAngle?: number;
  

  mouthLine?: SowMouthLine;
  


  mouthCut?: { w?: number; h?: number };
  mouthCenter?: [number, number];
  brows?: [SowBox, SowBox];
  browPolys?: [Array<[number, number]>, Array<[number, number]>];
  pupils?: [SowPoint, SowPoint];
  irisR?: [number, number];
  jaw: { top: number; chin: number };
  jawAngle?: number;
  chest: SowEllipse;
  bindPose?: SowBindPose;
}

export interface SowBindPose {
  headAngle: number;
  chestAngle: number;
  eyesAngle?: [number, number];
  mouthAngle?: number;
  jawAngle?: number;
  neckAngle?: number;
}

export interface SowEyeContour {
  opening: Array<[number, number]>;
  roi: Array<[number, number]>;
  bezier?: boolean;
  tangents?: Array<{ cp1: [number, number]; cp2: [number, number] }>;
  lidCurve?: number;
  lidTilt?: number;
  lidThickness?: number;
}

export interface SowMouthLine {
  cx: number;
  cy: number;
  angle: number;
  halfLen: number;
  bow: number;
}
export type SowZMode = 'behind_all' | 'behind_body' | 'behind_face' | 'above_face' | 'above_hair' | 'above_all';
export type SowEmotionMode = 'any' | 'all' | 'not';

export interface SowBoneWeight {
  bone: string;
  weight: number;
}

export interface SowIrisMeta {
  separateStates?: string[];
  cx: number;
  cy: number;
  radius: number;
}

export interface SowLayer {
  id: string;
  texture: string;
  x: number;
  y: number;
  w: number;
  h: number;
  group: SowGroup;
  visible?: boolean;
  angle?: number;
  depth?: number;
  parallax?: number;
  zMode?: SowZMode;
  zOffset?: number;
  emotionTags?: string[];
  emotionMode?: SowEmotionMode;
  alwaysOn?: boolean;
  role?: SowRole;
  iris?: SowIrisMeta;
  boneWeights?: SowBoneWeight[];
  expression?: string;
  frames?: string[];
  visemes?: SowViseme[];
  mask?: string;
  maskInvert?: boolean;
  blend?: SowBlendMode;
  opacity?: number;
  part?: string;
  weight?: number;
  chain?: string;
  bone?: string;
  pivot?: [number, number];
  parent?: string;
  follow?: string;
}
export interface SowPhysicsChain {
  id: string;
  group?: SowGroup;
  target?: string;
  pin?: [number, number];
  input?: string;
  points: [number, number][];
  k?: number;
  damp?: number;
  drive?: number;
  limit?: number;
  stiffness?: number;
  damping?: number;
}
export interface SowPhysics {
  chains?: SowPhysicsChain[];
  gravity?: number;
  wind?: number;
  maxTurn?: number;
}
export interface SowPartGroup {
  id: string;
  options: string[];
  default?: string;
}
export interface SowRig {
  yaw?: number;
  pitch?: number;
  roll?: number;
  breath?: number;
  sway?: number;
  parts?: SowPartGroup[];
  [key: string]: unknown;
}
export interface SowExpressionRef {
  id: string;
  hotkey?: string;
}
export interface SowSlot {
  id: string;
  x: number;
  y: number;
  parent?: string;
}
export interface SowBone {
  id: string;
  parent?: string;
  x: number;
  y: number;
  angle: number;
  length: number;
  min?: number;
  max?: number;
  slot?: string;
}
export interface SowIkChain {
  id: string;
  upper: string;
  lower: string;
  target?: string;
  bend?: 1 | -1;
}
export type SowSkeletonProfile = 'portrait' | 'halfbody';
export interface SowSkeleton {
  profile?: SowSkeletonProfile;
  bones: SowBone[];
  ik?: SowIkChain[];
}
export interface SowEffectDef {
  id: string;
  kind: 'sparkle' | 'petals' | 'glow' | 'notes';
  x: number;
  y: number;
  w: number;
  h: number;
  count?: number;
  period?: number;
  blend?: SowBlendMode;
}
export interface SowMotionRef {
  id: string;
  groups?: string[];
}
export interface SowPortraitInfo {
  splitPortrait?: boolean;
  headBox: [number, number, number, number];
  eyeBoxes?: [[number, number, number, number], [number, number, number, number]];
  mouthBox?: [number, number, number, number];
  confidence: number;
  source: 'face-detector' | 'mediapipe' | 'skin' | 'template';
  roll?: number;
  yaw?: number;
  maxTurn?: number;
}
export interface SowEmotionBindingDef {
  expression?: string;
  motion?: string;
  intensity?: number;
  params?: Record<string, number>;
}
export type SowEmotionStyle = 'calm' | 'natural' | 'expressive' | 'playful';
export type SowArmDrawOrder = 'near' | 'far' | 'auto';
export interface SowArmProfileSide {
  enabled: boolean;
  raiseSign: 1 | -1;
  spreadSign: 1 | -1;
  bendSign: 1 | -1;
  maxRaise: number;
  maxSpread: number;
  maxElbow: number;
  neutralUpper: number;
  neutralFore: number;
  handLength: number;
  faceClearance: number;
  torsoClearance: number;
  drawOrder: SowArmDrawOrder;
}
export interface SowArmProfile {
  version: 1;
  L: SowArmProfileSide;
  R: SowArmProfileSide;
  source: 'auto' | 'manual' | 'fallback';
}
export interface SowBodyEmotionConfig {
  enabled?: boolean;
  profile?: SowArmProfile;
  style?: SowEmotionStyle;
  strength?: number;
  gestureDensity?: number;
  variant?: 'A' | 'B';
}
export interface SowModel {
  format: 'sowlive-model';
  version: 1;
  name: string;
  meta: SowMeta;
  requires?: string[];
  canvas: [number, number];
  anchors: SowAnchors;
  layers: SowLayer[];
  rig?: SowRig;
  skeleton?: SowSkeleton;
  expressions?: SowExpressionRef[];
  motions?: SowMotionRef[];
  slots?: SowSlot[];
  effects?: SowEffectDef[];
  physics?: SowPhysics | null;
  camera?: SowFraming;
  portrait?: boolean;
  defaultPose?: Record<string, number>;
  defaultIk?: Record<string, { x: number; y: number; weight?: number }>;
  autoRig?: SowPortraitInfo;
  useSkinPatch?: boolean;
  blushConfig?: SowBlushConfig;
  emotionMap?: Record<string, SowEmotionBindingDef>;
  bodyEmotion?: SowBodyEmotionConfig;
  [key: `x-${string}`]: unknown;
}
export interface SowLoadedModel {
  model: SowModel;
  images: Map<string, ImageBitmap>;
  expressions: Map<string, SowExpressionFile>;
  motions: Map<string, SowMotionFile>;
  baseName: string;
}
export type SowMotionEase = 'linear' | 'smooth' | 'in' | 'out' | 'inout' | 'step';
export type SowMotionTarget = 'param' | 'layer' | 'part' | 'effect' | 'event' | 'bone' | 'ik';
export interface SowIkKeyValue {
  x: number;
  y: number;
  weight?: number;
}
export interface SowMotionKey {
  t: number;
  v: number | string | Record<string, number | string>;
  ease?: SowMotionEase;
}
export interface SowMotionTrack {
  target: SowMotionTarget;
  id: string;
  keys: SowMotionKey[];
  mute?: boolean;
}
export interface SowMotionMarker {
  t: number;
  label: string;
}
export interface SowMotionFile {
  Type: 'SoWLive Motion';
  version?: 1 | 2;
  name: string;
  duration: number;
  fps?: number;
  loop?: boolean;
  loopFade?: boolean;
  fadeIn?: number;
  fadeOut?: number;
  speed?: number;
  groups?: string[];
  priority?: number;
  markers?: SowMotionMarker[];
  tracks: SowMotionTrack[];
}
export type SowExprBlend = 'Add' | 'Multiply' | 'Overwrite';
export interface SowExprParam {
  Id: string;
  Value: number;
  Blend: SowExprBlend;
}
export interface SowExpressionLayerOverride {
  id: string;
  visible: boolean;
  opacity?: number;
}
export interface SowExpressionFile {
  Type: 'SoWLive Expression';
  version?: 1 | 2;
  name?: string;
  FadeInTime: number;
  FadeOutTime: number;
  Parameters: SowExprParam[];
  layers?: SowExpressionLayerOverride[];
  priority?: number;
}

export interface SowPreviewEffects {
  blush?: boolean;
  tears?: boolean;
  sweat?: boolean;
  shadow?: boolean;
}

export interface SowPartPackage {
  format: 'sowpart';
  version: 1 | 2;
  id: string;
  role?: SowRole;
  group?: SowGroup;
  x: number;
  y: number;
  w: number;
  h: number;
  angle?: number;
  depth?: number;
  parallax?: number;
  zMode?: SowZMode;
  zOffset?: number;
  blend?: SowBlendMode;
  opacity?: number;
  mask?: string;
  maskInvert?: boolean;
  part?: string;
  pivot?: [number, number];
  parent?: string;
  follow?: string;
  weight?: number;
  alwaysOn?: boolean;
  emotionTags?: string[];
  emotionMode?: SowEmotionMode;
  expression?: string;
  frames?: string[];
  visemes?: SowViseme[];
  chain?: string;
  bone?: string;
  mimeType?: string;
  physicsChain?: SowPhysicsChain;
  imagePngBase64: string;
  meta?: {
    name?: string;
    author?: string;
    created?: string;
    tags?: string[];
  };
}
