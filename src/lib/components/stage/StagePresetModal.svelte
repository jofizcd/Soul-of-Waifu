<script lang="ts">
import { i18n } from '../../i18n/translations.svelte';
import { STAGE_PRESETS, presetTitle, presetDescription, type StagePresetDefinition } from '../../stage';
import SowModal from '../common/SowModal.svelte';
import { Flame } from 'lucide-svelte';
interface Props {
  onpick: (preset: StagePresetDefinition) => void;
  onclose: () => void;
}
  let { onpick, onclose }: Props = $props();
  const isRu = $derived(i18n.currentLanguage === 'ru');
</script>
<SowModal title={i18n.t.stage.loadPreset} maxWidth="max-w-xl" {onclose}>
  <div class="space-y-2.5">
    {#each STAGE_PRESETS as preset}
      <div class="p-4 rounded-xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] hover:border-[var(--accent)] transition-colors space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h4 class="text-sm font-bold text-[var(--text-primary)]">{presetTitle(preset, isRu)}</h4>
          <button
            type="button"
            class="px-3 py-1 rounded-lg text-xs font-bold bg-[var(--accent)] text-[var(--accent-foreground)] hover:brightness-110 transition-colors cursor-pointer shrink-0"
            onclick={() => onpick(preset)}
          >
            {i18n.t.stage.import}
          </button>
        </div>
        <p class="text-xs text-[var(--text-muted)] leading-relaxed">{presetDescription(preset, isRu)}</p>
      </div>
    {/each}
  </div>
</SowModal>
