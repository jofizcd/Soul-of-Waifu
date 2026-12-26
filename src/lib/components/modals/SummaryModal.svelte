<script lang="ts">
  import SowModal from '../common/SowModal.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { auto_grow } from '../../utils/autogrow';
  import { tooltip } from '../../utils/tooltip';
  import { resolveSummaryPrompt, DEFAULT_SUMMARY_SYSTEM_PROMPT } from '../../utils/prompt-engine';
  import { countTokensHeuristic } from '../../utils/tokens';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruModalSummary, enModalSummary } from '../../i18n/modal_summary';
  import { Edit3, Eye, Sparkles, Save, Trash2, ChevronDown, ChevronRight, Scissors } from 'lucide-svelte';
  const t = $derived(i18n.pick(ruModalSummary, enModalSummary));
  let summaryText = $state('');
  let promptSummaryText = $state('');
  let generating = $state(false);
  let loadedKey = $state('');
  let baseline = $state('');
  const busy = $derived(generating || chatStore.summarizeInFlight);
  let viewMode = $state<'read' | 'edit'>('read');
  let advancedOpen = $state(false);
  const panelCls = 'rounded-[var(--ui-radius)] border border-[var(--glass-border)] bg-[var(--surface-glass-card)]';
  const ghostBtn = 'inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/[0.06] hover:text-[var(--text-primary)] cursor-pointer';
  const primaryBtn = 'inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] glass-button-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50';
  const dangerBtn = 'inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--danger)]/50 hover:text-[var(--danger)] cursor-pointer';
  const fieldInput = 'w-full rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-[var(--bg-secondary)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';
  const meta = $derived.by(() => {
    const shard: any = charactersStore.activeShard;
    const chatId: string = shard?.current_chat || 'default';
    const session = shard?.chats?.[chatId];
    const content = (session?.chat_content || {}) as Record<string, any>;
    const total = Object.values(content).filter((m: any) => {
      const text = m?.variants?.find((v: any) => v.variant_id === m.current_variant_id)?.text || '';
      return String(text).trim().length > 0;
    }).length;
    return {
      chatId,
      total,
      lastSeq: Number(session?.last_summarized_sequence) || 0,
      tokens: countTokensHeuristic(summaryText),
    };
  });
  interface SummarySection { tag: string; body: string; }
  function parseSections(text: string): SummarySection[] {
    const sections: SummarySection[] = [];
    let current: SummarySection | null = null;
    const preamble: string[] = [];
    for (const line of text.split('\n')) {
      const m = line.match(/^\s*\[([^\]]+)\]/);
      if (m) {
        if (current) sections.push(current);
        current = { tag: m[1], body: line };
      } else if (current) {
        current.body += `\n${line}`;
      } else {
        preamble.push(line);
      }
    }
    if (current) sections.push(current);
    if (preamble.some((l) => l.trim())) sections.unshift({ tag: '', body: preamble.join('\n') });
    return sections;
  }
  const readSections = $derived(parseSections(summaryText));
  function sectionBody(section: SummarySection): string {
    return section.body.replace(/^\s*\[[^\]]+\]\s*/, '').trim();
  }

  $effect(() => {
    if (dialogStore.activeModal.type !== 'summary') {
      loadedKey = '';
      return;
    }
    const shard = charactersStore.activeShard;
    const key = JSON.stringify([charactersStore.activeCharacterId, meta.chatId]);
    const saved = shard?.chats?.[meta.chatId]?.summary_text || '';
    if (loadedKey !== key) {
      const prompt = (settingsStore as any)?.userData?.prompt_summary;
      promptSummaryText = resolveSummaryPrompt(prompt);
      viewMode = saved.trim() ? 'read' : 'edit';
      summaryText = saved;
      loadedKey = key;
    } else if (summaryText === baseline && saved !== baseline) {
      summaryText = saved;
    }
    baseline = saved;
  });

  function persistPromptSummary() {
    (settingsStore as any).userData.prompt_summary = promptSummaryText.trim() === DEFAULT_SUMMARY_SYSTEM_PROMPT ? '' : promptSummaryText.trim();
    settingsStore.saveSoon();
  }

  async function handleSave() {


    if (busy) return;
    if (!summaryText.trim() && baseline.trim()) return handleClear();
    if (summaryText !== baseline) {
      await charactersStore.summarizeActiveChat(summaryText.trim(), meta.chatId, meta.lastSeq);
    }
    persistPromptSummary();
    sow_toast(t.toasts.saved, 'Summary', 'success', 2000);
    dialogStore.closeModal();
  }

  async function handleGenerate() {
    persistPromptSummary();
    generating = true;
    try {
      const text = await chatStore.regenerateSummaryViaLlm('delta');
      if (text) {
        summaryText = text;
        viewMode = 'read';
        sow_toast(t.toasts.aiGenerated, 'Summary', 'success', 2500);
      } else {
        sow_toast(t.toasts.nothingNew, 'Summary', 'info', 2500);
      }
    } catch (err) {


      const reason = String((err as Error)?.message || err || '').trim();
      sow_toast(
        reason ? `${t.toasts.generatedEmpty} (${reason.slice(0, 220)})` : t.toasts.generatedEmpty,
        'Summary',
        'error',
        5000,
      );
    } finally {
      generating = false;
    }
  }






  async function handleCompactAll() {
    persistPromptSummary();
    generating = true;
    try {
      const text = await chatStore.regenerateSummaryViaLlm('full');
      if (text) {
        summaryText = text;
        viewMode = 'read';
        sow_toast(t.toasts.compacted, 'Summary', 'success', 3000);
      } else {
        sow_toast(t.toasts.nothingNew, 'Summary', 'info', 2500);
      }
    } catch (err) {
      const reason = String((err as Error)?.message || err || '').trim();
      sow_toast(
        reason ? `${t.toasts.generatedEmpty} (${reason.slice(0, 220)})` : t.toasts.generatedEmpty,
        'Summary',
        'error',
        5000,
      );
    } finally {
      generating = false;
    }
  }

  function handleResetPrompt() {
    promptSummaryText = DEFAULT_SUMMARY_SYSTEM_PROMPT;
    sow_toast(t.toasts.resetPrompt, 'Summary', 'info', 2000);
  }

  async function handleClear() {
    const target = charactersStore.activeShard?.chats?.[meta.chatId];
    const confirmed = await dialogStore.confirm(
      t.confirmClearTitle,
      t.confirmClearText,
      t.confirmClearYes,
      t.confirmClearNo,
      true,
    );
    if (!confirmed || busy || !target || target !== charactersStore.activeShard?.chats?.[meta.chatId]) return;
    await charactersStore.summarizeActiveChat('', meta.chatId, 0);
    summaryText = '';
  }
