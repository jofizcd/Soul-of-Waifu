<script lang="ts">
  import { untrack } from 'svelte';
  import { commandPalette } from '../../stores/command-palette.svelte';
  import { nav, syncDiscordRpcForTab } from '../../stores/navigation.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { ruCreator, enCreator } from '../../i18n/creator';
  import {
    UserPlus,
    Users,
    ScrollText,
    BookOpen,
    Image as ImageIcon,
    MessagesSquare,
    BrainCircuit,
    Bot,
    ScanFace,
  } from 'lucide-svelte';
  import WorkshopToolTile from '../hub/WorkshopToolTile.svelte';
  import CharacterEditor from '../editors/CharacterEditor.svelte';
  import PersonasEditor from '../editors/PersonasEditor.svelte';
  import PromptPresetsEditor from '../editors/PromptPresetsEditor.svelte';
  import LorebooksEditor from '../editors/LorebooksEditor.svelte';
  import ImageGenEditor from '../editors/ImageGenEditor.svelte';
  import DiscordEditor from '../editors/DiscordEditor.svelte';
  import AiStudioEditor from '../editors/aistudio/AiStudioFolioEditor.svelte';
  import SoWLiveEditor from '../editors/SoWLiveEditor.svelte';
  import CompanionView from './CompanionView.svelte';
  const t = $derived(i18n.pick(ruCreator, enCreator));
  type EditorView = 'hub' | 'aistudio' | 'character' | 'personas' | 'prompts' | 'lorebooks' | 'imagegen' | 'discord' | 'companion' | 'sowlive';
  let view = $state<EditorView>('hub');
  $effect(() => {
    const current = view;
    if (current !== 'hub') untrack(() => commandPalette.visit('workshop.' + (current === 'aistudio' ? 'studio' : current)));
  });
  let editCharacterName = $state<string | null>(null);
  let editLorebookName = $state<string | null>(null);

  $effect(() => {
    nav.setSidebarOverride(view === 'sowlive' || view === 'aistudio' ? 'hidden' : null);
    return () => nav.setSidebarOverride(null);
  });
  $effect(() => {
    syncDiscordRpcForTab('create', view === 'hub' ? 'create' : view);
  });
  $effect(() => {
    if (nav.pendingCharacterEdit) {
      editCharacterName = nav.pendingCharacterEdit;
      nav.pendingCharacterEdit = null;
      view = 'character';
    }
  });
  $effect(() => {
    if (nav.pendingLorebookEdit) {
      editLorebookName = nav.pendingLorebookEdit;
      nav.pendingLorebookEdit = null;
      view = 'lorebooks';
    }
  });
  $effect(() => {
    if (nav.pendingPersonasEdit) {
      nav.pendingPersonasEdit = false;
      view = 'personas';
    }
  });
  $effect(() => {
    const pending = nav.pendingCreatorView;
    if (!pending) return;
    nav.pendingCreatorView = null;
    const known: EditorView[] = ['hub', 'aistudio', 'character', 'personas', 'prompts', 'lorebooks', 'imagegen', 'discord', 'companion', 'sowlive'];
    if (!known.includes(pending as EditorView)) return;
    if (pending === 'character') editCharacterName = null;
    if (pending === 'lorebooks') editLorebookName = null;
    view = pending as EditorView;
  });
  type WorkshopItem = {
    view: Exclude<EditorView, 'hub'>;
    title: string;
    description: string;
    icon: any;
    featured?: boolean;
  };
  type WorkshopGroup = {
    id: 'characters' | 'world' | 'media';
    title: string;
    hint: string;
    items: WorkshopItem[];
  };
  const WORKSHOP_GROUPS = $derived<WorkshopGroup[]>([
    {
      id: 'characters',
      title: t.workshopGroupCharacters,
      hint: t.workshopGroupCharactersHint,
      items: [
        {
          view: 'aistudio',
          title: t.studioTitle,
          description: t.studioDesc,
          icon: BrainCircuit,
          featured: true,
        },
        {
          view: 'character',
          title: t.characterTitle,
          description: t.characterDesc,
          icon: UserPlus,
        },
        {
          view: 'personas',
          title: t.personasTitle,
          description: t.personasDesc,
          icon: Users,
        },
      ],
    },
    {
      id: 'world',
      title: t.workshopGroupWorld,
      hint: t.workshopGroupWorldHint,
      items: [
        {
          view: 'lorebooks',
          title: t.lorebooksTitle,
          description: t.lorebooksDesc,
          icon: BookOpen,
          featured: true,
        },
        {
          view: 'prompts',
          title: t.promptsTitle,
          description: t.promptsDesc,
          icon: ScrollText,
        },
      ],
    },
    {
      id: 'media',
      title: t.workshopGroupMedia,
      hint: t.workshopGroupMediaHint,
      items: [
        {
          view: 'sowlive',
          title: t.sowliveTitle,
          description: t.sowliveDesc,
          icon: ScanFace,
          featured: true,
        },
        {
          view: 'imagegen',
          title: t.imagegenTitle,
          description: t.imagegenDesc,
          icon: ImageIcon,
        },
        {
          view: 'companion',
          title: t.companionTitle,
          description: t.companionDesc,
          icon: Bot,
        },
        {
          view: 'discord',
          title: t.discordTitle,
          description: t.discordDesc,
          icon: MessagesSquare,
        },
      ],
    },
  ]);
  function openEditor(v: Exclude<EditorView, 'hub'>) {
    view = v;
  }
