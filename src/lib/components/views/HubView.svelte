<script lang="ts">
  import { onMount } from 'svelte';
  import { nav } from '../../stores/navigation.svelte';
  import { chatStore, type CharacterItem } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { isTauri } from '../../ipc';
  import { pickFile } from '../../utils/fileDialog';
  import { filterCardFilePaths } from '../../utils/file-content';
  import { parsePngChunks } from '../../cards';
  import { resolveAvatarUrl, getAvatarUrlAsync } from '../../utils/avatar';
  import { getDayPeriod, getHubGreeting } from '../../utils/hub-greeting';
  import { i18n } from '../../i18n/translations.svelte';
  import { FOLDER_ALL, FOLDER_FAVORITES, isAllFolder, isCustomFolder, isFavoritesFolder, normalizeFolderName } from '../../i18n/chat-folders';
  import CharacterCard, { type CharacterCardData } from '../hub/CharacterCard.svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import { 
    Search, 
    Plus, 
    FolderDown, 
    FolderPlus, 
    Folder,
    Star,
    Download, 
    UserPlus,
    X,
    Loader2,
    RefreshCw
  } from 'lucide-svelte';
  import { tooltip } from '../../utils/tooltip';
  let userAvatarSrc = $state('');
  let userAvatarFailed = $state(false);
  $effect(() => {
    const raw = chatStore.defaultPersona?.avatar || '';
    const key = raw;
    userAvatarFailed = false;
    userAvatarSrc = raw ? resolveAvatarUrl(raw) : '';
    if (raw) {
      void getAvatarUrlAsync(raw).then((u) => {
        const cur = chatStore.defaultPersona?.avatar || '';
        if (cur !== key) return;
        if (u && u !== userAvatarSrc) {
          userAvatarSrc = u;
          userAvatarFailed = false;
        }
      });
    }
  });
  let hubGreetingKey = $state('');
  let hubGreeting = $state('');
  $effect(() => {
    const name = chatStore.defaultPersona?.name || '';
    const lang = i18n.currentLanguage;
    const period = getDayPeriod(new Date().getHours());
    const key = `${name}|${lang}|${period}`;
    if (key !== hubGreetingKey) {
      hubGreetingKey = key;
      hubGreeting = getHubGreeting(name, new Date(), lang);
    }
  });
  const displayFolder = (f: string) =>
    isAllFolder(f) ? i18n.t.hub.allFolder : isFavoritesFolder(f) ? i18n.t.hub.favoritesFolder : f;
  let searchQuery = $state('');
  let activeFolder = $state(FOLDER_ALL);
  let onlyFavorites = $state(false);
  const favoritesCount = $derived(charactersStore.characters.filter(c => chatStore.isFavorite(c.id)).length);
  let fileInputRef: HTMLInputElement | null = $state(null);
  let pendingProvider = '';
  type SortMode =
    | 'name_asc' | 'name_desc' | 'recent' | 'messages'
    | 'date_added_desc' | 'date_added_asc' | 'tokens_desc' | 'tokens_asc';
  const SORT_OPTIONS = $derived([
    { value: 'name_asc', label: i18n.t.hub.sort.nameAsc },
    { value: 'name_desc', label: i18n.t.hub.sort.nameDesc },
    { value: 'recent', label: i18n.t.hub.sort.recent },
    { value: 'messages', label: i18n.t.hub.sort.messages },
    { value: 'date_added_desc', label: i18n.t.hub.sort.dateNew },
    { value: 'date_added_asc', label: i18n.t.hub.sort.dateOld },
    { value: 'tokens_desc', label: i18n.t.hub.sort.tokensDesc },
    { value: 'tokens_asc', label: i18n.t.hub.sort.tokensAsc },
  ]);
  const VALID_SORTS: SortMode[] = [
    'name_asc', 'name_desc', 'recent', 'messages',
    'date_added_desc', 'date_added_asc', 'tokens_desc', 'tokens_asc'
  ];
  const SORT_KEY = 'sow_hub_sort_v3';
  let sortMode = $state<SortMode>('name_asc');
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(SORT_KEY) as SortMode | null;
      if (saved && VALID_SORTS.includes(saved)) sortMode = saved;
    } catch {}
  }
  function handleSortChange(value: SortMode) {
    sortMode = value;
    try {
      localStorage.setItem(SORT_KEY, value);
    } catch {}
  }
  const sourceCharacters = $derived(charactersStore.characters);
  const cardDataList = $derived<CharacterCardData[]>(
    sourceCharacters.map(c => {
      const folder = chatStore.getCharacterFolder(c.id, c.folder || FOLDER_ALL);
      return {
        id: c.id,
        name: c.name,
        description: c.tagline || c.descriptionSnippet || '',
        avatarUrl: c.avatar || undefined,
        folder,
        apiProvider: c.provider || 'Local LLM',
        isFavorite: chatStore.isFavorite(c.id)
      };
    })
  );
  const filteredCharacters = $derived.by(() => {
    const list = cardDataList.filter(c => {
      const matchesSearch = c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            (c.description && c.description.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesFolder = isAllFolder(activeFolder) ? true : c.folder === activeFolder;
      const matchesFavorite = onlyFavorites ? c.isFavorite : true;
      return matchesSearch && matchesFolder && matchesFavorite;
    });
    const metaOf = (name: string) => charactersStore.charMeta[name];
    const byName = (a: CharacterCardData, b: CharacterCardData) => a.name.localeCompare(b.name, i18n.currentLanguage);
    switch (sortMode) {
      case 'name_desc':
        return list.sort((a, b) => byName(b, a));
      case 'recent':
        return list.sort((a, b) => {
          const ma = metaOf(a.name);
          const mb = metaOf(b.name);
          const ta = ma?.last_opened || ma?.created_at || '';
          const tb = mb?.last_opened || mb?.created_at || '';
          if (ta !== tb) return tb.localeCompare(ta);
          return byName(a, b);
        });
      case 'messages':
        return list.sort((a, b) => (metaOf(b.name)?.messages || 0) - (metaOf(a.name)?.messages || 0) || byName(a, b));
      case 'date_added_desc':
        return list.sort((a, b) => {
          const ta = metaOf(a.name)?.created_at || '';
          const tb = metaOf(b.name)?.created_at || '';
          if (ta !== tb) return tb.localeCompare(ta);
          return byName(a, b);
        });
      case 'date_added_asc':
        return list.sort((a, b) => {
          const ta = metaOf(a.name)?.created_at || '';
          const tb = metaOf(b.name)?.created_at || '';
          if (ta !== tb) return ta.localeCompare(tb);
          return byName(a, b);
        });
      case 'tokens_desc':
        return list.sort((a, b) => (metaOf(b.name)?.tokens || 0) - (metaOf(a.name)?.tokens || 0) || byName(a, b));
      case 'tokens_asc':
        return list.sort((a, b) => (metaOf(a.name)?.tokens || 0) - (metaOf(b.name)?.tokens || 0) || byName(a, b));
      case 'name_asc':
      default:
        return list.sort(byName);
    }
  });
  function resolveRawCharacter(id: string) {
    return (
      charactersStore.characters.find(c => c.id === id || c.name === id) ||
      chatStore.characters.find(c => c.id === id || c.name === id)
    );
  }
  async function handleSelectCharacter(char: CharacterCardData) {
    await chatStore.openCharacterChat(char.name || char.id);
    nav.setTab('chat');
  }
  function handleCall(char: CharacterCardData) {
    const raw = resolveRawCharacter(char.id);
    dialogStore.openModal('call_mode', { character: raw });
  }
  function handleVoice(char: CharacterCardData) {
    const raw = resolveRawCharacter(char.id);
    dialogStore.openModal('voice', { character: raw });
  }
  function handleExpressions(char: CharacterCardData) {
    const raw = resolveRawCharacter(char.id);
    dialogStore.openModal('expressions', { character: raw });
  }
  async function handleDelete(char: CharacterCardData) {
    const confirmed = await dialogStore.confirm(
      i18n.t.hub.deleteTitle,
      i18n.t.hub.deleteText.replace('{name}', char.name),
      i18n.t.hub.deleteConfirm,
      i18n.t.common.dialogCancel,
      true
    );
      if (confirmed) {
        try {
          await charactersStore.deleteCharacter(char.name);
        } catch (err) {
          sow_toast(
            `${i18n.t.hub.toasts.charDeleteFailed}: ${String((err as any)?.message || err)}`,
            i18n.t.hub.titles.lib,
            'error',
            7000
          );
          return;
        }
        chatStore.deleteCharacter(char.id);
        sow_toast(i18n.t.hub.toasts.charDeleted.replace('{name}', char.name), i18n.t.hub.titles.lib, 'success');
      }
  }
  async function handleFolderMove(char: CharacterCardData) {
    const raw = resolveRawCharacter(char.id);
    if (!raw) return;
    const REMOVE_SENTINEL = '__REMOVE_FROM_FOLDER__';
    const current = chatStore.getCharacterFolder(char.id, raw.folder);
    const currentIsCustom = isCustomFolder(current);
    const availableFolders = chatStore.folders
      .filter((f) => isCustomFolder(f))
      .map((f) => ({ value: normalizeFolderName(f), label: displayFolder(f) }));
    if (availableFolders.length === 0) {
      const folderName = await dialogStore.prompt(
        i18n.t.hub.newFolderTitle,
        i18n.t.hub.newFolderLabel,
        '',
        i18n.t.hub.newFolderPh
      );
      if (folderName && folderName.trim()) {
        const clean = folderName.trim();
        chatStore.addFolder(clean);
        raw.folder = clean;
        chatStore.setCharacterFolder(char.id, clean);
        sow_toast(i18n.t.hub.toasts.movedToFolder.replace('{name}', char.name).replace('{folder}', clean), i18n.t.hub.titles.org, 'success');
      }
      return;
    }
    const CREATE_SENTINEL = '__CREATE_NEW_FOLDER__';
    const options = [
      ...(currentIsCustom
        ? [{ value: REMOVE_SENTINEL, label: i18n.t.hub.removeFromFolder }]
        : []),
      ...availableFolders,
      { value: CREATE_SENTINEL, label: '+ ' + i18n.t.hub.newFolderTitle },
    ];
    const chosenFolder = await dialogStore.select(
      currentIsCustom ? i18n.t.hub.folderMoveTitleCurrent : i18n.t.hub.folderMoveTitle,
      currentIsCustom
        ? i18n.t.hub.folderMoveTextCurrent.replace('{name}', char.name).replace('{folder}', displayFolder(current))
        : i18n.t.hub.folderMoveText.replace('{name}', char.name),
      options,
      currentIsCustom ? current : (availableFolders[0]?.value || '')
    );
    if (!chosenFolder) return;
        if (chosenFolder === CREATE_SENTINEL) {
      const folderName = await dialogStore.prompt(
        i18n.t.hub.newFolderTitle,
        i18n.t.hub.newFolderLabel,
        '',
        i18n.t.hub.newFolderPh
      );
      if (folderName && folderName.trim()) {
        const clean = folderName.trim();
        chatStore.addFolder(clean);
        raw.folder = clean;
        chatStore.setCharacterFolder(char.id, clean);
        sow_toast(i18n.t.hub.toasts.movedToFolder.replace('{name}', char.name).replace('{folder}', clean), i18n.t.hub.titles.org, 'success');
      }
      return;
    }
    if (chosenFolder === REMOVE_SENTINEL) {
      raw.folder = FOLDER_ALL;
      chatStore.setCharacterFolder(char.id, FOLDER_ALL);
      sow_toast(i18n.t.hub.toasts.removedFromFolder.replace('{name}', char.name), i18n.t.hub.titles.org, 'info');
      return;
    }
    raw.folder = chosenFolder;
    chatStore.setCharacterFolder(char.id, chosenFolder);
    sow_toast(i18n.t.hub.toasts.movedToFolder.replace('{name}', char.name).replace('{folder}', displayFolder(chosenFolder)), i18n.t.hub.titles.org, 'info');
  }
  function handleDetail(char: CharacterCardData) {
    dialogStore.openModal('character_detail', { charId: char.id, charName: char.name });
  }
  function handleEditCharacter(char: CharacterCardData) {
    nav.openCharacterEditor(char.name || char.id);
  }
  function handleProvider(char: CharacterCardData) {
    dialogStore.openModal('provider_picker', { charId: char.id, charName: char.name });
  }
  async function handleAddFolder() {
    const folderName = await dialogStore.prompt(
      i18n.t.hub.newFolderTitle,
      i18n.t.hub.newFolderLabel,
      '',
      i18n.t.hub.newFolderPh
    );
    if (folderName && folderName.trim()) {
      chatStore.addFolder(folderName.trim());
      activeFolder = folderName.trim();
      sow_toast(i18n.t.hub.toasts.folderCreated.replace('{name}', folderName.trim()), i18n.t.hub.titles.hub, 'success');
    }
  }
  async function handleDeleteFolder(folderName: string, e?: MouseEvent) {
    e?.stopPropagation();
    const normalized = normalizeFolderName(folderName);
    if (!isCustomFolder(normalized)) return;
    const confirmed = await dialogStore.confirm(
      i18n.t.hub.deleteFolderTitle,
      i18n.t.hub.deleteFolderText.replace('{name}', normalized),
      i18n.t.hub.deleteConfirm,
      i18n.t.common.dialogCancel,
      true
    );
    if (confirmed) {
      chatStore.deleteFolder(normalized);
      if (activeFolder === normalized) {
        activeFolder = FOLDER_ALL;
      }
      sow_toast(i18n.t.hub.toasts.folderDeleted.replace('{name}', normalized), i18n.t.hub.titles.hub, 'info');
    }
  }
  async function triggerImport() {
    dialogStore.openModal('import_source', { folder: activeFolder });
  }
  function assignActiveFolder(charName: string) {
    if (!charName || isAllFolder(activeFolder)) return;
    const item = charactersStore.characters.find((c) => c.id === charName || c.name === charName);
    chatStore.setCharacterFolder(item?.id || charName, activeFolder);
  }
  async function applyProvider(charName: string, provider: string) {
    if (!charName || !provider) return;
    try {
      await charactersStore.setConversationMethod(charName, provider);
    } catch (err) {
      console.warn('Failed to apply provider after import:', err);
    }
  }
  $effect(() => {
    if (dialogStore.activeModal.type === 'import_source_pick_file') {
      const provider = dialogStore.activeModal.data?.provider || '';
      dialogStore.closeModal();
      void openFilePicker(provider);
    }
  });





  async function importCardFromPath(path: string, provider = '') {
    const name = await charactersStore.importCard(path);
    chatStore.characters = charactersStore.characters;
    assignActiveFolder(name);
    await applyProvider(name, provider);
    sow_toast(i18n.t.hub.toasts.cardImported.replace('{name}', name), i18n.t.hub.titles.cardImport, 'success');
    return name;
  }
  async function openFilePicker(provider = '') {
    if (isTauri()) {
      try {
        const selected = await pickFile({
          title: i18n.t.hub.pickCardTitle,
          filters: [
            { name: 'Character Cards', extensions: ['png', 'json'] },
            { name: 'PNG Card', extensions: ['png'] },
            { name: 'JSON Card', extensions: ['json'] }
          ]
        });


        if (!selected) return;
        await importCardFromPath(selected, provider);
      } catch (err) {
        console.error('Card import failed:', err);
        sow_toast(
          i18n.t.hub.toasts.importFail.replace('{error}', String(err)),
          i18n.t.hub.titles.error,
          'error',
          4000,
        );
      }
      return;
    }
    pendingProvider = provider;
    fileInputRef?.click();
  }
  async function handleFileSelected(e: Event) {
    const target = e.target as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parsePngChunks(buffer);
      let avatarDataUrl = '';
      if (file.type.startsWith('image/') || file.name.toLowerCase().endsWith('.png')) {
        avatarDataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
      }
      const charName = parsed.data?.name || parsed.name || file.name.replace(/\.[^/.]+$/, '');
      const finalName = await charactersStore.importParsedCard(
        { ...parsed, avatar_data_url: avatarDataUrl },
        avatarDataUrl,
        charName,
      );
      chatStore.characters = charactersStore.characters;
      assignActiveFolder(finalName);
      await applyProvider(finalName, pendingProvider);
      pendingProvider = '';
      sow_toast(i18n.t.hub.toasts.cardImported.replace('{name}', finalName), i18n.t.hub.titles.import, 'success');
    } catch (err) {
      console.error('Import card failed:', err);
      sow_toast(i18n.t.hub.toasts.importFail.replace('{error}', String(err)), i18n.t.hub.titles.error, 'error');
    }
    target.value = '';
  }
  let folderContainerEl = $state<HTMLDivElement | null>(null);
  let canScrollLeft = $state(false);
  let canScrollRight = $state(false);
  let folderScrollTicking = false;




  let isDraggingFile = $state(false);

  onMount(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | null = null;
    let disposed = false;
    void (async () => {
      try {
        const { getCurrentWebview } = await import('@tauri-apps/api/webview');
        const stop = await getCurrentWebview().onDragDropEvent((event) => {
          const payload = event.payload;
          if (payload.type === 'enter' || payload.type === 'over') {
            isDraggingFile = true;
            return;
          }
          if (payload.type === 'leave') {
            isDraggingFile = false;
            return;
          }
          isDraggingFile = false;
          void handleDroppedPaths(payload.paths || []);
        });
        if (disposed) {
          try {
            const r = (stop as any)?.();
            if (r && typeof r.catch === 'function') r.catch(() => {});
          } catch {}
        }
        else unlisten = stop;
      } catch (err) {
        console.warn('Hub drag & drop unavailable:', err);
      }
    })();
    return () => {
      disposed = true;
      try {
        const r = (unlisten as any)?.();
        if (r && typeof r.catch === 'function') r.catch(() => {});
      } catch {}
      unlisten = null;
      isDraggingFile = false;
    };
  });

  async function handleDroppedPaths(paths: string[]) {
    const cards = filterCardFilePaths(paths);
    if (cards.length === 0) {
      sow_toast(i18n.t.hub.toasts.dropUnsupported, i18n.t.hub.titles.cardImport, 'warning', 3000);
      return;
    }
    for (const path of cards) {
      try {
        await importCardFromPath(path);
      } catch (err) {
        console.error('Dropped card import failed:', err);
        sow_toast(
          i18n.t.hub.toasts.importFail.replace('{error}', String(err)),
          i18n.t.hub.titles.error,
          'error',
          4000,
        );
      }
    }
  }
  function updateFolderScrollBounds() {
    if (folderScrollTicking || !folderContainerEl) return;
    folderScrollTicking = true;
    requestAnimationFrame(() => {
      folderScrollTicking = false;
      if (!folderContainerEl) return;
      canScrollLeft = folderContainerEl.scrollLeft > 4;
      canScrollRight = folderContainerEl.scrollLeft + folderContainerEl.clientWidth < folderContainerEl.scrollWidth - 4;
    });
  }
  function handleFolderWheel(e: WheelEvent) {
    if (!folderContainerEl) return;
    if (e.deltaY !== 0) {
      folderContainerEl.scrollLeft += e.deltaY;
      updateFolderScrollBounds();
    }
  }
  $effect(() => {
    void chatStore.folders.length;
    setTimeout(updateFolderScrollBounds, 60);
  });
