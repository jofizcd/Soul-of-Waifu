<script lang="ts">
  import { Check, ChevronDown, Search } from 'lucide-svelte';
  import { tick } from 'svelte';
  import { i18n } from '../../i18n/translations.svelte';
  export interface SelectOption {
    value: any;
    label: string;
    sublabel?: string;
    disabled?: boolean;
  }
  let {
    value = $bindable(),
    options = [],
    placeholder = '',
    disabled = false,
    class: className = '',
    id = '',
    searchable = false,
    wrapOptions = false,
    onchange,
    onChange
  }: {
    value?: any;
    options: (SelectOption | string)[];
    placeholder?: string;
    disabled?: boolean;
    class?: string;
    id?: string;
    searchable?: boolean;
    wrapOptions?: boolean;
    onchange?: (value: any) => void;
    onChange?: (value: any) => void;
  } = $props();
  let isOpen = $state(false);
  let searchQuery = $state('');
  let triggerButtonRef = $state<HTMLButtonElement | null>(null);
  let menuRef = $state<HTMLDivElement | null>(null);
  let searchInputRef = $state<HTMLInputElement | null>(null);
  let menuStyle = $state({
    left: 0,
    top: '',
    bottom: '',
    width: 200,
    maxHeight: 260
  });
  function portal(node: HTMLElement) {
    (triggerButtonRef?.closest('dialog[open]') ?? document.body).appendChild(node);
    return {
      destroy() {
        if (node.parentNode) {
          node.parentNode.removeChild(node);
        }
      }
    };
  }
  const normalizedOptions = $derived<SelectOption[]>(
    options.map(opt => {
      if (typeof opt === 'string') {
        return { value: opt, label: opt };
      }
      return opt;
    })
  );
  const filteredOptions = $derived<SelectOption[]>(
    (() => {
      if (!searchQuery.trim()) return normalizedOptions;
      const q = searchQuery.toLowerCase().trim();
      return normalizedOptions.filter(opt => 
        opt.label.toLowerCase().includes(q) || 
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
      );
    })()
  );
  const selectedOption = $derived<SelectOption | undefined>(
    normalizedOptions.find(opt => String(opt.value) === String(value))
  );
  function updatePosition() {
    if (!triggerButtonRef) return;
    const rect = triggerButtonRef.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    const minWidth = wrapOptions ? 280 : 160;
    const targetWidth = Math.min(Math.max(minWidth, Math.round(rect.width)), Math.max(minWidth, viewportWidth - 16));
    let left = rect.left;
    if (left + targetWidth > viewportWidth - 8) {
      left = rect.right - targetWidth;
    }
    left = Math.max(8, Math.min(left, Math.max(8, viewportWidth - targetWidth - 8)));
    const openUpwards = spaceBelow < 220 && spaceAbove > spaceBelow;
    if (openUpwards) {
      const maxHeight = Math.min(280, Math.max(60, Math.floor(spaceAbove - 16)));
      menuStyle = {
        left,
        top: '',
        bottom: `${Math.round(viewportHeight - rect.top + 6)}px`,
        width: targetWidth,
        maxHeight
      };
    } else {
      const maxHeight = Math.min(280, Math.max(60, Math.floor(spaceBelow - 16)));
      menuStyle = {
        left,
        top: `${Math.round(rect.bottom + 6)}px`,
        bottom: '',
        width: targetWidth,
        maxHeight
      };
    }
  }
  async function toggleOpen() {
    if (disabled) return;
    isOpen = !isOpen;
    if (isOpen) {
      searchQuery = '';
      updatePosition();
      await tick();
      if (searchable) {
        searchInputRef?.focus();
      }
    }
  }
  function selectOptionItem(opt: SelectOption) {
    if (opt.disabled) return;
    value = opt.value;
    isOpen = false;
    searchQuery = '';
    if (onchange) onchange(opt.value);
    if (onChange) onChange(opt.value);
  }
  function handleKeyDown(e: KeyboardEvent) {
    if (disabled) return;
    if (e.key === 'Escape') {
      isOpen = false;
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (!isOpen) {
        e.preventDefault();
        toggleOpen();
      }
    }
  }
  $effect(() => {
    if (isOpen) {
      const onReposition = () => updatePosition();
      const onPointerDown = (e: PointerEvent) => {
        const target = e.target as Node;
        if (
          triggerButtonRef && !triggerButtonRef.contains(target) &&
          menuRef && !menuRef.contains(target)
        ) {
          isOpen = false;
        }
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          isOpen = false;
        }
      };
      window.addEventListener('scroll', onReposition, true);
      window.addEventListener('resize', onReposition);
      document.addEventListener('pointerdown', onPointerDown);
      document.addEventListener('keydown', onKeyDown);
      return () => {
        window.removeEventListener('scroll', onReposition, true);
        window.removeEventListener('resize', onReposition);
        document.removeEventListener('pointerdown', onPointerDown);
        document.removeEventListener('keydown', onKeyDown);
      };
    }
  });
