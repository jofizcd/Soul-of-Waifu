<script lang="ts">
  import { stageStore, type StagePartyMember, type StageActorState } from '../../stores/stage.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { transferSceneOutcomeToSoulMemory } from '../../stage/memory/sync-party';
  import { i18n } from '../../i18n/translations.svelte';
  import { fillDiagTemplate } from '../../i18n/stage_diag';
  import { bondLabel, bondValueFor, bondValueBetween } from '../../stage/prompt/sections';
import SowModal from '../common/SowModal.svelte';
import { resolveAvatarUrl, getAvatarUrlAsync } from '../../utils/avatar';
import { Brain, Heart, Backpack, User, Activity, Flame, Users, BookOpen, Sparkles } from 'lucide-svelte';
  interface Props {
    member: StagePartyMember | null;
    onclose: () => void;
    onopenmemory?: (charName: string) => void;
  }
  let { member, onclose, onopenmemory }: Props = $props();
  const session = $derived(stageStore.session);
  let transferringMemberMemory = $state(false);
  async function handleTransferMemberMemory() {
    const scene = stageStore.activeScene;
    if (!scene || !session || !charName || transferringMemberMemory) return;
    const t = i18n.t.stage;
    transferringMemberMemory = true;
    try {
      const chatId = (charactersStore.activeShard as any)?.current_chat || 'default';
      const res = await transferSceneOutcomeToSoulMemory(scene, session, charName, chatId);
      if (res.status === 'ok') {
        sow_toast(t.transferDone.replace('{name}', charName), 'Soul Stage', 'success', 3500);
      } else if (res.status === 'no_change') {
        sow_toast(t.transferNoChange, 'Soul Stage', 'info', 3000);
      } else {
        sow_toast(t.transferFailed.replace('{error}', res.detail || res.status), 'Soul Stage', 'warning', 4000);
      }
    } catch (e) {
      sow_toast(t.transferFailed.replace('{error}', (e as Error)?.message || String(e)), 'Soul Stage', 'error', 4000);
    } finally {
      transferringMemberMemory = false;
    }
  }
  const character = $derived.by(() => {
    if (!member) return undefined;
    return stageStore.findCharacter(member.characterId);
  });
  const charName = $derived.by<string>(() => {
    if (!member) return '';
    return character?.name || session?.actors?.[member.characterId]?.displayName || member.characterId;
  });
  const actor = $derived.by<StageActorState | undefined>(() => {
    if (!member || !session?.actors) return undefined;
    return (
      session.actors[member.characterId] ||
      Object.values(session.actors).find(
        (a) =>
          a.characterId.toLowerCase() === member.characterId.toLowerCase() ||
          a.displayName.toLowerCase() === charName.toLowerCase(),
      )
    );
  });
