<script lang="ts">
  import { chatStore } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { ttsStore } from '../../stores/tts.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import ChatActions from './ChatActions.svelte';
  let actions: ChatActions;
  import MessageBubble from './MessageBubble.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { resolveMacrosForDisplay } from '../../utils/prompt-engine';
  import { activeImageChatKey, generateImageForMessage } from '../../utils/image-generation';
  import { buildSpeakParams } from '../../utils/tts-model-registry';
  import { MessageSquareDashed, ArrowDown } from 'lucide-svelte';
  import { appLogger } from '../../utils/logger';
  import {
    CHAT_LIST_INITIAL_WINDOW,
    CHAT_LIST_WINDOW_STEP,
    CHAT_TTS_CACHE_EXTENSIONS,
  } from '../../chat-constants';
  interface Props {
    characterAvatar?: string;
    userAvatar?: string;
  }
  let { characterAvatar, userAvatar }: Props = $props();
  let listContainer: HTMLDivElement | null = $state(null);
  let showScrollBottomButton = $state(false);
  let isPinned = $state(true);
  const INITIAL_WINDOW = CHAT_LIST_INITIAL_WINDOW;
  const STEP = CHAT_LIST_WINDOW_STEP;
  let visibleCount = $state(INITIAL_WINDOW);
  const hiddenCount = $derived(Math.max(0, chatStore.messages.length - visibleCount));
  const visibleMessages = $derived.by(() => {
    const all = chatStore.messages;
    if (all.length <= visibleCount) return all;
    return all.slice(all.length - visibleCount);
  });
  let isExpanding = false;
  function expandWindow() {
    if (isExpanding || !listContainer) return;
    if (visibleCount >= chatStore.messages.length) return;
    isExpanding = true;
    const prevHeight = listContainer.scrollHeight;
    const prevTop = listContainer.scrollTop;
    visibleCount = Math.min(visibleCount + STEP, chatStore.messages.length);
    requestAnimationFrame(() => {
      if (listContainer) {
        const newHeight = listContainer.scrollHeight;
        listContainer.scrollTop = prevTop + (newHeight - prevHeight);
      }
      setTimeout(() => {
        isExpanding = false;
      }, 60);
    });
  }
  function handleScroll() {
    if (!listContainer) return;
    const distanceToBottom = listContainer.scrollHeight - listContainer.scrollTop - listContainer.clientHeight;
    if (distanceToBottom > 180) {
      isPinned = false;
    } else if (distanceToBottom <= 80) {
      isPinned = true;
    }
    showScrollBottomButton = !isPinned;
    if (listContainer.scrollTop < 140 && hiddenCount > 0) {
      expandWindow();
    }
  }
  function scrollToBottom(smooth = false) {
    if (!listContainer) return;
    listContainer.scrollTo({
      top: listContainer.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto'
    });
  }
  function forceScrollBottom(smooth = false) {
    if (!listContainer) return;
    isPinned = true;
    scrollToBottom(smooth);
    requestAnimationFrame(() => {
      if (listContainer) scrollToBottom(smooth);
    });
    setTimeout(() => {
      if (listContainer && isPinned) scrollToBottom(smooth);
    }, 40);
    setTimeout(() => {
      if (listContainer && isPinned) scrollToBottom(smooth);
    }, 120);
    setTimeout(() => {
      if (listContainer && isPinned) scrollToBottom(smooth);
    }, 450);
  }
  let lastChatKey = $state<string>('');
  let lastScrollTrigger = $state<number>(0);
  let lastMessageCount = $state<number>(0);
  let isDragOver = $state(false);
  let dragDepth = 0;
  function handleDragEnter(e: DragEvent) {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    e.preventDefault();
    dragDepth++;
    isDragOver = true;
  }
  function handleDragOver(e: DragEvent) {
    if (!isDragOver) return;
    e.preventDefault();
  }
  function handleDragLeave(e: DragEvent) {
    if (!isDragOver) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) isDragOver = false;
  }
  async function handleDrop(e: DragEvent) {
    if (!isDragOver) return;
    e.preventDefault();
    dragDepth = 0;
    isDragOver = false;
    const files = Array.from(e.dataTransfer?.files || []).filter((f) => f.size > 0);
    if (files.length > 0) await chatStore.addPendingAttachments(files);
  }
  $effect(() => {
    const chatKey = `${chatStore.activeCharacterId || ''}:${chatStore.activeChatId || ''}`;
    if (chatKey !== lastChatKey) {
      lastChatKey = chatKey;
      lastMessageCount = chatStore.messages.length;
      lastScrollTrigger = chatStore.scrollTrigger;
      isPinned = true;
      visibleCount = INITIAL_WINDOW;
      forceScrollBottom(false);
      return;
    }
    const trigger = chatStore.scrollTrigger;
    const count = chatStore.messages.length;
    const lastMsg = count > 0 ? chatStore.messages[count - 1] : null;
    const textLen = lastMsg?.text?.length || 0;
    const thoughtLen = lastMsg?.thought?.length || 0;
    const isStreaming = chatStore.isStreaming;
    if (trigger !== lastScrollTrigger) {
      lastScrollTrigger = trigger;
      isPinned = true;
      forceScrollBottom(false);
      return;
    }
    if (count > lastMessageCount) {
      lastMessageCount = count;
      if (isPinned) forceScrollBottom(false);
      return;
    }
    lastMessageCount = count;
    if (listContainer && isPinned) {
      listContainer.scrollTop = listContainer.scrollHeight;
    }
  });
  function handleVariantChange(messageId: string, direction: -1 | 1) {
    chatStore.cycleVariant(messageId, direction);
  }
  function speakOptsFor(msg: { text: string; senderName: string }) {
    const shard: any = charactersStore.activeShard;
    const voiceOf = { ...(chatStore.activeCharacter as any), ...(shard || {}) };
    const spoken = resolveMacrosForDisplay(
      msg.text,
      chatStore.activeCharacter?.name || msg.senderName || '',
      chatStore.activePersona?.name || '',
      chatStore.activePersona?.description || '',
      {
        variablesState: chatStore.activeVariablesState,
        sowVariables: chatStore.activeVariables,
      },
    );
    return {
      spoken,
      opts: {
        voiceType: shard?.voice_type || (chatStore.activeCharacter as any)?.voice_type,
        mode: (settingsStore as any)?.system?.ttsVoicingMode || 'Voice Everything',
        customRegex: (settingsStore as any)?.system?.ttsCustomRegex || '',
        langHint: i18n.t.chatview.locale,
        volume: shard?.tts_volume ?? (chatStore.activeCharacter as any)?.tts_volume ?? 100,
        speak: buildSpeakParams(voiceOf),
      },
    };
  }
  async function handleReplayAudio(messageId: string) {
    const msg = chatStore.messages.find(m => m.id === messageId);
    if (!msg) return;
    if (ttsStore.isSpeaking(messageId)) {
      ttsStore.pause();
      return;
    }
    if (ttsStore.isPaused(messageId)) {
      await ttsStore.resume();
      return;
    }
    const { spoken, opts } = speakOptsFor(msg);
    if (msg && msg.tts_audio && msg.tts_audio.length > 0) {
      const first = msg.tts_audio[0];
      const playable = first && (first.startsWith('data:') || first.startsWith('blob:') ||
        (CHAT_TTS_CACHE_EXTENSIONS as readonly string[]).some((ext) => first.toLowerCase().split('?')[0].endsWith(ext)));
      if (playable) {
        const played = await ttsStore.playFile(messageId, first, opts.volume);
        if (played) return;
        appLogger.warn('chat', 'Cannot play cached audio, fallback to synthesis');
      }
    }
    const entry = await ttsStore.speakMessage(msg.senderName, messageId, spoken, opts);
    if (entry) msg.tts_audio = [entry];
  }
  async function handleSpeakFresh(messageId: string) {
    const msg = chatStore.messages.find(m => m.id === messageId);
    if (!msg) return;
    const { spoken, opts } = speakOptsFor(msg);
    const entry = await ttsStore.speakMessage(msg.senderName, messageId, spoken, opts);
    if (entry) msg.tts_audio = [entry];
  }
  async function handleDelete(messageId: string) {
    const confirmed = await dialogStore.confirm(
      i18n.t.chatwidgets.list.deleteTitle,
      i18n.t.chatwidgets.list.deleteText,
      i18n.t.chatwidgets.list.deleteConfirm,
      i18n.t.common.dialogCancel,
      true
    );
    if (!confirmed) return;
    const removed = await chatStore.deleteMessage(messageId);
    if (removed > 1) {
      sow_toast(
        i18n.t.chatwidgets.list.deletedMsg.replace('{n}', String(removed)),
        i18n.t.chatwidgets.list.deletedTitle,
        'info',
        2500
      );
    }
  }
  function handleEdit(messageId: string, newText: string) {
    chatStore.editMessage(messageId, newText);
  }
  function handleBranch(messageId: string) {
    chatStore.branchFromMessage(messageId);
  }
  async function handleContinue(messageId: string) {
    const idx = chatStore.messages.findIndex(m => m.id === messageId);
    if (idx === -1) return;
    const tailCount = chatStore.messages.length - idx - 1;
    if (tailCount > 0) {
      const confirmed = await dialogStore.confirm(
        i18n.t.chatwidgets.list.continueTitle,
        i18n.t.chatwidgets.list.continueText.replace('{count}', String(tailCount)),
        i18n.t.chatwidgets.list.continueConfirm,
        i18n.t.common.dialogCancel,
        true
      );
      if (!confirmed) return;
    }
    await chatStore.continueFromMessage(messageId);
  }
  function handleRegenerate(messageId: string) {
    chatStore.regenerateMessage(messageId);
  }
  function handleRetry(messageId: string) {
    chatStore.retryMessage(messageId);
  }
  async function handleGenerateImage(messageId: string) {
    await generateImageForMessage(messageId, { expectedChatKey: activeImageChatKey() });
  }
