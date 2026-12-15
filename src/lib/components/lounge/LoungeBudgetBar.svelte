<script lang="ts">
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { loungeStore } from '../../lounge-store.svelte';
  import { previewLoungePrompt } from '../../lounge-turn';
  import { chatStore } from '../../stores/chat.svelte';
  import { peekLoungeSummaryMeta } from '../../lounge-summary';
  import { i18n } from '../../i18n/translations.svelte';
  import { CHAT_CONTEXT_FALLBACK_TOKENS } from '../../chat-constants';

  interface Props {
    onopen: () => void;
  }
  let { onopen }: Props = $props();

  let isHovered = $state(false);
  let hoverTimeout: any = null;

  const preview = $derived(
    (loungeStore as any).lastAssembled
      ? null
      : loungeStore.room
        ? previewLoungePrompt(loungeStore.room, loungeStore.messages)
        : null,
  );
  const bd = $derived((loungeStore as any).lastBreakdown ?? preview?.breakdown);
  const maxTokens = $derived(
    Number(bd?.max_context ?? (loungeStore as any).lastContextTokens ?? chatStore.contextMaxTokens) || CHAT_CONTEXT_FALLBACK_TOKENS,
  );
  const isUnlimited = $derived(maxTokens <= 0 || maxTokens >= 999999);
  const reserve = $derived(Number(bd?.reserve ?? chatStore.chatResponseReserve ?? 500) || 0);
  const budget = $derived(isUnlimited ? maxTokens : Math.max(1, maxTokens - reserve));
  const content = $derived(
    bd
      ? Math.max(0, Number(bd.content_fitted ?? (Number(bd.total_fitted || 0) - reserve)))
      : loungeStore.tokensUsed,
  );
  const locale = $derived(i18n.t.chatview.locale);
  const tokWord = $derived(i18n.t.chat.tokens);
  const percent = $derived(
    isUnlimited ? 0 : Math.min(100, Math.round((content / Math.max(1, budget)) * 1000) / 10),
  );
  const statusColor = $derived(
    percent >= 85 ? '#fb7185' : percent >= 60 ? '#fbbf24' : '#34d399',
  );
  const statusLabel = $derived(
    percent >= 85
      ? i18n.t.chatwidgets.budget.critical
      : percent >= 60
        ? i18n.t.chatwidgets.budget.moderate
        : i18n.t.chatwidgets.budget.optimal,
  );

  const systemTok = $derived(Number((bd?.system_prompt ?? 0) + (bd?.character_info ?? 0) + (bd?.scenario ?? 0)) || 0);
  const personaTok = $derived(Number(bd?.persona ?? 0) || 0);
  const summaryTok = $derived(Number(bd?.summary ?? 0) || 0);
  const memoryTok = $derived(Number(bd?.memory ?? 0) || 0);
  const loreTok = $derived(Number((bd?.lore_active ?? 0) + (bd?.lore_scenario ?? 0)) || 0);
  const historyTok = $derived(Number(bd?.history_fitted ?? (bd ? 0 : loungeStore.tokensUsed)) || 0);
  const availableTok = $derived(isUnlimited ? 0 : Math.max(0, budget - content));
  const summaryCharacterId = $derived(
    loungeStore.room?.participants.find((p) => !p.muted)?.characterId
      || loungeStore.room?.participants[0]?.characterId
      || '',
  );
  const sumMeta = $derived(
    loungeStore.room && summaryCharacterId
      ? peekLoungeSummaryMeta(loungeStore.room.id, summaryCharacterId)
      : { text: '', coveredCount: 0 },
  );

  function handleMouseEnter() {
    if (hoverTimeout) clearTimeout(hoverTimeout);
    isHovered = true;
  }
  function handleMouseLeave() {
    hoverTimeout = setTimeout(() => {
      isHovered = false;
    }, 150);
  }
</script>

