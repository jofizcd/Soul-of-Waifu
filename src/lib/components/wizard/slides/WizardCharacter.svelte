<script lang="ts">
  import { onMount } from 'svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { FOLDER_ALL } from '../../../i18n/chat-folders';
  import { wizardStore } from '../../../stores/wizard.svelte';
  import { chatStore } from '../../../stores/chat.svelte';
  import { charactersStore } from '../../../stores/characters.svelte';
  import { settingsStore } from '../../../stores/settings.svelte';
  import { sow_toast } from '../../../stores/toast.svelte';
  import {
    getSoulRegistry,
    downloadGatewayBytes,
  } from '../../../ipc';
  import type { SoulRegistryEntry } from '../../../types/contracts';
  import { parsePngChunks } from '../../../cards';
  import CharacterCard, { type CharacterCardData } from '../../hub/CharacterCard.svelte';
  import { Loader2 } from 'lucide-svelte';
  const t = $derived(i18n.t.wizard);
  let entries = $state<SoulRegistryEntry[]>([]);
  let covers = $state<Record<string, string>>({});
  let loading = $state(true);
  let offline = $state(false);
  let busyName = $state<string | null>(null);
  $effect(() => {
    wizardStore.setFooterAction({ label: t.continue, run: () => wizardStore.next() });
  });
  const cards = $derived<CharacterCardData[]>(
    entries.map((e) => ({
      id: e.name,
      name: e.name,
      description: e.author + (e.description ? ` · ${e.description}` : ''),
      avatarUrl: covers[e.download_url],
      folder: FOLDER_ALL,
      apiProvider: settingsStore.apiProviders.activeProvider,
      isFavorite: false,
    }))
  );

  function bytesToDataUrl(bytes: Uint8Array): string {
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) binary += String.fromCharCode(bytes[i]);
    return `data:image/png;base64,${btoa(binary)}`;
  }

  function isPng(bytes: Uint8Array): boolean {
    return (
      bytes.length >= 8 &&
      bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71
    );
  }

  onMount(() => {
    void (async () => {
      try {
        const res = await getSoulRegistry(false);
        const seen = new Set<string>();
        entries = (res.characters || []).filter((c) => {
          if (!c?.name || !c?.download_url || seen.has(c.download_url)) return false;
          seen.add(c.download_url);
          return true;
        });
        void Promise.allSettled(
          entries.map(async (e) => {
            try {
              const bytes = await downloadGatewayBytes(e.download_url);
              if (isPng(bytes)) covers[e.download_url] = bytesToDataUrl(bytes);
            } catch {}
          })
        ).then(() => {
          covers = { ...covers };
        });
      } catch {
        offline = true;
      } finally {
        loading = false;
      }
    })();
  });

  async function pickGateway(card: CharacterCardData) {
    const entry = entries.find((e) => e.name === card.id);
    if (!entry || busyName) return;
    busyName = entry.name;

    void (async () => {
      try {
        const bytes = await downloadGatewayBytes(entry.download_url);
        if (!isPng(bytes)) throw new Error('IMPORT_URL_NOT_CARD');
        const parsed = parsePngChunks(bytes.buffer as ArrayBuffer);
        const charName = parsed.data?.name || (parsed as any)?.name || entry.name;
        const finalName = await charactersStore.importParsedCard(
          parsed,
          bytesToDataUrl(bytes),
          charName
        );
        chatStore.characters = charactersStore.characters;
        try {
          await charactersStore.setConversationMethod(
            finalName,
            settingsStore.apiProviders.activeProvider
          );
        } catch {}
        try {
          await chatStore.openCharacterChat(finalName);
        } catch {}
        sow_toast(
          i18n.t.gateway.soulToastDone.replace('{name}', finalName),
          'Soul Gateway',
          'success'
        );
      } catch (err) {
        console.error('Wizard card import error:', err);
        sow_toast(`${i18n.t.gateway.soulToastFail}: ${err}`, 'Soul Gateway', 'error');
      } finally {
        if (busyName === entry.name) busyName = null;
      }
    })();
    wizardStore.next();
  }
</script>

<div class="flex flex-col items-center gap-6 max-w-4xl mx-auto w-full">
  <div class="text-center">
    <h2 class="text-2xl md:text-3xl font-black tracking-tight text-[var(--text-primary)]">{t.characterTitle}</h2>
    <p class="mt-3 text-sm md:text-[15px] text-[var(--text-secondary)] leading-relaxed">{t.characterSubtitle}</p>
  </div>

  {#if loading}
    <div class="flex items-center gap-2 text-sm text-[var(--text-muted)] py-10">
      <Loader2 class="w-5 h-5 animate-spin" />
    </div>
  {:else}
    {#if offline}
      <p class="text-xs text-[var(--text-muted)] leading-relaxed max-w-md text-center">{t.characterOffline}</p>
    {:else if cards.length > 0}
      <div class="w-full grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3 justify-items-start">
        {#each cards as card (card.id)}
          <CharacterCard character={card} interactive={false} onSelect={(ch) => void pickGateway(ch)} />
        {/each}
      </div>
    {/if}
  {/if}
</div>