const avatarRaw = $derived.by<string>(() => {
if (!member) return '';
return stageStore.findCharacter(member.characterId)?.avatar || '';
});
let avatarUrl = $state('');
$effect(() => {
const raw = avatarRaw;
const key = `${member?.characterId}::${raw}`;
avatarUrl = raw ? resolveAvatarUrl(raw) : '';
if (raw) {
void getAvatarUrlAsync(raw).then((u) => {
if (`${member?.characterId}::${avatarRaw}` !== key) return;
if (u && u !== avatarUrl) {
avatarUrl = u;
}
});
}
});
  const bond = $derived.by<number>(() =>
    session ? bondValueFor(session, charName) : 0,
  );
  const bondMeta = $derived.by(() => {
    const t = i18n.t.stage;
    switch (bondLabel(bond)) {
      case 'hostile':
        return { text: t.bondHostile, color: 'text-[var(--danger)]' };
      case 'cold':
        return { text: t.bondCold, color: 'text-[var(--warning)]' };
      case 'warm':
        return { text: t.bondWarm, color: 'text-[var(--success)]' };
      default:
        return { text: t.bondNeutral, color: 'text-[var(--text-muted)]' };
    }
  });
  const otherPartyMembers = $derived.by<string[]>(() => {
    if (!charName) return [];
    return stageStore.partyNames(stageStore.activeScene).filter(
      (n) => n.trim().toLowerCase() !== charName.trim().toLowerCase()
    );
  });
  const interBonds = $derived.by<Array<{ name: string; value: number; label: string; color: string }>>(() => {
    if (!session || otherPartyMembers.length === 0) return [];
    const out: Array<{ name: string; value: number; label: string; color: string }> = [];
    for (const other of otherPartyMembers) {
      const val = bondValueBetween(session, charName, other);
      if (val !== 0) {
        const lbl = bondLabel(val);
        const t = i18n.t.stage;
        const text = lbl === 'hostile' ? t.bondHostile : lbl === 'cold' ? t.bondCold : lbl === 'warm' ? t.bondWarm : t.bondNeutral;
        const color = lbl === 'hostile' ? 'text-[var(--danger)]' : lbl === 'cold' ? 'text-[var(--warning)]' : lbl === 'warm' ? 'text-[var(--success)]' : 'text-[var(--text-muted)]';
        out.push({ name: other, value: val, label: text, color });
      }
    }
    return out;
  });
  const hpPct = $derived.by<number>(() => {
    if (!actor || actor.maxHp <= 0) return 100;
    return Math.max(0, Math.min(100, Math.round((actor.hp / actor.maxHp) * 100)));
  });
  const memoryDigest = $derived.by<string>(() => {
    if (!actor) return '';
    return (actor.stageMemory || actor.summary || '').trim();
  });
  const companionDiaries = $derived.by(() => {
    if (!session?.companionDiaries || !member) return [];
    return session.companionDiaries.filter(
      (d) =>
        d.characterId === member.characterId ||
        (charName && d.authorName.toLowerCase() === charName.toLowerCase())
    );
  });
  function diaryMoodColor(mood: string): string {
    switch (mood) {
      case 'hopeful': return 'text-[var(--success)] bg-[var(--success)]/10 border-[var(--success)]/30';
      case 'tense': return 'text-[var(--danger)] bg-[var(--danger)]/10 border-[var(--danger)]/30';
      case 'exhausted': return 'text-[var(--warning)] bg-[var(--warning)]/10 border-[var(--warning)]/30';
      case 'affectionate': return 'text-[var(--accent)] bg-[var(--accent)]/10 border-[var(--accent)]/30';
      case 'intrigued': return 'text-[var(--accent)] bg-[var(--accent)]/10 border-[var(--accent)]/30';
      case 'cautious': return 'text-[var(--warning)] bg-[var(--warning)]/10 border-[var(--warning)]/30';
      default: return 'text-[var(--text-secondary)] bg-[var(--surface-glass)] border-[var(--glass-border)]';
    }
  }
