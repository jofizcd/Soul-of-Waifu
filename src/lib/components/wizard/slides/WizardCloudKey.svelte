<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { wizardStore } from '../../../stores/wizard.svelte';
  import { settingsStore } from '../../../stores/settings.svelte';
  import { openInBrowser } from '../../../ipc';
  import { getProviderMeta } from '../../../utils/providers';
  import ProviderConnectionFields from '../../ui/ProviderConnectionFields.svelte';
  import { ExternalLink } from 'lucide-svelte';
  const t = $derived(i18n.t.wizard);
  const provider = $derived(wizardStore.cloudProvider);
  const meta = $derived(provider ? getProviderMeta(provider) : null);
  const KEY_URLS: Record<string, string> = {
    'Google Gemini': 'https://aistudio.google.com/apikey',
    'Open AI': 'https://platform.openai.com/api-keys',
    OpenRouter: 'https://openrouter.ai/keys',
    Anthropic: 'https://console.anthropic.com/',
    DeepSeek: 'https://platform.deepseek.com/api_keys',
    Grok: 'https://console.x.ai/',
    Qwen: 'https://bailian.console.aliyun.com/',
    'Z.AI': 'https://open.bigmodel.cn/',
    'Mistral AI': 'https://console.mistral.ai/api-keys',
  };
  const keyUrl = $derived(KEY_URLS[provider] ?? '');
  function saveAndContinue() {
    try {
      if (provider && settingsStore.apiProviders.activeProvider !== provider) {
        settingsStore.setActiveProvider(provider as any);
      }
    } catch {}
    wizardStore.next();
  }
  $effect(() => {
    wizardStore.setFooterAction({
      label: t.keySave,
      disabled: !provider,
      run: saveAndContinue,
    });
  });
</script>
<div class="flex flex-col gap-6 max-w-2xl mx-auto w-full">
  <div class="flex items-center gap-4">
    {#if meta}
      <span class="w-14 h-14 rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-2 shadow-lg shrink-0">
        <img src={meta.icon} alt="" draggable="false" class="w-full h-full rounded-xl object-contain" />
      </span>
    {/if}
    <div class="min-w-0 text-left">
      <h2 class="text-xl md:text-2xl font-black tracking-tight text-[var(--text-primary)] leading-tight">
        {t.keyTitle.replace('{provider}', provider || '…')}
      </h2>
      {#if keyUrl}
        <button
          type="button"
          onclick={() => void openInBrowser(keyUrl)}
          class="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-bright)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          {t.keyWhere} <ExternalLink class="w-3.5 h-3.5" />
        </button>
      {/if}
    </div>
  </div>
  {#if provider}
    <ProviderConnectionFields {provider} compact={true} spacious={true} />
  {/if}
</div>
