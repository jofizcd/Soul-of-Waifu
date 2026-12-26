<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Brush, Eraser, Lasso, RotateCcw, Scissors, Wand2 } from 'lucide-svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { decodeImage } from '../../sowlive/image';
  import { SOW_ANATOMY_SLOTS, type SowAnatomySlotId } from '../../sowlive/slots';
  import {
    cutoutLayerFromMask,
    eraseMaskFromLayerBlob,
    magicWandMask,
    paintCircleMask,
    rasterizePolygonMask,
    type CutoutHoleMode,
    type CutoutResult,
  } from '../../sowlive/cutout';
  import type { SowStudioLayer } from '../../sowlive/studio';
  import SowSelect from '../ui/SowSelect.svelte';

  const t = $derived(i18n.t.creator);

  let {
    layers = [],
    portrait = null,
    canvasW = 512,
    canvasH = 768,
    initialSourceId = '',
    initialTargetSlot = 'hair_front',
    onCommitCutout = async () => {},
    onEraseFromLayer = async () => {},
  }: {
    layers: SowStudioLayer[];
    portrait?: ImageBitmap | null;
    canvasW?: number;
    canvasH?: number;
    initialSourceId?: string;
    initialTargetSlot?: SowAnatomySlotId;
    onCommitCutout?: (payload: {
      sourceLayerId: string;
      targetSlot: SowAnatomySlotId;
      holeMode: CutoutHoleMode;
      result: CutoutResult;
    }) => Promise<void> | void;
    onEraseFromLayer?: (payload: {
      sourceLayerId: string;
      updatedSourceBlob: Blob;
    }) => Promise<void> | void;
  } = $props();

  type ToolKind = 'lasso' | 'brush' | 'erase' | 'wand';

  let sourceId = $state('');
  let targetSlot = $state<SowAnatomySlotId>('hair_front');
  let holeMode = $state<CutoutHoleMode>('skin');
  let holeModeManual = $state(false);

  function recommendedHoleMode(slot: SowAnatomySlotId): CutoutHoleMode {
    if (
      slot === 'hair_front' ||
      slot === 'brow_L' ||
      slot === 'brow_R' ||
      slot === 'eye_L' ||
      slot === 'eye_R' ||
      slot === 'mouth' ||
      slot === 'blush' ||
      slot === 'shadow'
    ) {
      return 'skin';
    }
    return 'erase';
  }
  let tool = $state<ToolKind>('lasso');
  let brushRadius = $state(18);
  let wandTolerance = $state(28);
  let featherPx = $state(2);
  let busy = $state(false);
  let statusMsg = $state('');

  let canvasEl: HTMLCanvasElement | null = $state(null);
  let srcBmp: ImageBitmap | null = null;
  let srcPixels: Uint8ClampedArray | null = null;
  let mask: Uint8Array | null = null;
  let maskW = 0;
  let maskH = 0;
  let maskCanvas: HTMLCanvasElement | null = null;
  let tintCanvas: HTMLCanvasElement | null = null;
  let maskHasInk = false;

  let lassoPts = $state<Array<[number, number]>>([]);
  let painting = false;
  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let panning = false;
  let lastPan: { x: number; y: number } | null = null;

  const portraitId = ':portrait-source:';
  const fromPortrait = $derived(!!portrait && sourceId === portraitId);
  const sourceLayer = $derived(fromPortrait && portrait
    ? { id: portraitId, x: 0, y: 0, w: canvasW, h: canvasH, blob: portrait }
    : layers.find(l => l.id === sourceId) ?? null);
  let loadRevision = 0;
  onDestroy(() => {
    loadRevision++;
    srcBmp?.close();
  });

  $effect(() => {
    if (initialTargetSlot) {
      targetSlot = initialTargetSlot;
      if (!holeModeManual) holeMode = recommendedHoleMode(initialTargetSlot);
    }
  });

  $effect(() => {
    if (fromPortrait || layers.some(l => l.id === sourceId)) return;
    sourceId = portrait ? portraitId : layers.find(l => l.id === initialSourceId)?.id ?? layers[0]?.id ?? '';
  });

  function slotLabel(labelKey: string): string {
    return (t as unknown as Record<string, string>)[labelKey] || labelKey;
  }

  const slotOptions = $derived(
    SOW_ANATOMY_SLOTS.filter((s) => s.id !== 'custom').map((s) => ({
      value: s.id,
      label: slotLabel(s.labelKey),
    })),
  );

  async function loadSourceLayer(layer: typeof sourceLayer) {
    const revision = ++loadRevision;
    srcBmp?.close();
    srcBmp = null;
    srcPixels = null;
    mask = null;
    maskCanvas = null;
    tintCanvas = null;
    maskHasInk = false;
    lassoPts = [];
    if (!layer) return;
    const bmp = layer.blob instanceof Blob ? await decodeImage(layer.blob) : await createImageBitmap(layer.blob);
    if (revision !== loadRevision) {
      bmp.close();
      return;
    }
    srcBmp = bmp;
    maskW = Math.max(1, Math.round(layer.w));
    maskH = Math.max(1, Math.round(layer.h));
    mask = new Uint8Array(maskW * maskH);

    const off = document.createElement('canvas');
    off.width = maskW;
    off.height = maskH;
    const octx = off.getContext('2d', { willReadFrequently: true });
    if (octx) {
      octx.drawImage(bmp, 0, 0, maskW, maskH);
      srcPixels = octx.getImageData(0, 0, maskW, maskH).data;
    }
    draw();
  }

  function ensureMaskCanvases(): boolean {
    if (maskCanvas && tintCanvas && maskCanvas.width === maskW && maskCanvas.height === maskH) return true;
    maskCanvas = document.createElement('canvas');
    maskCanvas.width = maskW;
    maskCanvas.height = maskH;
    tintCanvas = document.createElement('canvas');
    tintCanvas.width = maskW;
    tintCanvas.height = maskH;
    maskHasInk = false;
    return true;
  }

  function rebuildMaskCanvas(): void {
    if (!mask || !ensureMaskCanvases()) return;
    const ctx = maskCanvas!.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(maskW, maskH);
    const data = img.data;
    let ink = false;
    for (let i = 0; i < mask.length; i++) {
      const a = mask[i];
      if (a > 0) {
        const i4 = i * 4;
        data[i4] = 255;
        data[i4 + 1] = 255;
        data[i4 + 2] = 255;
        data[i4 + 3] = a;
        ink = true;
      }
    }
    ctx.putImageData(img, 0, 0);
    maskHasInk = ink;
  }

  function paintMaskCanvasCircle(cx: number, cy: number, radius: number, add: boolean): void {
    if (!ensureMaskCanvases()) return;
    const ctx = maskCanvas!.getContext('2d');
    if (!ctx) return;
    ctx.globalCompositeOperation = add ? 'source-over' : 'destination-out';
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1, radius), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    if (add) maskHasInk = true;
  }

  $effect(() => {
    void loadSourceLayer(sourceLayer);
  });

  function view(): { scale: number; ox: number; oy: number } {
    const el = canvasEl;
    const cw = el?.clientWidth || 1;
    const ch = el?.clientHeight || 1;
    const base = Math.min(cw / Math.max(1, canvasW), ch / Math.max(1, canvasH)) * 0.92;
    const scale = base * zoom;
    return {
      scale,
      ox: (cw - canvasW * scale) / 2 + panX,
      oy: (ch - canvasH * scale) / 2 + panY,
    };
  }

  function toLayerPoint(e: PointerEvent): [number, number] | null {
    if (!canvasEl || !sourceLayer) return null;
    const rect = canvasEl.getBoundingClientRect();
    const v = view();
    const mx = (e.clientX - rect.left - v.ox) / v.scale;
    const my = (e.clientY - rect.top - v.oy) / v.scale;
    return [mx - sourceLayer.x, my - sourceLayer.y];
  }

  function draw() {
    const el = canvasEl;
    const layer = sourceLayer;
    if (!el || !layer || !srcBmp) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, el.clientWidth);
    const h = Math.max(1, el.clientHeight);
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const v = view();
    ctx.save();
    ctx.translate(v.ox, v.oy);
    ctx.scale(v.scale, v.scale);

    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1 / v.scale;
    ctx.strokeRect(0, 0, canvasW, canvasH);

    ctx.drawImage(srcBmp, layer.x, layer.y, layer.w, layer.h);

    if (mask && maskCanvas && tintCanvas && maskHasInk && maskW > 0 && maskH > 0) {
      const octx = tintCanvas.getContext('2d');
      if (octx) {
        octx.setTransform(1, 0, 0, 1, 0, 0);
        octx.clearRect(0, 0, maskW, maskH);
        octx.drawImage(maskCanvas, 0, 0);
        octx.globalCompositeOperation = 'source-in';
        octx.fillStyle = 'rgba(56,189,248,0.45)';
        octx.fillRect(0, 0, maskW, maskH);
        octx.globalCompositeOperation = 'source-over';
        ctx.drawImage(tintCanvas, layer.x, layer.y, layer.w, layer.h);
      }
    }

    if (lassoPts.length > 0) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2 / v.scale;
      ctx.beginPath();
      lassoPts.forEach(([px, py], i) => {
        const gx = layer.x + px;
        const gy = layer.y + py;
        if (i === 0) ctx.moveTo(gx, gy);
        else ctx.lineTo(gx, gy);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(251,191,36,0.16)';
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  function clearSelection() {
    if (mask) mask.fill(0);
    if (maskCanvas) {
      const ctx = maskCanvas.getContext('2d');
      ctx?.clearRect(0, 0, maskW, maskH);
    }
    maskHasInk = false;
    lassoPts = [];
    statusMsg = '';
    draw();
  }

  function onDown(e: PointerEvent) {
    if (!canvasEl) return;
    if (e.button === 1 || e.button === 2) {
      panning = true;
      lastPan = { x: e.clientX, y: e.clientY };
      canvasEl.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0 || !mask) return;
    const pt = toLayerPoint(e);
    if (!pt) return;

    if (tool === 'wand' && srcPixels) {
      const add = magicWandMask(srcPixels, maskW, maskH, pt[0], pt[1], wandTolerance);
      for (let i = 0; i < mask.length; i++) {
        if (add[i] > mask[i]) mask[i] = add[i];
      }
      rebuildMaskCanvas();
      draw();
      return;
    }

    if (tool === 'lasso') {
      painting = true;
      lassoPts = [pt];
      canvasEl.setPointerCapture(e.pointerId);
      draw();
      return;
    }

    if (tool === 'brush' || tool === 'erase') {
      painting = true;
      paintCircleMask(mask, maskW, maskH, pt[0], pt[1], brushRadius, tool === 'brush' ? 255 : 0);
      paintMaskCanvasCircle(pt[0], pt[1], brushRadius, tool === 'brush');
      canvasEl.setPointerCapture(e.pointerId);
      draw();
    }
  }

  function onMove(e: PointerEvent) {
    if (panning && lastPan) {
      panX += e.clientX - lastPan.x;
      panY += e.clientY - lastPan.y;
      lastPan = { x: e.clientX, y: e.clientY };
      draw();
      return;
    }
    if (!painting || !mask) return;
    const pt = toLayerPoint(e);
    if (!pt) return;

    if (tool === 'lasso') {
      const prev = lassoPts[lassoPts.length - 1];
      if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) >= 2) {
        lassoPts = [...lassoPts, pt];
        draw();
      }
    } else if (tool === 'brush' || tool === 'erase') {
      paintCircleMask(mask, maskW, maskH, pt[0], pt[1], brushRadius, tool === 'brush' ? 255 : 0);
      paintMaskCanvasCircle(pt[0], pt[1], brushRadius, tool === 'brush');
      draw();
    }
  }

  function onUp() {
    panning = false;
    lastPan = null;
    if (!painting) return;
    painting = false;
    if (tool === 'lasso' && mask && lassoPts.length >= 3) {
      rasterizePolygonMask(mask, maskW, maskH, lassoPts, 255);
      rebuildMaskCanvas();
      lassoPts = [];
      draw();
    }
  }

  async function applyCutout() {
    if (!sourceLayer || !mask || busy) return;
    statusMsg = '';
    busy = true;
    try {
      const mode = fromPortrait ? 'keep' : holeMode;
      const res = await cutoutLayerFromMask({
        sourceBlob: sourceLayer.blob,
        layerX: sourceLayer.x,
        layerY: sourceLayer.y,
        layerW: sourceLayer.w,
        layerH: sourceLayer.h,
        mask,
        maskW,
        maskH,
        featherPx,
        holeMode: mode,
      });
      if (!res) {
        statusMsg = t.sowliveCutoutEmpty;
        return;
      }
      await onCommitCutout({
        sourceLayerId: sourceLayer.id,
        targetSlot,
        holeMode: mode,
        result: res,
      });
      mask?.fill(0);
      lassoPts = [];
      statusMsg = t.sowliveCutoutDone.replace('{name}', targetSlot);
      await loadSourceLayer(sourceLayer);
    } finally {
      busy = false;
    }
  }

  async function eraseFromSourceOnly() {
    if (!sourceLayer || !(sourceLayer.blob instanceof Blob) || !mask || busy) return;
    statusMsg = '';
    busy = true;
    try {
      const updated = await eraseMaskFromLayerBlob({
        sourceBlob: sourceLayer.blob,
        mask,
        maskW,
        maskH,
        featherPx,
      });
      if (!updated) {
        statusMsg = t.sowliveCutoutEmpty;
        return;
      }
      await onEraseFromLayer({
        sourceLayerId: sourceLayer.id,
        updatedSourceBlob: updated,
      });
      mask?.fill(0);
      lassoPts = [];
      statusMsg = t.sowliveCutoutErasedDone;
      await loadSourceLayer(sourceLayer);
    } finally {
      busy = false;
    }
  }

  $effect(() => {
    const el = canvasEl;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom = Math.max(0.3, Math.min(6, zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      draw();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });
</script>

<div class="relative w-full h-full flex flex-col">
  <div class="flex flex-wrap items-center gap-1.5 px-3 py-2 bg-black/55 border-b border-white/10 text-[11px] z-10 pr-48">
    <div class="flex items-center gap-1 bg-black/40 border border-white/10 rounded-lg p-0.5">
      <button
        type="button"
        class="h-7 px-2 rounded-md flex items-center gap-1 font-semibold cursor-pointer {tool === 'lasso' ? 'bg-[var(--accent)] text-black' : 'text-white/75 hover:text-white'}"
        onclick={() => (tool = 'lasso')}
      >
        <Lasso class="w-3.5 h-3.5" />
        <span>{t.sowliveCutoutToolLasso}</span>
      </button>
      <button
        type="button"
        class="h-7 px-2 rounded-md flex items-center gap-1 font-semibold cursor-pointer {tool === 'brush' ? 'bg-[var(--accent)] text-black' : 'text-white/75 hover:text-white'}"
        onclick={() => (tool = 'brush')}
      >
        <Brush class="w-3.5 h-3.5" />
        <span>{t.sowliveCutoutToolBrush}</span>
      </button>
      <button
        type="button"
        class="h-7 px-2 rounded-md flex items-center gap-1 font-semibold cursor-pointer {tool === 'erase' ? 'bg-[var(--accent)] text-black' : 'text-white/75 hover:text-white'}"
        onclick={() => (tool = 'erase')}
      >
        <Eraser class="w-3.5 h-3.5" />
        <span>{t.sowliveCutoutToolErase}</span>
      </button>
      <button
        type="button"
        class="h-7 px-2 rounded-md flex items-center gap-1 font-semibold cursor-pointer {tool === 'wand' ? 'bg-[var(--accent)] text-black' : 'text-white/75 hover:text-white'}"
        onclick={() => (tool = 'wand')}
      >
        <Wand2 class="w-3.5 h-3.5" />
        <span>{t.sowliveCutoutToolWand}</span>
      </button>
    </div>

    {#if tool === 'brush' || tool === 'erase'}
      <label class="flex items-center gap-1.5 text-white/75 px-2">
        <span>{t.sowliveCutoutBrushSize}: {brushRadius}px</span>
        <input type="range" min="4" max="64" step="1" bind:value={brushRadius} class="w-20 accent-[var(--accent)]" />
      </label>
    {:else if tool === 'wand'}
      <label class="flex items-center gap-1.5 text-white/75 px-2">
        <span>{t.sowliveCutoutWandTol}: {wandTolerance}</span>
        <input type="range" min="4" max="80" step="1" bind:value={wandTolerance} class="w-20 accent-[var(--accent)]" />
      </label>
    {/if}

    <label class="flex items-center gap-1.5 text-white/75 px-2">
      <span>{t.sowliveCutoutFeather}: {featherPx}px</span>
      <input type="range" min="0" max="8" step="1" bind:value={featherPx} class="w-16 accent-[var(--accent)]" />
    </label>

    <button
      type="button"
      class="h-7 px-2 rounded-lg bg-white/10 hover:bg-white/15 text-white/80 flex items-center gap-1 cursor-pointer"
      onclick={clearSelection}
    >
      <RotateCcw class="w-3 h-3" />
      <span>{t.sowliveCutoutClear}</span>
    </button>
  </div>

  <div class="relative flex-1 min-h-0">
    <canvas
      bind:this={canvasEl}
      class="w-full h-full block touch-none cursor-crosshair"
      onpointerdown={onDown}
      onpointermove={onMove}
      onpointerup={onUp}
      onpointercancel={onUp}
      oncontextmenu={(e) => e.preventDefault()}
    ></canvas>
    <div class="absolute bottom-2 left-2 text-[11px] text-white/75 bg-black/70 border border-white/10 rounded-md px-2.5 py-1 pointer-events-none max-w-[75%]">
      {statusMsg || t.sowliveCutoutHint}
    </div>
  </div>

  <div class="flex flex-wrap items-center gap-2 px-3 py-2 bg-black/65 border-t border-white/10 text-[11px]">
    <label class="flex items-center gap-1.5 min-w-[160px]">
      <span class="text-white/55 shrink-0">{t.sowliveCutoutSourceLayer}:</span>
      <SowSelect
        value={sourceId}
        disabled={busy}
        options={[...(portrait ? [{ value: portraitId, label: t.sowliveCutoutPortrait }] : []), ...layers.map(l => ({ value: l.id, label: l.id }))]}
        onChange={(v) => (sourceId = String(v))}
      />
    </label>
    <label class="flex items-center gap-1.5 min-w-[180px]">
      <span class="text-white/55 shrink-0">{t.sowliveCutoutTargetSlot}:</span>
      <SowSelect
        value={targetSlot}
        options={slotOptions}
        searchable
        onChange={(v) => {
          targetSlot = String(v) as SowAnatomySlotId;
          if (!holeModeManual) holeMode = recommendedHoleMode(targetSlot);
        }}
      />
    </label>
    <label class="flex items-center gap-1.5 min-w-[180px]">
      <span class="text-white/55 shrink-0">{t.sowliveCutoutHoleMode}:</span>
      <SowSelect
        disabled={fromPortrait || busy}
        value={fromPortrait ? 'keep' : holeMode}
        options={[
          { value: 'erase', label: t.sowliveCutoutHoleErase },
          { value: 'skin', label: t.sowliveCutoutHoleSkin },
          { value: 'inpaint', label: t.sowliveCutoutHoleInpaint },
          { value: 'keep', label: t.sowliveCutoutHoleKeep },
        ]}
        onChange={(v) => {
          holeMode = String(v) as CutoutHoleMode;
          holeModeManual = true;
        }}
      />
    </label>
    <div class="ml-auto flex items-center gap-1.5">
      <button
        type="button"
        disabled={busy || !sourceLayer || fromPortrait}
        class="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white/90 font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        onclick={() => void eraseFromSourceOnly()}
      >
        <Eraser class="w-3.5 h-3.5" />
        <span>{t.sowliveCutoutEraseOnly}</span>
      </button>
      <button
        type="button"
        disabled={busy || !sourceLayer}
        class="h-8 px-3.5 rounded-lg bg-[var(--accent)] text-black font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        onclick={() => void applyCutout()}
      >
        <Scissors class="w-3.5 h-3.5" />
        <span>{t.sowliveCutoutApply}</span>
      </button>
    </div>
  </div>
</div>
