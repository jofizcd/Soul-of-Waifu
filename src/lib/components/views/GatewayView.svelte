<script lang="ts">
  import { onMount } from 'svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import SowModal from '../common/SowModal.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { stageStore } from '../../stores/stage.svelte';
  import {
    searchChubCards,
    downloadChubCard,
    searchChubLorebooks,
    downloadChubLorebook,
    searchBotbooruCards,
    downloadBotbooruCard,
    searchBotbooruLorebooks,
    downloadBotbooruLorebook,
    getSoulRegistry,
    getLorebooksRegistry,
    getScenesRegistry,
    downloadGatewayBytes,
    isTauri,
  } from '../../ipc';
  import { parsePngChunks } from '../../cards';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { tooltip } from '../../utils/tooltip';
  import { i18n } from '../../i18n/translations.svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  import EditorNavItem from '../ui/EditorNavItem.svelte';
  import type {
    SoulRegistryEntry,
    SharedLorebookEntry,
    SharedSceneEntry,
  } from '../../types/contracts';
  import {
    Globe,
    Search,
    Download,
    Star,
    BookOpen,
    Dices,
    ShieldAlert,
    RefreshCw,
    Compass,
  } from 'lucide-svelte';
  type GatewayTab = 'soul' | 'chub' | 'chubLore' | 'botbooru' | 'botbooruLore' | 'lore' | 'scenes';
  let activeTab = $state<GatewayTab>('soul');
  const soulIconSrc = $derived(resolveAvatarUrl('app/gui/icons/logotype.png') || '/icons/logotype.png');
  const botbooruIconSrc = $derived(resolveAvatarUrl('app/gui/icons/botbooru_icon.png'));
  const chubaiIconSrc = $derived(resolveAvatarUrl('app/gui/icons/chubai_icon.png'));
  let searchQuery = $state('');
  let nsfwEnabled = $state(
    typeof localStorage !== 'undefined' ? localStorage.getItem('sow_hub_nsfw') === 'true' : false,
  );
  let selectedTag = $state('');
  let selectedSort = $state('popular');
  const tagsList = [
    '',
    'Anime',
    'Fantasy',
    'Romance',
    'Adventure',
    'Sci-Fi',
    'Horror',
    'Comedy',
    'Drama',
    'Mystery',
    'Slice of Life',
    'Cyberpunk',
    'School',
    'RPG',
    'Magic',
    'Action',
    'Wholesome',
    'Yandere',
    'Tsundere',
    'OC',
    'Female',
    'Male',
  ];
  const sortOptions = ['popular', 'default', 'trending', 'rating', 'new', 'favorites'];
  let selectedBotbooruTag = $state('');
  let selectedBotbooruSort = $state('popular');
  const botbooruTagsList = [
    '',
    'Female',
    'Male',
    'Anime',
    'Fantasy',
    'Romance',
    'Adventure',
    'Sci-Fi',
    'Horror',
    'Comedy',
    'Drama',
    'Mystery',
    'Cyberpunk',
    'RPG',
    'School',
    'Action',
    'Monster Girl',
    'Furry',
    'OC',
    'Game Character',
    'Yandere',
    'Tsundere',
    'Milf',
    'Goth',
    'Femboy',
    'Wholesome',
  ];
  const botbooruSortOptions = [
    'popular',
    'new',
    'views',
    'favorites',
    'random',
  ];
  let selectedChubLoreTag = $state('');
  let selectedChubLoreSort = $state('popular');
  let selectedBotbooruLoreSort = $state('popular');
  const botbooruLoreSortOptions = ['popular', 'new', 'views', 'favorites'];
  let soulEntries = $state<SoulRegistryEntry[]>([]);
  let soulLoading = $state(false);
  let soulError = $state('');
  let soulFromCache = $state(false);
  let loreEntries = $state<SharedLorebookEntry[]>([]);
  let loreLoading = $state(false);
  let loreError = $state('');
  let loreFromCache = $state(false);
  let sceneEntries = $state<SharedSceneEntry[]>([]);
  let sceneLoading = $state(false);
  let sceneError = $state('');
  let sceneFromCache = $state(false);
  let busyDownloads = $state<Record<string, boolean>>({});
  let coverUrls = $state<Record<string, string>>({});
  let soulMeta = $state<Record<string, { description: string }>>({});
  function dedupeByUrl<T extends { download_url: string }>(items: T[]): T[] {
    const seen = new Set<string>();
    return items.filter((e) => {
      const key = (e.download_url || '').trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  const coverInflight = new Set<string>();
  let coverGen = 0;
  async function loadSoulCovers(entries: SoulRegistryEntry[]) {
    if (!isTauri()) return;
    const queue = entries.filter(
      (e) => e.download_url && !coverUrls[e.download_url] && !coverInflight.has(e.download_url),
    );
    if (queue.length === 0) return;
    coverGen += 1;
    const myGen = coverGen;
    for (const e of queue) coverInflight.add(e.download_url);
    const release = (url: string) => coverInflight.delete(url);
    const abandon = () => {
      let stale;
      while ((stale = queue.shift())) release(stale.download_url);
    };
    const workers = Array.from({ length: 4 }, async () => {
      while (queue.length > 0) {
        if (myGen !== coverGen) {
          abandon();
          return;
        }
        const entry = queue.shift();
        if (!entry) return;
        try {
          const bytes = await downloadGatewayBytes(entry.download_url);
          if (myGen !== coverGen) {
            abandon();
            return;
          }
          if (
            bytes.length >= 8 &&
            bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71
          ) {
            const buf = bytes.slice().buffer as ArrayBuffer;
            const blob = new Blob([buf], { type: 'image/png' });
            coverUrls[entry.download_url] = URL.createObjectURL(blob);
            try {
              const parsed = parsePngChunks(buf);
              const d = parsed.data || parsed;
              const blurb = [d.description, d.personality].filter(Boolean).join('\n').trim();
              if (blurb) soulMeta[entry.download_url] = { description: blurb };
            } catch {}
          }
        } catch {} finally {
          release(entry.download_url);
        }
      }
    });
    await Promise.all(workers);
  }
  async function loadSoul(force = false) {
    if (!isTauri()) {
      soulError = i18n.t.gateway.soulDesktopOnly;
      return;
    }
    soulLoading = true;
    soulError = '';
    try {
      const res = await getSoulRegistry(force);
      soulEntries = dedupeByUrl(res.characters || []);
      soulFromCache = res.from_cache;
      if (force) {
        for (const url of Object.keys(coverUrls)) {
          if (!soulEntries.some((e) => e.download_url === url)) {
            URL.revokeObjectURL(coverUrls[url]);
            delete coverUrls[url];
            delete soulMeta[url];
          }
        }
        sow_toast(
          soulFromCache
            ? i18n.t.gateway.soulOffline
            : i18n.t.gateway.soulRefreshDone.replace('{n}', String(soulEntries.length)),
          'Soul Gateway',
          soulFromCache ? 'info' : 'success',
        );
      }
      void loadSoulCovers(visibleSoul);
    } catch (err) {
      soulError = String(err ?? i18n.t.gateway.registryFail);
    } finally {
      soulLoading = false;
    }
  }
  async function loadLore(force = false) {
    if (!isTauri()) {
      loreError = i18n.t.gateway.loreDesktopOnly;
      return;
    }
    loreLoading = true;
    loreError = '';
    try {
      const res = await getLorebooksRegistry(force);
      loreEntries = dedupeByUrl(res.lorebooks || []);
      loreFromCache = res.from_cache;
    } catch (err) {
      loreError = String(err ?? i18n.t.gateway.registryFail);
    } finally {
      loreLoading = false;
    }
  }
  async function loadScenes(force = false) {
    if (!isTauri()) {
      sceneError = i18n.t.gateway.sceneDesktopOnly;
      return;
    }
    sceneLoading = true;
    sceneError = '';
    try {
      const res = await getScenesRegistry(force);
      sceneEntries = dedupeByUrl(res.scenes || []);
      sceneFromCache = res.from_cache;
    } catch (err) {
      sceneError = String(err ?? i18n.t.gateway.registryFail);
    } finally {
      sceneLoading = false;
    }
  }
  async function openCardDetail(card: any) {
    const needsEnrich = card && !card.personality && (card.download_url || card.full_path);
    if (needsEnrich && isTauri()) {
      const key = card.download_url || card.full_path;
      if (!busyDownloads[key]) {
        busyDownloads[key] = true;
        try {
          const bytes = card.download_url
            ? await downloadGatewayBytes(card.download_url)
            : await downloadChubCard(card.full_path);
          const parsed = parsePngChunks(bytes.buffer as ArrayBuffer);
          const d = parsed.data || parsed;
          card = {
            ...card,
            name: d.name || card.name,
            creator: card.creator || card.author || 'SoulOfWaifu',
            tagline: d.description || card.tagline || card.description || '',
            personality: d.personality || '',
            scenario: d.scenario || '',
            firstMessage: d.first_mes || card.firstMessage || 'Hello!',
            exampleMessages: d.mes_example || '',
            alternateGreetings: d.alternate_greetings || [],
            tags: d.tags?.length > 0 ? d.tags : card.tags,
            avatar: card.download_url ? bytesToDataUrl(bytes) : card.avatar,
            avatar_url: card.avatar_url,
            characterBook: d.character_book || null,
          };
        } catch (err) {
          console.warn('Card detail enrich failed, opening with meta:', err);
        } finally {
          busyDownloads[key] = false;
        }
      }
    }
    dialogStore.openModal('gateway_detail', { card });
  }
  function switchTab(tab: GatewayTab) {
    activeTab = tab;
    soulVisible = PAGE_SIZE;
    loreVisible = PAGE_SIZE;
    sceneVisible = PAGE_SIZE;
    if (contentScroll) contentScroll.scrollTop = 0;
    if (tab === 'soul' && soulEntries.length === 0 && !soulLoading && !soulError) void loadSoul();
    if (tab === 'chub' && !chubSearched && !isChubLoading) void performChubSearch();
    if (tab === 'chubLore' && !chubLoreSearched && !isChubLoreLoading) void performChubLoreSearch();
    if (tab === 'botbooru' && !botbooruSearched && !isBotbooruLoading) void performBotbooruSearch();
    if (tab === 'botbooruLore' && !botbooruLoreSearched && !isBotbooruLoreLoading) void performBotbooruLoreSearch();
    if (tab === 'lore' && loreEntries.length === 0 && !loreLoading && !loreError) void loadLore();
    if (tab === 'scenes' && sceneEntries.length === 0 && !sceneLoading && !sceneError) void loadScenes();
  }
  onMount(() => {
    void loadSoul();
  });
  const q = $derived(searchQuery.trim().toLowerCase());
  const filteredSoul = $derived(
    q
      ? soulEntries.filter((e) =>
          `${e.name} ${e.author} ${e.description}`.toLowerCase().includes(q),
        )
      : soulEntries,
  );
  const filteredLore = $derived(
    q
      ? loreEntries.filter((e) =>
          `${e.name} ${e.author} ${e.description}`.toLowerCase().includes(q),
        )
      : loreEntries,
  );
  const filteredScenes = $derived(
    q
      ? sceneEntries.filter((e) =>
          `${e.title} ${e.author} ${e.description} ${e.starting_location}`.toLowerCase().includes(q),
        )
      : sceneEntries,
  );
  const PAGE_SIZE = 50;
  const SCROLL_THRESHOLD = 260;
  let soulVisible = $state(PAGE_SIZE);
  let loreVisible = $state(PAGE_SIZE);
  let sceneVisible = $state(PAGE_SIZE);
  let contentScroll: HTMLElement | null = $state(null);
  const visibleSoul = $derived(filteredSoul.slice(0, soulVisible));
  const visibleLore = $derived(filteredLore.slice(0, loreVisible));
  const visibleScenes = $derived(filteredScenes.slice(0, sceneVisible));
  $effect(() => {
    if (activeTab === 'soul' && soulEntries.length > 0) {
      const slice = filteredSoul.slice(0, soulVisible);
      if (slice.length > 0) void loadSoulCovers(slice);
    }
  });
  let scrollTicking = false;
  function handleContentScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      scrollTicking = false;
      const el = contentScroll;
      if (!el) return;
      if (el.scrollTop + el.clientHeight < el.scrollHeight - SCROLL_THRESHOLD) return;
      if (activeTab === 'chub') {
        if (!isChubLoading && !isChubLoadingMore && chubHasMore) void loadMoreChub();
      } else if (activeTab === 'chubLore') {
        if (!isChubLoreLoading && !isChubLoreLoadingMore && chubLoreHasMore) void loadMoreChubLore();
      } else if (activeTab === 'botbooru') {
        if (!isBotbooruLoading && !isBotbooruLoadingMore && botbooruHasMore) void loadMoreBotbooru();
      } else if (activeTab === 'botbooruLore') {
        if (!isBotbooruLoreLoading && !isBotbooruLoreLoadingMore && botbooruLoreHasMore) void loadMoreBotbooruLore();
      } else if (activeTab === 'soul') {
        if (soulVisible < filteredSoul.length) soulVisible += PAGE_SIZE;
      } else if (activeTab === 'lore') {
        if (loreVisible < filteredLore.length) loreVisible += PAGE_SIZE;
      } else if (activeTab === 'scenes') {
        if (sceneVisible < filteredScenes.length) sceneVisible += PAGE_SIZE;
      }
    });
  }
  async function openLoreDetail(entry: SharedLorebookEntry) {
    if (detailLoading) return;
    detailLoading = entry.download_url;
    try {
      const bytes = await downloadGatewayBytes(entry.download_url);
      loreDetail = { entry, data: JSON.parse(new TextDecoder().decode(bytes)) };
    } catch (err) {
      console.error('Lorebook preview error:', err);
      sow_toast(`${i18n.t.gateway.loreOpenFail}: ${err}`, 'SoW Lorebooks', 'error');
    } finally {
      detailLoading = '';
    }
  }
  async function openSceneDetail(entry: SharedSceneEntry) {
    if (detailLoading) return;
    detailLoading = entry.download_url;
    try {
      const bytes = await downloadGatewayBytes(entry.download_url);
      sceneDetail = { entry, data: JSON.parse(new TextDecoder().decode(bytes)) };
    } catch (err) {
      console.error('Scene preview error:', err);
      sow_toast(`${i18n.t.gateway.scOpenFail}: ${err}`, 'Soul Stage', 'error');
    } finally {
      detailLoading = '';
    }
  }
  function bytesToDataUrl(bytes: Uint8Array): string {
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) binary += String.fromCharCode(bytes[i]);
    return `data:image/png;base64,${btoa(binary)}`;
  }
  async function applyProvider(charName: string, provider: string) {
    if (!charName || !provider) return;
    try {
      await charactersStore.setConversationMethod(charName, provider);
    } catch (err) {
      console.warn('Failed to apply provider after import:', err);
    }
  }
  function loreEntriesOf(data: any): { name: string; keys: string; content: string }[] {
    const raw = data?.entries || data?.lorebook?.entries || data?.data?.entries || [];
    const list = Array.isArray(raw) ? raw : Object.values(raw);
    return list.map((e: any, i: number) => {
      const keys = e.key ?? e.keys ?? '';
      return {
        name: e.name || e.comment || `${i18n.t.gateway.loreRowName} ${i + 1}`,
        keys: Array.isArray(keys) ? keys.join(', ') : String(keys || '—'),
        content: String(e.content || e.text || ''),
      };
    });
  }
  function normalizeExternalLorebookData(data: any): any {
    if (!data || typeof data !== 'object') return data;
    const raw = data.entries;
    if (raw && !Array.isArray(raw) && typeof raw === 'object') {
      return { ...data, entries: Object.values(raw) };
    }
    return data;
  }
  function externalLorebookName(book: any, data: any): string {
    const catalog = String(book?.name || '').trim();
    if (catalog && catalog !== i18n.t.gateway.loreUntitled) return catalog;
    const inner = String(data?.name || '').trim();
    if (inner && inner.toLowerCase() !== 'exported') return inner;
    return catalog || inner || i18n.t.gateway.loreFallbackName;
  }
  function isPng(bytes: Uint8Array): boolean {
    return (
      bytes.length >= 8 &&
      bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71
    );
  }
  function downloadSoulCard(entry: SoulRegistryEntry) {
    const key = entry.download_url;
    if (busyDownloads[key]) return;
    dialogStore.openModal('provider_picker', {
      charId: entry.name,
      charName: entry.name,
      pendingImport: (provider: string) => runSoulCardDownload(entry, provider),
    });
  }
  async function runSoulCardDownload(entry: SoulRegistryEntry, provider: string) {
    const key = entry.download_url;
    busyDownloads[key] = true;
    sow_toast(i18n.t.gateway.soulToastLoading.replace('{name}', entry.name), 'Soul Gateway', 'info');
    try {
      const bytes = await downloadGatewayBytes(entry.download_url);
      if (!isPng(bytes)) throw new Error('IMPORT_URL_NOT_CARD');
      const parsed = parsePngChunks(bytes.buffer as ArrayBuffer);
      const charName = parsed.data?.name || parsed.name || entry.name;
      const finalName = await charactersStore.importParsedCard(parsed, bytesToDataUrl(bytes), charName);
      chatStore.characters = charactersStore.characters;
      await applyProvider(finalName, provider);
      sow_toast(i18n.t.gateway.soulToastDone.replace('{name}', finalName), 'Soul Gateway', 'success');
    } catch (err) {
      console.error('Soul Gateway download error:', err);
      sow_toast(`${i18n.t.gateway.soulToastFail}: ${err}`, 'Soul Gateway', 'error');
    } finally {
      busyDownloads[key] = false;
    }
  }
  function dedupName(base: string, exists: (n: string) => boolean): string {
    if (!exists(base)) return base;
    let i = 2;
    while (exists(`${base}_${i}`)) i++;
    return `${base}_${i}`;
  }
  async function downloadLorebookEntry(entry: SharedLorebookEntry) {
    const key = entry.download_url;
    if (busyDownloads[key]) return;
    busyDownloads[key] = true;
    sow_toast(i18n.t.gateway.loreToastLoading.replace('{name}', entry.name), 'SoW Lorebooks', 'info');
    try {
      const bytes = await downloadGatewayBytes(entry.download_url);
      const loreData = JSON.parse(new TextDecoder().decode(bytes));
      const existing = settingsStore.userData?.lorebooks || {};
      const name = dedupName(entry.name, (n) => n in existing);
      settingsStore.saveLorebook(name, { name, ...loreData });
      sow_toast(i18n.t.gateway.loreToastDone.replace('{name}', name), 'SoW Lorebooks', 'success');
    } catch (err) {
      console.error('Lorebook download error:', err);
      sow_toast(`${i18n.t.gateway.loreToastFail}: ${err}`, 'SoW Lorebooks', 'error');
    } finally {
      busyDownloads[key] = false;
    }
  }
  async function downloadSceneEntry(entry: SharedSceneEntry) {
    const key = entry.download_url;
    if (busyDownloads[key]) return;
    busyDownloads[key] = true;
    sow_toast(i18n.t.gateway.scToastLoading.replace('{name}', entry.title), 'Soul Stage', 'info');
    try {
      const bytes = await downloadGatewayBytes(entry.download_url);
      const scene = await stageStore.importScenePackage(new TextDecoder().decode(bytes));
      sow_toast(i18n.t.gateway.scToastDone.replace('{name}', scene.title), 'Soul Stage', 'success');
    } catch (err) {
      console.error('Scene download error:', err);
      sow_toast(`${i18n.t.gateway.scToastFail}: ${err}`, 'Soul Stage', 'error');
    } finally {
      busyDownloads[key] = false;
    }
  }
  let liveChubCards = $state<any[]>([]);
  let isChubLoading = $state(false);
  let isChubLoadingMore = $state(false);
  let chubSearched = $state(false);
  let chubError = $state('');
  let chubTotal = $state(0);
  let chubPage = $state(1);
  let chubHasMore = $state(false);
  function mapChubNode(n: any) {
    return {
      id: n.id || n.full_path,
      full_path: n.full_path,
      name: n.name,
      creator: (n.full_path || '').split('/')[0] || 'Chub',
      stars: n.star_count > 0 ? String(n.star_count) : '—',
      downloads: n.download_count ? `${(n.download_count / 1000).toFixed(1)}k` : '—',
      likes: n.n_favorites || 0,
      tokens: n.n_tokens || 0,
      tagline: n.description || i18n.t.gateway.chubTaglineDefault,
      avatar: n.avatar_url || `https://avatars.charhub.io/avatars/${n.full_path}/avatar.webp`,
      tags: ['Chub', 'Community'],
      firstMessage: 'Hello!',
    };
  }
  type ExternalLoreSource = 'chub' | 'botbooru';
  interface LoreDetailEntry extends SharedLorebookEntry {
    source?: ExternalLoreSource;
    external_id?: string | number;
    external_number?: number;
  }
  interface LoreDetail { entry: LoreDetailEntry; data: any; }
  interface SceneDetail { entry: SharedSceneEntry; data: any; }
  let loreDetail = $state<LoreDetail | null>(null);
  let sceneDetail = $state<SceneDetail | null>(null);
  let detailLoading = $state('');
  function chubSortApi(sort = selectedSort): string {
    if (sort === 'default') return 'default';
    if (sort === 'trending') return 'trending';
    if (sort === 'rating') return 'rating';
    if (sort === 'new') return 'created_at';
    if (sort === 'favorites') return 'n_favorites';
    return 'download_count';
  }
  function chubSortLabel(sort: string): string {
    if (sort === 'default') return i18n.t.gateway.sortDefault;
    if (sort === 'trending') return i18n.t.gateway.sortTrending;
    if (sort === 'rating') return i18n.t.gateway.sortRating;
    if (sort === 'new') return i18n.t.gateway.sortNew;
    if (sort === 'favorites') return i18n.t.gateway.sortFav;
    return i18n.t.gateway.sortPopular;
  }
  function chubTopics(): string {
    return selectedTag.trim();
  }
  function toggleNsfw() {
    nsfwEnabled = !nsfwEnabled;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('sow_hub_nsfw', String(nsfwEnabled));
    }
    if (activeTab === 'chub') void performChubSearch();
    if (activeTab === 'chubLore') void performChubLoreSearch();
  }
  async function performChubSearch() {
    if (!isTauri()) {
      chubError = i18n.t.gateway.chubDesktopOnly;
      chubSearched = true;
      sow_toast(chubError, 'Chub AI', 'info');
      return;
    }
    isChubLoading = true;
    chubSearched = true;
    chubError = '';
    try {
      const res = await searchChubCards(
        searchQuery.trim(),
        1,
        nsfwEnabled,
        chubSortApi(),
        chubTopics(),
      );
      chubPage = 1;
      chubTotal = res?.total_count || 0;
      chubHasMore = !!res?.has_more;
      liveChubCards = (res?.nodes || []).map(mapChubNode);
      if (liveChubCards.length === 0) {
        chubError = i18n.t.gateway.chubNoneFound;
      }
    } catch (err) {
      console.error('Chub search error:', err);
      chubError = `${i18n.t.gateway.chubSearchFail}: ${err}. ${i18n.t.gateway.chubNetHint}`;
      liveChubCards = [];
      chubHasMore = false;
      sow_toast(chubError, 'Chub AI', 'error');
    } finally {
      isChubLoading = false;
    }
  }
  async function loadMoreChub() {
    if (isChubLoading || isChubLoadingMore || !chubHasMore) return;
    isChubLoadingMore = true;
    try {
      const res = await searchChubCards(
        searchQuery.trim(),
        chubPage + 1,
        nsfwEnabled,
        chubSortApi(),
        chubTopics(),
      );
      const more = (res?.nodes || []).map(mapChubNode);
      const known = new Set(liveChubCards.map((c) => c.full_path));
      liveChubCards = [...liveChubCards, ...more.filter((c) => !known.has(c.full_path))];
      chubPage += 1;
      chubTotal = res?.total_count || chubTotal;
      chubHasMore = !!res?.has_more;
    } catch (err) {
      console.error('Chub load-more error:', err);
      sow_toast(`${i18n.t.gateway.chubMoreFail}: ${err}`, 'Chub AI', 'error');
    } finally {
      isChubLoadingMore = false;
    }
  }
  function downloadChubCardItem(card: any) {
    if (!isTauri()) {
      sow_toast(i18n.t.gateway.chubToastDesktop.replace('{name}', card.name), 'Chub AI', 'info');
      return;
    }
    const key = card.full_path || card.name;
    if (busyDownloads[key]) return;
    dialogStore.openModal('provider_picker', {
      charId: card.name,
      charName: card.name,
      pendingImport: (provider: string) => runChubCardDownload(card, provider),
    });
  }
  async function runChubCardDownload(card: any, provider: string) {
    const key = card.full_path || card.name;
    busyDownloads[key] = true;
    sow_toast(i18n.t.gateway.chubToastLoading.replace('{name}', card.name), 'Chub AI', 'info');
    try {
      const path = card.full_path || card.name;
      const bytes = await downloadChubCard(path);
      const parsed = parsePngChunks(bytes.buffer as ArrayBuffer);
      let localAvatar = card.avatar_url || card.avatar || '';
      if (bytes && bytes.length > 500 && bytes[0] === 137 && bytes[1] === 80) {
        localAvatar = bytesToDataUrl(bytes);
      }
      const finalName = await charactersStore.importParsedCard(parsed, localAvatar, card.name);
      chatStore.characters = charactersStore.characters;
      await applyProvider(finalName, provider);
      sow_toast(i18n.t.gateway.chubToastDone.replace('{name}', finalName), 'Chub AI', 'success');
    } catch (err) {
      console.error('Download card error:', err);
      sow_toast(`${i18n.t.gateway.chubToastFail}: ${err}`, 'Chub AI', 'error');
    } finally {
      busyDownloads[key] = false;
    }
  }
  let liveBotbooruCards = $state<any[]>([]);
  let isBotbooruLoading = $state(false);
  let isBotbooruLoadingMore = $state(false);
  let botbooruSearched = $state(false);
  let botbooruError = $state('');
  let botbooruTotal = $state(0);
  let botbooruPage = $state(1);
  let botbooruHasMore = $state(false);
  function botbooruSortApi(sort = selectedBotbooruSort): string {
    if (sort === 'new') return 'latest';
    if (sort === 'views') return 'views';
    if (sort === 'favorites') return 'favorites';
    if (sort === 'random') return 'random';
    return 'downloads';
  }
  function botbooruSortLabel(sort: string): string {
    if (sort === 'new') return i18n.t.gateway.sortNew;
    if (sort === 'views') return i18n.t.gateway.sortViews;
    if (sort === 'favorites') return i18n.t.gateway.sortFav;
    if (sort === 'random') return i18n.t.gateway.sortRandom;
    return i18n.t.gateway.sortPopular;
  }
  function botbooruTopics(): string {
    return selectedBotbooruTag.trim();
  }
  function mapBotbooruNode(p: any) {
    const authorTag = (p.tags || []).find((t: any) => t.category === 'Writer')?.name;
    const tagNames = (p.tags || []).map((t: any) => t.name).filter(Boolean);
    const previewImg = p.filename ? `https://botbooru.com/images/preview/640/${p.filename}` : '';
    const downloadUrl = `https://botbooru.com/download/png/${p.id}`;
    return {
      id: String(p.id),
      botbooru_id: p.id,
      name: p.character_name || 'Unnamed',
      creator: authorTag || (p.uploader_id ? `User #${p.uploader_id}` : 'Botbooru'),
      stars: p.favorite_count > 0 ? String(p.favorite_count) : '—',
      downloads: p.downloads ? (p.downloads >= 1000 ? `${(p.downloads / 1000).toFixed(1)}k` : String(p.downloads)) : '0',
      views: p.views ? (p.views >= 1000 ? `${(p.views / 1000).toFixed(1)}k` : String(p.views)) : '0',
      likes: p.favorite_count || 0,
      tokens: p.token_count || 0,
      tagline: p.description_excerpt || p.creator_notes_excerpt || i18n.t.gateway.botbooruTaglineDefault,
      description: p.description_excerpt || p.creator_notes_excerpt || '',
      avatar: previewImg,
      avatar_url: previewImg,
      download_url: downloadUrl,
      tags: tagNames.length > 0 ? tagNames.slice(0, 8) : ['Botbooru', 'Community'],
      firstMessage: 'Hello!',
      kind: 'botbooru',
    };
  }
  async function performBotbooruSearch() {
    isBotbooruLoading = true;
    botbooruSearched = true;
    botbooruError = '';
    try {
      const res = await searchBotbooruCards(
        searchQuery.trim(),
        1,
        false,
        false,
        botbooruSortApi(),
        botbooruTopics(),
      );
      botbooruPage = 1;
      botbooruTotal = res?.total || 0;
      botbooruHasMore = !res?.has_more ? false : true;
      liveBotbooruCards = (res?.posts || []).map(mapBotbooruNode);
      if (liveBotbooruCards.length === 0) {
        botbooruError = i18n.t.gateway.botbooruNoneFound;
      }
    } catch (err) {
      console.error('Botbooru search error:', err);
      botbooruError = `${i18n.t.gateway.botbooruSearchFail}: ${err}. ${i18n.t.gateway.botbooruNetHint}`;
      liveBotbooruCards = [];
      botbooruHasMore = false;
      sow_toast(botbooruError, 'Botbooru', 'error');
    } finally {
      isBotbooruLoading = false;
    }
  }
  async function loadMoreBotbooru() {
    if (isBotbooruLoading || isBotbooruLoadingMore || !botbooruHasMore) return;
    isBotbooruLoadingMore = true;
    try {
      const res = await searchBotbooruCards(
        searchQuery.trim(),
        botbooruPage + 1,
        false,
        false,
        botbooruSortApi(),
        botbooruTopics(),
      );
      const more = (res?.posts || []).map(mapBotbooruNode);
      const known = new Set(liveBotbooruCards.map((c) => c.id));
      liveBotbooruCards = [...liveBotbooruCards, ...more.filter((c) => !known.has(c.id))];
      botbooruPage += 1;
      botbooruTotal = res?.total || botbooruTotal;
      botbooruHasMore = !!res?.has_more;
    } catch (err) {
      console.error('Botbooru load-more error:', err);
      sow_toast(`${i18n.t.gateway.botbooruMoreFail}: ${err}`, 'Botbooru', 'error');
    } finally {
      isBotbooruLoadingMore = false;
    }
  }
  function downloadBotbooruCardItem(card: any) {
    const key = card.download_url || card.id;
    if (busyDownloads[key]) return;
    dialogStore.openModal('provider_picker', {
      charId: card.name,
      charName: card.name,
      pendingImport: (provider: string) => runBotbooruCardDownload(card, provider),
    });
  }
  async function runBotbooruCardDownload(card: any, provider: string) {
    const key = card.download_url || card.id;
    busyDownloads[key] = true;
    sow_toast(i18n.t.gateway.botbooruToastLoading.replace('{name}', card.name), 'Botbooru', 'info');
    try {
      const bytes = await downloadBotbooruCard(card.botbooru_id || card.id);
      if (!isPng(bytes)) throw new Error('IMPORT_URL_NOT_CARD');
      const parsed = parsePngChunks(bytes.buffer as ArrayBuffer);
      const charName = parsed.data?.name || parsed.name || card.name;
      const finalName = await charactersStore.importParsedCard(parsed, bytesToDataUrl(bytes), charName);
      chatStore.characters = charactersStore.characters;
      await applyProvider(finalName, provider);
      sow_toast(i18n.t.gateway.botbooruToastDone.replace('{name}', finalName), 'Botbooru', 'success');
    } catch (err) {
      console.error('Download Botbooru card error:', err);
      sow_toast(`${i18n.t.gateway.botbooruToastFail}: ${err}`, 'Botbooru', 'error');
    } finally {
      busyDownloads[key] = false;
    }
  }
  let liveChubLorebooks = $state<any[]>([]);
  let isChubLoreLoading = $state(false);
  let isChubLoreLoadingMore = $state(false);
  let chubLoreSearched = $state(false);
  let chubLoreError = $state('');
  let chubLoreTotal = $state(0);
  let chubLorePage = $state(1);
  let chubLoreHasMore = $state(false);
  let liveBotbooruLorebooks = $state<any[]>([]);
  let isBotbooruLoreLoading = $state(false);
  let isBotbooruLoreLoadingMore = $state(false);
  let botbooruLoreSearched = $state(false);
  let botbooruLoreError = $state('');
  let botbooruLoreTotal = $state(0);
  let botbooruLorePage = $state(1);
  let botbooruLoreHasMore = $state(false);
  function compactNumber(value: any): string {
    const n = Number(value) || 0;
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}m`;
    if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
    return String(n);
  }
  function chubLoreCreator(fullPath: string): string {
    const parts = (fullPath || '').split('/').filter(Boolean);
    if (parts.length >= 2 && parts[0].toLowerCase() === 'lorebooks') return parts[1];
    return parts[0] || 'Chub AI';
  }
  function catalogDescription(raw: string, fallback: string): string {
    const text = (raw || '').trim();
    if (!text) return fallback;
    if (text.toLowerCase() === "creator's notes go here.") return fallback;
    return text;
  }
  function chubLoreKey(book: any): string {
    return `chubLore:${book.chub_id ?? book.external_id ?? book.id ?? book.full_path ?? book.name}`;
  }
  function botbooruLoreKey(book: any): string {
    return `botbooruLore:${book.botbooru_number ?? book.external_number ?? book.id ?? book.name}`;
  }
  function mapChubLorebookNode(n: any) {
    const fullPath = n.full_path || '';
    const topics = Array.isArray(n.topics)
      ? n.topics
          .filter((t: any) => typeof t === 'string' && t.trim())
          .map((t: string) => t.trim())
      : [];
    return {
      id: String(n.id ?? fullPath),
      chub_id: n.id ?? fullPath,
      full_path: fullPath,
      name: n.name || i18n.t.gateway.loreUntitled,
      creator: chubLoreCreator(fullPath),
      stars: n.star_count > 0 ? compactNumber(n.star_count) : '',
      downloads: n.download_count > 0 ? compactNumber(n.download_count) : '',
      likes: n.n_favorites || 0,
      tokens: n.n_tokens || 0,
      description:
        catalogDescription(n.description || n.tagline || '', i18n.t.gateway.chubLoreTaglineDefault),
      tags: topics.slice(0, 6),
      kind: 'chubLore',
    };
  }
  function mapBotbooruLorebookItem(p: any) {
    const keys = Array.isArray(p.top_keys)
      ? p.top_keys
          .filter((k: any) => typeof k === 'string' && k.trim())
          .map((k: string) => k.trim())
      : [];
    const snippet = (p.first_entry_snippet || p.tagline || '').trim();
    return {
      id: String(p.id ?? p.number),
      botbooru_id: p.id,
      botbooru_number: p.number,
      name: p.title || i18n.t.gateway.loreUntitled,
      creator: p.uploader_username || (p.uploader_id ? `User #${p.uploader_id}` : 'Botbooru'),
      stars: p.favorite_count > 0 ? compactNumber(p.favorite_count) : '',
      downloads: p.downloads > 0 ? compactNumber(p.downloads) : '0',
      likes: p.favorite_count || 0,
      tokens: p.token_estimate || 0,
      entry_count: p.entry_count || p.toc_total || 0,
      description: snippet || i18n.t.gateway.botbooruLoreTaglineDefault,
      tags: keys.slice(0, 4),
      rating: p.content_rating || '',
      kind: 'botbooruLore',
    };
  }
  async function performChubLoreSearch() {
    if (!isTauri()) {
      chubLoreError = i18n.t.gateway.chubLoreDesktopOnly;
      chubLoreSearched = true;
      sow_toast(chubLoreError, 'Chub AI Lorebooks', 'info');
      return;
    }
    isChubLoreLoading = true;
    chubLoreSearched = true;
    chubLoreError = '';
    try {
      const res = await searchChubLorebooks(
        searchQuery.trim(),
        1,
        nsfwEnabled,
        chubSortApi(selectedChubLoreSort),
        selectedChubLoreTag.trim(),
      );
      chubLorePage = 1;
      chubLoreTotal = res?.total_count || 0;
      chubLoreHasMore = !!res?.has_more;
      liveChubLorebooks = (res?.nodes || []).map(mapChubLorebookNode);
      if (liveChubLorebooks.length === 0) {
        chubLoreError = i18n.t.gateway.chubLoreNoneFound;
      }
    } catch (err) {
      console.error('Chub lorebook search error:', err);
      chubLoreError = `${i18n.t.gateway.chubLoreSearchFail}: ${err}. ${i18n.t.gateway.chubLoreNetHint}`;
      liveChubLorebooks = [];
      chubLoreHasMore = false;
      sow_toast(chubLoreError, 'Chub AI Lorebooks', 'error');
    } finally {
      isChubLoreLoading = false;
    }
  }
  async function loadMoreChubLore() {
    if (isChubLoreLoading || isChubLoreLoadingMore || !chubLoreHasMore) return;
    isChubLoreLoadingMore = true;
    try {
      const res = await searchChubLorebooks(
        searchQuery.trim(),
        chubLorePage + 1,
        nsfwEnabled,
        chubSortApi(selectedChubLoreSort),
        selectedChubLoreTag.trim(),
      );
      const more = (res?.nodes || []).map(mapChubLorebookNode);
      const known = new Set(liveChubLorebooks.map((b) => b.full_path || b.id));
      liveChubLorebooks = [
        ...liveChubLorebooks,
        ...more.filter((b) => !known.has(b.full_path || b.id)),
      ];
      chubLorePage += 1;
      chubLoreTotal = res?.total_count || chubLoreTotal;
      chubLoreHasMore = !!res?.has_more;
    } catch (err) {
      console.error('Chub lorebook load-more error:', err);
      sow_toast(`${i18n.t.gateway.chubLoreMoreFail}: ${err}`, 'Chub AI Lorebooks', 'error');
    } finally {
      isChubLoreLoadingMore = false;
    }
  }
  async function performBotbooruLoreSearch() {
    if (!isTauri()) {
      botbooruLoreError = i18n.t.gateway.botbooruLoreDesktopOnly;
      botbooruLoreSearched = true;
      sow_toast(botbooruLoreError, 'Botbooru Lorebooks', 'info');
      return;
    }
    isBotbooruLoreLoading = true;
    botbooruLoreSearched = true;
    botbooruLoreError = '';
    try {
      const res = await searchBotbooruLorebooks(
        searchQuery.trim(),
        1,
        false,
        botbooruSortApi(selectedBotbooruLoreSort),
      );
      botbooruLorePage = 1;
      botbooruLoreTotal = res?.total || 0;
      botbooruLoreHasMore = !!res?.has_more;
      liveBotbooruLorebooks = (res?.items || []).map(mapBotbooruLorebookItem);
      if (liveBotbooruLorebooks.length === 0) {
        botbooruLoreError = i18n.t.gateway.botbooruLoreNoneFound;
      }
    } catch (err) {
      console.error('Botbooru lorebook search error:', err);
      botbooruLoreError = `${i18n.t.gateway.botbooruLoreSearchFail}: ${err}. ${i18n.t.gateway.botbooruLoreNetHint}`;
      liveBotbooruLorebooks = [];
      botbooruLoreHasMore = false;
      sow_toast(botbooruLoreError, 'Botbooru Lorebooks', 'error');
    } finally {
      isBotbooruLoreLoading = false;
    }
  }
  async function loadMoreBotbooruLore() {
    if (isBotbooruLoreLoading || isBotbooruLoreLoadingMore || !botbooruLoreHasMore) return;
    isBotbooruLoreLoadingMore = true;
    try {
      const res = await searchBotbooruLorebooks(
        searchQuery.trim(),
        botbooruLorePage + 1,
        false,
        botbooruSortApi(selectedBotbooruLoreSort),
      );
      const more = (res?.items || []).map(mapBotbooruLorebookItem);
      const known = new Set(liveBotbooruLorebooks.map((b) => b.id));
      liveBotbooruLorebooks = [
        ...liveBotbooruLorebooks,
        ...more.filter((b) => !known.has(b.id)),
      ];
      botbooruLorePage += 1;
      botbooruLoreTotal = res?.total || botbooruLoreTotal;
      botbooruLoreHasMore = !!res?.has_more;
    } catch (err) {
      console.error('Botbooru lorebook load-more error:', err);
      sow_toast(`${i18n.t.gateway.botbooruLoreMoreFail}: ${err}`, 'Botbooru Lorebooks', 'error');
    } finally {
      isBotbooruLoreLoadingMore = false;
    }
  }
  async function downloadChubLorebookEntry(book: any) {
    const key = chubLoreKey(book);
    if (busyDownloads[key]) return;
    const identifier = String(
      book.chub_id ?? book.external_id ?? book.id ?? book.full_path ?? '',
    ).trim();
    if (!identifier) {
      sow_toast(i18n.t.gateway.chubLoreToastFail, 'Chub AI Lorebooks', 'error');
      return;
    }
    busyDownloads[key] = true;
    sow_toast(
      i18n.t.gateway.chubLoreToastLoading.replace('{name}', book.name),
      'Chub AI Lorebooks',
      'info',
    );
    try {
      const bytes = await downloadChubLorebook(identifier);
      const loreData = normalizeExternalLorebookData(JSON.parse(new TextDecoder().decode(bytes)));
      const existing = settingsStore.userData?.lorebooks || {};
      const name = dedupName(
        externalLorebookName(book, loreData),
        (n) => n in existing,
      );
      settingsStore.saveLorebook(name, { ...loreData, name });
      sow_toast(
        i18n.t.gateway.chubLoreToastDone.replace('{name}', name),
        'Chub AI Lorebooks',
        'success',
      );
    } catch (err) {
      console.error('Chub lorebook download error:', err);
      sow_toast(
        `${i18n.t.gateway.chubLoreToastFail}: ${err}`,
        'Chub AI Lorebooks',
        'error',
      );
    } finally {
      busyDownloads[key] = false;
    }
  }
  async function downloadBotbooruLorebookEntry(book: any) {
    const key = botbooruLoreKey(book);
    if (busyDownloads[key]) return;
    const number = book.botbooru_number ?? book.external_number ?? book.id;
    if (number === undefined || number === null || number === '') {
      sow_toast(i18n.t.gateway.botbooruLoreToastFail, 'Botbooru Lorebooks', 'error');
      return;
    }
    busyDownloads[key] = true;
    sow_toast(
      i18n.t.gateway.botbooruLoreToastLoading.replace('{name}', book.name),
      'Botbooru Lorebooks',
      'info',
    );
    try {
      const bytes = await downloadBotbooruLorebook(number);
      const loreData = normalizeExternalLorebookData(JSON.parse(new TextDecoder().decode(bytes)));
      const existing = settingsStore.userData?.lorebooks || {};
      const name = dedupName(
        externalLorebookName(book, loreData),
        (n) => n in existing,
      );
      settingsStore.saveLorebook(name, { ...loreData, name });
      sow_toast(
        i18n.t.gateway.botbooruLoreToastDone.replace('{name}', name),
        'Botbooru Lorebooks',
        'success',
      );
    } catch (err) {
      console.error('Botbooru lorebook download error:', err);
      sow_toast(
        `${i18n.t.gateway.botbooruLoreToastFail}: ${err}`,
        'Botbooru Lorebooks',
        'error',
      );
    } finally {
      busyDownloads[key] = false;
    }
  }
  async function openExternalLoreDetail(book: any, source: ExternalLoreSource) {
    const key = source === 'chub' ? chubLoreKey(book) : botbooruLoreKey(book);
    if (detailLoading) return;
    detailLoading = key;
    try {
      const bytes =
        source === 'chub'
          ? await downloadChubLorebook(
              String(book.chub_id ?? book.id ?? book.full_path ?? ''),
            )
          : await downloadBotbooruLorebook(
              book.botbooru_number ?? book.id,
            );
      const data = normalizeExternalLorebookData(JSON.parse(new TextDecoder().decode(bytes)));
      const rows = loreEntriesOf(data);
      loreDetail = {
        entry: {
          name: externalLorebookName(book, data),
          author: book.creator || (source === 'chub' ? 'Chub AI' : 'Botbooru'),
          description: data.description || book.description || '',
          entry_count: rows.length,
          download_url: key,
          source,
          external_id: book.chub_id ?? book.id,
          external_number: book.botbooru_number,
        },
        data,
      };
    } catch (err) {
      console.error(`${source} lorebook preview error:`, err);
      sow_toast(
        `${source === 'chub' ? i18n.t.gateway.chubLoreOpenFail : i18n.t.gateway.botbooruLoreOpenFail}: ${err}`,
        source === 'chub' ? 'Chub AI Lorebooks' : 'Botbooru Lorebooks',
        'error',
      );
    } finally {
      detailLoading = '';
    }
  }