</script>
{#if dialogStore.activeModal.type === 'summary'}
  <SowModal title={t.title} maxWidth="max-w-3xl" onclose={() => dialogStore.closeModal()}>
    <div class="flex flex-col gap-4 text-xs select-none">
      
      <div class="{panelCls} flex flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-3 text-[11px]">
        <span class="text-[var(--text-muted)]">{t.messagesCount.replace('{count}', String(meta.total))}</span>
        <span class="text-[var(--text-muted)]" title={i18n.t.common.approxHint}>≈{t.summaryTokens.replace('{count}', String(meta.tokens))}</span>
        <span class="text-[var(--text-primary)]">
          {#if meta.lastSeq > 0}
            {t.coverage.replace('{seq}', String(meta.lastSeq)).replace('{total}', String(meta.total))}
          {:else}
            <span class="text-[var(--text-muted)]">{t.coverageNone}</span>
          {/if}
        </span>
      </div>

      
      <div class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t.summaryTextLabel}
            <span class="normal-case font-normal text-[var(--text-muted)]">{t.summaryTextHint}</span>
          </span>
          <div class="flex items-center gap-0.5 rounded-[var(--ui-radius-sm)] border border-[var(--glass-border)] bg-white/[0.02] p-0.5">
            <button
              type="button"
              onclick={() => viewMode = 'read'}
              class="inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer
                     {viewMode === 'read' ? 'bg-[var(--accent-soft)] text-[var(--accent-bright)]' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
            >
              <Eye class="w-3.5 h-3.5" />{t.readMode}
            </button>
            <button
              type="button"
              onclick={() => viewMode = 'edit'}
              class="inline-flex items-center gap-1.5 rounded-[var(--ui-radius-sm)] px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer
                     {viewMode === 'edit' ? 'bg-[var(--accent-soft)] text-[var(--accent-bright)]' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'}"
            >
              <Edit3 class="w-3.5 h-3.5" />{t.editMode}
            </button>
          </div>
        </div>

        {#if viewMode === 'edit'}
          <textarea
            bind:value={summaryText}
            use:auto_grow={{ min: 200, max: '55vh' }}
            placeholder={t.summaryTextPlaceholder}
            class="{fieldInput} leading-relaxed font-sans resize-none sow-scroll"
          ></textarea>
        {:else if summaryText.trim()}
          <div class="{panelCls} max-h-[55vh] overflow-y-auto p-4 flex flex-col gap-3 sow-scroll">
            {#each readSections as section, i (i)}
              <div class="flex flex-col gap-1.5">
                {#if section.tag}
                  <span class="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-bright)]">[{section.tag}]</span>
                {/if}
                <p class="text-xs text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed font-sans">{sectionBody(section)}</p>
              </div>
            {/each}
          </div>
        {:else}
          <div class="{panelCls} p-6 text-center text-[var(--text-muted)]">{t.summaryTextPlaceholder}</div>
        {/if}
      </div>

      
      <div class="flex flex-col gap-2 pt-2 border-t border-[var(--glass-border)]">
        <button
          type="button"
          onclick={() => advancedOpen = !advancedOpen}
          class="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors cursor-pointer"
        >
          {#if advancedOpen}<ChevronDown class="w-3.5 h-3.5" />{:else}<ChevronRight class="w-3.5 h-3.5" />{/if}
          <span>{t.advancedSection}</span>
        </button>
        {#if advancedOpen}
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] text-[var(--text-muted)]">
              {t.summaryPromptLabel} <span class="normal-case">{t.summaryPromptHint}</span>
            </span>
            <button onclick={handleResetPrompt} class={ghostBtn}>{t.resetToDefault}</button>
          </div>
          <textarea
            bind:value={promptSummaryText}
            use:auto_grow={{ min: 140, max: 340 }}
            placeholder={t.summaryPromptPlaceholder}
            class="{fieldInput} font-mono text-[11px] leading-relaxed resize-none sow-scroll"
          ></textarea>
        {/if}
      </div>

      
      <div class="flex items-center justify-between gap-2 pt-2 border-t border-[var(--glass-border)] flex-wrap">
        <button onclick={handleClear} disabled={busy} class={dangerBtn}>
          <Trash2 class="w-3.5 h-3.5" /><span>{t.clear}</span>
        </button>
        <div class="flex items-center gap-2">
          <button
            onclick={handleCompactAll}
            disabled={busy}
            class={ghostBtn}
            use:tooltip={{ text: t.compactAllTip, position: 'top' }}
          >
            {#if generating}
              <Sparkles class="w-3.5 h-3.5 animate-pulse" /><span>{t.compacting}</span>
            {:else}
              <Scissors class="w-3.5 h-3.5" /><span>{t.compactAll}</span>
            {/if}
          </button>
          <button
            onclick={handleGenerate}
            disabled={busy}
            class={ghostBtn}
            use:tooltip={{ text: t.generateViaLlmTip, position: 'top' }}
          >
            {#if generating}
              <Sparkles class="w-3.5 h-3.5 animate-pulse" /><span>{t.generating}</span>
            {:else}
              <Sparkles class="w-3.5 h-3.5" /><span>{t.generateViaLlm}</span>
            {/if}
          </button>
          <button onclick={handleSave} disabled={busy} class={primaryBtn}>
            <Save class="w-3.5 h-3.5" /><span>{t.save}</span>
          </button>
        </div>
      </div>
    </div>
  </SowModal>
{/if}
