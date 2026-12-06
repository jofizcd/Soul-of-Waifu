<script lang="ts">
  import { chatStore } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { tooltip } from '../../utils/tooltip';
  import { resolveVisualMode } from '../../utils/visual-mode';
  import { EmotionImageSource } from '../visualization/emotion-image.svelte';
  const visual = $derived(resolveVisualMode(chatStore.activeCharacter as any));
  const folder = $derived((chatStore.activeCharacter as any)?.expression_images_folder || '');
  const active = $derived(visual.kind === 'sprite');
  const emotion = $derived.by(() => {
    const msgs = chatStore.messages;
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (m.sender !== 'user') return m.emotion || 'neutral';
    }
    const shard: any = charactersStore.activeShard;
    const activeChat = shard?.chats?.[shard?.current_chat || 'default'];
    if (activeChat?.current_emotion) return activeChat.current_emotion;
    return 'neutral';
  });
  const emotionImage = new EmotionImageSource();
  const src = $derived(emotionImage.src);
  $effect(() => {
    if (active) void emotionImage.resolve(folder, emotion);
    else emotionImage.clear();
  });
  const VIZ_W_KEY = 'sow_viz_panel_width';
  const VIZ_W_MIN = 220;
  const VIZ_W_MAX = 720;
  const VIZ_W_DEFAULT = 320;
  function loadVizWidth(): number {
    try {
      const v = Number(localStorage.getItem(VIZ_W_KEY));
      if (Number.isFinite(v)) return Math.min(VIZ_W_MAX, Math.max(VIZ_W_MIN, v));
    } catch {}
    return VIZ_W_DEFAULT;
  }
  let vizWidth = $state(loadVizWidth());
  let resizing = $state(false);
  const stageBgUrl = $derived(resolveAvatarUrl((chatStore as any)?.stageBackground));
  const stageBgOpacity = $derived(((chatStore as any)?.stageBackgroundOpacity ?? 100) / 100);
  function onResizeStart(e: PointerEvent) {
    e.preventDefault();
    resizing = true;
    const startX = e.clientX;
    const startW = vizWidth;
    try {
      (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId);
    } catch {}
    const move = (ev: PointerEvent) => {
      vizWidth = Math.min(VIZ_W_MAX, Math.max(VIZ_W_MIN, Math.round(startW + (startX - ev.clientX))));
    };
    const up = () => {
      resizing = false;
      try {
        localStorage.setItem(VIZ_W_KEY, String(vizWidth));
      } catch {}
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
</script>
{#if active && src}
  <aside
    class="hidden md:flex shrink-0 h-full min-h-0 flex-col items-center justify-center p-4 pl-5 border-l border-white/10 bg-black/20 backdrop-blur-md relative"
    style="width: {vizWidth}px;"
    aria-label={i18n.t.chatwidgets.viz.expression}
  >
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={i18n.t.chatwidgets.viz.resizeAria}
      use:tooltip={{ text: i18n.t.chatwidgets.viz.resizeTitle, position: 'top' }}
      onpointerdown={onResizeStart}
      class="absolute left-0 top-0 bottom-0 w-2.5 -ml-1 cursor-col-resize flex items-center justify-center group touch-none {resizing ? 'bg-sky-500/25' : 'hover:bg-sky-500/15'} transition-colors"
    >
      <div class="w-1 h-12 rounded-full {resizing ? 'bg-sky-400' : 'bg-white/15 group-hover:bg-sky-400/70'} transition-colors"></div>
    </div>
    <div class="w-full rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-black/40 relative">
      {#if stageBgUrl}
        <div
          class="absolute inset-0 bg-cover bg-center pointer-events-none"
          style="background-image: url('{stageBgUrl}'); opacity: {stageBgOpacity};"
        ></div>
      {/if}
      <img src={src} alt={emotion} class="relative z-10 w-full h-auto object-contain max-h-[60vh]" draggable="false" />
    </div>
    <span class="mt-2 text-[10px] font-mono uppercase tracking-widest text-white/40">{emotion}</span>
  </aside>
{/if}
