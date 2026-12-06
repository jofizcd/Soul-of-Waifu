<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { stageStore } from '../../stores/stage.svelte';
  import StageLobby from '../stage/StageLobby.svelte';
  import StageEditor from '../stage/StageEditor.svelte';
  import StageSession from '../stage/StageSession.svelte';
  onMount(() => {
    if (stageStore.session && stageStore.autoPlayCount > 0) {
      stageStore.resumeAutoPlay();
    }
  });
  onDestroy(() => {
    stageStore.pauseAutoPlay();
  });
</script>
<div class="h-full w-full overflow-hidden">
  {#if stageStore.viewMode === 'lobby'}
    <StageLobby />
  {:else if stageStore.viewMode === 'editor'}
    <StageEditor />
  {:else if stageStore.viewMode === 'session'}
    <StageSession />
  {/if}
</div>
