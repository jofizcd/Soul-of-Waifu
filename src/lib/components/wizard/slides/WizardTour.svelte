<script lang="ts">
  import { i18n } from '../../../i18n/translations.svelte';
  import { wizardStore } from '../../../stores/wizard.svelte';
  import {
    MessagesSquare,
    LayoutGrid,
    PhoneCall,
    Dices,
    Cpu,
    Globe,
    Brain,
    PawPrint,
    LayoutGrid as HubIcon,
    MessageSquare as ChatIcon,
    MessagesSquare as LoungeIcon,
    Dices as StageIcon,
    Cpu as ModelsIcon,
    Globe as GatewayIcon,
    BookOpen,
    Settings,
  } from 'lucide-svelte';
  const t = $derived(i18n.t.wizard);
  const slides = $derived(t.tour);
  const icons = [
    MessagesSquare,
    LayoutGrid,
    PhoneCall,
    MessagesSquare,
    Dices,
    Cpu,
    Globe,
    BookOpen,
    Brain,
    PawPrint,
  ];
  const last = $derived(wizardStore.tourIndex >= slides.length - 1);
  const tabForSlide: Array<'chat' | 'hub' | 'lounge' | 'stage' | 'models' | 'gateway' | 'create' | null> = [
    'chat', 'hub', 'hub', 'lounge', 'stage', 'models', 'gateway', 'create', 'chat', null,
  ];
  const tabs = $derived([
    { id: 'hub', icon: HubIcon, label: i18n.t.nav.hub },
    { id: 'chat', icon: ChatIcon, label: i18n.t.nav.chat },
    { id: 'lounge', icon: LoungeIcon, label: i18n.t.nav.lounge },
    { id: 'stage', icon: StageIcon, label: i18n.t.nav.stage },
    { id: 'create', icon: BookOpen, label: i18n.t.nav.create },
    { id: 'gateway', icon: GatewayIcon, label: i18n.t.nav.gateway },
    { id: 'models', icon: ModelsIcon, label: i18n.t.nav.models },
    { id: 'settings', icon: Settings, label: i18n.t.nav.settings },
  ] as const);
  function forward() {
    if (last) wizardStore.next();
    else wizardStore.tourIndex += 1;
  }
  $effect(() => {
    wizardStore.setFooterAction({ label: t.continue, run: forward });
  });
</script>
{#if slides.length}
<div class="grid max-w-4xl mx-auto w-full">
  {#each slides as slide, i}
    {@const SlideIcon = icons[i] ?? MessagesSquare}
    {@const slideTab = tabForSlide[i] ?? null}
    <div
      class="col-start-1 row-start-1 flex items-center justify-center gap-6 md:gap-10 w-full transition-opacity duration-200 motion-reduce:transition-none {i === wizardStore.tourIndex
        ? 'opacity-100'
        : 'opacity-0 pointer-events-none select-none'}"
      aria-hidden={i !== wizardStore.tourIndex}
      inert={i !== wizardStore.tourIndex}
    >
      <div class="hidden sm:flex flex-col gap-1 p-2 rounded-2xl border border-[var(--glass-border)] bg-white/[0.02] shrink-0" aria-hidden="true">
        {#each tabs as tab}
          {@const TabIcon = tab.icon}
          {@const active = slideTab === tab.id}
          <div
            class="w-14 flex flex-col items-center gap-1 px-1 py-2 rounded-xl border transition-all {active
              ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-bright)]'
              : 'border-transparent text-[var(--text-muted)]'}"
          >
            <TabIcon class="w-4.5 h-4.5 w-[18px] h-[18px]" />
            <span class="text-[8px] font-bold leading-none text-center truncate w-full">{tab.label}</span>
          </div>
        {/each}
      </div>
      <div class="flex flex-col items-center sm:items-start text-center sm:text-left gap-4 flex-1 min-w-0 max-w-xl">
        <span class="w-12 h-12 rounded-2xl flex items-center justify-center bg-[var(--accent-soft)] text-[var(--accent-bright)] shrink-0">
          <SlideIcon class="w-6 h-6" />
        </span>
        <h2 class="text-2xl md:text-3xl font-black tracking-tight text-[var(--text-primary)] leading-tight">
          {slide.title}
        </h2>
        <p class="text-sm md:text-[15px] text-[var(--text-secondary)] leading-relaxed">
          {slide.body}
        </p>
        <div class="flex items-center gap-4 flex-wrap">
          <p class="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
            {i + 1} / {slides.length}
          </p>
          <button
            type="button"
            onclick={() => wizardStore.next()}
            tabindex={i === wizardStore.tourIndex ? 0 : -1}
            class="text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors cursor-pointer"
          >
            {t.tourSkipBlock}
          </button>
        </div>
      </div>
    </div>
  {/each}
</div>
{/if}