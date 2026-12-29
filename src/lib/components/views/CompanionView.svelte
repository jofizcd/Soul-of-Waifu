<script lang="ts">
  import { onMount } from 'svelte';
  import { companionStore } from '../../stores/companion.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { nav } from '../../stores/navigation.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import {
    ArrowLeft, Zap, Plus, Play, X, ChevronUp, ChevronDown,
    Ear, Shield, RefreshCw, ListTree, Bell,
  } from 'lucide-svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import { normalizeTrigger } from '../../stores/companion-scenarios.svelte';
  import { isPlainProcessName, processImageFromTarget } from '../../utils/platform';
  import { listInstalledApps, refreshInstalledApps, addManualApp, isTauri, type DiscoveredApp } from '../../ipc';
  import { executeTool } from '../../tools/registry';
  import { tooltip } from '../../utils/tooltip';
  import { i18n } from '../../i18n/translations.svelte';
  import { platformUnsupportedMessage } from '../../utils/platform-errors';
  import { ruCompanion, enCompanion } from '../../i18n/companion';
  const t = $derived(i18n.pick(ruCompanion, enCompanion));
  interface Props {
    onBack?: () => void;
  }
  let { onBack }: Props = $props();
  interface DraftStep {
    kind: string;
    value: string;
    ms: number;
  }
  interface ScenarioRow {
    id: string;
    name: string;
    trigger: string;
    steps: Array<{ kind: string; value: string; ms?: number }>;
    enabled: boolean;
  }
  interface ReminderRow {
    id: string;
    text: string;
    dueAt: number;
    repeat: 'once' | 'daily';
    done: boolean;
  }
  const STEP_KINDS = [
    'open_app', 'focus_window', 'close_app', 'open_folder', 'open_url',
    'type', 'hotkey', 'media', 'say', 'delay',
  ];
  const MEDIA_ACTIONS = ['play', 'pause', 'stop', 'toggle', 'next', 'prev'];
  const MAX_STEPS = 12;
  const HOTKEY_CHIPS = ['Enter', 'Esc', 'Tab', 'Ctrl+C', 'Ctrl+V', 'Ctrl+S', 'Alt+Tab', 'Win+D'];
  const DELAY_CHIPS = [
    { label: '0.5s', ms: 500 },
    { label: '1s', ms: 1000 },
    { label: '2s', ms: 2000 },
    { label: '5s', ms: 5000 },
  ];
  let appCatalog = $state<DiscoveredApp[]>([]);
  let catalogLoading = $state(false);
  let openWindows = $state<string[]>([]);
  let windowsLoading = $state(false);
  function appOptionsFor(current: string) {
    const seen = new Set<string>();
    const opts: Array<{ value: string; label: string; sublabel: string }> = [];
    for (const a of appCatalog) {
      const v = String(a.id ?? '');
      if (!v || seen.has(v)) continue;
      seen.add(v);
      opts.push({ value: v, label: a.name || v, sublabel: a.target || '' });
    }
    opts.sort((x, y) => x.label.localeCompare(y.label, undefined, { sensitivity: 'base' }));
    if (current && !seen.has(String(current))) {
      opts.unshift({ value: current, label: current, sublabel: '' });
    }
    return opts;
  }

  function processImageNameFor(app: DiscoveredApp): string | null {
    if (app.kind !== 'app') return null;
    return processImageFromTarget(app.target) || null;
  }

  function closeAppOptions(current: string) {
    const seen = new Set<string>();
    const opts: Array<{ value: string; label: string; sublabel: string }> = [];
    for (const a of appCatalog) {
      if (a.protected) continue;
      const image = processImageNameFor(a);
      if (!image) continue;
      const key = image.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      opts.push({ value: image, label: a.name || image, sublabel: image });
    }
    opts.sort((x, y) => x.label.localeCompare(y.label, undefined, { sensitivity: 'base' }));
    const cur = String(current || '').trim();
    if (cur && !seen.has(cur.toLowerCase())) {
      const known = appCatalog.find((a) => processImageNameFor(a)?.toLowerCase() === cur.toLowerCase());
      opts.unshift({ value: cur, label: known?.name || cur, sublabel: cur });
    }
    return opts;
  }

  function appForProcessImage(image: string): DiscoveredApp | undefined {
    const key = String(image || '').trim().toLowerCase();
    if (!key) return undefined;
    return appCatalog.find((a) => processImageNameFor(a)?.toLowerCase() === key);
  }
  function urlLooksBad(v: string): boolean {
    const s = String(v || '').trim();
    return s.length > 0 && !/^https?:\/\/[^\s]+$/i.test(s);
  }
  function appKindLabel(a: DiscoveredApp): string {
    const k = i18n.t.settings.tools.appsSection;
    const base =
      a.kind === 'uwp' ? k.kindUwp : a.kind === 'protocol' ? k.kindProtocol : k.kindApp;
    return a.is_game ? `${k.kindGame} · ${base}` : base;
  }

  async function loadCatalog(force: boolean) {
    if (!isTauri() || catalogLoading) return;
    catalogLoading = true;
    try {
      let res = force ? await refreshInstalledApps() : await listInstalledApps();
      if (!res || (res.apps || []).length === 0) {

        if (!force) res = await refreshInstalledApps();
      }
      if (res) {
        appCatalog = res.apps || [];
        if (force) {
          sow_toast(
            t.view.scCatalogCount.replace('{n}', String(appCatalog.length)),
            t.view.toastCompanionTitle,
            'info',
            1500,
          );
        }
      }
    } catch (e) {
      console.warn('[CompanionView] app catalog failed:', e);
    } finally {
      catalogLoading = false;
    }
  }

  async function handlePickAppFile(i: number) {
    if (!isTauri()) return;
    let picked: unknown = null;
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const { programFileFilters } = await import('../../utils/platform');
      picked = await open({
        multiple: false,
        filters: programFileFilters(),
      });
    } catch (e) {
      sow_toast(
        t.view.scFilePickFailed.replace('{detail}', String((e as Error)?.message || e).slice(0, 160)),
        t.view.toastCompanionTitle,
        'error',
      );
      return;
    }
    const path = Array.isArray(picked) ? picked[0] : picked;
    if (typeof path !== 'string' || !path.trim()) return;
    try {
      const added = await addManualApp(path.trim(), false);
      await loadCatalog(false);
      if (draftSteps[i].kind === 'close_app') {
        draftSteps[i].value = (added ? processImageNameFor(added) : '') || processImageFromTarget(path.trim());
      } else {
        draftSteps[i].value = added ? added.id : path.trim();
      }
      sow_toast(
        t.view.scAppAdded.replace('{name}', added ? added.name : path.trim()),
        t.view.toastCompanionTitle,
        'success',
      );
    } catch (e) {
      draftSteps[i].value =
        draftSteps[i].kind === 'close_app' ? processImageFromTarget(path.trim()) : path.trim();
      sow_toast(
        t.view.scFilePickFailed.replace('{detail}', String((e as Error)?.message || e).slice(0, 160)),
        t.view.toastCompanionTitle,
        'warning',
      );
    }
  }

  async function handlePickFolder(i: number) {
    if (!isTauri()) return;
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const picked = await open({ directory: true, multiple: false });
      const path = Array.isArray(picked) ? picked[0] : picked;
      if (typeof path === 'string' && path.trim()) {
        draftSteps[i].value = path.trim();
      }
    } catch (e) {
      sow_toast(
        t.view.scFilePickFailed.replace('{detail}', String((e as Error)?.message || e).slice(0, 160)),
        t.view.toastCompanionTitle,
        'error',
      );
    }
  }

  function extractWindowTitles(res: unknown): string[] {
    const out: string[] = [];
    const push = (v: unknown) => {
      const s = typeof v === 'string' ? v : (v as any)?.title;
      if (typeof s === 'string' && s.trim()) out.push(s.trim());
    };
    if (Array.isArray(res)) res.forEach(push);
    else if (res && typeof res === 'object') {

      const arr =
        (res as any).matched_windows ?? (res as any).windows ?? (res as any).titles ?? (res as any).data;
      if (Array.isArray(arr)) arr.forEach(push);
    } else if (typeof res === 'string') res.split('\n').forEach(push);
    return [...new Set(out)];
  }

  async function handleLoadWindows() {
    if (windowsLoading) return;
    windowsLoading = true;
    try {

      const r = await executeTool('app_control', { action: 'list_windows' }, { approved: true, manualWindowList:true });
      if ((r as any)?.error) throw new Error(String((r as any).error));
      const titles = extractWindowTitles((r as any)?.result);
      openWindows = titles.slice(0, 60);
      if (titles.length === 0) {
        sow_toast(t.view.scWindowsFailed, t.view.toastCompanionTitle, 'warning');
      }
    } catch (err) {
      const msg = platformUnsupportedMessage(err);
      sow_toast(msg || t.view.scWindowsFailed, t.view.toastCompanionTitle, 'warning');
    } finally {
      windowsLoading = false;
    }
  }

  let scenarios = $state<ScenarioRow[]>([]);
  let selectedId = $state<string | null>(null);
  let draftName = $state('');
  let draftTrigger = $state('');
  let draftSteps = $state<DraftStep[]>([]);
  let newStepKind = $state('open_app');
  let scenarioJson = $state('');
  let showErrors = $state(false);
  let wakePhrases = $state('');
  let wakeMode = $state<'name-only' | 'wake-word' | 'always'>('name-only');

  function stepLabel(kind: string): string {
    switch (kind) {
      case 'open_app': return t.view.stepOpenApp;
      case 'focus_window': return t.view.stepFocusWindow;
      case 'close_app': return t.view.stepCloseApp;
      case 'open_folder': return t.view.stepOpenFolder;
      case 'open_url': return t.view.stepOpenUrl;
      case 'type': return t.view.stepType;
      case 'hotkey': return t.view.stepHotkey;
      case 'media': return t.view.stepMedia;
      case 'say': return t.view.stepSay;
      default: return t.view.stepDelay;
    }
  }

  function mediaActionLabel(action: string): string {
    switch (action) {
      case 'play': return t.view.scMediaPlay;
      case 'pause': return t.view.scMediaPause;
      case 'stop': return t.view.scMediaStop;
      case 'toggle': return t.view.scMediaToggle;
      case 'next': return t.view.scMediaNext;
      case 'prev': return t.view.scMediaPrev;
      default: return action;
    }
  }

  function stepPlaceholder(kind: string): string {
    switch (kind) {
      case 'open_app': return t.view.stepPhOpenApp;
      case 'focus_window': return t.view.stepPhFocusWindow;
      case 'close_app': return t.view.stepPhCloseApp;
      case 'open_folder': return t.view.stepPhOpenFolder;
      case 'open_url': return t.view.stepPhOpenUrl;
      case 'type': return t.view.stepPhType;
      case 'hotkey': return t.view.stepPhHotkey;
      case 'say': return t.view.stepPhSay;
      default: return '';
    }
  }

  function stepDisplayValue(kind: string, value: string): string {
    if (kind === 'open_app' && value) {
      const found = appCatalog.find((a) => String(a.id) === String(value));
      if (found) return found.name;
    }
    if (kind === 'close_app' && value) {
      const found = appForProcessImage(value);
      if (found) return found.name;
    }
    if (kind === 'media' && value) return mediaActionLabel(value);
    return value;
  }

  function chainSummary(sc: ScenarioRow): string {
    return sc.steps
      .map((s, idx) =>
        s.kind === 'delay'
          ? `${idx + 1}. ${stepLabel(s.kind)}: ${typeof s.ms === 'number' ? s.ms : 1000}${t.view.scDelayMs}`
          : `${idx + 1}. ${stepLabel(s.kind)}: ${stepDisplayValue(s.kind, String(s.value || ''))}`,
      )
      .join('\n');
  }

  function refreshScenarios() {
    try {
      scenarios = companionStore.listScenarios() as ScenarioRow[];
    } catch {
      scenarios = [];
    }
  }

  let reminders = $state<ReminderRow[]>([]);
  let rmText = $state('');
  let rmDate = $state('');
  let rmDaily = $state(false);

  function refreshReminders() {
    try {
      reminders = companionStore.listReminders() as ReminderRow[];
    } catch {
      reminders = [];
    }
  }

  function formatDue(ts: number): string {
    try {
      return new Date(ts).toLocaleString(
        i18n.localeTag,
        { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
      );
    } catch {
      return '';
    }
  }

  function addReminder() {
    const text = rmText.trim();
    const due = new Date(rmDate).getTime();
    if (!text || !Number.isFinite(due) || due <= Date.now()) {
      sow_toast(t.view.rmInvalidToast, t.view.toastCompanionTitle, 'warning');
      return;
    }
    companionStore.addHudReminder(text, due, rmDaily ? 'daily' : 'once');
    rmText = '';
    rmDate = '';
    rmDaily = false;
    refreshReminders();
    sow_toast(t.view.rmAddedToast, t.view.toastCompanionTitle, 'success');
  }

  function deleteReminder(id: string) {
    companionStore.cancelReminder(id);
    refreshReminders();
  }

  function blankStep(kind: string): DraftStep {
    if (kind === 'delay') return { kind, value: '', ms: 1000 };
    if (kind === 'media') return { kind, value: 'toggle', ms: 1000 };
    return { kind, value: '', ms: 1000 };
  }

  function startNew() {
    selectedId = null;
    showErrors = false;
    draftName = '';
    draftTrigger = '';
    draftSteps = [blankStep('open_app')];
    newStepKind = 'open_app';
  }

  function selectScenario(id: string) {
    const sc = scenarios.find((s) => s.id === id);
    if (!sc) return;
    selectedId = id;
    showErrors = false;
    draftName = sc.name;
    draftTrigger = sc.trigger;
    draftSteps = sc.steps.map((s) => ({
      kind: s.kind,
      value: s.kind === 'delay' ? '' : String(s.value || ''),
      ms: typeof s.ms === 'number' ? s.ms : 1000,
    }));
    newStepKind = 'open_app';
  }

  function addStep() {
    if (draftSteps.length >= MAX_STEPS) return;
    draftSteps = [...draftSteps, blankStep(newStepKind)];
  }

  function removeStep(i: number) {
    draftSteps = draftSteps.filter((_, j) => j !== i);
  }

  function moveStep(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= draftSteps.length) return;
    const next = [...draftSteps];
    [next[i], next[j]] = [next[j], next[i]];
    draftSteps = next;
  }


  function stepIsValid(kind: string, value: string): boolean {
    if (kind === 'delay' || kind === 'media') return true;
    const v = String(value || '').trim();
    if (!v) return false;
    if (kind === 'hotkey') return v.length <= 60;
    if (kind === 'open_url') return v.length <= 2048 && /^https?:\/\/[^\s]+$/i.test(v);
    if (kind === 'open_app' || kind === 'focus_window' || kind === 'close_app' || kind === 'open_folder') {
      if (v.length > 256) return false;
      if (kind === 'close_app') return isPlainProcessName(v);
    }
    return true;
  }

  function validSteps() {
    return draftSteps
      .filter((s) => stepIsValid(s.kind, s.value))
      .slice(0, MAX_STEPS)
      .map((s) => s.kind === 'delay'
        ? { kind: s.kind, value: '', ms: Math.max(200, Math.min(30000, Number(s.ms) || 1000)) }
        : s.kind === 'media'
          ? { kind: s.kind, value: s.value }
          : { kind: s.kind, value: s.value.trim().slice(0, 500) });
  }

  function saveDraft() {
    const trigger = draftTrigger.trim();
    const steps = validSteps();
    if (!trigger || steps.length === 0) {
      showErrors = true;
      sow_toast(t.view.scenarioNeedTriggerToast, t.view.toastCompanionTitle, 'warning');
      return;
    }
    if (normalizeTrigger(trigger).length < 4) {
      showErrors = true;
      sow_toast(t.view.scTriggerShortToast, t.view.toastCompanionTitle, 'warning');
      return;
    }
    const clash = scenarios.some(
      (s) => s.id !== selectedId && normalizeTrigger(s.trigger) === normalizeTrigger(trigger),
    );
    if (clash) {
      showErrors = true;
      sow_toast(t.view.scDuplicateToast, t.view.toastCompanionTitle, 'warning');
      return;
    }
    showErrors = false;
    const name = draftName.trim() || trigger;
    if (selectedId) {
      const ok = companionStore.updateScenario(selectedId, { name, trigger, steps });
      if (!ok) {
        sow_toast(t.view.scDuplicateToast, t.view.toastCompanionTitle, 'warning');
        return;
      }
    } else {
      const created = companionStore.addScenario({ name, trigger, steps });
      if (!created) {
        sow_toast(t.view.scDuplicateToast, t.view.toastCompanionTitle, 'warning');
        return;
      }
      selectedId = created.id;
    }
    refreshScenarios();
    sow_toast(t.view.scenarioRunToast, t.view.toastCompanionTitle, 'success');
  }

  function deleteScenario(id: string) {
    companionStore.removeScenario(id);
    if (selectedId === id) startNew();
    refreshScenarios();
  }

  function toggleScenario(id: string) {
    const sc = scenarios.find((s) => s.id === id);
    if (!sc) return;
    companionStore.updateScenario(id, { enabled: !sc.enabled });
    refreshScenarios();
  }

  async function runScenario(id: string) {
    const r = await companionStore.runScenarioFromMain(id);
    sow_toast(r.text, t.view.toastCompanionTitle, r.ok ? 'success' : 'error', 5000);
  }

  function handleExport() {
    scenarioJson = companionStore.exportScenarios();
    sow_toast(
      t.view.scExportedToast.replace('{n}', String(scenarios.length)),
      t.view.toastCompanionTitle,
      scenarios.length > 0 ? 'success' : 'info',
    );
  }

  function handleImport() {
    try {
      const r = companionStore.importScenarios(scenarioJson);
      scenarios = companionStore.listScenarios() as ScenarioRow[];
      sow_toast(`+${r.imported}`, t.view.toastCompanionTitle, 'success');
    } catch {}
  }

  function handleSaveWake() {
    const charName = charactersStore.activeCharacter?.name || '';
    if (!charName) return;
    const phrases = wakePhrases.split(',').map((s) => s.trim()).filter(Boolean);
    companionStore.setWake(charName, { phrases, mode: wakeMode });

    try {
      const w = companionStore.getWake(charName) as any;
      wakePhrases = ((w?.phrases || []) as string[]).join(', ');
      wakeMode = w?.mode === 'wake-word' || w?.mode === 'always' ? w.mode : 'name-only';
    } catch {}
    sow_toast(t.view.wakeSavedToast, t.view.toastCompanionTitle, 'success');
  }

  onMount(() => {
    refreshScenarios();
    refreshReminders();
    startNew();
    void loadCatalog(false);
    try {
      companionStore.syncWake();
    } catch {}
    try {
      const charName = charactersStore.activeCharacter?.name || '';
      const w = companionStore.getWake(charName) as any;
      wakePhrases = ((w?.phrases || []) as string[]).join(', ');
      wakeMode = w?.mode || 'name-only';
    } catch {}
  });
