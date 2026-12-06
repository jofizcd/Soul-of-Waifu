<script lang="ts">
  import { tick } from 'svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { updateAfterResponse as soulMemoryUpdateAfterResponse, formatSoulMemorySummary } from '../../soul-memory-agent';
  import { i18n } from '../../i18n/translations.svelte';
  import { 
    Send, 
    Square, 
    Paperclip, 
    Clapperboard, 
    User, 
    Wrench, 
    Brain, 
    NotebookPen,
    Users, 
    X,
    Image as ImageIcon,
    FileText
  } from 'lucide-svelte';
  import { tooltip } from '../../utils/tooltip';
  import { pickFiles } from '../../utils/fileDialog';
  import { readFileAsFileObject } from '../../utils/file-content';
  import { isTauri } from '../../ipc';
  import {
    CHAT_INPUT_EXPAND_THRESHOLD_PX,
    CHAT_INPUT_MAX_HEIGHT_PX,
  } from '../../chat-constants';
  import { MAX_ATTACHMENT_BYTES } from '../../chat-attachments';
  let inputText = $state('');
  let textareaEl: HTMLTextAreaElement | null = $state(null);
  let fileInputEl: HTMLInputElement | null = $state(null);
  let isDirectorNoteOpen = $state(false);
  let directorNoteText = $state('');
  let toolsEnabled = $derived(!!(settingsStore as any)?.tools?.enableToolCalling);
  let isImpersonating = $state(false);
  let isForcingMemory = $state(false);
  let isExpanded = $state(false);
  function autoResize() {
    if (textareaEl) {
      textareaEl.style.height = 'auto';
      textareaEl.style.height = `${Math.min(textareaEl.scrollHeight, CHAT_INPUT_MAX_HEIGHT_PX)}px`;
      isExpanded = textareaEl.scrollHeight > CHAT_INPUT_EXPAND_THRESHOLD_PX;
    }
  }
  function handleKeydown(e: KeyboardEvent) {
    if (e.repeat) return;
    if (e.key === 'Enter' && !e.shiftKey && !(e as KeyboardEvent).isComposing) {
      e.preventDefault();
      submitMessage();
    }
  }
  function submitMessage() {
    if (chatStore.isStreaming) {
      chatStore.stopStreaming();
      return;
    }
    if (!inputText.trim() && chatStore.pendingAttachments.length === 0) {
      if (directorNoteText.trim()) {
        chatStore.directorNote = directorNoteText.trim();
      }
      chatStore.continueStory();
      chatStore.requestScrollToBottom();
      directorNoteText = '';
      isDirectorNoteOpen = false;
      return;
    }
    if (directorNoteText.trim()) {
      chatStore.directorNote = directorNoteText.trim();
    }
    chatStore.sendMessage(inputText);
    chatStore.requestScrollToBottom();
    inputText = '';
    directorNoteText = '';
    isDirectorNoteOpen = false;
    if (textareaEl) {
      textareaEl.style.height = 'auto';
      isExpanded = false;
    }
  }
  const ATTACH_EXTENSIONS = [
    'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif',
    'txt', 'md', 'markdown', 'json', 'csv', 'log', 'yaml', 'yml', 'xml',
    'py', 'js', 'ts', 'html', 'css', 'ini', 'cfg', 'pdf', 'docx',
  ];
  async function handleAttachClick() {
    if (isTauri()) {
      try {

        const paths = await pickFiles({
          title: i18n.t.chatwidgets.input.attachPickerTitle,
          filters: [{ name: i18n.t.chatwidgets.input.attachFilesFilter, extensions: ATTACH_EXTENSIONS }],
        });
        if (paths.length === 0) return;
        const files: File[] = [];
        for (const path of paths) {
          try {
            files.push(await readFileAsFileObject(path, MAX_ATTACHMENT_BYTES));
          } catch (err) {
            console.warn('[InputBar] attachment read failed:', err);
          }
        }
        if (files.length > 0) await chatStore.addPendingAttachments(files);
        textareaEl?.focus();
      } catch (err) {
        console.warn('[InputBar] attachment picker failed:', err);
      }
      return;
    }
    fileInputEl?.click();
  }
  async function handleFileSelected(e: Event) {
    const target = e.target as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      await chatStore.addPendingAttachments(Array.from(target.files));
      target.value = '';
      textareaEl?.focus();
    }
  }
  async function handlePaste(e: ClipboardEvent) {
    const files = Array.from(e.clipboardData?.files || []).filter((f) => f.size > 0);
    if (files.length === 0) return;
    await chatStore.addPendingAttachments(files);
    if (!e.clipboardData?.getData('text/plain')) e.preventDefault();
  }
  async function handleImpersonate() {
    if (isImpersonating || chatStore.isStreaming) return;
    isImpersonating = true;
    try {
      const draft = await chatStore.impersonate();
      if (draft) {
        inputText = draft;
        await tick();
        autoResize();
        textareaEl?.focus();
      }
    } finally {
      isImpersonating = false;
    }
  }
  async function handleForceMemory() {
    if (isForcingMemory || chatStore.isStreaming) return;
    const shard: any = charactersStore.activeShard;
    const character: string = shard?.character_name || '';
    const chat: string = shard?.current_chat || 'default';
    if (!character) {
      sow_toast(i18n.t.chatwidgets.input.memSelectChar, 'Soul Memory', 'warning', 2500);
      return;
    }
    isForcingMemory = true;
    sow_toast(i18n.t.chatwidgets.input.memStarted, 'Soul Memory', 'info', 2500);
    try {
      const res = await soulMemoryUpdateAfterResponse(character, chat, { force: true });
      if (res.status === 'ok') {
        const summary = formatSoulMemorySummary(res.changes, i18n.t.chatwidgets.input);
        if (summary) {
          sow_toast(i18n.t.chatwidgets.input.memSyncForced.replace('{extra}', `: ${summary}`), 'Soul Memory', 'success', 3500);
        } else {
          sow_toast(i18n.t.chatwidgets.input.memSyncEmpty, 'Soul Memory', 'info', 3000);
        }
      } else if (res.status === 'no_change') {
        sow_toast(i18n.t.chatwidgets.input.memNoChange, 'Soul Memory', 'info', 3000);
      } else if (res.status === 'parse_failed') {
        sow_toast(i18n.t.chatwidgets.input.memParseFailed, 'Soul Memory', 'error', 4000);
      } else if (res.status === 'accumulating') {
        sow_toast(i18n.t.chatwidgets.input.memAccumulating.replace('{detail}', res.detail || i18n.t.chatwidgets.input.memAccumDefault), 'Soul Memory', 'info', 3000);
      } else if (res.status === 'error') {
        sow_toast(i18n.t.chatwidgets.input.memError.replace('{detail}', res.detail || i18n.t.chatwidgets.input.memErrorDefault), 'Soul Memory', 'error', 4000);
      } else {
        sow_toast(i18n.t.chatwidgets.input.memSkipped.replace('{detail}', res.detail || res.status), 'Soul Memory', 'info', 2500);
      }
    } catch (err: any) {
      sow_toast(i18n.t.chatwidgets.input.memError.replace('{detail}', err?.message || err), 'Soul Memory', 'error', 4000);
    } finally {
      isForcingMemory = false;
    }
  }
  function handleOpenAuthorNotes() {
    dialogStore.openModal('author_notes');
  }
  function handleSwitchPersona() {
    dialogStore.openModal('persona_picker');
  }
  function toggleTools() {
    const tools: any = (settingsStore as any)?.tools;
    if (!tools || typeof tools.enableToolCalling !== 'boolean') return;
    tools.enableToolCalling = !tools.enableToolCalling;
    try {
      void (settingsStore as any)?.saveToolCalling?.();
    } catch {}
    sow_toast(
      tools.enableToolCalling ? i18n.t.chatwidgets.input.toolsOn : i18n.t.chatwidgets.input.toolsOff,
      i18n.t.chatwidgets.input.toolsTitle,
      'info'
    );
  }
