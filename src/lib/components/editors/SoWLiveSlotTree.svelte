<script lang="ts">
  import { CheckCircle2, Circle, Eye, EyeOff, Lock, Unlock, Plus, Scissors, Target, Trash2 } from 'lucide-svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import {
    SOW_ANATOMY_SLOTS,
    computeModelReadiness,
    inferLayerSlot,
    type SowAnatomySlotId,
    type SowSlotCategory,
  } from '../../sowlive/slots';
  import type { SowStudioLayer } from '../../sowlive/studio';
  import type { SowAnchors } from '../../sowlive/types';

  const t = $derived(i18n.t.creator);

  let {
    layers = [],
    anchors = null,
    selectedLayerId = '',
    thumbUrls = {},
    onSelect = () => {},
    onToggleVisible = () => {},
    onToggleLock = () => {},
    onToggleSolo = () => {},
    onRemoveLayer = () => {},
    onUploadToSlot = () => {},
    onOpenCutoutForSlot = () => {},
  }: {
    layers: SowStudioLayer[];
    anchors?: SowAnchors | null;
    selectedLayerId?: string;
    thumbUrls?: Record<string, string>;
    onSelect?: (id: string) => void;
    onToggleVisible?: (id: string) => void;
    onToggleLock?: (id: string) => void;
    onToggleSolo?: (id: string) => void;
    onRemoveLayer?: (id: string) => void;
    onUploadToSlot?: (slotId: SowAnatomySlotId) => void;
    onOpenCutoutForSlot?: (slotId: SowAnatomySlotId) => void;
  } = $props();

  const readiness = $derived(computeModelReadiness(layers, anchors));

  const categories: Array<{ id: SowSlotCategory; label: () => string }> = [
    { id: 'body', label: () => t.sowliveSlotCatBody },
    { id: 'face', label: () => t.sowliveSlotCatFace },
    { id: 'hair', label: () => t.sowliveSlotCatHair },
    { id: 'details', label: () => t.sowliveSlotCatDetails },
  ];

  function slotLabel(labelKey: string): string {
    return (t as unknown as Record<string, string>)[labelKey] || labelKey;
  }

  function layersInSlot(slotId: SowAnatomySlotId): SowStudioLayer[] {
    return layers.filter((l) => inferLayerSlot(l) === slotId);
  }
</script>

