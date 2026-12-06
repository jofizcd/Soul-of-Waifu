<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { normalizeProviderName } from '../../api/chat-client';
  import { getProviderMeta, LLM_PROVIDERS } from '../../utils/providers';
  import { i18n } from '../../i18n/translations.svelte';
  const payload = $derived(dialogStore.activeModal.data || {});
  const charId: string = $derived(payload.charId || payload.charName || '');
  const isOpen = $derived(dialogStore.activeModal.type === 'provider_picker');
  const item = $derived(
    charactersStore.characters.find((c) => c.id === charId || c.name === charId) ||
      chatStore.characters.find((c) => c.id === charId || c.name === charId) ||
      null
  );
  const charName = $derived((item as any)?.name || (item as any)?.id || charId);
  const pendingImport = $derived<((provider: string) => void | Promise<void>) | null>(
    typeof payload?.pendingImport === 'function' ? payload.pendingImport : null
  );
  const onSelect = $derived<((provider: string) => void) | null>(
    typeof payload?.onSelect === 'function' ? payload.onSelect : null
  );
  const currentProviderOverride = $derived(
    typeof payload?.currentProvider === 'string' ? normalizeProviderName(payload.currentProvider) : null
  );
  const currentProvider = $derived(
    onSelect
      ? (currentProviderOverride ?? 'Local LLM')
      : pendingImport ? null : (normalizeProviderName((item as any)?.provider) ?? 'Local LLM')
  );
  const t = $derived(i18n.t.modalProviderPicker);
  let choosing = $state(false);
  function close() {
    dialogStore.closeModal();
  }
  async function choose(provider: string) {
    const clean = normalizeProviderName(provider) ?? 'Local LLM';
    const selectAction = onSelect;
    if (selectAction) {
      close();
      try {
        selectAction(clean);
      } catch (err) {
        console.warn('Provider selection callback failed:', err);
      }
      return;
    }
    const importAction = pendingImport;
    if (importAction) {
      if (choosing) return;
      choosing = true;
      close();
      try {
        await importAction(clean);
      } catch (err) {
        console.warn('Pending import after provider selection failed:', err);
      } finally {
        choosing = false;
      }
      return;
    }
    if (!charName) return;
    try {
      await charactersStore.setConversationMethod(charName, clean);
      const chatItem = chatStore.characters.find((c) => c.id === charName || c.name === charName);
      if (chatItem) chatItem.provider = clean;
      const hubItem = charactersStore.characters.find((c) => c.id === charName || c.name === charName);
      if (hubItem) hubItem.provider = clean;
      sow_toast(
        i18n.t.modalCharacterDetail.toasts.providerChanged.replace('{name}', charName).replace('{provider}', clean),
        t.title,
        'success',
        2000
      );
      close();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sow_toast(
        i18n.t.modalCharacterDetail.toasts.providerChangeFailed.replace('{error}', msg),
        t.title,
        'error',
        4000
      );
    }
  }
</script>
{#if isOpen && (item || pendingImport || onSelect)}
  <SowModal title={t.title} maxWidth="max-w-xl" onclose={close}>
    <p class="text-xs text-[var(--text-muted)] -mt-1 leading-snug">{t.subtitle}</p>
    <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-4">
      {#each LLM_PROVIDERS as prov (prov.id)}
        {@const meta = getProviderMeta(prov.id)}
        {@const selected = currentProvider === prov.id}
        <button
          type="button"
          onclick={() => choose(prov.id)}
          aria-pressed={selected}
          aria-label={t.selectAria.replace('{provider}', meta.label)}
          class="relative flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer
                 {selected
                   ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_0_0_1px_var(--accent-glow)]'
                   : 'border-white/10 bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.05]'}"
        >
          <img
            src={meta.icon}
            alt={meta.label}
            class="w-6 h-6 object-contain shrink-0 drop-shadow-sm rounded-md"
            onerror={(e) => {
              (e.currentTarget as HTMLImageElement).src = '/icons/local_llm.png';
            }}
          />
          <span class="min-w-0 flex-1">
            <span class="block text-xs font-bold truncate leading-tight {selected ? 'text-[var(--accent-bright)]' : 'text-white'}">
              {prov.label}
            </span>
          </span>
        </button>
      {/each}
    </div>
  </SowModal>
{/if}