</script>
<ChatActions bind:this={actions} />
<div class="relative flex-1 w-full min-h-0 overflow-hidden" role="presentation"
  oncontextmenucapture={(event) => actions?.context(event)}>
  <div 
    bind:this={listContainer}
    onscroll={handleScroll}
    ondragenter={handleDragEnter}
    ondragover={handleDragOver}
    ondragleave={handleDragLeave}
    ondrop={handleDrop}
    role="log"
    aria-label={i18n.t.chat.emptyTitle}
    class="w-full h-full overflow-y-auto px-4 py-6 flex flex-col gap-3 items-center sow-scroll"
  >
    {#if chatStore.messages.length === 0}
      <div class="m-auto flex flex-col items-center justify-center text-center p-8 max-w-md rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-md">
        <div
          class="w-12 h-12 rounded-2xl flex items-center justify-center mb-3"
          style="background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--accent-bright, var(--accent));"
        >
          <MessageSquareDashed class="w-6 h-6" />
        </div>
        <h3 class="text-base font-bold text-white">
          {i18n.t.chat.emptyTitle}
        </h3>
        <p class="text-xs text-white/60 mt-1 leading-relaxed">
          {i18n.t.chat.emptySubtitle}
        </p>
      </div>
    {:else}
      {#if hiddenCount > 0}
        <button
          type="button"
          onclick={() => expandWindow()}
          class="self-center px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-white/60 hover:text-white transition-colors cursor-pointer"
        >
          ↑ {hiddenCount} {i18n.t.chatwidgets.list.hiddenMore}
        </button>
      {/if}
      {#each visibleMessages as message, idx (message.id)}
        <MessageBubble 
          {message} 
          {characterAvatar}
          {userAvatar}
          isGreeting={message.id === (chatStore.messages[0]?.id ?? '')}
          onVariantChange={handleVariantChange}
          onReplayAudio={handleReplayAudio}
          onSpeakFresh={handleSpeakFresh}
          onDelete={handleDelete}
          onEdit={handleEdit}
          onBranch={handleBranch}
          onContinue={handleContinue}
          onRegenerate={handleRegenerate}
          onRetry={handleRetry}
          onGenerateImage={handleGenerateImage}
        />
      {/each}
    {/if}
  </div>
  {#if isDragOver}
    <div class="absolute inset-0 z-40 flex items-center justify-center bg-[var(--accent-soft)]/80 backdrop-blur-sm border-2 border-dashed border-[var(--accent)] rounded-xl m-2 pointer-events-none">
      <span class="text-sm font-bold text-[var(--accent-bright)]">{i18n.t.chatwidgets.list.attachDropHint}</span>
    </div>
  {/if}
  {#if showScrollBottomButton}
    <button
      type="button"
      onclick={() => {
        isPinned = true;
        scrollToBottom(true);
      }}
      use:tooltip={{ text: i18n.t.chatwidgets.list.scrollTip, position: 'left' }}
      class="absolute bottom-4 right-8 w-[40px] h-[40px] rounded-full bg-[#1e1e24]/90 hover:bg-[#2d2d34] text-white/85 hover:text-white border border-white/15 flex items-center justify-center shadow-[0_4px_18px_rgba(0,0,0,0.5)] backdrop-blur-md transition-all cursor-pointer z-30 animate-in fade-in zoom-in duration-200"
    >
      <ArrowDown class="w-4 h-4" />
    </button>
  {/if}
</div>
