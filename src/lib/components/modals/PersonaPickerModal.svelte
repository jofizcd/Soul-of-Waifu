<script lang="ts">
  import { fade, scale } from 'svelte/transition';
  import SowSearch from '../ui/SowSearch.svelte';
  import { cubicOut } from 'svelte/easing';
  import { X, Search, Check, Users } from 'lucide-svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { nav } from '../../stores/navigation.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { tooltip } from '../../utils/tooltip';
  import { i18n } from '../../i18n/translations.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  const isOpen = $derived(dialogStore.activeModal.type === 'persona_picker');
  const t = $derived(i18n.t.chatwidgets.input);
  let searchQuery = $state('');
  let searchInputEl = $state<HTMLInputElement | null>(null);
  let highlightIndex = $state(0);
  let rowEls: HTMLButtonElement[] = $state([]);
  const personas = $derived(chatStore.personas);
  const activeId = $derived(chatStore.activePersona?.id);
  const defaultKey = $derived(settingsStore.userData?.default_persona || 'default');
  const filtered = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return personas;
    return personas.filter((p) => {
      const name = (p.name || '').toLowerCase();
      const desc = (p.description || '').toLowerCase();
      return name.includes(q) || desc.includes(q);
    });
  });
  let wasPickerOpen = $state(false);
  $effect(() => {
    if (isOpen && !wasPickerOpen) {
      searchQuery = '';
      highlightIndex = Math.max(
        0,
        filtered.findIndex((p) => p.id === activeId),
      );
      setTimeout(() => searchInputEl?.focus(), 60);
    }
    wasPickerOpen = isOpen;
  });
  $effect(() => {
    if (highlightIndex >= filtered.length) highlightIndex = Math.max(0, filtered.length - 1);
  });
  $effect(() => {
    rowEls[highlightIndex]?.scrollIntoView({ block: 'nearest' });
  });
  async function handleSelect(id: string) {
    const found = personas.find((p) => p.id === id);
    dialogStore.closeModal();
    if (!found) return;
    await chatStore.setPersona(found.id);
    sow_toast(t.personaChanged.replace('{name}', found.name), t.personaTitle2, 'success');
  }
  function handleManage() {
    dialogStore.closeModal();
    nav.openPersonasEditor();
  }
  function handleKeydown(e: KeyboardEvent) {
    if (!isOpen) return;
    if (e.key === 'Escape') {
      dialogStore.closeModal();
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      highlightIndex = filtered.length === 0 ? 0 : (highlightIndex + 1) % filtered.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      highlightIndex = filtered.length === 0 ? 0 : (highlightIndex - 1 + filtered.length) % filtered.length;
    } else if (e.key === 'Enter') {
      const picked = filtered[highlightIndex];
      if (picked) {
        e.preventDefault();
        void handleSelect(picked.id);
      }
    }
  }
