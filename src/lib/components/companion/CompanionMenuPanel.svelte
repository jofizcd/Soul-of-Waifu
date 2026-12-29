<script lang="ts">
  import { tick } from 'svelte';
  import {
    ArrowLeft, ChevronRight, LogOut, Settings2, Sparkles, Sun, Wrench, Activity, Bell, BookOpen, Brain, Camera, Clipboard, Ear, Eye, Gauge, Hand,
    Heart, Keyboard, MessageCircle, Mic, Moon, MousePointer, Pin, Play, Timer,
    Trash2, X,
  } from 'lucide-svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruCompanion, enCompanion } from '../../i18n/companion';
  import { osFamily } from '../../utils/platform';
  import { SCENARIO_MENU_LIMIT } from './menu-model';

  const t = $derived(i18n.pick(ruCompanion, enCompanion));

  export interface CompanionMenuScenario {
    id: string;
    name: string;
    trigger: string;
    enabled: boolean;
  }

  export interface CompanionMenuReminder {
    id: string;
    text: string;
    dueAt: number;
    repeat: string;
  }

  interface Props {
    panelHeight?: number;
    charName?: string;
    charAvatar?: string;
    visualKind?: string;
    mood?: string;
    chatLabel?: string;
    thinking?: boolean;
    voiceOn?: boolean;
    textChatActive?: boolean;
    isSleeping?: boolean;
    proactivityPreset?: string;
    speakGapMin?: number;
    passiveVisionEnabled?: boolean;
    visionIntervalSec?: number;
    visionThreshold?: number;
    semanticVisionEnabled?: boolean;
    remoteVisionEnabled?: boolean;
    telemetryEnabled?: boolean;
    cloudVoice?:boolean;
    quickVoice?:boolean;
    desktopMode?:string;
    pinned?:boolean;
    eyeTracking?: boolean;
    clickThrough?: boolean;
    alwaysOnTop?: boolean;
    sizePreset?: 'small' | 'medium' | 'large';
    focusActive?: boolean;
    focusLabel?: string;
    motionGroups?: string[];
    scenarios?: CompanionMenuScenario[];
    reminders?: CompanionMenuReminder[];
    screenDenied?: boolean;
    clipboardDenied?: boolean;
    wakePhrases?: string;
    wakeMode?: 'name-only' | 'wake-word' | 'always';
    onAction: (id: string) => void;
    onClose: () => void;
    onSaveWake?: () => void;
    onCancelReminder?: (id: string) => void;
    onHeaderMouseDown?: (e: MouseEvent) => void;
  }

  let {
    panelHeight = $bindable(0),
    charName = '',
    charAvatar = '',
    visualKind = '',
    mood = 'neutral',
    chatLabel = '',
    thinking = false,
    voiceOn = false,
    textChatActive = false,
    isSleeping = false,
    proactivityPreset = 'normal',
    speakGapMin = 5,
    passiveVisionEnabled = false,
    visionIntervalSec = 120,
    visionThreshold = 8,
    semanticVisionEnabled = false,
    remoteVisionEnabled = false,
    telemetryEnabled = true,
    cloudVoice=false,quickVoice=false,
    desktopMode='',pinned=false,
    eyeTracking = false,
    clickThrough = false,
    alwaysOnTop = true,
    sizePreset = 'medium',
    focusActive = false,
    focusLabel = '',
    motionGroups = [],
    scenarios = [],
    reminders = [],
    screenDenied = false,
    clipboardDenied = false,
    wakePhrases = $bindable(''),
    wakeMode = $bindable<'name-only' | 'wake-word' | 'always'>('name-only'),
    onAction,
    onClose,
    onSaveWake,
    onCancelReminder,
    onHeaderMouseDown,
  }: Props = $props();

  const preset = $derived(proactivityPreset === 'off' || proactivityPreset === 'quiet' || proactivityPreset === 'talkative' ? proactivityPreset : 'normal');
  const presetHint = (value: string) => (
    value === 'off' ? t.overlay.presetHintOff : value === 'quiet'
      ? t.overlay.presetHintQuiet
      : value === 'talkative'
        ? t.overlay.presetHintTalkative
        : t.overlay.presetHintNormal
  );
  const presetOptions = $derived([
    { id: 'off', label: t.view.presetOff },
    { id: 'quiet', label: t.view.presetQuiet },
    { id: 'normal', label: t.view.presetNormal },
    { id: 'talkative', label: t.view.presetTalkative },
  ]);
  const sizeOptions = $derived([
    { id: 'small' as const, label: t.overlay.menuSizeSmall, dims: '320 × 480' },
    { id: 'medium' as const, label: t.overlay.menuSizeMedium, dims: '440 × 660' },
    { id: 'large' as const, label: t.overlay.menuSizeLarge, dims: '600 × 900' },
  ]);

  const toolsPages = $derived([
    { id: 'quick', label: t.overlay.menuSectionTools, icon: Wrench },
    { id: 'scenarios', label: t.overlay.scenariosTitle, icon: Play },
    { id: 'reminders', label: t.overlay.rmTitle, icon: Bell },
    ...(motionGroups.length ? [{ id: 'motions', label: t.overlay.animations, icon: Sparkles }] : []),
  ]);
  const settingsPages = $derived([
    { id: 'communication', label: t.overlay.menuCommunication, icon: Mic },
    { id: 'behavior', label: t.overlay.menuBehavior, icon: Brain },
    { id: 'privacy', label: t.overlay.menuVisionPrivacy, icon: Eye },
    { id: 'window', label: t.overlay.menuWindowSettings, icon: MousePointer },
    { id: 'wake', label: t.view.wakeSectionTitle, icon: Ear },
  ]);
  import {labels as toolLabels} from '../../i18n/companion-tools';
  let motionSearch=$state('');
  const favKey='sow.companion.favorite-motions';
  const motionId=(g:string)=>g.split('|')[0];
  let favorites=$state<string[]>([]);
  try{
    const saved=JSON.parse(localStorage.getItem(favKey)??'[]');
    if(Array.isArray(saved))favorites=saved;
  }catch{}
  function favorite(g:string){
    const id=motionId(g);
    favorites=favorites.includes(id)?favorites.filter(k=>k!==id):[...favorites,id];
    localStorage.setItem(favKey,JSON.stringify(favorites));
  }
  let page = $state('home');
  let panel: HTMLElement | undefined = $state();
  let content: HTMLElement | undefined = $state();
  const title = $derived(
    page === 'tools' ? t.overlay.menuToolsShort :
    page === 'settings' ? t.overlay.menuSettingsShort :
    [...toolsPages, ...settingsPages].find((item) => item.id === page)?.label ?? '',
  );

  async function navigate(next: string, restore?: string) {
    if(next==='motions')motionSearch='';
    page = next;
    await tick();
    if (!content?.isConnected) return;
    content.scrollTop = 0;
    const target = restore
      ? Array.from(content.querySelectorAll<HTMLElement>('[data-page]')).find((item) => item.dataset.page === restore)
      : panel?.querySelector<HTMLElement>('[data-back]');
    (target ?? content.querySelector<HTMLElement>('button:not(:disabled)'))?.focus({ preventScroll: true });
  }

  $effect(() => {
    const initialPanel = panel;
    if (!initialPanel) return;
    void tick().then(() => {
      if (initialPanel.isConnected && !initialPanel.contains(document.activeElement)) {
        content?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
      }
    });
  });

  function goBack() {
    const parent = toolsPages.some((item) => item.id === page) ? 'tools' :
      settingsPages.some((item) => item.id === page) ? 'settings' : 'home';
    void navigate(parent, page);
  }

  function handleKeys(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key) || target.closest('input, select, textarea')) return;
    const buttons = Array.from(panel?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
    if (!buttons.length) return;
    event.preventDefault();
    const current = buttons.indexOf(target as HTMLButtonElement);
    const next = current < 0 ? (event.key === 'ArrowDown' ? 0 : buttons.length - 1) :
      (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
  }

  function formatDue(ts: number): string {
    return new Date(ts).toLocaleString(i18n.localeTag, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function act(id: string): void {
    onAction(id);
  }
</script>

{#snippet switchControl(on: boolean)}
  <span aria-hidden="true" class="menu-switch {on ? 'menu-switch-on' : ''}">
    <span class="menu-switch-knob"></span>
  </span>
{/snippet}

<div
  bind:this={panel}
  bind:offsetHeight={panelHeight}
  class="menu-panel"
  role="dialog"
  tabindex="-1"
  onkeydown={handleKeys}
  aria-label={charName || t.overlay.ariaLabel}
>
  <div
    role="toolbar"
    tabindex="-1"
    aria-label={charName || t.overlay.ariaLabel}
    title={[chatLabel, visualKind, mood].filter(Boolean).join(' · ')}
    onmousedown={onHeaderMouseDown}
    class="menu-header flex shrink-0 items-center gap-2 px-2 py-1.5 {onHeaderMouseDown ? 'cursor-grab active:cursor-grabbing' : ''}"
  >
    {#if charAvatar}
      <img src={charAvatar} alt="" class="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-white/15 pointer-events-none" />
    {:else}
      <div class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 font-mono text-sm font-bold text-zinc-100 ring-1 ring-white/15 pointer-events-none">
        {(charName || 'C')[0]}
      </div>
    {/if}
    <div class="min-w-0 flex-1 pointer-events-none">
      <p class="truncate text-[13px] font-semibold leading-snug text-white">
        {charName || t.overlay.avatarAlt}
      </p>
      <p class="mt-0.5 truncate text-[11px] leading-snug text-zinc-400">
        {isSleeping ? t.view.sleepingBadge : thinking ? t.overlay.thinkingLabel : t.overlay.hudReady}
        {#if chatLabel} · {chatLabel}{/if}
      </p>
    </div>
    <button
      type="button"
      onclick={onClose}
      onmousedown={(e) => e.stopPropagation()}
      class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
      title={t.overlay.closeMenuTooltip}
      aria-label={t.overlay.closeMenuTooltip}
    >
      <X class="h-4 w-4" />
    </button>
  </div>

  {#if page !== 'home'}
    <div class="menu-subheader">
      <button data-back type="button" class="menu-back" aria-label={t.overlay.menuBack} title={t.overlay.menuBack} onclick={goBack}>
        <ArrowLeft size={16} />
      </button>
      <h2>{title}</h2>
    </div>
  {/if}

  <div bind:this={content} class="menu-content sow-scroll">
    {#if page === 'home'}
      <button type="button" class="menu-command menu-primary" aria-pressed={textChatActive} title={t.overlay.menuTextChatHint} onclick={() => act('textChat')}>
        <Keyboard size={16} /><span>{textChatActive ? t.overlay.textChatDisable : t.overlay.menuWrite}</span>
      </button>
      <button type="button" class="menu-command" aria-pressed={voiceOn} onclick={()=>act('mic')}>
        <Mic size={16}/><span>{voiceOn?t.overlay.micDisable:t.overlay.micEnable}</span>
        {@render switchControl(voiceOn)}
      </button>
      {#if desktopMode}
        <button type="button" class="menu-command" onclick={()=>act('desktop.sit')}>
          <Pin size={16}/><span>{t.overlay.sitHere}</span>
        </button>
      {/if}
      <button type="button" class="menu-command" disabled={thinking} title={t.overlay.saySomething} onclick={() => act('say')}>
        <MessageCircle size={16} /><span>{t.overlay.saySomething}</span>
      </button>
      <button type="button" class="menu-command" title={isSleeping ? t.overlay.wakeBtn : t.overlay.sleepBtn} onclick={() => act('sleep')}>
        {#if isSleeping}<Sun size={16} />{:else}<Moon size={16} />{/if}
        <span>{isSleeping ? t.overlay.wakeBtn : t.overlay.sleepBtn}</span>
      </button>
      <div class="menu-divider"></div>
      <button type="button" class="menu-command" data-page="tools" onclick={() => navigate('tools')}>
        <Wrench size={16} /><span>{t.overlay.menuToolsShort}</span><ChevronRight size={14} />
      </button>
      <button type="button" class="menu-command" data-page="settings" onclick={() => navigate('settings')}>
        <Settings2 size={16} /><span>{t.overlay.menuSettingsShort}</span><ChevronRight size={14} />
      </button>
      <button type="button" class="menu-command" onclick={() => act('hud.state')}>
        <Activity size={16} /><span>{t.overlay.menuShowHud}</span>
      </button>
      <div class="menu-divider"></div>
      <button type="button" class="menu-command menu-end" onclick={() => act('close')}>
        <LogOut size={16} /><span>{t.overlay.closeOverlay}</span>
      </button>
    {:else if page === 'tools' || page === 'settings'}
      {#if page === 'tools'}
        <button type="button" class="menu-command" aria-pressed={focusActive} onclick={() => act(focusActive ? 'focus.stop' : 'focus.start')}>
          <Timer size={16} /><span>{focusActive ? t.overlay.focusStop : t.overlay.focusStart}</span>
          {#if focusActive && focusLabel}<small>{focusLabel}</small>{/if}
        </button>
      {/if}
      {#each (page === 'tools' ? toolsPages : settingsPages) as item (item.id)}
          <button type="button" class="menu-command" data-page={item.id} title={item.label} onclick={() => navigate(item.id)}>
          <item.icon size={16} /><span>{item.label}</span><ChevronRight size={14} />
        </button>
      {/each}
    {:else if page === 'communication'}
      <section aria-label={t.overlay.menuCommunication} class="menu-card">
        <div class="flex flex-col gap-0.5">
          <button
            type="button"
            role="switch"
            aria-checked={voiceOn}
            aria-label={voiceOn ? t.overlay.micDisable : t.overlay.micEnable}
            title={t.overlay.menuVoiceHint}
            onclick={() => act('mic')}
            class="menu-toggle-row {voiceOn ? 'menu-row-on' : ''}"
          >
            <span class="menu-row-icon"><Mic class="h-4 w-4" /></span>
            <span class="min-w-0 flex-1">
              <span class="block break-words text-[12px] font-semibold leading-snug">{t.overlay.voiceBtn}</span>
            </span>
            {@render switchControl(voiceOn)}
          </button>
          <div class="px-2 py-1 text-xs text-zinc-400">{t.overlay.speechRecognition}</div>
          <button type="button" class="menu-toggle-row" onclick={()=>act('speech.quick')}>
            <span class="flex-1 text-left text-xs">{t.overlay.quickVoice}</span>
            {@render switchControl(quickVoice)}
          </button>
          <button type="button" class="menu-toggle-row" onclick={()=>act('speech.cloud')}>
            <span class="flex-1 text-left text-xs">{t.overlay.cloudVoice}</span>
            {@render switchControl(cloudVoice)}
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={textChatActive}
            aria-label={textChatActive ? t.overlay.textChatDisable : t.overlay.textChatEnable}
            title={t.overlay.menuTextChatHint}
            onclick={() => act('textChat')}
            class="menu-toggle-row {textChatActive ? 'menu-row-on' : ''}"
          >
            <span class="menu-row-icon"><Keyboard class="h-4 w-4" /></span>
            <span class="min-w-0 flex-1">
              <span class="block break-words text-[12px] font-semibold leading-snug">{t.overlay.chatBtn}</span>
            </span>
            {@render switchControl(textChatActive)}
          </button>
          <div class="grid grid-cols-2 gap-1">
            <button
              type="button"
              onclick={() => act('pet')}
              class="menu-tile"
              title={t.overlay.petTitle}
            >
              <Heart class="h-4 w-4 text-zinc-300" />
              <span>{t.overlay.petBtn}</span>
            </button>
            <button
              type="button"
              onclick={() => act('sleep')}
              class="menu-tile"
              title={isSleeping ? t.overlay.wakeBtn : t.overlay.sleepBtn}
            >
              <Moon class="h-4 w-4 text-zinc-300" />
              <span>{isSleeping ? t.overlay.wakeBtn : t.overlay.sleepBtn}</span>
            </button>
          </div>
        </div>
      </section>

    {:else if page === 'quick'}
      <section aria-label={t.overlay.menuSectionTools} class="menu-card">
        <div class="grid gap-0.5">
          <button
            type="button"
            onclick={() => act('quick.screen')}
            disabled={screenDenied}
            class="menu-tile"
            title={screenDenied ? t.overlay.toolOffReason : t.overlay.quickScreen}
          >
            <Camera class="h-4 w-4 text-zinc-300" />
            <span>{t.overlay.quickScreenShort}</span>
          </button>
          <button
            type="button"
            onclick={() => act('quick.clipboard')}
            disabled={clipboardDenied}
            class="menu-tile"
            title={clipboardDenied ? t.overlay.toolOffReason : t.overlay.quickClipboard}
          >
            <Clipboard class="h-4 w-4 text-zinc-300" />
            <span>{t.overlay.quickClipboardShort}</span>
          </button>
          <button
            type="button"
            onclick={() => act('quick.mind')}
            class="menu-tile"
            title={t.overlay.quickMind}
          >
            <Brain class="h-4 w-4 text-zinc-300" />
            <span>{t.overlay.quickMindShort}</span>
          </button>
          <button
            type="button"
            onclick={() => act('day.review')}
            class="menu-tile"
            title={t.view.diaryBtn}
          >
            <BookOpen class="h-4 w-4 text-zinc-300" />
            <span>{t.overlay.menuDayReview}</span>
          </button>
          <button
            type="button"
            onclick={() => act('sysinfo')}
            class="menu-tile"
            title={t.view.sysInfoTitle}
          >
            <Gauge class="h-4 w-4 text-zinc-300" />
            <span>{t.overlay.menuResources}</span>
          </button>
          <button
            type="button"
            onclick={() => act('vision.clear')}
            class="menu-tile"
            title={t.overlay.visionClearHint}
          >
            <Trash2 class="h-4 w-4 text-zinc-300" />
            <span>{t.overlay.menuClearScreen}</span>
          </button>
          <button
            type="button"
            onclick={() => act('interrupt')}
            class="menu-tile"
            title={t.overlay.interruptHint}
          >
            <Hand class="h-4 w-4 text-zinc-300" />
            <span>{t.view.interruptBtn}</span>
          </button>
        </div>
      </section>

    {:else if page === 'behavior'}
      <section aria-label={t.overlay.menuBehavior} class="menu-card">
        <div class="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-black/35 p-1" role="radiogroup" aria-label={t.view.presetLabel}>
          {#each presetOptions as option}
            <button
              type="button"
              role="radio"
              aria-checked={preset === option.id}
              title={presetHint(option.id)}
              onclick={() => act('preset:' + option.id)}
              class="min-h-8 rounded-md px-1 py-1 text-[12px] font-semibold leading-tight transition-colors cursor-pointer {preset === option.id ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-300 hover:bg-white/[0.07] hover:text-white'}"
            >
              <span class="break-words">{option.label}</span>
            </button>
          {/each}
        </div>
        <div class="mt-2 flex flex-col gap-0.5">
          <button
            type="button"
            onclick={() => act('speakgap.cycle')}
            class="menu-value-row"
            title={t.overlay.speakGapCycle.replace('{n}', String(speakGapMin))}
          >
            <span class="menu-row-icon"><MessageCircle class="h-4 w-4" /></span>
            <span class="min-w-0 flex-1">
              <span class="block break-words text-[12px] font-semibold leading-snug">{t.overlay.speakGapCycle.replace('{n}', String(speakGapMin))}</span>
            </span>
            <span class="menu-value-chip">{speakGapMin}′</span>
          </button>
        </div>
      </section>

    {:else if page === 'privacy'}
      <section aria-label={t.overlay.menuVisionPrivacy} class="menu-card">
        <div class="flex flex-col gap-1">
          <button
            type="button"
            role="switch"
            aria-checked={passiveVisionEnabled}
            aria-label={t.overlay.visionOptIn}
            title={t.overlay.visionPassiveHint}
            onclick={() => act('vision.toggle')}
            class="menu-toggle-row {passiveVisionEnabled ? 'menu-row-on' : ''}"
          >
            <span class="menu-row-icon"><Eye class="h-4 w-4" /></span>
            <span class="min-w-0 flex-1">
              <span class="block break-words text-[12px] font-semibold leading-snug">{t.overlay.visionPassiveLabel}</span>
            </span>
            {@render switchControl(passiveVisionEnabled)}
          </button>
          <button type="button" role="switch" aria-checked={semanticVisionEnabled}
            title={t.overlay.semanticVisionHint} onclick={() => act('vision.semantic')}
            class="menu-toggle-row {semanticVisionEnabled ? 'menu-row-on' : ''}">
            <span class="menu-row-icon"><Eye class="h-4 w-4" /></span>
            <span class="min-w-0 flex-1">
              <span class="block text-[12px] font-semibold">{t.overlay.semanticVisionLabel}</span>
              <span class="block text-[11px] leading-tight opacity-75">{t.overlay.semanticVisionHint}</span>
            </span>
            {@render switchControl(semanticVisionEnabled)}
          </button>
          <div class="grid grid-cols-2 gap-1">
            <button
              type="button"
              onclick={() => act('vision.interval')}
              class="menu-value-row"
              title={t.overlay.visionInterval.replace('{n}', String(visionIntervalSec))}
            >
              <span class="menu-row-icon"><Camera class="h-4 w-4" /></span>
              <span class="min-w-0 flex-1">
                <span class="block break-words text-[12px] font-semibold leading-snug">{t.overlay.visionInterval.replace('{n}', String(visionIntervalSec))}</span>
              </span>
            </button>
            <button
              type="button"
              onclick={() => act('vision.threshold')}
              class="menu-value-row"
              title={t.overlay.visionThreshold.replace('{n}', String(visionThreshold))}
            >
              <span class="menu-row-icon"><Activity class="h-4 w-4" /></span>
              <span class="min-w-0 flex-1">
                <span class="block break-words text-[12px] font-semibold leading-snug">{t.overlay.visionThreshold.replace('{n}', String(visionThreshold))}</span>
              </span>
            </button>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={remoteVisionEnabled}
            aria-label={t.overlay.remoteVisionLabel}
            title={t.overlay.remoteVisionHint}
            onclick={() => act('vision.remote')}
            class="menu-toggle-row {remoteVisionEnabled ? 'menu-row-on' : ''}"
          >
            <span class="menu-row-icon"><Camera class="h-4 w-4" /></span>
            <span class="min-w-0 flex-1">
              <span class="block break-words text-[12px] font-semibold leading-snug">{t.overlay.remoteVisionLabel}</span>
            </span>
            {@render switchControl(remoteVisionEnabled)}
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={telemetryEnabled}
            aria-label={t.view.consentTelemetry}
            onclick={() => act('telemetry.toggle')}
            class="menu-toggle-row {telemetryEnabled ? 'menu-row-on' : ''}"
            title={t.view.consentTelemetryHint}
          >
            <span class="menu-row-icon"><Activity class="h-4 w-4" /></span>
            <span class="min-w-0 flex-1">
              <span class="block break-words text-[12px] font-semibold leading-snug">{t.view.consentTelemetry}</span>
            </span>
            {@render switchControl(telemetryEnabled)}
          </button>
        </div>
      </section>

    {:else if page === 'window'}
      <section aria-label={t.overlay.menuWindowSettings} class="menu-card">
        <div class="grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-black/35 p-1" role="radiogroup" aria-label={t.overlay.sizeHint}>
          {#each sizeOptions as option}
            <button
              type="button"
              role="radio"
              aria-checked={sizePreset === option.id}
              title={option.label + ' · ' + option.dims}
              onclick={() => act('size:' + option.id)}
              class="min-h-8 rounded-md px-1 py-1 text-center transition-colors cursor-pointer {sizePreset === option.id ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-300 hover:bg-white/[0.07] hover:text-white'}"
            >
              <span class="block break-words text-[12px] font-semibold leading-tight">{option.label}</span>
            </button>
          {/each}
        </div>
        <div class="mt-2 flex flex-col gap-0.5">
          {#if desktopMode}
            <div class="px-2 py-1 text-xs text-zinc-400">{t.overlay.vrmMovement}</div>
            {#each ['fixed','casual','free'] as key,i}
              <button type="button" class="menu-toggle-row {desktopMode===key?'menu-row-on':''}" onclick={()=>act('desktop.'+key)}>
                <span class="flex-1 text-left text-xs">{t.overlay.vrmModes[i]}</span>
                {desktopMode===key?'✓':''}
              </button>
            {/each}
            <button type="button" class="menu-toggle-row" onclick={()=>act('desktop.pin')}>
              <span class="flex-1 text-left text-xs">{t.overlay.pinVrm}</span>
              {@render switchControl(pinned)}
            </button>
          {/if}
          <button
            type="button"
            role="switch"
            aria-checked={eyeTracking}
            aria-label={eyeTracking ? t.overlay.eyeTrackingDisable : t.overlay.eyeTrackingEnable}
            onclick={() => act('eyeTracking')}
            class="menu-toggle-row {eyeTracking ? 'menu-row-on' : ''}"
          >
            <span class="menu-row-icon"><Eye class="h-4 w-4" /></span>
            <span class="min-w-0 flex-1">
              <span class="block break-words text-[12px] font-semibold leading-snug">{t.overlay.eyeTrackingBtn}</span>
            </span>
            {@render switchControl(eyeTracking)}
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={clickThrough}
            aria-label={clickThrough ? t.overlay.clickThroughDisable : t.overlay.clickThroughEnable}
            onclick={() => act('clickThrough')}
            class="menu-toggle-row {clickThrough ? 'menu-row-on' : ''}"
          >
            <span class="menu-row-icon"><MousePointer class="h-4 w-4" /></span>
            <span class="min-w-0 flex-1">
              <span class="block break-words text-[12px] font-semibold leading-snug">{t.overlay.clickThroughBtn}</span>
              {#if osFamily() === 'windows'}
                <span class="mt-0.5 block font-mono text-[11px] leading-snug text-zinc-500">Ctrl+Alt+C</span>
              {/if}
            </span>
            {@render switchControl(clickThrough)}
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={alwaysOnTop}
            aria-label={alwaysOnTop ? t.overlay.pinDisable : t.overlay.pinEnable}
            onclick={() => act('alwaysOnTop')}
            class="menu-toggle-row {alwaysOnTop ? 'menu-row-on' : ''}"
          >
            <span class="menu-row-icon"><Pin class="h-4 w-4" /></span>
            <span class="min-w-0 flex-1">
              <span class="block break-words text-[12px] font-semibold leading-snug">{t.overlay.pinBtn}</span>
            </span>
            {@render switchControl(alwaysOnTop)}
          </button>
        </div>
      </section>

    {:else if page === 'wake'}
      <section aria-label={t.view.wakeSectionTitle} class="menu-card">
        <input
          type="text"
          bind:value={wakePhrases}
          placeholder={t.view.wakePhrasesPh}
          aria-label={t.view.wakeSectionTitle}
          title={t.view.wakeSectionDesc}
          onkeydown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') onSaveWake?.();
            if (e.key === 'Escape') onClose();
          }}
          onclick={(e) => e.stopPropagation()}
          class="mt-3 min-h-8 w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-white/30"
        />
        <div class="mt-2 grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-black/35 p-1" role="radiogroup" aria-label={t.view.wakeSectionTitle}>
          {#each [['name-only', t.view.wakeNameOnly, t.overlay.wakeHintNormal], ['wake-word', t.view.wakeWord, t.overlay.wakeHintOnCall], ['always', t.view.wakeAlways, t.overlay.wakeHintAlways]] as [mode, label, hint]}
            <button
              type="button"
              role="radio"
              aria-checked={wakeMode === mode}
              onclick={() => (wakeMode = mode as 'name-only' | 'wake-word' | 'always')}
              title={hint}
              class="min-h-8 rounded-md px-1 py-1 text-[12px] font-semibold leading-tight transition-colors cursor-pointer {wakeMode === mode ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-300 hover:bg-white/[0.07] hover:text-white'}"
            >
              <span class="break-words">{label}</span>
            </button>
          {/each}
        </div>
        <button
          type="button"
          onclick={() => onSaveWake?.()}
          class="mt-3 min-h-8 w-full rounded-xl bg-zinc-100 px-2 py-1.5 text-[12px] font-bold text-zinc-950 transition-colors hover:bg-white cursor-pointer"
          title={t.overlay.wakeSaveHint}
        >
          <span class="break-words">{t.view.wakeSaveBtn}</span>
        </button>
      </section>

    {:else if page === 'motions' && motionGroups.length > 0}
      <section aria-label={t.overlay.animations} class="menu-card">
        <input bind:value={motionSearch} placeholder={toolLabels[i18n.localeCode].search} class="w-full text-xs p-2 mb-2 rounded-lg bg-white/10" />
        <div class="flex flex-wrap gap-1.5">
          {#each motionGroups.filter(g=>g.toLowerCase().includes(motionSearch.trim().toLowerCase())).sort((a,b)=>Number(favorites.includes(motionId(b)))-Number(favorites.includes(motionId(a)))) as group}
            <div class="flex max-w-full items-center">
            <button type="button" class="px-1 text-amber-300" aria-label={toolLabels[i18n.localeCode].favorite} aria-pressed={favorites.includes(motionId(group))} onclick={()=>favorite(group)}>{favorites.includes(motionId(group))?'★':'☆'}</button>
            <button
              type="button"
              onclick={() => act('motion:' + group)}
              class="max-w-full break-words rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 font-mono text-[11px] leading-snug text-zinc-200 transition-colors hover:bg-white/[0.12] cursor-pointer"
            >
              {group.startsWith('@') ? group.split('|')[1] : group}
            </button>
            </div>
          {/each}
        </div>
      </section>

    {:else if page === 'scenarios'}
      <section aria-label={t.overlay.scenariosTitle} class="menu-card">
        {#if scenarios.length === 0}
          <p class="break-words rounded-lg border border-dashed border-white/15 px-3 py-3 text-[12px] leading-relaxed text-zinc-400">
            {t.overlay.scenariosEmpty}
          </p>
        {:else}
          <div class="flex flex-col gap-1">
            {#each scenarios.slice(0, SCENARIO_MENU_LIMIT) as sc}
              <button
                type="button"
                onclick={() => act('scenario:run:' + sc.id)}
                disabled={!sc.enabled}
                class="flex min-h-8 w-full items-start justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-left transition-colors hover:bg-white/[0.09] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                title={sc.trigger || sc.name}
              >
                <span class="min-w-0 flex-1">
                  <span class="block break-words text-[12px] font-semibold leading-snug text-zinc-100">{sc.name}</span>
                  {#if sc.trigger}
                    <span class="mt-1 block break-words font-mono text-[11px] leading-snug text-zinc-500">«{sc.trigger}»</span>
                  {/if}
                </span>
                <Play class="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
              </button>
            {/each}
          </div>
        {/if}
      </section>

    {:else if page === 'reminders'}
      <section aria-label={t.overlay.rmTitle} class="menu-card">
        {#if reminders.length === 0}
          <p class="break-words rounded-lg border border-dashed border-white/15 px-3 py-3 text-[12px] leading-relaxed text-zinc-400">
            {t.overlay.rmEmpty}
          </p>
        {:else}
          <div class="flex flex-col gap-1">
            {#each reminders.slice(0, SCENARIO_MENU_LIMIT) as rm}
              <div class="flex items-start gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
                <span class="min-w-0 flex-1">
                  <span class="block break-words text-[12px] font-semibold leading-snug text-zinc-100">{rm.text}</span>
                  <span class="mt-1 block break-words text-[11px] leading-snug text-zinc-500">
                    {formatDue(rm.dueAt)}{rm.repeat === 'daily' ? ` · ${t.overlay.rmDaily}` : ''}
                  </span>
                </span>
                <button
                  type="button"
                  onclick={() => onCancelReminder?.(rm.id)}
                  title={t.view.scDeleteTitle}
                  aria-label={t.view.scDeleteTitle}
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-rose-500/15 hover:text-rose-200 cursor-pointer"
                >
                  <X class="h-3.5 w-3.5" />
                </button>
              </div>
            {/each}
          </div>
        {/if}
      </section>

    {/if}
  </div>
</div>

<style>
  .menu-panel {
    display: flex;
    flex-direction: column;
    width: 100%;
    max-height: var(--companion-menu-height, min(440px, calc(100dvh - 16px)));
    overflow: hidden;
    color: #f1f1f1;
    background: #1c1c1c;
    border: 1px solid #414141;
    border-radius: 9px;
    box-shadow: 0 3px 7px #0005;
  }
  .menu-header {
    background: #232323;
    border-bottom: 1px solid #353535;
  }
  .menu-content {
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 5px 6px;
  }
  .menu-subheader {
    display: flex;
    flex: none;
    align-items: center;
    gap: 7px;
    padding: 4px 7px 0;
    font-size: 13px;
    font-weight: 650;
  }
  .menu-command, .menu-back {
    display: flex;
    align-items: center;
    gap: 9px;
    min-height: 29px;
    padding: 5px 8px;
    border-radius: 8px;
    color: #e5e5e5;
    font-size: 12px;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
  }
  .menu-command { width: 100%; }
  .menu-command > span:not(.menu-switch) { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .menu-command > small { font-variant-numeric: tabular-nums; color: #c3c3c3; }
  .menu-command :global(svg), .menu-back :global(svg) { flex-shrink: 0; color: #aaa; }
  .menu-primary, .menu-command[aria-pressed='true'] { background: #303030; }
  .menu-command:hover:not(:disabled), .menu-back:hover { background: #373737; }
  .menu-command:disabled { opacity: 0.45; cursor: not-allowed; }
  .menu-end, .menu-end :global(svg) { color: #e8a9b5; }
  .menu-divider { height: 1px; background: #353535; margin: 4px 3px; }
  .menu-card {
    padding: 2px;
  }
  .menu-row-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    flex: none;
    border-radius: 10px;
    color: #bfbfbf;
  }
  .menu-toggle-row,
  .menu-value-row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 30px;
    border-radius: 9px;
    border: 1px solid transparent;
    background: transparent;
    padding: 4px 7px;
    text-align: left;
    color: #e4e4e7;
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease;
  }
  .menu-toggle-row:hover,
  .menu-value-row:hover {
    background: rgba(255, 255, 255, 0.075);
    border-color: rgba(255, 255, 255, 0.16);
  }
  .menu-row-on {
    background: rgba(255, 255, 255, 0.075);
    border-color: rgba(255, 255, 255, 0.18);
    color: #ffffff;
  }
  .menu-tile {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 29px;
    border-radius: 9px;
    border: 1px solid transparent;
    background: transparent;
    padding: 4px 7px;
    text-align: left;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.35;
    color: #e4e4e7;
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease;
  }
  .menu-tile:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.08);
    border-color: rgba(255, 255, 255, 0.16);
    color: #ffffff;
  }
  .menu-tile:disabled {
    cursor: not-allowed;
    opacity: 0.4;
  }
  .menu-tile span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .menu-value-chip {
    flex: none;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
    padding: 3px 8px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    font-weight: 700;
    color: #d4d4d8;
  }
  .menu-switch {
    display: block;
    box-sizing: border-box;
    position: relative;
    flex: none;
    width: 29px;
    height: 17px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    background: rgba(255, 255, 255, 0.12);
    transition: background-color 140ms ease, border-color 140ms ease;
  }
  .menu-switch-knob {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: #a1a1aa;
    transition: left 140ms ease, background-color 140ms ease;
  }
  .menu-switch-on {
    background: #f1f1f1;
    border-color: #f1f1f1;
  }
  .menu-switch-on .menu-switch-knob {
    left: 14px;
    background: #18181b;
  }
  .menu-panel button {
    transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
  }
  .menu-panel button :global(svg) { flex-shrink: 0; }
  @media (prefers-reduced-motion: reduce) {
    .menu-panel button, .menu-switch, .menu-switch-knob { transition: none; }
  }
  .menu-panel :focus-visible {
    outline: 2px solid rgba(255, 255, 255, 0.8);
    outline-offset: -2px;
  }
</style>
