<script lang="ts">
  import { tick } from 'svelte';
  import { fade, scale } from 'svelte/transition';
  import type { LoungeMessage } from '../../lounge-contracts';
  import { tooltip } from '../../utils/tooltip';
  import { copyTextToClipboard } from '../../utils/copyCode';
  import { sow_toast } from '../../stores/toast.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { renderChatMarkdown } from '../../utils/markdown';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { fallbackAccent } from '../../avatar-accent';
  import { i18n } from '../../i18n/translations.svelte';
  import { loungeStore } from '../../lounge-store.svelte';
  import EmotionBadge from '../chat/EmotionBadge.svelte';
  import {
    Copy,
    Check,
    MoreHorizontal,
    Volume2,
    Edit3,
    Trash2,
    RotateCcw,
    Play,
    User,
    Brain,
  } from 'lucide-svelte';
  interface Props {
    message: LoungeMessage;
    accent?: string;
    onRetry?: (id: string) => void;
    onDelete?: (id: string) => void;
    onEdit?: (id: string, text: string) => void;
    onSpeak?: (id: string) => void;
    onAbout?: (id: string) => void;
    onContinue?: (id: string) => void;
    onRegenerate?: (id: string) => void;
  }
  let {
    message,
    accent,
    onRetry,
    onDelete,
    onEdit,
    onSpeak,
    onAbout,
    onContinue,
    onRegenerate,
  }: Props = $props();
  const msgStatus = $derived(message.status || (message.error ? 'error' : 'done'));
  const isThinking = $derived(msgStatus === 'thinking');
  const isStreaming = $derived(msgStatus === 'streaming');
  const isUser = $derived(message.senderType === 'user' && message.kind === 'say');
  const isSystem = $derived(message.kind === 'system');
  const isCharacter = $derived(!isUser && !isSystem);
  const accentColor = $derived(accent || fallbackAccent(message.senderAlias));
  let imgFailed = $state(false);
  let isCopied = $state(false);
  let isThoughtExpanded = $state(false);
  let isMenuOpen = $state(false);
  let isEditing = $state(false);
  let editText = $state('');
  const avatarSrc = $derived(
    isUser
      ? resolveAvatarUrl(loungeStore.userAvatar || message.senderSnapshot?.avatarUrl || '')
      : message.senderSnapshot?.avatarUrl
        ? resolveAvatarUrl(message.senderSnapshot.avatarUrl)
        : ''
  );
  let menuBtnEl: HTMLButtonElement | null = $state(null);
  let menuEl: HTMLDivElement | null = $state(null);
  let menuPos = $state({ top: 0, left: 0, openUp: false, ready: false });
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return {
      destroy() {
        if (node.parentNode) node.parentNode.removeChild(node);
      }
    };
  }
  async function openMenu(event?: MouseEvent | HTMLElement) {
    isMenuOpen = true;
    menuPos.ready = false;
    await tick();
    if (!isMenuOpen || !menuEl) {
      isMenuOpen = false;
      return;
    }
    let clientX = 0;
    let clientY = 0;
    if (event && 'clientX' in event && typeof (event as MouseEvent).clientX === 'number') {
      clientX = (event as MouseEvent).clientX;
      clientY = (event as MouseEvent).clientY;
    } else if (menuBtnEl) {
      const r = menuBtnEl.getBoundingClientRect();
      clientX = r.right;
      clientY = r.bottom;
    } else {
      isMenuOpen = false;
      return;
    }
    const h = menuEl.offsetHeight || 280;
    const w = menuEl.offsetWidth || 208;
    const gap = 6;
    const margin = 8;
    const fitsBelow = clientY + gap + h <= window.innerHeight - margin;
    const fitsAbove = clientY - gap - h >= margin;
    const openUp = !fitsBelow && fitsAbove;
    const top = openUp
      ? Math.max(margin, clientY - gap - h)
      : Math.min(clientY + gap, Math.max(margin, window.innerHeight - margin - h));
    const left = Math.max(margin, Math.min(clientX - w + 16, window.innerWidth - w - margin));
    menuPos = { top: Math.round(top), left: Math.round(left), openUp, ready: true };
  }
  function toggleMenu(event?: MouseEvent) {
    if (isMenuOpen) {
      isMenuOpen = false;
    } else {
      event?.stopPropagation();
      void openMenu(menuBtnEl ?? event);
    }
  }
  $effect(() => {
    if (!isMenuOpen) return;
    const onScroll = () => {
      if (isMenuOpen) void openMenu();
    };
    const onResize = () => {
      if (isMenuOpen) void openMenu();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') isMenuOpen = false;
    };
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
    };
  });
  function formatBody(text: string): string {
    return renderChatMarkdown(text || '', {
      copy: i18n.t.chatwidgets.bubble.copy,
      copied: i18n.t.chatwidgets.bubble.copied,
    });
  }
  let renderSnapshot = $state('');
  let lastRenderAt = 0;
  $effect(() => {
    const t = message.content || '';
    if (!isStreaming) {
      if (renderSnapshot !== t) renderSnapshot = t;
      return;
    }
    const now = Date.now();
    if (renderSnapshot !== t && (now - lastRenderAt > 120 || Math.abs(t.length - renderSnapshot.length) > 300)) {
      lastRenderAt = now;
      renderSnapshot = t;
    }
  });
  const renderedText = $derived(isStreaming ? renderSnapshot : message.content || '');
  async function copyText() {
    if (!message.content) return;
    const ok = await copyTextToClipboard(message.content);
    if (!ok) {
      sow_toast(i18n.t.chatwidgets.bubble.copyFail, 'Lounge', 'warning', 2000);
      return;
    }
    isCopied = true;
    setTimeout(() => { isCopied = false; }, 1800);
  }
  function startEditing() {
    editText = message.content;
    isEditing = true;
    isMenuOpen = false;
  }
  function autoResize(node: HTMLTextAreaElement) {
    function resize() {
      node.style.height = 'auto';
      node.style.height = Math.max(56, node.scrollHeight) + 'px';
    }
    requestAnimationFrame(resize);
    node.addEventListener('input', resize);
    return {
      update() { resize(); },
      destroy() { node.removeEventListener('input', resize); }
    };
  }
