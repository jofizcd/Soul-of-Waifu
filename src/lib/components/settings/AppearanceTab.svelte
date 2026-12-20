<script lang="ts">
  import NoelLights from '../common/NoelLights.svelte';
  import {
    theme,
    WINDOW_THEMES,
    CHAT_PRESETS,
    TEXT_COLORS,
    QUOTE_COLORS,
    ITALIC_COLORS,
    UI_ACCENT_COLORS,
    UI_HOVER_COLORS,
    NAV_TEXT_COLORS,
    type WindowThemePreset,
    type ChatBubblePreset
  } from '../../stores/theme.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { isTauri } from '../../ipc';
  import { DEFAULT_INTERFACE_ZOOM, INTERFACE_ZOOM_LEVELS, interfaceZoom } from '../../stores/interface-zoom.svelte';
  import { renderChatMarkdown } from '../../utils/markdown';
  import { nav } from '../../stores/navigation.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { tooltip } from '../../utils/tooltip';
  import SowSlider from '../ui/SowSlider.svelte';
  import SettingsHero from './ui/SettingsHero.svelte';
  import SettingsCard from './ui/SettingsCard.svelte';
  import SettingsSectionHeader from './ui/SettingsSectionHeader.svelte';
  import SettingsRow from './ui/SettingsRow.svelte';
  import {
    AppWindow,
    MessageSquare,
    MoreHorizontal,
    Sliders,
    RotateCcw,
    Save,
    Check,
    Pipette,
    Type,
    Layers,
    User,
    Bot,
    Palette,
    Eye
  } from 'lucide-svelte';
  let activeTab = $state<'windows' | 'chat' | 'ui'>('windows');
  $effect(() => {
    const pending = nav.pendingAppearanceTab;
    if (!pending) return;
    nav.pendingAppearanceTab = null;
    if (pending === 'windows' || pending === 'chat' || pending === 'ui') {
      activeTab = pending;
    }
  });
  let themeCategory = $state<'all' | 'neutral' | 'cool' | 'purple' | 'nature' | 'special'>('all');
  const filteredThemes = $derived(
    themeCategory === 'all'
      ? WINDOW_THEMES
      : WINDOW_THEMES.filter(t => t.category === themeCategory)
  );
  let userBubbleInput = $state<HTMLInputElement | null>(null);
  let charBubbleInput = $state<HTMLInputElement | null>(null);
  let textInput = $state<HTMLInputElement | null>(null);
  let quoteInput = $state<HTMLInputElement | null>(null);
  let italicInput = $state<HTMLInputElement | null>(null);
  let uiAccentInput = $state<HTMLInputElement | null>(null);
  let uiHoverInput = $state<HTMLInputElement | null>(null);
  let uiTextInput = $state<HTMLInputElement | null>(null);
  function swatchTitle(col: { name: string; nameEn: string }): string {
    return { ru: col.name, en: col.nameEn }[i18n.currentLanguage];
  }
  function isPresetActive(p: ChatBubblePreset): boolean {
    return (
      theme.chatSettings.userBubbleColor.toLowerCase() === p.user.toLowerCase() &&
      theme.chatSettings.charBubbleColor.toLowerCase() === p.char.toLowerCase()
    );
  }
  function handleSelectPreset(p: ChatBubblePreset) {
    theme.setChatPreset(p.id);
    sow_toast(
      i18n.t.settings.appearance.toasts.presetApplied.replace('{name}', p.name),
      i18n.t.settings.appearance.toasts.presetTitle,
      'info',
      1500
    );
  }
  function handleSelectWindowTheme(wt: WindowThemePreset) {
    theme.setWindowTheme(wt.id);
    sow_toast(
      i18n.t.settings.appearance.toasts.themeApplied.replace('{name}', wt.name.split(' ')[0]),
      i18n.t.settings.appearance.toasts.themeTitle,
      'info',
      1500
    );
  }
  function handleReset() {
    theme.resetChatSettings();
    sow_toast(
      i18n.t.settings.appearance.toasts.resetMessage,
      i18n.t.settings.appearance.toasts.resetTitle,
      'info',
      2000
    );
  }
  function handleSave() {
    theme.saveSettings();
    sow_toast(
      i18n.t.settings.appearance.toasts.savedMessage,
      i18n.t.settings.appearance.toasts.savedTitle,
      'success',
      2000
    );
  }
  const previewCharText = $derived(
    [
      i18n.t.settings.appearance.preview.charBody,
      i18n.t.settings.appearance.preview.charAction,
      i18n.t.settings.appearance.preview.charQuote,
    ].join('\n\n'),
  );
  const previewUserText = $derived(
    [i18n.t.settings.appearance.preview.userBody, i18n.t.settings.appearance.preview.userQuote].join('\n\n'),
  );