</script>
{#if member}
  <SowModal title={`${i18n.t.stage.characterDetails}: ${charName}`} maxWidth="max-w-xl" {onclose}>
    <div class="space-y-4 text-xs">
      <div class="p-4 rounded-[var(--ui-radius)] bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-start gap-3.5 shadow-sm">
        <div class="w-14 h-14 rounded-2xl overflow-hidden bg-[var(--bg-secondary)] border border-[var(--glass-border)] shrink-0 shadow-md relative">
          {#if avatarUrl}
            <img src={avatarUrl} alt={charName} class="w-full h-full object-cover" />
          {:else}
            <div class="w-full h-full flex items-center justify-center font-bold text-[var(--text-primary)] text-lg">
              {(charName || '?')[0]}
            </div>
          {/if}
        </div>
        <div class="flex-1 min-w-0 space-y-1.5">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-baseline gap-2 flex-wrap min-w-0">
              <h3 class="text-sm font-bold text-[var(--text-primary)] truncate">{charName}</h3>
              <span class="text-[11px] text-[var(--text-muted)] truncate">
                {member.role || i18n.t.stage.characterRole}
              </span>
            </div>
            {#if onopenmemory}
              <button
                type="button"
                onclick={() => { onclose(); onopenmemory?.(charName); }}
                class="px-2.5 py-1 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] text-[11px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Brain class="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>{i18n.t.stage.characterMemory}</span>
              </button>
            {/if}
            {#if character}
              <button
                type="button"
                onclick={handleTransferMemberMemory}
                disabled={transferringMemberMemory}
                title={i18n.t.stage.transferStageMemoryHint}
                class="px-2.5 py-1 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] text-[11px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] transition-all flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
              >
                <BookOpen class="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>{transferringMemberMemory ? i18n.t.stage.transferring : i18n.t.stage.transferStageMemory}</span>
              </button>
            {/if}
          </div>
          {#if character?.tagline}
            <p class="text-[11px] text-[var(--text-muted)] italic truncate">{character.tagline}</p>
          {/if}
          {#if actor}
            <div class="space-y-1 pt-1">
              <div class="flex justify-between text-[11px] font-mono text-[var(--text-muted)]">
                <span class="flex items-center gap-1 font-bold text-[var(--text-secondary)]">
                  <Heart class="w-3 h-3 text-[var(--danger)]" /> {i18n.t.stage.hpShort}
                </span>
                <span class="font-bold text-[var(--text-primary)]">{actor.hp} / {actor.maxHp}</span>
              </div>
              <div class="h-2 rounded-full bg-[var(--glass-border)] overflow-hidden">
                <div
                  class="h-full rounded-full transition-all duration-300 {hpPct > 50 ? 'bg-[var(--success)]' : hpPct > 25 ? 'bg-[var(--warning)]' : 'bg-[var(--danger)]'}"
                  style="width: {hpPct}%"
                ></div>
              </div>
            </div>
          {/if}
        </div>
      </div>
      <div class="p-3 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
            {i18n.t.stage.bondTitle}
          </h4>
          <span class="text-[11px] font-semibold {bondMeta.color}">{bondMeta.text}</span>
        </div>
        <div class="h-1.5 rounded-full bg-[var(--glass-border)] overflow-hidden relative" role="img" aria-label={`${i18n.t.stage.bondTitle}: ${bondMeta.text}`}>
          <div
            class="h-full transition-all duration-300 {bondMeta.color.replace('text-', 'bg-')}"
            style="width: {Math.abs(bond) * 5}%; margin-left: {bond > 0 ? '50%' : '0'};"
          ></div>
          <div class="absolute inset-y-0 left-1/2 w-px bg-[var(--text-muted)]/50" aria-hidden="true"></div>
        </div>
        <p class="text-[11px] text-[var(--text-muted)]">
          {fillDiagTemplate(i18n.t.stage.bondValue, { value: bond > 0 ? `+${bond}` : String(bond) })}
        </p>
      </div>
      {#if interBonds.length > 0}
        <div class="p-3 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-2">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
              <Users class="w-3.5 h-3.5" />
              <span>Relations in party</span>
            </h4>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {#each interBonds as ib}
              <div class="flex items-center justify-between p-2 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[11px]">
                <span class="font-medium text-[var(--text-primary)] truncate max-w-[120px]">{ib.name}</span>
                <span class="font-semibold {ib.color} shrink-0">{ib.value > 0 ? `+${ib.value}` : ib.value} ({ib.label})</span>
              </div>
            {/each}
          </div>
        </div>
      {/if}
      {#if actor && actor.statuses && actor.statuses.length > 0}
        <div class="p-3 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-1.5">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <Activity class="w-3.5 h-3.5" />
            {i18n.t.stage.characterStatus}
          </h4>
          <div class="flex flex-wrap gap-x-3 gap-y-1">
            {#each actor.statuses as st}

              <span class="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
                <Flame class="w-3 h-3 text-[var(--accent)]" />
                {st.name}{st.turns !== null ? ` · ${fillDiagTemplate(i18n.t.stage.turnLeft, { n: st.turns })}` : ''}
              </span>
            {/each}
          </div>
        </div>
      {/if}
      {#if character?.descriptionSnippet || character?.tagline || character?.personality || character?.scenario || actor?.brief}
        <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-2">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <User class="w-3.5 h-3.5" />
            {i18n.t.stage.heroBrief}
          </h4>
          {#if character?.descriptionSnippet || character?.tagline}
            <p class="text-xs text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
              {character.descriptionSnippet || character.tagline}
            </p>
          {/if}
          {#if character?.personality}
            <div class="pt-1.5 border-t border-[var(--glass-border)]">
              <span class="text-[11px] font-bold text-[var(--text-secondary)] block mb-0.5">{i18n.t.stage.heroPersonality}:</span>
              <p class="text-xs text-[var(--text-muted)] leading-relaxed whitespace-pre-wrap">
                {character.personality}
              </p>
            </div>
          {/if}
          {#if character?.scenario}
            <div class="pt-1.5 border-t border-[var(--glass-border)]">
              <p class="text-xs text-[var(--text-muted)] leading-relaxed">{character.scenario}</p>
            </div>
          {/if}
          {#if actor?.brief}
            <div class="pt-1.5 border-t border-[var(--glass-border)]">
              <p class="text-xs text-[var(--text-muted)] italic leading-relaxed">{actor.brief}</p>
            </div>
          {/if}
        </div>
      {/if}
      {#if actor && actor.inventory && actor.inventory.length > 0}
        <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-2">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <Backpack class="w-3.5 h-3.5" />
            {i18n.t.stage.characterInventory} ({actor.inventory.length})
          </h4>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {#each actor.inventory as item}
              <div class="p-2 rounded-md bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-center justify-between gap-2">
                <span class="text-xs font-medium text-[var(--text-primary)] truncate">{item.name}</span>
                {#if item.quantity > 1}
                  <span class="px-1.5 py-0.2 rounded text-[10px] font-mono font-bold bg-[var(--glass-border)] text-[var(--text-secondary)]">
                    ×{item.quantity}
                  </span>
                {/if}
              </div>
            {/each}
          </div>
        </div>
      {/if}
      <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <BookOpen class="w-3.5 h-3.5" />
            {i18n.t.stage.travelJournal} ({companionDiaries.length})
          </h4>
          <button
            type="button"
            disabled={stageStore.diaryThinking || stageStore.gmThinking}
            class="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] text-[var(--text-secondary)] hover:text-[var(--accent)] transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            onclick={() => {
              if (stageStore.activeScene && session && member) {
                void stageStore.triggerCompanionDiaryDraftIfNeeded(
                  stageStore.activeScene,
                  session,
                  member.characterId,
                  'Campfire reflection and personal thoughts',
                );
              }
            }}
          >
            <Sparkles class="w-3 h-3 text-[var(--accent)]" />
            <span>Reflect</span>
          </button>
        </div>
        {#if companionDiaries.length === 0}
          <p class="text-xs text-[var(--text-muted)] italic p-2">{i18n.t.stage.noDiaryEntries}</p>
        {:else}
          <div class="space-y-2 max-h-56 overflow-y-auto pr-1 sow-scroll">
            {#each [...companionDiaries].reverse() as entry}
              <div class="p-2.5 rounded-[var(--ui-radius-sm,6px)] bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-1.5 shadow-sm">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <span class="text-xs font-bold text-[var(--text-primary)]">{entry.title}</span>
                  <div class="flex items-center gap-1.5">
                    <span class="text-[10px] font-mono text-[var(--text-muted)]">#{entry.turn} • {entry.location}</span>
                    <span class="px-1.5 py-0.2 rounded text-[9px] font-semibold uppercase border {diaryMoodColor(entry.mood)}">
                      {entry.mood}
                    </span>
                  </div>
                </div>
                <p class="text-xs text-[var(--text-secondary)] italic leading-relaxed whitespace-pre-wrap pl-1 border-l-2 border-[var(--accent)]/40">
                  {entry.text}
                </p>
              </div>
            {/each}
          </div>
        {/if}
      </div>
      {#if memoryDigest}
        <div class="p-3.5 rounded-[var(--ui-radius-sm,8px)] bg-[var(--surface-glass-card)] border border-[var(--glass-border)] space-y-1.5">
          <h4 class="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <Brain class="w-3.5 h-3.5" />
            {i18n.t.stage.characterMemory}
          </h4>
          <p class="text-xs text-[var(--text-muted)] leading-relaxed italic whitespace-pre-wrap">
            {memoryDigest}
          </p>
        </div>
      {/if}
    </div>
  </SowModal>
{/if}
