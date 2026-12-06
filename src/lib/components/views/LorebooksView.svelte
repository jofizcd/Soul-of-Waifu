<script lang="ts">
  import { BookOpen, Plus, Search, Tag, Zap } from 'lucide-svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruEditorLorebooks, enEditorLorebooks } from '../../i18n/editor_lorebooks';
  const t = $derived(i18n.pick(ruEditorLorebooks, enEditorLorebooks));
  let query = $state('');
  const demoEntries = $derived([
    {
      title: t.view.demoTitle1,
      keys: t.view.demoKeys1,
      content: t.view.demoContent1,
    },
    {
      title: t.view.demoTitle2,
      keys: t.view.demoKeys2,
      content: t.view.demoContent2,
    },
    {
      title: t.view.demoTitle3,
      keys: t.view.demoKeys3,
      content: t.view.demoContent3,
    },
  ]);
  const realEntries = $derived.by(() => {
    const out: Array<{ title: string; keys: string; content: string; enabled: boolean; source: string }> = [];
    const userLore: any = (settingsStore as any)?.userData?.lorebooks || {};
    for (const [name, book] of Object.entries(userLore)) {
      const entries: any[] = Array.isArray(book) ? (book as any[]) : ((book as any)?.entries || []);
      for (const e of entries) {
        out.push({
          title: `${name}: ${e?.name || e?.title || t.view.entryFallback}`,
          keys: [...(e?.keys || e?.key || [])].join(', '),
          content: e?.content || e?.text || '',
          enabled: e?.enabled !== false,
          source: 'settings',
        });
      }
    }
    for (const l of chatStore.lorebooks || []) {
      out.push({ title: l.title, keys: (l.keys || []).join(', '), content: l.content, enabled: l.enabled, source: 'chat' });
    }
    return out;
  });
  const lastUserText = $derived.by(() => {
    const msgs = [...chatStore.messages].reverse().find((m) => m.sender === 'user');
    return (msgs?.text || '').toLowerCase();
  });
  const visible = $derived.by(() => {
    const q = query.trim().toLowerCase();
    const list = realEntries.length ? realEntries : demoEntries.map((d) => ({ ...d, enabled: true, source: 'demo' }));
    const hits = list.map((item) => {
      const keys = item.keys.toLowerCase().split(',').map((s: string) => s.trim()).filter(Boolean);
      const hit = keys.length > 0 && keys.some((k: string) => lastUserText.includes(k));
      return { ...item, hit };
    });
    if (!q) return hits;
    return hits.filter((i) => (i.title + ' ' + i.keys + ' ' + i.content).toLowerCase().includes(q));
  });
</script>
<div class="flex-1 h-full overflow-y-auto p-6 flex flex-col gap-6 select-none max-w-4xl sow-scroll">
  <div class="flex items-center justify-between">
    <div>
      <h1 class="text-2xl font-black tracking-tight text-[var(--text-primary)] flex items-center gap-2">
        <BookOpen class="w-6 h-6 text-purple-400" />
        {t.view.title}
      </h1>
      <p class="text-xs text-[var(--text-secondary)] mt-1">
        {t.view.subtitle}
      </p>
    </div>
    <button class="h-9 px-4 rounded-xl glass-button-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer">
      <Plus class="w-4 h-4" />
      <span>{t.view.addEntry}</span>
    </button>
  </div>
  <SowSearch bind:value={query} placeholder={t.view.searchPh} class="w-full" />
  <div class="space-y-3">
    {#each visible as item}
      <div class="glass-card rounded-xl p-4 flex flex-col gap-2 {item.hit ? 'border-amber-400/40' : ''}">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
            {item.title}
            {#if item.hit}
              <span class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1"><Zap class="w-3 h-3" />{t.view.activeBadge}</span>
            {/if}
          </h3>
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20 flex items-center gap-1">
            <Tag class="w-3 h-3" />{item.keys || '—'}
          </span>
        </div>
        <p class="text-xs text-[var(--text-secondary)] leading-relaxed">
          {item.content}
        </p>
      </div>
    {/each}
    {#if visible.length === 0}
      <p class="text-xs text-white/40">{t.view.empty}</p>
    {/if}
  </div>
</div>
