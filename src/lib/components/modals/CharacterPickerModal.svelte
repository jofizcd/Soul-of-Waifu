<script lang="ts">
  import { fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { X, Search, Folder, Star, ArrowRight, LayoutGrid, Plus } from 'lucide-svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { nav } from '../../stores/navigation.svelte';
  import { resolveAvatarUrl, getAvatarUrlAsync } from '../../utils/avatar';
  import { getProviderMeta } from '../../utils/providers';
  import { tooltip } from '../../utils/tooltip';
  import { i18n } from '../../i18n/translations.svelte';
  import { FOLDER_ALL, isAllFolder, isCustomFolder } from '../../i18n/chat-folders';
  import type { CharacterItem } from '../../stores/chat.svelte';
  const isOpen = $derived(dialogStore.activeModal.type === 'character_picker');
  const modalData = $derived(dialogStore.activeModal.data || {});
  const isEditorMode = $derived(modalData.mode === 'editor');
  const t = $derived(i18n.t.chatview.characterPicker);
  const tEditor = $derived(i18n.t.editorCharacter);
  let searchQuery = $state('');
  let selectedFolder = $state(FOLDER_ALL);
  let onlyFavorites = $state(false);
  let searchInputEl = $state<HTMLInputElement | null>(null);
  let avatarCache = $state<Record<string, string>>({});
  let modalFolderContainerEl = $state<HTMLDivElement | null>(null);
  let canModalScrollLeft = $state(false);
  let canModalScrollRight = $state(false);
  let modalFolderScrollTicking = false;
  function updateModalFolderBounds() {
    if (modalFolderScrollTicking || !modalFolderContainerEl) return;
    modalFolderScrollTicking = true;
    requestAnimationFrame(() => {
      modalFolderScrollTicking = false;
      if (!modalFolderContainerEl) return;
      canModalScrollLeft = modalFolderContainerEl.scrollLeft > 4;
      canModalScrollRight = modalFolderContainerEl.scrollLeft + modalFolderContainerEl.clientWidth < modalFolderContainerEl.scrollWidth - 4;
    });
  }
  function handleModalFolderWheel(e: WheelEvent) {
    if (!modalFolderContainerEl) return;
    if (e.deltaY !== 0) {
      modalFolderContainerEl.scrollLeft += e.deltaY;
      updateModalFolderBounds();
    }
  }
  $effect(() => {
    if (isOpen) {
      searchQuery = '';
      selectedFolder = FOLDER_ALL;
      setTimeout(() => {
        searchInputEl?.focus();
        updateModalFolderBounds();
      }, 60);
    }
  });
  $effect(() => {
    if (!isOpen) return;
    const chars = charactersStore.characters;
    for (const c of chars) {
      if (c.avatar && !avatarCache[c.id]) {
        avatarCache[c.id] = resolveAvatarUrl(c.avatar);
        void getAvatarUrlAsync(c.avatar).then((u) => {
          if (u) avatarCache[c.id] = u;
        });
      }
    }
  });
  const allFolders = $derived([FOLDER_ALL, ...new Set(chatStore.folders.filter(isCustomFolder))]);
  const filteredCharacters = $derived.by<CharacterItem[]>(() => {
    let list = charactersStore.characters;
    if (onlyFavorites) {
      list = list.filter((c) => chatStore.isFavorite(c.id));
    }
    if (!isAllFolder(selectedFolder)) {
      list = list.filter((c) => {
        const folder = chatStore.getCharacterFolder(c.id, c.folder || FOLDER_ALL);
        return folder === selectedFolder;
      });
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) => {
      const name = (c.name || '').toLowerCase();
      const tag = `${c.tagline || ''} ${c.descriptionSnippet || ''}`.toLowerCase();
      const pers = (c.personality || '').toLowerCase();
      const tags = Array.isArray(c.tags) ? c.tags.join(' ').toLowerCase() : '';
      return name.includes(q) || tag.includes(q) || pers.includes(q) || tags.includes(q);
    });
  });

  const activeCharId = $derived(
    isEditorMode
      ? (modalData.currentCharacterName || '')
      : (chatStore.activeCharacterId || chatStore.activeCharacter?.id || '')
  );
  const activeCharName = $derived(
    isEditorMode
      ? (modalData.currentCharacterName || '')
      : (chatStore.activeCharacter?.name || '')
  );

  async function handleSelect(char: CharacterItem) {
    const onSelect = modalData.onSelect;
    dialogStore.closeModal();
    if (typeof onSelect === 'function') {
      onSelect(char.name || char.id);
      return;
    }
    if (char.id === activeCharId || char.name === activeCharName) return;
    try {
      await chatStore.openCharacterChat(char.name || char.id);
    } catch (err) {
      console.warn('[CharacterPickerModal] Failed to switch character:', err);
    }
  }

  function handleCreateNew() {
    const onSelect = modalData.onSelect;
    dialogStore.closeModal();
    if (typeof onSelect === 'function') {
      onSelect('');
    }
  }

  function handleGoToHub() {
    dialogStore.closeModal();
    nav.setTab('hub');
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && isOpen) {
      dialogStore.closeModal();
    }
  }
