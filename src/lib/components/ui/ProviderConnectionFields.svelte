<script lang="ts">
  import SowSelect from './SowSelect.svelte';
  import SettingsRow from '../settings/ui/SettingsRow.svelte';
  import SettingsSectionHeader from '../settings/ui/SettingsSectionHeader.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { tooltip } from '../../utils/tooltip';
  import {
    fetchProviderModels,
    getCachedModels,
    type ModelOption
  } from '../../api/models-fetcher';
  import {
    Eye,
    EyeOff,
    RefreshCw,
    Globe,
    Key,
    Sliders,
    Edit3,
    ListFilter
  } from 'lucide-svelte';
  interface Props {
    provider: string;
    compact?: boolean;
    spacious?: boolean;
  }
  let { provider, compact = false, spacious = false }: Props = $props();
  const isOnDeviceProvider = $derived(provider === 'Local LLM' || provider === 'Player2');
  let showApiKey = $state(false);
  let modelsByProvider = $state<Record<string, ModelOption[]>>({});
  let isFetchingModels = $state(false);
  let customInputMode = $state<Record<string, boolean>>({});
  function getProviderModelKey(p: string): keyof typeof settingsStore.apiProviders.models {
    switch (p) {
      case 'Open AI': return 'openai';
      case 'Mistral AI': return 'mistral';
      case 'Anthropic': return 'anthropic';
      case 'Google Gemini': return 'gemini';
      case 'DeepSeek': return 'deepseek';
      case 'Grok': return 'grok';
      case 'Qwen': return 'qwen';
      case 'Z.AI': return 'zai';
      case 'OpenRouter': return 'openrouter';
      case 'Local LLM':
      case 'Player2': return 'openai';
      default: return 'openai';
    }
  }
  function getModelLabel(p: string): string {
    switch (p) {
      case 'Open AI': return i18n.t.settings.api.model.openai;
      case 'Mistral AI': return i18n.t.settings.api.model.mistral;
      case 'Anthropic': return i18n.t.settings.api.model.claude;
      case 'Google Gemini': return i18n.t.settings.api.model.gemini;
      case 'DeepSeek': return i18n.t.settings.api.model.deepseek;
      case 'Grok': return i18n.t.settings.api.model.grok;
      case 'Qwen': return i18n.t.settings.api.model.qwen;
      case 'Z.AI': return i18n.t.settings.api.model.zai;
      case 'OpenRouter': return i18n.t.settings.api.openrouter.label;
      case 'Local LLM': return 'Local LLM';
      case 'Player2': return 'Player2';
      default: return 'Model';
    }
  }
  function getModelTooltip(p: string): string {
    switch (p) {
      case 'Open AI': return i18n.t.settings.api.model.openaiTooltip;
      case 'Mistral AI': return i18n.t.settings.api.model.mistralTooltip;
      case 'Anthropic': return i18n.t.settings.api.model.claudeTooltip;
      case 'Google Gemini': return i18n.t.settings.api.model.geminiTooltip;
      default: return '';
    }
  }
  function getModelsForProvider(p: string): ModelOption[] {
    const cached = modelsByProvider[p];
    if (cached && cached.length > 0) return cached;
    return getCachedModels(p);
  }
  $effect(() => {
    if (provider && modelsByProvider[provider] === undefined) {
      modelsByProvider[provider] = getCachedModels(provider);
    }
  });
  async function handleFetchModels(p: string) {
    if (isFetchingModels) return;
    isFetchingModels = true;
    const apiKey = settingsStore.apiProviders.apiKeys[p] || '';
    const baseUrl = settingsStore.apiProviders.baseUrls[p] || '';
    try {
      const models = await fetchProviderModels(p, apiKey, baseUrl);
      modelsByProvider[p] = models;
      sow_toast(
        i18n.t.settings.api.modelsFetch.fetchedSuccess.replace('{count}', String(models.length)),
        p,
        'success',
        2500
      );
    } catch (err: any) {
      const reason = err instanceof Error ? err.message : String(err ?? 'unknown error');
      console.warn(`[ProviderConnectionFields] Fetch models failed for ${p}: ${reason}`);
      modelsByProvider[p] = getCachedModels(p);
      sow_toast(
        `${i18n.t.settings.api.modelsFetch.fetchFailed}: ${reason.slice(0, 220)}`,
        p,
        'warning',
        5000
      );
    } finally {
      isFetchingModels = false;
    }
  }
