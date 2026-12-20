<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import { isTauri, listSowLiveModels, getCharacterShard, openVisualModelsFolder, saveBinaryFile, getAppRootDir, getInstallRootDir, deleteSowLiveModel, makePortableStoredPath } from '../../ipc';
  import { charactersStore } from '../../stores/characters.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { convertFileSrc } from '@tauri-apps/api/core';
  import { parseZipEntries, inflateEntry } from '../../sowlive/loader';
  import { zipBlobs } from '../../sowlive/studio';
  import { Download, Upload, Eye, FolderOpen, UserCheck, Trash2, ScanFace, RefreshCw, Plus, Search, Pencil } from 'lucide-svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { isExternalUrl } from '../../utils/file-url';

  interface Props {
    onPreview?: ((path: string) => void) | null;
    onCreate?: (() => void) | null;
    onEdit?: ((path: string) => void) | null;
  }
  let { onPreview = null, onCreate = null, onEdit = null }: Props = $props();
  const t = $derived(i18n.t.creator);

  interface GalleryItem {
    path: string;
    name: string;
    isFile: boolean;
    license: string;
    coverUrl: string | null;
  }

  type GalleryFilter = 'all' | 'file' | 'folder';
  let items = $state<GalleryItem[]>([]);
  let loading = $state(false);
  let search = $state('');
  let formatFilter = $state<GalleryFilter>('all');
  const fileCount = $derived(items.filter((item) => item.isFile).length);
  const folderCount = $derived(items.length - fileCount);
  const filtering = $derived(!!search.trim() || formatFilter !== 'all');
  const filteredItems = $derived.by(() => {
    const needle = search.trim().toLowerCase();
    return items.filter((item) => {
      if (needle && !item.name.toLowerCase().includes(needle)) return false;
      if (formatFilter === 'file' && !item.isFile) return false;
      if (formatFilter === 'folder' && item.isFile) return false;
      return true;
    });
  });
  function clearFilters() {
    search = '';
    formatFilter = 'all';
  }
  let assignFor = $state<string | null>(null);
  let assignChar = $state('');
  let deleteArm = $state('');
  let busy = $state<string | null>(null);
  let refreshToken = 0;

  async function fetchBlob(url: string): Promise<Blob | null> {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      return await res.blob();
    } catch {
      return null;
    }
  }

  function objectUrl(blob: Blob | null): string | null {
    if (!blob) return null;
    try {
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  }

  import { modelCover } from '../../sowlive/preview';
  async function resolveCover(path: string, isFile: boolean): Promise<{ license: string; coverUrl: string | null }> {
    if (!isTauri()) return { license: '', coverUrl: null };
    try {
      if (isFile) {
        const blob = await fetchBlob(convertFileSrc(path));
        if (!blob) return { license: '', coverUrl: null };
        const entries = parseZipEntries(await blob.arrayBuffer());
        const find = async (suffix: string) => {
          const e = entries.find((x) => x.name.toLowerCase().endsWith(suffix));
          if (!e) return null;
          return new Blob([(await inflateEntry(e)) as unknown as BlobPart]);
        };
        const modelBlob = await find('model.json');
        let license = '';
        if (modelBlob) {
          try {
            const raw = JSON.parse(await modelBlob.text()) as { meta?: { license?: { id?: string } }; name?: string };
            license = raw.meta?.license?.id || '';
          } catch {}
        }
        const cover = await modelCover({kind:'zip', blob}).catch(() => null) || (await find('cover.webp')) || (await find('cover.png'));
        if (cover) return { license, coverUrl: objectUrl(cover) };
        const firstTex = entries.find((x) => /^textures\/[^/]+\.(webp|png)$/i.test(x.name));
        if (firstTex) {
          const b = new Blob([(await inflateEntry(firstTex)) as unknown as BlobPart]);
          return { license, coverUrl: objectUrl(b) };
        }
        return { license, coverUrl: null };
      }
      const base = convertFileSrc(path.replace(/[/\\]+$/, ''));
      const toUrl = (p: string) => (isExternalUrl(p) ? p : `${base}/${p.replace(/^\/+/, '')}`);
      let license = '';
      let tex: string | undefined;
      const modelBlob = await fetchBlob(toUrl('model.json'));
      if (modelBlob) {
        try {
          const raw = JSON.parse(await modelBlob.text()) as { meta?: { license?: { id?: string } }; layers?: Array<{ texture?: string }> };
          license = raw.meta?.license?.id || '';
          tex = raw.layers?.map((l) => l.texture).find((x): x is string => typeof x === 'string');
        } catch {}
      }
      const cover = await modelCover({kind:'url', url:toUrl('model.json')}).catch(() => null) || (await fetchBlob(toUrl('cover.webp'))) || (await fetchBlob(toUrl('cover.png')));
      if (cover) return { license, coverUrl: objectUrl(cover) };
      if (tex) {
        const tb = await fetchBlob(toUrl(tex));
        return { license, coverUrl: objectUrl(tb) };
      }
      return { license, coverUrl: null };
    } catch {
      return { license: '', coverUrl: null };
    }
  }

  function revokeCovers(list: GalleryItem[]): void {
    for (const old of list) {
      if (old.coverUrl) {
        try {
          URL.revokeObjectURL(old.coverUrl);
        } catch {}
      }
    }
  }

  async function refresh() {
    if (!isTauri()) {
      items = [];
      return;
    }
    loading = true;
    const token = ++refreshToken;
    try {
      const list = await listSowLiveModels();
      list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
      const next = await Promise.all(
        list.map(async (entry): Promise<GalleryItem> => {
          const isFile = /\.(sowlive|zip)$/i.test(entry.path);
          const { license, coverUrl } = await resolveCover(entry.path, isFile);
          return { path: entry.path, name: entry.name, isFile, license, coverUrl };
        }),
      );
      if (token !== refreshToken) {
        revokeCovers(next);
        return;
      }
      revokeCovers(items);
      items = next;
    } finally {
      if (token === refreshToken) loading = false;
    }
  }

  async function share(item: GalleryItem) {
    if (busy) return;
    busy = item.path;
    try {
      if (item.isFile) {
        const blob = await fetchBlob(convertFileSrc(item.path));
        if (!blob) throw new Error(t.sowliveGalleryReadFailed);
        download(blob, `${item.name}.sowlive`);
        return;
      }
      const base = convertFileSrc(item.path.replace(/[/\\]+$/, ''));
      const modelBlob = await fetchBlob(`${base}/model.json`);
      if (!modelBlob) throw new Error(t.sowliveGalleryReadFailed);
      const raw = JSON.parse(await modelBlob.text()) as {
        layers?: Array<{ texture?: string; frames?: string[] }>;
        expressions?: Array<{ id?: string }>;
        motions?: Array<{ id?: string }>;
      };
      const files = new Map<string, Blob>([['model.json', modelBlob]]);
      for (const tex of raw.layers?.flatMap((l) => [l.texture, ...(l.frames || [])]).filter((x): x is string => typeof x === 'string' && !!x) || []) {
        const b = await fetchBlob(isExternalUrl(tex) ? tex : `${base}/${tex.replace(/^\/+/, '')}`);
        if (b) files.set(tex, b);
      }
      for (const ref of raw.expressions || []) {
        const id = typeof ref?.id === 'string' ? ref.id.toLowerCase() : '';
        if (!id) continue;
        const b = await fetchBlob(`${base}/expressions/${id}.sowexp.json`);
        if (b) files.set(`expressions/${id}.sowexp.json`, b);
      }
      for (const ref of raw.motions || []) {
        const id = typeof ref?.id === 'string' ? ref.id.toLowerCase() : '';
        if (!id) continue;
        const b = await fetchBlob(`${base}/motions/${id}.sowmotion.json`);
        if (b) files.set(`motions/${id}.sowmotion.json`, b);
      }
      const cover = await fetchBlob(`${base}/cover.webp`);
      if (cover) files.set('cover.webp', cover);
      const zip = await zipBlobs(files);
      download(zip, `${item.name}.sowlive`);
    } catch (e) {
      sow_toast(e instanceof Error ? e.message : String(e), t.sowliveGalleryTitle, 'error');
    } finally {
      busy = null;
    }
  }

  function download(blob: Blob, name: string) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  let importInput = $state<HTMLInputElement | null>(null);

  async function onImportPicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!isTauri()) {
      sow_toast(t.sowliveGalleryImportFailed, t.sowliveGalleryTitle, 'error', 3000);
      return;
    }
    try {
      const root = await getAppRootDir();
      const safe = file.name.replace(/[^\w.\-]+/g, '_');
      await saveBinaryFile(`${root.replace(/[/\\]+$/, '')}/assets/emotions/sowlive/${safe}`, new Uint8Array(await file.arrayBuffer()));
      sow_toast(t.sowliveGalleryImported.replace('{name}', safe), t.sowliveGalleryTitle, 'success', 2500);
      await refresh();
    } catch (err) {
      sow_toast(err instanceof Error ? err.message : String(err), t.sowliveGalleryTitle, 'error', 4000);
    }
  }

  async function assign(item: GalleryItem) {
    if (!assignChar) return;
    busy = item.path;
    try {
      const shard = await getCharacterShard(assignChar);
      if (!shard) throw new Error(t.sowliveGalleryCharMissing);
      const patch = shard as unknown as Record<string, unknown>;
      patch.sowlive_model = makePortableStoredPath(item.path, await getInstallRootDir());
      patch.current_sow_system_mode = 'SoW Live';
      await charactersStore.saveCharacter(shard, assignChar, { originalName: assignChar, allowOverwrite: true });
      const active = charactersStore.activeShard as Record<string, unknown> | null;
      const activeName = String((active as any)?.character_name || charactersStore.activeCharacter?.name || '');
      if (active && activeName === assignChar) {
        active.sowlive_model = patch.sowlive_model;
        active.current_sow_system_mode = 'SoW Live';
        const chatCharId = String((active as any)?.id || chatStore.activeCharacter?.id || '');
        if (chatCharId) chatStore.updateCharacter(chatCharId, patch as any);
      }
      assignFor = null;
      sow_toast(t.sowliveGalleryAssigned.replace('{name}', assignChar), t.sowliveGalleryTitle, 'success', 2500);
    } catch (e) {
      sow_toast(e instanceof Error ? e.message : String(e), t.sowliveGalleryTitle, 'error');
    } finally {
      busy = null;
    }
  }

  async function remove(item: GalleryItem) {
    if (busy) return;
    if (deleteArm !== item.path) {
      deleteArm = item.path;
      const armed = item.path;
      setTimeout(() => {
        if (deleteArm === armed) deleteArm = '';
      }, 4000);
      return;
    }
    deleteArm = '';
    busy = item.path;
    try {
      await deleteSowLiveModel(item.path);
      await refresh();
    } catch (e) {
      sow_toast(e instanceof Error ? e.message : String(e), t.sowliveGalleryDelete, 'error', 4000);
    } finally {
      busy = null;
    }
  }

  $effect(() => {
    void refresh();
  });
