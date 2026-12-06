<script lang="ts">
  import { ChevronDown } from 'lucide-svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { SOW_ANATOMY_SLOTS, inferLayerSlot, type SowAnatomySlotId } from '../../sowlive/slots';
  import { SOW_ROLES } from '../../sowlive/roles';
  import type { SowStudioLayer, SowStudioProject } from '../../sowlive/studio';
  import type { SowGroup } from '../../sowlive/types';
  import SowSelect from '../ui/SowSelect.svelte';

  const t = $derived(i18n.t.creator);

  let {
    project,
    layer,
    onDeselect = () => {},
    onAssignSlot = () => {},
    onSetGroup = () => {},
    onSetRole = () => {},
    onRefresh = () => {},
    onQueueSave = () => {},
  }: {
    project: SowStudioProject;
    layer: SowStudioLayer;
    onDeselect?: () => void;
    onAssignSlot?: (layer: SowStudioLayer, slotId: SowAnatomySlotId) => void;
    onSetGroup?: (layer: SowStudioLayer, group: string) => void;
    onSetRole?: (layer: SowStudioLayer, role: string) => void;
    onRefresh?: () => void;
    onQueueSave?: () => void;
  } = $props();

  let showAdvanced = $state(false);

  const GROUP_OPTIONS: Array<{ value: SowGroup; label: string }> = [
    { value: 'head', label: 'head' },
    { value: 'body', label: 'body' },
    { value: 'hair_back', label: 'hair_back' },
    { value: 'hair_side', label: 'hair_side' },
    { value: 'hair_front', label: 'hair_front' },
  ];
  const ROLE_OPTIONS = SOW_ROLES.map((role) => ({ value: role, label: role }));

  function slotLabel(labelKey: string): string {
    return (t as unknown as Record<string, string>)[labelKey] || labelKey;
  }

  const slotOptions = $derived(
    SOW_ANATOMY_SLOTS.map((s) => ({
      value: s.id,
      label: slotLabel(s.labelKey),
    })),
  );
</script>

