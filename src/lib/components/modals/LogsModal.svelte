<script lang="ts">
  import { dialogStore } from '../../stores/dialog.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { appLogger, type LogEntry, type LogLevel } from '../../utils/logger';
  import { sow_toast } from '../../stores/toast.svelte';
  import SowModal from '../common/SowModal.svelte';
  import SowSelect from '../ui/SowSelect.svelte';
  const isOpen = $derived(dialogStore.activeModal.type === 'logs');
  const t = $derived(i18n.t.modalLogs);
  type Source = 'session' | 'file';
  type LevelFilter = 'all' | LogLevel;
  let source = $state<Source>('session');
  let level = $state<LevelFilter>('all');
  let query = $state('');
  let autoScroll = $state(true);
  let lines = $state<string[]>([]);
  let loading = $state(false);
  let viewEl = $state<HTMLElement | null>(null);
  let timer: ReturnType<typeof setInterval> | null = null;
  const LEVEL_CLASS: Record<string, string> = {
    DEBUG: 'text-white/35',
    INFO: 'text-white/90',
    WARN: 'text-amber-300/90',
    ERROR: 'text-rose-300/90',
  };
  function parseLine(line: string): { level: string; rest: string } {
    const m = /^\S+\s+\[([A-Z]+)\]\s*-\s*([\s\S]*)$/.exec(line);
    if (m) return { level: m[1], rest: m[2] };
    return { level: '', rest: line };
  }
  function entryToLine(e: LogEntry): string {
    return `${e.ts} [${e.level.toUpperCase()}] - ${e.target}: ${e.message}`;
  }

  async function load() {
    loading = true;
    try {
      if (source === 'session') {
        lines = appLogger.getBuffer().map(entryToLine);
      } else {
        lines = await appLogger.getFileLogs(500);
      }
    } catch {
      lines = [];
    } finally {
      loading = false;
    }
    scrollDown();
  }

  function scrollDown() {
    if (!autoScroll || !viewEl) return;
    try {
      viewEl.scrollTop = viewEl.scrollHeight;
    } catch {}
  }

  const levelOptions = $derived([
    { value: 'all', label: t.levelAll },
    { value: 'debug', label: 'DEBUG' },
    { value: 'info', label: 'INFO' },
    { value: 'warn', label: 'WARN' },
    { value: 'error', label: 'ERROR' },
  ]);

  const visible = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return lines.filter((line) => {
      if (level !== 'all' && !line.includes(`[${level.toUpperCase()}]`)) return false;
      if (q && !line.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  $effect(() => {
    if (!isOpen) {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      return;
    }
    source;
    void load();
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      if (source === 'session' && dialogStore.activeModal.type === 'logs') {
        lines = appLogger.getBuffer().map(entryToLine);
        scrollDown();
      }
    }, 1000);
    return () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
  });

  function close() {
    dialogStore.closeModal();
  }

  async function copyAll() {
    const text = visible.join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {}
      ta.remove();
    }
    sow_toast(t.copied, t.title, 'success', 1500);
  }

  async function clearAll() {
    await appLogger.clearLogs();
    await load();
    sow_toast(t.cleared, t.title, 'info', 1500);
  }

  async function openFolder() {
    await appLogger.openLogsDir();
  }
</script>

{#if isOpen}
  <SowModal title={t.title} maxWidth="max-w-3xl" onclose={close}>
    <div class="flex flex-wrap items-center gap-3 mb-2">
      <div class="flex rounded-xl overflow-hidden border border-white/10 text-[12px] font-semibold">
        <button
          type="button"
          onclick={() => { source = 'session'; }}
          class="px-4 py-2 transition-colors cursor-pointer {source === 'session' ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'}"
        >
          {t.sourceSession}
        </button>
        <button
          type="button"
          onclick={() => { source = 'file'; }}
          class="px-4 py-2 transition-colors cursor-pointer {source === 'file' ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'}"
        >
          {t.sourceFile}
        </button>
      </div>
      <SowSelect
        bind:value={level}
        options={levelOptions}
        class="min-w-[150px]"
      />
      <input
        type="text"
        bind:value={query}
        placeholder={t.searchPh}
        class="flex-1 min-w-[160px] h-9 px-4 rounded-xl bg-black/40 border border-white/10 text-xs text-white/90 outline-none placeholder:text-white/25 focus:border-white/25"
      />
      <label class="flex items-center gap-2 px-1 text-xs text-white/60 cursor-pointer select-none">
        <input type="checkbox" bind:checked={autoScroll} class="w-3.5 h-3.5 accent-white/70" />
        {t.autoScroll}
      </label>
    </div>

    <div
      bind:this={viewEl}
      class="h-[46vh] min-h-[240px] rounded-xl bg-black/50 border border-white/10 px-4 py-3 mb-3 overflow-y-auto sow-scroll font-mono text-[11px] leading-loose whitespace-pre-wrap break-words select-text cursor-text"
    >
      {#if loading}
        <span class="text-white/40">…</span>
      {:else if visible.length === 0}
        <span class="text-white/40">{t.empty}</span>
      {:else if source === 'session'}
        {#each visible as line}
          {@const parsed = parseLine(line)}
          <div class="px-2 py-[3px] rounded-md hover:bg-white/5">
            {#if parsed.level}
              <span class="font-bold {LEVEL_CLASS[parsed.level] || 'text-white/60'}">[{parsed.level}]</span>
              <span class="text-white/75"> {parsed.rest}</span>
            {:else}
              <span class="text-white/75">{line}</span>
            {/if}
          </div>
        {/each}
      {:else}<span>{#each visible as line, i}{@const parsed = parseLine(line)}<!--
        -->{#if parsed.level}<span class="font-bold {LEVEL_CLASS[parsed.level] || 'text-white/60'}">[{parsed.level}]</span><span class="text-white/75"> {parsed.rest}</span>{:else}<span class="text-white/75">{line}</span>{/if}<!--
        -->{i < visible.length - 1 ? '\n' : ''}{/each}</span>
      {/if}
    </div>

    <div class="flex flex-wrap items-center gap-2.5 pt-1">
      <span class="text-[11px] text-white/40 mr-auto px-1">{t.linesCount.replace('{n}', String(visible.length))}</span>
      <button
        type="button"
        onclick={() => void load()}
        class="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white transition-colors cursor-pointer"
      >
        {t.refresh}
      </button>
      <button
        type="button"
        onclick={() => void copyAll()}
        class="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white transition-colors cursor-pointer"
      >
        {t.copy}
      </button>
      <button
        type="button"
        onclick={() => void openFolder()}
        class="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white transition-colors cursor-pointer"
      >
        {t.openFolder}
      </button>
      <button
        type="button"
        onclick={() => void clearAll()}
        class="h-9 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/25 text-xs font-semibold text-rose-200 transition-colors cursor-pointer"
      >
        {t.clear}
      </button>
    </div>
  </SowModal>
{/if}
