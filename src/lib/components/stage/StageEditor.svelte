<script lang="ts">
  import { onMount, onDestroy, untrack } from 'svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { stageStore } from '../../stores/stage.svelte';
  import { charactersStore } from '../../stores/characters.svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { resolveAvatarUrl } from '../../utils/avatar';
  import { appLogger } from '../../utils/logger';
  import { genreLabel, timeLabel } from '../../stage/ui/format';
  import { trackerColor, trackerIcon } from '../../stage/ui/tracker-tokens';
  import { tooltip } from '../../utils/tooltip';
  import { isTauri, listBackgroundImages, ambientListTracks } from '../../ipc';
  import type { VisualModelEntry, AmbientTrackInfo } from '../../types/contracts';
  import {
    STAGE_PRESETS,
    localizePresetScene,
    presetTitle,
    presetDescription,
    countTokensHeuristic,
    buildGmPrompt,
    type Beat,
    type LocationMapEntry,
    type DangerClock,
    type QuestItem,
    type InventoryItem,
    type ItemCategory,
    type SoulStageScene,
    type StageGenre,
    type StageRuleset,
    type StageDifficulty,
    type StageModulesConfig,
    type StageResourceDefinition,
    normalizeResourceDefinitions,
  } from '../../stage';
  import SowSelect from '../ui/SowSelect.svelte';
  import { resolveStagePersonaKey } from '../../stage/prompt/sections';
  import { normalizeWorldFacts } from '../../stage/schema/world-facts';
  import SowSpinBox from '../ui/SowSpinBox.svelte';
  import SowModal from '../common/SowModal.svelte';
  import StagePresetModal from './StagePresetModal.svelte';
  import { LLM_PROVIDERS, getProviderMeta } from '../../utils/providers';
  import { sow_toast } from '../../stores/toast.svelte';
  import { auto_grow } from '../../utils/autogrow';
  import { dialogStore } from '../../stores/dialog.svelte';
  import {
    Save, ArrowLeft, MapPin, Image as ImageIcon,
    User, Dices, Check, FileText, BookOpen, Shield, Plus,
    Trash2, Clock, Eye, X, Settings2, Flame, Layers, ListTodo, Compass,
    Sliders, Gauge, HelpCircle, Bot
  } from 'lucide-svelte';
  const STANDARD_GENRES = ['fantasy', 'dark_fantasy', 'cyberpunk', 'scifi', 'mystery', 'horror', 'modern', 'post_apoc'];
  function isStandardGenre(g: string): boolean {
    return STANDARD_GENRES.includes(g);
  }
  const scene = $derived(stageStore.editingScene);
  type EditorTab = 'base' | 'world' | 'party' | 'startState' | 'beats' | 'advanced';
  let activeTab = $state<EditorTab>('base');
  const EDITOR_TABS: { id: EditorTab; label: string; icon: typeof Sliders }[] = $derived([
    { id: 'base', label: i18n.t.stage.tabBase, icon: Sliders },
    { id: 'world', label: i18n.t.stage.tabWorld, icon: MapPin },
    { id: 'party', label: i18n.t.stage.tabParty, icon: User },
    { id: 'startState', label: i18n.t.stage.tabStartState, icon: Shield },
    { id: 'beats', label: i18n.t.stage.tabBeats, icon: ListTodo },
    { id: 'advanced', label: i18n.t.stage.tabAdvanced, icon: Settings2 },
  ]);
  function handleTabListKeys(e: KeyboardEvent) {
    const order = EDITOR_TABS.map((t) => t.id);
    const at = order.indexOf(activeTab);
    let next = -1;
    if (e.key === 'ArrowRight') next = (at + 1) % order.length;
    else if (e.key === 'ArrowLeft') next = (at - 1 + order.length) % order.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = order.length - 1;
    if (next < 0) return;
    e.preventDefault();
    activeTab = order[next];
    queueMicrotask(() => document.getElementById(`editor-tab-${order[next]}`)?.focus());
  }


  let title = $state('');
  let description = $state('');
  let startingBg = $state('assets/backgrounds/tavern_hall.png');
  let startingAmbient = $state('');
  let disableAmbient = $state(false);
  let lockBg = $state(false);
  let soloMode = $state(false);
  let diceRollsEnabled = $state(true);
  let genre = $state<StageGenre>('fantasy');
  let customGenreInput = $state('');
  let ruleset = $state<StageRuleset>('d20');
  let enabledModules = $state<StageModulesConfig>({
    clocks: true,
    quests: true,
    inventory: true,
    dice: true,
    custom_trackers: true,
  });


  let startingLocation = $state('');
  let timeOfDay = $state('Day');
  let gmTone = $state('Epic Fantasy');
  let narratorStyle = $state('Standard evocative present-tense prose');
  let worldContext = $state('');
  let openingNarration = $state('');
  let firstMessage = $state('');
  let originalOpening = '';
  let originalFirstMessage = '';
  let startExtras = $state<Record<string, unknown>>({});
  let locationMap = $state<LocationMapEntry[]>([]);


  let partyCharacters = $state<string[]>([]);
  let partyBriefs = $state<Record<string, string>>({});


  let startHp = $state(20);
  let startMaxHp = $state(20);
  let startGold = $state(50);
  let resourceDefinitions = $state<StageResourceDefinition[]>([]);
  let startClocks = $state<DangerClock[]>([]);
  let startQuests = $state<QuestItem[]>([]);
  let startInventory = $state<InventoryItem[]>([]);
  let startFacts = $state<string[]>([]);
  let newFactInput = $state('');

  function addResourceDefinition() {
    const id = `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    resourceDefinitions = [
      ...resourceDefinitions,
      {
        id,
        name: '',
        value: 100,
        min: 0,
        max: 100,
        initialValue: 100,
        icon: '◈',
        color: '#38bdf8',
      },
    ];
  }

  function removeResourceDefinition(index: number) {
    resourceDefinitions = resourceDefinitions.filter((_, i) => i !== index);
  }


  let beats = $state<Beat[]>([]);
  let selectedLorebooks = $state<string[]>([]);


  let conversationMethod = $state('Local LLM');
  const defaultPersonaKey = $derived(resolveStagePersonaKey(undefined));
  let persona = $state('default');
  let maxActorDepth = $state(3);
  let npcCap = $state(3);
  let difficulty = $state<StageDifficulty>('normal');
  let presetFactions = $state<any[] | undefined>(undefined);
  let presetAbilities = $state<any[] | undefined>(undefined);
  let presetNpcs = $state<any[] | undefined>(undefined);








  let baselineFingerprint = $state('');

  function draftFingerprint(): string {
    return JSON.stringify({
      title, description, startingBg, startingAmbient, disableAmbient, lockBg,
      soloMode, diceRollsEnabled, genre, customGenreInput, ruleset, enabledModules,
      startingLocation, timeOfDay, gmTone, narratorStyle, worldContext,
      openingNarration, firstMessage, locationMap,
      partyCharacters, partyBriefs,
      startHp, startMaxHp, startGold, resourceDefinitions, startClocks,
      startQuests, startInventory, startFacts,
      beats, selectedLorebooks,
      conversationMethod, persona, maxActorDepth, npcCap, difficulty,
      startExtras,
    });
  }

  const isDirty = $derived(baselineFingerprint !== '' && draftFingerprint() !== baselineFingerprint);

  const STAGE_DRAFT_PREFIX = 'sow_stage_editor_draft_v1:';
  let suppressDraftSave = false;

  function draftStorageKey(): string {
    return stageStore.editingSceneId ? `${STAGE_DRAFT_PREFIX}${stageStore.editingSceneId}` : '';
  }
  function snapshotDraft(): Record<string, unknown> {
    return {
      title, description, startingBg, startingAmbient, disableAmbient, lockBg, soloMode, diceRollsEnabled,
      genre, customGenreInput, ruleset, enabledModules, startingLocation, timeOfDay, gmTone, narratorStyle,
      worldContext, openingNarration, firstMessage, locationMap, partyCharacters, partyBriefs,
      startHp, startMaxHp, startGold, resourceDefinitions, startClocks, startQuests, startInventory, startFacts,
      beats, selectedLorebooks, conversationMethod, persona, maxActorDepth, npcCap, difficulty,
      presetFactions, presetAbilities, presetNpcs, startExtras,
    };
  }
  function applyDraft(data: Record<string, any>): void {
    const str = (v: unknown, fb = '') => (typeof v === 'string' ? v : fb);
    title = str(data.title);
    description = str(data.description);
    startingBg = str(data.startingBg, startingBg);
    startingAmbient = str(data.startingAmbient);
    disableAmbient = data.disableAmbient === true;
    lockBg = data.lockBg === true;
    soloMode = data.soloMode === true;
    diceRollsEnabled = data.diceRollsEnabled !== false;
    genre = str(data.genre, genre) as StageGenre;
    customGenreInput = str(data.customGenreInput);
    ruleset = str(data.ruleset, ruleset) as StageRuleset;
    if (data.enabledModules) enabledModules = { ...enabledModules, ...data.enabledModules };
    startingLocation = str(data.startingLocation, startingLocation);
    timeOfDay = str(data.timeOfDay, timeOfDay);
    gmTone = str(data.gmTone, gmTone);
    narratorStyle = str(data.narratorStyle, narratorStyle);
    worldContext = str(data.worldContext);
    openingNarration = str(data.openingNarration);
    firstMessage = str(data.firstMessage);
    if (Array.isArray(data.locationMap)) locationMap = data.locationMap;
    if (Array.isArray(data.partyCharacters)) partyCharacters = data.partyCharacters.filter((x: unknown) => typeof x === 'string');
    if (data.partyBriefs && typeof data.partyBriefs === 'object') partyBriefs = data.partyBriefs;
    startHp = Number(data.startHp) || startHp;
    startMaxHp = Number(data.startMaxHp) || startMaxHp;
    startGold = Number(data.startGold) || startGold;
    if (Array.isArray(data.resourceDefinitions)) resourceDefinitions = data.resourceDefinitions;
    if (Array.isArray(data.startClocks)) startClocks = data.startClocks;
    if (Array.isArray(data.startQuests)) startQuests = data.startQuests;
    if (Array.isArray(data.startInventory)) startInventory = data.startInventory;
    if (Array.isArray(data.startFacts)) startFacts = factsToEditorStrings(data.startFacts);
    if (Array.isArray(data.beats)) beats = data.beats;
    if (Array.isArray(data.selectedLorebooks)) selectedLorebooks = data.selectedLorebooks.filter((x: unknown) => typeof x === 'string');
    conversationMethod = str(data.conversationMethod, conversationMethod);
    persona = str(data.persona, persona);
    maxActorDepth = Math.max(1, Number(data.maxActorDepth) || maxActorDepth);
    npcCap = Math.max(1, Math.min(8, Number(data.npcCap) || npcCap));
    difficulty = str(data.difficulty, difficulty) as any;
    if (Array.isArray(data.presetFactions)) presetFactions = data.presetFactions;
    if (Array.isArray(data.presetAbilities)) presetAbilities = data.presetAbilities;
    if (Array.isArray(data.presetNpcs)) presetNpcs = data.presetNpcs;
    if (data.startExtras && typeof data.startExtras === 'object' && !Array.isArray(data.startExtras)) {
      startExtras = data.startExtras;
    }
  }
  function restoreDraftFromStorage(): boolean {
    const key = draftStorageKey();
    if (!key) return false;
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') {
        applyDraft(data);
        sow_toast(i18n.t.stage.edUnsaved, 'Soul Stage', 'info', 3000);
        return true;
      }
    } catch {}
    return false;
  }
  function saveDraftToStorage(): void {
    const key = draftStorageKey();
    if (!key || suppressDraftSave) return;
    try {
      sessionStorage.setItem(key, JSON.stringify(snapshotDraft()));
    } catch {}
  }
  function clearDraftStorage(): void {
    const key = draftStorageKey();
    if (!key) return;
    try { sessionStorage.removeItem(key); } catch {}
  }
  onDestroy(() => {
    if (isDirty && !suppressDraftSave) saveDraftToStorage();
  });

  function handleBeforeUnload(e: BeforeUnloadEvent) {
    if (!isDirty) return;
    e.preventDefault();
    e.returnValue = '';
  }





  async function handleCancel() {
    if (isDirty) {
      const ok = await dialogStore.confirm(
        i18n.t.stage.edDiscardTitle,
        i18n.t.stage.edDiscardText,
        i18n.t.stage.edDiscardConfirm,
        i18n.t.stage.edDiscardCancel,
        true,
      );
      if (!ok) return;
    }
    suppressDraftSave = true;
    clearDraftStorage();
    stageStore.closeEditor();
  }


  async function confirmRemove(kind: string, name: string, action: () => void) {
    const ok = await dialogStore.confirm(
      i18n.t.stage.edRemoveTitle.replace('{kind}', kind),
      i18n.t.stage.edRemoveText.replace('{name}', name),
      i18n.t.stage.edRemoveConfirm,
      i18n.t.stage.cancel,
      true,
    );
    if (ok) action();
  }


  let showPromptInspector = $state(false);
  let showPresetModal = $state(false);
  let savedSuccess = $state(false);

  const narratorPresets = $derived([
    { short: i18n.t.stage.presetStandard, full: i18n.t.stage.presetStandardFull },
    { short: i18n.t.stage.presetKing, full: i18n.t.stage.presetKingFull },
    { short: i18n.t.stage.presetLovecraft, full: i18n.t.stage.presetLovecraftFull },
    { short: i18n.t.stage.presetHemingway, full: i18n.t.stage.presetHemingwayFull },
    { short: i18n.t.stage.presetTolkien, full: i18n.t.stage.presetTolkienFull },
    { short: i18n.t.stage.presetCyberpunkStyle, full: i18n.t.stage.presetCyberpunkFull },
    { short: i18n.t.stage.presetGothic, full: i18n.t.stage.presetGothicFull },
    { short: i18n.t.stage.presetCozy, full: i18n.t.stage.presetCozyFull },
  ]);

  interface BackgroundItem {
    name: string;
    path: string;
    hasModel?: boolean;
  }






  const BUNDLED_BACKGROUNDS: BackgroundItem[] = [
    { name: 'Tavern Hall', path: 'assets/backgrounds/tavern_hall.png', hasModel: false },
    { name: 'Tavern Entrance', path: 'assets/backgrounds/tavern_entrance_hall.png', hasModel: false },
    { name: 'Tavern Exterior', path: 'assets/backgrounds/tavern_exterior.png', hasModel: false },
    { name: 'Tavern Room', path: 'assets/backgrounds/tavern_room.png', hasModel: false },
    { name: 'Throne Hall', path: 'assets/backgrounds/throne_hall.png', hasModel: false },
    { name: 'Palace Hall', path: 'assets/backgrounds/palace_hall.png', hasModel: false },
    { name: 'Ruins Hall', path: 'assets/backgrounds/ruins_hall.png', hasModel: false },
    { name: 'Mossy Gate', path: 'assets/backgrounds/mossy_gate.png', hasModel: false },
    { name: 'Mountain Pass', path: 'assets/backgrounds/mountain_pass.png', hasModel: false },
    { name: 'Elven Forest', path: 'assets/backgrounds/elven_forest.png', hasModel: false },
    { name: 'Dark Forest', path: 'assets/backgrounds/dark_forest.png', hasModel: false },
    { name: 'Dungeon', path: 'assets/backgrounds/dungeon.png', hasModel: false },
    { name: 'Neon Alley', path: 'assets/backgrounds/neon_alley.png', hasModel: false },
    { name: 'Server Farm', path: 'assets/backgrounds/server_farm.png', hasModel: false },
    { name: 'Rainy Street', path: 'assets/backgrounds/rainy_night_street.png', hasModel: false },
    { name: 'City Square', path: 'assets/backgrounds/city_square.png', hasModel: false },
    { name: 'Cafe', path: 'assets/backgrounds/cafe.png', hasModel: false },
    { name: 'School Class', path: 'assets/backgrounds/school_class.png', hasModel: false },
    { name: 'Old Library', path: 'assets/backgrounds/old_library.png', hasModel: false },
    { name: 'Park Day', path: 'assets/backgrounds/park_day.png', hasModel: false },
    { name: 'Beach', path: 'assets/backgrounds/beach.png', hasModel: false },
    { name: 'Bedroom', path: 'assets/backgrounds/bedroom.jpg', hasModel: false },
    { name: 'Empty Room', path: 'assets/backgrounds/empty_room.jpg', hasModel: false },
    { name: 'Orbital View', path: 'assets/backgrounds/orbital_view.png', hasModel: false },
    { name: 'System Interface', path: 'assets/backgrounds/sow_system_interface.jpg', hasModel: false },
  ];


  function bgLabel(bg: BackgroundItem): string {
    const key = `bg${bg.name.replace(/[^a-zA-Z0-9]/g, '')}` as keyof typeof i18n.t.stage;
    const localized = i18n.t.stage[key];
    return typeof localized === 'string' && localized.length > 0 ? localized : bg.name;
  }

  let rawBgOptions = $state<BackgroundItem[]>([]);
  let ambientTracks = $state<AmbientTrackInfo[]>([]);

  onMount(() => {
    if (isTauri()) {
      listBackgroundImages()
        .then((r) => {
          if (r && r.length > 0) rawBgOptions = r;
        })
        .catch((err) => appLogger.warn('Soul Stage', `background library unavailable: ${String(err?.message || err).slice(0, 160)}`));
      ambientListTracks()
        .then((r) => (ambientTracks = r || []))
        .catch((err) => appLogger.warn('Soul Stage', `ambient library unavailable: ${String(err?.message || err).slice(0, 160)}`));
    }
  });

  const allBackgrounds = $derived.by(() => {
    const list = rawBgOptions.length > 0 ? rawBgOptions : BUNDLED_BACKGROUNDS;
    if (startingBg && !list.some((b) => b.path === startingBg)) {
      const name = startingBg.split('/').pop()?.split('\\').pop()?.replace(/\.[^.]+$/, '') || startingBg;
      return [{ name, path: startingBg }, ...list];
    }
    return list;
  });

  const locationBgOptions = $derived.by(() => {
    return [
      { value: '', label: `— ${i18n.t.stage.edAmbientNone} / ${i18n.t.stage.edBg} —` },
      ...allBackgrounds.map((bg) => ({
        value: bg.path,
        label: bgLabel(bg),
      })),
    ];
  });







  const ambientOptions = $derived.by(() => {
    const list = ambientTracks.map((t) => ({
      value: t.title,
      label: t.title,
    }));
    const known = new Set(list.map((o) => o.value));


    if (startingAmbient && !known.has(startingAmbient)) {
      list.unshift({ value: startingAmbient, label: `${startingAmbient} (${i18n.t.stage.edAmbientMissing})` });
    }
    return [{ value: '', label: `— ${i18n.t.stage.edAmbientNone} —` }, ...list];
  });

  const personaOptions = $derived.by(() => {
    const personas = settingsStore.userData?.personas || {};
    const entries = Object.entries(personas);
    if (entries.length === 0) {
      return [{ value: 'default', label: `${i18n.t.stage.edPersonaDef} (User)` }];
    }
    const opts = entries.map(([id, p]) => ({
      value: id,
      label: p.name ? `${p.name} (${id})` : id,
    }));
    if (persona && !opts.some((o) => o.value === persona)) {
      opts.unshift({ value: persona, label: `${persona} (${i18n.t.stage.catMisc})` });
    }
    return opts;
  });

  const trackerIconOptions = $derived([
    { value: '❤️', label: `❤️ ${i18n.t.stage.iconHeart}` },
    { value: '🛡️', label: `🛡️ ${i18n.t.stage.iconShield}` },
    { value: '💰', label: `💰 ${i18n.t.stage.iconGold}` },
    { value: '🧠', label: `🧠 ${i18n.t.stage.iconBrain}` },
    { value: '🔋', label: `🔋 ${i18n.t.stage.iconBattery}` },
    { value: '⚡', label: `⚡ ${i18n.t.stage.iconZap}` },
    { value: '🔥', label: `🔥 ${i18n.t.stage.iconFlame}` },
    { value: '✨', label: `✨ ${i18n.t.stage.iconSparkles}` },
    { value: '👁️', label: `👁️ ${i18n.t.stage.iconEye}` },
    { value: '🎯', label: `🎯 ${i18n.t.stage.iconCrosshair}` },
    { value: '⭐', label: `⭐ ${i18n.t.stage.iconStar}` },
    { value: '💧', label: `💧 ${i18n.t.stage.iconDroplet}` },
    { value: '☢️', label: `☢️ ${i18n.t.stage.iconRadiation}` },
    { value: '🤝', label: `🤝 ${i18n.t.stage.iconHandshake}` },
    { value: '💀', label: `💀 ${i18n.t.stage.iconSkull}` },
    { value: '💎', label: `💎 ${i18n.t.stage.iconDiamond}` },
    { value: '◈', label: `◈ ${i18n.t.stage.iconDefault}` },
  ]);




  function initializeEditor(scene: SoulStageScene) {
    title = scene.title || '';
    description = scene.description || '';
    startingBg = scene.starting_bg || 'assets/backgrounds/tavern_hall.png';
    startingAmbient = (scene as any).starting_ambient || '';
    disableAmbient = !!(scene as any).disable_ambient;
    lockBg = !!(scene as any).lock_bg;
    soloMode = !!(scene as any).solo_mode;
    diceRollsEnabled = scene.dice_rolls_enabled ?? true;
    const rawGenre = scene.genre || 'fantasy';
    genre = rawGenre as StageGenre;
    customGenreInput = isStandardGenre(rawGenre) ? '' : rawGenre;
    ruleset = scene.ruleset || (scene.dice_rolls_enabled === false ? 'narrative' : 'd20');
    enabledModules = scene.enabled_modules ? { ...scene.enabled_modules } : {
      clocks: true,
      quests: true,
      inventory: true,
      dice: scene.dice_rolls_enabled ?? true,
      custom_trackers: true,
    };
    resourceDefinitions = normalizeResourceDefinitions(scene.resource_definitions) ?? [];

    startingLocation = (scene as any).starting_location || 'The Citadel Gate';
    timeOfDay = (scene as any).time_of_day || 'Day';
    gmTone = (scene as any).gm_tone || 'Epic Fantasy';
    narratorStyle = (scene as any).narrator_style || 'Standard evocative present-tense prose';
    worldContext = (scene as any).world_context || scene.gm_directive || '';
    openingNarration = (scene as any).opening_narration || '';
    firstMessage = (scene as any).first_message || '';
    originalOpening = openingNarration.trim();
    originalFirstMessage = firstMessage.trim();
    locationMap = JSON.parse(JSON.stringify(scene.location_map || []));

    const partyMembers = stageStore.partyOf(scene);
    partyCharacters = partyMembers.map((m) => m.characterId);
    const bMap: Record<string, string> = {};
    for (const m of partyMembers) {
      if (m.brief) bMap[m.characterId] = m.brief;
    }
    partyBriefs = bMap;

    const st = scene.start_state;
    startExtras = extractStartExtras(st);
    startHp = st?.hp ?? 20;
    startMaxHp = st?.maxHp ?? 20;
    startGold = st?.gold ?? 50;
    startClocks = JSON.parse(JSON.stringify(st?.clocks && st.clocks.length > 0 ? st.clocks : scene.clocks || []));
    startQuests = JSON.parse(JSON.stringify(st?.quests && st.quests.length > 0 ? st.quests : scene.quests || []));
    startInventory = JSON.parse(JSON.stringify(st?.inventory || []));
    startFacts = factsToEditorStrings(st?.facts);

    beats = JSON.parse(JSON.stringify(scene.beats || []));
    const storedLore = (scene as any).lorebooks;
    selectedLorebooks = Array.isArray(storedLore) ? [...storedLore] : storedLore ? [storedLore] : [];

    conversationMethod = (scene as any).conversation_method || 'Local LLM';
    persona = (scene as any).persona || defaultPersonaKey;
    maxActorDepth = (scene as any).max_actor_depth ?? 3;
    npcCap = Math.max(1, Math.min(8, Number((scene as any).npc_cap ?? 3) || 3));
    difficulty = (scene as any).difficulty || 'normal';
    const sceneBaseline = draftFingerprint();
    restoreDraftFromStorage();
    baselineFingerprint = sceneBaseline;
  }

  $effect(() => {
    const openToken = stageStore.editorOpenToken;
    if (openToken) untrack(() => {
      if (scene) initializeEditor(scene);
    });
  });

  function toggleCharacter(id: string) {
    if (partyCharacters.includes(id)) {
      partyCharacters = partyCharacters.filter((n) => n !== id);
    } else {
      partyCharacters = [...partyCharacters, id];
    }
  }

  function removePartyCharacter(id: string) {
    partyCharacters = partyCharacters.filter((n) => n !== id);
    if (partyBriefs[id] !== undefined) {
      const next = { ...partyBriefs };
      delete next[id];
      partyBriefs = next;
    }
  }

  function isPartyCharMissing(charId: string): boolean {
    return !charactersStore.characters.some((c) => c.id === charId || c.name === charId);
  }

  function addClock() {
    startClocks = [
      ...startClocks,
      {
        id: `clock_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        segments: 4,
        filled: 0,
        description: '',
        finisher: '',
        is_active: true,
      },
    ];
  }

  function removeClock(index: number) {
    startClocks = startClocks.filter((_, i) => i !== index);
  }

  function addQuest() {
    startQuests = [
      ...startQuests,
      {
        id: `quest_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: '',
        description: '',
        status: 'active',
      },
    ];
  }

  function removeQuest(index: number) {
    startQuests = startQuests.filter((_, i) => i !== index);
  }

  function addInventoryItem() {
    startInventory = [
      ...startInventory,
      {
        id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        category: 'misc',
        quantity: 1,
        description: '',
      },
    ];
  }

  function removeInventoryItem(index: number) {
    startInventory = startInventory.filter((_, i) => i !== index);
  }

  function factsToEditorStrings(raw: unknown): string[] {
    return normalizeWorldFacts(Array.isArray(raw) ? raw : []).map((f) => `${f.key}: ${f.value}`);
  }

  function addFact() {
    const clean = newFactInput.trim();
    if (!clean) return;
    startFacts = [...startFacts, clean];
    newFactInput = '';
  }

  function removeFact(index: number) {
    startFacts = startFacts.filter((_, i) => i !== index);
  }

  function addLocation() {
    locationMap = [
      ...locationMap,
      {
        name: '',
        keys: [],
        description: '',
        bg: '',
        ambient: '',
      },
    ];
  }

  function removeLocation(index: number) {
    locationMap = locationMap.filter((_, i) => i !== index);
  }

  function addBeat() {







    const alreadyActive = beats.some((b) => (b as any).status === 'active');
    beats = [
      ...beats,
      {
        id: `beat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text: '',
        kind: 'discovery',
        status: alreadyActive ? 'pending' : 'active',

        title: '',
        act: 1,
        trigger: '',
        completed: false,
      } as any,
    ];
  }

  function removeBeat(index: number) {
    beats = beats.filter((_, i) => i !== index);
  }

  function extractStartExtras(st: any): Record<string, unknown> {
    const copy = JSON.parse(JSON.stringify(st || {}));
    for (const key of ['hp', 'maxHp', 'gold', 'clocks', 'quests', 'inventory', 'facts', 'customResources']) {
      delete copy[key];
    }
    return copy;
  }

  function loadPresetScene(presetOrScene: any) {
    const presetScene: SoulStageScene = presetOrScene.scene ? localizePresetScene(presetOrScene, i18n.currentLanguage === 'ru') : presetOrScene;


    persona = resolveStagePersonaKey((presetScene as any).persona || persona);
    conversationMethod = presetScene.conversation_method || 'Local LLM';
    title = presetScene.title;
    description = presetScene.description;
    startingBg = presetScene.starting_bg || 'assets/backgrounds/tavern_hall.png';
    gmTone = presetScene.gm_tone || 'Epic Fantasy';
    narratorStyle = presetScene.narrator_style || 'Standard evocative present-tense prose';
    worldContext = presetScene.world_context || presetScene.gm_directive || '';
    startingLocation = presetScene.start_state?.location || presetScene.starting_location || 'The Citadel Gate';
    timeOfDay = presetScene.start_state?.timeOfDay || presetScene.time_of_day || 'Day';
    openingNarration = presetScene.opening_narration || '';
    firstMessage = presetScene.first_message || '';
    const rawG = presetScene.genre || 'fantasy';
    genre = rawG as StageGenre;
    customGenreInput = isStandardGenre(rawG) ? '' : rawG;
    ruleset = presetScene.ruleset || 'd20';
    enabledModules = presetScene.enabled_modules ? { ...presetScene.enabled_modules } : {
      clocks: true,
      quests: true,
      inventory: true,
      dice: true,
      custom_trackers: true,
    };
    locationMap = JSON.parse(JSON.stringify(presetScene.location_map || []));
    beats = JSON.parse(JSON.stringify(presetScene.beats || []));

    const st = presetScene.start_state;
    startExtras = extractStartExtras(st);
    startHp = st?.hp ?? 20;
    startMaxHp = st?.maxHp ?? 20;
    startGold = st?.gold ?? 50;
    startClocks = JSON.parse(JSON.stringify(st?.clocks && st.clocks.length > 0 ? st.clocks : presetScene.clocks || []));
    startQuests = JSON.parse(JSON.stringify(st?.quests && st.quests.length > 0 ? st.quests : presetScene.quests || []));
    startInventory = JSON.parse(JSON.stringify(st?.inventory || []));
    startFacts = factsToEditorStrings(st?.facts);
    const presetTrackers = presetScene.resource_definitions?.length
      ? presetScene.resource_definitions
      : st?.customResources;
    resourceDefinitions = normalizeResourceDefinitions(presetTrackers) ?? [];

    presetFactions = presetScene.factions ? JSON.parse(JSON.stringify(presetScene.factions)) : undefined;
    presetAbilities = presetScene.abilities ? JSON.parse(JSON.stringify(presetScene.abilities)) : undefined;
    presetNpcs = presetScene.npcs ? JSON.parse(JSON.stringify(presetScene.npcs)) : undefined;
    diceRollsEnabled = presetScene.dice_rolls_enabled ?? (presetScene.ruleset !== 'narrative');
    soloMode = presetScene.solo_mode ?? true;
    partyCharacters = presetScene.solo_mode ? [] : (presetScene.party || []).map((m: any) => m.characterId || m);
    partyBriefs = {};
    for (const member of presetScene.party || []) {
      if (member?.characterId && member?.brief) partyBriefs[member.characterId] = member.brief;
    }
    startingAmbient = presetScene.starting_ambient || '';
    disableAmbient = !!presetScene.disable_ambient;
    lockBg = !!presetScene.lock_bg;
    maxActorDepth = presetScene.max_actor_depth || 3;
    npcCap = presetScene.npc_cap || 3;
    difficulty = presetScene.difficulty || 'normal';
    selectedLorebooks = presetScene.lorebooks ? [...presetScene.lorebooks] : [];

    showPresetModal = false;
  }

  async function handlePresetPick(presetOrScene: any) {
    if (isDirty) {
      const ok = await dialogStore.confirm(
        i18n.t.stage.loadPreset,
        i18n.t.stage.presetOverwriteConfirm
      );
      if (!ok) return;
    }
    loadPresetScene(presetOrScene);
  }

  function persistScene() {
    if (!stageStore.editingSceneId) return;

    const party = soloMode
      ? []
      : partyCharacters.map((id) => ({
          characterId: id,
          brief: partyBriefs[id] || undefined,
        }));

    const finalGenre = genre === 'custom' || !isStandardGenre(genre)
      ? (customGenreInput.trim() || 'fantasy')
      : genre;

    stageStore.updateScene(stageStore.editingSceneId, {
      title: title.trim() || i18n.t.stage.untitledScene,
      description: description.trim(),
      starting_bg: startingBg.trim(),
      party,
      gm_directive: worldContext.trim() || 'Act as the tabletop Game Master.',



      dice_rolls_enabled: diceRollsEnabled && ruleset !== 'narrative' && (enabledModules.dice ?? true),
      genre: finalGenre as StageGenre,
      ruleset,
      enabled_modules: enabledModules,
      resource_definitions: resourceDefinitions,
      clocks: startClocks,
      quests: startQuests,
      beats,
      location_map: locationMap,
      factions: presetFactions !== undefined ? presetFactions : (scene?.factions || []),
      abilities: presetAbilities !== undefined ? presetAbilities : (scene?.abilities || []),
      npcs: presetNpcs !== undefined ? presetNpcs : (scene?.npcs || []),
      start_state: {





        ...(scene?.start_state || {}),
        ...startExtras,
        hp: startHp,
        maxHp: startMaxHp,
        gold: startGold,
        clocks: startClocks,
        quests: startQuests,
        inventory: startInventory,
        facts: normalizeWorldFacts(startFacts),
        customResources: resourceDefinitions.map((d) => ({
          id: d.id,
          name: d.name,
          value: d.initialValue ?? d.min ?? 0,
          min: d.min ?? 0,
          max: d.max ?? 100,
          icon: d.icon,
          color: d.color,
        })),
      },
      ...({
        world_context: worldContext.trim(),
        starting_location: startingLocation.trim(),
        time_of_day: timeOfDay,
        gm_tone: gmTone,
        narrator_style: narratorStyle,
        starting_ambient: startingAmbient.trim(),
        lorebooks: [...selectedLorebooks],
        disable_ambient: disableAmbient,
        opening_narration: openingNarration.trim(),


        first_message: firstMessage.trim(),
        solo_mode: soloMode,
        conversation_method: conversationMethod,
        persona,
        max_actor_depth: maxActorDepth,
        npc_cap: npcCap,
        lock_bg: lockBg,
        difficulty,
      } as any),
    });

    suppressDraftSave = true;
    clearDraftStorage();
    savedSuccess = true;

    const live = stageStore.session;
    const hasProgress = live?.sceneId === stageStore.editingSceneId &&
      ((live.turnNumber || 0) > 0 || (live.chatLog?.length || 0) > 0);
    const openingChanged = openingNarration.trim() !== originalOpening ||
      firstMessage.trim() !== originalFirstMessage;
    if (hasProgress && openingChanged) {
      sow_toast(i18n.t.stage.openingChangedRestart, 'Soul Stage', 'info', 5000);
    }

    sow_toast(i18n.t.stage.edSavedToast, 'Soul Stage', 'success', 2200);
    setTimeout(() => {
      savedSuccess = false;
      baselineFingerprint = draftFingerprint();
      stageStore.closeEditor();
    }, 800);
  }










  function validateDraft(): string | null {
    const t = i18n.t.stage;
    if (!title.trim()) return t.edErrTitle;

    for (let i = 0; i < resourceDefinitions.length; i++) {
      const d = resourceDefinitions[i];
      if (!d.name?.trim()) return t.edErrTrackerName.replace('{n}', String(i + 1));
      const min = Number(d.min ?? 0);
      const max = Number(d.max ?? 100);
      if (!Number.isFinite(min) || !Number.isFinite(max)) return t.edErrTrackerRange.replace('{name}', d.name);
      if (min > max) return t.edErrTrackerMinMax.replace('{name}', d.name);
      const initial = Number(d.initialValue ?? d.value ?? min);
      if (!Number.isFinite(initial) || initial < min || initial > max) {
        return t.edErrTrackerRange.replace('{name}', d.name);
      }
    }

    for (let i = 0; i < startClocks.length; i++) {
      if (!startClocks[i].name?.trim()) return t.edErrClockName.replace('{n}', String(i + 1));
      if (startClocks[i].segments < 2) return t.edErrClockSegments.replace('{name}', startClocks[i].name);
    }

    for (let i = 0; i < startQuests.length; i++) {
      if (!startQuests[i].title?.trim()) return t.edErrQuestTitle.replace('{n}', String(i + 1));
    }

    for (let i = 0; i < startInventory.length; i++) {
      if (!startInventory[i].name?.trim()) return t.edErrItemName.replace('{n}', String(i + 1));
    }

    if (startMaxHp < startHp) return t.edErrHpRange;
    return null;
  }

  async function handleSave() {
    if (!stageStore.editingSceneId) return;

    const problem = validateDraft();
    if (problem) {
      sow_toast(problem, 'Soul Stage', 'warning', 4000);
      return;
    }
    try {
      persistScene();
    } catch (e) {
      appLogger.warn('StageEditor', `save failed: ${String((e as Error)?.message || e).slice(0, 200)}`);
      sow_toast(i18n.t.stage.edSaveFailed, 'Soul Stage', 'error', 5000);
    }
  }






  $effect(() => {
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  });


  const previewPromptMessages = $derived.by(() => {
    if (!scene) return [];
    const mockScene: SoulStageScene = {
      ...scene,
      title: title.trim() || i18n.t.stage.untitledScene,
      description: description.trim(),
      starting_location: startingLocation.trim(),
      time_of_day: timeOfDay as any,
      gm_tone: gmTone,
      narrator_style: narratorStyle,
      gm_directive: worldContext.trim(),
      world_context: worldContext.trim(),
      clocks: startClocks,
      quests: startQuests,
      beats,
      location_map: locationMap,
      start_state: {
        hp: startHp,
        maxHp: startMaxHp,
        gold: startGold,
        clocks: startClocks,
        quests: startQuests,
        inventory: startInventory,
        facts: normalizeWorldFacts(startFacts),
      },
    };
    const mockSession = stageStore.session || {
      sceneId: scene.id,
      schema_version: 5,
      turnCounter: 0,
      chatLog: [],
      activeClocks: startClocks,
      activeQuests: startQuests,
      playerHp: startHp,
      playerMaxHp: startMaxHp,
      playerGold: startGold,
      playerInventory: startInventory,
      worldFacts: normalizeWorldFacts(startFacts),
      summary: '',
      actors: {},
      npcs: [],
      worldState: { location: startingLocation, timeOfDay, customVars: {} },
      storyArcs: [],
      ledger: [],
      checkpoints: [],
      diagnostics: [],
      whisperTo: null,
      announce_queue: [],
      pendingChoices: [],
    };




    return buildGmPrompt(mockScene, mockSession as any, i18n.t.stage.promptPreviewSample);
  });

  const previewTokenCount = $derived.by(() => {
    const text = previewPromptMessages.map((m) => m.content).join('\n');
    return countTokensHeuristic(text);
  });