</script>
{#if view === 'aistudio'}
  <AiStudioEditor
    onBack={() => (view = 'hub')}
    onOpenCharacterEditor={(name) => {
      editCharacterName = name;
      view = 'character';
    }}
    onOpenLorebooksEditor={(name) => {
      editLorebookName = name;
      view = 'lorebooks';
    }}
  />
{:else if view === 'character'}
  <CharacterEditor initialName={editCharacterName} onBack={() => (view = 'hub')} />
{:else if view === 'personas'}
  <PersonasEditor onBack={() => (view = 'hub')} />
{:else if view === 'prompts'}
  <PromptPresetsEditor onBack={() => (view = 'hub')} />
{:else if view === 'lorebooks'}
  <LorebooksEditor initialBookKey={editLorebookName} onBack={() => (view = 'hub')} />
{:else if view === 'imagegen'}
  <ImageGenEditor onBack={() => (view = 'hub')} />
{:else if view === 'discord'}
  <DiscordEditor onBack={() => (view = 'hub')} />
{:else if view === 'companion'}
  <CompanionView onBack={() => (view = 'hub')} />
{:else if view === 'sowlive'}
  <SoWLiveEditor onBack={() => (view = 'hub')} />
{:else}
  <div class="h-full flex flex-col text-[var(--text-main)] overflow-y-auto font-sans sow-scroll">
    <div class="p-5 border-b border-[var(--glass-border)] bg-black/15 flex items-center justify-between shrink-0 backdrop-blur-md">
      <div class="min-w-0">
        <h1 class="text-xl font-black tracking-tight text-white flex items-center gap-2">
          <BookOpen class="w-5 h-5 text-[var(--accent)] shrink-0" />
          <span class="truncate">{t.title}</span>
        </h1>
        <p class="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
          {t.subtitle}
        </p>
      </div>
    </div>
    <main class="flex-1 p-6 md:p-8 xl:p-10">
      <div class="workshop">
        {#each WORKSHOP_GROUPS as group, groupIndex (group.id)}
          <section
            class="workshop-shelf"
            aria-labelledby={`workshop-group-${group.id}`}
          >
            <div class="workshop-index">
              <span class="workshop-index-num">{String(groupIndex + 1).padStart(2, '0')}</span>
              <h2 id={`workshop-group-${group.id}`}>{group.title}</h2>
              <p>{group.hint}</p>
            </div>
            <div class={`workshop-tools ${group.id}`}>
              {#each group.items as item (item.view)}
                <WorkshopToolTile
                  title={item.title}
                  description={item.description}
                  icon={item.icon}
                  featured={item.featured}
                  onOpen={() => openEditor(item.view)}
                />
              {/each}
            </div>
          </section>
        {/each}
      </div>
    </main>
  </div>
{/if}

<style>
  .workshop {
    width: 100%;
    max-width: 2400px;
    margin: 0 auto;
  }

  .workshop-shelf {
    display: grid;
    grid-template-columns: clamp(112px, 9vw, 172px) minmax(0, 1fr);
    gap: clamp(18px, 2.2vw, 40px);
    padding: clamp(22px, 2.6vh, 34px) 0;
    border-top: 1px solid var(--glass-border);
  }

  .workshop-shelf:first-child {
    padding-top: 0;
    border-top: 0;
  }

  .workshop-shelf:last-child {
    padding-bottom: 0;
  }

  .workshop-index {
    align-self: start;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 2px;
  }

  .workshop-index-num {
    color: var(--accent-bright);
    font-size: clamp(20px, 1.8vw, 28px);
    font-weight: 300;
    line-height: 1;
    letter-spacing: -0.04em;
    font-variant-numeric: tabular-nums;
  }

  .workshop-index h2 {
    margin: 0;
    color: #fff;
    font-size: clamp(12px, 0.95vw, 14px);
    font-weight: 700;
    line-height: 1.25;
    letter-spacing: -0.01em;
  }

  .workshop-index p {
    margin: 0;
    max-width: 150px;
    color: rgba(255, 255, 255, 0.36);
    font-size: clamp(10px, 0.78vw, 11.5px);
    line-height: 1.45;
  }

  .workshop-tools {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: clamp(8px, 0.8vw, 14px);
    min-width: 0;
  }

  .workshop-tools.characters {
    grid-template-columns: 1.35fr 1fr 1fr;
  }

  .workshop-tools.world {
    grid-template-columns: 1.25fr 1fr;
  }

  .workshop-tools.media {
    grid-template-columns: 1.4fr 1fr 1fr 1fr;
  }

  @media (max-width: 1150px) {
    .workshop-shelf {
      grid-template-columns: clamp(104px, 11vw, 128px) minmax(0, 1fr);
      gap: 20px;
    }

    .workshop-tools.media {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 900px) {
    .workshop-shelf {
      grid-template-columns: 1fr;
      gap: 14px;
      padding: 22px 0;
    }

    .workshop-index {
      flex-direction: row;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 8px 10px;
    }

    .workshop-index-num {
      font-size: 18px;
    }

    .workshop-index p {
      flex-basis: 100%;
      max-width: none;
    }

    .workshop-tools,
    .workshop-tools.characters,
    .workshop-tools.world,
    .workshop-tools.media {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .workshop-tools.characters :global(.workshop-tool.featured) {
      grid-column: span 2;
    }
  }

  @media (max-width: 620px) {
    .workshop-index p {
      display: none;
    }

    .workshop-tools,
    .workshop-tools.characters,
    .workshop-tools.world,
    .workshop-tools.media {
      grid-template-columns: 1fr;
    }

    .workshop-tools.characters :global(.workshop-tool.featured) {
      grid-column: span 1;
    }
  }
</style>