</script>
<div class="relative inline-block w-full text-left font-['Inter_Tight',sans-serif] select-none {className}">
  <button
    bind:this={triggerButtonRef}
    {id}
    type="button"
    onclick={toggleOpen}
    onkeydown={handleKeyDown}
    {disabled}
    aria-haspopup="listbox"
    aria-expanded={isOpen}
    class="w-full min-h-[40px] px-3.5 py-2 rounded-2xl text-xs font-semibold text-[#E2E8F0]
           bg-[rgba(15,15,22,0.7)] hover:bg-[rgba(24,24,36,0.85)] border transition-colors duration-150 cursor-pointer
           flex items-center justify-between gap-2 shadow-sm
           {isOpen ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)] bg-[rgba(24,24,36,0.95)]' : 'border-white/10 hover:border-white/20'}
           {disabled ? 'opacity-40 cursor-not-allowed pointer-events-none' : ''}"
  >
    <div class="flex items-center gap-2 min-w-0 flex-1 truncate">
      {#if selectedOption}
        <span class="truncate block text-white" title={selectedOption.sublabel ?? selectedOption.label}>
          {selectedOption.label}
        </span>
      {:else}
        <span class="text-white/40 truncate">
          {placeholder || i18n.t.common.selectPlaceholder}
        </span>
      {/if}
    </div>
    <ChevronDown 
      class="w-4 h-4 text-[var(--accent-bright)] transition-transform duration-200 shrink-0 {isOpen ? 'rotate-180 text-white' : ''}" 
    />
  </button>
  {#if isOpen}
    <div 
      use:portal
      bind:this={menuRef}
      class="fixed z-[99999] rounded-2xl overflow-hidden opacity-100
             bg-[#14141c] border border-[var(--glass-border)]
             shadow-[0_12px_40px_rgba(0,0,0,0.85)] flex flex-col"
      style="left: {menuStyle.left}px; {menuStyle.top ? `top: ${menuStyle.top};` : ''} {menuStyle.bottom ? `bottom: ${menuStyle.bottom};` : ''} width: {menuStyle.width}px; max-height: {menuStyle.maxHeight}px; max-width: calc(100vw - 16px); box-sizing: border-box;"
      role="listbox"
    >
      {#if searchable}
        <div class="p-2 border-b border-white/10 sticky top-0 bg-[#14141c] z-10">
          <div class="relative flex items-center">
            <Search class="w-3.5 h-3.5 text-white/40 absolute left-2.5 pointer-events-none" />
            <input
              bind:this={searchInputRef}
              type="text"
              bind:value={searchQuery}
              placeholder={i18n.t.common.selectSearch}
              class="w-full h-8 pl-8 pr-3 bg-black/40 border border-white/10 rounded-lg text-xs text-white placeholder-white/40 outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>
      {/if}
      <div class="overflow-y-auto flex-1 p-1.5 flex flex-col gap-[2px] no-scrollbar scrollbar-none">
        {#if filteredOptions.length === 0}
          <div class="px-3.5 py-4 text-center text-xs text-white/40">
            {i18n.t.common.selectNoResults}
          </div>
        {:else}
          {#each filteredOptions as opt, j (j)}
            {@const isSelected = String(opt.value) === String(value)}
            <button
              type="button"
              role="option"
              aria-selected={isSelected}
              disabled={opt.disabled}
              onclick={() => selectOptionItem(opt)}
              class="w-full px-3 py-2.5 text-left text-xs font-medium transition-colors duration-100 cursor-pointer
                     flex items-center justify-between gap-2.5 rounded-xl
                     {isSelected
                       ? 'bg-[var(--accent-soft)] text-white font-semibold'
                       : 'text-white/70 hover:bg-white/[0.07] hover:text-white'}
                     {opt.disabled ? 'opacity-30 cursor-not-allowed pointer-events-none' : ''}"
            >
              <div class="flex flex-col min-w-0 flex-1 {wrapOptions ? '' : 'truncate'}">
                <span class="{wrapOptions ? 'block' : 'truncate block'}">
                  {opt.label}
                </span>
                {#if opt.sublabel}
                  <span class="text-[10px] text-white/40 font-mono {wrapOptions ? 'whitespace-normal break-words leading-snug' : 'truncate'}">
                    {opt.sublabel}
                  </span>
                {/if}
              </div>
              {#if isSelected}
                <Check class="w-4 h-4 text-[var(--accent-bright)] shrink-0" />
              {/if}
            </button>
          {/each}
        {/if}
      </div>
    </div>
  {/if}
</div>
