<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import { ruCalling, enCalling } from '../../i18n/calling';
  import { ruChatwidgets, enChatwidgets } from '../../i18n/chatwidgets';
  import { callingStore } from '../../stores/calling.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { createAvatarSource } from '../../utils/avatar-source.svelte';
  import { renderChatMarkdown } from '../../utils/markdown';
  import { copyCode, copyTextToClipboard } from '../../utils/copyCode';
  import { tooltip } from '../../utils/tooltip';
  import EmotionBadge from '../chat/EmotionBadge.svelte';
  import { X, Brain, Copy, Check, ArrowDown } from 'lucide-svelte';
  interface Props {
    char?: any;
    onclose?: () => void;
  }
  let { char, onclose }: Props = $props();
  const t = $derived(i18n.pick(ruCalling, enCalling));
  const tWidgets = $derived(i18n.pick(ruChatwidgets, enChatwidgets));
  let scroller: HTMLDivElement | null = $state(null);
  let pinnedToBottom = $state(true);
  let expandedThoughts = $state<Record<string, boolean>>({});
  let copiedThoughtId = $state<string | null>(null);
  const targetChar = $derived(char || callingStore.activeCharacter || chatStore.activeCharacter);
  const charAvatarSrc = createAvatarSource(() => targetChar?.avatar);
  const userAvatarSrc = createAvatarSource(() => chatStore.activePersona?.avatar);
  const charName = $derived(targetChar?.name || 'Character');
  const userName = $derived(chatStore.activePersona?.name || 'User');
  const displayMessages = $derived.by(() => {
    const list: typeof callingStore.messages = [];
    for (const m of callingStore.messages) {
      const prev = list[list.length - 1];
      if (
        prev &&
        prev.sender === m.sender &&
        prev.text.trim() === m.text.trim() &&
        Math.abs(prev.timestamp - m.timestamp) < 5000
      ) {
        continue;
      }
      list.push(m);
    }
    return list;
  });
  function isNearBottom(): boolean {
    if (!scroller) return true;
    return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 48;
  }
  function onScroll() {
    pinnedToBottom = isNearBottom();
  }
  $effect(() => {
    callingStore.messages.length;
    callingStore.streamingAiText;
    if (!pinnedToBottom) return;
    requestAnimationFrame(() => {
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    });
  });
  $effect(() => {
    requestAnimationFrame(() => {
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    });
  });
  $effect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onclose?.();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });
  function jumpToLatest() {
    if (!scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
    pinnedToBottom = true;
  }
  function toggleThought(msgId: string) {
    expandedThoughts[msgId] = !expandedThoughts[msgId];
  }
  async function copyThought(msgId: string, thoughtText: string) {
    if (!thoughtText) return;
    const ok = await copyTextToClipboard(thoughtText);
    if (ok) {
      copiedThoughtId = msgId;
      setTimeout(() => {
        if (copiedThoughtId === msgId) copiedThoughtId = null;
      }, 2000);
    }
  }
  function formatSoWText(text: string): string {
    return renderChatMarkdown(text || '', {
      copy: tWidgets.bubble.copy,
      copied: tWidgets.bubble.copied,
    });
  }
</script>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="fixed inset-y-6 left-1/2 -translate-x-1/2 w-full max-w-3xl max-h-[88vh] z-30 flex flex-col rounded-2xl border border-white/12 bg-[#0c0d14]/80 backdrop-blur-2xl shadow-2xl overflow-hidden"
  role="dialog"
  tabindex="-1"
  aria-modal="true"
  aria-label={t.transcript.title}
  onclick={(e) => e.stopPropagation()}
  onkeydown={(e) => {
    if (e.key === 'Escape') onclose?.();
  }}
>
  <header class="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-3 bg-white/[0.02]">
    <div class="flex items-center gap-2.5 min-w-0">
      <h2 class="text-xs font-mono uppercase tracking-[0.16em] text-white/80 font-semibold truncate">
        {t.transcript.title}
      </h2>
      {#if targetChar?.name}
        <span class="text-[11px] text-white/40 font-mono truncate hidden sm:inline">• {targetChar.name}</span>
      {/if}
      <span class="text-[10px] text-white/35 font-mono shrink-0">({displayMessages.length})</span>
    </div>
    <button
      onclick={() => onclose?.()}
      use:tooltip={{ text: t.transcript.close, position: 'left' }}
      class="p-1.5 rounded-lg text-white/45 transition-colors hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
      aria-label={t.transcript.close}
    >
      <X class="w-4 h-4" />
    </button>
  </header>
  <div
    bind:this={scroller}
    onscroll={onScroll}
    class="sow-scroll flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 flex flex-col gap-3 select-text"
  >
    {#if displayMessages.length === 0 && (!callingStore.isDialogueStreaming || !callingStore.streamingAiText)}
      <div class="m-auto flex flex-col items-center justify-center gap-2 py-16 text-center text-white/30">
        <p class="text-xs font-mono tracking-wide">{t.transcript.empty}</p>
      </div>
    {/if}
    {#each displayMessages as msg (msg.id)}
      {@const isUser = msg.sender === 'user'}
      {@const senderName = msg.senderName || (isUser ? userName : charName)}
      {@const avatarSrc = isUser ? userAvatarSrc : charAvatarSrc}
      <div class="w-full flex flex-col items-center my-1 select-text relative">
        <div class="w-full max-w-[var(--bubble-max-width,720px)] mx-auto flex flex-col relative">
          <div
            class="relative p-3.5 sm:p-4 transition-all duration-200 border border-white/10 shadow-lg w-full backdrop-blur-md"
            style="
              border-radius: var(--bubble-radius, 12px);
              border-bottom-{isUser ? 'right' : 'left'}-radius: 0px;
              background-color: var({isUser ? '--bubble-user-bg' : '--bubble-char-bg'}, {isUser ? 'rgba(38,42,54,0.72)' : 'rgba(20,22,30,0.72)'});
              color: var(--bubble-text, #E8E8E8);
              font-size: var(--bubble-font-size, 14px);
            "
          >
            <div class="flex items-center gap-2.5 pb-2 border-b border-white/[0.06] mb-2.5 select-none">
              <div class="w-[26px] h-[26px] rounded-full overflow-hidden bg-black/40 border border-white/15 shrink-0 flex items-center justify-center shadow-sm">
                {#if avatarSrc.src && !avatarSrc.failed}
                  <img
                    src={avatarSrc.src}
                    alt={senderName}
                    onerror={() => avatarSrc.markFailed()}
                    class="w-full h-full object-cover"
                  />
                {:else}
                  <span class="text-[11px] font-bold text-white/70">{(senderName || '?')[0] || '?'}</span>
                {/if}
              </div>
              <span class="text-[12.5px] font-bold text-white/90 tracking-tight">
                {senderName}
              </span>
              <span class="text-[10px] text-white/40 font-mono">
                {Number.isFinite(msg.timestamp) ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
              </span>
              {#if msg.emotion && String(msg.emotion).toLowerCase() !== 'neutral'}
                <EmotionBadge emotion={msg.emotion} />
              {/if}
              {#if msg.isInterrupted}
                <span class="px-1.5 py-0.2 rounded text-[9px] uppercase tracking-wider font-bold font-mono border border-amber-500/30 bg-amber-500/15 text-amber-300">
                  {t.bargeInInterrupted}
                </span>
              {/if}
            </div>
            {#if msg.thought}
              {@const isExpanded = !!expandedThoughts[msg.id]}
              <div class="mb-3 rounded-xl border border-white/10 bg-black/40 overflow-hidden text-xs shadow-lg">
                <div
                  class="flex items-center justify-between px-3 py-1.5 border-b border-white/5"
                  style="background: color-mix(in srgb, var(--accent) 15%, rgba(0,0,0,0.4));"
                >
                  <button
                    type="button"
                    onclick={() => toggleThought(msg.id)}
                    class="flex items-center gap-1.5 font-mono text-[11px] transition-colors cursor-pointer"
                    style="color: var(--accent-bright, var(--accent));"
                  >
                    <Brain class="w-3.5 h-3.5 shrink-0" style="color: var(--accent);" />
                    <span>{isExpanded ? tWidgets.bubble.thinkingHide : tWidgets.bubble.thinkingShow}</span>
                  </button>
                  <button
                    type="button"
                    onclick={() => copyThought(msg.id, msg.thought || '')}
                    class="text-[10px] px-2 py-0.5 rounded transition-colors cursor-pointer flex items-center gap-1 font-mono hover:text-white"
                    style="background: color-mix(in srgb, var(--accent) 15%, transparent); color: var(--accent-bright, var(--accent));"
                  >
                    {#if copiedThoughtId === msg.id}
                      <Check class="w-3 h-3 text-emerald-400" />
                      <span class="text-emerald-300">{tWidgets.bubble.thoughtCopied}</span>
                    {:else}
                      <Copy class="w-3 h-3" />
                      <span>{tWidgets.bubble.copyThoughtBtn}</span>
                    {/if}
                  </button>
                </div>
                {#if isExpanded}
                  <div
                    class="p-3 text-white/70 italic leading-relaxed font-sans whitespace-pre-wrap text-[12.5px]"
                    style="background: color-mix(in srgb, var(--accent) 8%, rgba(0,0,0,0.3));"
                  >
                    {msg.thought}
                  </div>
                {/if}
              </div>
            {/if}
            <div
              class="leading-relaxed select-text break-words"
              style="font-size: var(--bubble-font-size, 14px); line-height: 1.6;"
              use:copyCode
            >
              {@html formatSoWText(msg.text)}
            </div>
          </div>
        </div>
      </div>
    {/each}
    {#if callingStore.isDialogueStreaming && callingStore.streamingAiText && (!displayMessages.length || displayMessages[displayMessages.length - 1].text.trim() !== callingStore.streamingAiText.trim())}
      <div class="w-full flex flex-col items-center my-1 select-text relative">
        <div class="w-full max-w-[var(--bubble-max-width,720px)] mx-auto flex flex-col relative">
          <div
            class="relative p-3.5 sm:p-4 transition-all duration-200 border border-white/10 shadow-lg w-full backdrop-blur-md"
            style="
              border-radius: var(--bubble-radius, 12px);
              border-bottom-left-radius: 0px;
              background-color: var(--bubble-char-bg, rgba(20,22,30,0.72));
              color: var(--bubble-text, #E8E8E8);
              font-size: var(--bubble-font-size, 14px);
            "
          >
            <div class="flex items-center gap-2.5 pb-2 border-b border-white/[0.06] mb-2.5 select-none">
              <div class="w-[26px] h-[26px] rounded-full overflow-hidden bg-black/40 border border-white/15 shrink-0 flex items-center justify-center shadow-sm">
                {#if charAvatarSrc.src && !charAvatarSrc.failed}
                  <img
                    src={charAvatarSrc.src}
                    alt={charName}
                    onerror={() => charAvatarSrc.markFailed()}
                    class="w-full h-full object-cover"
                  />
                {:else}
                  <span class="text-[11px] font-bold text-white/70">{(charName || '?')[0] || '?'}</span>
                {/if}
              </div>
              <span class="text-[12.5px] font-bold text-white/90 tracking-tight">{charName}</span>
              <span class="text-[10px] text-white/40 font-mono animate-pulse">●</span>
            </div>
            <div
              class="leading-relaxed select-text break-words"
              style="font-size: var(--bubble-font-size, 14px); line-height: 1.6;"
              use:copyCode
            >
              {@html formatSoWText(callingStore.streamingAiText)}<span
                class="inline-block w-1.5 h-3.5 ml-1 animate-pulse rounded-sm align-middle"
                style="background-color: var(--accent);"
              ></span>
            </div>
          </div>
        </div>
      </div>
    {/if}
  </div>
  {#if !pinnedToBottom}
    <button
      onclick={jumpToLatest}
      class="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 border border-white/15 bg-[#141620]/90 backdrop-blur-md px-3.5 py-1.5 rounded-full text-xs font-mono text-white/80 shadow-xl transition-all hover:text-white hover:bg-white/15 cursor-pointer z-10"
    >
      <ArrowDown class="w-3.5 h-3.5" />
      <span>{i18n.t.calling.transcript.latest}</span>
    </button>
  {/if}
</div>