<div class="relative inline-block">
  <div
    class="flex items-center gap-2.5 h-[34px] px-3 py-1.5 rounded-full bg-black/40 hover:bg-black/60 border border-[var(--glass-border)] text-xs cursor-pointer transition-all select-none shadow-sm"
    onclick={onopen}
    role="button"
    tabindex="0"
    aria-label={i18n.t.chatwidgets.budget.title}
    aria-expanded={isHovered}
    onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onopen(); } }}
    onmouseenter={handleMouseEnter}
    onmouseleave={handleMouseLeave}
  >
    <span
      class="w-2 h-2 rounded-full shadow-sm animate-pulse"
      style="background-color: {statusColor}; box-shadow: 0 0 6px {statusColor}80;"
    ></span>
    <span class="hidden sm:inline text-[10.5px] font-mono text-white/50">{i18n.t.chatwidgets.budget.context}</span>
    <span class="text-[11px] font-mono font-bold text-[var(--accent-bright)]">
      {#if isUnlimited}
        {content.toLocaleString(locale)} / ∞ {tokWord}
      {:else}
        ≈{content.toLocaleString(locale)} / {maxTokens.toLocaleString(locale)} {tokWord}
      {/if}
    </span>
    <div class="relative w-16 h-1.5 bg-white/10 rounded-full overflow-hidden ml-1 hidden sm:block">
      {#if !isUnlimited}
        <div class="h-full transition-all duration-300" style:width={Math.min(content, Math.max(0, maxTokens - reserve)) * 100 / Math.max(1, maxTokens) + '%'} style:background-color={statusColor}></div>
        <div class="absolute inset-y-0 right-0 bg-gray-400" style:width={Math.min(100, reserve * 100 / Math.max(1, maxTokens)) + '%'}></div>
      {/if}
    </div>
  </div>

  {#if isHovered}
    <div class="absolute right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 top-full mt-2 z-50 pointer-events-auto max-w-[calc(100vw-2rem)]">
      <div
        role="tooltip"
        transition:fly={{ y: 6, duration: 180, easing: cubicOut }}
        class="w-80 p-3 rounded-xl bg-[var(--surface-glass-active)] backdrop-blur-xl border border-[var(--glass-border)] shadow-2xl text-xs text-white/90 font-sans"
        onmouseenter={handleMouseEnter}
        onmouseleave={handleMouseLeave}
      >
        <div class="flex items-center justify-between pb-2 mb-2 border-b border-white/10 font-bold">
          <span class="text-[11.5px] text-white">
            {i18n.t.chatwidgets.budget.title}{loungeStore.lastSpeakerAlias ? ` · ${loungeStore.lastSpeakerAlias}` : ''}
          </span>
          <span class="font-mono text-[11px]" style="color: {statusColor};">
            {Math.round(content * 100 / Math.max(1, maxTokens))}% • {statusLabel}
          </span>
        </div>
        <div class="flex flex-col gap-1.5 text-[11px]">
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-1.5 text-white/70">
              <span class="w-2 h-2 rounded-full bg-sky-500"></span>
              {i18n.t.chatwidgets.budget.sysCard}
            </span>
            <span class="font-mono font-semibold text-white/90">{systemTok.toLocaleString(locale)} {tokWord}</span>
          </div>
          {#if personaTok > 0}
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1.5 text-white/70">
                <span class="w-2 h-2 rounded-full bg-teal-500"></span>
                {i18n.t.chatwidgets.budget.persona}
              </span>
              <span class="font-mono font-semibold text-white/90">{personaTok.toLocaleString(locale)} {tokWord}</span>
            </div>
          {/if}
          {#if summaryTok > 0}
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1.5 text-white/70">
                <span class="w-2 h-2 rounded-full bg-amber-500"></span>
                {i18n.t.chatwidgets.budget.summary}
              </span>
              <span class="font-mono font-semibold text-white/90">{summaryTok.toLocaleString(locale)} {tokWord}</span>
            </div>
            {#if sumMeta.coveredCount > 0}
              <div class="pl-3.5 text-[10px] text-white/40">
                {i18n.t.chatwidgets.budget.summaryCovers.replace('{seq}', String(sumMeta.coveredCount))}
              </div>
            {/if}
          {/if}
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-1.5 text-white/70">
              <span class="w-2 h-2 rounded-full bg-pink-500"></span>
              {i18n.t.chatwidgets.budget.soulMemory}
            </span>
            <span class="font-mono font-semibold text-white/90">{memoryTok.toLocaleString(locale)} {tokWord}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-1.5 text-white/70">
              <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
              {i18n.t.chatwidgets.budget.activeLore}
            </span>
            <span class="font-mono font-semibold text-white/90">{loreTok.toLocaleString(locale)} {tokWord}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-1.5 text-white/70">
              <span class="w-2 h-2 rounded-full bg-slate-400"></span>
              {i18n.t.chatwidgets.budget.history}
            </span>
            <span class="font-mono font-semibold text-white/90">{historyTok.toLocaleString(locale)} {tokWord}</span>
          </div>
          <div class="flex items-center justify-between pt-1 border-t border-white/10 text-white/50">
            <span class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-white/25"></span>
              {i18n.t.chatwidgets.budget.available}
            </span>
            <span class="font-mono font-semibold">{availableTok.toLocaleString(locale)} {tokWord}</span>
          </div>
          {#if !isUnlimited && reserve > 0}
            <div class="flex items-center justify-between text-white/35">
              <span class="flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-gray-400"></span>
                {i18n.t.chatwidgets.budget.reserve}
              </span>
              <span class="font-mono">{reserve.toLocaleString(locale)} {tokWord}</span>
            </div>
          {/if}
          {#if bd?.history_truncated}
            <div class="mt-1.5 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[10px] text-amber-300 flex items-center justify-between">
              <span>{i18n.t.chatwidgets.budget.inContextA} <b>{bd.history_kept ?? bd.history_fitted}</b> {i18n.t.chatwidgets.budget.inContextB} <b>{bd.history_total ?? '?'}</b> {i18n.t.chatwidgets.budget.inContextC}</span>
              <span class="px-1 py-0.2 rounded bg-amber-500/20 text-amber-200 font-bold text-[9px]">{i18n.t.chatwidgets.budget.truncated}</span>
            </div>
          {/if}
        </div>
        <button
          type="button"
          onclick={onopen}
          class="mt-2.5 pt-2 border-t border-white/10 w-full text-[10px] text-white/40 hover:text-white/80 text-center cursor-pointer transition-colors"
        >
          {i18n.t.chatwidgets.budget.inspectorHint}
        </button>
      </div>
    </div>
  {/if}
</div>
