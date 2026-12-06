<script lang="ts">
  import { stageStore } from '../../stores/stage.svelte';
  import type { DiceRollResult } from '../../utils/chat-parsers';
  import { i18n } from '../../i18n/translations.svelte';
  import { rollLabel, rulesetLabel } from '../../stage/ui/format';
  import { Dices, Sparkles, AlertTriangle, CheckCircle2, XCircle, ScrollText } from 'lucide-svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  const session = $derived(stageStore.session);
  const scene = $derived(stageStore.activeScene);
  const pendingCheck = $derived(session?.pendingCheck);
  const latestResult = $derived(stageStore.diceHistory[0] || null);
  const queuedFreeRoll = $derived(stageStore.getFreeRollQueued());
  const latestKey = $derived(
    latestResult
      ? `${latestResult.label}|${latestResult.notation}|${latestResult.total}|${latestResult.dc ?? ''}`
      : 'none',
  );
  const isExtremeRoll = $derived(
    !!latestResult &&
      (latestResult.outcome === 'extreme' ||
        latestResult.is_critical_success === true ||
        latestResult.outcome === 'fumble' ||
        latestResult.is_critical_failure === true),
  );
  const flareColor = $derived(
    latestResult?.outcome === 'fumble' || latestResult?.is_critical_failure
      ? 'var(--danger)'
      : 'var(--warning)',
  );
  const rollIconColor = $derived(
    latestResult?.outcome === 'extreme' || latestResult?.is_critical_success
      ? 'var(--warning)'
      : latestResult?.outcome === 'fumble' || latestResult?.is_critical_failure
        ? 'var(--danger)'
        : latestResult?.outcome === 'weak'
          ? 'var(--accent)'
          : latestResult?.success === true
            ? 'var(--success)'
            : latestResult?.success === false
              ? 'var(--danger)'
              : 'var(--accent)',
  );
  const showsDc = $derived(
    !!pendingCheck && (scene?.ruleset ?? 'd20') === 'd20' && !!pendingCheck?.dc,
  );
  let freeNotation = $state('');
  function rollFree() {
    const notation = freeNotation.trim();
    if (!notation) return null;
    const queued = stageStore.queueFreeRoll(notation);
    if (!queued) {
      sow_toast(i18n.t.stage.freeRollInvalid, 'Soul Stage', 'warning', 3000);
      return null;
    }
    freeNotation = '';
    return queued;
  }
  function sendQueuedToLog() {
    if (stageStore.sendFreeRollToLog()) {
      sow_toast(i18n.t.stage.freeRollSent, 'Soul Stage', 'success', 2000);
    }
  }
  function trayTone(result: DiceRollResult | null): string {
    if (!result) return 'bg-[var(--surface-glass)] border-[var(--glass-border)]';
    if (result.outcome === 'extreme' || result.is_critical_success) {
      return 'bg-[var(--warning)]/10 border-[var(--warning)]/40 text-[var(--warning)]';
    }
    if (result.outcome === 'fumble' || result.is_critical_failure) {
      return 'bg-[var(--danger)]/10 border-[var(--danger)]/40 text-[var(--danger)]';
    }
    if (result.outcome === 'weak') return 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]';
    if (result.success === true) {
      return 'bg-[var(--success)]/10 border-[var(--success)]/40 text-[var(--success)]';
    }
    if (result.success === false) return 'bg-[var(--danger)]/10 border-[var(--danger)]/40 text-[var(--danger)]';
    return 'bg-[var(--surface-glass)] border-[var(--glass-border)]';
  }
