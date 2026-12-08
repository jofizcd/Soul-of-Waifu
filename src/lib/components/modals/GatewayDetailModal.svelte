<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { downloadChubCard, downloadGatewayBytes, isTauri } from '../../ipc';
  import { parsePngChunks } from '../../cards';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruModalGatewayDetail, enModalGatewayDetail } from '../../i18n/modal_gateway_detail';
  import { FOLDER_ALL } from '../../i18n/chat-folders';
  import { Download, Star } from 'lucide-svelte';
  import { tooltip } from '../../utils/tooltip';
  const t = $derived(i18n.pick(ruModalGatewayDetail, enModalGatewayDetail));
  const card = $derived(dialogStore.activeModal.data?.card);
  const avatarSrc = $derived(resolveAvatarUrl(card?.avatar || card?.avatar_url));
  let avatarFailed = $state(false);
  let importing = $state(false);
  function bytesToDataUrl(bytes: Uint8Array): string {
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) binary += String.fromCharCode(bytes[i]);
    return `data:image/png;base64,${btoa(binary)}`;
  }
  async function applyProvider(name: string, provider: string) {
    if (!name || !provider) return;
    try {
      await charactersStore.setConversationMethod(name, provider);
    } catch (err) {
      console.warn('Failed to apply provider after import:', err);
    }
  }
  function openProviderPicker() {
    const selectedCard = card;
    if (!selectedCard || importing) return;
    dialogStore.openModal('provider_picker', {
      charId: selectedCard.name || '',
      charName: selectedCard.name || '',
      pendingImport: (provider: string) => importCard(selectedCard, provider),
    });
  }

  async function importCard(selectedCard: any, provider: string) {
    if (!selectedCard || importing) return;
    importing = true;
    try {
      const name = (selectedCard.name || 'Imported Character').trim();
      let shard: any | null = null;
      if (isTauri() && (selectedCard.download_url || selectedCard.full_path)) {
        try {
          const bytes = selectedCard.download_url
            ? await downloadGatewayBytes(selectedCard.download_url)
            : await downloadChubCard(selectedCard.full_path);
          const parsed = parsePngChunks(bytes.buffer as ArrayBuffer);
          const d = parsed.data || parsed;
          const fullName = (d.name || name).trim();
          const finalName = await charactersStore.importParsedCard(parsed, bytesToDataUrl(bytes), fullName);
          chatStore.characters = charactersStore.characters;
          chatStore.setCharacterFolder(finalName, FOLDER_ALL);
          await applyProvider(finalName, provider);
          sow_toast(t.toasts.downloadSuccess.replace('{name}', finalName), 'Soul Hub', 'success');
          return;
        } catch (err) {
          if (selectedCard.kind === 'charavault') throw err;
          console.warn('Gateway detail: full card download failed, using visible meta:', err);
        }
      }
      if (!shard) {
        const firstMessage = selectedCard.firstMessage || t.fallbackGreeting;
        const now = new Date().toISOString();
        const greetingId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `msg-${Date.now()}`;

        shard = {
          character_name: name,
          character_avatar: selectedCard.avatar_url || selectedCard.avatar || '',
          character_title: selectedCard.tagline || selectedCard.description || '',
          character_description: selectedCard.tagline || selectedCard.description || '',
          character_personality: selectedCard.personality || '',
          first_message: firstMessage,
          scenario: '',
          example_messages: '',
          alternate_greetings: [],
          selected_persona: 'default',
          selected_system_prompt_preset: settingsStore.resolveDefaultSystemPreset(),
          selected_lorebooks: [],
          current_text_to_speech: 'Nothing',
          current_sow_system_mode: 'Nothing',
          conversation_method: 'Local LLM',
          character_information: selectedCard.tagline || selectedCard.description || '',
          sow_variables: [],
          tags: selectedCard.tags || [],
          created_at: now,
          current_chat: 'default',
          chats: {
            default: {
              name: 'default',
              created_at: now,
              current_emotion: 'neutral',
              summary_text: '',
              last_summarized_sequence: 0,
              chat_history: [{ user: '', character: firstMessage }],
              chat_content: {
                [greetingId]: {
                  message_id: greetingId,
                  sequence_number: 1,
                  author_name: name,
                  is_user: false,
                  current_variant_id: 'default',
                  variants: [{ variant_id: 'default', text: firstMessage, created_at: now }],
                },
              },
              variables_state: {},
            },
          },
          last_opened: now,
        };
      }
      const finalName = await charactersStore.findFreeName(name);
      (shard as any).character_name = finalName;
      await charactersStore.saveCharacter(shard, finalName, { originalName: finalName });
      chatStore.characters = charactersStore.characters;
      chatStore.setCharacterFolder(finalName, FOLDER_ALL);
      await applyProvider(finalName, provider);
      sow_toast(t.toasts.downloadSuccess.replace('{name}', finalName), 'Soul Hub', 'success');
    } catch (err) {
      console.error('Gateway import failed:', err);
      sow_toast(t.toasts.importError.replace('{error}', String(err)), 'Soul Hub', 'error');
    } finally {
      importing = false;
    }
  }