</script>
<div
  class="w-full flex flex-col items-center my-2 select-none relative"
  role="presentation"
  oncontextmenu={(e) => {
    const t = e.target as HTMLElement | null;
    if (t?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
    e.preventDefault(); e.stopPropagation(); void openMenu(e);
  }}
>
  <div class="w-full max-w-[var(--bubble-max-width,750px)] mx-auto flex flex-col relative">
    <div
      class="relative p-4 transition-all duration-200 border shadow-lg w-full
        {isSystem
          ? 'bg-white/[0.04] border-white/10 rounded-2xl text-white/70 text-[12.5px] font-sans'
          : 'border-white/10'}"
      style={!isSystem ? `
        border-radius: var(--bubble-radius, 12px);
        border-bottom-${isUser ? 'right' : 'left'}-radius: 0px;
        background-color: ${isUser
          ? 'var(--bubble-user-bg, rgba(41,41,41,0.85))'
          : `color-mix(in srgb, ${accentColor} 16%, rgba(34,34,34,0.85))`};
        ${!isUser ? `border-color: color-mix(in srgb, ${accentColor} 32%, transparent);` : ''}
        color: var(--bubble-text, #E8E8E8);
        font-size: var(--bubble-font-size, 14px);
      ` : undefined}
    >
      <div class="flex items-center gap-2.5 pb-2 border-b border-white/[0.06] mb-3 select-none">
        <div
          class="w-[26px] h-[26px] rounded-full overflow-hidden bg-black/40 border border-white/15 shrink-0 flex items-center justify-center shadow-sm"
          style={!isSystem && !isUser ? `border-color: color-mix(in srgb, ${accentColor} 55%, transparent);` : undefined}
        >
          {#if avatarSrc && !imgFailed}
            <img src={avatarSrc} alt={message.senderAlias} class="w-full h-full object-cover" onerror={() => { imgFailed = true; }} />
          {:else}
            <span class="text-[11px] font-bold text-white/70">{(message.senderAlias || '?')[0] || '?'}</span>
          {/if}
        </div>
        <span
          class="text-[12.5px] font-bold tracking-tight"
          style={!isSystem && !isUser ? `color: ${accentColor};` : 'color: rgba(255,255,255,0.9);'}
        >{message.senderAlias || '?'}</span>
        <span class="text-[10px] text-white/40 font-mono">
          {Number.isFinite(message.timestamp) ? new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
        </span>
        {#if message.stale}
          <span class="px-1.5 py-0.5 rounded text-[9px] uppercase tracking-wider font-bold border border-white/15 text-white/50">stale</span>
        {/if}
        {#if message.interrupted}
          <span class="px-1.5 py-0.5 rounded text-[9px] uppercase tracking-wider font-bold border border-amber-500/30 text-amber-300">interrupted</span>
        {/if}
        {#if message.emotion && String(message.emotion).toLowerCase() !== 'neutral'}
          <EmotionBadge emotion={message.emotion} />
        {/if}
        {#if message.visibleTo && message.visibleTo.length > 0}
          <span class="px-1.5 py-0.5 rounded text-[9px] font-semibold border border-violet-400/35 bg-violet-500/15 text-violet-200">{i18n.t.lounge.whisperTo.replace('{alias}', message.visibleTo.join(', '))}</span>
        {/if}
        <div class="flex-1"></div>
        {#if !isSystem && message.status !== 'thinking' && message.status !== 'streaming'}
          <div class="relative flex items-center" role="group" aria-label={i18n.t.chatwidgets.bubble.actions}>
            <button
              type="button"
              bind:this={menuBtnEl}
              aria-label={i18n.t.chatwidgets.bubble.actionsFor}
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
              onclick={(e) => { e.stopPropagation(); toggleMenu(e); }}
              class="w-[26px] h-[26px] rounded-full flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer {isMenuOpen ? 'text-white bg-white/10' : ''}"
            >
              <MoreHorizontal class="w-3.5 h-3.5" />
            </button>

            {#if isMenuOpen}
              <div class="fixed inset-0 z-[60]" role="presentation" use:portal onclick={() => { isMenuOpen = false; }}></div>
              <div
                class="fixed z-[70]"
                use:portal
                style="top: {menuPos.top}px; left: {menuPos.left}px; visibility: {menuPos.ready ? 'visible' : 'hidden'};"
                role="menu"
                tabindex="-1"
                transition:fade={{ duration: 120 }}
              >
                <div
                  bind:this={menuEl}
                  transition:scale={{ duration: 150, start: 0.94 }}
                  style="transform-origin: {menuPos.openUp ? 'bottom' : 'top'} right;"
                  class="w-52 rounded-xl bg-[#181820]/95 backdrop-blur-xl border border-white/15 p-1.5 shadow-2xl flex flex-col gap-0.5 text-xs text-white/80 font-sans"
                >
                  <button
                    type="button"
                    onclick={() => { copyText(); isMenuOpen = false; }}
                    class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    {#if isCopied}
                      <Check class="w-3.5 h-3.5 text-emerald-400" />
                      <span class="text-emerald-300 font-medium">{i18n.t.chatwidgets.bubble.copied}</span>
                    {:else}
                      <Copy class="w-3.5 h-3.5 text-white/60" />
                      <span>{i18n.t.chatwidgets.bubble.copy}</span>
                    {/if}
                  </button>
                  <button
                    type="button"
                    onclick={() => startEditing()}
                    class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Edit3 class="w-3.5 h-3.5 text-white/60" />
                    <span>{i18n.t.chatwidgets.bubble.edit}</span>
                  </button>
                  {#if isCharacter}
                    <button
                      type="button"
                      onclick={() => { onAbout?.(message.id); isMenuOpen = false; }}
                      class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <User class="w-3.5 h-3.5 text-white/60" />
                      <span>{i18n.t.chatwidgets.bubble.about}</span>
                    </button>
                    <button
                      type="button"
                      onclick={() => { onSpeak?.(message.id); isMenuOpen = false; }}
                      class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Volume2 class="w-3.5 h-3.5 text-white/60" />
                      <span>{i18n.t.chatwidgets.bubble.speak}</span>
                    </button>
                    <button
                      type="button"
                      onclick={() => { onRegenerate?.(message.id); isMenuOpen = false; }}
                      class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <RotateCcw class="w-3.5 h-3.5 text-white/60" />
                      <span>{i18n.t.chatwidgets.bubble.regen}</span>
                    </button>
                  {/if}
                  {#if isUser}
                    <button
                      type="button"
                      onclick={() => { onContinue?.(message.id); isMenuOpen = false; }}
                      class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Play class="w-3.5 h-3.5 text-white/60" />
                      <span>{i18n.t.chatwidgets.bubble.continueFrom}</span>
                    </button>
                  {/if}
                  <div class="h-[1px] bg-white/10 my-0.5"></div>
                  <button
                    type="button"
                    onclick={() => { onDelete?.(message.id); isMenuOpen = false; }}
                    class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-rose-500/20 text-rose-300 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                    <span>{i18n.t.chatwidgets.bubble.remove}</span>
                  </button>
                </div>
              </div>
            {/if}
          </div>
        {/if}
      </div>

      {#if message.error}
        <div class="mb-1 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-col gap-2">
          <span class="text-xs text-rose-300 leading-relaxed whitespace-pre-wrap select-text">{message.error.message}</span>
          <div>
            <button
              type="button"
              onclick={() => onRetry?.(message.id)}
              class="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40 transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <RotateCcw class="w-3.5 h-3.5" /><span>{i18n.t.lounge.errorRepeat}</span>
            </button>
          </div>
        </div>
      {/if}

      {#if message.thought && !isEditing}
        <div class="mb-3 rounded-xl border border-white/10 bg-black/40 overflow-hidden text-xs">
          <button
            type="button"
            onclick={() => (isThoughtExpanded = !isThoughtExpanded)}
            class="flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] transition-colors cursor-pointer w-full text-left"
            style="color: var(--accent-bright, var(--accent));"
          >
            <Brain class="w-3.5 h-3.5 shrink-0" style="color: var(--accent);" />
            <span>{isThoughtExpanded ? i18n.t.chatwidgets.bubble.thinkingHide : i18n.t.chatwidgets.bubble.thinkingShow}</span>
          </button>
          {#if isThoughtExpanded}
            <div
              class="p-3 text-white/70 italic leading-relaxed font-sans whitespace-pre-wrap text-[12.5px] border-t border-white/5"
            >
              {message.thought}
            </div>
          {/if}
        </div>
      {/if}

      {#if isEditing}
        <div class="flex flex-col gap-2">
          <textarea
            use:autoResize
            bind:value={editText}
            rows="2"
            style="font-size: var(--bubble-font-size, 14px); border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent); resize: none; overflow: hidden;"
            class="w-full p-2.5 rounded-xl bg-black/50 text-white outline-none leading-relaxed font-sans transition-[border-color]"
          ></textarea>
          <div class="flex items-center justify-end gap-2">
            <button
              type="button"
              onclick={() => (isEditing = false)}
              class="px-3 py-1 rounded-lg text-xs font-medium text-white/60 hover:text-white cursor-pointer"
            >
              {i18n.t.common.dialogCancel}
            </button>
            <button
              type="button"
              onclick={() => { onEdit?.(message.id, editText.trim()); isEditing = false; }}
              class="px-3 py-1 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1 shadow-md hover:brightness-110 active:scale-95 transition-all bg-[var(--accent)] text-[var(--accent-foreground)]"
            >
              <span>{i18n.t.chatwidgets.bubble.editSave}</span>
            </button>
          </div>
        </div>
      {:else if isThinking}
        <div class="flex items-center gap-2 py-1 text-white/70 text-[13px] font-medium">
          <span class="flex items-center gap-1">
            <span class="w-1.5 h-1.5 rounded-full animate-bounce" style="background-color: var(--accent); animation-delay: 0ms"></span>
            <span class="w-1.5 h-1.5 rounded-full animate-bounce" style="background-color: var(--accent); animation-delay: 150ms"></span>
            <span class="w-1.5 h-1.5 rounded-full animate-bounce" style="background-color: var(--accent); animation-delay: 300ms"></span>
          </span>
          <span class="italic">{i18n.t.chat.thinking}</span>
          <span class="font-mono text-[11px] text-white/40">{message.metadata?.provider ? `${message.metadata.provider} · ` : ''}{i18n.t.lounge.waiting.replace('{n}', String(loungeStore.turnElapsedSec)).replace('{m}', String(loungeStore.turnDeadlineSec))}</span>
        </div>
      {:else}
        <div
          class="leading-relaxed select-text break-words"
          style="font-size: var(--bubble-font-size, 14px); line-height: 1.6;"
        >
          {@html formatBody(renderedText)}{#if isStreaming}<span
            class="inline-block w-1.5 h-3.5 ml-1 animate-pulse rounded-sm align-middle"
            style="background-color: var(--accent);"
          ></span>{/if}
        </div>
      {/if}
    </div>
  </div>
</div>
