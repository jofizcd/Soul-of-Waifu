<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { wizardStore, type WizardRoad } from '../../../stores/wizard.svelte';
  import { Cloud, MonitorSmartphone, HardDriveDownload } from 'lucide-svelte';
  const t = $derived(i18n.t.wizard);
  const roads: Array<{ id: Exclude<WizardRoad, null>; icon: any; title: string; desc: string }> = $derived([
    { id: 'cloud', icon: Cloud, title: t.roadCloud.title, desc: t.roadCloud.desc },
    { id: 'player2', icon: MonitorSmartphone, title: t.roadPlayer2.title, desc: t.roadPlayer2.desc },
    { id: 'local', icon: HardDriveDownload, title: t.roadLocal.title, desc: t.roadLocal.desc },
  ]);
</script>
<div class="flex flex-col items-center text-center gap-8 max-w-3xl mx-auto w-full">
  <div>
    <h2 class="text-2xl md:text-3xl font-black tracking-tight text-[var(--text-primary)]">{t.methodTitle}</h2>
    <p class="mt-3 text-sm md:text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-xl mx-auto">{t.methodSubtitle}</p>
  </div>
  <div class="w-full grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-5">
    {#each roads as road}
      <button
        type="button"
        onclick={() => wizardStore.chooseRoad(road.id)}
        class="flex flex-col items-center gap-3 p-7 md:p-8 rounded-2xl border border-[var(--glass-border)] bg-white/[0.02] hover:bg-[var(--surface-glass-hover)] hover:border-[var(--accent-glow)] hover:-translate-y-0.5 transition-all cursor-pointer text-center shadow-sm"
      >
        <span
          class="w-14 h-14 rounded-2xl flex items-center justify-center bg-[var(--accent-soft)] text-[var(--accent-bright)]"
        >
          <road.icon class="w-7 h-7" />
        </span>
        <span class="text-base font-bold text-[var(--text-primary)]">{road.title}</span>
        <span class="text-xs leading-relaxed text-[var(--text-secondary)]">{road.desc}</span>
      </button>
    {/each}
  </div>
</div>
<style>
  @media (prefers-reduced-motion: reduce) {
    button {
      transition: none;
    }
  }
</style>