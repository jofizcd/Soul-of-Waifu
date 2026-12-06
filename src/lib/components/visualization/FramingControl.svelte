<script module lang="ts">
  export type SowFraming = 'full' | 'bust' | 'face';
  export function loadFraming(key: string, fallback: SowFraming | null = null): SowFraming | null {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
      if (saved === 'full' || saved === 'bust' || saved === 'face') return saved;
    } catch {}
    return fallback;
  }
</script>
<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import { tooltip } from '../../utils/tooltip';
  export function loadFraming(key: string, fallback: SowFraming | null = null): SowFraming | null {
    try {
      const saved = localStorage.getItem(key);
      if (saved === 'full' || saved === 'bust' || saved === 'face') return saved;
    } catch {}
    return fallback;
  }
  let {
    value = $bindable<SowFraming | null>(null),
    storageKey = 'sowlive-framing',
    onPick = null,
  }: {
    value?: SowFraming | null;
    storageKey?: string;
    onPick?: ((v: SowFraming | null) => void) | null;
  } = $props();
  const t = $derived(i18n.t.chatwidgets.viz);
  function pick(v: SowFraming | null) {
    value = v;
    try {
      if (v) localStorage.setItem(storageKey, v);
      else localStorage.removeItem(storageKey);
    } catch {}
    onPick?.(v);
  }
</script>

<div class="flex items-center gap-1" role="group" aria-label={t.framing}>
  <button
    class="h-7 px-2 rounded-lg text-[10px] font-bold border cursor-pointer {value === null ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/60'}"
    onclick={() => pick(null)}
    use:tooltip={{ text: `${t.framing}: ${t.framingAuto}`, position: 'top' }}
  >
    {t.framingAuto}
  </button>
  {#each [{ v: 'full', label: t.framingFull }, { v: 'bust', label: t.framingBust }, { v: 'face', label: t.framingFace }] as o}
    <button
      class="h-7 px-2 rounded-lg text-[10px] font-bold border cursor-pointer {value === o.v ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)]' : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/60'}"
      onclick={() => pick(o.v as SowFraming)}
      use:tooltip={{ text: `${t.framing}: ${o.label}`, position: 'top' }}
    >
      {o.label}
    </button>
  {/each}
</div>
