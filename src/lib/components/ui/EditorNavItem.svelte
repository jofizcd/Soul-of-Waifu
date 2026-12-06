<script lang="ts">
  interface Props {
    title: string;
    subtitle?: string;
    icon?: any;
    imageSrc?: string;
    iconClass?: string;
    active?: boolean;
    count?: number | string | null;
    onclick?: () => void;
  }
  let { title, subtitle = '', icon: Icon, imageSrc = '', iconClass = '', active = false, count = null, onclick }: Props = $props();
</script>
<button
  type="button"
  onclick={() => onclick?.()}
  class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer group border {active
    ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] shadow-sm'
    : 'border-transparent hover:bg-white/[0.05]'}"
>
  <div
    class="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border transition-colors overflow-hidden {active
      ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
      : 'bg-white/[0.04] border-white/10 text-white/60 group-hover:text-white'}"
  >
    {#if imageSrc}
      <img src={imageSrc} alt={title} class="w-4 h-4 object-contain rounded-sm" />
    {:else if Icon}
      <Icon class="w-4 h-4 {active ? '' : iconClass}" />
    {/if}
  </div>
  <div class="flex-1 min-w-0">
    <span class="flex items-center gap-2">
      <span class="block text-xs font-bold truncate leading-tight {active ? 'text-white' : 'text-white/85'}">
        {title}
      </span>
      {#if count !== null && count !== undefined && String(count).length > 0}
        <span class="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-white/[0.06] text-white/60 border border-white/10 shrink-0">
          {count}
        </span>
      {/if}
    </span>
    {#if subtitle}
      <span class="block text-[10px] text-white/40 truncate leading-tight mt-0.5">
        {subtitle}
      </span>
    {/if}
  </div>
  {#if active}
    <div class="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)] shrink-0"></div>
  {/if}
</button>
