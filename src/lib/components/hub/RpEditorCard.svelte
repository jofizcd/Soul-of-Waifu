<script lang="ts">
  import type { Component } from 'svelte';
  interface Props {
    title: string;
    description: string;
    icon: Component;
    iconClass?: string;
    onOpen?: () => void;
  }
  let { title, description, icon: Icon, iconClass = 'text-white/85', onOpen }: Props = $props();
  let pressed = $state(false);
</script>
<div
  role="button"
  tabindex="0"
  aria-label={title}
  onclick={() => onOpen?.()}
  onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(); } }}
  onmousedown={() => (pressed = true)}
  onmouseup={() => (pressed = false)}
  onmouseleave={() => (pressed = false)}
  class="w-[320px] h-[210px] rounded-[20px] p-[25px] flex flex-col gap-3 cursor-pointer select-none
         shadow-[0_8px_35px_rgba(0,0,0,0.47)] transition-all duration-200
         {pressed
           ? 'bg-[linear-gradient(135deg,rgba(20,20,25,0.8),rgba(10,10,15,0.9))] border border-white/5'
           : 'bg-[linear-gradient(135deg,rgba(35,35,45,0.4),rgba(15,15,20,0.6))] border border-white/10 hover:border-white/20 hover:bg-[linear-gradient(135deg,rgba(50,50,65,0.6),rgba(25,25,35,0.8))] hover:-translate-y-0.5'}"
>
  <Icon class="w-[42px] h-[42px] {iconClass}" strokeWidth={1.6} />
  <h3 class="text-[16px] font-semibold text-white/95 leading-tight tracking-tight">
    {title}
  </h3>
  <p class="text-[11px] text-white/55 leading-[1.4] line-clamp-3">
    {description}
  </p>
</div>