</script>
<svelte:window onkeydown={handleKeydown} />
{#if isOpen}
  <div
    transition:fade={{ duration: 160, easing: cubicOut }}
    class="fixed inset-0 z-50 glass-modal-overlay flex items-center justify-center p-5 select-none"
    onclick={(e) => { if (e.target === e.currentTarget) dialogStore.closeModal(); }}
    role="presentation"
  >
    <div
      transition:scale={{ start: 0.96, duration: 180, easing: cubicOut }}
      class="w-[920px] max-w-[96vw] h-[680px] max-h-[92vh] rounded-2xl overflow-hidden bg-[#121218]/98 border border-[var(--glass-border)] shadow-[0_25px_70px_rgba(0,0,0,0.85)] flex flex-col text-[var(--text-primary)]"
      role="dialog"
      aria-modal="true"
      aria-label={t.title}
    >
      <div class="px-7 py-5 border-b border-[var(--glass-border)] bg-black/25 flex flex-col gap-4 shrink-0">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3.5">
            <div>
              <h2 class="text-[17px] font-bold text-white tracking-tight leading-snug">
                {isEditorMode ? tEditor.sidebar.chooseCharacterTitle : t.title}
              </h2>
              <p class="text-[12px] text-[var(--text-muted)] leading-none mt-1">
                {isEditorMode ? tEditor.sidebar.chooseCharacterSubtitle : t.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onclick={() => dialogStore.closeModal()}
            aria-label={i18n.t.common.close}
            class="w-8 h-8 rounded-lg flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <SowSearch
            bind:value={searchQuery}
            bind:inputEl={searchInputEl}
            placeholder={t.searchPh}
            class="flex-1 min-w-[220px]"
          />
          {#if allFolders.length > 1}
            <div class="relative max-w-full sm:max-w-[320px] shrink-0 overflow-hidden py-0.5">
              {#if canModalScrollLeft}
                <div class="absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-[#171721] to-transparent pointer-events-none z-10 transition-opacity duration-150"></div>
              {/if}
              <div 
                bind:this={modalFolderContainerEl}
                onwheel={handleModalFolderWheel}
                onscroll={updateModalFolderBounds}
                class="flex items-center gap-1.5 overflow-x-auto no-scrollbar scrollbar-none py-0.5 scroll-smooth"
              >
                {#each allFolders as f}
                  <button
                    type="button"
                    onclick={() => { selectedFolder = f; }}
                    class="px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer flex items-center gap-1.5 border {selectedFolder === f
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
                      : 'bg-white/[0.04] text-white/60 hover:text-white hover:bg-white/[0.08] border-white/5'}"
                  >
                    <Folder class="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span>{isAllFolder(f) ? t.all : f}</span>
                  </button>
                {/each}
              </div>
              {#if canModalScrollRight}
                <div class="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[#171721] to-transparent pointer-events-none z-10 transition-opacity duration-150"></div>
              {/if}
            </div>
          {/if}
        </div>
      </div>
      <div class="flex-1 overflow-y-auto p-6 sow-scroll min-h-0">
        {#if filteredCharacters.length === 0}
          <div class="h-full flex flex-col items-center justify-center text-center p-8">
            <div class="w-14 h-14 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-center text-white/30 mb-3 shadow-inner">
              <Search class="w-6 h-6" />
            </div>
            <h3 class="text-sm font-bold text-white/90">{t.empty}</h3>
            <p class="text-xs text-[var(--text-muted)] max-w-xs mt-1">{t.emptyHint}</p>
            {#if searchQuery}
              <button
                type="button"
                onclick={() => { searchQuery = ''; selectedFolder = FOLDER_ALL; }}
                class="mt-4 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white transition-colors cursor-pointer border border-white/10"
              >
                {t.reset}
              </button>
            {/if}
          </div>
        {:else}
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {#each filteredCharacters as item (item.id || item.name)}
              {@const isCurrent = item.id === activeCharId || item.name === activeCharName}
              {@const avatarUrl = avatarCache[item.id] || resolveAvatarUrl(item.avatar)}
              {@const provider = getProviderMeta(item.provider)}
              <button
                type="button"
                onclick={() => handleSelect(item)}
                class="group relative text-left p-3.5 rounded-2xl transition-colors duration-150 cursor-pointer flex items-center gap-3.5 border overflow-hidden {isCurrent
                  ? 'bg-[color-mix(in_srgb,var(--accent)_12%,rgba(20,20,28,0.9))] border-[var(--accent)] shadow-[0_0_20px_var(--accent-soft)] ring-1 ring-[var(--accent)]'
                  : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/[0.08] hover:border-[var(--accent)]/50 shadow-md'}"
              >
                <div
                  class="relative w-[50px] h-[50px] rounded-full overflow-hidden p-[2px] shrink-0 shadow-md {isCurrent ? 'ring-2 ring-[var(--accent)]' : ''}"
                  style="background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 25%, #050508) 0%, var(--accent) 100%);"
                >
                  {#if avatarUrl}
                    <img
                      src={avatarUrl}
                      alt={item.name}
                      class="w-full h-full rounded-full object-cover group-hover:brightness-110 transition-[filter] duration-150"
                    />
                  {:else}
                    <div class="w-full h-full rounded-full bg-[#16161e] flex items-center justify-center font-bold text-white text-base">
                      {(item.name || '?')[0]}
                    </div>
                  {/if}
                </div>
                <div class="flex flex-col justify-center min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <h4 class="text-[13.5px] font-bold text-white truncate group-hover:text-[var(--accent-bright)] transition-colors">
                      {item.name}
                    </h4>
                    {#if isCurrent}
                      <span class="px-1.5 py-0.5 rounded-md bg-[var(--accent)] text-[var(--accent-foreground)] text-[9.5px] font-extrabold uppercase tracking-wide shrink-0">
                        {isEditorMode ? tEditor.sidebar.activeBadge : t.active}
                      </span>
                    {/if}
                  </div>
                  <p class="text-[11px] text-[var(--text-muted)] line-clamp-1 leading-snug mt-0.5">
                    {item.tagline || item.personality?.slice(0, 60) || i18n.t.chatview.taglineFallback}
                  </p>
                  <div class="flex items-center gap-1.5 mt-1.5">
                    <img
                      src={provider.icon}
                      alt={provider.label}
                      class="w-3.5 h-3.5 rounded object-contain opacity-70 group-hover:opacity-100 transition-opacity"
                    />
                    <span class="text-[10.5px] font-mono text-white/50 truncate">
                      {provider.label}
                    </span>
                  </div>
                </div>
                <div class="opacity-0 group-hover:opacity-100 transition-opacity duration-150 text-[var(--accent-bright)] shrink-0">
                  <ArrowRight class="w-4 h-4" />
                </div>
              </button>
            {/each}
          </div>
        {/if}
      </div>
      <div class="px-7 py-4 border-t border-[var(--glass-border)] bg-black/30 flex items-center justify-between shrink-0 text-xs gap-3">
        <span class="text-[var(--text-muted)] font-medium">
          {t.total.replace('{count}', String(filteredCharacters.length))}
        </span>
        <div class="flex items-center gap-2">
          {#if isEditorMode}
            <button
              type="button"
              onclick={handleCreateNew}
              class="flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent)] hover:opacity-90 text-[var(--accent-foreground)] transition-opacity cursor-pointer font-semibold shadow-sm"
            >
              <Plus class="w-4 h-4" />
              <span>{tEditor.sidebar.createCharacter}</span>
            </button>
          {/if}
          <button
            type="button"
            onclick={handleGoToHub}
            class="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white/80 hover:text-white transition-colors cursor-pointer border border-white/10 font-medium"
          >
            <LayoutGrid class="w-4 h-4 text-[var(--accent)]" />
            <span>{t.openHub}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}
