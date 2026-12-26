<script lang="ts">
  import { onMount } from 'svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { convertFileSrc } from '@tauri-apps/api/core';
  import { isTauri, readFileBase64, resolveStoredPathAsync } from '../../ipc';
  import { SoWLiveRenderer } from '../../sowlive/renderer';
  import { buildSowLoadScope, loadIntoRenderer } from '../../sowlive/renderer-host';
  import { decodeImage } from '../../sowlive/image';
  import type { SowModel } from '../../sowlive/types';
  import { canonicalEmotion } from '../../avatar/emotion';
  import { settingsStore } from '../../stores/settings.svelte';
  import { zoomStep } from '../visualization/model-transform';
  import { isExternalUrl } from '../../utils/file-url';
  import { appLogger } from '../../utils/logger';
  import { platformUnsupportedMessage } from '../../utils/platform-errors';
  const vt = $derived(i18n.t.visualization);
  let {
    modelSource = null,
    emotion = 'neutral',
    mouthOpen = 0,
    mouthVowel = 0,
    targetFps = 60,
    transformScope = '',
    showHints = true,
    status = $bindable('idle'),
    eyeTracking = false,
    framing = null,
    ambientSource = null,
    selectable = false,
    selectedLayerId = '',
    onLayerPick = null,
    onLayerMove = null,
    onLayerResize = null,
    onLayerRotate = null,
    requireAltToMoveLayer = true,
    onRetry = null,
    showBones = false,
    boneMode = 'pose',
    slots = [],
    activeBone = '',
    onBonePick = null,
    localAngles = {},
    onBoneRotate = null,
    onIkMove = null,
    onSlotMove = null,
  }: {
    modelSource?: string | File | Blob | Map<string, Blob> | null;
    emotion?: string;
    mouthOpen?: number;
    mouthVowel?: number;
    targetFps?: number;
    transformScope?: string;
    showHints?: boolean;
    status?: 'idle' | 'loading' | 'ready' | 'error';
    eyeTracking?: boolean;
    framing?: 'full' | 'bust' | 'face' | null;
    ambientSource?: string | null;
    selectable?: boolean;
    selectedLayerId?: string;
    onLayerPick?: ((id: string | null) => void) | null;
    onLayerMove?: ((id: string, dx: number, dy: number) => void) | null;
    onLayerResize?: ((id: string, w: number, h: number) => void) | null;
    onLayerRotate?: ((id: string, angle: number) => void) | null;
    requireAltToMoveLayer?: boolean;
    onRetry?: (() => void) | null;
    showBones?: boolean;
    boneMode?: 'pose' | 'bind';
    slots?: Array<{ id: string; x: number; y: number }>;
    activeBone?: string;
    onBonePick?: ((id: string | null) => void) | null;
    localAngles?: Record<string, number>;
    onBoneRotate?: ((id: string, angleDeg: number) => void) | null;
    onIkMove?: ((id: string, x: number, y: number) => void) | null;
    onSlotMove?: ((id: string, x: number, y: number) => void) | null;
  } = $props();
  let wrapEl: HTMLDivElement | null = $state(null);
  let canvasEl: HTMLCanvasElement | null = $state(null);
  let statusText = $state('');
  let renderer = $state<SoWLiveRenderer | null>(null);
  let disposed = false;
  let selectionRect = $state<{ x: number; y: number; w: number; h: number } | null>(null);
  let bonePoints = $state<Array<{ id: string; parent?: string; x: number; y: number; angle: number }>>([]);
  let ikPoints = $state<Array<{ id: string; x: number; y: number; weight: number }>>([]);
  let slotPoints = $state<Array<{ id: string; x: number; y: number }>>([]);
  let boneDrag: { id: string; startAngle: number; startPointer: number; cx: number; cy: number } | null = null;
  let ikDrag: string | null = null;
  let slotDrag = $state<string | null>(null);
  let selectionTimer: ReturnType<typeof setInterval> | null = null;
  let layerDrag: { id: string; x: number; y: number } | null = null;
  let handleDrag:
    | { kind: 'resize' | 'rotate'; id: string; startX: number; startY: number; w: number; h: number; angle: number; cx: number; cy: number }
    | null = null;

  function refreshSelectionRect(): void {
    if (!renderer || !selectedLayerId) {
      selectionRect = null;
      return;
    }
    selectionRect = renderer.layerScreenRect(selectedLayerId);
  }

  function refreshBoneOverlay(): void {
    if (!renderer || !showBones) {
      bonePoints = [];
      ikPoints = [];
      slotPoints = [];
      return;
    }
    if (boneMode !== 'bind' || !bonePoints.length) bonePoints = renderer.boneScreenPoints();
    ikPoints = boneMode === 'pose' ? renderer.ikScreenTargets() : [];
    if (boneMode === 'bind' && slots.length > 0) {
      slotPoints = slots.map((s) => {
        const [x, y] = pendingSlot?.id === s.id ? renderer!.modelToScreen(pendingSlot.x, pendingSlot.y) : renderer!.modelToScreen(s.x, s.y);
        return { id: s.id, x, y };
      });
    } else {
      slotPoints = [];
    }
  }

  function pointerInWrap(event: PointerEvent): [number, number] {
    const rect = wrapEl?.getBoundingClientRect();
    return [event.clientX - (rect?.left ?? 0), event.clientY - (rect?.top ?? 0)];
  }

  function startBoneDrag(id: string, event: PointerEvent): void {
    if (!renderer) return;
    event.preventDefault();
    event.stopPropagation();
    const bone = bonePoints.find((b) => b.id === id);
    if (!bone) return;
    const [px, py] = pointerInWrap(event);
    boneDrag = {
      id,
      startAngle: localAngles[id] ?? 0,
      startPointer: (Math.atan2(py - bone.y, px - bone.x) * 180) / Math.PI,
      cx: bone.x,
      cy: bone.y,
    };
    onBonePick?.(id);
    try {
      (event.currentTarget as Element).setPointerCapture(event.pointerId);
    } catch {}
  }

  function moveBoneDrag(event: PointerEvent): void {
    if (!boneDrag || !renderer) return;
    event.preventDefault();
    event.stopPropagation();
    const [px, py] = pointerInWrap(event);
    const pointer = (Math.atan2(py - boneDrag.cy, px - boneDrag.cx) * 180) / Math.PI;
    let next = boneDrag.startAngle + (pointer - boneDrag.startPointer);
    while (next > 180) next -= 360;
    while (next < -180) next += 360;
    onBoneRotate?.(boneDrag.id, Math.round(next));
  }

  let dragFrame = 0;
  let pendingSlot: { id: string; x: number; y: number } | null = null;

  function endBoneDrag(): void {
    cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    const final = pendingSlot;
    pendingSlot = null;
    if (final) onSlotMove?.(final.id, final.x, final.y);
    boneDrag = null;
    ikDrag = null;
    slotDrag = null;
  }

  function startSlotDrag(id: string, event: PointerEvent): void {
    event.preventDefault();
    event.stopPropagation();
    slotDrag = id;
    try {
      (event.currentTarget as Element).setPointerCapture(event.pointerId);
    } catch {}
  }

  function moveSlotDrag(event: PointerEvent): void {
    if (!slotDrag || !renderer) return;
    event.preventDefault();
    event.stopPropagation();
    const [mx, my] = renderer.screenToModel(event.clientX, event.clientY);
    pendingSlot = { id: slotDrag, x: Math.round(mx), y: Math.round(my) };
    if (!dragFrame) dragFrame = requestAnimationFrame(() => {
      dragFrame = 0;
      refreshBoneOverlay();
    });
  }

  function startIkDrag(id: string, event: PointerEvent): void {
    event.preventDefault();
    event.stopPropagation();
    ikDrag = id;
    try {
      (event.currentTarget as Element).setPointerCapture(event.pointerId);
    } catch {}
  }

  function moveIkDrag(event: PointerEvent): void {
    if (!ikDrag || !renderer) return;
    event.preventDefault();
    event.stopPropagation();
    const [nx, ny] = renderer.screenToModelNormalized(event.clientX, event.clientY);
    onIkMove?.(ikDrag, nx, ny);
  }

  function startHandle(kind: 'resize' | 'rotate', event: PointerEvent): void {
    if (!renderer || !selectedLayerId || !selectionRect) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = renderer.layerScreenRect(selectedLayerId);
    if (!rect) return;
    const wrapRect = wrapEl?.getBoundingClientRect();
    handleDrag = {
      kind,
      id: selectedLayerId,
      startX: event.clientX,
      startY: event.clientY,
      w: rect.w,
      h: rect.h,
      angle: 0,
      cx: (wrapRect?.left ?? 0) + rect.x + rect.w / 2,
      cy: (wrapRect?.top ?? 0) + rect.y + rect.h / 2,
    };
    try {
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    } catch {}
  }

  function moveHandle(event: PointerEvent): void {
    if (!handleDrag || !renderer) return;
    event.preventDefault();
    event.stopPropagation();
    if (handleDrag.kind === 'rotate') {
      const angle = Math.atan2(event.clientY - handleDrag.cy, event.clientX - handleDrag.cx) * 180 / Math.PI + 90;
      onLayerRotate?.(handleDrag.id, Math.round(angle * 10) / 10);
      return;
    }
    const [dx, dy] = renderer.modelDelta(event.clientX - handleDrag.startX, event.clientY - handleDrag.startY);
    const startW = selectionRect?.w || 1;
    const startH = selectionRect?.h || 1;
    const scale = renderer.getViewportScale();
    const w = Math.max(8, (startW / scale) + dx);
    const h = Math.max(8, (startH / scale) + dy);
    onLayerResize?.(handleDrag.id, Math.round(w), Math.round(h));
  }

  function endHandle(): void {
    handleDrag = null;
  }
  const expBase = () => {
    const base = String((import.meta as any)?.env?.BASE_URL || '/').replace(/\/+$/, '');
    return `${base}/vendor/sowlive/expressions`;
  };
  async function nativeBlob(path: string, maxBytes = 64 * 1024 * 1024): Promise<Blob> {
    const b64 = await readFileBase64(path, maxBytes);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes as unknown as BlobPart]);
  }
  async function readNativeFolder(abs: string): Promise<Map<string, Blob> | null> {
    const root = abs.replace(/[/\\]+$/, '');
    try {
      const modelBlob = await nativeBlob(`${root}/model.json`, 4 * 1024 * 1024);
      const model = JSON.parse(await modelBlob.text()) as {
        layers?: Array<{ texture?: string; frames?: string[] }>;
        expressions?: Array<{ id?: string }>;
        motions?: Array<{ id?: string }>;
      };
      const files = new Map<string, Blob>();
      files.set('model.json', modelBlob);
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
        [...wanted].map(async (name) => {
          try {
            files.set(name, await nativeBlob(`${root}/${name}`, 64 * 1024 * 1024));
          } catch {}
        }),
      );
      for (const layer of model.layers || []) {
        if (typeof layer.texture === 'string' && !files.has(layer.texture)) return null;
        for (const frame of layer.frames || []) if (!files.has(frame)) return null;
      }
      return files;
    } catch {
      return null;
    }
  }

  export function setEmotionMap(map: Record<string, { expression?: string; motion?: string; intensity?: number; params?: Record<string, number> }>): void {
    try {
      renderer?.setEmotionMap(map);
    } catch {}
  }

  export async function setExpression(nextEmotion: string): Promise<boolean> {
    if (!renderer) return false;
    return renderer.setExpression(nextEmotion);
  }

  export async function setEmotion(nextEmotion: string, immediate = false): Promise<void> {
    if (!renderer) return;
    try {
      await renderer.setEmotion(nextEmotion, immediate);
    } catch {}
  }

  export async function playMotion(group: string, index = 0, loop?: boolean): Promise<boolean> {
    if (!renderer) return false;
    try {
      return await renderer.playMotion(group, index, loop);
    } catch {
      return false;
    }
  }

  export function motionPosition(id: string): number | null {
    return renderer?.motionPosition(id) ?? null;
  }

  export function stopMotion(id?: string): void {
    try {
      renderer?.stopMotion(id);
    } catch {}
  }

  export function setTurnLimit(limit: number): void {
    try {
      renderer?.setTurnLimit(limit);
    } catch {}
  }

  export function setEmotionBodyProjectEnabled(enabled: boolean): void {
    try {
      renderer?.setEmotionBodyProjectEnabled(enabled);
    } catch {}
  }

  export function setEmotionBodyConfig(config: import('../../sowlive/types').SowBodyEmotionConfig | null): void {
    try {
      renderer?.setEmotionBodyConfig(config);
    } catch {}
  }

  export function setEmotionBodyStyle(style: import('../../sowlive/types').SowEmotionStyle): void {
    try {
      renderer?.setEmotionBodyStyle(style);
    } catch {}
  }

  export function setEmotionBodyVariant(variant: 'A' | 'B'): void {
    try {
      renderer?.setEmotionBodyVariant(variant);
    } catch {}
  }

  export function setEmotionBodyGestureDensity(density: number): void {
    try {
      renderer?.setEmotionBodyGestureDensity(density);
    } catch {}
  }

  export function setArmProfile(profile: import('../../sowlive/types').SowArmProfile | null): void {
    try {
      renderer?.setArmProfile(profile);
    } catch {}
  }

  export function getArmProfile(): import('../../sowlive/types').SowArmProfile | null {
    try {
      return renderer?.getArmProfile() ?? null;
    } catch {
      return null;
    }
  }

  export function captureEmotionThumbnail(maxSide = 256): string | null {
    try {
      return renderer?.snapshotDataUrl(maxSide) ?? null;
    } catch {
      return null;
    }
  }

  export function setBonePose(pose: Record<string, number>): void {
    try {
      renderer?.setBonePose(pose);
    } catch {}
  }

  export function clearBonePose(): void {
    try {
      renderer?.clearBonePose();
    } catch {}
  }

  export function setModelDefaults(
    pose: Record<string, number>,
    ik: Record<string, { x: number; y: number; weight?: number }>,
  ): void {
    try {
      renderer?.setModelDefaults(pose, ik);
    } catch {}
  }

  export function setIkTargets(targets: Record<string, { x: number; y: number; weight?: number }>): void {
    try {
      renderer?.setIkTargets(targets);
    } catch {}
  }

  export function clearIkTargets(): void {
    try {
      renderer?.clearIkTargets();
    } catch {}
  }

  export function scrubMotion(motion: import('../../sowlive/types').SowMotionFile, time: number): void {
    try {
      renderer?.scrubMotion(motion, time);
    } catch {}
  }

  export function clearScrub(): void {
    try {
      renderer?.clearScrub();
    } catch {}
  }

  export function hidePreviewIrises(hidden: boolean): void {
    if(renderer)renderer.previewHideIrises=hidden;
  }

  export function setForcedEyeState(state: import('../../sowlive/sprites').SowEyeStateId | null): void {
    try {
      renderer?.setForcedEyeState(state);
    } catch {}
  }

  export function setForcedMouthState(state: string | null): void {
    try {
      renderer?.setForcedMouthState(state);
    } catch {}
  }

  export function setBlushConfig(cfg: import('../../sowlive/types').SowBlushConfig | null): void {
    try {
      renderer?.setBlushConfig(cfg);
    } catch {}
  }

  export function setPreviewEffects(effects: import('../../sowlive/types').SowPreviewEffects): void {
    try {
      renderer?.setPreviewEffects(effects);
    } catch {}
  }

  export function listMotions(): string[] {
    try {
      return renderer?.listMotions() ?? [];
    } catch {
      return [];
    }
  }

  export function zoom(factor: number): void {
    try {
      renderer?.zoomByFactor(Number(factor) || 1);
    } catch {}
  }

  export function resetView(): void {
    try {
      renderer?.resetUser();
    } catch {}
  }

  export function setMouthOpen(v: number) {
    renderer?.setMouth(v);
  }

  export function setVowel(v: number) {
    renderer?.setVowel(v);
  }

  export function listMotionGroups(): string[] {
    try {
      return renderer?.listMotionGroups() ?? [];
    } catch {
      return [];
    }
  }

  export function useDriver(driver: import('../../sowlive/renderer').SowDriver): (() => void) | null {
    try {
      return renderer?.use(driver) ?? null;
    } catch {
      return null;
    }
  }

  export function setAmbientLighting(color: [number, number, number] | string, strength = 0.25): void {
    renderer?.setAmbientLighting(color, strength);
  }

  export function handleTouch(clientX: number, clientY: number) {
    return renderer?.handleTouch(clientX, clientY) ?? { zone: 'miss', action: '' };
  }

  export function pokeCenter(strength = 1.2): boolean {
    try {
      const rect = canvasEl?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return false;
      return renderer?.pokeAt(rect.left + rect.width / 2, rect.top + rect.height * 0.35, strength) ?? false;
    } catch {
      return false;
    }
  }

  export function isPointOnModel(clientX: number, clientY: number): boolean {
    return renderer?.isPointOnModel(clientX, clientY) ?? false;
  }

  export function applyLayout(model: import('../../sowlive/types').SowModel): boolean {
    try {
      return renderer?.applyLayout(model) ?? false;
    } catch {
      return false;
    }
  }

  export function setFraming(next: 'full' | 'bust' | 'face' | null): void {
    if (next) renderer?.setFraming(next);
    else renderer?.clearFraming();
  }

  export function stats(): { fps: number; layers: number; drawCalls: number; textureMb: number } {
    return renderer?.stats() ?? { fps: 0, layers: 0, drawCalls: 0, textureMb: 0 };
  }

  export function getParams(): Record<string, number> {
    try {
      return renderer?.currentParams() ?? {};
    } catch {
      return {};
    }
  }

  export function getBonePose(): Record<string, number> {
    try {
      return renderer?.currentBonePose() ?? {};
    } catch {
      return {};
    }
  }

  export function wake(): void {
    try {
      const r = renderer;
      if (!r || r.disposed) return;
      const rect = canvasEl?.getBoundingClientRect();
      const visible = !!rect && rect.width > 10 && rect.height > 10 && !document.hidden;
      if (visible) {
        r.resume();
        if (wrapEl) r.requestResize(wrapEl.clientWidth, wrapEl.clientHeight);
      }
    } catch {}
  }

  export function pokeAt(clientX: number, clientY: number, strength = 1): boolean {
    try {
      return renderer?.pokeAt(clientX, clientY, strength) ?? false;
    } catch {
      return false;
    }
  }

  function fitUntilStable() {
    const apply = () => {
      if (disposed || !renderer || !wrapEl) return;
      const w = wrapEl.clientWidth;
      const h = wrapEl.clientHeight;
      if (w > 10 && h > 10) {
        renderer.doResize(w, h);
        renderer.requestResize(w, h);
      }
    };
    apply();
    requestAnimationFrame(apply);
  }

  function currentSize(): { w: number; h: number } {
    return { w: wrapEl?.clientWidth ?? 0, h: wrapEl?.clientHeight ?? 0 };
  }

  async function resolveSource(src: NonNullable<typeof modelSource>): Promise<{ kind: 'url' | 'zip' | 'files'; url?: string; blob?: Blob; files?: Map<string, Blob> }> {
    if (typeof src === 'string') {
      const trimmed = src.trim();
      const lower = trimmed.toLowerCase();
      if (isExternalUrl(trimmed)) {
        return { kind: 'url', url: trimmed };
      }
      if (isTauri()) {
        let abs = trimmed;
        if (!/^[a-zA-Z]:[\\/]/.test(abs) && !abs.startsWith('/')) {
          const resolved = await resolveStoredPathAsync(trimmed);
          if (resolved) abs = resolved;
        }
        if (lower.endsWith('.sowlive') || lower.endsWith('.zip')) {
          try {
            const blob = await nativeBlob(abs, 256 * 1024 * 1024);
            if (blob.size > 4) return { kind: 'zip', blob };
          } catch (e) {
            throw new Error(vt.sowliveReadFileFailed.replace('{err}', e instanceof Error ? e.message : String(e)));
          }
          throw new Error(vt.sowliveEmptyModel);
        }
        let files: Map<string, Blob> | null = null;
        try {
          files = await readNativeFolder(abs);
        } catch (e) {
          throw new Error(vt.sowliveReadFolderFailed.replace('{err}', e instanceof Error ? e.message : String(e)));
        }
        if (files) return { kind: 'files', files };
        throw new Error(vt.sowliveNoModelJson);
      }
      if (lower.endsWith('.sowlive') || lower.endsWith('.zip')) {
        return { kind: 'url', url: trimmed };
      }
      const base = trimmed.includes('/') ? trimmed.slice(0, trimmed.lastIndexOf('/') + 1) : trimmed;
      return { kind: 'url', url: `${base.replace(/\/+$/, '')}/model.json` };
    }
    if (src instanceof Map) return { kind: 'files', files: src };
    const blob = src as Blob;
    const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
    if (head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04) {
      return { kind: 'zip', blob };
    }
    throw new Error('unsupported file: expected .sowlive or a model folder');
  }

  let lastPreviewFiles: Map<string, Blob> | null = null;
  let previewApplyToken = 0;

  async function tryIncrementalPreview(files: Map<string, Blob>): Promise<boolean> {
    if (!renderer || !lastPreviewFiles) return false;
    const modelBlob = files.get('model.json');
    if (!modelBlob) return false;
    let model: SowModel;
    try {
      model = JSON.parse(await modelBlob.text()) as SowModel;
    } catch {
      return false;
    }
    for (const [key, blob] of files) {
      if (key.startsWith('expressions/') || key.startsWith('motions/')) {
        if (lastPreviewFiles.get(key) !== blob) return false;
      }
    }
    const changed = new Map<string, ImageBitmap>();
    const seen = new Set<string>();
    try {
      for (const layer of model.layers || []) {
        const textures = [layer.texture, ...(layer.frames || [])];
        for (const tex of textures) {
          if (!tex || seen.has(tex)) continue;
          seen.add(tex);
          const prev = lastPreviewFiles.get(tex);
          const next = files.get(tex);
          if (!next || prev === next) continue;
          changed.set(tex, await decodeImage(next));
        }
      }
      const ok = renderer.applyAssets(model, changed);
      if (ok) lastPreviewFiles = files;
      return ok;
    } catch {
      return false;
    } finally {
      for (const bmp of changed.values()) {
        try {
          bmp.close();
        } catch {}
      }
    }
  }

  async function applyPreviewSource(source: Map<string, Blob>): Promise<void> {
    const token = ++previewApplyToken;
    lastModelSource = source;
    if (renderer && lastPreviewFiles) {
      const applied = await tryIncrementalPreview(source);
      if (token !== previewApplyToken) return;
      if (applied) {
        status = 'ready';
        statusText = '';
        return;
      }
    }
    if (token !== previewApplyToken) return;
    await loadAndSync(source);
  }

  function uploadSourceKey(source: File | Blob | Map<string, Blob>): string {
    let sig = '';
    if (source instanceof Map) {
      sig = [...source.entries()].map(([name, blob]) => `${name}:${blob.size}`).sort().join('|');
    } else if (typeof File !== 'undefined' && source instanceof File) {
      sig = `${source.name}:${source.size}:${source.lastModified}`;
    } else {
      sig = `${source.type}:${source.size}`;
    }
    let hash = 5381;
    for (let i = 0; i < sig.length; i++) hash = ((hash << 5) + hash + sig.charCodeAt(i)) | 0;
    return `sowlive-upload:${(hash >>> 0).toString(36)}`;
  }

  async function loadAndSync(source: NonNullable<typeof modelSource>) {
    if (!renderer) return;
    const key = typeof source === 'string' ? source : uploadSourceKey(source);
    try {
      const scope = await buildSowLoadScope(source, {
        convertFileSrc,
        isTauri: isTauri(),
        expBaseUrl: expBase(),
        resolveSource,
      });
      await loadIntoRenderer(renderer, scope, key, transformScope, expBase());
    } catch (e) {
      status = 'error';
      statusText = e instanceof Error ? e.message : String(e);
      return;
    }
    if (disposed || !renderer) return;
    if (modelSource !== source) return;
    lastPreviewFiles = source instanceof Map ? source : null;
    lastEmotion = (emotion || 'neutral').toLowerCase();
    await renderer.setEmotion(canonicalEmotion(emotion));
  }

  onMount(() => {
    let resizeObs: ResizeObserver | null = null;
    let visibilityObs: IntersectionObserver | null = null;
    let canvasVisible = true;
    let dragState: { x: number; y: number } | null = null;
    let adaptTimer: ReturnType<typeof setInterval> | null = null;
    let lowStreak = 0;
    let highStreak = 0;
    const baseFps = Math.max(15, Math.min(120, Math.round(Number(targetFps) || 60)));
    const governor = () => {
      const r = renderer;
      if (!r || r.disposed || document.hidden) return;
      const s = r.stats();
      if (!s.fps) return;
      if (s.fps < 34) {
        lowStreak++;
        highStreak = 0;
        if (lowStreak >= 2) {
          r.setTargetFps(30);
          lowStreak = 0;
        }
      } else if (s.fps > 56) {
        highStreak++;
        lowStreak = 0;
        if (highStreak >= 4) {
          r.setTargetFps(baseFps);
          highStreak = 0;
        }
      } else {
        lowStreak = 0;
        highStreak = 0;
      }
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      status = 'error';
      statusText = vt.sowliveContextLost;
      try {
        renderer?.pause();
      } catch {}
    };

    const isBackgrounded = () =>
      (typeof document !== 'undefined' && document.hidden) ||
      !canvasVisible;

    const pause = () => renderer?.pause();
    const resume = () => {
      if (isBackgrounded()) return;
      renderer?.resume();
      requestAnimationFrame(() => {
        if (disposed || !wrapEl) return;
        const { w, h } = currentSize();
        if (w > 10 && h > 10) renderer?.requestResize(w, h);
      });
    };

    let startPos = { x: 0, y: 0, time: 0 };
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || !canvasEl) return;
      if (selectable && renderer) {
        const hit = renderer.pickLayerAt(e.clientX, e.clientY);
        onLayerPick?.(hit);
        if (hit && (!requireAltToMoveLayer || e.altKey)) {
          layerDrag = { id: hit, x: e.clientX, y: e.clientY };
          try {
            canvasEl.setPointerCapture(e.pointerId);
          } catch {}
          canvasEl.style.cursor = 'grabbing';
          return;
        }
      }
      startPos = { x: e.clientX, y: e.clientY, time: Date.now() };
      dragState = { x: e.clientX, y: e.clientY };
      try {
        canvasEl.setPointerCapture(e.pointerId);
      } catch {}
      canvasEl.style.cursor = 'grabbing';
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!renderer) return;
      if (layerDrag) {
        const dx = e.clientX - layerDrag.x;
        const dy = e.clientY - layerDrag.y;
        layerDrag.x = e.clientX;
        layerDrag.y = e.clientY;
        const [mx, my] = renderer.modelDelta(dx, dy);
        onLayerMove?.(layerDrag.id, mx, my);
        return;
      }
      if (!dragState) return;
      const dx = e.clientX - dragState.x;
      const dy = e.clientY - dragState.y;
      dragState.x = e.clientX;
      dragState.y = e.clientY;
      renderer.addPan(dx, dy);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (layerDrag) {
        layerDrag = null;
        if (canvasEl) canvasEl.style.cursor = 'grab';
        return;
      }
      if (!dragState) return;
      const dist = Math.hypot(e.clientX - startPos.x, e.clientY - startPos.y);
      const dur = Date.now() - startPos.time;
      if (dist < 6 && dur < 350) {
        renderer?.handleTouch(e.clientX, e.clientY);
      }
      dragState = null;
      if (canvasEl) canvasEl.style.cursor = 'grab';
      renderer?.endGesture();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      renderer?.zoomByFactor(zoomStep(e.deltaY));
    };
    const onDblClick = () => {
      renderer?.resetUser();
    };

    let handleVisibilityChange: (() => null) | null = null;
    let handleWindowResize: (() => void) | null = null;

    (async () => {
      if (!canvasEl || !wrapEl || disposed) return;
      let created: SoWLiveRenderer;
      try {
        created = await SoWLiveRenderer.create(canvasEl, Number(targetFps) || 60);
      } catch (e) {
        status = 'error';
        statusText = e instanceof Error ? e.message : String(e);
        return;
      }
      if (disposed) {
        created.destroy();
        return;
      }
      created.onStatus = (s, text) => {
        status = s;
        statusText = text ?? '';
        if (s === 'ready') fitUntilStable();
      };
      created.setMouth(Number(mouthOpen));
      renderer = created;

      resizeObs = new ResizeObserver(() => {
        if (disposed || !wrapEl) return;
        const { w, h } = currentSize();
        renderer?.requestResize(w, h);
      });
      resizeObs.observe(wrapEl);
      adaptTimer = setInterval(governor, 2500);

      handleWindowResize = () => {
        if (disposed || !wrapEl) return;
        const { w, h } = currentSize();
        renderer?.requestResize(w, h);
      };
      window.addEventListener('resize', handleWindowResize);

      handleVisibilityChange = () => {
        if (document.hidden) pause();
        else resume();
        return null;
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);
      try {
        if (typeof IntersectionObserver !== 'undefined' && wrapEl) {
          visibilityObs = new IntersectionObserver(
            (entries) => {
              canvasVisible = (entries[0]?.isIntersecting ?? true) && (entries[0]?.intersectionRatio ?? 1) > 0;
              if (!canvasVisible) pause();
              else resume();
            },
            { threshold: 0 },
          );
          visibilityObs.observe(wrapEl);
        }
      } catch {}

      canvasEl.style.cursor = 'grab';
      canvasEl.addEventListener('pointerdown', onPointerDown);
      canvasEl.addEventListener('pointermove', onPointerMove);
      canvasEl.addEventListener('pointerup', onPointerUp);
      canvasEl.addEventListener('pointercancel', onPointerUp);
      canvasEl.addEventListener('wheel', onWheel, { passive: false });
      canvasEl.addEventListener('dblclick', onDblClick);
      canvasEl.addEventListener('webglcontextlost', onContextLost);

      fitUntilStable();
    })().catch((e) => {
      status = 'error';
      statusText = e instanceof Error ? e.message : String(e);
    });

    return () => {
      disposed = true;
      stopEyeLoop();
      try {
        if (handleVisibilityChange) {
          document.removeEventListener('visibilitychange', handleVisibilityChange);
        }
        if (handleWindowResize) {
          window.removeEventListener('resize', handleWindowResize);
        }
        visibilityObs?.disconnect();
        resizeObs?.disconnect();
        if (adaptTimer) clearInterval(adaptTimer);
        adaptTimer = null;
        canvasEl?.removeEventListener('pointerdown', onPointerDown);
        canvasEl?.removeEventListener('pointermove', onPointerMove);
        canvasEl?.removeEventListener('pointerup', onPointerUp);
        canvasEl?.removeEventListener('pointercancel', onPointerUp);
        canvasEl?.removeEventListener('wheel', onWheel);
        canvasEl?.removeEventListener('dblclick', onDblClick);
        canvasEl?.removeEventListener('webglcontextlost', onContextLost);
        renderer?.destroy();
      } catch {}
      renderer = null;
    };
  });

  let lastModelSource: typeof modelSource = null;
  $effect(() => {
    const p = modelSource;
    const r = renderer;
    if (!p) {
      lastModelSource = null;
      lastPreviewFiles = null;
      return;
    }
    if (!r) return;
    if (p !== lastModelSource) {
      if (p instanceof Map) {
        void applyPreviewSource(p);
      } else {
        lastModelSource = p;
        void loadAndSync(p);
      }
    }
  });
  $effect(() => {
    const id = selectedLayerId;
    const r = renderer;
    if (selectionTimer) clearInterval(selectionTimer);
    selectionTimer = null;
    if (!id || !r) {
      selectionRect = null;
      return;
    }
    refreshSelectionRect();
    selectionTimer = setInterval(refreshSelectionRect, 150);
    return () => {
      if (selectionTimer) clearInterval(selectionTimer);
      selectionTimer = null;
    };
  });

  $effect(() => {
    const r = renderer;
    const visible = showBones;
    if (!r || !visible) {
      bonePoints = [];
      ikPoints = [];
      return;
    }
    refreshBoneOverlay();
    let frame = 0;
    let lastRefresh = 0;
    const refresh = () => {
      if (!slotDrag && (boneMode === 'pose' || performance.now() - lastRefresh > 90)) {
        lastRefresh = performance.now();
        refreshBoneOverlay();
      }
      frame = requestAnimationFrame(refresh);
    };
    frame = requestAnimationFrame(refresh);
    return () => cancelAnimationFrame(frame);
  });

  let lastEmotion = '';
  $effect(() => {
    const e = (emotion || 'neutral').toLowerCase();
    const r = renderer;
    const ready = status === 'ready';
    if (!r) return;
    if (e !== lastEmotion || ready) {
      lastEmotion = e;
      void r.setEmotion(canonicalEmotion(e));
    }
  });
  $effect(() => {
    renderer?.setMouth(Number(mouthOpen));
    renderer?.setVowel(Number(mouthVowel));
  });
  $effect(() => {
    const fps = Number(targetFps);
    if (renderer && Number.isFinite(fps) && fps > 0) renderer.setTargetFps(fps);
  });
  $effect(() => {
    if (!renderer) return;
    if (framing) renderer.setFraming(framing);
    else renderer.clearFraming();
  });
  $effect(() => {
    const enabled = settingsStore.modules.emotionBodyEnabled;
    const strength = settingsStore.modules.emotionBodyStrength;
    renderer?.setEmotionBodyEnabled(enabled);
    renderer?.setEmotionBodyStrength(strength);
  });

  $effect(() => {
    if (status !== 'loading') return;
    const timer = setTimeout(() => {
      if (status === 'loading') {
        status = 'error';
        statusText = vt.sowliveLoadTimeout;
      }
    }, 8000);
    return () => clearTimeout(timer);
  });

  let eyeTimer: ReturnType<typeof setTimeout> | null = null;
  let eyeFailStreak = 0;

  function stopEyeLoop() {
    if (eyeTimer) {
      clearTimeout(eyeTimer);
      eyeTimer = null;
    }
  }

  function scheduleEye(ms: number) {
    if (eyeTimer) clearTimeout(eyeTimer);
    eyeTimer = setTimeout(() => {
      eyeTimer = null;
      void eyeTick();
    }, ms);
  }

  async function eyeTick() {
    if (disposed || !renderer || !canvasEl || document.hidden) {
      if (eyeTracking) scheduleEye(300);
      return;
    }
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const win = getCurrentWindow();
      const [pos, scale, winPos] = await Promise.all([
        invoke<[number, number]>('companion_get_cursor_pos'),
        win.scaleFactor(),
        win.outerPosition(),
      ]);
      const rect = canvasEl.getBoundingClientRect();
      const centerX = winPos.x / scale + rect.left + rect.width / 2;
      const centerY = winPos.y / scale + rect.top + rect.height / 2;
      const dx = pos[0] / scale - centerX;
      const dy = pos[1] / scale - centerY;
      const rawX = Math.abs(dx) < 8 ? 0 : dx / 600;
      const rawY = Math.abs(dy) < 8 ? 0 : dy / 600;
      gaze.x += (rawX - gaze.x) * 0.35;
      gaze.y += (rawY - gaze.y) * 0.35;
      renderer?.focusAt(Math.max(-1, Math.min(1, gaze.x)), Math.max(-1, Math.min(1, -gaze.y)));
      eyeFailStreak = 0;
      if (eyeTracking) scheduleEye(120);
    } catch (err) {
      eyeFailStreak += 1;
      if (!cursorUnsupportedLogged) {
        cursorUnsupportedLogged = true;
        const msg = platformUnsupportedMessage(err);
        if (msg) appLogger.warn('platform', msg);
      }
      if (eyeTracking) scheduleEye(eyeFailStreak >= 5 ? 1500 : 120);
    }
  }

  const gaze = { x: 0, y: 0 };
  let cursorUnsupportedLogged = false;

  $effect(() => {
    if (eyeTracking && isTauri()) {
      eyeFailStreak = 0;
      gaze.x = 0;
      gaze.y = 0;
      scheduleEye(0);
    } else {
      stopEyeLoop();
    }
  });

  $effect(() => {
    const src = ambientSource;
    const r = renderer;
    if (!r) return;
    if (!src || typeof src !== 'string' || !src.trim()) {
      r.setAmbientLighting([1, 1, 1], 0);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 16;
        c.height = 16;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let red = 0, green = 0, blue = 0, count = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] > 30) {
            red += data[i];
            green += data[i + 1];
            blue += data[i + 2];
            count++;
          }
        }
        if (count > 0) {
          red /= count * 255;
          green /= count * 255;
          blue /= count * 255;
          
          const maxVal = Math.max(red, green, blue, 0.05);
          const normR = Math.min(1.25, (red / maxVal) * 1.05);
          const normG = Math.min(1.25, (green / maxVal) * 1.05);
          const normB = Math.min(1.25, (blue / maxVal) * 1.05);
          r.setAmbientLighting([normR, normG, normB], 0.22);
        }
      } catch {}
    };
    img.onerror = () => {
      r.setAmbientLighting([1, 1, 1], 0);
    };
    img.src = src;
  });