<div class="mt-2.5 p-3 rounded-xl bg-[var(--surface-glass-card)] border border-[var(--accent-glow)] space-y-2 text-[11px] {layer.locked ? 'opacity-60 pointer-events-none' : ''}">
  <div class="flex items-center justify-between gap-2">
    <span class="font-bold text-[var(--accent-bright)] flex items-center gap-1.5 min-w-0 truncate">
      <span>▣</span>
      <span class="truncate">{t.sowliveLayerLabel}: {layer.id}</span>
    </span>
    <div class="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        class="h-6 px-2 rounded bg-white/10 hover:bg-white/15 text-white text-[10px] font-bold cursor-pointer"
        onclick={() => {
          layer.angle = ((layer.angle || 0) + Math.PI) % (Math.PI * 2);
          onRefresh();
          onQueueSave();
        }}
      >
        ⟳ 180°
      </button>
      <button
        type="button"
        class="h-6 px-2 rounded bg-white/10 hover:bg-white/15 text-white/70 hover:text-white text-[10px] cursor-pointer"
        onclick={onDeselect}
      >
        {t.sowliveDeselectLayer}
      </button>
    </div>
  </div>

  <div class="rounded-lg bg-black/35 border border-[var(--accent-glow)]/40 p-2.5 space-y-1">
    <span class="block text-[11px] font-bold text-[var(--accent-bright)]">{t.sowliveSlotAssign}</span>
    <SowSelect
      value={inferLayerSlot(layer)}
      options={slotOptions}
      searchable
      onChange={(v) => onAssignSlot(layer, String(v) as SowAnatomySlotId)}
    />
    <p class="text-[10px] text-white/45 leading-snug">{t.sowliveSlotAssignHint}</p>
  </div>

  <div class="grid gap-2.5 grid-cols-2">
    <label class="block">
      <span class="flex justify-between text-white/60 mb-1">
        <span>{t.sowlivePosX}</span>
        <span class="font-mono">{Math.round(layer.x)}px</span>
      </span>
      <input
        type="range"
        min="0"
        max={project.canvasW}
        step="1"
        class="w-full accent-[var(--accent)]"
        value={Math.round(layer.x)}
        oninput={(e) => {
          layer.x = Number((e.currentTarget as HTMLInputElement).value);
          onRefresh();
          onQueueSave();
        }}
      />
    </label>
    <label class="block">
      <span class="flex justify-between text-white/60 mb-1">
        <span>{t.sowlivePosY}</span>
        <span class="font-mono">{Math.round(layer.y)}px</span>
      </span>
      <input
        type="range"
        min="0"
        max={project.canvasH}
        step="1"
        class="w-full accent-[var(--accent)]"
        value={Math.round(layer.y)}
        oninput={(e) => {
          layer.y = Number((e.currentTarget as HTMLInputElement).value);
          onRefresh();
          onQueueSave();
        }}
      />
    </label>
    <label class="block">
      <span class="flex justify-between text-white/60 mb-1">
        <span>{t.sowliveWidthW}</span>
        <span class="font-mono">{Math.round(layer.w)}px</span>
      </span>
      <input
        type="range"
        min="16"
        max={project.canvasW}
        step="1"
        class="w-full accent-[var(--accent)]"
        value={Math.round(layer.w)}
        oninput={(e) => {
          layer.w = Number((e.currentTarget as HTMLInputElement).value);
          onRefresh();
          onQueueSave();
        }}
      />
    </label>
    <label class="block">
      <span class="flex justify-between text-white/60 mb-1">
        <span>{t.sowliveHeightH}</span>
        <span class="font-mono">{Math.round(layer.h)}px</span>
      </span>
      <input
        type="range"
        min="16"
        max={project.canvasH}
        step="1"
        class="w-full accent-[var(--accent)]"
        value={Math.round(layer.h)}
        oninput={(e) => {
          layer.h = Number((e.currentTarget as HTMLInputElement).value);
          onRefresh();
          onQueueSave();
        }}
      />
    </label>
    <label class="block">
      <span class="flex justify-between text-white/60 mb-1">
        <span>{t.sowliveLayerAngle}</span>
        <span class="font-mono">{Math.round(((layer.angle || 0) * 180) / Math.PI)}°</span>
      </span>
      <input
        type="range"
        min="-180"
        max="180"
        step="1"
        class="w-full accent-[var(--accent)]"
        value={Math.round(((layer.angle || 0) * 180) / Math.PI)}
        oninput={(e) => {
          const deg = Number((e.currentTarget as HTMLInputElement).value);
          layer.angle = (deg * Math.PI) / 180;
          onRefresh();
          onQueueSave();
        }}
      />
    </label>
    <label class="block">
      <span class="flex justify-between text-white/60 mb-1">
        <span>{t.sowliveParallax}</span>
        <span class="font-mono">{(layer.parallax ?? 1).toFixed(2)}</span>
      </span>
      <input
        type="range"
        min="0.2"
        max="2.5"
        step="0.05"
        class="w-full accent-[var(--accent)]"
        value={layer.parallax ?? 1}
        oninput={(e) => {
          layer.parallax = Number((e.currentTarget as HTMLInputElement).value);
          onRefresh();
          onQueueSave();
        }}
      />
    </label>
  </div>

  <button
    type="button"
    class="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[10px] font-semibold text-white/70 cursor-pointer"
    onclick={() => (showAdvanced = !showAdvanced)}
  >
    <span>{t.sowliveSlotAdvanced}</span>
    <ChevronDown class="w-3.5 h-3.5 transition-transform {showAdvanced ? 'rotate-180' : ''}" />
  </button>

  {#if showAdvanced}
    <div class="space-y-2.5 pt-1">
      <div class="grid gap-2.5 grid-cols-2">
        <label class="block">
          <span class="block text-white/60 mb-1">{t.sowliveLayerGroup}</span>
          <SowSelect
            value={layer.group}
            options={GROUP_OPTIONS}
            onChange={(v) => onSetGroup(layer, String(v))}
          />
        </label>
        <label class="block">
          <span class="block text-white/60 mb-1">{t.sowliveLayerRole}</span>
          <SowSelect
            value={layer.role || ''}
            options={[{ value: '', label: '—' }, ...ROLE_OPTIONS]}
            searchable
            onChange={(v) => onSetRole(layer, String(v))}
          />
        </label>
        <label class="block">
          <span class="block text-white/60 mb-1">{t.sowliveLayerZ}</span>
          <SowSelect
            value={layer.zMode || ''}
            options={[
              { value: '', label: 'Auto' },
              { value: 'behind_all', label: t.sowliveZBehindAll },
              { value: 'behind_body', label: t.sowliveZBehindBody },
              { value: 'behind_face', label: t.sowliveZBehindFace },
              { value: 'above_face', label: t.sowliveZAboveFace },
              { value: 'above_hair', label: t.sowliveZAboveHair },
              { value: 'above_all', label: t.sowliveZAboveAll },
            ]}
            onChange={(v) => {
              layer.zMode = (v || undefined) as any;
              onRefresh();
              onQueueSave();
            }}
          />
        </label>
        <label class="block">
          <span class="flex justify-between text-white/60 mb-1">
            <span>{t.sowliveLayerZOffset}</span>
            <span class="font-mono">{layer.zOffset ?? 0}</span>
          </span>
          <input
            type="range"
            min="-50"
            max="50"
            step="1"
            class="w-full accent-[var(--accent)]"
            value={layer.zOffset ?? 0}
            oninput={(e) => {
              layer.zOffset = Number((e.currentTarget as HTMLInputElement).value);
              onRefresh();
              onQueueSave();
            }}
          />
        </label>
        <label class="block">
          <span class="block text-white/60 mb-1">{t.sowliveLayerEmotions}</span>
          <input
            type="text"
            class="w-full h-9 px-2 rounded-lg bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-[var(--accent)]"
            value={(layer.emotionTags || []).join(', ')}
            placeholder="joy, love"
            oninput={(e) => {
              layer.emotionTags = e.currentTarget.value
                .split(',')
                .map((s) => s.trim().toLowerCase())
                .filter(Boolean);
              onRefresh();
              onQueueSave();
            }}
          />
        </label>
        <label class="block">
          <span class="block text-white/60 mb-1">{t.sowliveLayerEmotionMode}</span>
          <SowSelect
            value={layer.emotionMode || 'any'}
            options={[
              { value: 'any', label: t.sowliveEmoAny },
              { value: 'all', label: t.sowliveEmoAll },
              { value: 'not', label: t.sowliveEmoNot },
            ]}
            onChange={(v) => {
              layer.emotionMode = v as any;
              onRefresh();
              onQueueSave();
            }}
          />
        </label>
      </div>
      <label class="flex items-center gap-2 text-[11px] text-white/75 cursor-pointer">
        <input
          type="checkbox"
          class="accent-[var(--accent)] w-3.5 h-3.5"
          checked={!!layer.alwaysOn}
          onchange={(e) => {
            layer.alwaysOn = e.currentTarget.checked;
            onRefresh();
            onQueueSave();
          }}
        />
        <span>{t.sowliveLayerAlwaysOn}</span>
      </label>
      <div class="grid gap-2.5 grid-cols-2 pt-2 border-t border-white/5">
        <label class="block">
          <span class="flex justify-between text-white/60 mb-1">
            <span>{t.sowliveOpacity}</span>
            <span class="font-mono">{Math.round((layer.opacity ?? 1) * 100)}%</span>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            class="w-full accent-[var(--accent)]"
            value={layer.opacity ?? 1}
            oninput={(e) => {
              layer.opacity = Number((e.currentTarget as HTMLInputElement).value);
              onRefresh();
              onQueueSave();
            }}
          />
        </label>
        <label class="block">
          <span class="block text-white/60 mb-1">{t.sowliveBlend}</span>
          <SowSelect
            value={layer.blend || 'normal'}
            options={[
              { value: 'normal', label: t.sowliveBlendNormal },
              { value: 'add', label: t.sowliveBlendAdd },
              { value: 'multiply', label: t.sowliveBlendMultiply },
            ]}
            onChange={(v) => {
              layer.blend = v as any;
              onRefresh();
              onQueueSave();
            }}
          />
        </label>
        <label class="block">
          <span class="block text-white/60 mb-1">{t.sowliveMaskLabel}</span>
          <SowSelect
            value={layer.mask || ''}
            options={[
              { value: '', label: '—' },
              ...project.layers.filter((l) => l.id !== layer.id).map((l) => ({ value: l.id, label: l.id })),
            ]}
            onChange={(v) => {
              layer.mask = v || '';
              onRefresh();
              onQueueSave();
            }}
          />
        </label>
        <label class="flex items-center gap-2 text-[11px] text-white/75 cursor-pointer pt-5">
          <input
            type="checkbox"
            class="accent-[var(--accent)] w-3.5 h-3.5"
            checked={!!layer.maskInvert}
            onchange={(e) => {
              layer.maskInvert = e.currentTarget.checked;
              onRefresh();
              onQueueSave();
            }}
          />
          <span>{t.sowliveMaskInvert}</span>
        </label>
        <label class="block sm:col-span-2">
          <span class="block text-white/60 mb-1">{t.sowliveLayerBone}</span>
          <SowSelect
            value={layer.bone || ''}
            options={[
              { value: '', label: '—' },
              ...(project.skeleton?.bones || []).map((b) => ({ value: b.id, label: b.id })),
            ]}
            onChange={(v) => {
              layer.bone = v || undefined;
              onRefresh();
              onQueueSave();
            }}
          />
        </label>
      </div>
      <div class="grid gap-2.5 sm:grid-cols-2 pt-1">
        <label class="block">
          <span class="flex justify-between text-white/60 mb-1">
            <span>{t.sowlivePivot} X</span>
            <span class="font-mono">{(layer.pivot?.[0] ?? 0.5).toFixed(2)}</span>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            class="w-full accent-[var(--accent)]"
            value={layer.pivot?.[0] ?? 0.5}
            oninput={(e) => {
              const y = layer.pivot?.[1] ?? 0.5;
              layer.pivot = [Number((e.currentTarget as HTMLInputElement).value), y];
              onRefresh();
              onQueueSave();
            }}
          />
        </label>
        <label class="block">
          <span class="flex justify-between text-white/60 mb-1">
            <span>{t.sowlivePivot} Y</span>
            <span class="font-mono">{(layer.pivot?.[1] ?? 0.5).toFixed(2)}</span>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            class="w-full accent-[var(--accent)]"
            value={layer.pivot?.[1] ?? 0.5}
            oninput={(e) => {
              const x = layer.pivot?.[0] ?? 0.5;
              layer.pivot = [x, Number((e.currentTarget as HTMLInputElement).value)];
              onRefresh();
              onQueueSave();
            }}
          />
        </label>
      </div>
    </div>
  {/if}
</div>
