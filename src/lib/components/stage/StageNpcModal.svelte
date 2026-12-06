<script lang="ts">
  import { stageStore, type StageNpc } from '../../stores/stage.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import SowModal from '../common/SowModal.svelte';
  import { getNpcIcon } from '../../stage/ui/stage-icons';
  import { Users, UserX, MapPin, Sparkles, ScrollText, Plus, CheckCircle2, Shield, Eye, EyeOff } from 'lucide-svelte';
  interface Props {
    npc: StageNpc | null;
    onclose: () => void;
  }
  let { npc, onclose }: Props = $props();
  let newNoteText = $state('');
  $effect(() => {
    void npc?.id;
    newNoteText = '';
  });
  function handleAddNote(e: Event) {
    e.preventDefault();
    if (!npc || !newNoteText.trim()) return;
    try {
      stageStore.addNpcNote(npc.id, newNoteText.trim());
      newNoteText = '';
    } catch {}
  }
  function handlePromote() {
    if (!npc || stageStore.gmThinking) return;
    try {
      stageStore.promoteNpcToParty(npc.id);
      onclose();
    } catch {}
  }
  function handleToggleActive() {
    if (!npc) return;
    try {
      stageStore.toggleNpcActive(npc.id);
    } catch {}
  }
</script>
{#if npc}
  {@const icon = getNpcIcon(npc.archetype, npc.name)}
  <SowModal title={`${i18n.t.stage.npcDetails}: ${npc.name}`} maxWidth="max-w-xl" {onclose}>
    <div class="space-y-4 text-xs">
      <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-start gap-3.5 shadow-sm">
        <div class="w-14 h-14 rounded-2xl overflow-hidden bg-[var(--surface-glass-card)] border border-[var(--glass-border)] shrink-0 shadow-md flex items-center justify-center p-1.5">
          <img src={icon} alt={npc.name} class="w-full h-full object-cover rounded-xl" />
        </div>
        <div class="flex-1 min-w-0 space-y-1.5">
          <div class="flex items-center justify-between gap-2 flex-wrap">

            <div class="flex items-baseline gap-2 flex-wrap min-w-0">
              <h3 class="text-sm font-bold text-[var(--text-primary)] truncate">{npc.name}</h3>
              <span class="text-[11px] text-[var(--text-muted)] truncate">
                {npc.archetype || i18n.t.stage.npcUnknownArchetype}
              </span>
            </div>
            <span class="text-[11px] font-semibold {npc.active ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'}">
              {npc.active ? i18n.t.stage.statusActive : i18n.t.stage.statusDismissed}
            </span>
          </div>
          {#if npc.position}
            <div class="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <MapPin class="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span class="truncate">{npc.position}</span>
            </div>
          {/if}
          {#if npc.personality}
            <p class="text-[11px] text-[var(--text-secondary)] italic leading-relaxed pt-0.5">
              «{npc.personality}»
            </p>
          {/if}
        </div>
      </div>
      {#if npc.brief}
        <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-1.5">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <Sparkles class="w-3.5 h-3.5" />
            {i18n.t.stage.npcBrief}
          </h4>
          <p class="text-xs text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
            {npc.brief}
          </p>
        </div>
      {/if}
      {#if npc.inventory && npc.inventory.length > 0}
        <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-1.5">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
            {i18n.t.stage.inventory} ({npc.inventory.length})
          </h4>
          <div class="space-y-1.5">
            {#each npc.inventory as item}
              <div class="p-2 rounded-md bg-[var(--surface-glass)] border border-[var(--glass-border)]">
                <div class="text-xs font-bold text-[var(--text-primary)]">
                  {item.name}{item.quantity > 1 ? ` x${item.quantity}` : ''}
                </div>
                {#if item.description}
                  <p class="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">{item.description}</p>
                {/if}
              </div>
            {/each}
          </div>
        </div>
      {/if}
      <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-3">
        <div class="flex items-center justify-between">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <ScrollText class="w-3.5 h-3.5" />
            {i18n.t.stage.npcNotesList} ({npc.notes?.length || 0})
          </h4>
        </div>
        {#if npc.notes && npc.notes.length > 0}
          <div class="space-y-1.5 max-h-40 overflow-y-auto sow-scroll pr-1">
            {#each npc.notes as note, idx}
              <div class="p-2 rounded-md bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-start gap-2">
                <span class="text-[10px] font-mono text-[var(--text-muted)] shrink-0 mt-0.5">#{idx + 1}</span>
                <p class="text-xs text-[var(--text-primary)] leading-relaxed flex-1">{note}</p>
              </div>
            {/each}
          </div>
        {:else}
          <p class="text-[11px] text-[var(--text-muted)] italic text-center py-2">{i18n.t.stage.noNpcNotes}</p>
        {/if}
        <form onsubmit={handleAddNote} class="flex items-center gap-1.5 pt-1 border-t border-[var(--glass-border)]">
          <input
            type="text"
            bind:value={newNoteText}
            maxlength="200"
            placeholder={i18n.t.stage.npcNotePh}
            class="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-[var(--bg-secondary)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] outline-none"
          />
          <button
            type="submit"
            disabled={!newNoteText.trim()}
            class="px-3 py-1.5 rounded-md bg-[var(--accent)] hover:brightness-110 disabled:opacity-40 text-[var(--accent-foreground)] text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shadow-sm"
          >
            <Plus class="w-3.5 h-3.5" />
            <span>{i18n.t.stage.add}</span>
          </button>
        </form>
      </div>
      <div class="flex items-center justify-between gap-2 pt-2 border-t border-[var(--glass-border)]">
        <button
          type="button"
          onclick={handlePromote}
          class="px-3.5 py-2 rounded-[var(--ui-radius-sm,8px)] bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-sm"
        >
          <Users class="w-4 h-4" />
          <span>{i18n.t.stage.toParty}</span>
        </button>
        <button
          type="button"
          onclick={handleToggleActive}
          class="px-3 py-2 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass)] hover:bg-[var(--danger)]/20 border border-[var(--glass-border)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--danger)] transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          {#if npc.active}
            <EyeOff class="w-3.5 h-3.5 text-[var(--danger)]" />
            <span>{i18n.t.stage.npcDismiss}</span>
          {:else}
            <Eye class="w-3.5 h-3.5 text-[var(--success)]" />
            <span>{i18n.t.stage.npcRestore}</span>
          {/if}
        </button>
      </div>
    </div>
  </SowModal>
{/if}