</script>

<div class="h-full flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] overflow-hidden font-sans">
  <header
    class="h-14 border-b border-[var(--glass-border)] bg-[var(--surface-glass)] backdrop-blur-xl px-4 flex items-center justify-between shrink-0 z-20 shadow-md gap-3"
  >
    <div class="flex items-center gap-3 min-w-0">
      {#if onBack}
        <button
          type="button"
          onclick={() => onBack?.()}
          class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/80 hover:text-white flex items-center gap-2 transition-all cursor-pointer shrink-0"
          use:tooltip={{ text: t.view.backTitle, position: 'bottom' }}
        >
          <ArrowLeft class="w-4 h-4 text-[var(--accent)]" />
          <span class="hidden sm:inline">{t.view.back}</span>
        </button>
        <div class="h-5 w-px bg-white/10 hidden sm:block shrink-0"></div>
      {/if}
      <div class="min-w-0">
        <h1 class="text-sm font-bold tracking-wide text-white/95 truncate">
          {t.view.title}
        </h1>
        <p class="text-[11px] text-white/45 truncate hidden sm:block">
          {t.view.subtitle}
        </p>
      </div>
    </div>
  </header>

  <div class="flex-1 overflow-y-auto sow-scroll select-none">
    <div class="w-full p-4 md:p-6 flex flex-col gap-5">

    <div class="glass-card rounded-2xl p-5 flex flex-col gap-4">
      <div class="flex items-center justify-between gap-2 flex-wrap border-b border-[var(--glass-border)] pb-2">
        <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-2">
          <Zap class="w-4 h-4 text-[var(--accent)]" />
          {t.view.scenariosSectionTitle.replace('{n}', String(scenarios.length))}
        </h3>
        <div class="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onclick={startNew}
            class="px-3 py-1.5 rounded-lg glass-button-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus class="w-3.5 h-3.5" />
            <span>{t.view.scNewBtn}</span>
          </button>
          <button
            type="button"
            onclick={handleExport}
            class="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/70 cursor-pointer"
          >
            {t.view.scExportBtn}
          </button>
          <button
            type="button"
            onclick={handleImport}
            class="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/70 cursor-pointer"
          >
            {t.view.scImportBtn}
          </button>
        </div>
      </div>
      <p class="text-xs text-[var(--text-secondary)] leading-relaxed">
        {t.view.scenariosSectionDesc}
      </p>

      <div class="grid grid-cols-1 xl:grid-cols-[minmax(280px,340px)_minmax(0,1fr)] gap-4 items-start">
        <div class="flex flex-col gap-1.5 min-w-0">
          {#if scenarios.length === 0}
            <p class="px-3 py-3 rounded-xl border border-dashed border-white/15 text-xs text-white/40">
              {t.overlay.scenariosEmpty}
            </p>
          {:else}
            {#each scenarios as sc (sc.id)}
              <div
                role="button"
                tabindex="0"
                onclick={() => selectScenario(sc.id)}
                onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectScenario(sc.id); } }}
                title={chainSummary(sc)}
                class="w-full flex items-center gap-2 p-2 rounded-xl border text-left transition-all cursor-pointer
                       {selectedId === sc.id ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'bg-white/[0.03] border-white/10 hover:border-white/25'}"
              >
                <span
                  class="w-2 h-2 rounded-full shrink-0 {sc.enabled ? 'bg-emerald-400' : 'bg-white/25'}"
                  title={t.view.scEnabledLabel}
                ></span>
                <span class="flex-1 min-w-0">
                  <span class="block text-xs font-bold text-white/90 truncate">{sc.name}</span>
                  <span class="block font-mono text-[10px] text-white/45 truncate">«{sc.trigger}» · {sc.steps.length}</span>
                  {#if sc.steps.length > 0}
                    {@const first = sc.steps[0]}
                    <span class="block text-[10px] text-white/55 truncate">
                      1. {stepLabel(first.kind)}: {first.kind === 'delay' ? `${typeof first.ms === 'number' ? first.ms : 1000}${t.view.scDelayMs}` : stepDisplayValue(first.kind, String(first.value || ''))}
                    </span>
                  {/if}
                </span>
                <button
                  type="button"
                  onclick={(e) => { e.stopPropagation(); runScenario(sc.id); }}
                  disabled={!sc.enabled}
                  use:tooltip={{ text: t.view.scRunTitle, position: 'top' }}
                  aria-label={t.view.scRunTitle}
                  class="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                >
                  <Play class="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onclick={(e) => { e.stopPropagation(); toggleScenario(sc.id); }}
                  use:tooltip={{ text: t.view.scEnabledLabel, position: 'top' }}
                  aria-label={t.view.scEnabledLabel}
                  aria-pressed={sc.enabled}
                  class="p-1.5 rounded-lg font-mono text-[10px] font-bold transition-colors cursor-pointer shrink-0
                         {sc.enabled ? 'text-emerald-300 hover:bg-white/10' : 'text-white/35 hover:text-white/70 hover:bg-white/10'}"
                >
                  {sc.enabled ? t.overlay.stateOn : t.overlay.stateOff}
                </button>
                <button
                  type="button"
                  onclick={(e) => { e.stopPropagation(); deleteScenario(sc.id); }}
                  use:tooltip={{ text: t.view.scDeleteTitle, position: 'top' }}
                  aria-label={t.view.scDeleteTitle}
                  class="p-1.5 rounded-lg text-white/40 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                >
                  <X class="w-3.5 h-3.5" />
                </button>
              </div>
            {/each}
          {/if}
          {#if scenarioJson}
            <textarea
              bind:value={scenarioJson}
              rows="3"
              spellcheck="false"
              placeholder={t.view.scImportPh}
              class="mt-1 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-[10px] font-mono outline-none text-white/60"
            ></textarea>
          {/if}
        </div>

        <div class="flex flex-col gap-3 min-w-0 p-4 rounded-xl bg-black/25 border border-white/10">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
            <label class="flex flex-col gap-1 min-w-0">
              <span class="text-[11px] font-bold text-white/60">{t.view.scNameLabel}</span>
              <input
                type="text"
                bind:value={draftName}
                placeholder={t.view.scenarioNamePh}
                class="px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs outline-none text-white/90 placeholder:text-white/25"
              />
            </label>
            <label class="flex flex-col gap-1 min-w-0">
              <span class="text-[11px] font-bold text-white/60">{t.view.scTriggerLabel}</span>
              <input
                type="text"
                bind:value={draftTrigger}
                placeholder={t.view.scenarioTriggerPh}
                class="px-3 py-2 rounded-xl bg-black/40 border text-xs outline-none text-white/90 placeholder:text-white/25 {showErrors && !draftTrigger.trim() ? 'border-rose-500/60 ring-1 ring-rose-500/30' : 'border-white/10'}"
              />
            </label>
          </div>

          <div class="flex items-center justify-between">
            <span class="text-[11px] font-bold text-white/60">{t.view.scStepsLabel} · {draftSteps.length}/{MAX_STEPS}</span>
          </div>
          <div class="flex flex-col gap-1.5">
            {#each draftSteps as st, i (i)}
              {@const stepInvalid = showErrors && !stepIsValid(st.kind, st.value)}
              <div class="flex flex-col gap-1.5 p-2 rounded-xl bg-white/[0.03] border {stepInvalid ? 'border-rose-500/60' : 'border-white/10'}">
                <div class="flex items-center gap-1.5">
                  <span class="font-mono text-[11px] text-white/35 w-5 text-center shrink-0">{i + 1}</span>
                  <div class="w-[170px] shrink-0 min-w-0">
                    <SowSelect
                      bind:value={draftSteps[i].kind}
                      onchange={(v) => {
                        const step = draftSteps[i];
                        if (v === 'media' && !MEDIA_ACTIONS.includes(step.value as any)) {
                          step.value = 'toggle';
                        } else if (v === 'close_app') {
                          // open_app stores a catalog id while close_app stores a
                          // process image name; convert between them so switching
                          // the step type never leaves an unusable value behind.
                          const fromOpen = appCatalog.find((a) => String(a.id) === String(step.value));
                          if (fromOpen) step.value = processImageNameFor(fromOpen) || '';
                          else if (!isPlainProcessName(step.value)) step.value = '';
                        } else if (v === 'open_app' && isPlainProcessName(step.value)) {
                          const fromClose = appForProcessImage(step.value);
                          step.value = fromClose ? String(fromClose.id) : '';
                        }
                      }}
                      options={STEP_KINDS.map((k) => ({ value: k, label: stepLabel(k) }))}
                      id={`sc-kind-${i}`}
                    />
                  </div>
                  {#if st.kind === 'open_app' || st.kind === 'close_app'}
                    {@const isCloseStep = st.kind === 'close_app'}
                    {@const appOpts = isCloseStep ? closeAppOptions(st.value) : appOptionsFor(st.value)}
                    {#if appOpts.length > 0}
                      <select
                        bind:value={draftSteps[i].value}
                        aria-label={isCloseStep ? t.view.stepCloseApp : t.view.scAppPh}
                        class="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-white/90 outline-none cursor-pointer"
                      >
                        {#if !st.value}
                          <option value="" disabled>
                            {isCloseStep ? stepPlaceholder('close_app') : t.view.scAppPh}
                          </option>
                        {/if}
                        {#each appOpts as o (o.value)}
                          <option value={o.value} title={o.sublabel || o.value}>{o.label}</option>
                        {/each}
                      </select>
                    {:else}
                      <input
                        type="text"
                        bind:value={draftSteps[i].value}
                        placeholder={stepPlaceholder(st.kind)}
                        class="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs outline-none text-white/90 placeholder:text-white/25"
                      />
                    {/if}
                    {#if isTauri()}
                      <button
                        type="button"
                        onclick={() => void loadCatalog(true)}
                        disabled={catalogLoading}
                        use:tooltip={{ text: t.view.scAppRefresh, position: 'top' }}
                        aria-label={t.view.scAppRefresh}
                        class="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                      >
                        <RefreshCw class="w-3.5 h-3.5 {catalogLoading ? 'animate-spin' : ''}" />
                      </button>
                      <button
                        type="button"
                        onclick={() => void handlePickAppFile(i)}
                        use:tooltip={{ text: t.view.scAppPickFile, position: 'top' }}
                        aria-label={t.view.scAppPickFile}
                        class="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white transition-colors cursor-pointer shrink-0"
                      >
                        <Plus class="w-3.5 h-3.5" />
                      </button>
                    {/if}
                  {:else if st.kind === 'media'}
                    <div class="flex-1 min-w-0">
                      <SowSelect
                        bind:value={draftSteps[i].value}
                        options={MEDIA_ACTIONS.map((m) => ({ value: m, label: mediaActionLabel(m) }))}
                      />
                    </div>
                  {:else if st.kind === 'delay'}
                    <input
                      type="number"
                      bind:value={draftSteps[i].ms}
                      min="200"
                      max="30000"
                      step="100"
                      class="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs font-mono outline-none text-white/90"
                    />
                    <span class="text-[10px] font-mono text-white/40 shrink-0">{t.view.scDelayMs}</span>
                  {:else if st.kind === 'focus_window'}
                    <input
                      type="text"
                      bind:value={draftSteps[i].value}
                      placeholder={stepPlaceholder(st.kind)}
                      class="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs outline-none text-white/90 placeholder:text-white/25"
                    />
                    <button
                      type="button"
                      onclick={() => void handleLoadWindows()}
                      disabled={windowsLoading}
                      use:tooltip={{ text: t.view.scWindowsBtn, position: 'top' }}
                      aria-label={t.view.scWindowsBtn}
                      class="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                    >
                      <ListTree class="w-3.5 h-3.5 {windowsLoading ? 'animate-pulse' : ''}" />
                    </button>
                  {:else if st.kind === 'open_folder'}
                    <input
                      type="text"
                      bind:value={draftSteps[i].value}
                      placeholder={stepPlaceholder(st.kind)}
                      class="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs font-mono outline-none text-white/90 placeholder:text-white/25"
                    />
                    {#if isTauri()}
                      <button
                        type="button"
                        onclick={() => void handlePickFolder(i)}
                        use:tooltip={{ text: t.view.scFolderPick, position: 'top' }}
                        aria-label={t.view.scFolderPick}
                        class="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-white/70 hover:text-white transition-colors cursor-pointer shrink-0"
                      >
                        {t.view.scFolderPick}
                      </button>
                    {/if}
                  {:else}
                    <input
                      type="text"
                      bind:value={draftSteps[i].value}
                      placeholder={stepPlaceholder(st.kind)}
                      class="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs outline-none text-white/90 placeholder:text-white/25"
                    />
                  {/if}
                <span class="flex items-center shrink-0">
                  <button
                    type="button"
                    onclick={() => moveStep(i, -1)}
                    disabled={i === 0}
                    use:tooltip={{ text: t.view.scMoveUpTitle, position: 'top' }}
                    aria-label={t.view.scMoveUpTitle}
                    class="p-1 rounded-md text-white/45 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-30"
                  >
                    <ChevronUp class="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onclick={() => moveStep(i, 1)}
                    disabled={i === draftSteps.length - 1}
                    use:tooltip={{ text: t.view.scMoveDownTitle, position: 'top' }}
                    aria-label={t.view.scMoveDownTitle}
                    class="p-1 rounded-md text-white/45 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-30"
                  >
                    <ChevronDown class="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onclick={() => removeStep(i)}
                    disabled={draftSteps.length <= 1}
                    use:tooltip={{ text: t.view.scDeleteTitle, position: 'top' }}
                    aria-label={t.view.scDeleteTitle}
                    class="p-1 rounded-md text-white/45 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-30"
                  >
                    <X class="w-3.5 h-3.5" />
                  </button>
                </span>
                </div>
                {#if (st.kind === 'open_app' || st.kind === 'close_app') && isTauri() && !catalogLoading && appCatalog.length === 0}
                  <p class="text-[11px] text-white/40 px-1">{t.view.scCatalogEmpty}</p>
                {/if}
                {#if st.kind === 'open_app' && st.value}
                  {@const appEntry = appCatalog.find((a) => String(a.id) === String(st.value))}
                  {#if appEntry}
                    <p class="px-1 font-mono text-[10px] text-white/40 truncate" title={appEntry.target}>
                      {appKindLabel(appEntry)} · {appEntry.target}
                    </p>
                    {#if appEntry.kind === 'protocol'}
                      <p class="px-1 text-[11px] text-amber-200/80">{t.view.scProtocolHint}</p>
                    {/if}
                  {/if}
                {/if}
                {#if st.kind === 'close_app' && st.value}
                  <p class="px-1 text-[11px] text-white/45">
                    {t.view.scCloseAppHint.replace('{image}', st.value)}
                  </p>
                {/if}
                {#if st.kind === 'focus_window' && openWindows.length > 0}
                  <div class="w-full min-w-0">
                    <SowSelect
                      bind:value={draftSteps[i].value}
                      options={(() => {
                        const opts = openWindows.map((w) => ({ value: w, label: w }));
                        if (st.value && !opts.some((o) => o.value === st.value)) {
                          opts.unshift({ value: st.value, label: st.value });
                        }
                        return opts;
                      })()}
                      placeholder={t.view.scWindowsPh}
                      searchable
                    />
                  </div>
                {/if}
                {#if st.kind === 'open_url' && urlLooksBad(st.value)}
                  <p class="text-[11px] text-rose-300/90 px-1">{t.view.scUrlHint}</p>
                {/if}
                {#if st.kind === 'hotkey'}
                  <div class="flex items-center gap-1 flex-wrap px-1">
                    {#each HOTKEY_CHIPS as chip}
                      <button
                        type="button"
                        onclick={() => { draftSteps[i].value = chip; }}
                        class="px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-mono text-white/60 hover:text-white transition-colors cursor-pointer"
                      >
                        {chip}
                      </button>
                    {/each}
                  </div>
                {/if}
                {#if st.kind === 'delay'}
                  <div class="flex items-center gap-1 flex-wrap px-1">
                    {#each DELAY_CHIPS as d}
                      <button
                        type="button"
                        onclick={() => { draftSteps[i].ms = d.ms; }}
                        class="px-2 py-0.5 rounded-md border text-[10px] font-mono transition-colors cursor-pointer
                               {draftSteps[i].ms === d.ms ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-white' : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/60 hover:text-white'}"
                      >
                        {d.label}
                      </button>
                    {/each}
                  </div>
                {/if}
              </div>
            {/each}
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <div class="w-48 shrink-0 min-w-0">
              <SowSelect
                bind:value={newStepKind}
                options={STEP_KINDS.map((k) => ({ value: k, label: stepLabel(k) }))}
              />
            </div>
            <button
              type="button"
              onclick={addStep}
              disabled={draftSteps.length >= MAX_STEPS}
              class="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/80 transition-colors cursor-pointer disabled:opacity-40 flex items-center gap-1.5"
            >
              <Plus class="w-3.5 h-3.5" />
              <span>{t.view.scAddStepBtn}</span>
            </button>
            <span class="text-[10px] text-white/35">{t.view.scStepsHint}</span>
          </div>
          <div class="flex items-center gap-2 pt-1">
            <button
              type="button"
              onclick={saveDraft}
              class="px-4 py-2 rounded-xl glass-button-primary text-xs font-bold cursor-pointer"
            >
              {t.view.scSaveBtn}
            </button>
            {#if selectedId}
              <button
                type="button"
                onclick={startNew}
                class="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/70 cursor-pointer"
              >
                {t.view.scCancelBtn}
              </button>
            {/if}
          </div>
        </div>
      </div>
    </div>

    <div class="glass-card rounded-2xl p-5 flex flex-col gap-4">
      <div class="flex items-center justify-between gap-2 flex-wrap border-b border-[var(--glass-border)] pb-2">
        <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-2">
          <Bell class="w-4 h-4 text-[var(--accent)]" />
          {t.view.rmSectionTitle.replace('{n}', String(reminders.length))}
        </h3>
      </div>
      <p class="text-xs text-[var(--text-secondary)] leading-relaxed">
        {t.view.rmSectionDesc}
      </p>
      {#if reminders.length === 0}
        <p class="px-3 py-3 rounded-xl border border-dashed border-white/15 text-xs text-white/40">
          {t.view.rmEmpty}
        </p>
      {:else}
        <div class="flex flex-col gap-1.5">
          {#each reminders as rm (rm.id)}
            <div class="w-full flex items-center gap-2 p-2 rounded-xl border bg-white/[0.03] border-white/10">
              <span class="flex-1 min-w-0">
                <span class="block text-xs font-bold text-white/90 truncate">{rm.text}</span>
                <span class="block font-mono text-[10px] text-white/45 truncate">{formatDue(rm.dueAt)}{rm.repeat === 'daily' ? ` · ${t.view.rmDaily}` : ''}</span>
              </span>
              <button
                type="button"
                onclick={() => deleteReminder(rm.id)}
                use:tooltip={{ text: t.view.scDeleteTitle, position: 'top' }}
                aria-label={t.view.scDeleteTitle}
                class="p-1.5 rounded-lg text-white/40 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
              >
                <X class="w-3.5 h-3.5" />
              </button>
            </div>
          {/each}
        </div>
      {/if}
      <div class="flex flex-col gap-2 p-4 rounded-xl bg-black/25 border border-white/10">
        <input
          type="text"
          bind:value={rmText}
          placeholder={t.view.rmTextPh}
          class="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs outline-none text-white/90 placeholder:text-white/25"
        />
        <div class="flex items-center gap-2 flex-wrap">
          <input
            type="datetime-local"
            bind:value={rmDate}
            class="px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs outline-none text-white/90"
          />
          <label class="flex items-center gap-1.5 text-[11px] text-white/60 cursor-pointer select-none">
            <input type="checkbox" bind:checked={rmDaily} class="accent-white" />
            {t.view.rmDaily}
          </label>
          <button
            type="button"
            onclick={addReminder}
            class="px-4 py-2 rounded-xl glass-button-primary text-xs font-bold cursor-pointer flex items-center gap-1.5"
          >
            <Plus class="w-3.5 h-3.5" />
            <span>{t.view.rmAddBtn}</span>
          </button>
        </div>
      </div>
    </div>

    <div class="glass-card rounded-2xl p-5 flex flex-col gap-3">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] border-b border-[var(--glass-border)] pb-2 flex items-center gap-2">
        <Ear class="w-4 h-4 text-[var(--accent)]" />
        {t.view.wakeSectionTitle}
      </h3>
      <p class="text-xs text-[var(--text-secondary)] leading-relaxed">
        {t.view.wakeSectionDesc}
      </p>
      <input
        type="text"
        bind:value={wakePhrases}
        placeholder={t.view.wakePhrasesPh}
        class="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs outline-none text-white/90 placeholder:text-white/25"
      />
      <div class="flex gap-2 flex-wrap">
        {#each [['name-only', t.view.wakeNameOnly], ['wake-word', t.view.wakeWord], ['always', t.view.wakeAlways]] as [m, label]}
          <button
            type="button"
            onclick={() => (wakeMode = m as any)}
            class="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer {wakeMode === m ? 'glass-button-primary' : 'bg-white/5 border border-white/10 text-white/60'}"
          >
            {label}
          </button>
        {/each}
        <button
          type="button"
          onclick={handleSaveWake}
          class="px-4 py-1.5 rounded-xl glass-button-primary text-xs font-bold cursor-pointer"
        >
          {t.view.wakeSaveBtn}
        </button>
      </div>
    </div>

    <div class="glass-card rounded-2xl p-5 flex flex-col gap-3">
      <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] border-b border-[var(--glass-border)] pb-2 flex items-center gap-2">
        <Shield class="w-4 h-4 text-[var(--accent)]" />
        {t.view.toolsSectionTitle}
      </h3>
      <p class="text-[11px] text-white/40 leading-relaxed">{t.view.toolsSectionDesc}</p>
      <label class="flex items-center gap-2 text-[11px] font-semibold text-white/65 cursor-pointer select-none">
        <input
          type="checkbox"
          class="w-3.5 h-3.5 accent-[var(--accent)] cursor-pointer"
          checked={settingsStore.tools.enabledTools.__creation_mode === true}
          onchange={(e) => {
            settingsStore.tools.enabledTools.__creation_mode = e.currentTarget.checked;
            settingsStore.saveToolCalling();
          }}
        />
        <span>{t.view.creationModeLabel}</span>
      </label>
      <div>
        <button
          type="button"
          onclick={() => nav.openSettings('tools')}
          class="px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/70 hover:text-white transition-colors cursor-pointer"
        >
          {t.view.toolsSectionBtn}
        </button>
      </div>
    </div>
    </div>
  </div>
</div>
