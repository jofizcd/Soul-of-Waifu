<script lang="ts">
  import SowSelect from '../ui/SowSelect.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { nav } from '../../stores/navigation.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { isTauri, getCharacterShard } from '../../ipc';
  import { normalizeProviderName } from '../../api/chat-client';
  import { resolveAvatarUrl, getAvatarUrlAsync } from '../../utils/avatar';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruModalCharacterDetail, enModalCharacterDetail } from '../../i18n/modal_character_detail';
  import { FOLDER_ALL, isAllFolder, isCustomFolder, isFavoritesFolder, normalizeFolderName } from '../../i18n/chat-folders';
  import {
    MessageSquare,
    Phone,
    Volume2,
    Smile,
    Pencil,
    FolderInput,
    FolderMinus,
    Download,
    Trash2,
    Copy,
    X,
    User,
    Map,
    MessagesSquare,
    History,
    Plus,
    SlidersHorizontal,
    Star,
  } from 'lucide-svelte';
  import { fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  const t = $derived(i18n.pick(ruModalCharacterDetail, enModalCharacterDetail));
  const PROVIDER_OPTIONS = [
    'Local LLM', 'Open AI', 'OpenRouter', 'Mistral AI', 'Anthropic',
    'Google Gemini', 'DeepSeek', 'Grok', 'Qwen', 'Z.AI', 'Player2',
  ];
  const payload = $derived(dialogStore.activeModal.data || {});
  const charId: string = $derived(payload.charId || payload.charName || '');
  const item = $derived(
    charactersStore.characters.find((c) => c.id === charId || c.name === charId) ||
      chatStore.characters.find((c) => c.id === charId || c.name === charId) ||
      null
  );
  const folder = $derived(item ? chatStore.getCharacterFolder(item.id, normalizeFolderName((item as any).folder)) : FOLDER_ALL);
  const displayFolder = (f: string) =>
    isAllFolder(f) ? i18n.t.hub.allFolder : isFavoritesFolder(f) ? i18n.t.hub.favoritesFolder : f;
  let avatarSrc = $state('');
  let avatarFailed = $state(false);
  $effect(() => {
    const av = (item as any)?.avatar as string | undefined;
    const key = item ? `${item.id}::${item.name}` : '';
    avatarFailed = false;
    avatarSrc = av ? resolveAvatarUrl(av) : '';
    if (av) {
      void getAvatarUrlAsync(av).then((u) => {
        const cur = item ? `${item.id}::${item.name}` : '';
        if (u && cur === key) avatarSrc = u;
      });
    }
  });
  let full = $state<any | null>(null);
  $effect(() => {
    const name = item?.name;
    if (!name) {
      full = null;
      return;
    }
    full = null;
    if (isTauri()) {
      void (async () => {
        try {
          full = await getCharacterShard(name);
        } catch {
          full = null;
        }
      })();
    }
  });
  const description = $derived(
    (full?.character_description || '').trim() || (item as any)?.tagline || '',
  );
  const personality = $derived(
    (full?.character_personality || '').trim() || (item as any)?.personality || '',
  );
  const scenario = $derived(
    (full?.scenario || '').trim() || (item as any)?.scenario || '',
  );
  const firstMessage = $derived(
    (full?.first_message || '').trim() || (item as any)?.firstMessage || '',
  );
  const exampleMessages = $derived((full?.example_messages || '').trim());
  const alternateGreetings = $derived(
    Array.isArray(full?.alternate_greetings) ? full.alternate_greetings : [],
  );
  const charTitle = $derived(
    (full?.character_title || '').trim() || description.split('\n')[0].slice(0, 70),
  );
  type DetailPage = 'identity' | 'scenario' | 'examples' | 'chats' | 'actions';
  let page = $state<DetailPage>('identity');
  $effect(() => {
    if (dialogStore.activeModal.type === 'character_detail') page = 'identity';
  });
  async function openChat() {
    if (!item) return;
    const name = item.name || item.id;
    dialogStore.closeModal();
    try {
      await chatStore.openCharacterChat(name);
    } catch (err) {
      console.error('[CharacterDetail] openCharacterChat failed:', err);
      sow_toast(t.toasts.openChatFailed.replace('{error}', String(err)), 'Chat', 'error');
    } finally {
      nav.setTab('chat');
    }
  }
  function openCall() {
    dialogStore.openModal('call_mode', { character: item });
  }
  function openVoice() {
    dialogStore.openModal('voice', { character: item });
  }
  function openExpressions() {
    dialogStore.openModal('expressions', { character: item });
  }
  function openEditor() {
    if (!item) return;
    const name = item.name || item.id;
    dialogStore.closeModal();
    nav.openCharacterEditor(name);
  }
  async function moveFolder() {
    if (!item) return;
    const REMOVE_SENTINEL = '__REMOVE_FROM_FOLDER__';
    const available = chatStore.folders
      .filter((f) => isCustomFolder(f))
      .map((f) => ({ value: normalizeFolderName(f), label: displayFolder(f) }));
    const options = isCustomFolder(folder)
      ? [{ value: REMOVE_SENTINEL, label: t.prompts.removeFromFolderOption }, ...available]
      : available;
    const chosen = await dialogStore.select(
      t.prompts.moveFolderTitle,
      isCustomFolder(folder)
        ? t.prompts.moveFolderPromptInFolder.replace('{name}', item.name).replace('{folder}', displayFolder(folder))
        : t.prompts.moveFolderPromptGeneral.replace('{name}', item.name),
      options,
      folder
    );
    if (!chosen) return;
    if (chosen === REMOVE_SENTINEL) {
      (item as any).folder = FOLDER_ALL;
      chatStore.setCharacterFolder(item.id, FOLDER_ALL);
      sow_toast(t.toasts.removedFromFolder.replace('{name}', item.name), 'Folders', 'info');
    } else {
      (item as any).folder = chosen;
      chatStore.setCharacterFolder(item.id, chosen);
      sow_toast(t.toasts.movedToFolder.replace('{name}', item.name).replace('{folder}', displayFolder(chosen)), 'Folders', 'info');
    }
    dialogStore.openModal('character_detail', payload);
  }
  async function exportCard() {
    if (!item) return;
    const name = item.name;
    if (isTauri()) {
      try {
        const { save } = await import('@tauri-apps/plugin-dialog');
        const target = await save({
          title: t.prompts.exportCardTitle.replace('{name}', name),
          defaultPath: `${name}.png`,
          filters: [
            { name: t.prompts.exportCardPngFilter, extensions: ['png'] },
            { name: t.prompts.exportCardJsonFilter, extensions: ['json'] },
          ],
        });
        if (!target || typeof target !== 'string') {
          return;
        }
        await charactersStore.exportCard(name, target);
        sow_toast(t.toasts.cardExported.replace('{name}', name), 'Export', 'success');
      } catch (err) {
        console.warn('Native export dialog failed:', err);
      }
    }
  }
  async function duplicateCharacter() {
    if (!item) return;
    try {
      const copyName = await charactersStore.duplicateCharacter(item.name);
      if (copyName) {
        sow_toast(t.toasts.charDuplicated.replace('{name}', copyName), 'Library', 'success');
        dialogStore.closeModal();
      } else {
        sow_toast(t.toasts.duplicateFailed.replace('{error}', ''), 'Library', 'error');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sow_toast(t.toasts.duplicateFailed.replace('{error}', msg), 'Library', 'error', 4000);
    }
  }
  async function changeProvider(method: string) {
    if (!item) return;
    const clean = normalizeProviderName(method) ?? 'Local LLM';
    try {
      await charactersStore.setConversationMethod(item.name, clean);
      const chatItem = chatStore.characters.find((c) => c.id === item.id || c.name === item.name);
      if (chatItem) chatItem.provider = clean;
      sow_toast(t.toasts.providerChanged.replace('{name}', item.name).replace('{provider}', clean), 'Provider', 'success', 2000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sow_toast(t.toasts.providerChangeFailed.replace('{error}', msg), 'Provider', 'error', 4000);
    }
  }
  async function deleteCharacter() {
    if (!item) return;
    const name = item.name;
    const id = item.id;
    const confirmed = await dialogStore.confirm(
      t.prompts.deleteCharTitle,
      t.prompts.deleteCharConfirm.replace('{name}', name),
      t.prompts.deleteCharConfirmBtn,
      t.prompts.deleteCharCancelBtn,
      true
    );
    if (confirmed) {
      dialogStore.closeModal();
      await charactersStore.deleteCharacter(name);
      chatStore.deleteCharacter(id);
      sow_toast(t.toasts.charDeleted.replace('{name}', name), 'Library', 'success');
    }
  }
  const btn =
    'w-full px-3 py-2 rounded-xl text-left hover:bg-white/10 flex items-center gap-2.5 cursor-pointer transition-colors text-[13px] text-white/85';
  const iconCls = 'w-4 h-4 text-white/60 shrink-0';
  const isOpen = $derived(dialogStore.activeModal.type === 'character_detail' && !!item);
  function close() {
    dialogStore.closeModal();
  }
  const pageMeta = $derived<Record<DetailPage, { title: string }>>({
    identity: { title: t.tabTitles.identity },
    scenario: { title: t.tabTitles.scenario },
    examples: { title: t.tabTitles.examples },
    chats: { title: t.tabTitles.chats },
    actions: { title: t.tabTitles.actions },
  });
  async function refreshFull() {
    const name = item?.name;
    if (!name || !isTauri()) return;
    try {
      full = await getCharacterShard(name);
    } catch {
      full = null;
    }
  }
  async function ensureActiveChar(): Promise<boolean> {
    const name = item?.name;
    if (!name) return false;
    const shard: any = charactersStore.activeShard;
    if ((shard?.character_name || charactersStore.activeCharacter?.name) !== name) {
      await chatStore.openCharacterChat(name);
    }
    return true;
  }
  async function handleCreateChat() {
    if (!item) return;
    const total = full?.chats ? Object.keys(full.chats).length + 1 : 1;
    const name = await dialogStore.prompt(
      t.prompts.newChatTitle,
      t.prompts.newChatPrompt,
      '',
      t.prompts.newChatPlaceholder.replace('{count}', String(total)),
      t.prompts.newChatCreate,
      t.prompts.newChatCancel,
    );
    if (name === null) return;
    try {
      if (!(await ensureActiveChar())) return;
      const res = await chatStore.createChatInteractive(name || undefined);
      if (!res) return;
      await refreshFull();
      sow_toast(t.toasts.newChatCreated, 'Chat', 'success');
    } catch (err) {
      sow_toast(t.toasts.newChatFailed.replace('{error}', String(err)), 'Chat', 'error');
    }
  }
  async function handleSwitchChat(chatId: string) {
    try {
      if (!(await ensureActiveChar())) return;
      await chatStore.switchChat(chatId);
      await refreshFull();
    } catch (err) {
      sow_toast(t.toasts.switchChatFailed.replace('{error}', String(err)), 'Chat', 'error');
    }
  }
  async function handleDeleteChatSession(chatId: string, chatName: string) {
    const confirmed = await dialogStore.confirm(
      t.prompts.deleteChatTitle,
      t.prompts.deleteChatConfirm.replace('{name}', chatName),
      t.prompts.deleteChatConfirmBtn,
      t.prompts.deleteChatCancelBtn,
      true,
    );
    if (!confirmed) return;
    try {
      if (!(await ensureActiveChar())) return;
      await chatStore.deleteChatSession(chatId);
      await refreshFull();
      sow_toast(t.toasts.deleteChatSuccess, 'Chat', 'success');
    } catch (err) {
      sow_toast(t.toasts.deleteChatFailed.replace('{error}', String(err)), 'Chat', 'error');
    }
  }
  const chatList = $derived.by(() => {
    const active: any = charactersStore.activeShard;
    const shard: any =
      full || (active?.character_name === item?.name ? active : null);
    const chats = shard?.chats || {};
    const cur = shard?.current_chat || 'default';
    return Object.entries(chats).map(([id, c]: [string, any]) => ({
      id,
      name: c?.name || (id === 'default' ? t.chatsTab.defaultChatName : id),
      count: c?.chat_content ? Object.keys(c.chat_content).length : 0,
      created_at: c?.created_at || '',
      current: id === cur,
    }));
  });
</script>
{#if isOpen && item}
  <div
    transition:fade={{ duration: 200, easing: cubicOut }}
    class="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
    onclick={(e) => { if (e.target === e.currentTarget) close(); }}
    onkeydown={(e) => { if (e.key === 'Escape') close(); }}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <div
      transition:scale={{ start: 0.95, duration: 220, easing: cubicOut }}
      class="w-[900px] max-w-[95vw] h-[680px] max-h-[92vh] rounded-2xl overflow-hidden bg-[#0c0c10]/95 border border-white/10 shadow-[0_25px_70px_rgba(0,0,0,0.85)] flex flex-col md:flex-row select-none"
    >
      <div class="w-full md:w-[220px] shrink-0 bg-black/40 border-b md:border-b-0 md:border-r border-white/10 flex flex-col justify-between p-3.5">
        <div class="flex md:flex-col flex-row items-center gap-3">
          <div class="w-14 h-14 md:w-[88px] md:h-[88px] rounded-full overflow-hidden bg-gradient-to-br from-purple-900/60 via-[#1b1b22] to-pink-900/40 shrink-0 border border-white/15 shadow-lg">
            {#if avatarSrc && !avatarFailed}
              <img src={avatarSrc} alt={item.name} onerror={() => (avatarFailed = true)} class="w-full h-full object-cover" />
            {:else}
              <div class="w-full h-full flex items-center justify-center text-xl md:text-3xl font-black text-white/70">
                {(item.name?.[0] || '?').toUpperCase()}
              </div>
            {/if}
          </div>
          <div class="md:text-center min-w-0 flex-1">
            <div class="px-1 text-[10px] font-extrabold tracking-widest text-white/40 uppercase">{t.characterBadge}</div>
            <h3 class="text-sm font-black text-white truncate px-1">{item.name}</h3>
            <p class="text-[11px] text-white/50 leading-snug mt-0.5 line-clamp-2 px-1">{charTitle || t.noCreatorNotes}</p>
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <div class="px-2.5 pt-2 pb-1 text-[10.5px] font-extrabold tracking-widest text-white/40 uppercase">
            {t.configuration}
          </div>
          <div class="flex md:flex-col flex-row gap-1">
            <button type="button" onclick={() => (page = 'identity')}
              class="w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-all cursor-pointer text-left
                     {page === 'identity' ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] font-bold shadow-sm' : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}">
              <User class="w-4 h-4 {page === 'identity' ? 'text-[var(--accent)]' : 'text-white/40'}" />
              <span class="truncate hidden md:inline">{t.tabs.identity}</span>
            </button>
            <button type="button" onclick={() => (page = 'scenario')}
              class="w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-all cursor-pointer text-left
                     {page === 'scenario' ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] font-bold shadow-sm' : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}">
              <Map class="w-4 h-4 {page === 'scenario' ? 'text-[var(--accent)]' : 'text-white/40'}" />
              <span class="truncate hidden md:inline">{t.tabs.scenario}</span>
            </button>
            <button type="button" onclick={() => (page = 'examples')}
              class="w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-all cursor-pointer text-left
                     {page === 'examples' ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] font-bold shadow-sm' : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}">
              <MessagesSquare class="w-4 h-4 {page === 'examples' ? 'text-[var(--accent)]' : 'text-white/40'}" />
              <span class="truncate hidden md:inline">{t.tabs.examples}</span>
            </button>
            <button type="button" onclick={() => (page = 'chats')}
              class="w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-all cursor-pointer text-left
                     {page === 'chats' ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] font-bold shadow-sm' : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}">
              <History class="w-4 h-4 {page === 'chats' ? 'text-[var(--accent)]' : 'text-white/40'}" />
              <span class="truncate hidden md:inline">{t.tabs.chats}</span>
            </button>
            <button type="button" onclick={() => (page = 'actions')}
              class="w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-all cursor-pointer text-left
                     {page === 'actions' ? 'bg-[var(--accent-soft)] border border-[var(--accent-glow)] text-[var(--accent-bright)] font-bold shadow-sm' : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'}">
              <SlidersHorizontal class="w-4 h-4 {page === 'actions' ? 'text-[var(--accent)]' : 'text-white/40'}" />
              <span class="truncate hidden md:inline">{t.tabs.actions}</span>
            </button>
          </div>
        </div>
        <div class="hidden md:flex flex-col gap-1.5 px-1">
          <span class="px-1.5 text-[10px] font-extrabold tracking-widest text-white/40 uppercase">
            {t.actionsTab.conversationMethod}
          </span>
          <SowSelect
            value={normalizeProviderName((item as any).provider) ?? 'Local LLM'}
            options={PROVIDER_OPTIONS}
            onchange={(v) => changeProvider(v)}
          />
        </div>
      </div>
      <div class="flex-1 flex flex-col min-w-0 bg-[#121218]/90 overflow-hidden">
        <div class="h-14 px-6 border-b border-white/10 flex items-center justify-between shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <User class="w-5 h-5 text-[var(--accent)] shrink-0" />
            <h2 class="text-sm font-bold text-white truncate">
              {item.name} — {pageMeta[page].title}
            </h2>
          </div>
          <button
            onclick={close}
            aria-label={t.closeAria}
            class="p-1.5 rounded-xl text-white/40 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
        <div class="flex-1 p-6 overflow-y-auto sow-scroll flex flex-col gap-4 text-xs">
          {#if page === 'identity'}
            <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-1.5">
              <span class="text-[10px] font-bold uppercase tracking-wider text-white/40">{t.sections.description}</span>
              <p class="text-white/85 leading-relaxed whitespace-pre-wrap">{description || '—'}</p>
            </div>
            <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-1.5">
              <span class="text-[10px] font-bold uppercase tracking-wider text-white/40">{t.sections.personality}</span>
              <p class="text-white/85 leading-relaxed whitespace-pre-wrap">{personality || '—'}</p>
            </div>
          {:else if page === 'scenario'}
            <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-1.5">
              <span class="text-[10px] font-bold uppercase tracking-wider text-white/40">{t.sections.firstMessage}</span>
              <p class="text-white/85 leading-relaxed whitespace-pre-wrap italic border-l-2 border-white/15 pl-3">{firstMessage || '—'}</p>
            </div>
            <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-1.5">
              <span class="text-[10px] font-bold uppercase tracking-wider text-white/40">{t.sections.scenario}</span>
              <p class="text-white/85 leading-relaxed whitespace-pre-wrap">{scenario || '—'}</p>
            </div>
          {:else if page === 'examples'}
            <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-1.5">
              <span class="text-[10px] font-bold uppercase tracking-wider text-white/40">{t.sections.exampleMessages}</span>
              <p class="text-white/70 leading-relaxed whitespace-pre-wrap font-mono">{exampleMessages || '—'}</p>
            </div>
            <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-2">
              <span class="text-[10px] font-bold uppercase tracking-wider text-white/40">{t.sections.alternateGreetings.replace('{count}', String(alternateGreetings.length))}</span>
              {#if alternateGreetings.length === 0}
                <p class="text-white/40">—</p>
              {:else}
                {#each alternateGreetings as g, i (i)}
                  <p class="text-white/70 leading-relaxed italic border-l-2 border-white/15 pl-3">"{g}"</p>
                {/each}
              {/if}
            </div>
          {:else if page === 'chats'}
            <button
              type="button"
              onclick={handleCreateChat}
              class="p-3.5 rounded-2xl border border-dashed border-white/20 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] text-xs font-bold text-white/70 hover:text-white flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Plus class="w-4 h-4" /><span>{t.chatsTab.newChatBtn}</span>
            </button>
            {#if chatList.length === 0}
              <p class="text-xs text-white/40">{t.chatsTab.noChats}</p>
            {:else}
              <div class="flex flex-col gap-1.5">
                {#each chatList as c (c.id)}
                  <div
                    class="p-3 rounded-2xl border flex items-center gap-2.5 transition-colors {c.current ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)]' : 'bg-white/[0.02] border-white/10 hover:border-white/20'}"
                  >
                    <button
                      type="button"
                      onclick={() => void handleSwitchChat(c.id)}
                      disabled={c.current}
                      class="flex-1 min-w-0 text-left cursor-pointer disabled:cursor-default"
                    >
                      <div class="text-xs font-bold text-white truncate">{c.name}</div>
                      <div class="text-[11px] text-white/45 font-mono">
                        {t.chatsTab.messagesCount.replace('{count}', String(c.count))}{c.current ? t.chatsTab.currentBadge : ''}
                      </div>
                    </button>
                    {#if !c.current}
                      <button
                        type="button"
                        onclick={() => void handleDeleteChatSession(c.id, c.name)}
                        aria-label={t.chatsTab.deleteAria.replace('{name}', c.name)}
                        class="p-1.5 rounded-lg text-white/40 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 class="w-3.5 h-3.5" />
                      </button>
                    {/if}
                  </div>
                {/each}
              </div>
            {/if}
          {:else}
            <div class="p-2 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col gap-0.5">
              <button type="button" onclick={openChat} class="{btn} bg-[var(--accent)]/15 hover:bg-[var(--accent)]/25 font-bold">
                <MessageSquare class="w-4 h-4 text-[var(--accent-bright)] shrink-0" /><span>{t.actionsTab.openChat}</span>
              </button>
              <button type="button" onclick={openCall} class={btn}>
                <Phone class={iconCls} /><span>{t.actionsTab.call3dMode}</span>
              </button>
              <button type="button" onclick={openVoice} class={btn}>
                <Volume2 class={iconCls} /><span>{t.actionsTab.voiceSettings}</span>
              </button>
              <button type="button" onclick={openExpressions} class={btn}>
                <Smile class={iconCls} /><span>{t.actionsTab.expressions}</span>
              </button>
              <button type="button" onclick={openEditor} class={btn}>
                <Pencil class={iconCls} /><span>{t.actionsTab.editCharacter}</span>
              </button>
              <button type="button" onclick={() => { if (item) chatStore.toggleFavorite(item.id); }} class={btn}>
                <Star class="{iconCls} {item && chatStore.isFavorite(item.id) ? 'fill-amber-400 text-amber-400' : ''}" />
                <span>{item && chatStore.isFavorite(item.id) ? i18n.t.hub.inFavorites : i18n.t.hub.addToFavorites}</span>
              </button>
              <button type="button" onclick={duplicateCharacter} class={btn}>
                <Copy class={iconCls} /><span>{t.actionsTab.duplicateCharacter}</span>
              </button>
              <button type="button" onclick={moveFolder} class={btn}>
                {#if folder && isCustomFolder(folder)}
                  <FolderMinus class={iconCls} /><span>{t.actionsTab.removeFromFolder.replace('{folder}', displayFolder(folder))}</span>
                {:else}
                  <FolderInput class={iconCls} /><span>{t.actionsTab.moveToFolder}</span>
                {/if}
              </button>
              <button type="button" onclick={exportCard} class={btn}>
                <Download class={iconCls} /><span>{t.actionsTab.exportCard}</span>
              </button>
            </div>
            <div class="p-2 rounded-2xl bg-rose-500/[0.06] border border-rose-500/20">
              <button
                type="button"
                onclick={deleteCharacter}
                class="w-full px-3 py-2 rounded-xl text-left hover:bg-rose-500/15 flex items-center gap-2.5 cursor-pointer transition-colors text-[13px] text-rose-300 font-semibold"
              >
                <Trash2 class="w-4 h-4 shrink-0" /><span>{t.actionsTab.deleteCharacter}</span>
              </button>
            </div>
          {/if}
        </div>
      </div>
    </div>
  </div>
{/if}
