<script lang="ts">
  import { Download, BookOpen } from 'lucide-svelte';
  import { downloadGatewayBytes, isTauri, searchCharaVault } from '../../ipc';
  import { i18n } from '../../i18n/translations.svelte';

  interface Result {
    name: string;
    author: string;
    description: string;
    download_url: string;
    entry_count: number;
    tags: string[];
  }

  let { lorebooks, query, scrollRoot, busyDownloads, onPreview, onImport }: {
    lorebooks: boolean;
    query: string;
    scrollRoot: HTMLElement | null | undefined;
    busyDownloads: Record<string, boolean>;
    onPreview: (entry: Result) => void;
    onImport: (entry: Result) => void;
  } = $props();

  let entries = $state<Result[]>([]);
  let loading = $state(false);
  let error = $state('');
  let offset = $state(0);
  let hasMore = $state(false);
  let request = 0;
  let pageEnd = $state<HTMLButtonElement>();
  const searchLabel = $derived(lorebooks
    ? i18n.t.gateway.charaVaultLoreSearching
    : i18n.t.gateway.charaVaultCardSearching);
  const moreLabel = $derived(lorebooks
    ? i18n.t.gateway.charaVaultLoreLoadMore
    : i18n.t.gateway.charaVaultCardLoadMore);

  $effect(() => {
    void load(lorebooks, query, 0);
    return () => { request++; };
  });

  $effect(() => {
    if (!pageEnd || !scrollRoot || entries.length === 0) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) loadMore();
    }, { root: scrollRoot, rootMargin: '0px 0px 320px 0px' });
    observer.observe(pageEnd);
    return () => observer.disconnect();
  });

  function loadMore() {
    if (hasMore && !loading && !error) void load(lorebooks, query, offset);
  }

  function loadCover(image: HTMLImageElement, url: string) {
    let active = true;
    let objectUrl: string | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      void downloadGatewayBytes(url).then((bytes) => {
        if (!active) return;
        const blob = new Blob([bytes.slice().buffer], { type: 'image/png' });
        objectUrl = URL.createObjectURL(blob);
        image.addEventListener('load', () => { image.hidden = false; }, { once: true });
        image.src = objectUrl;
      }).catch(() => {});
    }, { root: scrollRoot ?? null, rootMargin: '160px 0px' });
    observer.observe(image.parentElement ?? image);
    return {
      destroy() {
        active = false;
        observer.disconnect();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      },
    };
  }

  async function load(books: boolean, text: string, start: number) {
    const token = ++request;
    loading = true;
    error = '';
    if (start === 0) {
      entries = [];
      offset = 0;
      hasMore = false;
    }
    try {
      if (!isTauri()) throw new Error(i18n.t.gateway.charaVaultDesktopOnly);
      const response = await searchCharaVault(books, text, start);
      if (token !== request) return;
      const records = books ? response.lorebooks : response.results;
      if (!Array.isArray(records)) throw new Error('Invalid CharaVault catalog response');
      const next: Result[] = books
        ? (response.lorebooks ?? []).filter((row) => row.id > 0 && (row.nsfw === false || row.nsfw === 0)).map((row) => ({
            name: row.name || i18n.t.gateway.loreUntitled,
            author: row.creator || 'CharaVault',
            description: row.description || '',
            download_url: `https://charavault.net/api/lorebooks/download/${row.id}`,
            entry_count: row.entry_count ?? 0,
            tags: row.topics ?? [],
          }))
        : (response.results ?? []).filter((row) => row.folder && row.file && row.nsfw === false)
          .filter((row) => [row.folder, row.file].every((part) => part !== '.' && part !== '..' && !/[\\/]/.test(part)))
          .map((row) => ({
            name: row.name || row.file,
            author: row.creator || 'CharaVault',
            description: row.description_preview || '',
            download_url: `https://charavault.net/cards/${encodeURIComponent(row.folder)}/${encodeURIComponent(row.file)}`,
            entry_count: 0,
            tags: row.tags ?? [],
          }));
      const merged = new Map(entries.map((entry) => [entry.download_url, entry]));
      for (const entry of next) merged.set(entry.download_url, entry);
      entries = [...merged.values()];
      offset = start + records.length;
      hasMore = records.length > 0 && offset < response.total;
    } catch (err) {
      if (token === request) error = String(err);
    } finally {
      if (token === request) loading = false;
    }
  }
</script>