</script>

<div class="h-full flex flex-col text-[var(--text-primary)] overflow-hidden font-sans">
  
  
  <header class="p-4 border-b border-[var(--glass-border)] bg-[var(--surface-glass)] backdrop-blur-md flex items-center justify-between shrink-0 gap-3 flex-wrap">
    <div class="flex items-center gap-3 min-w-0">
      <button
        class="p-2 rounded-xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer shrink-0"
        onclick={handleCancel}
        aria-label={i18n.t.stage.edBack}
        use:tooltip={{ text: i18n.t.stage.edBack, position: 'top' }}
      >
        <ArrowLeft class="w-4 h-4" />
      </button>
      <div class="min-w-0">
        <h1 class="text-lg font-black tracking-tight text-[var(--text-primary)] flex items-center gap-2">
          <Dices class="w-5 h-5 text-[var(--accent)] shrink-0" />
          <span class="truncate">{i18n.t.stage.editorTitle}</span>
          
          {#if isDirty}
            <span class="text-[11px] font-semibold text-[var(--warning)] flex items-center gap-1 shrink-0" aria-live="polite">
              <span class="w-1.5 h-1.5 rounded-full bg-[var(--warning)]" aria-hidden="true"></span>
              {i18n.t.stage.edUnsaved}
            </span>
          {/if}
        </h1>
        <p class="text-xs text-[var(--text-muted)] truncate">{title.trim() || i18n.t.stage.newStoryName}</p>
      </div>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <button
        class="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--glass-border)] bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all flex items-center gap-1.5 cursor-pointer"
        onclick={() => (showPresetModal = true)}
      >
        <Flame class="w-3.5 h-3.5 text-[var(--accent)]" />
        {i18n.t.stage.loadPreset}
      </button>

      <button
        class="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--glass-border)] bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all flex items-center gap-1.5 cursor-pointer"
        onclick={() => (showPromptInspector = true)}
      >
        <Eye class="w-3.5 h-3.5 text-[var(--accent)]" />
        {i18n.t.stage.promptInspector}
      </button>

      <button
        class="px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-[var(--glass-border)] bg-[var(--surface-glass-card)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer"
        onclick={handleCancel}
      >
        {i18n.t.stage.cancel}
      </button>

      <button
        class="px-4 py-1.5 rounded-xl text-xs font-bold bg-[var(--accent)] text-[var(--accent-foreground)] hover:brightness-110 transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
        onclick={handleSave}
      >
        {#if savedSuccess}
          <Check class="w-3.5 h-3.5" /> {i18n.t.stage.edSaved}
        {:else}
          <Save class="w-3.5 h-3.5" /> {i18n.t.stage.edSaveScene}
        {/if}
      </button>
    </div>
  </header>

  
  <div
    role="tablist"
    tabindex="-1"
    class="px-6 pt-3 pb-2 border-b border-[var(--glass-border)] bg-[var(--surface-glass)]/40 flex items-center gap-1.5 overflow-x-auto shrink-0 scrollbar-none no-scrollbar outline-none"
    onkeydown={handleTabListKeys}
  >
    {#each EDITOR_TABS as t}
      {@const TabIcon = t.icon}
      <button
        role="tab"
        type="button"
        id={`editor-tab-${t.id}`}
        aria-selected={activeTab === t.id}
        aria-controls="editor-tabpanel"
        tabindex={activeTab === t.id ? 0 : -1}
        class="px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer {activeTab === t.id ? 'bg-[var(--accent)] text-[var(--accent-foreground)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)]'}"
        onclick={() => (activeTab = t.id)}
      >
        <TabIcon class="w-3.5 h-3.5" />
        <span>{t.label}</span>
        {#if t.id === 'party' && !soloMode}
          <span class="text-[11px] font-mono opacity-70">{partyCharacters.length}</span>
        {/if}
      </button>
    {/each}
  </div>

  
  
  <main
    id="editor-tabpanel"
    aria-labelledby={`editor-tab-${activeTab}`}
    class="flex-1 overflow-y-auto p-6 min-w-0 sow-scroll"
  >
    <div class="max-w-4xl mx-auto w-full space-y-5">
    {#if activeTab === 'base'}
      
      <div class="bg-[var(--surface-glass-card)] rounded-2xl overflow-hidden border border-[var(--glass-border)]">
        <div class="h-44 relative flex items-end overflow-hidden">
          <div class="absolute inset-0 bg-gradient-to-br from-[var(--accent)]/20 via-[var(--bg-secondary)] to-[var(--bg-base)]"></div>
          {#if startingBg.trim()}
            <img
              src={resolveAvatarUrl(startingBg.trim())}
              alt=""
              class="absolute inset-0 w-full h-full object-cover"
              onerror={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
            />
          {/if}
          <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none"></div>
          <div class="relative p-5 min-w-0">
            <p class="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
              {soloMode ? i18n.t.stage.solo : `${i18n.t.stage.party}: ${partyCharacters.length}`}
            </p>
            <h2 class="text-xl font-black text-white leading-tight truncate drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              {title.trim() || i18n.t.stage.newStoryName}
            </h2>
            <p class="text-[11px] text-white/80 truncate mt-1">
              {[startingLocation.trim(), timeLabel(timeOfDay), genreLabel(genre === 'custom' ? customGenreInput : genre)].filter(Boolean).join(' • ')}
            </p>
          </div>
        </div>
      </div>

      <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-4 border border-[var(--glass-border)]">
        <h2 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
          {i18n.t.stage.edIdentity}
        </h2>

        <div>
          <label for="scene-title-input" class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
            <span>{i18n.t.stage.edTitleReq}</span>
            <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttTitle, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
          </label>
          <input
            id="scene-title-input"
            type="text"
            bind:value={title}
            placeholder={i18n.t.stage.edTitlePh}
            class="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0 transition-colors"
          />
        </div>

        <div>
          <label for="scene-desc-input" class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
            <span>{i18n.t.stage.edOverview}</span>
            <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttOverview, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
          </label>
          <textarea
            id="scene-desc-input"
            use:auto_grow={{ min: 72, max: '40vh' }}
            bind:value={description}
            rows="2"
            placeholder={i18n.t.stage.edOverviewPh}
            class="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0 resize-none transition-colors"
          ></textarea>
        </div>

        
        <div class="pt-3 border-t border-[var(--glass-border)]">
          <div class="flex items-center justify-between mb-2.5">
            <label class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase">
              <Bot class="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{i18n.t.stage.sceneProvider}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttProvider, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </label>
            <span class="text-[11px] text-[var(--text-muted)]">{i18n.t.stage.sceneProviderHint}</span>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {#each LLM_PROVIDERS as prov}
              {@const isSelected = conversationMethod === prov.id}
              {@const meta = getProviderMeta(prov.id)}
              <button
                type="button"
                onclick={() => (conversationMethod = prov.id)}
                class="flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer {isSelected
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--text-primary)] shadow-sm'
                  : 'bg-[var(--surface-glass)] border-[var(--glass-border)] hover:border-[var(--accent)]/40 hover:bg-[var(--surface-glass-hover)] text-[var(--text-secondary)]'}"
              >
                <img
                  src={meta.icon}
                  alt={meta.label}
                  class="w-5 h-5 object-contain shrink-0 drop-shadow-sm rounded-md"
                  onerror={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                />
                <span class="min-w-0">
                  <span class="block text-xs font-bold truncate leading-tight">{prov.label}</span>
                </span>
              </button>
            {/each}
          </div>
        </div>

        
        <div>
          <div class="flex items-center justify-between mb-2">
            <span class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase">
              <span>{i18n.t.stage.edBg}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttBg, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </span>
            <span class="text-[11px] font-mono px-2 py-0.5 rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-[var(--accent)] truncate max-w-xs">
              {allBackgrounds.find(b => b.path === startingBg)?.name || startingBg.split('/').pop() || startingBg}
            </span>
          </div>

          <div class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 max-h-56 overflow-y-auto p-2 bg-[var(--surface-glass)] rounded-xl border border-[var(--glass-border)] sow-scroll">
            {#each allBackgrounds as bg}
              {@const bgTitle = bgLabel(bg)}
              <button
                type="button"
                class="group relative aspect-video rounded-lg overflow-hidden border transition-all cursor-pointer {startingBg === bg.path ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40' : 'border-[var(--glass-border)] hover:border-[var(--accent)]/40'}"
                onclick={() => (startingBg = bg.path)}
                aria-label={bgTitle}
                use:tooltip={{ text: bgTitle, position: 'top' }}
              >
                <img src={resolveAvatarUrl(bg.path)} alt={bgTitle} class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                <div class="absolute inset-x-0 bottom-0 p-1 bg-gradient-to-t from-black/90 to-transparent text-[9px] font-semibold text-white/90 truncate text-center">
                  {bgTitle}
                </div>
              </button>
            {/each}
          </div>
        </div>

        
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <div>
            <span class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
              <span>{i18n.t.stage.genreLabel}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttGenre, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </span>
            <SowSelect
              value={isStandardGenre(genre) ? genre : 'custom'}
              options={[
                { value: 'fantasy', label: i18n.t.stage.genreFantasy },
                { value: 'dark_fantasy', label: i18n.t.stage.genreDarkFantasy },
                { value: 'cyberpunk', label: i18n.t.stage.genreCyberpunk },
                { value: 'scifi', label: i18n.t.stage.genreSciFi },
                { value: 'mystery', label: i18n.t.stage.genreMystery },
                { value: 'horror', label: i18n.t.stage.genreHorror },
                { value: 'modern', label: i18n.t.stage.genreModern },
                { value: 'post_apoc', label: i18n.t.stage.genrePostApoc },
                { value: 'custom', label: i18n.t.stage.genreCustom },
              ]}
              onChange={(v) => {
                if (v === 'custom') {
                  if (isStandardGenre(genre)) customGenreInput = '';
                  genre = (customGenreInput.trim() || 'custom') as StageGenre;
                } else {
                  genre = v as StageGenre;
                }
              }}
            />
            {#if genre === 'custom' || !isStandardGenre(genre)}
              <input
                type="text"
                bind:value={customGenreInput}
                oninput={() => { genre = (customGenreInput.trim() || 'custom') as StageGenre; }}
                placeholder={i18n.t.stage.customGenrePh}
                class="mt-2 w-full px-3.5 py-2 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0"
                use:tooltip={{ text: i18n.t.stage.ttCustomGenre, position: 'top' }}
              />
            {/if}
          </div>

          <div>
            <span class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
              <span>{i18n.t.stage.rulesetLabel}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttRuleset, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </span>
            <SowSelect
              value={ruleset}
              options={[
                { value: 'd20', label: i18n.t.stage.rulesetD20 },
                { value: 'narrative', label: i18n.t.stage.rulesetNarrative },
                { value: 'pbta', label: i18n.t.stage.rulesetPbta },
                { value: 'd100', label: i18n.t.stage.rulesetD100 },
              ]}
              onChange={(v) => {
                ruleset = v as StageRuleset;
                diceRollsEnabled = v !== 'narrative';
              }}
            />
          </div>
        </div>

        
        <div class="pt-2">
          <span class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1.5">
            <span>{i18n.t.stage.modulesLabel}</span>
            <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttModules, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
          </span>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] cursor-pointer hover:bg-[var(--surface-glass-hover)] text-xs text-[var(--text-primary)]">
              <input type="checkbox" bind:checked={enabledModules.clocks} class="rounded text-[var(--accent)] focus:ring-0 cursor-pointer" />
              <span>{i18n.t.stage.moduleClocks}</span>
              <span class="ml-auto inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttModuleClocks, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </label>
            <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] cursor-pointer hover:bg-[var(--surface-glass-hover)] text-xs text-[var(--text-primary)]">
              <input type="checkbox" bind:checked={enabledModules.quests} class="rounded text-[var(--accent)] focus:ring-0 cursor-pointer" />
              <span>{i18n.t.stage.moduleQuests}</span>
              <span class="ml-auto inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttModuleQuests, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </label>
            <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] cursor-pointer hover:bg-[var(--surface-glass-hover)] text-xs text-[var(--text-primary)]">
              <input type="checkbox" bind:checked={enabledModules.inventory} class="rounded text-[var(--accent)] focus:ring-0 cursor-pointer" />
              <span>{i18n.t.stage.moduleInventory}</span>
              <span class="ml-auto inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttModuleInventory, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </label>
            <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] cursor-pointer hover:bg-[var(--surface-glass-hover)] text-xs text-[var(--text-primary)]">
              <input type="checkbox" bind:checked={enabledModules.dice} class="rounded text-[var(--accent)] focus:ring-0 cursor-pointer" />
              <span>{i18n.t.stage.moduleDice}</span>
              <span class="ml-auto inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttModuleDice, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </label>
            <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] cursor-pointer hover:bg-[var(--surface-glass-hover)] text-xs text-[var(--text-primary)]">
              <input type="checkbox" bind:checked={enabledModules.custom_trackers} class="rounded text-[var(--accent)] focus:ring-0 cursor-pointer" />
              <span>{i18n.t.stage.moduleCustomTrackers}</span>
              <span class="ml-auto inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttModuleTrackers, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </label>
          </div>
        </div>

        
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <label class="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] cursor-pointer hover:bg-[var(--surface-glass-hover)] transition-colors">
            <input type="checkbox" bind:checked={soloMode} class="mt-0.5 rounded text-[var(--accent)] focus:ring-0 cursor-pointer" />
            <div>
              <div class="flex items-center gap-1">
                <span class="text-xs font-bold text-[var(--text-primary)] block">{i18n.t.stage.edSolo}</span>
                <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttSolo, position: 'top' }}><HelpCircle class="w-3 h-3" /></span>
              </div>
              <span class="text-[10px] text-[var(--text-muted)] leading-tight block mt-0.5">{i18n.t.stage.edSoloHint}</span>
            </div>
          </label>

          <label class="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] {ruleset === 'narrative' ? 'opacity-50' : 'cursor-pointer hover:bg-[var(--surface-glass-hover)]'} transition-colors">
            <input
              type="checkbox"
              bind:checked={diceRollsEnabled}
              disabled={ruleset === 'narrative'}
              class="mt-0.5 rounded text-[var(--accent)] focus:ring-0 cursor-pointer disabled:cursor-not-allowed"
            />
            <div>
              <div class="flex items-center gap-1">
                <span class="text-xs font-bold text-[var(--text-primary)] block">{i18n.t.stage.edDice}</span>
                <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttDice, position: 'top' }}><HelpCircle class="w-3 h-3" /></span>
              </div>
              <span class="text-[10px] text-[var(--text-muted)] leading-tight block mt-0.5">
                {ruleset === 'narrative' ? i18n.t.stage.edDiceNarrativeHint : i18n.t.stage.edDiceHint}
              </span>
            </div>
          </label>
        </div>
      </div>
    {/if}

    {#if activeTab === 'world'}
      <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-4 border border-[var(--glass-border)]">
        <h2 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
          <MapPin class="w-3.5 h-3.5" />
          {i18n.t.stage.edWorld}
        </h2>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="starting-location-input" class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
              <span>{i18n.t.stage.edStartLoc}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttStartLoc, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </label>
            <input
              id="starting-location-input"
              type="text"
              bind:value={startingLocation}
              placeholder={i18n.t.stage.edStartLocPh}
              class="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0"
            />
          </div>

          <div>
            <label for="time-of-day-select" class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
              <span>{i18n.t.stage.edTime}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttTime, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </label>
            <div id="time-of-day-select">
              <SowSelect
                value={timeOfDay}
                options={[
                  { value: 'Morning', label: i18n.t.stage.timeMorning },
                  { value: 'Day', label: i18n.t.stage.timeDay },
                  { value: 'Evening', label: i18n.t.stage.timeDusk },
                  { value: 'Night', label: i18n.t.stage.timeNight },
                ]}
                onChange={(v) => (timeOfDay = v)}
              />
            </div>
          </div>
        </div>

        <div>
          <label for="world-context-textarea" class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
            <span>{i18n.t.stage.edWorldCtx}</span>
            <span class="text-[10px] font-normal text-[var(--text-muted)] normal-case">({i18n.t.stage.edWorldCtxHint})</span>
            <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttWorldCtx, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
          </label>
          <textarea
            id="world-context-textarea"
            use:auto_grow={{ min: 72, max: '40vh' }}
            bind:value={worldContext}
            rows="3"
            placeholder={i18n.t.stage.edWorldCtxPh}
            class="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0 resize-none"
          ></textarea>
        </div>

        
        <div class="pt-2">
          <label for="opening-narration-textarea" class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
            <span>{i18n.t.stage.edOpeningNar}</span>
            <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttOpeningNar, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
          </label>
          <textarea
            id="opening-narration-textarea"
            use:auto_grow={{ min: 72, max: '40vh' }}
            bind:value={openingNarration}
            rows="4"
            placeholder={i18n.t.stage.edOpeningNarPh}
            class="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0 resize-none"
          ></textarea>
        </div>

        <div class="pt-2">
          <label for="first-message-textarea" class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
            <span>{i18n.t.stage.edFirstMsg}</span>
          </label>
          <textarea
            id="first-message-textarea"
            use:auto_grow={{ min: 60, max: '30vh' }}
            bind:value={firstMessage}
            rows="2"
            placeholder={i18n.t.stage.edFirstMsgPh}
            class="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0 resize-none"
          ></textarea>
        </div>

        
        <div class="pt-3 border-t border-[var(--glass-border)] space-y-2">
          <label for="scene-ambient-select" class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase">
            <span>{i18n.t.stage.edAmbient}</span>
            <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttAmbient, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
          </label>
          <div id="scene-ambient-select" class="flex flex-wrap items-center gap-3">
            <SowSelect value={startingAmbient} options={ambientOptions} onChange={(v) => (startingAmbient = v)} />
            <label class="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input type="checkbox" bind:checked={disableAmbient} class="rounded text-[var(--accent)] focus:ring-0 cursor-pointer" />
              {i18n.t.stage.edAmbientOff}
            </label>
          </div>
        </div>

        
        <div class="pt-3 border-t border-[var(--glass-border)] space-y-3">
          <div class="flex items-center justify-between">
            <span class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Compass class="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{i18n.t.stage.locationMap}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttLocationMap, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </span>
            <button
              type="button"
              class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)] transition-all flex items-center gap-1 cursor-pointer"
              onclick={addLocation}
            >
              <Plus class="w-3 h-3" />
              {i18n.t.stage.addLocation}
            </button>
          </div>

          {#if locationMap.length === 0}
            <p class="text-xs text-[var(--text-muted)] italic">{i18n.t.stage.emptyLocations}</p>
          {:else}
            <div class="space-y-2.5">
              {#each locationMap as loc, idx}
                <div class="p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 relative group">
                  <button
                    type="button"
                    class="absolute top-2.5 right-2.5 p-1 rounded-lg text-[var(--danger)] hover:bg-[var(--danger)]/15 transition-colors cursor-pointer"
                    aria-label={i18n.t.stage.removeLocation.replace('{name}', loc.name || `#${idx + 1}`)}
                    title={i18n.t.stage.removeLocation.replace('{name}', loc.name || `#${idx + 1}`)}
                    onclick={() => confirmRemove(i18n.t.stage.edKindLocation, loc.name || `#${idx + 1}`, () => removeLocation(idx))}
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pr-8">
                    <input
                      type="text"
                      bind:value={loc.name}
                      placeholder={i18n.t.stage.locationNamePh}
                      class="px-3 py-1.5 rounded-lg bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0"
                    />
                    <SowSelect
                      value={loc.bg || ''}
                      options={locationBgOptions}
                      onChange={(v) => (loc.bg = v)}
                    />
                    <SowSelect
                      value={loc.ambient || ''}
                      options={ambientOptions}
                      onChange={(v) => (loc.ambient = v)}
                    />
                  </div>
                  <input
                    type="text"
                    bind:value={loc.description}
                    placeholder={i18n.t.stage.locationDescPh}
                    class="w-full px-3 py-1.5 rounded-lg bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0"
                  />
                </div>
              {/each}
            </div>
          {/if}
        </div>
      </div>
    {/if}

    {#if activeTab === 'party'}
      <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-4 border border-[var(--glass-border)]">
        <h2 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
          <User class="w-3.5 h-3.5" />
          <span>{i18n.t.stage.edPartyT}</span>
          <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttPartyRoster, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
        </h2>

        {#if soloMode}
          <div class="p-4 rounded-xl bg-[var(--warning)]/10 border border-[var(--warning)]/30 text-[var(--warning)] text-xs">
            {i18n.t.stage.edSoloActive}
          </div>
        {:else}
          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
            {#each charactersStore.characters as char}
              {@const selected = partyCharacters.includes(char.id)}
              <button
                type="button"
                class="p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer {selected ? 'bg-[var(--accent)]/15 border-[var(--accent)] ring-1 ring-[var(--accent)]/30' : 'bg-[var(--surface-glass)] border-[var(--glass-border)] hover:border-[var(--accent)]/40 hover:bg-[var(--surface-glass-hover)]'}"
                onclick={() => toggleCharacter(char.id)}
              >
                <img
                  src={resolveAvatarUrl(char.avatar)}
                  alt={char.name}
                  class="w-9 h-9 rounded-full object-cover shrink-0 border border-[var(--glass-border)]"
                />
                <div class="min-w-0 flex-1">
                  <span class="text-xs font-bold text-[var(--text-primary)] block truncate">{char.name}</span>
                  <span class="text-[10px] text-[var(--text-muted)] block truncate">{char.tagline || char.provider || ''}</span>
                </div>
                {#if selected}
                  <Check class="w-4 h-4 text-[var(--accent)] shrink-0" />
                {/if}
              </button>
            {/each}
          </div>

          
          {#if partyCharacters.length > 0}
            <div class="pt-4 border-t border-[var(--glass-border)] space-y-3">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] block">
                  {i18n.t.stage.party} ({partyCharacters.length})
                </span>
                <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttPartyBrief, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
              </div>
              <div class="space-y-2">
                {#each partyCharacters as charId}
                  {@const char = charactersStore.characters.find((c) => c.id === charId || c.name === charId)}
                  {@const missing = !char}
                  <div class="p-3 rounded-xl bg-[var(--surface-glass)] border {missing ? 'border-[var(--danger)]/50' : 'border-[var(--glass-border)]'} flex items-center gap-3">
                    <img
                      src={resolveAvatarUrl(char?.avatar)}
                      alt={char?.name || charId}
                      class="w-8 h-8 rounded-full object-cover shrink-0 border border-[var(--glass-border)]"
                    />
                    <div class="w-36 shrink-0">
                      <span class="text-xs font-bold text-[var(--text-primary)] block truncate">{char?.name || charId}</span>
                      {#if missing}
                        <span class="text-[10px] font-semibold text-[var(--danger)] block truncate">{i18n.t.stage.deletedFromLibrary}</span>
                      {/if}
                    </div>
                    <input
                      type="text"
                      bind:value={partyBriefs[charId]}
                      disabled={missing}
                      placeholder={i18n.t.stage.edPartyBriefPh}
                      class="flex-1 px-3 py-1.5 rounded-lg bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0 disabled:opacity-50"
                    />
                    <button
                      type="button"
                      class="p-2 rounded-lg hover:bg-[var(--danger)]/15 text-[var(--text-muted)] hover:text-[var(--danger)] transition-colors cursor-pointer shrink-0"
                      onclick={() => removePartyCharacter(charId)}
                      aria-label={(missing ? i18n.t.stage.removeDeletedAria : i18n.t.stage.removeAria).replace('{name}', missing ? charId : (char?.name || charId))}
                      use:tooltip={{ text: missing ? i18n.t.stage.removeDeletedTooltip : i18n.t.stage.removeTooltip, position: 'top' }}
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                {/each}
              </div>
            </div>
          {/if}
        {/if}
      </div>
    {/if}

    {#if activeTab === 'startState'}
      <div class="space-y-5">
        
        <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-4 border border-[var(--glass-border)]">
          <h2 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <Shield class="w-3.5 h-3.5" />
            <span>{i18n.t.stage.tabStartState}</span>
            <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttVitals, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
          </h2>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <span class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
                <span>{i18n.t.stage.hpLabel}</span>
                <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttHp, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
              </span>
              <SowSpinBox bind:value={startHp} min={1} max={999} ariaLabel={i18n.t.stage.startHpLabel} />
            </div>

            <div>
              <span class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
                <span>{i18n.t.stage.maxHpLabel}</span>
                <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttMaxHp, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
              </span>
              <SowSpinBox bind:value={startMaxHp} min={1} max={999} ariaLabel={i18n.t.stage.startMaxHpLabel} />
            </div>

            <div>
              <span class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
                <span>{i18n.t.stage.goldLabel}</span>
                <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttGold, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
              </span>
              <SowSpinBox bind:value={startGold} min={0} max={999999} ariaLabel={i18n.t.stage.startGoldLabel} />
            </div>
          </div>
        </div>

        
        <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-3 border border-[var(--glass-border)]">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
              <Gauge class="w-3.5 h-3.5" />
              <span>{i18n.t.stage.trackersTitle}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttTrackers, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </h3>
            <button
              type="button"
              class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)] transition-all flex items-center gap-1 cursor-pointer"
              onclick={addResourceDefinition}
            >
              <Plus class="w-3 h-3" />
              {i18n.t.stage.addTracker}
            </button>
          </div>

          {#if resourceDefinitions.length === 0}
            <p class="text-xs text-[var(--text-muted)] italic">{i18n.t.stage.noTrackers}</p>
          {:else}
            <div class="space-y-3">
              {#each resourceDefinitions as tracker, idx}
                <div class="p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 relative">
                  <button
                    type="button"
                    class="absolute top-3 right-3 p-1 rounded-lg text-[var(--danger)] hover:bg-[var(--danger)]/15 transition-colors cursor-pointer"
                    aria-label={i18n.t.stage.removeTracker.replace('{name}', tracker.name || `#${idx + 1}`)}
                    title={i18n.t.stage.removeTracker.replace('{name}', tracker.name || `#${idx + 1}`)}
                    onclick={() => confirmRemove(i18n.t.stage.edKindTracker, tracker.name || `${idx + 1}`, () => removeResourceDefinition(idx))}
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>

                  <div class="grid grid-cols-1 sm:grid-cols-4 gap-2 pr-8">
                    <label class="sm:col-span-2 block">
                      <span class="block text-[10px] font-bold text-[var(--text-muted)] uppercase mb-0.5">{i18n.t.stage.trackerName}</span>
                      <input
                        type="text"
                        bind:value={tracker.name}
                        placeholder={i18n.t.stage.trackerNamePh}
                        class="w-full px-3 py-1.5 rounded-lg bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0"
                      />
                    </label>
                    <label class="block">
                      <span class="block text-[10px] font-bold text-[var(--text-muted)] uppercase mb-0.5">{i18n.t.stage.trackerIcon}</span>
                      <SowSelect
                        value={trackerIcon(tracker.icon)}
                        options={trackerIconOptions}
                        onChange={(v) => (tracker.icon = v)}
                      />
                    </label>
                    <label class="block">
                      <span class="block text-[10px] font-bold text-[var(--text-muted)] uppercase mb-0.5">{i18n.t.stage.trackerColor}</span>
                      <input
                        type="text"
                        value={trackerColor(tracker.color) || ''}
                        oninput={(e) => (tracker.color = e.currentTarget.value)}
                        placeholder={i18n.t.stage.trackerColorPh}
                        class="w-full px-3 py-1.5 rounded-lg bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-xs font-mono text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0"
                      />
                    </label>
                  </div>

                  <div class="grid grid-cols-3 gap-2">
                    <div>
                      <span class="block text-[10px] font-bold text-[var(--text-muted)] uppercase mb-0.5">{i18n.t.stage.trackerInitial}</span>
                      <SowSpinBox bind:value={tracker.initialValue} min={0} max={999999} ariaLabel={i18n.t.stage.trackerValueLabel} />
                    </div>
                    <div>
                      <span class="block text-[10px] font-bold text-[var(--text-muted)] uppercase mb-0.5">{i18n.t.stage.trackerMin}</span>
                      <SowSpinBox bind:value={tracker.min} min={0} max={999999} ariaLabel={i18n.t.stage.trackerMinLabel} />
                    </div>
                    <div>
                      <span class="block text-[10px] font-bold text-[var(--text-muted)] uppercase mb-0.5">{i18n.t.stage.trackerMax}</span>
                      <SowSpinBox bind:value={tracker.max} min={1} max={999999} ariaLabel={i18n.t.stage.trackerMaxLabel} />
                    </div>
                  </div>
                </div>
              {/each}
            </div>
          {/if}
        </div>

        
        <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-3 border border-[var(--glass-border)]">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--warning)] flex items-center gap-1.5">
              <Clock class="w-3.5 h-3.5" />
              <span>{i18n.t.stage.initialClocks}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttClocks, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </h3>
            <button
              type="button"
              class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)] transition-all flex items-center gap-1 cursor-pointer"
              onclick={addClock}
            >
              <Plus class="w-3 h-3" />
              {i18n.t.stage.add}
            </button>
          </div>

          {#if startClocks.length === 0}
            <p class="text-xs text-[var(--text-muted)] italic">{i18n.t.stage.noActiveClocks}</p>
          {:else}
            <div class="space-y-3">
              {#each startClocks as clock, idx}
                <div class="p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 relative">
                  <button
                    type="button"
                    class="absolute top-3 right-3 p-1 rounded-lg text-[var(--danger)] hover:bg-[var(--danger)]/15 transition-colors cursor-pointer"
                    aria-label={i18n.t.stage.removeClock.replace('{name}', clock.name || `#${idx + 1}`)}
                    title={i18n.t.stage.removeClock.replace('{name}', clock.name || `#${idx + 1}`)}
                    onclick={() => confirmRemove(i18n.t.stage.edKindClock, clock.name || `${idx + 1}`, () => removeClock(idx))}
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pr-8">
                    <div class="sm:col-span-2">
                      <input
                        type="text"
                        bind:value={clock.name}
                        placeholder={i18n.t.stage.clockNamePh}
                        class="w-full px-3 py-1.5 rounded-lg bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0"
                      />
                    </div>
                    <div>
                      <SowSpinBox bind:value={clock.segments} min={2} max={20} ariaLabel={i18n.t.stage.clockSegmentsLabel} />
                    </div>
                  </div>
                  <input
                    type="text"
                    bind:value={clock.finisher}
                    placeholder={i18n.t.stage.clockFinisherPh}
                    class="w-full px-3 py-1.5 rounded-lg bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0 text-[var(--warning)]"
                  />
                </div>
              {/each}
            </div>
          {/if}
        </div>

        
        <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-3 border border-[var(--glass-border)]">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--success)] flex items-center gap-1.5">
              <BookOpen class="w-3.5 h-3.5" />
              <span>{i18n.t.stage.initialQuests}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttQuests, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </h3>
            <button
              type="button"
              class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)] transition-all flex items-center gap-1 cursor-pointer"
              onclick={addQuest}
            >
              <Plus class="w-3 h-3" />
              {i18n.t.stage.add}
            </button>
          </div>

          {#if startQuests.length === 0}
            <p class="text-xs text-[var(--text-muted)] italic">{i18n.t.stage.noActiveQuests}</p>
          {:else}
            <div class="space-y-2.5">
              {#each startQuests as quest, idx}
                <div class="p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 relative">
                  <button
                    type="button"
                    class="absolute top-3 right-3 p-1 rounded-lg text-[var(--danger)] hover:bg-[var(--danger)]/15 transition-colors cursor-pointer"
                    aria-label={i18n.t.stage.removeQuest.replace('{name}', quest.title || `#${idx + 1}`)}
                    title={i18n.t.stage.removeQuest.replace('{name}', quest.title || `#${idx + 1}`)}
                    onclick={() => confirmRemove(i18n.t.stage.edKindQuest, quest.title || `${idx + 1}`, () => removeQuest(idx))}
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="text"
                    bind:value={quest.title}
                    placeholder={i18n.t.stage.questTitlePh}
                    class="w-full px-3 py-1.5 rounded-lg bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0 pr-8"
                  />
                  <input
                    type="text"
                    bind:value={quest.description}
                    placeholder={i18n.t.stage.questDescPh}
                    class="w-full px-3 py-1.5 rounded-lg bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0"
                  />
                </div>
              {/each}
            </div>
          {/if}
        </div>

        
        <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-3 border border-[var(--glass-border)]">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
              <Layers class="w-3.5 h-3.5" />
              <span>{i18n.t.stage.initialInventory}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttInventory, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </h3>
            <button
              type="button"
              class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)] transition-all flex items-center gap-1 cursor-pointer"
              onclick={addInventoryItem}
            >
              <Plus class="w-3 h-3" />
              {i18n.t.stage.add}
            </button>
          </div>

          {#if startInventory.length === 0}
            <p class="text-xs text-[var(--text-muted)] italic">{i18n.t.stage.emptyInventory}</p>
          {:else}
            <div class="space-y-2">
              {#each startInventory as item, idx}
                <div class="p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] grid grid-cols-1 sm:grid-cols-4 gap-2 items-center relative">
                  <input
                    type="text"
                    bind:value={item.name}
                    placeholder={i18n.t.stage.itemNamePlaceholder}
                    class="sm:col-span-2 px-3 py-1.5 rounded-lg bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0"
                  />
                  <SowSelect
                    value={item.category || 'misc'}
                    options={[





                      { value: 'weapon', label: i18n.t.stage.catWeapon },
                      { value: 'armor', label: i18n.t.stage.catArmor },
                      { value: 'consumable', label: i18n.t.stage.catConsumable },
                      { value: 'tool', label: i18n.t.stage.catTool },
                      { value: 'key', label: i18n.t.stage.catKey },
                      { value: 'treasure', label: i18n.t.stage.catTreasure },
                      { value: 'quest', label: i18n.t.stage.catQuest },
                      { value: 'misc', label: i18n.t.stage.catMisc },
                    ]}
                    onChange={(v) => (item.category = v as ItemCategory)}
                  />
                  <div class="flex items-center gap-2">
                    <SowSpinBox bind:value={item.quantity} min={1} max={99} ariaLabel={i18n.t.stage.quantity} />
                    <button
                      type="button"
                      class="p-1.5 rounded-lg text-[var(--danger)] hover:bg-[var(--danger)]/15 transition-colors cursor-pointer"
                      aria-label={i18n.t.stage.removeItem.replace('{name}', item.name || `#${idx + 1}`)}
                      title={i18n.t.stage.removeItem.replace('{name}', item.name || `#${idx + 1}`)}
                      onclick={() => confirmRemove(i18n.t.stage.edKindItem, item.name || `${idx + 1}`, () => removeInventoryItem(idx))}
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              {/each}
            </div>
          {/if}
        </div>

        
        <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-3 border border-[var(--glass-border)]">
          <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <FileText class="w-3.5 h-3.5" />
            <span>{i18n.t.stage.initialFacts}</span>
            <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttFacts, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
          </h3>

          <div class="flex gap-2">
            <input
              type="text"
              bind:value={newFactInput}
              onkeydown={(e) => { if (e.key === 'Enter') addFact(); }}
              placeholder={i18n.t.stage.factPh}
              class="flex-1 px-3 py-1.5 rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0"
            />
            <button
              type="button"
              class="px-3 py-1.5 rounded-lg text-xs font-bold bg-[var(--accent)] text-[var(--accent-foreground)] hover:brightness-110 transition-all cursor-pointer"
              onclick={addFact}
            >
              {i18n.t.stage.addFact}
            </button>
          </div>

          {#if startFacts.length > 0}
            <div class="space-y-1.5 pt-1">
              {#each startFacts as fact, idx}
                <div class="flex items-center justify-between p-2 rounded-lg bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)]">
                  <span class="truncate flex-1 pr-2">{fact}</span>
                  <button
                    type="button"
                    class="text-[var(--danger)] hover:bg-[var(--danger)]/15 p-1 rounded transition-colors cursor-pointer"
                    aria-label={i18n.t.stage.removeFact.replace('{name}', fact)}
                    title={i18n.t.stage.removeFact.replace('{name}', fact)}
                      onclick={() => confirmRemove(i18n.t.stage.edKindFact, fact, () => removeFact(idx))}
                  >
                    <Trash2 class="w-3 h-3" />
                  </button>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      </div>
    {/if}

    {#if activeTab === 'beats'}
      <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-4 border border-[var(--glass-border)]">
        <div class="flex items-center justify-between">
          <h2 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <ListTodo class="w-3.5 h-3.5" />
            <span>{i18n.t.stage.storyBeats}</span>
            <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttBeats, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
          </h2>
          <button
            type="button"
            class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[var(--surface-glass)] hover:bg-[var(--surface-glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)] transition-all flex items-center gap-1 cursor-pointer"
            onclick={addBeat}
          >
            <Plus class="w-3 h-3" />
            {i18n.t.stage.addBeat}
          </button>
        </div>

        {#if beats.length === 0}
          <p class="text-xs text-[var(--text-muted)] italic">{i18n.t.stage.emptyBeats}</p>
        {:else}
          <div class="space-y-2.5">
            {#each beats as beat, idx}
              <div class="p-3.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] space-y-2 relative">
                <button
                  type="button"
                  class="absolute top-3 right-3 p-1 rounded-lg text-[var(--danger)] hover:bg-[var(--danger)]/15 transition-colors cursor-pointer"
                  aria-label={i18n.t.stage.removeBeat.replace('{name}', beat.text || beat.title || `#${idx + 1}`)}
                  title={i18n.t.stage.removeBeat.replace('{name}', beat.text || beat.title || `#${idx + 1}`)}
                  onclick={() => confirmRemove(i18n.t.stage.edKindBeat, beat.text || beat.title || `${idx + 1}`, () => removeBeat(idx))}
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
                <div class="grid grid-cols-1 sm:grid-cols-4 gap-2 pr-8">
                  <div class="sm:col-span-3">
                    <input
                      type="text"
                      bind:value={beat.text}
                      placeholder={i18n.t.stage.beatTitlePh}
                      class="w-full px-3 py-1.5 rounded-lg bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0"
                    />
                  </div>
                  <div>
                    <SowSelect
                      value={beat.status || 'pending'}
                      onchange={(v: string) => (beat.status = v as any)}
                      options={[
                        { value: 'pending', label: i18n.t.stage.beatStatusPending },
                        { value: 'active', label: i18n.t.stage.beatStatusActive },
                        { value: 'done', label: i18n.t.stage.beatStatusDone },
                        { value: 'skipped', label: i18n.t.stage.beatStatusSkipped },
                      ]}
                    />
                  </div>
                </div>
                <input
                  type="text"
                  bind:value={beat.trigger}
                  placeholder={i18n.t.stage.beatTriggerPh}
                  class="w-full px-3 py-1.5 rounded-lg bg-[var(--surface-glass-card)] border border-[var(--glass-border)] text-xs focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0 text-[var(--text-muted)]"
                />
              </div>
            {/each}
          </div>
        {/if}

        
        <div class="pt-4 border-t border-[var(--glass-border)] space-y-2">
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] block">
              {i18n.t.stage.edLorebooks}
            </span>
            <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttLorebooks, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
          </div>
          {#if Object.keys(settingsStore.userData?.lorebooks || {}).length === 0}
            <p class="text-xs text-[var(--text-muted)] italic">{i18n.t.stage.edNoLorebooks}</p>
          {:else}
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {#each Object.entries(settingsStore.userData?.lorebooks || {}) as [lbKey, lb]}
                {@const key = lb.id || lbKey}
                {@const sel = selectedLorebooks.includes(key)}
                <button
                  type="button"
                  class="p-2 rounded-xl border text-left text-xs transition-all cursor-pointer {sel ? 'bg-[var(--accent)]/15 border-[var(--accent)] text-[var(--accent)]' : 'bg-[var(--surface-glass)] border-[var(--glass-border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)]'}"
                  onclick={() => {
                    if (sel) selectedLorebooks = selectedLorebooks.filter((id) => id !== key);
                    else selectedLorebooks = [...selectedLorebooks, key];
                  }}
                >
                  <span class="font-bold block truncate">{lb.name || lb.title || key}</span>
                </button>
              {/each}
            </div>
          {/if}
        </div>
      </div>
    {/if}

    {#if activeTab === 'advanced'}
      <div class="bg-[var(--surface-glass-card)] rounded-2xl p-5 space-y-4 border border-[var(--glass-border)]">
        <h2 class="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
          <Settings2 class="w-3.5 h-3.5" />
          {i18n.t.stage.tabAdvanced}
        </h2>

        
        <div>
          <label class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
            <span>{i18n.t.stage.edNarrator}</span>
            <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttNarrator, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
          </label>
          <div class="flex flex-wrap gap-1.5 mb-2">
            {#each narratorPresets as p}
              <button
                type="button"
                class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer {narratorStyle === p.full ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-[var(--accent)]' : 'bg-[var(--surface-glass)] text-[var(--text-muted)] border-[var(--glass-border)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-glass-hover)]'}"
                onclick={() => (narratorStyle = p.full)}
              >
                {p.short}
              </button>
            {/each}
          </div>
          <input
            type="text"
            bind:value={narratorStyle}
            placeholder={i18n.t.stage.edNarratorPh}
            class="w-full px-3.5 py-2 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40 focus-visible:ring-offset-0"
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <span class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
              <span>{i18n.t.stage.edTone}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttTone, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </span>
            <SowSelect
              value={gmTone}
              options={[
                { value: 'Epic Fantasy', label: i18n.t.stage.toneEpic },
                { value: 'Dark Fantasy', label: i18n.t.stage.toneDark },
                { value: 'Cyberpunk Noir', label: i18n.t.stage.toneNoir },
                { value: 'Cozy Slice-of-Life', label: i18n.t.stage.toneSlice },
                { value: 'Sci-Fi Space Opera', label: i18n.t.stage.toneScifi },
              ]}
              onChange={(v) => (gmTone = v)}
            />
          </div>

          <div>
            <span class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
              <span>{i18n.t.stage.npcLimit}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttNpcCap, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </span>
            <SowSpinBox bind:value={npcCap} min={1} max={8} ariaLabel={i18n.t.stage.npcCapLabel} />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <span class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
              <span>{i18n.t.stage.edMaxDepth}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttMaxDepth, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </span>
            
            <SowSpinBox bind:value={maxActorDepth} min={1} max={6} ariaLabel={i18n.t.stage.actorDepthLabel} />
          </div>

          <div>
            
            <span class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
              <span>{i18n.t.stage.edDifficulty}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.edDifficultyHint, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </span>
            <SowSelect
              value={difficulty}
              options={[
                { value: 'easy', label: i18n.t.stage.diffEasyLabel },
                { value: 'normal', label: i18n.t.stage.diffNormalLabel },
                { value: 'hard', label: i18n.t.stage.diffHardLabel },
              ]}
              onChange={(v) => (difficulty = v as StageDifficulty)}
            />
          </div>

          <div>
            <span class="flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] uppercase mb-1">
              <span>{i18n.t.stage.edPersona}</span>
              <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttPersona, position: 'top' }}><HelpCircle class="w-3.5 h-3.5" /></span>
            </span>
            <SowSelect
              value={persona}
              options={personaOptions}
              onChange={(v) => (persona = v)}
            />
          </div>
        </div>

        <div class="pt-3 border-t border-[var(--glass-border)]">
          <label class="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--surface-glass)] border border-[var(--glass-border)] cursor-pointer hover:bg-[var(--surface-glass-hover)] transition-colors">
            <input type="checkbox" bind:checked={lockBg} class="mt-0.5 rounded text-[var(--accent)] focus:ring-0 cursor-pointer" />
            <div>
              <div class="flex items-center gap-1">
                <span class="text-xs font-bold text-[var(--text-primary)] block">{i18n.t.stage.fixBg}</span>
                <span class="inline-flex items-center text-[var(--text-muted)]/70 hover:text-[var(--text-primary)] transition-colors cursor-help" use:tooltip={{ text: i18n.t.stage.ttLockBg, position: 'top' }}><HelpCircle class="w-3 h-3" /></span>
              </div>
              <span class="text-[10px] text-[var(--text-muted)] leading-tight block mt-0.5">{i18n.t.stage.fixBgHint}</span>
            </div>
          </label>
        </div>
      </div>
    {/if}
    </div>
  </main>
</div>


{#if showPromptInspector}
  
  <SowModal title={i18n.t.stage.promptInspector} maxWidth="max-w-3xl" onclose={() => (showPromptInspector = false)}>
    <div class="space-y-3 font-mono text-xs text-[var(--text-secondary)]">
      {#each previewPromptMessages as msg}
        <div class="p-3 rounded-xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)]">
          <div class="flex items-center justify-between gap-2 mb-1">
            <span class="text-[11px] font-bold text-[var(--accent)]">{msg.role}</span>
            
            <span class="text-[11px] font-mono text-[var(--text-muted)]" title={i18n.t.common.approxHint}>
              {i18n.t.stage.tokensUnit.replace('{count}', String(countTokensHeuristic(msg.content)))}
            </span>
          </div>
          <pre class="whitespace-pre-wrap font-sans text-xs text-[var(--text-primary)] leading-relaxed">{msg.content}</pre>
        </div>
      {/each}
    </div>
  </SowModal>
{/if}


{#if showPresetModal}
  <StagePresetModal
    onpick={(scene) => {
      showPresetModal = false;
      handlePresetPick(scene);
    }}
    onclose={() => (showPresetModal = false)}
  />
{/if}
