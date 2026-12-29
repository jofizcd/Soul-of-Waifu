<script lang="ts">
  import { resolveVrmModelPath } from './model-paths';
  import VrmViewer from './VrmViewer.svelte';
  import SoWLiveCanvas from './SoWLiveCanvas.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { buildDirectorInput, createDirectorRuntime, planScene, type DirectorDecision, type DirectorInput } from '../../sowlive/director';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { chatStore } from '../../stores/chat.svelte';
  const VRM_AMBIENT_CLIPS = [
    'neutral',
    'joy',
    'anger',
    'sadness',
    'surprise',
    'relief',
    'love',
    'curiosity',
    'excitement',
  ];
  const t = $derived(i18n.t.visualization);
  let {
    mode = 'Nothing',
    vrmFile = '',
    sowliveSource = '',
    stageBackground = '',
    emotion = 'neutral',
    motionStyle = 'natural',
    mouthOpen = 0,
    mouthVowel = 0,
    targetFps = 60,
    transformScope = '',
    showHints = true,
    eyeTracking = false,
    pokeOnClick = false,
    framing = null,
    hasVisual = $bindable(false),
    stageStatus = $bindable('idle'),
  }: {
    mode?: string;
    vrmFile?: string;
    sowliveSource?: string;
    stageBackground?: string;
    emotion?: string;
    motionStyle?: string;
    mouthOpen?: number;
    mouthVowel?: number;
    targetFps?: number;
    transformScope?: string;
    showHints?: boolean;
    eyeTracking?: boolean;
    pokeOnClick?: boolean;
    framing?: 'full' | 'bust' | 'face' | null;
    hasVisual?: boolean;
    stageStatus?: 'idle' | 'loading' | 'ready' | 'error';
  } = $props();
  const showVrm = $derived((mode === 'VRM' || mode === 'VRM 3D Model/VRM') && !!vrmFile.trim());
  const showSowlive = $derived(mode === 'SoW Live' && !!sowliveSource.trim());
  const activeBg = $derived(
    stageBackground ? resolveAvatarUrl(stageBackground) : (chatStore?.stageBackground ? resolveAvatarUrl(chatStore.stageBackground) : '')
  );
  let vrmPath = $state<string | null>(null);
  let sowliveRef = $state<any>(null);
  let vrmRef = $state<any>(null);
  $effect(() => {
    const file = showVrm ? vrmFile.trim() : '';
    if (!file) {
      vrmPath = null;
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const resolved = await resolveVrmModelPath(file);
        if (!cancelled) {
          vrmPath = resolved;
          if (!resolved) stageStatus = 'error';
        }
      } catch {
        if (!cancelled) {
          vrmPath = null;
          stageStatus = 'error';
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  });
  export async function playMotion(group: string, index = 0): Promise<boolean> {
    try {
      if (vrmRef) {
        return !!(await vrmRef.playEmotionAnimation(group));
      }
      if (showSowlive && sowliveRef?.playMotion) {
        return await sowliveRef.playMotion(group, index);
      }
    } catch {}
    return false;
  }
  export function stopMotion(id?: string): void {
    try {
      if (showSowlive) sowliveRef?.stopMotion?.(id);
    } catch {}
  }
  export function listMotionClips():string[]{
    return sowliveRef?.listMotions?.()??[];
  }
  export function listMotionGroups(): string[] {
    try {
      if (vrmRef) return [...VRM_AMBIENT_CLIPS];
      if (sowliveRef) return sowliveRef.listMotionGroups() ?? [];
    } catch {}
    return [];
  }
  export function isPointOnModel(clientX: number, clientY: number): boolean {    try {
      if (showVrm && vrmRef?.isPointOnModel) {
        return vrmRef.isPointOnModel(clientX, clientY);
      }
      if (showSowlive && sowliveRef?.isPointOnModel) {
        return sowliveRef.isPointOnModel(clientX, clientY);
      }
    } catch {}
    return false;
  }
  export function setFraming(next: 'full' | 'bust' | 'face' | null): void {
    try {
      if (showSowlive) sowliveRef?.setFraming?.(next);
    } catch {}
  }
  export function stats(): { fps: number; layers: number; drawCalls: number; textureMb: number } {
    try {
      return sowliveRef?.stats?.() ?? { fps: 0, layers: 0, drawCalls: 0, textureMb: 0 };
    } catch {
      return { fps: 0, layers: 0, drawCalls: 0, textureMb: 0 };
    }
  }
  export function pokeAt(clientX: number, clientY: number, strength = 1): boolean {
    try {
      if (showSowlive && sowliveRef?.pokeAt) {
        return sowliveRef.pokeAt(clientX, clientY, strength);
      }
    } catch {}
    return false;
  }
  let lastPokeAt = 0;
  let paramPulseRemove: (() => void) | null = null;
  let directorRuntime = createDirectorRuntime();
  export function direct(messages: Array<{ sender: string; emotion?: string; text?: string; timestamp?: number }>, animation?:string): DirectorDecision | null {
    try {
      if (!vrmRef && (!showSowlive || !sowliveRef)) return null;
      const input = buildDirectorInput(messages, Date.now(), lastPokeAt);
      if (!input) return null;
      const planned = planScene(input as DirectorInput, directorRuntime);
      directorRuntime = planned.runtime;
      const decision = planned.plan;
      if (showVrm && vrmRef) {
        void vrmRef.directText(messages.at(-1)?.text || '',decision.motion,animation);
        return decision;
      }
      if (decision.poke) lastPokeAt = Date.now();
      void sowliveRef.setEmotion?.(decision.expression);
      const motionName = (decision as { motion?: string | null }).motion;
      if (motionName) {
        const availableMotions = sowliveRef.listMotions?.() || [];
        const availableGroups = sowliveRef.listMotionGroups?.() || [];
        if (availableMotions.includes(motionName) || availableGroups.includes(motionName)) {
          void sowliveRef.playMotion?.(motionName);
        }
      }
      const pulse = (params: Record<string, number>, holdMs: number, order: number) => {
        const ids = Object.keys(params);
        if (ids.length === 0 || !sowliveRef?.useDriver) return;
        if (order === 7 && paramPulseRemove) {
          try {
            paramPulseRemove();
          } catch {}
          paramPulseRemove = null;
        }
        const started = performance.now();
        try {
          const remove = sowliveRef.useDriver({
            order,
            update: (frame: { add: (o: Record<string, number>) => void }) => {
              const t = (performance.now() - started) / Math.max(200, holdMs);
              const k = t < 0.15 ? t / 0.15 : t < 0.7 ? 1 : (1 - t) / 0.3;
              const u = Math.max(0, Math.min(1, k));
              const kk = u * u * (3 - 2 * u);
              const off: Record<string, number> = {};
              for (const id of ids) off[id] = params[id] * kk;
              frame.add(off);
            },
          });
          if (order === 7) paramPulseRemove = remove;
          setTimeout(() => {
            try {
              remove?.();
            } catch {}
            if (order === 7 && paramPulseRemove === remove) paramPulseRemove = null;
          }, holdMs + 200);
        } catch {}
      };
      pulse(decision.params, decision.holdMs, 7);
      if (decision.gazeX !== 0 || decision.gazeY !== 0) {
        pulse({ SowEyeBallX: decision.gazeX, SowEyeBallY: -decision.gazeY }, decision.holdMs + 600, 4);
      }
      if (decision.tilt !== 0 && sowliveRef.useDriver) {
        pulse({ SowAngleZ: decision.tilt }, 2000, 6);
      }
      if (decision.poke && sowliveRef.pokeCenter) {
        try {
          sowliveRef.pokeCenter(1.2);
        } catch {}
      }
      return decision;
    } catch {
      return null;
    }
  }
  function handleSowliveClick(e: MouseEvent): void {
    if (!pokeOnClick) return;
    pokeAt(e.clientX, e.clientY, 1);
  }
  $effect(() => {
    hasVisual = Boolean((showVrm && vrmPath) || showSowlive);
  });
  $effect(() => {
    if (!showVrm && !showSowlive) stageStatus = 'idle';
  });
</script>
{#if showVrm && vrmPath}
  <VrmViewer
    bind:this={vrmRef}
    {motionStyle}
    modelPath={vrmPath}
    emotion={emotion}
    {mouthOpen}
    {mouthVowel}
    {targetFps}
    {transformScope}
    {showHints}
    {eyeTracking}
    bind:status={stageStatus}
  />
{:else if showSowlive}
  <div class="w-full h-full" onclick={handleSowliveClick} role="presentation">
    <SoWLiveCanvas
      bind:this={sowliveRef}
      modelSource={sowliveSource}
      {emotion}
      {mouthOpen}
      {mouthVowel}
      {targetFps}
      {transformScope}
      {showHints}
      {eyeTracking}
      {framing}
      ambientSource={activeBg}
      bind:status={stageStatus}
    />
  </div>
{:else if mode === 'SoW Live'}
  <div class="w-full h-full flex items-center justify-center">
    <div class="text-center text-white/50 text-xs px-6 py-4 rounded-2xl bg-black/40 border border-white/10">
      {t.sowliveComingSoon}
    </div>
  </div>
{/if}
