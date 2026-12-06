<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import SowModal from '../common/SowModal.svelte';
  import AbilitiesHUD from './AbilitiesHUD.svelte';
  interface Props {
    onclose?: () => void;
  }
  let { onclose }: Props = $props();
</script>
<SowModal title={i18n.t.stage.abilitiesTitle} maxWidth="max-w-4xl" {onclose}>
  <div class="h-[62vh] min-h-0">
    <AbilitiesHUD embedded={true} hideTitle={true} />
  </div>
</SowModal>
