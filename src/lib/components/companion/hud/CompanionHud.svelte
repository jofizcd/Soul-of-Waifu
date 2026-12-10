<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Activity, AudioLines, Brain, Eye, EyeOff, GripVertical, List, Mic, MicOff, Moon, Pin, PinOff, Radio, ScanLine, Star, Timer, X } from 'lucide-svelte';
  import { companionStore } from '../../../stores/companion.svelte';
  import type { ThoughtEntry } from '../../../stores/companion-scratchpad.svelte';
  import { companionHudCopy } from '../../../i18n/companion-hud';
  import { activityEntries, decisionExplanation, focusExplanation, noteText, topicLabel } from './hud-presentation';
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruCompanion, enCompanion } from '../../../i18n/companion';
  const t = $derived(i18n.pick(ruCompanion, enCompanion));
  const copy = $derived(companionHudCopy[i18n.localeCode]);
  export type HudTab = 'state' | 'thoughts' | 'events' | 'trace';
  let {
    tab = $bindable<HudTab>('state'),
    rootEl = $bindable<HTMLElement | null>(null),
    pinned = false,
    speaking = false,
    screenEnabled = false,
    focusLabel = '',
    onTogglePin,
    onInteract,
    onMove,
    onClose,
  }: {
    tab?: HudTab;
    rootEl?: HTMLElement | null;
    pinned?: boolean;
    speaking?: boolean;
    screenEnabled?: boolean;
    focusLabel?: string;
    onTogglePin?: () => void;
    onInteract?: () => void;
    onMove?: () => void;
    onClose: () => void;
  } = $props();
  const thoughts = $derived(companionStore.thoughts.slice().reverse());
  const pinnedThoughts = $derived(thoughts.filter((entry) => entry.pinned));
  const recentThoughts = $derived(thoughts.filter((entry) => !entry.pinned));
  const events = $derived(tab === 'events' ? activityEntries(companionStore.eventHistory(), copy) : []);
  let now = $state(Date.now());
  $effect(() => {
    const clock = setInterval(() => { now = Date.now(); }, 1000);
    return () => clearInterval(clock);
  });
  const timeFormatter = $derived(new Intl.DateTimeFormat(i18n.localeTag, { hour: '2-digit', minute: '2-digit' }));
  const dateFormatter = $derived(new Intl.DateTimeFormat(i18n.localeTag, { day: 'numeric', month: 'long' }));
  const clockTime = (ts: number) => timeFormatter.format(ts);
  const eventDate = (ts: number) => dateFormatter.format(ts);

  const minutesToSleep = $derived.by(() => {
    if (companionStore.isSleeping) return 0;
    const energyMin = Math.max(0, Math.round((companionStore.energy - 0.05) / 0.008));
    let idleMin = energyMin;
    try {
      const afterMin = Number(companionStore.loadPetPrefs().sleepAfterMin) || 15;
      const idle = (now - companionStore.lastUserInteraction) / 60_000;
      idleMin = Math.max(0, Math.round(afterMin - idle));
    } catch {}
    return Math.min(energyMin, idleMin);
  });
  const sleepLine = $derived(companionStore.isSleeping ? t.view.sleepingState
    : minutesToSleep < 1 ? copy.soon : copy.approx.replace('{n}', String(minutesToSleep)));
  const tone = $derived(companionStore.affectValence > 0.1 ? copy.positive
    : companionStore.affectValence < -0.1 ? copy.negative : copy.neutral);
  const activation = $derived(companionStore.affectArousal > 0.3 ? copy.high
    : companionStore.affectArousal < -0.3 ? copy.low : copy.moderate);
  const origins = $derived({
    tool: copy.noteTool, reaction: copy.noteReaction, decision: copy.noteDecision,
    user: copy.noteUser, inner_thought: copy.noteInner,
  });
  const tabs = $derived([
    { id: 'state', label: t.overlay.hudTabState, icon: Activity },
    { id: 'thoughts', label: t.overlay.hudTabThoughts, icon: Brain },
    { id: 'events', label: t.overlay.hudTabEvents, icon: List },
    { id: 'trace', label: copy.why, icon: ScanLine },
  ] as const);
  const trace = $derived(companionStore.decisionTrace);
  const decision = $derived(trace ? decisionExplanation(copy, trace) : undefined);
  const sense = $derived(tab === 'state' || tab === 'trace' ? companionStore.senseDiagnostics(now) : undefined);
  const focus = $derived(focusExplanation(copy, sense?.focus));
  const capability = $derived(sense?.capabilities);
  const screenSharing = $derived({
    available: copy.available, disabled: copy.blocked, remote_denied: copy.localOnly,
    model_unsupported: copy.modelNoImage, capture_failed: copy.captureFailed, unknown: copy.unknown,
  });
  const capture = $derived({ available: copy.available, disabled: copy.blocked, failed: copy.captureFailed, unknown: copy.unknown });
  const images = $derived({ supported: copy.available, unsupported: copy.modelNoImage, unknown: copy.unknown });
  const activityIcon = { context: ScanLine, action: Activity, schedule: Timer, conversation: AudioLines };

  const status = $derived(
    companionStore.isSleeping ? { label: t.view.sleepingBadge, icon: Moon, kind: 'rest' }
      : speaking ? { label: t.overlay.hudSpeaking, icon: AudioLines, kind: 'busy' }
      : companionStore.thinking ? { label: t.overlay.thinkingLabel, icon: Brain, kind: 'busy' }
      : focusLabel ? { label: focusLabel, icon: Timer, kind: 'busy' }
      : { label: t.overlay.hudReady, icon: Radio, kind: 'ready' },
  );

  let pos = $state<{ x: number; y: number } | null>(null);
  let panelHeight = $state(0);
  let dragging = $state(false);
  let dragOffset = { x: 0, y: 0 };
  function onHeaderDown(e: MouseEvent) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    e.preventDefault();
    dragging = true;
    const rect = rootEl?.getBoundingClientRect();
    dragOffset = {
      x: e.clientX - (rect?.left ?? e.clientX),
      y: e.clientY - (rect?.top ?? e.clientY),
    };
    onInteract?.();
    window.addEventListener('mousemove', onHeaderMove);
    window.addEventListener('mouseup', onHeaderUp, { once: true });
  }
  function onHeaderMove(e: MouseEvent) {
    if (!dragging) return;
    const w = rootEl?.offsetWidth || 336;
    const h = rootEl?.offsetHeight || 32;
    pos = {
      x: Math.min(Math.max(0, e.clientX - dragOffset.x), Math.max(0, window.innerWidth - w)),
      y: Math.min(Math.max(0, e.clientY - dragOffset.y), Math.max(0, window.innerHeight - h)),
    };
  }
  function onHeaderUp() {
    dragging = false;
    window.removeEventListener('mousemove', onHeaderMove);
    onMove?.();
  }


  onDestroy(() => {
    window.removeEventListener('mousemove', onHeaderMove);
    window.removeEventListener('mouseup', onHeaderUp);
  });
  $effect(() => {
    if (!pos) return;
    const frame = requestAnimationFrame(() => onMove?.());
    return () => cancelAnimationFrame(frame);
  });
  let scroll: HTMLElement;
  function switchTab(id: HudTab) {
    tab = id;
    if (scroll) scroll.scrollTop = 0;
    onInteract?.();
  }
