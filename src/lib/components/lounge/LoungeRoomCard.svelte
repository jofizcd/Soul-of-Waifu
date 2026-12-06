<script lang="ts">
  import { Trash2, Pencil, Play, Users, User } from 'lucide-svelte';
  import { tooltip } from '../../utils/tooltip';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { i18n } from '../../i18n/translations.svelte';
  import type { SoulLoungeRoom } from '../../lounge-contracts';
  interface Props {
    entry: {
      id: string;
      title: string;
      topic?: string;
      participant_count: number;
      updated_at: number;
      last_message_snippet?: string;
    };
    details?: SoulLoungeRoom | null;
    onOpen?: (id: string) => void;
    onEdit?: (id: string) => void;
    onDelete?: (id: string) => void;
  }
  let { entry, details, onOpen, onEdit, onDelete }: Props = $props();
  const participants = $derived(details?.participants || []);
  const countText = $derived(i18n.t.lounge.count.replace('{n}', String(entry.participant_count)));
  const partyLine = $derived(
    participants.length === 0
      ? countText
      : `${participants.slice(0, 3).map((p) => p.alias).join(', ')}${participants.length > 3 ? ` +${participants.length - 3}` : ''}`
  );
</script>

<div
  class="bg-[var(--surface-glass-card)] rounded-2xl overflow-hidden flex flex-col group border border-[var(--glass-border)] transition-all hover:border-[var(--accent)]/40 shadow-sm"
>
  <button
    type="button"
    onclick={() => onOpen?.(entry.id)}
    use:tooltip={{ text: i18n.t.lounge.open, position: 'top' }}
    aria-label={`${entry.title} — ${i18n.t.lounge.open}`}
    class="h-44 relative overflow-hidden flex items-center justify-center shrink-0 text-left w-full cursor-pointer"
  >
    {#if details?.wallpaper}
      {@const url = resolveAvatarUrl(details.wallpaper)}
      {#if url}
        <img
          src={url}
          alt=""
          loading="lazy"
          class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
      {:else}
        <div class="absolute inset-0 bg-gradient-to-br from-[var(--accent)]/15 via-[var(--bg-secondary)] to-[var(--bg-base)]"></div>
        <Users class="w-12 h-12 text-[var(--accent)]/30 relative" />
      {/if}
    {:else}
      <div class="absolute inset-0 bg-gradient-to-br from-[var(--accent)]/15 via-[var(--bg-secondary)] to-[var(--bg-base)]"></div>
      <div class="relative flex -space-x-4">
        {#each participants.slice(0, 4) as p (p.characterId + p.alias)}
          <div class="w-14 h-14 rounded-full overflow-hidden bg-black/60 border-2 border-white/25 shadow-lg flex items-center justify-center text-lg font-bold text-white/70">
            {#if p.snapshot.avatarUrl}
              <img src={resolveAvatarUrl(p.snapshot.avatarUrl)} alt={p.alias} class="w-full h-full object-cover" loading="lazy" />
            {:else}{p.alias[0] || '?'}{/if}
          </div>
        {/each}
        {#if participants.length === 0}
          <Users class="w-12 h-12 text-[var(--accent)]/30" />
        {/if}
      </div>
    {/if}
    <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none"></div>
    {#if details?.settings.localOnly}
      <span class="absolute top-2.5 right-2.5 text-[11px] font-bold px-2 py-0.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">LOCAL</span>
    {/if}
    <div class="absolute bottom-0 inset-x-0 p-3.5 text-left">
      <h3 class="text-base font-black text-white leading-tight line-clamp-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
        {entry.title}
      </h3>
      <p class="text-[11px] text-white/75 truncate mt-0.5">{partyLine}</p>
    </div>
  </button>

  <div class="flex items-center gap-2 px-4 pt-3">
    <div class="flex -space-x-2 items-center">
      {#each participants.slice(0, 5) as p (p.characterId + p.alias)}
        {@const avatar = p.snapshot.avatarUrl ? resolveAvatarUrl(p.snapshot.avatarUrl) : ''}
        <div
          class="w-7 h-7 rounded-full bg-[var(--bg-secondary)] border-2 border-[var(--bg-base)] flex items-center justify-center text-[10px] font-bold overflow-hidden shadow-sm"
          use:tooltip={{ text: p.alias, position: 'top' }}
        >
          {#if avatar}
            <img src={avatar} alt={p.alias} class="w-full h-full object-cover" loading="lazy" />
          {:else}
            <User class="w-3.5 h-3.5 text-[var(--accent)]" />
          {/if}
        </div>
      {/each}
    </div>
    <div class="flex items-center gap-3 flex-wrap ml-auto text-[11px] text-[var(--text-muted)]">
      <span class="font-mono">{entry.participant_count}</span>
    </div>
  </div>

  <div class="px-4 pb-4 pt-2 flex-1 flex flex-col gap-2.5 min-w-0">
    <p class="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed min-h-[2em]">
      {entry.topic || entry.last_message_snippet || '…'}
    </p>
    <div class="pt-2.5 mt-auto border-t border-[var(--glass-border)] flex items-center gap-1.5">
      <button
        type="button"
        onclick={() => onEdit?.(entry.id)}
        use:tooltip={{ text: i18n.t.lounge.editRoom, position: 'top' }}
        aria-label={i18n.t.lounge.editRoom}
        class="p-2 rounded-lg hover:bg-[var(--surface-glass-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
      >
        <Pencil class="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onclick={() => onDelete?.(entry.id)}
        use:tooltip={{ text: i18n.t.lounge.deleteRoom, position: 'top' }}
        aria-label={i18n.t.lounge.deleteRoom}
        class="p-2 rounded-lg hover:bg-[var(--danger)]/15 text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors cursor-pointer"
      >
        <Trash2 class="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onclick={() => onOpen?.(entry.id)}
        class="ml-auto flex-1 px-3.5 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shadow-sm cursor-pointer"
      >
        <Play class="w-3 h-3 fill-current" /> {i18n.t.lounge.open}
      </button>
    </div>
  </div>
</div>
