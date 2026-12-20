<script lang="ts">
  import { promptText } from "../../i18n/prompt-system";
  import { onMount, onDestroy } from 'svelte';
  import { fly, fade } from 'svelte/transition';
  import MessageList from '../chat/MessageList.svelte';
  import InputBar from '../chat/InputBar.svelte';
  import TokenBudgetBar from '../chat/TokenBudgetBar.svelte';
  import AmbientPopover from '../chat/AmbientPopover.svelte';
  import VisualizationPanel from '../chat/VisualizationPanel.svelte';
  import CharacterStatusHud from '../chat/CharacterStatusHud.svelte';
  import VariableChangeToast from '../chat/VariableChangeToast.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { ambientStore } from '../../stores/ambient.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { nav } from '../../stores/navigation.svelte';
  import { memoryStore } from '../../stores/memory.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { LEGACY_DEFAULT_CHAT_NAME } from '../../i18n/chat-folders';
  import { tooltip } from '../../utils/tooltip';
  import {
    Volume2,
    VolumeX,
    Image as ImageIcon,
    Brain,
    Activity,
    MoreHorizontal,
    ScrollText,
    Download,
    Trash2,
    Mic,
    Plus,
    User,
    History,
    Smile,
    Upload,
    Pencil,
    FileText,
    Check,
    ChevronDown,
  } from 'lucide-svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { getProviderMeta } from '../../utils/providers';
  import { pickSavePath, pickFile } from '../../utils/fileDialog';
  import { saveExportedText } from '../../utils/saveExport';
  import { isTauri, getAppRootDir, saveTextFile, readTextFile } from '../../ipc';
  import { appLogger } from '../../utils/logger';
  import { CHAT_EXPORTS_DIR } from '../../chat-constants';
  const char = $derived(chatStore.activeCharacter);
  const charAvatarSrc = $derived(resolveAvatarUrl(char.avatar));
  const userAvatarSrc = $derived(resolveAvatarUrl(chatStore.activePersona?.avatar));
  const charSubtitle = $derived.by(() => {
    if (char?.tagline?.trim()) return char.tagline.trim();
    const rawDesc = char?.descriptionSnippet || char?.description || '';
    const cleanDesc = rawDesc.replace(/\s+/g, ' ').trim();
    if (!cleanDesc) return '';
    return cleanDesc.length > 100 ? cleanDesc.slice(0, 97) + '...' : cleanDesc;
  });
  const charDescFull = $derived.by(() => {
    if (char?.tagline?.trim()) return char.tagline.trim();
    const rawDesc = char?.descriptionSnippet || char?.description || '';
    const cleanDesc = rawDesc.replace(/\s+/g, ' ').trim();
    if (!cleanDesc) return '';
    return cleanDesc.length > 500 ? cleanDesc.slice(0, 497) + '...' : cleanDesc;
  });
  let headerAvatarFailed = $state(false);
  $effect(() => {
    void char.id;
    headerAvatarFailed = false;
  });
  let moreOpen = $state(false);
  let presetSubOpen = $state(false);
  const presetOptions = $derived.by(() => {
    const builtins = ['Standard RP', 'Standard RP RU'];
    let custom: string[] = [];
    try {
      const presets = (settingsStore as any)?.userData?.presets || {};
      custom = Object.keys(presets).filter(
        (k) => k !== 'Standard RP' && k !== 'Standart RP' && k !== 'Standard RP RU' && k !== 'Standart RP RU' && k !== 'preset_rp'
      );
    } catch { custom = []; }
    return [...builtins, ...custom];
  });
  const currentPreset = $derived.by(() => {
    try {
      const shard: any = charactersStore.activeShard;
      return settingsStore.resolveSystemPromptPreset(shard?.selected_system_prompt_preset);
    } catch { return 'Standard RP'; }
  });
  function openCharacterEditor() {
    moreOpen = false;
    presetSubOpen = false;
    try {
      nav.openCharacterEditor(char?.name);
    } catch (e) {
      appLogger.warn('chatview', `open editor failed: ${String((e as Error)?.message || e).slice(0, 200)}`);
    }
  }
  async function switchPreset(name: string) {
    if (!name || name === charactersStore.activeShard?.selected_system_prompt_preset) {
      presetSubOpen = false;
      return;
    }
    try {
      const shard: any = charactersStore.activeShard;
      if (!shard) throw new Error('no active shard');
      const previous = shard.selected_system_prompt_preset;
      shard.selected_system_prompt_preset = name;
      try {
        await charactersStore.saveActiveShard({ throwOnError: true });
      } catch (error) {
        if (shard.selected_system_prompt_preset === name) shard.selected_system_prompt_preset = previous;
        throw error;
      }
      if (charactersStore.activeShard !== shard || shard.selected_system_prompt_preset !== name) return;
      sow_toast(
        i18n.t.chatview.toasts.presetSwitched.replace('{name}', name),
        i18n.t.chatview.toasts.chatTitle,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sow_toast(i18n.t.chatview.toasts.presetSwitchFail.replace('{error}', msg), i18n.t.chatview.toasts.chatTitle, 'error', 4000);
    } finally {
      presetSubOpen = false;
    }
  }
  const memEmotion = $derived(
    char && memoryStore.charName === char.name
      ? memoryStore.charState?.internal_state?.primary_emotion || ''
      : ''
  );
  const memTrust = $derived(
    char && memoryStore.charName === char.name ? memoryStore.userState?.trust_level || '' : ''
  );
  const hasMemoryContent = $derived(
    char &&
      memoryStore.charName === char.name &&
      ((memoryStore.memoryMd || '').trim().length > 0 ||
        (memoryStore.userMd || '').trim().length > 0 ||
        memoryStore.topics.length > 0)
  );



  let eagerMemoryKey = '';
  $effect(() => {
    const name = char?.name || '';
    const cid = charactersStore.activeShard?.current_chat || 'default';
    if (!name) {
      eagerMemoryKey = '';
      return;
    }
    const key = `${name}::${cid}`;
    if (eagerMemoryKey === key) return;
    eagerMemoryKey = key;
    void memoryStore.loadMemory(name, cid).catch((err) =>
      appLogger.warn('chatview', `eager memory load failed: ${String((err as Error)?.message || err).slice(0, 200)}`),
    );
  });
  $effect(() => {
    const hasCharacters = charactersStore.characters.length > 0 || chatStore.characters.length > 0;
    if (!hasCharacters && chatStore.messages.length > 0) {
      chatStore.clearActiveChat();
    }
  });
  let ambientOpen = $state(false);
  let ambientAnchor = $state({ top: 0, right: 0 });
  let ambientBtn: HTMLButtonElement | null = $state(null);
  let ambientAutostarted = $state(false);
  onMount(async () => {
    const hasCharacters = charactersStore.characters.length > 0 || chatStore.characters.length > 0;
    if (!hasCharacters) {
      chatStore.clearActiveChat();
    } else {
      const activeChar = chatStore.activeCharacter;
      const activeShardChar = charactersStore.activeShard?.character_name;
      if (activeChar?.name && (chatStore.messages.length === 0 || (activeShardChar && activeShardChar !== activeChar.name))) {
        void chatStore.openCharacterChat(activeChar.name);
      }
    }
    try {
      const modules: any = (settingsStore as any).modules;
      if (modules?.enableAmbient && !ambientStore.isPlaying) {
        if (!ambientStore.tracks.length) await ambientStore.refreshTracks();
        const defaultName = String(modules.defaultAmbientTrack || '').trim().toLowerCase();
        const target =
          ambientStore.tracks.find((t) => t.file_name === modules.defaultAmbientTrack)?.file_name
          ?? ambientStore.tracks.find((t) => t.title === modules.defaultAmbientTrack)?.file_name
          ?? (defaultName ? ambientStore.tracks.find((t) => t.file_name.toLowerCase().includes(defaultName) || t.title.toLowerCase().includes(defaultName))?.file_name : undefined)
          ?? ambientStore.tracks[0]?.file_name;
        if (target) {
          await ambientStore.play(
            target,
            (modules.ambientVolume ?? 50) / 100,
            (settingsStore as any).system?.audioOutputDevice,
          );
          ambientAutostarted = ambientStore.isPlaying;
        }
      }
    } catch (e) {
      appLogger.warn('chatview', `ambient autostart failed: ${String((e as Error)?.message || e).slice(0, 200)}`);
    }
  });
  onDestroy(() => {
    ambientAutostarted = false;
    if (ambientStore.isPlaying) {
      ambientStore.stop().catch((e) => appLogger.warn('chatview', `ambient stop on exit failed: ${String((e as Error)?.message || e).slice(0, 200)}`));
    }


    try {
      chatStore.abortActiveTurn();
    } catch (e) {
      appLogger.warn('chatview', `abort on exit failed: ${String((e as Error)?.message || e).slice(0, 200)}`);
    }
  });
  async function handleClearHistory() {
    const choice = await dialogStore.confirmWithExtra(
      i18n.t.chatview.clearTitle,
      i18n.t.chatview.clearText,
      i18n.t.chatview.clearConfirm,
      i18n.t.chatview.clearWithMemory,
      i18n.t.common.dialogCancel,
      true
    );
    if (choice !== 'cancel') {
      await chatStore.clearHistory(true);
      if (choice === 'extra') {
        try {
          await chatStore.clearSoulMemoryAndSummary();
          sow_toast(
            i18n.t.chatview.toasts.historyAndMemoryCleared,
            i18n.t.chatview.toasts.chatTitle,
            'info'
          );
        } catch (e) {
          sow_toast(
            e instanceof Error ? e.message : String(e),
            i18n.t.chatview.toasts.chatTitle,
            'error'
          );
        }
      } else {
        sow_toast(i18n.t.chatview.toasts.historyCleared, i18n.t.chatview.toasts.chatTitle, 'info');
      }
    }
    moreOpen = false;
  }
  function openWallpaper() {
    moreOpen = false;
    dialogStore.openModal('wallpaper');
  }
  function openSoulMemory() {
    moreOpen = false;
    dialogStore.openModal('soul_memory', {
      character: char,
      chatId: chatStore.activeChatId || 'default',
    });
  }
  function openVoice() {
    moreOpen = false;
    dialogStore.openModal('voice', { character: char });
  }
  function openCharacterInfo() {
    moreOpen = false;
    dialogStore.openModal('character_detail', { charName: char.name });
  }
  async function handleNewChat() {
    moreOpen = false;
    try {
      const res = await chatStore.createChatInteractive();
      if (!res) return;
      sow_toast(i18n.t.chatview.toasts.chatCreated, i18n.t.chatview.toasts.chatTitle, 'success');
    } catch (err) {
      sow_toast(i18n.t.chatview.toasts.chatCreateFail.replace('{error}', String(err)), i18n.t.chatview.toasts.chatTitle, 'error');
    }
  }
  async function handleRenameChat(chatId: string, currentName: string) {
    const newName = await dialogStore.prompt(
      i18n.t.chatview.renameChatTitle,
      i18n.t.chatview.chatNameLabel,
      currentName,
      i18n.t.chatview.chatNamePlaceholder,
    );
    if (newName && newName.trim()) {
      try {
        await chatStore.renameChatSession(chatId, newName.trim());
        sow_toast(i18n.t.chatview.chatRenamed, i18n.t.chatview.toasts.chatTitle, 'success');
      } catch (err) {
        sow_toast(i18n.t.chatview.renameChatError.replace('{error}', String(err)), i18n.t.chatview.toasts.chatTitle, 'error');
      }
    }
  }

  async function handleDeleteChat(chatId: string, chatName: string) {
    const confirmed = await dialogStore.confirm(
      i18n.t.chatview.deleteChatTitle,
      i18n.t.chatview.deleteChatText.replace('{name}', chatName),
      i18n.t.common.dialogConfirm,
      i18n.t.common.dialogCancel,
      true
    );
    if (confirmed) {
      try {
        await chatStore.deleteChatSession(chatId);
        sow_toast(i18n.t.chatview.chatDeleted, i18n.t.chatview.toasts.chatTitle, 'success');
      } catch (err) {
        sow_toast(i18n.t.chatview.deleteChatError.replace('{error}', String(err)), i18n.t.chatview.toasts.chatTitle, 'error');
      }
    }
  }

  async function handleSwitchChat(chatId: string) {
    moreOpen = false;
    try {
      await chatStore.switchChat(chatId);
    } catch (err) {
      sow_toast(i18n.t.chatview.toasts.chatSwitchFail.replace('{error}', String(err)), i18n.t.chatview.toasts.chatTitle, 'error');
    }
  }
  const chatList = $derived.by(() => {
    const shard: any = charactersStore.activeShard;
    const chats = shard?.chats || {};
    const cur = shard?.current_chat || 'default';
    return Object.entries(chats).map(([id, c]: [string, any]) => ({
      id,
      name: c?.name && c.name !== LEGACY_DEFAULT_CHAT_NAME ? c.name : (id === 'default' ? i18n.t.chatview.defaultChatName : id),
      count: c?.chat_content ? Object.keys(c.chat_content).length : 0,
      current: id === cur,
    }));
  });
  function openSummary() {
    moreOpen = false;
    dialogStore.openModal('summary');
  }
  function toggleAmbientPopover() {
    if (ambientOpen) {
      ambientOpen = false;
      return;
    }
    if (ambientBtn) {
      const rect = ambientBtn.getBoundingClientRect();
      ambientAnchor = {
        top: Math.round(rect.bottom + 8),
        right: Math.max(8, Math.round(window.innerWidth - rect.right - 60)),
      };
    }
    ambientOpen = true;
  }
  function shardChat(): any {
    const shard: any = charactersStore.activeShard;
    return shard?.chats?.[shard.current_chat || 'default'];
  }
  function openExpressions() {
    moreOpen = false;
    dialogStore.openModal('expressions', { character: char });
  }
  let importFileInput: HTMLInputElement | null = $state(null);
  async function triggerImport() {
    moreOpen = false;
    if (isTauri()) {
      try {
        const root = await getAppRootDir();
        const defaultDir = root ? `${root.replace(/[/\\]+$/, '')}/${CHAT_EXPORTS_DIR}` : undefined;
        const selected = await pickFile({
          title: i18n.t.chatview.importPickerTitle,
          defaultPath: defaultDir,
          filters: [
            { name: i18n.t.chatview.importFilterName, extensions: ['sowchat', 'json'] }
          ],
        });
        if (!selected) return;
        const text = await readTextFile(selected);
        const data = JSON.parse(text);
        await chatStore.importChatSession(data);
        const fileName = selected.split(/[/\\]/).pop() || '';
        sow_toast(i18n.t.chatview.toasts.dialogImported.replace('{name}', data.chat_name || fileName), i18n.t.chatview.toasts.importTitle, 'success');
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        sow_toast(i18n.t.chatview.toasts.importFail.replace('{error}', msg), i18n.t.chatview.toasts.importTitle, 'error', 4000);
        return;
      }
    }
    importFileInput?.click();
  }
  async function handleImportFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      await chatStore.importChatSession(data);
      sow_toast(i18n.t.chatview.toasts.dialogImported.replace('{name}', data.chat_name || file.name), i18n.t.chatview.toasts.importTitle, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sow_toast(i18n.t.chatview.toasts.importFail.replace('{error}', msg), i18n.t.chatview.toasts.importTitle, 'error', 4000);
    } finally {
      input.value = '';
    }
  }
  async function exportSowChat() {
    moreOpen = false;
    const shard: any = charactersStore.activeShard;
    const chat = shardChat();
    if (!chat || !shard) {
      sow_toast(i18n.t.chatview.toasts.noChatToExport, i18n.t.chatview.toasts.exportTitle, 'info');
      return;
    }
    const backup = {
      version: '1.0',
      format: 'sowchat',
      character_name: char.name,
      character_id: char.id,
      exported_at: new Date().toISOString(),
      chat_name: chat.name,
      chat_id: shard.current_chat || 'default',
      summary_text: chat.summary_text || '',
      last_summarized_sequence: chat.last_summarized_sequence || 0,
      author_notes: chat.author_notes || null,
      variables_state: chat.variables_state || {},
      chat_history: chat.chat_history || [],
      chat_content: chat.chat_content || {},
    };
    const safeName = (char.name || 'character').replace(/[/\\?%*:|"<>]/g, '_');
    const safeChatName = (chat.name || 'chat').replace(/[/\\?%*:|"<>]/g, '_');
    const fileName = `${safeName}_${safeChatName}_${Date.now()}.sowchat`;
    const jsonStr = JSON.stringify(backup, null, 2);
    const filters = [
      { name: i18n.t.chatview.exportSowFilter1, extensions: ['sowchat'] },
      { name: i18n.t.chatview.exportSowFilter2, extensions: ['json'] }
    ];
    if (isTauri()) {
      try {
        const root = await getAppRootDir();
        const defaultDir = root ? `${root.replace(/[/\\]+$/, '')}/${CHAT_EXPORTS_DIR}` : '';
        const defaultPath = defaultDir ? `${defaultDir}/${fileName}` : fileName;
        const target = await pickSavePath({
          title: i18n.t.chatview.exportSowTitle,
          defaultPath,
          filters,
        });
        if (!target) return;
        await saveTextFile(target, jsonStr);
        sow_toast(i18n.t.chatview.toasts.backupSavedPath.replace('{path}', target), i18n.t.chatview.toasts.exportTitle, 'success', 3500);
        return;
      } catch (err) {
        appLogger.warn('chatview', `native export failed: ${String((err as Error)?.message || err).slice(0, 200)}`);
        return;
      }
    }
    const saved = await saveExportedText(fileName, jsonStr, {
      title: i18n.t.chatview.exportSowTitle,
      filterName: i18n.t.chatview.exportSowFilter1,
      extensions: ['sowchat', 'json'],
      mime: 'application/json',
    });
    if (!saved) return;
    sow_toast(i18n.t.chatview.toasts.backupSaved, i18n.t.chatview.toasts.exportTitle, 'success');
  }
  const hasSummary = $derived.by(() => {
    const shard: any = charactersStore.activeShard;
    if (!shard?.chats) return false;
    const text = shard.chats[shard.current_chat || 'default']?.summary_text || '';
    return text.trim().length > 0;
  });
  const ambientLabel = $derived(
    ambientStore.isPlaying
      ? `${ambientStore.currentTrack || i18n.t.chatview.ambientDefault} ${Math.round(ambientStore.volume * 100)}%`
      : i18n.t.chatview.ambientMuted
  );
  const hasVariables = $derived(chatStore.activeVariables.length > 0);
  const providerMeta = $derived(getProviderMeta(chatStore.activeProviderName));
  $effect(() => {
    if (!hasVariables && chatStore.isStatusHudOpen) chatStore.isStatusHudOpen = false;
  });
  const chatBgUrl = $derived(resolveAvatarUrl(chatStore.chatWallpaper));
</script>
  <svelte:window onkeydown={(e) => { if (e.key === 'Escape') { moreOpen = false; presetSubOpen = false; ambientOpen = false; } }} />
<div class="flex-1 h-full flex flex-col min-w-0 bg-[var(--bg-base)] overflow-hidden relative select-none text-[var(--text-primary)]">
  {#if chatBgUrl}
    <div
      class="absolute inset-0 bg-cover bg-center transition-all duration-500 pointer-events-none"
      style="background-image: url('{chatBgUrl}'); opacity: {(chatStore.chatWallpaperOpacity ?? 35) / 100};"
    ></div>
  {/if}
  <header class="h-[60px] px-5 bg-black/20 backdrop-blur-md border-b border-[var(--glass-border)] flex items-center justify-between z-20 shrink-0">
    <div class="flex items-center gap-3 min-w-0">
      <button 
        type="button"
        onclick={() => dialogStore.openModal('character_picker')}
        use:tooltip={{ text: i18n.t.chatview.characterPickerTip, position: 'bottom' }}
        class="w-[40px] h-[40px] rounded-full overflow-hidden p-[2px] shadow-md shrink-0 cursor-pointer hover:scale-105 active:scale-95 transition-transform group focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
        style="background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 25%, #050508) 0%, var(--accent) 100%);"
        aria-label={i18n.t.chatview.characterPickerTip}
      >
        {#if charAvatarSrc && !headerAvatarFailed}
          <img
            src={charAvatarSrc}
            alt={char.name}
            onerror={() => (headerAvatarFailed = true)}
            class="w-full h-full rounded-full object-cover group-hover:brightness-110 transition-[filter]"
          />
        {:else}
          <div class="w-full h-full rounded-full bg-[#121218] flex items-center justify-center font-bold text-white text-base">
            {(char.name || 'U')[0]}
          </div>
        {/if}
      </button>
      <div class="flex flex-col justify-center min-w-0">
        <div class="flex items-center gap-2">
          <h2 class="text-[13.5px] font-bold text-white leading-none truncate" use:tooltip={{ text: charDescFull, position: 'bottom' }}>
            {char.name}
          </h2>
        </div>
        <p class="text-[10.5px] font-medium text-[var(--text-muted)] leading-tight mt-1 truncate max-w-[280px]">
          {#if charSubtitle}
            <span class="truncate" use:tooltip={{ text: charDescFull, position: 'bottom' }}>{charSubtitle}</span>
          {/if}
        </p>
      </div>
    </div>
    <div class="flex items-center gap-2 shrink-0">
      <TokenBudgetBar />
      <button
        type="button"
        onclick={() => dialogStore.openModal('provider_picker', { charId: char.id, charName: char.name })}
        use:tooltip={{ text: `${i18n.t.chatview.providerActive.replace('{label}', providerMeta.label)} · ${i18n.t.modalProviderPicker.clickToChange}`, position: 'bottom' }}
        aria-label={i18n.t.modalProviderPicker.selectAria.replace('{provider}', providerMeta.label)}
        class="h-[34px] w-[34px] px-0 rounded-full bg-black/40 hover:bg-black/60 border border-[var(--glass-border)] hover:border-[var(--accent-glow)] flex items-center justify-center text-xs transition-colors cursor-pointer shrink-0 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
      >
        <img
          src={providerMeta.icon}
          alt={providerMeta.label}
          class="w-[18px] h-[18px] rounded-md object-contain bg-white/5 border border-white/10 p-[2px]"
        />
      </button>
    </div>
    <div class="flex items-center gap-2 shrink-0">
      <button
        type="button"
        bind:this={ambientBtn}
        onclick={toggleAmbientPopover}
        use:tooltip={{ text: ambientStore.isPlaying ? i18n.t.chatview.ambientOn.replace('{label}', ambientLabel) : i18n.t.chatview.ambientOff, position: 'bottom' }}
        aria-label={ambientStore.isPlaying ? i18n.t.chatview.ambientOn.replace('{label}', ambientLabel) : i18n.t.chatview.ambientOff}
        class="h-[34px] px-3 rounded-full bg-white/[0.035] hover:bg-sky-500/10 text-white/70 hover:text-white border border-[var(--glass-border)] hover:border-sky-500/35 flex items-center gap-2 transition-colors cursor-pointer text-[11px] font-bold"
      >
        {#if ambientStore.isPlaying}
          <Volume2 class="w-4 h-4 text-sky-300 animate-pulse" />
        {:else}
          <VolumeX class="w-4 h-4" />
        {/if}
        <span class="font-mono max-w-[110px] truncate">{ambientLabel}</span>
      </button>
      {#if ambientOpen}
        <AmbientPopover
          anchorTop={ambientAnchor.top}
          anchorRight={ambientAnchor.right}
          onClose={() => (ambientOpen = false)}
        />
      {/if}
      <button
        type="button"
        onclick={openWallpaper}
        use:tooltip={{ text: i18n.t.chatview.wallpaperTip, position: 'bottom' }}
        aria-label={i18n.t.chatview.wallpaperTip}
        class="w-[36px] h-[36px] rounded-full bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-[var(--glass-border)] flex items-center justify-center transition-colors cursor-pointer"
      >
        <ImageIcon class="w-4 h-4" />
      </button>
      <button
        type="button"
        onclick={openSummary}
        use:tooltip={{ text: i18n.t.chatview.summaryTip, position: 'bottom' }}
        aria-label={i18n.t.chatview.summaryTip}
        class="relative w-[36px] h-[36px] rounded-full bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-[var(--glass-border)] flex items-center justify-center transition-colors cursor-pointer"
      >
        <ScrollText class="w-4 h-4" />
        {#if hasSummary}
          <span class="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[var(--accent)] shadow-sm shadow-[var(--accent)]/50"></span>
        {/if}
      </button>
      {#if settingsStore.modules.enableSoulMemory}
        <button
          type="button"
          onclick={openSoulMemory}
          use:tooltip={{ text: memEmotion ? i18n.t.chatview.soulMemoryActive.replace('{emotion}', String(memEmotion)).replace('{trust}', String(memTrust)) : i18n.t.chatview.soulMemoryTip, position: 'bottom' }}
          aria-label={memEmotion ? i18n.t.chatview.soulMemoryActive.replace('{emotion}', String(memEmotion)).replace('{trust}', String(memTrust)) : i18n.t.chatview.soulMemoryTip}
          class="relative w-[36px] h-[36px] rounded-full bg-white/[0.03] hover:bg-[var(--accent-soft)] text-white/70 hover:text-[var(--accent-bright)] hover:border-[var(--accent)] border border-[var(--glass-border)] flex items-center justify-center transition-colors cursor-pointer"
        >
          <Brain class="w-4 h-4" />
          {#if hasMemoryContent}
            <span class="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[var(--accent)] shadow-sm shadow-[var(--accent)]/50"></span>
          {/if}
        </button>
      {/if}
      {#if hasVariables}
        <button
          type="button"
          onclick={() => chatStore.toggleStatusHud()}
          use:tooltip={{ text: i18n.t.chatview.statusHudTip, position: 'bottom' }}
          class="relative w-[36px] h-[36px] rounded-full {chatStore.isStatusHudOpen ? 'bg-[var(--accent)] text-white border-[var(--accent)] shadow-md shadow-[var(--accent)]/30' : 'bg-white/[0.03] hover:bg-[var(--accent-soft)] text-white/70 hover:text-[var(--accent-bright)] hover:border-[var(--accent)] border-[var(--glass-border)]'} border flex items-center justify-center transition-colors cursor-pointer"
          aria-label={i18n.t.chatview.statusHudTip}
        >
          <Activity class="w-4 h-4" />
          <span class="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400/50"></span>
        </button>
      {/if}
      <div class="relative">
        <button
          type="button"
          onclick={() => (moreOpen = !moreOpen)}
          use:tooltip={{ text: i18n.t.chatview.moreTip, position: 'bottom' }}
          aria-label={i18n.t.chatview.moreTip}
          aria-expanded={moreOpen}
          class="w-[36px] h-[36px] rounded-full bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-[var(--glass-border)] flex items-center justify-center transition-colors cursor-pointer"
        >
          <MoreHorizontal class="w-4 h-4" />
        </button>
        {#if moreOpen}
          <button
            type="button"
            aria-label={i18n.t.common.dialogCancel}
            onclick={() => { moreOpen = false; presetSubOpen = false; }}
            class="fixed inset-0 z-30 cursor-default bg-black/20"
            transition:fade={{ duration: 140 }}
          ></button>
          <div
            class="absolute right-0 top-full pt-2 z-40"
            transition:fly={{ y: -8, duration: 180 }}
          >
            <div class="w-64 rounded-xl bg-[#181820]/95 backdrop-blur-xl border border-white/15 p-1.5 shadow-2xl flex flex-col gap-0.5 text-xs text-white/80">
              <button type="button" onclick={openCharacterInfo} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer">
                <User class="w-3.5 h-3.5 text-white/60" /><span>{i18n.t.chatview.menu.about}</span>
              </button>
              <button type="button" onclick={handleNewChat} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer">
                <Plus class="w-3.5 h-3.5 text-white/60" /><span>{i18n.t.chatview.menu.newChat}</span>
              </button>
              {#if chatList.length > 1}
                <div class="px-2.5 pt-1.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-white/40 flex items-center gap-1.5">
                  <History class="w-3 h-3" /><span>{i18n.t.chatview.menu.myChats}</span>
                </div>
                <div class="flex flex-col gap-0.5 max-h-44 overflow-y-auto sow-scroll">
                  {#each chatList as c (c.id)}
                    <div class="group/chatitem flex items-center rounded-lg transition-colors {c.current ? 'bg-[var(--accent-soft)] text-[var(--accent-bright)] font-bold' : 'hover:bg-white/10 text-white/80'}">
                      <button
                        type="button"
                        onclick={() => void handleSwitchChat(c.id)}
                        disabled={c.current}
                        class="flex-1 min-w-0 px-2.5 py-1.5 text-left flex items-center gap-2 cursor-pointer disabled:cursor-default truncate"
                      >
                        <span class="truncate flex-1">{c.name}</span>
                        <span class="font-mono text-[10px] text-white/40 shrink-0">{c.count}</span>
                      </button>
                      <div class="flex items-center gap-0.5 pr-1 opacity-0 group-hover/chatitem:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onclick={(e) => { e.stopPropagation(); void handleRenameChat(c.id, c.name); }}
                          class="p-1 rounded hover:bg-white/15 text-white/60 hover:text-white cursor-pointer"
                          title={i18n.t.chatview.rename}
                        >
                          <Pencil class="w-3 h-3" />
                        </button>
                        {#if chatList.length > 1}
                          <button
                            type="button"
                            onclick={(e) => { e.stopPropagation(); void handleDeleteChat(c.id, c.name); }}
                            class="p-1 rounded hover:bg-rose-500/20 text-rose-300 hover:text-rose-200 cursor-pointer"
                            title={i18n.t.chatview.delete}
                          >
                            <Trash2 class="w-3 h-3" />
                          </button>
                        {/if}
                      </div>
                    </div>
                  {/each}
                </div>
              {/if}
              <button type="button" onclick={openVoice} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer">
                <Mic class="w-3.5 h-3.5 text-white/60" /><span>{i18n.t.chatview.menu.voice}</span>
              </button>
              <button type="button" onclick={openExpressions} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer">
                <Smile class="w-3.5 h-3.5 text-white/60" /><span>{i18n.t.chatview.menu.expressions}</span>
              </button>
              <button type="button" onclick={openCharacterEditor} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer">
                <Pencil class="w-3.5 h-3.5 text-white/60" /><span>{i18n.t.chatview.menu.editCharacter}</span>
              </button>
              <button
                type="button"
                onclick={() => (presetSubOpen = !presetSubOpen)}
                aria-expanded={presetSubOpen}
                class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer"
              >
                <FileText class="w-3.5 h-3.5 text-white/60" />
                <span class="flex-1 truncate">{i18n.t.chatview.menu.switchPreset}</span>
                <ChevronDown class="w-3.5 h-3.5 text-white/40 shrink-0 transition-transform {presetSubOpen ? 'rotate-180' : ''}" />
              </button>
              {#if presetSubOpen}
                <div class="flex flex-col gap-0.5 max-h-44 overflow-y-auto sow-scroll pl-4">
                  <button type="button" class="text-left text-xs p-2 hover:bg-white/10" onclick={() => void switchPreset('By default')}>
                    {promptText[i18n.localeCode].inherit} · {settingsStore.resolveDefaultSystemPreset()}
                  </button>
                  <span class="text-[11px] px-2 opacity-70">
                    {['By default','Default',''].includes(charactersStore.activeShard?.selected_system_prompt_preset || '') ? (promptText[i18n.localeCode].global) : (promptText[i18n.localeCode].card)} · {currentPreset}
                  </span>
                  {#each presetOptions as p (p)}
                    <button
                      type="button"
                      onclick={() => void switchPreset(p)}
                      class="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 cursor-pointer
                             {p === currentPreset ? 'bg-[var(--accent-soft)] text-[var(--accent-bright)] font-bold' : 'hover:bg-white/10'}"
                    >
                      {#if p === currentPreset}
                        <Check class="w-3.5 h-3.5 shrink-0" />
                      {:else}
                        <span class="w-3.5 h-3.5 shrink-0"></span>
                      {/if}
                      <span class="truncate flex-1">{p}</span>
                    </button>
                  {/each}
                </div>
              {/if}
              <div class="h-[1px] bg-white/10 my-0.5"></div>
              <button type="button" onclick={exportSowChat} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer">
                <Download class="w-3.5 h-3.5 text-white/60" /><span>{i18n.t.chatview.menu.exportSow}</span>
              </button>
              <button type="button" onclick={triggerImport} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer">
                <Upload class="w-3.5 h-3.5 text-white/60" /><span>{i18n.t.chatview.menu.importSow}</span>
              </button>
              <div class="h-[1px] bg-white/10 my-0.5"></div>
              <button type="button" onclick={handleClearHistory} class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-rose-500/15 flex items-center gap-2 cursor-pointer text-rose-300">
                <Trash2 class="w-3.5 h-3.5" /><span>{i18n.t.chatview.menu.clearHistory}</span>
              </button>
            </div>
          </div>
        {/if}
        <input
          type="file"
          accept=".sowchat,.json"
          bind:this={importFileInput}
          onchange={handleImportFile}
          class="hidden"
        />
      </div>
    </div>
  </header>
  <div class="flex-1 flex min-h-0 overflow-hidden relative">
    <div class="flex-1 flex flex-col min-w-0 h-full relative z-10">
      <MessageList characterAvatar={charAvatarSrc} userAvatar={userAvatarSrc} />
      <InputBar />
      <VariableChangeToast />
    </div>
    <VisualizationPanel />
    {#if chatStore.isStatusHudOpen && hasVariables}
      <CharacterStatusHud />
    {/if}
  </div>
</div>