</script>

<div bind:this={wrapEl} class="relative w-full h-full min-h-0">
  <canvas
    bind:this={canvasEl}
    class="w-full h-full block cursor-grab"
    aria-label={vt.sowliveCanvasAria}
  ></canvas>
  {#if selectable && selectionRect && selectedLayerId}
    <div
      class="pointer-events-none absolute border border-[var(--accent-bright)]/80"
      style:left="{selectionRect.x}px"
      style:top="{selectionRect.y}px"
      style:width="{selectionRect.w}px"
      style:height="{selectionRect.h}px"
    >
      <span class="absolute -top-1 -left-1 w-2 h-2 bg-[var(--accent-bright)]"></span>
      <span class="absolute -top-1 -right-1 w-2 h-2 bg-[var(--accent-bright)]"></span>
      <span class="absolute -bottom-1 -left-1 w-2 h-2 bg-[var(--accent-bright)]"></span>
      <button
        class="pointer-events-auto absolute -bottom-2 -right-2 w-4 h-4 rounded-sm bg-[var(--accent-bright)] border border-black/40 cursor-nwse-resize"
        aria-label={vt.sowliveResizeLayer}
        onpointerdown={(e) => startHandle('resize', e)}
        onpointermove={moveHandle}
        onpointerup={endHandle}
        onpointercancel={endHandle}
      ></button>
      <button
        class="pointer-events-auto absolute left-1/2 -top-7 -translate-x-1/2 w-4 h-4 rounded-full bg-[var(--accent-bright)] border border-black/40 cursor-grab"
        aria-label={vt.sowliveRotateLayer}
        onpointerdown={(e) => startHandle('rotate', e)}
        onpointermove={moveHandle}
        onpointerup={endHandle}
        onpointercancel={endHandle}
      ></button>
    </div>
  {/if}
  {#if showBones && bonePoints.length > 0}
    <svg class="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
      {#if boneMode === 'bind'}
        {#each slotPoints as joint}
          {@const parentId = joint.id === 'head_top' || joint.id.startsWith('shoulder_') || joint.id.startsWith('hip_') ? 'neck' : joint.id.startsWith('elbow_') ? joint.id.replace('elbow_', 'shoulder_') : joint.id.startsWith('hand_') ? joint.id.replace('hand_', 'elbow_') : ''}
          {@const base = slotPoints.find(p => p.id === parentId)}
          {#if base}<line x1={base.x} y1={base.y} x2={joint.x} y2={joint.y} stroke="var(--accent)" stroke-width="2" opacity=".8" />{/if}
        {/each}
      {:else}
      {#each bonePoints as bone (bone.id)}
        {@const parent = bone.parent ? bonePoints.find((b) => b.id === bone.parent) : null}
        {#if parent}
          <line
            x1={parent.x}
            y1={parent.y}
            x2={bone.x}
            y2={bone.y}
            stroke={bone.id === activeBone ? 'var(--accent-bright)' : 'rgba(125,211,252,0.55)'}
            stroke-width={bone.id === activeBone ? 2.2 : 1.4}
            stroke-linecap="round"
          />
        {/if}
      {/each}
      {/if}
    </svg>
    {#if boneMode === 'bind' && slotPoints.length > 0}
      {#each slotPoints as sp (sp.id)}
        <button
          type="button"
          class="pointer-events-auto absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-black/70 bg-[var(--accent)] touch-none cursor-move active:cursor-grabbing hover:scale-125 transition-transform shadow-md"
          style:left="{sp.x}px"
          style:top="{sp.y}px"
          aria-label={sp.id}
          title={sp.id}
          onpointerdown={(e) => startSlotDrag(sp.id, e)}
          onpointermove={moveSlotDrag}
          onpointerup={endBoneDrag}
          onpointercancel={endBoneDrag}
        ></button>
        {#if slotDrag === sp.id}
        <span
          class="pointer-events-none absolute -translate-x-1/2 translate-y-2.5 px-1.5 py-0.5 rounded bg-black/80 border border-white/10 text-[10px] text-white/85 whitespace-nowrap"
          style:left="{sp.x}px"
          style:top="{sp.y}px"
        >
          {sp.id}
        </span>
        {/if}
      {/each}
    {:else}
      {#each bonePoints as bone (bone.id)}
        <button
          type="button"
          class="pointer-events-auto absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border cursor-grab active:cursor-grabbing transition-transform hover:scale-125 {bone.id === activeBone ? 'bg-[var(--accent-bright)] border-black/70 ring-2 ring-white/60' : 'bg-sky-300/85 border-black/45'}"
          style:left="{bone.x}px"
          style:top="{bone.y}px"
          aria-label={bone.id}
          title="{bone.id} ({Math.round(localAngles[bone.id] ?? 0)}° · dbl-click reset)"
          onpointerdown={(e) => startBoneDrag(bone.id, e)}
          onpointermove={moveBoneDrag}
          onpointerup={endBoneDrag}
          onpointercancel={endBoneDrag}
          ondblclick={() => onBoneRotate?.(bone.id, 0)}
        ></button>
        {#if bone.id === activeBone}
          <span
            class="pointer-events-none absolute -translate-x-1/2 translate-y-2.5 px-1.5 py-0.5 rounded bg-black/80 border border-white/15 text-[9px] font-mono text-[var(--accent-bright)] whitespace-nowrap"
            style:left="{bone.x}px"
            style:top="{bone.y}px"
          >
            {bone.id} · {Math.round(localAngles[bone.id] ?? 0)}°
          </span>
        {/if}
      {/each}
      {#each ikPoints as ik (ik.id)}
        <button
          type="button"
          class="pointer-events-auto absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-black/50 bg-amber-300/90 cursor-move active:cursor-grabbing hover:scale-125 transition-transform"
          style:left="{ik.x}px"
          style:top="{ik.y}px"
          aria-label={ik.id}
          title="{ik.id} (IK)"
          onpointerdown={(e) => startIkDrag(ik.id, e)}
          onpointermove={moveIkDrag}
          onpointerup={endBoneDrag}
          onpointercancel={endBoneDrag}
        ></button>
        <span
          class="pointer-events-none absolute -translate-x-1/2 translate-y-3 px-1 py-0.5 rounded bg-black/70 text-[8px] font-mono text-amber-200 whitespace-nowrap"
          style:left="{ik.x}px"
          style:top="{ik.y}px"
        >
          IK:{ik.id}
        </span>
      {/each}
    {/if}
  {/if}
  {#if status === 'loading'}
    <div class="absolute inset-0 flex items-center justify-center text-white/50 text-xs">{i18n.t.visualization.sowliveLoading}</div>
  {:else if status === 'error' && statusText}
    <div class="absolute inset-x-2 bottom-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-200 text-[11px] px-2.5 py-1.5 flex items-center gap-2">
      <span class="min-w-0 flex-1">SoW Live: {statusText}</span>
      {#if onRetry}
        <button
          type="button"
          class="shrink-0 h-6 px-2 rounded-md border border-rose-300/30 bg-rose-400/10 hover:bg-rose-400/20 text-[10px] font-bold text-rose-100 cursor-pointer"
          onclick={() => onRetry?.()}
        >
          {vt.sowliveRetry}
        </button>
      {/if}
    </div>
  {:else if status === 'ready' && showHints}
    <div class="absolute left-2 bottom-2 text-[10px] font-mono text-white/35 bg-black/40 rounded-md px-2 py-1 pointer-events-none">
      {i18n.t.visualization.sowliveControls}
    </div>
  {/if}
</div>
