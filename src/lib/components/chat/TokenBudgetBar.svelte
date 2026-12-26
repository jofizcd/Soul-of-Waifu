<script lang="ts">
  import { chatStore } from '../../stores/chat.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { CHAT_CONTEXT_FALLBACK_TOKENS } from '../../chat-constants';
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  let isHovered = $state(false);
  let hoverTimeout: any = null;
  const isUnlimited = $derived(chatStore.isUnlimitedContext);
  const maxTokens = $derived(chatStore.contextMaxTokens || CHAT_CONTEXT_FALLBACK_TOKENS);
  const content = $derived(chatStore.promptContentTokens);
  const reserve = $derived(chatStore.currentAssembledPrompt?.breakdown.reserve ?? chatStore.chatResponseReserve);
  const budget = $derived(Math.max(0, maxTokens - reserve));
  const locale = $derived(i18n.t.chatview.locale);
  const tokWord = $derived(i18n.t.chat.tokens);
  const statusColor = $derived(chatStore.tokenStatusColor);
  const statusLabel = $derived(
    chatStore.tokenStatus === 'optimal'
      ? i18n.t.chatwidgets.budget.optimal
      : chatStore.tokenStatus === 'moderate'
        ? i18n.t.chatwidgets.budget.moderate
        : i18n.t.chatwidgets.budget.critical
  );
  const systemTok = $derived(chatStore.systemTokens);
  const loreTok = $derived(chatStore.loreTokens);
  const historyTok = $derived(chatStore.historyTokens);
  const authorTok = $derived(chatStore.authorTokens);
  const availableTok = $derived(isUnlimited ? 0 : Math.max(0, budget - content));
  const bd = $derived(chatStore.currentAssembledPrompt?.breakdown);
  const memoryTok = $derived(bd?.memory ?? chatStore.memoryTokens);
  const personaTok = $derived(bd?.persona ?? 0);
  const summaryTok = $derived(bd?.summary ?? 0);
  const stateTok = $derived(bd?.state ?? 0);
  const summaryCoverage = $derived.by(() => {
    const shard: any = charactersStore.activeShard;
    const chatId: string = shard?.current_chat || 'default';
    const session = shard?.chats?.[chatId];
    return Number(session?.last_summarized_sequence) || 0;
  });
  function openContext() {
    dialogStore.openModal('context');
  }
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
    onclick={openContext}
    role="button"
    tabindex="0"
    aria-label={i18n.t.chatwidgets.budget.title}
    aria-expanded={isHovered}
    onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openContext(); } }}
    onmouseenter={handleMouseEnter}
    onmouseleave={handleMouseLeave}
  >
    <span
      class="w-2 h-2 rounded-full shadow-sm animate-pulse"
      style="background-color: {statusColor}; box-shadow: 0 0 6px {statusColor}80;"
    ></span>
    <span class="hidden sm:inline text-[10.5px] font-mono text-white/50">{i18n.t.chatwidgets.budget.context}</span>
    <span class="text-[11px] font-mono font-bold text-[var(--accent-bright)]" title={i18n.t.chatwidgets.budget.approxHint}>
      {#if isUnlimited}
        ≈{content.toLocaleString(locale)} / ∞ {tokWord}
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
          <span class="text-[11.5px] text-white">{i18n.t.chatwidgets.budget.title}</span>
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
            {#if summaryCoverage > 0}
              <div class="pl-3.5 text-[10px] text-white/40">
                {i18n.t.chatwidgets.budget.summaryCovers.replace('{seq}', String(summaryCoverage))}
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
          {#if authorTok > 0}
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1.5 text-white/70">
                <span class="w-2 h-2 rounded-full bg-rose-500"></span>
                {i18n.t.chatwidgets.budget.authorsNote}
              </span>
              <span class="font-mono font-semibold text-white/90">{authorTok.toLocaleString(locale)} {tokWord}</span>
            </div>
          {/if}
          {#if stateTok > 0}
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1.5 text-white/70">
                <span class="w-2 h-2 rounded-full bg-orange-500"></span>
                {i18n.t.chatwidgets.budget.state}
              </span>
              <span class="font-mono font-semibold text-white/90">{stateTok.toLocaleString(locale)} {tokWord}</span>
            </div>
          {/if}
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
              <span>{i18n.t.chatwidgets.budget.inContextA} <b>{bd.history_kept}</b> {i18n.t.chatwidgets.budget.inContextB} <b>{bd.history_total_count}</b> {i18n.t.chatwidgets.budget.inContextC}</span>
              <span class="px-1 py-0.2 rounded bg-amber-500/20 text-amber-200 font-bold text-[9px]">{i18n.t.chatwidgets.budget.truncated}</span>
            </div>
          {/if}
          <div class="mt-1 text-[10px] leading-snug text-white/35">{i18n.t.chatwidgets.budget.approxHint}</div>
        </div>
        <button
          type="button"
          onclick={openContext}
          class="mt-2.5 pt-2 border-t border-white/10 w-full text-[10px] text-white/40 hover:text-white/80 text-center cursor-pointer transition-colors"
        >
          {i18n.t.chatwidgets.budget.inspectorHint}
        </button>
      </div>
    </div>
  {/if}
</div>
<style>
</style>
