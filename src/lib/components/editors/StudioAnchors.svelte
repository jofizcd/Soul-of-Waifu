<script lang="ts">
  import type { SowAnchors } from '../../sowlive/types';
  import {
    computeBezierTangents,
    expandPoly,
    eyeContoursFromBox,
    mouthAreaPoly,
    polyBounds,
    rotatePoints,
    sampleBezierCurve,
    shiftPoly,
  } from '../../sowlive/contours';
  import { syncBrowBox, setBrowBox as setStudioBrowBox, fitIrisFromRing } from '../../sowlive/studio';
  import { i18n } from '../../i18n/translations.svelte';

  const t = $derived(i18n.t.creator);

  interface AnchorImage {
    bmp: ImageBitmap;
    x: number;
    y: number;
    w: number;
    h: number;
  }

  interface LayerBox {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    angle?: number;
    visible: boolean;
    locked?: boolean;
  }

  let {
    images = [],
    canvasW = 512,
    canvasH = 768,
    anchors = $bindable(),
    layers = [],
    chains = [],
    selectedId = '',
    onSelect = null,
    onMoveLayer = null,
    onScaleLayer = null,
    onRotateLayer = null,
    onBeginEdit = null,
    onEndEdit = null,
    onContoursChanged = null,
    polyTool = $bindable(null),
    grid = false,
    snap = false,
  }: {
    images?: AnchorImage[];
    canvasW?: number;
    canvasH?: number;
    anchors: SowAnchors;
    layers?: LayerBox[];
    chains?: Array<{ id: string; points: Array<[number, number]> }>;
    selectedId?: string;
    onSelect?: ((id: string) => void) | null;
    onMoveLayer?: ((id: string, dx: number, dy: number) => void) | null;
    onScaleLayer?: ((id: string, dw: number, dh: number) => void) | null;
    onRotateLayer?: ((id: string, angle: number) => void) | null;
    onBeginEdit?: (() => void) | null;
    onEndEdit?: (() => void) | null;
    onContoursChanged?: (() => void) | null;
    polyTool?: null | 'eyeL' | 'eyeR' | 'mouth' | 'browL' | 'browR' | 'pupilL' | 'pupilR';
    grid?: boolean;
    snap?: boolean;
  } = $props();

  let canvasEl: HTMLCanvasElement | null = $state(null);
  let accent = '#4bb8ff';
  let accentBright = '#7cc8ff';
  let accentForeground = '#07100d';

  function readThemeAccent(): void {
    try {
      const styles = getComputedStyle(document.documentElement);
      accent = styles.getPropertyValue('--accent').trim() || accent;
      accentBright = styles.getPropertyValue('--accent-bright').trim() || accentBright;
      accentForeground = styles.getPropertyValue('--accent-foreground').trim() || accentForeground;
    } catch {}
  }

  function accentAlpha(alpha: number): string {
    const clean = accent.replace('#', '');
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      if ([r, g, b].every(Number.isFinite)) return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return accent;
  }

  let dragKey: string | null = $state(null);
  let dragMode = $state<'marker' | 'layer' | 'layerScale' | 'layerRot' | 'polyPoint' | 'mouthHandle' | 'draftPoint' | null>(null);
  let dragLayerId = $state('');
  let dragDraftIndex = $state(-1);
  let dragScaleCorner: 'tl' | 'tr' | 'bl' | 'br' | null = null;
  let eyeSymmetry = $state(false);
  let bezierMode = $state(true);
  let showAllMarkers = $state(false);
  let hoverKey = $state<string | null>(null);

  function toggleBezierMode() {
    bezierMode = !bezierMode;
    if (anchors.eyeContours) {
      for (const c of anchors.eyeContours) {
        if (c) c.bezier = bezierMode;
      }
    }
    draw();
    onContoursChanged?.();
  }

  function smoothCurrentContour() {
    if (!anchors.eyeContours) return;
    const idx = polyTool === 'eyeR' ? 1 : 0;
    const c = anchors.eyeContours[idx];
    if (c && c.opening.length >= 3) {
      c.bezier = true;
      bezierMode = true;
      const sampled = sampleBezierCurve(c.opening, true, 4, 0.28);
      const step = Math.max(1, Math.floor(sampled.length / 10));
      const resampled: Array<[number, number]> = [];
      for (let i = 0; i < sampled.length && resampled.length < 10; i += step) {
        resampled.push([Math.round(sampled[i][0]), Math.round(sampled[i][1])]);
      }
      c.opening = resampled;
      c.roi = expandPoly(c.opening, 14);
      if (eyeSymmetry && anchors.eyeContours[1 - idx]) {
        const other = anchors.eyeContours[1 - idx];
        const cx = anchors.head.cx;
        other.bezier = true;
        other.opening = c.opening.map(([x, y]) => [2 * cx - x, y] as [number, number]);
        other.roi = expandPoly(other.opening, 14);
      }
      draw();
      onContoursChanged?.();
    }
  }
  type PolyDraftTool = 'eyeL' | 'eyeR' | 'browL' | 'browR' | 'pupilL' | 'pupilR';
  let dragPoly: { tool: PolyDraftTool; index: number } | null = null;
  let dragMouth: { part: 'center' | 'L' | 'R' | 'bow' } | null = null;
  let draft: Array<[number, number]> = $state([]);
  let draftTool: PolyDraftTool | null = $state(null);
  let lastDraftCommitTime = 0;
  let altDown = $state(false);
  let spaceDown = $state(false);
  let last: { x: number; y: number } | null = null;
  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let panning = $state(false);

  type Marker = { key: string; x: number; y: number; kind: 'point' | 'rx' | 'ry' | 'rot' };

  function markerStyle(key: string): { color: string; dark: string; label: string } {
    if (key === 'eyeL' || key === 'eyeR') return { color: '#60a5fa', dark: '#0c1a33', label: key === 'eyeL' ? 'L eye' : 'R eye' };
    if (key === 'eyeLRot') return { color: '#60a5fa', dark: '#0c1a33', label: 'L eye ⟳' };
    if (key === 'eyeRRot') return { color: '#60a5fa', dark: '#0c1a33', label: 'R eye ⟳' };
    if (key === 'mouth') return { color: '#fb7185', dark: '#3b0f16', label: 'mouth' };
    if (key === 'mouthRot') return { color: '#fb7185', dark: '#3b0f16', label: 'mouth ⟳' };
    if (key === 'browL' || key === 'browR') return { color: '#fb923c', dark: '#3a1c07', label: key === 'browL' ? 'L brow' : 'R brow' };
    if (key === 'browLRX' || key === 'browRRX') return { color: '#fb923c', dark: '#3a1c07', label: 'brow ↔' };
    if (key === 'browLRY' || key === 'browRRY') return { color: '#fb923c', dark: '#3a1c07', label: 'brow ↕' };
    if (key === 'pupilL' || key === 'pupilR') return { color: '#22d3ee', dark: '#08363f', label: key === 'pupilL' ? 'L pupil' : 'R pupil' };
    if (key === 'neck') return { color: '#fbbf24', dark: '#33230a', label: 'neck' };
    if (key === 'neckRot') return { color: '#fbbf24', dark: '#33230a', label: 'neck ⟳' };
    if (key === 'chin') return { color: '#fbbf24', dark: '#33230a', label: 'chin' };
    if (key === 'chinRot') return { color: '#fbbf24', dark: '#33230a', label: 'chin ⟳' };
    if (key === 'chestC' || key === 'chestRX' || key === 'chestRY' || key === 'chestRot') {
      return {
        color: '#f472b6',
        dark: '#33122a',
        label: key === 'chestC' ? 'chest' : key === 'chestRX' ? 'chest ↔' : key === 'chestRY' ? 'chest ↕' : 'chest ⟳',
      };
    }
    if (key === 'headRX' || key === 'headRY' || key === 'headRot') {
      return {
        color: accentBright,
        dark: accentForeground,
        label: key === 'headRX' ? 'head ↔' : key === 'headRY' ? 'head ↕' : 'head ⟳',
      };
    }
    return { color: accentBright, dark: accentForeground, label: 'head' };
  }

  function mouthBox(): [number, number, number, number] | null {
    const m = anchors.mouth;
    if (!m || !(m[2] > m[0]) || !(m[3] > m[1])) return null;
    return m;
  }

  function validAnchorBox(b: unknown): b is [number, number, number, number] {
    return (
      Array.isArray(b) &&
      b.length === 4 &&
      (b as number[]).every((v) => typeof v === 'number' && Number.isFinite(v)) &&
      (b as number[])[2] > (b as number[])[0] &&
      (b as number[])[3] > (b as number[])[1]
    );
  }

  function markerBrowBoxes(): [[number, number, number, number], [number, number, number, number]] {
    const out: [[number, number, number, number], [number, number, number, number]] = [
      [0, 0, 8, 8],
      [0, 0, 8, 8],
    ];
    for (let i = 0; i < 2; i++) {
      const bb = anchors.brows?.[i];
      if (validAnchorBox(bb)) {
        out[i] = [...bb] as [number, number, number, number];
        continue;
      }
      const e = anchors.eyes[i];
      const w = Math.max(8, e[2] - e[0]);
      const h = Math.max(6, e[3] - e[1]);
      const cx = (e[0] + e[2]) / 2;
      const bw = w * 1.1;
      const bh = Math.max(6, h * 0.9);
      const cy = e[1] - h * 0.65 - bh / 2;
      out[i] = [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2];
    }
    return out;
  }

  function markerPupilPoints(elCx: number, elCy: number, erCx: number, erCy: number): [[number, number], [number, number]] {
    const isPt = (p: unknown): p is [number, number] =>
      Array.isArray(p) &&
      p.length === 2 &&
      (p as number[]).every((v) => typeof v === 'number' && Number.isFinite(v));
    const pp = anchors.pupils;
    return [
      pp && isPt(pp[0]) ? [...pp[0]] as [number, number] : [elCx, elCy],
      pp && isPt(pp[1]) ? [...pp[1]] as [number, number] : [erCx, erCy],
    ];
  }

  function setBrowBox(idx: 0 | 1, box: [number, number, number, number]): void {
    setStudioBrowBox(anchors, idx, box);
    anchors = { ...anchors };
  }

  function setPupilPoint(idx: 0 | 1, pt: [number, number]): void {
    const cur: [[number, number], [number, number]] = anchors.pupils &&
      Array.isArray(anchors.pupils[0]) &&
      Array.isArray(anchors.pupils[1])
      ? [[...anchors.pupils[0]] as [number, number], [...anchors.pupils[1]] as [number, number]]
      : markerPupilPoints(
          (anchors.eyes[0][0] + anchors.eyes[0][2]) / 2,
          (anchors.eyes[0][1] + anchors.eyes[0][3]) / 2,
          (anchors.eyes[1][0] + anchors.eyes[1][2]) / 2,
          (anchors.eyes[1][1] + anchors.eyes[1][3]) / 2,
        );
    cur[idx] = pt;
    anchors.pupils = cur;
    anchors = { ...anchors };
  }

  function markers(): Marker[] {
    const a = anchors;
    const ha = a.head.angle || 0;
    const ca = a.chest.angle || 0;
    const neckDist = a.neck_y - a.head.cy;
    const chinDist = a.jaw.chin - a.head.cy;
    const na = a.neckAngle ?? ha;
    const ja = a.jawAngle ?? ha;
    const elAng = a.eyesAngle?.[0] ?? ha;
    const erAng = a.eyesAngle?.[1] ?? ha;
    const c0 = a.eyeContours?.[0];
    const b0 = c0?.opening && c0.opening.length >= 3 ? polyBounds(c0.opening) : null;
    const c1 = a.eyeContours?.[1];
    const b1 = c1?.opening && c1.opening.length >= 3 ? polyBounds(c1.opening) : null;
    const elCx = b0 ? b0.x + b0.w / 2 : (a.eyes[0][0] + a.eyes[0][2]) / 2;
    const elCy = b0 ? b0.y + b0.h / 2 : (a.eyes[0][1] + a.eyes[0][3]) / 2;
    const elH = b0 ? Math.max(12, b0.h) : Math.max(12, a.eyes[0][3] - a.eyes[0][1]);
    const erCx = b1 ? b1.x + b1.w / 2 : (a.eyes[1][0] + a.eyes[1][2]) / 2;
    const erCy = b1 ? b1.y + b1.h / 2 : (a.eyes[1][1] + a.eyes[1][3]) / 2;
    const erH = b1 ? Math.max(12, b1.h) : Math.max(12, a.eyes[1][3] - a.eyes[1][1]);
    const nx = a.head.cx - Math.sin(na) * neckDist;
    const ny = a.head.cy + Math.cos(na) * neckDist;
    const jx = a.head.cx - Math.sin(ja) * chinDist;
    const jy = a.head.cy + Math.cos(ja) * chinDist;

    const list: Marker[] = [
      { key: 'headC', x: a.head.cx, y: a.head.cy, kind: 'point' },
      { key: 'headRX', x: a.head.cx + Math.cos(ha) * a.head.rx, y: a.head.cy + Math.sin(ha) * a.head.rx, kind: 'rx' },
      { key: 'headRY', x: a.head.cx - Math.sin(ha) * a.head.ry, y: a.head.cy + Math.cos(ha) * a.head.ry, kind: 'ry' },
      { key: 'headRot', x: a.head.cx + Math.sin(ha) * (a.head.ry + 22), y: a.head.cy - Math.cos(ha) * (a.head.ry + 22), kind: 'rot' },
      { key: 'eyeL', x: elCx, y: elCy, kind: 'point' },
      { key: 'eyeR', x: erCx, y: erCy, kind: 'point' },
      { key: 'neck', x: nx, y: ny, kind: 'point' },
      { key: 'chin', x: jx, y: jy, kind: 'point' },
      { key: 'chestC', x: a.chest.cx, y: a.chest.cy, kind: 'point' },
      { key: 'chestRX', x: a.chest.cx + Math.cos(ca) * a.chest.rx, y: a.chest.cy + Math.sin(ca) * a.chest.rx, kind: 'rx' },
      { key: 'chestRY', x: a.chest.cx - Math.sin(ca) * a.chest.ry, y: a.chest.cy + Math.cos(ca) * a.chest.ry, kind: 'ry' },
      { key: 'chestRot', x: a.chest.cx + Math.sin(ca) * (a.chest.ry + 18), y: a.chest.cy - Math.cos(ca) * (a.chest.ry + 18), kind: 'rot' },
    ];
    const browBoxes = markerBrowBoxes();
    for (let bi = 0; bi < 2; bi++) {
      const bb = browBoxes[bi];
      const bcx = (bb[0] + bb[2]) / 2;
      const bcy = (bb[1] + bb[3]) / 2;
      const bhw = Math.max(4, (bb[2] - bb[0]) / 2);
      const bhh = Math.max(3, (bb[3] - bb[1]) / 2);
      const side = bi === 0 ? 'L' : 'R';
      list.push({ key: `brow${side}`, x: bcx, y: bcy, kind: 'point' });
      list.push({ key: `brow${side}RX`, x: bcx + bhw, y: bcy, kind: 'rx' });
      list.push({ key: `brow${side}RY`, x: bcx, y: bcy + bhh, kind: 'ry' });
    }
    const pupilPts = markerPupilPoints(elCx, elCy, erCx, erCy);
    list.push({ key: 'pupilL', x: pupilPts[0][0], y: pupilPts[0][1], kind: 'point' });
    list.push({ key: 'pupilR', x: pupilPts[1][0], y: pupilPts[1][1], kind: 'point' });
    if (showAllMarkers) {
      list.push(
        { key: 'eyeLRot', x: elCx + Math.sin(elAng) * (elH / 2 + 18), y: elCy - Math.cos(elAng) * (elH / 2 + 18), kind: 'rot' },
        { key: 'eyeRRot', x: erCx + Math.sin(erAng) * (erH / 2 + 18), y: erCy - Math.cos(erAng) * (erH / 2 + 18), kind: 'rot' },
      );
    }
    const mb = mouthBox();
    const mcx = mb ? (mb[0] + mb[2]) / 2 : a.mouthLine?.cx;
    const mcy = mb ? (mb[1] + mb[3]) / 2 : a.mouthLine?.cy;
    const mAng = a.mouthAngle ?? a.mouthLine?.angle ?? ha;
    const mh = mb ? Math.max(10, mb[3] - mb[1]) : 20;
    if (mcx !== undefined && mcy !== undefined) {
      list.push({ key: 'mouth', x: mcx, y: mcy, kind: 'point' });
      if (showAllMarkers) {
        list.push({
          key: 'mouthRot',
          x: mcx + Math.sin(mAng) * (mh / 2 + 18),
          y: mcy - Math.cos(mAng) * (mh / 2 + 18),
          kind: 'rot',
        });
      }
    }
    return list;
  }

  function view(): { scale: number; ox: number; oy: number } {
    const el = canvasEl;
    const cw = el?.clientWidth || 1;
    const ch = el?.clientHeight || 1;
    const base = Math.min(cw / canvasW, ch / canvasH);
    const scale = base * zoom;
    return { scale, ox: (cw - canvasW * scale) / 2 + panX, oy: (ch - canvasH * scale) / 2 + panY };
  }

  function zoomAt(clientX: number, clientY: number, factor: number) {
    const rect = canvasEl!.getBoundingClientRect();
    const v = view();
    const mx = (clientX - rect.left - v.ox) / v.scale;
    const my = (clientY - rect.top - v.oy) / v.scale;
    zoom = Math.max(0.2, Math.min(8, zoom * factor));
    const v2 = viewNoPan();
    panX = clientX - rect.left - (v2.ox0 + mx * v2.scale);
    panY = clientY - rect.top - (v2.oy0 + my * v2.scale);
    draw();
  }

  function viewNoPan(): { scale: number; ox0: number; oy0: number } {
    const el = canvasEl;
    const cw = el?.clientWidth || 1;
    const ch = el?.clientHeight || 1;
    const base = Math.min(cw / canvasW, ch / canvasH);
    const scale = base * zoom;
    return { scale, ox0: (cw - canvasW * scale) / 2, oy0: (ch - canvasH * scale) / 2 };
  }

  function resetView() {
    zoom = 1;
    panX = 0;
    panY = 0;
    draw();
  }

  function toModel(e: PointerEvent): { x: number; y: number } {
    const rect = canvasEl!.getBoundingClientRect();
    const v = view();
    return { x: (e.clientX - rect.left - v.ox) / v.scale, y: (e.clientY - rect.top - v.oy) / v.scale };
  }

  let drawFrame = 0;
  function draw() {
    if (!drawFrame) drawFrame = requestAnimationFrame(() => {
      drawFrame = 0;
      paint();
    });
  }

  $effect(() => {
    const canvas = canvasEl;
    if (!canvas) return;
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(drawFrame);
      drawFrame = 0;
    };
  });

  function paint() {
    readThemeAccent();
    const el = canvasEl;
    if (!el) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    if (el.width !== Math.round(cw * dpr) || el.height !== Math.round(ch * dpr)) {
      el.width = Math.round(cw * dpr);
      el.height = Math.round(ch * dpr);
    }
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const v = view();
    ctx.save();
    ctx.translate(v.ox, v.oy);
    ctx.scale(v.scale, v.scale);
    if (grid) {
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1 / v.scale;
      ctx.beginPath();
      for (let gx = 0; gx <= canvasW; gx += 32) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, canvasH);
      }
      for (let gy = 0; gy <= canvasH; gy += 32) {
        ctx.moveTo(0, gy);
        ctx.lineTo(canvasW, gy);
      }
      ctx.stroke();
    }
    for (const img of images) {
      try {
        ctx.drawImage(img.bmp, img.x, img.y, img.w, img.h);
      } catch {}
    }
    ctx.lineWidth = 1 / v.scale;
    for (const layer of layers) {
      if (!layer.visible) continue;
      if (
        layer.id.startsWith('eye_') ||
        layer.id.startsWith('iris_') ||
        layer.id.startsWith('mouth_') ||
        layer.id.startsWith('brow_') ||
        layer.id === 'mouth' ||
        layer.id === 'brow'
      ) continue;
      const active = layer.id === selectedId;
      const lcx = layer.x + layer.w / 2;
      const lcy = layer.y + layer.h / 2;
      const lang = layer.angle || 0;
      ctx.save();
      ctx.translate(lcx, lcy);
      if (lang) ctx.rotate(lang);
      ctx.strokeStyle = active ? accentAlpha(0.95) : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = (active ? 2 : 1) / v.scale;
      ctx.setLineDash(active ? [] : [4 / v.scale, 4 / v.scale]);
      ctx.strokeRect(-layer.w / 2, -layer.h / 2, layer.w, layer.h);
      ctx.setLineDash([]);
      
      if (active) {
        ctx.fillStyle = accentAlpha(0.08);
        ctx.fillRect(-layer.w / 2, -layer.h / 2, layer.w, layer.h);
        
        const handleR = 5 / v.scale;
        const corners = [
          [-layer.w / 2, -layer.h / 2],
          [layer.w / 2, -layer.h / 2],
          [-layer.w / 2, layer.h / 2],
          [layer.w / 2, layer.h / 2],
        ];
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = accentBright;
        ctx.lineWidth = 1.5 / v.scale;
        for (const [cx, cy] of corners) {
          ctx.beginPath();
          ctx.arc(cx, cy, handleR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        
        const rotY = -layer.h / 2 - 20 / v.scale;
        ctx.strokeStyle = accentAlpha(0.8);
        ctx.beginPath();
        ctx.moveTo(0, -layer.h / 2);
        ctx.lineTo(0, rotY);
        ctx.stroke();
        
        ctx.fillStyle = accentBright;
        ctx.beginPath();
        ctx.arc(0, rotY, 6.5 / v.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = accentForeground;
        ctx.font = `bold ${9 / v.scale}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⟳', 0, rotY);
      }
      ctx.restore();
    }
    const a = anchors;
    ctx.lineWidth = 2 / v.scale;
    
    const headAngle = a.head.angle || 0;
    ctx.strokeStyle = accentAlpha(0.9);
    ctx.beginPath();
    ctx.ellipse(a.head.cx, a.head.cy, Math.max(1, a.head.rx), Math.max(1, a.head.ry), headAngle, 0, Math.PI * 2);
    ctx.stroke();
    
    ctx.strokeStyle = accentAlpha(0.38);
    ctx.setLineDash([4 / v.scale, 4 / v.scale]);
    ctx.beginPath();
    ctx.ellipse(a.head.cx, a.head.cy, Math.max(1, a.head.rx * 0.47), Math.max(1, a.head.ry * 0.5), headAngle, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const chestAngle = a.chest.angle || 0;
    ctx.strokeStyle = 'rgba(244,114,182,0.9)';
    ctx.beginPath();
    ctx.ellipse(a.chest.cx, a.chest.cy, Math.max(1, a.chest.rx), Math.max(1, a.chest.ry), chestAngle, 0, Math.PI * 2);
    ctx.stroke();

    const ha = headAngle;
    const neckDist = a.neck_y - a.head.cy;
    const chinDist = a.jaw.chin - a.head.cy;
    const na = a.neckAngle ?? ha;
    const ja = a.jawAngle ?? ha;
    const nx = a.head.cx - Math.sin(na) * neckDist;
    const ny = a.head.cy + Math.cos(na) * neckDist;
    const jx = a.head.cx - Math.sin(ja) * chinDist;
    const jy = a.head.cy + Math.cos(ja) * chinDist;

    const eyeTopY = Math.min(a.eyes[0][1], a.eyes[1][1]);
    const eyeDist = eyeTopY - a.head.cy;
    const ex = a.head.cx - Math.sin(ha) * eyeDist;
    const ey = a.head.cy + Math.cos(ha) * eyeDist;
    ctx.strokeStyle = 'rgba(167,139,250,0.65)';
    ctx.setLineDash([5 / v.scale, 4 / v.scale]);
    ctx.beginPath();
    ctx.moveTo(ex - Math.cos(ha) * a.head.rx, ey - Math.sin(ha) * a.head.rx);
    ctx.lineTo(ex + Math.cos(ha) * a.head.rx, ey + Math.sin(ha) * a.head.rx);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(251,191,36,0.9)';
    ctx.beginPath();
    ctx.moveTo(nx - Math.cos(na) * a.head.rx * 0.85, ny - Math.sin(na) * a.head.rx * 0.85);
    ctx.lineTo(nx + Math.cos(na) * a.head.rx * 0.85, ny + Math.sin(na) * a.head.rx * 0.85);
    ctx.moveTo(jx - Math.cos(ja) * a.head.rx * 0.65, jy - Math.sin(ja) * a.head.rx * 0.65);
    ctx.lineTo(jx + Math.cos(ja) * a.head.rx * 0.65, jy + Math.sin(ja) * a.head.rx * 0.65);
    ctx.stroke();

    for (let idx = 0; idx < 2; idx++) {
      const hasContour = (anchors.eyeContours?.[idx]?.opening?.length ?? 0) >= 3;
      const eyes = a.eyes[idx];
      const ang = a.eyesAngle?.[idx] ?? ha;
      const ecx = (eyes[0] + eyes[2]) / 2;
      const ecy = (eyes[1] + eyes[3]) / 2;
      const ew = eyes[2] - eyes[0];
      const eh = eyes[3] - eyes[1];
      ctx.save();
      ctx.translate(ecx, ecy);
      if (ang) ctx.rotate(ang);
      ctx.strokeStyle = hasContour ? 'rgba(96,165,250,0.35)' : 'rgba(96,165,250,0.95)';
      if (hasContour) ctx.setLineDash([4 / v.scale, 4 / v.scale]);
      ctx.strokeRect(-ew / 2, -eh / 2, ew, eh);
      if (hasContour) ctx.setLineDash([]);
      ctx.restore();
    }

    
    for (const [ci, color] of [[0, 'rgba(96,165,250,'], [1, 'rgba(52,211,153,']] as const) {
      const contour = anchors.eyeContours?.[ci];
      if (!contour || contour.opening.length < 2) continue;
      const active = polyTool === (ci === 0 ? 'eyeL' : 'eyeR');
      const useBezier = contour.bezier !== false;
      const smoothOpening = useBezier && contour.opening.length >= 3 ? sampleBezierCurve(contour.opening, true, 8) : contour.opening;
      
      if (contour.roi.length >= 3) {
        ctx.strokeStyle = active ? color + '0.8)' : color + '0.35)';
        ctx.setLineDash([5 / v.scale, 4 / v.scale]);
        ctx.lineWidth = (active ? 1.8 : 1.2) / v.scale;
        ctx.beginPath();
        contour.roi.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
      }
      
      ctx.fillStyle = active ? color + '0.16)' : color + '0.07)';
      ctx.beginPath();
      smoothOpening.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = active ? color + '1)' : color + '0.7)';
      ctx.lineWidth = (active ? 2.2 : 1.5) / v.scale;
      ctx.stroke();

      if (useBezier && active && contour.opening.length >= 3) {
        const tangents = computeBezierTangents(contour.opening, true, 0.28);
        ctx.lineWidth = 1 / v.scale;
        for (let i = 0; i < contour.opening.length; i++) {
          const { cp1, cp2 } = tangents[i];
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath();
          ctx.moveTo(cp1[0], cp1[1]);
          ctx.lineTo(cp2[0], cp2[1]);
          ctx.stroke();
          ctx.fillStyle = '#67e8f9';
          ctx.beginPath();
          ctx.arc(cp1[0], cp1[1], 2.2 / v.scale, 0, Math.PI * 2);
          ctx.arc(cp2[0], cp2[1], 2.2 / v.scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      
      for (const [px, py] of contour.opening) {
        ctx.fillStyle = active ? '#fff' : color + '0.9)';
        ctx.beginPath();
        ctx.arc(px, py, (active ? 4.5 : 3.5) / v.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1 / v.scale;
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.stroke();
      }
    }

    for (let bi = 0; bi < 2; bi++) {
      const poly = anchors.browPolys?.[bi];
      if (!poly || poly.length < 2) continue;
      const browActive = polyTool === (bi === 0 ? 'browL' : 'browR') || draftTool === (bi === 0 ? 'browL' : 'browR');
      ctx.strokeStyle = browActive ? 'rgba(251,146,60,1)' : 'rgba(251,146,60,0.55)';
      ctx.lineWidth = (browActive ? 2.2 : 1.5) / v.scale;
      ctx.beginPath();
      poly.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      if (poly.length >= 3) ctx.closePath();
      ctx.stroke();
      if (browActive || poly.length < 8) {
        for (const [px, py] of poly) {
          ctx.fillStyle = browActive ? '#fff' : 'rgba(251,146,60,0.9)';
          ctx.beginPath();
          ctx.arc(px, py, (browActive ? 4 : 3) / v.scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 1 / v.scale;
          ctx.strokeStyle = 'rgba(0,0,0,0.6)';
          ctx.stroke();
        }
      }
    }

    if (draft.length > 0) {
      ctx.strokeStyle = 'rgba(251,191,36,1)';
      ctx.lineWidth = 2 / v.scale;
      ctx.beginPath();
      draft.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
      ctx.setLineDash([4 / v.scale, 4 / v.scale]);
      const [fx, fy] = draft[0];
      const lastPt = draft[draft.length - 1];
      ctx.beginPath();
      ctx.moveTo(lastPt[0], lastPt[1]);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < draft.length; i++) {
        const [px, py] = draft[i];
        ctx.fillStyle = i === dragDraftIndex ? '#ffffff' : '#fbbf24';
        ctx.beginPath();
        ctx.arc(px, py, 4.5 / v.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.2 / v.scale;
        ctx.strokeStyle = '#000';
        ctx.stroke();
      }
    }
    
    if (chains && chains.length > 0) {
      for (const chain of chains) {
        if (!chain.points || chain.points.length < 2) continue;
        ctx.save();
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2 / v.scale;
        ctx.beginPath();
        chain.points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.stroke();
        const [pinX, pinY] = chain.points[0];
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(pinX, pinY, 6 / v.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5 / v.scale;
        ctx.stroke();
        for (let i = 1; i < chain.points.length; i++) {
          const [cx, cy] = chain.points[i];
          ctx.fillStyle = '#6ee7b7';
          ctx.beginPath();
          ctx.arc(cx, cy, 4 / v.scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#064e3b';
          ctx.lineWidth = 1 / v.scale;
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    
    
    {
      const mb = mouthBox();
      if (mb) {
        const mcx = (mb[0] + mb[2]) / 2;
        const mcy = (mb[1] + mb[3]) / 2;
        const mw = mb[2] - mb[0];
        const mh = mb[3] - mb[1];
        const mang = a.mouthAngle ?? a.mouthLine?.angle ?? ha;
        ctx.save();
        ctx.translate(mcx, mcy);
        if (mang) ctx.rotate(mang);
        ctx.strokeStyle = 'rgba(251,113,133,0.55)';
        ctx.setLineDash([6 / v.scale, 4 / v.scale]);
        ctx.lineWidth = 1.5 / v.scale;
        ctx.strokeRect(-mw / 2, -mh / 2, mw, mh);
        ctx.setLineDash([]);
        ctx.restore();
      }
      const ml = anchors.mouthLine;
      if (ml && ml.halfLen > 0) {
        const active = polyTool === 'mouth';
        const c = Math.cos(ml.angle);
        const s = Math.sin(ml.angle);
        const lx = ml.cx - ml.halfLen * c;
        const ly = ml.cy - ml.halfLen * s;
        const rx = ml.cx + ml.halfLen * c;
        const ry = ml.cy + ml.halfLen * s;
        
        const bx = ml.cx - s * ml.bow;
        const by = ml.cy + c * ml.bow;
        ctx.strokeStyle = active ? 'rgba(251,113,133,1)' : 'rgba(251,113,133,0.75)';
        ctx.lineWidth = (active ? 2.4 : 1.8) / v.scale;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.quadraticCurveTo(bx * 2 - (lx + rx) / 2, by * 2 - (ly + ry) / 2, rx, ry);
        ctx.stroke();
        const handle = (hx: number, hy: number, r: number, fill: string) => {
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.arc(hx, hy, r / v.scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 1.2 / v.scale;
          ctx.strokeStyle = 'rgba(0,0,0,0.6)';
          ctx.stroke();
        };
        handle(lx, ly, 4.5, active ? '#fff' : 'rgba(251,113,133,0.9)');
        handle(rx, ry, 4.5, active ? '#fff' : 'rgba(251,113,133,0.9)');
        handle(bx, by, 5, active ? '#fbbf24' : 'rgba(251,191,36,0.85)');
        
        
        
        const mbCut = mouthBox();
        if (mbCut) {
          const cutW = anchors.mouthCut?.w ?? 1;
          const cutH = anchors.mouthCut?.h ?? 1;
          const area = mouthAreaPoly(ml, (mbCut[3] - mbCut[1]) * 0.45, 10, cutW, cutH);
          ctx.strokeStyle = active ? 'rgba(251,113,133,1)' : 'rgba(251,113,133,0.5)';
          ctx.setLineDash([7 / v.scale, 5 / v.scale]);
          ctx.lineWidth = (active ? 2 : 1.4) / v.scale;
          ctx.beginPath();
          area.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
          ctx.closePath();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = active ? 'rgba(251,113,133,0.08)' : 'rgba(251,113,133,0.04)';
          ctx.fill();
        }
      }
    }

    {
      const bbs = markerBrowBoxes();
      for (let bi = 0; bi < 2; bi++) {
        const bb = bbs[bi];
        const activeTool = polyTool === (bi === 0 ? 'browL' : 'browR');
        ctx.strokeStyle = activeTool ? 'rgba(251,146,60,1)' : 'rgba(251,146,60,0.55)';
        ctx.setLineDash([6 / v.scale, 4 / v.scale]);
        ctx.lineWidth = (activeTool ? 2 : 1.4) / v.scale;
        ctx.strokeRect(bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]);
        ctx.setLineDash([]);
        ctx.fillStyle = activeTool ? 'rgba(251,146,60,0.10)' : 'rgba(251,146,60,0.05)';
        ctx.fillRect(bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]);
      }
      const elCx0 = (anchors.eyes[0][0] + anchors.eyes[0][2]) / 2;
      const elCy0 = (anchors.eyes[0][1] + anchors.eyes[0][3]) / 2;
      const erCx0 = (anchors.eyes[1][0] + anchors.eyes[1][2]) / 2;
      const erCy0 = (anchors.eyes[1][1] + anchors.eyes[1][3]) / 2;
      const ppts = markerPupilPoints(elCx0, elCy0, erCx0, erCy0);
      for (let pi = 0; pi < 2; pi++) {
        const [px, py] = ppts[pi];
        const activeTool = polyTool === (pi === 0 ? 'pupilL' : 'pupilR');
        const fitR = anchors.irisR?.[pi];
        if (typeof fitR === 'number' && fitR > 2) {
          ctx.strokeStyle = activeTool ? 'rgba(34,211,238,0.9)' : 'rgba(34,211,238,0.35)';
          ctx.setLineDash([4 / v.scale, 4 / v.scale]);
          ctx.lineWidth = 1.2 / v.scale;
          ctx.beginPath();
          ctx.arc(px, py, Math.min(fitR, 60), 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        const r = 7 / v.scale;
        ctx.strokeStyle = activeTool ? 'rgba(34,211,238,1)' : 'rgba(34,211,238,0.7)';
        ctx.lineWidth = (activeTool ? 2.2 : 1.5) / v.scale;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(px - r - 3 / v.scale, py);
        ctx.lineTo(px - r + 3 / v.scale, py);
        ctx.moveTo(px + r - 3 / v.scale, py);
        ctx.lineTo(px + r + 3 / v.scale, py);
        ctx.moveTo(px, py - r - 3 / v.scale);
        ctx.lineTo(px, py - r + 3 / v.scale);
        ctx.moveTo(px, py + r - 3 / v.scale);
        ctx.lineTo(px, py + r + 3 / v.scale);
        ctx.stroke();
        ctx.fillStyle = activeTool ? '#fff' : 'rgba(34,211,238,0.9)';
        ctx.beginPath();
        ctx.arc(px, py, 2.5 / v.scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const m of markers()) {
      const st = markerStyle(m.key);
      ctx.fillStyle = dragKey === m.key ? '#ffffff' : st.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 7.5 / v.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.5 / v.scale;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.stroke();
      ctx.fillStyle = dragKey === m.key ? '#000' : st.dark;
      if (m.kind === 'rx' || m.kind === 'ry') {
        ctx.font = `bold ${10 / v.scale}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.kind === 'rx' ? '↔' : '↕', m.x, m.y);
      } else if (m.kind === 'rot') {
        ctx.font = `bold ${10 / v.scale}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⟳', m.x, m.y);
      } else {
        ctx.font = `bold ${8 / v.scale}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('●', m.x, m.y);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = `${10 / v.scale}px sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      if (dragKey === m.key || hoverKey === m.key) ctx.fillText(st.label, m.x + 10 / v.scale, m.y - 5 / v.scale);
    }
    ctx.restore();
  }

  function applyDrag(key: string, dx: number, dy: number, p?: { x: number; y: number }) {
    if (snap) {
      dx = Math.round(dx);
      dy = Math.round(dy);
    }
    const a = anchors;
    if (key === 'headC') {
      a.head.cx += dx;
      a.head.cy += dy;
    } else if (key === 'headRot') {
      if (p) {
        const oldHa = a.head.angle || 0;
        const newHa = Math.atan2(p.x - a.head.cx, -(p.y - a.head.cy));
        const delta = newHa - oldHa;
        a.head.angle = newHa;
        if (!a.eyesAngle) {
          a.eyesAngle = [newHa, newHa];
        } else {
          a.eyesAngle = [a.eyesAngle[0] + delta, a.eyesAngle[1] + delta];
        }
        if (a.mouthAngle === undefined) {
          a.mouthAngle = newHa;
        } else {
          a.mouthAngle += delta;
        }
        if (a.mouthLine) {
          a.mouthLine.angle += delta;
        }
        if (a.jawAngle === undefined) {
          a.jawAngle = newHa;
        } else {
          a.jawAngle += delta;
        }
        if (a.neckAngle === undefined) {
          a.neckAngle = newHa;
        } else {
          a.neckAngle += delta;
        }
        if (a.eyeContours) {
          for (const c of a.eyeContours) {
            if (c?.opening) c.opening = rotatePoints(c.opening, a.head.cx, a.head.cy, delta);
            if (c?.roi) c.roi = rotatePoints(c.roi, a.head.cx, a.head.cy, delta);
          }
        }
      }
    } else if (key === 'eyeLRot') {
      if (p) {
        const c = a.eyeContours?.[0];
        const b = c?.opening && c.opening.length >= 3 ? polyBounds(c.opening) : null;
        const elCx = b ? b.x + b.w / 2 : (a.eyes[0][0] + a.eyes[0][2]) / 2;
        const elCy = b ? b.y + b.h / 2 : (a.eyes[0][1] + a.eyes[0][3]) / 2;
        const ang = Math.atan2(p.x - elCx, -(p.y - elCy));
        const prevAng = a.eyesAngle?.[0] ?? a.head.angle ?? 0;
        const delta = ang - prevAng;
        if (!a.eyesAngle) a.eyesAngle = [ang, a.head.angle || 0];
        else a.eyesAngle[0] = ang;
        if (a.eyeContours?.[0]) {
          a.eyeContours[0].opening = rotatePoints(a.eyeContours[0].opening, elCx, elCy, delta);
          a.eyeContours[0].roi = rotatePoints(a.eyeContours[0].roi, elCx, elCy, delta);
          const nb = polyBounds(a.eyeContours[0].opening);
          a.eyes[0] = [nb.x, nb.y, nb.x + nb.w, nb.y + nb.h];
        }
      }
    } else if (key === 'eyeRRot') {
      if (p) {
        const c = a.eyeContours?.[1];
        const b = c?.opening && c.opening.length >= 3 ? polyBounds(c.opening) : null;
        const erCx = b ? b.x + b.w / 2 : (a.eyes[1][0] + a.eyes[1][2]) / 2;
        const erCy = b ? b.y + b.h / 2 : (a.eyes[1][1] + a.eyes[1][3]) / 2;
        const ang = Math.atan2(p.x - erCx, -(p.y - erCy));
        const prevAng = a.eyesAngle?.[1] ?? a.head.angle ?? 0;
        const delta = ang - prevAng;
        if (!a.eyesAngle) a.eyesAngle = [a.head.angle || 0, ang];
        else a.eyesAngle[1] = ang;
        if (a.eyeContours?.[1]) {
          a.eyeContours[1].opening = rotatePoints(a.eyeContours[1].opening, erCx, erCy, delta);
          a.eyeContours[1].roi = rotatePoints(a.eyeContours[1].roi, erCx, erCy, delta);
          const nb = polyBounds(a.eyeContours[1].opening);
          a.eyes[1] = [nb.x, nb.y, nb.x + nb.w, nb.y + nb.h];
        }
      }
    } else if (key === 'mouthRot') {
      if (p) {
        const mb = mouthBox();
        const mcx = mb ? (mb[0] + mb[2]) / 2 : a.mouthLine?.cx ?? a.head.cx;
        const mcy = mb ? (mb[1] + mb[3]) / 2 : a.mouthLine?.cy ?? a.head.cy;
        const ang = Math.atan2(p.x - mcx, -(p.y - mcy));
        a.mouthAngle = ang;
        if (a.mouthLine) a.mouthLine.angle = ang;
      }
    } else if (key === 'chinRot') {
      if (p) {
        const ja = a.jawAngle ?? a.head.angle ?? 0;
        const chinDist = a.jaw.chin - a.head.cy;
        const jx = a.head.cx - Math.sin(ja) * chinDist;
        const jy = a.head.cy + Math.cos(ja) * chinDist;
        a.jawAngle = Math.atan2(p.y - jy, p.x - jx);
      }
    } else if (key === 'neckRot') {
      if (p) {
        const na = a.neckAngle ?? a.head.angle ?? 0;
        const neckDist = a.neck_y - a.head.cy;
        const nx = a.head.cx - Math.sin(na) * neckDist;
        const ny = a.head.cy + Math.cos(na) * neckDist;
        a.neckAngle = Math.atan2(p.y - ny, p.x - nx);
      }
    } else if (key === 'headRX') {
      const ha = a.head.angle || 0;
      const c = Math.cos(-ha);
      const s = Math.sin(-ha);
      const proj = dx * c - dy * s;
      a.head.rx = Math.max(8, a.head.rx + proj);
    } else if (key === 'headRY') {
      const ha = a.head.angle || 0;
      const c = Math.cos(-ha);
      const s = Math.sin(-ha);
      const proj = dx * s + dy * c;
      a.head.ry = Math.max(8, a.head.ry + proj);
    } else if (key === 'eyeL' || key === 'eyeR') {
      const idx = key === 'eyeL' ? 0 : 1;
      const e = anchors.eyes[idx];
      const w = e[2] - e[0];
      const h = e[3] - e[1];
      const cx = (e[0] + e[2]) / 2 + dx;
      const cy = (e[1] + e[3]) / 2 + dy;
      e[0] = cx - w / 2;
      e[1] = cy - h / 2;
      e[2] = cx + w / 2;
      e[3] = cy + h / 2;
      
      const contour = anchors.eyeContours?.[idx];
      if (contour) {
        contour.opening = shiftPoly(contour.opening, dx, dy);
        contour.roi = shiftPoly(contour.roi, dx, dy);
      }
      const pp = anchors.pupils?.[idx];
      if (pp && Number.isFinite(pp[0]) && Number.isFinite(pp[1])) {
        setPupilPoint(idx as 0 | 1, [
          Math.max(0, Math.min(canvasW, pp[0] + dx)),
          Math.max(0, Math.min(canvasH, pp[1] + dy)),
        ]);
      }
    } else if (key === 'browL' || key === 'browR') {
      const idx = key === 'browL' ? 0 : 1;
      const bb = markerBrowBoxes()[idx];
      const w = bb[2] - bb[0];
      const h = bb[3] - bb[1];
      const cx = (bb[0] + bb[2]) / 2 + dx;
      const cy = (bb[1] + bb[3]) / 2 + dy;
      setBrowBox(idx as 0 | 1, [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]);
    } else if (key === 'browLRX' || key === 'browRRX') {
      const idx = key === 'browLRX' ? 0 : 1;
      const bb = markerBrowBoxes()[idx];
      const hw = Math.max(8, (bb[2] - bb[0]) / 2 + dx);
      const cx = (bb[0] + bb[2]) / 2;
      const cy = (bb[1] + bb[3]) / 2;
      const hh = Math.max(3, (bb[3] - bb[1]) / 2);
      setBrowBox(idx as 0 | 1, [cx - hw, cy - hh, cx + hw, cy + hh]);
    } else if (key === 'browLRY' || key === 'browRRY') {
      const idx = key === 'browLRY' ? 0 : 1;
      const bb = markerBrowBoxes()[idx];
      const hw = Math.max(4, (bb[2] - bb[0]) / 2);
      const hh = Math.max(3, (bb[3] - bb[1]) / 2 + dy);
      const cx = (bb[0] + bb[2]) / 2;
      const cy = (bb[1] + bb[3]) / 2;
      setBrowBox(idx as 0 | 1, [cx - hw, cy - hh, cx + hw, cy + hh]);
    } else if (key === 'pupilL' || key === 'pupilR') {
      const idx = key === 'pupilL' ? 0 : 1;
      const pts = markerPupilPoints(
        (a.eyes[0][0] + a.eyes[0][2]) / 2,
        (a.eyes[0][1] + a.eyes[0][3]) / 2,
        (a.eyes[1][0] + a.eyes[1][2]) / 2,
        (a.eyes[1][1] + a.eyes[1][3]) / 2,
      );
      setPupilPoint(idx as 0 | 1, [
        Math.max(0, Math.min(canvasW, pts[idx][0] + dx)),
        Math.max(0, Math.min(canvasH, pts[idx][1] + dy)),
      ]);
    } else if (key === 'neck') {
      const na = a.neckAngle ?? a.head.angle ?? 0;
      const proj = -dx * Math.sin(na) + dy * Math.cos(na);
      a.neck_y = Math.max(8, Math.min(canvasH - 4, a.neck_y + proj));
    } else if (key === 'mouth') {
      const mb = mouthBox();
      if (mb) {
        const w = mb[2] - mb[0];
        const h = mb[3] - mb[1];
        const cx = (mb[0] + mb[2]) / 2 + dx;
        const cy = (mb[1] + mb[3]) / 2 + dy;
        a.mouth = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
        if (a.mouthLine) {
          a.mouthLine.cx += dx;
          a.mouthLine.cy += dy;
        }
      }
    } else if (key === 'chin') {
      const ja = a.jawAngle ?? a.head.angle ?? 0;
      const proj = -dx * Math.sin(ja) + dy * Math.cos(ja);
      const mb = mouthBox();
      const mouthRefY = mb ? (mb[1] + mb[3]) / 2 : (a.mouthLine?.cy ?? a.head.cy);
      const minChinY = Math.max(4, Math.min(a.head.cy + 4, mouthRefY + 4));
      a.jaw.chin = Math.max(minChinY, Math.min(canvasH - 4, a.jaw.chin + proj));
      const mouthBot = mb ? mb[3] : (a.mouthLine ? a.mouthLine.cy + 6 : a.head.cy + 6);
      a.jaw.top = Math.min(a.jaw.chin - 2, Math.max(a.head.cy, mouthBot));
    } else if (key === 'chestC') {
      a.chest.cx += dx;
      a.chest.cy += dy;
    } else if (key === 'chestRot') {
      if (p) a.chest.angle = Math.atan2(p.x - a.chest.cx, -(p.y - a.chest.cy));
    } else if (key === 'chestRX') {
      const ca = a.chest.angle || 0;
      const c = Math.cos(-ca);
      const s = Math.sin(-ca);
      const proj = dx * c - dy * s;
      a.chest.rx = Math.max(8, a.chest.rx + proj);
    } else if (key === 'chestRY') {
      const ca = a.chest.angle || 0;
      const c = Math.cos(-ca);
      const s = Math.sin(-ca);
      const proj = dx * s + dy * c;
      a.chest.ry = Math.max(8, a.chest.ry + proj);
    }
  }

  function mouthHandles(): { L: [number, number]; R: [number, number]; bow: [number, number]; C: [number, number] } | null {
    const ml = anchors.mouthLine;
    if (!ml || !(ml.halfLen > 0)) return null;
    const c = Math.cos(ml.angle);
    const s = Math.sin(ml.angle);
    return {
      L: [ml.cx - ml.halfLen * c, ml.cy - ml.halfLen * s],
      R: [ml.cx + ml.halfLen * c, ml.cy + ml.halfLen * s],
      bow: [ml.cx - s * ml.bow, ml.cy + c * ml.bow],
      C: [ml.cx, ml.cy],
    };
  }

  function commitBrowPoly(idx: 0 | 1, opening: Array<[number, number]>): void {
    if (!Array.isArray(anchors.browPolys)) {
      const bb = markerBrowBoxes();
      anchors.browPolys = [rectPolyFromBox(bb[0]), rectPolyFromBox(bb[1])];
    }
    anchors.browPolys[idx] = opening;
    syncBrowBox(anchors, idx);
    if (eyeSymmetry && idx === 0) {
      const cx = anchors.head?.cx ?? canvasW / 2;
      const mirrored = opening.map(([x, y]) => [2 * cx - x, y] as [number, number]);
      anchors.browPolys[1] = mirrored;
      syncBrowBox(anchors, 1);
    }
  }

  function rectPolyFromBox(bb: [number, number, number, number]): Array<[number, number]> {
    return [
      [bb[0], bb[1]],
      [bb[2], bb[1]],
      [bb[2], bb[3]],
      [bb[0], bb[3]],
    ];
  }

  function commitDraft(): boolean {
    if (!draftTool || draft.length === 0) return false;
    if (draftTool === 'eyeL' || draftTool === 'eyeR') {
      if (draft.length < 3) return false;
      const idx = draftTool === 'eyeL' ? 0 : 1;
      if (!anchors.eyeContours) {
        anchors.eyeContours = [eyeContoursFromBox(anchors.eyes[0]), eyeContoursFromBox(anchors.eyes[1])];
      }
      const opening = draft.map(([x, y]) => [snap ? Math.round(x) : x, snap ? Math.round(y) : y] as [number, number]);
      const b = polyBounds(opening);
      anchors.eyes[idx] = [b.x, b.y, b.x + b.w, b.y + b.h];
      anchors.eyeContours[idx] = { opening, roi: expandPoly(opening, 14) };
      if (eyeSymmetry && idx === 0) {
        const cx = anchors.head?.cx ?? canvasW / 2;
        const mirroredOpening = opening.map(([x, y]) => [2 * cx - x, y] as [number, number]);
        const mb = polyBounds(mirroredOpening);
        anchors.eyeContours[1] = { opening: mirroredOpening, roi: expandPoly(mirroredOpening, 14) };
        anchors.eyes[1] = [mb.x, mb.y, mb.x + mb.w, mb.y + mb.h];
      }
      anchors = { ...anchors };
      draft = [];
      draftTool = null;
      polyTool = null;
      lastDraftCommitTime = Date.now();
      draw();
      onContoursChanged?.();
      return true;
    }
    if (draftTool === 'browL' || draftTool === 'browR') {
      if (draft.length < 3) return false;
      const idx = draftTool === 'browL' ? 0 : 1;
      const opening = draft.map(([x, y]) => [snap ? Math.round(x) : x, snap ? Math.round(y) : y] as [number, number]);
      commitBrowPoly(idx, opening);
      anchors = { ...anchors };
      draft = [];
      draftTool = null;
      polyTool = null;
      lastDraftCommitTime = Date.now();
      draw();
      onEndEdit?.();
      return true;
    }
    const idx = draftTool === 'pupilL' ? 0 : 1;
    const src = draft.map(([x, y]) => (snap ? [Math.round(x), Math.round(y)] : [x, y]) as [number, number]);
    const fit = src.length >= 3 ? fitIrisFromRing(src) : null;
    const pt: [number, number] = fit ? [fit.cx, fit.cy] : src[src.length - 1];
    setPupilPoint(idx, [
      Math.max(0, Math.min(canvasW, pt[0])),
      Math.max(0, Math.min(canvasH, pt[1])),
    ]);
    if (fit) {
      if (!Array.isArray(anchors.irisR)) {
        const e0 = anchors.eyes[0];
        const e1 = anchors.eyes[1];
        anchors.irisR = [
          Math.max(2, Math.min(e0[2] - e0[0], e0[3] - e0[1]) * 0.28),
          Math.max(2, Math.min(e1[2] - e1[0], e1[3] - e1[1]) * 0.28),
        ];
      }
      anchors.irisR[idx] = Math.max(2, fit.r);
    }
    draft = [];
    draftTool = null;
    polyTool = null;
    lastDraftCommitTime = Date.now();
    draw();
    onEndEdit?.();
    return true;
  }

  function cancelDraft(): void {
    draft = [];
    draftTool = null;
    draw();
  }

  $effect(() => {
    const tool = polyTool;
    if (
      (draftTool === 'pupilL' || draftTool === 'pupilR') &&
      draft.length > 0 &&
      tool !== draftTool
    ) {
      commitDraft();
    }
  });

  function mirrorLeftToRight(): void {
    if (!anchors.eyeContours || !anchors.eyeContours[0]) return;
    onBeginEdit?.();
    const cx = anchors.head?.cx ?? canvasW / 2;
    const lPoly = anchors.browPolys?.[0];
    if (lPoly && lPoly.length >= 3) {
      const mirrored = lPoly.map(([x, y]) => [2 * cx - x, y] as [number, number]);
      anchors.browPolys![1] = mirrored;
      syncBrowBox(anchors, 1);
    } else {
      const lb = markerBrowBoxes()[0];
      const bw = lb[2] - lb[0];
      const bh = lb[3] - lb[1];
      const mcx = 2 * cx - (lb[0] + lb[2]) / 2;
      const mcy = (lb[1] + lb[3]) / 2;
      setBrowBox(1, [mcx - bw / 2, mcy - bh / 2, mcx + bw / 2, mcy + bh / 2]);
    }
    const lpts = markerPupilPoints(
      (anchors.eyes[0][0] + anchors.eyes[0][2]) / 2,
      (anchors.eyes[0][1] + anchors.eyes[0][3]) / 2,
      (anchors.eyes[1][0] + anchors.eyes[1][2]) / 2,
      (anchors.eyes[1][1] + anchors.eyes[1][3]) / 2,
    );
    setPupilPoint(1, [2 * cx - lpts[0][0], lpts[0][1]]);
    const lContour = anchors.eyeContours[0];
    const mirroredOpening: Array<[number, number]> = lContour.opening.map(([x, y]) => [2 * cx - x, y] as [number, number]);
    const mirroredRoi: Array<[number, number]> = lContour.roi.map(([x, y]) => [2 * cx - x, y] as [number, number]);
    anchors.eyeContours[1] = {
      opening: mirroredOpening,
      roi: mirroredRoi,
    };
    if (anchors.eyes && anchors.eyes[0]) {
      const [lx0, ly0, lx1, ly1] = anchors.eyes[0];
      anchors.eyes[1] = [2 * cx - lx1, ly0, 2 * cx - lx0, ly1];
    }
    anchors = { ...anchors };
    draw();
    onContoursChanged?.();
    onEndEdit?.();
  }

  function fitRect(x0: number, y0: number, x1: number, y1: number): void {
    const el = canvasEl;
    if (!el) return;
    const cw = el.clientWidth || 1;
    const ch = el.clientHeight || 1;
    const rw = Math.max(16, x1 - x0);
    const rh = Math.max(16, y1 - y0);
    const base = Math.min(cw / rw, ch / rh) * 0.85;
    zoom = Math.max(0.2, Math.min(8, base / Math.min(cw / canvasW, ch / canvasH)));
    const v = viewNoPan();
    panX = cw / 2 - (v.ox0 + ((x0 + x1) / 2) * v.scale);
    panY = ch / 2 - (v.oy0 + ((y0 + y1) / 2) * v.scale);
    draw();
  }

  function fitSelection(): void {
    const sel = layers.find((l) => l.id === selectedId && l.visible);
    if (sel) {
      fitRect(sel.x, sel.y, sel.x + sel.w, sel.y + sel.h);
      return;
    }
    const a = anchors;
    fitRect(a.face[0], a.face[1], a.face[2], a.face[3]);
  }

  function cursorFor(): string {
    if (panning || spaceDown) return 'grab';
    if (dragMode) return 'grabbing';
    if (polyTool) return 'copy';
    return 'crosshair';
  }

  function hitLayer(p: { x: number; y: number }): LayerBox | null {
    if (polyTool) return null;
    const order = layers.slice().reverse();
    for (const layer of order) {
      if (!layer.visible) continue;
      if (
        layer.id.startsWith('eye_') ||
        layer.id.startsWith('iris_') ||
        layer.id.startsWith('mouth_') ||
        layer.id.startsWith('brow_') ||
        layer.id === 'mouth' ||
        layer.id === 'brow'
      ) continue;
      const lcx = layer.x + layer.w / 2;
      const lcy = layer.y + layer.h / 2;
      const lang = layer.angle || 0;
      const dx0 = p.x - lcx;
      const dy0 = p.y - lcy;
      const lx = dx0 * Math.cos(-lang) - dy0 * Math.sin(-lang);
      const ly = dx0 * Math.sin(-lang) + dy0 * Math.cos(-lang);
      if (Math.abs(lx) <= layer.w / 2 && Math.abs(ly) <= layer.h / 2) return layer;
    }
    return null;
  }

  let lastScreen: { x: number; y: number } | null = null;
  let lastClickTime = 0;

  function onDown(e: PointerEvent) {
    if (!canvasEl) return;
    
    if (e.button === 2) {
      if ((polyTool === 'eyeL' || polyTool === 'eyeR' || draftTool) && draft.length > 0) {
        e.preventDefault();
        draft = draft.slice(0, -1);
        if (draft.length === 0) draftTool = null;
        draw();
        return;
      }
      if (polyTool === 'eyeL' || polyTool === 'eyeR') {
        const p = toModel(e);
        const v = view();
        const tol = 12 / v.scale;
        const idx = polyTool === 'eyeL' ? 0 : 1;
        const contour = anchors.eyeContours?.[idx];
        if (contour && contour.opening.length > 3) {
          for (let i = 0; i < contour.opening.length; i++) {
            const [qx, qy] = contour.opening[i];
            if (Math.hypot(p.x - qx, p.y - qy) <= tol) {
              e.preventDefault();
              onBeginEdit?.();
              contour.opening.splice(i, 1);
              contour.roi = expandPoly(contour.opening, 14);
              const b = polyBounds(contour.opening);
              anchors.eyes[idx] = [b.x, b.y, b.x + b.w, b.y + b.h];
              anchors = { ...anchors };
              draw();
              onContoursChanged?.();
              onEndEdit?.();
              return;
            }
          }
        }
      }
      if (polyTool === 'browL' || polyTool === 'browR') {
        const p = toModel(e);
        const v = view();
        const tol = 12 / v.scale;
        const idx = polyTool === 'browL' ? 0 : 1;
        const poly = anchors.browPolys?.[idx];
        if (poly && poly.length > 4) {
          for (let i = 0; i < poly.length; i++) {
            const [qx, qy] = poly[i];
            if (Math.hypot(p.x - qx, p.y - qy) <= tol) {
              e.preventDefault();
              onBeginEdit?.();
              poly.splice(i, 1);
              syncBrowBox(anchors, idx as 0 | 1);
              anchors = { ...anchors };
              draw();
              onEndEdit?.();
              return;
            }
          }
        }
      }
    }
    if (e.button === 1 || e.button === 2 || spaceDown) {
      panning = true;
      lastScreen = { x: e.clientX, y: e.clientY };
      try {
        canvasEl.setPointerCapture(e.pointerId);
      } catch {}
      return;
    }
    if (e.button !== 0) return;
    const now = Date.now();
    const isRapidClick = now - lastClickTime < 350;
    lastClickTime = now;

    const p = toModel(e);
    const v = view();
    const tol = 12 / v.scale;

    
    if (polyTool === 'eyeL' || polyTool === 'eyeR') {
      if (draft.length > 0) {
        const [firstX, firstY] = draft[0];
        if (draft.length >= 3 && Math.hypot(p.x - firstX, p.y - firstY) <= tol) {
          commitDraft();
          return;
        }
        const lastPt = draft[draft.length - 1];
        if (draft.length >= 3 && isRapidClick && Math.hypot(p.x - lastPt[0], p.y - lastPt[1]) <= tol) {
          commitDraft();
          return;
        }
        for (let i = 0; i < draft.length; i++) {
          const [dx, dy] = draft[i];
          if (Math.hypot(p.x - dx, p.y - dy) <= tol) {
            onBeginEdit?.();
            dragMode = 'draftPoint';
            dragDraftIndex = i;
            last = p;
            try {
              canvasEl.setPointerCapture(e.pointerId);
            } catch {}
            return;
          }
        }
      }
      const idx = polyTool === 'eyeL' ? 0 : 1;
      const contour = anchors.eyeContours?.[idx];
      if (contour && draft.length === 0) {
        for (let i = 0; i < contour.opening.length; i++) {
          const [qx, qy] = contour.opening[i];
          if (Math.hypot(p.x - qx, p.y - qy) <= tol) {
            if (altDown) {
              if (contour.opening.length > 3) {
                onBeginEdit?.();
                contour.opening.splice(i, 1);
                contour.roi = expandPoly(contour.opening, 14);
                const b = polyBounds(contour.opening);
                anchors.eyes[idx] = [b.x, b.y, b.x + b.w, b.y + b.h];
                anchors = { ...anchors };
                draw();
                onContoursChanged?.();
                onEndEdit?.();
              }
              return;
            }
            onBeginEdit?.();
            dragMode = 'polyPoint';
            dragPoly = { tool: polyTool, index: i };
            last = p;
            try {
              canvasEl.setPointerCapture(e.pointerId);
            } catch {}
            return;
          }
        }
      }
      
      onBeginEdit?.();
      if (draftTool !== polyTool) {
        draft = [];
        draftTool = polyTool;
      }
      draft = [...draft, [snap ? Math.round(p.x) : p.x, snap ? Math.round(p.y) : p.y]];
      draw();
      onEndEdit?.();
      return;
    }
    if (polyTool === 'mouth') {
      const h = mouthHandles();
      if (h) {
        const parts = [
          ['L', h.L],
          ['R', h.R],
          ['bow', h.bow],
          ['center', h.C],
        ] as const;
        for (const [part, [hx, hy]] of parts) {
          if (Math.hypot(p.x - hx, p.y - hy) <= tol) {
            onBeginEdit?.();
            dragMode = 'mouthHandle';
            dragMouth = { part };
            last = p;
            try {
              canvasEl.setPointerCapture(e.pointerId);
            } catch {}
            return;
          }
        }
      }
      
      onBeginEdit?.();
      dragMode = 'mouthHandle';
      dragMouth = { part: 'center' };
      last = p;
      try {
        canvasEl.setPointerCapture(e.pointerId);
      } catch {}
      return;
    }
    if (polyTool === 'browL' || polyTool === 'browR') {
      const idx = polyTool === 'browL' ? 0 : 1;
      if (draft.length > 0) {
        const [firstX, firstY] = draft[0];
        if (draft.length >= 3 && Math.hypot(p.x - firstX, p.y - firstY) <= tol) {
          commitDraft();
          return;
        }
        const lastPt = draft[draft.length - 1];
        if (draft.length >= 3 && isRapidClick && Math.hypot(p.x - lastPt[0], p.y - lastPt[1]) <= tol) {
          commitDraft();
          return;
        }
        for (let i = 0; i < draft.length; i++) {
          const [dx, dy] = draft[i];
          if (Math.hypot(p.x - dx, p.y - dy) <= tol) {
            onBeginEdit?.();
            dragMode = 'draftPoint';
            dragDraftIndex = i;
            last = p;
            try {
              canvasEl.setPointerCapture(e.pointerId);
            } catch {}
            return;
          }
        }
      }
      const poly = anchors.browPolys?.[idx];
      if (poly && draft.length === 0) {
        for (let i = 0; i < poly.length; i++) {
          const [qx, qy] = poly[i];
          if (Math.hypot(p.x - qx, p.y - qy) <= tol) {
            if (altDown) {
              if (poly.length > 3) {
                onBeginEdit?.();
                poly.splice(i, 1);
                syncBrowBox(anchors, idx as 0 | 1);
                anchors = { ...anchors };
                draw();
                onEndEdit?.();
              }
              return;
            }
            onBeginEdit?.();
            dragMode = 'polyPoint';
            dragPoly = { tool: polyTool, index: i };
            last = p;
            try {
              canvasEl.setPointerCapture(e.pointerId);
            } catch {}
            return;
          }
        }
      }
      onBeginEdit?.();
      if (draftTool !== polyTool) {
        draft = [];
        draftTool = polyTool;
      }
      draft = [...draft, [snap ? Math.round(p.x) : p.x, snap ? Math.round(p.y) : p.y]];
      draw();
      onEndEdit?.();
      return;
    }
    if (polyTool === 'pupilL' || polyTool === 'pupilR') {
      if (draft.length > 0) {
        const [firstX, firstY] = draft[0];
        if (draft.length >= 3 && Math.hypot(p.x - firstX, p.y - firstY) <= tol) {
          commitDraft();
          return;
        }
        const lastPt = draft[draft.length - 1];
        if (draft.length >= 3 && isRapidClick && Math.hypot(p.x - lastPt[0], p.y - lastPt[1]) <= tol) {
          commitDraft();
          return;
        }
        for (let i = 0; i < draft.length; i++) {
          const [dx, dy] = draft[i];
          if (Math.hypot(p.x - dx, p.y - dy) <= tol) {
            onBeginEdit?.();
            dragMode = 'draftPoint';
            dragDraftIndex = i;
            last = p;
            try {
              canvasEl.setPointerCapture(e.pointerId);
            } catch {}
            return;
          }
        }
      }
      onBeginEdit?.();
      if (draftTool !== polyTool) {
        draft = [];
        draftTool = polyTool;
      }
      draft = [...draft, [snap ? Math.round(p.x) : p.x, snap ? Math.round(p.y) : p.y]];
      draw();
      onEndEdit?.();
      return;
    }

    if (!polyTool && selectedId && !selectedId.startsWith('eye_') && !selectedId.startsWith('iris_') && !selectedId.startsWith('mouth_') && !selectedId.startsWith('brow_') && selectedId !== 'mouth' && selectedId !== 'brow') {
      const sel = layers.find((l) => l.id === selectedId && l.visible);
      if (sel && !sel.locked) {
        const lcx = sel.x + sel.w / 2;
        const lcy = sel.y + sel.h / 2;
        const lang = sel.angle || 0;
        const dx0 = p.x - lcx;
        const dy0 = p.y - lcy;
        const lx = dx0 * Math.cos(-lang) - dy0 * Math.sin(-lang);
        const ly = dx0 * Math.sin(-lang) + dy0 * Math.cos(-lang);
        const handleTol = 14 / v.scale;
        
        const rotY = -sel.h / 2 - 20 / v.scale;
        if (Math.hypot(lx - 0, ly - rotY) <= handleTol) {
          onBeginEdit?.();
          dragMode = 'layerRot';
          dragLayerId = sel.id;
          last = p;
          try {
            canvasEl.setPointerCapture(e.pointerId);
          } catch {}
          return;
        }
        
        const corners = [
          { corner: 'tl' as const, cx: -sel.w / 2, cy: -sel.h / 2 },
          { corner: 'tr' as const, cx: sel.w / 2, cy: -sel.h / 2 },
          { corner: 'bl' as const, cx: -sel.w / 2, cy: sel.h / 2 },
          { corner: 'br' as const, cx: sel.w / 2, cy: sel.h / 2 },
        ];
        for (const { corner, cx: ccx, cy: ccy } of corners) {
          if (Math.hypot(lx - ccx, ly - ccy) <= handleTol) {
            onBeginEdit?.();
            dragMode = 'layerScale';
            dragLayerId = sel.id;
            dragScaleCorner = corner;
            last = p;
            try {
              canvasEl.setPointerCapture(e.pointerId);
            } catch {}
            return;
          }
        }
      }
    }

    let best: string | null = null;
    let bestD = 14 / v.scale;
    for (const m of markers()) {
      const d = Math.hypot(p.x - m.x, p.y - m.y);
      if (d < bestD) {
        bestD = d;
        best = m.key;
      }
    }
    if (best) {
      onBeginEdit?.();
      dragMode = 'marker';
      dragKey = best;
    } else {
      const layer = hitLayer(p);
      if (!layer) return;
      onSelect?.(layer.id);
      if (layer.locked) return;
      onBeginEdit?.();
      dragMode = 'layer';
      dragLayerId = layer.id;
    }
    try {
      canvasEl.setPointerCapture(e.pointerId);
    } catch {}
    last = p;
  }

  function movePolyPoint(dx: number, dy: number): void {
    if (!dragPoly) return;
    if (dragPoly.tool === 'eyeL' || dragPoly.tool === 'eyeR') {
      if (!anchors.eyeContours) return;
      const idx = dragPoly.tool === 'eyeL' ? 0 : 1;
      const otherIdx = idx === 0 ? 1 : 0;
      const contour = anchors.eyeContours[idx];
      const pt = contour.opening[dragPoly.index];
      if (!pt) return;
      pt[0] += dx;
      pt[1] += dy;
      contour.roi = expandPoly(contour.opening, 14);
      const b = polyBounds(contour.opening);
      anchors.eyes[idx] = [b.x, b.y, b.x + b.w, b.y + b.h];

      if (eyeSymmetry && anchors.eyeContours[otherIdx]) {
        const otherContour = anchors.eyeContours[otherIdx];
        if (otherContour.opening.length === contour.opening.length) {
          const otherPt = otherContour.opening[dragPoly.index];
          if (otherPt) {
            otherPt[0] -= dx;
            otherPt[1] += dy;
            otherContour.roi = expandPoly(otherContour.opening, 14);
            const ob = polyBounds(otherContour.opening);
            anchors.eyes[otherIdx] = [ob.x, ob.y, ob.x + ob.w, ob.y + ob.h];
          }
        }
      }
      anchors = { ...anchors };
      return;
    }
    if (dragPoly.tool === 'browL' || dragPoly.tool === 'browR') {
      const idx = dragPoly.tool === 'browL' ? 0 : 1;
      const otherIdx = idx === 0 ? 1 : 0;
      const poly = anchors.browPolys?.[idx];
      const pt = poly?.[dragPoly.index];
      if (!pt) return;
      pt[0] += dx;
      pt[1] += dy;
      syncBrowBox(anchors, idx as 0 | 1);
      if (eyeSymmetry) {
        const other = anchors.browPolys?.[otherIdx];
        const otherPt = other?.[dragPoly.index];
        if (other && otherPt && other.length === poly.length) {
          otherPt[0] -= dx;
          otherPt[1] += dy;
          syncBrowBox(anchors, otherIdx as 0 | 1);
        }
      }
      anchors = { ...anchors };
      return;
    }
    const pt = draft[dragPoly.index];
    if (!pt) return;
    pt[0] += dx;
    pt[1] += dy;
    draft = [...draft];
  }

  function moveMouthHandle(dx: number, dy: number): void {
    const ml = anchors.mouthLine;
    if (!ml || !dragMouth) return;
    if (dragMouth.part === 'center') {
      ml.cx += dx;
      ml.cy += dy;
      if (anchors.mouthCenter) {
        anchors.mouthCenter[0] = ml.cx;
        anchors.mouthCenter[1] = ml.cy;
      } else {
        anchors.mouthCenter = [ml.cx, ml.cy];
      }
    } else if (dragMouth.part === 'bow') {
      const c = Math.cos(ml.angle);
      const s = Math.sin(ml.angle);
      ml.bow += -dx * s + dy * c;
    } else {
      
      const h = mouthHandles();
      if (!h) return;
      const other = dragMouth.part === 'L' ? h.R : h.L;
      const moved: [number, number] = [
        (dragMouth.part === 'L' ? h.L[0] : h.R[0]) + dx,
        (dragMouth.part === 'L' ? h.L[1] : h.R[1]) + dy,
      ];
      const [ax, ay] = dragMouth.part === 'L' ? moved : other;
      const [bx2, by2] = dragMouth.part === 'L' ? other : moved;
      const leftFirst = ax <= bx2;
      const L: [number, number] = leftFirst ? [ax, ay] : [bx2, by2];
      const R: [number, number] = leftFirst ? [bx2, by2] : [ax, ay];
      ml.cx = (L[0] + R[0]) / 2;
      ml.cy = (L[1] + R[1]) / 2;
      ml.angle = Math.atan2(R[1] - L[1], R[0] - L[0]);
      ml.halfLen = Math.max(4, Math.hypot(R[0] - L[0], R[1] - L[1]) / 2);
      if (anchors.mouthCenter) {
        anchors.mouthCenter[0] = ml.cx;
        anchors.mouthCenter[1] = ml.cy;
      } else {
        anchors.mouthCenter = [ml.cx, ml.cy];
      }
    }
  }

  function markerHint(key: string | null): string {
    if (!key) return '';
    if (key.startsWith('head')) return t.sowliveAnchorHintHead;
    if (key.startsWith('neck')) return t.sowliveAnchorHintNeck;
    if (key.startsWith('chin')) return t.sowliveAnchorHintChin;
    if (key.startsWith('chest')) return t.sowliveAnchorHintChest;
    if (key.startsWith('eye')) return t.sowliveAnchorHintEye;
    if (key.startsWith('mouth')) return t.sowliveAnchorHintMouth;
    if (key.startsWith('brow')) return t.sowliveAnchorHintBrow;
    if (key.startsWith('pupil')) return t.sowliveAnchorHintPupil;
    return '';
  }

  function onMove(e: PointerEvent) {
    if (panning && lastScreen) {
      panX += e.clientX - lastScreen.x;
      panY += e.clientY - lastScreen.y;
      lastScreen = { x: e.clientX, y: e.clientY };
      draw();
      return;
    }
    if (!dragMode) {
      const hp = toModel(e);
      const hv = view();
      let found: string | null = null;
      let bestD = 14 / hv.scale;
      for (const m of markers()) {
        const d = Math.hypot(hp.x - m.x, hp.y - m.y);
        if (d < bestD) {
          bestD = d;
          found = m.key;
        }
      }
      if (hoverKey !== found) hoverKey = found;
      return;
    }
    if (!last) return;
    const p = toModel(e);
    let dx = p.x - last.x;
    let dy = p.y - last.y;
    if (snap) {
      dx = Math.round(dx);
      dy = Math.round(dy);
    }
    if (dragMode === 'marker' && dragKey) {
      applyDrag(dragKey, dx, dy, p);
    } else if (dragMode === 'polyPoint') {
      movePolyPoint(dx, dy);
    } else if (dragMode === 'draftPoint' && dragDraftIndex >= 0 && dragDraftIndex < draft.length) {
      draft[dragDraftIndex] = [snap ? Math.round(p.x) : p.x, snap ? Math.round(p.y) : p.y];
      draft = [...draft];
    } else if (dragMode === 'mouthHandle') {
      moveMouthHandle(dx, dy);
    } else if (dragMode === 'layer') {
      onMoveLayer?.(dragLayerId, dx, dy);
    } else if (dragMode === 'layerRot') {
      const sel = layers.find((l) => l.id === dragLayerId);
      if (sel) {
        const lcx = sel.x + sel.w / 2;
        const lcy = sel.y + sel.h / 2;
        const newAng = Math.atan2(p.x - lcx, -(p.y - lcy));
        onRotateLayer?.(dragLayerId, newAng);
      }
    } else if (dragMode === 'layerScale') {
      const sel = layers.find((l) => l.id === dragLayerId);
      if (sel) {
        const lcx = sel.x + sel.w / 2;
        const lcy = sel.y + sel.h / 2;
        const lang = sel.angle || 0;
        const dx0 = p.x - lcx;
        const dy0 = p.y - lcy;
        const lx = dx0 * Math.cos(-lang) - dy0 * Math.sin(-lang);
        const ly = dx0 * Math.sin(-lang) + dy0 * Math.cos(-lang);
        const nw = Math.max(16, Math.abs(lx) * 2);
        const nh = Math.max(16, Math.abs(ly) * 2);
        onScaleLayer?.(dragLayerId, nw - sel.w, nh - sel.h);
      }
    }
    last = p;
    draw();
  }

  function onUp() {
    const edited = !!dragMode;
    const isEyeMarker = dragKey === 'eyeL' || dragKey === 'eyeR' || dragKey === 'eyeLRot' || dragKey === 'eyeRRot';
    const polyEdited = dragMode === 'polyPoint' || dragMode === 'mouthHandle' || dragMode === 'draftPoint' || isEyeMarker;
    dragKey = null;
    dragMode = null;
    dragLayerId = '';
    dragPoly = null;
    dragMouth = null;
    dragDraftIndex = -1;
    dragScaleCorner = null;
    last = null;
    panning = false;
    lastScreen = null;
    if (polyEdited) {
      anchors = { ...anchors };
      onContoursChanged?.();
      onEndEdit?.();
    } else if (edited) {
      anchors = { ...anchors };
      onEndEdit?.();
    }
  }

  $effect(() => {
    void anchors.head.cx;
    void anchors.head.cy;
    void anchors.head.rx;
    void anchors.head.ry;
    void anchors.neck_y;
    void anchors.jaw.chin;
    void anchors.mouth?.join(',');
    void anchors.mouthLine?.cx;
    void anchors.mouthLine?.cy;
    void anchors.mouthLine?.angle;
    void anchors.mouthLine?.halfLen;
    void anchors.mouthLine?.bow;
    void anchors.mouthCut?.w;
    void anchors.mouthCut?.h;
    for (const b of anchors.brows ?? []) void b?.join(',');
    for (const p of anchors.pupils ?? []) void p?.join(',');
    for (const c of anchors.eyeContours ?? []) {
      void c.opening.length;
      void c.roi.length;
    }
    void polyTool;
    void draft.length;
    for (const p of draft) void p.join(',');
    void anchors.head.angle;
    void anchors.eyesAngle?.join(',');
    void anchors.mouthAngle;
    void anchors.jawAngle;
    void anchors.neckAngle;
    void anchors.chest.cx;
    void anchors.chest.cy;
    void anchors.chest.rx;
    void anchors.chest.ry;
    void anchors.chest.angle;
    void images.length;
    void layers.length;
    void selectedId;
    for (const l of layers) {
      void l.x;
      void l.y;
      void l.w;
      void l.h;
      void l.angle;
      void l.visible;
    }
    void zoom;
    void panX;
    void panY;
    void grid;
    void snap;
    void showAllMarkers;
    void hoverKey;
    void dragKey;
    void anchors;
    void canvasEl;
    void canvasW;
    void canvasH;
    draw();
  });

  $effect(() => {
    const el = canvasEl;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.key === 'Backspace' || e.key === 'Delete') && draft.length > 0) {
        e.preventDefault();
        draft = draft.slice(0, -1);
        if (draft.length === 0) draftTool = null;
        draw();
      } else if (e.key === ' ') {
        spaceDown = true;
        e.preventDefault();
      } else if (e.key === 'Alt') {
        altDown = true;
      } else if (e.key === 'Escape') {
        if (draft.length > 0) cancelDraft();
        else if (polyTool) polyTool = null;
      } else if (e.key === 'Enter') {
        if (draftTool) commitDraft();
      } else if (e.key === '+' || e.key === '=') {
        zoom = Math.min(8, zoom * 1.2);
        draw();
      } else if (e.key === '-' || e.key === '_') {
        zoom = Math.max(0.2, zoom / 1.2);
        draw();
      } else if (e.code === 'KeyF' || e.key === 'f' || e.key === 'F') {
        fitSelection();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') spaceDown = false;
      else if (e.key === 'Alt') altDown = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });
</script>

<div class="relative w-full h-full flex flex-col">
  <canvas
    bind:this={canvasEl}
    class="w-full min-h-0 flex-1 block touch-none"
    style="cursor: {cursorFor()}"
    onpointerdown={onDown}
    onpointermove={onMove}
    onpointerup={onUp}
    onpointercancel={onUp}
    ondblclick={(e) => {
      if (Date.now() - lastDraftCommitTime < 600) {
        return;
      }
      if ((draftTool || polyTool === 'eyeL' || polyTool === 'eyeR') && draft.length >= 2) {
        const lastPt = draft[draft.length - 1];
        const prevPt = draft[draft.length - 2];
        if (Math.hypot(lastPt[0] - prevPt[0], lastPt[1] - prevPt[1]) <= 20) {
          draft = draft.slice(0, -1);
        }
        if (draft.length >= 3) {
          commitDraft();
        }
      } else if (!polyTool && !draftTool) {
        resetView();
      }
    }}
    oncontextmenu={(e) => e.preventDefault()}
  ></canvas>
  <div class="sowlive-anchors-toolbar order-first shrink-0 flex flex-wrap items-center gap-1.5 z-10"
    style="margin: 10px calc(var(--stage-modes-width, 230px) + 20px) 4px 10px; padding-block: 3px; min-height: 34px;">
    <button
      class="h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors {eyeSymmetry ? 'bg-[var(--accent)] text-black border-[var(--accent)]' : 'bg-black/60 hover:bg-black/80 border-white/15 text-white/80'}"
      onclick={() => (eyeSymmetry = !eyeSymmetry)}
      title={t.sowliveEyeSymmetryTitle}
    >
      <span>↔</span>
      <span>{t.sowliveEyeSymmetry}</span>
    </button>
    <button
      class="h-7 px-2.5 rounded-lg bg-black/60 hover:bg-black/80 border border-white/15 text-white/80 text-[11px] font-bold cursor-pointer transition-colors"
      onclick={mirrorLeftToRight}
      title={t.sowliveMirrorEyeTip}
    >
      {t.sowliveMirrorEye}
    </button>
    <button
      class="h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors {bezierMode ? 'bg-[var(--accent)] text-black border-[var(--accent)] font-extrabold' : 'bg-black/60 hover:bg-black/80 border-white/15 text-white/80'}"
      onclick={toggleBezierMode}
      title={t.sowliveBezierToggleTitle}
    >
      <span>∿</span>
      <span>{t.sowliveBezier}</span>
    </button>
    <button
      class="h-7 px-2.5 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition-colors {anchors.bindPose ? 'bg-amber-400 text-black border-amber-400 font-extrabold shadow-[0_0_8px_rgba(251,191,36,0.3)]' : 'bg-black/60 hover:bg-black/80 border-white/15 text-white/80'}"
      onclick={() => {
        if (anchors.bindPose) {
          delete anchors.bindPose;
          anchors = { ...anchors };
        } else {
          const ha = anchors.head.angle || 0;
          const ca = anchors.chest.angle || 0;
          const el = anchors.eyesAngle?.[0] ?? ha;
          const er = anchors.eyesAngle?.[1] ?? ha;
          const ma = anchors.mouthAngle ?? anchors.mouthLine?.angle ?? ha;
          const ja = anchors.jawAngle ?? ha;
          const na = anchors.neckAngle ?? ha;
          anchors.bindPose = {
            headAngle: ha,
            chestAngle: ca,
            eyesAngle: [el, er],
            mouthAngle: ma,
            jawAngle: ja,
            neckAngle: na,
          };
          anchors = { ...anchors };
        }
        onContoursChanged?.();
      }}
      title={t.sowliveBindPoseTip}
    >
      <span>⚓</span>
      <span>{anchors.bindPose ? t.sowliveBindPoseSaved : t.sowliveBindPose}</span>
    </button>
    <button
      class="h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors {showAllMarkers ? 'bg-[var(--accent)] text-black border-[var(--accent)]' : 'bg-black/60 hover:bg-black/80 border-white/15 text-white/80'}"
      onclick={() => { showAllMarkers = !showAllMarkers; draw(); }}
    >
      <span>{showAllMarkers ? t.sowliveRigAllMarkers : t.sowliveRigCoreMarkers}</span>
    </button>
    {#if polyTool === 'eyeL' || polyTool === 'eyeR'}
      {@const cIdx = polyTool === 'eyeL' ? 0 : 1}
      {@const activeContour = anchors.eyeContours?.[cIdx]}
      <button
        class="h-7 px-2 rounded-lg bg-black/60 hover:bg-black/80 border border-white/15 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
        onclick={smoothCurrentContour}
        title={t.sowliveBezierSmoothTitle}
      >
        <span>✨</span>
        <span>{t.sowliveBezierSmooth}</span>
      </button>
      {#if activeContour}
        <div class="h-7 px-2 rounded-lg bg-black/60 border border-white/15 flex items-center gap-1 text-[10px] text-white/80">
          <span title={t.sowliveLidCurve}>⌒</span>
          <button
            class="px-1 hover:text-white cursor-pointer font-bold"
            onclick={() => {
              activeContour.lidCurve = Math.max(-0.2, Number(((activeContour.lidCurve ?? 0.45) - 0.15).toFixed(2)));
              anchors = { ...anchors };
              onContoursChanged?.();
            }}
          >-</button>
          <span class="font-mono text-[9px] w-6 text-center">{Math.round((activeContour.lidCurve ?? 0.45) * 100)}%</span>
          <button
            class="px-1 hover:text-white cursor-pointer font-bold"
            onclick={() => {
              activeContour.lidCurve = Math.min(1.2, Number(((activeContour.lidCurve ?? 0.45) + 0.15).toFixed(2)));
              anchors = { ...anchors };
              onContoursChanged?.();
            }}
          >+</button>
        </div>
      {/if}
    {/if}
  </div>
  <div class="absolute bottom-2 right-2 flex items-center gap-1 z-10">
    <button
      class="w-7 h-7 rounded-lg bg-black/60 hover:bg-black/80 border border-white/15 text-white text-sm font-bold cursor-pointer"
      onclick={() => {
        zoom = Math.max(0.2, zoom / 1.25);
        draw();
      }}
      title="Zoom out (−)"
    >
      −
    </button>
    <button
      class="h-7 px-2 rounded-lg bg-black/60 hover:bg-black/80 border border-white/15 text-white text-[10px] font-mono cursor-pointer"
      onclick={resetView}
      title="Reset view (double-click canvas)"
    >
      {Math.round(zoom * 100)}%
    </button>
    <button
      class="w-7 h-7 rounded-lg bg-black/60 hover:bg-black/80 border border-white/15 text-white text-sm font-bold cursor-pointer"
      onclick={() => {
        zoom = Math.min(8, zoom * 1.25);
        draw();
      }}
      title="Zoom in (+)"
    >
      +
    </button>
    <button
      class="h-7 px-2 rounded-lg bg-black/60 hover:bg-black/80 border border-white/15 text-white text-[10px] font-bold cursor-pointer"
      onclick={fitSelection}
      title="Fit selected layer or face (F)"
    >
      Fit
    </button>
  </div>
  {#if polyTool || draftTool}
    <div class="absolute bottom-2 left-2 right-2 flex justify-center pointer-events-none">
      <div class="text-[11px] text-amber-100/90 bg-black/70 border border-amber-400/30 rounded-lg px-2.5 py-1.5">
        {#if draftTool}
          {t.sowliveRigTraceEyeDraft.replace('{n}', String(draft.length))}
        {:else if polyTool === 'mouth'}
          {t.sowliveRigTraceMouth}
        {:else if polyTool === 'browL' || polyTool === 'browR'}
          {t.sowliveRigTraceBrow}
        {:else if polyTool === 'pupilL' || polyTool === 'pupilR'}
          {t.sowliveRigTracePupil}
        {:else}
          {t.sowliveRigTraceEye}
        {/if}
      </div>
    </div>
  {:else if dragKey || hoverKey}
    <div class="absolute bottom-2 left-2 text-[11px] text-amber-100/95 bg-black/75 border border-amber-400/30 rounded-md px-2.5 py-1 pointer-events-none max-w-[72%]">
      {markerHint(dragKey || hoverKey)}
    </div>
  {:else}
    <div class="absolute bottom-2 left-2 text-[11px] font-mono text-white/50 bg-black/50 rounded-md px-2 py-1 pointer-events-none">
      {t.sowliveRigNavHint}
    </div>
  {/if}
</div>
