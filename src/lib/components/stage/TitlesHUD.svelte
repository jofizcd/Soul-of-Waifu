<script lang="ts">
  import { stageStore } from '../../stores/stage.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { Crown } from 'lucide-svelte';
  const titles = $derived(stageStore.session?.titles || []);
  function bonusLabel(t: { bonusValue?: number; bonusStat?: string }): string {
    if (!t.bonusValue || t.bonusValue <= 0) return '';
    const scope = t.bonusStat?.trim() || i18n.t.stage.titleAllChecks;
    return `+${t.bonusValue} ${scope}`;
  }
</script>

{#if titles.length > 0}
  <div class="rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] p-3.5 flex flex-col gap-2 shadow-sm backdrop-blur-md">
    <div class="flex items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border)]">
      <span class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
        <Crown class="w-3.5 h-3.5 text-amber-400 shrink-0" />
        {i18n.t.stage.titlesTitle}
      </span>
      <span class="text-[11px] text-[var(--text-muted)] font-mono font-semibold">{titles.length}</span>
    </div>
    <div class="flex flex-col gap-1.5">
      {#each titles as title (title.id)}
        <div
          class="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--ui-radius-sm,8px)] bg-amber-500/[0.07] border border-amber-500/20"
          use:tooltip={{ text: title.description || title.name, position: 'top' }}
        >
          <div class="min-w-0">
            <div class="text-xs font-bold text-amber-200 truncate">{title.name}</div>
            {#if title.fromQuest}
              <div class="text-[10px] text-[var(--text-muted)] truncate">{title.fromQuest}</div>
            {/if}
          </div>
          {#if title.bonusValue && title.bonusValue > 0}
            <span class="text-[10px] font-mono font-bold text-amber-300 shrink-0">{bonusLabel(title)}</span>
          {/if}
        </div>
      {/each}
    </div>
  </div>
{/if}
