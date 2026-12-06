<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import SowModal from '../common/SowModal.svelte';
  import StageMapHUD from './StageMapHUD.svelte';
  interface Props {
    onclose?: () => void;
  }
  let { onclose }: Props = $props();
</script>
<SowModal title={i18n.t.stage.mapTitle} maxWidth="max-w-4xl" {onclose}>
  <div class="min-h-0">
    <StageMapHUD />
  </div>
</SowModal>
