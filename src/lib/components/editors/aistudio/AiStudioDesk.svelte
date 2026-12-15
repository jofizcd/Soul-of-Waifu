<script lang="ts">
  import {
    ArrowLeft,
    ArrowRight,
    ArrowUpRight,
    BookOpen,
    Dices,
    Trash2,
    Upload,
    UserRound,
  } from 'lucide-svelte';
  import { i18n } from '../../../i18n/translations.svelte';
  import { ruAiStudio, enAiStudio } from '../../../i18n/ai_studio';
  import { ruAiStudioFolio, enAiStudioFolio } from '../../../i18n/ai_studio_folio';
  import { aiStudioStore } from '../../../aistudio/store.svelte';
  import { applyStudioStarter, STUDIO_STARTERS, type StudioStarterId } from '../../../aistudio/starters';
  import { stageStore } from '../../../stores/stage.svelte';
  import { charactersStore } from '../../../stores/characters.svelte';
  import { libraryDraft, parseStudioFileBytes, parseStudioImport } from '../../../aistudio/actions';
  import type { StudioKind } from '../../../aistudio/types';
  import { settingsStore } from '../../../stores/settings.svelte';
  import { sow_toast } from '../../../stores/toast.svelte';
  import { onMount } from 'svelte';
  import { dialogStore } from '../../../stores/dialog.svelte';
  import SowSelect from '../../ui/SowSelect.svelte';
  import { importSoulStage, isTauri } from '../../../ipc';
  import {
    fileNameFromPath,
    readFileBytesFromPath,
  } from '../../../utils/file-content';
  import { pickFile } from '../../../utils/fileDialog';
  import { tooltip } from '../../../utils/tooltip';

  let { onBack }: { onBack?: () => void } = $props();
  const t = $derived(i18n.pick(ruAiStudio, enAiStudio));
  const tf = $derived(i18n.pick(ruAiStudioFolio, enAiStudioFolio));
  const globalProvider = $derived(
    String((settingsStore as any)?.apiProviders?.activeProvider || 'Local LLM'),
  );

  let creating = $state(false);
  let importing = $state(false);
  let dragActive = $state(false);
  let importInput = $state<HTMLInputElement | null>(null);

  interface KindCard {
    kind: StudioKind;
    title: string;
    description: string;
    icon: typeof UserRound;
    index: string;
  }

  const kinds: KindCard[] = $derived([
    {
      kind: 'character',
      title: t.modes.character,
      description: t.modes.characterHint,
      icon: UserRound,
      index: '01',
    },
    {
      kind: 'lorebook',
      title: t.modes.lorebook,
      description: t.modes.lorebookHint,
      icon: BookOpen,
      index: '02',
    },
    {
      kind: 'stage',
      title: t.modes.stage,
      description: t.modes.stageHint,
      icon: Dices,
      index: '03',
    },
  ]);

  function draftTitle(title: string): string {
    return title.trim() || tf.desk.untitled;
  }

  function formatDate(value: string): string {
    try {
      return new Date(value).toLocaleDateString(i18n.localeCode === 'ru' ? 'ru-RU' : 'en-US', {
        day: 'numeric',
        month: 'short',
      });
    } catch {
      return '';
    }
  }

  function blueprintTitle(id: StudioStarterId): string {
    if (id === 'slow_burn') return tf.blueprint.slowBurnTitle;
    if (id === 'grimdark') return tf.blueprint.grimdarkTitle;
    return tf.blueprint.intrigueTitle;
  }

  function blueprintDescription(id: StudioStarterId): string {
    if (id === 'slow_burn') return tf.blueprint.slowBurnDescription;
    if (id === 'grimdark') return tf.blueprint.grimdarkDescription;
    return tf.blueprint.intrigueDescription;
  }

  async function start(kind: StudioKind, starter?: StudioStarterId, title = ''): Promise<void> {
    if (busy) return;
    creating = true;
    try {
      const draft = await aiStudioStore.create(kind, globalProvider);
      const active = aiStudioStore.active ?? draft;
      if (starter) {
        applyStudioStarter(active, starter, title);
        aiStudioStore.touch();
        await aiStudioStore.flush();
      }
    } finally {
      creating = false;
    }
  }

  async function open(id: string): Promise<void> {
    await aiStudioStore.open(id);
  }

  const library = $derived({
    character: charactersStore.characters.map(c => ({ key: c.name, title: c.name })),
    lorebook: Object.keys(settingsStore.userData?.lorebooks ?? {}).map(key => ({ key, title: key })),
    stage: Object.values(stageStore.scenes).map(s => ({ key: s.id, title: s.title })),
  });
  const libraryOptions = $derived(kinds.flatMap(group => library[group.kind].map(item => ({
    label: item.title,
    sublabel: group.title,
    value: JSON.stringify([group.kind, item.key]),
  }))));
  let librarySelection = $state('');
  let removing = $state(false);
  let disposed = false;
  const busy = $derived(creating || importing || removing);
  type Imported = NonNullable<ReturnType<typeof parseStudioFileBytes>>;

  async function removeDrafts(id?: string) {
    if (busy) return;
    const rows = aiStudioStore.summaries.filter(row => !id || row.id === id);
    if (!rows.length) return;
    const action = id ? tf.desk.removeDraft : tf.desk.clearDrafts;
    removing = true;
    try {
      const confirmed = await dialogStore.confirm(
        action,
        id ? tf.desk.deleteOne.replace('{name}', () => draftTitle(rows[0].title))
          : tf.desk.deleteAll.replace('{count}', String(rows.length)),
        action, t.toasts.replaceDraftCancel, true,
      );
      if (confirmed && !disposed) await aiStudioStore.removeDrafts(rows.map(row => row.id));
    } catch {
      sow_toast(tf.desk.deleteFailed, t.title, 'error');
    } finally {
      removing = false;
    }
  }

  async function runImport(load: () => Promise<Imported[]>) {
    if (busy || disposed) return;
    importing = true;
    try {
      const items = await load();
      if (!items.length || disposed) return;
      await aiStudioStore.importDrafts(items, globalProvider);
      const message = items.length > 1
        ? tf.desk.importMany.replace('{count}', String(items.length))
        : tf.desk.imported.replace('{name}', () => aiStudioStore.active?.title || tf.desk.untitled);
      sow_toast(message, t.title, 'success', 3000);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      sow_toast(tf.desk.importError.replace('{error}', () => message), t.title, 'error', 4500);
    } finally {
      importing = false;
      librarySelection = '';
    }
  }

  function openLibraryItem(value: string) {
    void runImport(async () => {
      const [kind, key] = JSON.parse(value) as [StudioKind, string];
      const parsed = await libraryDraft(kind, key);
      if (!parsed) throw new Error(key);
      return [parsed];
    });
  }

  async function readImport(source: File | string): Promise<Imported> {
    const name = typeof source === 'string' ? fileNameFromPath(source) : source.name;
    const limit = 32 * 1024 * 1024;
    if (!/\.(?:png|json|soul_stage)$/i.test(name)) throw new Error(name);
    if (typeof source === 'string' && /\.soul_stage$/i.test(name)) {
      const { scene } = await importSoulStage(source);
      const parsed = parseStudioImport(JSON.stringify(scene), 'stage');
      if (!parsed) throw new Error(name);
      return parsed;
    }
    if (typeof source !== 'string' && source.size > limit) throw new Error(name);
    let bytes = typeof source === 'string'
      ? await readFileBytesFromPath(source, limit)
      : new Uint8Array(await source.arrayBuffer());
    if (/\.soul_stage$/i.test(name) && bytes[0] === 80 && bytes[1] === 75) {
      const { unzipSync } = await import('three/examples/jsm/libs/fflate.module.js');
      const files = unzipSync(bytes, {
        filter: file => file.name === 'scene.json' && file.originalSize <= limit,
      });
      if (!files['scene.json']) throw new Error(name);
      bytes = files['scene.json'];
    }
    const parsed = parseStudioFileBytes(bytes, /\.soul_stage$/i.test(name) ? 'stage' : null, name);
    if (!parsed) throw new Error(name);
    return parsed;
  }

  async function readImports(files: (File | string)[]) {
    const items: Imported[] = [];
    for (const file of files) {
      if (disposed) break;
      try {
        items.push(await readImport(file));
      } catch {
        const name = typeof file === 'string' ? fileNameFromPath(file) : file.name;
        sow_toast(tf.desk.importError.replace('{error}', () => name), t.title, 'error', 4500);
      }
    }
    return items;
  }

  function triggerImport() {
    if (busy) return;
    if (isTauri()) {
      void runImport(async () => {
        const path = await pickFile({
          title: tf.desk.importAction,
          filters: [{ name: tf.desk.importTitle, extensions: ['json', 'soul_stage', 'png'] }],
        });
        return path ? readImports([path]) : [];
      });
    } else if (importInput) {
      importInput.value = '';
      importInput.click();
    }
  }

  function importFile(event: Event) {
    const files = Array.from((event.currentTarget as HTMLInputElement).files ?? []);
    void runImport(() => readImports(files));
  }

  function handleDragOver(event: DragEvent) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
    dragActive = !busy;
  }

  function handleDragLeave(event: DragEvent) {
    if (!(event.relatedTarget instanceof Node) || !(event.currentTarget as HTMLElement).contains(event.relatedTarget)) dragActive = false;
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    dragActive = false;
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length) void runImport(() => readImports(files));
  }

  onMount(() => {
    let stop: (() => void) | undefined;
    if (isTauri()) {
      void import('@tauri-apps/api/webview').then(async ({ getCurrentWebview }) => {
        if (disposed) return;
        const unlisten = await getCurrentWebview().onDragDropEvent(({ payload }) => {
          if (disposed) return;
          dragActive = !busy && (payload.type === 'enter' || payload.type === 'over');
          if (payload.type === 'drop') void runImport(() => readImports(payload.paths));
        });
        if (disposed) unlisten();
        else stop = unlisten;
      }).catch(error => console.warn('RP AI Studio drag and drop unavailable', error));
    }
    return () => {
      disposed = true;
      stop?.();
    };
  });
