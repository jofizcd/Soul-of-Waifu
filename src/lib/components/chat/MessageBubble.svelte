<script lang="ts">
  import {labels as toolLabels} from '../../i18n/companion-tools';
  import { tick } from 'svelte';
  import { fade, scale } from 'svelte/transition';
  import type { ChatMessage } from '../../types/chat';
  import { tooltip } from '../../utils/tooltip';
  import { copyCode, copyTextToClipboard } from '../../utils/copyCode';
  import { sow_toast } from '../../stores/toast.svelte';
  import { 
    ChevronDown, 
    ChevronRight, 
    Brain, 
    Dices, 
    Volume2, 
    MoreHorizontal, 
    Copy, 
    Check, 
    ChevronLeft,
    RotateCcw,
    GitBranch,
    Play,
    Pause,
    Edit3,
    Trash2,
    CheckCheck,
    Loader2,
    Image as ImageIcon,
  ImageOff,
    Languages,
    User,
    X,
    FileText,
    Wrench,
    Eye,
    Clapperboard
  } from 'lucide-svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { ttsStore } from '../../stores/tts.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { resolveMacrosForDisplay } from '../../utils/prompt-engine';
  import { renderChatMarkdown } from '../../utils/markdown';
  import { extractImageUrls, ensureMessageImage, retryMessageImage } from '../../message-images';
  import { i18n } from '../../i18n/translations.svelte';
  import { imageDisplaySrc } from '../../chat-attachments';
  import { isTauri, resolveChatAttachment } from '../../ipc';
  import SowModal from '../common/SowModal.svelte';
  import EmotionBadge from './EmotionBadge.svelte';
  interface Props {
    message: ChatMessage;
    characterAvatar?: string;
    userAvatar?: string;
    onVariantChange?: (messageId: string, direction: -1 | 1) => void;
    onReplayAudio?: (messageId: string) => void;
    onSpeakFresh?: (messageId: string) => void;
    onMenu?: (messageId: string, e: MouseEvent) => void;
    onDelete?: (messageId: string) => void;
    onEdit?: (messageId: string, newText: string) => void;
    onBranch?: (messageId: string) => void;
    onContinue?: (messageId: string) => void;
    onRegenerate?: (messageId: string) => void;
    onRetry?: (messageId: string) => void;
    onGenerateImage?: (messageId: string) => void;
    isGreeting?: boolean;
  }
  let { 
    message, 
    characterAvatar, 
    userAvatar,
    onVariantChange, 
    onReplayAudio,
    onSpeakFresh,
    onMenu,
    onDelete,
    onEdit,
    onBranch,
    onContinue,
    onRegenerate,
    onRetry,
    onGenerateImage,
    isGreeting = false
  }: Props = $props();
  let isThoughtsExpanded = $state(false);
  let isCopied = $state(false);
  let isMenuOpen = $state(false);
  let isEditing = $state(false);
  let editText = $state('');
  let isDirectorEditing = $state(false);
  let directorEditText = $state('');
  let directorTextareaEl: HTMLTextAreaElement | null = $state(null);
  let prevStreaming = false;
  $effect(() => {
    const streaming = message.isStreaming === true;
    if (streaming && !prevStreaming) {
      isThoughtsExpanded = true;
    } else if (!streaming && prevStreaming && (message.text || '').trim()) {
      isThoughtsExpanded = false;
    }
    prevStreaming = streaming;
  });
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
  const isUser = $derived(message.sender === 'user');
  const isNarrator = $derived(message.sender === 'narrator');
  const isGM = $derived(message.sender === 'gm');
  const minimalMenu = $derived(isGreeting && !isUser);
  const canGenerateImage = $derived(
    !isUser &&
      !minimalMenu &&
      !message.isStreaming &&
      message.imageStatus !== 'generating' &&
      (settingsStore as any).imageGen?.enabled === true &&
      !!(message.text || '').trim()
  );
  const translatorOn = $derived(
    ((settingsStore as any).system?.translatorEngine || 'None') !== 'None'
  );
  const showingTranslation = $derived(
    !!chatStore.translationView[message.id] && !!message.translation?.text
  );
  const isTranslating = $derived(!!chatStore.translatingIds[message.id]);
  const displayedText = $derived(
    showingTranslation && message.translation
      ? message.translation.text
      : resolveMacrosForDisplay(
          message.text,
          chatStore.activeCharacter?.name || message.senderName || '',
          chatStore.activePersona?.name || '',
          chatStore.activePersona?.description || '',
          {
            variablesState: chatStore.activeVariablesState,
            sowVariables: chatStore.activeVariables,
          },
        )
  );
  const hasDisplayText = $derived(!!(displayedText || '').trim());
  let renderSnapshot = $state('');
  let lastRenderAt = 0;
  $effect(() => {
    const t = displayedText || '';
    if (!message.isStreaming) {
      if (renderSnapshot !== t) renderSnapshot = t;
      return;
    }
    const now = Date.now();
    if (renderSnapshot !== t && (now - lastRenderAt > 120 || Math.abs(t.length - renderSnapshot.length) > 300)) {
      lastRenderAt = now;
      renderSnapshot = t;
    }
  });
  const renderedText = $derived(message.isStreaming ? renderSnapshot : displayedText || '');
  function handleTranslate() {
    isMenuOpen = false;
    void chatStore.translateMessage(message.id);
  }
  let imgFailed = $state(false);
  const resolvedCharAvatar = $derived(
    (message.avatarUrl ? resolveAvatarUrl(message.avatarUrl) : '') || characterAvatar || resolveAvatarUrl(chatStore.activeCharacter?.avatar)
  );
  const resolvedUserAvatar = $derived(
    userAvatar || resolveAvatarUrl(chatStore.activePersona?.avatar)
  );
  const activeAvatar = $derived(isUser ? resolvedUserAvatar : resolvedCharAvatar);
  let isThoughtCopied = $state(false);
  async function copyText() {
    if (!displayedText) return;
    const ok = await copyTextToClipboard(stripForCopy(displayedText));
    if (!ok) {
      sow_toast(i18n.t.chatwidgets.bubble.copyFail, i18n.t.chat.translate, 'warning', 2500);
      return;
    }
    isCopied = true;
    setTimeout(() => { isCopied = false; }, 2000);
  }
  function stripForCopy(text: string): string {
    return (text || '').replace(/<\/?[a-z][^>]*>/gi, '');
  }
  async function copyThoughtText() {
    if (!message.thought) return;
    const ok = await copyTextToClipboard(message.thought);
    if (!ok) {
      sow_toast(i18n.t.chatwidgets.bubble.copyFail, i18n.t.chat.translate, 'warning', 2500);
      return;
    }
    isThoughtCopied = true;
    setTimeout(() => { isThoughtCopied = false; }, 2000);
  }
  const attSrcCache = new Map<string, string>();
  const ATT_SRC_CACHE_CAP = 200;
  let attSrcs = $state<Record<number, string>>({});
  let attToken = 0;
  let expandedAtts = $state<string[]>([]);
  function attCacheKey(att: any, idx: number): string {
    return `${chatStore.activeCharacter?.name || ''}:${att.imageRef || att.dataUrl || `${message.id}:${idx}`}`;
  }
  $effect(() => {
    const mid = message.id;
    const atts = message.attachments || [];
    const token = ++attToken;
    if (atts.length === 0) {
      if (Object.keys(attSrcs).length > 0) attSrcs = {};
      return;
    }
    void (async () => {
      const next: Record<number, string> = {};
      for (let i = 0; i < atts.length; i++) {
        const a = atts[i] as any;
        if (a.kind !== 'image') continue;
        const key = attCacheKey(a, i);
        const hit = attSrcCache.get(key);
        if (hit) {
          next[i] = hit;
          continue;
        }
        try {
          const src = await imageDisplaySrc(a, async (ref) => {
            try {
              if (!isTauri()) return null;
              const abs = await resolveChatAttachment(chatStore.activeCharacter?.name || '', ref);
              const { convertFileSrc } = await import('@tauri-apps/api/core');
              return convertFileSrc(abs);
            } catch {
              return null;
            }
          });
          if (src) {
            if (attSrcCache.size >= ATT_SRC_CACHE_CAP) attSrcCache.clear();
            attSrcCache.set(key, src);
            next[i] = src;
          }
        } catch {}
      }
      if (attToken === token && message.id === mid) attSrcs = next;
    })();
  });
  function toggleAttExpand(idx: number) {
    const key = `${message.id}:${idx}`;
    expandedAtts = expandedAtts.includes(key)
      ? expandedAtts.filter((k) => k !== key)
      : [...expandedAtts, key];
  }
  function formatAttSize(size?: number): string {
    if (!size || size <= 0) return '';
    if (size >= 1048576) return `${(size / 1048576).toFixed(1)} MB`;
    return `${(size / 1024).toFixed(1)} KB`;
  }
  let viewingAtt = $state<{ att: any; idx: number } | null>(null);
  function openAttViewer(att: any, idx: number) {
    viewingAtt = { att, idx };
  }
  function closeAttViewer() {
    viewingAtt = null;
  }
  function startEditing() {
    editText = message.text;
    isEditing = true;
    isMenuOpen = false;
  }
  function saveEdit() {
    if (!editText.trim()) {
      sow_toast(i18n.t.chat.emptyEditText, i18n.t.chat.emptyEditTitle, 'warning', 2500);
      return;
    }
    message.text = editText.trim();
    onEdit?.(message.id, editText.trim());
    isEditing = false;
  }
  function cancelEdit() {
    isEditing = false;
  }
  async function startDirectorEdit() {
    directorEditText = message.directorNote || '';
    isDirectorEditing = true;
    isMenuOpen = false;
    await tick();
    directorTextareaEl?.focus();
  }
  function cancelDirectorEdit() {
    isDirectorEditing = false;
    directorEditText = '';
  }
  async function saveDirectorEdit() {
    await chatStore.setMessageDirectorNote(message.id, directorEditText);
    isDirectorEditing = false;
  }
  async function removeDirectorNote() {
    await chatStore.setMessageDirectorNote(message.id, '');
    isDirectorEditing = false;
    directorEditText = '';
  }
  function handleDirectorKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void saveDirectorEdit();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      cancelDirectorEdit();
    }
  }
  function formatSoWText(text: string): string {
    return renderChatMarkdown(text || '', {
      copy: i18n.t.chatwidgets.bubble.copy,
      copied: i18n.t.chatwidgets.bubble.copied,
    });
  }
  interface AttachedImage {
    url: string;
    src: string;
  }
  let attachedImages = $state<AttachedImage[]>([]);
  let attachmentsLoading = $state(false);
  let failedImageUrls = $state<string[]>([]);
  let expandedImages = $state<string[]>([]);
  let attachmentsToken = 0;





  let settledInlineKey = '';
  async function runInlineLoad(urls: string[], token: number, mid: string, key: string) {
    const settled = await Promise.all(
      urls.map(async (url) => {
        const st = await ensureMessageImage(url);
        return st.status === 'ready' ? { url, src: st.src } : null;
      }),
    );
    if (attachmentsToken !== token || message.id !== mid) return;
    attachedImages = settled.filter((x): x is AttachedImage => x !== null);
    const ok = new Set(attachedImages.map((a) => a.url));
    failedImageUrls = urls.filter((u) => !ok.has(u));
    attachmentsLoading = false;
    settledInlineKey = key;
  }
  function retryInlineImages() {
    const mid = message.id;
    const urls = extractImageUrls(displayedText || '');
    const targets = urls.filter((u) => failedImageUrls.includes(u));
    if (targets.length === 0 || attachmentsLoading) return;
    const token = ++attachmentsToken;
    const key = `${mid}::${urls.join('\n')}`;
    attachmentsLoading = true;
    failedImageUrls = [];
    void (async () => {
      const settled = await Promise.all(
        targets.map(async (url) => {
          const st = await retryMessageImage(url);
          return st.status === 'ready' ? { url, src: st.src } : null;
        }),
      );
      if (attachmentsToken !== token || message.id !== mid) return;
      const fresh = settled.filter((x): x is AttachedImage => x !== null);
      const seen = new Set(attachedImages.map((a) => a.url));
      for (const a of fresh) {
        if (!seen.has(a.url)) {
          attachedImages.push(a);
          seen.add(a.url);
        }
      }
      failedImageUrls = targets.filter((u) => !seen.has(u));
      attachmentsLoading = false;
      settledInlineKey = key;
    })();
  }
  $effect(() => {
    const mid = message.id;
    const text = displayedText || '';
    const streaming = !!message.isStreaming;
    const variantIdx = message.currentVariantIndex ?? 0;
    void variantIdx;
    if (streaming) return;
    const urls = extractImageUrls(text);
    const key = `${mid}::${urls.join('\n')}`;
    if (urls.length === 0) {
      attachedImages = [];
      failedImageUrls = [];
      attachmentsLoading = false;
      settledInlineKey = '';
      return;
    }


    if (key === settledInlineKey && !attachmentsLoading) return;
    const token = ++attachmentsToken;
    attachmentsLoading = true;
    failedImageUrls = [];
    void runInlineLoad(urls, token, mid, key);
  });
  function toggleImageExpand(url: string) {
    expandedImages = expandedImages.includes(url)
      ? expandedImages.filter((u) => u !== url)
      : [...expandedImages, url];
  }
  const generatedExpanded = $derived(!!message.imageUrl && expandedImages.includes(message.imageUrl));
  function dropBrokenImage(url: string) {
    attachedImages = attachedImages.filter((a) => a.url !== url);
  }
  function autoResize(node: HTMLTextAreaElement) {
    function resize() {
      node.style.height = 'auto';
      node.style.height = Math.max(56, node.scrollHeight) + 'px';
    }
    requestAnimationFrame(resize);
    node.addEventListener('input', resize);
    return {
      update() {
        resize();
      },
      destroy() {
        node.removeEventListener('input', resize);
      }
    };
  }
