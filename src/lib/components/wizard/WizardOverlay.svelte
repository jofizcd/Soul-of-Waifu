<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import { wizardStore, WIZARD_DOT_STEPS } from '../../stores/wizard.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import WizardWelcome from './slides/WizardWelcome.svelte';
  import WizardLicense from './slides/WizardLicense.svelte';
  import WizardBackup from './slides/WizardBackup.svelte';
  import WizardMethod from './slides/WizardMethod.svelte';
  import WizardCloudList from './slides/WizardCloudList.svelte';
  import WizardCloudKey from './slides/WizardCloudKey.svelte';
  import WizardPlayer2 from './slides/WizardPlayer2.svelte';
  import WizardLocal from './slides/WizardLocal.svelte';
  import WizardCharacter from './slides/WizardCharacter.svelte';
  import WizardTour from './slides/WizardTour.svelte';
  import WizardFinish from './slides/WizardFinish.svelte';
  import ToastContainer from '../common/ToastContainer.svelte';
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { ArrowRight, Globe } from 'lucide-svelte';
  interface Props {
    onLicenseAccepted: () => void;
    onDone: () => void;
  }
  let { onLicenseAccepted, onDone }: Props = $props();
  const t = $derived(i18n.t.wizard);
  const dotIndex = $derived(wizardStore.dotIndex());
  const total = WIZARD_DOT_STEPS.length;
  const canGoBack = $derived(wizardStore.step !== 'welcome' && wizardStore.step !== 'license');
  const reduceMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const slideX = $derived(wizardStore.dir * 48);
  let scrollEl: HTMLElement | null = $state(null);
  $effect(() => {
    const step = wizardStore.step;
    void step;
    const el = scrollEl;
    if (!el) return;
    requestAnimationFrame(() => el.scrollTo({ top: 0 }));
  });
  function skipAll() {
    onDone();
  }
  function toggleLanguage() {
    settingsStore.setProgramLanguage(
      settingsStore.system.programLanguage === 'English' ? 'Russian' : 'English'
    );
  }
</script>
<div
  class="fixed inset-0 z-[200] bg-[var(--bg-base)] flex flex-col overflow-hidden select-none"
  role="dialog"
  aria-modal="true"
  aria-label={t.welcomeTitle}
>
  <button
    type="button"
    onclick={toggleLanguage}
    title={t.langToggle}
    aria-label={t.langToggle}
    class="absolute top-5 right-6 md:right-14 z-10 h-9 px-3 rounded-xl bg-white/[0.03] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] hover:border-[var(--glass-border-strong)] text-[11px] font-bold uppercase text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer flex items-center gap-1.5"
  >
    <Globe class="w-3.5 h-3.5 text-[var(--accent)]" />
    <span>{i18n.currentLanguage}</span>
  </button>
  <div class="flex items-center justify-center gap-1.5 pt-8 pb-2 shrink-0" aria-hidden="true">
    {#each WIZARD_DOT_STEPS as _, i}
      <span
        class="h-1.5 rounded-full transition-all duration-300 {i < dotIndex
          ? 'w-6 bg-[var(--accent)]/50'
          : i === dotIndex
            ? 'w-10 bg-[var(--accent)]'
            : 'w-1.5 bg-[var(--text-muted)]/30'}"
      ></span>
    {/each}
  </div>
  <div
    bind:this={scrollEl}
    class="flex-1 min-h-0 overflow-y-auto overflow-x-clip sow-scroll [scrollbar-gutter:stable]"
  >
    {#key wizardStore.step + wizardStore.tourIndex}
      <div
        in:fly={{ x: reduceMotion ? 0 : slideX, duration: reduceMotion ? 0 : 280, easing: cubicOut }}
        class="min-h-full w-full max-w-5xl mx-auto flex flex-col justify-center px-6 py-8 md:px-14 md:py-12"
      >
        {#if wizardStore.step === 'welcome'}
          <WizardWelcome />
          {:else if wizardStore.step === 'license'}
            <WizardLicense onAccepted={onLicenseAccepted} />
          {:else if wizardStore.step === 'backup'}
            <WizardBackup />
        {:else if wizardStore.step === 'method'}
          <WizardMethod />
        {:else if wizardStore.step === 'cloudList'}
          <WizardCloudList />
        {:else if wizardStore.step === 'cloudKey'}
          <WizardCloudKey />
        {:else if wizardStore.step === 'player2'}
          <WizardPlayer2 />
        {:else if wizardStore.step === 'local'}
          <WizardLocal onDone={onDone} />
        {:else if wizardStore.step === 'character'}
          <WizardCharacter />
        {:else if wizardStore.step === 'tour'}
          <WizardTour />
        {:else if wizardStore.step === 'finish'}
          <WizardFinish onDone={onDone} />
        {/if}
      </div>
    {/key}
  </div>
  <div class="flex flex-wrap items-center justify-between gap-2 px-6 md:px-14 py-5 shrink-0 max-w-5xl w-full mx-auto">
    <button
      type="button"
      onclick={() => wizardStore.back()}
      disabled={!canGoBack}
      class="h-11 px-5 rounded-xl text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] border border-transparent hover:border-[var(--glass-border)] transition-all cursor-pointer disabled:opacity-0 disabled:pointer-events-none"
    >
      {t.back}
    </button>
    <div class="flex flex-wrap items-center gap-2.5">
      {#if wizardStore.step !== 'finish' && wizardStore.step !== 'license' && wizardStore.step !== 'welcome'}
        <button
          type="button"
          onclick={skipAll}
          class="h-11 px-4 rounded-xl text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors cursor-pointer"
        >
          {t.skipAll}
        </button>
      {/if}
      {#if wizardStore.footerPrimary}
        <button
          type="button"
          onclick={() => wizardStore.footerPrimary?.run()}
          disabled={wizardStore.footerPrimary.disabled}
          class="h-11 px-7 rounded-xl glass-button-primary text-sm font-bold tracking-wide cursor-pointer inline-flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {wizardStore.footerPrimary.label}
          <ArrowRight class="w-4 h-4" />
        </button>
      {/if}
    </div>
  </div>
  <ToastContainer />
</div>