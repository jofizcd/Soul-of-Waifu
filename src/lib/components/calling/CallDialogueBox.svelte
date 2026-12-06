<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import { ruCalling, enCalling } from '../../i18n/calling';
  import { callingStore } from '../../stores/calling.svelte';
  import type { CallingState, DialogueSize } from '../../stores/calling.svelte';
  import { renderChatMarkdown } from '../../utils/markdown';
  import { copyCode } from '../../utils/copyCode';
  interface Props {
    speaker?: string;
    text?: string;
    isStreaming?: boolean;
    visible?: boolean;
    state?: CallingState;
    size?: DialogueSize;
  }
  let {
    speaker = '',
    text = '',
    isStreaming = false,
    visible = true,
    state = 'STOPPED',
    size = undefined,
  }: Props = $props();
  const t = $derived(i18n.pick(ruCalling, enCalling));
  function formatSoWText(raw: string): string {
    return renderChatMarkdown(raw || '', {
      copy: i18n.t.chatwidgets?.bubble?.copy || 'Copy',
      copied: i18n.t.chatwidgets?.bubble?.copied || 'Copied!',
    });
  }
  const cleanText = $derived(String(text || '').trim());
  const isThinking = $derived(state === 'PROCESSING' && !cleanText);
  const currentSize = $derived(size || callingStore.dialogueSize || 'normal');
  const sizeStyles = $derived.by(() => {
    switch (currentSize) {
      case 'xl':
        return {
          wrapper: 'max-w-[64rem]',
          box: 'px-7 py-5 rounded-2xl gap-2.5',
          text: 'text-[17.5px] leading-[1.65] max-h-80',
          speaker: 'text-[13.5px] px-4.5 py-1',
          cursor: 'w-2 h-4',
        };
      case 'large':
        return {
          wrapper: 'max-w-[52rem]',
          box: 'px-6 py-4 rounded-xl gap-2',
          text: 'text-[16px] leading-[1.6] max-h-56',
          speaker: 'text-[12.5px] px-4 py-0.5',
          cursor: 'w-1.5 h-3.5',
        };
      case 'normal':
      default:
        return {
          wrapper: 'max-w-[42rem]',
          box: 'px-5 py-3.5 rounded-[var(--ui-radius)] gap-1.5',
          text: 'text-[14.5px] leading-relaxed max-h-36',
          speaker: 'text-[12px] px-3.5 py-0.5',
          cursor: 'w-1.5 h-3.5',
        };
    }
  });
  function handleClick(e: MouseEvent) {
    e.stopPropagation();
    if (typeof window !== 'undefined' && window.getSelection()?.toString().trim()) {
      return;
    }
    if (state === 'SPEAKING' || state === 'PROCESSING') {
      callingStore.bargeIn();
      return;
    }
    if (!isStreaming) {
      callingStore.clearDialogueTimer();
      callingStore.isDialogueVisible = false;
    }
  }
  function handleMouseEnter() {
    if (!isStreaming && state !== 'PROCESSING') {
      callingStore.clearDialogueTimer();
    }
  }
  function handleMouseLeave() {
    if (!isStreaming && state !== 'PROCESSING' && visible) {
      callingStore.armDialogueFadeTimer();
    }
  }
</script>
<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  onclick={handleClick}
  onmouseenter={handleMouseEnter}
  onmouseleave={handleMouseLeave}
  class="pointer-events-auto transition-all duration-500 ease-out mx-auto w-full {sizeStyles.wrapper}
         {visible && (cleanText || isThinking) ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'}"
  aria-live="polite"
>
  {#if speaker}
    <div class="inline-flex items-center gap-1.5 {sizeStyles.speaker} rounded-t-[var(--ui-radius-sm)] border-t border-x border-[var(--glass-border)] bg-[#101014]/90 font-semibold text-[var(--accent-bright,var(--accent))] tracking-wide select-none backdrop-blur-md shadow-sm transition-all duration-300">
      <span>{speaker}</span>
    </div>
  {/if}
  <div class="{sizeStyles.box} {speaker ? 'rounded-tl-none' : ''} border border-[var(--glass-border)] bg-[#101014]/85 backdrop-blur-md shadow-2xl shadow-black/60 flex flex-col transition-all duration-300">
    {#if isThinking}
      <div class="flex items-center gap-2.5 py-1 text-xs font-mono text-white/50 tracking-wider">
        <span class="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-ping"></span>
        <span>{t.captionThinking}</span>
      </div>
    {:else}
      <div
        class="{sizeStyles.text} select-text overflow-y-auto sow-scroll pr-1 font-sans break-words transition-all duration-300"
        style="color: var(--bubble-text, #E8E8E8);"
        use:copyCode
      >
        {@html formatSoWText(cleanText)}{#if isStreaming}<span class="inline-block {sizeStyles.cursor} ml-1 bg-[var(--accent)] animate-pulse rounded-sm align-middle"></span>{/if}
      </div>
    {/if}
  </div>
</div>
