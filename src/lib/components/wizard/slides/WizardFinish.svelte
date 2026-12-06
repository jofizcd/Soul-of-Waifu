<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { wizardStore } from '../../../stores/wizard.svelte';
  interface Props {
    onDone: () => void;
  }
  let { onDone }: Props = $props();
  const t = $derived(i18n.t.wizard);
  $effect(() => {
    wizardStore.setFooterAction({ label: t.finishCta, run: onDone });
  });
</script>
<div class="flex flex-col items-center text-center gap-4 max-w-xl mx-auto">
  <h2 class="text-xl md:text-2xl font-black tracking-tight text-[var(--text-primary)]">{t.finishTitle}</h2>
  <p class="text-sm text-[var(--text-secondary)] leading-relaxed">{t.finishBody}</p>
</div>