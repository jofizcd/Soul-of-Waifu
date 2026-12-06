<script lang="ts">
  interface ParamMeta {
    id: string;
    min: number;
    max: number;
    def: number;
  }
  let {
    params = [] as ParamMeta[],
    ranges = {} as Record<string, [number, number]>,
    defaults = {} as Record<string, number>,
    offsets = {} as Record<string, number>,
    title = '',
    hint = '',
    resetLabel = '',
    onparam,
    onreset,
  }: {
    params?: readonly ParamMeta[];
    ranges?: Record<string, [number, number]>;
    defaults?: Record<string, number>;
    offsets?: Record<string, number>;
    title?: string;
    hint?: string;
    resetLabel?: string;
    onparam?: (id: string, value: number) => void;
    onreset?: () => void;
  } = $props();
</script>

<details class="sowlive-advanced mt-3">
  <summary>
    <div class="min-w-0">
      <p class="text-xs font-bold text-white/90">{title}</p>
      <p class="text-[10px] text-white/40 truncate">{hint}</p>
    </div>
    <span class="sowlive-advanced-count">{params.length}</span>
  </summary>
  <div class="sowlive-advanced-body space-y-2">
    <div class="flex justify-end">
      <button
        type="button"
        class="h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white/90 text-[10px] font-bold cursor-pointer"
        onclick={() => onreset?.()}
      >
        {resetLabel}
      </button>
    </div>
    <div class="max-h-72 overflow-y-auto pr-1 space-y-1.5">
      {#each params as param (param.id)}
        {@const range = ranges[param.id] || [param.min, param.max]}
        {@const value = (defaults[param.id] ?? param.def ?? 0) + (offsets[param.id] ?? 0)}
        <label class="block">
          <span class="flex items-center justify-between gap-2 text-[10px] text-white/55 mb-0.5">
            <span class="font-mono truncate">{param.id}</span>
            <span class="font-mono shrink-0">{value.toFixed(2)}</span>
          </span>
          <input
            type="range"
            min={range[0]}
            max={range[1]}
            step="0.01"
            class="w-full accent-[var(--accent)]"
            value={value}
            oninput={(e) => onparam?.(param.id, Number((e.currentTarget as HTMLInputElement).value))}
          />
        </label>
      {/each}
    </div>
  </div>
</details>
