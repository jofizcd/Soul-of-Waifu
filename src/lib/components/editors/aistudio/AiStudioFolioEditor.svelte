<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { aiStudioStore } from '../../../aistudio/store.svelte';
  import AiStudioDesk from './AiStudioDesk.svelte';
  import AiStudioWorkspace from './AiStudioWorkspace.svelte';
  import type { StudioMarginTab, StudioPhase } from '../../../aistudio/types';

  let {
    onBack,
    onOpenCharacterEditor,
    onOpenLorebooksEditor,
  }: {
    onBack?: () => void;
    onOpenCharacterEditor?: (name: string) => void;
    onOpenLorebooksEditor?: (name: string) => void;
  } = $props();

  onMount(() => {
    void aiStudioStore.init();
  });

  onDestroy(() => {
    void aiStudioStore.flush();
  });

  function back(): void {
    if (aiStudioStore.active) {
      aiStudioStore.close();
      return;
    }
    onBack?.();
  }

  function setPhase(phase: StudioPhase): void {
    aiStudioStore.setPhase(phase);
  }

  function setMarginTab(tab: StudioMarginTab): void {
    aiStudioStore.setMarginTab(tab);
  }

  function touch(): void {
    aiStudioStore.touch();
  }
</script>

<div class="rp-studio">
  {#if aiStudioStore.active}
    <AiStudioWorkspace
      draft={aiStudioStore.active}
      saveState={aiStudioStore.saveState}
      phase={aiStudioStore.phase}
      marginTab={aiStudioStore.marginTab}
      onBack={back}
      onPhaseChange={setPhase}
      onMarginTab={setMarginTab}
      onChange={touch}
      {onOpenCharacterEditor}
      {onOpenLorebooksEditor}
    />
  {:else}
    <AiStudioDesk onBack={back} />
  {/if}
</div>

<style>
  .rp-studio {
    height: 100%;
    min-height: 0;
    width: 100%;
    overflow: hidden;
    background: var(--bg-primary);
    color: var(--text-primary);
    font-family: var(--font-ui);
  }

  .rp-studio :global(*) {
    box-sizing: border-box;
  }

  .rp-studio :global(button),
  .rp-studio :global(input),
  .rp-studio :global(textarea) {
    font-family: var(--font-ui);
  }
</style>
