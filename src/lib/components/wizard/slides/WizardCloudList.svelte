<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { wizardStore } from '../../../stores/wizard.svelte';
  import { getProviderMeta } from '../../../utils/providers';
  const t = $derived(i18n.t.wizard);
  const curated = ['Google Gemini', 'Open AI', 'OpenRouter', 'DeepSeek'];
  const rest = ['Anthropic', 'Grok', 'Qwen', 'Z.AI', 'Mistral AI'];
  let showAll = $state(false);
  const shown = $derived(showAll ? [...curated, ...rest] : curated);
  function pick(name: string) {
    wizardStore.cloudProvider = name;
    wizardStore.next();
  }
</script>
<div class="flex flex-col items-center text-center gap-7 max-w-3xl mx-auto w-full">
  <div>
    <h2 class="text-2xl md:text-3xl font-black tracking-tight text-[var(--text-primary)]">{t.cloudTitle}</h2>
    <p class="mt-3 text-sm md:text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-xl mx-auto">{t.cloudSubtitle}</p>
  </div>
  <div class="w-full grid grid-cols-2 sm:grid-cols-4 gap-3 md:gap-4">
    {#each shown as name}
      {@const meta = getProviderMeta(name)}
      <button
        type="button"
        onclick={() => pick(name)}
        class="flex flex-col items-center gap-2.5 p-5 md:p-6 rounded-2xl border border-[var(--glass-border)] bg-white/[0.02] hover:bg-[var(--surface-glass-hover)] hover:border-[var(--accent-glow)] hover:-translate-y-0.5 transition-all cursor-pointer text-center shadow-sm"
      >
        <img src={meta.icon} alt="" draggable="false" class="w-11 h-11 rounded-xl object-contain bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-1" />
        <span class="text-xs font-bold text-[var(--text-primary)] leading-tight">{meta.label}</span>
      </button>
    {/each}
  </div>
  {#if !showAll}
    <button
      type="button"
      onclick={() => (showAll = true)}
      class="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
    >
      {t.cloudShowAll}
    </button>
  {/if}
</div>
<style>
  @media (prefers-reduced-motion: reduce) {
    button {
      transition: none;
    }
  }
</style>