</script>

<div class="sowlive-gallery">
  <header class="sowlive-library-head">
    <div class="sowlive-library-topline">
      <p class="sowlive-library-context">
        <span class="sowlive-library-brand">SoW Live</span>
        <span class="sowlive-library-dot" aria-hidden="true"></span>
        <span>{t.sowliveGalleryLocal}</span>
      </p>
      <div class="sowlive-library-actions">
        <button
          type="button"
          class="sowlive-library-action"
          onclick={() => void openVisualModelsFolder('sowlive')}
          use:tooltip={{ text: t.sowliveGalleryOpenFolder, position: 'bottom' }}
        >
          <FolderOpen class="w-4 h-4" />
          <span class="hidden sm:inline">{t.sowliveGalleryOpenFolder}</span>
        </button>
        <button
          type="button"
          class="sowlive-library-action icon"
          onclick={() => void refresh()}
          disabled={loading}
          use:tooltip={{ text: t.sowliveGalleryRefresh, position: 'bottom' }}
          aria-label={t.sowliveGalleryRefresh}
        >
          <RefreshCw class="w-4 h-4 {loading ? 'animate-spin' : ''}" />
        </button>
        <button type="button" class="sowlive-library-import" onclick={() => importInput?.click()}>
          <Upload class="w-4 h-4" />
          <span>{t.sowliveGalleryImport}</span>
        </button>
        <input bind:this={importInput} type="file" class="hidden" accept=".sowlive,.zip" onchange={onImportPicked} />
      </div>
    </div>

    <div class="sowlive-library-main">
      <div class="sowlive-library-copy">
        <h2>{t.sowliveGalleryHeading}</h2>
        <p class="sowlive-library-subtitle">{t.sowliveGallerySubtitle}</p>
      </div>
      <div class="sowlive-library-folio" aria-label="{items.length} {t.sowliveGalleryStatTotal}">
        <strong>{items.length}</strong>
        <span>{t.sowliveGalleryStatTotal}</span>
      </div>
    </div>
  </header>

  <div class="sowlive-gallery-toolbar">
    <label class="sowlive-gallery-search">
      <Search class="w-3.5 h-3.5" />
      <input bind:value={search} placeholder={t.sowliveGallerySearch} />
      {#if search}
        <button type="button" onclick={() => (search = '')} aria-label={t.sowliveGalleryClearSearch}>
          <span aria-hidden="true">×</span>
        </button>
      {/if}
    </label>
    <div class="sowlive-gallery-filters" role="group" aria-label={t.sowliveGalleryFilter}>
      <button type="button" class:active={formatFilter === 'all'} aria-pressed={formatFilter === 'all'} onclick={() => (formatFilter = 'all')}>
        {t.sowliveGalleryAll}<span>{items.length}</span>
      </button>
      <button type="button" class:active={formatFilter === 'file'} aria-pressed={formatFilter === 'file'} onclick={() => (formatFilter = 'file')}>
        {t.sowliveGalleryFiles}<span>{fileCount}</span>
      </button>
      <button type="button" class:active={formatFilter === 'folder'} aria-pressed={formatFilter === 'folder'} onclick={() => (formatFilter = 'folder')}>
        {t.sowliveGalleryFolders}<span>{folderCount}</span>
      </button>
    </div>
    <span class="sowlive-gallery-visible">
      {t.sowliveGalleryShown.replace('{a}', String(filteredItems.length)).replace('{b}', String(items.length))}
    </span>
  </div>

  {#if loading && items.length === 0}
    <div class="sowlive-gallery-grid" aria-busy="true">
      {#each Array(8) as _, i}
        <div class="sowlive-gallery-skeleton" style:animation-delay="{i * 70}ms">
          <div class="sowlive-gallery-skeleton-cover"></div>
          <div class="sowlive-gallery-skeleton-body">
            <span></span>
            <span class="short"></span>
          </div>
        </div>
      {/each}
    </div>
  {:else if items.length === 0}
    <div class="sowlive-gallery-empty">
      <div class="sowlive-gallery-empty-glow"></div>
      <div class="sowlive-gallery-empty-icon"><ScanFace class="w-9 h-9" /></div>
      <p class="sowlive-gallery-kicker">SOW LIVE</p>
      <h3>{t.sowliveGalleryEmpty}</h3>
      <p>{t.sowliveGalleryEmptyHint}</p>
      <div class="sowlive-gallery-empty-actions">
        <button type="button" class="sowlive-gallery-btn accent tall" onclick={() => onCreate?.()}>
          <Plus class="w-4 h-4" />
          {t.sowlivePlayerCreate}
        </button>
        <button type="button" class="sowlive-gallery-btn tall" onclick={() => importInput?.click()}>
          <Upload class="w-4 h-4" />
          {t.sowliveGalleryImport}
        </button>
        <button type="button" class="sowlive-gallery-btn tall" onclick={() => void openVisualModelsFolder('sowlive')}>
          <FolderOpen class="w-4 h-4" />
          {t.sowliveGalleryOpenFolder}
        </button>
      </div>
    </div>
  {:else if filteredItems.length === 0}
    <div class="sowlive-gallery-no-results">
      <Search class="w-7 h-7" />
      <p>{t.sowliveGalleryNoResults}</p>
      {#if filtering}
        <button type="button" class="sowlive-gallery-btn" onclick={clearFilters}>{t.sowliveGalleryClearSearch}</button>
      {/if}
    </div>
  {:else}
    <div class="sowlive-gallery-grid">
      {#each filteredItems as item (item.path)}
        <article class="sowlive-gallery-card" class:busy={busy === item.path}>
          <button
            type="button"
            class="sowlive-gallery-cover"
            onclick={() => onPreview?.(item.path)}
            disabled={busy !== null}
            aria-label="{t.sowliveGalleryPreview}: {item.name}"
          >
            {#if item.coverUrl}
              <img src={item.coverUrl} alt={item.name} draggable="false" />
            {:else}
              <div class="sowlive-gallery-cover-fallback">
                <ScanFace class="w-9 h-9" />
                <span>{t.sowliveGalleryNoCover}</span>
              </div>
            {/if}
            <span class="sowlive-gallery-cover-shade"></span>
            <span class="sowlive-gallery-cover-action">
              <Eye class="w-3.5 h-3.5" />
              {t.sowliveGalleryOpen}
            </span>
          </button>
          <div class="sowlive-gallery-card-body">
            <div class="sowlive-gallery-title-row">
              <div class="sowlive-gallery-title-copy">
                <h3 title={item.name}>{item.name}</h3>
                <p>{item.isFile ? t.sowliveLoadFile : t.sowliveLoadFolder}</p>
              </div>
              <div class="sowlive-gallery-card-tools">
                <button
                  type="button"
                  class="sowlive-gallery-icon-btn"
                  class:active={assignFor === item.path}
                  onclick={() => { assignFor = assignFor === item.path ? null : item.path; assignChar = ''; }}
                  disabled={busy !== null}
                  use:tooltip={{ text: t.sowliveGalleryAssign, position: 'top' }}
                  aria-label="{t.sowliveGalleryAssign}: {item.name}"
                >
                  <UserCheck class="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  class="sowlive-gallery-icon-btn"
                  onclick={() => void share(item)}
                  disabled={busy !== null}
                  use:tooltip={{ text: t.sowliveGalleryShare, position: 'top' }}
                  aria-label="{t.sowliveGalleryShare}: {item.name}"
                >
                  <Download class="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  class="sowlive-gallery-icon-btn danger"
                  class:armed={deleteArm === item.path}
                  onclick={() => void remove(item)}
                  disabled={busy !== null}
                  use:tooltip={{ text: deleteArm === item.path ? t.sowliveGalleryDeleteConfirm : t.sowliveGalleryDelete, position: 'top' }}
                  aria-label="{deleteArm === item.path ? t.sowliveGalleryDeleteConfirm : t.sowliveGalleryDelete}: {item.name}"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div class="sowlive-gallery-card-actions">
              <button type="button" class="sowlive-gallery-open" onclick={() => onPreview?.(item.path)} disabled={busy !== null}>
                <Eye class="w-3.5 h-3.5" />
                {t.sowliveGalleryOpen}
              </button>
              {#if onEdit}
                <button type="button" class="sowlive-gallery-edit" onclick={() => onEdit?.(item.path)} disabled={busy !== null}>
                  <Pencil class="w-3.5 h-3.5" />
                  {t.sowliveGalleryEdit}
                </button>
              {/if}
            </div>
            {#if assignFor === item.path}
              <div class="sowlive-gallery-assign">
                <SowSelect
                  bind:value={assignChar}
                  options={[{ value: '', label: t.sowliveGalleryPickChar }, ...charactersStore.characters.map((c) => ({ value: c.name, label: c.name }))]}
                  class="text-[11px]"
                  searchable
                />
                <button type="button" onclick={() => void assign(item)} disabled={!assignChar || busy !== null}>
                  {t.sowliveGalleryAssignConfirm}
                </button>
              </div>
            {/if}
          </div>
        </article>
      {/each}
    </div>
  {/if}
</div>
<style>
  .sowlive-gallery {
    max-width: 1680px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .sowlive-library-head {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 2px 2px 22px;
    border-bottom: 1px solid var(--glass-border);
  }
  .sowlive-library-head::after {
    content: '';
    position: absolute;
    left: 2px;
    bottom: -1px;
    width: 64px;
    height: 2px;
    border-radius: 2px;
    background: var(--accent);
  }
  .sowlive-library-topline {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
  }
  .sowlive-library-context {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    color: rgba(255,255,255,0.4);
    font-size: 11px;
    font-weight: 500;
  }
  .sowlive-library-brand {
    color: var(--accent-bright);
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  .sowlive-library-dot {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--accent) 70%, transparent);
  }
  .sowlive-library-main {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 28px;
    flex-wrap: wrap;
  }
  .sowlive-library-copy { min-width: 0; }
  .sowlive-library-copy h2 {
    margin: 0;
    color: #fff;
    font-size: clamp(28px, 3.4vw, 42px);
    font-weight: 800;
    line-height: 0.95;
    letter-spacing: -0.04em;
  }
  .sowlive-library-subtitle {
    margin: 10px 0 0;
    max-width: 620px;
    color: rgba(255,255,255,0.44);
    font-size: 12px;
    line-height: 1.6;
  }
  .sowlive-library-folio {
    flex: none;
    display: flex;
    align-items: baseline;
    gap: 10px;
    padding-bottom: 3px;
  }
  .sowlive-library-folio strong {
    color: var(--accent-bright);
    font-size: clamp(38px, 4.6vw, 54px);
    font-weight: 200;
    line-height: 0.72;
    letter-spacing: -0.055em;
    font-variant-numeric: tabular-nums;
  }
  .sowlive-library-folio span {
    max-width: 78px;
    color: rgba(255,255,255,0.4);
    font-size: 10.5px;
    font-weight: 500;
    line-height: 1.35;
  }
  .sowlive-library-actions {
    flex: none;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
  }
  .sowlive-library-action,
  .sowlive-library-import {
    height: 36px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    border-radius: 9px;
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition: background 140ms ease, color 140ms ease, border-color 140ms ease, filter 140ms ease, transform 140ms ease;
  }
  .sowlive-library-action {
    padding: 0 10px;
    border: 1px solid transparent;
    background: transparent;
    color: rgba(255,255,255,0.56);
  }
  .sowlive-library-action.icon { width: 36px; padding: 0; }
  .sowlive-library-action:hover {
    background: rgba(255,255,255,0.055);
    color: #fff;
  }
  .sowlive-library-action:disabled { opacity: 0.4; cursor: default; }
  .sowlive-library-import {
    height: 38px;
    padding: 0 15px;
    border: 1px solid var(--accent);
    background: var(--accent);
    color: var(--accent-foreground);
    font-weight: 700;
    box-shadow: 0 6px 20px color-mix(in srgb, var(--accent) 18%, transparent);
  }
  .sowlive-library-import:hover { filter: brightness(1.08); }
  .sowlive-library-import:active { transform: translateY(1px); }
  .sowlive-gallery-kicker {
    margin: 0 0 5px;
    color: var(--accent-bright);
    font-size: 9px;
    font-weight: 900;
    letter-spacing: 0.15em;
    text-transform: uppercase;
  }
  .sowlive-gallery-btn,
  .sowlive-gallery-icon-btn {
    height: 35px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border-radius: 9px;
    border: 1px solid rgba(255,255,255,0.1);
    background: rgba(255,255,255,0.045);
    color: rgba(255,255,255,0.68);
    font-size: 10px;
    font-weight: 800;
    white-space: nowrap;
    cursor: pointer;
    transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
  }
  .sowlive-gallery-btn { padding: 0 11px; }
  .sowlive-gallery-icon-btn { width: 35px; flex: none; }
  .sowlive-gallery-btn:hover,
  .sowlive-gallery-icon-btn:hover:not(:disabled) { background: rgba(255,255,255,0.09); color: #fff; }
  .sowlive-gallery-icon-btn:disabled { opacity: 0.45; cursor: default; }
  .sowlive-gallery-btn.accent {
    border-color: var(--accent-glow);
    background: var(--accent-soft);
    color: var(--accent-bright);
  }
  .sowlive-gallery-btn.accent:hover { filter: brightness(1.1); background: var(--accent-soft); color: var(--accent-bright); }
  .sowlive-gallery-btn.tall { height: 39px; padding: 0 14px; font-size: 11px; }

  .sowlive-gallery-toolbar {
    display: flex;
    align-items: flex-end;
    flex-wrap: wrap;
    gap: 16px;
    padding: 0 2px;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
  .sowlive-gallery-search {
    flex: 1 1 240px;
    max-width: 360px;
    min-width: 190px;
    height: 38px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0;
    border: 0;
    border-bottom: 1px solid rgba(255,255,255,0.14);
    border-radius: 0;
    background: transparent;
    color: rgba(255,255,255,0.35);
    transition: border-color 140ms ease;
  }
  .sowlive-gallery-search:focus-within { border-bottom-color: var(--accent); }
  .sowlive-gallery-search input {
    flex: 1;
    min-width: 0;
    height: 100%;
    border: 0;
    outline: 0;
    background: transparent;
    color: rgba(255,255,255,0.85);
    font-size: 11.5px;
  }
  .sowlive-gallery-search input::placeholder { color: rgba(255,255,255,0.28); }
  .sowlive-gallery-search button {
    width: 20px;
    height: 20px;
    display: grid;
    place-items: center;
    border-radius: 5px;
    color: rgba(255,255,255,0.4);
    font-size: 14px;
    cursor: pointer;
  }
  .sowlive-gallery-search button:hover { background: rgba(255,255,255,0.08); color: #fff; }
  .sowlive-gallery-filters {
    display: flex;
    align-items: center;
    gap: 18px;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
  .sowlive-gallery-filters button {
    height: 38px;
    padding: 0 0 10px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-radius: 0;
    border-bottom: 2px solid transparent;
    color: rgba(255,255,255,0.42);
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition: color 140ms ease, border-color 140ms ease;
  }
  .sowlive-gallery-filters button:hover { color: rgba(255,255,255,0.82); background: transparent; }
  .sowlive-gallery-filters button.active { color: #fff; border-bottom-color: var(--accent); background: transparent; }
  .sowlive-gallery-filters button span {
    min-width: 0;
    height: auto;
    padding: 0;
    display: inline;
    border-radius: 0;
    background: transparent;
    color: rgba(255,255,255,0.28);
    font: inherit;
    font-size: 10px;
    font-weight: 500;
  }
  .sowlive-gallery-filters button.active span { background: transparent; color: var(--accent-bright); }
  .sowlive-gallery-visible {
    margin-left: auto;
    padding-bottom: 11px;
    color: rgba(255,255,255,0.3);
    font-size: 10.5px;
    font-weight: 500;
    white-space: nowrap;
  }

  .sowlive-gallery-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(235px, 1fr));
    gap: 12px;
  }
  .sowlive-gallery-card {
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--glass-border);
    border-radius: 15px;
    background: var(--surface-glass-card);
    transition: border-color 160ms ease, transform 160ms ease, box-shadow 160ms ease;
  }
  .sowlive-gallery-card:hover {
    border-color: rgba(255,255,255,0.2);
    transform: translateY(-1px);
    box-shadow: 0 18px 36px rgba(0,0,0,0.24);
  }
  .sowlive-gallery-card.busy { opacity: 0.55; pointer-events: none; }
  .sowlive-gallery-cover {
    position: relative;
    width: 100%;
    aspect-ratio: 4 / 5;
    max-height: 360px;
    overflow: hidden;
    display: block;
    border: 0;
    background:
      radial-gradient(circle at 50% 38%, color-mix(in srgb, var(--accent) 12%, transparent), transparent 55%),
      var(--bg-primary);
    cursor: pointer;
  }
  .sowlive-gallery-cover img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    transition: transform 300ms ease;
  }
  .sowlive-gallery-card:hover .sowlive-gallery-cover img { transform: scale(1.035); }
  .sowlive-gallery-cover-fallback {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    color: rgba(255,255,255,0.2);
    font-size: 9px;
    font-weight: 700;
  }
  .sowlive-gallery-cover-shade {
    position: absolute;
    inset: auto 0 0;
    height: 38%;
    background: linear-gradient(to top, rgba(3,5,9,0.88), transparent);
    pointer-events: none;
  }
  .sowlive-gallery-cover-action {
    position: absolute;
    left: 10px;
    bottom: 10px;
    z-index: 2;
    height: 27px;
    padding: 0 9px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border-radius: 7px;
    border: 1px solid rgba(255,255,255,0.16);
    background: rgba(9,11,16,0.66);
    color: rgba(255,255,255,0.8);
    font-size: 9.5px;
    font-weight: 800;
    backdrop-filter: blur(8px);
    opacity: 0;
    transform: translateY(4px);
    transition: opacity 150ms ease, transform 150ms ease;
  }
  .sowlive-gallery-card:hover .sowlive-gallery-cover-action,
  .sowlive-gallery-cover:focus-visible .sowlive-gallery-cover-action { opacity: 1; transform: translateY(0); }
  .sowlive-gallery-card-body { display: flex; flex-direction: column; gap: 9px; padding: 11px; }
  .sowlive-gallery-title-row { display: flex; align-items: flex-start; gap: 8px; }
  .sowlive-gallery-title-copy { flex: 1; min-width: 0; }
  .sowlive-gallery-title-copy h3 {
    margin: 0;
    overflow: hidden;
    color: #fff;
    font-size: 12px;
    font-weight: 800;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .sowlive-gallery-title-copy p {
    margin: 3px 0 0;
    overflow: hidden;
    color: rgba(255,255,255,0.32);
    font-size: 9px;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .sowlive-gallery-card-tools { flex: none; display: flex; align-items: center; gap: 3px; }
  .sowlive-gallery-card-tools .sowlive-gallery-icon-btn { width: 27px; height: 27px; border-radius: 7px; }
  .sowlive-gallery-card-tools .sowlive-gallery-icon-btn.active {
    border-color: var(--accent-glow);
    background: var(--accent-soft);
    color: var(--accent-bright);
  }
  .sowlive-gallery-card-tools .sowlive-gallery-icon-btn.danger:hover { color: rgb(253,164,175); background: rgba(244,63,94,0.12); }
  .sowlive-gallery-card-tools .sowlive-gallery-icon-btn.armed {
    border-color: rgba(244,63,94,0.4);
    background: rgba(244,63,94,0.16);
    color: rgb(253,164,175);
  }
  .sowlive-gallery-card-actions { display: flex; gap: 6px; }
  .sowlive-gallery-open,
  .sowlive-gallery-edit {
    height: 32px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    border-radius: 8px;
    font-size: 10px;
    font-weight: 800;
    cursor: pointer;
  }
  .sowlive-gallery-open {
    flex: 1;
    border: 1px solid var(--accent-glow);
    background: var(--accent-soft);
    color: var(--accent-bright);
  }
  .sowlive-gallery-open:hover { filter: brightness(1.1); }
  .sowlive-gallery-edit {
    padding: 0 10px;
    border: 1px solid rgba(255,255,255,0.1);
    background: rgba(255,255,255,0.04);
    color: rgba(255,255,255,0.58);
  }
  .sowlive-gallery-edit:hover { background: rgba(255,255,255,0.09); color: #fff; }
  .sowlive-gallery-open:disabled,
  .sowlive-gallery-edit:disabled { opacity: 0.45; cursor: default; }
  .sowlive-gallery-assign {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    border: 1px solid rgba(255,255,255,0.09);
    border-radius: 9px;
    background: rgba(0,0,0,0.24);
  }
  .sowlive-gallery-assign > button {
    height: 30px;
    border-radius: 7px;
    border: 1px solid var(--accent-glow);
    background: var(--accent-soft);
    color: var(--accent-bright);
    font-size: 10px;
    font-weight: 800;
    cursor: pointer;
  }
  .sowlive-gallery-assign > button:disabled { opacity: 0.45; cursor: default; }

  .sowlive-gallery-empty,
  .sowlive-gallery-no-results {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    border: 1px dashed rgba(255,255,255,0.14);
    border-radius: 18px;
    background: rgba(255,255,255,0.015);
  }
  .sowlive-gallery-empty { position: relative; overflow: hidden; min-height: min(520px, 58vh); padding: 52px 24px; }
  .sowlive-gallery-empty-glow {
    position: absolute;
    width: 460px;
    height: 460px;
    border-radius: 50%;
    background: radial-gradient(circle, color-mix(in srgb, var(--accent) 14%, transparent), transparent 66%);
    pointer-events: none;
  }
  .sowlive-gallery-empty-icon {
    position: relative;
    width: 76px;
    height: 76px;
    margin-bottom: 14px;
    display: grid;
    place-items: center;
    border: 1px solid var(--accent-glow);
    border-radius: 22px;
    background: var(--accent-soft);
    color: var(--accent-bright);
    box-shadow: 0 16px 42px color-mix(in srgb, var(--accent) 14%, transparent);
  }
  .sowlive-gallery-empty h3 { position: relative; margin: 2px 0 6px; color: #fff; font-size: 18px; font-weight: 900; }
  .sowlive-gallery-empty > p { position: relative; margin: 0; max-width: 430px; color: rgba(255,255,255,0.45); font-size: 11px; line-height: 1.6; }
  .sowlive-gallery-empty-actions { position: relative; display: flex; flex-wrap: wrap; justify-content: center; gap: 7px; margin-top: 17px; }
  .sowlive-gallery-no-results { gap: 9px; padding: 48px 24px; color: rgba(255,255,255,0.25); }
  .sowlive-gallery-no-results p { margin: 0; color: rgba(255,255,255,0.55); font-size: 12px; font-weight: 700; }

  .sowlive-gallery-skeleton {
    overflow: hidden;
    border: 1px solid rgba(255,255,255,0.07);
    border-radius: 15px;
    background: rgba(255,255,255,0.02);
    animation: sowlive-gallery-pulse 1.4s ease-in-out infinite;
  }
  .sowlive-gallery-skeleton-cover { aspect-ratio: 4 / 5; max-height: 360px; background: rgba(255,255,255,0.035); }
  .sowlive-gallery-skeleton-body { display: flex; flex-direction: column; gap: 7px; padding: 12px; }
  .sowlive-gallery-skeleton-body span { height: 10px; width: 72%; border-radius: 4px; background: rgba(255,255,255,0.05); }
  .sowlive-gallery-skeleton-body span.short { width: 42%; height: 8px; }
  @keyframes sowlive-gallery-pulse {
    0%, 100% { opacity: 0.55; }
    50% { opacity: 1; }
  }

  @media (max-width: 760px) {
    .sowlive-library-head { padding: 0 0 18px; gap: 16px; }
    .sowlive-library-topline { align-items: flex-start; }
    .sowlive-library-actions { width: 100%; }
    .sowlive-library-import { flex: 1; }
    .sowlive-library-main { gap: 18px; }
    .sowlive-library-copy h2 { font-size: clamp(26px, 8vw, 34px); }
    .sowlive-library-subtitle { font-size: 11.5px; }
    .sowlive-library-folio strong { font-size: 36px; }
    .sowlive-gallery-toolbar { align-items: flex-end; gap: 10px 16px; }
    .sowlive-gallery-search { flex-basis: 100%; max-width: none; min-width: 0; }
    .sowlive-gallery-filters { flex: 1; gap: 14px; }
    .sowlive-gallery-filters button { flex: 1; justify-content: flex-start; }
    .sowlive-gallery-visible { display: none; }
    .sowlive-gallery-grid { grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 9px; }
    .sowlive-gallery-cover { max-height: 280px; }
    .sowlive-gallery-card-body { padding: 9px; }
    .sowlive-gallery-card-tools { gap: 1px; }
  }

</style>