</script>
{#if dialogStore.activeModal.type === 'gateway_detail' && card}
  {@const sections = [
    ...((card.tagline || card.description) ? [{ title: t.sections.description, body: card.tagline || card.description, mono: false, quote: false }] : []),
    ...(card.personality ? [{ title: t.sections.personality, body: card.personality, mono: false, quote: false }] : []),
    ...(card.scenario ? [{ title: t.sections.scenario, body: card.scenario, mono: false, quote: false }] : []),
    ...(card.firstMessage ? [{ title: t.sections.firstMessage, body: card.firstMessage, mono: false, quote: true }] : []),
    ...(card.exampleMessages ? [{ title: t.sections.exampleMessages, body: card.exampleMessages, mono: true, quote: false }] : []),
  ]}
  <SowModal
    title={t.modalTitle.replace('{name}', card.name)}
    maxWidth="max-w-2xl"
    onclose={() => dialogStore.closeModal()}
  >
    <div class="flex flex-col gap-4 text-xs">
      <div
        class="relative rounded-2xl overflow-hidden border border-[var(--glass-border)]"
        style="background: radial-gradient(circle at 12% 0%, var(--accent-soft), transparent 58%), var(--surface-glass-card);"
      >
        <div class="flex flex-col sm:flex-row items-start gap-4 p-4">
          <div class="w-24 h-32 rounded-xl overflow-hidden shrink-0 border border-white/15 bg-black/40 shadow-lg flex items-center justify-center">
            {#if avatarSrc && !avatarFailed}
              <img
                src={avatarSrc}
                alt={card.name}
                onerror={() => (avatarFailed = true)}
                class="w-full h-full object-cover object-top"
              />
            {:else}
              <span class="text-3xl font-black text-white/25 select-none">{card.name?.[0] || '?'}</span>
            {/if}
          </div>
          <div class="flex-1 flex flex-col gap-2 min-w-0">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <h2 class="text-lg font-black text-white tracking-tight truncate">{card.name}</h2>
                <span class="text-[11px] text-white/50">✒️ {card.creator || card.author || t.creatorDefault}</span>
              </div>
              {#if card.stars && card.stars !== '—'}
                <span
                  class="flex items-center gap-1.5 text-[11px] text-white/55 shrink-0"
                  use:tooltip={{ text: t.favoritesHint, position: 'top' }}
                >
                  <Star class="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                  <span class="font-mono font-bold text-white/80">{card.stars}</span>
                  <span class="hidden sm:inline">{t.favoritesLabel}</span>
                </span>
              {/if}
            </div>
            {#if card.downloads && card.downloads !== '—'}
              <span class="text-[11px] text-white/45 font-mono w-fit">{t.downloadsLabel.replace('{count}', String(card.downloads))}</span>
            {/if}
            <div class="flex flex-wrap gap-1.5">
              {#each (card.tags || []).slice(0, 8) as tag}
                <span class="px-2 py-0.5 rounded-md bg-white/5 text-white/70 border border-white/10 text-[10px]">
                  #{tag}
                </span>
              {/each}
            </div>
          </div>
        </div>
      </div>
      {#each sections as s}
        <div class="p-3.5 rounded-2xl bg-black/30 border border-white/10 flex flex-col gap-1.5">
          <span class="text-[10px] font-bold uppercase tracking-wider text-white/45">{s.title}</span>
          <p class="leading-relaxed text-[12px] whitespace-pre-wrap max-h-40 overflow-y-auto pr-1 sow-scroll {s.mono ? 'font-mono text-white/70' : 'text-white/85'} {s.quote ? 'italic border-l-2 border-white/15 pl-2.5' : ''}">"{s.body}"</p>
        </div>
      {/each}
      {#if card.alternateGreetings?.length > 0}
        <div class="p-3.5 rounded-2xl bg-black/30 border border-white/10 flex flex-col gap-1.5">
          <span class="text-[10px] font-bold uppercase tracking-wider text-white/45">{t.sections.alternateGreetings.replace('{count}', String(card.alternateGreetings.length))}</span>
          {#each card.alternateGreetings.slice(0, 5) as g, i (i)}
            <p class="italic text-white/70 leading-relaxed text-[11px] border-l-2 border-white/15 pl-2.5 line-clamp-3">"{g}"</p>
          {/each}
        </div>
      {/if}
      <div class="flex items-center justify-between gap-3 sticky bottom-[-1.5rem] -mx-6 -mb-6 px-6 py-3.5 bg-[#101014]/95 backdrop-blur-md border-t border-white/10">
        <span class="text-[11px] text-white/40 font-mono">
          Tavern V2 spec
        </span>
        <div class="flex items-center gap-2">
          <button
            onclick={() => dialogStore.closeModal()}
            class="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 font-bold text-white/70 transition-colors duration-150 cursor-pointer"
          >
            {t.close}
          </button>
          <button
            onclick={openProviderPicker}
            disabled={importing}
            class="px-5 py-2 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors duration-150 border bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)] hover:brightness-110"
          >
            <Download class="w-4 h-4" />
            <span>{importing ? t.importing : t.downloadToHub}</span>
          </button>
        </div>
      </div>
    </div>
  </SowModal>
{/if}
