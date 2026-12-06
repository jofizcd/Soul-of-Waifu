<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import SettingsCard from './ui/SettingsCard.svelte';
  import SettingsSectionHeader from './ui/SettingsSectionHeader.svelte';
  import SttModelManager from '../voice/SttModelManager.svelte';
  import { Mic } from 'lucide-svelte';
</script>
<SettingsCard>
  <SettingsSectionHeader
    icon={Mic}
    title={i18n.t.settings.system.stt.card}
    description={i18n.t.settings.sections.system.stt}
  />
  <SttModelManager />
</SettingsCard>
