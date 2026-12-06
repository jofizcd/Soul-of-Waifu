<script lang="ts">
  import { stageStore } from '../../stores/stage.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { resolveAvatarUrl, getAvatarUrlAsync } from '../../utils/avatar';
  import { tooltip } from '../../utils/tooltip';
  import { sow_toast } from '../../stores/toast.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { isTauri, readTextFile } from '../../ipc';
  import { pickFile } from '../../utils/fileDialog';
import { isDiceActive } from '../../stage/schema/constants';
import { STAGE_PRESETS, presetTitle, presetDescription, instantiatePresetScene, migrateSceneV1toV2, type StagePresetDefinition } from '../../stage';
import { logStagePackageFailure } from '../../stage/io/export';
import { genreLabel, timeLabel, shortDateLabel } from '../../stage/ui/format';
import { appLogger } from '../../utils/logger';
import StagePresetModal from './StagePresetModal.svelte';
  import StageRecoveryModal from './StageRecoveryModal.svelte';
  import { stageStorage } from '../../stage/io/storage';
  import {
    Folder, Plus, Search, Play, Edit, Download, Trash2,
    Dices, User, Upload, Users, ScrollText, Clock, Pencil,
    Flame, X, HardDrive, Globe, RotateCcw, Pin, PinOff, History, AlertTriangle, LifeBuoy
  } from 'lucide-svelte';
  let showRecoveryModal = $state(false);
  let recoveryCount = $state(stageStorage.listCorruptBackups().length);
