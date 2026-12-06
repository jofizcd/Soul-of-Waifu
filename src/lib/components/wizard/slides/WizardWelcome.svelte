<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { wizardStore } from '../../../stores/wizard.svelte';
  const t = $derived(i18n.t.wizard);
</script>
<div class="flex flex-col items-center text-center gap-7 max-w-2xl mx-auto w-full">
  <div class="relative flex items-center justify-center">
    <div class="wizard-halo absolute w-44 h-44 rounded-full pointer-events-none" aria-hidden="true"></div>
    <img
      src="/icons/logotype.png"
      alt=""
      draggable="false"
      class="wizard-logo relative w-28 h-28 rounded-3xl object-contain shadow-2xl"
    />
  </div>
  <h1 class="text-3xl md:text-4xl font-black tracking-tight text-[var(--text-primary)] leading-tight">
    {t.welcomeTitle}
  </h1>
  <p class="text-sm md:text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-xl">
    {t.welcomeSubtitle}
  </p>
  <button
    type="button"
    onclick={() => wizardStore.next()}
    class="mt-2 h-13 px-12 py-3.5 rounded-2xl glass-button-primary text-sm font-bold tracking-wide cursor-pointer"
  >
    {t.welcomeCta}
  </button>
</div>
<style>
  .wizard-logo {
    animation: wizard-logo-in 700ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  .wizard-halo {
    background: radial-gradient(
      closest-side,
      color-mix(in srgb, var(--accent) 22%, transparent),
      transparent
    );
    animation: wizard-halo-in 900ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  @keyframes wizard-logo-in {
    from {
      opacity: 0;
      transform: scale(0.85);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }
  @keyframes wizard-halo-in {
    from {
      opacity: 0;
      transform: scale(0.8);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .wizard-logo,
    .wizard-halo {
      animation: none;
    }
  }
</style>