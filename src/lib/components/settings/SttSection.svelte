<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import SettingsCard from './ui/SettingsCard.svelte';
  import SettingsSectionHeader from './ui/SettingsSectionHeader.svelte';
  import SttModelManager from '../voice/SttModelManager.svelte';
  import { Mic, AudioWaveform } from 'lucide-svelte';
  import { onMount } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { isTauri } from '../../ipc';
  import { settingsStore } from '../../stores/settings.svelte';
  import SettingsRow from './ui/SettingsRow.svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import SowSwitch from '../ui/SowSwitch.svelte';

  const config = $derived(settingsStore.system.voiceConfig);
  const keys = ['tts','stt','rvc'] as const;
  let info = $state<{providers:string[];error?:string}>();
  let error = $state('');
  async function refresh() {
    try { info = await invoke('voice_devices'); }
    catch (e) { error=String(e); }
  }
  onMount(()=>{ if (isTauri()) void refresh(); });
  async function save(){
    settingsStore.saveSystem();
    try { await invoke('voice_configure',{options:config});await refresh(); }
    catch(e){error=String(e);}
  }
</script>
<SettingsCard>
  <SettingsSectionHeader
    icon={Mic}
    title={i18n.t.settings.system.stt.card}
    description={i18n.t.settings.sections.system.stt}
  />
  <SttModelManager />
</SettingsCard>
{#if isTauri() && config}
  <SettingsCard>
    <SettingsSectionHeader icon={AudioWaveform}
      title={i18n.t.voiceTools.conversations}
      description={i18n.t.voiceTools.shared} />
    <SettingsRow>
      {#snippet label()}{i18n.t.voiceTools.autoPause}{/snippet}
      {#snippet control()}<SowSelect bind:value={config.silence} onchange={save} options={[
        {value:450,label:i18n.t.voiceTools.fast},
        {value:800,label:i18n.t.voiceTools.normal},
        {value:1200,label:i18n.t.voiceTools.longPauses}]} />{/snippet}
    </SettingsRow>
    <SettingsRow>
      {#snippet label()}{i18n.t.voiceTools.allowInterruptions}{/snippet}
      {#snippet control()}<SowSwitch ariaLabel={i18n.t.voiceTools.interruptions} bind:checked={config.interrupt} onchange={save}/>{/snippet}
    </SettingsRow>
    <SettingsRow>
      {#snippet label()}{i18n.t.voiceTools.streaming}{/snippet}
      {#snippet control()}<SowSwitch ariaLabel="PCM" bind:checked={config.native} onchange={save}/>{/snippet}
    </SettingsRow>
    {#each keys as key}
      <SettingsRow>
        {#snippet label()}{key.toUpperCase()} · {i18n.t.voiceTools.device}{/snippet}
        {#snippet control()}
          <SowSelect bind:value={config[key]} onchange={save} options={[
            {value:'auto',label:i18n.t.voiceTools.cpuDefault},
            ...(info?.providers || ['cpu']).map(value=>({value,label:value.toUpperCase()}))]}/>
        {/snippet}
      </SettingsRow>
    {/each}
    <SettingsRow>
      {#snippet label()}{i18n.t.voiceTools.threads}{/snippet}
      {#snippet control()}<SowSelect bind:value={config.threads} options={[1,2,4,8].map(value=>({value,label:String(value)}))} onchange={save}/>{/snippet}
    </SettingsRow>
    {#if error || info?.error}<p class="text-xs text-amber-300">{error || info?.error}</p>{/if}
  </SettingsCard>
{/if}