let searchTerm = $state('');
let selectedFolder = $state<string | null>(null);
function lobbyBgFailed(e: Event, path: string) {
  const img = e.currentTarget as HTMLImageElement | null;
  if (!img) return;
  if (img.dataset.sowRetried) {
    img.style.display = 'none';
    return;
  }
  img.dataset.sowRetried = '1';
  void getAvatarUrlAsync(path)
    .then((u) => {
      if (u) {
        img.src = u;
      } else {
        img.style.display = 'none';
      }
    })
    .catch(() => {
      img.style.display = 'none';
    });
}
  let showPresetModal = $state(false);
  const isRu = $derived(i18n.currentLanguage === 'ru');
  function partyAvatarUrl(characterId: string): string {
    const found = stageStore.findCharacter(characterId);
    return resolveAvatarUrl(found?.avatar);
  }
  function sceneParty(scene: any): string[] {
    return stageStore.partyOf(scene).map((m) => m.characterId);
  }
  function scenePartyNames(scene: any): string[] {
    return stageStore.partyNames(scene);
  }
  const displayedScenes = $derived.by(() => {
    let list = Object.values(stageStore.scenes);
    if (selectedFolder) {
      const sceneIds = stageStore.sceneFolders[selectedFolder] || [];
      list = list.filter((s) => sceneIds.includes(s.id));
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter((s) => s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) =>
      (b.last_played || b.created_at || '').localeCompare(a.last_played || a.created_at || '')
    );
  });
  const featuredScene = $derived.by(() => {
    if (displayedScenes.length === 0 || searchTerm.trim() || selectedFolder) return null;
    const pinnedId = stageStore.pinnedSceneId;
    if (pinnedId) {
      const pinned = displayedScenes.find((s) => s.id === pinnedId);
      if (pinned) return pinned;
    }
    return displayedScenes[0];
  });
  const otherScenes = $derived(featuredScene ? displayedScenes.filter((s) => s.id !== featuredScene.id) : displayedScenes);
  const featuredHasSave = $derived(featuredScene ? stageStore.hasPersistedSession(featuredScene.id) : false);
  const featuredTurn = $derived(featuredScene ? stageStore.persistedTurn(featuredScene.id) : null);
  function formatLastPlayed(iso?: string | null): string {
    if (!iso) return '';
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return '';
    const s = i18n.t.stage;
    const diff = Date.now() - t;
    const m = Math.floor(diff / 60000);
    if (m < 1) return s.justNow;
    if (m < 60) return s.minsAgo.replace('{n}', String(m));
    const h = Math.floor(m / 60);
    if (h < 24) return s.hoursAgo.replace('{n}', String(h));
    const d = Math.floor(h / 24);
    if (d < 7) return s.daysAgo.replace('{n}', String(d));
    return shortDateLabel(iso);
  }
  const totalQuests = $derived.by(() =>
    Object.values(stageStore.scenes).reduce((n, s) => n + (s.quests?.length || 0), 0)
  );
  async function handleCreateFolder() {
    const t = i18n.t.stage;
    const name = await dialogStore.prompt(
      t.newShelfTitle,
      t.shelfNameLabel,
      '',
      t.shelfNamePlaceholder
    );
    if (name && name.trim()) {
      stageStore.createFolder(name.trim());
    }
  }
  async function handleRenameFolder(folderName: string) {
    const t = i18n.t.stage;
    const name = await dialogStore.prompt(t.renameShelfTitle, t.shelfNameLabel, folderName, t.shelfNamePlaceholder);
    if (!name || !name.trim() || name.trim() === folderName) return;
    if (stageStore.renameFolder(folderName, name.trim())) {
      if (selectedFolder === folderName) selectedFolder = name.trim();
      sow_toast(t.shelfRenamed, 'Soul Stage', 'success', 2000);
    }
  }
  async function handleDeleteFolder(folderName: string) {
    const t = i18n.t.stage;
    const ok = await dialogStore.confirm(
      t.deleteShelfTitle,
      t.deleteShelfText.replace('{name}', folderName),
      t.delete,
      t.cancel,
      true
    );
    if (!ok) return;
    if (selectedFolder === folderName) selectedFolder = null;
    if (stageStore.deleteFolder(folderName)) {
      sow_toast(t.shelfDeleted, 'Soul Stage', 'info', 2000);
    }
  }
  function handleCreateScene() {
    if (!stageReady) return;
    const scene = stageStore.createScene();
    stageStore.openEditor(scene.id);
  }
  function handleEditScene(sceneId: string) {
    if (!stageReady) return;
    stageStore.openEditor(sceneId);
  }
  let lobbyBusy = $state(false);
  const stageReady = $derived(
    stageStore.ready &&
      !stageStore.initError &&
      charactersStore.initialized &&
      !charactersStore.isLoading,
  );
  async function handlePlayScene(sceneId: string) {
    if (!stageReady || lobbyBusy) return;
    const scene = stageStore.scenes[sceneId];
    if (!scene) return;
    lobbyBusy = true;
    try {
    const t = i18n.t.stage;
    const party = stageStore.partyOf(scene);
    if (party.length === 0 && !scene.solo_mode) {
      const goSolo = await dialogStore.confirm(
        t.needParty,
        t.soloModeHint,
        t.solo,
        t.cancel,
        false
      );
      if (!goSolo) return;
      scene.solo_mode = true;
      stageStore.saveToStorage();
    }
    const check = stageStore.validateParty(sceneId);
    if (!check.ok) {
      const go = await dialogStore.confirm(
        t.brokenTitle,
        `${t.brokenText}\n${check.broken.join(', ')}`,
        t.startWithout,
        t.cancel,
        false
      );
      if (!go) return;
      stageStore.stripBrokenMembers(sceneId);
    }
    try {
      await stageStore.startSession(sceneId, true);
    } catch (e) {
      sow_toast(String((e as Error)?.message || e), 'Soul Stage', 'error', 3000);
    }
    } finally {
      lobbyBusy = false;
      recoveryCount = stageStorage.listCorruptBackups().length;
    }
  }
  async function handleRestartScene(sceneId: string) {
    if (!stageReady || lobbyBusy) return;
    const scene = stageStore.scenes[sceneId];
    if (!scene) return;
    const t = i18n.t.stage;
    const ok = await dialogStore.confirm(
      t.restartStoryTitle,
      `${t.restartStoryConfirm} «${scene.title || sceneId}»?`,
      t.restartStory,
      t.cancel,
      true
    );
    if (ok) {
      lobbyBusy = true;
      try {
        await stageStore.startSession(sceneId, false);
        sow_toast(t.restartStory, 'Soul Stage', 'info', 2500);
      } catch (e) {
        sow_toast(String((e as Error)?.message || e), 'Soul Stage', 'error', 3000);
      } finally {
        lobbyBusy = false;
      }
    }
  }
  async function handleDeleteScene(sceneId: string) {
    if (!stageReady || lobbyBusy) return;
    const t = i18n.t.stage;
    const scene = stageStore.scenes[sceneId];
    const ok = await dialogStore.confirm(
      t.deleteStoryTitle,
      `${t.deleteStoryConfirm} «${scene?.title || sceneId}»?`,
      t.delete,
      t.cancel,
      true
    );
    if (ok) {
      lobbyBusy = true;
      try {
        stageStore.deleteScene(sceneId);
      } catch (e) {
        sow_toast(String((e as Error)?.message || e), 'Soul Stage', 'error', 3000);
      } finally {
        lobbyBusy = false;
      }
    }
  }
  async function handleMoveToFolder(sceneId: string, title: string) {
    const t = i18n.t.stage;
    const folders = Object.keys(stageStore.sceneFolders);
    if (folders.length === 0) {
      const create = await dialogStore.confirm(t.noShelves, '', t.createShelfFirst, t.cancel, false);
      if (create) await handleCreateFolder();
      return;
    }
    const picked = await dialogStore.select(
      t.moveToShelf,
      `«${title}»`,
      [t.removeFromShelf, ...folders],
      ''
    );
    if (!picked) return;
    if (picked === t.removeFromShelf) {
      stageStore.removeSceneFromFolders(sceneId);
    } else {
      stageStore.moveSceneToFolder(sceneId, picked);
    }
  }
  async function handleExportScene(sceneId: string, title: string) {
    try {
      const saved = await stageStore.exportScenePackage(sceneId);
      if (!saved) return;
      sow_toast(i18n.t.stage.exportSuccess.replace('{name}', title), 'Soul Stage', 'success', 2500);
      appLogger.info('Soul Stage', `Stage package exported: ${String(saved).slice(-120)}`);
    } catch (err) {
      logStagePackageFailure('export', err);
      sow_toast(i18n.t.stage.exportFail.replace('{error}', (err as any)?.message || String(err)), 'Soul Stage', 'error', 4000);
    }
  }
  function handleImportSceneFile(e: Event) {
    if (!stageReady) return;
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    void (async () => {
      try {
        const scene = await stageStore.importScenePackage(file);
        sow_toast(i18n.t.stage.importSuccess.replace('{name}', scene.title), 'Soul Stage', 'success', 2500);
      } catch (err) {
        logStagePackageFailure('import', err);
        sow_toast(i18n.t.stage.importFail.replace('{error}', (err as any)?.message || String(err)), 'Soul Stage', 'error', 4000);
      } finally {
        input.value = '';
      }
    })();
  }
  let browserFileInput: HTMLInputElement | null = $state(null);
  async function handleImportClick() {
    if (!stageReady) return;
    if (!isTauri()) {
      browserFileInput?.click();
      return;
    }
    try {
      const picked = await pickFile({
        title: i18n.t.stage.import,
        filters: [{ name: 'Soul Stage', extensions: ['soul_stage', 'json'] }],
      });
      if (!picked) return;
      const scene = /\.json$/i.test(picked)
        ? await stageStore.importScenePackage(await readTextFile(picked))
        : await stageStore.importScenePackage(picked);
      sow_toast(i18n.t.stage.importSuccess.replace('{name}', scene.title), 'Soul Stage', 'success', 2500);
    } catch (err) {
      logStagePackageFailure('import', err);
      sow_toast(i18n.t.stage.importFail.replace('{error}', (err as any)?.message || String(err)), 'Soul Stage', 'error', 4000);
    }
  }
  function importPreset(preset: StagePresetDefinition) {
    const clone = migrateSceneV1toV2(instantiatePresetScene(preset, isRu));
    stageStore.scenes[clone.id] = clone;
    stageStore.saveToStorage();
    showPresetModal = false;
    sow_toast(i18n.t.stage.importSuccess.replace('{name}', clone.title), 'Soul Stage', 'success', 2500);
  }
