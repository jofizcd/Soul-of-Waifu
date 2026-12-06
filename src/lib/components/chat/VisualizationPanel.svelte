<script lang="ts">
  import { chatStore } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { callingStore } from '../../stores/calling.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { ttsStore } from '../../stores/tts.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { tooltip } from '../../utils/tooltip';
  import { i18n } from '../../i18n/translations.svelte';
  import ExpressionPanel from './ExpressionPanel.svelte';
  import ModelStage from '../visualization/ModelStage.svelte';
  import FramingControl, { loadFraming } from '../visualization/FramingControl.svelte';
  import { resolveVisualMode } from '../../utils/visual-mode';
  const char = $derived(chatStore.activeCharacter as any);
  const exprFolder = $derived(char?.expression_images_folder || '');
  const sowliveSource = $derived(char?.sowlive_model || '');
  const vrmFile = $derived(char?.vrm_model_file || '');
  const visual = $derived(resolveVisualMode(char));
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
  const mouth = $derived(Math.max(ttsStore.mouthLevel, callingStore.mouthOpen ?? 0));
  const fps = $derived(parseInt(String((settingsStore as any).modules?.targetFps || '60'), 10) || 60);
  const showExpressions = $derived(visual.kind === 'sprite');
  const show3d = $derived(visual.kind === 'sowlive' || visual.kind === 'vrm');
  let stageRef = $state<any>(null);
  let chatFraming = $state<'full' | 'bust' | 'face' | null>(loadFraming('sowlive-framing-chat'));
  let lastDirectedId: string | null = null;
  let stageStatus: 'idle' | 'loading' | 'ready' | 'error' = $state('idle');
  $effect(() => {
    if (visual.kind !== 'sowlive' || !stageRef || stageStatus !== 'ready') return;
    const msgs = chatStore.messages;
    const last = msgs[msgs.length - 1] as any;
    if (!last || last.sender === 'user' || (last.id && last.id === lastDirectedId)) return;
    lastDirectedId = last.id || null;
    try {
      stageRef.direct(msgs);
    } catch {}
  });
  $effect(() => {
    if (visual.kind !== 'sowlive' || stageStatus !== 'ready') return;
    const timer = setInterval(() => {
      try {
        stageRef?.direct(chatStore.messages);
      } catch {}
    }, 10000);
    return () => clearInterval(timer);
  });
  let stageVisual = $state(false);
  const stageBgUrl = $derived(resolveAvatarUrl(chatStore.stageBackground));
  const stageBgOpacity = $derived((chatStore.stageBackgroundOpacity ?? 100) / 100);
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
  function onResizeStart(e: PointerEvent) {
    e.preventDefault();
    resizing = true;
    const startX = e.clientX;
    const startW = vizWidth;
    let moveRaf = 0;
    try {
      (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId);
    } catch {}
    const move = (ev: PointerEvent) => {
      if (moveRaf) return;
      const clientX = ev.clientX;
      moveRaf = requestAnimationFrame(() => {
        moveRaf = 0;
        vizWidth = Math.min(VIZ_W_MAX, Math.max(VIZ_W_MIN, Math.round(startW + (startX - clientX))));
      });
    };
    const up = () => {
      if (moveRaf) {
        cancelAnimationFrame(moveRaf);
        moveRaf = 0;
      }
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
{#if showExpressions}
  <ExpressionPanel />
{:else if show3d}
  <aside
    class="hidden md:flex shrink-0 h-full min-h-0 flex-col p-4 pl-5 border-l border-white/10 bg-[#0e0e14]/90 relative"
    style="width: {vizWidth}px;"
    aria-label={i18n.t.chatwidgets.viz.model3d}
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
    <div class="flex-1 min-h-0 rounded-2xl overflow-hidden border border-white/10 bg-black/40 relative">
      {#if stageBgUrl}
        <div
          class="absolute inset-0 bg-cover bg-center pointer-events-none"
          style="background-image: url('{stageBgUrl}'); opacity: {stageBgOpacity};"
        ></div>
      {/if}
      <div class="absolute inset-0">
        <ModelStage
          bind:this={stageRef}
          mode={visual.mode}
          {vrmFile}
          {sowliveSource}
          {emotion}
          mouthOpen={mouth}
          mouthVowel={ttsStore.mouthVowel}
          targetFps={fps}
          framing={chatFraming}
          pokeOnClick={true}
          stageBackground={stageBgUrl}
          bind:hasVisual={stageVisual}
          bind:stageStatus
        />
        {#if !stageVisual}
          <div class="w-full h-full flex items-center justify-center text-white/40 text-xs px-4 text-center">
            {visual.mode === 'SoW Live' ? i18n.t.chatwidgets.viz.sowliveComing : i18n.t.chatwidgets.viz.vrmMissing}
          </div>
        {/if}
      </div>
    </div>
    <span class="mt-2 text-center text-[10px] font-mono uppercase tracking-widest text-white/40">{emotion}</span>
    {#if visual.mode === 'SoW Live'}
      <div class="mt-1.5 flex justify-center">
        <FramingControl
          bind:value={chatFraming}
          storageKey="sowlive-framing-chat"
          onPick={(v) => {
            try {
              stageRef?.setFraming?.(v);
            } catch {
            }
          }}
        />
      </div>
    {/if}
  </aside>
{/if}