{#snippet importButton(entry: Result)}
  {@const busy = !!busyDownloads[entry.download_url]}
  <button
    type="button"
    class="relative mt-1.5 w-full h-8 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors border bg-[var(--accent-soft)] border-[var(--accent-glow)] text-[var(--accent-bright)] backdrop-blur-sm hover:brightness-110 disabled:opacity-50"
    disabled={busy}
    onclick={() => onImport(entry)}
  >
    <Download class="w-3.5 h-3.5 {busy ? 'animate-spin' : ''}" />
    <span>{busy ? i18n.t.gateway.downloading : i18n.t.gateway.download}</span>
  </button>
{/snippet}

{#if lorebooks}
  <div class="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-5">
    {#each entries as entry (entry.download_url)}
      <article class="relative rounded-2xl p-4 flex flex-col gap-2.5 border border-white/10 hover:border-[var(--accent)] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(0,0,0,0.35)] bg-white/[0.02] transition-all duration-200 ease-out w-full max-w-[300px] h-[330px]">
        <button type="button" class="absolute inset-0 rounded-2xl cursor-pointer focus-visible:outline-[var(--accent)]" aria-label={entry.name} onclick={() => onPreview(entry)}></button>
        <div class="pointer-events-none flex flex-col min-w-0 shrink-0">
          <span class="text-sm font-bold text-white leading-snug line-clamp-2">{entry.name}</span>
          <span class="text-[11px] text-[var(--accent-bright)]/70 truncate">{entry.author}</span>
        </div>
        <div class="pointer-events-none flex flex-wrap items-center gap-x-2 gap-y-0.5 shrink-0 h-[22px] overflow-hidden">
          {#each entry.tags.slice(0, 3) as tag}
            <span class="text-[10px] font-bold text-[var(--accent-bright)]/80 truncate max-w-[120px]">#{tag}</span>
          {/each}
        </div>
        <div class="pointer-events-none h-px bg-white/10 shrink-0"></div>
        <p class="pointer-events-none text-xs text-white/50 leading-relaxed line-clamp-4 flex-1 min-h-0 overflow-hidden">{entry.description}</p>
        <span class="pointer-events-none flex items-center gap-1.5 text-[11px] font-mono text-[var(--accent-bright)]/80">
          <BookOpen class="w-3.5 h-3.5" /> {entry.entry_count}
        </span>
        {@render importButton(entry)}
      </article>
    {/each}
  </div>
{:else}
  <div class="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-5">
    {#each entries as entry (entry.download_url)}
      <article class="group relative w-full max-w-[240px] h-[300px] rounded-2xl overflow-hidden border border-[var(--glass-border)] hover:border-[var(--accent)] hover:-translate-y-1 hover:shadow-[0_18px_42px_rgba(0,0,0,0.45)] bg-[#141419] transition-all duration-200 ease-out focus-within:border-[var(--accent)]">
        <div class="absolute inset-0 flex items-center justify-center bg-[var(--bg-primary)]">
          <span class="text-6xl font-black text-white/25">{entry.name.slice(0, 1)}</span>
        </div>
        <img use:loadCover={entry.download_url} alt="" hidden decoding="async"
          class="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-[1.04] transition-transform duration-300" />
        <div class="absolute inset-0 bg-gradient-to-t from-[#101014] via-[#101014]/45 via-50% to-transparent pointer-events-none"></div>
        <button type="button" class="absolute inset-0 cursor-pointer" aria-label={entry.name} onclick={() => onPreview(entry)}></button>
        <div class="absolute bottom-0 inset-x-0 p-3.5 flex flex-col gap-1 pointer-events-none">
          <span class="text-sm font-bold text-white truncate drop-shadow">{entry.name}</span>
          <span class="text-[11px] text-[var(--accent-bright)]/80 truncate">✒️ {entry.author}</span>
          {#if entry.description}
            <p class="text-[11px] text-white/60 leading-snug line-clamp-2">{entry.description}</p>
          {/if}
          <div class="pointer-events-auto">{@render importButton(entry)}</div>
        </div>
      </article>
    {/each}
  </div>
{/if}
{#if loading || error || hasMore || entries.length === 0}
  <div class="p-6 flex flex-col items-center gap-3 text-center text-sm text-white/60" aria-live="polite">
    {#if loading}
      <p class="flex items-center gap-2">
        <span class="w-4 h-4 rounded-full border-2 border-white/20 border-t-white/60 animate-spin"></span>
        {offset > 0 ? moreLabel : searchLabel}
      </p>
    {:else if error}
      <p>{error}</p>
      <button type="button" class="rounded-xl bg-white/10 px-4 py-2" onclick={() => void load(lorebooks, query, offset)}>{i18n.t.gateway.retry}</button>
    {:else}
      {#if entries.length === 0}
        <p>{lorebooks
          ? i18n.t.gateway.charaVaultLoreNoneFound
          : i18n.t.gateway.charaVaultCardNoneFound}</p>
      {/if}
      {#if hasMore}
        <button type="button" bind:this={pageEnd}
          class="mx-auto px-5 h-9 rounded-xl text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white transition-colors cursor-pointer"
          onclick={loadMore}>{i18n.t.gateway.charaVaultShowMore}</button>
      {/if}
    {/if}
  </div>
{/if}
