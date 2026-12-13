<script lang="ts">
  import { i18n } from '../../i18n/translations.svelte';
  import { invoke } from '@tauri-apps/api/core';
  import SowSearch from '../ui/SowSearch.svelte';

  let { apiKey, voice = $bindable() }: { apiKey: string; voice: string } = $props();
  type Voice = { id: string; title: string; author: string };
  let query = $state('');
  let mine = $state(false);
  let page = $state(1);
  let open = $state(false);
  let busy = $state(false);
  let error = $state('');
  let result = $state<{voices: Voice[]; more: boolean}>({ voices: [], more: false });
  let retry = $state(0);

  $effect(() => {
    query;
    mine;
    apiKey;
    page = 1;
  });
  $effect(() => {
    retry;
    const key = apiKey.trim();
    const term = query.trim();
    const params = { key, query: term, mine, page };
    error = '';
    result = { voices: [], more: false };
    busy = false;
    if (!key || !open) return;
    let active = true;
    busy = true;
    const timer = setTimeout(async () => {
      try {
        const response = await invoke<typeof result>('fish_voices', params);
        if (active) result = response;
      } catch (e) {
        if (active) error = String(e);
      } finally {
        if (active) busy = false;
      }
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  });
</script>

<div class="space-y-2" onfocusin={() => open = true}>
  <div class="flex items-center justify-between gap-2">
    <span class="font-bold text-white/60 uppercase tracking-wider text-[10px]">{i18n.t.voiceTools.searchTitle}</span>
    <label class="flex gap-2 items-center text-[11px] text-white/70">
      <input type="checkbox" class="accent-[var(--accent)]" bind:checked={mine} onchange={()=>open=true} />
      {i18n.t.voiceTools.myVoices}
    </label>
  </div>
  <SowSearch bind:value={query} placeholder={i18n.t.voiceTools.searchPlaceholder} onsubmit={()=>{open=true; retry++}} />
  {#if open}
    <div class="text-[11px] text-white/60" aria-live="polite">
      {#if !apiKey.trim()}{i18n.t.voiceTools.enterKey}
      {:else if busy}{i18n.t.voiceTools.searching}
      {:else if error}{error} <button type="button" class="text-[var(--accent)]" onclick={()=>retry++}>{i18n.t.voiceTools.retry}</button>
      {:else if !result.voices.length}{i18n.t.voiceTools.noVoices}
      {:else}
        {#key result}
          <div class="max-h-40 overflow-y-auto rounded-xl border border-white/10 bg-black/20">
            {#each result.voices as item}
              <button type="button" class="w-full flex items-center justify-between gap-2 px-3 py-2 hover:bg-white/5 text-left text-xs" aria-pressed={voice===item.id} title={item.id}
                onclick={()=>{voice=item.id;open=false}}>
                <span class="truncate" class:text-white={voice!==item.id} style:color={voice===item.id?'var(--accent)':undefined}>{item.title}</span>
                <span class="max-w-[40%] truncate text-[11px]">{item.author}</span>
              </button>
            {/each}
          </div>
        {/key}
      {/if}
    </div>
    <div class="flex items-center gap-3 text-[11px] text-white/70">
      {#if page>1 || result.more}
        <button type="button" disabled={busy || page===1} class="disabled:opacity-40" onclick={()=>page--}>← {i18n.t.voiceTools.previous}</button>
        {page}
        <button type="button" disabled={busy || !result.more} class="disabled:opacity-40" onclick={()=>page++}>{i18n.t.voiceTools.next} →</button>
      {/if}
      <button type="button" class="ml-auto" onclick={()=>open=false}>{i18n.t.voiceTools.collapse}</button>
    </div>
  {/if}
</div>
