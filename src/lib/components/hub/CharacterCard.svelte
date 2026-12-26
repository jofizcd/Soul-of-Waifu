<script lang="ts">
  import {
    Phone,
    Volume2,
    Smile,
    Trash2,
    Folder,
    MoreHorizontal,
    Pencil,
    Star
  } from 'lucide-svelte';
  import { tooltip } from '../../utils/tooltip';
  import { getProviderMeta } from '../../utils/providers';
  import { resolveAvatarUrl, getAvatarUrlAsync } from '../../utils/avatar';
  import { i18n } from '../../i18n/translations.svelte';
  import { isFavoritesFolder } from '../../i18n/chat-folders';
  export interface CharacterCardData {
    id: string;
    name: string;
    avatarUrl?: string;
    description?: string;
    likes?: number;
    downloads?: number;
    apiProvider?: 'local' | 'openrouter' | 'anthropic' | 'openai' | 'gemini' | 'groq' | string;
    folder?: string;
    isFavorite?: boolean;
    badge?: string;
  }
interface Props {
  character: CharacterCardData;
  onSelect?: (character: CharacterCardData) => void;
  onCall?: (character: CharacterCardData) => void;
  onVoice?: (character: CharacterCardData) => void;
  onExpressions?: (character: CharacterCardData) => void;
  onDelete?: (character: CharacterCardData) => void;
  onFolder?: (character: CharacterCardData) => void;
  onToggleFavorite?: (character: CharacterCardData) => void;
  onEdit?: (character: CharacterCardData) => void;
  onDetail?: (character: CharacterCardData) => void;
  onProvider?: (character: CharacterCardData) => void;
  interactive?: boolean;
}
  let {
    character,
    onSelect,
    onCall,
    onVoice,
    onExpressions,
    onDelete,
    onFolder,
    onToggleFavorite,
    onEdit,
    onDetail,
    onProvider,
    interactive = true
  }: Props = $props();
  let displaySrc = $state('');
  let avatarFailed = $state(false);
  $effect(() => {
    const raw = character.avatarUrl || '';
    const key = `${character.id}::${raw}`;
    avatarFailed = false;
    displaySrc = raw ? resolveAvatarUrl(raw) : '';
    if (raw) {
      void getAvatarUrlAsync(raw).then((u) => {
        const cur = `${character.id}::${(character.avatarUrl || '')}`;
        if (cur !== key) return;
        if (u && u !== displaySrc) {
          displaySrc = u;
          avatarFailed = false;
        }
      });
    }
  });
</script>
<div 
  role="button"
  tabindex="0"
  onclick={() => onSelect?.(character)}
  onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(character); } }}
  class="relative w-[210px] h-[270px] rounded-[16px] overflow-hidden cursor-pointer select-none group transition-all duration-350 ease-[cubic-bezier(0.25,1,0.5,1)] hover:scale-[1.05] hover:shadow-[0_10px_30px_rgba(0,0,0,0.65)] shadow-[0_5px_15px_rgba(0,0,0,0.4)] border border-white/5 hover:border-white/15 bg-[#121216] shrink-0"