</script>
<div class="h-full flex flex-col text-[var(--text-primary)] overflow-hidden font-sans">
  <header class="p-5 border-b border-[var(--glass-border)] bg-black/15 backdrop-blur-md flex items-center justify-between shrink-0 gap-3 flex-wrap">
    <div class="min-w-0">
      <h1 class="text-xl font-black tracking-tight text-white flex items-center gap-2">
        <Dices class="w-5 h-5 text-[var(--accent)] shrink-0" />
        <span class="truncate">{i18n.t.stage.title}</span>
      </h1>
      <p class="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
        {i18n.t.stage.subtitle}
      </p>
    </div>
    <div class="flex items-center gap-2.5 shrink-0">
      <SowSearch
        bind:value={searchTerm}
        placeholder={i18n.t.stage.searchPlaceholder}
        class="w-36 sm:w-48 xl:w-56"
      />
      <button
        class="h-9 px-2.5 rounded-xl text-xs font-semibold border border-[var(--glass-border)] bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-primary)] transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
        disabled={!stageReady}
        onclick={() => (showPresetModal = true)}
        use:tooltip={{ text: i18n.t.stage.loadPreset, position: 'top' }}
      >
        <Flame class="w-3.5 h-3.5 text-[var(--accent)]" />
        <span class="hidden md:inline">{i18n.t.stage.loadPreset}</span>
      </button>

      <button
        type="button"
        class="h-9 px-2.5 rounded-xl text-xs font-medium border border-[var(--glass-border)] bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-primary)] transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
        disabled={!stageReady}
        onclick={() => void handleImportClick()}
        aria-label={i18n.t.stage.import}
        use:tooltip={{ text: i18n.t.stage.import, position: 'top' }}
      >
        <Upload class="w-3.5 h-3.5" />
        <span class="hidden xl:inline">{i18n.t.stage.import}</span>
      </button>
      <button
        type="button"
        class="h-9 px-2.5 rounded-xl text-xs font-medium border border-[var(--glass-border)] bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-primary)] transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed relative"
        disabled={!stageReady}
        onclick={() => {
          recoveryCount = stageStorage.listCorruptBackups().length;
          showRecoveryModal = true;
        }}
        aria-label={i18n.t.stage.recoveryTitle}
        use:tooltip={{ text: i18n.t.stage.recoveryTitle, position: 'top' }}
      >
        <LifeBuoy class="w-3.5 h-3.5" />
        {#if recoveryCount > 0}
          <span class="min-w-[16px] h-4 px-1 rounded-full bg-[var(--warning)] text-[10px] font-bold text-black flex items-center justify-center">
            {recoveryCount}
          </span>
        {/if}
      </button>
      <input
        type="file"
        accept=".soul_stage,.json"
        aria-hidden="true"
        tabindex={-1}
        class="sr-only"
        bind:this={browserFileInput}
        onchange={handleImportSceneFile}
      />
      <button
        class="h-9 px-2.5 rounded-xl text-xs font-medium border border-[var(--glass-border)] bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-primary)] transition-all hidden md:flex items-center gap-1.5 cursor-pointer"
        onclick={handleCreateFolder}
        use:tooltip={{ text: i18n.t.stage.newShelfTitle, position: 'top' }}
      >
        <Folder class="w-3.5 h-3.5" />
        <span class="hidden xl:inline">{i18n.t.stage.shelf}</span>
      </button>
      <button
        class="h-9 px-3.5 rounded-xl text-xs font-bold bg-[var(--accent)] text-[var(--accent-foreground)] hover:brightness-110 transition-all flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        disabled={!stageReady}
        onclick={handleCreateScene}
        use:tooltip={{ text: i18n.t.stage.newScene, position: 'top' }}
      >
        <Plus class="w-3.5 h-3.5" />
        <span class="hidden sm:inline">{i18n.t.stage.newScene}</span>
      </button>
    </div>
  </header>
  {#if stageStore.initError}
    <div role="alert" class="mx-6 mt-4 px-4 py-2.5 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 text-xs text-[var(--danger)]">
      <span class="font-bold">{i18n.t.stage.stageLoadError}</span> {stageStore.initError}
    </div>
  {:else if !stageReady}
    <div role="status" aria-live="polite" class="mx-6 mt-4 px-4 py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--surface-glass)] text-xs text-[var(--text-muted)]">
      {i18n.t.stage.stageLoading}
    </div>
  {/if}
  <main class="flex-1 overflow-y-auto p-6 space-y-6 min-w-0 sow-scroll">

    <div class="flex items-center gap-4 overflow-x-auto pb-1 no-scrollbar scrollbar-none">
      <button
        type="button"
        class="pb-1 border-b-2 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors {selectedFolder === null
          ? 'border-[var(--accent)] text-[var(--text-primary)]'
          : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
        aria-pressed={selectedFolder === null}
        onclick={() => (selectedFolder = null)}
      >
        <Dices class="w-3.5 h-3.5 opacity-80" />
        {i18n.t.stage.allStories} ({Object.keys(stageStore.scenes).length})
      </button>
      {#each Object.keys(stageStore.sceneFolders) as folderName}
        {@const count = stageStore.sceneFolders[folderName]?.length || 0}

        <div
          class="group shrink-0 flex items-center gap-0.5 border-b-2 transition-colors {selectedFolder === folderName
            ? 'border-[var(--accent)]'
            : 'border-transparent'}"
        >
          <button
            type="button"
            class="pb-1 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors {selectedFolder === folderName
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
            aria-pressed={selectedFolder === folderName}
            onclick={() => (selectedFolder = selectedFolder === folderName ? null : folderName)}
          >
            <Folder class="w-3 h-3 opacity-80 shrink-0" />
            <span class="truncate max-w-[140px]">{folderName} ({count})</span>
          </button>
          <div class="flex items-center gap-0.5 pb-0.5 transition-opacity {selectedFolder === folderName ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'}">
            <button
              type="button"
              class="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer"
              aria-label={i18n.t.stage.renameShelfTitle.replace('{name}', folderName)}
              onclick={(e) => { e.stopPropagation(); void handleRenameFolder(folderName); }}
              use:tooltip={{ text: i18n.t.stage.renameShelfTitle, position: 'top' }}
            >
              <Pencil class="w-3 h-3" />
            </button>
            <button
              type="button"
              class="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger)]/15 transition-colors cursor-pointer"
              aria-label={i18n.t.stage.deleteShelfTitle.replace('{name}', folderName)}
              onclick={(e) => { e.stopPropagation(); void handleDeleteFolder(folderName); }}
              use:tooltip={{ text: i18n.t.stage.deleteShelfTitle, position: 'top' }}
            >
              <Trash2 class="w-3 h-3" />
            </button>
          </div>
        </div>
      {/each}
      {#if totalQuests > 0}
        <span class="ml-auto text-[11px] text-[var(--text-muted)] font-mono shrink-0 hidden sm:block">
          {totalQuests} {i18n.t.stage.questsTotal}
        </span>
      {/if}
    </div>
    {#if featuredScene}
      {@const fPartyIds = sceneParty(featuredScene)}
      {@const fPartyNames = scenePartyNames(featuredScene)}
      {@const fIsPinned = stageStore.pinnedSceneId === featuredScene.id}
      {@const fLast = formatLastPlayed(featuredScene.last_played)}
      <div class="bg-[var(--surface-glass-card)] rounded-2xl overflow-hidden border border-[var(--glass-border)] relative group">
        <div class="min-h-[14rem] sm:min-h-[16rem] relative flex items-end overflow-hidden">
          <div class="absolute inset-0 bg-gradient-to-br from-[var(--accent)]/20 via-[var(--bg-secondary)] to-[var(--bg-base)]"></div>
              {#if featuredScene.starting_bg}
                <img
                  src={resolveAvatarUrl(featuredScene.starting_bg)}
                  alt=""
                  onerror={(e) => lobbyBgFailed(e, featuredScene.starting_bg)}
              class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
            />
          {/if}
          <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent"></div>
          <div class="absolute top-3 left-4 right-4 flex items-center gap-2 flex-wrap">
            {#if fIsPinned}
              <span class="flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)]">
                <Pin class="w-3 h-3" /> {i18n.t.stage.pinnedTop}
              </span>
            {/if}
            {#if isDiceActive(featuredScene)}
              <span class="flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-black/70 text-[var(--accent)]">
                <Dices class="w-3 h-3" /> {i18n.t.stage.dice}
              </span>
            {/if}
            {#if featuredHasSave}
              <span class="flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-black/70 text-white">
                <History class="w-3 h-3" /> {i18n.t.stage.savedCampaign}{featuredTurn ? ` • ${i18n.t.stage.turnWord} #${featuredTurn}` : ''}
              </span>
            {/if}
            {#if fLast}
              <span class="text-[11px] text-white/75 font-medium ml-auto">
                {i18n.t.stage.lastPlayed}: {fLast}
              </span>
            {/if}
          </div>
          <div class="relative p-6 pt-12 w-full flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div class="min-w-0 max-w-2xl space-y-1.5">
              <span class="text-[11px] text-white/90 font-medium">
                {[
                  featuredScene.starting_location,
                  timeLabel(featuredScene.time_of_day),
                  genreLabel(featuredScene.genre || featuredScene.gm_tone),
                ]
                  .filter((v) => v && v !== '—')
                  .join(' • ')}
              </span>
              <h2 class="text-2xl sm:text-3xl font-black text-white leading-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                {featuredScene.title}
              </h2>
              <p class="text-xs text-white/80 line-clamp-2 max-w-xl leading-relaxed">
                {featuredScene.description || '—'}
              </p>
              <div class="flex items-center gap-3 flex-wrap pt-1 text-[11px] text-white/80">
                <span class="flex items-center gap-1.5">
                  <span class="flex -space-x-1.5">
                    {#each fPartyIds.slice(0, 4) as charId, idx}
                      {@const avatar = partyAvatarUrl(charId)}
                      <span class="w-5 h-5 rounded-full overflow-hidden bg-black/60 border border-white/30 flex items-center justify-center text-[9px] font-bold">
                        {#if avatar}
                          <img src={avatar} alt={fPartyNames[idx] || charId} class="w-full h-full object-cover" />
                        {:else}
                          <User class="w-3 h-3" />
                        {/if}
                      </span>
                    {/each}
                  </span>
                  <span>{fPartyIds.length === 0 ? i18n.t.stage.solo : `${fPartyNames.slice(0, 3).join(', ')}${fPartyIds.length > 3 ? ` +${fPartyIds.length - 3}` : ''}`}</span>
                </span>
                <span class="flex items-center gap-1"><ScrollText class="w-3 h-3" /> {featuredScene.quests?.length || 0}</span>
                <span class="flex items-center gap-1"><Clock class="w-3 h-3" /> {featuredScene.clocks?.length || 0}</span>
              </div>
            </div>
            <div class="flex flex-col gap-2 shrink-0">
              <div class="flex items-center gap-2">
                <button
                  class="p-2.5 rounded-xl border border-white/20 bg-black/40 hover:bg-black/60 text-white transition-all cursor-pointer backdrop-blur-sm"
                  onclick={() => stageStore.togglePinnedScene(featuredScene.id)}
                  use:tooltip={{ text: fIsPinned ? i18n.t.stage.unpinScene : i18n.t.stage.pinScene, position: 'top' }}
                  aria-pressed={fIsPinned}
                  aria-label={fIsPinned ? i18n.t.stage.unpinScene : i18n.t.stage.pinScene}
                >
                  {#if fIsPinned}
                    <PinOff class="w-4 h-4" />
                  {:else}
                    <Pin class="w-4 h-4" />
                  {/if}
                </button>
                <button
                  class="p-2.5 rounded-xl border border-white/20 bg-black/40 hover:bg-black/60 text-white transition-all cursor-pointer backdrop-blur-sm"
                  onclick={() => handleEditScene(featuredScene.id)}
                  use:tooltip={{ text: i18n.t.stage.editStory, position: 'top' }}
                >
                  <Edit class="w-4 h-4" />
                </button>
                <button
                  class="px-6 py-3 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] text-sm font-bold flex items-center gap-2 hover:brightness-110 active:scale-95 transition-all shadow-lg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  disabled={!stageReady}
                  onclick={() => handlePlayScene(featuredScene.id)}
                >
                  <Play class="w-4 h-4 fill-current" />
                  {featuredHasSave ? i18n.t.stage.continueStory : i18n.t.stage.quickPlay}
                </button>
              </div>
              <div class="flex items-center gap-1 justify-end">
                <button
                  type="button"
                  class="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  onclick={() => handleRestartScene(featuredScene.id)}
                  use:tooltip={{ text: i18n.t.stage.restartStory, position: 'top' }}
                  aria-label={i18n.t.stage.restartStory}
                >
                  <RotateCcw class="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  class="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  onclick={() => handleMoveToFolder(featuredScene.id, featuredScene.title)}
                  use:tooltip={{ text: i18n.t.stage.moveToShelf, position: 'top' }}
                  aria-label={i18n.t.stage.moveToShelf}
                >
                  <Folder class="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  class="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  onclick={() => handleExportScene(featuredScene.id, featuredScene.title)}
                  use:tooltip={{ text: i18n.t.stage.exportPackage, position: 'top' }}
                  aria-label={i18n.t.stage.exportPackage}
                >
                  <Download class="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  class="p-2 rounded-lg text-white/70 hover:text-[var(--danger)] hover:bg-[var(--danger)]/20 transition-colors cursor-pointer"
                  onclick={() => handleDeleteScene(featuredScene.id)}
                  use:tooltip={{ text: i18n.t.stage.deleteStory, position: 'top' }}
                  aria-label={i18n.t.stage.deleteStory}
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    {/if}
    {#if displayedScenes.length === 0}
      <div class="flex-1 min-h-[320px] flex flex-col items-center justify-center text-center gap-3 py-14 rounded-2xl border border-dashed border-[var(--glass-border)] bg-[var(--surface-glass)]">
        <div class="w-16 h-16 rounded-2xl bg-[var(--accent)]/10 border border-[var(--accent)]/20 flex items-center justify-center">
          <Dices class="w-8 h-8 text-[var(--accent)]" />
        </div>
        <p class="text-sm font-bold text-[var(--text-primary)]">{i18n.t.stage.emptyTitle}</p>
        <p class="text-xs text-[var(--text-muted)] max-w-[380px] leading-relaxed">
          {searchTerm || selectedFolder ? i18n.t.stage.emptyHintSearch : i18n.t.stage.emptyHint}
        </p>

        {#if !searchTerm && selectedFolder}
          <button
            type="button"
            class="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            onclick={() => (selectedFolder = null)}
          >
            {i18n.t.stage.allStories}
          </button>
        {/if}
        {#if !searchTerm}
          <div class="flex items-center gap-2 mt-2">
            <button
              class="px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] text-xs font-bold flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shadow-md cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              disabled={!stageReady}
              onclick={handleCreateScene}
            >
              <Plus class="w-4 h-4" /> {i18n.t.stage.createFirst}
            </button>
            <button
              class="px-4 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-primary)] text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              disabled={!stageReady}
              onclick={() => (showPresetModal = true)}
            >
              <Flame class="w-4 h-4 text-[var(--accent)]" /> {i18n.t.stage.loadPreset}
            </button>
          </div>
        {/if}
      </div>
    {:else}
      <div class="grid gap-5" style="grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));">
        {#each otherScenes as scene}
          {@const partyIds = sceneParty(scene)}
          {@const partyNames = scenePartyNames(scene)}
          {@const partyCount = partyIds.length}
          {@const hasSave = stageStore.hasPersistedSession(scene.id)}
          {@const savedTurn = hasSave ? stageStore.persistedTurn(scene.id) : null}
          {@const brokenParty = stageStore.validateParty(scene.id).broken}
          <div class="bg-[var(--surface-glass-card)] rounded-2xl overflow-hidden flex flex-col group border border-[var(--glass-border)] transition-all hover:border-[var(--accent)]/40 shadow-sm">
            <button
              class="h-44 relative overflow-hidden flex items-center justify-center shrink-0 text-left w-full cursor-pointer"
              onclick={() => handlePlayScene(scene.id)}
              use:tooltip={{ text: i18n.t.stage.play, position: 'top' }}
            >
              {#if scene.starting_bg}
                <img
                  src={resolveAvatarUrl(scene.starting_bg)}
                  alt=""
                  onerror={(e) => lobbyBgFailed(e, scene.starting_bg)}
                  class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              {:else}
                <div class="absolute inset-0 bg-gradient-to-br from-[var(--accent)]/15 via-[var(--bg-secondary)] to-[var(--bg-base)]"></div>
                <Dices class="w-12 h-12 text-[var(--accent)]/30 relative" />
              {/if}
              <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none"></div>
              {#if stageStore.pinnedSceneId === scene.id}
                <span class="absolute top-2.5 left-2.5 flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)]">
                  <Pin class="w-3 h-3" /> {i18n.t.stage.pinnedTop}
                </span>
              {/if}
              {#if isDiceActive(scene)}

                <span class="absolute top-2.5 right-2.5 flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-black/70 text-[var(--accent)]">
                  <Dices class="w-3 h-3" /> {i18n.t.stage.dice}
                </span>
              {/if}
              <div class="absolute bottom-0 inset-x-0 p-3.5 pr-3 text-left">
                <h3 class="text-base font-black text-white leading-tight line-clamp-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                  {scene.title}
                </h3>
                <p class="text-[11px] text-white/75 truncate mt-0.5">
                  {partyCount === 0 ? i18n.t.stage.solo : `${i18n.t.stage.party}: ${partyNames.slice(0, 3).join(', ')}${partyCount > 3 ? ` +${partyCount - 3}` : ''}`}
                </p>
              </div>
            </button>
            <div class="flex items-center gap-2 px-4 pt-3">
              <div class="flex -space-x-2 items-center">
                {#each partyIds.slice(0, 5) as charId, idx}
                  {@const avatar = partyAvatarUrl(charId)}
                  {@const charName = partyNames[idx] || charId}
                  <div
                    class="w-7 h-7 rounded-full bg-[var(--bg-secondary)] border-2 border-[var(--bg-base)] flex items-center justify-center text-[10px] font-bold overflow-hidden shadow-sm"
                    use:tooltip={{ text: charName, position: 'top' }}
                  >
                    {#if avatar}
                      <img src={avatar} alt={charName} class="w-full h-full object-cover" />
                    {:else}
                      <User class="w-3.5 h-3.5 text-[var(--accent)]" />
                    {/if}
                  </div>
                {/each}
                {#if partyCount > 5}
                  <div class="w-7 h-7 rounded-full bg-[var(--bg-secondary)] border-2 border-[var(--bg-base)] flex items-center justify-center text-[11px] font-bold text-[var(--text-muted)]">
                    +{partyCount - 5}
                  </div>
                {/if}
              </div>

              <div class="flex items-center gap-3 flex-wrap ml-auto text-[11px] text-[var(--text-muted)]">
                {#if savedTurn != null}
                  <span class="flex items-center gap-1 text-[var(--accent)]" title={i18n.t.stage.savedTurn}>
                    <History class="w-3 h-3" /> {i18n.t.stage.turnWord} {savedTurn}
                  </span>
                {/if}
                {#if scene.last_played}
                  <span class="flex items-center gap-1" title={i18n.t.stage.lastPlayed}>
                    <Clock class="w-3 h-3" /> {formatLastPlayed(scene.last_played)}
                  </span>
                {/if}
                {#if brokenParty.length > 0}
                  <span
                    class="flex items-center gap-1 text-[var(--warning)]"
                    title={`${i18n.t.stage.brokenText} ${brokenParty.join(', ')}`}
                  >
                    <AlertTriangle class="w-3 h-3" /> {i18n.t.stage.brokenTitle}
                  </span>
                {/if}
                <span class="flex items-center gap-1">
                  <ScrollText class="w-3 h-3" /> {scene.quests?.length || 0}
                </span>
                <span class="flex items-center gap-1">
                  <Clock class="w-3 h-3" /> {scene.clocks?.length || 0}
                </span>
              </div>
            </div>
            <div class="px-4 pb-4 pt-2 flex-1 flex flex-col gap-2.5 min-w-0">
              <p class="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed min-h-[2em]">
                {scene.description || '…'}
              </p>
              <div class="pt-2.5 mt-auto border-t border-[var(--glass-border)] flex items-center gap-1.5">
                <button
                  class="p-2 rounded-lg hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer {stageStore.pinnedSceneId === scene.id ? 'text-[var(--accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}"
                  onclick={() => stageStore.togglePinnedScene(scene.id)}
                  use:tooltip={{ text: stageStore.pinnedSceneId === scene.id ? i18n.t.stage.unpinScene : i18n.t.stage.pinScene, position: 'top' }}
                  aria-pressed={stageStore.pinnedSceneId === scene.id}
                  aria-label={stageStore.pinnedSceneId === scene.id ? i18n.t.stage.unpinScene : i18n.t.stage.pinScene}
                >
                  {#if stageStore.pinnedSceneId === scene.id}
                    <PinOff class="w-3.5 h-3.5" />
                  {:else}
                    <Pin class="w-3.5 h-3.5" />
                  {/if}
                </button>
                <button
                  class="p-2 rounded-lg hover:bg-[var(--surface-glass-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  onclick={() => handleEditScene(scene.id)}
                  use:tooltip={{ text: i18n.t.stage.editStory, position: 'top' }}
                  aria-label={`${i18n.t.stage.editStory}: ${scene.title}`}
                >
                  <Edit class="w-3.5 h-3.5" />
                </button>
                <button
                  class="p-2 rounded-lg hover:bg-[var(--surface-glass-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  onclick={() => handleMoveToFolder(scene.id, scene.title)}
                  use:tooltip={{ text: i18n.t.stage.moveToShelf, position: 'top' }}
                  aria-label={`${i18n.t.stage.moveToShelf}: ${scene.title}`}
                >
                  <Folder class="w-3.5 h-3.5" />
                </button>
                <button
                  class="p-2 rounded-lg hover:bg-[var(--surface-glass-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  onclick={() => handleExportScene(scene.id, scene.title)}
                  use:tooltip={{ text: i18n.t.stage.exportPackage, position: 'top' }}
                  aria-label={`${i18n.t.stage.exportPackage}: ${scene.title}`}
                >
                  <Download class="w-3.5 h-3.5" />
                </button>
                <button
                  class="p-2 rounded-lg hover:bg-[var(--danger)]/15 text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors cursor-pointer"
                  onclick={() => handleDeleteScene(scene.id)}
                  use:tooltip={{ text: i18n.t.stage.deleteStory, position: 'top' }}
                  aria-label={`${i18n.t.stage.deleteStory}: ${scene.title}`}
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
                <button
                  class="ml-auto flex-1 px-3.5 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  disabled={!stageReady}
                  onclick={() => handlePlayScene(scene.id)}
                >
                  <Play class="w-3 h-3 fill-current" /> {hasSave ? i18n.t.stage.continueStory : i18n.t.stage.play}
                </button>
                <button
                  type="button"
                  class="p-2 rounded-lg hover:bg-[var(--surface-glass-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  disabled={!stageReady}
                  onclick={() => handleRestartScene(scene.id)}
                  use:tooltip={{ text: i18n.t.stage.restartStory, position: 'top' }}
                  aria-label={i18n.t.stage.restartStory}
                >
                  <RotateCcw class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </main>
</div>
{#if showPresetModal}
  <StagePresetModal
    onpick={(preset) => { showPresetModal = false; importPreset(preset); }}
    onclose={() => (showPresetModal = false)}
  />
{/if}
{#if showRecoveryModal}
  <StageRecoveryModal
    onclose={() => {
      showRecoveryModal = false;
      recoveryCount = stageStorage.listCorruptBackups().length;
    }}
  />
{/if}