</script>
<div class="flex flex-col gap-6 w-full select-none font-['Inter_Tight',sans-serif] min-w-0">
  <SettingsHero
    icon={Palette}
    iconClass="text-pink-300"
    accent="pink"
    title={i18n.t.settings.appearance.hero.title}
    description={i18n.t.settings.appearance.hero.description}
  />
  {#if isTauri()}
    <SettingsCard>
      <SettingsRow forId="interface-zoom">
        {#snippet label()}{i18n.t.settings.appearance.interfaceZoom.label}{/snippet}
        {#snippet control()}
          <div class="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
            <SowSlider
              id="interface-zoom"
              min={0}
              max={INTERFACE_ZOOM_LEVELS.length - 1}
              step={1}
              value={INTERFACE_ZOOM_LEVELS.indexOf(interfaceZoom.percent)}
              showInput={false}
              formatDisplay={(index) => `${INTERFACE_ZOOM_LEVELS[index]}%`}
              onCommit={(index) => interfaceZoom.set(INTERFACE_ZOOM_LEVELS[index])}
              class="min-w-0 flex-1"
            />
            <button
              type="button"
              onclick={() => interfaceZoom.set(DEFAULT_INTERFACE_ZOOM)}
              disabled={interfaceZoom.percent === DEFAULT_INTERFACE_ZOOM}
              class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 text-xs text-white/85 hover:bg-white/10 disabled:opacity-40"
            >
              <RotateCcw class="h-3.5 w-3.5" />
              {i18n.t.settings.appearance.interfaceZoom.reset}
            </button>
          </div>
        {/snippet}
        {#snippet hint()}
          <p class="text-xs text-white/55">{i18n.t.settings.appearance.interfaceZoom.hint}</p>
          {#if interfaceZoom.failed}
            <p role="status" class="mt-1 text-xs text-amber-300">{i18n.t.settings.appearance.interfaceZoom.error}</p>
          {/if}
        {/snippet}
      </SettingsRow>
    </SettingsCard>
  {/if}
  <div class="p-3.5 sm:p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-3 min-w-0 shadow-sm backdrop-blur-md">
    <div class="p-1 rounded-xl bg-black/40 border border-white/10 flex items-center gap-1 text-xs flex-wrap min-w-0">
      <button
        type="button"
        onclick={() => activeTab = 'windows'}
        class="px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer flex items-center gap-1.5
               {activeTab === 'windows' ? 'bg-[var(--accent)] text-[var(--accent-foreground)]' : 'text-white/60 hover:text-white hover:bg-white/5'}"
      >
        <AppWindow class="w-3.5 h-3.5" />
        <span>{i18n.t.settings.appearance.tabs.windows}</span>
      </button>
      <button
        type="button"
        onclick={() => activeTab = 'chat'}
        class="px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer flex items-center gap-1.5
               {activeTab === 'chat' ? 'bg-[var(--accent)] text-[var(--accent-foreground)]' : 'text-white/60 hover:text-white hover:bg-white/5'}"
      >
        <MessageSquare class="w-3.5 h-3.5" />
        <span>{i18n.t.settings.appearance.tabs.chat}</span>
      </button>
      <button
        type="button"
        onclick={() => activeTab = 'ui'}
        class="px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer flex items-center gap-1.5
               {activeTab === 'ui' ? 'bg-[var(--accent)] text-[var(--accent-foreground)]' : 'text-white/60 hover:text-white hover:bg-white/5'}"
      >
        <Layers class="w-3.5 h-3.5" />
        <span>{i18n.t.settings.appearance.tabs.ui}</span>
      </button>
    </div>
    <div class="flex items-center gap-2 flex-wrap min-w-0">
      <button
        type="button"
        onclick={handleReset}
        class="h-9 px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5"
        use:tooltip={{ text: i18n.t.settings.appearance.actions.resetTooltip, position: 'top' }}
      >
        <RotateCcw class="w-3.5 h-3.5 text-amber-400" />
        <span>{i18n.t.settings.appearance.actions.reset}</span>
      </button>
      <button
        type="button"
        onclick={handleSave}
        class="h-9 px-4 rounded-xl bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
        use:tooltip={{ text: i18n.t.settings.appearance.actions.saveTooltip, position: 'top' }}
      >
        <Save class="w-3.5 h-3.5" />
        <span>{i18n.t.settings.appearance.actions.save}</span>
      </button>
    </div>
  </div>
  <SettingsCard>
    <SettingsSectionHeader
      icon={Eye}
      title={i18n.t.settings.appearance.preview.title}
    />
    <p class="text-xs text-[#94A3B8] leading-relaxed -mt-2 min-w-0">
      {i18n.t.settings.appearance.preview.description}
    </p>
    <div class="p-4 sm:p-5 rounded-2xl bg-black/40 border border-white/10 flex flex-col min-w-0 shadow-inner">
      <div class="w-full flex flex-col items-center my-2 select-none relative">
        <div class="w-full max-w-[var(--bubble-max-width,750px)] mx-auto flex flex-col relative">
          <div
            class="relative p-4 transition-all duration-200 border shadow-lg w-full border-white/10"
            style="border-radius: var(--bubble-radius, 12px); border-bottom-left-radius: 0px; background-color: var(--bubble-char-bg, rgba(34,34,34,0.85)); color: var(--bubble-text, #E8E8E8); font-size: var(--bubble-font-size, 14px);"
          >
            <div class="flex items-center gap-2.5 pb-2 border-b border-white/[0.06] mb-3 select-none">
              <div class="w-[26px] h-[26px] rounded-full overflow-hidden bg-black/40 border border-white/15 shrink-0 flex items-center justify-center shadow-sm">
                <span class="text-[11px] font-bold text-white/70">S</span>
              </div>
              <span class="text-[12.5px] font-bold text-white/90 tracking-tight">Soverina</span>
              <span class="text-[10px] text-white/40 font-mono">14:20</span>
              <div class="flex-1"></div>
              <span class="w-[26px] h-[26px] rounded-full flex items-center justify-center text-white/50" aria-hidden="true">
                <MoreHorizontal class="w-3.5 h-3.5" />
              </span>
            </div>
            <div
              class="leading-relaxed select-text break-words"
              style="font-size: var(--bubble-font-size, 14px); line-height: 1.6;"
            >
              {@html renderChatMarkdown(previewCharText)}
            </div>
          </div>
        </div>
      </div>
      <div class="w-full flex flex-col items-center my-2 select-none relative">
        <div class="w-full max-w-[var(--bubble-max-width,750px)] mx-auto flex flex-col relative">
          <div
            class="relative p-4 transition-all duration-200 border shadow-lg w-full border-white/10"
            style="border-radius: var(--bubble-radius, 12px); border-bottom-right-radius: 0px; background-color: var(--bubble-user-bg, rgba(41,41,41,0.85)); color: var(--bubble-text, #E8E8E8); font-size: var(--bubble-font-size, 14px);"
          >
            <div class="flex items-center gap-2.5 pb-2 border-b border-white/[0.06] mb-3 select-none">
              <div class="w-[26px] h-[26px] rounded-full overflow-hidden bg-black/40 border border-white/15 shrink-0 flex items-center justify-center shadow-sm">
                <span class="text-[11px] font-bold text-white/70">{(i18n.t.settings.appearance.preview.youLabel || '?')[0]}</span>
              </div>
              <span class="text-[12.5px] font-bold text-white/90 tracking-tight truncate">{i18n.t.settings.appearance.preview.youLabel}</span>
              <span class="text-[10px] text-white/40 font-mono">14:21</span>
              <div class="flex-1"></div>
              <span class="w-[26px] h-[26px] rounded-full flex items-center justify-center text-white/50" aria-hidden="true">
                <MoreHorizontal class="w-3.5 h-3.5" />
              </span>
            </div>
            <div
              class="leading-relaxed select-text break-words"
              style="font-size: var(--bubble-font-size, 14px); line-height: 1.6;"
            >
              {@html renderChatMarkdown(previewUserText)}
            </div>
          </div>
        </div>
      </div>
    </div>
  </SettingsCard>
  <div class="flex flex-col gap-6 items-start w-full min-w-0">
    <div class="flex-1 min-w-0 w-full flex flex-col gap-6">
      {#if activeTab === 'windows'}
        <div data-cmd-anchor="appearance-theme">
        <SettingsCard>
          <SettingsSectionHeader
            icon={Palette}
            title={i18n.t.settings.appearance.windows.title.replace('{n}', String(WINDOW_THEMES.length))}
          >
            {#snippet toolbar()}
              <div class="flex items-center gap-1.5 flex-wrap text-xs min-w-0">
              {#each [
                { id: 'all', label: i18n.t.settings.appearance.windows.categories.all },
                { id: 'neutral', label: i18n.t.settings.appearance.windows.categories.neutral },
                { id: 'cool', label: i18n.t.settings.appearance.windows.categories.cool },
                { id: 'purple', label: i18n.t.settings.appearance.windows.categories.purple },
                { id: 'nature', label: i18n.t.settings.appearance.windows.categories.nature },
                { id: 'special', label: i18n.t.settings.appearance.windows.categories.special }
              ] as cat}
                <button
                  type="button"
                  onclick={() => themeCategory = cat.id as any}
                  class="px-2.5 py-1 rounded-lg font-medium text-[11px] transition-all cursor-pointer
                         {themeCategory === cat.id ? 'bg-white/15 text-white font-bold' : 'text-white/50 hover:text-white hover:bg-white/5'}"
                >
                  {cat.label}
                </button>
              {/each}
            </div>
            {/snippet}
          </SettingsSectionHeader>
          <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6 gap-3.5 min-w-0">
            {#each filteredThemes as wt (wt.id)}
              {@const isSel = theme.currentThemeId === wt.id}
              {@const [r1, g1, b1] = wt.bgPrimary.split(',')}
              {@const [r2, g2, b2] = wt.bgSecondary.split(',')}
              <button
                type="button"
                onclick={() => handleSelectWindowTheme(wt)}
                class="group relative flex flex-col overflow-hidden text-left transition-all duration-200 cursor-pointer border
                       {isSel 
                         ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)] scale-[1.02]' 
                         : 'border-white/10 hover:border-white/25 bg-[#14141B] hover:bg-[#1A1A24]'}"
                style="border-radius: {wt.surface.uiRadius}px; {wt.surface.shadow === 'neon' && !isSel ? `box-shadow: 0 0 18px ${theme.hexToRgba(wt.accent, 0.3)};` : ''}"
              >
                <div 
                  class="w-full h-24 p-2.5 relative overflow-hidden flex flex-col justify-between"
                  style="background: linear-gradient(135deg, rgb({r1},{g1},{b1}) 0%, rgb({r2},{g2},{b2}) 100%);"
                >
                  {#if wt.id === 'noel'}
                    <div class="absolute inset-x-7 top-0 h-6 flex"><NoelLights /></div>
                  {/if}
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-1">
                      <div class="w-1.5 h-1.5 rounded-full bg-red-400/70"></div>
                      <div class="w-1.5 h-1.5 rounded-full bg-amber-400/70"></div>
                      <div class="w-1.5 h-1.5 rounded-full bg-emerald-400/70"></div>
                    </div>
                    {#if isSel}
                      <div class="w-4 h-4 rounded-full text-black flex items-center justify-center shadow-md" style="background: var(--accent); color: var(--accent-foreground);">
                        <Check class="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                    {/if}
                  </div>
                  <div class="flex gap-1.5 pt-1 flex-1 min-h-0 items-stretch">
                    <div 
                      class="w-5 rounded-md flex flex-col gap-1 p-1 shrink-0"
                      style="background-color: {wt.sidebarHover};"
                    >
                      <div class="w-full h-1 rounded-sm" style="background-color: {wt.sidebarAccent};"></div>
                      <div class="w-full h-1 rounded-sm bg-white/20"></div>
                      <div class="w-full h-1 rounded-sm bg-white/20"></div>
                    </div>
                    <div class="flex-1 flex flex-col justify-center gap-1.5 px-1.5 rounded-md bg-black/25">
                      <div 
                        class="w-3/4 h-2 rounded-sm self-start"
                        style="background-color: {wt.sidebarAccent}; opacity: 0.7;"
                      ></div>
                      <div class="w-1/2 h-2 rounded-sm self-end bg-white/25"></div>
                    </div>
                  </div>
                </div>
                <div class="px-3 py-2 flex items-center justify-between gap-2 border-t border-white/5 bg-[rgba(12,12,18,0.7)]" style={wt.surface.font === 'mono' ? 'font-family: monospace;' : undefined}>
                  <span class="text-xs font-bold text-white truncate">
                    {wt.name.split(' (')[0]}
                  </span>
                  <div class="w-3 h-3 rounded-full border border-white/20 shrink-0" style="background-color: {wt.sidebarAccent};"></div>
                </div>
              </button>
            {/each}
          </div>
        </SettingsCard>
        </div>
      {/if}
      {#if activeTab === 'chat'}
        <div class="flex flex-col gap-6 min-w-0">
          <SettingsCard>
            <SettingsSectionHeader
              icon={Palette}
              title={i18n.t.settings.appearance.chat.presetsTitle}
            >
              {#snippet toolbar()}
                <span class="text-[11px] text-white/40 font-medium">
                  {i18n.t.settings.appearance.chat.presetsCount.replace('{n}', String(CHAT_PRESETS.length))}
                </span>
              {/snippet}
            </SettingsSectionHeader>
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 min-w-0">
              {#each CHAT_PRESETS as p (p.id)}
                {@const active = isPresetActive(p)}
                <button
                  type="button"
                  onclick={() => handleSelectPreset(p)}
                  class="p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-2
                         {active ? 'border-[var(--accent)] ring-1 ring-[var(--accent-soft)]' : 'bg-white/[0.02] border-white/10 hover:border-white/20 hover:bg-white/[0.05]'}"
                  style={active ? 'background: var(--accent-soft);' : undefined}
                >
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-white truncate">{p.name}</span>
                    {#if active}
                      <Check class="w-3 h-3 shrink-0" style="color: var(--accent);" />
                    {/if}
                  </div>
                  <div 
                    class="w-full h-5 rounded-lg border border-white/10 shadow-inner"
                    style="background: linear-gradient(135deg, {p.user} 0%, {p.user} 49.9%, {p.char} 50%, {p.char} 100%);"
                  ></div>
                </button>
              {/each}
            </div>
          </SettingsCard>
          <div data-cmd-anchor="appearance-chat">
          <SettingsCard>
            <SettingsSectionHeader
              icon={MessageSquare}
              title={i18n.t.settings.appearance.chat.bubblesTitle}
            />
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
              <div class="p-4 rounded-xl bg-white/[0.02] border border-white/10 flex flex-col gap-3 min-w-0">
                <div class="flex items-center justify-between gap-2 flex-wrap min-w-0">
                  <div class="flex items-center gap-2">
                    <div class="w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center">
                      <Bot class="w-3 h-3" />
                    </div>
                    <span class="text-xs font-bold text-white truncate">{i18n.t.settings.appearance.chat.charBubble}</span>
                  </div>
                  <button
                    type="button"
                    onclick={() => charBubbleInput?.click()}
                    class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-mono font-bold text-white/90 flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <div class="w-3 h-3 rounded-full border border-white/30" style="background-color: {theme.chatSettings.charBubbleColor};"></div>
                    <span>{theme.chatSettings.charBubbleColor.toUpperCase()}</span>
                    <Pipette class="w-3 h-3 text-white/50 ml-0.5" />
                  </button>
                  <input
                    type="color"
                    bind:this={charBubbleInput}
                    value={theme.chatSettings.charBubbleColor}
                    onchange={(e) => theme.updateChatSettings({ charBubbleColor: (e.target as HTMLInputElement).value })}
                    class="sr-only"
                  />
                </div>
                <div class="flex items-center gap-2 pt-1 flex-wrap">
                  {#each ['#1E1E24', '#222222', '#282C34', '#1A1B26', '#35262D', '#0F1A12', '#2B2930'] as hex}
                    <button
                      type="button"
                      aria-label={hex}
                      onclick={() => theme.updateChatSettings({ charBubbleColor: hex })}
                      class="w-6 h-6 rounded-md border transition-all cursor-pointer {theme.chatSettings.charBubbleColor.toLowerCase() === hex.toLowerCase() ? 'border-sky-400 scale-110 shadow-sm' : 'border-white/20 hover:border-white/50'}"
                      style="background-color: {hex};"
                    ></button>
                  {/each}
                </div>
              </div>
              <div class="p-4 rounded-xl bg-white/[0.02] border border-white/10 flex flex-col gap-3 min-w-0">
                <div class="flex items-center justify-between gap-2 flex-wrap min-w-0">
                  <div class="flex items-center gap-2">
                    <div class="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                      <User class="w-3 h-3" />
                    </div>
                    <span class="text-xs font-bold text-white truncate">{i18n.t.settings.appearance.chat.userBubble}</span>
                  </div>
                  <button
                    type="button"
                    onclick={() => userBubbleInput?.click()}
                    class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-mono font-bold text-white/90 flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <div class="w-3 h-3 rounded-full border border-white/30" style="background-color: {theme.chatSettings.userBubbleColor};"></div>
                    <span>{theme.chatSettings.userBubbleColor.toUpperCase()}</span>
                    <Pipette class="w-3 h-3 text-white/50 ml-0.5" />
                  </button>
                  <input
                    type="color"
                    bind:this={userBubbleInput}
                    value={theme.chatSettings.userBubbleColor}
                    onchange={(e) => theme.updateChatSettings({ userBubbleColor: (e.target as HTMLInputElement).value })}
                    class="sr-only"
                  />
                </div>
                <div class="flex items-center gap-2 pt-1 flex-wrap">
                  {#each ['#292929', '#2E3440', '#1D1B20', '#2A1E24', '#151515', '#061006', '#1E293B'] as hex}
                    <button
                      type="button"
                      aria-label={hex}
                      onclick={() => theme.updateChatSettings({ userBubbleColor: hex })}
                      class="w-6 h-6 rounded-md border transition-all cursor-pointer {theme.chatSettings.userBubbleColor.toLowerCase() === hex.toLowerCase() ? 'border-sky-400 scale-110 shadow-sm' : 'border-white/20 hover:border-white/50'}"
                      style="background-color: {hex};"
                    ></button>
                  {/each}
                </div>
              </div>
            </div>
          </SettingsCard>
          </div>
          <SettingsCard>
            <SettingsSectionHeader
              icon={Type}
              title={i18n.t.settings.appearance.chat.typographyTitle}
            />
            <div class="flex flex-col gap-3 divide-y divide-white/5 min-w-0">
              <SettingsRow
                tooltip={i18n.t.settings.appearance.chat.mainTextTooltip}
              >
                {#snippet label()}
                  <span class="truncate">{i18n.t.settings.appearance.chat.mainTextLabel}</span>
                {/snippet}
                {#snippet control()}
                <div class="flex items-center gap-2 flex-wrap flex-1 justify-end min-w-0">
                  {#each TEXT_COLORS as col}
                    <button
                      type="button"
                      onclick={() => theme.updateChatSettings({ textColor: col.color })}
                      class="w-5 h-5 rounded-md border transition-all cursor-pointer {theme.chatSettings.textColor.toLowerCase() === col.color.toLowerCase() ? 'border-sky-400 scale-125' : 'border-white/20 hover:scale-110'}"
                      style="background-color: {col.color};"
                      aria-label={swatchTitle(col)}
                      use:tooltip={{ text: swatchTitle(col), position: 'top' }}
                    ></button>
                  {/each}
                  <button
                    type="button"
                    onclick={() => textInput?.click()}
                    class="h-7 px-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-mono text-white flex items-center gap-1 cursor-pointer"
                  >
                    <span>{theme.chatSettings.textColor}</span>
                    <Pipette class="w-3 h-3 text-white/40" />
                  </button>
                  <input
                    type="color"
                    bind:this={textInput}
                    value={theme.chatSettings.textColor}
                    onchange={(e) => theme.updateChatSettings({ textColor: (e.target as HTMLInputElement).value })}
                    class="sr-only"
                  />
                </div>
                {/snippet}
              </SettingsRow>
              <SettingsRow
                tooltip={i18n.t.settings.appearance.chat.quotesTooltip}
              >
                {#snippet label()}
                  <span class="truncate">{i18n.t.settings.appearance.chat.quotesLabel}</span>
                {/snippet}
                {#snippet control()}
                <div class="flex items-center gap-2 flex-wrap flex-1 justify-end min-w-0">
                  {#each QUOTE_COLORS as col}
                    <button
                      type="button"
                      onclick={() => theme.updateChatSettings({ quoteColor: col.color })}
                      class="w-5 h-5 rounded-md border transition-all cursor-pointer {theme.chatSettings.quoteColor.toLowerCase() === col.color.toLowerCase() ? 'border-sky-400 scale-125' : 'border-white/20 hover:scale-110'}"
                      style="background-color: {col.color};"
                      aria-label={swatchTitle(col)}
                      use:tooltip={{ text: swatchTitle(col), position: 'top' }}
                    ></button>
                  {/each}
                  <button
                    type="button"
                    onclick={() => quoteInput?.click()}
                    class="h-7 px-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-mono text-white flex items-center gap-1 cursor-pointer"
                  >
                    <span>{theme.chatSettings.quoteColor}</span>
                    <Pipette class="w-3 h-3 text-white/40" />
                  </button>
                  <input
                    type="color"
                    bind:this={quoteInput}
                    value={theme.chatSettings.quoteColor}
                    onchange={(e) => theme.updateChatSettings({ quoteColor: (e.target as HTMLInputElement).value })}
                    class="sr-only"
                  />
                </div>
                {/snippet}
              </SettingsRow>
              <SettingsRow
                tooltip={i18n.t.settings.appearance.chat.cursiveTooltip}
              >
                {#snippet label()}
                  <span class="truncate">{i18n.t.settings.appearance.chat.cursiveLabel}</span>
                {/snippet}
                {#snippet control()}
                <div class="flex items-center gap-2 flex-wrap flex-1 justify-end min-w-0">
                  {#each ITALIC_COLORS.slice(0, 7) as col}
                    <button
                      type="button"
                      onclick={() => theme.updateChatSettings({ italicColor: col.color })}
                      class="w-5 h-5 rounded-md border transition-all cursor-pointer {theme.chatSettings.italicColor.toLowerCase() === col.color.toLowerCase() ? 'border-sky-400 scale-125' : 'border-white/20 hover:scale-110'}"
                      style="background-color: {col.color};"
                      aria-label={swatchTitle(col)}
                      use:tooltip={{ text: swatchTitle(col), position: 'top' }}
                    ></button>
                  {/each}
                  <button
                    type="button"
                    onclick={() => italicInput?.click()}
                    class="h-7 px-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-mono text-white flex items-center gap-1 cursor-pointer"
                  >
                    <span>{theme.chatSettings.italicColor}</span>
                    <Pipette class="w-3 h-3 text-white/40" />
                  </button>
                  <input
                    type="color"
                    bind:this={italicInput}
                    value={theme.chatSettings.italicColor}
                    onchange={(e) => theme.updateChatSettings({ italicColor: (e.target as HTMLInputElement).value })}
                    class="sr-only"
                  />
                </div>
                {/snippet}
              </SettingsRow>
            </div>
          </SettingsCard>
          <SettingsCard>
            <SettingsSectionHeader
              icon={Sliders}
              title={i18n.t.settings.appearance.chat.geometryTitle}
            />
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 min-w-0">
              <SowSlider
                label={i18n.t.settings.appearance.chat.radiusLabel}
                tooltip={i18n.t.settings.appearance.chat.radiusTooltip}
                bind:value={theme.chatSettings.borderRadius}
                min={0}
                max={24}
                step={1}
                precision={0}
                unit="px"
                accentColor="sky"
                onChange={(v) => theme.updateChatSettings({ borderRadius: v })}
              />
              <SowSlider
                label={i18n.t.settings.appearance.chat.opacityLabel}
                tooltip={i18n.t.settings.appearance.chat.opacityTooltip}
                bind:value={theme.chatSettings.bubbleOpacity}
                min={10}
                max={100}
                step={1}
                precision={0}
                unit="%"
                accentColor="sky"
                onChange={(v) => theme.updateChatSettings({ bubbleOpacity: v })}
              />
              <SowSlider
                label={i18n.t.settings.appearance.chat.maxWidthLabel}
                tooltip={i18n.t.settings.appearance.chat.maxWidthTooltip}
                bind:value={theme.chatSettings.maxWidth}
                min={300}
                max={840}
                step={10}
                precision={0}
                unit="px"
                accentColor="sky"
                onChange={(v) => theme.updateChatSettings({ maxWidth: v })}
              />
              <SowSlider
                label={i18n.t.settings.appearance.chat.fontSizeLabel}
                tooltip={i18n.t.settings.appearance.chat.fontSizeTooltip}
                bind:value={theme.chatSettings.fontSize}
                min={11}
                max={22}
                step={1}
                precision={0}
                unit="px"
                accentColor="sky"
                onChange={(v) => theme.updateChatSettings({ fontSize: v })}
              />
            </div>
          </SettingsCard>
        </div>
      {/if}
      {#if activeTab === 'ui'}
        <SettingsCard>
          <SettingsSectionHeader
            icon={Layers}
            title={i18n.t.settings.appearance.ui.title}
          />
          <div class="flex flex-col gap-2.5 min-w-0">
            <div class="flex items-center justify-between gap-3 flex-wrap min-w-0">
              <span class="text-xs font-semibold text-white/80 truncate min-w-0">
                {i18n.t.settings.appearance.ui.accentLabel}
              </span>
              <button
                type="button"
                onclick={() => uiAccentInput?.click()}
                class="h-7 px-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-mono text-white flex items-center gap-1.5 cursor-pointer"
              >
                <div class="w-2.5 h-2.5 rounded-full" style="background-color: {theme.uiSettings.sidebarAccent};"></div>
                <span>{theme.uiSettings.sidebarAccent}</span>
                <Pipette class="w-3 h-3 text-white/40" />
              </button>
              <input
                type="color"
                bind:this={uiAccentInput}
                value={theme.uiSettings.sidebarAccent}
                onchange={(e) => theme.updateUiSettings({ sidebarAccent: (e.target as HTMLInputElement).value })}
                class="sr-only"
              />
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              {#each UI_ACCENT_COLORS as col}
                <button
                  type="button"
                  onclick={() => theme.updateUiSettings({ sidebarAccent: col.color })}
                  class="w-7 h-7 rounded-lg border transition-all cursor-pointer {theme.uiSettings.sidebarAccent.toLowerCase() === col.color.toLowerCase() ? 'border-sky-400 scale-110 shadow-sm' : 'border-white/20 hover:border-white/50'}"
                  style="background-color: {col.color};"
                  aria-label={swatchTitle(col)}
                  use:tooltip={{ text: swatchTitle(col), position: 'top' }}
                ></button>
              {/each}
            </div>
          </div>
          <div class="flex flex-col gap-2.5 pt-3 border-t border-white/5 min-w-0">
            <div class="flex items-center justify-between gap-3 flex-wrap min-w-0">
              <span class="text-xs font-semibold text-white/80 truncate min-w-0">
                {i18n.t.settings.appearance.ui.hoverLabel}
              </span>
              <button
                type="button"
                onclick={() => uiHoverInput?.click()}
                class="h-7 px-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-mono text-white flex items-center gap-1.5 cursor-pointer"
              >
                <div class="w-2.5 h-2.5 rounded-full" style="background-color: {theme.uiSettings.sidebarHover};"></div>
                <span>{theme.uiSettings.sidebarHover}</span>
                <Pipette class="w-3 h-3 text-white/40" />
              </button>
              <input
                type="color"
                bind:this={uiHoverInput}
                value={theme.uiSettings.sidebarHover}
                onchange={(e) => theme.updateUiSettings({ sidebarHover: (e.target as HTMLInputElement).value })}
                class="sr-only"
              />
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              {#each UI_HOVER_COLORS as col}
                <button
                  type="button"
                  onclick={() => theme.updateUiSettings({ sidebarHover: col.color })}
                  class="w-7 h-7 rounded-lg border transition-all cursor-pointer {theme.uiSettings.sidebarHover.toLowerCase() === col.color.toLowerCase() ? 'border-sky-400 scale-110 shadow-sm' : 'border-white/20 hover:border-white/50'}"
                  style="background-color: {col.color};"
                  aria-label={swatchTitle(col)}
                      use:tooltip={{ text: swatchTitle(col), position: 'top' }}
                ></button>
              {/each}
            </div>
          </div>
          <div class="flex flex-col gap-2.5 pt-3 border-t border-white/5 min-w-0">
            <div class="flex items-center justify-between gap-3 flex-wrap min-w-0">
              <span class="text-xs font-semibold text-white/80 truncate min-w-0">
                {i18n.t.settings.appearance.ui.textLabel}
              </span>
              <button
                type="button"
                onclick={() => uiTextInput?.click()}
                class="h-7 px-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-mono text-white flex items-center gap-1.5 cursor-pointer"
              >
                <div class="w-2.5 h-2.5 rounded-full" style="background-color: {theme.uiSettings.sidebarText};"></div>
                <span>{theme.uiSettings.sidebarText}</span>
                <Pipette class="w-3 h-3 text-white/40" />
              </button>
              <input
                type="color"
                bind:this={uiTextInput}
                value={theme.uiSettings.sidebarText}
                onchange={(e) => theme.updateUiSettings({ sidebarText: (e.target as HTMLInputElement).value })}
                class="sr-only"
              />
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              {#each NAV_TEXT_COLORS as col}
                <button
                  type="button"
                  onclick={() => theme.updateUiSettings({ sidebarText: col.color })}
                  class="w-7 h-7 rounded-lg border transition-all cursor-pointer {theme.uiSettings.sidebarText.toLowerCase() === col.color.toLowerCase() ? 'border-sky-400 scale-110 shadow-sm' : 'border-white/20 hover:border-white/50'}"
                  style="background-color: {col.color};"
                  aria-label={swatchTitle(col)}
                      use:tooltip={{ text: swatchTitle(col), position: 'top' }}
                ></button>
              {/each}
            </div>
          </div>
        </SettingsCard>
        <SettingsCard>
          <SettingsSectionHeader
            icon={Sliders}
            title={i18n.t.settings.appearance.ui.surfaceTitle}
          />
          <p class="text-[11px] text-white/45 leading-relaxed">{i18n.t.settings.appearance.ui.surfaceHint}</p>
          <div class="grid gap-3 sm:grid-cols-2 pt-1">
            <label class="flex flex-col gap-1.5">
              <span class="flex justify-between text-[11px] text-white/70"><span>{i18n.t.settings.appearance.ui.blur}</span><span class="font-mono">{theme.currentWindowTheme.surface.blur}px</span></span>
              <SowSlider min={0} max={32} step={1} value={theme.currentWindowTheme.surface.blur} onchange={(v) => theme.updateSurface({ blur: v })} />
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="flex justify-between text-[11px] text-white/70"><span>{i18n.t.settings.appearance.ui.glass}</span><span class="font-mono">{Math.round(theme.currentWindowTheme.surface.glassAlpha * 100)}%</span></span>
              <SowSlider min={0.35} max={1} step={0.01} value={theme.currentWindowTheme.surface.glassAlpha} onchange={(v) => theme.updateSurface({ glassAlpha: v })} />
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="flex justify-between text-[11px] text-white/70"><span>{i18n.t.settings.appearance.ui.radius}</span><span class="font-mono">{theme.currentWindowTheme.surface.uiRadius}px</span></span>
              <SowSlider min={0} max={28} step={1} value={theme.currentWindowTheme.surface.uiRadius} onchange={(v) => theme.updateSurface({ uiRadius: v })} />
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="flex justify-between text-[11px] text-white/70"><span>{i18n.t.settings.appearance.ui.border}</span><span class="font-mono">{theme.currentWindowTheme.surface.borderWidth}px</span></span>
              <SowSlider min={0} max={4} step={1} value={theme.currentWindowTheme.surface.borderWidth} onchange={(v) => theme.updateSurface({ borderWidth: v })} />
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="flex justify-between text-[11px] text-white/70"><span>{i18n.t.settings.appearance.ui.glow}</span><span class="font-mono">{Math.round(theme.currentWindowTheme.surface.glow * 100)}%</span></span>
              <SowSlider min={0} max={1} step={0.05} value={theme.currentWindowTheme.surface.glow} onchange={(v) => theme.updateSurface({ glow: v })} />
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="text-[11px] text-white/70">{i18n.t.settings.appearance.ui.shadow}</span>
              <select
                class="h-8 rounded-lg bg-black/30 border border-white/15 px-2 text-[11px] text-white/85 cursor-pointer"
                value={theme.currentWindowTheme.surface.shadow}
                onchange={(e) => theme.updateSurface({ shadow: (e.currentTarget as HTMLSelectElement).value as any })}
              >
                <option value="flat">Flat</option>
                <option value="soft">Soft</option>
                <option value="deep">Deep</option>
                <option value="neon">Neon</option>
              </select>
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="text-[11px] text-white/70">{i18n.t.settings.appearance.ui.font}</span>
              <select
                class="h-8 rounded-lg bg-black/30 border border-white/15 px-2 text-[11px] text-white/85 cursor-pointer"
                value={theme.currentWindowTheme.surface.font}
                onchange={(e) => theme.updateSurface({ font: (e.currentTarget as HTMLSelectElement).value as any })}
              >
                <option value="inter">Inter</option>
                <option value="mono">Mono</option>
              </select>
            </label>
            <label class="flex flex-col gap-1.5">
              <span class="text-[11px] text-white/70">{i18n.t.settings.appearance.ui.background}</span>
              <select
                class="h-8 rounded-lg bg-black/30 border border-white/15 px-2 text-[11px] text-white/85 cursor-pointer"
                value={theme.currentWindowTheme.surface.bg}
                onchange={(e) => theme.updateSurface({ bg: (e.currentTarget as HTMLSelectElement).value as any })}
              >
                {#each ['aurora','flat','scanlines','grid','noise','vignette','snow','petals','rain','starfield','embers','fireflies','marine'] as bg}
                  <option value={bg}>{bg}</option>
                {/each}
              </select>
            </label>
          </div>
          <button
            type="button"
            class="mt-2 h-8 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-[11px] font-bold text-white/75 flex items-center gap-1.5 cursor-pointer w-fit"
            onclick={() => theme.resetSurface()}
          >
            <RotateCcw class="w-3.5 h-3.5" />
            {i18n.t.settings.appearance.ui.reset}
          </button>
        </SettingsCard>
      {/if}
    </div>
  </div>
</div>
