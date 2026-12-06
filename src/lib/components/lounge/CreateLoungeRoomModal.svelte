<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { makeBlurb } from '../../lounge-sanitizer';
  interface Props {
    onclose: () => void;
    oncreate: (args: {
      title: string;
      topic: string;
      picks: { characterId: string; name: string; avatarUrl?: string; blurb: string }[];
      localOnly: boolean;
      roomStyle?: string;
      rules?: string;
      temperature?: number;
      maxSentences?: number;
    }) => void;
  }
  let { onclose, oncreate }: Props = $props();
  let title = $state('');
  let topic = $state('');
  let roomStyle = $state('');
  let rules = $state('');
  let temperature = $state(0.7);
  let maxSentences = $state(3);
  let localOnly = $state(false);
  let query = $state('');
  let selected = $state<Record<string, { characterId: string; name: string; avatarUrl?: string; blurb: string }>>({});
  const chars = $derived.by(() => {
    const list: any[] = ((charactersStore as any).characters || []) as any[];
    const q = query.trim().toLowerCase();
    return list
      .filter((c) => !q || String(c.name || '').toLowerCase().includes(q))
      .slice(0, 60);
  });
  const picks = $derived(Object.values(selected));
  const valid = $derived(picks.length >= 2 && picks.length <= 5 && picks.every((p) => p.blurb.trim().length > 0 && p.blurb.length <= 240));
  function toggle(c: any) {
    const id = String(c.id || c.name);
    if (selected[id]) {
      const next = { ...selected };
      delete next[id];
      selected = next;
    } else {
      if (Object.keys(selected).length >= 5) return;
      const desc = makeBlurb(String(c.descriptionSnippet || c.description || ''));
      selected = { ...selected, [id]: { characterId: id, name: String(c.name || id), avatarUrl: c.avatar, blurb: desc } };
    }
  }