</script>

{#if spacious}
  {@const spaciousKey = getProviderModelKey(provider)}
  {@const spaciousCustom = !!customInputMode[provider]}
  {@const spaciousVal = settingsStore.apiProviders.models[spaciousKey] || ''}
  {@const spaciousModels = getModelsForProvider(provider)}
  {@const spaciousInList = spaciousModels.some(m => m.id === spaciousVal)}
  {@const spaciousOptions = spaciousInList
    ? spaciousModels.map(m => ({ value: m.id, label: m.name || m.id, sublabel: m.id !== m.name ? m.id : undefined }))
    : (spaciousVal ? [{ value: spaciousVal, label: `${spaciousVal} (Custom)`, sublabel: spaciousVal }, ...spaciousModels.map(m => ({ value: m.id, label: m.name || m.id, sublabel: m.id !== m.name ? m.id : undefined }))] : spaciousModels.map(m => ({ value: m.id, label: m.name || m.id, sublabel: m.id !== m.name ? m.id : undefined })))}
  <div class="flex flex-col gap-4 md:gap-5 min-w-0">
    {#if isOnDeviceProvider}
      <div class="rounded-3xl border border-[var(--glass-border)] bg-white/[0.02] p-5 md:p-6 flex items-start gap-4">
        <span class="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-bright)] flex items-center justify-center shrink-0">
          <Sliders class="w-5 h-5" />
        </span>
        <span class="min-w-0">
          <span class="block text-sm font-bold text-[var(--text-primary)]">{i18n.t.settings.api.onDevice.title}</span>
          <span class="mt-1 block text-xs leading-relaxed text-[var(--text-secondary)]">
            {provider === 'Local LLM' ? i18n.t.settings.api.onDevice.localDesc : i18n.t.settings.api.onDevice.player2Desc}
          </span>
        </span>
      </div>
    {:else}
      
      <section class="rounded-3xl border border-[var(--glass-border)] bg-white/[0.02] p-5 md:p-6 flex flex-col gap-4">
        <div class="flex items-start gap-3.5">
          <span class="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-bright)] flex items-center justify-center shrink-0">
            <Key class="w-5 h-5" />
          </span>
          <div class="min-w-0">
            <h3 class="text-sm font-bold text-[var(--text-primary)]">{i18n.t.wizard.keyLabel}</h3>
            <p class="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{i18n.t.wizard.keyHint}</p>
          </div>
        </div>
        <div class="relative w-full">
          <input
            id="wizard-api-token"
            type={showApiKey ? 'text' : 'password'}
            value={settingsStore.apiProviders.apiKeys[provider] || ''}
            oninput={(e) => settingsStore.setApiKey(provider, e.currentTarget.value)}
            placeholder={provider === 'Open AI' ? i18n.t.wizard.keyPlaceholderOptional : i18n.t.wizard.keyPlaceholder}
            autocomplete="off"
            spellcheck={false}
            class="w-full h-12 md:h-[52px] pl-4 pr-12 rounded-2xl bg-black/30 text-[var(--text-primary)] border border-white/10 outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]/40 transition-all text-sm font-mono placeholder:font-sans placeholder:text-[var(--text-muted)]"
          />
          <button
            type="button"
            onclick={() => (showApiKey = !showApiKey)}
            class="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl text-[var(--text-muted)] hover:text-[var(--accent-bright)] hover:bg-white/5 flex items-center justify-center cursor-pointer transition-colors"
            aria-label={showApiKey ? i18n.t.wizard.keyHide : i18n.t.wizard.keyShow}
            use:tooltip={{
              text: showApiKey ? i18n.t.wizard.keyHide : i18n.t.wizard.keyShow,
              position: 'left'
            }}
          >
            {#if showApiKey}
              <EyeOff class="w-4 h-4" />
            {:else}
              <Eye class="w-4 h-4" />
            {/if}
          </button>
        </div>
      </section>
      {#if provider === 'Open AI'}
        
        <section class="rounded-3xl border border-[var(--glass-border)] bg-white/[0.02] p-5 md:p-6 flex flex-col gap-4">
          <div class="flex items-start gap-3.5">
            <span class="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-bright)] flex items-center justify-center shrink-0">
              <Globe class="w-5 h-5" />
            </span>
            <div class="min-w-0">
              <h3 class="text-sm font-bold text-[var(--text-primary)]">{i18n.t.wizard.baseUrlLabel}</h3>
              <p class="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{i18n.t.wizard.baseUrlHint}</p>
            </div>
          </div>
          <input
            id="wizard-base-url"
            type="text"
            value={settingsStore.apiProviders.baseUrls[provider] || ''}
            oninput={(e) => settingsStore.setBaseUrl(provider, e.currentTarget.value)}
            placeholder={i18n.t.wizard.baseUrlPlaceholder}
            autocomplete="off"
            spellcheck={false}
            class="w-full h-12 md:h-[52px] px-4 rounded-2xl bg-black/30 text-[var(--text-primary)] border border-white/10 outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]/40 transition-all text-sm placeholder:text-[var(--text-muted)]"
          />
        </section>
      {/if}
      
      <section class="rounded-3xl border border-[var(--glass-border)] bg-white/[0.02] p-5 md:p-6 flex flex-col gap-4">
        <div class="flex items-start gap-3.5">
          <span class="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-bright)] flex items-center justify-center shrink-0">
            <Sliders class="w-5 h-5" />
          </span>
          <div class="min-w-0">
            <h3 class="text-sm font-bold text-[var(--text-primary)]">{i18n.t.wizard.modelLabel}</h3>
            <p class="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{i18n.t.wizard.modelHint}</p>
          </div>
        </div>
        {#if spaciousCustom}
          <input
            id="wizard-active-model"
            type="text"
            value={spaciousVal}
            oninput={(e) => {
              const val = e.currentTarget.value;
              settingsStore.setModel(spaciousKey, val);
              if (provider === 'OpenRouter') {
                settingsStore.setOpenrouterModel(val);
              }
            }}
            placeholder={i18n.t.settings.api.modelsFetch.customPlaceholder}
            autocomplete="off"
            spellcheck={false}
            class="w-full h-12 md:h-[52px] px-4 rounded-2xl bg-black/30 text-[var(--text-primary)] border border-white/10 outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]/40 transition-all text-sm placeholder:text-[var(--text-muted)]"
          />
        {:else}
          <SowSelect
            id="wizard-active-model"
            searchable={true}
            wrapOptions={true}
            value={spaciousVal}
            placeholder={i18n.t.settings.api.modelsFetch.selectPlaceholder}
            options={spaciousOptions}
            onChange={(v) => {
              settingsStore.setModel(spaciousKey, v);
              if (provider === 'OpenRouter') {
                settingsStore.setOpenrouterModel(v);
              }
            }}
          />
        {/if}
        <div class="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onclick={() => handleFetchModels(provider)}
            disabled={isFetchingModels}
            class="h-11 px-5 rounded-2xl bg-white/[0.04] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] hover:border-[var(--glass-border-strong)] text-xs font-semibold text-[var(--text-primary)] transition-all cursor-pointer inline-flex items-center gap-2 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw class="w-4 h-4 text-[var(--accent-bright)] {isFetchingModels ? 'animate-spin' : ''}" />
            {isFetchingModels ? i18n.t.wizard.modelRefreshing : i18n.t.wizard.modelRefresh}
          </button>
          <button
            type="button"
            onclick={() => {
              customInputMode[provider] = !customInputMode[provider];
            }}
            class="h-11 px-5 rounded-2xl bg-transparent hover:bg-white/[0.04] border border-[var(--glass-border)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer inline-flex items-center gap-2"
          >
            {#if spaciousCustom}
              <ListFilter class="w-4 h-4 text-[var(--accent-bright)]" />
              {i18n.t.wizard.modelList}
            {:else}
              <Edit3 class="w-4 h-4 text-[var(--accent-bright)]" />
              {i18n.t.wizard.modelCustom}
            {/if}
          </button>
        </div>
        {#if spaciousVal}
          <div class="rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/25 px-4 py-2.5 flex items-center gap-2 min-w-0">
            <span class="text-[11px] font-semibold text-[var(--text-secondary)] shrink-0">{i18n.t.wizard.modelCurrent}</span>
            <span class="font-mono text-xs text-[var(--accent-bright)] truncate">{spaciousVal}</span>
          </div>
        {/if}
      </section>
    {/if}
  </div>
{:else}
<SettingsSectionHeader
  icon={Key}
  title={i18n.t.settings.api.config.titleTemplate.replace('{provider}', provider)}
/>
  <div class="flex flex-col gap-6 md:gap-7 min-w-0 py-1">
    {#if isOnDeviceProvider}
      <div class="bg-white/5 border border-white/10 rounded-xl p-3.5 flex flex-col gap-1.5">
        <span class="text-xs font-semibold text-white/90">{i18n.t.settings.api.onDevice.title}</span>
        <p class="text-[11px] leading-relaxed text-white/60">
          {provider === 'Local LLM' ? i18n.t.settings.api.onDevice.localDesc : i18n.t.settings.api.onDevice.player2Desc}
        </p>
      </div>
    {:else}
      <SettingsRow
        forId="settings-api-token"
        tooltip={i18n.t.settings.api.token.tooltip.replace('{provider}', provider)}
      >
        {#snippet label()}
          <span class="truncate">{i18n.t.settings.api.token.label}</span>
        {/snippet}
        {#snippet control()}
          <div class="relative w-full min-w-0">
            <input
              id="settings-api-token"
              type={showApiKey ? 'text' : 'password'}
              value={settingsStore.apiProviders.apiKeys[provider] || ''}
              oninput={(e) => settingsStore.setApiKey(provider, e.currentTarget.value)}
              placeholder={provider === 'Open AI' ? i18n.t.settings.api.token.placeholderOptional : i18n.t.settings.api.token.placeholderDefault}
              class="w-full h-10 pl-3.5 pr-11 rounded-xl bg-[rgba(15,15,18,0.6)] text-[#e0e0e0] border border-white/15 outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent-glow)] transition-all text-xs font-medium font-mono placeholder:font-sans placeholder:text-white/25"
            />
            <button
              type="button"
              onclick={() => (showApiKey = !showApiKey)}
              class="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md text-white/40 hover:text-[var(--accent)] flex items-center justify-center cursor-pointer transition-colors"
              aria-label={showApiKey ? i18n.t.settings.api.token.hideAria : i18n.t.settings.api.token.showAria}
              use:tooltip={{
                text: showApiKey ? i18n.t.settings.api.token.hideKey : i18n.t.settings.api.token.showKey,
                position: 'left'
              }}
            >
              {#if showApiKey}
                <EyeOff class="w-3.5 h-3.5" />
              {:else}
                <Eye class="w-3.5 h-3.5" />
              {/if}
            </button>
          </div>
        {/snippet}
      </SettingsRow>
    {/if}
    {#if provider === 'Open AI'}
      <SettingsRow
        forId="settings-base-url"
        tooltip={i18n.t.settings.api.baseUrl.tooltip}
      >
        {#snippet label()}
          <span class="truncate">{i18n.t.settings.api.baseUrl.label}</span>
        {/snippet}
        {#snippet control()}
          <input
            id="settings-base-url"
            type="text"
            value={settingsStore.apiProviders.baseUrls[provider] || ''}
            oninput={(e) => settingsStore.setBaseUrl(provider, e.currentTarget.value)}
            placeholder={i18n.t.settings.api.baseUrl.placeholder}
            class="w-full h-10 px-3.5 rounded-xl bg-[rgba(15,15,18,0.6)] text-[#e0e0e0] border border-white/15 outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent-glow)] transition-all text-xs font-medium placeholder:text-white/25"
          />
        {/snippet}
      </SettingsRow>
    {/if}
    {#if !isOnDeviceProvider}
      <SettingsRow
        forId="settings-active-model"
        tooltip={getModelTooltip(provider)}
      >
        {#snippet label()}
          <span class="truncate">{getModelLabel(provider)}</span>
        {/snippet}
        {#snippet control()}
          {@const providerKey = getProviderModelKey(provider)}
          {@const isCustom = !!customInputMode[provider]}
          {@const currentVal = settingsStore.apiProviders.models[providerKey] || ''}
          {@const models = getModelsForProvider(provider)}
          {@const hasCurrentInList = models.some(m => m.id === currentVal)}
          {@const selectOptions = hasCurrentInList
            ? models.map(m => ({ value: m.id, label: m.name || m.id, sublabel: m.id !== m.name ? m.id : undefined }))
            : (currentVal ? [{ value: currentVal, label: `${currentVal} (Custom)`, sublabel: currentVal }, ...models.map(m => ({ value: m.id, label: m.name || m.id, sublabel: m.id !== m.name ? m.id : undefined }))] : models.map(m => ({ value: m.id, label: m.name || m.id, sublabel: m.id !== m.name ? m.id : undefined })))}
          <div class="flex flex-col gap-2.5 w-full min-w-0">
            <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 min-w-0">
              <div class="flex-1 min-w-0">
                {#if isCustom}
                  <input
                    id="settings-active-model"
                    type="text"
                    value={currentVal}
                    oninput={(e) => {
                      const val = e.currentTarget.value;
                      settingsStore.setModel(providerKey, val);
                      if (provider === 'OpenRouter') {
                        settingsStore.setOpenrouterModel(val);
                      }
                    }}
                    placeholder={i18n.t.settings.api.modelsFetch.customPlaceholder}
                    class="w-full h-10 px-3.5 rounded-xl bg-[rgba(15,15,18,0.6)] text-[#e0e0e0] border border-white/15 outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent-glow)] transition-all text-xs font-medium placeholder:text-white/25"
                  />
                {:else}
                  <SowSelect
                    id="settings-active-model"
                    searchable={true}
                    wrapOptions={true}
                    value={currentVal}
                    placeholder={i18n.t.settings.api.modelsFetch.selectPlaceholder}
                    options={selectOptions}
                    onChange={(v) => {
                      settingsStore.setModel(providerKey, v);
                      if (provider === 'OpenRouter') {
                        settingsStore.setOpenrouterModel(v);
                      }
                    }}
                  />
                {/if}
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onclick={() => handleFetchModels(provider)}
                  disabled={isFetchingModels}
                  class="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 hover:border-white/30 text-xs font-semibold text-white transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                  use:tooltip={{
                    text: i18n.t.settings.api.modelsFetch.fetchButton,
                    position: 'top'
                  }}
                >
                  <RefreshCw class="w-3.5 h-3.5 text-[var(--accent)] {isFetchingModels ? 'animate-spin' : ''}" />
                  <span class="hidden md:inline">{isFetchingModels ? i18n.t.settings.api.modelsFetch.fetching : i18n.t.settings.api.modelsFetch.fetchButton}</span>
                </button>
                <button
                  type="button"
                  onclick={() => {
                    customInputMode[provider] = !customInputMode[provider];
                  }}
                  class="h-10 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 text-xs font-medium text-white/80 hover:text-white transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                  use:tooltip={{
                    text: isCustom ? i18n.t.settings.api.modelsFetch.listToggle : i18n.t.settings.api.modelsFetch.customToggle,
                    position: 'top'
                  }}
                >
                  {#if isCustom}
                    <ListFilter class="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span class="hidden sm:inline">{i18n.t.settings.api.modelsFetch.listToggle}</span>
                  {:else}
                    <Edit3 class="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span class="hidden sm:inline">{i18n.t.settings.api.modelsFetch.customToggle}</span>
                  {/if}
                </button>
              </div>
            </div>
            {#if !compact}
              <div class="text-[11px] text-white/50 flex items-center gap-1.5 flex-wrap min-w-0">
                <span class="shrink-0">{i18n.t.settings.api.openrouter.activeModel}</span>
                <span class="font-mono text-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 rounded-md border border-[var(--accent-glow)] break-all">
                  {currentVal || '—'}
                </span>
              </div>
            {/if}
          </div>
        {/snippet}
      </SettingsRow>
    {/if}
  </div>
{/if}
