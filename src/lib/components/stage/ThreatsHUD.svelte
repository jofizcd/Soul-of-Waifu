<script lang="ts">
  import { stageStore } from '../../stores/stage.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { Swords } from 'lucide-svelte';
  const threats = $derived((stageStore.session?.threats || []).filter((t) => t && Number(t.hp) > 0));
</script>
{#if threats.length > 0}
  <div class="rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)] p-3.5 flex flex-col gap-2.5 shadow-sm backdrop-blur-md">
    <div class="flex items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border)]">
      <span class="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
        <Swords class="w-3.5 h-3.5 text-[var(--danger)] shrink-0" />
        {i18n.t.stage.threatsTitle}
      </span>
      <span class="text-[11px] text-[var(--text-muted)] font-mono font-semibold">{threats.length}</span>
    </div>
    <div class="flex flex-col gap-2">
      {#each threats as threat (threat.id)}
        {@const pct = Math.max(0, Math.min(100, Math.round((Number(threat.hp) / Math.max(1, Number(threat.maxHp))) * 100)))}
        <div class="flex flex-col gap-1">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold text-[var(--text-primary)] truncate">{threat.name}</span>
            <span class="text-[10px] font-mono text-[var(--text-muted)] shrink-0">{threat.hp}/{threat.maxHp}</span>
          </div>
          <div
            class="h-1.5 rounded-full bg-white/10 overflow-hidden"
            role="progressbar"
            aria-valuenow={threat.hp}
            aria-valuemin={0}
            aria-valuemax={threat.maxHp}
          >
            <div
              class="h-full rounded-full transition-all {pct > 50 ? 'bg-[var(--danger)]' : pct > 25 ? 'bg-[var(--warning)]' : 'bg-[var(--success)]'}"
              style="width: {pct}%"
            ></div>
          </div>
          {#if threat.note}
            <p class="text-[10px] text-[var(--text-secondary)] italic leading-snug">{threat.note}</p>
          {/if}
        </div>
      {/each}
    </div>
  </div>
{/if}
