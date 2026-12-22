<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import { ruCalling, enCalling } from '../../i18n/calling';
  import { callingStore } from '../../stores/calling.svelte';
  import { ttsStore } from '../../stores/tts.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { createAvatarSource } from '../../utils/avatar-source.svelte';
  import { resolveVisualMode } from '../../utils/visual-mode';
  import ModelStage from '../visualization/ModelStage.svelte';
  import FramingControl, { loadFraming } from '../visualization/FramingControl.svelte';
  import { EmotionImageSource } from '../visualization/emotion-image.svelte';
  import CallDialogueBox from './CallDialogueBox.svelte';
  interface Props {
    char?: any;
  }
  let { char = null }: Props = $props();
  const t = $derived(i18n.pick(ruCalling, enCalling));
  const charName = $derived((char?.name as string) || t.defaultCharName);
  const charAvatar = createAvatarSource(() => char?.avatar);
  const visual = $derived(resolveVisualMode(char));
  const emotion = $derived(callingStore.currentEmotion || 'neutral');
  const exprFolder = $derived(visual.kind === 'sprite' ? (char?.expression_images_folder || '') : '');
  const emotionImage = new EmotionImageSource();
  const spriteSrc = $derived(emotionImage.src);
  $effect(() => {
    if (exprFolder) void emotionImage.resolve(exprFolder, emotion);
    else emotionImage.clear();
  });
  let stageStatus = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
  let stageRef = $state<any>(null);
  let callFraming = $state<'full' | 'bust' | 'face' | null>(loadFraming('sowlive-framing-call'));
  let lastCallEmotion = '';
  $effect(() => {
    const emo = emotion || 'neutral';
    if (visual.kind !== 'sowlive' || !stageRef || stageStatus !== 'ready' || emo === lastCallEmotion) return;
    lastCallEmotion = emo;
    try {
      stageRef.direct([{ sender: 'character', emotion: emo, text: '', timestamp: Date.now() }]);
    } catch {}
  });
  const mouth = $derived(Math.max(ttsStore.mouthLevel, callingStore.mouthOpen ?? 0));
  const fps = $derived(
    parseInt(String((settingsStore as any).modules?.targetFps || '60'), 10) || 60,
  );
  const show3d = $derived(visual.kind === 'sowlive' || visual.kind === 'vrm');
  const spriteActive = $derived(visual.kind === 'sprite' && !!spriteSrc);
  const portraitActive = $derived(
    !spriteActive && (!show3d || stageStatus !== 'ready'),
  );
  const modelMissing = $derived(
    visual.mode !== 'Nothing' && portraitActive && (!show3d || stageStatus === 'error'),
  );
</script>
<div class="absolute inset-0 overflow-hidden">
  <div
    class="absolute inset-0 transition-colors duration-500"
    style="background-color: {callingStore.backgroundType === 'Solid Color'
      ? callingStore.backgroundColor
      : '#0c0c12'};"
  >
    {#if callingStore.backgroundType === 'Image' && callingStore.backgroundImage}
      <img
        src={resolveAvatarUrl(callingStore.backgroundImage)}
        alt=""
        draggable="false"
        class="absolute inset-0 w-full h-full object-cover opacity-40 pointer-events-none"
      />
    {/if}
  </div>
  <div
    class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[130%] aspect-square rounded-full pointer-events-none"
    style="background: radial-gradient(circle, {callingStore.statusColor}55 0%, {callingStore.statusColor}18 38%, transparent 68%);
           transform: translate(-50%, -50%) scale({1 + mouth * 0.05});
           transition: background 400ms ease;"
  ></div>
  <div class="absolute inset-x-0 bottom-0 overflow-hidden transition-all duration-500 ease-in-out {callingStore.isUiHidden ? 'top-0' : 'top-10'}">
    {#if char && show3d}
      <div class="absolute inset-0">
        <ModelStage
          motionStyle={(char as any)?.vrm_motion_style || 'natural'}
          bind:this={stageRef}
          mode={visual.mode}
          vrmFile={char?.vrm_model_file || ''}
          sowliveSource={char?.sowlive_model || ''}
          {emotion}
          mouthOpen={mouth}
          mouthVowel={ttsStore.mouthVowel}
          targetFps={fps}
          transformScope="call"
          showHints={false}
          framing={callFraming}
          bind:stageStatus
        />
        {#if visual.kind === 'sowlive'}
          <div class="absolute bottom-2 right-2 z-10">
            <FramingControl
              bind:value={callFraming}
              storageKey="sowlive-framing-call"
              onPick={(v) => {
                try {
                  stageRef?.setFraming?.(v);
                } catch {
                }
              }}
            />
          </div>
        {/if}
      </div>
    {/if}
    {#if char && spriteActive}
      <img
        src={spriteSrc}
        alt={charName}
        draggable="false"
        class="absolute inset-0 w-full h-full object-contain"
      />
    {/if}
    {#if char && portraitActive}
      <div class="absolute inset-0 grid place-items-center [container-type:size]">
        <div class="relative aspect-square w-[min(62cqw,62cqh,360px)] overflow-hidden rounded-full bg-[#181820] shadow-xl ring-1 ring-white/15">
          {#if charAvatar.src && !charAvatar.failed}
            <img
              src={charAvatar.src}
              alt={charName}
              draggable="false"
              onerror={() => charAvatar.markFailed()}
              class="absolute inset-0 w-full h-full object-cover"
            />
          {:else}
            <div class="absolute inset-0 flex items-center justify-center">
              <span class="text-[min(26cqw,26cqh,9rem)] font-black text-white/10 leading-none select-none">
                {charName[0]}
              </span>
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </div>
  {#each [
    { pos: 'left-2 border-t border-l', top: true },
    { pos: 'right-2 border-t border-r', top: true },
    { pos: 'bottom-2 left-2 border-b border-l', top: false },
    { pos: 'bottom-2 right-2 border-b border-r', top: false },
  ] as corner}
    <div
      class="pointer-events-none absolute h-5 w-5 border-[var(--accent)]/45 {corner.pos} transition-all duration-500 ease-in-out {corner.top ? (callingStore.isUiHidden ? 'top-2' : 'top-11') : 'bottom-2'}"
    ></div>
  {/each}
  {#if modelMissing}
    <p
      class="pointer-events-none absolute left-8 top-24 max-w-[60%] truncate text-[11px] text-amber-300/80"
    >
      {t.modelMissing}
    </p>
  {/if}
  <div class="pointer-events-none absolute inset-x-0 bottom-6 px-4 md:px-10 z-20">
    <CallDialogueBox
      speaker={callingStore.dialogueSpeaker || charName}
      text={callingStore.dialogueText || callingStore.streamingAiText}
      isStreaming={callingStore.isDialogueStreaming}
      visible={callingStore.isDialogueVisible}
      state={callingStore.state}
      size={callingStore.dialogueSize}
    />
  </div>
</div>
