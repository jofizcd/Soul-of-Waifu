<script lang="ts">
  import { X, Volume2 } from 'lucide-svelte';
  import { tooltip } from '../../utils/tooltip';
  import { i18n } from '../../i18n/translations.svelte';
  import {
    prettifySubtitleQuotes,
    splitSubtitleSegments,
    type SubtitleSegment,
  } from '../../utils/subtitle-format';
  interface Props {
    text: string;
    fading?: boolean;
    placement?: 'top' | 'bottom';
    raised?: boolean;
    closeTooltip?: string;
    replayTooltip?: string;
    onClose?: () => void;
    onReplay?: () => void;
  }
  const {
    text,
    fading = false,
    placement = 'bottom',
    raised = false,
    closeTooltip = 'Hide subtitles',
    replayTooltip = 'Replay voice',
    onClose,
    onReplay,
  }: Props = $props();
  const prettyText = $derived(prettifySubtitleQuotes(text, i18n.currentLanguage));
  const segments = $derived(splitSubtitleSegments(prettyText));
  interface Token {
    seg: number;
    chunk: string;
  }
  const tokens = $derived<Token[]>(
    segments.flatMap((s, i) =>
      s.text
        .split(/(\s+)/)
        .filter((c) => c.length > 0)
        .map((chunk) => ({ seg: i, chunk })),
    ),
  );
  let shownWords = $state(0);
  let revealTimer: ReturnType<typeof setInterval> | null = null;
  function stopReveal() {
    if (revealTimer) {
      clearInterval(revealTimer);
      revealTimer = null;
    }
  }
  let prevText = '';
  $effect(() => {
    const cur = text;
    const total = tokens.length;
    stopReveal();
    if (total === 0) {
      shownWords = 0;
      prevText = cur;
      return;
    }
    const isAppend = prevText.length > 0 && cur.startsWith(prevText);
    prevText = cur;
    shownWords = isAppend ? Math.min(shownWords, total) : 0;
    const perTick = Math.max(1, Math.ceil(total / 70));
    revealTimer = setInterval(() => {
      shownWords += perTick;
      if (shownWords >= total) {
        shownWords = total;
        stopReveal();
      }
    }, 30);
    return stopReveal;
  });
  interface VisibleSegment {
    seg: SubtitleSegment;
    text: string;
  }
  const visibleSegments = $derived.by<VisibleSegment[]>(() => {
    const shown = tokens.slice(0, shownWords);
    const out: VisibleSegment[] = [];
    for (const t of shown) {
      const last = out[out.length - 1];
      if (last && segments[t.seg] === last.seg) {
        last.text += t.chunk;
      } else {
        out.push({ seg: segments[t.seg], text: t.chunk });
      }
    }
    return out;
  });
  function segClass(seg: SubtitleSegment): string {
    if (seg.code) return 'font-mono text-[13px] bg-white/15 rounded px-1 py-px';
    if (seg.bold) return 'font-extrabold';
    if (seg.em) return 'italic text-white/85';
    return '';
  }
</script>
<style>
  @keyframes sow-sub-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  .sow-sub-line {
    animation: sow-sub-in 0.35s ease-out;
  }
  @media (prefers-reduced-motion: reduce) {
    .sow-sub-line {
      animation: none;
    }
  }
</style>
<div
  class="group absolute {placement === 'top' ? 'top-6' : raised ? 'bottom-[69px]' : 'bottom-[25px]'} inset-x-3 z-20 flex justify-center pointer-events-none motion-reduce:transition-none transition-opacity duration-700 ease-out
         {fading ? 'opacity-0' : 'opacity-100'}"
>
  <p
    class="sow-sub-line motion-reduce:animate-none max-w-full text-center font-sans text-[15px] font-bold leading-snug text-white select-text bg-black/45 backdrop-blur-sm rounded-xl px-3 py-1.5 [text-shadow:0_2px_10px_rgba(0,0,0,0.95),0_0_3px_rgba(0,0,0,1)]"
  >{#each visibleSegments as v, i (i)}{#if v.text}<span class={segClass(v.seg)}>{v.text}</span>{/if}{/each}</p>
  {#if onReplay || onClose}
    <div
      class="absolute -top-7 left-1/2 -translate-x-1/2 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity pointer-events-auto"
    >
      {#if onReplay}
        <button
          onclick={onReplay}
          class="text-white/60 hover:text-white bg-black/50 hover:bg-black/70 rounded-full p-1 transition-colors cursor-pointer"
          use:tooltip={{ text: replayTooltip, position: 'top' }}
          aria-label={replayTooltip}
        >
          <Volume2 class="w-3 h-3" />
        </button>
      {/if}
      {#if onClose}
        <button
          onclick={onClose}
          class="text-white/60 hover:text-white bg-black/50 hover:bg-black/70 rounded-full p-1 transition-colors cursor-pointer"
          use:tooltip={{ text: closeTooltip, position: 'top' }}
          aria-label={closeTooltip}
        >
          <X class="w-3 h-3" />
        </button>
      {/if}
    </div>
  {/if}
</div>