</script>
<input
  type="file"
  bind:this={fileInputEl}
  onchange={handleFileSelected}
  multiple
  accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,.txt,.md,.markdown,.json,.csv,.log,.yaml,.yml,.xml,.py,.js,.ts,.html,.css,.ini,.cfg,.pdf,.docx"
  class="hidden"
/>
<div class="w-full bg-black/25 backdrop-blur-md border-t border-[var(--glass-border)] p-3 flex flex-col items-center gap-2 select-none z-20">
  {#if isDirectorNoteOpen}
    <div class="w-full max-w-[750px] h-[42px] px-4 rounded-[14px] bg-amber-500/10 border border-amber-500/35 flex items-center gap-3 transition-all animate-in fade-in duration-200">
      <Clapperboard class="w-4 h-4 text-amber-400 shrink-0" />
      <input 
        type="text" 
        bind:value={directorNoteText}
        placeholder={i18n.t.chatwidgets.input.directorPh}
        class="w-full bg-transparent text-xs text-amber-200 placeholder:text-amber-300/45 outline-none font-medium"
      />
        {#if directorNoteText}
          <button 
            onclick={() => directorNoteText = ''}
            class="text-amber-300/50 hover:text-amber-200 cursor-pointer flex items-center"
            aria-label={i18n.t.chatwidgets.input.clearLabel}
          >
            <X class="w-3 h-3" />
          </button>
        {/if}
    </div>
  {/if}
  {#if chatStore.pendingAttachments.length > 0}
    <div class="w-full max-w-[750px] px-2 py-1.5 flex items-center gap-2 overflow-x-auto">
      {#each chatStore.pendingAttachments as file (file.id)}
        <div class="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white/80">
          {#if file.kind === 'image'}
            <ImageIcon class="w-4 h-4 text-[var(--accent-bright)]" />
          {:else}
            <FileText class="w-4 h-4 text-[var(--accent-bright)]" />
          {/if}
          <span class="truncate max-w-[120px] text-[11px] font-mono" title={file.name}>{file.name}</span>
          <button
            onclick={() => chatStore.removePendingAttachment(file.id)}
            class="text-white/40 hover:text-rose-400 ml-1 cursor-pointer flex items-center"
            aria-label={i18n.t.chatwidgets.input.removeLabel}
          >
            <X class="w-3 h-3" />
          </button>
        </div>
      {/each}
    </div>
  {/if}

  <div class="w-full max-w-[820px] flex {isExpanded ? 'items-end' : 'items-center'} justify-center gap-2">
    <button
      type="button"
      onclick={handleSwitchPersona}
      use:tooltip={{ text: i18n.t.chatwidgets.input.personaTip.replace('{name}', chatStore.activePersona.name), position: 'top' }}
      class="w-[36px] h-[36px] rounded-full bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-[var(--glass-border)] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
    >
      <Users class="w-4 h-4" />
    </button>
    {#if settingsStore.modules.enableSoulMemory}
      <button
        type="button"
        onclick={handleForceMemory}
        disabled={isForcingMemory || chatStore.isStreaming}
        use:tooltip={{ text: isForcingMemory ? i18n.t.chatwidgets.input.memAnalyzing : i18n.t.chatwidgets.input.memTip, position: 'top' }}
        class="w-[36px] h-[36px] rounded-full bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-[var(--glass-border)] flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-50"
      >
        <Brain class="w-4 h-4 {isForcingMemory ? 'animate-pulse text-[var(--accent-bright)]' : ''}" />
      </button>
    {/if}
    <button
      type="button"
      onclick={handleOpenAuthorNotes}
      use:tooltip={{ text: i18n.t.chatview.authorNotesTip, position: 'top' }}
      class="w-[36px] h-[36px] rounded-full bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-[var(--glass-border)] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
    >
      <NotebookPen class="w-4 h-4" />
    </button>
    <div class="flex-1 bg-black/40 border border-white/15 focus-within:border-[var(--accent)] rounded-[20px] px-2.5 py-1.5 flex items-end gap-2 transition-colors shadow-inner backdrop-blur-sm">
      <button
        type="button"
        onclick={handleAttachClick}
        use:tooltip={{ text: i18n.t.chatwidgets.input.attachTip, position: 'top' }}
        class="w-[30px] h-[30px] rounded-full hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 mb-0.5"
      >
        <Paperclip class="w-4 h-4" />
      </button>
      <textarea
        bind:this={textareaEl}
        bind:value={inputText}
        oninput={autoResize}
        onkeydown={handleKeydown}
        onpaste={handlePaste}
        rows="1"
        placeholder={i18n.t.chatwidgets.input.messagePh.replace('{name}', chatStore.activePersona.name)}
        style="font-size: var(--bubble-font-size, 14px);"
        class="flex-1 max-h-[160px] min-h-[32px] bg-transparent text-white/90 placeholder:text-white/35 px-1 py-1.5 outline-none resize-none overflow-y-auto leading-relaxed font-sans sow-scroll"
      ></textarea>
      {#if chatStore.isStreaming}
        <button
          type="button"
          onclick={() => chatStore.stopStreaming()}
          use:tooltip={{ text: i18n.t.chatwidgets.input.stopTip, position: 'top' }}
          class="w-[30px] h-[30px] rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-md shadow-rose-900/30 mb-0.5"
        >
          <Square class="w-3.5 h-3.5 fill-white" />
        </button>
      {:else}

        <button
          type="button"
          onclick={submitMessage}
          use:tooltip={{ text: i18n.t.chatwidgets.input.sendTip, position: 'top' }}
          class="w-[30px] h-[30px] rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 mb-0.5
                 {inputText.trim() || chatStore.pendingAttachments.length > 0
                   ? 'send-btn-active'
                   : 'text-white/25 hover:text-white/60 hover:bg-white/10'}"
        >
          <Send class="w-3.5 h-3.5" />
        </button>
      {/if}
    </div>
    <button
      type="button"
      onclick={() => isDirectorNoteOpen = !isDirectorNoteOpen}
      use:tooltip={{ text: i18n.t.chatwidgets.input.directorTip, position: 'top' }}
      class="w-[36px] h-[36px] rounded-full border flex items-center justify-center transition-colors shrink-0 cursor-pointer
             {isDirectorNoteOpen
               ? 'bg-amber-500/25 border-amber-500/80 text-amber-200'
               : 'bg-white/[0.03] hover:bg-amber-500/15 text-white/70 hover:text-amber-300 border-[var(--glass-border)]'}"
    >
      <Clapperboard class="w-4 h-4" />
    </button>
    <button
      type="button"
      onclick={handleImpersonate}
      disabled={isImpersonating || chatStore.isStreaming}
      use:tooltip={{ text: isImpersonating ? i18n.t.chatwidgets.input.impersonatingTip : i18n.t.chatwidgets.input.impersonateTip, position: 'top' }}
      class="w-[36px] h-[36px] rounded-full bg-white/[0.03] hover:bg-emerald-500/15 text-white/70 hover:text-emerald-300 hover:border-emerald-500/40 border border-[var(--glass-border)] flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-50"
    >
      <User class="w-4 h-4 {isImpersonating ? 'animate-pulse' : ''}" />
    </button>
    <button
      type="button"
      onclick={toggleTools}
      use:tooltip={{ text: i18n.t.chatwidgets.input.toolsTip, position: 'top' }}
      class="w-[36px] h-[36px] rounded-full border flex items-center justify-center transition-colors shrink-0 cursor-pointer
             {toolsEnabled
               ? 'bg-sky-500/25 border-sky-500/80 text-sky-200'
               : 'bg-white/[0.03] hover:bg-sky-500/15 text-white/70 hover:text-sky-300 border-[var(--glass-border)]'}"
    >
      <Wrench class="w-4 h-4" />
    </button>
  </div>
</div>
<style>
  .send-btn-active {
    background: var(--accent);
    color: var(--accent-foreground);
    font-weight: 700;
    box-shadow: none;
  }
  .send-btn-active:hover {
    background: var(--accent-bright);
    transform: none;
  }
  .send-btn-active:active {
    transform: none;
  }
</style>
