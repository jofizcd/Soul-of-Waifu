<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruModalImportSource, enModalImportSource } from '../../i18n/modal_import_source';
  import { isAllFolder, normalizeFolderName } from '../../i18n/chat-folders';
  import { FolderDown, Link2, FileImage, Loader2 } from 'lucide-svelte';
  import { parseCardUrl } from '../../card-url';
  const t = $derived(i18n.pick(ruModalImportSource, enModalImportSource));
  const open = $derived(dialogStore.activeModal.type === 'import_source');
  const targetFolder: string = $derived(dialogStore.activeModal.data?.folder || '');
  let source = $state<'file' | 'url'>('file');
  let urlText = $state('');
  let urlError = $state('');
  let busy = $state(false);
  $effect(() => {
    if (open) {
      source = 'file';
      urlText = '';
      urlError = '';
      busy = false;
    }
  });
  function close() {
    if (!busy) {
      urlText = '';
      urlError = '';
      source = 'file';
      dialogStore.closeModal();
    }
  }
  async function applyProvider(charName: string, provider: string) {
    if (!charName || !provider) return;
    try {
      const { charactersStore } = await import('../../stores/characters.svelte');
      await charactersStore.setConversationMethod(charName, provider);
    } catch (err) {
      console.warn('Failed to apply provider after import:', err);
    }
  }
  function handleKeydown(e: KeyboardEvent) {
    if (!open || busy) return;
    if (e.key === 'Enter' && source === 'url' && urlText.trim()) {
      e.preventDefault();
      void confirm();
    }
  }
  async function confirm() {
    if (busy) return;
    if (source === 'file') {
      dialogStore.openModal('provider_picker', {
        pendingImport: (provider: string) => {
          dialogStore.openModal('import_source_pick_file', { folder: targetFolder, provider });
        },
      });
      return;
    }
    const parsed = parseCardUrl(urlText);
    if (!parsed) {
      urlError = t.invalidUrlError;
      return;
    }
    urlError = '';
    const url = urlText.trim();
    const folder = targetFolder;
    dialogStore.openModal('provider_picker', {
      pendingImport: (provider: string) => importFromUrl(url, provider, folder),
    });
  }
  async function importFromUrl(url: string, provider: string, folder: string) {
    busy = true;
    try {
      const { charactersStore } = await import('../../stores/characters.svelte');
      const { chatStore } = await import('../../stores/chat.svelte');
      const { importCardFromUrl, isTauri } = await import('../../ipc');
      if (!isTauri()) {
        sow_toast(
          t.toasts.desktopOnly,
          t.toasts.importTitle,
          'info',
        );
        return;
      }
      sow_toast(
        t.toasts.downloadingCard,
        t.toasts.importTitle,
        'info',
      );
      const parsedPkg = await importCardFromUrl(url);
      const charName = parsedPkg.data?.name || parsedPkg.name || t.importedCharacterDefault;
      const avatar =
        parsedPkg.avatar_data_url ||
        parsedPkg.character_avatar ||
        parsedPkg.data?.character_avatar ||
        '';
      const finalName = await charactersStore.importParsedCard(parsedPkg, avatar, charName);
      chatStore.characters = charactersStore.characters;
      const target = normalizeFolderName(folder);
      if (!isAllFolder(target)) {
        const item = charactersStore.characters.find((c) => c.id === finalName || c.name === finalName);
        chatStore.setCharacterFolder(item?.id || finalName, target);
      }
      await applyProvider(finalName, provider);
      sow_toast(
        t.toasts.importSuccess.replace('{name}', finalName),
        t.toasts.importTitle,
        'success',
      );
      urlText = '';
      urlError = '';
      source = 'file';
    } catch (err) {
      urlError = String(err ?? t.downloadFailedError);
      sow_toast(urlError, t.toasts.importTitle, 'error');
    } finally {
      busy = false;
    }
  }
</script>
<svelte:window onkeydown={handleKeydown} />
{#if open}
  <SowModal
    title={t.title}
    maxWidth="max-w-md"
    onclose={close}
  >
    <div class="flex flex-col gap-4 text-xs">
      <p class="text-white/60 leading-relaxed">
        {t.description}
      </p>
      <div class="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onclick={() => { source = 'file'; urlError = ''; }}
          class="p-3.5 rounded-xl text-left transition-colors duration-150 cursor-pointer flex flex-col gap-1.5 border
                 {source === 'file' ? 'bg-[var(--accent-soft)] border-[var(--accent)] shadow-sm' : 'border-transparent bg-white/[0.03] hover:bg-white/[0.06]'}"
        >
          <span class="flex items-center gap-1.5 font-bold text-white text-xs">
            <FileImage class="w-4 h-4 text-sky-400 shrink-0" />
            {t.fromFile}
          </span>
          <span class="text-[11px] text-white/50">{t.fromFileSub}</span>
        </button>
        <button
          type="button"
          onclick={() => { source = 'url'; urlError = ''; }}
          class="p-3.5 rounded-xl text-left transition-colors duration-150 cursor-pointer flex flex-col gap-1.5 border
                 {source === 'url' ? 'bg-[var(--accent-soft)] border-[var(--accent)] shadow-sm' : 'border-transparent bg-white/[0.03] hover:bg-white/[0.06]'}"
        >
          <span class="flex items-center gap-1.5 font-bold text-white text-xs">
            <Link2 class="w-4 h-4 text-violet-400 shrink-0" />
            {t.fromUrl}
          </span>
          <span class="text-[11px] text-white/50">{t.fromUrlSub}</span>
        </button>
      </div>
      {#if source === 'url'}
        <div class="flex flex-col gap-1.5">
          <input
            type="text"
            bind:value={urlText}
            placeholder={t.urlPlaceholder}
            class="w-full h-10 px-3 rounded-xl bg-black/40 border text-xs text-white placeholder:text-white/30 outline-none transition-colors duration-150
                   {urlError ? 'border-rose-500/60 focus:border-rose-400' : 'border-white/15 focus:border-[var(--accent)]'}"
          />
          {#if urlError}
            <span class="text-[11px] text-rose-400 leading-snug">{urlError}</span>
          {/if}
        </div>
      {/if}
      <div class="flex items-center justify-end gap-2 pt-1 border-t border-white/10 mt-1 pt-3">
        <button
          type="button"
          onclick={close}
          disabled={busy}
          class="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 font-bold text-white/70 transition-colors duration-150 cursor-pointer disabled:opacity-50"
        >
          {t.cancel}
        </button>
        <button
          type="button"
          onclick={() => void confirm()}
          disabled={busy || (source === 'url' && !urlText.trim())}
          class="px-5 py-2 rounded-xl glass-button-primary font-bold flex items-center gap-1.5 cursor-pointer shadow-lg disabled:opacity-50 transition-colors duration-150"
        >
          {#if busy}
            <Loader2 class="w-4 h-4 animate-spin" />
            <span>{t.loading}</span>
          {:else if source === 'file'}
            <FolderDown class="w-4 h-4" />
            <span>{t.pickFile}</span>
          {:else}
            <Link2 class="w-4 h-4" />
            <span>{t.download}</span>
          {/if}
        </button>
      </div>
    </div>
  </SowModal>
{/if}