>
  {#if displaySrc && !avatarFailed}
    <img
      src={displaySrc}
      alt={character.name}
      onerror={() => { avatarFailed = true; }}
      class="absolute inset-0 w-full h-full object-cover transition-transform duration-350 ease-[cubic-bezier(0.25,1,0.5,1)] group-hover:scale-105"
    />
  {:else}
    <div class="absolute inset-0 w-full h-full bg-gradient-to-br from-purple-900/60 via-[#1b1b22] to-pink-900/40 flex items-center justify-center">
      <span class="text-5xl font-black text-white/25 select-none">{character.name?.[0] || '?'}</span>
    </div>
  {/if}
  <div class="absolute inset-0 bg-black/40 group-hover:bg-black/0 transition-colors duration-350 ease-[cubic-bezier(0.25,1,0.5,1)] pointer-events-none"></div>
  <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 via-40% to-transparent pointer-events-none group-hover:opacity-40 transition-opacity duration-350"></div>
  {#if interactive}
  <button
    type="button"
    onclick={(e) => { e.stopPropagation(); onToggleFavorite?.(character); }}
    use:tooltip={{ text: character.isFavorite ? i18n.t.hub.removeFromFavorites : i18n.t.hub.addToFavorites, position: 'bottom' }}
    class="absolute top-2.5 left-2.5 w-[30px] h-[30px] rounded-full bg-black/70 hover:bg-black/85 text-white/70 hover:text-white flex items-center justify-center transition-all duration-350 ease-out -translate-y-12 group-hover:translate-y-0 opacity-0 group-hover:opacity-100 cursor-pointer border border-white/10 z-20"
  >
    <Star class="w-3.5 h-3.5 {character.isFavorite ? 'fill-amber-400 text-amber-400' : 'text-white/70'}" />
  </button>
  <button
    type="button"
    onclick={(e) => { e.stopPropagation(); onFolder?.(character); }}
    use:tooltip={{ text: i18n.t.hub.card.folder, position: 'bottom' }}
    class="absolute top-2.5 left-11 w-[30px] h-[30px] rounded-full bg-black/70 hover:bg-black/85 text-white/70 hover:text-white flex items-center justify-center transition-all duration-350 ease-out -translate-y-12 group-hover:translate-y-0 opacity-0 group-hover:opacity-100 cursor-pointer border border-white/10 z-20"
  >
    <Folder class="w-3.5 h-3.5" />
  </button>
  <button
    type="button"
    onclick={(e) => { e.stopPropagation(); onEdit?.(character); }}
    use:tooltip={{ text: i18n.t.hub.card.edit, position: 'bottom' }}
    aria-label={i18n.t.hub.card.edit}
    class="absolute top-2.5 left-[78px] w-[30px] h-[30px] rounded-full bg-black/70 hover:bg-black/85 text-white/70 hover:text-white flex items-center justify-center transition-all duration-350 ease-out -translate-y-12 group-hover:translate-y-0 opacity-0 group-hover:opacity-100 cursor-pointer border border-white/10 z-20"
  >
    <Pencil class="w-3.5 h-3.5" />
  </button>
  <button
    type="button"
    onclick={(e) => { e.stopPropagation(); onDetail?.(character); }}
    use:tooltip={{ text: i18n.t.hub.card.detail, position: 'bottom' }}
    class="absolute top-2.5 right-2.5 w-[30px] h-[30px] rounded-full bg-black/70 hover:bg-black/85 text-white/70 hover:text-white flex items-center justify-center transition-all duration-350 ease-out -translate-y-12 group-hover:translate-y-0 opacity-0 group-hover:opacity-100 cursor-pointer border border-white/10 z-20"
  >
    <MoreHorizontal class="w-4 h-4" />
  </button>
  {/if}
  {#if character.isFavorite || character.badge === 'Favorite' || isFavoritesFolder(character.folder)}
    <div class="absolute top-2.5 left-2.5 group-hover:opacity-0 transition-opacity duration-200 z-10">
      <div 
        use:tooltip={{ text: i18n.t.hub.card.favorite, position: 'bottom' }}
        class="w-7 h-7 rounded-full bg-black/60 backdrop-blur-md border border-amber-500/40 flex items-center justify-center shadow-lg shadow-black/50"
      >
        <Star class="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
      </div>
    </div>
  {:else if character.badge}
    <div class="absolute top-2.5 left-2.5 group-hover:opacity-0 transition-opacity duration-200 z-10">
      <span class="text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/60 text-white/90 border border-white/15 backdrop-blur-sm shadow-sm">
        {character.badge}
      </span>
    </div>
  {/if}
  <div class="absolute bottom-0 inset-x-0 p-3 flex items-center justify-between gap-2 transition-transform duration-350 {interactive ? 'group-hover:-translate-y-14' : ''} z-10">
    <div class="flex-1 min-w-0 pr-1">
      <h3 class="font-bold text-[14px] text-white leading-snug tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] truncate">
        {character.name}
      </h3>
      {#if character.description}
        <p class="text-[10px] text-white/60 truncate leading-tight mt-0.5 font-medium drop-shadow-sm">
          {character.description}
        </p>
      {/if}
    </div>
    {#if character.apiProvider}
      {@const prov = getProviderMeta(character.apiProvider)}
      {#if interactive}
      <button
        type="button"
        onclick={(e) => { e.stopPropagation(); onProvider?.(character); }}
        use:tooltip={{ text: `${i18n.t.hub.card.provider.replace('{label}', prov.label)} · ${i18n.t.modalProviderPicker.clickToChange}`, position: 'top' }}
        aria-label={i18n.t.modalProviderPicker.selectAria.replace('{provider}', prov.label)}
        class="w-7 h-7 rounded-xl bg-black/65 backdrop-blur-md border border-white/15 flex items-center justify-center shrink-0 shadow-md p-1 hover:border-white/40 hover:scale-110 active:scale-95 transition-all cursor-pointer"
      >
        <img
          src={prov.icon}
          alt={prov.label}
          class="w-4 h-4 object-contain drop-shadow-sm"
          onerror={(e) => {
            (e.currentTarget as HTMLImageElement).src = '/icons/local_llm.png';
          }}
        />
      </button>
      {:else}
      <span
        class="w-7 h-7 rounded-xl bg-black/65 backdrop-blur-md border border-white/15 flex items-center justify-center shrink-0 shadow-md p-1"
        title={prov.label}
      >
        <img
          src={prov.icon}
          alt={prov.label}
          class="w-4 h-4 object-contain drop-shadow-sm"
          onerror={(e) => {
            (e.currentTarget as HTMLImageElement).src = '/icons/local_llm.png';
          }}
        />
      </span>
      {/if}
    {/if}
  </div>
  {#if interactive}
  <div
    class="absolute bottom-2.5 left-2 right-2 h-[44px] rounded-[15px] bg-[#0f0f14] border border-white/10 flex items-center justify-around px-2 py-1 shadow-2xl transition-all duration-350 ease-[cubic-bezier(0.25,1,0.5,1)] translate-y-16 group-hover:translate-y-0 opacity-0 group-hover:opacity-100 z-20"
  >
    <button
      type="button"
      onclick={(e) => { e.stopPropagation(); onCall?.(character); }}
      use:tooltip={{ text: i18n.t.hub.card.call, position: 'top' }}
      class="w-[32px] h-[32px] rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-[#2E7D32] transition-colors duration-200 cursor-pointer"
    >
      <Phone class="w-4 h-4" />
    </button>
    <button
      type="button"
      onclick={(e) => { e.stopPropagation(); onVoice?.(character); }}
      use:tooltip={{ text: i18n.t.hub.card.voice, position: 'top' }}
      class="w-[32px] h-[32px] rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-[#1976D2] transition-colors duration-200 cursor-pointer"
    >
      <Volume2 class="w-4 h-4" />
    </button>
    <button
      type="button"
      onclick={(e) => { e.stopPropagation(); onExpressions?.(character); }}
      use:tooltip={{ text: i18n.t.hub.card.expressions, position: 'top' }}
      class="w-[32px] h-[32px] rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-[#F57C00] transition-colors duration-200 cursor-pointer"
    >
      <Smile class="w-4 h-4" />
    </button>
    <button
      type="button"
      onclick={(e) => { e.stopPropagation(); onDelete?.(character); }}
      use:tooltip={{ text: i18n.t.hub.card.delete, position: 'top' }}
      class="w-[32px] h-[32px] rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-[#D32F2F] transition-colors duration-200 cursor-pointer"
    >
      <Trash2 class="w-4 h-4" />
    </button>
  </div>
  {/if}
</div>
