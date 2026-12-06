<script lang="ts">
  let {
    icon = null,
    title,
    iconClass = 'text-[var(--accent)]',
    description = '',
    toolbar,
  }: {
    icon?: any;
    title: string;
    iconClass?: string;
    description?: string;
    toolbar?: any;
  } = $props();
  const Icon = $derived(icon);
</script>
<div class="flex flex-col gap-2 min-w-0">
  <div class="flex items-center gap-3 min-w-0">
    {#if Icon}
      <Icon class="w-4 h-4 {iconClass} shrink-0" />
    {/if}
    <span
      class="text-[var(--accent)] font-bold text-xs uppercase tracking-wider font-['Inter_Tight',sans-serif] truncate"
      >{title}</span
    >
    <div class="h-[1px] bg-white/10 flex-1 min-w-4 hidden sm:block"></div>
    {#if toolbar}
      <div class="flex flex-wrap items-center gap-2 shrink-0">{@render toolbar()}</div>
    {/if}
  </div>
  {#if description}
    <p class="text-[11.5px] text-white/55 leading-relaxed max-w-3xl min-w-0 break-words">{description}</p>
  {/if}
</div>
