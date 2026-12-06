<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import SowSpinBox from '../ui/SowSpinBox.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { makeBlurb } from '../../lounge-sanitizer';
  import { tooltip } from '../../utils/tooltip';
  import { LOUNGE_PROVIDERS, isCloudProvider } from '../../lounge-provider';
  import { EDGE_VOICES, PIPER_VOICES, KOKORO_VOICES } from '../../utils/tts-model-registry';
  import { Users, SlidersHorizontal, Dices, Trash2, Plus } from 'lucide-svelte';
  import { LOUNGE_SCHEMA_VERSION, type SoulLoungeRoom, type LoungeParticipant, type LoungeRelation, type LoungeRelationSentiment } from '../../lounge-contracts';
  interface Props {
    room: SoulLoungeRoom;
    onclose: () => void;
    onsave: (room: SoulLoungeRoom) => void;
  }
  let { room, onclose, onsave }: Props = $props();
  type EditorTab = 'data' | 'party' | 'behavior';
  let activeTab = $state<EditorTab>('data');
  let title = $state('');
  let topic = $state('');
  let roomStyle = $state('');
  let rules = $state('');
  let temperature = $state(0.7);
  let localOnly = $state(false);
  let maxSentences = $state(3);
  let autoSeriesReplies = $state(6);
  let query = $state('');
  let participants = $state<(LoungeParticipant & { aliasesText?: string })[]>([]);
  let relations = $state<LoungeRelation[]>([]);
  let initialized = $state(false);
  $effect(() => {
    if (!initialized) {
      initialized = true;
      title = room.title || '';
      topic = room.topic || '';
      roomStyle = (room.settings as any)?.roomStyle || '';
      rules = (room.settings as any)?.rules || '';
      const t = Number((room.settings as any)?.temperature);
      temperature = Number.isFinite(t) ? Math.min(2, Math.max(0, t)) : 0.7;
      localOnly = !!room.settings.localOnly;
      maxSentences = Math.max(1, Math.min(6, Math.round(room.settings.replyStyle?.maxSentences ?? 3)));
      autoSeriesReplies = Math.max(1, Math.min(50, Math.round(room.settings.autoSeries?.maxReplies ?? (room.settings as any).autoTurns?.maxChain ?? 6)));
      participants = room.participants.map((p) => ({
        ...p,
        publicBlurb: p.publicBlurb || '',
        providerOverride: p.providerOverride || '',
        voiceOverride: p.voiceOverride || '',
        aliasesText: (p.aliases || []).join(', '),
      }));
      relations = (room.relations || []).map((r) => ({ ...r }));
    }
  });
  const roster = $derived.by(() => {
    const list: any[] = ((charactersStore as any).characters || []) as any[];
    const q = query.trim().toLowerCase();
    return list
      .filter((c) => !q || String(c.name || '').toLowerCase().includes(q))
      .slice(0, 60);
  });
  const memberIds = $derived(new Set(participants.map((p) => p.characterId)));
  const valid = $derived(
    participants.length >= 2 &&
      participants.length <= 5 &&
      participants.every((p) => p.alias.trim().length > 0 && p.publicBlurb.trim().length > 0 && p.publicBlurb.length <= 240)
  );
  const voiceOptions = $derived.by(() => {
    const opts: { value: string; label: string }[] = [{ value: '', label: i18n.t.lounge.voiceAsCharacter }];
    for (const v of EDGE_VOICES.Russian || []) opts.push({ value: `Edge-TTS::${v.id}`, label: `Edge · ${v.name} (RU)` });
    for (const v of EDGE_VOICES.English || []) opts.push({ value: `Edge-TTS::${v.id}`, label: `Edge · ${v.name} (EN)` });
    for (const v of PIPER_VOICES) opts.push({ value: `Piper::${v.id}`, label: `Piper · ${v.name}` });
    for (const v of KOKORO_VOICES) opts.push({ value: `Kokoro::${v}`, label: `Kokoro · ${v}` });
    return opts;
  });
  function rosterId(c: any): string {
    return String(c.id || c.name);
  }
  function addFromRoster(c: any) {
    const id = rosterId(c);
    if (memberIds.has(id)) return;
    if (participants.length >= 5) return;
    const base = String(c.name || id);
    let alias = base;
    const taken = new Set(participants.map((p) => p.alias.toLowerCase()));
    let n = 2;
    while (taken.has(alias.toLowerCase())) {
      alias = `${base} ${n++}`;
    }
    const desc = makeBlurb(String(c.descriptionSnippet || c.description || ''));

    const inviteProvider = typeof c.provider === 'string' && c.provider.trim() ? c.provider.trim() : undefined;
    participants = [
      ...participants,
      {
        characterId: id,
        alias,
        joinedAt: Date.now(),
        publicBlurb: desc,
        providerOverride: '',
        providerAtInvite: inviteProvider,
        snapshot: { name: base, avatarUrl: c.avatar },
      },
    ];
  }

  function removeParticipant(characterId: string) {
    if (participants.length <= 2) {
      sow_toast(i18n.t.lounge.minTwo, 'Lounge', 'warning', 2500);
      return;
    }
    participants = participants.filter((p) => p.characterId !== characterId);
  }

  function save() {
    const aliases = participants.map((p) => p.alias.trim().toLowerCase());
    if (new Set(aliases).size !== aliases.length) {
      sow_toast(i18n.t.lounge.aliasTaken, 'Lounge', 'warning', 2500);
      return;
    }
    if (!valid) {
      sow_toast(i18n.t.lounge.minTwo, 'Lounge', 'warning', 2500);
      return;
    }
    const names = participants.map((p) => p.alias.trim());
    onsave({
      ...room,
      schemaVersion: LOUNGE_SCHEMA_VERSION,
      title: title.trim() || names.join(', ').slice(0, 80),
      topic: topic.trim() || undefined,
      participants: participants.map(({ aliasesText, ...p }) => ({
        ...p,
        alias: p.alias.trim(),
        aliases: (aliasesText || '').split(',').map((s) => s.trim()).filter(Boolean),
        providerOverride: p.providerOverride || undefined,
        voiceOverride: p.voiceOverride || undefined,
      })),
      relations: relations
        .filter((r) => r.fromAlias && r.toAlias && r.fromAlias !== r.toAlias)
        .map((r) => ({ ...r, note: (r.note || '').trim().slice(0, 120) })),
      settings: {
        localOnly,
        replyStyle: {
          maxSentences: Math.max(1, Math.min(6, Math.round(maxSentences) || 3)),
        },
        roomStyle: roomStyle.trim() || undefined,
        rules: rules.trim() || undefined,
        temperature: Number.isFinite(Number(temperature)) ? Number(temperature) : undefined,
        autoSeries: {
          maxReplies: Math.max(1, Math.min(50, Math.round(autoSeriesReplies) || 6)),
        },
      },
      updatedAt: Date.now(),
    });
  }