</script>
<input 
  type="file" 
  bind:this={fileInputRef} 
  onchange={handleFileSelected} 
  accept=".png,.json" 
  class="hidden" 
/>
<div class="flex-1 h-full overflow-y-auto overflow-x-hidden flex flex-col select-none text-[var(--text-primary)] w-full max-w-full sow-scroll">
  <div class="h-[74px] px-6 md:px-8 bg-black/10 border-b border-[var(--glass-border)] flex items-center justify-between gap-4 shrink-0 backdrop-blur-md w-full max-w-full">
    <div class="flex items-center gap-3.5 min-w-0">
      <div 
        class="w-[50px] h-[50px] rounded-full overflow-hidden p-[2px] shadow-md shrink-0"
        style="background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 25%, #050508) 0%, var(--accent) 100%);"
      >
        <div class="w-full h-full rounded-full bg-[#121218] flex items-center justify-center font-bold text-white text-base overflow-hidden">
          {#if userAvatarSrc && !userAvatarFailed}
            <img
              src={userAvatarSrc}
              alt={chatStore.defaultPersona.name}
              class="w-full h-full object-cover"
              onerror={() => { userAvatarFailed = true; }}
            />
          {:else}
            {chatStore.defaultPersona.name[0] || 'U'}
          {/if}
        </div>
      </div>
      <div class="flex flex-col justify-center min-w-0">
        <h1 class="text-[14px] font-bold text-white leading-snug tracking-tight">
          {i18n.t.nav.hub}
        </h1>
        <p class="text-[11px] font-medium text-[var(--text-muted)] leading-none mt-0.5 truncate">
          {hubGreeting || i18n.t.hub.greetingBack.replace('{name}', chatStore.defaultPersona.name)}
        </p>
      </div>
    </div>
    <div class="flex items-center gap-4 shrink-0">
      <div class="h-[44px] px-2 rounded-[22px] bg-white/[0.03] border border-[var(--glass-border)] flex items-center gap-1.5 shadow-sm">
        <button
          type="button"
          onclick={() => nav.setTab('create')}
          use:tooltip={{ text: i18n.t.hub.tooltips.createChar, position: 'bottom' }}
          class="w-[34px] h-[34px] rounded-[17px] flex items-center justify-center text-white/70 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <Plus class="w-4 h-4" />
        </button>
        <button
          type="button"
          onclick={triggerImport}
          use:tooltip={{ text: i18n.t.hub.tooltips.importCard, position: 'bottom' }}
          class="w-[34px] h-[34px] rounded-[17px] flex items-center justify-center text-white/70 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <FolderDown class="w-4 h-4" />
        </button>
        <button
          type="button"
          onclick={handleAddFolder}
          use:tooltip={{ text: i18n.t.hub.tooltips.newFolder, position: 'bottom' }}
          class="w-[34px] h-[34px] rounded-[17px] flex items-center justify-center text-white/70 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <FolderPlus class="w-4 h-4" />
        </button>
      </div>
      <button 
        type="button"
        onclick={() => onlyFavorites = !onlyFavorites}
        use:tooltip={{ 
          text: onlyFavorites 
            ? i18n.t.hub.showAll
            : i18n.t.hub.onlyFavorites, 
          position: 'bottom' 
        }}
        class="h-[44px] px-3.5 rounded-[22px] border transition-all duration-200 flex items-center gap-2 cursor-pointer shrink-0
               {onlyFavorites 
                 ? 'bg-amber-500/20 border-amber-500/50 text-amber-300 shadow-sm shadow-amber-500/10' 
                 : 'bg-white/[0.03] border-[var(--glass-border)] text-white/60 hover:text-white hover:bg-white/[0.08]'}"
        aria-pressed={onlyFavorites}
      >
        <Star class="w-4 h-4 {onlyFavorites ? 'fill-amber-400 text-amber-400' : 'text-white/60'}" />
        <span class="text-xs font-semibold hidden sm:inline">
          {i18n.t.hub.favorites}
        </span>
        {#if favoritesCount > 0}
          <span class="text-[10px] px-1.5 py-0.5 rounded-full font-bold {onlyFavorites ? 'bg-amber-400 text-black' : 'bg-white/10 text-white/70'}">
            {favoritesCount}
          </span>
        {/if}
      </button>
      <div class="relative w-[240px] md:w-[280px] h-[44px] rounded-[22px] bg-white/[0.03] border border-[var(--glass-border)] focus-within:border-[var(--accent)] transition-all flex items-center px-4 shadow-sm">
        <Search class="w-4 h-4 text-white/40 shrink-0 mr-2.5" />
        <input 
          type="text" 
          bind:value={searchQuery}
          placeholder={i18n.t.hub.searchPh} 
          class="w-full bg-transparent text-xs text-white placeholder:text-white/40 outline-none font-medium"
        />
        {#if searchQuery}
          <button 
            onclick={() => searchQuery = ''}
            class="text-white/40 hover:text-white cursor-pointer ml-1 flex items-center"
            aria-label="Clear"
          >
            <X class="w-3 h-3" />
          </button>
        {/if}
      </div>
    </div>
  </div>
  <div class="px-6 md:px-8 py-2.5 flex items-center justify-between gap-3 border-b border-[var(--glass-border)] bg-black/10 shrink-0 w-full max-w-full">
    <div class="relative flex-1 min-w-0 overflow-hidden py-0.5">
      {#if canScrollLeft}
        <div class="absolute left-0 top-0 bottom-0 w-10 bg-gradient-to-r from-[#14141a] to-transparent pointer-events-none z-10 transition-opacity duration-150"></div>
      {/if}
      <div 
        bind:this={folderContainerEl}
        onwheel={handleFolderWheel}
        onscroll={updateFolderScrollBounds}
        class="flex items-center gap-2 overflow-x-auto min-w-0 w-full py-1 no-scrollbar scrollbar-none scroll-smooth"
      >
        {#each chatStore.folders.filter(f => !isFavoritesFolder(f)) as folder}
          {@const isProtected = isAllFolder(folder)}
          <div class="relative group/pill shrink-0 flex items-center">
            <button
              onclick={() => activeFolder = folder}
              class="px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors duration-150 cursor-pointer flex items-center gap-1.5 border
                     {activeFolder === folder 
                       ? 'bg-[var(--accent)] text-[var(--accent-foreground)] font-bold shadow-sm border-transparent' 
                       : 'bg-white/5 text-[var(--text-secondary)] hover:text-white hover:bg-white/10 border-[var(--glass-border)]'}
                     {!isProtected ? 'pr-7' : ''}"
            >
              <Folder class="w-3 h-3 opacity-70" />
              <span>{displayFolder(folder)}</span>
            </button>
            {#if !isProtected}
              <button
                type="button"
                onclick={(e) => handleDeleteFolder(folder, e)}
                use:tooltip={{ text: i18n.t.hub.deleteFolderTip.replace('{name}', folder), position: 'top' }}
                aria-label={i18n.t.hub.deleteFolderAria.replace('{name}', folder)}
                class="absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full flex items-center justify-center text-white/40 hover:text-white hover:bg-rose-500/80 transition-colors duration-150 cursor-pointer"
              >
                <X class="w-2.5 h-2.5" />
              </button>
            {/if}
          </div>
        {/each}
      </div>
      {#if canScrollRight}
        <div class="absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-[#14141a] to-transparent pointer-events-none z-10 transition-opacity duration-150"></div>
      {/if}
    </div>
    <div class="flex items-center gap-2 shrink-0">
      <SowSelect
        bind:value={sortMode}
        options={SORT_OPTIONS}
        onchange={handleSortChange}
        class="w-[170px] sm:w-[185px]"
      />
    </div>
  </div>
  <div class="flex-1 p-8">
    {#if charactersStore.isLoading && sourceCharacters.length === 0}
      <div class="flex flex-col items-center justify-center gap-3 min-h-[280px] text-white/45">
        <Loader2 class="w-6 h-6 animate-spin text-[var(--accent)]" />
        <span class="text-xs font-medium">{i18n.t.hub.loading}</span>
      </div>
    {:else if charactersStore.loadError}
      <div class="mb-5 rounded-2xl border border-rose-500/30 bg-rose-950/25 p-4 flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="text-xs font-bold text-rose-200">{i18n.t.hub.loadError}</p>
          <p class="text-[11px] text-rose-200/70 break-words">{charactersStore.loadError}</p>
        </div>
        <button
          type="button"
          onclick={() => void charactersStore.init()}
          class="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw class="w-3.5 h-3.5" />
          {i18n.t.hub.retry}
        </button>
      </div>
    {/if}
    {#if filteredCharacters.length > 0}
      <div class="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3 justify-items-start">
        {#each filteredCharacters as char (char.id)}
          <CharacterCard
            character={char}
            onSelect={handleSelectCharacter}
            onCall={handleCall}
            onVoice={handleVoice}
            onExpressions={handleExpressions}
            onDelete={handleDelete}
            onFolder={handleFolderMove}
            onToggleFavorite={(c) => { chatStore.toggleFavorite(c.id); }}
            onEdit={handleEditCharacter}
            onDetail={handleDetail}
            onProvider={handleProvider}
          />
        {/each}
      </div>
    {:else}
      <div class="h-full min-h-[420px] flex flex-col items-center justify-center text-center px-4">
        {#if onlyFavorites}
          <div class="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mb-3.5 shadow-inner">
            <Star class="w-7 h-7 text-amber-400 fill-amber-400/30" />
          </div>
          <h2 class="text-xl font-bold text-white tracking-tight mb-2">
            {i18n.t.hub.emptyFavoritesTitle}
          </h2>
          <p class="text-xs text-[var(--text-secondary)] max-w-[480px] leading-relaxed mb-6">
            {i18n.t.hub.emptyFavoritesHint}
          </p>
          <button
            type="button"
            onclick={() => onlyFavorites = false}
            class="h-[40px] px-6 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            {i18n.t.hub.showAllCharacters}
          </button>
        {:else}
          <h2 class="text-xl font-bold text-white tracking-tight mb-2">
            {searchQuery ? i18n.t.hub.emptySearchTitle : i18n.t.hub.emptyCreateTitle}
          </h2>
          <p class="text-xs text-[var(--text-secondary)] max-w-[480px] leading-relaxed mb-8">
            {searchQuery 
              ? i18n.t.hub.emptySearchHint 
              : i18n.t.hub.emptyCreateHint}
          </p>
          <div class="flex items-center gap-3.5">
            <button
              onclick={() => nav.setTab('create')}
              class="h-[46px] px-8 rounded-2xl glass-button-primary text-xs font-bold tracking-wide shadow-lg transition-colors duration-150 flex items-center gap-2 cursor-pointer"
            >
              <UserPlus class="w-4 h-4" />
              <span>{i18n.t.hub.createFirst}</span>
            </button>
            <button
              onclick={triggerImport}
              use:tooltip={{ text: i18n.t.hub.tooltips.importBtn, position: 'top' }}
              class="w-[46px] h-[46px] rounded-2xl bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-[var(--glass-border)] flex items-center justify-center transition-colors duration-150 cursor-pointer shadow-md"
            >
              <Download class="w-5 h-5" />
            </button>
          </div>
        {/if}
      </div>
    {/if}
  </div>
</div>
{#if isDraggingFile}
  <div class="absolute inset-0 z-50 pointer-events-none flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
    <div class="px-10 py-8 rounded-3xl border-2 border-dashed border-[var(--accent)] bg-black/70 shadow-2xl text-center">
      <Download class="w-9 h-9 mx-auto text-[var(--accent-bright)]" />
      <p class="mt-3 text-sm font-bold text-white">{i18n.t.hub.dropHint}</p>
      <p class="mt-1 text-[11px] text-white/55">{i18n.t.hub.dropHintSub}</p>
    </div>
  </div>
{/if}
