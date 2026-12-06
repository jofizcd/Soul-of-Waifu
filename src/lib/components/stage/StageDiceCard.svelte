<script lang="ts">
  import type { DiceRollResult } from '../../utils/chat-parsers';
  import { i18n } from '../../i18n/translations.svelte';
  import { rollLabel } from '../../stage/ui/format';
  import { Dices, Sparkles, AlertTriangle, CheckCircle2, XCircle } from 'lucide-svelte';
  interface Props {
    result: DiceRollResult;
  }
  let { result }: Props = $props();
  const tone = $derived.by(() => {
    if (result.outcome === 'extreme' || result.is_critical_success) return 'crit' as const;
    if (result.outcome === 'fumble' || result.is_critical_failure) return 'fumble' as const;
    if (result.outcome === 'weak') return 'mixed' as const;
    if (result.success === true) return 'good' as const;
    if (result.success === false) return 'bad' as const;
    return 'neutral' as const;
  });
  const toneBorder = $derived(
    tone === 'crit'
      ? 'border-[var(--warning)]/50'
      : tone === 'fumble'
        ? 'border-[var(--danger)]/50'
        : tone === 'mixed'
          ? 'border-[var(--accent)]/45'
          : tone === 'good'
            ? 'border-[var(--success)]/45'
            : tone === 'bad'
              ? 'border-[var(--danger)]/45'
              : 'border-[var(--glass-border)]',
  );
  const toneSurface = $derived(
    tone === 'crit'
      ? 'bg-[var(--warning)]/8'
      : tone === 'fumble' || tone === 'bad'
        ? 'bg-[var(--danger)]/8'
        : tone === 'mixed'
          ? 'bg-[var(--accent-soft)]'
          : tone === 'good'
            ? 'bg-[var(--success)]/8'
            : 'bg-[var(--surface-glass-card)]',
  );
  const isExtreme = $derived(tone === 'crit' || tone === 'fumble');
  const flareColor = $derived(tone === 'crit' ? 'var(--warning)' : 'var(--danger)');
  const verdict = $derived(
    tone === 'crit'
      ? {
          text: result.is_critical_success ? i18n.t.stage.diceCrit : i18n.t.stage.diceExtreme,
          color: 'var(--warning)',
          Icon: Sparkles,
        }
      : tone === 'fumble'
        ? {
            text: result.is_critical_failure ? i18n.t.stage.diceFumble : i18n.t.stage.checkOutcomeFumble,
            color: 'var(--danger)',
            Icon: AlertTriangle,
          }
        : tone === 'mixed'
          ? { text: i18n.t.stage.diceMixed, color: 'var(--accent)', Icon: AlertTriangle }
          : tone === 'good'
            ? { text: i18n.t.stage.diceSuccess, color: 'var(--success)', Icon: CheckCircle2 }
            : tone === 'bad'
              ? { text: i18n.t.stage.diceFail, color: 'var(--danger)', Icon: XCircle }
              : { text: '', color: '', Icon: Dices },
  );
</script>
<div
  class="relative max-w-xl w-full pl-1 {isExtreme ? 'sow-dice-shake' : ''}"
>
  {#if isExtreme}
    <div
      class="pointer-events-none absolute inset-0 rounded-[var(--ui-radius-sm,8px)] sow-dice-flare"
      style="background: radial-gradient(60% 80% at 22% 50%, {flareColor}55, transparent 70%);"
      aria-hidden="true"
    ></div>
  {/if}
  <div
    class="relative w-full p-3 rounded-[var(--ui-radius-sm,8px)] border {toneBorder} {toneSurface} shadow-sm backdrop-blur-md my-1"
  >
    <div class="flex items-center gap-2.5">
      <div
        class="w-7 h-7 rounded-md bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-center justify-center shrink-0 sow-dice-tumble"
      >
        <Dices class="w-3.5 h-3.5" style="color: {verdict.color || 'var(--accent)'};" />
      </div>
      <span
        class="text-lg font-black font-mono text-[var(--text-primary)] sow-dice-pop"
      >
        {result.total}
      </span>
      {#if verdict.text}
        {@const VIcon = verdict.Icon}
        <span
          class="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ml-1"
          style="color: {verdict.color};"
        >
          <VIcon class="w-3.5 h-3.5" />
          {verdict.text}
        </span>
      {/if}
    </div>
    <p class="text-[11px] font-mono text-[var(--text-muted)] mt-1 truncate pl-0.5">
      {rollLabel(result.label)} — {result.notation} = {result.total}{result.dc !== undefined
        ? ` · DC ${result.dc}`
        : ''}
    </p>
  </div>
</div>