</script>

<div class="rp-desk" role="region" aria-label={t.title}
  ondragover={handleDragOver} ondragleave={handleDragLeave} ondrop={handleDrop}>
  {#if dragActive}
    <div class="rp-drop-overlay"><span>{tf.desk.dropHere}</span></div>
  {/if}
  <header class="h-14 border-b border-[var(--glass-border)] bg-[var(--surface-glass)] backdrop-blur-xl px-4 flex items-center justify-between shrink-0 z-20 shadow-md gap-3">
    <div class="flex items-center gap-3 min-w-0">
      <button
        type="button"
        onclick={() => onBack?.()}
        class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/80 hover:text-white flex items-center gap-2 transition-all cursor-pointer shrink-0"
        use:tooltip={{ text: t.toolbar.backTooltip, position: 'bottom' }}
      >
        <ArrowLeft class="w-4 h-4 text-[var(--accent)]" />
        <span class="hidden sm:inline">{t.toolbar.back}</span>
      </button>
      <div class="h-5 w-px bg-white/10 hidden sm:block shrink-0"></div>
      <div class="min-w-0">
        <h1 class="text-sm font-bold tracking-tight text-white/95 truncate">{t.title}</h1>
        <p class="text-[11px] text-white/50 truncate hidden xl:block">{t.subtitle}</p>
      </div>
    </div>
  </header>

  <main class="rp-desk-scroll">
    <div class="rp-desk-shell">
      <section class="rp-desk-hero" aria-labelledby="rp-desk-make">
        <div class="rp-desk-hero-copy">
          <span class="rp-desk-kicker">{tf.desk.makeKicker}</span>
          <h2 id="rp-desk-make" class="rp-desk-title">{tf.desk.makeTitle}</h2>
          <p class="rp-desk-lede">{tf.desk.makeHint}</p>
        </div>

        <ol class="rp-desk-flow" aria-label={tf.desk.makeKicker}>
          <li class="rp-desk-flow-step">
            <span class="rp-desk-flow-num">01</span>
            <span>{tf.workspace.brief}</span>
          </li>
          <li class="rp-desk-flow-line" aria-hidden="true"></li>
          <li class="rp-desk-flow-step">
            <span class="rp-desk-flow-num">02</span>
            <span>{tf.workspace.draft}</span>
          </li>
          <li class="rp-desk-flow-line" aria-hidden="true"></li>
          <li class="rp-desk-flow-step">
            <span class="rp-desk-flow-num">03</span>
            <span>{tf.desk.flowLibrary}</span>
          </li>
        </ol>
      </section>

      <section class="rp-type-grid" aria-labelledby="rp-desk-make">
        {#each kinds as item (item.kind)}
          {@const Icon = item.icon}
          <button
            type="button"
            class="rp-type-card"
            disabled={busy}
            onclick={() => void start(item.kind)}
          >
            <span class="rp-type-card-top">
              <span class="rp-type-icon" aria-hidden="true">
                <Icon />
              </span>
              <span class="rp-type-index" aria-hidden="true">{item.index}</span>
            </span>

            <span class="rp-type-card-copy">
              <span class="rp-type-title">{item.title}</span>
              <span class="rp-type-description">{item.description}</span>
            </span>

            <span class="rp-type-card-foot">
              <span class="rp-type-flow-label">
                {tf.workspace.brief}
                <span class="rp-type-flow-sep" aria-hidden="true">·</span>
                {tf.workspace.draft}
              </span>
              <span class="rp-type-action">
                {tf.desk.start}
                <ArrowUpRight class="rp-type-arrow" />
              </span>
            </span>
          </button>
        {/each}
      </section>

      {#if aiStudioStore.error}
        <p class="rp-desk-error" role="alert">{aiStudioStore.error}</p>
      {/if}

      <section class="rp-panel rp-panel-continue" aria-labelledby="rp-desk-continue">
          <header class="rp-panel-head">
            <div>
              <h2 id="rp-desk-continue">{tf.desk.continueTitle}</h2>
              <p>{tf.desk.continueHint}</p>
            </div>
            {#if aiStudioStore.summaries.length}
              <button type="button" class="rp-remove rp-clear" disabled={busy} onclick={() => void removeDrafts()}>
                <Trash2 size={14} />{tf.desk.clearDrafts}
              </button>
            {/if}
          </header>

          {#if aiStudioStore.summaries.length === 0}
            <div class="rp-empty-state">
              <span class="rp-empty-index" aria-hidden="true">00</span>
              <p>{tf.desk.emptyDrafts}</p>
            </div>
          {:else}
            <div class="rp-draft-list">
              {#each aiStudioStore.summaries as draft (draft.id)}
                <div class="rp-draft-item">
                <button type="button" disabled={busy} class="rp-draft-row" onclick={() => void open(draft.id)}>
                  <span class="rp-draft-kind">{t.modes[draft.kind]}</span>
                  <span class="rp-draft-main">
                    <span class="rp-draft-title">{draftTitle(draft.title)}</span>
                    <span class="rp-draft-meta">
                      {formatDate(draft.updatedAt)}
                      <span aria-hidden="true"> · </span>
                      {tf.desk.progress.replace('{percent}', String(draft.progress))}
                    </span>
                  </span>
                  <span
                    class="rp-draft-bar"
                    role="progressbar"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-valuenow={draft.progress}
                    aria-label={tf.desk.progress.replace('{percent}', String(draft.progress))}
                  >
                    <span style:width="{draft.progress}%"></span>
                  </span>
                  <span class="rp-draft-open" aria-hidden="true">
                    <ArrowRight />
                  </span>
                </button>
                <button type="button" class="rp-remove" disabled={busy}
                  aria-label={tf.desk.removeDraft + ' · ' + draftTitle(draft.title)}
                  title={tf.desk.removeDraft} onclick={() => void removeDrafts(draft.id)}>
                  <Trash2 size={15} />
                </button>
                </div>
              {/each}
            </div>
          {/if}
      </section>

      <div class="rp-desk-lower">
        <section class="rp-panel" aria-labelledby="rp-desk-blueprints">
            <header class="rp-panel-head">
              <div>
                <h2 id="rp-desk-blueprints">{tf.desk.blueprintsTitle}</h2>
                <p>{tf.desk.blueprintsHint}</p>
              </div>
            </header>

            <div class="rp-starter-list">
              {#each STUDIO_STARTERS as starter (starter.id)}
                <button
                  type="button"
                  class="rp-starter-row"
                  disabled={busy}
                  onclick={() => void start(starter.kind, starter.id, blueprintTitle(starter.id))}
                >
                  <span class="rp-starter-head">
                    <span class="rp-starter-kind">{t.modes[starter.kind]}</span>
                    <ArrowUpRight />
                  </span>
                  <span class="rp-starter-title">{blueprintTitle(starter.id)}</span>
                  <span class="rp-starter-description">{blueprintDescription(starter.id)}</span>
                </button>
              {/each}
            </div>
          </section>

          <section
            class="rp-panel rp-import-panel"
            class:is-dragging={dragActive}
            aria-labelledby="rp-desk-import"
          >
            <header class="rp-panel-head">
              <div>
                <h2 id="rp-desk-import">{tf.desk.importTitle}</h2>
                <p>{tf.desk.importHint}</p>
              </div>
            </header>

            <SowSelect
              bind:value={librarySelection}
              options={libraryOptions}
              placeholder={tf.desk.libraryCopy}
              disabled={busy || libraryOptions.length === 0}
              searchable
              onchange={openLibraryItem}
            />
            <div class="rp-import-drop" class:is-active={dragActive}>
              <Upload />
              <span>{tf.desk.importDrop}</span>
            </div>

            <button
              type="button"
              class="rp-import-button"
              disabled={busy}
              onclick={() => void triggerImport()}
            >
              {tf.desk.importAction}
            </button>
            <input
              bind:this={importInput}
              type="file" multiple
              class="hidden"
              accept=".json,.soul_stage,.png,application/json,image/png"
              onchange={importFile}
            />
          </section>
      </div>
    </div>
  </main>
</div>

<style>
  .rp-drop-overlay {
    position: absolute;
    inset: 12px;
    z-index: 40;
    display: grid;
    place-items: center;
    border-radius: 14px;
    border: 2px dashed var(--accent);
    background: color-mix(in srgb, var(--bg-primary) 78%, transparent);
    pointer-events: none;
  }

  .rp-drop-overlay span {
    padding: 14px 22px;
    border-radius: 12px;
    background: var(--bg-primary);
    color: var(--accent-bright);
    font-weight: 600;
  }

  .rp-desk {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    background: var(--bg-primary);
    color: var(--text-primary);
  }

  .rp-desk-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    scrollbar-gutter: stable;
    background:
      linear-gradient(
        180deg,
        color-mix(in srgb, var(--surface-glass-hover) 12%, transparent),
        transparent 260px
      );
  }

  .rp-desk-shell {
    width: 100%;
    max-width: 1360px;
    margin: 0 auto;
    padding: 30px 36px 54px;
  }

  .rp-desk-hero {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 32px;
    padding: 2px 0 26px;
  }

  .rp-desk-hero-copy {
    min-width: 0;
  }

  .rp-desk-kicker {
    display: block;
    margin-bottom: 7px;
    color: var(--accent-bright, var(--accent));
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.14em;
    line-height: 1.2;
    text-transform: uppercase;
  }

  .rp-desk-title {
    margin: 0;
    color: var(--text-primary);
    font-size: clamp(24px, 2.2vw, 32px);
    font-weight: 700;
    letter-spacing: -0.03em;
    line-height: 1.08;
  }

  .rp-desk-lede {
    max-width: 560px;
    margin: 8px 0 0;
    color: var(--text-secondary);
    font-size: 12.5px;
    line-height: 1.55;
  }

  .rp-desk-flow {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: none;
    margin: 0;
    padding: 10px 13px;
    border: 1px solid var(--glass-border);
    border-radius: var(--ui-radius-sm, 9px);
    background: color-mix(in srgb, var(--surface-glass-hover) 10%, transparent);
    list-style: none;
  }

  .rp-desk-flow-step {
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--text-secondary);
    font-size: 11.5px;
    font-weight: 600;
    white-space: nowrap;
  }

  .rp-desk-flow-num {
    color: var(--accent-bright, var(--accent));
    font-family: var(--font-mono);
    font-size: 9.5px;
  }

  .rp-desk-flow-line {
    width: 16px;
    height: 1px;
    background: var(--glass-border);
  }

  .rp-type-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
  }

  .rp-type-card {
    appearance: none;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 24px;
    min-width: 0;
    min-height: 196px;
    padding: 18px;
    border: 1px solid var(--glass-border);
    border-radius: var(--ui-radius, 14px);
    background: color-mix(in srgb, var(--surface-glass-hover) 14%, var(--bg-primary));
    color: inherit;
    font-family: var(--font-ui);
    text-align: left;
    cursor: pointer;
    transition:
      border-color 140ms ease,
      background-color 140ms ease,
      transform 140ms ease;
  }

  .rp-type-card:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--accent) 42%, var(--glass-border));
    background: color-mix(in srgb, var(--surface-glass-hover) 24%, var(--bg-primary));
    transform: translateY(-1px);
  }

  .rp-type-card:active:not(:disabled) {
    transform: translateY(0);
  }

  .rp-type-card:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .rp-type-card:disabled {
    opacity: 0.55;
    cursor: wait;
  }

  .rp-type-card-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .rp-type-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border: 1px solid var(--glass-border);
    border-radius: var(--ui-radius-sm, 9px);
    background: color-mix(in srgb, var(--accent) 7%, transparent);
    color: var(--accent-bright, var(--accent));
  }

  .rp-type-icon :global(svg) {
    width: 16px;
    height: 16px;
    stroke-width: 1.6;
  }

  .rp-type-index {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.08em;
  }

  .rp-type-card-copy {
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-width: 0;
  }

  .rp-type-title {
    color: var(--text-primary);
    font-size: 19px;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.15;
  }

  .rp-type-description {
    color: var(--text-secondary);
    font-size: 12px;
    line-height: 1.5;
  }

  .rp-type-card-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-top: 14px;
    border-top: 1px solid var(--glass-border);
  }

  .rp-type-flow-label {
    color: var(--text-muted);
    font-size: 10.5px;
    letter-spacing: 0.02em;
    white-space: nowrap;
  }

  .rp-type-flow-sep {
    margin: 0 4px;
    opacity: 0.6;
  }

  .rp-type-action {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--accent-bright, var(--accent));
    font-size: 11.5px;
    font-weight: 700;
    white-space: nowrap;
  }

  .rp-type-action :global(svg) {
    width: 14px;
    height: 14px;
    transition: transform 140ms ease;
  }

  .rp-type-card:hover .rp-type-action :global(svg) {
    transform: translate(1px, -1px);
  }

  .rp-panel-continue {
    margin-top: 18px;
  }

  .rp-desk-lower {
    display: grid;
    grid-template-columns: minmax(0, 1.55fr) minmax(300px, 0.85fr);
    align-items: stretch;
    gap: 14px;
    margin-top: 14px;
  }

  .rp-panel {
    min-width: 0;
    padding: 18px;
    border: 1px solid var(--glass-border);
    border-radius: var(--ui-radius, 14px);
    background: color-mix(in srgb, var(--surface-glass-hover) 10%, var(--bg-primary));
  }

  .rp-panel-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 14px;
    margin-bottom: 14px;
  }

  .rp-panel-head h2 {
    margin: 0;
    color: var(--text-primary);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: -0.01em;
    line-height: 1.3;
  }

  .rp-panel-head p {
    margin: 4px 0 0;
    color: var(--text-muted);
    font-size: 11.5px;
    line-height: 1.45;
  }

  .rp-draft-list {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--glass-border);
  }

  .rp-draft-item {
    display: flex;
    align-items: center;
    gap: 8px;
    border-bottom: 1px solid var(--glass-border);
  }

  .rp-remove {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 32px;
    min-height: 32px;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 9px;
    cursor: pointer;
    color: var(--text-muted);
    flex: none;
  }

  .rp-clear {
    padding: 0 9px;
    font-size: 11px;
    border-color: var(--glass-border);
  }

  .rp-remove:hover:not(:disabled), .rp-remove:focus-visible {
    color: #fda4af;
    background: #fb71851a;
  }

  .rp-draft-row {
    flex: 1;
    min-width: 0;
    appearance: none;
    display: grid;
    grid-template-columns: 86px minmax(0, 1fr) 72px 16px;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 13px 4px;
    border: 0;
    background: transparent;
    color: inherit;
    font-family: var(--font-ui);
    text-align: left;
    cursor: pointer;
    transition: background-color 140ms ease;
  }

  .rp-draft-item:last-child {
    border-bottom: 0;
  }

  .rp-draft-row:hover {
    background: color-mix(in srgb, var(--surface-glass-hover) 34%, transparent);
  }

  .rp-draft-row:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }

  .rp-draft-kind {
    color: var(--accent-bright, var(--accent));
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 0.08em;
    line-height: 1.2;
    text-transform: uppercase;
  }

  .rp-draft-main {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .rp-draft-title {
    overflow: hidden;
    color: var(--text-primary);
    font-size: 13px;
    font-weight: 600;
    line-height: 1.3;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rp-draft-meta {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 10.5px;
    line-height: 1.3;
  }

  .rp-draft-bar {
    display: block;
    width: 100%;
    height: 3px;
    overflow: hidden;
    border-radius: 1px;
    background: var(--glass-border);
  }

  .rp-draft-bar span {
    display: block;
    height: 100%;
    background: var(--accent);
  }

  .rp-draft-open {
    display: inline-flex;
    color: var(--text-muted);
    transition:
      color 140ms ease,
      transform 140ms ease;
  }

  .rp-draft-open :global(svg) {
    width: 14px;
    height: 14px;
  }

  .rp-draft-row:hover .rp-draft-open {
    color: var(--accent-bright, var(--accent));
    transform: translateX(2px);
  }

  .rp-empty-state {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 20px 16px;
    border: 1px dashed var(--glass-border);
    border-radius: var(--ui-radius-sm, 9px);
  }

  .rp-empty-index {
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 18px;
    font-weight: 300;
    line-height: 1;
  }

  .rp-empty-state p {
    margin: 0;
    color: var(--text-muted);
    font-size: 11.5px;
    line-height: 1.5;
  }

  .rp-starter-list {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .rp-starter-row {
    appearance: none;
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
    padding: 11px 12px;
    border: 1px solid var(--glass-border);
    border-radius: var(--ui-radius-sm, 9px);
    background: transparent;
    color: inherit;
    font-family: var(--font-ui);
    text-align: left;
    cursor: pointer;
    transition:
      border-color 140ms ease,
      background-color 140ms ease;
  }

  .rp-starter-row:hover:not(:disabled) {
    border-color: var(--glass-border-strong, var(--glass-border));
    background: color-mix(in srgb, var(--surface-glass-hover) 30%, transparent);
  }

  .rp-starter-row:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .rp-starter-row:disabled {
    opacity: 0.55;
    cursor: wait;
  }

  .rp-starter-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .rp-starter-kind {
    color: var(--text-muted);
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 0.07em;
    line-height: 1.2;
    text-transform: uppercase;
  }

  .rp-starter-head :global(svg) {
    width: 14px;
    height: 14px;
    color: var(--text-muted);
    transition:
      color 140ms ease,
      transform 140ms ease;
  }

  .rp-starter-row:hover:not(:disabled) .rp-starter-head :global(svg) {
    color: var(--accent-bright, var(--accent));
    transform: translate(1px, -1px);
  }

  .rp-starter-title {
    color: var(--text-primary);
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1.3;
  }

  .rp-starter-description {
    color: var(--text-muted);
    font-size: 11px;
    line-height: 1.45;
  }

  .rp-import-panel {
    display: flex;
    flex-direction: column;
    gap: 14px;
    transition:
      border-color 140ms ease,
      background-color 140ms ease;
  }

  .rp-import-panel .rp-panel-head {
    margin-bottom: 0;
  }

  .rp-import-panel.is-dragging {
    border-color: color-mix(in srgb, var(--accent) 50%, var(--glass-border));
    background: color-mix(in srgb, var(--accent) 5%, var(--bg-primary));
  }

  .rp-import-drop {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 56px;
    padding: 10px;
    border: 1px dashed var(--glass-border);
    border-radius: var(--ui-radius-sm, 9px);
    color: var(--text-muted);
    font-size: 11px;
    line-height: 1.4;
    text-align: center;
    transition:
      border-color 140ms ease,
      background-color 140ms ease,
      color 140ms ease;
  }

  .rp-import-drop.is-active {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 8%, transparent);
    color: var(--text-primary);
  }

  .rp-import-drop :global(svg) {
    width: 15px;
    height: 15px;
    flex: none;
    color: var(--accent-bright, var(--accent));
  }

  .rp-import-button {
    appearance: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    width: 100%;
    min-height: 36px;
    margin-top: auto;
    padding: 0 14px;
    border: 1px solid var(--glass-border);
    border-radius: var(--ui-radius-sm, 9px);
    background: color-mix(in srgb, var(--surface-glass-hover) 24%, transparent);
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition:
      border-color 140ms ease,
      background-color 140ms ease;
  }


  .rp-import-button:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--accent) 35%, var(--glass-border));
    background: color-mix(in srgb, var(--surface-glass-hover) 34%, transparent);
  }

  .rp-import-button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .rp-import-button:disabled {
    opacity: 0.5;
    cursor: wait;
  }

  .rp-import-button :global(svg) {
    width: 14px;
    height: 14px;
  }

  .rp-desk-error {
    margin: 14px 0 0;
    padding: 10px 12px;
    border: 1px solid color-mix(in srgb, var(--danger) 35%, var(--glass-border));
    border-radius: var(--ui-radius-sm, 9px);
    color: var(--danger);
    font-size: 11.5px;
  }

  @media (max-width: 1150px) {
    .rp-desk-shell {
      padding: 26px 24px 46px;
    }

    .rp-desk-lower {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 900px) {
    .rp-desk-hero {
      flex-direction: column;
      align-items: flex-start;
      gap: 16px;
    }

    .rp-desk-flow {
      display: none;
    }

    .rp-type-grid {
      grid-template-columns: 1fr;
    }

    .rp-type-card {
      min-height: 0;
    }

    .rp-starter-list {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 620px) {
    .rp-desk-shell {
      padding: 22px 16px 40px;
    }

    .rp-type-card-foot {
      flex-wrap: wrap;
    }

    .rp-draft-row {
      grid-template-columns: minmax(0, 1fr) 16px;
      grid-template-areas:
        'kind open'
        'title title'
        'bar bar';
      row-gap: 8px;
    }

    .rp-draft-kind {
      grid-area: kind;
    }

    .rp-draft-main {
      grid-area: title;
    }

    .rp-draft-bar {
      grid-area: bar;
    }

    .rp-draft-open {
      grid-area: open;
      justify-self: end;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .rp-type-card,
    .rp-type-card:hover:not(:disabled),
    .rp-type-action :global(svg),
    .rp-type-card:hover .rp-type-action :global(svg),
    .rp-starter-head :global(svg),
    .rp-starter-row:hover:not(:disabled) .rp-starter-head :global(svg),
    .rp-draft-open,
    .rp-draft-row:hover .rp-draft-open {
      transition: none;
      transform: none;
    }
  }
</style>
