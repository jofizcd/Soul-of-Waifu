<script lang="ts">
  import { onMount } from 'svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruCalling, enCalling } from '../../i18n/calling';
  import { callingStore } from '../../stores/calling.svelte';
  import { Mic, MicOff, Send, Volume2, VolumeX, Phone, PhoneOff } from 'lucide-svelte';
  import { tooltip } from '../../utils/tooltip';
  interface Props {
    onmic: () => void;
    ontogglecall: () => void;
    onsend: (text: string) => void;
    error?: string | null;
  }
  let { onmic, ontogglecall, onsend, error = null }: Props = $props();
  const t = $derived(i18n.pick(ruCalling, enCalling));
  let draft = $state('');
  let inputEl: HTMLInputElement | null = $state(null);
  const stopped = $derived(callingStore.state === 'STOPPED');
  const canSend = $derived(draft.trim().length > 0);
  onMount(() => {
    requestAnimationFrame(() => inputEl?.focus());
  });
  function submit() {
    const text = draft.trim();
    if (!text) return;
    draft = '';
    onsend(text);
    requestAnimationFrame(() => inputEl?.focus());
  }
  const iconBtn =
    'flex items-center justify-center border transition-colors duration-150 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed';
</script>
<div class="flex shrink-0 flex-col border-t border-white/5 bg-[#101014]/90 backdrop-blur-md">
  {#if error}
    <p class="border-b border-white/5 px-4 py-1 text-[11px] text-amber-300/80">{error}</p>
  {/if}
  <div class="flex items-center gap-2 px-4 py-2.5">
  <button
    onclick={onmic}
    use:tooltip={{
      text: !callingStore.micActive || callingStore.isMicMuted ? t.mic.enable : t.mic.disable,
      position: 'top',
    }}
    aria-label={!callingStore.micActive || callingStore.isMicMuted ? t.mic.enable : t.mic.disable}
    aria-pressed={callingStore.micActive && !callingStore.isMicMuted}
    class="{iconBtn} h-10 w-10 shrink-0 rounded-[var(--ui-radius-sm)]
           {!callingStore.micActive || callingStore.isMicMuted
              ? 'border-[var(--glass-border)] bg-white/[0.04] text-white/55 hover:bg-white/10 hover:text-white'
              : 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent-bright,var(--accent))]'}"
  >
    {#if callingStore.micActive && !callingStore.isMicMuted}
      <Mic class="w-[18px] h-[18px]" />
    {:else}
      <MicOff class="w-[18px] h-[18px]" />
    {/if}
  </button>
  <div class="flex min-w-0 flex-1 items-center gap-2">
    <input
      bind:this={inputEl}
      type="text"
      bind:value={draft}
      placeholder={t.placeholderInput}
      onkeydown={(e) => {
        if (e.key === 'Enter' && !e.isComposing) submit();
      }}
      class="h-10 min-w-0 flex-1 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.04] px-3.5 text-sm text-white placeholder:text-white/35 outline-none transition-colors focus:border-[var(--accent)]/60"
    />
    <button
      onclick={submit}
      disabled={!canSend}
      use:tooltip={{ text: t.sendTurnTooltip, position: 'top' }}
      aria-label={t.sendTurnTooltip}
      class="{iconBtn} h-10 w-10 shrink-0 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.04] hover:bg-white/[0.08] text-[var(--accent-bright,var(--accent))] disabled:opacity-30"
    >
      <Send class="w-4 h-4" />
    </button>
  </div>
  <div class="h-6 w-px shrink-0 bg-white/10"></div>
  <button
    onclick={() => callingStore.toggleSpeakerMute()}
    use:tooltip={{
      text: callingStore.isSpeakerMuted ? t.speakers.enable : t.speakers.disable,
      position: 'top',
    }}
    aria-label={callingStore.isSpeakerMuted ? t.speakers.enable : t.speakers.disable}
    aria-pressed={!callingStore.isSpeakerMuted}
    class="{iconBtn} h-10 w-10 shrink-0 rounded-[var(--ui-radius-sm)]
           {callingStore.isSpeakerMuted
              ? 'border-amber-400/45 bg-amber-400/10 text-amber-300'
              : 'border-[var(--glass-border)] bg-white/[0.04] text-white/55 hover:bg-white/10 hover:text-white'}"
  >
    {#if callingStore.isSpeakerMuted}
      <VolumeX class="w-[18px] h-[18px]" />
    {:else}
      <Volume2 class="w-[18px] h-[18px]" />
    {/if}
  </button>
  <button
    onclick={ontogglecall}
    use:tooltip={{ text: stopped ? t.call.start : t.call.end, position: 'top' }}
    aria-label={stopped ? t.call.start : t.call.end}
    class="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ui-radius-sm)] border transition-all duration-150 active:scale-95 cursor-pointer
           {stopped
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]'
              : 'border-rose-500/60 bg-rose-600 text-white hover:bg-rose-500'}"
  >
    {#if stopped}
      <Phone class="w-[18px] h-[18px]" />
    {:else}
      <PhoneOff class="w-[18px] h-[18px]" />
    {/if}
  </button>
  </div>
</div>