</script>
<SowModal title={i18n.t.lounge.createRoom} maxWidth="max-w-2xl" {onclose}>
  <div class="flex flex-col gap-3 text-sm">
    <label class="flex flex-col gap-1">
      <span class="text-white/70 text-xs font-bold">{i18n.t.lounge.roomName}</span>
      <input bind:value={title} placeholder={i18n.t.lounge.roomNamePlaceholder}
        class="px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-white outline-none focus:border-[var(--accent)]" />
    </label>
    <label class="flex flex-col gap-1">
      <span class="text-white/70 text-xs font-bold">{i18n.t.lounge.roomTopic}</span>
      <input bind:value={topic} placeholder={i18n.t.lounge.topicPlaceholder}
        class="px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-white outline-none focus:border-[var(--accent)]" />
    </label>
    <label class="flex flex-col gap-1">
      <span class="text-white/70 text-xs font-bold">{i18n.t.lounge.roomStyle}</span>
      <input bind:value={roomStyle} placeholder={i18n.t.lounge.roomStylePlaceholder} maxlength="500"
        class="px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-white outline-none focus:border-[var(--accent)]" />
    </label>
    <label class="flex flex-col gap-1">
      <span class="text-white/70 text-xs font-bold">{i18n.t.lounge.roomRules}</span>
      <textarea bind:value={rules} placeholder={i18n.t.lounge.roomRulesPlaceholder} rows="2" maxlength="1000"
        class="px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-white outline-none focus:border-[var(--accent)] resize-none"></textarea>
    </label>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label class="flex flex-col gap-1">
        <span class="text-white/70 text-xs font-bold">{i18n.t.lounge.temperature} ({Number(temperature).toFixed(2)})</span>
        <input type="range" bind:value={temperature} min="0" max="2" step="0.05" class="w-full accent-[var(--accent)]" />
      </label>
      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between gap-2">
          <span class="text-white/70 text-xs font-bold">{i18n.t.lounge.maxSentences} ({maxSentences})</span>
          <div class="flex items-center gap-1">
            {#each [[2, i18n.t.lounge.maxSentencesShort], [3, i18n.t.lounge.maxSentencesNormal], [5, i18n.t.lounge.maxSentencesLong]] as [n, lbl] (n)}
              <button
                type="button"
                onclick={() => (maxSentences = Number(n))}
                class="px-1.5 py-0.5 rounded text-[10px] font-semibold border cursor-pointer transition-colors {maxSentences === n ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent-bright)]' : 'border-white/10 text-white/50 hover:text-white/80'}"
              >{lbl}</button>
            {/each}
          </div>
        </div>
        <input type="range" bind:value={maxSentences} min="1" max="6" step="1" class="w-full accent-[var(--accent)]" />
      </div>
    </div>
    <label class="flex items-center gap-2 text-xs text-white/70">
      <input type="checkbox" bind:checked={localOnly} class="accent-[var(--accent)]" />
      <span><b>{i18n.t.lounge.localOnly}</b> — {i18n.t.lounge.localOnlyHint}</span>
    </label>
    <div class="flex flex-col gap-2">
      <div class="flex items-center justify-between">
        <span class="text-white/70 text-xs font-bold">{i18n.t.lounge.participants} ({picks.length}/5)</span>
        <input bind:value={query} placeholder={i18n.t.lounge.searchRoster} aria-label={i18n.t.lounge.searchRoster} class="px-2 py-1 rounded-lg bg-black/40 border border-white/10 text-xs text-white w-40 outline-none" />
      </div>
      <div class="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto sow-scroll pr-1">
        {#each chars as c (c.id || c.name)}
          {@const id = String(c.id || c.name)}
          {@const on = !!selected[id]}
          <button type="button" onclick={() => toggle(c)}
            class="flex items-center gap-2.5 px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer {on ? 'border-[var(--accent)] bg-[var(--accent)]/10' : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.05]'}">
            <div class="w-8 h-8 rounded-full overflow-hidden bg-black/40 border border-white/15 shrink-0 flex items-center justify-center">
              {#if c.avatar}
                <img src={resolveAvatarUrl(c.avatar)} alt={c.name} class="w-full h-full object-cover" />
              {:else}
                <span class="text-xs font-bold text-white/60">{String(c.name || '?')[0]}</span>
              {/if}
            </div>
            <div class="flex-1 min-w-0">
              <div class="text-[13px] font-bold text-white/90 truncate">{c.name}</div>
              <div class="text-[11px] text-white/40 truncate">{c.tagline || ''}</div>
            </div>
            <span class="text-[11px] font-mono {on ? 'text-[var(--accent)]' : 'text-white/30'}">{on ? '✓' : '+'}</span>
          </button>
        {/each}
      </div>
      {#each picks as p (p.characterId)}
        <label class="flex flex-col gap-1 rounded-xl border border-white/10 bg-black/30 p-2.5">
          <span class="text-[11px] font-bold text-white/80">{p.name} — {i18n.t.lounge.publicBlurb}</span>
          <textarea bind:value={p.blurb} rows="2" maxlength="240"
            class="w-full p-2 rounded-lg bg-black/50 border border-white/10 text-white text-xs outline-none focus:border-[var(--accent)]"></textarea>
          <span class="text-[10px] font-mono text-white/30">{p.blurb.length}/240</span>
        </label>
      {/each}
    </div>
    <div class="flex items-center justify-end gap-2 pt-1">
      <button type="button" onclick={onclose}
        class="px-4 py-2 rounded-xl text-xs font-medium text-white/60 hover:text-white cursor-pointer">{i18n.t.lounge.createCancel}</button>
      <button type="button" disabled={!valid}
        onclick={() => valid && oncreate({ title, topic, picks, localOnly, roomStyle: roomStyle.trim() || undefined, rules: rules.trim() || undefined, temperature: Number.isFinite(Number(temperature)) ? Number(temperature) : undefined, maxSentences })}
        class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40 bg-[var(--accent)] text-[var(--accent-foreground)]">
        {i18n.t.lounge.createRoom} ({picks.length})
      </button>
    </div>
    {#if picks.length < 2}
      <p class="text-[11px] text-white/40">{i18n.t.lounge.createHint}</p>
    {/if}
  </div>
</SowModal>
