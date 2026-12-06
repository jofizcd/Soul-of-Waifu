<script lang="ts">
  import { chatStore } from '../../stores/chat.svelte';
  import { variableIconById } from '../../utils/variable-icons';
  import {
    X,
    Hash,
    Gauge,
    Sigma,
    ListChecks,
    List,
    ToggleLeft,
    Type,
    CalendarDays,
  } from 'lucide-svelte';
  import { fade, fly } from 'svelte/transition';
  import { i18n } from '../../i18n/translations.svelte';
  const diffs = $derived(chatStore.latestVariableDiffs);
  const schemas = $derived(chatStore.activeVariables);
  function typeIcon(type: unknown, fallback: unknown) {
    const tp = typeof type === 'string' ? type : typeof fallback === 'string' ? fallback : '';
    if (tp === 'float') return Gauge;
    if (tp === 'counter') return Sigma;
    if (tp === 'int') return Hash;
    if (tp === 'enum') return ListChecks;
    if (tp === 'list') return List;
    if (tp === 'bool') return ToggleLeft;
    if (tp === 'date') return CalendarDays;
    return Type;
  }
  function iconOf(diff: { id: string; type: string }) {
    const schema = (schemas || []).find((v: any) => v.id === diff.id || v.name === diff.id) as any;
    return variableIconById(schema?.icon) ?? typeIcon(diff.type, schema?.type);
  }
</script>
{#if diffs && diffs.length > 0}
  <div
    class="absolute top-4 right-5 z-30 flex flex-col gap-1.5 max-w-sm pointer-events-auto"
    in:fly={{ y: -10, duration: 250 }}
    out:fade={{ duration: 200 }}
  >
    {#each diffs as diff (diff.id + diff.changeDisplay)}
      {@const DiffIcon = iconOf(diff)}
      <div
        class="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#14141cf0] backdrop-blur-xl border border-white/15 shadow-2xl text-xs text-white/90 group hover:border-[var(--accent)] transition-all"
      >
        <div class="w-6 h-6 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-glow)] flex items-center justify-center text-[var(--accent-bright)] shrink-0">
          <DiffIcon class="w-3.5 h-3.5" />
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-1.5 font-medium truncate">
            <span class="text-white/60">{diff.name}:</span>
            <span class="font-bold text-white font-mono">{diff.changeDisplay}</span>
          </div>
        </div>
        <button
          type="button"
          onclick={() => chatStore.clearVariableDiffs()}
          class="p-1 rounded-md text-white/40 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          title={i18n.t.common.closeNotification}
        >
          <X class="w-3 h-3" />
        </button>
      </div>
    {/each}
  </div>
{/if}