</script>

{#snippet detailRow(label: string, value: string)}
  <div class="hud-detail-row"><dt>{label}</dt><dd>{value}</dd></div>
{/snippet}

{#snippet contextCard()}
  <section class="hud-context">
    <h3>{copy.current}</h3>
    <p class="hud-lead">{focus.title}</p>
    <p>{focus.detail}</p>
    {#if focus.app}<p class="hud-app"><ScanLine size={14} />{focus.app}</p>{/if}
  </section>
{/snippet}

{#snippet noteList(entries: ThoughtEntry[])}
  <ul class="hud-note-list">
    {#each entries as entry (entry.id)}
      <li class="hud-note">
        <div class="hud-note-top">
          <span>{origins[entry.origin] ?? copy.noteInner}</span>
          <time datetime={new Date(entry.ts).toISOString()}>{eventDate(entry.ts)} · {clockTime(entry.ts)}</time>
          <button type="button" class="hud-icon-button" aria-pressed={entry.pinned === true} aria-label={entry.pinned ? t.overlay.thoughtUnpin : t.overlay.thoughtPin}
            title={entry.pinned ? t.overlay.thoughtUnpin : t.overlay.thoughtPin} onclick={() => companionStore.pinThought(entry.id, !entry.pinned)}>
            <Star size={14} fill={entry.pinned ? 'currentColor' : 'none'} />
          </button>
          <button type="button" class="hud-icon-button" aria-label={t.overlay.thoughtDelete} title={t.overlay.thoughtDelete}
            onclick={() => companionStore.removeThought(entry.id)}><X size={14} /></button>
        </div>
        <p>{noteText(copy, entry)}</p>
      </li>
    {/each}
  </ul>
{/snippet}

<div
  bind:this={rootEl}
  bind:offsetHeight={panelHeight}
  class="hud-root"
  class:dragging
  style:--hud-left={pos ? pos.x + 'px' : undefined}
  style:--hud-top={pos ? pos.y + 'px' : undefined}
  style:--hud-height={panelHeight + 'px'}
  class:positioned={pos !== null}
  role="region"
  aria-label={t.overlay.hudTitle}
>
  <div class="hud-shell">
    <div class="hud-header" role="toolbar" tabindex="-1" aria-label={t.overlay.hudTitle} onmousedown={onHeaderDown}>
      <GripVertical size={14} class="shrink-0 text-zinc-500" aria-hidden="true" />
      <h2>{t.overlay.hudTitle}</h2>
      <span class="hud-status-label" title={status.label}>
        <status.icon size={14} />{status.label}
      </span>
      {#if onTogglePin}
        <button
          type="button"
          class="hud-icon-button"
          onclick={onTogglePin}
          aria-pressed={pinned}
          title={pinned ? t.overlay.hudUnpin : t.overlay.hudPin}
          aria-label={pinned ? t.overlay.hudUnpin : t.overlay.hudPin}
        >
          {#if pinned}<PinOff size={14} />{:else}<Pin size={14} />{/if}
        </button>
      {/if}
      <button type="button" class="hud-icon-button" onclick={onClose} title={t.overlay.closeModalTooltip} aria-label={t.overlay.closeModalTooltip}>
        <X size={15} />
      </button>
    </div>

    <div class="hud-details">
      <div class="hud-tabs" role="group" aria-label={t.overlay.hudTitle}>
        {#each tabs as item (item.id)}
          <button type="button" aria-pressed={tab === item.id} onclick={() => switchTab(item.id)}>
            <item.icon size={15} />
            <span>{item.label}</span>
          </button>
        {/each}
      </div>
      <div class="hud-scroll sow-scroll" bind:this={scroll}>
        {#if tab === 'state'}
          {@render contextCard()}
          <dl class="hud-card hud-status-grid">
            {#if companionStore.sessionChatLabel}
              {@render detailRow(copy.chat, companionStore.sessionChatLabel === 'default' ? copy.defaultChat : companionStore.sessionChatLabel)}
            {/if}
            {@render detailRow(copy.mood, copy.moods[companionStore.mood] ?? copy.unknown)}
            {@render detailRow(copy.sleep, sleepLine)}
            <div class="hud-detail-row">
              <dt>{copy.energy}</dt>
              <dd class="hud-energy">
                <meter min="0" max="1" value={companionStore.energy} aria-label={copy.energy}></meter>
                <span>{Math.round(companionStore.energy * 100)}%</span>
              </dd>
            </div>
            {@render detailRow(copy.tone, tone)}
            {@render detailRow(copy.activation, activation)}
          </dl>
          <div class="hud-sensors">
            <span>{#if screenEnabled}<Eye size={14} />{:else}<EyeOff size={14} />{/if}{copy.screen} · {screenEnabled ? copy.on : copy.off}</span>
            <span>{#if companionStore.voiceOn}<Mic size={14} />{:else}<MicOff size={14} />{/if}{copy.mic} · {companionStore.voiceOn ? copy.on : copy.off}</span>
          </div>
        {:else if tab === 'trace' && sense}
          <section class="hud-context">
            <h3>{copy.initiative}</h3>
            <p class="hud-lead">{copy.reason[sense.initiative.reason as keyof typeof copy.reason] ?? copy.unknown}</p>
            {#if sense.candidate}<p>{copy.candidate[sense.candidate.reason]}</p>{/if}
          </section>
          <section class="hud-card">
            <h3>{copy.lastDecision}</h3>
            {#if trace && decision}
              <p class="hud-lead">{decision.title} <time datetime={new Date(trace.ts).toISOString()}>{clockTime(trace.ts)}</time></p>
              {#if decision.trigger}<p>{decision.trigger}</p>{/if}
              {#if decision.reason}<p>{decision.reason}</p>{/if}
              {#if decision.topic}<dl>{@render detailRow(copy.topic, decision.topic)}</dl>{/if}
            {:else}
              <p>{copy.noTrace}</p>
            {/if}
          </section>
          {@render contextCard()}
          {#if sense.focus && (sense.focus.status === 'active' || sense.focus.status === 'resolved')}
            <dl class="hud-card hud-evidence">
              {#if sense.focus.sources.length}
                {@render detailRow(copy.source, sense.focus.sources.map((source) => copy.sources[source]).join(' · '))}
              {/if}
              {@render detailRow(copy.updated, clockTime(sense.focus.confirmedAt))}
            </dl>
          {/if}
          <section class="hud-card">
            <h3>{copy.next}</h3>
            {#if sense.expectation}
              {@const expectation = sense.expectation}
              <p class="hud-lead">{expectation.outcome === 'failure' ? copy.failedResult : copy.expectedStatus[expectation.status]}</p>
              <p>{copy.expectations[expectation.expected]}</p>
              <p>{copy.expectedSource[expectation.source]}</p>
              <dl class="hud-status-grid">
                {@render detailRow(copy.expectationTopic, topicLabel(copy, expectation.topic))}
                {#if expectation.status === 'pending'}
                  {@render detailRow(copy.deadline, clockTime(expectation.expiresAt))}
                {/if}
                {#if expectation.resultSource}
                  {@render detailRow(copy.resultSource, copy.sources[expectation.resultSource])}
                {/if}
              </dl>
              {#if expectation.outcome === 'success'}<p>{copy.outcomeOK}</p>{/if}
            {:else}
              <p>{copy.noExpectation}</p>
            {/if}
          </section>
          <section class="hud-card">
            <h3>{copy.options}</h3>
            {#if capability}
              <dl class="hud-status-grid">
                {@render detailRow(copy.snapshot, capture[capability.screenCapture])}
                {@render detailRow(copy.sendImage, screenSharing[capability.screenShare])}
                {@render detailRow(copy.imageModel, images[capability.imageInput])}
                {@render detailRow(copy.memory, capability.memory ? copy.on : copy.off)}
              </dl>
            {:else}
              <p>{copy.unknown}</p>
            {/if}
          </section>
        {:else if tab === 'thoughts'}
          <div class="hud-section-head">
            <h3>{copy.workingNotes}</h3>
            {#if recentThoughts.length}
              <button type="button" class="hud-text-button" onclick={() => companionStore.clearThoughts()}>{copy.clearNotes}</button>
            {/if}
          </div>
          {#if pinnedThoughts.length}
            <section class="hud-card"><h3>{copy.saved}</h3>{@render noteList(pinnedThoughts)}</section>
          {/if}
          {#if recentThoughts.length}
            <section class="hud-card"><h3>{copy.recent}</h3>{@render noteList(recentThoughts)}</section>
          {/if}
          {#if !thoughts.length}<p class="hud-empty">{copy.emptyNotes}</p>{/if}
        {:else if tab === 'events'}
          <div class="hud-section-head"><h3>{copy.activity}</h3></div>
          {#if events.length}
            <ol class="hud-timeline">
              {#each events as event, index}
                {#if index === 0 || eventDate(events[index - 1].ts) !== eventDate(event.ts)}
                  <li class="hud-date">{eventDate(event.ts)}</li>
                {/if}
                {@const Icon = activityIcon[event.tone]}
                <li class="hud-event">
                  <span class="hud-event-icon" data-tone={event.tone}><Icon size={15} /></span>
                  <div>
                    <p class="hud-lead">{event.title}{#if event.count > 1} <span class="hud-count">×{event.count}</span>{/if}</p>
                    {#if event.detail}<p>{event.detail}</p>{/if}
                  </div>
                  <time datetime={new Date(event.ts).toISOString()}>{clockTime(event.ts)}</time>
                </li>
              {/each}
            </ol>
          {:else}
            <p class="hud-empty">{copy.emptyActivity}</p>
          {/if}
        {/if}
      </div>
    </div>
  </div>
</div>

<style>
  .hud-root {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 25;
    width: min(390px, calc(100vw - 16px));
    user-select: none;
  }
  .hud-root.positioned {
    right: auto;
    left: clamp(0px, var(--hud-left), max(8px, 100vw - 398px));
    top: clamp(0px, var(--hud-top), max(0px, 100dvh - var(--hud-height)));
  }
  .hud-shell {
    overflow: hidden;
    border: 1px solid #444;
    border-radius: 10px;
    background: #1c1c1c;
    color: #eee;
    box-shadow: 0 3px 8px #0005;
  }
  .hud-header, .hud-tabs {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 4px 7px;
    border-bottom: 1px solid #353535;
  }
  .hud-header { background: #242424; cursor: grab; }
  .dragging .hud-header { cursor: grabbing; }
  .hud-header h2 { min-width: 0; flex: 1; font-size: 12px; font-weight: 650; }
  .hud-status-label, .hud-icon-button, .hud-tabs button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 26px;
    padding: 3px 6px;
    border-radius: 5px;
    font-size: 11px;
  }
  .hud-status-label { color: #bdbdbd; }
  .hud-icon-button, .hud-tabs button {
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease;
  }
  .hud-icon-button:hover, .hud-icon-button[aria-pressed='true'],
  .hud-tabs button:hover, .hud-tabs button[aria-pressed='true'] { background: #383838; color: #fff; }
  .hud-tabs {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .hud-tabs button {
    min-width: 0;
    justify-content: center;
    padding-inline: 3px;
    color: #bdbdbd;
    overflow-wrap: anywhere;
  }
  .hud-tabs button :global(svg) { flex-shrink: 0; }
  .hud-tabs button span { white-space: nowrap; }
  .hud-tabs button { overflow: hidden; }
  .hud-scroll {
    max-height: min(370px, calc(100dvh - 100px));
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 9px;
    font-size: 12px;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  .hud-card, .hud-context {
    padding: 9px 10px;
    margin-bottom: 6px;
  }
  .hud-card { border-bottom: 1px solid #373737; }
  .hud-context {
    border: 1px solid #424242;
    border-radius: 9px;
    background: #262626;
  }
  .hud-scroll h3 { font-weight: 650; color: #cecece; font-size: 11px; }
  .hud-scroll p { color: #bfbfbf; }
  .hud-scroll .hud-lead { color: #f0f0f0; font-size: 13px; font-weight: 600; }
  .hud-card > * + *, .hud-context > * + * { margin-top: 5px; }
  .hud-app, .hud-sensors span { display: flex; align-items: center; gap: 5px; }
  .hud-app :global(svg), .hud-sensors :global(svg) { flex-shrink: 0; }
  .hud-app { color: #d3d3d3; }
  .hud-sensors { display: grid; gap: 4px; padding: 2px 10px 6px; color: #c9c9c9; font-size: 11px; }
  .hud-status-grid, .hud-evidence { display: grid; gap: 4px; }
  .hud-detail-row { display: grid; grid-template-columns: minmax(0, 42%) minmax(0, 1fr); gap: 8px; align-items: baseline; }
  .hud-detail-row dt { color: #bcbcbc; }
  .hud-detail-row dd { color: #eee; }
  .hud-energy { display: flex; align-items: center; gap: 8px; font-variant-numeric: tabular-nums; }
  .hud-energy meter { min-width: 0; flex: 1; height: 7px; }
  .hud-energy > span { flex-shrink: 0; white-space: nowrap; }
  .hud-energy meter::-webkit-meter-bar { background: #414141; border: 0; border-radius: 4px; }
  .hud-energy meter::-webkit-meter-optimum-value { background: #a7c7bc; border-radius: 4px; }
  .hud-section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 3px 4px; }
  .hud-text-button {
    cursor: pointer; border-radius: 5px; padding: 3px 6px; font-size: 11px;
    color: #d6d6d6; transition: background-color 140ms ease;
  }
  .hud-text-button:hover { background: #383838; }
  .hud-empty { padding: 12px 4px; }
  .hud-note { padding: 6px 0; }
  .hud-note + .hud-note { border-top: 1px solid #373737; }
  .hud-note-top { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; color: #bdbdbd; font-size: 11px; }
  .hud-note-top time { margin-left: auto; }
  .hud-note > p { padding: 4px 0; color: #e5e5e5; }
  .hud-date { padding: 6px; color: #bdbdbd; font-size: 11px; }
  .hud-event { display: grid; grid-template-columns: 25px minmax(0, 1fr) auto; align-items: start; gap: 7px; padding: 7px 4px; }
  .hud-event + .hud-event { border-top: 1px solid #343434; }
  .hud-event-icon { display: grid; place-items: center; width: 25px; height: 25px; border-radius: 7px; background: #333; color: #ccc; }
  .hud-event-icon[data-tone='schedule'] { color: #e0c498; }
  .hud-event-icon[data-tone='action'] { color: #a7c7bc; }
  .hud-scroll time, .hud-count { color: #bfbfbf; font-size: 11px; font-weight: 400; font-variant-numeric: tabular-nums; }
  .hud-count { display: inline-block; margin-left: 3px; border-radius: 4px; background: #363636; padding: 0 4px; }
  .hud-root :focus-visible { outline: 2px solid #ddd; outline-offset: -2px; }
  @media (max-width: 340px) {
    .hud-tabs button :global(svg) { display: none; }
    .hud-status-label { max-width: 90px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .hud-icon-button, .hud-tabs button, .hud-text-button { transition: none; }
  }
</style>
