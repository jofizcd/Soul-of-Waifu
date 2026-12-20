<script lang="ts">
  import SowSelect from '../ui/SowSelect.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { defaultValueForType } from '../../utils/variable-utils';
  import SowModal from '../common/SowModal.svelte';
  import { Check } from 'lucide-svelte';
  import { tick } from 'svelte';
  import SowSwitch from '../ui/SowSwitch.svelte';
  import { Undo2 } from 'lucide-svelte';
  import { promptText } from '../../i18n/prompt-system';
  import { chatStore } from '../../stores/chat.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { variableIconById } from '../../utils/variable-icons';
  import {
    Pencil,
    ChevronDown,
    EyeOff,
    AlertCircle,
    History,
    X,
    Sliders,
    Backpack,
    ArrowUpRight,
    Hash,
    Gauge,
    Sigma,
    ListChecks,
    List,
    ToggleLeft,
    Type,
    CalendarDays,
    Scroll,
  } from 'lucide-svelte';
  import { fly } from 'svelte/transition';
  const t = $derived(i18n.t.chatview);
  const allVariables = $derived(chatStore.activeVariables);
  const stateValues = $derived(chatStore.activeVariablesState);
  const avatarUrl = $derived(
    resolveAvatarUrl(chatStore.activeCharacter?.avatar) || undefined
  );
  function ownerOf(v: any): 'character' | 'player' | 'shared' {
    const o = String(v?.owner || 'character').toLowerCase();
    if (o === 'player' || o === 'user') return 'player';
    if (o === 'shared' || o === 'relationship' || o === 'scene' || o === 'common') return 'shared';
    return 'character';
  }
  const chapters = $derived(
    (
      [
        { key: 'character', title: t.ownerCharacter, desc: t.sectionCharacterDesc },
        { key: 'player', title: t.ownerPlayer, desc: t.sectionPlayerDesc },
        { key: 'shared', title: t.ownerShared, desc: t.sectionSharedDesc },
      ] as const
    )
      .map((ch) => ({
        ...ch,
        vars: (allVariables || []).filter((v) => !(v as any).hidden_from_hud && ownerOf(v) === ch.key),
      }))
      .filter((ch) => ch.vars.length > 0)
  );
  let collapsedChapters = $state<Set<string>>(new Set());
  function toggleChapter(key: string) {
    const next = new Set(collapsedChapters);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    collapsedChapters = next;
  }
  const hasCollections = $derived(
    (allVariables || []).some(
      (v) => kindOf(v) === 'collection' && !(v as any).hidden_from_hud
    )
  );
  function kindOf(v: any): 'number' | 'enum' | 'bool' | 'collection' | 'text' {
    const tp = (v as any).type;
    if (tp === 'enum') return 'enum';
    if (tp === 'bool' || (!tp && typeof (v as any).default === 'boolean')) return 'bool';
    if (tp === 'list' || (!tp && Array.isArray((v as any).default))) return 'collection';
    if (tp === 'int' || tp === 'float' || tp === 'counter' || (!tp && typeof (v as any).default === 'number'))
      return 'number';
    return 'text';
  }
  function typeIcon(v: any) {
    const tp = (v as any).type;
    if (tp === 'float') return Gauge;
    if (tp === 'counter') return Sigma;
    if (tp === 'int' || (!tp && typeof (v as any).default === 'number')) return Hash;
    if (tp === 'enum') return ListChecks;
    if (tp === 'list' || (!tp && Array.isArray((v as any).default))) return List;
    if (tp === 'bool' || (!tp && typeof (v as any).default === 'boolean')) return ToggleLeft;
    if (tp === 'date') return CalendarDays;
    return Type;
  }
  function iconOf(v: any) {
    return variableIconById((v as any).icon) ?? typeIcon(v);
  }
  function displayName(v: any): string {
    return String(v?.name ?? '').replaceAll('_', ' ');
  }
  function hasTemplate(v: any): boolean {
    return ((v as any).prompt_template || '').trim().length > 0;
  }
  function rangeCaption(v: any): string | null {
    const hasMin = typeof v.min === 'number';
    const hasMax = typeof v.max === 'number';
    if (hasMin && hasMax) return `${v.min}–${v.max}`;
    if (hasMax) return `≤ ${v.max}`;
    if (hasMin) return `≥ ${v.min}`;
    return null;
  }
  function toRoman(n: number): string {
    if (n < 1) return '—';
    const table: Array<[number, string]> = [
      [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
      [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
      [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
    ];
    let out = '';
    let rest = Math.min(n, 3999);
    for (const [val, sym] of table) {
      while (rest >= val) {
        out += sym;
        rest -= val;
      }
    }
    return out;
  }
  const HUD_SCALE_MIN = 0;
  const HUD_SCALE_MAX = 10;
  const HUD_TICKS_MAX = 24;
  function scaleMin(v: any): number {
    return typeof v.min === 'number' ? v.min : HUD_SCALE_MIN;
  }
  function scaleMax(v: any): number {
    return typeof v.max === 'number' ? v.max : HUD_SCALE_MAX;
  }
  function percentOf(v: any, val: number): number {
    const min = scaleMin(v);
    const max = scaleMax(v);
    if (!(max > min)) return 0;
    const pct = Math.max(0, Math.min(1, (val - min) / (max - min)));
    return Math.round(pct * 100);
  }
  function ticksOf(v: any): number {
    const span = scaleMax(v) - scaleMin(v);
    if (!Number.isFinite(span) || span <= 0) return 0;
    return Math.max(1, Math.min(HUD_TICKS_MAX, Math.round(span)));
  }
  function numericOf(v: any): number | null {
    const n = Number(getVarValue(v));
    return Number.isFinite(n) ? n : null;
  }
  function getVarValue(v: any): any {
    return stateValues[v.id] ?? stateValues[v.name] ?? (v as any).default;
  }

  const labels = $derived(promptText[i18n.localeCode]);
  let menu: HTMLDialogElement;
  const panelCls = 'rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)]';
  const ghostBtn = 'inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/[0.06] hover:text-[var(--text-primary)] cursor-pointer';
  const primaryBtn = 'inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] glass-button-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50';
  const fieldInput = 'w-full rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-[var(--bg-secondary)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';
  let editorOpen = $state(false);
  function closeEditor() {
    if (!saving) editorOpen = false;
  }
  let selectedId = $state('');
  let draft = $state<Record<string, any>>({});
  let initial = $state.raw<Record<string, any>>({});
  let saving = $state(false);
  const groups = $derived(chapters.map(ch => ({
    ...ch, vars: ch.vars.filter(v => !selectedId || v.id === selectedId)
  })).filter(ch => ch.vars.length));
  const fields = $derived(groups.flatMap(ch => ch.vars));
  const dirty = $derived(fields.some(v => draft[v.id] !== initial[v.id]));
  $effect(() => {
    void chatStore.activeCharacterId;
    void chatStore.activeChatId;
    menu?.close();
    editorOpen = false;
  });

  async function stateContext(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    event.preventDefault();
    event.stopPropagation();
    selectedId = event.target.closest<HTMLElement>('[data-state-id]')?.dataset.stateId || '';
    await tick();
    if (!menu?.isConnected || !fields.length) return;
    menu.showModal();
    menu.style.left = Math.max(8, Math.min(event.clientX, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(event.clientY, innerHeight - menu.offsetHeight - 8)) + 'px';
  }

  function openState(id = '') {
    selectedId = id;
    menu.close();
    if (chatStore.isStreaming) return;
    initial = Object.fromEntries(fields.map(v => {
      const current = chatStore.activeVariablesState[v.id] ?? chatStore.activeVariablesState[v.name] ?? defaultValueForType(v);
      return [v.id,v.type === 'list' && Array.isArray(current) ? current.map(x=>typeof x==='string'?x:JSON.stringify(x)).join('\n') : current];
    }));
    draft = {...initial};
    editorOpen = true;
  }

  async function save(event:SubmitEvent) {
    event.preventDefault();
    if (saving || chatStore.isStreaming) return;
    const changed:Record<string,unknown> = {};
    for (const v of fields) {
      const value = draft[v.id];
      if (value === initial[v.id]) continue;
      if (v.type === 'list') {
        const previous = getVarValue(v);
        const objects = new Map<string, unknown>();
        if (Array.isArray(previous)) {
          for (const item of previous) if (typeof item !== 'string') objects.set(JSON.stringify(item), item);
        }
        changed[v.id] = String(value).split('\n').map(s=>s.trim()).filter(Boolean)
          .map(line => objects.has(line) ? objects.get(line) : line);
      } else changed[v.id] = value;
    }
    saving = true;
    try {
      if (Object.keys(changed).length) await chatStore.setManualState(changed);
      editorOpen = false;
    } catch { sow_toast(labels.failed,labels.variables,'error'); }
    finally { saving=false; }
  }

</script>

<dialog bind:this={menu} aria-label={labels.variables}
  class="state-menu sow-dialog-card fixed m-0 w-64 max-w-[94vw] p-1.5 shadow-2xl text-[var(--text-primary)] text-xs backdrop:bg-transparent"
  onpointerdown={e => { if (e.target === menu) menu.close(); }}>
  {#if selectedId && fields[0]}
    {@const Icon = iconOf(fields[0])}
    <div class="flex items-center gap-3 px-3 py-2.5 mb-1 border-b border-[var(--glass-border)]">
      <Icon class="size-4 shrink-0 text-[var(--sidebar-accent)]" />
      <div class="min-w-0">
        <p class="text-[10px] tracking-widest uppercase text-[var(--text-muted)]">{groups[0].title}</p>
        <p class="truncate font-semibold">{fields[0].name}</p>
      </div>
    </div>
    <button class="state-action" disabled={chatStore.isStreaming} onclick={() => openState(selectedId)}>
      <Pencil class="size-4" />{labels.editOne}
    </button>
  {/if}
  <button class="state-action" disabled={chatStore.isStreaming} onclick={() => openState()}>
    <Sliders class="size-4" />{labels.editAll}
    <span class="ml-auto text-xs text-[var(--text-muted)]">{chapters.reduce((n,ch) => n + ch.vars.length,0)}</span>
  </button>
</dialog>

{#if editorOpen}
  <SowModal title={selectedId ? labels.editOne : labels.variables} maxWidth={selectedId ? 'max-w-md' : 'max-w-xl'} onclose={closeEditor}>
    <form onsubmit={save} class="flex flex-col max-h-[min(68dvh,calc(85dvh-7rem))] gap-4 text-xs">
      <div class="sow-scroll overflow-y-auto min-h-0 space-y-4">
        <div class="{panelCls} flex items-center gap-2.5 px-4 py-2.5">
          {#if avatarUrl}
            <img src={avatarUrl} alt="" class="size-7 rounded-full object-cover" />
          {:else}
            <Sliders class="size-4 text-[var(--accent)]" />
          {/if}
          <span class="truncate font-semibold">{chatStore.activeCharacter?.name}</span>
          <span class="ml-auto shrink-0 text-[11px] text-[var(--text-muted)]">{t.statusHudTitle}</span>
        </div>
        {#each groups as group (group.key)}
          <section>
            <h4 class="flex items-center gap-2 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {group.title}<span class="flex-1 h-px bg-[var(--glass-border)]"></span>
            </h4>
            <div class="{panelCls} divide-y divide-[var(--glass-border)]">
              {#each group.vars as v (v.id)}
                {@const Icon = iconOf(v)}
                <div class="px-4 py-3">
                  <div class="flex items-center gap-2 min-h-7">
                    <Icon class="size-4 shrink-0 text-[var(--sidebar-accent)]" />
                    <span class="font-semibold break-all">{v.name}</span>
                    {#if kindOf(v) === 'number'}<span class="text-xs text-[var(--text-muted)]">{rangeCaption(v) ?? ''}</span>{/if}
                    <span class="flex-1"></span>
                    {#if draft[v.id] !== initial[v.id]}
                      <button type="button" class="state-icon" aria-label={labels.revertField} title={labels.revertField} onclick={() => draft[v.id] = initial[v.id]}><Undo2 class="size-4" /></button>
                    {/if}
                    {#if v.type === 'bool'}<SowSwitch ariaLabel={v.name} bind:checked={draft[v.id]} />{/if}
                  </div>
                  {#if v.type !== 'bool'}
                    <div class="mt-2">
                      {#if v.type === 'enum'}
                        <SowSelect options={v.options || []} bind:value={draft[v.id]} />
                      {:else if ['int','float','counter'].includes(v.type)}
                        <input class={fieldInput} aria-label={v.name} type="number" required min={v.min} max={v.max} step={v.step || (v.type==='float'?'any':1)} bind:value={draft[v.id]} />
                      {:else if v.type === 'list' || v.type === 'memo'}
                        <textarea class={fieldInput} aria-label={v.name} rows="4" maxlength={v.type==='memo'?v.maxLen:undefined} bind:value={draft[v.id]}></textarea>
                        {#if v.type === 'list'}<p class="mt-1 text-xs text-[var(--text-muted)]">{labels.listLines}</p>{/if}
                      {:else if v.type === 'date'}
                        <input class={fieldInput} aria-label={v.name} type="date" bind:value={draft[v.id]} />
                      {:else}
                        <input class={fieldInput} aria-label={v.name} maxlength={v.maxLen} bind:value={draft[v.id]} />
                      {/if}
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          </section>
        {/each}
      </div>
      <footer class="flex shrink-0 justify-end gap-2 pt-4 border-t border-[var(--glass-border)]">
        <button type="button" class={ghostBtn} disabled={saving} onclick={closeEditor}>{labels.close}</button>
        <button type="submit" class={primaryBtn} disabled={!dirty || saving || chatStore.isStreaming}>
          <Check class="size-3.5" />{labels.save}
        </button>
      </footer>
    </form>
  </SowModal>
{/if}
<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && !editorOpen && !e.defaultPrevented && !document.querySelector('dialog[open]')) chatStore.isStatusHudOpen = false; }} />
<button
  type="button"
  aria-label={i18n.t.common.close}
  onclick={() => (chatStore.isStatusHudOpen = false)}
  class="fixed inset-0 z-20 cursor-default bg-black/30"
></button>
<div
  role="presentation"
  oncontextmenucapture={stateContext}
  class="absolute top-0 right-0 bottom-0 w-80 max-w-[90vw] z-30 flex flex-col bg-[var(--sidebar-bg)] backdrop-blur-2xl border-l border-[var(--glass-border)] shadow-2xl overflow-hidden text-[var(--text-primary)]"
  in:fly={{ x: 320, duration: 250 }}
  out:fly={{ x: 320, duration: 200 }}
>
  <div class="flex items-center justify-between gap-2 border-b border-[var(--glass-border)] bg-white/[0.02] px-4 py-3 shrink-0">
    <div class="flex min-w-0 items-center gap-2.5">
      {#if avatarUrl}
        <img
          src={avatarUrl}
          alt=""
          class="h-9 w-9 shrink-0 rounded-full border border-[var(--glass-border)] object-cover"
        />
      {:else}
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--glass-border)] bg-[var(--surface-glass-card)] text-[var(--text-secondary)]">
          <Scroll class="h-4 w-4" />
        </div>
      {/if}
      <div class="min-w-0">
        <h3 class="truncate text-[13px] font-bold tracking-wide">{chatStore.activeCharacter?.name}</h3>
        <p class="truncate text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">{t.statusHudTitle}</p>
      </div>
    </div>
    <div class="flex shrink-0 items-center gap-1">
      <button type="button" disabled={chatStore.isStreaming} onclick={() => openState()}
        aria-label={promptText[i18n.localeCode].variables}
        use:tooltip={{text:promptText[i18n.localeCode].variables, position:'bottom'}}
        class="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/10 disabled:opacity-40">
        <Pencil class="size-4" />
      </button>
      <button
        type="button"
        onclick={() => (chatStore.isStatusHudOpen = false)}
        class="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-white/10 hover:text-[var(--text-primary)]"
        aria-label={i18n.t.common.close}
      >
        <X class="h-4 w-4" />
      </button>
    </div>
  </div>
  <div class="sow-scroll flex flex-1 flex-col gap-5 overflow-y-auto p-4">
    {#if chapters.length === 0}
      <div class="flex flex-col items-center justify-center gap-2 py-12 text-center text-[var(--text-muted)]">
        <Sliders class="h-8 w-8 opacity-40" />
        <p class="text-xs">{t.statusHudEmpty}</p>
        <p class="text-[11px] opacity-70">{t.statusHudEmptyHint}</p>
      </div>
    {:else}
      {#each chapters as ch (ch.key)}
        {@const collapsed = collapsedChapters.has(ch.key)}
        <section>
          <button
            type="button"
            onclick={() => toggleChapter(ch.key)}
            aria-expanded={!collapsed}
            class="flex w-full cursor-pointer items-center gap-2.5"
          >
            <span class="h-px flex-1 bg-white/10"></span>
            <span class="shrink-0 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--text-secondary)]">{ch.title}</span>
            <span class="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">· {ch.vars.length}</span>
            <ChevronDown class="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform {collapsed ? '-rotate-90' : ''}" />
            <span class="h-px flex-1 bg-white/10"></span>
          </button>
          <p class="mt-1 text-center text-[11px] italic text-[var(--text-muted)]">{ch.desc}</p>
          {#if !collapsed}
            <div class="mt-2 flex flex-col {panelCls} divide-y divide-[var(--glass-border)] px-3 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.03),0_10px_30px_rgba(0,0,0,0.35)]">
              {#each ch.vars as v (v.id)}
                {@const Icon = iconOf(v)}
                {@const kind = kindOf(v)}
                {@const hidden = Boolean((v as any).hidden_from_prompt)}
                {@const mute = !hasTemplate(v)}
                {#if kind === 'number'}
                  {@const rawVal = getVarValue(v)}
                  {@const numVal = numericOf(v)}
                  {@const val = numVal ?? 0}
                  {@const caption = rangeCaption(v)}
                  {@const pct = percentOf(v, val)}
                  <div data-state-id={v.id} class="flex items-start gap-2.5 px-1 py-3 cursor-context-menu">
                    <Icon class="mt-1 h-4 w-4 shrink-0 text-[var(--sidebar-accent)]" />
                    <div class="min-w-0 flex-1">
                      <div class="flex items-baseline justify-between gap-2">
                        <span class="flex min-w-0 items-center gap-1.5 truncate text-[13px] font-semibold text-[var(--text-primary)]">
                          <span class="truncate">{displayName(v)}</span>
                          {#if hidden}
                            <span use:tooltip={{ text: t.hiddenFromPromptHint, position: 'top' }} class="shrink-0">
                              <EyeOff class="h-3 w-3 opacity-60" />
                            </span>
                          {/if}
                          {#if mute}
                            <span use:tooltip={{ text: t.noTemplateHint, position: 'top' }} class="shrink-0">
                              <AlertCircle class="h-3 w-3 text-[var(--warning)]" />
                            </span>
                          {/if}
                        </span>
                        <span class="shrink-0 font-mono text-[16px] font-bold tabular-nums leading-none text-[var(--text-primary)]">
                          {#if numVal === null}{String(rawVal ?? '—')}{:else}{val}{#if v.max !== undefined}<span class="text-[11px] font-medium text-[var(--text-muted)]">/{v.max}</span>{/if}{/if}
                        </span>
                      </div>
                      <div
                        class="relative mt-2 h-[10px] overflow-hidden rounded-[3px] border border-[var(--glass-border)] bg-[var(--bg-base)]"
                        role="meter"
                        aria-valuenow={numVal ?? undefined}
                        aria-valuemin={scaleMin(v)}
                        aria-valuemax={scaleMax(v)}
                        aria-label={displayName(v)}
                      >
                        <div class="h-full bg-[var(--sidebar-accent)] transition-all duration-200" style="width: {pct}%"></div>
                        <div class="absolute inset-0 flex justify-between" aria-hidden="true">
                          {#each Array(ticksOf(v)) as _}
                            <span class="h-full w-px bg-[var(--sidebar-bg)]"></span>
                          {/each}
                        </div>
                        <div class="pointer-events-none absolute inset-0 rounded-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),inset_0_-1px_0_rgba(0,0,0,0.5)]" aria-hidden="true"></div>
                      </div>
                      {#if caption}
                        <div class="mt-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">{caption}</div>
                      {/if}
                    </div>
                  </div>
                {:else if kind === 'enum'}
                  {@const cur = String(getVarValue(v) ?? '')}
                  {@const opts = Array.isArray((v as any).options) ? (v as any).options.map(String) : []}
                  <div data-state-id={v.id} class="flex items-start gap-2.5 px-1 py-3 cursor-context-menu">
                    <Icon class="mt-1 h-4 w-4 shrink-0 text-[var(--sidebar-accent)]" />
                    <div class="min-w-0 flex-1">
                      <div class="flex items-baseline justify-between gap-2">
                        <span class="flex min-w-0 items-center gap-1.5 truncate text-[13px] font-semibold text-[var(--text-primary)]">
                          <span class="truncate">{displayName(v)}</span>
                          {#if hidden}
                            <span use:tooltip={{ text: t.hiddenFromPromptHint, position: 'top' }} class="shrink-0">
                              <EyeOff class="h-3 w-3 opacity-60" />
                            </span>
                          {/if}
                          {#if mute}
                            <span use:tooltip={{ text: t.noTemplateHint, position: 'top' }} class="shrink-0">
                              <AlertCircle class="h-3 w-3 text-[var(--warning)]" />
                            </span>
                          {/if}
                        </span>
                        <span class="max-w-[130px] shrink-0 truncate text-right font-mono text-[13px] font-bold text-[var(--text-primary)]">{cur}</span>
                      </div>
                      {#if opts.length === 0}
                        <div class="mt-0.5 text-[11px] text-[var(--warning)]">{t.choicesEmpty}</div>
                      {/if}
                    </div>
                  </div>
                {:else if kind === 'bool'}
                  {@const boolVal = Boolean(getVarValue(v))}
                  <div data-state-id={v.id} class="flex items-start gap-2.5 px-1 py-3 cursor-context-menu">
                    <Icon class="mt-1 h-4 w-4 shrink-0 text-[var(--sidebar-accent)]" />
                    <div class="flex min-w-0 flex-1 items-center justify-between gap-2">
                      <span class="flex min-w-0 items-center gap-1.5 truncate text-[13px] font-semibold text-[var(--text-primary)]">
                        <span class="truncate">{displayName(v)}</span>
                        {#if hidden}
                          <span use:tooltip={{ text: t.hiddenFromPromptHint, position: 'top' }} class="shrink-0">
                            <EyeOff class="h-3 w-3 opacity-60" />
                          </span>
                        {/if}
                        {#if mute}
                          <span use:tooltip={{ text: t.noTemplateHint, position: 'top' }} class="shrink-0">
                            <AlertCircle class="h-3 w-3 text-[var(--warning)]" />
                          </span>
                        {/if}
                      </span>
                      <span class="flex shrink-0 items-center gap-2.5">
                        <span class="text-[11px] font-bold uppercase tracking-wider {boolVal ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}">{boolVal ? t.flagOn : t.flagOff}</span>
                        <span
                          role="img"
                          aria-label="{displayName(v)}: {boolVal ? t.flagOn : t.flagOff}"
                          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border {boolVal ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--glass-border)] bg-white/[0.03]'}"
                        >
                          <span class="block h-2.5 w-2.5 rounded-full {boolVal ? 'bg-[var(--accent)]' : 'bg-white/30'}"></span>
                        </span>
                      </span>
                    </div>
                  </div>
                {:else if kind === 'collection'}
                  {@const items = (Array.isArray(getVarValue(v)) ? getVarValue(v) : []) as any[]}
                  {@const labels = items.map((it) => (typeof it === 'string' ? it : String(it?.name ?? ''))).map((s) => s.trim()).filter(Boolean)}
                  <div data-state-id={v.id} class="flex items-start gap-2.5 px-1 py-3 cursor-context-menu">
                    <Icon class="mt-1 h-4 w-4 shrink-0 text-[var(--sidebar-accent)]" />
                    <div class="min-w-0 flex-1">
                      <div class="flex items-baseline justify-between gap-2">
                        <span class="flex min-w-0 items-center gap-1.5 truncate text-[13px] font-semibold text-[var(--text-primary)]">
                          <span class="truncate">{displayName(v)}</span>
                          {#if hidden}
                            <span use:tooltip={{ text: t.hiddenFromPromptHint, position: 'top' }} class="shrink-0">
                              <EyeOff class="h-3 w-3 opacity-60" />
                            </span>
                          {/if}
                          {#if mute}
                            <span use:tooltip={{ text: t.noTemplateHint, position: 'top' }} class="shrink-0">
                              <AlertCircle class="h-3 w-3 text-[var(--warning)]" />
                            </span>
                          {/if}
                        </span>
                        <span class="flex shrink-0 items-center gap-1">
                          <span class="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">({labels.length})</span>
                          <button
                            type="button"
                            onclick={() => dialogStore.openModal('inventory')}
                            class="cursor-pointer rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-white/10 hover:text-[var(--text-primary)]"
                            title={t.openInventoryWindow}
                            aria-label={t.openInventoryWindow}
                          >
                            <ArrowUpRight class="h-3.5 w-3.5" />
                          </button>
                        </span>
                      </div>
                      <div class="mt-1 flex min-h-[18px] flex-col gap-[3px]">
                        {#if labels.length === 0}
                          <span class="text-[11px] italic text-[var(--text-muted)]">{t.inventoryEmpty}</span>
                        {:else}
                          {#each labels.slice(0, 3) as label, i}
                            <div class="flex items-baseline gap-2">
                              <span class="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{toRoman(i + 1)}.</span>
                              <span class="truncate text-xs text-[var(--text-secondary)]">{label}</span>
                            </div>
                          {/each}
                          {#if labels.length > 3}
                            <span class="pl-7 text-[11px] text-[var(--text-muted)]">{t.moreEntries.replace('{count}', String(labels.length - 3))}</span>
                          {/if}
                        {/if}
                      </div>
                    </div>
                  </div>
                {:else}
                  {@const strVal = String(getVarValue(v) ?? '')}
                  <div data-state-id={v.id} class="flex items-start gap-2.5 px-1 py-3 cursor-context-menu">
                    <Icon class="mt-1 h-4 w-4 shrink-0 text-[var(--sidebar-accent)]" />
                    <div class="min-w-0 flex-1">
                      <div class="flex items-baseline justify-between gap-2">
                        <span class="flex min-w-0 items-center gap-1.5 truncate text-[13px] font-semibold text-[var(--text-primary)]">
                          <span class="truncate">{displayName(v)}</span>
                          {#if hidden}
                            <span use:tooltip={{ text: t.hiddenFromPromptHint, position: 'top' }} class="shrink-0">
                              <EyeOff class="h-3 w-3 opacity-60" />
                            </span>
                          {/if}
                          {#if mute}
                            <span use:tooltip={{ text: t.noTemplateHint, position: 'top' }} class="shrink-0">
                              <AlertCircle class="h-3 w-3 text-[var(--warning)]" />
                            </span>
                          {/if}
                        </span>
                      </div>
                      <div class="mt-1 border-l-2 border-[var(--accent-soft)] pl-2" title={strVal}>
                        <span class="block truncate text-xs italic leading-relaxed text-[var(--text-secondary)]">{strVal || '—'}</span>
                      </div>
                    </div>
                  </div>
                {/if}
              {/each}
            </div>
          {/if}
        </section>
      {/each}
      <div class="flex flex-col gap-2 px-1">
        <div class="flex items-center gap-2" aria-hidden="true">
          <span class="h-px flex-1 bg-white/[0.08]"></span>
          <span class="block h-1 w-1 rotate-45 bg-white/25"></span>
          <span class="h-px flex-1 bg-white/[0.08]"></span>
        </div>
        {#if hasCollections}
          <button
            type="button"
            onclick={() => dialogStore.openModal('inventory')}
            class="flex cursor-pointer items-center gap-1.5 self-start text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
          >
            <Backpack class="h-3.5 w-3.5" />
            <span>{t.openInventoryWindow}</span>
          </button>
        {/if}
        <div class="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
          <History class="h-3 w-3 shrink-0" />
          <span>{t.historyHint}</span>
        </div>
      </div>
    {/if}
  </div>
</div>

<style>
  .state-action, .state-icon { display:flex; align-items:center; gap:.75rem; cursor:pointer; padding:.4rem; border-radius:var(--ui-radius-sm); transition:background .15s }
  .state-action { width:100%; padding:.65rem .75rem }
  .state-action:disabled { opacity:.45; cursor:default }
  .state-action:enabled:hover, .state-icon:hover { background:var(--accent-soft) }
  .state-menu {
    opacity: 0;
    transform: scale(.95);
    transition: opacity 180ms cubic-bezier(.33,1,.68,1), transform 200ms cubic-bezier(.33,1,.68,1),
      display 200ms allow-discrete, overlay 200ms allow-discrete;
  }
  .state-menu[open] { opacity: 1; transform: scale(1) }
  .state-menu:not([open]) { pointer-events: none }
  @starting-style {
    .state-menu[open] { opacity: 0; transform: scale(.95) }
  }
  @media (prefers-reduced-motion: reduce) {
    .state-menu { transition: none }
  }
</style>
