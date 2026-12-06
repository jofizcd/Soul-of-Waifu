<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import SowModal from '../common/SowModal.svelte';
  import DangerClocksHUD from './DangerClocksHUD.svelte';
  import StageClockModal from './StageClockModal.svelte';
  import type { DangerClock } from '../../stores/stage.svelte';
  interface Props {
    onclose?: () => void;
  }
  let { onclose }: Props = $props();
  let selectedClock = $state<DangerClock | null>(null);
</script>
<SowModal title={i18n.t.stage.dangerClocks} maxWidth="max-w-2xl" {onclose}>
  <div class="max-h-[62vh] overflow-y-auto sow-scroll pr-1">
    <DangerClocksHUD onopenclock={(c) => (selectedClock = c)} />
  </div>
</SowModal>
{#if selectedClock}
  <StageClockModal clock={selectedClock} onclose={() => (selectedClock = null)} />
{/if}