</script>
<div class="rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] p-3.5 flex flex-col gap-3 shadow-sm backdrop-blur-md">
  <div class="flex items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border)]">
    <span class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
      <Dices class="w-4 h-4 text-[var(--accent)]" />
      {i18n.t.stage.diceRoller}
    </span>
    <span class="text-[11px] text-[var(--text-muted)]">
      {rulesetLabel(scene?.ruleset)}
    </span>
  </div>
  {#if pendingCheck}
    <div class="p-2.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass)] border border-[var(--warning)]/30 text-[11px] text-[var(--text-secondary)]">
      {i18n.t.stage.activeCheckTitle}: {pendingCheck.stat}{showsDc ? ` vs DC ${pendingCheck.dc}` : ''}
    </div>
  {:else if latestResult}

    {#key latestKey}
    <div class="relative p-3 rounded-[var(--ui-radius-sm,8px)] border text-center transition-all {trayTone(latestResult)} {isExtremeRoll ? 'sow-dice-shake' : ''}">
      {#if isExtremeRoll}
        <div
          class="pointer-events-none absolute inset-0 rounded-[var(--ui-radius-sm,8px)] sow-dice-flare"
          style="background: radial-gradient(60% 80% at 50% 50%, {flareColor}44, transparent 70%);"
          aria-hidden="true"
        ></div>
      {/if}
      <div class="relative flex items-center justify-center gap-2">
        <span class="sow-dice-tumble inline-flex">
          <Dices class="w-5 h-5" style="color: {rollIconColor};" />
        </span>
        <span class="text-2xl font-black font-mono tracking-wider text-[var(--text-primary)] sow-dice-pop">
          {latestResult.total}
        </span>
      </div>
      <div class="mt-1 text-xs font-medium">
        {#if latestResult.outcome === 'extreme' || latestResult.is_critical_success}
          <div class="text-[var(--warning)] font-bold flex items-center justify-center gap-1">
            <Sparkles class="w-3.5 h-3.5" /> {latestResult.is_critical_success ? i18n.t.stage.diceCrit : i18n.t.stage.diceExtreme}
          </div>
        {:else if latestResult.outcome === 'fumble' || latestResult.is_critical_failure}
          <div class="text-[var(--danger)] font-bold flex items-center justify-center gap-1">
            <AlertTriangle class="w-3.5 h-3.5" /> {latestResult.is_critical_failure ? i18n.t.stage.diceFumble : i18n.t.stage.checkOutcomeFumble}
          </div>
        {:else if latestResult.outcome === 'weak'}
          <div class="text-[var(--accent)] font-bold flex items-center justify-center gap-1">
            <AlertTriangle class="w-3.5 h-3.5" /> {i18n.t.stage.diceMixed}
          </div>
        {:else if latestResult.success === true}
          <div class="text-[var(--success)] font-bold flex items-center justify-center gap-1">
            <CheckCircle2 class="w-3.5 h-3.5" /> {i18n.t.stage.diceSuccess}
          </div>
        {:else if latestResult.success === false}
          <div class="text-[var(--danger)] font-bold flex items-center justify-center gap-1">
            <XCircle class="w-3.5 h-3.5" /> {i18n.t.stage.diceFail}
          </div>
        {/if}
        <div class="text-[11px] text-[var(--text-muted)] font-mono mt-0.5 truncate">
          {latestResult.formatted_text}
        </div>
      </div>
    </div>
    {/key}
  {:else}
    <div class="p-4 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass)]/50 border border-[var(--glass-border)] text-center space-y-1">
      <span class="text-xs font-semibold text-[var(--text-secondary)] block">
        {i18n.t.stage.guideDice}
      </span>
      <p class="text-[11px] text-[var(--text-muted)] leading-relaxed">
        {scene?.ruleset === 'pbta'
          ? i18n.t.stage.guideDicePbta
          : scene?.ruleset === 'd100'
            ? i18n.t.stage.guideDiceD100
            : i18n.t.stage.guideDiceDesc}
      </p>
    </div>
  {/if}

  <div class="flex items-center gap-1.5 pt-1 border-t border-[var(--glass-border)]">
    <input
      type="text"
      bind:value={freeNotation}
      placeholder={i18n.t.stage.freeRollPh}
      aria-label={i18n.t.stage.freeRollTitle}
      title={i18n.t.stage.freeRollTitle}
      onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); rollFree(); } }}
      class="flex-1 min-w-0 px-2 py-1 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[11px] font-mono text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
    />
    <button
      type="button"
      class="px-2 py-1 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer"
      onclick={rollFree}
    >
      {i18n.t.stage.freeRollBtn}
    </button>
  </div>

  {#if queuedFreeRoll}
    <div
      class="flex items-center gap-2 px-2 py-1.5 rounded-[var(--ui-radius-sm,6px)] border border-[var(--accent)]/40 bg-[var(--accent-soft)] animate-fade-in"
    >
      <Dices class="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
      <span class="text-[11px] font-mono text-[var(--text-secondary)] shrink-0">
        {queuedFreeRoll.notation || queuedFreeRoll.total} = {queuedFreeRoll.total}
      </span>
      <span class="text-[10px] text-[var(--text-muted)] leading-tight min-w-0 truncate">
        {i18n.t.stage.freeRollQueued}
      </span>
      <button
        type="button"
        class="ml-auto shrink-0 px-1.5 py-0.5 rounded-[var(--ui-radius-sm,5px)] border border-[var(--accent)]/40 bg-[var(--surface-glass-card)] text-[10px] font-semibold text-[var(--accent)] hover:text-[var(--text-primary)] transition-all cursor-pointer inline-flex items-center gap-1"
        onclick={sendQueuedToLog}
      >
        <ScrollText class="w-3 h-3" /> {i18n.t.stage.freeRollSendLog}
      </button>
      <button
        type="button"
        class="shrink-0 px-1.5 py-0.5 rounded-[var(--ui-radius-sm,5px)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] text-[10px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--danger)]/50 transition-all cursor-pointer"
        onclick={() => stageStore.discardFreeRoll()}
      >
        {i18n.t.stage.freeRollDiscard}
      </button>
    </div>
  {/if}
  {#if stageStore.diceHistory.length > 0}
    <div class="space-y-1 pt-1 border-t border-[var(--glass-border)]">
      <span class="text-[11px] font-bold text-[var(--text-muted)]">
        {i18n.t.stage.recentRolls}
      </span>
      <div class="max-h-24 overflow-y-auto space-y-1 pr-1 font-mono text-[11px] sow-scroll">
        {#each stageStore.diceHistory.slice(0, 5) as item}
          <div class="p-1.5 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass)] border border-[var(--glass-border)] flex justify-between items-center gap-2">
            <span class="truncate text-[var(--text-secondary)]">
              {item.label ? `${rollLabel(item.label)}: ` : ''}{item.notation}
            </span>
            <span class="font-bold shrink-0 {item.is_critical_success ? 'text-[var(--warning)]' : item.is_critical_failure ? 'text-[var(--danger)]' : item.success ? 'text-[var(--success)]' : 'text-[var(--text-primary)]'}">
              {item.total}
            </span>
          </div>
        {/each}
      </div>
    </div>
  {/if}
</div>