</script>
<div
  data-chat-bubble class="w-full flex flex-col items-center my-2 select-none relative"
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
              {isNarrator 
                ? 'bg-[color-mix(in_srgb,var(--accent)_18%,rgba(15,15,20,0.85))] border-[color-mix(in_srgb,var(--accent)_35%,transparent)] rounded-2xl text-white/95 font-serif' 
                : isGM 
                  ? 'bg-amber-950/40 border-amber-500/25 rounded-2xl text-amber-100' 
                  : 'border-white/10'}"
      style={!isNarrator && !isGM ? `
        border-radius: var(--bubble-radius, 12px);
        border-bottom-${isUser ? 'right' : 'left'}-radius: 0px;
        background-color: var(${isUser ? '--bubble-user-bg' : '--bubble-char-bg'}, ${isUser ? 'rgba(41,41,41,0.85)' : 'rgba(34,34,34,0.85)'});
        color: var(--bubble-text, #E8E8E8);
        font-size: var(--bubble-font-size, 14px);
      ` : undefined}
    >
      <div class="flex items-center gap-2.5 pb-2 border-b border-white/[0.06] mb-3 select-none">
        <div class="w-[26px] h-[26px] rounded-full overflow-hidden bg-black/40 border border-white/15 shrink-0 flex items-center justify-center shadow-sm">
          {#if activeAvatar && !imgFailed}
            <img
              src={activeAvatar}
              alt={message.senderName}
              class="w-full h-full object-cover"
              onerror={() => { imgFailed = true; }}
            />
          {:else}
            <span class="text-[11px] font-bold text-white/70">{(message.senderName || '?')[0] || '?'}</span>
          {/if}
        </div>
        <span class="text-[12.5px] font-bold text-white/90 tracking-tight">
          {message.senderName || '?'}
        </span>
        <span class="text-[10px] text-white/40 font-mono">
          {Number.isFinite(message.timestamp) ? new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
        </span>
        {#if message.inputMode && message.inputMode !== 'say'}
          <span
            class="px-1.5 py-0.2 rounded text-[9px] uppercase tracking-wider border font-bold"
            style="background: color-mix(in srgb, var(--accent) 12%, transparent); border-color: color-mix(in srgb, var(--accent) 25%, transparent); color: var(--accent-bright, var(--accent));"
          >
            {message.inputMode}
          </span>
        {/if}
        {#if message.emotion && String(message.emotion).toLowerCase() !== 'neutral'}
          <EmotionBadge emotion={message.emotion} />
        {/if}
        <div class="flex-1"></div>
        {#if isTranslating}
          <span
            use:tooltip={{ text: i18n.t.chat.translating, position: 'top' }}
            class="w-5 h-5 rounded flex items-center justify-center mr-1"
            style="color: var(--accent-bright, var(--accent));"
            role="status"
          >
            <Loader2 class="w-3.5 h-3.5 animate-spin" />
          </span>
        {/if}
        {#if ttsStore.synthesizingMessageId === message.id}
          <span
            use:tooltip={{ text: i18n.t.chatwidgets.bubble.synthesizingTip, position: 'top' }}
            class="w-5 h-5 rounded flex items-center justify-center mr-1"
            style="color: var(--accent-bright, var(--accent));"
            role="status"
          >
            <Loader2 class="w-3.5 h-3.5 animate-spin" />
          </span>
        {:else if ttsStore.isSpeaking(message.id)}
          <button
            type="button"
            onclick={() => onReplayAudio?.(message.id)}
            use:tooltip={{ text: i18n.t.chatwidgets.bubble.pauseTip, position: 'top' }}
            class="w-5 h-5 rounded flex items-center justify-center hover:text-white hover:bg-white/10 transition-colors cursor-pointer mr-1"
            style="color: var(--accent-bright, var(--accent));"
          >
            <Pause class="w-3.5 h-3.5" />
          </button>
        {:else if ttsStore.isPaused(message.id)}
          <button
            type="button"
            onclick={() => onReplayAudio?.(message.id)}
            use:tooltip={{ text: i18n.t.chatwidgets.bubble.resumeTip, position: 'top' }}
            class="w-5 h-5 rounded flex items-center justify-center hover:text-white hover:bg-white/10 transition-colors cursor-pointer mr-1"
            style="color: var(--accent-bright, var(--accent));"
          >
            <Play class="w-3.5 h-3.5" />
          </button>
        {:else if message.tts_audio && message.tts_audio.length > 0}
          <button
            type="button"
            onclick={() => onReplayAudio?.(message.id)}
            use:tooltip={{ text: i18n.t.chatwidgets.bubble.replayTip, position: 'top' }}
            class="w-5 h-5 rounded flex items-center justify-center hover:text-white hover:bg-white/10 transition-colors cursor-pointer mr-1"
            style="color: var(--accent-bright, var(--accent));"
          >
            <Volume2 class="w-3.5 h-3.5" />
          </button>
        {/if}
        {#if message.variants && message.variants.length > 1}
          <div class="flex items-center gap-1 bg-black/30 px-1 py-0.5 rounded-lg border border-white/10">
            <button
              type="button"
              onclick={() => onVariantChange?.(message.id, -1)}
              use:tooltip={{ text: i18n.t.chatwidgets.bubble.prevVariant, position: 'top' }}
              class="w-4 h-4 rounded flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ChevronLeft class="w-3 h-3" />
            </button>
            <span class="text-[9.5px] font-mono font-bold text-white/70 px-1">
              {(message.currentVariantIndex ?? 0) + 1}/{message.variants.length}
            </span>
            <button
              type="button"
              onclick={() => onVariantChange?.(message.id, 1)}
              use:tooltip={{ text: i18n.t.chatwidgets.bubble.nextVariant, position: 'top' }}
              class="w-4 h-4 rounded flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ChevronRight class="w-3 h-3" />
            </button>
          </div>
        {/if}
        <div
          class="relative flex items-center"
          role="group"
          aria-label={i18n.t.chatwidgets.bubble.actions}
        >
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
            <div
              class="fixed inset-0 z-[60]"
              role="presentation"
              use:portal
              onclick={() => { isMenuOpen = false; }}
            ></div>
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
                  onclick={() => { startEditing(); isMenuOpen = false; }}
                  class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Edit3 class="w-3.5 h-3.5 text-white/60" />
                  <span>{i18n.t.chatwidgets.bubble.edit}</span>
                </button>
                {#if isUser}
                  <button
                    type="button"
                    onclick={startDirectorEdit}
                    class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Clapperboard class="w-3.5 h-3.5 text-amber-300/80" />
                    <span>{message.directorNote ? i18n.t.chatwidgets.bubble.directorEdit : i18n.t.chatwidgets.bubble.directorAdd}</span>
                  </button>
                {/if}
                {#if !isUser && translatorOn}
                  <button
                    type="button"
                    onclick={handleTranslate}
                    disabled={isTranslating}
                    class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <Languages class="w-3.5 h-3.5 text-white/60 {isTranslating ? 'animate-pulse' : ''}" />
                    <span>{isTranslating ? i18n.t.chat.translating : showingTranslation ? i18n.t.chat.showOriginal : i18n.t.chat.translate}</span>
                  </button>
                {/if}
                {#if !isUser && !minimalMenu}
                  <button
                    type="button"
                    onclick={() => { dialogStore.openModal('character_detail', { charName: chatStore.activeCharacter?.name }); isMenuOpen = false; }}
                    class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <User class="w-3.5 h-3.5 text-white/60" />
                    <span>{i18n.t.chatwidgets.bubble.about}</span>
                  </button>
                  <button
                    type="button"
                    onclick={() => { (onSpeakFresh || onReplayAudio)?.(message.id); isMenuOpen = false; }}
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
                {#if canGenerateImage}
                  <button
                    type="button"
                    onclick={() => { onGenerateImage?.(message.id); isMenuOpen = false; }}
                    class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <ImageIcon class="w-3.5 h-3.5 text-white/60" />
                    <span>{i18n.t.chatwidgets.bubble.genImage}</span>
                  </button>
                {/if}
                {#if !minimalMenu}
                  <button
                    type="button"
                    onclick={() => { onBranch?.(message.id); isMenuOpen = false; }}
                    class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <GitBranch class="w-3.5 h-3.5 text-white/60" />
                    <span>{i18n.t.chatwidgets.bubble.branch}</span>
                  </button>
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
                {/if}
                {#if !minimalMenu}
                  <div class="h-[1px] bg-white/10 my-0.5"></div>
                  <button
                    type="button"
                    onclick={() => { onDelete?.(message.id); isMenuOpen = false; }}
                    class="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-rose-500/20 text-rose-300 flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                    <span>{i18n.t.chatwidgets.bubble.remove}</span>
                  </button>
                {/if}
              </div>
            </div>
          {/if}
        </div>
      </div>
      {#if isUser && (message.directorNote || isDirectorEditing)}
        <div class="mb-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-2.5 py-2">
          <div class="flex items-center gap-1.5 select-none">
            <Clapperboard class="w-3.5 h-3.5 text-amber-300/80 shrink-0" />
            <span
              use:tooltip={{ text: i18n.t.chatwidgets.bubble.directorHint, position: 'top' }}
              class="text-[10px] font-bold uppercase tracking-[0.08em] text-amber-200/80"
            >
              {i18n.t.chatwidgets.bubble.directorLabel}
            </span>
            <div class="flex-1"></div>
            {#if !isDirectorEditing}
              <button
                type="button"
                onclick={startDirectorEdit}
                use:tooltip={{ text: i18n.t.chatwidgets.bubble.directorEditTip, position: 'top' }}
                aria-label={i18n.t.chatwidgets.bubble.directorEditTip}
                class="w-5 h-5 rounded flex items-center justify-center text-amber-200/60 hover:text-amber-100 hover:bg-amber-500/15 transition-colors cursor-pointer"
              >
                <Edit3 class="w-3 h-3" />
              </button>
              <button
                type="button"
                onclick={removeDirectorNote}
                use:tooltip={{ text: i18n.t.chatwidgets.bubble.directorRemoveTip, position: 'top' }}
                aria-label={i18n.t.chatwidgets.bubble.directorRemoveTip}
                class="w-5 h-5 rounded flex items-center justify-center text-amber-200/60 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
              >
                <X class="w-3 h-3" />
              </button>
            {/if}
          </div>
          {#if isDirectorEditing}
            <textarea
              use:autoResize
              bind:this={directorTextareaEl}
              bind:value={directorEditText}
              onkeydown={handleDirectorKeydown}
              rows="2"
              placeholder={i18n.t.chatwidgets.bubble.directorPlaceholder}
              class="mt-1.5 w-full p-2 rounded-lg bg-black/35 text-[12px] text-amber-50 placeholder:text-amber-200/35 border border-amber-500/25 outline-none resize-none font-sans leading-relaxed focus:border-amber-400/50"
            ></textarea>
            <div class="mt-1.5 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onclick={cancelDirectorEdit}
                class="px-2.5 py-1 rounded-lg text-[10.5px] font-medium text-amber-200/60 hover:text-amber-100 transition-colors cursor-pointer"
              >
                {i18n.t.chatwidgets.bubble.directorCancel}
              </button>
              <button
                type="button"
                onclick={saveDirectorEdit}
                class="px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-amber-500/25 hover:bg-amber-500/35 text-amber-100 border border-amber-500/40 transition-colors cursor-pointer"
              >
                {i18n.t.chatwidgets.bubble.directorSave}
              </button>
            </div>
          {:else}
            <p class="mt-1 text-[11.5px] leading-relaxed text-amber-100/85 whitespace-pre-wrap break-words select-text">
              {message.directorNote}
            </p>
          {/if}
        </div>
      {/if}
      {#if message.isStreaming && !message.error && !(message.text || '').trim() && !(message.thought || '').trim()}
        <div class="flex items-center gap-2 py-1 text-white/70 text-[13px] font-medium">
          <span class="flex items-center gap-1">
            <span class="w-1.5 h-1.5 rounded-full animate-bounce" style="background-color: var(--accent); animation-delay: 0ms"></span>
            <span class="w-1.5 h-1.5 rounded-full animate-bounce" style="background-color: var(--accent); animation-delay: 150ms"></span>
            <span class="w-1.5 h-1.5 rounded-full animate-bounce" style="background-color: var(--accent); animation-delay: 300ms"></span>
          </span>
          <span class="italic">{message.processingPrompt ? i18n.t.chat.promptProcessing : i18n.t.chat.thinking}</span>
        </div>
      {/if}
      {#if message.error && !message.isStreaming}
        <div class="mb-1 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-col gap-2">
          <span class="text-xs text-rose-300 leading-relaxed whitespace-pre-wrap select-text">{message.error}</span>
          <div>
            <button
              type="button"
              onclick={() => onRetry?.(message.id)}
              class="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40 transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <RotateCcw class="w-3.5 h-3.5" />
              <span>{i18n.t.chat.retry}</span>
            </button>
          </div>
        </div>
      {/if}
      {#if message.thought}
        <div
          class="mb-3 rounded-xl border border-white/10 bg-black/40 overflow-hidden text-xs shadow-lg"
        >
          <div
            class="flex items-center justify-between px-3 py-1.5 border-b border-white/5"
            style="background: color-mix(in srgb, var(--accent) 15%, rgba(0,0,0,0.4));"
          >
            <button
              type="button"
              onclick={() => isThoughtsExpanded = !isThoughtsExpanded}
              class="flex items-center gap-1.5 font-mono text-[11px] transition-colors cursor-pointer"
              style="color: var(--accent-bright, var(--accent));"
            >
              <Brain class="w-3.5 h-3.5 shrink-0" style="color: var(--accent);" />
              <span>{isThoughtsExpanded ? i18n.t.chatwidgets.bubble.thinkingHide : i18n.t.chatwidgets.bubble.thinkingShow}</span>
            </button>
            <button
              type="button"
              onclick={copyThoughtText}
              use:tooltip={{ text: i18n.t.chatwidgets.bubble.copyThought, position: 'left' }}
              class="text-[10px] px-2 py-0.5 rounded transition-colors cursor-pointer flex items-center gap-1 font-mono hover:text-white"
              style="background: color-mix(in srgb, var(--accent) 15%, transparent); color: var(--accent-bright, var(--accent));"
            >
              {#if isThoughtCopied}
                <Check class="w-3 h-3 text-emerald-400" />
                <span class="text-emerald-300">{i18n.t.chatwidgets.bubble.thoughtCopied}</span>
              {:else}
                <Copy class="w-3 h-3" />
                <span>{i18n.t.chatwidgets.bubble.copyThoughtBtn}</span>
              {/if}
            </button>
          </div>
          {#if isThoughtsExpanded || !(message.text || '').trim()}
            <div
              class="p-3 text-white/70 italic leading-relaxed font-sans whitespace-pre-wrap text-[12.5px]"
              style="background: color-mix(in srgb, var(--accent) 8%, rgba(0,0,0,0.3));"
            >
              {message.thought}
            </div>
          {/if}
        </div>
      {/if}
      {#if message.dice}
        <div class="mb-2 p-2.5 rounded-xl bg-black/40 border border-amber-500/30 flex items-center gap-3">
          <div class="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-bold shrink-0">
            <Dices class="w-4 h-4" />
          </div>
          <div class="flex flex-col">
            <div class="text-[10px] font-bold text-amber-300 uppercase tracking-wide">
              {message.dice.label} ({message.dice.notation})
            </div>
            <div class="text-xs font-extrabold flex items-center gap-2">
              <span>{i18n.t.chatwidgets.bubble.diceTotal.replace('{total}', String(message.dice.total))}</span>
              {#if message.dice.dc !== undefined}
                <span class="text-[10px] px-1.5 py-0.5 rounded font-bold {message.dice.success ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'}">
                  {message.dice.success ? i18n.t.chatwidgets.bubble.diceSuccess : i18n.t.chatwidgets.bubble.diceFail} (DC {message.dice.dc})
                </span>
              {/if}
            </div>
          </div>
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
              onclick={cancelEdit}
              class="px-3 py-1 rounded-lg text-xs font-medium text-white/60 hover:text-white cursor-pointer"
            >
              {i18n.t.chatwidgets.bubble.editCancel}
            </button>
            <button
              type="button"
              onclick={saveEdit}
              class="px-3 py-1 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1 shadow-md hover:brightness-110 active:scale-95 transition-all bg-[var(--accent)] text-[var(--accent-foreground)]"
            >
              <span>{i18n.t.chatwidgets.bubble.editSave}</span>
            </button>
          </div>
        </div>
      {:else}

        {#if hasDisplayText}
          <div
            class="leading-relaxed select-text break-words"
            style="font-size: var(--bubble-font-size, 14px); line-height: 1.6;"
            use:copyCode
          >
            {@html formatSoWText(renderedText)}{#if message.isStreaming}<span
                class="inline-block w-1.5 h-3.5 ml-1 animate-pulse rounded-sm align-middle"
                style="background-color: var(--accent);"
              ></span>{/if}
          </div>
        {:else if isUser}
          <div
            class="leading-relaxed select-text break-words text-white/40 italic text-xs flex items-center gap-1.5 py-0.5"
            style="font-size: var(--bubble-font-size, 13px);"
          >
            <span class="tracking-widest font-mono">...</span>
            <span class="text-[11px] font-sans opacity-75">({i18n.t.chatwidgets.bubble.continuation})</span>
          </div>
        {/if}
        {#if attachedImages.length > 0 || attachmentsLoading}
          <div class="mt-2 grid gap-2" style="grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); max-width: 400px;">
            {#each attachedImages as att (att.url)}
              {@const expanded = expandedImages.includes(att.url)}
              <button
                type="button"
                onclick={() => toggleImageExpand(att.url)}
                use:tooltip={{ text: expanded ? i18n.t.chatwidgets.bubble.imgCollapse : i18n.t.chatwidgets.bubble.imgExpand, position: 'top' }}
                class="rounded-xl overflow-hidden border border-white/10 bg-black/30 cursor-zoom-in transition-all hover:border-white/25 {expanded ? 'col-span-full cursor-zoom-out' : ''}"
              >
                <img
                  data-chat-image src={att.src}
                  alt={i18n.t.chatwidgets.bubble.imgAlt}
                  loading="lazy"
                  onerror={() => dropBrokenImage(att.url)}
                  class="w-full h-auto object-cover {expanded ? 'max-h-[70vh] object-contain bg-black/50' : 'max-h-48'}"
                />
              </button>
            {/each}
            {#if attachmentsLoading && attachedImages.length === 0}
              <div class="h-28 rounded-xl border border-white/10 bg-white/[0.03] animate-pulse"></div>
            {/if}
            {#if !attachmentsLoading && failedImageUrls.length > 0}
              <button
                type="button"
                onclick={retryInlineImages}
                class="col-span-full self-start px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white text-[10px] font-semibold transition-colors cursor-pointer"
              >
                {i18n.t.chatwidgets.bubble.retryImage} ({failedImageUrls.length})
              </button>
            {/if}
          </div>
        {/if}
        {#if showingTranslation}
          <button
            type="button"
            onclick={handleTranslate}
            class="mt-1.5 text-[10px] font-mono text-sky-300/80 hover:text-sky-200 transition-colors cursor-pointer flex items-center gap-1"
          >
            <Languages class="w-3 h-3" />
            <span>{i18n.t.chat.showOriginal}</span>
          </button>
        {/if}
      {/if}

      {#if message.imageStatus === 'generating'}
        <div
          class="mt-2.5 w-[220px] h-[120px] rounded-xl border border-dashed border-white/15 bg-white/[0.03] animate-pulse flex items-center justify-center"
        >
          <span class="text-[11px] font-mono text-white/50">
            {i18n.t.editorImagegen.generating}
          </span>
        </div>
      {:else if message.imageStatus === 'failed'}
        <div class="mt-2.5 max-w-[360px] rounded-xl border border-rose-500/30 bg-rose-500/[0.07] p-2.5 flex flex-col gap-1.5">
          <div class="flex items-start gap-2">
            <ImageOff class="w-4 h-4 text-rose-300/80 shrink-0 mt-[1px]" />
            <span class="text-[11px] leading-snug text-rose-200/90 break-words">
              {message.imageError || i18n.t.chatwidgets.list.imageFail}
            </span>
          </div>
          {#if onGenerateImage}
            <button
              type="button"
              onclick={() => onGenerateImage(message.id)}
              class="self-start mt-0.5 px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-[10px] font-semibold transition-colors cursor-pointer"
            >
              {i18n.t.chatwidgets.bubble.retryImage}
            </button>
          {/if}
        </div>
      {:else if message.imageUrl}
        <div class="mt-2.5 max-w-[360px]">
          <button
            type="button"
            onclick={() => toggleImageExpand(message.imageUrl!)}
            use:tooltip={{ text: generatedExpanded ? i18n.t.chatwidgets.bubble.imgCollapse : i18n.t.chatwidgets.bubble.imgExpand, position: 'top' }}
            class="w-full rounded-xl overflow-hidden border border-white/10 bg-black/30 cursor-zoom-in transition-all hover:border-white/25 {generatedExpanded ? 'cursor-zoom-out' : ''}"
          >
            <img
              data-chat-image src={message.imageUrl}
              alt={i18n.t.chatwidgets.bubble.generatedAlt}
              loading="lazy"
              class="w-full h-auto object-cover rounded-xl {generatedExpanded ? 'max-h-[70vh] object-contain bg-black/50' : 'max-h-64'}"
            />
          </button>
        </div>
      {/if}
      {#if message.attachments && message.attachments.length > 0}
        <div class="mt-2.5 flex flex-col gap-1.5 max-w-[360px]">
          {#each message.attachments as att, ai (att.name + ai)}
            {#if att.kind === 'image'}
              {#if attSrcs[ai]}
                {@const expanded = expandedAtts.includes(`${message.id}:${ai}`)}
                <div class="relative">
                  <button
                    type="button"
                    onclick={() => toggleAttExpand(ai)}
                    use:tooltip={{ text: expanded ? i18n.t.chatwidgets.bubble.imgCollapse : i18n.t.chatwidgets.bubble.imgExpand, position: 'top' }}
                    class="w-full rounded-xl overflow-hidden border border-white/10 bg-black/30 cursor-zoom-in transition-all hover:border-white/25 {expanded ? 'cursor-zoom-out' : ''}"
                  >
                    <img
                      data-chat-image src={attSrcs[ai]}
                      alt={att.name}
                      loading="lazy"
                      class="w-full h-auto object-cover rounded-xl {expanded ? 'max-h-[70vh] object-contain bg-black/50' : 'max-h-64'}"
                    />
                  </button>
                  <button
                    type="button"
                    onclick={() => openAttViewer(att, ai)}
                    use:tooltip={{ text: i18n.t.chatwidgets.bubble.viewFile, position: 'top' }}
                    aria-label={i18n.t.chatwidgets.bubble.viewFile}
                    class="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-black/60 hover:bg-black/85 text-white/70 hover:text-white border border-white/10 transition-colors cursor-pointer"
                  >
                    <Eye class="w-3.5 h-3.5" />
                  </button>
                </div>
              {:else}
                <div class="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-2.5 py-2 text-[11px] text-white/60">
                  <ImageIcon class="w-4 h-4 shrink-0" />
                  <span class="truncate font-mono">{att.name}</span>
                </div>
              {/if}
            {:else}
              <div class="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
                <FileText class="w-4 h-4 text-[var(--accent-bright)] shrink-0" />
                <span class="truncate font-mono text-[11px] text-white/80" title={att.name}>{att.name}</span>
                {#if att.size}
                  <span class="shrink-0 font-mono text-[10px] text-white/40">{formatAttSize(att.size)}</span>
                {/if}
                {#if att.truncated}
                  <span class="shrink-0 font-mono text-[10px] text-amber-300/80">…</span>
                {/if}
                <button
                  type="button"
                  onclick={() => openAttViewer(att, ai)}
                  use:tooltip={{ text: i18n.t.chatwidgets.bubble.viewFile, position: 'top' }}
                  aria-label={i18n.t.chatwidgets.bubble.viewFile}
                  class="ml-auto shrink-0 p-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Eye class="w-3.5 h-3.5" />
                </button>
              </div>
            {/if}
          {/each}
        </div>
      {/if}
      {#if Array.isArray(message.toolUses) && message.toolUses.length > 0}
        <div class="mt-1.5 flex flex-wrap items-center gap-1.5" title={message.toolUses.map((t) => t?.name || '?').join(', ')}>
          <Wrench class="w-3 h-3 text-white/40 shrink-0" />
          <span class="text-[10px] font-mono text-white/40">{i18n.t.chatwidgets.bubble.toolsUsed.replace('{n}', String(message.toolUses.length))}</span>
          {#each message.toolUses as tu, ti ((tu?.name || '?') + ':' + ti)}
            <details
              class="max-w-full px-1.5 py-0.5 rounded-md font-mono text-[10px] border {tu?.ok ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' : 'bg-rose-500/10 border-rose-500/25 text-rose-300'}"
            >
              <summary class="cursor-pointer break-all">{tu?.ok ? '●' : '○'} {tu?.name || '?'}
            </summary>
              {tu?.ok ? toolLabels[i18n.localeCode].ok : toolLabels[i18n.localeCode].failed} {tu?.status || ''}
              {#if tu?.args}<pre class="whitespace-pre-wrap break-all">{tu.args}</pre>{/if}
            </details>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</div>
{#if viewingAtt}
  {@const vatt = viewingAtt.att}
  {@const vsrc = vatt.kind === 'image' ? (attSrcs[viewingAtt.idx] || vatt.dataUrl) : null}
  <SowModal title={vatt.name || i18n.t.chatwidgets.bubble.filesTitle} maxWidth="max-w-2xl" onclose={closeAttViewer}>
    <div class="flex flex-col gap-2 text-xs max-h-[70vh] overflow-y-auto sow-scroll">
      {#if vatt.kind === 'image'}
        {#if vsrc}
          <img data-chat-image src={vsrc} alt={vatt.name} class="w-full h-auto object-contain rounded-xl max-h-[65vh] bg-black/40" />
        {:else}
          <p class="text-white/50">{vatt.name}</p>
        {/if}
      {:else}
        <pre class="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-white/85 bg-black/30 border border-white/10 rounded-xl p-3">{(vatt.text || '').trim() || '…'}</pre>
        {#if vatt.truncated}
          <span class="font-mono text-[10px] text-amber-300/80">…</span>
        {/if}
      {/if}
    </div>
  </SowModal>
{/if}