</script>

<SowModal title={i18n.t.lounge.editRoom} maxWidth="max-w-2xl" {onclose}>
  <div class="flex flex-col gap-4 text-sm">
    <div
      role="tablist"
      aria-label={i18n.t.lounge.editRoom}
      class="flex items-center gap-1.5 p-1 rounded-xl bg-black/40 border border-white/10 w-fit"
    >
      <button
        id="lounge-edit-tab-data"
        type="button"
        role="tab"
        aria-selected={activeTab === 'data'}
        aria-controls="lounge-edit-tabpanel"
        onclick={() => (activeTab = 'data')}
        class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer {activeTab === 'data' ? 'bg-[var(--accent)] text-[var(--accent-foreground)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/5'}"
      >
        <SlidersHorizontal class="w-3.5 h-3.5" /> {i18n.t.lounge.dataSection}
      </button>
      <button
        id="lounge-edit-tab-party"
        type="button"
        role="tab"
        aria-selected={activeTab === 'party'}
        aria-controls="lounge-edit-tabpanel"
        onclick={() => (activeTab = 'party')}
        class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer {activeTab === 'party' ? 'bg-[var(--accent)] text-[var(--accent-foreground)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/5'}"
      >
        <Users class="w-3.5 h-3.5" /> {i18n.t.lounge.participants} ({participants.length}/5)
      </button>
      <button
        id="lounge-edit-tab-behavior"
        type="button"
        role="tab"
        aria-selected={activeTab === 'behavior'}
        aria-controls="lounge-edit-tabpanel"
        onclick={() => (activeTab = 'behavior')}
        class="px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer {activeTab === 'behavior' ? 'bg-[var(--accent)] text-[var(--accent-foreground)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/5'}"
      >
        <Dices class="w-3.5 h-3.5" /> {i18n.t.lounge.behavior}
      </button>
    </div>

    <div id="lounge-edit-tabpanel" role="tabpanel" aria-labelledby={activeTab === 'data' ? 'lounge-edit-tab-data' : activeTab === 'party' ? 'lounge-edit-tab-party' : 'lounge-edit-tab-behavior'} class="min-h-0">
      {#if activeTab === 'data'}
        <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-4 border border-[var(--glass-border)]">
          <label class="flex flex-col gap-1.5">
            <span class="text-xs font-semibold text-[var(--text-secondary)]">{i18n.t.lounge.roomName}</span>
            <input
              bind:value={title}
              placeholder={i18n.t.lounge.roomNamePlaceholder}
              class="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none transition-colors"
            />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="text-xs font-semibold text-[var(--text-secondary)]">{i18n.t.lounge.roomTopic}</span>
            <input
              bind:value={topic}
              placeholder={i18n.t.lounge.topicPlaceholder}
              class="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none transition-colors"
            />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="text-xs font-semibold text-[var(--text-secondary)]">{i18n.t.lounge.roomStyle}</span>
            <input
              bind:value={roomStyle}
              placeholder={i18n.t.lounge.roomStylePlaceholder}
              maxlength="500"
              class="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none transition-colors"
            />
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="text-xs font-semibold text-[var(--text-secondary)]">{i18n.t.lounge.roomRules}</span>
            <textarea
              bind:value={rules}
              placeholder={i18n.t.lounge.roomRulesPlaceholder}
              rows="2"
              maxlength="1000"
              class="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none resize-none transition-colors"
            ></textarea>
          </label>
          <label class="flex items-center gap-2.5 p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] cursor-pointer hover:bg-[var(--surface-glass-hover)] text-xs text-[var(--text-primary)] transition-colors">
            <input type="checkbox" bind:checked={localOnly} class="accent-[var(--accent)] w-4 h-4 shrink-0" />
            <span><b>{i18n.t.lounge.localOnly}</b> <span class="text-[var(--text-muted)]">— {i18n.t.lounge.localOnlyHint}</span></span>
          </label>
        </div>
      {:else if activeTab === 'behavior'}
        <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-4 border border-[var(--glass-border)]">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label class="flex flex-col gap-1.5">
              <span class="text-xs font-semibold text-[var(--text-secondary)]">{i18n.t.lounge.temperature} ({Number(temperature).toFixed(2)})</span>
              <input
                type="range"
                bind:value={temperature}
                min="0"
                max="2"
                step="0.05"
                class="w-full accent-[var(--accent)]"
              />
            </label>
            <div class="flex flex-col gap-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-[var(--text-secondary)]">{i18n.t.lounge.maxSentences} ({maxSentences})</span>
                <div class="flex items-center gap-1">
                  {#each [[2, i18n.t.lounge.maxSentencesShort], [3, i18n.t.lounge.maxSentencesNormal], [5, i18n.t.lounge.maxSentencesLong]] as [n, lbl] (n)}
                    <button
                      type="button"
                      onclick={() => (maxSentences = Number(n))}
                      class="px-1.5 py-0.5 rounded text-[10px] font-semibold border cursor-pointer transition-colors {maxSentences === n ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent-bright)]' : 'border-[var(--glass-border)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
                    >{lbl}</button>
                  {/each}
                </div>
              </div>
              <input
                type="range"
                bind:value={maxSentences}
                min="1"
                max="6"
                step="1"
                class="w-full accent-[var(--accent)]"
              />
            </div>
          </div>
          <div class="p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="text-xs font-semibold text-[var(--text-primary)]">{i18n.t.lounge.autoSeriesLength}</div>
              <p class="text-[11px] text-[var(--text-muted)] mt-0.5">{i18n.t.lounge.autoSeriesLengthHint}</p>
            </div>
            <div class="w-24 shrink-0">
              <SowSpinBox bind:value={autoSeriesReplies} min={1} max={50} step={1} />
            </div>
          </div>
        </div>
      {:else}
        <div class="flex flex-col gap-3">
          {#each participants as p, i (p.characterId)}
            <div class="bg-[var(--surface-glass-card)] rounded-2xl p-4 border border-[var(--glass-border)] flex flex-col gap-3">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-full overflow-hidden bg-black/40 border border-white/15 shrink-0 flex items-center justify-center">
                  {#if p.snapshot.avatarUrl}
                    <img src={resolveAvatarUrl(p.snapshot.avatarUrl)} alt={p.alias} class="w-full h-full object-cover" />
                  {:else}
                    <span class="text-sm font-bold text-white/60">{(p.alias || '?')[0]}</span>
                  {/if}
                </div>
                <input
                  bind:value={p.alias}
                  maxlength="48"
                  aria-label={p.alias}
                  placeholder={p.snapshot.name}
                  class="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-sm font-bold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onclick={() => removeParticipant(p.characterId)}
                  use:tooltip={{ text: i18n.t.lounge.removeParticipant, position: 'top' }}
                  aria-label={i18n.t.lounge.removeParticipant}
                  class="p-2 rounded-lg hover:bg-[var(--danger)]/15 text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
              <div class="grid sm:grid-cols-[210px_1fr] gap-3">
                <div class="flex flex-col gap-2 min-w-0">
                  <label class="flex flex-col gap-1 min-w-0">
                    <span class="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide">{i18n.t.lounge.provider}</span>
                    <SowSelect bind:value={participants[i].providerOverride} options={[{ value: '', label: i18n.t.lounge.asCharacter }].concat(
                      LOUNGE_PROVIDERS.map((pv) => ({
                        value: pv,
                        label: pv,
                        disabled: localOnly && isCloudProvider(pv),
                        sublabel: localOnly && isCloudProvider(pv) ? 'LOCAL' : undefined,
                      })),
                    )} />
                  </label>
                  <label class="flex flex-col gap-1 min-w-0">
                    <span class="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide">{i18n.t.lounge.voiceOverride}</span>
                    <SowSelect bind:value={participants[i].voiceOverride} options={voiceOptions} />
                  </label>
                </div>
                <div class="flex flex-col gap-2 min-w-0">
                  <label class="flex flex-col gap-1 min-w-0">
                    <span class="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide">{i18n.t.lounge.publicBlurb}</span>
                    <textarea
                      bind:value={p.publicBlurb}
                      rows="2"
                      maxlength="240"
                      class="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none resize-none transition-colors"
                    ></textarea>
                  </label>
                  <label class="flex flex-col gap-1 min-w-0">
                    <span class="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide">{i18n.t.lounge.aliasesLabel}</span>
                    <input
                      bind:value={participants[i].aliasesText}
                      placeholder={i18n.t.lounge.aliasesPlaceholder}
                      maxlength="120"
                      class="w-full px-3 py-1.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none transition-colors"
                    />
                  </label>
                </div>
              </div>
              <div class="flex items-center justify-between">
                {#if localOnly}
                  <span class="text-[10.5px] text-[var(--text-muted)]">{i18n.t.lounge.cloudsHidden}</span>
                {:else}
                  <span></span>
                {/if}
                <label class="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] cursor-pointer">
                  <input type="checkbox" bind:checked={participants[i].muted} class="accent-[var(--accent)] w-3.5 h-3.5" />
                  {i18n.t.lounge.muted}
                </label>
                <span class="text-[10px] font-mono text-[var(--text-muted)]">{p.publicBlurb.length}/240</span>
              </div>
            </div>
          {/each}

          <div class="bg-[var(--surface-glass-card)] rounded-2xl p-4 border border-[var(--glass-border)] flex flex-col gap-2.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-[var(--text-primary)]">{i18n.t.lounge.relationsTitle}</span>
              <button
                type="button"
                onclick={() => {
                  const a = participants[0]?.alias || '';
                  const b = participants[1]?.alias || '';
                  if (!a || !b) return;
                  relations = [...relations, { fromAlias: a, toAlias: b, sentiment: 'neutral', note: '', updatedAt: Date.now() }];
                }}
                class="px-2.5 py-1 rounded-lg bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] border border-[var(--glass-border)] text-[11px] font-semibold text-[var(--text-primary)] flex items-center gap-1 cursor-pointer"
              >
                <Plus class="w-3 h-3" /> {i18n.t.lounge.relationsAdd}
              </button>
            </div>
            {#if relations.length === 0}
              <p class="text-[11px] text-[var(--text-muted)]">{i18n.t.lounge.relationsEmpty}</p>
            {:else}
              <div class="flex flex-col gap-2">
                {#each relations as rel, ri (ri)}
                  {@const aliasOpts = participants.map((p) => ({ value: p.alias, label: p.alias }))}
                  <div class="grid grid-cols-1 sm:grid-cols-[1fr_1fr_130px_auto] gap-2 items-center">
                    <SowSelect bind:value={rel.fromAlias} options={aliasOpts} />
                    <SowSelect bind:value={rel.toAlias} options={aliasOpts} />
                    <SowSelect
                      bind:value={rel.sentiment}
                      options={[
                        { value: 'warm', label: i18n.t.lounge.sentimentWarm },
                        { value: 'neutral', label: i18n.t.lounge.sentimentNeutral },
                        { value: 'tense', label: i18n.t.lounge.sentimentTense },
                        { value: 'rival', label: i18n.t.lounge.sentimentRival },
                        { value: 'curious', label: i18n.t.lounge.sentimentCurious },
                      ]}
                    />
                    <button
                      type="button"
                      onclick={() => (relations = relations.filter((_, idx) => idx !== ri))}
                      class="p-2 rounded-lg hover:bg-[var(--danger)]/15 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    bind:value={rel.note}
                    maxlength="120"
                    placeholder={i18n.t.lounge.relationNotePlaceholder}
                    class="w-full px-3 py-1.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] outline-none"
                  />
                {/each}
              </div>
            {/if}
          </div>

          <div class="bg-[var(--surface-glass-card)] rounded-2xl p-4 border border-[var(--glass-border)] flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-[var(--text-primary)]">{i18n.t.lounge.addParticipant}</span>
              <div class="relative w-44">
                <input
                  bind:value={query}
                  placeholder={i18n.t.lounge.searchRoster}
                  aria-label={i18n.t.lounge.searchRoster}
                  class="w-full h-9 pl-3 pr-7 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] focus:border-[var(--accent)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-colors"
                />
                {#if query}
                  <button
                    type="button"
                    onclick={() => (query = '')}
                    class="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                {/if}
              </div>
            </div>
            {#if participants.length >= 5}
              <p class="text-[11px] text-[var(--text-muted)]">5/5</p>
            {:else}
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto sow-scroll pr-0.5">
                {#each roster as c (c.id || c.name)}
                  {@const id = rosterId(c)}
                  {@const on = memberIds.has(id)}
                  <button
                    type="button"
                    onclick={() => addFromRoster(c)}
                    disabled={on}
                    class="flex items-center gap-2.5 px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-40 disabled:cursor-default {on ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--glass-border)] bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)]'}"
                  >
                    <div class="w-8 h-8 rounded-full overflow-hidden bg-black/40 border border-white/15 shrink-0 flex items-center justify-center">
                      {#if c.avatar}
                        <img src={resolveAvatarUrl(c.avatar)} alt={c.name} class="w-full h-full object-cover" />
                      {:else}
                        <span class="text-xs font-bold text-white/60">{String(c.name || '?')[0]}</span>
                      {/if}
                    </div>
                    <div class="flex-1 min-w-0">
                      <div class="text-[13px] font-bold text-[var(--text-primary)] truncate">{c.name}</div>
                      <div class="text-[11px] text-[var(--text-muted)] truncate">{c.tagline || ''}</div>
                    </div>
                    <span class="text-[11px] font-mono {on ? 'text-[var(--accent)]' : 'text-white/30'}">{on ? '✓' : '+'}</span>
                  </button>
                {/each}
              </div>
            {/if}
          </div>
        </div>
      {/if}
    </div>

    <div class="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
      <button
        type="button"
        onclick={onclose}
        class="px-4 py-2 rounded-xl text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/5 transition-colors cursor-pointer"
      >
        {i18n.t.lounge.createCancel}
      </button>
      <button
        type="button"
        onclick={save}
        disabled={!valid}
        class="px-5 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] text-xs font-bold hover:brightness-110 active:scale-95 transition-all shadow-md cursor-pointer disabled:opacity-40 disabled:active:scale-100"
      >
        {i18n.t.lounge.save}
      </button>
    </div>
  </div>
</SowModal>
