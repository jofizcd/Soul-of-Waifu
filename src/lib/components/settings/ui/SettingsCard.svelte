<script lang="ts">
  let {
    children,
    hover = true,
    cls = '',
  }: {
    children?: any;
    hover?: boolean;
    cls?: string;
  } = $props();
</script>
<div
  class="bg-[rgba(22,22,26,0.5)] border border-white/[0.08] rounded-2xl p-6 md:p-7 flex flex-col gap-6 backdrop-blur-md shadow-lg transition-all min-w-0 {hover
    ? 'hover:border-white/[0.12]'
    : ''} {cls}"
>
  {#if children}{@render children()}{/if}
</div>
