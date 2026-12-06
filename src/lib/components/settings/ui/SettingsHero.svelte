<script lang="ts">
  import { theme } from '../../../stores/theme.svelte';
  let {
    icon,
    iconClass = 'text-sky-300',
    title,
    description = '',
    badge = null,
    accent = 'sky',
    children,
    metrics,
    toolbar,
  }: {
    icon: any;
    iconClass?: string;
    title: string;
    description?: string;
    badge?: string | null;
    accent?: 'sky' | 'emerald' | 'amber' | 'purple' | 'pink' | 'orange' | 'blue';
    children?: any;
    metrics?: any;
    toolbar?: any;
  } = $props();
  const Icon = $derived(icon);
  const accents: Record<string, { iconBox: string; orbA: string; orbB: string }> = {
    sky: {
      iconBox: 'from-sky-500/25 to-indigo-500/25 border-sky-400/30',
      orbA: 'bg-sky-500/10',
      orbB: 'bg-indigo-500/10',
    },
    emerald: {
      iconBox: 'from-emerald-500/25 to-teal-500/25 border-emerald-400/30',
      orbA: 'bg-emerald-500/10',
      orbB: 'bg-teal-500/10',
    },
    amber: {
      iconBox: 'from-amber-500/25 to-orange-500/25 border-amber-400/30',
      orbA: 'bg-amber-500/10',
      orbB: 'bg-orange-500/10',
    },
    purple: {
      iconBox: 'from-purple-500/25 to-fuchsia-500/25 border-purple-400/30',
      orbA: 'bg-purple-500/10',
      orbB: 'bg-fuchsia-500/10',
    },
    pink: {
      iconBox: 'from-pink-500/25 to-rose-500/25 border-pink-400/30',
      orbA: 'bg-pink-500/10',
      orbB: 'bg-rose-500/10',
    },
    orange: {
      iconBox: 'from-orange-500/25 to-red-500/25 border-orange-400/30',
      orbA: 'bg-orange-500/10',
      orbB: 'bg-red-500/10',
    },
    blue: {
      iconBox: 'from-blue-500/25 to-cyan-500/25 border-blue-400/30',
      orbA: 'bg-blue-500/10',
      orbB: 'bg-cyan-500/10',
    },
  };
  const a = $derived(accents[accent] ?? accents.sky);
  const neonTitle = $derived(theme.currentWindowTheme.surface.shadow === 'neon');
</script>
<div
  class="relative overflow-hidden bg-gradient-to-br from-[rgba(26,29,38,0.7)] via-[rgba(20,20,28,0.6)] to-[rgba(15,15,22,0.8)] border border-white/[0.08] rounded-2xl p-6 md:p-7 backdrop-blur-xl shadow-2xl transition-all hover:border-white/[0.14]"
>
  <div class="absolute -top-16 -right-16 w-64 h-64 {a.orbA} blur-3xl rounded-full pointer-events-none"></div>
  <div class="absolute -bottom-16 -left-16 w-64 h-64 {a.orbB} blur-3xl rounded-full pointer-events-none"></div>
  <div class="relative flex flex-col lg:flex-row lg:items-center gap-5 min-w-0">
    <div class="flex items-start gap-4 min-w-0 flex-1">
      <div
        class="w-[52px] h-[52px] rounded-2xl bg-gradient-to-br {a.iconBox} border flex items-center justify-center shrink-0 shadow-lg"
      >
        <Icon class="w-7 h-7 {iconClass}" />
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2.5 flex-wrap">
          <h2 class="text-lg md:text-xl font-black tracking-tight {neonTitle ? 'sow-gradient-text' : 'text-white'}">{title}</h2>
          {#if badge}
            <span
              class="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border"
              style="background: var(--accent-soft); border-color: var(--glass-border-hover); color: var(--accent-bright, var(--accent));"
              >{badge}</span
            >
          {/if}
        </div>
        {#if description}
          <p class="text-xs text-white/60 leading-relaxed mt-1.5 max-w-2xl">{description}</p>
        {/if}
        {#if toolbar}
          <div class="mt-3 flex flex-wrap items-center gap-2">{@render toolbar()}</div>
        {/if}
      </div>
    </div>
    {#if metrics}
      <div class="flex flex-wrap items-center gap-2 shrink-0">{@render metrics()}</div>
    {/if}
  </div>
  {#if children}
    <div class="relative mt-4">{@render children()}</div>
  {/if}
</div>
