<script lang="ts">
  import { stageStore } from '../../stores/stage.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { CheckCircle2, XCircle, Circle, CheckSquare, ChevronRight, Lock } from 'lucide-svelte';
  interface Props {
    onopenquest?: (quest: any) => void;
    statusFilter?: 'active' | 'completed' | 'failed' | 'all';
    hideHeader?: boolean;
  }
  let { onopenquest, statusFilter = 'active', hideHeader = false }: Props = $props();
  const visibleQuests = $derived(
    (stageStore.session?.activeQuests || []).filter((q) => statusFilter === 'all' || q.status === statusFilter),
  );
  function statusLabel(status: string): string {
    const s = i18n.t.stage;
    return status === 'completed' ? s.questCompleted : status === 'failed' ? s.questFailed : s.questActive;
  }
</script>
<div class="rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] p-3.5 flex flex-col gap-3 shadow-sm backdrop-blur-md">
  {#if !hideHeader}
    <div class="flex items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border)]">
      <span class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
        <CheckSquare class="w-3.5 h-3.5 text-[var(--accent)]" />
        {i18n.t.stage.quests}
      </span>
      <span class="text-[11px] text-[var(--text-muted)] font-mono font-semibold">
        {stageStore.session?.activeQuests.filter((q) => q.status === 'completed').length || 0} / {stageStore.session?.activeQuests.length || 0}
      </span>
    </div>
  {/if}
  {#if visibleQuests.length === 0}
    <p class="text-xs text-[var(--text-muted)] italic text-center py-2">{i18n.t.stage.noActiveQuests}</p>
  {:else}
    <div class="space-y-2">
      {#each visibleQuests as quest}
        {@const isComp = quest.status === 'completed'}
        {@const isFailed = quest.status === 'failed'}
        <button
          type="button"
          class="w-full text-left p-2.5 rounded-[var(--ui-radius-sm,8px)] border transition-colors flex items-start gap-2.5 cursor-pointer {isComp || isFailed ? 'bg-[var(--surface-glass)] border-[var(--glass-border)]' : 'bg-[var(--surface-glass)] border-[var(--glass-border)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface-glass-hover)]'}"
          onclick={() => onopenquest?.(quest)}
          use:tooltip={{ text: i18n.t.stage.openDetails, position: 'top' }}
        >
          <div class="mt-0.5 shrink-0">
            {#if isComp}
              <CheckCircle2 class="w-4 h-4 text-[var(--success)]" />
            {:else if isFailed}
              <XCircle class="w-4 h-4 text-[var(--danger)]" />
            {:else}
              <Circle class="w-4 h-4 text-[var(--accent)]" />
            {/if}
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-[var(--text-primary)] truncate {isComp ? 'line-through text-[var(--text-muted)]' : isFailed ? 'line-through text-[var(--danger)]' : ''}">
                {quest.title}
              </span>
              <div class="flex items-center gap-1 shrink-0">
                <span class="text-[11px] font-semibold {isComp ? 'text-[var(--success)]' : isFailed ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}">
                  {statusLabel(quest.status)}
                </span>
                <ChevronRight class="w-3 h-3 text-[var(--text-muted)]" />
              </div>
            </div>
            {#if quest.description}
              <p class="text-[11px] text-[var(--text-secondary)] mt-0.5 line-clamp-2 leading-relaxed">
                {quest.description}
              </p>
            {/if}
            {#if quest.requiresItem}
              {@const gateLocked = stageStore.isQuestGateLocked(quest)}
              <p
                class="mt-1 inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md border {gateLocked
                  ? 'text-[var(--warning)] border-[var(--warning)]/40 bg-[var(--warning)]/10'
                  : 'text-[var(--success)] border-[var(--success)]/40 bg-[var(--success)]/10'}"
                use:tooltip={{ text: gateLocked ? i18n.t.stage.questGateLocked : i18n.t.stage.questGateOpen, position: 'top' }}
              >
                <Lock class="w-2.5 h-2.5" />
                {i18n.t.stage.questGateNeeds.replace('{item}', quest.requiresItem)}
              </p>
            {/if}
          </div>
        </button>
      {/each}
    </div>
  {/if}
</div>
