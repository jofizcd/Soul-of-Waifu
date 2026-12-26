<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { Plus, Upload, Download, RefreshCw, Save, FolderOpen, Play, Square, ScanFace, VenetianMask, Trash2, Eye, EyeOff, Smile, Layers, Sparkles, Copy, HelpCircle, Undo2, Redo2, History, RotateCcw, ChevronUp, ChevronDown, Lock, Unlock, Target, Ellipsis, PanelRightClose, PanelRightOpen, SlidersHorizontal, Scissors } from 'lucide-svelte';
  import { tooltip } from '../../utils/tooltip';
  import { i18n } from '../../i18n/translations.svelte';
  import { isTauri, getAppRootDir, saveBinaryFile, readFileBase64 } from '../../ipc';
  import { pickDirectory, pickSavePath } from '../../utils/fileDialog';
  import SoWLiveNeural from './SoWLiveNeural.svelte';
  let neuralOpen=$state(false);
  async function acceptRig(copy:SowStudioProject){
    await saveNow(false,true);
    copy.id='p_'+crypto.randomUUID();
    copy.name=await uniqueProjectName(copy.name+' · AI');
    await saveStudioProject(copy);
    await refreshSaved();
    await loadSaved(copy.id);
    if(project?.id!==copy.id)throw Error(importStatus||copy.name);
    layersViewMode='groups';
    layerSearch='';
    collapsedGroups={};
    neuralOpen=false;
    stageMode='preview';
    tab='layers';
  }
  import SowSelect from '../ui/SowSelect.svelte';
  import SowSlider from '../ui/SowSlider.svelte';
  import SowModal from '../common/SowModal.svelte';
  import SoWLiveCanvas from '../visualization/SoWLiveCanvas.svelte';
  import StudioFaceParams from './sowlive/StudioFaceParams.svelte';
  import StudioAnchors from './StudioAnchors.svelte';
  import SoWLiveSlotTree from './SoWLiveSlotTree.svelte';
  import SoWLiveCutout from './SoWLiveCutout.svelte';
  import SoWLiveLayerInspector from './SoWLiveLayerInspector.svelte';
  import { SOW_ANATOMY_SLOTS, applySlotToLayer, inferLayerSlot, slotSpec, type SowAnatomySlotId } from '../../sowlive/slots';
  import type { CutoutHoleMode, CutoutResult } from '../../sowlive/cutout';
  import { autoRigPortrait, analysisFromAnchors, rebuildBasePortrait, rebuildSpritesForAnchors, buildSingleEyeFrames, mouthFrameSet, type PortraitAnalysis } from '../../sowlive/autorig';
  import { mouthAreaPoly, polyRoiRect, shiftPoly, expandPoly, sampleBezierCurve } from '../../sowlive/contours';
  import { cutEyeVariantFromBlob, cutMouthVariantFromBlob, generateVariantEditMasks } from '../../sowlive/variant-cutter';
  import { exportProjectZip, exportProjectBundle, projectToFiles, projectToModel, ensureMouthAnchor, ensureBrowPupilAnchors, setBrowBox, syncBrowBox, loadProjectFromZipBlob, scaleAnchors, exportAnchorsPreset, importAnchorsPreset, slugId, plainClone, createProject, zipBlobs, normalizeProjectBounds, type SowStudioLayer, type SowStudioProject } from '../../sowlive/studio';
  import { importPsdFile, type PsdFlatLayer } from '../../sowlive/psd';
  import { buildLayeredPsd, renderEyesGuideData, renderMouthGuideData, renderPsdGuidesData, type PsdExportLayerInput } from '../../sowlive/psd-export';
  import { buildSowPsdManifest, serializeSowPsdManifest } from '../../sowlive/psd-manifest';
  import { cropBlobTransparent } from '../../sowlive/autocrop';
  import { exportSowPartPackage, importSowPartPackage } from '../../sowlive/studio';
  import { ensureEyeContours, ensureMouthLine } from '../../sowlive/contours';
  import { validateSowModel, validateSowExpressionFile } from '../../sowlive/loader';
  import { deleteStudioProject, listStudioProjects, loadStudioProject, loadStudioProjectByName, saveStudioProject, listStudioVersions, createStudioVersion, loadStudioVersion, deleteStudioVersion, projectNameExists, uniqueProjectName, renameStudioProject, type SowStudioSummary, type SowStudioVersionSummary } from '../../sowlive/db';
  import { importRestoredStudioProjects } from '../../sowlive/project-mirror';
  import {
    ensureSkeletonProfile,
    fitArmSlotsFromLayers,
    mirrorLimbSlots,
    syncBonesFromSlots,
    syncSlotsFromAnchors,
    toggleIkBend,
  } from '../../sowlive/skeleton';
  import { listLibraryParts, savePartToLibrary, getLibraryPart, deleteLibraryPart, type LibraryPartSummary } from '../../sowlive/parts-library';
  import { presetMotions, validateSowMotion } from '../../sowlive/motion';
  import { CANONICAL_EMOTIONS } from '../../utils/chat-parsers';
  import { detectArmSafety, detectRigTier } from '../../sowlive/emotion-body';
  import { defaultSowEmotionMap } from '../../avatar/emotion';
  import { SOW_PARAM_DEFAULTS, SOW_PARAM_RANGES, SOW_PARAMS } from '../../sowlive/params';
  import { decodeImage } from '../../sowlive/image';
  import type { SowMotionFile, SowBlushConfig, SowBlushStyle, SowPhysicsChain, SowEmotionBindingDef, SowExpressionFile, SowRole, SowGroup, SowIrisMeta, SowSkeletonProfile, SowBodyEmotionConfig } from '../../sowlive/types';
  import type { SowEyeStateId, SowMouthStateId } from '../../sowlive/sprites';
  import { parseVariantName, guessPsdLayerRole, psdAnatomyRole } from '../../sowlive/layer-matching';
  import { SOW_ROLES, defaultMaskForRole, roleSpec, resolveRoleFromName, resolveGroupFromName, bodyPartFromName } from '../../sowlive/roles';
  import { extractIrisFromEye, cleanIrisFromEye } from '../../sowlive/iris';
  import { extractBrowFromBase } from '../../sowlive/brow';

  interface Props {
    initialPath?: string | null;
  }
  let { initialPath = null }: Props = $props();
  const t = $derived(i18n.t.creator);
  const vizT = $derived(i18n.t.chatwidgets.viz);
  const defaultMap = defaultSowEmotionMap();
  type Tab = 'layers' | 'sprites' | 'rig' | 'emotions' | 'motions' | 'physics' | 'export';
  type PsdRole =
    | SowAnatomySlotId
    | 'base'
    | 'foreground'
    | 'accessory'
    | 'body'
    | 'arm_L'
    | 'arm_R'
    | 'shoulder_L'
    | 'shoulder_R'
    | 'upperarm_L'
    | 'upperarm_R'
    | 'forearm_L'
    | 'forearm_R'
    | 'hand_L'
    | 'hand_R'
    | 'head'
    | 'ignore'
    | SowRole;

  const EYE_STATES: Array<{ id: SowEyeStateId }> = [
    { id: 'open' },
    { id: 'half' },
    { id: 'closed' },
    { id: 'smile' },
    { id: 'sad' },
    { id: 'surprise' },
  ];

  const MOUTH_STATES: Array<{ id: SowMouthStateId }> = [
    { id: 'closed' },
    { id: 'a_half' },
    { id: 'a' },
    { id: 'i' },
    { id: 'o' },
    { id: 'angry' },
    { id: 'sad' },
  ];

  function eyeStateLabel(id: SowEyeStateId): string {
    switch (id) {
      case 'open': return t.sowliveEyeOpen;
      case 'half': return t.sowliveEyeHalf;
      case 'closed': return t.sowliveEyeClosed;
      case 'smile': return t.sowliveEyeSmile;
      case 'sad': return t.sowliveEyeSad;
      default: return t.sowliveEyeSurprise;
    }
  }

  function mouthStateLabel(id: SowMouthStateId): string {
    switch (id) {
      case 'closed': return t.sowliveMouthClosed;
      case 'a_half': return t.sowliveMouthHalf;
      case 'a': return t.sowliveMouthA;
      case 'i': return t.sowliveMouthI;
      case 'o': return t.sowliveMouthO;
      case 'angry': return t.sowliveMouthAngry;
      default: return t.sowliveMouthSad;
    }
  }

  function sideLabel(side: 'L' | 'R' | 'both'): string {
    if (side === 'L') return t.sowliveReplaceLeftEye;
    if (side === 'R') return t.sowliveReplaceRightEye;
    return t.sowliveReplaceBothEyes;
  }

  let project = $state<SowStudioProject | null>(null);
  let portraitBmp = $state<ImageBitmap | null>(null);
  let portraitAnalysis = $state<PortraitAnalysis | null>(null);
  let previewFiles = $state<Map<string, Blob> | null>(null);
  let previewStatus = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
  let selectedEmotion = $state('neutral');
  let emotionA = $state('joy');
  let emotionB = $state('sadness');
  let mouthLevel = $state(0);
  let previewVowel = $state(0);
  let talking = $state(false);
  let talkTimer: ReturnType<typeof setInterval> | null = null;
  let tab = $state<Tab>('layers');
  let topMenuOpen = $state(false);
  let inspectorCollapsed = $state(false);
  let guideOpen = $state(false);
  let canvasEpoch = $state(0);
  let stageModesWidth = $state(230);
  let stageMode = $state<'preview' | 'markup' | 'cutout'>('preview');
  let layersViewMode = $state<'slots' | 'groups'>('slots');
  let pendingUploadSlot = $state<SowAnatomySlotId | null>(null);
  let cutoutTargetSlot = $state<SowAnatomySlotId>('hair_front');
  let showSkeletonOverlay = $state(false);
  let boneEditMode = $state<'pose' | 'bind'>('pose');
  let importStatus = $state('');
  let dragActive = $state(false);
  let exportMsg = $state('');
  let savedList = $state<SowStudioSummary[]>([]);
  let versions = $state<SowStudioVersionSummary[]>([]);
  let selectedVersion = $state('');
  let selectedSaved = $state('');
  let canvasRef = $state<any>(null);
  let importInput: HTMLInputElement | null = $state(null);
  let batchVariantInput: HTMLInputElement | null = $state(null);
  let singleVariantInput: HTMLInputElement | null = $state(null);
  let pendingVariantTarget = $state<{ kind: 'eye' | 'mouth'; state: string; side?: 'L' | 'R' | 'both' } | null>(null);
  let motionInput: HTMLInputElement | null = $state(null);
  let anchorGrid = $state(false);
  let anchorSnap = $state(false);
  let breath = $state(0.35);
  let yaw = $state(0);
  let pitch = $state(0);
  let tilt = $state(0);
  let cheek = $state(0);
  let liveAction = $state<'none' | 'winkL' | 'winkR' | 'half' | 'smile'>('none');
  let previewEffects = $state<{ blush: boolean; tears: boolean; sweat: boolean; shadow: boolean }>({
    blush: false,
    tears: false,
    sweat: false,
    shadow: false,
  });

  function togglePreviewEffect(slot: 'blush' | 'tears' | 'sweat' | 'shadow') {
    previewEffects[slot] = !previewEffects[slot];
    canvasRef?.setPreviewEffects?.(previewEffects);
  }

  type EffectSlot = 'blush' | 'tears' | 'sweat' | 'shadow';
  const EFFECT_AUTO_TRIGGERS: Record<EffectSlot, string[]> = {
    blush: ['love', 'embarrassment', 'joy', 'caring', 'admiration'],
    tears: ['sadness', 'grief', 'remorse', 'disappointment'],
    sweat: ['nervousness', 'embarrassment', 'fear', 'confusion'],
    shadow: ['fear', 'anger', 'disapproval', 'disgust'],
  };

  function effectLayerFor(role: EffectSlot): SowStudioLayer | null {
    return project?.layers.find((l) => l.role === role || l.id === `fx_${role}`) || null;
  }

  function toggleEffectTrigger(layer: SowStudioLayer, role: EffectSlot, emotion: string): void {
    const current = layer.emotionTags?.length ? [...layer.emotionTags] : [...EFFECT_AUTO_TRIGGERS[role]];
    const idx = current.indexOf(emotion);
    if (idx >= 0) current.splice(idx, 1);
    else current.push(emotion);
    layer.emotionTags = current;
    layer.emotionMode = 'any';
    project!.layers = [...project!.layers];
    refreshLayerChange();
    queueSave();
  }

  function resetEffectTriggers(layer: SowStudioLayer): void {
    layer.emotionTags = [];
    layer.emotionMode = 'any';
    project!.layers = [...project!.layers];
    refreshLayerChange();
    queueSave();
  }
  let testEyeOpen = $state(1.0);
  let testMouthOpen = $state(0.0);
  let previewFrozenEyeState = $state<string | null>(null);
  let previewFrozenMouthState = $state<string | null>(null);
  let showArtGuide = $state(false);
  let showEmotionGuide = $state(false);
  let activePlayingMotion = $state<string | null>(null);
  let portraitGuide = $state(0);
  let canvasOnly = $state(false);
  function motionLabel(id: string) {
    return Object.hasOwn(t.sowliveMotionLabels, id) ? t.sowliveMotionLabels[id] : id.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
  }
  function emotionLabel(id: string) {
    return i18n.t.emotions[id as keyof typeof i18n.t.emotions] || id;
  }
  function guide(step: number) {
    portraitGuide = step;
    stopTalk();
    stageMode = step === 1 ? 'markup' : 'preview';
    tab = step === 1 ? 'rig' : step === 2 ? 'sprites' : 'layers';
    showSkeletonOverlay = false;
    if (step === 2) testEmotion('joy');
    if (step === 3) testEmotion('neutral');
  }
  let motionLoop = $state(false);
  let playbackFrame = 0;
  let playbackToken = 0;
  let headMaxTurn = $state(14);
  let psdDestination = $state(false);
  let psdBusy = $state(false);
  let psdDocument = $state({ width: 0, height: 0, name: '' });
  function choosePsdTarget(current: boolean) {
    psdUpdateExisting = current;
    psdDestination = false;
    psdModalOpen = true;
  }
  let psdModalOpen = $state(false);
  let psdUpdateExisting = $state(false);
  let psdImportLayers = $state<Array<{
    name: string;
    path: string[];
    blob: Blob;
    w: number;
    h: number;
    x: number;
    y: number;
    hidden: boolean;
    role: PsdRole;
    state?: string;
    side?: 'L' | 'R' | 'both';
  }>>([]);
  let psdTextLayers = $state<string[]>([]);
  let replaceBaseInput: HTMLInputElement | null = $state(null);
  let addLayerInput: HTMLInputElement | null = $state(null);
  let importAnchorsInput: HTMLInputElement | null = $state(null);
  let accessoryInput: HTMLInputElement | null = $state(null);
  let partFileInput: HTMLInputElement | null = $state(null);
  let expressionFileInput: HTMLInputElement | null = $state(null);
  let emotionEffectTarget = $state<'blush' | 'tears' | 'sweat' | 'shadow' | null>(null);
  let emotionEffectInput: HTMLInputElement | null = $state(null);
  let driverRemove: (() => void) | null = null;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let dirty = $state(false);
  let undoStack = $state<SowStudioProject[]>([]);
  let redoStack = $state<SowStudioProject[]>([]);
  let lastHistorySnapshot: SowStudioProject | null = null;
  const HISTORY_LIMIT = 30;
  function pushHistory(): void {
    if (!project) return;
    if (lastHistorySnapshot) {
      undoStack.push(lastHistorySnapshot);
      if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
      redoStack = [];
    }
    lastHistorySnapshot = plainClone(project);
  }
  function undo(): void {
    if (!project || undoStack.length === 0) return;
    redoStack.push(plainClone(project));
    project = undoStack.pop()!;
    lastHistorySnapshot = plainClone(project);
    selectedSaved = project.id || '';
    void rebuildPreview();
    void saveNow();
  }
  function redo(): void {
    if (!project || redoStack.length === 0) return;
    undoStack.push(plainClone(project));
    project = redoStack.pop()!;
    lastHistorySnapshot = plainClone(project);
    selectedSaved = project.id || '';
    void rebuildPreview();
    void saveNow();
  }
  let spriteThumbUrls = $state<Record<string, string>>({});
  let libraryParts = $state<LibraryPartSummary[]>([]);

  const validation = $derived.by(() => {
    if (!project) return [] as string[];
    if (!project.layers.length) return [t.sowliveReadyBase];
    try {
      return validateSowModel(projectToModel(project));
    } catch (error) {
      return [String(error)];
    }
  });
  const visibleLayer = $derived(project?.layers.find((l) => l.visible) ?? project?.layers[0] ?? null);
  const hasBodyRigLayers = $derived(
    !!project?.layers.some((l) => {
      if (l.visible === false) return false;
      const id = l.id.toLowerCase();
      return (
        ['arm_L', 'arm_R', 'shoulder_L', 'shoulder_R', 'upperarm_L', 'upperarm_R', 'forearm_L', 'forearm_R', 'hand_L', 'hand_R'].includes(l.role || '') ||
        /(^|_)(arm|shoulder|upperarm|forearm|hand)(_|$)/.test(id)
      );
    }),
  );

  function refreshSpriteThumbs() {
    for (const u of Object.values(spriteThumbUrls)) {
      try {
        URL.revokeObjectURL(u);
      } catch {}
    }
    const next: Record<string, string> = {};
    if (project) {
      for (const l of project.layers) {
        try {
          next[l.id] = URL.createObjectURL(l.blob);
        } catch {}
      }
    }
    spriteThumbUrls = next;
  }

  const CALIBRATION_PARAMS = [
    'SowEyeLOpen',
    'SowEyeROpen',
    'SowEyeLSmile',
    'SowEyeRSmile',
    'SowEyeBallX',
    'SowEyeBallY',
    'SowBrowLY',
    'SowBrowRY',
    'SowBrowLX',
    'SowBrowRX',
    'SowBrowLAngle',
    'SowBrowRAngle',
    'SowBrowLForm',
    'SowBrowRForm',
    'SowMouthForm',
    'SowMouthOpen',
    'SowCheek',
    'SowAngleZ',
  ] as const;
  let emotionCopyTarget = $state('');

  const GROUP_OPTIONS: Array<{ value: SowGroup; label: string }> = [
    { value: 'head', label: 'head' },
    { value: 'body', label: 'body' },
    { value: 'hair_back', label: 'hair_back' },
    { value: 'hair_side', label: 'hair_side' },
    { value: 'hair_front', label: 'hair_front' },
  ];
  const ROLE_OPTIONS = SOW_ROLES.map((role) => ({ value: role, label: role }));

  function ensurePhysicsChainForSlot(layer: SowStudioLayer, slotId: SowAnatomySlotId): void {
    if (!project) return;
    const spec = slotSpec(slotId);
    if (!spec?.needsPhysics) return;
    const chains = project.physics?.chains ? [...project.physics.chains] : [];
    const exists = chains.some((c) => c.target === layer.id || c.id === layer.chain || c.id === `chain_${layer.id}`);
    if (exists) return;
    const chainId = `chain_${layer.id}`;
    const pinX = Math.round(layer.x + layer.w / 2);
    const pinY = Math.round(layer.y + Math.max(4, layer.h * 0.08));
    const midY = Math.round(layer.y + layer.h * 0.5);
    const tipY = Math.round(layer.y + layer.h * 0.92);
    chains.push({
      id: chainId,
      group: layer.group,
      target: layer.id,
      pin: [pinX, pinY],
      points: [
        [pinX, pinY],
        [pinX, midY],
        [pinX, tipY],
      ],
      stiffness: slotId === 'hair_front' ? 0.8 : 0.65,
      damping: 0.16,
    });
    layer.chain = chainId;
    project.physics = { ...(project.physics || {}), chains };
  }

  function assignLayerSlot(layer: SowStudioLayer, slotId: SowAnatomySlotId): void {
    if (!project) return;
    pushHistory();
    applySlotToLayer(layer, slotId, project.layers);
    ensurePhysicsChainForSlot(layer, slotId);
    if (layer.role === 'iris_L' || layer.role === 'iris_R') {
      ensureIrisMasks(project);
    }
    project.layers = [...project.layers];
    refreshLayerChange();
    queueSave();
  }

  async function handleCommitCutout(payload: {
    sourceLayerId: string;
    targetSlot: SowAnatomySlotId;
    holeMode: CutoutHoleMode;
    result: CutoutResult;
  }): Promise<void> {
    if (!project) return;
    pushHistory();
    const src = project.layers.find((l) => l.id === payload.sourceLayerId);
    if (src && payload.result.updatedSourceBlob) {
      src.blob = payload.result.updatedSourceBlob;
    }
    const taken = new Set(project.layers.map((l) => l.id));
    const newId = slugId(payload.targetSlot, taken);
    const newLayer: SowStudioLayer = {
      id: newId,
      blob: payload.result.cutBlob,
      x: payload.result.cutX,
      y: payload.result.cutY,
      w: payload.result.cutW,
      h: payload.result.cutH,
      group: 'head',
      origin: 'custom',
      visible: true,
      blend: 'normal',
      opacity: 1,
      depth: 0,
      weight: 1,
      mask: '',
      maskInvert: false,
    };
    applySlotToLayer(newLayer, payload.targetSlot, project.layers);
    project.layers.push(newLayer);
    ensurePhysicsChainForSlot(newLayer, payload.targetSlot);
    if (newLayer.role === 'iris_L' || newLayer.role === 'iris_R') {
      ensureIrisMasks(project);
    }
    project.layers = [...project.layers];
    selectedLayerId = newId;
    await rebuildPreview();
    queueSave();
    importStatus = t.sowliveCutoutDone.replace('{name}', newId);
  }

  async function handleEraseFromLayer(payload: {
    sourceLayerId: string;
    updatedSourceBlob: Blob;
  }): Promise<void> {
    if (!project) return;
    const src = project.layers.find((l) => l.id === payload.sourceLayerId);
    if (!src) return;
    pushHistory();
    src.blob = payload.updatedSourceBlob;
    project.layers = [...project.layers];
    await rebuildPreview();
    queueSave();
    importStatus = t.sowliveCutoutErasedDone;
  }

  function setLayerRole(layer: SowStudioLayer, role: string): void {
    if (!project) return;
    const next = (role || undefined) as SowRole | undefined;
    layer.role = next;
    const spec = roleSpec(next);
    if (spec) {
      layer.group = spec.defaultGroup;
      if (spec.defaultZMode) layer.zMode = spec.defaultZMode;
      if (typeof spec.defaultZOffset === 'number') layer.zOffset = spec.defaultZOffset;
      if (spec.masksEye && !layer.mask) {
        layer.mask = defaultMaskForRole(next, project.layers.map((l) => l.id)) || '';
      }
      if (next === 'iris_L' || next === 'iris_R' || next === 'brow_L' || next === 'brow_R') {
        layer.bone = 'head';
      }
    }
    refreshLayerChange();
    queueSave();
  }

  function setLayerGroup(layer: SowStudioLayer, group: string): void {
    layer.group = group as SowGroup;
    refreshLayerChange();
    queueSave();
  }

  function bindingFor(id: string): SowEmotionBindingDef {
    const map = project?.emotionMap || defaultMap;
    return map[id] || defaultMap[id] || { expression: id, motion: '', intensity: 0.85 };
  }

  function syncEmotionMap(): void {
    canvasRef?.setEmotionMap?.((project?.emotionMap || defaultMap) as Record<string, SowEmotionBindingDef>);
  }

  function setBinding(id: string, field: 'expression' | 'motion' | 'intensity', value: string | number) {
    if (!project) return;
    const map = { ...(project.emotionMap || defaultMap) };
    map[id] = { ...bindingFor(id), [field]: value };
    project.emotionMap = map;
    syncEmotionMap();
    dirty = true;
    queueSave();
  }

  function setCalibration(id: string, param: string, value: number) {
    if (!project) return;
    const map = { ...(project.emotionMap || defaultMap) };
    map[id] = { ...bindingFor(id), params: { ...(bindingFor(id).params || {}), [param]: value } };
    project.emotionMap = map;
    syncEmotionMap();
    dirty = true;
    queueSave();
  }

  function clearCalibration(id: string) {
    if (!project) return;
    const map = { ...(project.emotionMap || defaultMap) };
    const next = { ...bindingFor(id) };
    delete next.params;
    map[id] = next;
    project.emotionMap = map;
    syncEmotionMap();
    dirty = true;
    queueSave();
  }

  async function exportSelectedExpression(): Promise<void> {
    if (!project) return;
    const expressionId = bindingFor(selectedEmotion).expression || selectedEmotion;
    const expression = project.expressions.find((e) => e.id === expressionId);
    if (!expression) {
      importStatus = t.sowliveImportFatal;
      return;
    }
    const blob = new Blob([JSON.stringify({ ...expression.file, version: 2 }, null, 2)], { type: 'application/json' });
    const filename = `${expression.id}.sowexp.json`;
    if (!(await saveExportBlob(blob, filename, t.sowliveStudioSaveExpr, 'SoW Live Expression (*.json)', ['json']))) return;
    importStatus = `${t.sowliveStudioSaveExpr}: ${filename}`;
  }

  async function onExpressionFilePicked(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !project) return;
    try {
      const raw = JSON.parse(await file.text()) as unknown;
      const errors = validateSowExpressionFile(raw);
      if (errors.length > 0) throw new Error(errors[0]);
      const base = file.name
        .replace(/\.sowexp\.json$/i, '')
        .replace(/\.json$/i, '')
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^[^a-z]+/, '')
        .slice(0, 32) || `expression_${Date.now().toString(36)}`;
      project.expressions = project.expressions.filter((e) => e.id !== base);
      project.expressions.push({ id: base, file: { ...(raw as SowExpressionFile), version: 2 } });
      setBinding(selectedEmotion, 'expression', base);
      await rebuildPreview();
      queueSave();
      importStatus = `${t.sowliveExpressionImported}: ${base}`;
    } catch (err) {
      importStatus = `${t.sowliveImportFatal}: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  function copyEmotionBinding(from: string, to: string) {
    if (!project || !from || !to || from === to) return;
    const map = { ...(project.emotionMap || defaultMap) };
    const source = bindingFor(from);
    map[to] = {
      ...source,
      params: source.params ? { ...source.params } : undefined,
    };
    project.emotionMap = map;
    syncEmotionMap();
    dirty = true;
    queueSave();
  }

  function expressionOptions() {
    const ids = new Set<string>([...CANONICAL_EMOTIONS, ...(project?.expressions || []).map((e) => e.id)]);
    return [...ids].map((e) => ({ value: e, label: e }));
  }

  function testEmotion(id: string) {
    liveAction = 'none';
    selectedEmotion = id;
    try {
      void canvasRef?.setEmotion?.(id, false);
    } catch {}
  }

  let emotionSheetOpen = $state(false);
  let emotionSheetBusy = $state(false);
  let emotionSheetProgress = $state(0);
  let emotionSheetImages = $state<Record<string, string>>({});

  async function buildEmotionSheet(): Promise<void> {
    if (emotionSheetBusy || !canvasRef) return;
    emotionSheetBusy = true;
    emotionSheetOpen = true;
    emotionSheetImages = {};
    emotionSheetProgress = 0;
    const previous = selectedEmotion;
    const previousOverlay = showSkeletonOverlay;
    const previousStage = stageMode;
    showSkeletonOverlay = false;
    stageMode = 'preview';
    try {
      for (const id of CANONICAL_EMOTIONS) {
        selectedEmotion = id;
        liveAction = 'none';
        try {
          await canvasRef?.setEmotion?.(id, true);
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 420));
        const url = canvasRef?.captureEmotionThumbnail?.(256) ?? null;
        if (url) emotionSheetImages = { ...emotionSheetImages, [id]: url };
        emotionSheetProgress += 1;
      }
    } finally {
      emotionSheetBusy = false;
      selectedEmotion = previous;
      showSkeletonOverlay = previousOverlay;
      stageMode = previousStage;
      try {
        await canvasRef?.setEmotion?.(previous, true);
      } catch {}
    }
  }

  function toggleQuickAction(act: 'winkL' | 'winkR' | 'half' | 'smile') {
    liveAction = liveAction === act ? 'none' : act;
  }

  import { analyzeFrame } from '../../sowlive/voice';
  let previewAudio: AudioContext | null = null;
  let audioInput = $state<HTMLInputElement>();

  async function audition(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    stopTalk();
    const audio = new AudioContext();
    previewAudio = audio;
    talking = true;
    try {
      await audio.resume();
      const clip = await audio.decodeAudioData(await file.arrayBuffer());
      if (previewAudio !== audio) return;
      const source = audio.createBufferSource();
      source.buffer = clip;
      const analyser = audio.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser).connect(audio.destination);
      const samples = new Float32Array(analyser.fftSize);
      source.onended = () => { if (previewAudio === audio) stopTalk(); };
      source.start();
      talkTimer = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const frame = analyzeFrame(samples, audio.sampleRate);
        mouthLevel = frame.open;
        previewVowel = frame.vowel;
      }, 22);
    } catch (error) {
      if (previewAudio === audio) {
        stopTalk();
        importStatus = String(error);
      }
    }
  }

  function stopTalk() {
    if (previewAudio) void previewAudio.close().catch(() => {});
    previewAudio = null;
    previewVowel = 0;
    if (talkTimer) clearInterval(talkTimer);
    talkTimer = null;
    talking = false;
    mouthLevel = 0;
  }

  function toggleTalk() {
    if (talking) {
      stopTalk();
      return;
    }
    talking = true;
    const started = performance.now();
    talkTimer = setInterval(() => {
      const now = (performance.now() - started) / 1000;
      const phrase = Math.min(1, Math.max(0, 0.65 + Math.sin(now * 1.69)) * 3);
      mouthLevel = phrase * Math.max(0, 0.37 + 0.29 * Math.sin(now * 12) + 0.21 * Math.sin(now * 21));
      previewVowel = mouthLevel > 0.08 ? Math.sin(now * 5.2) * 0.85 : 0;
    }, 50);
  }

  let previewTimer: ReturnType<typeof setTimeout> | null = null;
  let previewResolvers: Array<() => void> = [];
  let previewBuildToken = 0;
  function rebuildPreview(): Promise<void> {
    return new Promise((resolve) => {
      previewResolvers.push(resolve);
      if (previewTimer) clearTimeout(previewTimer);
      previewTimer = setTimeout(() => {
        previewTimer = null;
        const token = ++previewBuildToken;
        void buildPreview(token).finally(() => {
          const pending = previewResolvers;
          previewResolvers = [];
          for (const done of pending) done();
        });
      }, 150);
    });
  }

  function applyEditorLayout(): boolean {
    if (!project || !canvasRef?.applyLayout) return false;
    try {
      return canvasRef.applyLayout(projectToModel(project, { editor: true }));
    } catch {
      return false;
    }
  }

  function refreshLayerChange(): void {
    if (!applyEditorLayout()) void rebuildPreview();
  }

  function clampPreviewLayer(layer: SowStudioLayer): void {
    if (!project) return;
    layer.w = Math.max(8, Math.min(Math.round(layer.w), project.canvasW));
    layer.h = Math.max(8, Math.min(Math.round(layer.h), project.canvasH));
    layer.x = Math.max(0, Math.min(project.canvasW - layer.w, Math.round(layer.x)));
    layer.y = Math.max(0, Math.min(project.canvasH - layer.h, Math.round(layer.y)));
  }

  function clampAllLayers(p: SowStudioProject): boolean {
    let changed = false;
    for (const layer of p.layers) {
      const w = Math.max(8, Math.min(Math.round(layer.w), p.canvasW));
      const h = Math.max(8, Math.min(Math.round(layer.h), p.canvasH));
      const x = Math.max(0, Math.min(p.canvasW - w, Math.round(layer.x)));
      const y = Math.max(0, Math.min(p.canvasH - h, Math.round(layer.y)));
      if (w !== layer.w || h !== layer.h || x !== layer.x || y !== layer.y) {
        layer.w = w;
        layer.h = h;
        layer.x = x;
        layer.y = y;
        changed = true;
      }
    }
    return changed;
  }

  async function buildPreview(token: number): Promise<void> {
    if (!project || token !== previewBuildToken) return;
    if (!previewFiles) previewStatus = 'loading';
    try {
      if (clampAllLayers(project)) {
        project.layers = [...project.layers];
      }
      await normalizeLayerBounds(project);
      if (token !== previewBuildToken) return;
      refreshSpriteThumbs();
      previewFiles = projectToFiles(project, { editor: true });
      await tick();
    } catch (e) {
      if (token !== previewBuildToken) return;
      previewStatus = 'error';
      importStatus = `${t.sowliveImportFatal}: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  async function reloadPreview(): Promise<void> {
    if (!project) return;
    importStatus = '';
    previewStatus = 'loading';
    await rebuildPreview();
    canvasEpoch += 1;
  }

  const blobSizeCache = new WeakMap<Blob, { w: number; h: number }>();
  async function blobSize(blob: Blob): Promise<{ w: number; h: number }> {
    const cached = blobSizeCache.get(blob);
    if (cached) return cached;
    const bmp = await decodeImage(blob);
    const size = { w: bmp.width, h: bmp.height };
    try { bmp.close(); } catch {}
    blobSizeCache.set(blob, size);
    return size;
  }
  async function resampleBlob(blob: Blob, w: number, h: number): Promise<Blob> {
    const bmp = await decodeImage(blob);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w));
      canvas.height = Math.max(1, Math.round(h));
      const ctx = canvas.getContext('2d');
      if (!ctx) return blob;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      return await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b || blob), 'image/png'));
    } finally {
      try { bmp.close(); } catch {}
    }
  }
  async function normalizeLayerBounds(p: SowStudioProject): Promise<void> {
    for (const layer of p.layers) {
      const w = Math.max(1, Math.round(layer.w));
      const h = Math.max(1, Math.round(layer.h));
      const original = layer.blob;
      let size: { w: number; h: number };
      try { size = await blobSize(original); } catch { continue; }
      if (size.w === w && size.h === h) continue;
      try {
        const next = await resampleBlob(original, w, h);
        if (layer.blob !== original || Math.round(layer.w) !== w || Math.round(layer.h) !== h) continue;
        layer.blob = next;
        blobSizeCache.set(next, { w, h });
      } catch {}
    }
  }

  let lastHistoryPushAt = 0;
  let saveRevision = 0;
  function queueSave() {
    saveRevision++;
    const now = Date.now();
    if (now - lastHistoryPushAt > 250) {
      pushHistory();
      lastHistoryPushAt = now;
    }
    dirty = true;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void saveNow(), 1200);
  }

  function handleStudioKeydown(e: KeyboardEvent): void {
    if(neuralOpen)return;
    if (e.key === 'Escape') canvasOnly = false;
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    const key = e.key.toLowerCase();
    if (key === 's') {
      e.preventDefault();
      void saveNow();
      return;
    }
    if (key !== 'z' && key !== 'y') return;
    e.preventDefault();
    if (key === 'y' || e.shiftKey) redo();
    else undo();
  }

  async function saveNow(notify = false, propagate = false) {
    if (!project) return;
    try {
      const saving = project;
      const revision = ++saveRevision;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = null;
      if (clampAllLayers(saving)) saving.layers = [...saving.layers];
      await normalizeLayerBounds(saving);
      if (revision !== saveRevision || project !== saving) return;
      await saveStudioProject(saving);
      if (revision !== saveRevision || project !== saving) return;
      try { localStorage.setItem('sow_sowlive_last_project', project.id || project.name || ''); } catch {}
      lastHistorySnapshot = plainClone(project);
      lastHistoryPushAt = 0;
      dirty = false;
      await refreshSaved();
      await refreshVersions();
      if (notify) {
        sow_toast(`${t.sowliveProjectSaved}: ${project.name}`, '', 'success');
      }
    } catch (e) {
      const msg = `${t.sowliveSaveFailed}: ${e instanceof Error ? e.message : String(e)}`;
      importStatus = msg;
      if (notify) sow_toast(msg, '', 'error');
      if (propagate) throw e;
    }
  }

  async function confirmReplaceCurrentProject(): Promise<boolean> {
    if (!project) return true;
    const confirmed = await dialogStore.confirm(
      t.sowliveReplaceProject,
      t.sowliveReplaceCurrent,
      t.sowliveReplaceProject,
      undefined,
      true,
    );
    if (!confirmed) return false;
    const current = project;
    try {
      await saveNow(false, true);
      return project === current && !dirty;
    } catch {
      sow_toast(importStatus, '', 'error');
      return false;
    }
  }

  let bonePose = $state<Record<string, number>>({});
  let selectedBoneId = $state('');
  let faceParamOffsets = $state<Record<string, number>>({});
  let ikTargets = $state<Record<string, { x: number; y: number; weight?: number }>>({});
  let poseProjectId = '';
  let defaultsSyncedFor = '';
  $effect(() => {
    const id = project?.id || '';
    if (id !== poseProjectId) {
      poseProjectId = id;
      stopMotion();
      motionLoop = false;
      liveAction = 'none';
      selectedEmotion = 'neutral';
      bonePose = { ...(project?.defaultPose || {}) };
      ikTargets = { ...(project?.defaultIk || {}) };
      faceParamOffsets = {};
      canvasRef?.setBonePose?.(bonePose);
      canvasRef?.setIkTargets?.(ikTargets);
    }
  });
  $effect(() => {
    if (previewStatus !== 'ready') {
      defaultsSyncedFor = '';
      return;
    }
    const id = project?.id || '';
    if (defaultsSyncedFor !== id) {
      defaultsSyncedFor = id;
      canvasRef?.setModelDefaults?.(project?.defaultPose || {}, project?.defaultIk || {});
    }
    canvasRef?.setBonePose?.(bonePose);
    canvasRef?.setIkTargets?.(ikTargets);
  });
  const POSE_PRESETS: Record<string, { bones: Record<string, number>; ik?: Record<string, { x: number; y: number; weight?: number }> }> = {
    idle: { bones: {} },
    wave: {
      bones: { upperarm_R: -52, forearm_R: 38, hand_R: -12, spine: 2 },
      ik: { arm_R: { x: 0.84, y: 0.30, weight: 0.8 } },
    },
    crossed: {
      bones: { upperarm_L: 38, forearm_L: -78, upperarm_R: -38, forearm_R: 78 },
    },
    thinking: {
      bones: { upperarm_R: -30, forearm_R: 72, hand_R: 18, head: -4, neck: 2 },
      ik: { arm_R: { x: 0.62, y: 0.36, weight: 0.7 } },
    },
    hands_on_hips: {
      bones: { upperarm_L: 34, forearm_L: -74, upperarm_R: -34, forearm_R: 74, spine: -2 },
    },
    bow: {
      bones: { spine: 16, neck: -10, head: 4, upperarm_L: 8, upperarm_R: -8 },
    },
    point: {
      bones: { upperarm_R: -64, forearm_R: 8, hand_R: -4, head: -3 },
      ik: { arm_R: { x: 0.88, y: 0.34, weight: 0.9 } },
    },
  };
  function applyPosePreset(id: string): void {
    const preset = POSE_PRESETS[id];
    if (!preset) return;
    stopMotion();
    canvasRef?.setModelDefaults?.({}, {});
    bonePose = { ...preset.bones };
    ikTargets = { ...(preset.ik || {}) };
    canvasRef?.setBonePose?.(bonePose);
    canvasRef?.setIkTargets?.(ikTargets);
  }
  function saveDefaultPose(): void {
    if (!project) return;
    project.defaultPose = { ...bonePose };
    project.defaultIk = { ...ikTargets };
    canvasRef?.setModelDefaults?.(project.defaultPose, project.defaultIk);
    dirty = true;
    queueSave();
  }
  function setBoneAngle(id: string, value: number) {
    const next = { ...bonePose };
    if (Math.abs(value) < 0.01) delete next[id];
    else next[id] = value;
    bonePose = next;
    canvasRef?.setBonePose?.(bonePose);
  }

  function setFaceParam(id: string, value: number) {
    const next = { ...faceParamOffsets };
    const def = SOW_PARAM_DEFAULTS[id] ?? 0;
    const offset = value - def;
    if (Math.abs(offset) < 0.001) delete next[id];
    else next[id] = offset;
    faceParamOffsets = next;
  }

  function resetFaceParams() {
    faceParamOffsets = {};
  }
  function setIkTarget(id: string, axis: 'x' | 'y', value: number) {
    const current = ikTargets[id] || { x: 0.5, y: 0.5, weight: 1 };
    const next = { ...ikTargets, [id]: { ...current, [axis]: Math.max(0, Math.min(1, value)) } };
    ikTargets = next;
    canvasRef?.setIkTargets?.(next);
  }
  function resetBonePose() {
    stopMotion();
    bonePose = { ...(project?.defaultPose || {}) };
    ikTargets = { ...(project?.defaultIk || {}) };
    canvasRef?.setModelDefaults?.(bonePose, ikTargets);
    canvasRef?.clearBonePose?.();
    canvasRef?.clearIkTargets?.();
  }

  const skeletonProfile = $derived<SowSkeletonProfile>(
    project?.skeleton?.profile || (hasBodyRigLayers ? 'halfbody' : 'portrait'),
  );

  const rigTier = $derived(project?.skeleton ? detectRigTier(project.skeleton) : { tier: 0 as const, missing: ['skeleton'], arms: { L: false, R: false } });

  const unboundArmLayers = $derived(
    project
      ? project.layers.filter(
          (l) =>
            l.visible !== false &&
            /^(arm|upperarm|forearm|hand)_/i.test(l.id) &&
            !l.bone &&
            !(l.boneWeights && l.boneWeights.length > 0),
        ).length
      : 0,
  );

  const armSafety = $derived(
    project?.skeleton
      ? detectArmSafety(project.skeleton, project.layers)
      : { L: true, R: true, reasons: [] as string[] },
  );

  const emotionBodyEnabled = $derived(project?.bodyEmotion?.enabled !== false);
  const emotionStyle = $derived(project?.bodyEmotion?.style || 'natural');
  const emotionVariant = $derived(project?.bodyEmotion?.variant || 'A');
  const emotionBodyStrength = $derived(project?.bodyEmotion?.strength ?? 1);
  const emotionGestureDensity = $derived(project?.bodyEmotion?.gestureDensity ?? 0.65);
  const armProfileSource = $derived(project?.bodyEmotion?.profile?.source || 'auto');

  function patchBodyEmotion(patch: SowBodyEmotionConfig): void {
    if (!project) return;
    project.bodyEmotion = { ...(project.bodyEmotion || {}), ...patch };
    project = { ...project };
    dirty = true;
    canvasRef?.setEmotionBodyConfig?.(project.bodyEmotion);
    queueSave();
  }

  function setEmotionBodyEnabled(enabled: boolean): void {
    patchBodyEmotion({ enabled });
  }

  function calibrateArms(): void {
    if (!project) return;
    canvasRef?.setEmotionBodyConfig?.({ ...(project.bodyEmotion || {}), profile: undefined });
    const profile = canvasRef?.getArmProfile?.() as import('../../sowlive/types').SowArmProfile | null;
    if (!profile || (!profile.L.enabled && !profile.R.enabled)) {
      sow_toast(t.sowliveArmCalibrateFailed, '', 'error');
      return;
    }
    patchBodyEmotion({ profile });
    sow_toast(t.sowliveArmCalibrated, '', 'success');
  }

  function resetArmProfile(): void {
    if (!project) return;
    const next = { ...(project.bodyEmotion || {}) };
    delete next.profile;
    project.bodyEmotion = next;
    project = { ...project };
    dirty = true;
    canvasRef?.setEmotionBodyConfig?.(project.bodyEmotion);
    queueSave();
  }

  function adjustArmProfile(key: 'maxRaise' | 'maxSpread' | 'maxElbow', value: number): void {
    if (!project) return;
    const current = project.bodyEmotion?.profile
      ? (JSON.parse(JSON.stringify(project.bodyEmotion.profile)) as import('../../sowlive/types').SowArmProfile)
      : (canvasRef?.getArmProfile?.() as import('../../sowlive/types').SowArmProfile | null);
    if (!current) return;
    current.L[key] = value;
    current.R[key] = value;
    current.source = 'manual';
    patchBodyEmotion({ profile: current });
  }

  const rigTierLabel = $derived(
    !hasBodyRigLayers ? (project?.skeleton ? t.sowliveRigTierPosture : t.sowliveRigTierNone) : rigTier.tier === 3
      ? t.sowliveRigTierBothArms
      : rigTier.tier === 2
        ? t.sowliveRigTierOneArm
        : rigTier.tier === 1
          ? t.sowliveRigTierPosture
          : t.sowliveRigTierNone,
  );

  const visibleSkeletonSlots = $derived.by(() => {
    if (!project) return [];
    if (skeletonProfile === 'portrait') {
      return project.slots.filter((s) => ['neck', 'head_top', 'hip_L', 'hip_R'].includes(s.id));
    }
    return project.slots;
  });

  function setSkeletonProfile(profile: SowSkeletonProfile): void {
    if (!project) return;
    syncSlotsFromAnchors(project.slots, project.anchors, project.canvasW, project.canvasH);
    project.skeleton = ensureSkeletonProfile(project.skeleton, project.canvasW, project.canvasH, project.slots, profile);
    project.slots = [...project.slots];
    dirty = true;
    queueSave();
    refreshLayerChange();
  }

  function moveSlotOnCanvas(id: string, x: number, y: number): void {
    if (!project) return;
    const rx = Math.round(Math.max(0, Math.min(project.canvasW, x)));
    const ry = Math.round(Math.max(0, Math.min(project.canvasH, y)));
    const slot = project.slots.find((s) => s.id === id);
    if (slot && slot.x === rx && slot.y === ry) return;
    if (slot) {
      slot.x = rx;
      slot.y = ry;
    } else {
      project.slots.push({ id, x: rx, y: ry });
    }
    if (project.skeleton) syncBonesFromSlots(project.skeleton, project.slots);
    project.slots = [...project.slots];
    project.skeleton = project.skeleton ? { ...project.skeleton, bones: [...project.skeleton.bones] } : project.skeleton;
    dirty = true;
    queueSave();
    refreshLayerChange();
  }

  function mirrorSkeletonLimbs(sourceSide: 'L' | 'R'): void {
    if (!project) return;
    const centerX = project.anchors.head.cx || project.canvasW / 2;
    if (mirrorLimbSlots(project.slots, sourceSide, centerX) && project.skeleton) {
      syncBonesFromSlots(project.skeleton, project.slots);
    }
    project.slots = [...project.slots];
    project.skeleton = project.skeleton ? { ...project.skeleton, bones: [...project.skeleton.bones] } : project.skeleton;
    dirty = true;
    queueSave();
    refreshLayerChange();
  }

  function syncSkeletonFromAnchors(): void {
    if (!project) return;
    if (syncSlotsFromAnchors(project.slots, project.anchors, project.canvasW, project.canvasH) && project.skeleton) {
      syncBonesFromSlots(project.skeleton, project.slots);
    }
    project.slots = [...project.slots];
    project.skeleton = project.skeleton ? { ...project.skeleton, bones: [...project.skeleton.bones] } : project.skeleton;
    dirty = true;
    queueSave();
    refreshLayerChange();
  }

  function fitSkeletonToLayers(): void {
    if (!project) return;
    syncSlotsFromAnchors(project.slots, project.anchors, project.canvasW, project.canvasH);
    fitArmSlotsFromLayers(project.slots, project.layers);
    if (project.skeleton) syncBonesFromSlots(project.skeleton, project.slots);
    project.slots = [...project.slots];
    project.skeleton = project.skeleton ? { ...project.skeleton, bones: [...project.skeleton.bones] } : project.skeleton;
    dirty = true;
    queueSave();
    refreshLayerChange();
  }

  function flipIkChainBend(chainId: string): void {
    if (!project?.skeleton) return;
    if (toggleIkBend(project.skeleton, chainId)) {
      project.skeleton = { ...project.skeleton, ik: [...(project.skeleton.ik || [])] };
      dirty = true;
      queueSave();
      refreshLayerChange();
    }
  }


  async function addBodySlot() {
    if (!project) return;
    const name = await dialogStore.prompt(t.sowliveAddSlot, t.sowliveSlotName, 'slot');
    if (!name) return;
    const id = name.trim().replace(/[^\w\-]+/g, '_');
    if (!id || project.slots.some((s) => s.id === id)) return;
    project.slots.push({ id, x: Math.round(project.canvasW / 2), y: Math.round(project.canvasH / 2) });
    project.slots = [...project.slots];
    queueSave();
    await rebuildPreview();
  }

  async function refreshSaved() {
    try {
      savedList = await listStudioProjects();
    } catch {
      savedList = [];
    }
  }

  async function refreshVersions() {
    if (!project) {
      versions = [];
      return;
    }
    try {
      versions = await listStudioVersions(project.name || 'Untitled');
    } catch {
      versions = [];
    }
  }

  async function saveVersion() {
    if (!project) return;
    const label = await dialogStore.prompt(
      t.sowliveSaveVersion,
      t.sowliveVersionLabel,
      new Date().toLocaleString(),
    );
    if (label === null) return;
    try {
      await saveNow();
      await createStudioVersion(project, label.trim() || undefined);
      selectedVersion = '';
      await refreshVersions();
      exportMsg = t.sowliveVersionSaved;
      sow_toast(t.sowliveVersionSaved, '', 'success');
    } catch (e) {
      const msg = `${t.sowliveSaveFailed}: ${e instanceof Error ? e.message : String(e)}`;
      importStatus = msg;
      sow_toast(msg, '', 'error');
    }
  }

  async function restoreVersion(id: string) {
    if (!id) return;
    const ok = await dialogStore.confirm(
      t.sowliveRestoreVersion,
      t.sowliveReplaceCurrent,
      t.sowliveRestoreVersion,
    );
    if (!ok) return;
    const snapshot = await loadStudioVersion(id);
    if (!snapshot) return;
    pushHistory();
    ensureMouthAnchor(snapshot.anchors);
    ensureBrowPupilAnchors(snapshot.anchors);
    ensureEyeContours(snapshot.anchors);
    ensureMouthLine(snapshot.anchors);
    await migrateEyePatch(snapshot);
    await migrateIrisPatch(snapshot);
    clampAllLayers(snapshot);
    project = snapshot;
    ensureMouthAnchor(project.anchors);
    ensureBrowPupilAnchors(project.anchors);
    ensureEyeContours(project.anchors);
    ensureMouthLine(project.anchors);
    selectedSaved = project.id || '';
    selectedVersion = '';
    await rebuildPreview();
    await saveNow();
    exportMsg = t.sowliveVersionRestored;
  }

  async function removeVersion(id: string, label: string) {
    const ok = await dialogStore.confirm(
      t.sowliveDeleteVersion,
      label || t.sowliveVersions,
      t.sowliveDeleteVersion,
    );
    if (!ok) return;
    await deleteStudioVersion(id);
    if (selectedVersion === id) selectedVersion = '';
    await refreshVersions();
  }

  async function loadSaved(idOrName: string) {
    stopTalk();
    stopMotion();
    if (!idOrName) return;
    try {
      let p = await loadStudioProject(idOrName);
      let resolvedId = idOrName;
      if (!p) {
        p = await loadStudioProjectByName(idOrName);
        if (p) resolvedId = p.id;
      }
      if (!p) {
        try {
          if (localStorage.getItem('sow_sowlive_last_project') === idOrName) {
            localStorage.removeItem('sow_sowlive_last_project');
          }
        } catch {}
        selectedSaved = '';
        return;
      }
      selectedSaved = resolvedId;
      ensureMouthAnchor(p.anchors);
      ensureBrowPupilAnchors(p.anchors);
      ensureEyeContours(p.anchors);
      ensureMouthLine(p.anchors);
      await migrateEyePatch(p);
      await migrateIrisPatch(p);
      clampAllLayers(p);
      portraitGuide = 0;
      project = p;
      selectedVersion = '';
      dirty = false;
      try { localStorage.setItem('sow_sowlive_last_project', resolvedId); } catch {}
      undoStack = [];
      redoStack = [];
      lastHistorySnapshot = plainClone(p);
      void refreshVersions();
      ensureMouthAnchor(project.anchors);
      ensureBrowPupilAnchors(project.anchors);
      ensureEyeContours(project.anchors);
      ensureMouthLine(project.anchors);
      portraitBmp?.close?.();
      portraitBmp = null;
      
      portraitBmp = await editorPortrait(p);
      if (!p.autoRig && project.anchors) {
        portraitAnalysis = analysisFromAnchors(project.anchors, project.canvasW || 512, project.canvasH || 768);
      } else {
        portraitAnalysis = p.autoRig
          ? {
              headBox: p.autoRig.headBox,
              eyeBoxes: p.autoRig.eyeBoxes || [
                [0, 0, 1, 1],
                [0, 0, 1, 1],
              ],
              mouthBox: p.autoRig.mouthBox || [0, 0, 1, 1],
              confidence: p.autoRig.confidence,
              source: p.autoRig.source,
              eyeContours: project.anchors.eyeContours
                ? [
                    {
                      opening: project.anchors.eyeContours[0].opening.map((pt) => [...pt] as [number, number]),
                      roi: project.anchors.eyeContours[0].roi.map((pt) => [...pt] as [number, number]),
                    },
                    {
                      opening: project.anchors.eyeContours[1].opening.map((pt) => [...pt] as [number, number]),
                      roi: project.anchors.eyeContours[1].roi.map((pt) => [...pt] as [number, number]),
                    },
                  ]
                : undefined,
              mouthLine: project.anchors.mouthLine ? { ...project.anchors.mouthLine } : undefined,
            }
          : null;
      }
      selectedEmotion = 'neutral';
      liveAction = 'none';
      tab = 'layers';
      await rebuildPreview();
      importStatus = '';
    } catch (e) {
      importStatus = e instanceof Error ? e.message : String(e);
    }
  }

  async function saveBlobToHub(blob: Blob, name: string, sub = 'assets/emotions/sowlive') {
    if (isTauri()) {
      const root = await getAppRootDir();
      await saveBinaryFile(`${root.replace(/[/\\]+$/, '')}/${sub}/${name}`, new Uint8Array(await blob.arrayBuffer()));
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  function downloadLocalBlob(blob: Blob, name: string) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  async function saveExportBlob(
    blob: Blob,
    filename: string,
    title: string,
    filterName: string,
    extensions: string[],
  ): Promise<boolean> {
    if (!isTauri()) {
      downloadLocalBlob(blob, filename);
      return true;
    }
    const savePath = await pickSavePath({
      title,
      defaultPath: filename,
      filters: [{ name: filterName, extensions }],
    });
    if (!savePath) return false;
    await saveBinaryFile(savePath, new Uint8Array(await blob.arrayBuffer()));
    return true;
  }

  async function exportEditMasksPsd() {
    if (!portraitAnalysis || !project) return;
    const baseBmp = (await sourceBitmap()) ?? portraitBmp;
    if (!baseBmp) return;
    exportMsg = t.sowliveExportingMasks;
    await tick();
    await new Promise((r) => setTimeout(r, 20));

    try {
      const { eyesMask, mouthMask } = await generateVariantEditMasks(baseBmp, portraitAnalysis);
      const w = baseBmp.width;
      const h = baseBmp.height;
      const manifest = buildSowPsdManifest(project, 'face-masks', [w, h]);
      const manifestJson = serializeSowPsdManifest(manifest);
      const manifestName = `${(project.name || 'character').replace(/[^\w\-]+/g, '_')}_masks_template.sowtemplate.json`;

      const baseCanvas = document.createElement('canvas');
      baseCanvas.width = w;
      baseCanvas.height = h;
      const baseCtx = baseCanvas.getContext('2d');
      if (!baseCtx) throw new Error('2D context unavailable');
      baseCtx.drawImage(baseBmp, 0, 0);
      const baseData = baseCtx.getImageData(0, 0, w, h).data;

      const eyesBmp = await decodeImage(eyesMask);
      const eyesCanvas = document.createElement('canvas');
      eyesCanvas.width = w;
      eyesCanvas.height = h;
      const eyesCtx = eyesCanvas.getContext('2d');
      if (!eyesCtx) throw new Error('2D context unavailable');
      eyesCtx.drawImage(eyesBmp, 0, 0);
      const eyesData = eyesCtx.getImageData(0, 0, w, h).data;
      eyesBmp.close();

      const mouthBmp = await decodeImage(mouthMask);
      const mouthCanvas = document.createElement('canvas');
      mouthCanvas.width = w;
      mouthCanvas.height = h;
      const mouthCtx = mouthCanvas.getContext('2d');
      if (!mouthCtx) throw new Error('2D context unavailable');
      mouthCtx.drawImage(mouthBmp, 0, 0);
      const mouthData = mouthCtx.getImageData(0, 0, w, h).data;
      mouthBmp.close();

      const blankData = new Uint8ClampedArray(w * h * 4);

      const masksData = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < masksData.length; i += 4) {
        const useMouth = (mouthData[i + 3] || 0) > (eyesData[i + 3] || 0);
        const src = useMouth ? mouthData : eyesData;
        masksData[i] = src[i] || 0;
        masksData[i + 1] = src[i + 1] || 0;
        masksData[i + 2] = src[i + 2] || 0;
        masksData[i + 3] = src[i + 3] || 0;
      }

      const eyesGuide = renderEyesGuideData(w, h, portraitAnalysis.eyeContours, portraitAnalysis.eyeBoxes);
      const mouthCut = (portraitAnalysis.mouthCutW || portraitAnalysis.mouthCutH) ? { w: portraitAnalysis.mouthCutW, h: portraitAnalysis.mouthCutH } : undefined;
      const mouthCenter: [number, number] | undefined = portraitAnalysis.mouthLine
        ? [portraitAnalysis.mouthLine.cx, portraitAnalysis.mouthLine.cy]
        : portraitAnalysis.mouthBox
          ? [portraitAnalysis.mouthBox[0] + portraitAnalysis.mouthBox[2] / 2, portraitAnalysis.mouthBox[1] + portraitAnalysis.mouthBox[3] / 2]
          : undefined;
      const mouthGuide = renderMouthGuideData(w, h, portraitAnalysis.mouthLine, mouthCut, mouthCenter);

      const psdBytes = buildLayeredPsd(w, h, [
        { name: 'Base', width: w, height: h, rgba: baseData },
        { name: '#ART/eye_L/closed', width: w, height: h, rgba: blankData },
        { name: '#ART/eye_L/smile', width: w, height: h, rgba: blankData },
        { name: '#ART/eye_L/half', width: w, height: h, rgba: blankData },
        { name: '#ART/eye_R/closed', width: w, height: h, rgba: blankData },
        { name: '#ART/eye_R/smile', width: w, height: h, rgba: blankData },
        { name: '#ART/eye_R/half', width: w, height: h, rgba: blankData },
        { name: '#ART/mouth/i', width: w, height: h, rgba: blankData },
        { name: '#ART/mouth/o', width: w, height: h, rgba: blankData },
        { name: '#ART/mouth/a', width: w, height: h, rgba: blankData },
        { name: '#GUIDE/eyes', width: w, height: h, rgba: eyesGuide },
        { name: '#GUIDE/mouth', width: w, height: h, rgba: mouthGuide },
        { name: '#GUIDE/masks', width: w, height: h, rgba: masksData },
        { name: '#GUIDE/anchors', width: w, height: h, rgba: renderPsdGuidesData(w, h, manifest.guides) },
      ]);

      const psdBlob = new Blob([psdBytes.buffer as ArrayBuffer], { type: 'image/vnd.adobe.photoshop' });
      const filename = `${(project?.name || 'character').replace(/[^\w\-]+/g, '_')}_masks_template.psd`;

      let saved = false;
      if (isTauri()) {
        try {
          const savePath = await pickSavePath({
            title: t.sowliveExportMasksPsd,
            defaultPath: filename,
            filters: [{ name: 'Photoshop Document (*.psd)', extensions: ['psd'] }],
          });
          if (savePath) {
            await saveBinaryFile(savePath, psdBytes);
            await saveBinaryFile(
              savePath.replace(/\.psd$/i, '') + '.sowtemplate.json',
              new TextEncoder().encode(manifestJson),
            );
            exportMsg = `${t.sowliveMasksExported}: ${savePath}`;
            saved = true;
          } else {
            exportMsg = '';
            return;
          }
        } catch (err) {
          console.warn('[SoWLive] pickSavePath failed, falling back to download:', err);
        }
      }
      if (!saved) {
        downloadLocalBlob(psdBlob, filename);
        downloadLocalBlob(new Blob([manifestJson], { type: 'application/json' }), manifestName);
        exportMsg = `${t.sowliveMasksExported}: ${filename}`;
      }
    } catch (e) {
      exportMsg = e instanceof Error ? e.message : String(e);
    } finally {
      if (baseBmp !== portraitBmp) {
        try {
          baseBmp.close();
        } catch {}
      }
    }
  }

  async function exportEditMasksPng() {
    if (!portraitAnalysis) return;
    const baseBmp = (await sourceBitmap()) ?? portraitBmp;
    if (!baseBmp) return;
    exportMsg = t.sowliveExportingMasks;
    await tick();
    await new Promise((r) => setTimeout(r, 20));

    try {
      const { eyesMask, mouthMask } = await generateVariantEditMasks(baseBmp, portraitAnalysis);

      let saved = false;
      if (isTauri()) {
        try {
          const targetDir = await pickDirectory({
            title: t.sowliveSelectMaskFolder,
          });
          if (targetDir) {
            const cleanDir = (Array.isArray(targetDir) ? targetDir[0] : targetDir).replace(/[/\\]+$/, '');
            const eyesBuf = new Uint8Array(await eyesMask.arrayBuffer());
            const mouthBuf = new Uint8Array(await mouthMask.arrayBuffer());
            await saveBinaryFile(`${cleanDir}/eyes_edit_mask.png`, eyesBuf);
            await saveBinaryFile(`${cleanDir}/mouth_edit_mask.png`, mouthBuf);
            exportMsg = `${t.sowliveMasksExported}: ${cleanDir}`;
            saved = true;
          } else {
            exportMsg = '';
            return;
          }
        } catch (err) {
          console.warn('[SoWLive] pickDirectory failed, falling back to download:', err);
        }
      }
      if (!saved) {
        downloadLocalBlob(eyesMask, 'eyes_edit_mask.png');
        downloadLocalBlob(mouthMask, 'mouth_edit_mask.png');
        exportMsg = t.sowliveMasksExported;
      }
    } catch (e) {
      exportMsg = e instanceof Error ? e.message : String(e);
    } finally {
      if (baseBmp !== portraitBmp) {
        try {
          baseBmp.close();
        } catch {}
      }
    }
  }

  async function exportEditMasks(format: 'psd' | 'png' = 'psd') {
    if (format === 'psd') {
      await exportEditMasksPsd();
    } else {
      await exportEditMasksPng();
    }
  }

  function upsertLayerBlob(id: string, blob: Blob, fallback?: Partial<SowStudioLayer>) {
    if (!project) return;
    const existing = project.layers.find((l) => l.id === id);
    if (existing) {
      existing.blob = blob;
      if (fallback) {
        const { id: _id, blob: _blob, ...patch } = fallback as any;
        Object.assign(existing, patch);
      }
    } else if (fallback) {
      project.layers.push({
        id,
        blob,
        x: fallback.x ?? 0,
        y: fallback.y ?? 0,
        w: fallback.w ?? 32,
        h: fallback.h ?? 32,
        group: fallback.group ?? 'head',
        visible: fallback.visible ?? false,
        ...fallback,
      });
    }
  }

  async function onAddLayerPicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const explicitSlot = pendingUploadSlot;
    pendingUploadSlot = null;
    if (!file || !project) return;
    const name = file.name || 'layer';
    if (explicitSlot) {
      const cropped = await cropBlobTransparent(file);
      const taken = new Set(project.layers.map((l) => l.id));
      const id = slugId(explicitSlot !== 'custom' ? explicitSlot : name.replace(/\.[^.]+$/, ''), taken);
      pushHistory();
      const newLayer: SowStudioLayer = {
        id,
        blob: cropped.blob,
        x: cropped.cropX,
        y: cropped.cropY,
        w: cropped.cropW,
        h: cropped.cropH,
        group: 'head',
        origin: 'custom',
        visible: true,
        blend: 'normal',
        opacity: 1,
        depth: 0,
        weight: 1,
        mask: '',
        maskInvert: false,
      };
      applySlotToLayer(newLayer, explicitSlot, project.layers);
      project.layers.push(newLayer);
      ensurePhysicsChainForSlot(newLayer, explicitSlot);
      if (newLayer.role === 'iris_L' || newLayer.role === 'iris_R') {
        ensureIrisMasks(project);
        await repairProjectIrisFrames(project);
      }
      project.layers = [...project.layers];
      selectedLayerId = id;
      tab = 'layers';
      await rebuildPreview();
      queueSave();
      importStatus = `${t.sowliveAddLayer}: ${name}`;
      return;
    }
    const part = bodyPartFromName(name);
    if (part) {
      await applyBodyPartFile(file, part);
      importStatus = `${t.sowliveAddLayer}: ${name}`;
      return;
    }
    const cropped = await cropBlobTransparent(file);
    const role = resolveRoleFromName(name);
    const spec = roleSpec(role);
    const group = spec?.defaultGroup ?? resolveGroupFromName(name);
    const taken = new Set(project.layers.map((l) => l.id));
    const id = slugId(name.replace(/\.[^.]+$/, ''), taken);
    const mask = spec?.masksEye ? defaultMaskForRole(role, project.layers.map((l) => l.id)) || '' : '';
    pushHistory();
    upsertLayerBlob(id, cropped.blob, {
      x: cropped.cropX,
      y: cropped.cropY,
      w: cropped.cropW,
      h: cropped.cropH,
      group,
      role,
      origin: 'custom',
      visible: true,
      blend: 'normal',
      opacity: 1,
      depth: 0,
      zMode: spec?.defaultZMode,
      zOffset: spec?.defaultZOffset,
      weight: 1,
      bone: role && (role.startsWith('iris') || role.startsWith('brow') || role.startsWith('eye') || role === 'mouth') ? 'head' : undefined,
      mask,
      maskInvert: false,
    });
    project.layers = [...project.layers];
    selectedLayerId = id;
    tab = 'layers';
    if (role === 'iris_L' || role === 'iris_R') {
      ensureIrisMasks(project);
      await repairProjectIrisFrames(project);
      project.layers = [...project.layers];
    }
    await rebuildPreview();
    queueSave();
    importStatus = `${t.sowliveAddLayer}: ${name}`;
  }


  async function applyBodyPartFile(
    file: Blob,
    part: 'torso' | 'shoulder_L' | 'shoulder_R' | 'upperarm_L' | 'upperarm_R' | 'forearm_L' | 'forearm_R' | 'hand_L' | 'hand_R' | 'head',
    atX = 0,
    atY = 0,
  ) {
    if (!project) return;
    const cropped = await cropBlobTransparent(file);
    const bone =
      part === 'torso'
        ? 'spine'
        : part === 'head'
          ? 'head'
          : part.replace(/_(L|R)$/, '_$1');
    const fallback: Partial<SowStudioLayer> = {
      x: atX + cropped.cropX,
      y: atY + cropped.cropY,
      w: cropped.cropW,
      h: cropped.cropH,
      group: part === 'head' ? 'head' : 'body',
      origin: 'custom',
      visible: true,
      blend: 'normal',
      opacity: 1,
      depth: 0,
      zMode: 'behind_face',
      weight: 1,
      bone,
      mask: '',
      maskInvert: false,
    };
    upsertLayerBlob(part === 'torso' ? 'torso' : part, cropped.blob, fallback);
    project.layers = [...project.layers];
    project.framing = 'bust';
    queueSave();
    refreshLayerChange();
  }

  async function applyEyeVariantFile(file: Blob | File, state: SowEyeStateId, side: 'L' | 'R' | 'both') {
    if (!project || !portraitAnalysis) return;
    
    const baseBmp = (await sourceBitmap()) ?? portraitBmp;
    if (!baseBmp) return;
    try {
      const results = await cutEyeVariantFromBlob(file, baseBmp, portraitAnalysis, state, side, {
        preserveUserPixels: project.useSkinPatch === false,
      });
      for (const r of results) {
        const baseId = `eye_${r.side}`;
        const layerId = state === 'open' ? baseId : `${baseId}_${state}`;
        upsertLayerBlob(layerId, r.blob, {
          x: r.x,
          y: r.y,
          w: r.w,
          h: r.h,
          visible: state === 'open',
          role: r.side === 'L' ? 'eye_L' : 'eye_R',
          origin: 'custom',
        });
      }
      if (state !== 'closed' && state !== 'smile') {
        await cleanIrisBaseAndSurprise(project);
      }
      project.layers = [...project.layers];
      await rebuildPreview();
      queueSave();
      importStatus = `${t.sowliveVariantApplied}: ${eyeStateLabel(state)} (${sideLabel(side)})`;
    } finally {
      if (baseBmp !== portraitBmp) {
        try {
          baseBmp.close();
        } catch {}
      }
    }
  }

  async function cleanEyeFrameVariants(
    p: SowStudioProject,
    eye: SowStudioLayer,
    meta?: SowIrisMeta,
  ): Promise<number> {
    let changed = 0;
    const frames = eye.frames || [];
    for (let i = 0; i < frames.length; i++) {
      const framePath = frames[i];
      const parsed = parseVariantName(framePath);
      const state = String(eye.visemes?.[i] || (parsed?.kind === 'eye' ? parsed.state : '')).toLowerCase();
      if (state !== 'surprise') continue;
      const frameId = framePath.replace(/^textures\//, '').replace(/\.(png|webp|jpe?g)$/i, '');
      if (!frameId || frameId === eye.id) continue;
      const frameLayer = p.layers.find((l) => l.id === frameId);
      if (!frameLayer || frameLayer.origin === 'custom') continue;
      const cleaned = await cleanIrisFromEye(frameLayer.blob, {
        cx: meta?.cx ?? 0.5,
        cy: meta?.cy ?? 0.5,
        radius: meta?.radius ?? 0.3,
      });
      if (cleaned) {
        frameLayer.blob = cleaned;
        changed++;
      }
    }
    return changed;
  }

  async function rebuildEyeStatesWithoutIris(
    p: SowStudioProject,
    side: 'L' | 'R',
    eye: SowStudioLayer,
    cleaned: Blob,
    analysisOverride?: PortraitAnalysis | null,
  ): Promise<boolean> {
    const analysis = analysisOverride ?? portraitAnalysis;
    if (!p.source || !analysis) return false;
    if (eye.origin === 'custom' || !p.autoRig) return false;
    let sourceBmp: ImageBitmap | null = null;
    let cleanBmp: ImageBitmap | null = null;
    let editedBmp: ImageBitmap | null = null;
    try {
      sourceBmp = await decodeImage(p.source);
      cleanBmp = await decodeImage(cleaned);
      const canvas = document.createElement('canvas');
      canvas.width = sourceBmp.width;
      canvas.height = sourceBmp.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(sourceBmp, 0, 0);
      ctx.drawImage(cleanBmp, eye.x, eye.y, eye.w, eye.h);
      editedBmp = await createImageBitmap(canvas);
      const result = await buildSingleEyeFrames(editedBmp, analysis, side);
      if (!result) return false;

      eye.blob = result.frames.open;
      for (let i = 0; i < (eye.frames?.length || 0); i++) {
        const framePath = eye.frames![i];
        const parsed = parseVariantName(framePath);
        const state = String(eye.visemes?.[i] || (parsed?.kind === 'eye' ? parsed.state : '')).toLowerCase();
        if (state !== 'surprise') continue;
        const frameId = framePath.replace(/^textures\//, '').replace(/\.(png|webp|jpe?g)$/i, '');
        if (!frameId || frameId === eye.id) continue;
        const frameLayer = p.layers.find((l) => l.id === frameId);
        if (frameLayer && frameLayer.origin !== 'custom') frameLayer.blob = result.frames.surprise;
      }
      p.layers = [...p.layers];
      return true;
    } catch {
      return false;
    } finally {
      try {
        sourceBmp?.close();
      } catch {}
      try {
        cleanBmp?.close();
      } catch {}
      try {
        editedBmp?.close();
      } catch {}
    }
  }

  async function splitIrisSide(side: 'L' | 'R'): Promise<boolean> {
    if (!project) return false;
    const eye = project.layers.find((l) => l.id === `eye_${side}`);
    if (!eye || project.layers.some((l) => l.id === `iris_${side}`)) return false;
    const idx = side === 'L' ? 0 : 1;
    const eyeBox = project.anchors.eyes?.[idx];
    if (eyeBoxLooksClosed(eyeBox)) return false;
    if (eye.w > 0 && eye.h > 0 && eye.h / eye.w < 0.22) return false;
    const pp = project.anchors.pupils?.[idx];
    let cx = 0.5;
    let cy = 0.5;
    if (pp && eye.w > 0 && eye.h > 0) {
      const relX = (pp[0] - eye.x) / eye.w;
      const relY = (pp[1] - eye.y) / eye.h;
      if (relX >= 0.12 && relX <= 0.88 && relY >= 0.12 && relY <= 0.88) {
        cx = relX;
        cy = relY;
      }
    }
    const rr = project.anchors.irisR?.[idx];
    const minDim = Math.max(1, Math.min(eye.w, eye.h));
    let radius = 0.3;
    if (rr && rr > 0) {
      const rel = rr / minDim;
      if (rel >= 0.06 && rel <= 0.5) radius = rel;
    }
    const extracted = await extractIrisFromEye(eye.blob, {
      cx: Math.max(0, Math.min(1, cx)),
      cy: Math.max(0, Math.min(1, cy)),
      radius,
    });
    if (!extracted) return false;
    const rebuilt = await rebuildEyeStatesWithoutIris(project, side, eye, extracted.cleanedBlob);
    if (!rebuilt) {
      eye.blob = extracted.cleanedBlob;
      await cleanEyeFrameVariants(project, eye, extracted.iris);
    }
    project.irisPatchVersion = 2;
    upsertLayerBlob(`iris_${side}`, extracted.irisBlob, {
      x: eye.x,
      y: eye.y,
      w: eye.w,
      h: eye.h,
      group: 'head',
      role: side === 'L' ? 'iris_L' : 'iris_R',
      origin: 'auto',
      visible: true,
      blend: 'normal',
      opacity: 1,
      depth: 0,
      zMode: 'above_face',
      zOffset: 3,
      weight: 1,
      bone: 'head',
      mask: eye.id,
      maskInvert: false,
      iris: extracted.iris,
    });
    return true;
  }

  async function autoSplitIris(): Promise<number> {
    if (!project) return 0;
    const before = project.layers.length;
    let changed = 0;
    if (await splitIrisSide('L')) changed++;
    if (await splitIrisSide('R')) changed++;
    if (changed > 0) {
      project.layers = [...project.layers];
      refreshSpriteThumbs();
      refreshLayerChange();
      queueSave();
      importStatus = `${t.sowliveSplitIris}: ${changed} / 2`;
      if (project.layers.length !== before) await rebuildPreview();
    }
    return changed;
  }

  async function autoSplitBrows(): Promise<number> {
    if (!project) return 0;
    const base = project.layers.find((l) => l.id === 'portrait' || l.id === 'base');
    if (!base) return 0;
    let changed = 0;
    for (const side of ['L', 'R'] as const) {
      const id = `brow_${side}`;
      if (project.layers.some((l) => l.id === id)) continue;
      const index = side === 'L' ? 0 : 1;
      const box = project.anchors.eyes[index];
      const extracted = await extractBrowFromBase(base.blob, box, project.canvasW, project.canvasH);
      if (!extracted) continue;
      base.blob = extracted.cleanedBlob;
      upsertLayerBlob(id, extracted.browBlob, {
        x: extracted.box.x,
        y: extracted.box.y,
        w: extracted.box.w,
        h: extracted.box.h,
        group: 'head',
        role: side === 'L' ? 'brow_L' : 'brow_R',
        origin: 'auto',
        visible: true,
        blend: 'normal',
        opacity: 1,
        depth: 0,
        zMode: 'above_face',
        zOffset: 2,
        weight: 1,
        bone: 'head',
        mask: '',
        maskInvert: false,
      });
      changed++;
    }
    if (changed > 0) {
      project.layers = [...project.layers];
      refreshSpriteThumbs();
      refreshLayerChange();
      queueSave();
      importStatus = `${t.sowliveSplitBrows}: ${changed} / 2`;
      await rebuildPreview();
    }
    return changed;
  }


  async function applyMouthVariantFile(file: Blob | File, state: SowMouthStateId) {
    if (!project || !portraitAnalysis) return;
    
    const baseBmp = (await sourceBitmap()) ?? portraitBmp;
    if (!baseBmp) return;
    try {
      const res = await cutMouthVariantFromBlob(file, baseBmp, portraitAnalysis, state, {
        preserveUserPixels: project.useSkinPatch === false,
      });
      if (!res) return;
      const layerId = state === 'closed' ? 'mouth' : `mouth_${state}`;
      upsertLayerBlob(layerId, res.blob, {
        x: res.x,
        y: res.y,
        w: res.w,
        h: res.h,
        visible: state === 'closed',
        role: 'mouth',
        origin: 'custom',
      });
      project.layers = [...project.layers];
      await rebuildPreview();
      queueSave();
      importStatus = `${t.sowliveVariantApplied}: ${mouthStateLabel(state)}`;
    } finally {
      if (baseBmp !== portraitBmp) {
        try {
          baseBmp.close();
        } catch {}
      }
    }
  }

  async function resetSpriteToAuto(...ids: string[]) {
    if (!project) return;
    const layers = project.layers.filter(layer => ids.includes(layer.id) && layer.origin === 'custom');
    if (!layers.length) return;
    for (const layer of layers) layer.origin = 'auto';
    await rebuildSpritesFromRig();
    importStatus = `${t.sowliveResetToAuto}: ${layers.map(l => l.id).join(', ')}`;
  }

  async function toggleSkinPatch() {
    if (!project) return;
    project.useSkinPatch = project.useSkinPatch === false ? true : false;
    await refreshBaseFromRig();
    await rebuildPreview();
    queueSave();
  }

  async function newProject() {
    if (!(await confirmReplaceCurrentProject())) return;
    const name = await uniqueProjectName(t.sowliveStudioNewName);
    const fresh = createProject(name, '', 512, 768);
    const blank = document.createElement('canvas');
    blank.width = 512;
    blank.height = 768;
    const blankBlob = await new Promise<Blob | null>((resolve) => blank.toBlob((b) => resolve(b), 'image/png'));
    if (blankBlob) {
      fresh.layers.push({
        id: 'portrait',
        blob: blankBlob,
        w: 512,
        h: 768,
        x: 0,
        y: 0,
        group: 'body',
        visible: true,
        origin: 'custom',
      });
    }
    project = fresh;
    selectedSaved = fresh.id;
    selectedVersion = '';
    undoStack = [];
    redoStack = [];
    lastHistorySnapshot = plainClone(fresh);
    portraitBmp?.close?.();
    portraitBmp = null;
    portraitAnalysis = null;
    previewFiles = null;
    previewStatus = 'idle';
    dirty = false;
    selectedEmotion = 'neutral';
    liveAction = 'none';
    tab = 'layers';
    await rebuildPreview();
    await saveNow();
    importStatus = `${t.sowliveProjectSaved}: ${name}`;
  }

  async function duplicateProject() {
    if (!project) return;
    const clone: SowStudioProject = plainClone(project);
    clone.id = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    clone.name = await uniqueProjectName(`${project.name} (${t.sowliveCopySuffix})`);
    if (project.source) clone.source = project.source;
    await saveStudioProject(clone);
    await refreshSaved();
    await loadSaved(clone.id);
    importStatus = `${t.sowliveProjectDuplicated}: ${clone.name}`;
    sow_toast(importStatus, '', 'success');
  }

  async function onReplaceBasePicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !project) return;
    const confirmed = await dialogStore.confirm(
      t.sowliveReplaceBase,
      t.sowliveReplaceBaseConfirm,
      t.sowliveReplaceBase,
      undefined,
      true,
    );
    if (!confirmed) return;
    await saveNow();
    try {
      const newBmp = await decodeImage(file);
      const oldW = project.canvasW || newBmp.width;
      const oldH = project.canvasH || newBmp.height;
      const sx = newBmp.width / oldW;
      const sy = newBmp.height / oldH;
      project.canvasW = newBmp.width;
      project.canvasH = newBmp.height;
      project.source = file;
      portraitBmp?.close?.();
      portraitBmp = newBmp;
      if (Math.abs(sx - 1) > 1e-4 || Math.abs(sy - 1) > 1e-4) {
        scaleAnchors(project.anchors, sx, sy);
        for (const l of project.layers) {
          l.x = Math.round(l.x * sx);
          l.y = Math.round(l.y * sy);
          l.w = Math.round(l.w * sx);
          l.h = Math.round(l.h * sy);
        }
        if (project.slots) {
          for (const s of project.slots) {
            s.x = Math.round(s.x * sx);
            s.y = Math.round(s.y * sy);
          }
        }
        if (project.physics?.chains) {
          for (const c of project.physics.chains) {
            if (c.pin) {
              c.pin = [Math.round(c.pin[0] * sx), Math.round(c.pin[1] * sy)];
            }
            if (c.points) {
              c.points = c.points.map(([px, py]) => [Math.round(px * sx), Math.round(py * sy)]);
            }
          }
        }
        if (project.skeleton) syncBonesFromSlots(project.skeleton, project.slots || []);
      }
      await rebuildSpritesFromRig();
      importStatus = t.sowliveReplaceBase;
      sow_toast(t.sowliveReplaceBase, '', 'success');
    } catch (err) {
      const msg = `${t.sowliveImportFatal}: ${err instanceof Error ? err.message : String(err)}`;
      importStatus = msg;
      sow_toast(msg, '', 'error');
    }
  }

  async function exportAnchorsPresetJson() {
    if (!project) return;
    const jsonStr = exportAnchorsPreset(project.anchors, project.canvasW, project.canvasH);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const filename = `${project.name || 'avatar'}_anchors.json`;
    if (!(await saveExportBlob(blob, filename, t.sowliveExportAnchors, 'SoW Live Anchors (*.json)', ['json']))) return;
    exportMsg = t.sowliveAnchorsExported;
    sow_toast(t.sowliveAnchorsExported, '', 'success');
  }

  async function onImportAnchorsPicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !project) return;
    try {
      const text = await file.text();
      project.anchors = importAnchorsPreset(text, project.canvasW, project.canvasH);
      ensureMouthAnchor(project.anchors);
      ensureBrowPupilAnchors(project.anchors);
      project.isManualRig = true;
      await rebuildSpritesFromRig();
      importStatus = t.sowliveAnchorsImported;
      sow_toast(t.sowliveAnchorsImported, '', 'success');
    } catch (err) {
      const msg = `${t.sowliveImportFatal}: ${err instanceof Error ? err.message : String(err)}`;
      importStatus = msg;
      sow_toast(msg, '', 'error');
    }
  }

  function toggleEyePreview(stId: SowEyeStateId) {
    if (previewFrozenEyeState === stId) {
      previewFrozenEyeState = null;
      canvasRef?.setForcedEyeState?.(null);
    } else {
      previewFrozenEyeState = stId;
      canvasRef?.setForcedEyeState?.(stId);
    }
  }

  function toggleMouthPreview(stId: SowMouthStateId) {
    if (previewFrozenMouthState === stId) {
      previewFrozenMouthState = null;
      canvasRef?.setForcedMouthState?.(null);
    } else {
      previewFrozenMouthState = stId;
      canvasRef?.setForcedMouthState?.(stId);
    }
  }

  async function onAccessoryPicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !project) return;
    try {
      const bmp = await decodeImage(file);
      const id = `acc_${Date.now()}`;
      const cx = project.anchors.head.cx;
      const cy = project.anchors.head.cy;
      const x = Math.round(cx - bmp.width / 2);
      const y = Math.round(cy - bmp.height / 2);
      project.layers.push({
        id,
        blob: file,
        x,
        y,
        w: bmp.width,
        h: bmp.height,
        group: 'hair_front',
        role: 'accessory',
        visible: true,
        blend: 'normal',
        opacity: 1,
        depth: 0,
        zMode: 'above_hair',
        weight: 1,
        mask: '',
        maskInvert: false,
        origin: 'custom',
      });
      project.physics = project.physics || { chains: [] };
      project.physics.chains = project.physics.chains || [];
      const pinX = x + bmp.width / 2;
      const pinY = y;
      project.physics.chains.push({
        id,
        target: id,
        pin: [pinX, pinY],
        points: [
          [pinX, pinY],
          [pinX, pinY + bmp.height * 0.5],
          [pinX, pinY + bmp.height],
        ],
        stiffness: 0.12,
        damping: 0.85,
        drive: 0.25,
        limit: 45,
      });
      bmp.close();
      project.layers = [...project.layers];
      await rebuildPreview();
      queueSave();
      importStatus = `${t.sowliveAddAccessory}: ${file.name}`;
    } catch (err) {
      importStatus = `${t.sowliveImportFatal}: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  function removeAccessory(id: string) {
    if (!project) return;
    project.layers = project.layers.filter((l) => l.id !== id);
    if (project.physics?.chains) {
      project.physics.chains = project.physics.chains.filter((c: SowPhysicsChain) => c.target !== id && c.id !== id);
    }
    project.layers = [...project.layers];
    void rebuildPreview();
    queueSave();
  }

  function promptEmotionEffect(slot: 'blush' | 'tears' | 'sweat' | 'shadow') {
    emotionEffectTarget = slot;
    emotionEffectInput?.click();
  }

  async function onEmotionEffectPicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const slot = emotionEffectTarget;
    emotionEffectTarget = null;
    if (!file || !slot || !project) return;
    try {
      const bmp = await decodeImage(file);
      const id = `fx_${slot}`;
      const cropped = await cropBlobTransparent(file);
      const wasFullSize = cropped.cropW === bmp.width && cropped.cropH === bmp.height;
      const initialX = wasFullSize ? Math.round(project.anchors.head.cx - bmp.width / 2) : cropped.cropX;
      const initialY = wasFullSize ? Math.round(project.anchors.head.cy - bmp.height / 2) : cropped.cropY;
      upsertLayerBlob(id, cropped.blob, {
        x: initialX,
        y: initialY,
        w: cropped.cropW,
        h: cropped.cropH,
        role: slot,
        visible: true,
        origin: 'custom',
      });
      bmp.close();
      project.layers = [...project.layers];
      await rebuildPreview();
      queueSave();
      importStatus = `${slot}: ${file.name}`;
    } catch (err) {
      importStatus = `${t.sowliveImportFatal}: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  function removeEmotionEffect(slot: 'blush' | 'tears' | 'sweat' | 'shadow') {
    if (!project) return;
    const id = `fx_${slot}`;
    project.layers = project.layers.filter((l) => l.id !== id);
    project.layers = [...project.layers];
    void rebuildPreview();
    queueSave();
  }

  async function exportPart(targetId: string) {
    if (!project) return;
    const layer = project.layers.find((l) => l.id === targetId);
    if (!layer) return;
    const chain = project.physics?.chains?.find((c) => c.target === targetId || c.id === targetId);
    const jsonStr = await exportSowPartPackage(layer, chain, { name: layer.id });
    const filename = `${layer.id.replace(/[^\w\-]+/g, '_')}.sowpart`;
    const blob = new Blob([jsonStr], { type: 'application/json' });
    if (!(await saveExportBlob(blob, filename, t.sowliveExportPart, 'SoW Live Part (*.sowpart)', ['sowpart']))) return;
    importStatus = `${t.sowlivePartExported}: ${filename}`;
  }

  async function addPartPackageText(text: string, sourceName: string): Promise<void> {
    if (!project) return;
    const res = importSowPartPackage(text);
    const taken = new Set(project.layers.map((l) => l.id));
    const layerId = taken.has(res.layer.id) ? slugId(res.layer.id, taken) : res.layer.id;
    upsertLayerBlob(layerId, res.layer.blob, {
      ...res.layer,
      id: layerId,
      role: res.layer.role || 'accessory',
      group: res.layer.group || 'hair_front',
      visible: true,
      origin: 'custom',
    });
    if (res.chain) {
      const chain = {
        ...res.chain,
        id: taken.has(res.layer.id) ? `chain_${layerId}` : res.chain.id,
        target: res.chain.target === res.layer.id ? layerId : res.chain.target,
      };
      project.physics = project.physics || { chains: [] };
      project.physics.chains = project.physics.chains || [];
      project.physics.chains = project.physics.chains.filter((c) => c.target !== chain.target && c.id !== chain.id);
      project.physics.chains.push(chain);
    }
    project.layers = [...project.layers];
    await rebuildPreview();
    queueSave();
    importStatus = `${t.sowlivePartImported}: ${sourceName}`;
  }

  async function onPartFilePicked(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !project) return;
    try {
      await addPartPackageText(await file.text(), file.name);
    } catch (err) {
      importStatus = `${t.sowliveImportFatal}: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  async function refreshPartsLibrary(): Promise<void> {
    try {
      libraryParts = await listLibraryParts();
    } catch {
      libraryParts = [];
    }
  }

  async function saveSelectedPartToLibrary(): Promise<void> {
    if (!project) return;
    if (!selectedLayerId) {
      importStatus = t.sowlivePartSelectLayer;
      return;
    }
    const layer = project.layers.find((l) => l.id === selectedLayerId);
    if (!layer) return;
    const name = await dialogStore.prompt(t.sowlivePartName, layer.id, layer.id);
    if (!name) return;
    const tags = await dialogStore.prompt(t.sowlivePartTags, t.sowlivePartTagsHint, '');
    const license = await dialogStore.prompt(t.sowlivePartLicense, t.sowlivePartLicenseHint, 'CC0');
    try {
      const chain = project.physics?.chains?.find((c) => c.target === layer.id || c.id === layer.id);
      const json = await exportSowPartPackage(layer, chain, { name });
      await savePartToLibrary(json, {
        name,
        tags: (tags || '').split(','),
        license: license || '',
      });
      await refreshPartsLibrary();
      importStatus = `${t.sowlivePartSaved}: ${name}`;
    } catch (err) {
      importStatus = `${t.sowliveImportFatal}: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  async function addLibraryPart(id: string): Promise<void> {
    try {
      const part = await getLibraryPart(id);
      if (!part) return;
      await addPartPackageText(part.package, part.name);
    } catch (err) {
      importStatus = `${t.sowliveImportFatal}: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  async function removeLibraryPart(id: string): Promise<void> {
    try {
      await deleteLibraryPart(id);
      await refreshPartsLibrary();
    } catch {}
  }

  function setBlushConfigProp<K extends keyof SowBlushConfig>(prop: K, val: SowBlushConfig[K]) {
    if (!project) return;
    if (!project.blushConfig) {
      project.blushConfig = {
        style: 'gradient',
        offsetX: 0,
        offsetY: 0,
        radius: 1,
        opacity: 1,
      };
    }
    project.blushConfig[prop] = val;
    canvasRef?.setBlushConfig?.(project.blushConfig);
    queueSave();
  }

  async function applyPsdAssignment() {
    if (!psdImportLayers.length) {
      psdModalOpen = false;
      return;
    }
    const updateExisting = psdUpdateExisting && !!project;
    if (psdBusy) return;
    psdBusy = true;
    if (saveTimer) clearTimeout(saveTimer);
    const previous = project;
    const previousBitmap = portraitBmp;
    const previousAnalysis = portraitAnalysis;
    const previousUndo = [...undoStack];
    const previousRedo = [...redoStack];
    const previousSnapshot = lastHistorySnapshot;
    try {
      const usable = psdImportLayers.filter(l => !l.hidden && l.role !== 'ignore').map(l => ({ ...l }));
      if (!usable.length) return;
      const baseEntry = usable.find(l => l.role === 'base');
      const baseX = baseEntry?.x ?? 0;
      const baseY = baseEntry?.y ?? 0;
      if (updateExisting && project) {
        undoStack = [...undoStack, plainClone(project)].slice(-HISTORY_LIMIT);
        redoStack = [];
        project = plainClone(project);
      }
      if (updateExisting && project && baseEntry) {
        const portrait = project.layers.find((l) => l.id === 'portrait');
        if (portrait) {
          portrait.blob = baseEntry.blob;
          portrait.x = 0;
          portrait.y = 0;
          portrait.w = baseEntry.w;
          portrait.h = baseEntry.h;
        } else {
          project.layers.unshift({
            id: 'portrait',
            blob: baseEntry.blob,
            x: 0,
            y: 0,
            w: baseEntry.w,
            h: baseEntry.h,
            group: 'body',
            visible: true,
            blend: 'normal',
            opacity: 1,
            depth: 0,
            weight: 1,
            mask: '',
            maskInvert: false,
            origin: 'auto',
          });
        }
        project.source = baseEntry.blob;
        const bmp = await createImageBitmap(baseEntry.blob).catch(() => null);
        if (bmp) {
          portraitBmp = bmp;
        }
      } else if (!updateExisting) {
        if (project) await saveNow(false, true);
        let source = baseEntry?.blob;
        if (!source) {
          const canvas = document.createElement('canvas');
          if (psdDocument.width * psdDocument.height > 64 * 1024 * 1024) throw new Error('PSD canvas exceeds 64 MP');
          canvas.width = psdDocument.width;
          canvas.height = psdDocument.height;
          source = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('PSD canvas'))));
        }
        const res = await autoRigPortrait(source, psdDocument.name);
        if (!baseEntry) {
          for (const layer of res.project.layers) layer.visible = false;
        }
        res.project.name = await uniqueProjectName(res.project.name);
        project = res.project;
        selectedSaved = res.project.id;
        undoStack = [];
        redoStack = [];
        lastHistorySnapshot = plainClone(res.project);
        portraitBmp = res.bitmap;
        portraitAnalysis = res.analysis;
      }
      if (!project) return;
      const taken = new Set(project.layers.map(l => l.id));
      for (const item of usable) {
        if (item === baseEntry) continue;
        const stableBase = [...item.path, item.name].join('_');
        const id = slugId('psd_' + stableBase, taken);
        const px = item.x - baseX;
        const py = item.y - baseY;
        if (['neck','hair_front','hair_side','hair_back','blush','shadow','tears','sweat','eye_L','eye_R','expr','custom'].includes(item.role)) {
          const layer: SowStudioLayer = {
            id, blob: item.blob, x: px, y: py, w: item.w, h: item.h, group: 'head',
            visible: true, blend: 'normal', opacity: 1, depth: 0, weight: 1,
            mask: '', maskInvert: false, origin: 'custom'
          };
          if (item.role === 'custom') layer.part = 'custom';
          else if (item.role === 'expr') layer.role = 'expr';
          else {
            const slot = item.role as SowAnatomySlotId;
            applySlotToLayer(layer, slot, project.layers);
            ensurePhysicsChainForSlot(layer, slot);
          }
          project.layers.push(layer);
        } else if (item.role === 'foreground' || item.role === 'accessory') {
          const layer: SowStudioLayer = {
            id,
            blob: item.blob,
            x: px,
            y: py,
            w: item.w,
            h: item.h,
            group: 'hair_front',
            role: item.role,
            visible: true,
            blend: 'normal',
            opacity: 1,
            depth: 0,
            zMode: 'above_hair',
            weight: 1,
            bone: 'head',
            mask: '',
            maskInvert: false,
            origin: 'custom',
          };
          project.layers.push(layer);
          if (item.role === 'accessory') {
            project.physics = project.physics || { chains: [] };
            project.physics.chains = (project.physics.chains || []).filter((chain) => chain.id !== id);
            const pinX = px + item.w / 2;
            const pinY = py;
            project.physics.chains.push({
              id,
              target: id,
              pin: [pinX, pinY],
              points: [
                [pinX, pinY],
                [pinX, pinY + item.h * 0.5],
                [pinX, pinY + item.h],
              ],
              stiffness: 0.12,
              damping: 0.85,
              drive: 0.25,
              limit: 45,
            });
          }
        } else if (
          item.role === 'body' ||
          item.role === 'arm_L' ||
          item.role === 'arm_R' ||
          item.role === 'shoulder_L' ||
          item.role === 'shoulder_R' ||
          item.role === 'upperarm_L' ||
          item.role === 'upperarm_R' ||
          item.role === 'forearm_L' ||
          item.role === 'forearm_R' ||
          item.role === 'hand_L' ||
          item.role === 'hand_R' ||
          item.role === 'head'
        ) {
          const desired =
            item.role === 'body'
              ? 'torso'
              : item.role === 'arm_L'
                ? 'upperarm_L'
                : item.role === 'arm_R'
                  ? 'upperarm_R'
                  : item.role;
          const bodyId = slugId(desired, taken);
          const bone =
            item.role === 'body'
              ? 'spine'
              : item.role === 'head'
                ? 'head'
                : item.role === 'arm_L'
                  ? 'upperarm_L'
                  : item.role === 'arm_R'
                    ? 'upperarm_R'
                    : item.role;
          const body: SowStudioLayer = {
            id: bodyId,
            blob: item.blob,
            x: px,
            y: py,
            w: item.w,
            h: item.h,
            group: item.role === 'head' ? 'head' : 'body',
            visible: true,
            blend: 'normal',
            opacity: 1,
            depth: 0,
            zMode: 'behind_face',
            weight: 1,
            bone,
            mask: '',
            maskInvert: false,
            origin: 'custom',
          };
          applySlotToLayer(body, desired === 'head' ? 'head_base' : desired, project.layers);
          project.layers.push(body);
        } else if (
          item.role === 'iris_L' ||
          item.role === 'iris_R' ||
          item.role === 'brow_L' ||
          item.role === 'brow_R' ||
          item.role === 'lid_L' ||
          item.role === 'lid_R'
        ) {
          const role = item.role;
          const side = role.endsWith('_L') ? 'L' : 'R';
          const layer: SowStudioLayer = {
            id,
            blob: item.blob,
            x: px,
            y: py,
            w: item.w,
            h: item.h,
            group: 'head',
            role,
            visible: true,
            blend: 'normal',
            opacity: 1,
            depth: 0,
            zMode: 'above_face',
            zOffset: role.startsWith('iris') ? 3 : 2,
            weight: 1,
            bone: 'head',
            mask: role.startsWith('iris') && project.layers.some((l) => l.id === `eye_${side}`) ? `eye_${side}` : '',
            maskInvert: false,
            origin: 'custom',
          };
          project.layers.push(layer);
        } else if (item.role === 'eyes') {
          const side = item.side || 'both';
          await applyEyeVariantFile(
            item.blob,
            (item.state as SowEyeStateId) || 'open',
            side,
          );
        } else if (item.role === 'mouth') {
          await applyMouthVariantFile(item.blob, (item.state as SowMouthStateId) || 'closed');
        }
      }
      if (
        usable.some(
          (l) =>
            l.role === 'body' ||
            l.role === 'arm_L' ||
            l.role === 'arm_R' ||
            l.role === 'shoulder_L' ||
            l.role === 'shoulder_R' ||
            l.role === 'upperarm_L' ||
            l.role === 'upperarm_R' ||
            l.role === 'forearm_L' ||
            l.role === 'forearm_R' ||
            l.role === 'hand_L' ||
            l.role === 'hand_R',
        )
      ) {
        project.framing = 'bust';
      }
      ensureIrisMasks(project);
      if (project.layers.some((l) => l.role === 'iris_L' || l.role === 'iris_R')) {
        await repairProjectIrisFrames(project);
      }
      normalizeProjectBounds(project);
      selectedEmotion = 'neutral';
      liveAction = 'none';
      tab = 'layers';
      await rebuildPreview();
      await saveNow(false, true);
      if (previousBitmap !== portraitBmp) previousBitmap?.close();
      psdModalOpen = false;
      psdImportLayers = [];
      importStatus = `${t.sowlivePortraitReady}: ${project.name}`;
    } catch (err) {
      if (previousBitmap !== portraitBmp) portraitBmp?.close();
      portraitBmp = previousBitmap;
      portraitAnalysis = previousAnalysis;
      project = previous;
      selectedSaved = project?.id || '';
      undoStack = previousUndo;
      redoStack = previousRedo;
      lastHistorySnapshot = previousSnapshot;
      if (project) await rebuildPreview();
      sow_toast(String(err), t.sowliveImportFatal, 'error');
      importStatus = `${t.sowliveImportFatal}: ${err instanceof Error ? err.message : String(err)}`;
    } finally { psdBusy = false; }
  }

  function promptReplaceEye(state: SowEyeStateId, side: 'L' | 'R' | 'both') {
    pendingVariantTarget = { kind: 'eye', state, side };
    singleVariantInput?.click();
  }

  function promptReplaceMouth(state: SowMouthStateId) {
    pendingVariantTarget = { kind: 'mouth', state };
    singleVariantInput?.click();
  }

  async function onSingleVariantPicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const target = pendingVariantTarget;
    pendingVariantTarget = null;
    if (!file || !target) return;
    if (target.kind === 'eye') {
      await applyEyeVariantFile(file, target.state as SowEyeStateId, target.side || 'both');
    } else {
      await applyMouthVariantFile(file, target.state as SowMouthStateId);
    }
  }

  async function onBatchVariantsPicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const files = Array.from(input.files || []);
    input.value = '';
    if (files.length === 0 || !project) return;
    let count = 0;
    for (const f of files) {
      const n = f.name.toLowerCase();
      if (n.endsWith('.psd')) {
        try {
          const psd = await importPsdFile(f);
          for (const l of psd.layers) {
            if (l.hidden) continue;
            const parsed = parseVariantName([...l.path, l.name].join('/'));
            if (!parsed) continue;
            if (parsed.kind === 'eye') {
              await applyEyeVariantFile(l.blob, parsed.state, parsed.side);
              count++;
            } else if (parsed.kind === 'mouth') {
              await applyMouthVariantFile(l.blob, parsed.state);
              count++;
            } else if (parsed.kind === 'effect') {
              const cropped = await cropBlobTransparent(l.blob);
              upsertLayerBlob(parsed.id, cropped.blob, { x: l.x + cropped.cropX, y: l.y + cropped.cropY, w: cropped.cropW, h: cropped.cropH, role: parsed.role, group: 'head', origin: 'custom' });
              count++;
            } else if (parsed.kind === 'accessory') {
              const cropped = await cropBlobTransparent(l.blob);
              upsertLayerBlob(parsed.id, cropped.blob, { x: l.x + cropped.cropX, y: l.y + cropped.cropY, w: cropped.cropW, h: cropped.cropH, role: 'accessory', group: 'hair_front', zMode: 'above_hair', origin: 'custom' });
              count++;
            } else if (parsed.kind === 'part') {
              await applyBodyPartFile(l.blob, parsed.part, l.x, l.y);
              count++;
            }
          }
        } catch (err) {
          importStatus = `PSD parse error: ${err instanceof Error ? err.message : String(err)}`;
        }
        continue;
      }
      const parsed = parseVariantName(f.name);
      if (parsed) {
        if (parsed.kind === 'eye') {
          await applyEyeVariantFile(f, parsed.state, parsed.side);
          count++;
        } else if (parsed.kind === 'mouth') {
          await applyMouthVariantFile(f, parsed.state);
          count++;
        } else if (parsed.kind === 'effect') {
          const cropped = await cropBlobTransparent(f);
          upsertLayerBlob(parsed.id, cropped.blob, { x: cropped.cropX, y: cropped.cropY, w: cropped.cropW, h: cropped.cropH, role: parsed.role, group: 'head', origin: 'custom' });
          count++;
        } else if (parsed.kind === 'accessory') {
          const cropped = await cropBlobTransparent(f);
          upsertLayerBlob(parsed.id, cropped.blob, { x: cropped.cropX, y: cropped.cropY, w: cropped.cropW, h: cropped.cropH, role: 'accessory', group: 'hair_front', origin: 'custom' });
          count++;
        } else if (parsed.kind === 'part') {
          await applyBodyPartFile(f, parsed.part);
          count++;
        }
      }
    }
    importStatus = `${t.sowliveVariantApplied}: +${count}`;
  }

  async function exportBodyTemplate() {
    if (!project) return;
    const w = Math.max(64, Math.min(2048, Math.round(project.canvasW || 1024)));
    const h = Math.max(64, Math.min(2048, Math.round(project.canvasH || 1024)));
    const parts: Array<{ name: string; color: [number, number, number]; rect: [number, number, number, number] }> = [
      { name: 'Base', color: [190, 195, 205], rect: [0.31, 0.05, 0.38, 0.90] },
      { name: 'hair_back', color: [120, 90, 200], rect: [0.28, 0.0, 0.44, 0.52] },
      { name: 'hair_back', color: [135, 95, 205], rect: [0.30, 0.02, 0.4, 0.42] },
      { name: 'neck', color: [235, 155, 110], rect: [0.45, 0.21, 0.10, 0.10] },
      { name: 'hair_side', color: [145, 105, 235], rect: [0.32, 0.09, 0.36, 0.25] },
      { name: 'hair_front', color: [180, 125, 225], rect: [0.36, 0.02, 0.28, 0.10] },
      { name: 'torso', color: [90, 160, 220], rect: [0.34, 0.28, 0.32, 0.32] },
      { name: 'shoulder_L', color: [90, 200, 160], rect: [0.18, 0.30, 0.16, 0.18] },
      { name: 'shoulder_R', color: [90, 200, 160], rect: [0.66, 0.30, 0.16, 0.18] },
      { name: 'upperarm_L', color: [90, 200, 160], rect: [0.15, 0.36, 0.14, 0.22] },
      { name: 'upperarm_R', color: [90, 200, 160], rect: [0.71, 0.36, 0.14, 0.22] },
      { name: 'forearm_L', color: [90, 200, 160], rect: [0.12, 0.52, 0.12, 0.22] },
      { name: 'forearm_R', color: [90, 200, 160], rect: [0.76, 0.52, 0.12, 0.22] },
      { name: 'hand_L', color: [90, 200, 160], rect: [0.10, 0.72, 0.10, 0.12] },
      { name: 'hand_R', color: [90, 200, 160], rect: [0.80, 0.72, 0.10, 0.12] },
      { name: 'head', color: [235, 130, 160], rect: [0.38, 0.04, 0.24, 0.21] },
    ];
    const manifest = buildSowPsdManifest(project, 'body', [w, h]);
    const layers: PsdExportLayerInput[] = parts.map((part) => {
      const rgba = new Uint8ClampedArray(w * h * 4);
      const x0 = Math.max(0, Math.round(part.rect[0] * w));
      const y0 = Math.max(0, Math.round(part.rect[1] * h));
      const x1 = Math.min(w, Math.round((part.rect[0] + part.rect[2]) * w));
      const y1 = Math.min(h, Math.round((part.rect[1] + part.rect[3]) * h));
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const edge = x === x0 || y === y0 || x === x1 - 1 || y === y1 - 1;
          const i = (y * w + x) * 4;
          rgba[i] = part.color[0];
          rgba[i + 1] = part.color[1];
          rgba[i + 2] = part.color[2];
          rgba[i + 3] = edge ? 220 : 38;
        }
      }
      return { name: part.name, width: w, height: h, rgba };
    });
    layers.push({ name: '#GUIDE/anchors', width: w, height: h, rgba: renderPsdGuidesData(w, h, manifest.guides) });
    try {
      const bytes = buildLayeredPsd(w, h, layers);
      const safe = (project.name || 'character').replace(/[^\w\-]+/g, '_');
      const name = `${safe}_body_template.psd`;
      const manifestName = `${safe}_body_template.sowtemplate.json`;
      const psdBlob = new Blob([bytes.buffer as ArrayBuffer], { type: 'image/vnd.adobe.photoshop' });
      const manifestBlob = new Blob([serializeSowPsdManifest(manifest)], { type: 'application/json' });
      if (isTauri()) {
        const savePath = await pickSavePath({
          title: t.sowliveHalfBodyTemplate,
          defaultPath: name,
          filters: [{ name: 'Photoshop PSD (*.psd)', extensions: ['psd'] }],
        });
        if (!savePath) return;
        await saveBinaryFile(savePath, new Uint8Array(await psdBlob.arrayBuffer()));
        const sep = savePath.includes('\\') ? '\\' : '/';
        const dir = savePath.slice(0, savePath.lastIndexOf(sep) + 1);
        await saveBinaryFile(`${dir}${manifestName}`, new Uint8Array(await manifestBlob.arrayBuffer()));
        exportMsg = `${t.sowliveExported}: ${savePath}`;
        return;
      }
      downloadLocalBlob(psdBlob, name);
      downloadLocalBlob(manifestBlob, manifestName);
      exportMsg = `${t.sowliveExported}: ${name}`;
    } catch (e) {
      exportMsg = e instanceof Error ? e.message : String(e);
    }
  }

  async function exportFullProject() {
    if (!project) return;
    try {
      await normalizeLayerBounds(project);
      const blob = await exportProjectBundle(project);
      const safe = (project.name || 'project').replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_').trim() || 'project';
      const filename = `${safe}.sowproj.zip`;
      if (isTauri()) {
        const savePath = await pickSavePath({
          title: t.sowliveProjectExport,
          defaultPath: filename,
          filters: [{ name: 'SoW Live Project (*.zip)', extensions: ['zip'] }],
        });
        if (!savePath) return;
        await saveBinaryFile(savePath, new Uint8Array(await blob.arrayBuffer()));
      } else {
        downloadLocalBlob(blob, filename);
      }
      exportMsg = `${t.sowliveProjectExport}: ${filename}`;
      sow_toast(exportMsg, '', 'success');
    } catch (e) {
      const msg = `${t.sowliveSaveFailed}: ${e instanceof Error ? e.message : String(e)}`;
      importStatus = msg;
      sow_toast(msg, '', 'error');
    }
  }

  async function exportModel() {
    if (!project || project.layers.length === 0) return;
    exportMsg = '';
    try {
      if (validation.length > 0) {
        exportMsg = `${t.sowliveValidationBlocked}: ${validation[0]}`;
        sow_toast(exportMsg, '', 'error');
        return;
      }
      await normalizeLayerBounds(project);
      const zip = await exportProjectZip(project);
      const safe = `${project.name.replace(/[^\w\-]+/g, '_') || 'portrait'}.sowlive`;
      await saveBlobToHub(zip, safe);
      exportMsg = `${t.sowliveExported}: ${safe}`;
      sow_toast(exportMsg, '', 'success');
    } catch (e) {
      exportMsg = e instanceof Error ? e.message : String(e);
      sow_toast(exportMsg, '', 'error');
    }
  }

  async function exportModelFile() {
    if (!project || project.layers.length === 0) return;
    exportMsg = '';
    try {
      if (validation.length > 0) {
        exportMsg = `${t.sowliveValidationBlocked}: ${validation[0]}`;
        sow_toast(exportMsg, '', 'error');
        return;
      }
      await normalizeLayerBounds(project);
      const zip = await exportProjectZip(project);
      const safe = `${project.name.replace(/[^\w\-]+/g, '_') || 'portrait'}.sowlive`;
      if (!(await saveExportBlob(zip, safe, t.sowliveExportFile, 'SoW Live Avatar (*.sowlive)', ['sowlive']))) return;
      exportMsg = `${t.sowliveExported}: ${safe}`;
      sow_toast(exportMsg, '', 'success');
    } catch (e) {
      exportMsg = e instanceof Error ? e.message : String(e);
      sow_toast(exportMsg, '', 'error');
    }
  }

  async function importPortrait(file: File) {
    importStatus = t.sowlivePortraitAnalyzing;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.psd')) {
      try {
        const res = await importPsdFile(file);
        if (!res.layers.length) throw new Error('No readable layers in PSD');
        psdTextLayers = res.textLayers;
        psdImportLayers = res.layers.map((l) => {
          const full = [...l.path, l.name].join('/');
          const parsed = parseVariantName(full) || parseVariantName(l.name);
          let role: PsdRole = guessPsdLayerRole(l.name);
          if (role === 'ignore') role = guessPsdLayerRole(full);
          let state: string | undefined;
          let side: 'L' | 'R' | 'both' | undefined;
          if (parsed?.kind === 'eye') {
            role = 'eyes';
            state = parsed.state;
            side = parsed.side;
          } else if (parsed?.kind === 'mouth') {
            role = 'mouth';
            state = parsed.state;
          } else if (parsed?.kind === 'accessory') {
            role = 'accessory';
          } else if (parsed?.kind === 'effect') {
            role = 'ignore';
          }
          const anatomy = psdAnatomyRole(full);
          role = anatomy ?? role;
          if (!anatomy && role === 'ignore' && !parsed && !/^(#|guide)/i.test(full)) role = 'custom';
          return {
            name: l.name,
            path: l.path,
            blob: l.blob,
            x: l.x,
            y: l.y,
            w: l.w,
            h: l.h,
            hidden: l.hidden,
            role,
            state,
            side,
          };
        });
        psdDocument = { width: res.width, height: res.height, name: file.name.replace(/\.psd$/i, '') };
        if (project) psdDestination = true;
        else choosePsdTarget(false);
        importStatus = '';
        return;
      } catch (e) {
        importStatus = `${t.sowliveImportFatal}: ${e instanceof Error ? e.message : String(e)}`;
        return;
      }
    }
    if (lower.endsWith('.sowlive') || lower.endsWith('.zip')) {
      try {
        const p = await loadProjectFromZipBlob(file);
        if (!p) throw new Error('Invalid .sowlive bundle');
        if (!(await confirmReplaceCurrentProject())) {
          importStatus = '';
          return;
        }
        let importedName = p.name?.trim() || t.sowliveStudioNewName;
        if (await projectNameExists(importedName)) {
          const replace = await dialogStore.confirm(
            t.sowliveProjectImport,
            t.sowliveImportConflict,
            t.sowliveReplaceProject,
            undefined,
            true,
          );
          if (replace) {
            const existing = await loadStudioProjectByName(importedName);
            if (existing) await deleteStudioProject(existing.id);
          } else {
            const copy = await dialogStore.confirm(
              t.sowliveProjectImport,
              t.sowliveImportAsCopy,
              t.sowliveImportAsCopy,
            );
            if (!copy) {
              importStatus = '';
              return;
            }
            importedName = await uniqueProjectName(importedName);
          }
        }
        p.name = importedName;
        const sameId = await loadStudioProject(p.id);
        if (sameId && sameId.name !== importedName) {
          p.id = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        }
        ensureMouthAnchor(p.anchors);
      ensureBrowPupilAnchors(p.anchors);
        ensureEyeContours(p.anchors);
        ensureMouthLine(p.anchors);
        await migrateEyePatch(p);
        await migrateIrisPatch(p);
        clampAllLayers(p);
        portraitGuide = 0;
      project = p;
        selectedSaved = p.id;
        undoStack = [];
        redoStack = [];
        lastHistorySnapshot = plainClone(p);
        ensureMouthAnchor(project.anchors);
      ensureBrowPupilAnchors(project.anchors);
        ensureEyeContours(project.anchors);
        ensureMouthLine(project.anchors);
        portraitBmp?.close?.();
        portraitBmp = null;
        portraitBmp = await editorPortrait(p);
        portraitAnalysis = p.autoRig
          ? {
              headBox: p.autoRig.headBox,
              eyeBoxes: p.autoRig.eyeBoxes || [
                [0, 0, 1, 1],
                [0, 0, 1, 1],
              ],
              mouthBox: p.autoRig.mouthBox || [0, 0, 1, 1],
              confidence: p.autoRig.confidence,
              source: p.autoRig.source,
              eyeContours: project.anchors.eyeContours
                ? [
                    {
                      opening: project.anchors.eyeContours[0].opening.map((pt) => [...pt] as [number, number]),
                      roi: project.anchors.eyeContours[0].roi.map((pt) => [...pt] as [number, number]),
                    },
                    {
                      opening: project.anchors.eyeContours[1].opening.map((pt) => [...pt] as [number, number]),
                      roi: project.anchors.eyeContours[1].roi.map((pt) => [...pt] as [number, number]),
                    },
                  ]
                : undefined,
              mouthLine: project.anchors.mouthLine ? { ...project.anchors.mouthLine } : undefined,
            }
          : analysisFromAnchors(project.anchors, project.canvasW, project.canvasH);
        selectedEmotion = 'neutral';
        liveAction = 'none';
        tab = 'sprites';
        await rebuildPreview();
        await saveNow();
        importStatus = `${t.sowliveProjectOpened}: ${project.name}`;
        return;
      } catch (e) {
        importStatus = `${t.sowliveImportFatal}: ${e instanceof Error ? e.message : String(e)}`;
        return;
      }
    }
    if (!(await confirmReplaceCurrentProject())) {
      importStatus = '';
      return;
    }
    try {
      const result = await autoRigPortrait(file, file.name.replace(/\.[^.]+$/, '') || t.sowliveStudioNewName);
      result.project.name = await uniqueProjectName(result.project.name);
      result.project.eyePatchVersion = 3;
      clampAllLayers(result.project);
      project = result.project;
      selectedSaved = result.project.id;
      undoStack = [];
      redoStack = [];
      lastHistorySnapshot = plainClone(result.project);
      portraitBmp?.close?.();
      portraitBmp = result.bitmap;
      portraitAnalysis = result.analysis;
      selectedEmotion = 'neutral';
      liveAction = 'none';
      tab = 'layers';
      await autoSplitIris();
      await autoSplitBrows();
      await rebuildPreview();
      await saveNow();
      guide(1);
      importStatus = result.analysis.confidence < 0.5 ? (t.sowliveCheckFace) : '';
    } catch (e) {
      importStatus = `${t.sowliveImportFatal}: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  async function onImportPicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) await importPortrait(file);
  }

  function isFileDrag(e: DragEvent): boolean {
    return Array.from(e.dataTransfer?.types ?? []).includes('Files');
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    dragActive = false;
    const file = e.dataTransfer?.files?.[0];
    if (file) void importPortrait(file);
  }

  function base64ToBytes(b64: string): Uint8Array {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function importModelFolder(path: string, name: string) {
    try {
      const modelB64 = await readFileBase64(`${path.replace(/[/\\]+$/, '')}/model.json`, 4 * 1024 * 1024);
      const modelText = new TextDecoder().decode(base64ToBytes(modelB64));
      const model = JSON.parse(modelText) as {
        layers?: Array<{ texture?: string; frames?: string[] }>;
        expressions?: Array<{ id?: string }>;
        motions?: Array<{ id?: string }>;
      };
      const files = new Map<string, Blob>();
      files.set('model.json', new Blob([modelText], { type: 'application/json' }));
      const wanted = new Set<string>();
      for (const layer of model.layers || []) {
        if (typeof layer.texture === 'string') wanted.add(layer.texture);
        for (const frame of layer.frames || []) wanted.add(frame);
      }
      for (const exp of model.expressions || []) {
        if (typeof exp.id === 'string') wanted.add(`expressions/${exp.id}.sowexp.json`);
      }
      for (const motion of model.motions || []) {
        if (typeof motion.id === 'string') wanted.add(`motions/${motion.id}.sowmotion.json`);
      }
      await Promise.all(
        [...wanted].map(async (relative) => {
          try {
            const b64 = await readFileBase64(`${path.replace(/[/\\]+$/, '')}/${relative}`, 64 * 1024 * 1024);
            files.set(relative, new Blob([base64ToBytes(b64) as unknown as BlobPart]));
          } catch {}
        }),
      );
      for (const layer of model.layers || []) {
        if (typeof layer.texture === 'string' && !files.has(layer.texture)) {
          throw new Error(`missing texture: ${layer.texture}`);
        }
        for (const frame of layer.frames || []) {
          if (!files.has(frame)) throw new Error(`missing frame: ${frame}`);
        }
      }
      try {
        const root = path.replace(/[/\\]+$/, '');
        const projectB64 = await readFileBase64(`${root}/project.json`, 4 * 1024 * 1024);
        const projectText = new TextDecoder().decode(base64ToBytes(projectB64));
        files.set('project.json', new Blob([projectText], { type: 'application/json' }));
        const projectRaw = JSON.parse(projectText) as { layers?: Array<{ texture?: string; frames?: string[] }> };
        const extra = new Set<string>();
        for (const layer of projectRaw.layers || []) {
          if (typeof layer.texture === 'string' && !files.has(layer.texture)) extra.add(layer.texture);
          for (const frame of layer.frames || []) if (!files.has(frame)) extra.add(frame);
        }
        await Promise.all(
          [...extra].map(async (relative) => {
            try {
              const b64 = await readFileBase64(`${root}/${relative}`, 64 * 1024 * 1024);
              files.set(relative, new Blob([base64ToBytes(b64) as unknown as BlobPart]));
            } catch {}
          }),
        );
        try {
          const sourceB64 = await readFileBase64(`${root}/source.png`, 64 * 1024 * 1024);
          files.set('source.png', new Blob([base64ToBytes(sourceB64) as unknown as BlobPart], { type: 'image/png' }));
        } catch {}
      } catch {}
      const zip = await zipBlobs(files);
      await importPortrait(new File([zip], `${name || 'model'}.sowlive.zip`, { type: 'application/zip' }));
    } catch (e) {
      importStatus = `${t.sowliveImportFatal}: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  async function importDroppedPath(path: string) {
    const name = path.split(/[\\/]/).pop() || 'avatar.png';
    if (!/\.(png|webp|jpe?g|sowlive|zip|psd)$/i.test(name)) {
      await importModelFolder(path, name);
      return;
    }
    try {
      const b64 = await readFileBase64(path, 64 * 1024 * 1024);
      const mime = /\.png$/i.test(name)
        ? 'image/png'
        : /\.webp$/i.test(name)
          ? 'image/webp'
          : /\.(sowlive|zip)$/i.test(name)
            ? 'application/zip'
            : /\.psd$/i.test(name)
              ? 'image/vnd.adobe.photoshop'
              : 'image/jpeg';
      const file = new File([base64ToBytes(b64) as unknown as BlobPart], name, { type: mime });
      await importPortrait(file);
    } catch (e) {
      importStatus = `${t.sowliveImportFatal}: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  let selectedLayerId = $state('');
  let layerSearch = $state('');
  let collapsedGroups = $state<Record<string, boolean>>({});
  let activeLayer = $derived(project?.layers.find((l) => l.id === selectedLayerId) || null);
  let visibleLayerCount = $derived((project?.layers || []).filter((l) => l.visible).length);
  let groupedLayers = $derived.by(() => {
    const q = layerSearch.trim().toLowerCase();
    const order = ['head', 'body', 'hair_back', 'hair_side', 'hair_front'];
    const groups = new Map<string, SowStudioLayer[]>();
    for (const layer of [...(project?.layers || [])].reverse()) {
      const isBaseFace = layer.id === 'eye_L' || layer.id === 'eye_R' || layer.id === 'mouth';
      if (layer.origin !== 'custom' && !isBaseFace && layer.visible === false && (layer.id.startsWith('eye_') || layer.id.startsWith('mouth_'))) continue;
      if (q && !layer.id.toLowerCase().includes(q) && !(layer.group || '').toLowerCase().includes(q)) continue;
      const group = layer.group || 'other';
      const list = groups.get(group) || [];
      list.push(layer);
      groups.set(group, list);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => {
        const ai = order.indexOf(a);
        const bi = order.indexOf(b);
        return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
      })
      .map(([id, layers]) => ({ id, layers }));
  });
  $effect(() => {
    if (selectedLayerId && isFacialLayer(selectedLayerId)) {
      selectedLayerId = '';
    }
  });
  let rigPolyTool = $state<null | 'eyeL' | 'eyeR' | 'mouth' | 'browL' | 'browR' | 'pupilL' | 'pupilR'>(null);
  let rigSnapshot = $state<string | null>(null);
  let rebuildingRig = $state(false);

  function eyeSideOfLayer(id: string): 'L' | 'R' | null {
    if (id === 'eye_L' || id.startsWith('eye_L_')) return 'L';
    if (id === 'eye_R' || id.startsWith('eye_R_')) return 'R';
    return null;
  }

  function siblingEyeIds(side: 'L' | 'R'): string[] {
    const base = `eye_${side}`;
    return [base, `${base}_half`, `${base}_closed`, `${base}_smile`, `${base}_surprise`, `${base}_sad`, `iris_${side}`];
  }

  function eyeBoxLooksClosed(box: [number, number, number, number] | undefined | null): boolean {
    if (!box) return true;
    const w = box[2] - box[0];
    const h = box[3] - box[1];
    if (!(w > 4) || !(h > 2)) return true;
    return h / w < 0.22;
  }

  const MOUTH_IDS = ['mouth', 'mouth_a_half', 'mouth_a', 'mouth_i', 'mouth_o', 'mouth_angry', 'mouth_sad'];

  function shiftLayers(ids: string[], dx: number, dy: number) {
    if (!project || (!dx && !dy)) return;
    const wanted = new Set(ids);
    for (const l of project.layers) {
      if (wanted.has(l.id)) {
        l.x = Math.round(l.x + dx);
        l.y = Math.round(l.y + dy);
      }
    }
    project.layers = [...project.layers];
  }

  
  function desiredEyeRoi(side: 'L' | 'R'): { x: number; y: number } | null {
    if (!project) return null;
    const idx = side === 'L' ? 0 : 1;
    const contour = project.anchors.eyeContours?.[idx];
    if (!contour || (!contour.opening?.length && !contour.roi?.length)) return null;
    const rawOpening = contour.opening && contour.opening.length >= 3 ? contour.opening : contour.roi;
    const effectiveOpening = contour.bezier !== false && rawOpening.length >= 3 ? sampleBezierCurve(rawOpening, true, 10) : rawOpening;
    const cutPoly = expandPoly(effectiveOpening, 3.5);
    const [x, y] = polyRoiRect(cutPoly, 2, project.canvasW, project.canvasH);
    return { x, y };
  }

  

  
  function desiredMouthRoi(): { x: number; y: number } | null {
    if (!project?.anchors.mouth || !project.anchors.mouthLine) return null;
    const mb = project.anchors.mouth;
    const area = mouthAreaPoly(project.anchors.mouthLine, (mb[3] - mb[1]) / 2, 10);
    const [x, y] = polyRoiRect(area, 2, project.canvasW, project.canvasH);
    return { x, y };
  }

  
  function snapSpritePositionsToAnchors() {
    if (!project) return;
    for (const side of ['L', 'R'] as const) {
      const want = desiredEyeRoi(side);
      const open = project.layers.find((l) => l.id === `eye_${side}`);
      if (!want || !open) continue;
      const dx = want.x - open.x;
      const dy = want.y - open.y;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        shiftLayers(siblingEyeIds(side), dx, dy);
      }
    }
    const wantM = desiredMouthRoi();
    const mouth = project.layers.find((l) => l.id === 'mouth');
    if (wantM && mouth) {
      const dx = wantM.x - mouth.x;
      const dy = wantM.y - mouth.y;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        shiftLayers(MOUTH_IDS, dx, dy);
      }
    }
    
    if (portraitAnalysis && project) {
      const a = project.anchors;
      portraitAnalysis.eyeBoxes = [
        [a.eyes[0][0], a.eyes[0][1], a.eyes[0][2] - a.eyes[0][0], a.eyes[0][3] - a.eyes[0][1]],
        [a.eyes[1][0], a.eyes[1][1], a.eyes[1][2] - a.eyes[1][0], a.eyes[1][3] - a.eyes[1][1]],
      ];
      if (project.autoRig?.eyeBoxes) {
        const ab = project.autoRig.eyeBoxes;
        ab[0] = [...portraitAnalysis.eyeBoxes[0]] as [number, number, number, number];
        ab[1] = [...portraitAnalysis.eyeBoxes[1]] as [number, number, number, number];
      }
      if (a.mouth) {
        portraitAnalysis.mouthBox = [a.mouth[0], a.mouth[1], a.mouth[2] - a.mouth[0], a.mouth[3] - a.mouth[1]];
        if (project.autoRig) project.autoRig.mouthBox = [...portraitAnalysis.mouthBox];
      }
      if (a.mouthLine) {
        portraitAnalysis.mouthLine = { ...a.mouthLine };
      }
    }
  }

  function onRigBegin() {
    if (!project) return;
    rigSnapshot = JSON.stringify(project.anchors);
  }

  function onSelectSpriteLayer(id: string) {
    if (isFacialLayer(id)) {
      selectedLayerId = '';
      return;
    }
    if (isFacialLayer(id)) {
      selectedLayerId = '';
    } else {
      selectedLayerId = id;
    }
  }

  

  async function refreshBaseFromRig(): Promise<boolean> {
    if (!project || !portraitAnalysis || !project.source) return false;
    portraitAnalysis = analysisFromAnchors(project.anchors, project.canvasW, project.canvasH, portraitAnalysis);
    if (project.autoRig) {
      project.autoRig.headBox = portraitAnalysis.headBox;
      project.autoRig.eyeBoxes = portraitAnalysis.eyeBoxes;
      project.autoRig.mouthBox = portraitAnalysis.mouthBox;
    }
    let src: ImageBitmap | null = null;
    try {
      src = await decodeImage(project.source);
      const baseBlob = await rebuildBasePortrait(src, portraitAnalysis, project.useSkinPatch !== false);
      const base = project.layers.find((l) => l.id === 'portrait');
      if (base) {
        if (base.origin !== 'custom') {
          base.blob = baseBlob;
        }
        project.layers = [...project.layers];
      }
      return true;
    } catch (e) {
      importStatus = `${t.sowliveImportFatal}: ${e instanceof Error ? e.message : String(e)}`;
      return false;
    } finally {
      try {
        src?.close?.();
      } catch {}
    }
  }

  
  async function migrateEyePatch(p: SowStudioProject): Promise<void> {
    if (!p.source || !p.autoRig || (p.eyePatchVersion ?? 0) >= 3) return;
    let bmp: ImageBitmap | null = null;
    try {
      bmp = await decodeImage(p.source);
      const analysis = analysisFromAnchors(p.anchors, p.canvasW || bmp.width, p.canvasH || bmp.height);
      await rebuildSpritesForAnchors(bmp, p, p.anchors, analysis);
      p.eyePatchVersion = 3;
      p.layers = [...p.layers];
      await saveStudioProject(p);
    } catch {} finally {
      try {
        bmp?.close?.();
      } catch {}
    }
  }

  function ensureIrisMasks(p: SowStudioProject): boolean {
    let changed = false;
    for (const side of ['L', 'R'] as const) {
      const iris = p.layers.find((l) => l.role === `iris_${side}`);
      if (!iris || iris.mask) continue;
      const eye = p.layers.find((l) => l.id === `eye_${side}`);
      const mask = p.layers.find((l) => l.id === `eye_mask_${side}`);
      if (eye) {
        iris.mask = eye.id;
        changed = true;
      } else if (mask) {
        iris.mask = mask.id;
        changed = true;
      }
    }
    if (changed) p.layers = [...p.layers];
    return changed;
  }

  async function cleanIrisBaseAndSurprise(p: SowStudioProject): Promise<number> {
    let changed = 0;
    for (const side of ['L', 'R'] as const) {
      const iris = p.layers.find((l) => l.role === `iris_${side}`);
      const eye = p.layers.find((l) => l.id === `eye_${side}`);
      if (!iris || !eye || eye.origin === 'custom') continue;
      const cleaned = await cleanIrisFromEye(eye.blob, {
        cx: iris.iris?.cx ?? 0.5,
        cy: iris.iris?.cy ?? 0.5,
        radius: iris.iris?.radius ?? 0.3,
      });
      if (!cleaned) continue;
      eye.blob = cleaned;
      changed += 1 + await cleanEyeFrameVariants(p, eye, iris.iris);
    }
    if (changed > 0) p.layers = [...p.layers];
    return changed;
  }

  async function repairProjectIrisFrames(
    p: SowStudioProject,
    analysisOverride?: PortraitAnalysis | null,
  ): Promise<number> {
    let changed = 0;
    for (const side of ['L', 'R'] as const) {
      const iris = p.layers.find((l) => l.role === `iris_${side}`);
      const eye = p.layers.find((l) => l.id === `eye_${side}`);
      if (!iris || !eye || eye.origin === 'custom') continue;
      const cleaned = await cleanIrisFromEye(eye.blob, {
        cx: iris.iris?.cx ?? 0.5,
        cy: iris.iris?.cy ?? 0.5,
        radius: iris.iris?.radius ?? 0.3,
      });
      if (!cleaned) continue;
      eye.blob = cleaned;
      const rebuilt = await rebuildEyeStatesWithoutIris(p, side, eye, cleaned, analysisOverride);
      if (rebuilt) changed++;
      else changed += 1 + await cleanEyeFrameVariants(p, eye, iris.iris);
    }
    if (changed > 0) p.layers = [...p.layers];
    return changed;
  }

  async function migrateIrisPatch(p: SowStudioProject): Promise<void> {
    const masksChanged = ensureIrisMasks(p);
    const healedClosed = await repairClosedEyeIris(p);
    const hasIris = p.layers.some((l) => l.role === 'iris_L' || l.role === 'iris_R');
    if (!hasIris) {
      if (masksChanged || healedClosed) {
        p.layers = [...p.layers];
        await saveStudioProject(p);
      }
      return;
    }
    if ((p.irisPatchVersion ?? 0) >= 2) {
      if (masksChanged) await saveStudioProject(p);
      return;
    }
    const analysis = p.anchors
      ? analysisFromAnchors(p.anchors, p.canvasW || 512, p.canvasH || 768)
      : null;
    await repairProjectIrisFrames(p, analysis);
    p.irisPatchVersion = 2;
    p.layers = [...p.layers];
    await saveStudioProject(p);
  }

  async function repairClosedEyeIris(p: SowStudioProject): Promise<boolean> {
    let changed = false;
    for (const [side, idx] of [['L', 0], ['R', 1]] as const) {
      const eyeBox = p.anchors.eyes?.[idx as 0 | 1];
      if (!eyeBoxLooksClosed(eyeBox)) continue;
      const irisIdx = p.layers.findIndex((l) => l.role === `iris_${side}` || l.id === `iris_${side}`);
      if (irisIdx === -1) continue;
      if (!p.source || p.layers[irisIdx].origin === 'custom') continue;
      const open = p.layers.find(l => l.id === `eye_${side}`);
      if (!open || open.origin === 'custom') continue;
      try {
        const sourceBmp = await decodeImage(p.source);
        if (!sourceBmp) continue;
        try {
          const analysis = p.anchors
            ? analysisFromAnchors(p.anchors, p.canvasW || sourceBmp.width, p.canvasH || sourceBmp.height)
            : null;
          if (!analysis) continue;
          const set = await buildSingleEyeFrames(sourceBmp, analysis, side);
          if (!set?.frames.open) continue;
          p.layers.splice(irisIdx, 1);
          changed = true;
          for (const l of p.layers) {
            const isEyeFrame =
              l.id === `eye_${side}` ||
              l.id === (`eye_${side}_half` as string) ||
              l.id === (`eye_${side}_closed` as string) ||
              l.id === (`eye_${side}_smile` as string) ||
              l.id === (`eye_${side}_surprise` as string) ||
              l.id === (`eye_${side}_sad` as string);
            if (!isEyeFrame || l.origin === 'custom') continue;
            const st = l.id === `eye_${side}`
              ? 'open'
              : (l.id.split('_').pop() as 'half' | 'closed' | 'smile' | 'surprise' | 'sad');
            const fresh = (set.frames as Record<string, Blob>)[st];
            if (!fresh) continue;
            l.blob = fresh;
            l.x = set.x;
            l.y = set.y;
            l.w = set.w;
            l.h = set.h;
          }
        } finally {
          try {
            sourceBmp.close();
          } catch {}
        }
      } catch {}
    }
    if (changed) p.layers = [...p.layers];
    return changed;
  }

  async function editorPortrait(p: SowStudioProject): Promise<ImageBitmap | null> {
    if (p.source) {
      try {
        return await decodeImage(p.source);
      } catch {}
    }
    const base = p.layers.find(l => l.id === 'portrait' || l.id === 'base');
    if (!base || !base.visible || !(p.portrait || p.autoRig)) {
      if (p.isManualRig) return null;
      const first = p.layers.find(l => l.visible) ?? p.layers[0];
      return first ? decodeImage(first.blob).catch(() => null) : null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = p.canvasW;
    canvas.height = p.canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const order = ['eye_L', 'eye_R', 'eyes', 'iris_L', 'iris_R', 'lid_L', 'lid_R', 'brow_L', 'brow_R', 'mouth'];
    const face = p.layers.filter(l => l !== base && l.visible && order.includes(l.role || l.id))
      .sort((a, b) => order.indexOf(a.role || a.id) - order.indexOf(b.role || b.id));
    try {
      for (const layer of [base, ...face]) {
        const bmp = await decodeImage(layer.blob);
        try {
          ctx.save();
          ctx.globalAlpha = layer.opacity ?? 1;
          ctx.translate(layer.x + layer.w / 2, layer.y + layer.h / 2);
          ctx.rotate(layer.angle ?? 0);
          ctx.drawImage(bmp, -layer.w / 2, -layer.h / 2, layer.w, layer.h);
          ctx.restore();
        } finally {
          bmp.close();
        }
      }
      return await createImageBitmap(canvas);
    } catch {
      return null;
    }
  }

  async function sourceBitmap(): Promise<ImageBitmap | null> {
    if (!project?.source) return null;
    try {
      return await decodeImage(project.source);
    } catch {
      return null;
    }
  }

  function onMoveSpriteLayer(id: string, dx: number, dy: number) {
    if (!project || (!dx && !dy)) return;
    const rdx = anchorSnap ? Math.round(dx) : dx;
    const rdy = anchorSnap ? Math.round(dy) : dy;
    const side = eyeSideOfLayer(id);
    if (side) {
      shiftLayers(siblingEyeIds(side), rdx, rdy);
      
      
      const idx = side === 'L' ? 0 : 1;
      const e = project.anchors.eyes[idx];
      e[0] += rdx;
      e[1] += rdy;
      e[2] += rdx;
      e[3] += rdy;
      const contour = project.anchors.eyeContours?.[idx];
      if (contour) {
        contour.opening = shiftPoly(contour.opening, rdx, rdy);
        contour.roi = shiftPoly(contour.roi, rdx, rdy);
      }
      const pp = project.anchors.pupils?.[idx];
      if (pp && Number.isFinite(pp[0]) && Number.isFinite(pp[1])) {
        pp[0] += rdx;
        pp[1] += rdy;
      }
      project.anchors = { ...project.anchors };
      if (portraitAnalysis) {
        portraitAnalysis.eyeBoxes[idx] = [e[0], e[1], e[2] - e[0], e[3] - e[1]];
        if (contour) {
          portraitAnalysis.eyeContours = portraitAnalysis.eyeContours ?? [
            { opening: [], roi: [] },
            { opening: [], roi: [] },
          ];
          portraitAnalysis.eyeContours[idx] = {
            opening: contour.opening.map((p) => [...p] as [number, number]),
            roi: contour.roi.map((p) => [...p] as [number, number]),
          };
        }
        const ab = project.autoRig?.eyeBoxes;
        if (ab) (ab[idx] as [number, number, number, number]) = [...portraitAnalysis.eyeBoxes[idx]];
      }
    } else if (MOUTH_IDS.includes(id)) {
      shiftLayers(MOUTH_IDS, rdx, rdy);
      
      const mb = project.anchors.mouth;
      if (mb) {
        mb[0] += rdx;
        mb[1] += rdy;
        mb[2] += rdx;
        mb[3] += rdy;
        project.anchors = { ...project.anchors };
      }
      if (project.anchors.mouthLine) {
        project.anchors.mouthLine.cx += rdx;
        project.anchors.mouthLine.cy += rdy;
      }
      if (project.anchors.mouthCenter) {
        project.anchors.mouthCenter[0] += rdx;
        project.anchors.mouthCenter[1] += rdy;
      }
      if (portraitAnalysis) {
        const m = portraitAnalysis.mouthBox;
        portraitAnalysis.mouthBox = [m[0] + rdx, m[1] + rdy, m[2], m[3]];
        if (project.anchors.mouthLine) {
          portraitAnalysis.mouthLine = { ...project.anchors.mouthLine };
        }
        if (project.autoRig) project.autoRig.mouthBox = [...portraitAnalysis.mouthBox];
      }
    } else {
      shiftLayers([id], rdx, rdy);
      if (project.physics?.chains) {
        const ch = project.physics.chains.find((c) => c.target === id || c.id === id);
        if (ch) {
          if (ch.pin) {
            ch.pin[0] += rdx;
            ch.pin[1] += rdy;
          }
          if (ch.points) {
            for (const pt of ch.points) {
              pt[0] += rdx;
              pt[1] += rdy;
            }
          }
        }
      }
    }
    if (isFacialLayer(id)) {
      selectedLayerId = '';
    } else {
      selectedLayerId = id;
    }
    if (project) project.isManualRig = true;
  }

  function onScaleSpriteLayer(id: string, dw: number, dh: number) {
    if (!project) return;
    const layer = project.layers.find((l) => l.id === id);
    if (!layer) return;
    const oldW = Math.max(1, layer.w);
    const oldH = Math.max(1, layer.h);
    layer.w = Math.max(16, Math.round(layer.w + dw));
    layer.h = Math.max(16, Math.round(layer.h + dh));
    const sx = layer.w / oldW;
    const sy = layer.h / oldH;
    const cx = layer.x + oldW / 2;
    const cy = layer.y + oldH / 2;
    for (const chain of project.physics?.chains || []) {
      if (chain.target !== id && chain.id !== id) continue;
      const scalePt = ([px, py]: [number, number]): [number, number] => [
        cx + (px - cx) * sx,
        cy + (py - cy) * sy,
      ];
      if (chain.pin) chain.pin = scalePt(chain.pin);
      if (chain.points) chain.points = chain.points.map(scalePt);
    }
  }

  function onRotateSpriteLayer(id: string, angle: number) {
    if (!project) return;
    const layer = project.layers.find((l) => l.id === id);
    if (!layer) return;
    const prev = layer.angle || 0;
    const delta = angle - prev;
    layer.angle = angle;
    const cx = layer.x + layer.w / 2;
    const cy = layer.y + layer.h / 2;
    const cos = Math.cos(delta);
    const sin = Math.sin(delta);
    const rot = ([px, py]: [number, number]): [number, number] => {
      const dx = px - cx;
      const dy = py - cy;
      return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
    };
    for (const chain of project.physics?.chains || []) {
      if (chain.target !== id && chain.id !== id) continue;
      if (chain.pin) chain.pin = rot(chain.pin);
      if (chain.points) chain.points = chain.points.map(rot);
    }
  }

  async function rebuildSpritesFromRig() {
    if (!project || !portraitAnalysis || rebuildingRig) return;
    rebuildingRig = true;
    importStatus = t.sowlivePortraitAnalyzing;
    let src = await sourceBitmap();
    try {
      if (!src) {
        if (!portraitBmp) throw new Error('no source image');
        src = portraitBmp;
      }
      portraitAnalysis = await rebuildSpritesForAnchors(src, project, project.anchors, portraitAnalysis);
      await repairProjectIrisFrames(project);
      project.layers = [...project.layers];
      selectedLayerId = '';
      await rebuildPreview();
      queueSave();
      importStatus = `${project.name} · ${t.sowliveRigUpdated}`;
    } catch (e) {
      importStatus = `${t.sowliveImportFatal}: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      if (src && src !== portraitBmp) {
        try {
          src.close();
        } catch {}
      }
      rebuildingRig = false;
    }
  }

  function addPresetMotions() {
    if (!project) return;
    const have = new Set(project.motions.map((m) => m.id));
    let added = 0;
    for (const m of presetMotions()) {
      if (have.has(m.name)) continue;
      project.motions.push({ id: m.name, file: m });
      added++;
    }
    project.motions = [...project.motions];
    if (added > 0) {
      void rebuildPreview();
      queueSave();
    }
    importStatus = `${t.sowliveMotionsTab}: +${added}`;
  }

  function psdThumbnail(node: HTMLImageElement, blob: Blob) {
    let url = URL.createObjectURL(blob);
    node.src = url;
    return {
      update(next: Blob) {
        URL.revokeObjectURL(url);
        node.src = url = URL.createObjectURL(next);
      },
      destroy() { URL.revokeObjectURL(url); }
    };
  }
  let allMotions = $state(false);
  const supportedMotions = $derived.by(() => {
    if (!project) return [];
    const bones = new Set<string>();
    for (const layer of project.layers) {
      if (layer.visible === false) continue;
      if (layer.bone) bones.add(layer.bone);
      for (const item of layer.boneWeights ?? []) if (item.weight > 0) bones.add(item.bone);
    }
    const layerIds = new Set(project.layers.filter(l => l.visible !== false).map(l => l.id));
    const chains = project.skeleton?.ik ?? [];
    return project.motions.filter(m => {
      if (['kick', 'stomp'].includes(m.id) && ![...bones].some(id => /foot|leg|thigh/i.test(id))) return false;
      return m.file.tracks.every(track => {
        if (track.target === 'ik') {
          const chain = chains.find(c => c.id === track.id);
          return !!chain && bones.has(chain.upper) && bones.has(chain.lower);
        }
        if (track.target === 'layer') return layerIds.has(track.id);
        if (track.target !== 'bone' || !/arm|hand|shoulder|thigh|calf|foot|leg/i.test(track.id)) return true;
        return bones.has(track.id);
      });
    });
  });
  const visibleMotions = $derived(allMotions ? project?.motions ?? [] : supportedMotions);
  let timelineId = $state('');
  let cursor = $state(0);
  const timelineMotion = $derived(visibleMotions.find(m => m.id === timelineId) ?? visibleMotions[0]);

  $effect(() => {
    if (tab !== 'motions') canvasRef?.clearScrub?.();
  });

  async function playMotion(id: string) {
    if (activePlayingMotion) stopMotion();
    const token = ++playbackToken;
    timelineId = id;
    cursor = 0;
    activePlayingMotion = id;
    const played = await canvasRef?.playMotion?.(id, 0, motionLoop);
    if (token !== playbackToken) return;
    if (!played) {
      activePlayingMotion = null;
      return;
    }
    const advance = () => {
      if (token !== playbackToken) return;
      const position = canvasRef?.motionPosition?.(id);
      if (position == null) {
        activePlayingMotion = null;
        cursor = timelineMotion?.file.duration ?? 0;
        return;
      }
      if (tab === 'motions') cursor = position;
      playbackFrame = requestAnimationFrame(advance);
    };
    playbackFrame = requestAnimationFrame(advance);
  }

  function stopMotion() {
    playbackToken++;
    cancelAnimationFrame(playbackFrame);
    cursor = 0;
    canvasRef?.clearScrub?.();
    activePlayingMotion = null;
    try {
      canvasRef?.stopMotion?.();
    } catch {}
  }

  async function onMotionPicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !project) return;
    try {
      const raw = JSON.parse(await file.text()) as SowMotionFile;
      const errors = validateSowMotion(raw);
      if (errors.length > 0) throw new Error(errors[0]);
      const base = String(raw.name || file.name.replace(/\.sowmotion\.json$/i, '')).toLowerCase().replace(/[^a-z0-9_]+/g, '_').slice(0, 32) || 'motion';
      let id = base;
      let n = 2;
      while (project.motions.some((m) => m.id === id)) id = `${base}_${n++}`;
      raw.name = id;
      raw.version = 2;
      project.motions.push({ id, file: raw });
      project.motions = [...project.motions];
      await rebuildPreview();
      queueSave();
      importStatus = `${t.sowliveMotionAdded}: ${id}`;
    } catch (e) {
      importStatus = `${t.sowliveMotionInvalid}: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  function deleteMotion(id: string) {
    if (!project) return;
    project.motions = project.motions.filter((m) => m.id !== id);
    void rebuildPreview();
    queueSave();
  }

  
  let mouthRebuildTimer: ReturnType<typeof setTimeout> | null = null;
  function queueMouthRebuild() {
    if (mouthRebuildTimer) clearTimeout(mouthRebuildTimer);
    mouthRebuildTimer = setTimeout(() => {
      mouthRebuildTimer = null;
      void onRigContoursChanged();
    }, 700);
  }
  function setMouthCut(w: number, h: number, commit = false) {
    if (!project) return;
    const cw = Math.min(2, Math.max(0.6, Math.round(w * 100) / 100));
    const ch = Math.min(2, Math.max(0.6, Math.round(h * 100) / 100));
    project.anchors = { ...project.anchors, mouthCut: { w: cw, h: ch } };
    queueSave();
    refreshLayerChange();
    if (commit) queueMouthRebuild();
  }

  let rigContoursTimer: ReturnType<typeof setTimeout> | null = null;
  let facialRigDirty = false;
  function onRigContoursChangedDebounced() {
    if (!project) return;
    facialRigDirty = true;
    if (rigContoursTimer) clearTimeout(rigContoursTimer);
    rigContoursTimer = setTimeout(() => {
      rigContoursTimer = null;
      if (!project) return;
      if (syncSlotsFromAnchors(project.slots, project.anchors, project.canvasW, project.canvasH) && project.skeleton) {
        syncBonesFromSlots(project.skeleton, project.slots);
        project.slots = [...project.slots];
        project.skeleton = { ...project.skeleton, bones: [...project.skeleton.bones] };
      }
      project.anchors = { ...project.anchors };
      refreshLayerChange();
    }, 120);
  }

  async function onRigContoursChanged(propagate = false) {
    if (!project || !portraitAnalysis || rebuildingRig) return;
    rebuildingRig = true;
    importStatus = t.sowlivePortraitAnalyzing;
    let src = await sourceBitmap();
    try {
      
      
      
      
      
      if (!src) {
        if (!portraitBmp) throw new Error('no source image');
        src = portraitBmp;
      }
      portraitAnalysis = await rebuildSpritesForAnchors(src, project, project.anchors, portraitAnalysis);
      await repairProjectIrisFrames(project);
      project.layers = [...project.layers];
      selectedLayerId = '';
      await rebuildPreview();
      queueSave();
      importStatus = `${project.name} · ${t.sowliveRigUpdated}`;
    } catch (e) {
      if (propagate) throw e;
      importStatus = `${t.sowliveImportFatal}: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      if (src && src !== portraitBmp) {
        try {
          src.close();
        } catch {}
      }
      rebuildingRig = false;
    }
  }

  function onRigEnd() {
    if (project && clampAllLayers(project)) {
      project.layers = [...project.layers];
    }
    if (!project) return;
    project.anchors = { ...project.anchors };
    project.isManualRig = true;
    const recutFaces = facialRigDirty;
    facialRigDirty = false;

    void (async () => {
      if (recutFaces) {
        await onRigContoursChanged();
      } else {
        await refreshBaseFromRig();
        await rebuildPreview();
        queueSave();
      }
      rigSnapshot = null;
    })();
  }

  function alignEyes() {
    if (!project) return;
    const a = project.anchors;
    const oldL: [number, number, number, number] = [...a.eyes[0]] as [number, number, number, number];
    const oldR: [number, number, number, number] = [...a.eyes[1]] as [number, number, number, number];
    const y0 = Math.round((a.eyes[0][1] + a.eyes[1][1]) / 2);
    const y1 = Math.round((a.eyes[0][3] + a.eyes[1][3]) / 2);
    a.eyes[0][1] = y0;
    a.eyes[0][3] = y1;
    a.eyes[1][1] = y0;
    a.eyes[1][3] = y1;
    const w = a.eyes[0][2] - a.eyes[0][0];
    a.eyes[1][2] = a.eyes[1][0] + w;
    
    const shift = (idx: 0 | 1, old: [number, number, number, number]) => {
      const dx = (a.eyes[idx][0] + a.eyes[idx][2]) / 2 - (old[0] + old[2]) / 2;
      const dy = (a.eyes[idx][1] + a.eyes[idx][3]) / 2 - (old[1] + old[3]) / 2;
      const c = a.eyeContours?.[idx];
      if (c && (dx || dy)) {
        c.opening = shiftPoly(c.opening, dx, dy);
        c.roi = shiftPoly(c.roi, dx, dy);
      }
      if (dx || dy) {
        const poly = a.browPolys?.[idx];
        if (poly && poly.length >= 3) {
          for (const pt of poly) {
            pt[0] += dx;
            pt[1] += dy;
          }
          syncBrowBox(a, idx as 0 | 1);
        } else {
          const bb = a.brows?.[idx];
          if (bb && bb[2] > bb[0] && bb[3] > bb[1]) {
            setBrowBox(a, idx as 0 | 1, [bb[0] + dx, bb[1] + dy, bb[2] + dx, bb[3] + dy]);
          }
        }
        const pp = a.pupils?.[idx];
        if (Array.isArray(pp)) {
          a.pupils![idx] = [pp[0] + dx, pp[1] + dy];
        }
      }
    };
    shift(0, oldL);
    shift(1, oldR);
    project.anchors = { ...a };
    onRigEnd();
  }

  function rotateWholeRig(targetDeg: number) {
    if (!project) return;
    const rad = (targetDeg * Math.PI) / 180;
    const oldHa = project.anchors.head.angle || 0;
    const delta = rad - oldHa;
    if (Math.abs(delta) < 1e-4) return;

    project.anchors.head.angle = rad;

    const hcx = project.anchors.head.cx;
    const hcy = project.anchors.head.cy;
    const cosD = Math.cos(delta);
    const sinD = Math.sin(delta);
    const rotPt = (px: number, py: number): [number, number] => {
      const dx = px - hcx;
      const dy = py - hcy;
      return [hcx + dx * cosD - dy * sinD, hcy + dx * sinD + dy * cosD];
    };

    for (let i = 0; i < 2; i++) {
      const eb = project.anchors.eyes[i];
      const ecx = (eb[0] + eb[2]) / 2;
      const ecy = (eb[1] + eb[3]) / 2;
      const ew = eb[2] - eb[0];
      const eh = eb[3] - eb[1];
      const [necx, necy] = rotPt(ecx, ecy);
      project.anchors.eyes[i] = [necx - ew / 2, necy - eh / 2, necx + ew / 2, necy + eh / 2];
    }

    if (!project.anchors.eyesAngle) project.anchors.eyesAngle = [rad, rad];
    else project.anchors.eyesAngle = [project.anchors.eyesAngle[0] + delta, project.anchors.eyesAngle[1] + delta];

    if (project.anchors.eyeContours) {
      for (const c of project.anchors.eyeContours) {
        if (c?.opening) {
          c.opening = c.opening.map(([px, py]) => rotPt(px, py));
        }
        if (c?.roi) {
          c.roi = c.roi.map(([px, py]) => rotPt(px, py));
        }
      }
    }

    if (project.anchors.mouthAngle === undefined) project.anchors.mouthAngle = rad;
    else project.anchors.mouthAngle += delta;

    if (project.anchors.mouthLine) {
      const [mcx, mcy] = rotPt(project.anchors.mouthLine.cx, project.anchors.mouthLine.cy);
      project.anchors.mouthLine.cx = mcx;
      project.anchors.mouthLine.cy = mcy;
      project.anchors.mouthLine.angle += delta;
    }

    if (project.anchors.mouth) {
      const mb = project.anchors.mouth;
      const mcx = (mb[0] + mb[2]) / 2;
      const mcy = (mb[1] + mb[3]) / 2;
      const mw = mb[2] - mb[0];
      const mh = mb[3] - mb[1];
      const [nmcx, nmcy] = rotPt(mcx, mcy);
      project.anchors.mouth = [nmcx - mw / 2, nmcy - mh / 2, nmcx + mw / 2, nmcy + mh / 2];
    }

    if (project.anchors.mouthCenter) {
      const [mcx, mcy] = rotPt(project.anchors.mouthCenter[0], project.anchors.mouthCenter[1]);
      project.anchors.mouthCenter = [mcx, mcy];
    }

    if (project.anchors.jawAngle === undefined) project.anchors.jawAngle = rad;
    else project.anchors.jawAngle += delta;

    if (project.anchors.neckAngle === undefined) project.anchors.neckAngle = rad;
    else project.anchors.neckAngle += delta;

    if (project.anchors.browPolys) {
      for (const poly of project.anchors.browPolys) {
        if (!Array.isArray(poly)) continue;
        for (let i = 0; i < poly.length; i++) {
          const [rx, ry] = rotPt(poly[i][0], poly[i][1]);
          poly[i] = [rx, ry];
        }
      }
      syncBrowBox(project.anchors, 0);
      syncBrowBox(project.anchors, 1);
    } else if (project.anchors.brows) {
      project.anchors.brows = project.anchors.brows.map((bb) => {
        if (!bb || bb[2] <= bb[0] || bb[3] <= bb[1]) return bb;
        const bcx = (bb[0] + bb[2]) / 2;
        const bcy = (bb[1] + bb[3]) / 2;
        const bw = bb[2] - bb[0];
        const bh = bb[3] - bb[1];
        const [nbcx, nbcy] = rotPt(bcx, bcy);
        return [nbcx - bw / 2, nbcy - bh / 2, nbcx + bw / 2, nbcy + bh / 2];
      }) as typeof project.anchors.brows;
    }
    if (project.anchors.pupils) {
      project.anchors.pupils = project.anchors.pupils.map((pt) =>
        Array.isArray(pt) ? rotPt(pt[0], pt[1]) : pt,
      ) as typeof project.anchors.pupils;
    }

    project.anchors.chest.angle = (project.anchors.chest.angle || 0) + delta;

    for (const l of project.layers) {
      if (l.id === 'portrait' || l.id === 'base') continue;
      const lcx = l.x + l.w / 2;
      const lcy = l.y + l.h / 2;
      const [nlcx, nlcy] = rotPt(lcx, lcy);
      l.x = Math.round(nlcx - l.w / 2);
      l.y = Math.round(nlcy - l.h / 2);
      l.angle = ((l.angle || 0) + delta) % (Math.PI * 2);
      for (const chain of project.physics?.chains || []) {
        if (chain.target !== l.id && chain.id !== l.id) continue;
        if (chain.pin) chain.pin = rotPt(chain.pin[0], chain.pin[1]);
        if (chain.points) chain.points = chain.points.map(([px, py]) => rotPt(px, py));
      }
    }

    project.anchors = { ...project.anchors };
    rebuildPreview();
    queueSave();
  }

  function mouthReady(): boolean {
    return !!project?.layers.some((l) => l.role === 'mouth' && (l.frames?.length || 0) >= 3);
  }

  function eyesReadyCount(): number {
    if (!project) return 0;
    return project.layers.filter((l) => (l.role === 'eye_L' || l.role === 'eye_R' || l.role === 'eyes') && l.visible).length;
  }

  function isFacialLayer(id: string): boolean {
    return (
      id === 'portrait' ||
      id === 'base' ||
      id === 'head' ||
      id === 'mouth' ||
      id.startsWith('eye_') ||
      id.startsWith('iris_') ||
      id.startsWith('mouth_') ||
      id.startsWith('patch_')
    );
  }

  function toggleLayerVisibility(id: string) {
    if (!project) return;
    const layer = project.layers.find((l) => l.id === id);
    if (!layer) return;
    layer.visible = !layer.visible;
    project.layers = [...project.layers];
    queueSave();
    refreshLayerChange();
  }

  function moveLayer(id: string, direction: -1 | 1) {
    if (!project) return;
    const layers = [...project.layers];
    const index = layers.findIndex((l) => l.id === id);
    if (index < 0) return;
    let next = index + direction;
    while (next >= 0 && next < layers.length && isFacialLayer(layers[next].id)) next += direction;
    if (next < 0 || next >= layers.length) return;
    [layers[index], layers[next]] = [layers[next], layers[index]];
    project.layers = layers;
    queueSave();
    refreshLayerChange();
  }

  async function restoreEyeAfterIrisRemoval(p: SowStudioProject, side: 'L' | 'R', irisLayer: SowStudioLayer): Promise<boolean> {
    const eye = p.layers.find((l) => l.id === `eye_${side}`);
    if (!eye) return false;
    const analysis = portraitAnalysis ?? (p.anchors ? analysisFromAnchors(p.anchors, p.canvasW || 512, p.canvasH || 768) : null);
    if (eye.origin !== 'custom' && p.source && analysis) {
      let sourceBmp: ImageBitmap | null = null;
      try {
        sourceBmp = await decodeImage(p.source);
        const result = await buildSingleEyeFrames(sourceBmp, analysis, side);
        if (result) {
          eye.blob = result.frames.open;
          for (let i = 0; i < (eye.frames?.length || 0); i++) {
            const parsed = parseVariantName(eye.frames![i]);
            const state = String(eye.visemes?.[i] || (parsed?.kind === 'eye' ? parsed.state : '')).toLowerCase();
            if (state !== 'surprise') continue;
            const frameId = eye.frames![i].replace(/^textures\//, '').replace(/\.(png|webp|jpe?g)$/i, '');
            const frameLayer = p.layers.find((l) => l.id === frameId);
            if (frameLayer && frameLayer.origin !== 'custom') frameLayer.blob = result.frames.surprise;
          }
          p.layers = [...p.layers];
          return true;
        }
      } catch {} finally {
        try {
          sourceBmp?.close();
        } catch {}
      }
    }
    let eyeBmp: ImageBitmap | null = null;
    let irisBmp: ImageBitmap | null = null;
    try {
      eyeBmp = await decodeImage(eye.blob);
      irisBmp = await decodeImage(irisLayer.blob);
      const canvas = document.createElement('canvas');
      canvas.width = eyeBmp.width;
      canvas.height = eyeBmp.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(eyeBmp, 0, 0);
      ctx.drawImage(irisBmp, 0, 0, eye.w, eye.h);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) return false;
      eye.blob = blob;
      const surprise = p.layers.find((l) => l.id === `eye_${side}_surprise`);
      if (surprise) {
        let surpriseBmp: ImageBitmap | null = null;
        try {
          surpriseBmp = await decodeImage(surprise.blob);
          const sc = document.createElement('canvas');
          sc.width = surpriseBmp.width;
          sc.height = surpriseBmp.height;
          const sctx = sc.getContext('2d');
          if (sctx) {
            sctx.drawImage(surpriseBmp, 0, 0);
            sctx.drawImage(irisBmp, 0, 0, surprise.w, surprise.h);
            const sblob = await new Promise<Blob | null>((resolve) => sc.toBlob(resolve, 'image/png'));
            if (sblob) surprise.blob = sblob;
          }
        } catch {} finally {
          try {
            surpriseBmp?.close();
          } catch {}
        }
      }
      p.layers = [...p.layers];
      return true;
    } catch {
      return false;
    } finally {
      try {
        eyeBmp?.close();
      } catch {}
      try {
        irisBmp?.close();
      } catch {}
    }
  }

  async function removeProjectLayer(id: string) {
    if (!project) return;
    if (project.layers.length <= 1) {
      importStatus = t.sowliveDeleteLayerLast;
      return;
    }
    if (id === 'portrait' || id === 'base' || id === 'head') {
      importStatus = t.sowliveDeleteLayerCore;
      return;
    }
    const layer = project.layers.find((l) => l.id === id);
    if (!layer) return;
    const ok = await dialogStore.confirm(
      t.sowliveDeleteLayerTitle,
      t.sowliveDeleteLayerText.replace('{name}', id),
      t.sowliveDeleteLayer,
      i18n.t.common.dialogCancel,
      true,
    );
    if (!ok) return;

    let restoreOk = true;
    if (layer.role === 'iris_L' || layer.role === 'iris_R') {
      restoreOk = await restoreEyeAfterIrisRemoval(project, layer.role === 'iris_L' ? 'L' : 'R', layer);
    }

    for (const l of project.layers) {
      if (l.mask === id) l.mask = '';
      if (l.parent === id) l.parent = undefined;
      if (l.follow === id) l.follow = undefined;
    }
    if (project.physics?.chains) {
      project.physics.chains = project.physics.chains.filter((c) => c.target !== id && c.id !== id);
    }
    if (project.parts) {
      for (const group of project.parts) {
        group.options = group.options.filter((option) => option !== id);
        if (group.default === id) group.default = group.options[0];
      }
    }
    if (project.outfits) {
      for (const outfit of project.outfits) {
        if (Array.isArray(outfit.visible)) outfit.visible = outfit.visible.filter((entry) => entry !== id);
        if (outfit.parts) {
          for (const [key, value] of Object.entries(outfit.parts)) {
            if (value === id) delete outfit.parts[key];
          }
        }
      }
    }
    project.layers = project.layers.filter((l) => l.id !== id);
    if (selectedLayerId === id) selectedLayerId = '';
    if (draggedLayerId === id) draggedLayerId = null;
    await rebuildPreview();
    queueSave();
    importStatus = restoreOk
      ? t.sowliveDeleteLayerDone.replace('{name}', id)
      : t.sowliveDeleteIrisRestoreFailed;
  }

  let draggedLayerId = $state<string | null>(null);

  function reorderLayerBefore(sourceId: string, targetId: string) {
    if (!project || sourceId === targetId) return;
    const layers = [...project.layers];
    const from = layers.findIndex((l) => l.id === sourceId);
    if (from < 0) return;
    const [item] = layers.splice(from, 1);
    const to = layers.findIndex((l) => l.id === targetId);
    if (to < 0) return;
    layers.splice(to, 0, item);
    project.layers = layers;
    queueSave();
    refreshLayerChange();
  }

  function onLayerDragStart(event: DragEvent, id: string) {
    draggedLayerId = id;
    try {
      event.dataTransfer?.setData('text/plain', id);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    } catch {}
  }

  function onLayerDrop(event: DragEvent, targetId: string) {
    event.preventDefault();
    const source = draggedLayerId || event.dataTransfer?.getData('text/plain') || '';
    draggedLayerId = null;
    if (source) reorderLayerBefore(source, targetId);
  }

  function toggleLayerLock(id: string) {
    if (!project) return;
    const layer = project.layers.find((l) => l.id === id);
    if (!layer) return;
    layer.locked = !layer.locked;
    project.layers = [...project.layers];
    queueSave();
  }

  function toggleLayerSolo(id: string) {
    if (!project) return;
    const layer = project.layers.find((l) => l.id === id);
    if (!layer) return;
    layer.solo = !layer.solo;
    project.layers = [...project.layers];
    queueSave();
    refreshLayerChange();
  }

  function layerBoxes() {
    if (!project) return [];
    
    return project.layers
      .filter((l) => !isFacialLayer(l.id))
      .map((l) => ({ id: l.id, x: l.x, y: l.y, w: l.w, h: l.h, angle: l.angle || 0, visible: l.visible, locked: l.locked === true }));
  }

  let returningHome = $state(false);

  function clearEditor() {
    saveRevision++;
    if (!project) return;
    const { id, name } = project;
    if (saveTimer) clearTimeout(saveTimer);
    if (previewTimer) clearTimeout(previewTimer);
    if (mouthRebuildTimer) clearTimeout(mouthRebuildTimer);
    if (rigContoursTimer) clearTimeout(rigContoursTimer);
    saveTimer = previewTimer = mouthRebuildTimer = rigContoursTimer = null;
    stopTalk();
    stopMotion();
    facialRigDirty = false;
    portraitAnalysis = null;
    selectedLayerId = '';
    dirty = false;
    importStatus = '';
    exportMsg = '';
    tab = 'layers';
    stageMode = 'preview';
    portraitGuide = 0;
    project = null;
    selectedSaved = '';
    selectedVersion = '';
    versions = [];
    portraitBmp?.close?.();
    portraitBmp = null;
    previewFiles = null;
    previewStatus = 'idle';
    undoStack = [];
    redoStack = [];
    lastHistorySnapshot = null;
    try {
      const last = localStorage.getItem('sow_sowlive_last_project');
      if (last === id || last === name) localStorage.removeItem('sow_sowlive_last_project');
    } catch {}
    refreshSpriteThumbs();
  }

  async function selectSavedProject(value: string) {
    if (value) return loadSaved(value);
    if (!project || returningHome) return;
    const current = project;
    returningHome = true;
    try {
      if (mouthRebuildTimer || rigContoursTimer || facialRigDirty) {
        if (mouthRebuildTimer) clearTimeout(mouthRebuildTimer);
        if (rigContoursTimer) clearTimeout(rigContoursTimer);
        mouthRebuildTimer = rigContoursTimer = null;
        if (syncSlotsFromAnchors(current.slots, current.anchors, current.canvasW, current.canvasH) && current.skeleton) {
          syncBonesFromSlots(current.skeleton, current.slots);
        }
        await onRigContoursChanged(true);
      }
      if (current !== project) return;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = null;
      await saveNow(false, true);
      if (current === project) clearEditor();
    } catch (error) {
      selectedSaved = project?.id || '';
      sow_toast(String(error), t.sowliveSaveFailed, 'error');
    } finally {
      returningHome = false;
    }
  }

  async function deleteCurrent() {
    if (!project) return;
    const name = project.name;
    const id = project.id;
    const ok = await dialogStore.confirm(
      t.sowliveDeleteProject,
      `${t.sowliveDeleteProject}: ${name}`,
      t.sowliveDeleteProject,
      undefined,
      true,
    );
    if (!ok || project?.id !== id) return;
    clearEditor();
    void deleteStudioProject(id).then(refreshSaved);
  }

  $effect(() => {
    if (driverRemove) {
      driverRemove();
      driverRemove = null;
    }
    if (!canvasRef?.useDriver || previewStatus !== 'ready') return;
    const offsets: Record<string, number> = {};
    if (Math.abs(breath) > 0.001) offsets.SowBreath = breath;
    if (Math.abs(yaw) > 0.001) offsets.SowAngleX = yaw;
    if (Math.abs(pitch) > 0.001) offsets.SowAngleY = pitch;
    if (Math.abs(tilt) > 0.001) offsets.SowAngleZ = tilt;
    if (Math.abs(cheek) > 0.001) offsets.SowCheek = cheek;
    if (liveAction === 'winkL') {
      offsets.SowEyeLOpen = -0.95;
      offsets.SowEyeLSmile = 0.95;
      offsets.SowEyeROpen = 1;
    } else if (liveAction === 'winkR') {
      offsets.SowEyeROpen = -0.95;
      offsets.SowEyeRSmile = 0.95;
      offsets.SowEyeLOpen = 1;
    } else if (liveAction === 'half') {
      offsets.SowEyeLOpen = -0.42;
      offsets.SowEyeROpen = -0.42;
    } else if (liveAction === 'smile') {
      offsets.SowEyeLOpen = -0.95;
      offsets.SowEyeROpen = -0.95;
      offsets.SowEyeLSmile = 0.95;
      offsets.SowEyeRSmile = 0.95;
    }
    if (Math.abs(testEyeOpen - 1.0) > 0.01) {
      const v = testEyeOpen - 1.0;
      offsets.SowEyeLOpen = (offsets.SowEyeLOpen ?? 0) + v;
      offsets.SowEyeROpen = (offsets.SowEyeROpen ?? 0) + v;
    }
    if (testMouthOpen > 0.01 && !talking) {
      offsets.SowMouthOpen = testMouthOpen;
    }
    if (Object.keys(offsets).length === 0) return;
    try {
      driverRemove = canvasRef.useDriver({
        order: 4,
        update: (frame: { add: (o: Record<string, number>) => void }) => frame.add(offsets),
      });
    } catch {}
  });

  $effect(() => {
    const offsets = { ...faceParamOffsets };
    if (!canvasRef?.useDriver || previewStatus !== 'ready' || Object.keys(offsets).length === 0) return;
    const remove = canvasRef.useDriver({
      order: 6,
      update: (frame: { add: (offsets: Record<string, number>) => void }) => frame.add(offsets),
    });
    return () => {
      try {
        remove();
      } catch {}
    };
  });

  onMount(() => {
    void importRestoredStudioProjects()
      .then((restored) => {
        if (restored.written > 0) void refreshSaved();
      })
      .catch(() => {});
    void refreshSaved();
    void refreshPartsLibrary();
    try {
      if (initialPath) {
        void importDroppedPath(initialPath);
      } else {
        const last = localStorage.getItem('sow_sowlive_last_project');
        if (last && !project) void loadSaved(last);
      }
    } catch {}
    if (!isTauri()) return;
    let unlisten: (() => void) | null = null;
    let disposed = false;
    void (async () => {
      try {
        const { getCurrentWebview } = await import('@tauri-apps/api/webview');
        const stop = await getCurrentWebview().onDragDropEvent((event) => {
          const payload = event.payload;
          if (payload.type === 'enter' || payload.type === 'over') {
            dragActive = true;
            return;
          }
          if (payload.type === 'leave') {
            dragActive = false;
            return;
          }
          dragActive = false;
          const path = payload.paths?.[0];
          if (path) void importDroppedPath(path);
        });
        if (disposed) {
          try {
            const r = (stop as any)?.();
            if (r && typeof r.catch === 'function') r.catch(() => {});
          } catch {}
        } else {
          unlisten = stop;
        }
      } catch {}
    })();
    return () => {
      disposed = true;
      dragActive = false;
      try {
        const r = (unlisten as any)?.();
        if (r && typeof r.catch === 'function') r.catch(() => {});
      } catch {}
      unlisten = null;
    };
  });

  onDestroy(() => {
    stopMotion();
    stopTalk();
    if (saveTimer) clearTimeout(saveTimer);
    if (previewTimer) clearTimeout(previewTimer);
    if (mouthRebuildTimer) clearTimeout(mouthRebuildTimer);
    if (rigContoursTimer) clearTimeout(rigContoursTimer);
    if (driverRemove) driverRemove();
    if (dirty && project) void saveStudioProject(project).catch(() => {});
    portraitBmp?.close?.();
    for (const u of Object.values(spriteThumbUrls)) {
      try {
        URL.revokeObjectURL(u);
      } catch {}
    }
  });
</script>

{#if project && neuralOpen}
  <SoWLiveNeural save={saveExportBlob} source={project} close={()=>neuralOpen=false} accept={acceptRig}/>
{/if}

<svelte:window ondragend={() => (dragActive = false)} onkeydown={handleStudioKeydown} />
<div
  class="sowlive-root"
  role="region"
  aria-label={t.sowliveStudioAria}
  ondragenter={(e) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragActive = true;
  }}
  ondragover={(e) => {
    if (isFileDrag(e)) e.preventDefault();
  }}
  ondrop={onDrop}
>
  {#if dragActive}
    <div class="pointer-events-none fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center">
      <div class="rounded-2xl border-2 border-dashed border-[var(--accent)] bg-black/70 px-10 py-8 flex flex-col items-center gap-2">
        <ScanFace class="w-10 h-10 text-[var(--accent)]" />
        <p class="text-sm font-bold text-white">{t.sowlivePortraitDrop}</p>
      </div>
    </div>
  {/if}
  {#if emotionSheetOpen}
    <div class="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div class="w-full max-w-5xl max-h-[90vh] rounded-2xl border border-white/15 bg-[#0b0d12]/95 shadow-2xl flex flex-col overflow-hidden">
        <div class="flex items-center gap-3 px-4 py-3 border-b border-white/10">
          <div class="min-w-0">
            <p class="text-sm font-black text-white">{t.sowliveEmotionSheet}</p>
            <p class="text-[11px] text-white/45">
              {emotionSheetBusy
                ? t.sowliveEmotionSheetBuilding.replace('{done}', String(emotionSheetProgress))
                : t.sowliveEmotionSheetHint}
            </p>
          </div>
          <button
            type="button"
            class="ml-auto h-7 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white/70 cursor-pointer"
            onclick={() => (emotionSheetOpen = false)}
          >
            {t.sowliveEmotionSheetClose}
          </button>
        </div>
        <div class="overflow-y-auto p-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {#each CANONICAL_EMOTIONS as id}
            <button
              type="button"
              class="rounded-xl border bg-black/40 overflow-hidden text-left cursor-pointer transition-colors {selectedEmotion === id ? 'border-[var(--accent)]' : 'border-white/10 hover:border-white/30'}"
              onclick={() => { testEmotion(id); emotionSheetOpen = false; }}
            >
              <div class="aspect-[3/4] flex items-center justify-center bg-black/60">
                {#if emotionSheetImages[id]}
                  <img src={emotionSheetImages[id]} alt={id} class="h-full w-full object-contain" />
                {:else}
                  <span class="text-[10px] text-white/25">{id}</span>
                {/if}
              </div>
              <p class="px-2 py-1 text-[10px] font-bold text-white/75 truncate">{id}</p>
            </button>
          {/each}
        </div>
      </div>
    </div>
  {/if}
  <input bind:this={importInput} type="file" class="hidden" accept="image/png,image/webp,image/jpeg,.sowlive,.zip,.psd" onchange={onImportPicked} />
  <input bind:this={replaceBaseInput} type="file" class="hidden" accept="image/png,image/webp,image/jpeg" onchange={onReplaceBasePicked} />
  <input bind:this={importAnchorsInput} type="file" class="hidden" accept=".json,application/json" onchange={onImportAnchorsPicked} />
  <input bind:this={accessoryInput} type="file" class="hidden" accept="image/png,image/webp" onchange={onAccessoryPicked} />
  <input bind:this={emotionEffectInput} type="file" class="hidden" accept="image/png,image/webp" onchange={onEmotionEffectPicked} />
  <input bind:this={singleVariantInput} type="file" class="hidden" accept="image/png,image/webp" onchange={onSingleVariantPicked} />
  <input bind:this={batchVariantInput} type="file" class="hidden" multiple accept="image/png,image/webp,.psd,image/vnd.adobe.photoshop" onchange={onBatchVariantsPicked} />
  {#if project}
  <div class="sowlive-topbar">
    <div class="flex items-center gap-2">
      <div class="min-w-0 mr-auto flex flex-col justify-center">
          <div class="flex items-center gap-2">
            <input
              type="text"
              class="bg-transparent border-b border-transparent hover:border-white/20 focus:border-[var(--accent)] outline-none text-sm font-black text-white px-1 py-0.5 transition-colors rounded max-w-xs"
              value={project.name}
              onchange={async (e) => {
                if (!project) return;
                const oldName = project.name;
                const newName = (e.currentTarget as HTMLInputElement).value.trim() || 'project';
                if (!oldName || oldName === newName) return;
                if (await projectNameExists(newName)) {
                  importStatus = t.sowliveNameTaken;
                  project = { ...project, name: oldName };
                  return;
                }
                try {
                  await saveNow();
                  const result = await renameStudioProject(project.id, newName);
                  if (result !== 'ok') {
                    importStatus = result === 'exists' ? t.sowliveNameTaken : t.sowliveProjectOpenFailed;
                    project = { ...project, name: oldName };
                    return;
                  }
                  project = { ...project, name: newName };
                  selectedSaved = project.id;
                  await saveNow();
                  importStatus = `${t.sowliveProjectSaved}: ${newName}`;
                } catch (err) {
                  importStatus = `${t.sowliveSaveFailed}: ${err instanceof Error ? err.message : String(err)}`;
                  project = { ...project, name: oldName };
                }
              }}
            />
          </div>
        <div class="text-[11px] text-white/45 truncate mt-0.5 flex items-center gap-2">

          {#if project}
            <span class="shrink-0 inline-flex items-center gap-1 text-[10px] text-white/55">

              {dirty ? t.sowliveAutosaving : t.sowliveAutosaved}
            </span>
          {/if}
        </div>
      </div>
        <button class="h-9 w-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center cursor-pointer disabled:opacity-35" disabled={undoStack.length === 0} onclick={undo} title="Undo (Ctrl+Z)" aria-label="Undo (Ctrl+Z)">
          <Undo2 class="w-3.5 h-3.5 text-white/80" />
        </button>
        <button class="h-9 w-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center cursor-pointer disabled:opacity-35" disabled={redoStack.length === 0} onclick={redo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo (Ctrl+Shift+Z)">
          <Redo2 class="w-3.5 h-3.5 text-white/80" />
        </button>
        {#if project?.layers.some(l=>l.id==='portrait'&&l.visible)}
          <button class="h-9 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-1.5 text-[11px] font-bold cursor-pointer" onclick={()=>neuralOpen=true}>
            <Sparkles size={14}/>{i18n.t.neuralRig.neuralRig}
          </button>
        {/if}
        <button class="h-9 px-3 rounded-lg bg-[var(--accent-soft)] hover:brightness-110 border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer" onclick={() => void saveNow(true)}>
          <Save class="w-3.5 h-3.5" />
          {t.sowliveSaveProject}
        </button>
        <div class="sowlive-menu-wrap">
          <button
            class="h-9 w-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center cursor-pointer"
            onclick={() => (topMenuOpen = !topMenuOpen)}
            title="More actions"
            aria-label="More actions"
            aria-expanded={topMenuOpen}
          >
            <Ellipsis class="w-4 h-4 text-white/80" />
          </button>
          {#if topMenuOpen}
            <button class="sowlive-menu-backdrop" onclick={() => (topMenuOpen = false)} aria-label="Close menu" tabindex="-1"></button>
            {@const closeMenu = () => (topMenuOpen = false)}
            <div class="sowlive-menu" role="menu">
              <button role="menuitem" onclick={() => { closeMenu(); void newProject(); }}><Plus class="w-3.5 h-3.5" />{t.sowliveStudioNew}</button>
              <button role="menuitem" onclick={() => { closeMenu(); importInput?.click(); }}><Upload class="w-3.5 h-3.5" />{t.sowlivePortraitImport}</button>
              <button role="menuitem" onclick={() => { closeMenu(); duplicateProject(); }}><Copy class="w-3.5 h-3.5" />{t.sowliveDuplicateProject}</button>
              <button role="menuitem" onclick={() => { closeMenu(); replaceBaseInput?.click(); }}><RefreshCw class="w-3.5 h-3.5" />{t.sowliveReplaceBase}</button>
              <div class="sowlive-menu-sep"></div>
              <button role="menuitem" onclick={() => { closeMenu(); void saveVersion(); }}><History class="w-3.5 h-3.5" />{t.sowliveSaveVersion}</button>
              <button role="menuitem" onclick={() => { closeMenu(); tab = 'export'; }}><Download class="w-3.5 h-3.5" />{t.sowliveExportTab}</button>
                  <button role="menuitem" onclick={() => { closeMenu(); void exportFullProject(); }}><FolderOpen class="w-3.5 h-3.5" />{t.sowliveProjectExport}</button>
              <button role="menuitem" onclick={() => { closeMenu(); void exportModel(); }}><Download class="w-3.5 h-3.5" />{t.sowliveStudioExport}</button>
              <button role="menuitem" onclick={() => { closeMenu(); void exportModelFile(); }}><Download class="w-3.5 h-3.5" />{t.sowliveExportFile}</button>
              <div class="sowlive-menu-sep"></div>
              <button role="menuitem" onclick={() => { closeMenu(); void exportAnchorsPresetJson(); }}><Download class="w-3.5 h-3.5" />{t.sowliveExportAnchors}</button>
              <button role="menuitem" onclick={() => { closeMenu(); importAnchorsInput?.click(); }}><Upload class="w-3.5 h-3.5" />{t.sowliveImportAnchors}</button>
            </div>
          {/if}
        </div>
        <button
          class="h-9 w-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center cursor-pointer"
          onclick={() => (inspectorCollapsed = !inspectorCollapsed)}
          use:tooltip={{ text: inspectorCollapsed ? t.sowliveShowInspector : t.sowliveHideInspector, position: 'bottom' }}
          aria-label={inspectorCollapsed ? t.sowliveShowInspector : t.sowliveHideInspector}
          aria-pressed={!inspectorCollapsed}
        >
          {#if inspectorCollapsed}<PanelRightOpen class="w-4 h-4 text-white/80" />{:else}<PanelRightClose class="w-4 h-4 text-white/80" />{/if}
        </button>
        <button
          class="h-9 w-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center cursor-pointer"
          onclick={() => (guideOpen = true)}
          use:tooltip={{ text: t.sowliveGuideOpen, position: 'bottom' }}
          aria-label={t.sowliveGuideOpen}
        >
          <HelpCircle class="w-4 h-4 text-white/80" />
        </button>
    </div>
    {#if savedList.length > 0 || versions.length > 0}
      <div class="project-switcher flex flex-wrap items-center gap-2">
        {#if savedList.length > 0}
          <div class="flex items-center gap-2 flex-1 min-w-48">
            <FolderOpen class="w-3.5 h-3.5 text-white/40 shrink-0" />
            <SowSelect
              bind:value={selectedSaved}
              options={[{ value: '', label: t.sowliveOpenSaved }, ...savedList.map((s) => ({ value: s.id, label: s.name, sublabel: `${s.layers} · ${new Date(s.updatedAt).toLocaleDateString()}` }))]}
              class="text-[11px] flex-1 min-w-40"
              disabled={returningHome || rebuildingRig || psdBusy}
              onchange={(v: string) => void selectSavedProject(v)}
            />
            {#if project}
              <button class="w-8 h-8 rounded-lg bg-white/5 hover:bg-rose-500/20 border border-white/10 flex items-center justify-center cursor-pointer shrink-0" onclick={deleteCurrent} use:tooltip={{ text: t.sowliveDeleteProject, position: 'top' }}>
                <Trash2 class="w-3.5 h-3.5 text-rose-300" />
              </button>
            {/if}
          </div>
        {/if}
        {#if project && versions.length > 0}
          <div class="flex items-center gap-2 flex-1 min-w-48">
            <History class="w-3.5 h-3.5 text-white/40 shrink-0" />
            <SowSelect
              bind:value={selectedVersion}
              options={[{ value: '', label: t.sowliveVersions }, ...versions.map((v) => ({ value: v.id, label: v.label || new Date(v.updatedAt).toLocaleString(), sublabel: `${v.layers} · ${new Date(v.updatedAt).toLocaleDateString()}` }))]}
              class="text-[11px] flex-1 min-w-40"
            />
            {#if selectedVersion}
              {#each versions.filter((v) => v.id === selectedVersion) as v}
                <button class="w-8 h-8 rounded-lg bg-[var(--accent-soft)] hover:brightness-110 border border-[var(--accent-glow)] flex items-center justify-center cursor-pointer shrink-0" onclick={() => void restoreVersion(v.id)} use:tooltip={{ text: t.sowliveRestoreVersion, position: 'top' }}>
                  <RotateCcw class="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                </button>
                <button class="w-8 h-8 rounded-lg bg-white/5 hover:bg-rose-500/20 border border-white/10 flex items-center justify-center cursor-pointer shrink-0" onclick={() => void removeVersion(v.id, v.label)} use:tooltip={{ text: t.sowliveDeleteVersion, position: 'top' }}>
                  <Trash2 class="w-3.5 h-3.5 text-rose-300" />
                </button>
              {/each}
            {/if}
          </div>
        {/if}
        {#if importStatus || exportMsg}
          <span class="w-full text-[10px] leading-relaxed {exportMsg && !importStatus ? 'text-white/85' : 'text-white/55'}">{exportMsg && !importStatus ? exportMsg : importStatus}{#if importStatus && exportMsg} · {exportMsg}{/if}</span>
        {/if}
      </div>
    {:else}
      {#if importStatus}
        <p class="mt-2 text-[10px] text-white/55 leading-relaxed">{importStatus}</p>
      {/if}
      {#if exportMsg}
        <p class="mt-1 text-[10px] text-white/85 leading-relaxed">{exportMsg}</p>
      {/if}
    {/if}
  </div>
  {/if}

  {#if !project}
    <div class="sowlive-empty-wrap">
      <div class="sowlive-empty">
        <div class="sowlive-empty-icon">
          <ScanFace class="w-11 h-11" />
        </div>
        <div class="sowlive-empty-copy">
          <h2>{t.sowlivePortraitDrop}</h2>
          <p class="sowlive-empty-desc">{t.sowlivePortraitDropHint}</p>
          <div class="sowlive-empty-actions" role="presentation" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()}>
            <button class="sowlive-primary" onclick={() => importInput?.click()}>
              <Upload class="w-4 h-4" />
              {t.sowlivePortraitImport}
            </button>
            <button class="sowlive-secondary" onclick={() => void newProject()}>
              <Plus class="w-4 h-4" />
              {t.sowliveStudioNew}
            </button>
          </div>
          <div class="sowlive-levels">
            <div><strong>PNG</strong><span>{t.sowliveLevelPng}</span></div>
            <div><strong>PSD</strong><span>{t.sowliveLevelPsd}</span></div>
            <div><strong>Bones</strong><span>{t.sowliveLevelBody}</span></div>
          </div>
          <div class="sowlive-empty-extra" role="presentation" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()}>
            {#if savedList.length > 0}
              <div class="sowlive-empty-open">
                <FolderOpen class="w-3.5 h-3.5 text-white/40 shrink-0" />
                <SowSelect
                  bind:value={selectedSaved}
                  options={[{ value: '', label: t.sowliveOpenSaved }, ...savedList.map((s) => ({ value: s.id, label: s.name, sublabel: `${s.layers} · ${new Date(s.updatedAt).toLocaleDateString()}` }))]}
                  class="text-[11px] flex-1 min-w-0"
                  disabled={returningHome || rebuildingRig || psdBusy}
                  onchange={(v: string) => void selectSavedProject(v)}
                />
              </div>
            {/if}
            <button class="sowlive-guide-link" onclick={() => (guideOpen = true)}>
              <HelpCircle class="w-3.5 h-3.5" />
              {t.sowliveGuideOpen}
            </button>
          </div>
          {#if importStatus}
            <p class="sowlive-empty-status">{importStatus}</p>
          {/if}
          {#if exportMsg}
            <p class="sowlive-empty-status is-ok">{exportMsg}</p>
          {/if}
        </div>
      </div>
    </div>
  {:else}
    {#if portraitGuide}
      <div class="guide-bar">
        <span>{portraitGuide} / 3 · {portraitGuide === 1 ? (t.sowliveGuideFace) : portraitGuide === 2 ? (t.sowliveGuideSpeech) : (t.sowliveGuideFinish)}</span>
        {#if portraitGuide > 1}<button onclick={() => guide(portraitGuide - 1)}>{t.sowlivePrevious}</button>{/if}
        <button onclick={() => portraitGuide = 0}>{t.sowliveDismiss}</button>
        <button class="glass-button-primary" onclick={async () => {
          if (portraitGuide < 3) guide(portraitGuide + 1);
          else { await saveNow(true); if (!dirty) portraitGuide = 0; }
        }}>{portraitGuide === 3 ? t.sowliveSaveProject : t.sowliveNext}</button>
      </div>
    {/if}
    <div class:canvas-only={canvasOnly} class="sowlive-shell"  class:inspector-collapsed={inspectorCollapsed}>
      <aside class="sowlive-rail">
        <nav class="sowlive-rail-nav" aria-label={t.sowliveStudioAria}>
          <button class:active={tab === 'layers'} onclick={() => {tab = 'layers'; showSkeletonOverlay=false; stageMode='preview';}} use:tooltip={{ text: t.sowliveStudioLayers, position: 'right' }} aria-label={t.sowliveStudioLayers}>
            <Layers class="w-4 h-4 shrink-0" /><span class="sowlive-rail-label">{t.sowliveStudioLayers}</span><span class="sr-only">{t.sowliveStudioLayers}</span>
          </button>
          <button class:active={tab === 'sprites'} onclick={() => {tab = 'sprites'; showSkeletonOverlay=false; stageMode='preview';}} use:tooltip={{ text: t.sowliveSpritesTab, position: 'right' }} aria-label={t.sowliveSpritesTab}>
            <VenetianMask class="w-4 h-4 shrink-0" /><span class="sowlive-rail-label">{t.sowliveSpritesTab}</span><span class="sr-only">{t.sowliveSpritesTab}</span>
          </button>
          <button class:active={tab === 'rig'} onclick={() => { tab = 'rig'; showSkeletonOverlay = true; stageMode = 'preview'; boneEditMode = 'bind'; }} use:tooltip={{ text: t.sowliveRigTab, position: 'right' }} aria-label={t.sowliveRigTab}>
            <ScanFace class="w-4 h-4 shrink-0" /><span class="sowlive-rail-label">{t.sowliveRigTab}</span><span class="sr-only">{t.sowliveRigTab}</span>
          </button>
          <button class:active={tab === 'emotions'} onclick={() => {tab = 'emotions'; showSkeletonOverlay=false; stageMode='preview';}} use:tooltip={{ text: t.sowliveEmotionsTab, position: 'right' }} aria-label={t.sowliveEmotionsTab}>
            <Smile class="w-4 h-4 shrink-0" /><span class="sowlive-rail-label">{t.sowliveEmotionsTab}</span><span class="sr-only">{t.sowliveEmotionsTab}</span>
          </button>
          <button class:active={tab === 'motions'} onclick={() => {tab = 'motions'; showSkeletonOverlay=false; stageMode='preview';}} use:tooltip={{ text: t.sowliveMotionsTab, position: 'right' }} aria-label={t.sowliveMotionsTab}>
            <Play class="w-4 h-4 shrink-0" /><span class="sowlive-rail-label">{t.sowliveMotionsTab}</span><span class="sr-only">{t.sowliveMotionsTab}</span>
          </button>
          <button class:active={tab === 'physics'} onclick={() => {tab = 'physics'; showSkeletonOverlay=false; stageMode='preview';}} use:tooltip={{ text: t.sowlivePhysicsTab, position: 'right' }} aria-label={t.sowlivePhysicsTab}>
            <SlidersHorizontal class="w-4 h-4 shrink-0" /><span class="sowlive-rail-label">{t.sowlivePhysicsTab}</span><span class="sr-only">{t.sowlivePhysicsTab}</span>
          </button>
        </nav>
      </aside>
      <div class="sowlive-left-flow">
        
        <div class="sowlive-stage-card">
          <div class="sowlive-stage-canvas">
            <div class="sowlive-stage-modes" role="tablist" bind:offsetWidth={stageModesWidth}>
              <button
                role="tab"
                aria-selected={stageMode === 'preview'}
                class:active={stageMode === 'preview'}
                onclick={() => (stageMode = 'preview')}
              >
                {t.sowliveStagePreview}
              </button>
              <button
                role="tab"
                aria-selected={stageMode === 'markup'}
                class:active={stageMode === 'markup'}
                onclick={() => { stageMode = 'markup'; showSkeletonOverlay = false; tab = 'rig'; }}
              >
                {t.sowliveStageMarkup}
              </button>
              <button
                role="tab"
                aria-selected={stageMode === 'cutout'}
                class:active={stageMode === 'cutout'}
                onclick={() => { stageMode = 'cutout'; }}
              >
                {t.sowliveStageCutout}
              </button>
            </div>
            {#if stageMode === 'cutout'}
              <div class="absolute inset-0">
                <SoWLiveCutout
                  portrait={(project.portrait || project.autoRig) && project.layers.some(l => l.visible && (l.id === 'portrait' || l.id === 'base')) ? portraitBmp : null}
                  layers={project.layers}
                  canvasW={project.canvasW}
                  canvasH={project.canvasH}
                  initialSourceId={selectedLayerId || project.layers.find((l) => l.id === 'portrait' || l.id === 'base')?.id || project.layers[0]?.id || ''}
                  initialTargetSlot={cutoutTargetSlot}
                  onCommitCutout={handleCommitCutout}
                  onEraseFromLayer={handleEraseFromLayer}
                />
              </div>
            {:else if stageMode === 'markup'}
              <div class="absolute inset-0" style:--stage-modes-width={stageModesWidth + 'px'}>
                <StudioAnchors
                  images={portraitBmp ? [{ bmp: portraitBmp, x: 0, y: 0, w: project.canvasW, h: project.canvasH }] : []}
                  canvasW={project.canvasW}
                  canvasH={project.canvasH}
                  bind:anchors={project.anchors}
                  layers={layerBoxes()}
                  chains={project.physics?.chains || []}
                  selectedId={selectedLayerId || ''}
                  grid={anchorGrid}
                  snap={anchorSnap}
                  onSelect={onSelectSpriteLayer}
                  onMoveLayer={onMoveSpriteLayer}
                  onScaleLayer={onScaleSpriteLayer}
                  onRotateLayer={onRotateSpriteLayer}
                  onBeginEdit={onRigBegin}
                  onEndEdit={onRigEnd}
                  onContoursChanged={() => void onRigContoursChangedDebounced()}
                  bind:polyTool={rigPolyTool}
                />
              </div>
            {:else if previewFiles}
              {#key canvasEpoch}
                <SoWLiveCanvas
                  bind:this={canvasRef}
                  modelSource={previewFiles}
                  emotion={selectedEmotion}
                  mouthOpen={talking ? mouthLevel : testMouthOpen}
                  mouthVowel={talking ? previewVowel : 0}
                  targetFps={60}
                  transformScope="studio"
                  showHints={false}
                  framing={project.framing || 'bust'}
                  bind:status={previewStatus}
                  selectable={true}
                  selectedLayerId={selectedLayerId}
                  requireAltToMoveLayer={true}
                  onRetry={() => void reloadPreview()}
                  showBones={showSkeletonOverlay}
                  boneMode={boneEditMode}
                  slots={visibleSkeletonSlots}
                  activeBone={selectedBoneId}
                  onBonePick={(id) => (selectedBoneId = id || '')}
                  localAngles={bonePose}
                  onBoneRotate={(id, deg) => setBoneAngle(id, deg)}
                  onSlotMove={(id, x, y) => moveSlotOnCanvas(id, x, y)}
                  onIkMove={(id, x, y) => {
                    setIkTarget(id, 'x', x);
                    setIkTarget(id, 'y', y);
                  }}
                  onLayerPick={(id) => (selectedLayerId = id || '')}
                  onLayerMove={(id, dx, dy) => {
                    if (!project) return;
                    const layer = project.layers.find((l) => l.id === id);
                    if (!layer || layer.locked) return;
                    layer.x += dx;
                    layer.y += dy;
                    clampPreviewLayer(layer);
                    project.layers = [...project.layers];
                    refreshLayerChange();
                    queueSave();
                  }}
                  onLayerResize={(id, w, h) => {
                    if (!project) return;
                    const layer = project.layers.find((l) => l.id === id);
                    if (!layer || layer.locked) return;
                    layer.w = Math.max(8, Math.round(w));
                    layer.h = Math.max(8, Math.round(h));
                    clampPreviewLayer(layer);
                    project.layers = [...project.layers];
                    refreshLayerChange();
                    queueSave();
                  }}
                  onLayerRotate={(id, angle) => {
                    if (!project) return;
                    const layer = project.layers.find((l) => l.id === id);
                    if (!layer || layer.locked) return;
                    layer.angle = (angle * Math.PI) / 180;
                    project.layers = [...project.layers];
                    refreshLayerChange();
                    queueSave();
                  }}
                />
              {/key}
            {:else}
              <div class="w-full h-full flex items-center justify-center text-xs text-white/40">{t.sowlivePreviewHint}</div>
            {/if}
            {#if stageMode === 'preview'}
              {#if showSkeletonOverlay && hasBodyRigLayers && boneEditMode === 'bind'}
                <button class="absolute top-14 right-3 px-3 py-2 text-xs rounded-lg bg-[var(--surface-glass-card)] cursor-pointer" onclick={fitSkeletonToLayers}>{t.sowliveSkeletonFitLayers}</button>
              {/if}
              <div class="sowlive-zoom">
                <button title={t.sowliveCanvasOnly} onclick={() => canvasOnly = !canvasOnly}>⛶</button>
                <button
                  class={showSkeletonOverlay ? '!bg-[var(--accent-soft)] !text-[var(--accent-bright)] !border-[var(--accent-glow)]' : ''}
                  onclick={() => { showSkeletonOverlay = !showSkeletonOverlay; if (showSkeletonOverlay) { tab = 'rig'; boneEditMode = 'bind'; } }}
                  title={t.sowliveShowSkeleton}
                  aria-label={t.sowliveShowSkeleton}
                >
                  <ScanFace class="w-4 h-4" />
                </button>
                <button onclick={() => canvasRef?.zoom?.(1.15)} title="+" aria-label="Zoom in">+</button>
                <button onclick={() => canvasRef?.zoom?.(0.87)} title="−" aria-label="Zoom out">−</button>
                <button onclick={() => canvasRef?.resetView?.()} title={t.sowliveReset} aria-label={t.sowliveReset}>◎</button>
              </div>
            {/if}
          </div>
          
          <div class="sowlive-stage-controls">
            <SowSelect class="min-w-32 flex-1 text-xs" value={selectedEmotion} options={CANONICAL_EMOTIONS.map(id => ({value:id,label:emotionLabel(id)}))} onchange={testEmotion} />
            <SowSelect class="min-w-32 flex-1 text-xs" value={activePlayingMotion || ''} options={[{value:'',label:t.sowliveMotionsTab}, ...supportedMotions.filter(m => ['nod','curious_tilt','bow','sad_nod','look_left','look_right','idle_sway','giggle'].includes(m.id) || (rigTier.tier >= 2 && hasBodyRigLayers && ['wave','point','shrug'].includes(m.id))).map(m => ({value:m.id,label:motionLabel(m.id)}))]} onchange={v => v ? playMotion(v) : stopMotion()} />
            <button class="h-9 px-3.5 rounded-lg border text-[12px] font-bold cursor-pointer {talking ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 border-white/10 text-white/75'}" onclick={toggleTalk}>
              {talking ? t.sowliveStopTalk : t.sowliveTalk}
            </button>
            {#if tab === 'sprites'}
            <input type="file" accept="audio/*" class="hidden" bind:this={audioInput} onchange={audition} />
            <button class="rig-tool" onclick={() => audioInput?.click()}>{t.sowliveTestAudio}</button>
            <button class="h-9 px-3 rounded-lg border text-[11px] font-bold cursor-pointer {liveAction === 'winkL' ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 border-white/10 text-white/70'}" onclick={() => toggleQuickAction('winkL')}>
              {t.sowliveWinkL}
            </button>
            <button class="h-9 px-3 rounded-lg border text-[11px] font-bold cursor-pointer {liveAction === 'winkR' ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 border-white/10 text-white/70'}" onclick={() => toggleQuickAction('winkR')}>
              {t.sowliveWinkR}
            </button>
            <button class="h-9 px-3 rounded-lg border text-[11px] font-bold cursor-pointer {liveAction === 'half' ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 border-white/10 text-white/70'}" onclick={() => toggleQuickAction('half')}>
              {t.sowliveHalfLid}
            </button>
            <button class="h-9 px-3 rounded-lg border text-[11px] font-bold cursor-pointer {liveAction === 'smile' ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 border-white/10 text-white/70'}" onclick={() => toggleQuickAction('smile')}>
              {t.sowliveSmileEyes}
            </button>
            {/if}
            <button class="h-9 px-3.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[12px] font-bold text-white/70 cursor-pointer" onclick={() => { stopMotion(); stopTalk(); yaw = 0; pitch = 0; tilt = 0; cheek = 0; testEyeOpen = 1.0; testMouthOpen = 0.0; testEmotion('neutral'); }}>
              {t.sowliveReset}
            </button>
          </div>
          {#if tab === 'sprites'}
          <div class="sowlive-stage-sliders">
            <label class="sowlive-stage-slider">
              <span class="sowlive-stage-slider-head">
                <span>{t.sowliveTestEyeOpen}</span>
                <span class="font-mono">{Math.round(testEyeOpen * 100)}%</span>
              </span>
              <input type="range" min="0" max="1" step="0.05" class="w-full accent-[var(--accent)]" bind:value={testEyeOpen} />
            </label>
            <label class="sowlive-stage-slider">
              <span class="sowlive-stage-slider-head">
                <span>{t.sowliveTestMouthOpen}</span>
                <span class="font-mono">{Math.round(testMouthOpen * 100)}%</span>
              </span>
              <input type="range" min="0" max="1" step="0.05" class="w-full accent-[var(--accent)]" bind:value={testMouthOpen} />
            </label>
          </div>
          {/if}
        </div>

        
        <div class="sowlive-panel-card">
          <header class="sowlive-panel-head">
            <div class="min-w-0">
              <p class="sowlive-eyebrow">
                {tab === 'layers' ? t.sowliveStudioLayers : tab === 'sprites' ? t.sowliveSpritesTab : tab === 'rig' ? t.sowliveRigTab : tab === 'emotions' ? t.sowliveEmotionsTab : tab === 'physics' ? t.sowlivePhysicsTab : tab === 'export' ? t.sowliveExportTab : t.sowliveMotionsTab}
              </p>

            </div>
            {#if tab === 'layers'}
              <span class="sowlive-panel-count">{visibleLayerCount} · {t.sowliveStudioLayers}</span>
            {/if}
          </header>
          <div class="sowlive-panel-scroll">
            {#if tab === 'layers'}
              <div class="space-y-2.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-1 bg-black/40 border border-white/10 rounded-lg p-1 text-[11px]">
                    <button
                      type="button"
                      class="min-h-7 px-3 py-1 rounded-md font-bold whitespace-nowrap cursor-pointer transition-colors {layersViewMode === 'slots' ? 'bg-[var(--accent)] text-black' : 'text-white/70 hover:text-white'}"
                      onclick={() => (layersViewMode = 'slots')}
                    >
                      {t.sowliveSlotViewSlots}
                    </button>
                    <button
                      type="button"
                      class="min-h-7 px-3 py-1 rounded-md font-bold whitespace-nowrap cursor-pointer transition-colors {layersViewMode === 'groups' ? 'bg-[var(--accent)] text-black' : 'text-white/70 hover:text-white'}"
                      onclick={() => (layersViewMode = 'groups')}
                    >
                      {t.sowliveSlotViewList}
                    </button>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      class="min-h-8 px-3 py-1 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-white/85 text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
                      onclick={() => { stageMode = 'cutout'; }}
                      title={t.sowliveStageCutout}
                    >
                      <Scissors class="w-3.5 h-3.5 shrink-0" />
                      <span>{t.sowliveStageCutout}</span>
                    </button>
                    <button
                      type="button"
                      class="min-h-8 px-3 py-1 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
                      onclick={() => { pendingUploadSlot = null; addLayerInput?.click(); }}
                    >
                      <Plus class="w-3.5 h-3.5 shrink-0" />
                      <span>{t.sowliveAddLayer}</span>
                    </button>
                  </div>
                </div>
                <input bind:this={addLayerInput} type="file" class="hidden" accept="image/png,image/webp,image/jpeg" onchange={onAddLayerPicked} />
                {#if layersViewMode === 'slots'}
                  <SoWLiveSlotTree
                    layers={project.layers}
                    anchors={project.anchors}
                    selectedLayerId={selectedLayerId}
                    thumbUrls={spriteThumbUrls}
                    onSelect={(id) => (selectedLayerId = id)}
                    onToggleVisible={(id) => toggleLayerVisibility(id)}
                    onToggleLock={(id) => toggleLayerLock(id)}
                    onToggleSolo={(id) => toggleLayerSolo(id)}
                    onRemoveLayer={(id) => void removeProjectLayer(id)}
                    onUploadToSlot={(slotId) => { pendingUploadSlot = slotId; addLayerInput?.click(); }}
                    onOpenCutoutForSlot={(slotId) => { cutoutTargetSlot = slotId; stageMode = 'cutout'; }}
                  />
                {:else}
                  <input
                    type="search"
                    class="sowlive-layer-search"
                    placeholder={t.sowliveLayerSearch}
                    bind:value={layerSearch}
                  />
                  <div class="sowlive-layer-list">
                  {#each groupedLayers as group (group.id)}
                    <button class="sowlive-layer-group" onclick={() => (collapsedGroups = { ...collapsedGroups, [group.id]: !collapsedGroups[group.id] })}>
                      <ChevronDown class="w-3 h-3 transition-transform {collapsedGroups[group.id] && !layerSearch.trim() ? '-rotate-90' : ''}" />
                      <span class="flex-1 text-left">{group.id}</span>
                      <span class="text-white/25">{group.layers.length}</span>
                    </button>
                    {#if !collapsedGroups[group.id] || layerSearch.trim()}
                      {#each group.layers as layer (layer.id)}
                        {@const variant = /^(eye_[LR]|mouth)_(.+)$/.exec(layer.id)}
                        {#if variant && !layer.visible}
                          {@const eye = variant[1] !== 'mouth'}
                          {@const state = variant[2]}
                          {@const active = (eye ? previewFrozenEyeState : previewFrozenMouthState) === state}
                          <div class="sowlive-layer-row" class:active>
                            <button class="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer" aria-pressed={active}
                              onclick={()=>{stageMode='preview'; if(eye)toggleEyePreview(state as SowEyeStateId);else toggleMouthPreview(state as SowMouthStateId)}}>
                              {#if active}<Square size={13}/>{:else}<Play size={13}/>{/if}
                              <span class="sowlive-layer-thumb">{#if spriteThumbUrls[layer.id]}<img src={spriteThumbUrls[layer.id]} alt=""/>{/if}</span>
                              <span class="truncate text-[11px] font-mono">{layer.id}<span class="block text-[10px] font-sans opacity-60">{t.sowliveCustomSpriteBadge}</span></span>
                            </button>
                            {#if portraitAnalysis && project.source}
                              <button class="sowlive-icon-btn" title={t.sowliveResetToAuto} onclick={()=>void resetSpriteToAuto(layer.id)}><RotateCcw size={14}/></button>
                            {/if}
                          </div>
                        {:else}
                        <div class="sowlive-layer-row" class:active={selectedLayerId === layer.id} class:hidden={!layer.visible}>
                          <button class="sowlive-icon-btn" onclick={() => toggleLayerVisibility(layer.id)} title={layer.visible ? t.sowliveHide : t.sowliveShow}>
                            {#if layer.visible}<Eye class="w-3.5 h-3.5" />{:else}<EyeOff class="w-3.5 h-3.5" />{/if}
                          </button>
                          <button class="min-w-0 flex-1 text-left flex items-center gap-2" onclick={() => (selectedLayerId = layer.id)}>
                            <span class="sowlive-layer-thumb" aria-hidden="true">
                              {#if spriteThumbUrls[layer.id]}
                                <img src={spriteThumbUrls[layer.id]} alt="" />
                              {/if}
                            </span>
                            <span class="min-w-0">
                              <span class="block text-[11px] font-mono truncate">{layer.id}</span>
                              <span class="block text-[9px] text-white/35 truncate">{layer.bone ? layer.bone : layer.role || layer.group}</span>
                            </span>
                          </button>
                          <button class="sowlive-icon-btn" onclick={() => toggleLayerLock(layer.id)} title={layer.locked ? t.sowliveUnlockLayer : t.sowliveLockLayer}>
                            {#if layer.locked}<Lock class="w-3 h-3 text-amber-300" />{:else}<Unlock class="w-3 h-3" />{/if}
                          </button>
                          <button class="sowlive-icon-btn text-rose-300/70 hover:text-rose-200" onclick={() => void removeProjectLayer(layer.id)} title={t.sowliveDeleteLayer}>
                            <Trash2 class="w-3 h-3" />
                          </button>
                          <button class="sowlive-icon-btn" class:solo={layer.solo} onclick={() => toggleLayerSolo(layer.id)} title={t.sowliveSoloLayer}>
                            <Target class="w-3 h-3" />
                          </button>
                        </div>
                        {/if}
                      {/each}
                    {/if}
                  {/each}
                  </div>
                {/if}
                {#if selectedLayerId}
                  {@const selLayer = project.layers.find((l) => l.id === selectedLayerId) || null}
                  {#if selLayer}
                    <SoWLiveLayerInspector
                      {project}
                      layer={selLayer}
                      onDeselect={() => (selectedLayerId = '')}
                      onAssignSlot={(l, slotId) => assignLayerSlot(l, slotId)}
                      onSetGroup={(l, g) => setLayerGroup(l, g)}
                      onSetRole={(l, r) => setLayerRole(l, r)}
                      onRefresh={refreshLayerChange}
                      onQueueSave={queueSave}
                    />
                  {/if}
                {/if}
              </div>
            {:else if tab === 'sprites'}
            <div class="space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-3 bg-white/[0.03] border border-white/10 rounded-xl px-3.5 py-2.5">
                <button
                  class="flex items-center gap-1.5 text-[11px] font-bold text-white hover:text-[var(--accent-bright)] cursor-pointer transition-colors"
                  onclick={() => (showArtGuide = !showArtGuide)}
                >
                  <HelpCircle class="w-4 h-4 text-white/70" />
                  {t.sowliveGuideTitle}
                  <span class="text-[10px] font-normal text-white/40">{showArtGuide ? t.sowliveCollapse : t.sowliveExpand}</span>
                </button>
                <label class="flex items-center gap-2 text-[11px] font-bold text-white/80 cursor-pointer" use:tooltip={{ text: t.sowliveNoSkinPatchTip, position: 'top' }}>
                  <input
                    type="checkbox"
                    class="accent-[var(--accent)] w-3.5 h-3.5 rounded"
                    checked={project.useSkinPatch === false}
                    onchange={toggleSkinPatch}
                  />
                  {t.sowliveNoSkinPatch}
                </label>
              </div>

              {#if showArtGuide}
                <div class="rounded-xl bg-white/[0.025] border border-white/10 p-4 space-y-3 text-[11px] leading-relaxed">
                  <div class="flex items-center justify-between border-b border-white/10 pb-2.5">
                    <p class="font-bold text-white text-xs">{t.sowliveGuideTitle}</p>
                    <button class="text-white/40 hover:text-white text-xs cursor-pointer" onclick={() => (showArtGuide = false)}>✕</button>
                  </div>
                  <div class="space-y-2 text-white/85">
                    <p class="text-white/90">{t.sowliveGuideCleanBase}</p>
                    <p class="text-white/90">{t.sowliveGuidePng}</p>
                    <p class="text-white/90">{t.sowliveGuideForeground}</p>
                    <p class="text-white/90">{t.sowliveGuidePhysics}</p>
                    <p class="text-white/90">{t.sowliveGuidePsd}</p>
                  </div>
                </div>
              {/if}

              <div class="rounded-xl bg-white/[0.02] border border-white/10 p-3.5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <button
                    class="flex items-center gap-2 text-left cursor-pointer group"
                    onclick={() => (showEmotionGuide = !showEmotionGuide)}
                  >
                    <div class="space-y-0.5">
                      <p class="text-[12px] font-bold text-white group-hover:text-[var(--accent-bright)] transition-colors flex items-center gap-1.5">
                        <Sparkles class="w-3.5 h-3.5 text-white/60" />
                        {t.sowliveMaskGuideTitle}
                        <span class="text-[10px] font-normal text-white/40">{showEmotionGuide ? t.sowliveCollapse : t.sowliveExpand}</span>
                      </p>
                      <p class="text-[11px] text-white/60 max-w-xl leading-relaxed">{t.sowliveSpritesHint}</p>
                    </div>
                  </button>
                  <div class="flex flex-wrap items-center gap-2">
                    <button
                      class="h-8 px-3 rounded-lg bg-white/5 hover:bg-white/15 border border-white/15 text-[10px] font-bold text-white/90 flex items-center gap-1.5 cursor-pointer"
                      onclick={() => void exportEditMasks('psd')}
                      use:tooltip={{ text: t.sowliveExportMasksPsd, position: 'top' }}
                    >
                      <Download class="w-3.5 h-3.5" />
                      {t.sowliveMasksPsdBtn}
                    </button>
                    <button
                      class="h-8 px-2.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/15 text-[10px] font-bold text-white/70 flex items-center gap-1 cursor-pointer"
                      onclick={() => void exportEditMasks('png')}
                      use:tooltip={{ text: t.sowliveExportMasksPng, position: 'top' }}
                    >
                      <Download class="w-3 h-3" />
                      PNG
                    </button>
                    <button
                      class="h-8 px-3 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[10px] font-bold flex items-center gap-1.5 cursor-pointer"
                      onclick={() => batchVariantInput?.click()}
                      use:tooltip={{ text: t.sowliveImportVariantsTip, position: 'top' }}
                    >
                      <Layers class="w-3.5 h-3.5" />
                      {t.sowliveImportVariantPack} (PNG/PSD)
                    </button>
                  </div>
                </div>

                {#if showEmotionGuide}
                  <div class="grid gap-2 grid-cols-1 pt-3 border-t border-white/5 text-[11px] leading-relaxed">
                    <div class="rounded-lg bg-white/[0.03] p-3 border border-white/5 space-y-1">
                      <span class="font-bold text-white block">{t.sowliveMaskGuideStep1Title}</span>
                      <p class="text-white/75">{t.sowliveMaskGuideStep1}</p>
                    </div>
                    <div class="rounded-lg bg-white/[0.03] p-3 border border-white/5 space-y-1">
                      <span class="font-bold text-white block">{t.sowliveMaskGuideStep2Title}</span>
                      <p class="text-white/75">{t.sowliveMaskGuideStep2}</p>
                    </div>
                    <div class="rounded-lg bg-white/[0.03] p-3 border border-white/5 space-y-1">
                      <span class="font-bold text-white block">{t.sowliveMaskGuideStep3Title}</span>
                      <p class="text-white/75">{t.sowliveMaskGuideStep3}</p>
                    </div>
                    <div class="rounded-lg bg-white/[0.03] p-3 border border-white/5 space-y-1">
                      <span class="font-bold text-white block">{t.sowliveMaskGuideStep4Title}</span>
                      <p class="text-white/75">{t.sowliveMaskGuideStep4}</p>
                    </div>
                  </div>
                {/if}
              </div>

              
              <div class="space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="text-[11px] font-bold text-white/80 flex items-center gap-1.5">
                    <Eye class="w-3.5 h-3.5 text-[var(--accent)]" />
                    {t.sowliveEyeSpritesTitle}
                  </p>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      class="h-7 px-2.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[10px] font-bold cursor-pointer"
                      onclick={() => void autoSplitIris()}
                      use:tooltip={{ text: t.sowliveSplitIrisHint, position: 'top' }}
                    >
                      {t.sowliveSplitIris}
                    </button>
                    <button
                      type="button"
                      class="h-7 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 text-[10px] font-bold cursor-pointer"
                      onclick={() => void autoSplitBrows()}
                      use:tooltip={{ text: t.sowliveSplitBrowsHint, position: 'top' }}
                    >
                      {t.sowliveSplitBrows}
                    </button>
                  </div>
                </div>
                <div class="grid gap-2.5 grid-cols-1">
                  {#each EYE_STATES as st (st.id)}
                    {@const idL = st.id === 'open' ? 'eye_L' : `eye_L_${st.id}`}
                    {@const idR = st.id === 'open' ? 'eye_R' : `eye_R_${st.id}`}
                    {@const layerL = project.layers.find((l) => l.id === idL)}
                    {@const layerR = project.layers.find((l) => l.id === idR)}
                    {@const isCustom = layerL?.origin === 'custom' || layerR?.origin === 'custom'}
                    <div class="rounded-xl border border-white/10 bg-black/30 p-3 space-y-2.5">
                      <div class="flex items-center justify-between">
                        <span class="text-[12px] font-bold text-white">{eyeStateLabel(st.id)}</span>
                        <button
                          class="h-6 px-2 rounded flex items-center gap-1 text-[10px] font-bold border cursor-pointer {previewFrozenEyeState === st.id ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/60'}"
                          onclick={() => toggleEyePreview(st.id)}
                          use:tooltip={{ text: t.sowliveEyePreviewTip, position: 'top' }}
                        >
                          <Eye class="w-3 h-3" />
                        </button>
                      </div>
                      {#if isCustom}
                        <div class="flex items-center justify-between text-[11px] text-white/60 py-1 gap-2">
                          <span class="font-medium">{t.sowliveCustomSpriteBadge}</span>
                          <button
                            class="text-white/60 hover:text-white underline cursor-pointer"
                            onclick={() => {
                              void resetSpriteToAuto(idL, idR);
                            }}
                          >
                            {t.sowliveResetToAuto}
                          </button>
                        </div>
                      {/if}
                      <div class="grid grid-cols-2 gap-2">
                        <div class="rounded-lg bg-black/50 border border-white/10 h-20 flex items-center justify-center overflow-hidden relative">
                          {#if spriteThumbUrls[idL]}
                            <img src={spriteThumbUrls[idL]} alt={idL} class="max-h-full max-w-full object-contain" />
                          {:else}
                            <span class="text-[10px] text-white/30">L</span>
                          {/if}
                          <span class="absolute top-1 left-1 text-[8px] font-mono bg-black/60 text-white/60 px-1 rounded">L</span>
                        </div>
                        <div class="rounded-lg bg-black/50 border border-white/10 h-20 flex items-center justify-center overflow-hidden relative">
                          {#if spriteThumbUrls[idR]}
                            <img src={spriteThumbUrls[idR]} alt={idR} class="max-h-full max-w-full object-contain" />
                          {:else}
                            <span class="text-[10px] text-white/30">R</span>
                          {/if}
                          <span class="absolute top-1 left-1 text-[8px] font-mono bg-black/60 text-white/60 px-1 rounded">R</span>
                        </div>
                      </div>
                      <div class="grid grid-cols-3 gap-1.5">
                        <button class="min-w-0 h-7 px-1 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white/70 truncate cursor-pointer" title={t.sowliveReplaceBothEyes} onclick={() => promptReplaceEye(st.id, 'both')}>
                          {t.sowliveReplaceBothEyes}
                        </button>
                        <button class="min-w-0 h-7 px-1 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white/65 truncate cursor-pointer" title={t.sowliveReplaceLeftEye} onclick={() => promptReplaceEye(st.id, 'L')}>
                          {t.sowliveReplaceLeftEye}
                        </button>
                        <button class="min-w-0 h-7 px-1 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white/65 truncate cursor-pointer" title={t.sowliveReplaceRightEye} onclick={() => promptReplaceEye(st.id, 'R')}>
                          {t.sowliveReplaceRightEye}
                        </button>
                      </div>
                    </div>
                  {/each}
                </div>
              </div>

              
              <div class="space-y-2">
                <p class="text-[11px] font-bold text-white/80 flex items-center gap-1.5">
                  <Smile class="w-3.5 h-3.5 text-[var(--accent)]" />
                  {t.sowliveMouthSpritesTitle}
                </p>
                <div class="grid gap-2.5 grid-cols-1">
                  {#each MOUTH_STATES as st (st.id)}
                    {@const mid = st.id === 'closed' ? 'mouth' : `mouth_${st.id}`}
                    {@const mouthL = project.layers.find((l) => l.id === mid)}
                    <div class="rounded-xl border border-white/10 bg-black/30 p-3 space-y-2.5">
                      <div class="flex items-center justify-between">
                        <span class="text-[12px] font-bold text-white">{mouthStateLabel(st.id)}</span>
                        <button
                          class="h-6 px-2 rounded flex items-center gap-1 text-[10px] font-bold border cursor-pointer {previewFrozenMouthState === st.id ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/60'}"
                          onclick={() => toggleMouthPreview(st.id)}
                          use:tooltip={{ text: t.sowliveEyePreviewTip, position: 'top' }}
                        >
                          <Eye class="w-3 h-3" />
                        </button>
                      </div>
                      {#if mouthL?.origin === 'custom'}
                        <div class="flex items-center justify-between text-[11px] text-white/60 py-1 gap-2">
                          <span class="font-medium">{t.sowliveCustomSpriteBadge}</span>
                          <button
                            class="text-white/60 hover:text-white underline cursor-pointer"
                            onclick={() => void resetSpriteToAuto(mid)}
                          >
                            {t.sowliveResetToAuto}
                          </button>
                        </div>
                      {/if}
                      <div class="rounded-lg bg-black/50 border border-white/10 h-20 flex items-center justify-center overflow-hidden">
                        {#if spriteThumbUrls[mid]}
                          <img src={spriteThumbUrls[mid]} alt={mid} class="max-h-full max-w-full object-contain" />
                        {:else}
                          <span class="text-[10px] text-white/30">{st.id}</span>
                        {/if}
                      </div>
                      <button class="w-full h-7 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white/70 cursor-pointer" onclick={() => promptReplaceMouth(st.id)}>
                        {t.sowliveReplaceMouth}
                      </button>
                    </div>
                  {/each}
                </div>
              </div>

              <div class="rounded-xl border border-white/10 bg-black/20 p-3.5 space-y-2.5">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="text-xs font-bold text-white/90">{t.sowlivePartsLibrary}</p>
                    <p class="text-[10px] text-white/40 leading-snug">{t.sowlivePartsLibraryHint}</p>
                  </div>
                  <button class="shrink-0 h-8 px-3 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[11px] font-bold whitespace-nowrap cursor-pointer disabled:opacity-45" disabled={!selectedLayerId} onclick={() => void saveSelectedPartToLibrary()} use:tooltip={{ text: selectedLayerId ? t.sowlivePartSave : t.sowlivePartSelectLayer, position: 'top' }}>
                    {t.sowlivePartSave}
                  </button>
                </div>
                {#if libraryParts.length > 0}
                  <div class="grid gap-2 grid-cols-1 max-h-64 overflow-y-auto pr-1">
                    {#each libraryParts as part (part.id)}
                      <div class="rounded-lg border border-white/10 bg-white/[0.03] p-2 space-y-1.5">
                        <div class="h-16 rounded bg-black/40 flex items-center justify-center overflow-hidden">
                          {#if part.preview}<img src={part.preview} alt={part.name} class="max-h-full max-w-full object-contain" />{/if}
                        </div>
                        <p class="text-[10px] font-bold text-white truncate">{part.name}</p>
                        <p class="text-[9px] text-white/40 truncate">{part.tags.join(', ')}{part.license ? ` · ${part.license}` : ''}</p>
                        <div class="flex items-center gap-1">
                          <button class="h-6 px-2 rounded bg-white/10 hover:bg-white/15 text-[9px] font-bold text-white/80 cursor-pointer" onclick={() => void addLibraryPart(part.id)}>
                            {t.sowlivePartAdd}
                          </button>
                          <button class="h-6 w-6 rounded hover:bg-rose-500/20 text-rose-300 flex items-center justify-center cursor-pointer" onclick={() => void removeLibraryPart(part.id)}>
                            <Trash2 class="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    {/each}
                  </div>
                {:else}
                  <p class="text-[10px] text-white/35">{t.sowlivePartsEmpty}</p>
                {/if}
              </div>
            </div>
          {:else if tab === 'rig'}
            <div class="grid grid-cols-2 gap-1 mb-3">
              <button class="rig-tool" aria-pressed={!showSkeletonOverlay} onclick={() => {showSkeletonOverlay=false; stageMode='markup';}}>{t.sowliveSpritesTab}</button>
              <button class="rig-tool" aria-pressed={showSkeletonOverlay} onclick={() => {showSkeletonOverlay=true; stageMode='preview'; boneEditMode='bind';}}>{t.sowliveBones}</button>
            </div>
            {#if !showSkeletonOverlay}
            <div class="rounded-xl border border-white/10 bg-black/30 p-3.5 flex flex-wrap items-center gap-2">
              <p class="text-[11px] text-white/55 flex-1 min-w-44">{t.sowliveMarkupStageHint}</p>
              <button
                class="h-8 px-3 rounded-lg text-[11px] font-bold cursor-pointer {stageMode === 'markup' ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 hover:bg-white/10 border border-white/10 text-white/70'}"
                onclick={() => (stageMode = stageMode === 'markup' ? 'preview' : 'markup')}
              >
                {t.sowliveMarkupStageOpen}
              </button>
            </div>
            <div class="mt-2.5 rounded-xl bg-black/30 border border-white/10 p-2.5">
              <p class="text-[10px] font-bold uppercase tracking-wider text-white/40 mb-1.5">{t.sowliveRigFaceToolsTitle}</p>
              <div class="grid w-full grid-cols-2 gap-1">
                <button
                  class="h-8 px-2 rounded-md text-[11px] font-bold truncate cursor-pointer {rigPolyTool === null ? 'bg-white/10 text-white' : 'text-white/55 hover:text-white'}"
                  onclick={() => (rigPolyTool = null)}
                >
                  {t.sowliveToolMove}
                </button>
                <button
                  class="h-8 px-2 rounded-md text-[11px] font-bold truncate cursor-pointer {rigPolyTool === 'mouth' ? 'bg-rose-500/25 border border-rose-400/40 text-rose-100' : 'text-white/55 hover:text-white'}"
                  onclick={() => (rigPolyTool = rigPolyTool === 'mouth' ? null : 'mouth')}
                >
                  {t.sowliveToolMouth}
                </button>
                <button
                  class="h-8 px-2 rounded-md text-[11px] font-bold truncate cursor-pointer {rigPolyTool === 'eyeL' ? 'bg-sky-500/25 border border-sky-400/40 text-sky-100' : 'text-white/55 hover:text-white'}"
                  onclick={() => (rigPolyTool = rigPolyTool === 'eyeL' ? null : 'eyeL')}
                >
                  {t.sowliveToolEyeL}
                </button>
                <button
                  class="h-8 px-2 rounded-md text-[11px] font-bold truncate cursor-pointer {rigPolyTool === 'eyeR' ? 'bg-emerald-500/25 border border-[var(--accent-glow)] text-emerald-100' : 'text-white/55 hover:text-white'}"
                  onclick={() => (rigPolyTool = rigPolyTool === 'eyeR' ? null : 'eyeR')}
                >
                  {t.sowliveToolEyeR}
                </button>
                <button
                  class="h-8 px-2 rounded-md text-[11px] font-bold truncate cursor-pointer {rigPolyTool === 'browL' ? 'bg-orange-500/25 border border-orange-400/40 text-orange-100' : 'text-white/55 hover:text-white'}"
                  onclick={() => (rigPolyTool = rigPolyTool === 'browL' ? null : 'browL')}
                >
                  {t.sowliveToolBrowL}
                </button>
                <button
                  class="h-8 px-2 rounded-md text-[11px] font-bold truncate cursor-pointer {rigPolyTool === 'browR' ? 'bg-orange-500/25 border border-orange-400/40 text-orange-100' : 'text-white/55 hover:text-white'}"
                  onclick={() => (rigPolyTool = rigPolyTool === 'browR' ? null : 'browR')}
                >
                  {t.sowliveToolBrowR}
                </button>
                <button
                  class="h-8 px-2 rounded-md text-[11px] font-bold truncate cursor-pointer {rigPolyTool === 'pupilL' ? 'bg-cyan-500/25 border border-cyan-400/40 text-cyan-100' : 'text-white/55 hover:text-white'}"
                  onclick={() => (rigPolyTool = rigPolyTool === 'pupilL' ? null : 'pupilL')}
                >
                  {t.sowliveToolPupilL}
                </button>
                <button
                  class="h-8 px-2 rounded-md text-[11px] font-bold truncate cursor-pointer {rigPolyTool === 'pupilR' ? 'bg-cyan-500/25 border border-cyan-400/40 text-cyan-100' : 'text-white/55 hover:text-white'}"
                  onclick={() => (rigPolyTool = rigPolyTool === 'pupilR' ? null : 'pupilR')}
                >
                  {t.sowliveToolPupilR}
                </button>
              </div>
              <p class="text-[10px] text-white/35 leading-relaxed mt-1.5">{t.sowliveRigFaceToolsHint}</p>
            </div>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <label class="flex items-center gap-1.5 text-[11px] text-white/55 cursor-pointer">
                <input type="checkbox" class="accent-[var(--accent)] w-3.5 h-3.5" bind:checked={anchorGrid} />
                {t.sowliveGrid}
              </label>
              <label class="flex items-center gap-1.5 text-[11px] text-white/55 cursor-pointer">
                <input type="checkbox" class="accent-[var(--accent)] w-3.5 h-3.5" bind:checked={anchorSnap} />
                {t.sowliveSnapAnchors}
              </label>
              <button class="h-9 px-3.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-white/65 cursor-pointer" onclick={alignEyes}>
                {t.sowliveAlignEyes}
              </button>
              <button
                class="h-9 px-3.5 rounded-lg bg-[var(--accent-soft)] hover:brightness-110 border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                onclick={() => void rebuildSpritesFromRig()}
                disabled={rebuildingRig}
              >
                {rebuildingRig ? `${t.sowlivePortraitAnalyzing}` : t.sowliveRebuildSprites}
              </button>
              {#if selectedLayerId}
                <span class="text-[11px] font-mono text-teal-200/80">▣ {selectedLayerId} — {t.sowliveDragLayer}</span>
              {:else if rigPolyTool === 'browL' || rigPolyTool === 'browR'}
                <span class="text-[11px] text-white/70">{t.sowliveRigTraceBrow}</span>
              {:else if rigPolyTool === 'pupilL' || rigPolyTool === 'pupilR'}
                <span class="text-[11px] text-white/70">{t.sowliveRigTracePupil}</span>
              {:else if rigPolyTool === 'mouth'}
                <span class="text-[11px] text-white/70">{t.sowliveRigTraceMouth}</span>
              {:else if rigPolyTool}
                <span class="text-[11px] text-white/70">{t.sowliveRigPointsHint}</span>
              {:else}
                <span class="text-[11px] text-white/35">{t.sowliveRigNavHint}</span>
              {/if}
            </div>
            <div class="sowlive-eye-legend">
              <span class="sowlive-eye-legend-line solid"></span>
              <span>{t.sowliveRigEyeCore}</span>
              <span class="sowlive-eye-legend-line dashed"></span>
              <span>{t.sowliveRigEyeFade}</span>
              <span class="sowlive-eye-legend-line" style="border-top: 2px dashed #fb923c"></span>
              <span>{t.sowliveRigLegendBrow}</span>
              <span class="sowlive-eye-legend-line" style="border-top: 2px solid #22d3ee"></span>
              <span>{t.sowliveRigLegendPupil}</span>
            </div>
            {#if project && rigPolyTool === 'mouth'}
              {@const cutW = project.anchors.mouthCut?.w ?? 1}
              {@const cutH = project.anchors.mouthCut?.h ?? 1}
              <div class="mt-2 rounded-xl bg-black/30 border border-white/10 p-3 grid gap-3 grid-cols-1 text-[11px]">
                <label class="block">
                  <span class="flex justify-between text-white/60 mb-1">
                    <span>{t.sowliveMouthAreaW}</span>
                    <span class="font-mono">{Math.round(cutW * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min="0.6"
                    max="2"
                    step="0.05"
                    class="w-full accent-[var(--accent)]"
                    value={cutW}
                    oninput={(e) => setMouthCut(Number((e.currentTarget as HTMLInputElement).value), cutH)}
                    onchange={(e) => setMouthCut(Number((e.currentTarget as HTMLInputElement).value), cutH, true)}
                  />
                </label>
                <label class="block">
                  <span class="flex justify-between text-white/60 mb-1">
                    <span>{t.sowliveMouthAreaH}</span>
                    <span class="font-mono">{Math.round(cutH * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min="0.6"
                    max="2"
                    step="0.05"
                    class="w-full accent-[var(--accent)]"
                    value={cutH}
                    oninput={(e) => setMouthCut(cutW, Number((e.currentTarget as HTMLInputElement).value))}
                    onchange={(e) => setMouthCut(cutW, Number((e.currentTarget as HTMLInputElement).value), true)}
                  />
                </label>
              </div>
            {/if}
            {#if project}
              {@const selLayer = selectedLayerId ? project.layers.find((l) => l.id === selectedLayerId) : null}
              {#if selLayer}
                <SoWLiveLayerInspector
                  {project}
                  layer={selLayer}
                  onDeselect={() => (selectedLayerId = '')}
                  onAssignSlot={(l, slotId) => assignLayerSlot(l, slotId)}
                  onSetGroup={(l, g) => setLayerGroup(l, g)}
                  onSetRole={(l, r) => setLayerRole(l, r)}
                  onRefresh={refreshLayerChange}
                  onQueueSave={queueSave}
                />
              {:else}
                <p class="mt-2 text-[10px] text-white/35 leading-relaxed">{t.sowliveRigLayersMovedHint}</p>
              {/if}
            {/if}
            <StudioFaceParams
              params={SOW_PARAMS}
              ranges={SOW_PARAM_RANGES}
              defaults={SOW_PARAM_DEFAULTS}
              offsets={faceParamOffsets}
              title={t.sowliveFaceParams}
              hint={t.sowliveFaceParamsHint}
              resetLabel={t.sowliveResetFaceParams}
              onparam={setFaceParam}
              onreset={resetFaceParams}
            />
            {:else}
            <details class="sowlive-advanced mt-3" open>
              <summary>
                <div class="min-w-0">
                  <p class="text-xs font-bold text-white/90">{t.sowliveBones}</p>
                  <p class="text-[10px] text-white/40 truncate">{t.sowliveBoneHint}</p>
                </div>
                <span class="sowlive-advanced-count">{project.skeleton?.bones.length || 0}</span>
              </summary>
              <div class="sowlive-advanced-body space-y-2">
                {#if !hasBodyRigLayers}
                  <p class="text-[10px] text-white/40 leading-relaxed">{t.sowliveBonesPngHint}</p>
                {/if}
                <div class="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    class="h-7 px-2.5 rounded-lg border text-[10px] font-bold cursor-pointer {skeletonProfile === 'portrait' ? 'bg-[var(--accent-soft)] text-[var(--accent-bright)] border-[var(--accent-glow)]' : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/70'}"
                    onclick={() => setSkeletonProfile('portrait')}
                  >
                    {t.sowliveSkeletonProfilePortrait}
                  </button>
                  <button
                    type="button"
                    class="h-7 px-2.5 rounded-lg border text-[10px] font-bold cursor-pointer {skeletonProfile === 'halfbody' ? 'bg-[var(--accent-soft)] text-[var(--accent-bright)] border-[var(--accent-glow)]' : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/70'}"
                    onclick={() => setSkeletonProfile('halfbody')}
                  >
                    {t.sowliveSkeletonProfileHalfbody}
                  </button>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    class="h-7 px-2.5 rounded-lg border text-[10px] font-bold cursor-pointer {showSkeletonOverlay ? 'bg-[var(--accent)] text-black border-[var(--accent)]' : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/80'}"
                    onclick={() => { stageMode = 'preview'; showSkeletonOverlay = !showSkeletonOverlay; }}
                  >
                    {t.sowliveShowSkeleton}
                  </button>
                  <button
                    type="button"
                    class="h-7 px-2.5 rounded-lg border text-[10px] font-bold cursor-pointer {boneEditMode === 'pose' ? 'bg-[var(--accent-soft)] text-[var(--accent-bright)] border-[var(--accent-glow)]' : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/70'}"
                    onclick={() => { stageMode = 'preview'; showSkeletonOverlay = true; boneEditMode = 'pose'; }}
                  >
                    {t.sowliveSkeletonModePose}
                  </button>
                  <button
                    type="button"
                    class="h-7 px-2.5 rounded-lg border text-[10px] font-bold cursor-pointer {boneEditMode === 'bind' ? 'bg-emerald-400/20 text-white border-[var(--accent-glow)]' : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/70'}"
                    onclick={() => { stageMode = 'preview'; showSkeletonOverlay = true; boneEditMode = 'bind'; }}
                  >
                    {t.sowliveSkeletonModeBind}
                  </button>
                  <button
                    type="button"
                    class="h-7 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white/75 cursor-pointer"
                    onclick={syncSkeletonFromAnchors}
                  >
                    {t.sowliveSkeletonSyncAnchors}
                  </button>
                  {#if skeletonProfile === 'halfbody'}
                    <button
                      type="button"
                      class="h-7 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white/75 cursor-pointer"
                      onclick={() => mirrorSkeletonLimbs('L')}
                    >
                      {t.sowliveSkeletonMirrorLR}
                    </button>
                    <button
                      type="button"
                      class="h-7 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white/75 cursor-pointer"
                      onclick={() => mirrorSkeletonLimbs('R')}
                    >
                      {t.sowliveSkeletonMirrorRL}
                    </button>
                  {/if}
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[10px] text-white/40 mr-1">{t.sowlivePosePresets}</span>
                  {#each [
                    { id: 'idle', label: t.sowlivePoseIdle },
                    { id: 'wave', label: t.sowlivePoseWave },
                    { id: 'crossed', label: t.sowlivePoseCrossed },
                    { id: 'thinking', label: t.sowlivePoseThinking },
                    { id: 'hands_on_hips', label: t.sowlivePoseHandsOnHips },
                    { id: 'bow', label: t.sowlivePoseBow },
                    { id: 'point', label: t.sowlivePosePoint },
                  ].filter(preset => hasBodyRigLayers || ['idle', 'bow'].includes(preset.id)) as preset}
                    <button
                      class="h-7 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 text-[10px] font-bold cursor-pointer aria-pressed:bg-[var(--accent-soft)] aria-pressed:border-[var(--accent)] aria-pressed:text-[var(--accent)]"
                      aria-pressed={JSON.stringify(bonePose) === JSON.stringify(POSE_PRESETS[preset.id].bones) && JSON.stringify(ikTargets) === JSON.stringify(POSE_PRESETS[preset.id].ik || {})}
                      onclick={() => applyPosePreset(preset.id)}
                    >
                      {preset.label}
                    </button>
                  {/each}
                  <button class="h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white/90 text-[10px] font-bold cursor-pointer" onclick={resetBonePose}>
                    {t.sowliveResetPose}
                  </button>
                  <button class="h-7 px-2.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[10px] font-bold cursor-pointer" onclick={saveDefaultPose}>
                    {t.sowliveSaveDefaultPose}
                  </button>
                </div>
                <details class="text-xs space-y-2"><summary class="cursor-pointer py-2">{t.sowliveEmotionBodyTitle}</summary>
                {#if project.skeleton}
                  <div class="rounded-lg border border-white/10 bg-black/25 px-2.5 py-2 space-y-1.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-[10px] font-bold text-white/80">
                        {t.sowliveEmotionBodyTitle}: <span class="text-[var(--accent-bright)]">{rigTierLabel}</span>
                      </span>
                      <button
                        type="button"
                        class="h-6 px-2 rounded border text-[9px] font-bold cursor-pointer {emotionBodyEnabled ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 border-white/10 text-white/45'}"
                        aria-pressed={emotionBodyEnabled}
                        onclick={() => setEmotionBodyEnabled(!emotionBodyEnabled)}
                      >
                        {t.sowliveEmotionBodyEnable}
                      </button>
                    </div>
                    {#if rigTier.missing.length > 0}
                      <p class="text-[10px] text-amber-200/80 leading-relaxed">
                        {t.sowliveEmotionBodyMissing.replace('{parts}', rigTier.missing.join(', '))}
                      </p>
                    {:else if armSafety.L && armSafety.R}
                      <p class="text-[10px] text-white/40 leading-relaxed">{t.sowliveEmotionBodyReady}</p>
                    {/if}
                    {#if unboundArmLayers > 0}
                      <p class="text-[10px] text-amber-200/80 leading-relaxed">
                        {t.sowliveEmotionBodyUnbound.replace('{count}', String(unboundArmLayers))}
                      </p>
                    {/if}
                    {#if (rigTier.arms.L || rigTier.arms.R) && (!armSafety.L || !armSafety.R)}
                      <p class="text-[10px] text-amber-200/80 leading-relaxed">
                        {t.sowliveEmotionBodyArmsOff}
                      </p>
                      {#if armSafety.reasons.length > 0}
                        <p class="text-[9px] font-mono text-amber-200/50 leading-relaxed break-all">
                          {armSafety.reasons.join(', ')}
                        </p>
                      {/if}
                    {/if}
                    <div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/5">
                      <button
                        type="button"
                        class="h-6 px-2 rounded border border-white/10 bg-white/5 hover:bg-white/10 text-[9px] font-bold text-white/75 cursor-pointer"
                        onclick={calibrateArms}
                      >
                        {t.sowliveArmCalibrate}
                      </button>
                      {#if project.bodyEmotion?.profile}
                        <button
                          type="button"
                          class="h-6 px-2 rounded border border-white/10 bg-white/5 hover:bg-white/10 text-[9px] font-bold text-white/55 cursor-pointer"
                          onclick={resetArmProfile}
                        >
                          {t.sowliveArmProfileReset}
                        </button>
                        <span class="text-[9px] font-mono text-white/35">
                          {t.sowliveBodyStrength}: {Math.round(emotionBodyStrength * 100)}%
                        </span>
                      {/if}
                    </div>
                    {#if project.bodyEmotion?.profile}
                      <div class="grid grid-cols-3 gap-2 pt-1">
                        {#each [
                          { key: 'maxRaise' as const, label: t.sowliveArmRaise, max: 80, value: (project.bodyEmotion.profile.L.maxRaise + project.bodyEmotion.profile.R.maxRaise) / 2 },
                          { key: 'maxSpread' as const, label: t.sowliveArmSpread, max: 60, value: (project.bodyEmotion.profile.L.maxSpread + project.bodyEmotion.profile.R.maxSpread) / 2 },
                          { key: 'maxElbow' as const, label: t.sowliveArmElbow, max: 145, value: (project.bodyEmotion.profile.L.maxElbow + project.bodyEmotion.profile.R.maxElbow) / 2 },
                        ] as item}
                          <label class="block min-w-0">
                            <span class="flex justify-between text-[8px] text-white/40 mb-0.5">
                              <span class="truncate">{item.label}</span>
                              <span class="font-mono">{Math.round(item.value)}°</span>
                            </span>
                            <input
                              type="range"
                              min="0"
                              max={item.max}
                              step="1"
                              class="w-full accent-[var(--accent)]"
                              value={item.value}
                              oninput={(e) => adjustArmProfile(item.key, Number((e.currentTarget as HTMLInputElement).value))}
                            />
                          </label>
                        {/each}
                      </div>
                    {/if}
                  </div>
                {/if}
                </details>
                <details class="space-y-2"><summary class="cursor-pointer text-xs py-2">{t.sowliveAdvancedMode}</summary>
                <div class="pr-1 space-y-2.5">
                  {#each project.skeleton?.bones || [] as bone}
                    {@const boundCount = project.layers.filter((l) => l.bone === bone.id).length}
                    <div class="grid grid-cols-[minmax(0,1fr)_minmax(80px,1.4fr)_44px] items-center gap-2 rounded-lg px-1.5 py-1.5 {selectedBoneId === bone.id ? 'bg-[var(--accent-soft)]' : ''}">
                      <button
                        type="button"
                        class="text-[10px] font-mono truncate text-left cursor-pointer flex items-center gap-1 {selectedBoneId === bone.id ? 'text-[var(--accent-bright)] font-bold' : 'text-white/75 hover:text-white'}"
                        onclick={() => (selectedBoneId = bone.id)}
                      >
                        <span class="truncate">{bone.id}</span>
                        <span class="text-[9px] px-1 rounded {boundCount > 0 ? 'bg-emerald-500/20 text-white/75' : 'bg-white/5 text-white/35'}">{boundCount}</span>
                      </button>
                      <input
                        type="range"
                        min={bone.min ?? -120}
                        max={bone.max ?? 120}
                        step="1"
                        class="w-full accent-[var(--accent)]"
                        value={bonePose[bone.id] ?? 0}
                        oninput={(e) => setBoneAngle(bone.id, Number((e.currentTarget as HTMLInputElement).value))}
                      />
                      <span class="text-[10px] font-mono text-white/50 text-right">{Math.round(bonePose[bone.id] ?? 0)}°</span>
                    </div>
                  {/each}
                </div>
                {#if selectedBoneId && project.layers.filter((l) => l.bone === selectedBoneId).length === 0}
                  <p class="text-[10px] text-amber-200/80 bg-amber-500/10 border border-amber-400/20 rounded-lg px-2.5 py-1.5">
                    {t.sowliveBoneUnboundHint}
                  </p>
                {/if}
                {#if (project.skeleton?.ik || []).length > 0}
                  <div class="pt-3 border-t border-white/5 space-y-2.5">
                    <p class="text-[10px] text-white/45">{t.sowliveIkTargets}</p>
                    {#each project.skeleton?.ik || [] as chain}
                      <div class="grid grid-cols-[minmax(0,1fr)_minmax(64px,1fr)_minmax(64px,1fr)_auto] items-center gap-2 py-0.5">
                        <span class="text-[10px] font-mono text-white/70 truncate">{chain.id}</span>
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.01"
                          class="w-full accent-[var(--accent)]"
                          value={ikTargets[chain.id]?.x ?? 0.5}
                          oninput={(e) => setIkTarget(chain.id, 'x', Number((e.currentTarget as HTMLInputElement).value))}
                        />
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.01"
                          class="w-full accent-[var(--accent)]"
                          value={ikTargets[chain.id]?.y ?? 0.5}
                          oninput={(e) => setIkTarget(chain.id, 'y', Number((e.currentTarget as HTMLInputElement).value))}
                        />
                        <button
                          type="button"
                          class="h-6 px-2 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-[9px] text-white/70 cursor-pointer"
                          title={t.sowliveSkeletonFlipBend}
                          onclick={() => flipIkChainBend(chain.id)}
                        >
                          {chain.bend === -1 ? '↶' : '↷'}
                        </button>
                      </div>
                    {/each}
                  </div>
                {/if}
                </details>
              </div>
            </details>
            {/if}
          {:else if tab === 'emotions'}
            <div class="space-y-3">
              <div class="sowlive-info-strip">
                <div class="min-w-0">
                  <p class="text-xs font-bold text-white/90">{t.sowliveEmotionPick}</p>
                  <p class="text-[10px] text-white/45 leading-relaxed">{t.sowliveEmotionsDesc}</p>
                </div>
                <span class="sowlive-info-count">28</span>
              </div>
              <button
                type="button"
                class="w-full h-8 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[10px] font-bold cursor-pointer disabled:opacity-50"
                disabled={emotionSheetBusy || previewStatus !== 'ready'}
                onclick={() => void buildEmotionSheet()}
              >
                {emotionSheetBusy
                  ? t.sowliveEmotionSheetBuilding.replace('{done}', String(emotionSheetProgress))
                  : t.sowliveEmotionSheet}
              </button>
              <div class="sowlive-emotion-grid">
                {#each CANONICAL_EMOTIONS as id}
                  <button
                    class="sowlive-emotion-chip"
                    class:active={selectedEmotion === id && liveAction === 'none'}
                    onclick={() => testEmotion(id)}
                    aria-pressed={selectedEmotion === id}
                  >

                    <span class="truncate">{emotionLabel(id)}</span>
                  </button>
                {/each}
              </div>

              <div class="sowlive-emotion-detail">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="sowlive-eyebrow">{t.sowliveEmotionDetails}</p>
                    <p class="font-mono text-sm font-bold text-white truncate">{selectedEmotion}</p>
                  </div>
                  <button
                    class="h-8 px-3 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]"
                    onclick={() => testEmotion(selectedEmotion)}
                  >
                    <Play class="w-3 h-3 inline mr-1" />
                    {t.sowliveEmotionTest}
                  </button>
                </div>
                <div class="grid grid-cols-1 gap-3">
                  <label class="block min-w-0">
                    <span class="text-[10px] text-white/50 block font-medium mb-1">{t.sowliveEmotionExpression}</span>
                    <SowSelect
                      value={bindingFor(selectedEmotion).expression || selectedEmotion}
                      options={expressionOptions()}
                      class="w-full text-xs"
                      onchange={(v: string) => setBinding(selectedEmotion, 'expression', v)}
                    />
                  </label>
                </div>
                <label class="block">
                  <span class="flex justify-between text-[10px] text-white/50 mb-1">
                    <span>{t.sowliveEmotionIntensity}</span>
                    <span class="font-mono">{Math.round((bindingFor(selectedEmotion).intensity ?? 0.85) * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min="0.2"
                    max="1"
                    step="0.01"
                    class="w-full accent-[var(--accent)]"
                    value={bindingFor(selectedEmotion).intensity ?? 0.85}
                    oninput={(e) => setBinding(selectedEmotion, 'intensity', Number((e.currentTarget as HTMLInputElement).value))}
                  />
                </label>
              </div>

              <details class="sowlive-advanced">
                <summary>
                  <div class="min-w-0">
                    <p class="text-xs font-bold text-white/90">{t.sowliveEmotionCalibration}: {selectedEmotion}</p>
                    <p class="text-[10px] text-white/40 truncate">{t.sowliveEmotionCalibrationHint}</p>
                  </div>
                  <span class="sowlive-advanced-count">{CALIBRATION_PARAMS.length}</span>
                </summary>
                <div class="sowlive-advanced-body space-y-3">
                  <div class="flex justify-end">
                    <button class="h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[10px] font-bold text-white/80 cursor-pointer" onclick={() => clearCalibration(selectedEmotion)}>
                      {t.sowliveEmotionCalibrationReset}
                    </button>
                  </div>
                  <div class="grid gap-2.5 grid-cols-1">
                    {#each CALIBRATION_PARAMS as param}
                      {@const range = SOW_PARAM_RANGES[param] || [-1, 1]}
                      {@const current = bindingFor(selectedEmotion).params?.[param] ?? SOW_PARAM_DEFAULTS[param] ?? 0}
                      <label class="block">
                        <span class="flex justify-between text-[10px] text-white/55 mb-1">
                          <span class="font-mono">{param}</span>
                          <span class="font-mono">{current.toFixed(2)}</span>
                        </span>
                        <input
                          type="range"
                          min={range[0]}
                          max={range[1]}
                          step="0.01"
                          class="w-full accent-[var(--accent)]"
                          value={current}
                          oninput={(e) => setCalibration(selectedEmotion, param, Number((e.currentTarget as HTMLInputElement).value))}
                        />
                      </label>
                    {/each}
                  </div>
                  <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-white/5">
                    <span class="text-[10px] text-white/50">{t.sowliveEmotionCopyTo}</span>
                    <SowSelect
                      value={emotionCopyTarget}
                      options={[{ value: '', label: '—' }, ...CANONICAL_EMOTIONS.filter((id) => id !== selectedEmotion).map((id) => ({ value: id, label: id }))]}
                      class="flex-1 min-w-36 text-xs"
                      onchange={(v: string) => (emotionCopyTarget = v)}
                    />
                    <button
                      class="h-7 px-3 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[10px] font-bold cursor-pointer whitespace-nowrap"
                      onclick={() => copyEmotionBinding(selectedEmotion, emotionCopyTarget)}
                    >
                      {t.sowliveEmotionCopy}
                    </button>
                  </div>
                </div>
              </details>

              <details class="sowlive-advanced">
                <summary>
                  <div class="min-w-0">
                    <p class="text-xs font-bold text-white/90">{t.sowliveEmotionCompare}</p>
                    <p class="text-[10px] text-white/40 truncate">{t.sowliveEmotionCompareHint}</p>
                  </div>
                  <span class="sowlive-advanced-count">A/B</span>
                </summary>
                <div class="sowlive-advanced-body space-y-3">
                  <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-end">
                    <SowSelect value={emotionA} options={CANONICAL_EMOTIONS.map((id) => ({ value: id, label: id }))} class="w-full text-xs" onchange={(v: string) => (emotionA = v)} />
                    <button class="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-[10px] font-bold text-white/80 cursor-pointer" onclick={() => testEmotion(emotionA)}>A</button>
                    <SowSelect value={emotionB} options={CANONICAL_EMOTIONS.map((id) => ({ value: id, label: id }))} class="w-full text-xs" onchange={(v: string) => (emotionB = v)} />
                    <button class="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-[10px] font-bold text-white/80 cursor-pointer" onclick={() => testEmotion(emotionB)}>B</button>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    <button
                      class="h-7 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white/70 cursor-pointer"
                      onclick={() => {
                        const a = emotionA;
                        emotionA = emotionB;
                        emotionB = a;
                      }}
                    >
                      {t.sowliveEmotionSwap}
                    </button>
                    <button class="h-7 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white/70 cursor-pointer" onclick={() => void exportSelectedExpression()}>
                      {t.sowliveStudioSaveExpr}
                    </button>
                    <button class="h-7 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white/70 cursor-pointer" onclick={() => expressionFileInput?.click()}>
                      {t.sowliveStudioImportExpr}
                    </button>
                    <input bind:this={expressionFileInput} type="file" class="hidden" accept=".sowexp.json,application/json" onchange={onExpressionFilePicked} />
                  </div>
                </div>
              </details>
            </div>

            <div class="mt-4 grid gap-4 grid-cols-1">
              <div class="rounded-xl border border-white/10 bg-black/20 p-3.5 space-y-3">
                <p class="text-xs font-bold text-white/90 flex items-center gap-1.5">
                  <Sparkles class="w-3.5 h-3.5 text-[var(--accent)]" />
                  {t.sowliveBlushTitle}
                </p>
                <div class="grid grid-cols-2 gap-2">
                  <label class="block col-span-2">
                    <span class="text-[10px] text-white/60 mb-1 block">{t.sowliveBlushStyle}</span>
                    <SowSelect
                      value={project.blushConfig?.style || 'gradient'}
                      options={[
                        { value: 'gradient', label: t.sowliveBlushSoft },
                        { value: 'soft', label: t.sowliveBlushClassic },
                        { value: 'hatching', label: t.sowliveBlushHatching },
                        { value: 'off', label: t.sowliveBlushOff },
                      ]}
                      class="w-full text-xs"
                      onchange={(v: string) => setBlushConfigProp('style', v as SowBlushStyle)}
                    />
                  </label>
                  <label class="block">
                    <span class="flex items-center justify-between text-[10px] text-white/60 mb-1">
                      <span>{t.sowliveBlushOffsetX}</span>
                      <span class="font-mono">{project.blushConfig?.offsetX ?? 0}px</span>
                    </span>
                    <input
                      type="range"
                      min="-60"
                      max="60"
                      step="1"
                      class="w-full accent-[var(--accent)]"
                      value={project.blushConfig?.offsetX ?? 0}
                      oninput={(e) => setBlushConfigProp('offsetX', Number((e.currentTarget as HTMLInputElement).value))}
                    />
                  </label>
                  <label class="block">
                    <span class="flex items-center justify-between text-[10px] text-white/60 mb-1">
                      <span>{t.sowliveBlushOffsetY}</span>
                      <span class="font-mono">{project.blushConfig?.offsetY ?? 0}px</span>
                    </span>
                    <input
                      type="range"
                      min="-60"
                      max="60"
                      step="1"
                      class="w-full accent-[var(--accent)]"
                      value={project.blushConfig?.offsetY ?? 0}
                      oninput={(e) => setBlushConfigProp('offsetY', Number((e.currentTarget as HTMLInputElement).value))}
                    />
                  </label>
                  <label class="block">
                    <span class="flex items-center justify-between text-[10px] text-white/60 mb-1">
                      <span>{t.sowliveBlushRadius}</span>
                      <span class="font-mono">{(project.blushConfig?.radius ?? 1).toFixed(2)}x</span>
                    </span>
                    <input
                      type="range"
                      min="0.2"
                      max="2.5"
                      step="0.05"
                      class="w-full accent-[var(--accent)]"
                      value={project.blushConfig?.radius ?? 1}
                      oninput={(e) => setBlushConfigProp('radius', Number((e.currentTarget as HTMLInputElement).value))}
                    />
                  </label>
                  <label class="block">
                    <span class="flex items-center justify-between text-[10px] text-white/60 mb-1">
                      <span>{t.sowliveBlushOpacity}</span>
                      <span class="font-mono">{Math.round((project.blushConfig?.opacity ?? 1) * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      class="w-full accent-[var(--accent)]"
                      value={project.blushConfig?.opacity ?? 1}
                      oninput={(e) => setBlushConfigProp('opacity', Number((e.currentTarget as HTMLInputElement).value))}
                    />
                  </label>
                </div>
              </div>

              <div class="rounded-xl border border-white/10 bg-black/20 p-3.5 space-y-3">
                <div class="flex items-center justify-between">
                  <p class="text-xs font-bold text-white/90 flex items-center gap-1.5">
                    <Smile class="w-3.5 h-3.5 text-[var(--accent)]" />
                    {t.sowliveEmotionEffectsTitle}
                  </p>
                  <span class="text-[10px] text-white/40">{t.sowliveEmotionEffectsSubtitle}</span>
                </div>
                <div class="grid grid-cols-1 gap-2.5">
                  {#each [
                    { role: 'blush' as const, label: t.sowliveEffectBlush, triggers: t.sowliveTriggersBlush },
                    { role: 'tears' as const, label: t.sowliveEffectTears, triggers: t.sowliveTriggersTears },
                    { role: 'sweat' as const, label: t.sowliveEffectSweat, triggers: t.sowliveTriggersSweat },
                    { role: 'shadow' as const, label: t.sowliveEffectShadow, triggers: t.sowliveTriggersShadow },
                  ] as slot}
                    {@const effectLayer = effectLayerFor(slot.role)}
                    {@const isPreviewing = previewEffects[slot.role]}
                    {@const customTriggers = effectLayer?.emotionTags?.length ? effectLayer.emotionTags : null}
                    <div class="rounded-lg bg-black/40 border border-white/10 p-3 space-y-2.5">
                      <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                          <p class="text-[11px] font-bold text-white/90 truncate">{slot.label}</p>
                          <p class="text-[9px] text-white/45 leading-tight mt-0.5">
                            {customTriggers ? t.sowliveEffectCustomTriggers : t.sowliveEffectAutoTriggers}
                          </p>
                        </div>
                        {#if effectLayer}
                          <span class="shrink-0 text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-white/75 font-mono font-bold">PNG ✓</span>
                        {:else}
                          <span class="shrink-0 text-[9px] text-white/30 font-mono">{t.sowliveSlotNotLoaded}</span>
                        {/if}
                      </div>
                      <div class="flex flex-wrap gap-1">
                        {#each (customTriggers || EFFECT_AUTO_TRIGGERS[slot.role]).slice(0, 6) as emo}
                          <span class="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[9px] font-mono text-white/55">{emo}</span>
                        {/each}
                      </div>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <button
                          class="flex-1 min-w-[70px] h-7 px-2 rounded bg-white/10 hover:bg-white/15 text-[10px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          onclick={() => promptEmotionEffect(slot.role)}
                        >
                          <Upload class="w-2.5 h-2.5" />
                          {effectLayer ? t.sowliveSlotReplace : t.sowliveSlotUpload}
                        </button>
                        {#if effectLayer}
                          <button
                            class="h-7 px-2 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors {isPreviewing ? 'bg-[var(--accent)] text-black font-extrabold' : 'bg-white/10 hover:bg-white/15 text-white/80'}"
                            onclick={() => togglePreviewEffect(slot.role)}
                            title={t.sowlivePreviewEffectTip}
                          >
                            <Eye class="w-3 h-3" />
                            {isPreviewing ? t.sowlivePreviewOn : t.sowlivePreviewTest}
                          </button>
                          <button
                            class="h-7 px-2 rounded bg-white/10 hover:bg-white/15 text-[10px] font-bold text-white/80 hover:text-white cursor-pointer transition-colors"
                            onclick={() => {
                              selectedLayerId = effectLayer.id;
                              tab = 'rig';
                            }}
                            title={t.sowliveOnCanvasTip}
                          >
                            {t.sowliveOnCanvas}
                          </button>
                          <button
                            class="h-7 w-7 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 flex items-center justify-center cursor-pointer transition-colors"
                            onclick={() => removeEmotionEffect(slot.role)}
                            title={t.sowliveDeleteEffectTip}
                          >
                            <Trash2 class="w-3 h-3" />
                          </button>
                        {/if}
                      </div>
                      {#if effectLayer}
                        <details class="sowlive-effect-triggers">
                          <summary>
                            <span>{t.sowliveEffectTriggers}</span>
                            <span class="text-white/35">{customTriggers ? customTriggers.length : 'AUTO'}</span>
                          </summary>
                          <div class="space-y-2 pt-2">
                            <p class="text-[9px] text-white/40 leading-relaxed">{t.sowliveEffectTriggersHint}</p>
                            <div class="grid grid-cols-2 gap-1">
                              {#each CANONICAL_EMOTIONS as emo}
                                {@const isOn = customTriggers ? customTriggers.includes(emo) : EFFECT_AUTO_TRIGGERS[slot.role].includes(emo)}
                                <button
                                  class="h-6 px-1.5 rounded text-[9px] font-mono truncate border cursor-pointer text-left {isOn ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/[0.03] border-white/10 text-white/45 hover:text-white/75'}"
                                  onclick={() => toggleEffectTrigger(effectLayer, slot.role, emo)}
                                >
                                  {emo}
                                </button>
                              {/each}
                            </div>
                            <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5">
                              <label class="flex items-center gap-1.5 text-[10px] text-white/60 cursor-pointer">
                                <input
                                  type="checkbox"
                                  class="accent-[var(--accent)] w-3.5 h-3.5"
                                  checked={!!effectLayer.alwaysOn}
                                  onchange={(e) => {
                                    effectLayer.alwaysOn = e.currentTarget.checked;
                                    refreshLayerChange();
                                    queueSave();
                                  }}
                                />
                                {t.sowliveEffectAlwaysOn}
                              </label>
                              <button class="text-[10px] text-white/55 hover:text-white underline cursor-pointer" onclick={() => resetEffectTriggers(effectLayer)}>
                                {t.sowliveEffectResetTriggers}
                              </button>
                            </div>
                          </div>
                        </details>
                      {/if}
                    </div>
                  {/each}
                </div>
              </div>
            </div>
          {:else if tab === 'motions'}
            <div class="space-y-3">
              <div class="rounded-xl bg-white/[0.025] border border-white/10 p-3.5 space-y-2">
                <p class="text-xs font-bold text-white flex items-center gap-1.5">
                  <Play class="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                  {t.sowliveMotionsTab}
                </p>
                <p class="text-[11px] text-white/60 leading-relaxed">{t.sowliveMotionsDesc}</p>

              </div>

              <div class="flex flex-wrap items-center gap-2">
                <button class="h-9 px-3.5 rounded-lg bg-[var(--accent-soft)] hover:brightness-110 border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer" onclick={addPresetMotions}>
                  <Plus class="w-3.5 h-3.5" />{t.sowliveMotionPresets}
                </button>
                <button class="h-9 px-3.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-white/80 flex items-center gap-1.5 cursor-pointer" onclick={() => motionInput?.click()}>
                  <Upload class="w-3.5 h-3.5" />{t.sowliveMotionImport}
                </button>
                <input bind:this={motionInput} type="file" class="hidden" accept=".sowmotion.json,application/json" onchange={onMotionPicked} />
                <button class="h-9 px-3.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-white/70 flex items-center gap-1.5 cursor-pointer" onclick={stopMotion}>
                  <Square class="w-3.5 h-3.5" />{t.sowliveMotionStop}
                </button>
                <label class="flex items-center gap-1.5 text-[11px] text-white/70 ml-auto cursor-pointer">
                  <input type="checkbox" class="accent-[var(--accent)] w-3.5 h-3.5 rounded" bind:checked={motionLoop} onchange={stopMotion} />
                  <span>{t.sowliveLoopTest}</span>
                </label>
              </div>

              <div class="space-y-2">
                {#if supportedMotions.length < project.motions.length}
                  <label class="flex gap-2 items-center text-xs cursor-pointer text-white/70 py-2">
                    <input type="checkbox" class="accent-[var(--accent)]" bind:checked={allMotions} onchange={stopMotion}/>
                    {t.sowliveIncludeUnbound} ({project.motions.length - supportedMotions.length})
                  </label>
                {/if}
                {#each visibleMotions as m (m.id)}
                  {@const isPlaying = activePlayingMotion === m.id}
                  <div class="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.025] hover:bg-white/[0.045] px-3.5 py-2.5 transition-colors">
                    <div class="flex-1 min-w-0">
                      <div class="flex items-center gap-2">
                        <span title={m.id} class="text-xs font-semibold text-white truncate">{motionLabel(m.id)}</span>
                        {#if isPlaying}
                          <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-[var(--accent-soft)] text-white/75 border border-[var(--glass-border)]">
                            {t.sowliveMotionPlaying}
                          </span>
                        {/if}
                      </div>
                      <div class="text-[10px] text-white/45 flex items-center gap-2 mt-0.5">
                        <span>{m.file.duration.toFixed(1)}s</span>
                        {#if m.file.groups && m.file.groups.length > 0}
                          <span>· {m.file.groups.join(', ')}</span>
                        {/if}
                      </div>
                    </div>
                    <button
                      class="h-8 px-3 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all {isPlaying ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 hover:bg-white/15 border-white/10 text-white/80'}"
                      onclick={() => playMotion(m.id)}
                    >
                      <Play class="w-3 h-3" />
                      {t.sowliveMotionTest}
                    </button>
                    <button
                      class="h-8 w-8 rounded-lg hover:bg-rose-500/20 border border-transparent hover:border-rose-500/30 flex items-center justify-center cursor-pointer text-white/40 hover:text-rose-300 transition-colors"
                      onclick={() => deleteMotion(m.id)}
                      use:tooltip={{ text: t.sowliveMotionDeleteTip, position: 'top' }}
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                {/each}
                {#if project.motions.length === 0}
                  <div class="text-center py-8 rounded-xl border border-dashed border-white/10 bg-white/[0.01] space-y-2">
                    <p class="text-xs text-white/40">{t.sowliveMotionEmpty}</p>
                    <button
                      class="h-8 px-3 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      onclick={addPresetMotions}
                    >
                      <Plus class="w-3 h-3" />
                      {t.sowliveAddPresetsHint}
                    </button>
                  </div>
                {/if}
              </div>
            </div>
          {:else if tab === 'physics'}
            <div class="grid gap-4 sm:grid-cols-2 p-3">
              <label class="block">
                <span class="flex items-center justify-between text-[11px] text-white/60 mb-1.5"><span>{t.sowliveYawSlider}</span><span class="font-mono">{yaw.toFixed(0)}°</span></span>
                <input type="range" min={-headMaxTurn} max={headMaxTurn} step="1" class="w-full accent-[var(--accent)]" bind:value={yaw} />
              </label>
              <label class="block">
                <span class="flex items-center justify-between text-[11px] text-white/60 mb-1.5"><span>{t.sowlivePitchSlider}</span><span class="font-mono">{pitch.toFixed(0)}°</span></span>
                <input type="range" min="-18" max="18" step="1" class="w-full accent-[var(--accent)]" bind:value={pitch} />
              </label>
              <label class="block">
                <span class="flex items-center justify-between text-[11px] text-white/60 mb-1.5"><span>{t.sowliveTilt}</span><span class="font-mono">{tilt.toFixed(0)}°</span></span>
                <input type="range" min="-15" max="15" step="1" class="w-full accent-[var(--accent)]" bind:value={tilt} />
              </label>
              <label class="block">
                <span class="flex items-center justify-between text-[11px] text-white/60 mb-1.5"><span>{t.sowliveBreath}</span><span class="font-mono">{breath.toFixed(2)}</span></span>
                <input type="range" min="0" max="1" step="0.01" class="w-full accent-[var(--accent)]" bind:value={breath} />
              </label>
              <label class="block sm:col-span-2">
                <span class="flex items-center justify-between text-[11px] text-white/60 mb-1.5"><span>{t.sowliveCheek}</span><span class="font-mono">{cheek.toFixed(2)}</span></span>
                <input type="range" min="0" max="1" step="0.01" class="w-full accent-[var(--accent)]" bind:value={cheek} />
              </label>
              <p class="text-[11px] text-white/35 leading-relaxed sm:col-span-2">{t.sowlivePhysicsHint}</p>

              <div class="sm:col-span-2 rounded-xl border border-white/10 bg-black/20 p-3.5 space-y-3 mt-1">
                <div class="space-y-2">
                  <div class="min-w-0">
                    <p class="text-xs font-bold text-white/90">{t.sowliveAccessoryTitle}</p>
                    <p class="text-[10px] text-white/40 leading-relaxed">{t.sowliveAccessorySubtitle}</p>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <button
                      class="h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white/90 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      onclick={() => partFileInput?.click()}
                      title={t.sowliveImportPartTip}
                    >
                      <Upload class="w-3 h-3" />
                      {t.sowliveImportPart}
                    </button>
                    <input bind:this={partFileInput} type="file" accept=".sowpart,application/json" class="hidden" onchange={onPartFilePicked} />
                    <button
                      class="h-7 px-3 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[10px] font-bold flex items-center gap-1.5 cursor-pointer"
                      onclick={() => accessoryInput?.click()}
                    >
                      <Plus class="w-3 h-3" />
                      {t.sowliveAddAccessory}
                    </button>
                  </div>
                </div>

                {#if project.physics?.chains && project.physics.chains.length > 0}
                  <div class="space-y-2 max-h-[30vh] overflow-y-auto pr-1">
                    {#each project.physics.chains as chain}
                      <div class="p-2.5 rounded-lg bg-black/40 border border-white/10 space-y-2">
                        <div class="flex items-center justify-between">
                          <div class="flex items-center gap-2">
                            <span class="text-xs font-mono font-bold text-white">{chain.id}</span>
                            <button
                              class="h-5 px-2 rounded bg-white/10 hover:bg-white/20 text-[10px] text-white/90 flex items-center gap-1 cursor-pointer transition-colors"
                              onclick={() => {
                                selectedLayerId = chain.target || chain.id;
                                tab = 'rig';
                              }}
                              title={t.sowliveOnCanvasAccessoryTip}
                            >
                              {t.sowliveOnCanvas}
                            </button>
                          </div>
                          <div class="flex items-center gap-1">
                            <button
                              class="h-6 w-6 rounded hover:bg-white/15 text-white/70 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                              onclick={() => void exportPart(chain.target || chain.id)}
                              title={t.sowliveExportPartTip}
                            >
                              <Download class="w-3 h-3" />
                            </button>
                            <button
                              class="h-6 w-6 rounded hover:bg-rose-500/20 text-rose-300 flex items-center justify-center cursor-pointer transition-colors"
                              onclick={() => removeAccessory(chain.target || chain.id)}
                              title={t.sowliveDeleteAccessoryTip}
                            >
                              <Trash2 class="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <SowSelect class="text-xs" value="" options={[
                          {value:'',label:t.sowlivePhysicsProfile},
                          {value:'short',label:t.sowliveBangs},
                          {value:'long',label:t.sowliveLongHair},
                          {value:'cloth',label:t.sowliveFabric},
                          {value:'pendant',label:t.sowlivePendant}
                        ]} onchange={v => {
                          if (!v) return;
                          const [k,d] = v === 'short' ? [0.86,0.28] : v === 'long' ? [0.4,0.19] : v === 'cloth' ? [0.56,0.32] : [0.71,0.13];
                          chain.k = chain.stiffness = k;
                          chain.damp = chain.damping = d;
                          refreshLayerChange();
                          queueSave();
                        }} />
                        <div class="grid grid-cols-2 gap-2 text-[10px]">
                          <label class="block">
                            <span class="flex justify-between text-white/50 mb-0.5"><span>{t.sowliveChainStiffness}</span><span class="font-mono">{(chain.k ?? chain.stiffness ?? 0.62).toFixed(2)}</span></span>
                            <input
                              type="range"
                              min="0.02"
                              max="1.5"
                              step="0.02"
                              class="w-full accent-[var(--accent)]"
                              value={chain.k ?? chain.stiffness ?? 0.62}
                              oninput={(e) => {
                                const val = Number((e.currentTarget as HTMLInputElement).value);
                                chain.k = val;
                                chain.stiffness = val;
                                refreshLayerChange();
                                queueSave();
                              }}
                            />
                          </label>
                          <label class="block">
                            <span class="flex justify-between text-white/50 mb-0.5"><span>{t.sowliveChainDamping}</span><span class="font-mono">{(chain.damp ?? chain.damping ?? 0.12).toFixed(2)}</span></span>
                            <input
                              type="range"
                              min="0.0"
                              max="0.95"
                              step="0.02"
                              class="w-full accent-[var(--accent)]"
                              value={chain.damp ?? chain.damping ?? 0.12}
                              oninput={(e) => {
                                const val = Number((e.currentTarget as HTMLInputElement).value);
                                chain.damp = val;
                                chain.damping = val;
                                refreshLayerChange();
                                queueSave();
                              }}
                            />
                          </label>
                          <label class="block">
                            <span class="flex justify-between text-white/50 mb-0.5"><span>{t.sowliveChainDrive}</span><span class="font-mono">{(chain.drive ?? 1).toFixed(2)}</span></span>
                            <input
                              type="range"
                              min="0"
                              max="3"
                              step="0.05"
                              class="w-full accent-[var(--accent)]"
                              value={chain.drive ?? 1}
                              oninput={(e) => {
                                chain.drive = Number((e.currentTarget as HTMLInputElement).value);
                                refreshLayerChange();
                                queueSave();
                              }}
                            />
                          </label>
                          <label class="block">
                            <span class="flex justify-between text-white/50 mb-0.5"><span>{t.sowliveChainLimit}</span><span class="font-mono">{Math.round(chain.limit ?? 45)}px</span></span>
                            <input
                              type="range"
                              min="5"
                              max="150"
                              step="1"
                              class="w-full accent-[var(--accent)]"
                              value={chain.limit ?? 45}
                              oninput={(e) => {
                                chain.limit = Number((e.currentTarget as HTMLInputElement).value);
                                refreshLayerChange();
                                queueSave();
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    {/each}
                  </div>
                {:else}
                  <p class="text-[11px] text-white/30 italic">{t.sowliveNoAccessories}</p>
                {/if}
              </div>
            </div>
          {:else}
            <div class="space-y-3 p-1">
              <div class="flex flex-wrap items-center gap-2">
                <button class="h-9 px-4 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] text-xs font-bold flex items-center gap-2 cursor-pointer" onclick={() => void exportModelFile()}>
                  <Download class="w-4 h-4" />
                  {t.sowliveExportFile}
                </button>
                <button class="h-9 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white/70 text-xs font-bold flex items-center gap-2 cursor-pointer" onclick={() => void exportModel()}>
                  <Download class="w-4 h-4" />
                  {t.sowliveStudioExport}
                </button>
                <button class="h-9 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white/70 text-xs font-bold flex items-center gap-2 cursor-pointer" onclick={() => void exportBodyTemplate()}>
                  <Layers class="w-4 h-4" />
                  {t.sowliveHalfBodyTemplate}
                </button>
                <button class="h-9 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white/70 text-xs font-bold flex items-center gap-2 cursor-pointer" onclick={() => void rebuildPreview()}>
                  <RefreshCw class="w-4 h-4" />
                  {t.sowliveHealthPreview}
                </button>
              </div>
              {#if validation.length === 0}
                <p class="text-[11px] text-white/80">{t.sowliveHealthReady}</p>
              {:else}
                <ul class="space-y-1 rounded-xl bg-amber-500/5 border border-amber-400/20 p-2.5">
                  {#each validation.slice(0, 8) as err}
                    <li class="text-[10px] font-mono text-amber-200/80">{err}</li>
                  {/each}
                </ul>
              {/if}
              <p class="text-[10px] text-white/35 leading-relaxed">{t.sowlivePortraitExportHint}</p>
            </div>
          {/if}
          </div>
          {#if tab === 'layers'}
            <footer class="sowlive-panel-footer">
              <button class="sowlive-footer-secondary w-full" onclick={() => void exportBodyTemplate()} use:tooltip={{ text: t.sowliveHalfBodyTemplate, position: 'top' }}>
                <Layers class="w-3.5 h-3.5 shrink-0" />
                <span class="truncate">{t.sowliveHalfBodyTemplate}</span>
              </button>
            </footer>
          {/if}
        </div>
      </div>

      <aside class="sowlive-inspector">
        {#if inspectorCollapsed}
          <button
            class="sowlive-inspector-open"
            onclick={() => (inspectorCollapsed = false)}
            use:tooltip={{ text: t.sowliveShowInspector, position: 'left' }}
            aria-label={t.sowliveShowInspector}
          >
            <PanelRightOpen class="w-4 h-4" />
          </button>
        {:else}
        <div class="sowlive-inspector-head">
          <div>
            <p class="sowlive-eyebrow">{t.sowliveInspector}</p>
          </div>
        </div>
        {#if tab === 'emotions'}
              <div class="rounded-xl border border-white/10 bg-black/20 p-3.5 space-y-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="text-xs font-bold text-white/90 flex items-center gap-1.5">
                      <Sparkles class="w-3.5 h-3.5 text-[var(--accent)]" />
                      {t.sowliveAnimationTitle}
                    </p>
                    <p class="text-[10px] text-white/45 leading-relaxed mt-1">{t.sowliveAnimationHint}</p>
                  </div>
                  {#if hasBodyRigLayers}
                  <span class="shrink-0 text-[9px] font-mono px-1.5 py-0.5 rounded border border-white/10 bg-white/5 text-white/55">
                    {armProfileSource === 'fallback' ? t.sowliveArmProfileFallback : armProfileSource === 'manual' ? t.sowliveArmProfileManual : t.sowliveArmProfileAuto}
                  </span>
                  {/if}
                </div>
                <label class="block">
                  <span class="text-[10px] text-white/50 block font-medium mb-1">{t.sowliveEmotionStyle}</span>
                  <SowSelect
                    value={emotionStyle}
                    options={[
                      { value: 'calm', label: t.sowliveStyleCalm },
                      { value: 'natural', label: t.sowliveStyleNatural },
                      { value: 'expressive', label: t.sowliveStyleExpressive },
                      { value: 'playful', label: t.sowliveStylePlayful },
                    ]}
                    class="w-full text-xs"
                    onchange={(v: string) => patchBodyEmotion({ style: v as import('../../sowlive/types').SowEmotionStyle })}
                  />
                </label>
                <div class="grid grid-cols-2 gap-3">
                  <label class="block">
                    <span class="flex justify-between text-[10px] text-white/50 mb-1">
                      <span>{t.sowliveBodyStrength}</span>
                      <span class="font-mono">{Math.round(emotionBodyStrength * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="1.5"
                      step="0.05"
                      class="w-full accent-[var(--accent)]"
                      value={emotionBodyStrength}
                      oninput={(e) => patchBodyEmotion({ strength: Number((e.currentTarget as HTMLInputElement).value) })}
                    />
                  </label>
                  <label class="block">
                    <span class="flex justify-between text-[10px] text-white/50 mb-1">
                      <span>{t.sowliveGestureDensity}</span>
                      <span class="font-mono">{Math.round(emotionGestureDensity * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      class="w-full accent-[var(--accent)]"
                      value={emotionGestureDensity}
                      oninput={(e) => patchBodyEmotion({ gestureDensity: Number((e.currentTarget as HTMLInputElement).value) })}
                    />
                  </label>
                </div>
                <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-end">
                  <label class="block min-w-0">
                    <span class="text-[10px] text-white/50 block font-medium mb-1">{t.sowliveVariant}</span>
                    <SowSelect
                      value={emotionVariant}
                      options={[
                        { value: 'A', label: t.sowliveVariantA },
                        { value: 'B', label: t.sowliveVariantB },
                      ]}
                      class="w-full text-xs"
                      onchange={(v: string) => patchBodyEmotion({ variant: v === 'B' ? 'B' : 'A' })}
                    />
                  </label>
                  {#if hasBodyRigLayers}
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      class="h-8 px-3 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[10px] font-bold cursor-pointer"
                      onclick={calibrateArms}
                    >
                      {t.sowliveArmCalibrate}
                    </button>
                    {#if project.bodyEmotion?.profile}
                      <button
                        type="button"
                        class="h-8 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-white/65 cursor-pointer"
                        onclick={resetArmProfile}
                        title={t.sowliveArmProfileReset}
                      >
                        ↺
                      </button>
                    {/if}
                  </div>
                  {/if}
                </div>
                {#if hasBodyRigLayers}<p class="text-[11px] text-white/60 leading-relaxed">{t.sowliveArmCalibrateHint}</p>{/if}
              </div>

        {:else if tab === 'motions' && timelineMotion}
          <div class="space-y-3 rounded-xl border border-[var(--glass-border)] p-3 text-xs">
            <div class="flex justify-between gap-2"><strong>{motionLabel(timelineMotion.id)}</strong><span>{cursor.toFixed(2)} / {timelineMotion.file.duration.toFixed(2)}</span></div>
            <input aria-label={t.sowliveMotionTest} type="range" min="0" max={timelineMotion.file.duration} step="0.01" value={cursor} class="w-full accent-[var(--accent)]" oninput={(e) => {
              if (!timelineMotion) return;
              if (activePlayingMotion) stopMotion();
              cursor = e.currentTarget.valueAsNumber;
              canvasRef?.scrubMotion?.(timelineMotion.file, cursor);
            }} />
            <div class="flex gap-2">
              <button class="rig-tool" onclick={() => timelineMotion && playMotion(timelineMotion.id)}>{t.sowliveMotionPlay}</button>
              <button class="rig-tool" onclick={stopMotion}>{t.sowliveMotionStop}</button>
            </div>
            {#each ['fadeIn','fadeOut'] as field}
              {@const key = field as 'fadeIn' | 'fadeOut'}
              <label class="block">
                {key === 'fadeIn' ? (t.sowliveFadeIn) : (t.sowliveFadeOut)}
                {(timelineMotion.file[key] ?? (key === 'fadeIn' ? 0.3 : 0.4)).toFixed(2)}
                <input type="range" min="0.05" max="3" step="0.05" class="w-full accent-[var(--accent)]" value={timelineMotion.file[key] ?? (key === 'fadeIn' ? 0.3 : 0.4)} oninput={e => {
                  if (!timelineMotion) return;
                  timelineMotion.file[key] = e.currentTarget.valueAsNumber;
                  queueSave();
                }} onchange={() => void rebuildPreview()} />
              </label>
            {/each}
          </div>
        {:else if activeLayer && (tab === 'layers' || tab === 'physics')}
          <div class="sowlive-inspector-section">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="sowlive-eyebrow">{t.sowliveSelectedLayer}</p>
                <h3 class="text-[13px] font-bold text-white truncate">{activeLayer.id}</h3>
                <p class="text-[10px] text-white/35">{activeLayer.group}{activeLayer.bone ? ` · ${activeLayer.bone}` : ''}</p>
              </div>
              <div class="flex gap-1">
                <button class="sowlive-icon-btn" onclick={() => toggleLayerVisibility(activeLayer.id)} title={activeLayer.visible ? t.sowliveHide : t.sowliveShow}>
                  {#if activeLayer.visible}<Eye class="w-3.5 h-3.5" />{:else}<EyeOff class="w-3.5 h-3.5" />{/if}
                </button>
                <button class="sowlive-icon-btn" class:solo={activeLayer.solo} onclick={() => toggleLayerSolo(activeLayer.id)} title={t.sowliveSoloLayer}><Target class="w-3.5 h-3.5" /></button>
                <button class="sowlive-icon-btn" onclick={() => toggleLayerLock(activeLayer.id)} title={activeLayer.locked ? t.sowliveUnlockLayer : t.sowliveLockLayer}>
                  {#if activeLayer.locked}<Lock class="w-3.5 h-3.5 text-amber-300" />{:else}<Unlock class="w-3.5 h-3.5" />{/if}
                </button>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2 mt-3">
              {#each [['x', activeLayer.x], ['y', activeLayer.y]] as [axis, value]}
                <label class="block">
                  <span class="text-[9px] text-white/40">{String(axis).toUpperCase()}</span>
                  <input
                    type="number"
                    class="sowlive-inspector-input"
                    value={Math.round(Number(value))}
                    onchange={(e) => {
                      if (!project) return;
                      (activeLayer as unknown as Record<string, number>)[String(axis)] = Number((e.currentTarget as HTMLInputElement).value) || 0;
                      project.layers = [...project.layers];
                      refreshLayerChange();
                      queueSave();
                    }}
                  />
                </label>
              {/each}
              {#each [['w', activeLayer.w], ['h', activeLayer.h]] as [axis, value]}
                <label class="block">
                  <span class="text-[9px] text-white/40">{String(axis).toUpperCase()}</span>
                  <input
                    type="number"
                    class="sowlive-inspector-input"
                    value={Math.round(Number(value))}
                    onchange={(e) => {
                      if (!project) return;
                      (activeLayer as unknown as Record<string, number>)[String(axis)] = Math.max(8, Number((e.currentTarget as HTMLInputElement).value) || 8);
                      project.layers = [...project.layers];
                      refreshLayerChange();
                      queueSave();
                    }}
                  />
                </label>
              {/each}
            </div>
            <label class="block mt-2">
              <span class="flex justify-between text-[9px] text-white/40 mb-1"><span>{t.sowliveLayerAngle}</span><span class="font-mono">{Math.round(((activeLayer.angle || 0) * 180) / Math.PI)}°</span></span>
              <input type="range" min="-180" max="180" step="1" class="w-full accent-[var(--accent)]" value={Math.round(((activeLayer.angle || 0) * 180) / Math.PI)} oninput={(e) => {
                activeLayer.angle = (Number((e.currentTarget as HTMLInputElement).value) * Math.PI) / 180;
                refreshLayerChange();
                queueSave();
              }} />
            </label>
            <label class="block mt-2">
              <span class="flex justify-between text-[9px] text-white/40 mb-1"><span>{t.sowliveOpacity}</span><span class="font-mono">{Math.round((activeLayer.opacity ?? 1) * 100)}%</span></span>
              <input type="range" min="0" max="1" step="0.01" class="w-full accent-[var(--accent)]" value={activeLayer.opacity ?? 1} oninput={(e) => {
                activeLayer.opacity = Number((e.currentTarget as HTMLInputElement).value);
                refreshLayerChange();
                queueSave();
              }} />
            </label>
          </div>
        {/if}
        <div class="guide-bar flex-wrap">
          <button onclick={() => {tab='rig'; stageMode='preview'; showSkeletonOverlay=true; boneEditMode='bind';}}>{rigTierLabel}</button>
          <button onclick={() => tab='export'}>{t.sowliveHealthExport} · {validation.length || t.sowliveHealthOk}</button>
        </div>
        <div class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-3 backdrop-blur-xl shadow-lg space-y-2">
          <p class="text-[10px] font-bold uppercase tracking-wider text-white/40">{t.sowliveHealth}</p>
          <div class="space-y-1 text-[10px]">
            <div class="flex justify-between"><span class="text-white/45">{t.sowliveHealthLayers}</span><span class="font-mono text-white/75">{project.layers.filter((l) => l.visible).length} ({project.layers.length})</span></div>
            <div class="flex justify-between"><span class="text-white/45">{t.sowliveHealthEyes}</span><span class="font-mono {eyesReadyCount() >= 2 ? 'text-white/75' : 'text-amber-300'}">{eyesReadyCount() >= 2 ? t.sowliveHealthEyeStates : String(eyesReadyCount())}</span></div>
            <div class="flex justify-between"><span class="text-white/45">{t.sowliveHealthMouth}</span><span class="font-mono {mouthReady() ? 'text-white/75' : 'text-amber-300'}">{mouthReady() ? t.sowliveHealthMouthStates : '—'}</span></div>
            <div class="flex justify-between"><span class="text-white/45">{t.sowliveHealthMotions}</span><span class="font-mono text-white/75">{project.motions.length}</span></div>
            <div class="flex justify-between"><span class="text-white/45">{t.sowliveHealthExport}</span><span class="font-mono {validation.length === 0 ? 'text-white/75' : 'text-amber-300'}">{validation.length === 0 ? t.sowliveHealthOk : validation.length}</span></div>
          </div>
        </div>
        <div class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-3 backdrop-blur-xl shadow-lg">
          <p class="text-[10px] font-bold uppercase tracking-wider text-white/40 mb-1">{t.sowliveFraming}</p>
          <div class="flex gap-1.5">
            {#each [['full', vizT.framingFull], ['bust', vizT.framingBust], ['face', vizT.framingFace]] as [id, label]}
              <button
                class="flex-1 h-7 rounded-md border text-[9px] font-bold cursor-pointer {(project.framing || 'bust') === id ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 border-white/10 text-white/55'}"
                onclick={() => {
                  if (project) {
                    project.framing = id as 'full' | 'bust' | 'face';
                    queueSave();
                  }
                }}
              >
                {label}
              </button>
            {/each}
          </div>
        </div>
        {/if}
      </aside>

    </div>
  {/if}

  {#if guideOpen}
    <SowModal title={t.sowliveGuideModalTitle} onclose={() => (guideOpen = false)} maxWidth="max-w-3xl">
      <div class="space-y-4">
        <p class="text-xs text-white/65 leading-relaxed">{t.sowliveGuideModalIntro}</p>
        <div class="grid gap-2 sm:grid-cols-3">
          <div class="rounded-xl border border-white/10 bg-white/[0.025] p-3">
            <p class="text-[10px] font-black tracking-wider text-[var(--accent-bright)]">PNG</p>
            <p class="mt-1 text-[11px] text-white/60 leading-relaxed">{t.sowliveLevelPng}</p>
            <p class="mt-1 text-[10px] text-white/35 leading-relaxed">{t.sowliveGuideLevelPng}</p>
          </div>
          <div class="rounded-xl border border-white/10 bg-white/[0.025] p-3">
            <p class="text-[10px] font-black tracking-wider text-[var(--accent-bright)]">PSD</p>
            <p class="mt-1 text-[11px] text-white/60 leading-relaxed">{t.sowliveLevelPsd}</p>
            <p class="mt-1 text-[10px] text-white/35 leading-relaxed">{t.sowliveGuideLevelPsd}</p>
          </div>
          <div class="rounded-xl border border-white/10 bg-white/[0.025] p-3">
            <p class="text-[10px] font-black tracking-wider text-[var(--accent-bright)]">BONES</p>
            <p class="mt-1 text-[11px] text-white/60 leading-relaxed">{t.sowliveLevelBody}</p>
            <p class="mt-1 text-[10px] text-white/35 leading-relaxed">{t.sowliveGuideLevelBody}</p>
          </div>
        </div>
        <div class="rounded-xl border border-white/10 bg-black/20 p-3.5">
          <p class="text-xs font-bold text-white">{t.sowliveGuideQuickStart}</p>
          <ol class="sowlive-steps mt-2.5">
            <li><span>1</span><p>{t.sowliveGuideQuick1}</p></li>
            <li><span>2</span><p>{t.sowliveGuideQuick2}</p></li>
            <li><span>3</span><p>{t.sowliveGuideQuick3}</p></li>
            <li><span>4</span><p>{t.sowliveGuideQuick4}</p></li>
            <li><span>5</span><p>{t.sowliveGuideQuick5}</p></li>
          </ol>
        </div>
        <div class="grid gap-2 sm:grid-cols-2">
          <div class="rounded-xl border border-white/10 bg-white/[0.025] p-3">
            <p class="text-[11px] font-bold text-white">{t.sowliveGuideCanvasTitle}</p>
            <p class="mt-1 text-[10px] text-white/50 leading-relaxed">{t.sowliveGuideCanvasBody}</p>
          </div>
          <div class="rounded-xl border border-white/10 bg-white/[0.025] p-3">
            <p class="text-[11px] font-bold text-white">{t.sowliveGuideBodyTitle}</p>
            <p class="mt-1 text-[10px] text-white/50 leading-relaxed">{t.sowliveGuideBodyBody}</p>
          </div>
        </div>
        <p class="text-[10px] text-white/35 leading-relaxed">{t.sowliveGuideFooter}</p>
        <div class="flex justify-end pt-1">
          <button class="h-9 px-4 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] text-xs font-bold cursor-pointer" onclick={() => (guideOpen = false)}>
            {t.sowliveGuideClose}
          </button>
        </div>
      </div>
    </SowModal>
  {/if}

  {#if psdDestination && project}
    <SowModal title={t.sowlivePsdModalTitle} maxWidth="max-w-md" onclose={() => psdDestination = false}>
      <div class="grid gap-3 text-xs">
        <p class="truncate text-[var(--text-secondary)]">{psdDocument.name}.psd</p>
        <button class="text-left border border-[var(--glass-border)] rounded-xl p-4 hover:bg-[var(--accent-soft)] cursor-pointer" onclick={() => choosePsdTarget(true)}>
          <strong>{t.sowlivePsdUpdate} · {project.name}</strong>
          <span class="block mt-1 text-[var(--text-muted)]">{t.sowlivePsdUpdateHint}</span>
        </button>
        <button class="glass-button-primary py-3 rounded-xl cursor-pointer" onclick={() => choosePsdTarget(false)}>{t.sowliveStudioNew}</button>
        <button class="py-2 cursor-pointer" onclick={() => psdDestination = false}>{i18n.t.common.dialogCancel}</button>
      </div>
    </SowModal>
  {/if}
  {#if psdModalOpen}
    <SowModal title={t.sowlivePsdModalTitle} onclose={() => { if (!psdBusy) psdModalOpen = false; }} maxWidth="max-w-2xl">
      <p class="text-xs text-white/60 mb-3">{t.sowlivePsdModalHint}</p>
      {#if psdTextLayers.length > 0}
        <p class="text-[10px] text-amber-300/85 mb-2">{t.sowlivePsdText}: {psdTextLayers.length}</p>
      {/if}
      {#if psdImportLayers.filter((l) => l.role === 'base' && !l.hidden).length > 1}
        <p class="text-[10px] text-amber-300/85 mb-2">{t.sowlivePsdMultipleBase}</p>
      {/if}
      <div class="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
        {#each psdImportLayers as layer}
          <div class="grid min-w-0 gap-2 rounded-xl border border-white/10 bg-white/5 p-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(11rem,40%)] sm:items-center">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 min-w-0">
                <img alt="" loading="lazy" class="w-10 h-10 rounded-lg object-contain bg-black/20" use:psdThumbnail={layer.blob} />
                <input type="checkbox" class="accent-[var(--accent)]" aria-label={layer.name} disabled={psdBusy} checked={!layer.hidden} onchange={() => layer.hidden = !layer.hidden} />
                <p class="text-xs font-bold text-white truncate">
                  {#if layer.path.length > 0}<span class="text-white/35 font-normal">{layer.path.join(' / ')} / </span>{/if}{layer.name}
                </p>
                {#if layer.hidden}<span class="text-[9px] font-bold text-amber-300/80 border border-amber-300/30 rounded px-1">{t.sowlivePsdHidden}</span>{/if}
              </div>
              <p class="text-[10px] text-white/40 font-mono">{layer.w}×{layer.h} at ({layer.x}, {layer.y}){#if layer.state} · {layer.state}{/if}{#if layer.side} · {layer.side}{/if}</p>
            </div>
            <SowSelect
              value={layer.role}
              disabled={psdBusy}
              options={[
                { value: 'base', label: t.sowlivePsdRoleBase },
                { value: 'eyes', label: t.sowlivePsdRoleEyes },
                { value: 'mouth', label: t.sowlivePsdRoleMouth },
                { value: 'foreground', label: t.sowlivePsdRoleForeground },
                { value: 'accessory', label: t.sowlivePsdRoleAccessory },
                { value: 'body', label: t.sowlivePsdRoleBody },
                { value: 'arm_L', label: t.sowlivePsdRoleArmL },
                { value: 'arm_R', label: t.sowlivePsdRoleArmR },
                { value: 'head', label: t.sowlivePsdRoleHead },
                { value: 'ignore', label: t.sowlivePsdRoleIgnore },
                ...SOW_ANATOMY_SLOTS.filter(slot => ['neck','hair_front','hair_side','hair_back','custom'].includes(slot.id)).map(slot => ({ value: slot.id, label: (t as unknown as Record<string,string>)[slot.labelKey] || slot.id })),
                ...SOW_ROLES.filter(role => !['eyes','mouth','accessory','foreground'].includes(role)).map((role) => ({ value: role, label: role })),
                ...(['shoulder_L', 'shoulder_R', 'upperarm_L', 'upperarm_R', 'forearm_L', 'forearm_R', 'hand_L', 'hand_R'] as const).map((role) => ({ value: role, label: role })),
              ]}
              class="min-w-0 text-xs"
              onchange={(v: string) => { layer.role = v as typeof layer.role; }}
            />
          </div>
        {/each}
      </div>
      <p class="mt-3 text-xs text-[var(--accent)]">{psdUpdateExisting ? project?.name : t.sowliveStudioNew} · {psdImportLayers.filter(l => !l.hidden && l.role !== 'ignore').length} / {psdImportLayers.length}</p>
      <div class="mt-4 flex items-center justify-end gap-2 pt-3 border-t border-white/10">
        <button
          class="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white cursor-pointer"
          disabled={psdBusy} onclick={() => (psdModalOpen = false)}
        >
          {i18n.t.common.dialogCancel}
        </button>
        <button
          class="h-8 px-4 rounded-lg bg-[var(--accent)] hover:opacity-90 text-xs font-bold text-black cursor-pointer"
          disabled={psdBusy || !psdImportLayers.some(l => !l.hidden && l.role !== 'ignore') || psdImportLayers.filter(l => !l.hidden && l.role === 'base').length > 1}
          onclick={applyPsdAssignment}
        >
          {t.sowlivePsdConfirm}
        </button>
      </div>
    </SowModal>
  {/if}
</div>

<style>
  .sowlive-root {
    display: flex;
    flex-direction: column;
    gap: 10px;
    height: 100%;
    min-height: 0;
    min-width: 0;
  }
  .sowlive-topbar {
    flex: none;
    border: 1px solid var(--glass-border);
    border-radius: 14px;
    background: var(--surface-glass-card);
    padding: 8px 12px;
  }
  .sowlive-shell {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 136px 380px minmax(0, 1fr) 332px;
    grid-template-areas: 'rail panel stage inspector';
    grid-template-rows: minmax(0, 1fr);
    gap: 10px;
    align-items: stretch;
    transition: grid-template-columns 220ms ease;
  }
  .sowlive-shell.inspector-collapsed {
    grid-template-columns: 136px 380px minmax(0, 1fr) 34px;
  }
  .sowlive-left-flow { display: contents; }

  .sowlive-rail {
    grid-area: rail;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    min-width: 0;
    padding: 8px 7px;
    border: 1px solid var(--glass-border);
    border-radius: 16px;
    background: var(--surface-glass-card);
    overflow: hidden;
  }
  .sowlive-rail-nav { display: flex; flex-direction: column; gap: 4px; }
  .sowlive-rail-nav button {
    width: 100%;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 8px;
    padding: 0 10px;
    border: 1px solid transparent;
    border-radius: 10px;
    background: transparent;
    color: rgba(255,255,255,0.5);
    cursor: pointer;
    transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
  }
  .sowlive-rail-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.01em;
  }
  .sowlive-rail-nav button:hover { background: rgba(255,255,255,0.06); color: #fff; }
  .sowlive-rail-nav button.active {
    background: var(--accent-soft);
    border-color: var(--accent-glow);
    color: var(--accent-bright);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 18%, transparent);
  }
  .sowlive-rail-nav button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

  .sowlive-panel-card {
    grid-area: panel;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--glass-border);
    border-radius: 16px;
    background: var(--surface-glass-card);
    overflow: hidden;
  }
  .sowlive-panel-head {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 14px;
    border-bottom: 1px solid rgba(255,255,255,0.06);
  }
  .sowlive-eyebrow {
    margin: 0 0 2px;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent-bright);
  }
  .sowlive-panel-count {
    flex: none;
    font-size: 9px;
    font-family: ui-monospace, monospace;
    color: rgba(255,255,255,0.35);
  }
  .sowlive-panel-scroll {
    flex: 1;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
    padding: 12px;
    scrollbar-width: thin;
    scrollbar-color: rgba(255,255,255,0.14) transparent;
  }
  .sowlive-panel-scroll > * { min-width: 0; }
  .sowlive-panel-footer {
    flex: none;
    padding: 10px 12px 11px;
    border-top: 1px solid rgba(255,255,255,0.07);
    background: color-mix(in srgb, var(--surface-glass-card) 92%, transparent);
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .sowlive-footer-secondary {
    min-width: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border-radius: 9px;
    font-weight: 800;
    cursor: pointer;
    transition: filter 140ms ease, background 140ms ease;
    height: 31px;
    padding: 0 8px;
    background: rgba(255,255,255,0.045);
    border: 1px solid rgba(255,255,255,0.1);
    color: rgba(255,255,255,0.68);
    font-size: 10px;
  }
  .sowlive-footer-secondary:hover { background: rgba(255,255,255,0.09); color: #fff; }

  .sowlive-stage-card {
    grid-area: stage;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border: 1px solid var(--glass-border);
    border-radius: 16px;
    background: var(--bg-primary);
    overflow: hidden;
  }
  .sowlive-stage-canvas {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    background:
      radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--accent) 10%, transparent), transparent 42%),
      var(--bg-primary);
  }
  .sowlive-stage-modes {
    position: absolute;
    top: 10px;
    right: 10px;
    left: auto;
    transform: none;
    z-index: 12;
    display: flex;
    gap: 2px;
    padding: 3px;
    border-radius: 9px;
    border: 1px solid rgba(255,255,255,0.1);
    background: color-mix(in srgb, var(--bg-secondary) 88%, transparent);
    box-shadow: 0 6px 18px rgba(0,0,0,0.3);
  }
  .sowlive-stage-modes button {
    height: 26px;
    padding: 0 12px;
    border-radius: 6px;
    color: rgba(255,255,255,0.55);
    font-size: 10px;
    font-weight: 800;
    cursor: pointer;
    white-space: nowrap;
  }
  .sowlive-stage-modes button:hover { color: #fff; }
  .sowlive-stage-modes button.active { background: var(--accent-soft); color: var(--accent-bright); }
  .sowlive-stage-modes button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .sowlive-zoom {
    position: absolute;
    right: 10px;
    bottom: 10px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    z-index: 12;
  }
  .sowlive-zoom button {
    width: 28px;
    height: 28px;
    border-radius: 7px;
    border: 1px solid rgba(255,255,255,0.1);
    background: color-mix(in srgb, var(--bg-secondary) 82%, transparent);
    color: rgba(255,255,255,0.7);
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
  }
  .sowlive-zoom button:hover { background: rgba(255,255,255,0.12); color: #fff; }
  .sowlive-stage-controls {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 9px 12px;
    border-top: 1px solid rgba(255,255,255,0.07);
    background: color-mix(in srgb, var(--bg-secondary) 90%, transparent);
  }
  .sowlive-stage-sliders {
    flex: none;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    padding: 10px 12px 12px;
    border-top: 1px solid rgba(255,255,255,0.06);
    background: color-mix(in srgb, var(--bg-secondary) 94%, transparent);
  }
  .sowlive-stage-slider {
    min-width: 0;
    display: block;
    padding: 7px 9px 8px;
    border: 1px solid rgba(255,255,255,0.07);
    border-radius: 9px;
    background: rgba(255,255,255,0.025);
  }
  .sowlive-stage-slider-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 5px;
    color: rgba(255,255,255,0.55);
    font-size: 10px;
  }
  .sowlive-stage-slider-head .font-mono { color: rgba(255,255,255,0.72); }


  .sowlive-inspector {
    grid-area: inspector;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow-x: hidden;
    overflow-y: auto;
    padding-right: 2px;
    scrollbar-width: thin;
    scrollbar-color: rgba(255,255,255,0.14) transparent;
  }
  .sowlive-inspector-head {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 2px 0 4px;
  }
  .sowlive-inspector-section {
    border: 1px solid var(--glass-border);
    border-radius: 14px;
    background: var(--surface-glass-card);
    padding: 12px;
  }
  .sowlive-inspector-open {
    width: 30px;
    min-height: 120px;
    height: 100%;
    border: 1px solid var(--glass-border);
    border-radius: 12px;
    background: var(--surface-glass-card);
    color: rgba(255,255,255,0.55);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 14px;
    cursor: pointer;
  }
  .sowlive-inspector-open:hover { background: rgba(255,255,255,0.06); color: #fff; }
  .sowlive-inspector-input {
    width: 100%;
    height: 28px;
    margin-top: 3px;
    border: 1px solid rgba(255,255,255,0.09);
    border-radius: 6px;
    background: rgba(0,0,0,0.28);
    color: #fff;
    padding: 0 7px;
    font-size: 10px;
    font-family: ui-monospace, monospace;
    outline: none;
  }
  .sowlive-inspector-input:focus { border-color: var(--accent-glow); }

  .sowlive-layer-search {
    width: 100%;
    height: 32px;
    border: 1px solid rgba(255,255,255,0.1);
    border-radius: 8px;
    background: rgba(0,0,0,0.25);
    color: #fff;
    padding: 0 10px;
    font-size: 11px;
    outline: none;
  }
  .sowlive-layer-search:focus { border-color: var(--accent-glow); }
  .sowlive-layer-list { display: flex; flex-direction: column; gap: 2px; }
  .sowlive-layer-group {
    display: flex;
    align-items: center;
    gap: 5px;
    height: 24px;
    margin-top: 4px;
    padding: 0 5px;
    border-radius: 5px;
    color: rgba(255,255,255,0.4);
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    cursor: pointer;
  }
  .sowlive-layer-group:hover { background: rgba(255,255,255,0.04); color: rgba(255,255,255,0.65); }
  .sowlive-layer-row {
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: 34px;
    padding: 2px 4px;
    border: 1px solid transparent;
    border-radius: 7px;
  }
  .sowlive-layer-row:hover { background: rgba(255,255,255,0.04); }
  .sowlive-layer-row.active { background: var(--accent-soft); border-color: var(--accent-glow); }
  .sowlive-layer-row.hidden { opacity: 0.48; }
  .sowlive-layer-thumb {
    width: 24px;
    height: 24px;
    flex: none;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: 5px;
    border: 1px solid rgba(255,255,255,0.08);
    background:
      conic-gradient(rgba(255,255,255,0.035) 25%, transparent 0 50%, rgba(255,255,255,0.035) 0 75%, transparent 0) 0 0 / 8px 8px,
      rgba(0,0,0,0.28);
  }
  .sowlive-layer-thumb img { max-width: 100%; max-height: 100%; object-fit: contain; }
  .sowlive-icon-btn {
    width: 24px;
    height: 24px;
    flex: none;
    border-radius: 5px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: rgba(255,255,255,0.45);
    cursor: pointer;
  }
  .sowlive-icon-btn:hover { background: rgba(255,255,255,0.08); color: #fff; }
  .sowlive-icon-btn.solo { color: var(--accent-bright); background: var(--accent-soft); }

  .sowlive-eye-legend {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px 7px;
    margin-top: 8px;
    padding: 6px 8px;
    border: 1px solid rgba(255,255,255,0.06);
    border-radius: 8px;
    background: rgba(255,255,255,0.018);
    color: rgba(255,255,255,0.38);
    font-size: 9px;
  }
  .sowlive-eye-legend-line {
    width: 18px;
    height: 0;
    flex: none;
    border-top: 1.5px solid var(--accent-bright);
  }
  .sowlive-eye-legend-line.dashed {
    border-top-style: dashed;
    opacity: 0.7;
  }
  .sowlive-info-strip {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 10px 11px;
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 10px;
    background: rgba(255,255,255,0.025);
  }
  .sowlive-info-count {
    flex: none;
    min-width: 28px;
    height: 22px;
    padding: 0 6px;
    border-radius: 6px;
    background: rgba(255,255,255,0.05);
    color: rgba(255,255,255,0.45);
    font: 700 10px ui-monospace, monospace;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .sowlive-emotion-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 5px;
  }
  .sowlive-emotion-chip {
    min-width: 0;
    height: 32px;
    padding: 0 8px;
    display: flex;
    align-items: center;
    gap: 6px;
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 8px;
    background: rgba(255,255,255,0.025);
    color: rgba(255,255,255,0.58);
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;
    transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
  }
  .sowlive-emotion-chip:hover { background: rgba(255,255,255,0.06); color: #fff; }
  .sowlive-emotion-chip.active {
    background: var(--accent-soft);
    border-color: var(--accent-glow);
    color: var(--accent-bright);
  }
  .sowlive-emotion-detail {
    display: flex;
    flex-direction: column;
    gap: 11px;
    padding: 12px;
    border: 1px solid rgba(255,255,255,0.09);
    border-radius: 12px;
    background: var(--surface-glass-card);
  }
  .sowlive-advanced {
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 11px;
    background: rgba(0,0,0,0.18);
    overflow: hidden;
  }
  .sowlive-advanced > summary {
    list-style: none;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 11px;
    cursor: pointer;
    user-select: none;
  }
  .sowlive-advanced > summary::-webkit-details-marker { display: none; }
  .sowlive-advanced > summary::after {
    content: '+';
    flex: none;
    width: 18px;
    text-align: center;
    color: rgba(255,255,255,0.35);
    font-size: 13px;
    font-weight: 700;
  }
  .sowlive-advanced[open] > summary::after { content: '−'; }
  .sowlive-advanced > summary:hover { background: rgba(255,255,255,0.03); }
  .sowlive-advanced-count {
    flex: none;
    margin-left: auto;
    color: rgba(255,255,255,0.32);
    font: 700 9px ui-monospace, monospace;
  }
  .sowlive-advanced-body {
    padding: 0 11px 11px;
    border-top: 1px solid rgba(255,255,255,0.05);
    padding-top: 10px;
  }
  .sowlive-effect-triggers { border-top: 1px solid rgba(255,255,255,0.06); padding-top: 7px; }
  .sowlive-effect-triggers > summary {
    list-style: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    color: rgba(255,255,255,0.65);
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;
    user-select: none;
  }
  .sowlive-effect-triggers > summary::-webkit-details-marker { display: none; }
  .sowlive-effect-triggers > summary::after { content: '⌄'; color: rgba(255,255,255,0.3); }
  .sowlive-effect-triggers[open] > summary::after { content: '⌃'; }
  .sowlive-steps {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .sowlive-steps li { display: flex; align-items: flex-start; gap: 8px; }
  .sowlive-steps li > span {
    flex: none;
    width: 20px;
    height: 20px;
    border-radius: 6px;
    background: var(--accent-soft);
    border: 1px solid var(--accent-glow);
    color: var(--accent-bright);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font: 800 10px ui-monospace, monospace;
  }
  .sowlive-steps li > p {
    margin: 0;
    padding-top: 2px;
    color: rgba(255,255,255,0.58);
    font-size: 10px;
    line-height: 1.45;
  }

  .sowlive-empty-wrap {
    flex: 1;
    min-height: 0;
    display: grid;
    place-items: center;
    padding: 18px 0;
    overflow: auto;
  }
  .sowlive-empty {
    width: min(100%, 1040px);
    display: grid;
    grid-template-columns: 132px minmax(0, 1fr);
    gap: clamp(22px, 4vw, 48px);
    align-items: center;
    padding: clamp(26px, 5vh, 48px) clamp(24px, 4vw, 54px);
    border: 1px dashed rgba(255,255,255,0.16);
    border-radius: 22px;
    background:
      radial-gradient(circle at 12% 22%, color-mix(in srgb, var(--accent) 10%, transparent), transparent 38%),
      var(--bg-primary);
  }
  .sowlive-empty:hover { border-color: var(--accent-glow); background-color: var(--surface-glass-hover); }
  .sowlive-empty:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  .sowlive-empty-icon {
    width: 132px;
    height: 132px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: rgba(255,255,255,0.04);
    border: 1px solid rgba(255,255,255,0.09);
    color: var(--accent-bright);
  }
  .sowlive-empty-copy { min-width: 0; }
  .sowlive-empty-copy h2 { margin: 4px 0 8px; color: #fff; font-size: clamp(24px, 3vw, 34px); line-height: 1.08; }
  .sowlive-empty-desc { margin: 0; color: rgba(255,255,255,0.58); font-size: 13px; line-height: 1.6; max-width: 560px; }
  .sowlive-empty-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 20px; max-width: 520px; }
  .sowlive-primary, .sowlive-secondary {
    height: 40px;
    padding: 0 14px;
    border-radius: 10px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
    white-space: nowrap;
  }
  .sowlive-primary { background: var(--accent); color: var(--accent-foreground, #07100d); border: 1px solid var(--accent-glow); }
  .sowlive-primary:hover { filter: brightness(1.08); }
  .sowlive-primary:focus-visible, .sowlive-secondary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .sowlive-secondary { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); color: #fff; }
  .sowlive-secondary:hover { background: rgba(255,255,255,0.1); border-color: rgba(255,255,255,0.2); color: #fff; }
  .sowlive-levels { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 20px; max-width: 520px; }
  .sowlive-levels div { padding: 10px; border: 1px solid rgba(255,255,255,0.07); border-radius: 10px; background: rgba(255,255,255,0.02); }
  .sowlive-levels strong { display: block; color: var(--accent-bright); font-size: 10px; letter-spacing: 0.08em; }
  .sowlive-levels span { display: block; margin-top: 3px; color: rgba(255,255,255,0.45); font-size: 10px; }
  .sowlive-empty-extra { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 18px; }
  .sowlive-empty-open { display: flex; align-items: center; gap: 7px; flex: 1; min-width: 220px; max-width: 420px; }
  .sowlive-guide-link {
    height: 30px;
    padding: 0 9px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border-radius: 8px;
    color: rgba(255,255,255,0.48);
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;
  }
  .sowlive-guide-link:hover { background: rgba(255,255,255,0.06); color: #fff; }
  .sowlive-empty-status { margin: 10px 0 0; color: rgba(255,255,255,0.52); font-size: 10px; line-height: 1.5; }
  .sowlive-empty-status.is-ok { color: rgba(167, 243, 208, 0.85); }

  .sowlive-menu-wrap { position: relative; }
  .sowlive-menu-backdrop {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: transparent;
    border: 0;
    padding: 0;
    cursor: default;
  }
  .sowlive-menu {
    position: absolute;
    right: 0;
    top: calc(100% + 6px);
    z-index: 50;
    min-width: 220px;
    padding: 5px;
    border-radius: 10px;
    border: 1px solid rgba(255,255,255,0.1);
    background: var(--bg-secondary);
    box-shadow: 0 12px 32px rgba(0,0,0,0.5);
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .sowlive-menu button[role='menuitem'] {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 32px;
    padding: 6px 9px;
    border-radius: 6px;
    color: rgba(255,255,255,0.75);
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    background: transparent;
    border: 0;
    text-align: left;
  }
  .sowlive-menu button[role='menuitem']:hover { background: rgba(255,255,255,0.07); color: #fff; }
  .sowlive-menu button[role='menuitem']:focus-visible { outline: 2px solid var(--accent); outline-offset: -1px; }
  .sowlive-menu-sep { height: 1px; margin: 4px 6px; background: rgba(255,255,255,0.07); }

  @media (max-width: 1520px) {
    .sowlive-shell { grid-template-columns: 136px 352px minmax(0, 1fr) 310px; }
    .sowlive-shell.inspector-collapsed { grid-template-columns: 136px 352px minmax(0, 1fr) 34px; }
  }
  @media (max-width: 1320px) {
    .sowlive-shell { grid-template-columns: 64px 330px minmax(0, 1fr) 288px; }
    .sowlive-shell.inspector-collapsed { grid-template-columns: 64px 330px minmax(0, 1fr) 34px; }
    .sowlive-rail-nav button { justify-content: center; padding: 0; }
    .sowlive-rail-label { display: none; }
  }
  @media (max-width: 1200px) {
    .sowlive-root { height: auto; min-height: 100%; }
    .sowlive-shell {
      flex: none;
      grid-template-columns: 60px minmax(0, 1fr);
      grid-template-areas: 'rail stage' 'rail panel' 'rail inspector';
      grid-template-rows: minmax(420px, 58vh) auto auto;
    }
    .sowlive-shell.inspector-collapsed {
      grid-template-columns: 60px minmax(0, 1fr);
      grid-template-areas: 'rail stage' 'rail panel' 'rail inspector';
    }
    .sowlive-stage-card { min-height: 420px; }
    .sowlive-panel-card { max-height: 72vh; }
    .sowlive-inspector { max-height: none; overflow: visible; }
    .sowlive-inspector-open { min-height: 54px; width: 100%; align-items: center; padding: 0; }
  }
  @media (max-width: 760px) {
    .sowlive-shell {
      grid-template-columns: 1fr;
      grid-template-areas: 'stage' 'rail' 'panel' 'inspector';
      grid-template-rows: minmax(360px, 52vh) auto auto auto;
    }
    .sowlive-rail { flex-direction: row; align-items: center; overflow-x: auto; padding: 5px; }
    .sowlive-rail-nav { flex-direction: row; }
    .sowlive-rail-nav button { width: 38px; height: 38px; }
    .sowlive-stage-sliders { grid-template-columns: 1fr; }
    .sowlive-empty { grid-template-columns: 1fr; padding: 24px; }
    .sowlive-empty-icon { width: 86px; height: 86px; }
    .sowlive-empty-actions { grid-template-columns: 1fr; }
    .sowlive-levels { grid-template-columns: 1fr; }
    .sowlive-topbar { padding: 8px; }
    .sowlive-topbar > div:first-child { flex-wrap: wrap; }
    .sowlive-stage-controls { gap: 5px; }
  }
  @media (max-width: 520px) {
    .sowlive-emotion-grid { grid-template-columns: 1fr; }
  }


  .rig-tool { padding:9px; font-size:12px; border-radius:9px; background:var(--surface-glass-card); cursor:pointer; }
  .rig-tool[aria-pressed=true] { color:var(--accent-bright); background:var(--accent-soft); }
  .guide-bar {
    display:flex; align-items:center; gap:8px; padding:8px;
    background:var(--surface-glass-card); border:1px solid var(--glass-border);
    border-radius:var(--ui-radius); font-size:12px;
  }
  .guide-bar span { margin-right:auto; }
  .guide-bar button { padding:6px 10px; cursor:pointer; border-radius:8px; }
  .guide-bar button:hover { background:var(--accent-soft); }
  .sowlive-stage-controls { align-items:center; }
  .sowlive-topbar { display:flex; align-items:center; flex-wrap:wrap; gap:10px; }
  .sowlive-topbar > div:first-child { flex:1 1 490px; }
  .sowlive-topbar input { max-width:180px; }
  .project-switcher { flex:1 1 260px; }
  .sowlive-shell { transition:none; }
  .sowlive-panel-head .sowlive-eyebrow { font-size:12px; color:var(--text-primary); }
  @media(min-width:1101px) {
    .sowlive-shell, .sowlive-shell.inspector-collapsed {
      grid-template-columns:clamp(314px,24vw,380px) minmax(0,1fr) clamp(254px,20vw,320px);
      grid-template-areas:'rail stage inspector' 'panel stage inspector';
      grid-template-rows:auto minmax(0,1fr); gap:10px;
    }
    .sowlive-shell.inspector-collapsed { grid-template-columns:clamp(314px,24vw,380px) minmax(0,1fr) 34px; }
    .sowlive-rail-nav { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:3px; }
    .sowlive-rail-nav button { flex-direction:column; justify-content:center; padding:5px 2px; gap:4px; height:48px; }
    .sowlive-rail-label { display:block; font-size:11px; }
  }
  .sowlive-shell.canvas-only { display:block; min-height:0; }
  .canvas-only .sowlive-stage-card { height:100%; }
  .canvas-only :is(.sowlive-rail,.sowlive-panel-card,.sowlive-inspector) { display:none; }
</style>