</script>
<svelte:window onkeydown={handleKeydown} />
{#if isOpen}
  <div
    transition:fade={{ duration: 160, easing: cubicOut }}
    class="fixed inset-0 z-50 glass-modal-overlay flex items-center justify-center p-5 select-none"
    onclick={(e) => { if (e.target === e.currentTarget) dialogStore.closeModal(); }}
    role="presentation"
  >
    <div
      transition:scale={{ start: 0.96, duration: 180, easing: cubicOut }}
      class="w-[560px] max-w-[94vw] max-h-[86vh] rounded-2xl overflow-hidden bg-[#121218]/98 border border-[var(--glass-border)] shadow-[0_25px_70px_rgba(0,0,0,0.85)] flex flex-col text-[var(--text-primary)]"
      role="dialog"
      aria-modal="true"
      aria-label={t.personaTitle}
    >
      <div class="px-6 py-5 border-b border-[var(--glass-border)] bg-black/25 flex flex-col gap-4 shrink-0">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-[16px] font-bold text-white tracking-tight leading-snug">
              {t.personaTitle}
            </h2>
            <p class="text-[12px] text-[var(--text-muted)] leading-none mt-1">
              {t.personaPickerSubtitle}
            </p>
          </div>
          <button
            type="button"
            onclick={() => dialogStore.closeModal()}
            aria-label={i18n.t.common.close}
            class="w-8 h-8 rounded-lg flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
        <SowSearch
          bind:value={searchQuery}
          bind:inputEl={searchInputEl}
          placeholder={t.personaPickerSearchPh}
          class="w-full"
        />
      </div>
      <div class="flex-1 overflow-y-auto p-4 sow-scroll min-h-0">
        {#if filtered.length === 0}
          <div class="h-full flex flex-col items-center justify-center text-center p-8">
            <div class="w-14 h-14 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-center text-white/30 mb-3 shadow-inner">
              <Search class="w-6 h-6" />
            </div>
            <h3 class="text-sm font-bold text-white/90">{t.personaPickerEmpty}</h3>
            <p class="text-xs text-[var(--text-muted)] max-w-xs mt-1">{t.personaPickerEmptyHint}</p>
            <button
              type="button"
              onclick={() => { searchQuery = ''; }}
              class="mt-4 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white transition-colors cursor-pointer border border-white/10"
            >
              {t.personaPickerReset}
            </button>
          </div>
        {:else}
          <div class="flex flex-col gap-2">
            {#each filtered as persona, idx (persona.id)}
              {@const isActive = persona.id === activeId}
              {@const isDefault = persona.id === defaultKey}
              {@const avatarUrl = persona.avatar ? resolveAvatarUrl(persona.avatar) : ''}
              {@const highlighted = idx === highlightIndex}
              <button
                type="button"
                bind:this={rowEls[idx]}
                onclick={() => handleSelect(persona.id)}
                onmouseenter={() => (highlightIndex = idx)}
                class="group w-full p-3 rounded-2xl border text-left transition-all duration-150 cursor-pointer flex items-center gap-3.5 overflow-hidden {isActive
                  ? 'bg-[color-mix(in_srgb,var(--accent)_12%,rgba(20,20,28,0.9))] border-[var(--accent)] shadow-[0_0_20px_var(--accent-soft)] ring-1 ring-[var(--accent)]'
                  : highlighted
                    ? 'bg-white/[0.06] border-[var(--accent)]/50'
                    : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/[0.08] hover:border-[var(--accent)]/50'}"
              >
                <span
                  class="relative w-10 h-10 rounded-full overflow-hidden p-[2px] shrink-0 shadow-md {isActive ? 'ring-2 ring-[var(--accent)]' : ''}"
                  style="background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 25%, #050508) 0%, var(--accent) 100%);"
                >
                  {#if avatarUrl}
                    <img
                      src={avatarUrl}
                      alt={persona.name}
                      class="w-full h-full rounded-full object-cover group-hover:brightness-110 transition-[filter] duration-150"
                      onerror={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                    />
                  {:else}
                    <span class="w-full h-full rounded-full bg-[#16161e] flex items-center justify-center font-bold text-white text-base">
                      {(persona.name || '?')[0]}
                    </span>
                  {/if}
                </span>
                <span class="flex flex-col justify-center min-w-0 flex-1">
                  <span class="flex items-center gap-1.5 min-w-0">
                    <span class="text-[13.5px] font-bold truncate {isActive ? 'text-[var(--accent-bright)]' : 'text-white group-hover:text-[var(--accent-bright)]'} transition-colors">
                      {persona.name}
                    </span>
                    {#if isDefault}
                      <span class="px-1.5 py-0.5 rounded-md bg-[var(--accent)]/20 text-[var(--accent-bright)] text-[9.5px] font-extrabold uppercase tracking-wide shrink-0 border border-[var(--accent)]/40">
                        {t.personaPickerDefaultBadge}
                      </span>
                    {/if}
                  </span>
                  {#if persona.description}
                    <span class="text-[11.5px] text-[var(--text-muted)] leading-snug mt-0.5 line-clamp-2">
                      {persona.description}
                    </span>
                  {/if}
                </span>
                {#if isActive}
                  <span class="shrink-0 w-6 h-6 rounded-full bg-[var(--accent)] flex items-center justify-center">
                    <Check class="w-3.5 h-3.5 text-[var(--accent-foreground)]" />
                  </span>
                {/if}
              </button>
            {/each}
          </div>
        {/if}
      </div>
      <div class="px-6 py-3.5 border-t border-[var(--glass-border)] bg-black/30 flex items-center justify-between shrink-0 text-xs gap-3">
        <span class="text-[var(--text-muted)] font-medium tabular-nums">
          {t.personaPickerCount.replace('{n}', String(filtered.length))}
        </span>
        <button
          type="button"
          onclick={handleManage}
          use:tooltip={{ text: t.personaPickerManage, position: 'top' }}
          class="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white/80 hover:text-white transition-colors cursor-pointer border border-white/10 font-medium"
        >
          <Users class="w-4 h-4 text-[var(--accent)]" />
          <span>{t.personaPickerManage}</span>
        </button>
      </div>
    </div>
  </div>
{/if}
