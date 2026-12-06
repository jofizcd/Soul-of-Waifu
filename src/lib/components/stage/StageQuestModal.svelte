<script lang="ts">
  import { stageStore, type QuestItem } from '../../stores/stage.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import SowModal from '../common/SowModal.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { CheckCircle2, XCircle, Clock, CheckSquare } from 'lucide-svelte';  interface Props {
    quest: QuestItem | null;
    onclose: () => void;
  }
  let { quest, onclose }: Props = $props();
  const session = $derived(stageStore.session);
  const statusMeta = $derived.by(() => {
    const t = i18n.t.stage;
    if (!quest) return { text: '', color: '', icon: Clock };
    switch (quest.status) {
      case 'completed':
        return { text: t.statusDone, color: 'text-[var(--success)]', icon: CheckCircle2 };
      case 'failed':
        return { text: t.statusFailed, color: 'text-[var(--danger)]', icon: XCircle };
      default:
        return { text: t.statusActive, color: 'text-[var(--accent)]', icon: Clock };
    }
  });
  const gateLocked = $derived(stageStore.isQuestGateLocked(quest));
  async function editGate() {
    if (!quest) return;
    const next = await dialogStore.prompt(
      i18n.t.stage.questGateTitle,
      quest.title,
      quest.requiresItem || '',
      i18n.t.stage.questGatePh,
    );
    if (next === null || next === undefined) return;
    stageStore.setQuestGate(quest.id, next.trim());
  }
  const relatedLedger = $derived.by(() => {
    if (!quest || !session?.ledger) return [];
    const titleLower = quest.title.toLowerCase();
    return session.ledger.filter((entry) => entry.text.toLowerCase().includes(titleLower) || entry.kind === 'quest');
  });
</script>
{#if quest}
  {@const StatusIcon = statusMeta.icon}
  <SowModal title={`${i18n.t.stage.questDetails}: ${quest.title}`} maxWidth="max-w-xl" {onclose}>
    <div class="space-y-4 text-xs">
      <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)]">
        <div class="space-y-1">
          <div class="flex items-center gap-2 flex-wrap">
            <h3 class="text-sm font-bold text-[var(--text-primary)]">{quest.title}</h3>

            <span class="text-[11px] font-semibold flex items-center gap-1 {statusMeta.color}">
              <StatusIcon class="w-3.5 h-3.5" />
              {statusMeta.text}
            </span>
          </div>
        </div>
      </div>
      <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-1.5">
        <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
          {i18n.t.stage.questLore}
        </h4>
        <p class="text-xs text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
          {quest.description || quest.title}
        </p>
      </div>
      {#if quest.objectives && quest.objectives.length > 0}
        <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-2">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
            <CheckSquare class="w-3.5 h-3.5 text-[var(--accent)]" />
            {i18n.t.stage.questObjectives}
          </h4>
          <div class="space-y-1.5">
            {#each quest.objectives as obj}
              <div class="flex items-start gap-2 p-2 rounded bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs">
                {#if obj.completed}
                  <CheckCircle2 class="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
                  <span class="text-[var(--text-muted)] line-through flex-1">{obj.text}</span>
                {:else}
                  <div class="w-4 h-4 rounded border border-[var(--glass-border)] bg-[var(--bg-secondary)] shrink-0 mt-0.5 flex items-center justify-center"></div>
                  <span class="text-[var(--text-primary)] font-medium flex-1">{obj.text}</span>
                {/if}
              </div>
            {/each}
          </div>
        </div>
      {/if}
      <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-2">
        <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          {i18n.t.stage.questGateTitle}
        </h4>
        <div class="flex items-center gap-2 flex-wrap">
          {#if quest.requiresItem}
            <span
              class="text-[11px] px-2 py-0.5 rounded-md border {gateLocked
                ? 'text-[var(--warning)] border-[var(--warning)]/40 bg-[var(--warning)]/10'
                : 'text-[var(--success)] border-[var(--success)]/40 bg-[var(--success)]/10'}"
            >
              {i18n.t.stage.questGateNeeds.replace('{item}', quest.requiresItem)}
              {gateLocked ? ` — ${i18n.t.stage.questGateLocked}` : ` — ${i18n.t.stage.questGateOpen}`}
            </span>
          {:else}
            <span class="text-[11px] text-[var(--text-muted)] italic">{i18n.t.stage.questGateNone}</span>
          {/if}
          <button
            type="button"
            onclick={editGate}
            class="ml-auto text-[11px] px-2 py-0.5 rounded-md border border-dashed border-[var(--glass-border)] text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:border-[var(--text-muted)] transition-colors cursor-pointer"
            use:tooltip={{ text: i18n.t.stage.questGateTitle, position: 'top' }}
          >
            {i18n.t.stage.questGateEdit}
          </button>
        </div>
      </div>
      {#if quest.reward && (quest.reward.title || quest.reward.gold || quest.reward.itemName)}
        <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-amber-500/[0.07] border border-amber-500/25 space-y-2">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-amber-300/90">
            {i18n.t.stage.questReward}
          </h4>
          <div class="flex flex-col gap-1 text-[11px] text-[var(--text-primary)]">
            {#if quest.reward.title}
              <span class="font-bold text-amber-200">
                👑 {quest.reward.title}{#if quest.reward.bonusValue} <span class="font-mono text-amber-300">+{quest.reward.bonusValue}{#if quest.reward.bonusStat} {quest.reward.bonusStat}{:else} {i18n.t.stage.titleAllChecks}{/if}</span>{/if}
              </span>
              {#if quest.reward.titleDescription}
                <span class="text-[var(--text-secondary)] italic">{quest.reward.titleDescription}</span>
              {/if}
            {/if}
            {#if quest.reward.gold}
              <span>🪙 +{quest.reward.gold} {i18n.t.stage.goldLabel || 'gold'}</span>
            {/if}
            {#if quest.reward.itemName}
              <span>🎒 {quest.reward.itemName}</span>
            {/if}
          </div>
        </div>
      {/if}
      <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-2">
        <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          {i18n.t.stage.relatedChronicle}
        </h4>
        {#if relatedLedger.length === 0}
          <p class="text-[11px] text-[var(--text-muted)] italic">
            {i18n.t.stage.chronicleEmpty}
          </p>
        {:else}
          <div class="space-y-1.5 max-h-36 overflow-y-auto sow-scroll pr-1">
            {#each [...relatedLedger].reverse() as entry}
              <div class="p-2 rounded bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-start gap-2 text-[11px]">
                <span class="font-mono text-[10px] text-[var(--text-muted)] shrink-0">#{entry.turn}</span>
                <span class="text-[var(--text-primary)] flex-1">{entry.text}</span>
              </div>
            {/each}
          </div>
        {/if}
      </div>
      <div class="flex justify-end pt-1">
        <button
          type="button"
          onclick={onclose}
          class="px-4 py-1.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer"
        >
          {i18n.t.stage.close}
        </button>
      </div>
    </div>
  </SowModal>
{/if}
