<script lang="ts">
  import SowSelect from '../ui/SowSelect.svelte';
  import SettingsHero from './ui/SettingsHero.svelte';
  import SettingsCard from './ui/SettingsCard.svelte';
  import SettingsSectionHeader from './ui/SettingsSectionHeader.svelte';
  import SettingsRow from './ui/SettingsRow.svelte';
  import ProviderConnectionFields from '../ui/ProviderConnectionFields.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import {
    Cloud,
    ChevronDown,
    ChevronUp,
    Info
  } from 'lucide-svelte';
  let showAllModelFields = $state(false);
  const providerOptions = [
    'Mistral AI',
    'Open AI',
    'OpenRouter',
    'Anthropic',
    'Google Gemini',
    'DeepSeek',
    'Grok',
    'Qwen',
    'Z.AI',
    'Local LLM',
    'Player2'
  ] as const;
  const activeProviderName = $derived(settingsStore.apiProviders.activeProvider);
  async function handleProviderChange(provider: typeof providerOptions[number]) {
    settingsStore.setActiveProvider(provider);
    sow_toast(
      i18n.t.settings.api.toast.providerChanged.replace('{provider}', provider),
      i18n.t.settings.api.hero.title,
      'info',
      1500
    );
  }
</script>
<div class="flex flex-col gap-6 select-none font-['Inter_Tight',sans-serif] min-w-0">
  <SettingsHero
    icon={Cloud}
    iconClass="text-amber-300"
    accent="amber"
    title={i18n.t.settings.api.hero.title}
    description={i18n.t.settings.api.hero.description}
  />
  <SettingsCard>
    <SettingsSectionHeader
      icon={Cloud}
      title={i18n.t.settings.api.provider.title}
    />
    <SettingsRow forId="settings-conversation-method">
      {#snippet label()}{i18n.t.settings.api.provider.methodLabel}{/snippet}
      {#snippet control()}
        <SowSelect
          value={settingsStore.apiProviders.activeProvider}
          options={providerOptions.map(p => ({ value: p, label: p }))}
          onChange={(v) => handleProviderChange(v as any)}
        />
      {/snippet}
    </SettingsRow>
  </SettingsCard>
  <div class="bg-gradient-to-r from-[var(--accent-soft)] via-[var(--accent-soft)] to-transparent border border-white/[0.08] rounded-2xl p-4 text-xs shadow-inner min-w-0 flex flex-col gap-2.5">
    <div class="flex items-center gap-2.5 text-[var(--accent)] font-semibold text-xs">
      <Info class="w-4 h-4 shrink-0" />
      <span>{i18n.t.settings.api.customNotice.title}</span>
    </div>
    <p class="text-white/70 leading-relaxed">
      {i18n.t.settings.api.customNotice.description}
    </p>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1">
      <div class="bg-black/30 border border-white/10 rounded-xl p-2.5 flex items-start gap-2 text-white/80">
        <span class="w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-mono text-[11px] font-bold flex items-center justify-center shrink-0">1</span>
        <span class="text-[11px] leading-snug">{i18n.t.settings.api.customNotice.step1}</span>
      </div>
      <div class="bg-black/30 border border-white/10 rounded-xl p-2.5 flex items-start gap-2 text-white/80">
        <span class="w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-mono text-[11px] font-bold flex items-center justify-center shrink-0">2</span>
        <span class="text-[11px] leading-snug">{i18n.t.settings.api.customNotice.step2}</span>
      </div>
      <div class="bg-black/30 border border-white/10 rounded-xl p-2.5 flex items-start gap-2 text-white/80">
        <span class="w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-mono text-[11px] font-bold flex items-center justify-center shrink-0">3</span>
        <span class="text-[11px] leading-snug">{i18n.t.settings.api.customNotice.step3}</span>
      </div>
    </div>
    <p class="text-white/40 text-[11px] italic pt-0.5">
      💡 {i18n.t.settings.api.customNotice.hint}
    </p>
  </div>
  <SettingsCard>
    <ProviderConnectionFields provider={activeProviderName} />
    <div class="pt-2 border-t border-white/10 min-w-0">
      <button
        type="button"
        onclick={() => showAllModelFields = !showAllModelFields}
        class="w-full py-2 flex items-center justify-between gap-2 text-xs font-semibold text-white/60 hover:text-white transition-colors cursor-pointer select-none min-w-0"
      >
        <span class="flex items-center gap-2 min-w-0">
          <span class="truncate">{i18n.t.settings.api.presets.toggle}</span>
        </span>
        <span class="text-white/40 shrink-0">
          {#if showAllModelFields}
            <ChevronUp class="w-4 h-4" />
          {:else}
            <ChevronDown class="w-4 h-4" />
          {/if}
        </span>
      </button>
      {#if showAllModelFields}
        <div class="flex flex-col gap-3.5 pt-3 animate-in fade-in duration-150 min-w-0">
          <SettingsRow forId="all-openai-model">
            {#snippet label()}{i18n.t.settings.api.model.openai}{/snippet}
            {#snippet control()}
              <input
                id="all-openai-model"
                type="text"
                value={settingsStore.apiProviders.models.openai}
                oninput={(e) => settingsStore.setModel('openai', e.currentTarget.value)}
                placeholder="gpt-6-astra"
                class="w-full h-9 px-3 rounded-xl bg-[rgba(15,15,18,0.5)] text-[#e0e0e0] border border-white/10 text-xs outline-none focus:border-[var(--accent)]"
              />
            {/snippet}
          </SettingsRow>
          <SettingsRow forId="all-mistral-model">
            {#snippet label()}{i18n.t.settings.api.model.mistral}{/snippet}
            {#snippet control()}
              <input
                id="all-mistral-model"
                type="text"
                value={settingsStore.apiProviders.models.mistral}
                oninput={(e) => settingsStore.setModel('mistral', e.currentTarget.value)}
                placeholder="mistral-medium-latest"
                class="w-full h-9 px-3 rounded-xl bg-[rgba(15,15,18,0.5)] text-[#e0e0e0] border border-white/10 text-xs outline-none focus:border-[var(--accent)]"
              />
            {/snippet}
          </SettingsRow>
          <SettingsRow forId="all-claude-model">
            {#snippet label()}{i18n.t.settings.api.model.claude}{/snippet}
            {#snippet control()}
              <input
                id="all-claude-model"
                type="text"
                value={settingsStore.apiProviders.models.anthropic}
                oninput={(e) => settingsStore.setModel('anthropic', e.currentTarget.value)}
                placeholder="claude-sonnet-5-5"
                class="w-full h-9 px-3 rounded-xl bg-[rgba(15,15,18,0.5)] text-[#e0e0e0] border border-white/10 text-xs outline-none focus:border-[var(--accent)]"
              />
            {/snippet}
          </SettingsRow>
          <SettingsRow forId="all-gemini-model">
            {#snippet label()}{i18n.t.settings.api.model.gemini}{/snippet}
            {#snippet control()}
              <input
                id="all-gemini-model"
                type="text"
                value={settingsStore.apiProviders.models.gemini}
                oninput={(e) => settingsStore.setModel('gemini', e.currentTarget.value)}
                placeholder="gemini-3.8-flash"
                class="w-full h-9 px-3 rounded-xl bg-[rgba(15,15,18,0.5)] text-[#e0e0e0] border border-white/10 text-xs outline-none focus:border-[var(--accent)]"
              />
            {/snippet}
          </SettingsRow>
          <SettingsRow forId="all-deepseek-model">
            {#snippet label()}{i18n.t.settings.api.model.deepseek}{/snippet}
            {#snippet control()}
              <input
                id="all-deepseek-model"
                type="text"
                value={settingsStore.apiProviders.models.deepseek}
                oninput={(e) => settingsStore.setModel('deepseek', e.currentTarget.value)}
                placeholder="deepseek-v4-pro"
                class="w-full h-9 px-3 rounded-xl bg-[rgba(15,15,18,0.5)] text-[#e0e0e0] border border-white/10 text-xs outline-none focus:border-[var(--accent)]"
              />
            {/snippet}
          </SettingsRow>
          <SettingsRow forId="all-grok-model">
            {#snippet label()}{i18n.t.settings.api.model.grok}{/snippet}
            {#snippet control()}
              <input
                id="all-grok-model"
                type="text"
                value={settingsStore.apiProviders.models.grok}
                oninput={(e) => settingsStore.setModel('grok', e.currentTarget.value)}
                placeholder="grok-4.7"
                class="w-full h-9 px-3 rounded-xl bg-[rgba(15,15,18,0.5)] text-[#e0e0e0] border border-white/10 text-xs outline-none focus:border-[var(--accent)]"
              />
            {/snippet}
          </SettingsRow>
          <SettingsRow forId="all-qwen-model">
            {#snippet label()}{i18n.t.settings.api.model.qwen}{/snippet}
            {#snippet control()}
              <input
                id="all-qwen-model"
                type="text"
                value={settingsStore.apiProviders.models.qwen}
                oninput={(e) => settingsStore.setModel('qwen', e.currentTarget.value)}
                placeholder="qwen3.8-max"
                class="w-full h-9 px-3 rounded-xl bg-[rgba(15,15,18,0.5)] text-[#e0e0e0] border border-white/10 text-xs outline-none focus:border-[var(--accent)]"
              />
            {/snippet}
          </SettingsRow>
          <SettingsRow forId="all-zai-model">
            {#snippet label()}{i18n.t.settings.api.model.zai}{/snippet}
            {#snippet control()}
              <input
                id="all-zai-model"
                type="text"
                value={settingsStore.apiProviders.models.zai}
                oninput={(e) => settingsStore.setModel('zai', e.currentTarget.value)}
                placeholder="glm-5.3"
                class="w-full h-9 px-3 rounded-xl bg-[rgba(15,15,18,0.5)] text-[#e0e0e0] border border-white/10 text-xs outline-none focus:border-[var(--accent)]"
              />
            {/snippet}
          </SettingsRow>
          <SettingsRow forId="all-openrouter-model">
            {#snippet label()}{i18n.t.settings.api.openrouter.label}{/snippet}
            {#snippet control()}
              <input
                id="all-openrouter-model"
                type="text"
                value={settingsStore.apiProviders.models.openrouter}
                oninput={(e) => settingsStore.setOpenrouterModel(e.currentTarget.value)}
                placeholder="anthropic/claude-sonnet-5.5"
                class="w-full h-9 px-3 rounded-xl bg-[rgba(15,15,18,0.5)] text-[#e0e0e0] border border-white/10 text-xs outline-none focus:border-[var(--accent)]"
              />
            {/snippet}
          </SettingsRow>
        </div>
      {/if}
    </div>
  </SettingsCard>
</div>