<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { setChatAuthorNotes } from '../../ipc';
  import { sow_toast } from '../../stores/toast.svelte';
  import { auto_grow } from '../../utils/autogrow';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruModalAuthorNotes, enModalAuthorNotes } from '../../i18n/modal_author_notes';
  import { Info } from 'lucide-svelte';
  const t = $derived(i18n.pick(ruModalAuthorNotes, enModalAuthorNotes));
  let globalNotes = $state('');
  let chatNotes = $state('');
  let chatDepth = $state(3);
  let loaded = $state(false);
  $effect(() => {
    if (dialogStore.activeModal.type === 'author_notes' && !loaded) {
      globalNotes = (settingsStore as any).userData?.author_notes || '';
      const shard: any = charactersStore.activeShard;
      const session = shard?.chats?.[shard.current_chat || 'default'];
      chatNotes = session?.author_notes?.content || '';
      chatDepth = session?.author_notes?.depth ?? 3;
      loaded = true;
    }
    if (dialogStore.activeModal.type !== 'author_notes' && loaded) {
      loaded = false;
    }
  });
  async function handleSave() {
    try {
      (settingsStore as any).userData.author_notes = globalNotes.trim();
      await (settingsStore as any).save?.();
    } catch (e) {
      console.warn('[AuthorNotes] global save failed:', e);
    }
    const shard: any = charactersStore.activeShard;
    const charName: string = shard?.character_name || charactersStore.activeCharacter?.name || '';
    const chatId: string = shard?.current_chat || 'default';
    if (shard?.chats?.[chatId]) {
      const trimmed = chatNotes.trim();
      shard.chats[chatId].author_notes = trimmed
        ? { content: trimmed.slice(0, 4000), depth: Math.max(0, Math.min(20, chatDepth)) }
        : null;
      await charactersStore.saveActiveShard();
      if (charName) {
        try {
          await setChatAuthorNotes(charName, trimmed, Math.max(0, Math.min(20, chatDepth)), chatId);
        } catch (e) {
          console.warn('[AuthorNotes] IPC save failed:', e);
        }
      }
    }
    sow_toast(t.toastSaved, 'Author Notes', 'success', 2000);
    dialogStore.closeModal();
  }
</script>
{#if dialogStore.activeModal.type === 'author_notes'}
  <SowModal title={t.title} maxWidth="max-w-2xl" onclose={() => dialogStore.closeModal()}>
    <div class="flex flex-col gap-5 text-xs">
      <div class="flex flex-col gap-2 p-3.5 rounded-2xl bg-white/[0.02] border border-white/10">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="font-bold text-white uppercase tracking-wider text-[11px]">{t.globalTitle}</span>
          </div>
        </div>
        <p class="text-[11px] text-white/60 leading-relaxed">
          {@html t.globalHint}
        </p>
        <textarea
          bind:value={globalNotes}
          use:auto_grow={{ min: 80, max: 250 }}
          placeholder={t.globalPlaceholder}
          class="w-full p-3 rounded-xl bg-black/40 border border-white/15 text-white/90 placeholder:text-white/30 outline-none leading-relaxed font-sans text-xs focus:border-[var(--accent)] transition-colors"
        ></textarea>
      </div>
      <div class="flex flex-col gap-3 p-3.5 rounded-2xl bg-white/[0.02] border border-white/10">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="font-bold text-white uppercase tracking-wider text-[11px]">{t.chatTitle}</span>
          </div>
          <div class="flex items-center gap-2.5 bg-black/40 px-3 py-1.5 rounded-xl border border-white/10 self-start sm:self-auto">
            <span class="text-[11px] text-white/60">{t.depthLabel}</span>
            <span class="font-mono text-xs font-bold text-[var(--accent-bright)] min-w-[20px] text-center">{chatDepth}</span>
            <input
              type="range"
              min="0"
              max="20"
              bind:value={chatDepth}
              class="w-24 accent-[var(--accent)] cursor-pointer"
            />
          </div>
        </div>
        <div class="p-2.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-glow)] flex items-start gap-2 text-[11px] text-white/90 leading-relaxed">
          <Info class="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <b>{t.depthInfo.title.replace('{depth}', String(chatDepth))}</b>
            <ul class="list-disc list-inside mt-1 space-y-0.5 text-white/75">
              <li>{t.depthInfo.depth0}</li>
              <li>{t.depthInfo.depth1to3}</li>
              <li>{t.depthInfo.depth4plus}</li>
            </ul>
          </div>
        </div>
        <textarea
          bind:value={chatNotes}
          use:auto_grow={{ min: 80, max: 250 }}
          placeholder={t.chatPlaceholder}
          class="w-full p-3 rounded-xl bg-black/40 border border-white/15 text-white/90 placeholder:text-white/30 outline-none leading-relaxed font-sans text-xs focus:border-[var(--accent)] transition-colors"
        ></textarea>
      </div>
      <div class="flex items-center justify-end gap-2.5 pt-1 border-t border-white/10">
        <button
          onclick={() => dialogStore.closeModal()}
          class="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 font-bold cursor-pointer transition-colors"
        >
          {t.cancel}
        </button>
        <button onclick={handleSave} class="px-5 py-2 rounded-xl glass-button-primary font-bold cursor-pointer">
          {t.save}
        </button>
      </div>
    </div>
  </SowModal>
{/if}
