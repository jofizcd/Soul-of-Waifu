<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { callingStore } from '../../stores/calling.svelte';
  import { companionStore } from '../../stores/companion.svelte';
  import { resolveVisualMode } from '../../utils/visual-mode';
  import { hasAssignedTts } from '../../utils/tts-model-registry';
  import { sow_toast } from '../../stores/toast.svelte';
  import { Loader2 } from 'lucide-svelte';
  const t = $derived(i18n.t.modalCallMode);
  const open = $derived(dialogStore.activeModal.type === 'call_mode');
  type CallMode = 'sow_system' | 'companion';
  const MODES: CallMode[] = ['sow_system', 'companion'];
  let selected = $state<CallMode>('sow_system');
  let busy = $state(false);
  const char = $derived<any>(dialogStore.activeModal.data?.character || null);
  const ttsMissing = $derived.by(() => {
    if (!char) return false;
    return !hasAssignedTts(char);
  });
  const companionVisualBlocked = $derived.by(() => {
    if (!char) return false;
    const kind = resolveVisualMode(char).kind;
    return kind !== 'sowlive' && kind !== 'vrm';
  });
  const companionBlocked = $derived(ttsMissing || companionVisualBlocked);
  const sowBlocked = false;
  const startBlocked = $derived(
    (selected === 'sow_system' && sowBlocked) ||
      (selected === 'companion' && companionBlocked),
  );
  $effect(() => {
    if (open) {
      busy = false;
    }
  });
  function close() {
    if (busy) return;
    dialogStore.closeModal();
  }
  async function start() {
    if (busy || !char) return;
    if (selected === 'companion' && ttsMissing) {
      sow_toast(t.needsTts, t.openFailedTitle, 'warning', 6000);
      return;
    }
    if (selected === 'companion' && companionVisualBlocked) {
      sow_toast(t.companionNeeds3d, t.openFailedTitle, 'warning', 6000);
      return;
    }
    busy = true;
    try {
      if (selected === 'companion') {
        const result = await companionStore.openOverlay(char.name, char);
        if (result !== 'ok') {
          const message =
            result === 'no_tts'
              ? t.needsTts
              : result === 'not_3d_mode'
                ? t.companionNeeds3d
                : result === 'missing_asset'
                  ? t.companionMissingAsset
                  : result === 'no_character'
                    ? t.noCharacter
                    : t.openFailed.replace('{err}', result);
          sow_toast(message, t.openFailedTitle, 'warning', 6000);
          return;
        }
        dialogStore.closeModal();
        return;
      }
      const err = await callingStore.openCallingWindow(char);
      if (err) {
        if (err === 'NO_CHARACTER') {
          sow_toast(t.noCharacter, t.openFailedTitle, 'warning');
        } else if (err === 'NO_TTS') {
          sow_toast(t.needsTts, t.openFailedTitle, 'warning', 6000);
        } else {
          sow_toast(t.openFailed.replace('{err}', err), t.openFailedTitle, 'error', 6000);
        }
        return;
      }
      dialogStore.closeModal();
    } finally {
      busy = false;
    }
  }
  function handleKeydown(e: KeyboardEvent) {
    if (!open || busy) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      void start();
    }
  }
</script>
<svelte:window onkeydown={handleKeydown} />
{#if open}
  <SowModal
    title={t.title}
    maxWidth="max-w-md"
    onclose={close}
  >
    <div class="flex flex-col gap-4 text-xs">
      <p class="text-white/60 leading-relaxed">
        {t.subtitle}
      </p>
      <div class="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label={t.title}>
        {#each MODES as mode}
          {@const isSow = mode === 'sow_system'}
          {@const copy = isSow ? t.sow : t.companion}
          {@const isSelected = selected === mode}
          {@const blocked = isSow ? false : companionBlocked}
          {@const blockedHint = isSow
            ? ''
            : ttsMissing
              ? t.ttsDisabledHint
              : t.companionDisabledHint}
          <button
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-disabled={blocked}
            onclick={() => {
              if (blocked) return;
              selected = mode;
            }}
            ondblclick={() => {
              if (blocked) return;
              selected = mode;
              void start();
            }}
            disabled={blocked}
            class="p-3.5 rounded-xl text-left transition-colors duration-150 flex flex-col gap-1.5 border
                   {blocked
              ? 'border-transparent bg-white/[0.02] opacity-45 cursor-not-allowed'
              : isSelected
                ? 'bg-[var(--accent-soft)] border-[var(--accent)] shadow-sm cursor-pointer'
                : 'border-transparent bg-white/[0.03] hover:bg-white/[0.06] cursor-pointer'}"
          >
            <span class="font-bold text-white text-xs">
              {copy.name}
            </span>
            <span class="text-[10px] font-mono uppercase tracking-wider text-white/40">
              {blocked ? blockedHint : copy.badge}
            </span>
            <span class="text-[11px] text-white/50">{copy.description}</span>
          </button>
        {/each}
      </div>
      <div class="flex items-center justify-end gap-2 pt-3 border-t border-white/10 mt-1">
        <button
          type="button"
          onclick={close}
          disabled={busy}
          class="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 font-bold text-white/70 text-xs transition-colors duration-150 cursor-pointer disabled:opacity-50"
        >
          {t.cancel}
        </button>
        <button
          type="button"
          onclick={() => void start()}
          disabled={busy || !char || startBlocked}
          class="px-5 py-2 rounded-xl glass-button-primary font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-lg disabled:opacity-50 transition-colors duration-150"
        >
          {#if busy}
            <Loader2 class="w-4 h-4 animate-spin" />
            <span>{t.starting}</span>
          {:else}
            <span>{t.start}</span>
          {/if}
        </button>
      </div>
    </div>
  </SowModal>
{/if}
