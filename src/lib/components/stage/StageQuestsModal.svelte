<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import { stageStore } from '../../stores/stage.svelte';
  import SowModal from '../common/SowModal.svelte';
  import QuestsHUD from './QuestsHUD.svelte';
  import StageQuestModal from './StageQuestModal.svelte';
  import type { QuestItem } from '../../stores/stage.svelte';
  interface Props {
    onclose?: () => void;
  }
  let { onclose }: Props = $props();
  let selectedQuest = $state<QuestItem | null>(null);
  type JournalTab = 'active' | 'completed' | 'failed';
  let tab = $state<JournalTab>('active');
  const counts = $derived({
    active: (stageStore.session?.activeQuests || []).filter((q) => q.status === 'active').length,
    completed: (stageStore.session?.activeQuests || []).filter((q) => q.status === 'completed').length,
    failed: (stageStore.session?.activeQuests || []).filter((q) => q.status === 'failed').length,
  });
</script>
<SowModal title={i18n.t.stage.quests} maxWidth="max-w-2xl" {onclose}>
  <div class="flex items-center gap-1.5 mb-3">
    <button
      type="button"
      onclick={() => (tab = 'active')}
      class="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer {tab === 'active' ? 'bg-[var(--accent)] text-[var(--accent-foreground)]' : 'bg-white/5 text-white/60 hover:text-white border border-white/10'}"
    >
      {i18n.t.stage.questActive} ({counts.active})
    </button>
    <button
      type="button"
      onclick={() => (tab = 'completed')}
      class="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer {tab === 'completed' ? 'bg-[var(--success)]/25 text-[var(--success)] border border-[var(--success)]/40' : 'bg-white/5 text-white/60 hover:text-white border border-white/10'}"
    >
      {i18n.t.stage.questCompleted} ({counts.completed})
    </button>
    <button
      type="button"
      onclick={() => (tab = 'failed')}
      class="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer {tab === 'failed' ? 'bg-[var(--danger)]/25 text-[var(--danger)] border border-[var(--danger)]/40' : 'bg-white/5 text-white/60 hover:text-white border border-white/10'}"
    >
      {i18n.t.stage.questFailed} ({counts.failed})
    </button>
  </div>
  <div class="max-h-[58vh] overflow-y-auto sow-scroll pr-1">
    {#key tab}
      <QuestsHUD hideHeader statusFilter={tab} onopenquest={(q) => (selectedQuest = q)} />
    {/key}
  </div>
</SowModal>
{#if selectedQuest}
  <StageQuestModal quest={selectedQuest} onclose={() => (selectedQuest = null)} />
{/if}