<div class="space-y-3">
  <div class="rounded-xl bg-black/30 border border-white/10 p-2.5 space-y-2">
    <div class="flex items-center justify-between text-[11px]">
      <span class="font-bold text-white/85">{t.sowliveReadinessTitle}</span>
      <span class="font-mono font-bold text-[var(--accent-bright)]">{readiness.score}%</span>
    </div>
    <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
      <div
        class="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
        style="width: {readiness.score}%"
      ></div>
    </div>
    <div class="grid grid-cols-2 gap-1 text-[10px]">
      <div class="flex items-center gap-1.5 {readiness.hasBase ? 'text-emerald-300' : 'text-white/45'}">
        {#if readiness.hasBase}<CheckCircle2 class="w-3 h-3 shrink-0" />{:else}<Circle class="w-3 h-3 shrink-0" />{/if}
        <span class="truncate">{t.sowliveReadyBase}</span>
      </div>
      <div class="flex items-center gap-1.5 {readiness.hasEyes ? 'text-emerald-300' : 'text-white/45'}">
        {#if readiness.hasEyes}<CheckCircle2 class="w-3 h-3 shrink-0" />{:else}<Circle class="w-3 h-3 shrink-0" />{/if}
        <span class="truncate">{t.sowliveReadyEyes}</span>
      </div>
      <div class="flex items-center gap-1.5 {readiness.hasMouth ? 'text-emerald-300' : 'text-white/45'}">
        {#if readiness.hasMouth}<CheckCircle2 class="w-3 h-3 shrink-0" />{:else}<Circle class="w-3 h-3 shrink-0" />{/if}
        <span class="truncate">{t.sowliveReadyMouth}</span>
      </div>
      <div class="flex items-center gap-1.5 {readiness.hasNeckAndChin ? 'text-emerald-300' : 'text-white/45'}">
        {#if readiness.hasNeckAndChin}<CheckCircle2 class="w-3 h-3 shrink-0" />{:else}<Circle class="w-3 h-3 shrink-0" />{/if}
        <span class="truncate">{t.sowliveReadyAnchors}</span>
      </div>
      <div class="flex items-center gap-1.5 col-span-2 {readiness.hasHairLayers ? 'text-emerald-300' : 'text-white/45'}">
        {#if readiness.hasHairLayers}<CheckCircle2 class="w-3 h-3 shrink-0" />{:else}<Circle class="w-3 h-3 shrink-0" />{/if}
        <span class="truncate">{t.sowliveReadyHair}</span>
      </div>
    </div>
  </div>

  {#each categories as cat (cat.id)}
    {@const catSlots = SOW_ANATOMY_SLOTS.filter((s) => s.category === cat.id)}
    {#if catSlots.length > 0}
      <div class="space-y-1">
        <div class="px-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
          {cat.label()}
        </div>
        <div class="space-y-1">
          {#each catSlots as slot (slot.id)}
            {@const matched = layersInSlot(slot.id)}
            <div class="rounded-lg border {matched.length > 0 ? 'border-white/10 bg-white/[0.03]' : 'border-dashed border-white/10 bg-black/20'} p-1.5 space-y-1">
              <div class="flex items-center justify-between gap-1.5">
                <div class="min-w-0 flex items-center gap-1.5">
                  <span
                    class="w-1.5 h-1.5 rounded-full shrink-0 {matched.length > 0
                      ? 'bg-emerald-400'
                      : slot.priority === 'core'
                        ? 'bg-amber-400/80'
                        : 'bg-white/20'}"
                  ></span>
                  <span class="text-[11px] font-semibold truncate {matched.length > 0 ? 'text-white/90' : 'text-white/55'}">
                    {slotLabel(slot.labelKey)}
                  </span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  {#if slot.id !== 'custom'}
                    <button
                      type="button"
                      class="h-5 px-1.5 rounded bg-white/5 hover:bg-white/15 text-white/65 hover:text-white text-[9px] flex items-center gap-1 cursor-pointer"
                      title={t.sowliveStageCutout}
                      onclick={() => onOpenCutoutForSlot(slot.id)}
                    >
                      <Scissors class="w-2.5 h-2.5" />
                    </button>
                  {/if}
                  <button
                    type="button"
                    class="h-5 px-1.5 rounded bg-[var(--accent-soft)] hover:brightness-110 border border-[var(--accent-glow)] text-[var(--accent-bright)] text-[9px] font-bold flex items-center gap-0.5 cursor-pointer"
                    title={t.sowliveSlotAddHere}
                    onclick={() => onUploadToSlot(slot.id)}
                  >
                    <Plus class="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>

              {#if matched.length > 0}
                <div class="space-y-1 pl-2">
                  {#each matched as layer (layer.id)}
                    <div
                      class="flex items-center gap-1.5 rounded-md px-1.5 py-1 transition-colors {selectedLayerId === layer.id
                        ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)]'
                        : 'bg-black/25 hover:bg-black/40 border border-transparent'} {!layer.visible ? 'opacity-50' : ''}"
                    >
                      <button
                        type="button"
                        class="text-white/60 hover:text-white cursor-pointer shrink-0"
                        onclick={() => onToggleVisible(layer.id)}
                        title={layer.visible ? t.sowliveHide : t.sowliveShow}
                      >
                        {#if layer.visible}<Eye class="w-3 h-3" />{:else}<EyeOff class="w-3 h-3" />{/if}
                      </button>
                      <button
                        type="button"
                        class="min-w-0 flex-1 flex items-center gap-1.5 text-left cursor-pointer"
                        onclick={() => onSelect(layer.id)}
                      >
                        <span class="w-6 h-6 rounded bg-black/50 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                          {#if thumbUrls[layer.id]}
                            <img src={thumbUrls[layer.id]} alt="" class="w-full h-full object-contain" />
                          {/if}
                        </span>
                        <span class="min-w-0">
                          <span class="block text-[10px] font-mono text-white/90 truncate">{layer.id}</span>
                          <span class="block text-[9px] text-white/40 truncate">
                            {layer.w}×{layer.h}{layer.bone ? ` · ${layer.bone}` : ''}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        class="text-white/50 hover:text-white cursor-pointer shrink-0"
                        onclick={() => onToggleLock(layer.id)}
                        title={layer.locked ? t.sowliveUnlockLayer : t.sowliveLockLayer}
                      >
                        {#if layer.locked}<Lock class="w-3 h-3 text-amber-300" />{:else}<Unlock class="w-3 h-3" />{/if}
                      </button>
                      <button
                        type="button"
                        class="cursor-pointer shrink-0 {layer.solo ? 'text-[var(--accent-bright)]' : 'text-white/50 hover:text-white'}"
                        onclick={() => onToggleSolo(layer.id)}
                        title={t.sowliveSoloLayer}
                      >
                        <Target class="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        class="text-rose-300/70 hover:text-rose-200 cursor-pointer shrink-0"
                        onclick={() => onRemoveLayer(layer.id)}
                        title={t.sowliveDeleteLayer}
                      >
                        <Trash2 class="w-3 h-3" />
                      </button>
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
          {/each}
        </div>
      </div>
    {/if}
  {/each}
</div>