</script>
<div class="flex-1 h-full overflow-hidden flex flex-col select-none text-[var(--text-primary)]">
  <div class="p-5 border-b border-[var(--glass-border)] bg-black/15 flex flex-col xl:flex-row items-start xl:items-center justify-between gap-4 shrink-0 backdrop-blur-md">
    <div class="min-w-0 shrink-0">
      <h1 class="text-xl font-black tracking-tight text-white flex items-center gap-2">
        <Globe class="w-5 h-5 text-[var(--accent)] shrink-0" />
        <span class="truncate">Soul Hub</span>
      </h1>
      <p class="text-xs text-[var(--text-secondary)] mt-0.5">
        {i18n.t.gateway.hubSubtitle}
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-2 w-full xl:w-auto min-w-0">
      {#if activeTab === 'chub'}
        <div class="w-36">
          <SowSelect
            bind:value={selectedTag}
            options={tagsList.map((tag) => ({ value: tag, label: tag === '' ? i18n.t.gateway.tagAll : tag }))}
            onchange={(newTag) => {
              selectedTag = newTag;
              void performChubSearch();
            }}
          />
        </div>
        <div class="w-40">
          <SowSelect
            bind:value={selectedSort}
            options={sortOptions.map((sort) => ({ value: sort, label: chubSortLabel(sort) }))}
            onchange={(newSort) => {
              selectedSort = newSort;
              void performChubSearch();
            }}
          />
        </div>
        <button
          onclick={toggleNsfw}
          class="h-9 px-3 rounded-xl border text-xs font-bold transition-colors duration-150 cursor-pointer flex items-center gap-1.5 shrink-0
                 {nsfwEnabled ? 'bg-rose-500/20 text-rose-400 border-rose-500/40' : 'bg-white/5 text-white/50 border-[var(--glass-border)]'}"
        >
          <ShieldAlert class="w-3.5 h-3.5 shrink-0" />
          <span class="whitespace-nowrap">NSFW {nsfwEnabled ? i18n.t.gateway.nsfwOn : i18n.t.gateway.nsfwOff}</span>
        </button>
      {:else if activeTab === 'chubLore'}
        <div class="w-36">
          <SowSelect
            bind:value={selectedChubLoreTag}
            options={tagsList.map((tag) => ({ value: tag, label: tag === '' ? i18n.t.gateway.tagAll : tag }))}
            onchange={(newTag) => {
              selectedChubLoreTag = newTag;
              void performChubLoreSearch();
            }}
          />
        </div>
        <div class="w-40">
          <SowSelect
            bind:value={selectedChubLoreSort}
            options={sortOptions.map((sort) => ({ value: sort, label: chubSortLabel(sort) }))}
            onchange={(newSort) => {
              selectedChubLoreSort = newSort;
              void performChubLoreSearch();
            }}
          />
        </div>
        <button
          onclick={toggleNsfw}
          class="h-9 px-3 rounded-xl border text-xs font-bold transition-colors duration-150 cursor-pointer flex items-center gap-1.5 shrink-0
                 {nsfwEnabled ? 'bg-rose-500/20 text-rose-400 border-rose-500/40' : 'bg-white/5 text-white/50 border-[var(--glass-border)]'}"
        >
          <ShieldAlert class="w-3.5 h-3.5 shrink-0" />
          <span class="whitespace-nowrap">NSFW {nsfwEnabled ? i18n.t.gateway.nsfwOn : i18n.t.gateway.nsfwOff}</span>
        </button>
      {:else if activeTab === 'botbooru'}
        <div class="w-36">
          <SowSelect
            bind:value={selectedBotbooruTag}
            options={botbooruTagsList.map((tag) => ({ value: tag, label: tag === '' ? i18n.t.gateway.tagAll : tag }))}
            onchange={(newTag) => {
              selectedBotbooruTag = newTag;
              void performBotbooruSearch();
            }}
          />
        </div>
        <div class="w-40">
          <SowSelect
            bind:value={selectedBotbooruSort}
            options={botbooruSortOptions.map((sort) => ({ value: sort, label: botbooruSortLabel(sort) }))}
            onchange={(newSort) => {
              selectedBotbooruSort = newSort;
              void performBotbooruSearch();
            }}
          />
        </div>
      {:else if activeTab === 'botbooruLore'}
        <div class="w-40">
          <SowSelect
            bind:value={selectedBotbooruLoreSort}
            options={botbooruLoreSortOptions.map((sort) => ({ value: sort, label: botbooruSortLabel(sort) }))}
            onchange={(newSort) => {
              selectedBotbooruLoreSort = newSort;
              void performBotbooruLoreSearch();
            }}
          />
        </div>
      {/if}
      <SowSearch
        bind:value={searchQuery}
        onsubmit={() => {
          if (activeTab === 'chub') void performChubSearch();
          if (activeTab === 'chubLore') void performChubLoreSearch();
          if (activeTab === 'botbooru') void performBotbooruSearch();
          if (activeTab === 'botbooruLore') void performBotbooruLoreSearch();
        }}
        placeholder={activeTab === 'chub'
          ? i18n.t.gateway.chubSearchPh
          : activeTab === 'chubLore'
            ? i18n.t.gateway.chubLoreSearchPh
            : activeTab === 'botbooru'
              ? i18n.t.gateway.botbooruSearchPh
              : activeTab === 'botbooruLore'
                ? i18n.t.gateway.botbooruLoreSearchPh
                : i18n.t.gateway.filterPh}
        class="w-full md:w-60 flex-1 min-w-[200px] md:max-w-60"
      />
    </div>
  </div>
  <div class="flex-1 flex min-h-0 overflow-hidden">
    <aside class="w-60 p-3 border-r border-[var(--glass-border)] bg-black/20 flex flex-col gap-1 shrink-0 overflow-y-auto no-scrollbar scrollbar-none">
      <EditorNavItem title="Soul Gateway" subtitle={i18n.t.gateway.railSoul} imageSrc={soulIconSrc} active={activeTab === 'soul'} onclick={() => switchTab('soul')} />
      <EditorNavItem title="Chub AI" subtitle={i18n.t.gateway.railChub} imageSrc={chubaiIconSrc} icon={Globe} iconClass="text-sky-400" active={activeTab === 'chub'} onclick={() => switchTab('chub')} />
      <EditorNavItem title="Chub AI Lorebooks" subtitle={i18n.t.gateway.railChubLore} icon={BookOpen} iconClass="text-[var(--accent-bright)]" active={activeTab === 'chubLore'} onclick={() => switchTab('chubLore')} />
      <EditorNavItem title="Botbooru" subtitle={i18n.t.gateway.railBotbooru} imageSrc={botbooruIconSrc} icon={Compass} iconClass="text-emerald-400" active={activeTab === 'botbooru'} onclick={() => switchTab('botbooru')} />
      <EditorNavItem title="Botbooru Lorebooks" subtitle={i18n.t.gateway.railBotbooruLore} icon={BookOpen} iconClass="text-[var(--accent-bright)]" active={activeTab === 'botbooruLore'} onclick={() => switchTab('botbooruLore')} />
      <EditorNavItem title="SoW Lorebooks" subtitle={i18n.t.gateway.railLore} icon={BookOpen} iconClass="text-purple-400" active={activeTab === 'lore'} onclick={() => switchTab('lore')} />
      <EditorNavItem title="Soul Stage" subtitle={i18n.t.gateway.railScenes} icon={Dices} iconClass="text-amber-300" active={activeTab === 'scenes'} onclick={() => switchTab('scenes')} />
    </aside>
    <main
      bind:this={contentScroll}
      onscroll={handleContentScroll}
      class="flex-1 p-6 overflow-y-auto min-w-0 [scrollbar-gutter:stable]"
    >
      {#if activeTab === 'soul'}
        <div class="flex items-center justify-between gap-3 mb-4 flex-wrap">
          <div class="flex items-center gap-2 text-xs text-white/50 min-w-0">
            <span class="truncate">
              {soulEntries.length > 0
                ? `${i18n.t.gateway.soulCount}: ${soulEntries.length}${soulFromCache ? ` (${i18n.t.gateway.soulCached})` : ''}`
                : i18n.t.gateway.soulFromRepo}
            </span>
          </div>
          <button
            type="button"
            onclick={() => void loadSoul(true)}
            disabled={soulLoading}
            class="h-8 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/70 hover:text-white transition-colors duration-150 cursor-pointer flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          >
            <RefreshCw class="w-3.5 h-3.5 {soulLoading ? 'animate-spin' : ''}" />
            <span>{soulLoading ? i18n.t.gateway.refreshing : i18n.t.gateway.refresh}</span>
          </button>
        </div>
        {#if soulLoading && soulEntries.length === 0}
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {#each [0, 1, 2, 3, 4, 5] as i}
              <div class="rounded-2xl p-4 border border-white/10 bg-white/[0.02] flex flex-col gap-3 animate-pulse">
                <div class="flex items-start gap-3.5">
                  <div class="w-16 h-20 rounded-xl bg-white/10 shrink-0"></div>
                  <div class="flex-1 flex flex-col gap-2 pt-1">
                    <div class="h-3.5 rounded bg-white/10 w-3/4"></div>
                    <div class="h-3 rounded bg-white/5 w-full"></div>
                    <div class="h-3 rounded bg-white/5 w-2/3"></div>
                  </div>
                </div>
              </div>
            {/each}
          </div>
        {:else if soulError && soulEntries.length === 0}
          <div class="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-4 gap-3">
            <Globe class="w-10 h-10 text-white/20" />
            <p class="text-sm font-bold text-white">{i18n.t.gateway.soulLoadFail}</p>
            <p class="text-xs text-white/50 max-w-[420px]">{soulError}</p>
            <button
              type="button"
              onclick={() => void loadSoul(true)}
              class="mt-1 px-4 py-2 rounded-xl glass-button-primary text-xs font-bold cursor-pointer"
            >
              {i18n.t.gateway.retry}
            </button>
          </div>
        {:else if filteredSoul.length === 0}
          <div class="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-4 gap-3">
            <Search class="w-10 h-10 text-white/20" />
            <p class="text-sm font-bold text-white">{i18n.t.gateway.empty}</p>
            <p class="text-xs text-white/50">{i18n.t.gateway.emptyHint}</p>
          </div>
        {:else}
          <div class="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-5">
            {#each visibleSoul as entry (entry.download_url)}
              {@const busy = !!busyDownloads[entry.download_url]}
              {@const cover = coverUrls[entry.download_url]}
              {@const blurb = soulMeta[entry.download_url]?.description || entry.description}
              <div
                class="group relative w-full max-w-[240px] h-[300px] rounded-2xl overflow-hidden cursor-pointer border border-[var(--glass-border)] hover:border-[var(--accent)] hover:-translate-y-1 hover:shadow-[0_18px_42px_rgba(0,0,0,0.45)] bg-[#141419] transition-all duration-200 ease-out focus-visible:outline-none focus-visible:border-[var(--accent)]"
                onclick={() => void openCardDetail({ ...entry, creator: entry.author, kind: 'soul' })}
                role="button"
                tabindex="0"
                onkeydown={(e) => { if (e.key === 'Enter') void openCardDetail({ ...entry, creator: entry.author, kind: 'soul' }); }}
              >
                {#if cover}
                  <img src={cover} alt={entry.name} class="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-[1.04] transition-transform duration-300" />
                {:else}
                  <div class="absolute inset-0 flex items-center justify-center" style="background: radial-gradient(circle at 50% 0%, var(--accent-soft), transparent 65%), var(--bg-primary);">
                    <span class="text-6xl font-black text-white/25">{(entry.name || '?').slice(0, 1)}</span>
                  </div>
                {/if}
                <div class="absolute inset-0 bg-gradient-to-t from-[#101014] via-[#101014]/45 via-50% to-transparent pointer-events-none"></div>
                <div class="absolute bottom-0 inset-x-0 p-3.5 flex flex-col gap-1">
                  <span class="text-sm font-bold text-white truncate drop-shadow">{entry.name}</span>
                  <span class="text-[11px] text-amber-300/80 truncate">✒️ {entry.author || 'SoulOfWaifu'}</span>
                  {#if blurb}
                    <p class="text-[11px] text-white/60 leading-snug line-clamp-2">{blurb}</p>
                  {/if}
                  <button
                    type="button"
                    onclick={(e) => { e.stopPropagation(); void downloadSoulCard(entry); }}
                    disabled={busy}
                    class="mt-1.5 w-full h-8 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 border disabled:opacity-50 bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)] backdrop-blur-sm hover:brightness-110"
                  >
                    <Download class="w-3.5 h-3.5 {busy ? 'animate-pulse' : ''}" />
                    <span>{busy ? i18n.t.gateway.downloading : i18n.t.gateway.download}</span>
                  </button>
                </div>
              </div>
            {/each}
          </div>
          {#if soulVisible < filteredSoul.length}
            <div class="flex items-center justify-center gap-2 py-6 text-xs text-white/40">
              <span class="w-4 h-4 rounded-full border-2 border-white/20 border-t-white/60 animate-spin"></span>
              <span>{i18n.t.gateway.soulShown.replace('{a}', String(visibleSoul.length)).replace('{b}', String(filteredSoul.length))}</span>
            </div>
          {:else if filteredSoul.length > PAGE_SIZE}
            <div class="text-center py-6 text-xs text-white/30">{i18n.t.gateway.soulAllShown.replace('{n}', String(filteredSoul.length))}</div>
          {/if}
        {/if}
      {/if}
      {#if activeTab === 'chub'}
        {#if chubTotal > 0 && liveChubCards.length > 0}
          <div class="flex items-center gap-2 text-xs text-white/50 mb-4">
            <Globe class="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>{i18n.t.gateway.chubFound.replace('{t}', String(chubTotal)).replace('{s}', String(liveChubCards.length))}</span>
          </div>
        {/if}
        {#if liveChubCards.length > 0}
        <div class="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-5">
          {#each liveChubCards as card (card.full_path || card.id)}
            {@const busy = !!busyDownloads[card.full_path || card.name]}
            <div
              class="group relative w-full max-w-[240px] h-[300px] rounded-2xl overflow-hidden cursor-pointer border border-[var(--glass-border)] hover:border-[var(--accent)] hover:-translate-y-1 hover:shadow-[0_18px_42px_rgba(0,0,0,0.45)] bg-[#141419] transition-all duration-200 ease-out focus-visible:outline-none focus-visible:border-[var(--accent)]"
              onclick={() => void openCardDetail(card)}
              role="button"
              tabindex="0"
              onkeydown={(e) => { if (e.key === 'Enter') void openCardDetail(card); }}
            >
              {#if card.avatar}
                <img src={card.avatar} alt={card.name} class="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-[1.04] transition-transform duration-300" />
              {:else}
                <div class="absolute inset-0 flex items-center justify-center" style="background: radial-gradient(circle at 50% 0%, var(--accent-soft), transparent 65%), var(--bg-primary);">
                  <span class="text-6xl font-black text-white/25">{(card.name || '?').slice(0, 1)}</span>
                </div>
              {/if}
              <div class="absolute inset-0 bg-gradient-to-t from-[#101014] via-[#101014]/45 via-50% to-transparent pointer-events-none"></div>
              <div class="absolute bottom-0 inset-x-0 p-3.5 flex flex-col gap-1">
                <span class="text-sm font-bold text-white truncate drop-shadow">{card.name}</span>
                <span class="text-[11px] text-sky-300/80 truncate">✒️ {card.creator}</span>
                <div class="flex items-center gap-2.5 text-[11px] font-mono">
                  {#if card.stars && card.stars !== '—'}
                    <span class="text-[var(--accent-bright)] flex items-center gap-1" use:tooltip={{ text: i18n.t.gateway.favoritesHint, position: 'top' }}>
                      <Star class="w-3 h-3" /> {card.stars}
                    </span>
                  {/if}
                  <span class="text-sky-300/80">💾 {card.downloads}</span>
                  {#if card.tokens > 0}<span class="text-white/45">⚙ {card.tokens > 1000 ? `${(card.tokens / 1000).toFixed(1)}k` : card.tokens}</span>{/if}
                </div>
                <button
                  type="button"
                  onclick={(e) => { e.stopPropagation(); void downloadChubCardItem(card); }}
                  disabled={busy}
                  class="mt-1.5 w-full h-8 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 border bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)] backdrop-blur-sm hover:brightness-110 disabled:opacity-50"
                >
                  <Download class="w-3.5 h-3.5 {busy ? 'animate-spin' : ''}" />
                  <span>{busy ? i18n.t.gateway.downloading : i18n.t.gateway.download}</span>
                </button>
              </div>
            </div>
          {/each}
        </div>
        {#if isChubLoadingMore}
          <div class="flex items-center justify-center gap-2 py-6 text-xs text-white/40">
            <span class="w-4 h-4 rounded-full border-2 border-white/20 border-t-white/60 animate-spin"></span>
            <span>{i18n.t.gateway.chubLoadMore}</span>
          </div>
        {:else if chubHasMore}
          <button
            type="button"
            onclick={() => void loadMoreChub()}
            class="mx-auto mt-2 mb-4 block px-5 h-9 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white transition-colors duration-150 cursor-pointer"
          >
            {i18n.t.gateway.chubShowMore}
          </button>
        {:else if liveChubCards.length > 0}
          <div class="text-center py-6 text-xs text-white/30">{i18n.t.gateway.chubAllShown.replace('{s}', String(liveChubCards.length)).replace('{t}', String(chubTotal))}</div>
        {/if}
        {:else}
        <div class="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-4 gap-3">
          {#if isChubLoading}
            <p class="text-sm text-white/60">{i18n.t.gateway.chubSearching}</p>
          {:else if !chubSearched}
            <Globe class="w-10 h-10 text-white/20" />
            <p class="text-sm font-bold text-white">{i18n.t.gateway.chubPrompt}</p>
            <p class="text-xs text-white/50 max-w-[420px]">{i18n.t.gateway.chubPromptHint}</p>
            {#if !isTauri()}
              <p class="text-[11px] text-amber-400/90 max-w-[420px]">{i18n.t.gateway.chubBrowserWarn}</p>
            {/if}
          {:else}
            <Search class="w-10 h-10 text-white/20" />
            <p class="text-sm font-bold text-white">{i18n.t.gateway.empty}</p>
            <p class="text-xs text-white/50 max-w-[460px]">{chubError || i18n.t.gateway.chubEmptyFallback}</p>
            <button
              type="button"
              onclick={() => void performChubSearch()}
              class="mt-1 px-4 py-2 rounded-xl glass-button-primary text-xs font-bold cursor-pointer"
            >
              {i18n.t.gateway.retry}
            </button>
          {/if}
        </div>
        {/if}
      {/if}
      {#if activeTab === 'chubLore'}
        {#if chubLoreTotal > 0 && liveChubLorebooks.length > 0}
          <div class="flex items-center gap-2 text-xs text-white/50 mb-4">
            <BookOpen class="w-3.5 h-3.5 text-[var(--accent-bright)] shrink-0" />
            <span>{i18n.t.gateway.chubLoreFound.replace('{t}', String(chubLoreTotal)).replace('{s}', String(liveChubLorebooks.length))}</span>
          </div>
        {/if}
        {#if liveChubLorebooks.length > 0}
          <div class="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-5">
            {#each liveChubLorebooks as book (book.id)}
              {@const busy = !!busyDownloads[chubLoreKey(book)]}
              {@const previewing = detailLoading === chubLoreKey(book)}
              <div
                class="rounded-2xl p-4 flex flex-col gap-2.5 border border-white/10 hover:border-[var(--accent)] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(0,0,0,0.35)] bg-white/[0.02] transition-all duration-200 ease-out cursor-pointer w-full max-w-[300px] h-[330px]"
                onclick={() => void openExternalLoreDetail(book, 'chub')}
                role="button"
                tabindex="0"
                onkeydown={(e) => { if (e.key === 'Enter') void openExternalLoreDetail(book, 'chub'); }}
              >
                <div class="flex flex-col min-w-0 shrink-0">
                  <span class="text-sm font-bold text-white leading-snug line-clamp-2">{book.name}</span>
                  <span class="text-[11px] text-[var(--accent-bright)]/70 truncate">by {book.creator}{previewing ? ` • ${i18n.t.gateway.opening}` : ''}</span>
                </div>
                <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 shrink-0 h-[22px] overflow-hidden">
                  {#each book.tags.slice(0, 3) as tag}
                    <span class="text-[10px] font-bold text-[var(--accent-bright)]/80 truncate max-w-[120px]">#{tag}</span>
                  {/each}
                </div>
                <div class="h-px bg-white/10 shrink-0"></div>
                <p class="text-xs text-white/50 leading-relaxed line-clamp-4 flex-1 min-h-0 overflow-hidden">{book.description}</p>
                <div class="flex items-center gap-2.5 text-[11px] font-mono shrink-0 min-h-[1.25em]">
                  {#if book.stars}
                    <span class="text-[var(--accent-bright)] flex items-center gap-1" use:tooltip={{ text: i18n.t.gateway.favoritesHint, position: 'top' }}>
                      <Star class="w-3 h-3" /> {book.stars}
                    </span>
                  {/if}
                  {#if book.tokens > 0}<span class="text-white/45">⚙ {compactNumber(book.tokens)}</span>{/if}
                </div>
                <button
                  type="button"
                  onclick={(e) => { e.stopPropagation(); void downloadChubLorebookEntry(book); }}
                  disabled={busy}
                  class="w-full h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 border disabled:opacity-50 bg-[var(--accent)] border-transparent text-[var(--accent-foreground)] hover:brightness-110 shrink-0"
                >
                  <Download class="w-3.5 h-3.5 {busy ? 'animate-pulse' : ''}" />
                  <span>{busy ? i18n.t.gateway.downloading : i18n.t.gateway.loreToLib}</span>
                </button>
              </div>
            {/each}
          </div>
          {#if isChubLoreLoadingMore}
            <div class="flex items-center justify-center gap-2 py-6 text-xs text-white/40">
              <span class="w-4 h-4 rounded-full border-2 border-white/20 border-t-white/60 animate-spin"></span>
              <span>{i18n.t.gateway.chubLoreLoadMore}</span>
            </div>
          {:else if chubLoreHasMore}
            <button
              type="button"
              onclick={() => void loadMoreChubLore()}
              class="mx-auto mt-2 mb-4 block px-5 h-9 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white transition-colors duration-150 cursor-pointer"
            >
              {i18n.t.gateway.chubLoreShowMore}
            </button>
          {:else if liveChubLorebooks.length > 0}
            <div class="text-center py-6 text-xs text-white/30">{i18n.t.gateway.chubLoreAllShown.replace('{s}', String(liveChubLorebooks.length)).replace('{t}', String(chubLoreTotal || liveChubLorebooks.length))}</div>
          {/if}
        {:else}
          <div class="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-4 gap-3">
            {#if isChubLoreLoading}
              <p class="text-sm text-white/60">{i18n.t.gateway.chubLoreSearching}</p>
            {:else if !chubLoreSearched}
              <BookOpen class="w-10 h-10 text-white/20" />
              <p class="text-sm font-bold text-white">{i18n.t.gateway.chubLorePrompt}</p>
              <p class="text-xs text-white/50 max-w-[420px]">{i18n.t.gateway.chubLorePromptHint}</p>
              {#if !isTauri()}
                <p class="text-[11px] text-amber-400/90 max-w-[420px]">{i18n.t.gateway.chubLoreBrowserWarn}</p>
              {/if}
            {:else}
              <Search class="w-10 h-10 text-white/20" />
              <p class="text-sm font-bold text-white">{i18n.t.gateway.empty}</p>
              <p class="text-xs text-white/50 max-w-[460px]">{chubLoreError || i18n.t.gateway.chubLoreEmptyFallback}</p>
              <button
                type="button"
                onclick={() => void performChubLoreSearch()}
                class="mt-1 px-4 py-2 rounded-xl glass-button-primary text-xs font-bold cursor-pointer"
              >
                {i18n.t.gateway.retry}
              </button>
            {/if}
          </div>
        {/if}
      {/if}
      {#if activeTab === 'botbooru'}
        {#if botbooruTotal > 0 && liveBotbooruCards.length > 0}
          <div class="flex items-center gap-2 text-xs text-white/50 mb-4">
            <Compass class="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{i18n.t.gateway.botbooruFound.replace('{t}', String(botbooruTotal)).replace('{s}', String(liveBotbooruCards.length))}</span>
          </div>
        {/if}
        {#if liveBotbooruCards.length > 0}
        <div class="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-5">
          {#each liveBotbooruCards as card (card.id)}
            {@const busy = !!busyDownloads[card.download_url || card.id]}
            <div
              class="group relative w-full max-w-[240px] h-[300px] rounded-2xl overflow-hidden cursor-pointer border border-[var(--glass-border)] hover:border-[var(--accent)] hover:-translate-y-1 hover:shadow-[0_18px_42px_rgba(0,0,0,0.45)] bg-[#141419] transition-all duration-200 ease-out focus-visible:outline-none focus-visible:border-[var(--accent)]"
              onclick={() => void openCardDetail(card)}
              role="button"
              tabindex="0"
              onkeydown={(e) => { if (e.key === 'Enter') void openCardDetail(card); }}
            >
              {#if card.avatar}
                <img src={card.avatar} alt={card.name} class="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-[1.04] transition-transform duration-300" />
              {:else}
                <div class="absolute inset-0 flex items-center justify-center" style="background: radial-gradient(circle at 50% 0%, var(--accent-soft), transparent 65%), var(--bg-primary);">
                  <span class="text-6xl font-black text-white/25">{(card.name || '?').slice(0, 1)}</span>
                </div>
              {/if}
              <div class="absolute inset-0 bg-gradient-to-t from-[#101014] via-[#101014]/45 via-50% to-transparent pointer-events-none"></div>
              <div class="absolute bottom-0 inset-x-0 p-3.5 flex flex-col gap-1">
                <span class="text-sm font-bold text-white truncate drop-shadow">{card.name}</span>
                <span class="text-[11px] text-emerald-300/80 truncate">✒️ {card.creator}</span>
                <div class="flex items-center gap-2.5 text-[11px] font-mono">
                  {#if card.stars && card.stars !== '—'}
                    <span class="text-[var(--accent-bright)] flex items-center gap-1" use:tooltip={{ text: i18n.t.gateway.favoritesHint, position: 'top' }}>
                      <Star class="w-3 h-3" /> {card.stars}
                    </span>
                  {/if}
                  <span class="text-emerald-300/80">💾 {card.downloads}</span>
                  <span class="text-sky-300/80">👁 {card.views}</span>
                  {#if card.tokens > 0}<span class="text-white/45">⚙ {card.tokens > 1000 ? `${(card.tokens / 1000).toFixed(1)}k` : card.tokens}</span>{/if}
                </div>
                {#if card.tagline}
                  <p class="text-[11px] text-white/60 leading-snug line-clamp-2">{card.tagline}</p>
                {/if}
                <button
                  type="button"
                  onclick={(e) => { e.stopPropagation(); void downloadBotbooruCardItem(card); }}
                  disabled={busy}
                  class="mt-1.5 w-full h-8 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 border bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)] backdrop-blur-sm hover:brightness-110 disabled:opacity-50"
                >
                  <Download class="w-3.5 h-3.5 {busy ? 'animate-spin' : ''}" />
                  <span>{busy ? i18n.t.gateway.downloading : i18n.t.gateway.download}</span>
                </button>
              </div>
            </div>
          {/each}
        </div>
        {#if isBotbooruLoadingMore}
          <div class="flex items-center justify-center gap-2 py-6 text-xs text-white/40">
            <span class="w-4 h-4 rounded-full border-2 border-white/20 border-t-white/60 animate-spin"></span>
            <span>{i18n.t.gateway.botbooruLoadMore}</span>
          </div>
        {:else if botbooruHasMore}
          <button
            type="button"
            onclick={() => void loadMoreBotbooru()}
            class="mx-auto mt-2 mb-4 block px-5 h-9 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white transition-colors duration-150 cursor-pointer"
          >
            {i18n.t.gateway.botbooruShowMore}
          </button>
        {:else if liveBotbooruCards.length > 0}
          <div class="text-center py-6 text-xs text-white/30">{i18n.t.gateway.botbooruAllShown.replace('{s}', String(liveBotbooruCards.length)).replace('{t}', String(botbooruTotal || liveBotbooruCards.length))}</div>
        {/if}
        {:else}
        <div class="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-4 gap-3">
          {#if isBotbooruLoading}
            <p class="text-sm text-white/60">{i18n.t.gateway.botbooruSearching}</p>
          {:else if !botbooruSearched}
            <Compass class="w-10 h-10 text-white/20" />
            <p class="text-sm font-bold text-white">{i18n.t.gateway.botbooruPrompt}</p>
            <p class="text-xs text-white/50 max-w-[420px]">{i18n.t.gateway.botbooruPromptHint}</p>
          {:else}
            <Search class="w-10 h-10 text-white/20" />
            <p class="text-sm font-bold text-white">{i18n.t.gateway.empty}</p>
            <p class="text-xs text-white/50 max-w-[460px]">{botbooruError || i18n.t.gateway.botbooruNoneFound}</p>
            <button
              type="button"
              onclick={() => void performBotbooruSearch()}
              class="mt-1 px-4 py-2 rounded-xl glass-button-primary text-xs font-bold cursor-pointer"
            >
              {i18n.t.gateway.retry}
            </button>
          {/if}
        </div>
        {/if}
      {/if}
      {#if activeTab === 'botbooruLore'}
        {#if botbooruLoreTotal > 0 && liveBotbooruLorebooks.length > 0}
          <div class="flex items-center gap-2 text-xs text-white/50 mb-4">
            <BookOpen class="w-3.5 h-3.5 text-[var(--accent-bright)] shrink-0" />
            <span>{i18n.t.gateway.botbooruLoreFound.replace('{t}', String(botbooruLoreTotal)).replace('{s}', String(liveBotbooruLorebooks.length))}</span>
          </div>
        {/if}
        {#if liveBotbooruLorebooks.length > 0}
          <div class="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-5">
            {#each liveBotbooruLorebooks as book (book.id)}
              {@const busy = !!busyDownloads[botbooruLoreKey(book)]}
              {@const previewing = detailLoading === botbooruLoreKey(book)}
              <div
                class="rounded-2xl p-4 flex flex-col gap-2.5 border border-white/10 hover:border-[var(--accent)] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(0,0,0,0.35)] bg-white/[0.02] transition-all duration-200 ease-out cursor-pointer w-full max-w-[300px] h-[330px]"
                onclick={() => void openExternalLoreDetail(book, 'botbooru')}
                role="button"
                tabindex="0"
                onkeydown={(e) => { if (e.key === 'Enter') void openExternalLoreDetail(book, 'botbooru'); }}
              >
                <div class="flex flex-col min-w-0 shrink-0">
                  <span class="text-sm font-bold text-white leading-snug line-clamp-2">{book.name}</span>
                  <span class="text-[11px] text-[var(--accent-bright)]/70 truncate">by {book.creator}{previewing ? ` • ${i18n.t.gateway.opening}` : ''}</span>
                </div>
                <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 shrink-0 h-[22px] overflow-hidden">
                  {#each book.tags.slice(0, 3) as tag}
                    <span class="text-[10px] font-bold text-[var(--accent-bright)]/80 truncate max-w-[120px]">#{tag}</span>
                  {/each}
                </div>
                <div class="h-px bg-white/10 shrink-0"></div>
                <p class="text-xs text-white/50 leading-relaxed line-clamp-4 flex-1 min-h-0 overflow-hidden">{book.description}</p>
                <div class="flex items-center gap-2.5 text-[11px] font-mono shrink-0 min-h-[1.25em]">
                  <span class="text-[var(--accent-bright)]/80">📖 {book.entry_count}</span>
                  {#if book.tokens > 0}<span class="text-white/45">⚙ {compactNumber(book.tokens)}</span>{/if}
                  {#if book.stars}
                    <span class="text-[var(--accent-bright)] flex items-center gap-1" use:tooltip={{ text: i18n.t.gateway.favoritesHint, position: 'top' }}>
                      <Star class="w-3 h-3" /> {book.stars}
                    </span>
                  {/if}
                </div>
                <button
                  type="button"
                  onclick={(e) => { e.stopPropagation(); void downloadBotbooruLorebookEntry(book); }}
                  disabled={busy}
                  class="w-full h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 border disabled:opacity-50 bg-[var(--accent)] border-transparent text-[var(--accent-foreground)] hover:brightness-110 shrink-0"
                >
                  <Download class="w-3.5 h-3.5 {busy ? 'animate-pulse' : ''}" />
                  <span>{busy ? i18n.t.gateway.downloading : i18n.t.gateway.loreToLib}</span>
                </button>
              </div>
            {/each}
          </div>
          {#if isBotbooruLoreLoadingMore}
            <div class="flex items-center justify-center gap-2 py-6 text-xs text-white/40">
              <span class="w-4 h-4 rounded-full border-2 border-white/20 border-t-white/60 animate-spin"></span>
              <span>{i18n.t.gateway.botbooruLoreLoadMore}</span>
            </div>
          {:else if botbooruLoreHasMore}
            <button
              type="button"
              onclick={() => void loadMoreBotbooruLore()}
              class="mx-auto mt-2 mb-4 block px-5 h-9 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white transition-colors duration-150 cursor-pointer"
            >
              {i18n.t.gateway.botbooruLoreShowMore}
            </button>
          {:else if liveBotbooruLorebooks.length > 0}
            <div class="text-center py-6 text-xs text-white/30">{i18n.t.gateway.botbooruLoreAllShown.replace('{s}', String(liveBotbooruLorebooks.length)).replace('{t}', String(botbooruLoreTotal || liveBotbooruLorebooks.length))}</div>
          {/if}
        {:else}
          <div class="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-4 gap-3">
            {#if isBotbooruLoreLoading}
              <p class="text-sm text-white/60">{i18n.t.gateway.botbooruLoreSearching}</p>
            {:else if !botbooruLoreSearched}
              <BookOpen class="w-10 h-10 text-white/20" />
              <p class="text-sm font-bold text-white">{i18n.t.gateway.botbooruLorePrompt}</p>
              <p class="text-xs text-white/50 max-w-[420px]">{i18n.t.gateway.botbooruLorePromptHint}</p>
            {:else}
              <Search class="w-10 h-10 text-white/20" />
              <p class="text-sm font-bold text-white">{i18n.t.gateway.empty}</p>
              <p class="text-xs text-white/50 max-w-[460px]">{botbooruLoreError || i18n.t.gateway.botbooruLoreNoneFound}</p>
              <button
                type="button"
                onclick={() => void performBotbooruLoreSearch()}
                class="mt-1 px-4 py-2 rounded-xl glass-button-primary text-xs font-bold cursor-pointer"
              >
                {i18n.t.gateway.retry}
              </button>
            {/if}
          </div>
        {/if}
      {/if}
      {#if activeTab === 'lore'}
        <div class="flex items-center justify-between gap-3 mb-4 flex-wrap">
          <div class="flex items-center gap-2 text-xs text-white/50 min-w-0">
            <BookOpen class="w-3.5 h-3.5 text-[var(--accent-bright)] shrink-0" />
            <span class="truncate">
              {loreEntries.length > 0
                ? `${i18n.t.gateway.loreCount}: ${loreEntries.length}${loreFromCache ? ` (${i18n.t.gateway.loreCached})` : ''}`
                : i18n.t.gateway.loreFromRepo}
            </span>
          </div>
          <button
            type="button"
            onclick={() => void loadLore(true)}
            disabled={loreLoading}
            class="h-8 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/70 hover:text-white transition-colors duration-150 cursor-pointer flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          >
            <RefreshCw class="w-3.5 h-3.5 {loreLoading ? 'animate-spin' : ''}" />
            <span>{loreLoading ? i18n.t.gateway.refreshing : i18n.t.gateway.refresh}</span>
          </button>
        </div>
        {#if loreLoading && loreEntries.length === 0}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            {#each [0, 1] as i}
              <div class="rounded-2xl p-5 border border-white/10 bg-white/[0.02] flex flex-col gap-3 animate-pulse">
                <div class="h-3.5 rounded bg-white/10 w-2/3"></div>
                <div class="h-3 rounded bg-white/5 w-full"></div>
                <div class="h-3 rounded bg-white/5 w-1/2"></div>
              </div>
            {/each}
          </div>
        {:else if loreError && loreEntries.length === 0}
          <div class="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-4 gap-3">
            <BookOpen class="w-10 h-10 text-white/20" />
            <p class="text-sm font-bold text-white">{i18n.t.gateway.loreLoadFail}</p>
            <p class="text-xs text-white/50 max-w-[420px]">{loreError}</p>
            <button
              type="button"
              onclick={() => void loadLore(true)}
              class="mt-1 px-4 py-2 rounded-xl glass-button-primary text-xs font-bold cursor-pointer"
            >
              {i18n.t.gateway.retry}
            </button>
          </div>
        {:else if filteredLore.length === 0}
          <div class="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-4 gap-3">
            <Search class="w-10 h-10 text-white/20" />
            <p class="text-sm font-bold text-white">{i18n.t.gateway.empty}</p>
            <p class="text-xs text-white/50">{i18n.t.gateway.emptyHint}</p>
          </div>
        {:else}
          <div class="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-5">
            {#each visibleLore as pack (pack.download_url)}
              {@const busy = !!busyDownloads[pack.download_url]}
              {@const previewing = detailLoading === pack.download_url}
              <div
                class="rounded-2xl p-4 flex flex-col gap-2.5 border border-white/10 hover:border-[var(--accent)] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(0,0,0,0.35)] bg-white/[0.02] transition-all duration-200 ease-out cursor-pointer w-full max-w-[300px] h-[300px]"
                onclick={() => void openLoreDetail(pack)}
                role="button"
                tabindex="0"
                onkeydown={(e) => { if (e.key === 'Enter') void openLoreDetail(pack); }}
              >
                <div class="flex flex-col min-w-0 flex-1 shrink-0">
                  <span class="text-sm font-bold text-white leading-snug line-clamp-2">{pack.name}</span>
                  <span class="text-[11px] text-white/40 truncate">by {pack.author || 'SoulOfWaifu'}{previewing ? ` • ${i18n.t.gateway.opening}` : ''}</span>
                </div>
                <div class="h-px bg-white/10 shrink-0"></div>
                <p class="text-xs text-white/50 leading-relaxed line-clamp-5 flex-1 min-h-0 overflow-hidden">{pack.description}</p>
                <div class="flex items-center gap-2 pt-1 shrink-0">
                  <span class="text-[11px] text-white/50">{pack.entry_count} {i18n.t.gateway.loreEntriesCount}</span>
                </div>
                <button
                  type="button"
                  onclick={(e) => { e.stopPropagation(); void downloadLorebookEntry(pack); }}
                  disabled={busy}
                  class="w-full h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 border disabled:opacity-50 bg-[var(--accent)] border-transparent text-[var(--accent-foreground)] hover:brightness-110 shrink-0"
                >
                  <Download class="w-3.5 h-3.5" />
                  <span>{busy ? i18n.t.gateway.downloading : i18n.t.gateway.loreToLib}</span>
                </button>
              </div>
            {/each}
          </div>
          {#if loreVisible < filteredLore.length}
            <div class="flex items-center justify-center gap-2 py-6 text-xs text-white/40">
              <span class="w-4 h-4 rounded-full border-2 border-white/20 border-t-white/60 animate-spin"></span>
              <span>{i18n.t.gateway.loreShown.replace('{a}', String(visibleLore.length)).replace('{b}', String(filteredLore.length))}</span>
            </div>
          {:else if filteredLore.length > PAGE_SIZE}
            <div class="text-center py-6 text-xs text-white/30">{i18n.t.gateway.loreAllShown.replace('{n}', String(filteredLore.length))}</div>
          {/if}
        {/if}
      {/if}
      {#if activeTab === 'scenes'}
        <div class="flex items-center justify-between gap-3 mb-4 flex-wrap">
          <div class="flex items-center gap-2 text-xs text-white/50 min-w-0">
            <Dices class="w-3.5 h-3.5 text-[var(--accent-bright)] shrink-0" />
            <span class="truncate">
              {sceneEntries.length > 0
                ? `${i18n.t.gateway.scCount}: ${sceneEntries.length}${sceneFromCache ? ` (${i18n.t.gateway.scCached})` : ''}`
                : i18n.t.gateway.scFromRepo}
            </span>
          </div>
          <button
            type="button"
            onclick={() => void loadScenes(true)}
            disabled={sceneLoading}
            class="h-8 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/70 hover:text-white transition-colors duration-150 cursor-pointer flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          >
            <RefreshCw class="w-3.5 h-3.5 {sceneLoading ? 'animate-spin' : ''}" />
            <span>{sceneLoading ? i18n.t.gateway.refreshing : i18n.t.gateway.refresh}</span>
          </button>
        </div>
        {#if sceneLoading && sceneEntries.length === 0}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            {#each [0, 1] as i}
              <div class="rounded-2xl p-5 border border-white/10 bg-white/[0.02] flex flex-col gap-3 animate-pulse">
                <div class="h-3.5 rounded bg-white/10 w-2/3"></div>
                <div class="h-3 rounded bg-white/5 w-full"></div>
                <div class="h-3 rounded bg-white/5 w-1/2"></div>
              </div>
            {/each}
          </div>
        {:else if sceneError && sceneEntries.length === 0}
          <div class="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-4 gap-3">
            <Dices class="w-10 h-10 text-white/20" />
            <p class="text-sm font-bold text-white">{i18n.t.gateway.scLoadFail}</p>
            <p class="text-xs text-white/50 max-w-[420px]">{sceneError}</p>
            <button
              type="button"
              onclick={() => void loadScenes(true)}
              class="mt-1 px-4 py-2 rounded-xl glass-button-primary text-xs font-bold cursor-pointer"
            >
              {i18n.t.gateway.retry}
            </button>
          </div>
        {:else if filteredScenes.length === 0}
          <div class="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-4 gap-3">
            <Search class="w-10 h-10 text-white/20" />
            <p class="text-sm font-bold text-white">{i18n.t.gateway.scEmpty}</p>
            <p class="text-xs text-white/50">{i18n.t.gateway.scEmptyHint}</p>
          </div>
        {:else}
          <div class="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-5">
            {#each visibleScenes as sc (sc.download_url)}
              {@const busy = !!busyDownloads[sc.download_url]}
              {@const previewing = detailLoading === sc.download_url}
              <div
                class="rounded-2xl p-4 flex flex-col gap-2.5 border border-white/10 hover:border-[var(--accent)] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(0,0,0,0.35)] bg-white/[0.02] transition-all duration-200 ease-out cursor-pointer w-full max-w-[300px] h-[300px]"
                onclick={() => void openSceneDetail(sc)}
                role="button"
                tabindex="0"
                onkeydown={(e) => { if (e.key === 'Enter') void openSceneDetail(sc); }}
              >
                <div class="flex flex-col min-w-0 flex-1 shrink-0">
                  <span class="text-sm font-bold text-white leading-snug line-clamp-2">{sc.title}</span>
                  <span class="text-[11px] text-white/40 truncate">by {sc.author || 'SoulOfWaifu'}{previewing ? ` • ${i18n.t.gateway.opening}` : ''}</span>
                </div>
                <div class="h-px bg-white/10 shrink-0"></div>
                <p class="text-xs text-white/50 leading-relaxed line-clamp-5 flex-1 min-h-0 overflow-hidden">{sc.description}</p>
                <div class="text-[11px] text-white/50 truncate shrink-0 min-h-[1.25em]">{#if sc.starting_location}{sc.starting_location}{/if}</div>
                <button
                  type="button"
                  onclick={(e) => { e.stopPropagation(); void downloadSceneEntry(sc); }}
                  disabled={busy}
                  class="w-full h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 border disabled:opacity-50 bg-[var(--accent)] border-transparent text-[var(--accent-foreground)] hover:brightness-110 shrink-0"
                >
                  <Download class="w-3.5 h-3.5" />
                  <span>{busy ? i18n.t.gateway.scDownloading : i18n.t.gateway.scDownload}</span>
                </button>
              </div>
            {/each}
          </div>
          {#if sceneVisible < filteredScenes.length}
            <div class="flex items-center justify-center gap-2 py-6 text-xs text-white/40">
              <span class="w-4 h-4 rounded-full border-2 border-white/20 border-t-white/60 animate-spin"></span>
              <span>{i18n.t.gateway.scShown.replace('{a}', String(visibleScenes.length)).replace('{b}', String(filteredScenes.length))}</span>
            </div>
          {:else if filteredScenes.length > PAGE_SIZE}
            <div class="text-center py-6 text-xs text-white/30">{i18n.t.gateway.scAllShown.replace('{n}', String(filteredScenes.length))}</div>
          {/if}
        {/if}
      {/if}
    </main>
  </div>
  {#if loreDetail}
    {@const rows = loreEntriesOf(loreDetail.data)}
    <SowModal
      title={`${i18n.t.gateway.loreModalTitle}: ${loreDetail.entry.name}`}
      maxWidth="max-w-2xl"
      onclose={() => (loreDetail = null)}
    >
      <div class="flex flex-col gap-4 text-xs">
        <div class="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <div class="min-w-0">
            <h2 class="text-base font-black text-white tracking-tight">{loreDetail.entry.name}</h2>
            <div class="text-[11px] text-white/40">by {loreDetail.entry.author || 'SoulOfWaifu'} • {rows.length} {i18n.t.gateway.loreEntriesCount}</div>
            {#if loreDetail.data?.description || loreDetail.entry.description}
              <p class="text-white/60 leading-relaxed mt-1">{loreDetail.data?.description || loreDetail.entry.description}</p>
            {/if}
          </div>
        </div>
        <div class="flex flex-col gap-2 max-h-[45vh] overflow-y-auto pr-1 sow-scroll min-h-0">
          {#if rows.length === 0}
            <p class="text-white/50">{i18n.t.gateway.loreNoRows}</p>
          {:else}
            {#each rows as row, i (i)}
              <div class="p-3 rounded-2xl bg-black/30 border border-white/10 flex flex-col gap-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-white truncate">{i + 1}. {row.name}</span>
                  <span class="text-[10px] font-mono text-[var(--accent-bright)]/70 truncate max-w-[50%] shrink-0">{row.keys}</span>
                </div>
                {#if row.content}
                  <p class="text-white/70 leading-relaxed text-[11px] line-clamp-3 whitespace-pre-wrap">{row.content}</p>
                {/if}
              </div>
            {/each}
          {/if}
        </div>
        <div class="flex justify-end sticky bottom-[-1.5rem] -mx-6 -mb-6 px-6 py-3.5 bg-[#101014]/95 backdrop-blur-md border-t border-white/10">
          <button
            type="button"
            onclick={() => {
              const e = loreDetail!.entry;
              loreDetail = null;
              if (e.source === 'chub') void downloadChubLorebookEntry(e);
              else if (e.source === 'botbooru') void downloadBotbooruLorebookEntry(e);
              else void downloadLorebookEntry(e);
            }}
            class="px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors duration-150 border bg-[var(--accent)] border-transparent text-[var(--accent-foreground)] hover:brightness-110"
          >
            <Download class="w-3.5 h-3.5" />
            <span>{i18n.t.gateway.loreModalDownload}</span>
          </button>
        </div>
      </div>
    </SowModal>
  {/if}
  {#if sceneDetail}
    {@const d = sceneDetail.data || {}}
    {@const clocks = Array.isArray(d.clocks) ? d.clocks : []}
    {@const quests = Array.isArray(d.quests) ? d.quests : []}
    {@const party = Array.isArray(d.party_characters) ? d.party_characters : []}
    <SowModal
      title={`${i18n.t.gateway.scTitle}: ${sceneDetail.entry.title}`}
      maxWidth="max-w-2xl"
      onclose={() => (sceneDetail = null)}
    >
      <div class="flex flex-col gap-4 text-xs">
        <div class="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <div class="min-w-0">
            <h2 class="text-base font-black text-white tracking-tight">{sceneDetail.entry.title}</h2>
            <div class="text-[11px] text-white/40">by {sceneDetail.entry.author || 'SoulOfWaifu'}</div>
            {#if d.starting_location}<div class="text-[11px] text-white/60 mt-0.5">{d.starting_location}</div>{/if}
            {#if sceneDetail.entry.description}<p class="text-white/60 leading-relaxed mt-1">{sceneDetail.entry.description}</p>{/if}
          </div>
        </div>
        <div class="flex flex-col gap-3 max-h-[45vh] overflow-y-auto pr-1 sow-scroll min-h-0">
          {#if d.world_context}
            <div class="p-3 rounded-2xl bg-black/30 border border-white/10">
              <div class="text-[10px] font-bold uppercase tracking-wider text-white/40 mb-1">{i18n.t.gateway.scWorld}</div>
              <p class="text-white/75 leading-relaxed whitespace-pre-wrap max-h-36 overflow-y-auto sow-scroll">{d.world_context}</p>
            </div>
          {/if}
          {#if d.gm_directive}
            <div class="p-3 rounded-2xl bg-black/30 border border-white/10">
              <div class="text-[10px] font-bold uppercase tracking-wider text-white/40 mb-1">{i18n.t.gateway.scDirective}</div>
              <p class="text-white/70 leading-relaxed whitespace-pre-wrap max-h-36 overflow-y-auto sow-scroll">{d.gm_directive}</p>
            </div>
          {/if}
          {#if party.length > 0}
            <div class="text-white/70">{i18n.t.gateway.scParty}: <b>{party.join(', ')}</b></div>
          {/if}
          {#if clocks.length > 0}
            <div class="flex flex-col gap-1.5">
              <div class="text-[10px] font-bold uppercase tracking-wider text-white/40">{i18n.t.gateway.scClocks} ({clocks.length})</div>
              {#each clocks as clock, i (i)}
                <div class="p-2.5 rounded-2xl bg-black/30 border border-white/10 text-white/70">
                  <b class="text-white">{clock.name || `${i18n.t.gateway.scClockN} ${i + 1}`}</b>
                  {#if clock.segments}<span class="font-mono text-[11px]"> — {clock.filled || 0}/{clock.segments}</span>{/if}
                  {#if clock.description}<p class="mt-0.5 leading-relaxed text-[11px]">{clock.description}</p>{/if}
                </div>
              {/each}
            </div>
          {/if}
          {#if quests.length > 0}
            <div class="flex flex-col gap-1.5">
              <div class="text-[10px] font-bold uppercase tracking-wider text-white/40">{i18n.t.gateway.scQuests} ({quests.length})</div>
              {#each quests as quest, i (i)}
                <div class="p-2.5 rounded-2xl bg-black/30 border border-white/10 text-white/70">
                  <b class="text-white">{quest.title || `${i18n.t.gateway.scQuestN} ${i + 1}`}</b>
                  <span class="font-mono text-[11px] text-white/40"> [{quest.status || 'active'}]</span>
                  {#if quest.description}<p class="mt-0.5 leading-relaxed text-[11px]">{quest.description}</p>{/if}
                </div>
              {/each}
            </div>
          {/if}
          {#if !d.world_context && !d.gm_directive && clocks.length === 0 && quests.length === 0 && party.length === 0}
            <p class="text-white/50">{i18n.t.gateway.scNoRecords}</p>
          {/if}
        </div>
        <div class="flex justify-end sticky bottom-[-1.5rem] -mx-6 -mb-6 px-6 py-3.5 bg-[#101014]/95 backdrop-blur-md border-t border-white/10">
          <button
            type="button"
            onclick={() => { const e = sceneDetail!.entry; sceneDetail = null; void downloadSceneEntry(e); }}
            class="px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors duration-150 border bg-[var(--accent)] border-transparent text-[var(--accent-foreground)] hover:brightness-110"
          >
            <Download class="w-3.5 h-3.5" />
            <span>{i18n.t.gateway.scDownload}</span>
          </button>
        </div>
      </div>
    </SowModal>
  {/if}
</div>
