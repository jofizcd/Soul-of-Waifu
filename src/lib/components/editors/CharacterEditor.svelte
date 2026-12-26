<script lang="ts">
  import { promptText } from "../../i18n/prompt-system";
  import { onMount, tick } from 'svelte';
  import { settingsStore } from '../../stores/settings.svelte';
  import { charactersStore, getMirrorShard } from '../../stores/characters.svelte';
  import { chatStore } from '../../stores/chat.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { tokenStore } from '../../stores/tokens.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { TRUTHY_WORDS } from '../../i18n/lexicon';
  import { FOLDER_ALL, isAllFolder } from '../../i18n/chat-folders';
  import { getCharacterShard, isTauri, importCardFile, listSowLiveModels, listVrmModels, listEmotionImageFolders, getInstallRootDir, makePortableStoredPath, resolveStoredPathAsync } from '../../ipc';
  import type { VisualModelEntry } from '../../types/contracts';
  import { resolveAvatarUrl, resolveAvatarForSave } from '../../utils/avatar';
  import { pickFile } from '../../utils/fileDialog';
  import { readFileDataUrlFromPath, MAX_IMAGE_FILE_BYTES } from '../../utils/file-content';
  import { saveExportedBlob, saveExportedText } from '../../utils/saveExport';
  import { tooltip } from '../../utils/tooltip';
  import { parsePngChunks, embedCardIntoPng } from '../../cards';
  import { extractCharacterBooks, importCharacterBooksWithConfirm, buildCharacterBookFromLorebooks } from '../../card-lorebook';
  import { getProviderMeta } from '../../utils/providers';
  import { splitTags, mergeTags, type WizardCard } from '../../utils/character-wizard';
  import SowSelect from '../ui/SowSelect.svelte';
  import SowSpinBox from '../ui/SowSpinBox.svelte';
  import EditorNavItem from '../ui/EditorNavItem.svelte';
  import { applyMacros } from '../../utils/prompt-engine';
  import { slugifyName, uniqueSlug, normalizeOwner, isValidVariableName } from '../../utils/variable-utils';
  import { VARIABLE_ICONS, variableIconById } from '../../utils/variable-icons';
  import {
    User,
    Smile,
    MessagesSquare,
    Sliders,
    Database,
    ScrollText,
    ArrowLeft,
    Upload,
    Download,
    RotateCcw,
    Save,
    Check,
    Plus,
    Trash2,
    Eye,
    X,
    Copy,
    Image as ImageIcon,
    Bot,
    ChevronRight,
    AlertCircle,
    FileCode,
    Settings,
    SlidersHorizontal,
    Compass,
    Tag,
    ChevronDown,
    Folder,
  } from 'lucide-svelte';
  interface Props {
    onBack?: () => void;
    initialName?: string | null;
  }
  let { onBack, initialName = null }: Props = $props();
  const tChar = $derived(i18n.t.editorCharacter);
  type SectionId = 'general' | 'personality' | 'dialogues' | 'bindings' | 'variables' | 'metadata';
  let activeSection = $state<SectionId>('general');
  let mainScrollEl: HTMLElement | null = $state(null);
  const SECTIONS = $derived<Array<{ id: SectionId; label: string; icon: any; hint: string }>>([
    { id: 'general', label: tChar.sections.generalLabel, icon: User, hint: tChar.sections.generalHint },
    { id: 'personality', label: tChar.sections.personalityLabel, icon: Smile, hint: tChar.sections.personalityHint },
    { id: 'dialogues', label: tChar.sections.dialoguesLabel, icon: MessagesSquare, hint: tChar.sections.dialoguesHint },
    { id: 'bindings', label: tChar.sections.bindingsLabel, icon: Sliders, hint: tChar.sections.bindingsHint },
    { id: 'variables', label: tChar.sections.variablesLabel, icon: Database, hint: tChar.sections.variablesHint },
    { id: 'metadata', label: tChar.sections.metadataLabel, icon: ScrollText, hint: tChar.sections.metadataHint },
  ]);
  function sectionTop(id: SectionId): number | null {
    const root = mainScrollEl;
    const el = document.getElementById(`section-${id}`);
    if (!el || !root) return null;
    return el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop;
  }

  function scrollToSection(id: SectionId) {
    activeSection = id;
    const root = mainScrollEl;
    const top = sectionTop(id);
    if (root && top !== null) {
      root.scrollTo({ top: Math.max(0, top - 16), behavior: 'smooth' });
    } else {
      document.getElementById(`section-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }


  let scrollTicking = false;
  function handleMainScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      scrollTicking = false;
      const root = mainScrollEl;
      if (!root) return;
      const rootRect = root.getBoundingClientRect();
      const top = root.scrollTop + 120;
      let current: SectionId = 'general';
      for (const sec of SECTIONS) {
        const el = document.getElementById(`section-${sec.id}`);
        if (el) {
          const t = el.getBoundingClientRect().top - rootRect.top + root.scrollTop;
          if (t <= top) current = sec.id;
        }
      }
      if (current !== activeSection) activeSection = current;
    });
  }




  function autogrow(node: HTMLTextAreaElement) {
    const resize = () => {
      node.style.height = 'auto';
      node.style.height = `${node.scrollHeight}px`;
    };
    resize();
    node.addEventListener('input', resize);
    return {
      update() {
        resize();
      },
      destroy() {
        node.removeEventListener('input', resize);
      },
    };
  }

  function resizeAllTextareas() {
    void tick().then(() => {
      const root = mainScrollEl || document;
      root.querySelectorAll('textarea').forEach((el) => {
        const ta = el as HTMLTextAreaElement;
        ta.style.height = 'auto';
        ta.style.height = `${ta.scrollHeight}px`;
      });
    });
  }

  let selectedCharToLoad = $state<string>('');
  let conversationMethod = $state<string>('Local LLM');

  let charName = $state('');
  let charTitle = $state('');
  let charAvatar = $state('');









  let avatarRemoved = $state(false);
  let charDescription = $state('');
  let charPersonality = $state('');
  let charScenario = $state('');
  let charFirstMessage = $state('');
  let charAlternateGreetings = $state<string[]>([]);
  let charExampleMessages = $state('');
  let charCreatorNotes = $state('');
  let charTags = $state('');
  let charCreator = $state('');
  let charVersion = $state('1.0.0');


  let selectedPersona = $state('default');
  let selectedSystemPrompt = $state('By default');
  let selectedLorebooks = $state<string[]>([]);
  let currentTts = $state('Nothing');
  let currentVisualMode = $state('Nothing');




  let vrmOptions = $state<VisualModelEntry[]>([]);
  let emotionFolderOptions = $state<VisualModelEntry[]>([]);
  let sowliveOptions = $state<VisualModelEntry[]>([]);
  let selectedSowlivePath = $state('');
  let selectedVrmPath = $state('');
  let selectedEmotionFolder = $state('');
  let visualModelsLoading = $state(false);
  let visualModelsLoaded = $state(false);

  async function loadVisualModelLists(quiet = false) {
    if (!isTauri()) return;
    visualModelsLoading = true;
    try {
      const [sowlive, vrm, emotions] = await Promise.all([
        listSowLiveModels(),
        listVrmModels(),
        listEmotionImageFolders(),
      ]);
      sowliveOptions = sowlive;
      vrmOptions = vrm;
      emotionFolderOptions = emotions;
      visualModelsLoaded = true;
    } catch (err) {
      if (!quiet) sow_toast(tChar.toasts.failedLoadVisualFolders, tChar.toasts.failedLoadVisualFoldersTitle, 'warning');
    } finally {
      visualModelsLoading = false;
    }
  }

  onMount(() => {
    void loadVisualModelLists(true);
    loadUserVarPresets();
    markClean();
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!isDirty()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  });

  async function handleBack() {
    if (isDirty()) {
      const confirmed = await dialogStore.confirm(
        tChar.dialogs.unsavedTitle,
        tChar.dialogs.unsavedMessage,
        tChar.dialogs.leaveButton,
        tChar.dialogs.cancelButton,
        true,
      );
      if (!confirmed) return;
    }
    onBack?.();
  }



  let initialLoadDone = $state(false);
  $effect(() => {
    const wanted = (initialName || '').trim();
    if (!wanted || initialLoadDone || loadedCharName) return;
    initialLoadDone = true;
    void loadExistingCharacter(wanted);
  });


  $effect(() => {
    const m = currentVisualMode;
    if (
      (m === 'VRM' || m === 'SoW Live' || m === 'Expressions Images') &&
      !visualModelsLoaded &&
      !visualModelsLoading
    ) {
      void loadVisualModelLists(true);
    }
  });


  $effect(() => {
    if (!selectedSystemPrompt) selectedSystemPrompt = 'By default';
    const personas = settingsStore.userData?.personas || {};
    const defKey = settingsStore.userData?.default_persona || '';
    if (!selectedPersona || !personas[selectedPersona]) {
      selectedPersona = (defKey && personas[defKey] ? defKey : Object.keys(personas)[0] || 'default');
    }
  });



  let loadedCharName = $state<string>('');
  let formSnapshot = $state<string>('');

  function snapshotForm(): string {
    return JSON.stringify({
      charName,
      charTitle,
      charAvatar,
      charDescription,
      charPersonality,
      charScenario,
      charFirstMessage,
      charAlternateGreetings,
      charExampleMessages,
      charCreatorNotes,
      charTags,
      charCreator,
      charVersion,
      selectedPersona,
      selectedSystemPrompt,
      selectedLorebooks,
      currentTts,
      currentVisualMode,
      selectedSowlivePath,
      selectedVrmPath,
      selectedEmotionFolder,
      conversationMethod,
      sowVariables,
    });
  }

  function markClean() {
    formSnapshot = snapshotForm();
  }

  function isDirty(): boolean {
    const hasUserContent = Boolean(
      charName.trim()
      || charTitle.trim()
      || charAvatar
      || charDescription.trim()
      || charPersonality.trim()
      || charScenario.trim()
      || charFirstMessage.trim()
      || charExampleMessages.trim()
      || charCreatorNotes.trim()
      || charTags.trim()
      || charCreator.trim()
      || charAlternateGreetings.some((greeting) => greeting.trim())
      || sowVariables.length > 0
      || selectedLorebooks.length > 0,
    );
    if (!hasUserContent) return false;
    if (!formSnapshot) {
      return true;
    }
    return snapshotForm() !== formSnapshot;
  }

  function resetFormToDefaults() {
    ++loadEpoch;
    selectedCharToLoad = '';
    loadedCharName = '';
    charName = '';
    charTitle = '';
    charAvatar = '';
    avatarRemoved = false;
    charDescription = '';
    charPersonality = '';
    charScenario = '';
    charFirstMessage = '';
    charAlternateGreetings = [];
    charExampleMessages = '';
    charCreatorNotes = '';
    charTags = '';
    charCreator = '';
    charVersion = '1.0.0';
    sowVariables = [];
    selectedSowlivePath = '';
    selectedVrmPath = '';
    selectedEmotionFolder = '';
    selectedLorebooks = [];
    currentTts = 'Nothing';
    currentVisualMode = 'Nothing';
    conversationMethod = 'Local LLM';
    const personas = settingsStore.userData?.personas || {};
    const defKey = settingsStore.userData?.default_persona || '';
    selectedPersona = (defKey && personas[defKey] ? defKey : Object.keys(personas)[0] || 'default');
    selectedSystemPrompt = 'By default';
    expandedVarId = null;
    charSaveError = '';
  }

  async function handleSelectCharacter(name: string) {
    if (!name) {
      await handleNewCharacter();
      return;
    }
    if (name === loadedCharName && isDirty()) return;
    if (isDirty()) {
      const confirmed = await dialogStore.confirm(
        tChar.dialogs.unsavedTitle,
        tChar.dialogs.unsavedMessage,
        tChar.dialogs.loadButton,
        tChar.dialogs.cancelButton,
        true
      );
      if (!confirmed) {
        selectedCharToLoad = loadedCharName;
        return;
      }
    }
    await loadExistingCharacter(name);
  }

  function openCharacterSelector() {
    dialogStore.openModal('character_picker', {
      mode: 'editor',
      currentCharacterName: loadedCharName || charName,
      onSelect: (name: string) => {
        void handleSelectCharacter(name);
      },
    });
  }

  function openProviderSelector() {
    dialogStore.openModal('provider_picker', {
      currentProvider: conversationMethod,
      onSelect: (id: string) => {
        conversationMethod = id;
      },
    });
  }

  const provMeta = $derived(getProviderMeta(conversationMethod));

  async function handleNewCharacter() {
    if (isDirty()) {
      const confirmed = await dialogStore.confirm(
        tChar.dialogs.newCharTitle,
        tChar.dialogs.newCharMessage,
        tChar.dialogs.clearButton,
        tChar.dialogs.cancelButton,
        true
      );
      if (!confirmed) {
        selectedCharToLoad = loadedCharName;
        return;
      }
    }
    resetFormToDefaults();
    markClean();
    sow_toast(tChar.toasts.newCharCleared, tChar.toasts.newCharClearedTitle, 'info', 2000);
    resizeAllTextareas();
  }



  interface SowVar {
    id: string;
    name: string;
    type?: 'int' | 'float' | 'bool' | 'list' | 'str' | 'memo' | 'enum' | 'counter' | 'date';
    value: any;
    min?: number;
    max?: number;
    step?: number;
    options?: string[];
    maxLen?: number;
    category?: string;
    owner?: 'character' | 'player' | 'shared';
    hidden_from_prompt?: boolean;
    hidden_from_hud?: boolean;
    icon?: string;
    use_effects?: Array<{ var: string; delta?: number; set?: any; item?: string }>;
    prompt_template?: string;
  }
  let sowVariables = $state<SowVar[]>([]);
  let expandedVarId = $state<string | null>(null);


  const VARIABLE_PRESETS = $derived([
    {
      label: tChar.variables.presets.everyday.label,
      vars: [
        { name: 'mood', type: 'memo' as const, value: 'calm and friendly', owner: 'character' as const, category: 'state', maxLen: 140, prompt_template: 'Mood of {{char}}: {value}. Reflect it in tone, word choice, and small gestures.' },
        { name: 'energy', type: 'float' as const, value: 7.5, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Energy of {{char}}: {value}/10. Low energy brings slower reactions and a wish to rest.' },
        { name: 'money', type: 'counter' as const, value: 120, min: 0, owner: 'player' as const, category: 'belongings', prompt_template: 'Money of {{user}}: {value}. Keep everyday prices in mind.' },
        { name: 'belongings', type: 'list' as const, value: 'Smartphone, Keys, Wallet', owner: 'shared' as const, category: 'collection', prompt_template: 'Shared belongings at hand: {value}.' },
        { name: 'day_together', type: 'counter' as const, value: 1, min: 1, owner: 'shared' as const, category: 'scene', prompt_template: 'Shared day count: {value}. Let the depth of history show.' },
      ],
    },
    {
      label: tChar.variables.presets.romance.label,
      vars: [
        { name: 'closeness', type: 'float' as const, value: 5.0, min: 0, max: 10, step: 0.5, owner: 'shared' as const, category: 'relationship', prompt_template: 'Closeness between {{char}} and {{user}}: {value}/10. Higher values bring warmer, more trusting replies.' },
        { name: 'trust', type: 'float' as const, value: 5.0, min: 0, max: 10, step: 0.5, owner: 'shared' as const, category: 'relationship', prompt_template: 'Mutual trust: {value}/10. Higher trust opens honest, vulnerable dialogue.' },
        { name: 'mood', type: 'enum' as const, value: 'warm', options: ['warm', 'playful', 'tender', 'quiet', 'tense'], owner: 'character' as const, category: 'state', prompt_template: 'Current tone of {{char}}: {value}. Match word choice to it.' },
        { name: 'consent', type: 'bool' as const, value: false, owner: 'shared' as const, category: 'boundaries', prompt_template: 'Explicit consent given: {value}. Respect boundaries at all times.' },
      ],
    },
    {
      label: tChar.variables.presets.detective.label,
      vars: [
        { name: 'known_facts', type: 'list' as const, value: 'Case opened', owner: 'shared' as const, category: 'collection', prompt_template: 'Established case facts: {value}. Do not invent new ones.' },
        { name: 'case_status', type: 'enum' as const, value: 'open', options: ['open', 'deadlock', 'breakthrough', 'solved'], owner: 'shared' as const, category: 'scene', prompt_template: 'Case status: {value}. Behave accordingly.' },
        { name: 'suspicion', type: 'float' as const, value: 2.0, min: 0, max: 10, step: 0.5, owner: 'shared' as const, category: 'scene', prompt_template: 'Tension of suspicion: {value}/10.' },
        { name: 'composure', type: 'float' as const, value: 8.0, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Composure of {{char}}: {value}/10. Low composure brings hasty questions.' },
      ],
    },
    {
      label: tChar.variables.presets.horror.label,
      vars: [
        { name: 'unease', type: 'float' as const, value: 3.0, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Unease of {{char}}: {value}/10. Show it through senses and pacing, not exposition.' },
        { name: 'light_on', type: 'bool' as const, value: true, owner: 'shared' as const, category: 'scene', prompt_template: 'Light source active: {value}. Darkness deepens the atmosphere.' },
        { name: 'night', type: 'counter' as const, value: 1, min: 1, owner: 'shared' as const, category: 'scene', prompt_template: 'Night count: {value}. Fatigue accumulates.' },
        { name: 'findings', type: 'list' as const, value: '', owner: 'shared' as const, category: 'collection', prompt_template: 'Noticed details: {value}.' },
      ],
    },
    {
      label: tChar.variables.presets.family.label,
      vars: [
        { name: 'topic', type: 'memo' as const, value: 'unspoken debt', owner: 'shared' as const, category: 'scene', maxLen: 140, prompt_template: 'Current painful topic on the table: {value}.' },
        { name: 'tension', type: 'float' as const, value: 5.0, min: 0, max: 10, step: 0.5, owner: 'shared' as const, category: 'relationship', prompt_template: 'Family tension: {value}/10.' },
        { name: 'warmth', type: 'float' as const, value: 5.0, min: 0, max: 10, step: 0.5, owner: 'shared' as const, category: 'relationship', prompt_template: 'Family warmth: {value}/10.' },
        { name: 'apology_made', type: 'bool' as const, value: false, owner: 'shared' as const, category: 'scene', prompt_template: 'Apology already voiced: {value}.' },
      ],
    },
    {
      label: tChar.variables.presets.school.label,
      vars: [
        { name: 'subject', type: 'memo' as const, value: 'mathematics', owner: 'shared' as const, category: 'scene', maxLen: 80, prompt_template: 'Current subject or shift focus: {value}.' },
        { name: 'readiness', type: 'float' as const, value: 5.0, min: 0, max: 10, step: 0.5, owner: 'player' as const, category: 'state', prompt_template: 'Readiness of {{user}}: {value}/10.' },
        { name: 'stress', type: 'float' as const, value: 4.0, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Stress of {{char}}: {value}/10.' },
        { name: 'deadline', type: 'date' as const, value: '', owner: 'shared' as const, category: 'scene', prompt_template: 'Deadline date: {value}.' },
      ],
    },
    {
      label: tChar.variables.presets.rpg.label,
      vars: [
        { name: 'hp', type: 'int' as const, value: 100, min: 0, max: 100, owner: 'character' as const, category: 'vitals', prompt_template: 'HP of {{char}}: {value}/100. Low HP means pain, limping, slow reactions.' },
        { name: 'mana', type: 'int' as const, value: 50, min: 0, max: 60, owner: 'character' as const, category: 'vitals', prompt_template: 'Mana of {{char}}: {value}/60. No mana means no spells, only steel.' },
        { name: 'level', type: 'int' as const, value: 1, min: 1, max: 99, owner: 'character' as const, category: 'progress', prompt_template: 'Level of {{char}}: {value}. Higher level brings confidence and skill.' },
        { name: 'gold', type: 'counter' as const, value: 120, min: 0, owner: 'player' as const, category: 'belongings', prompt_template: 'Gold of {{user}}: {value}. Count every coin when trading.' },
        { name: 'inventory', type: 'list' as const, value: 'Iron sword, Healing potion x2, Torch', owner: 'shared' as const, category: 'collection', prompt_template: 'Shared inventory at hand: {value}.' },
        { name: 'equipped_weapon', type: 'memo' as const, value: 'Iron sword', owner: 'character' as const, category: 'slot', maxLen: 80, prompt_template: 'Weapon in the hands of {{char}}: {value}.' },
      ],
    },
    {
      label: tChar.variables.presets.postapoc.label,
      vars: [
        { name: 'health', type: 'int' as const, value: 78, min: 0, max: 100, owner: 'character' as const, category: 'vitals', prompt_template: 'Health of {{char}}: {value}/100. Low health means bleeding, shivering, slow steps.' },
        { name: 'infection', type: 'int' as const, value: 8, min: 0, max: 100, owner: 'character' as const, category: 'vitals', prompt_template: 'Infection of {{char}}: {value}/100. High values bring fever, cough, dread.' },
        { name: 'ammo', type: 'counter' as const, value: 11, min: 0, owner: 'player' as const, category: 'belongings', prompt_template: 'Ammo of {{user}}: {value}. Count every shot.' },
        { name: 'scrap', type: 'list' as const, value: 'Knife, Bandage x1, Flashlight', owner: 'shared' as const, category: 'collection', prompt_template: 'Scavenged gear at hand: {value}.' },
        { name: 'findings', type: 'list' as const, value: '', owner: 'shared' as const, category: 'collection', prompt_template: 'Noticed in this run: {value}.' },
        { name: 'shelter', type: 'memo' as const, value: 'abandoned clinic', owner: 'shared' as const, category: 'scene', maxLen: 80, prompt_template: 'Current shelter: {value}.' },
      ],
    },
    {
      label: tChar.variables.presets.cyberpunk.label,
      vars: [
        { name: 'credits', type: 'counter' as const, value: 2500, min: 0, owner: 'player' as const, category: 'belongings', prompt_template: 'Credits of {{user}}: {value}. Every deal has a price.' },
        { name: 'street_cred', type: 'float' as const, value: 3.0, min: 0, max: 10, step: 0.5, owner: 'shared' as const, category: 'relationship', prompt_template: 'Street cred shared by both: {value}/10. Higher values open fixer doors.' },
        { name: 'chrome', type: 'list' as const, value: 'Neural interface, Subdermal armor', owner: 'shared' as const, category: 'collection', prompt_template: 'Installed chrome: {value}.' },
        { name: 'system_strain', type: 'float' as const, value: 2.0, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'System strain of {{char}}: {value}/10. High strain brings glitches and cold detachment.' },
        { name: 'fixer_contact', type: 'memo' as const, value: 'no fixer yet', owner: 'shared' as const, category: 'scene', maxLen: 80, prompt_template: 'Fixer contact: {value}.' },
      ],
    },
    {
      label: tChar.variables.presets.tsundere.label,
      vars: [
        { name: 'affection', type: 'float' as const, value: 4.0, min: 0, max: 10, step: 0.5, owner: 'shared' as const, category: 'relationship', prompt_template: 'Affection between {{char}} and {{user}}: {value}/10. It grows despite harsh words.' },
        { name: 'tsun_wall', type: 'float' as const, value: 8.0, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Harsh facade of {{char}}: {value}/10. High values mean sharp words and denial.' },
        { name: 'dere_leak', type: 'float' as const, value: 2.0, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Leaking tenderness of {{char}}: {value}/10. Shows in slips, blush, care.' },
        { name: 'tender_moments', type: 'counter' as const, value: 0, min: 0, owner: 'shared' as const, category: 'scene', prompt_template: 'Honest tender moments shared: {value}. Each one melts the wall a little.' },
      ],
    },
    {
      label: tChar.variables.presets.kuudere.label,
      vars: [
        { name: 'affection', type: 'float' as const, value: 4.0, min: 0, max: 10, step: 0.5, owner: 'shared' as const, category: 'relationship', prompt_template: 'Quiet affection between {{char}} and {{user}}: {value}/10. Never loud, always steady.' },
        { name: 'composure', type: 'float' as const, value: 9.0, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Composure of {{char}}: {value}/10. Low values crack the icy calm.' },
        { name: 'buried_warmth', type: 'float' as const, value: 3.0, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Buried warmth of {{char}}: {value}/10. Surfaces in small precise acts of care.' },
        { name: 'trust', type: 'float' as const, value: 4.0, min: 0, max: 10, step: 0.5, owner: 'shared' as const, category: 'relationship', prompt_template: 'Mutual trust: {value}/10. Earned slowly, kept strictly.' },
      ],
    },
    {
      label: tChar.variables.presets.yandere.label,
      vars: [
        { name: 'devotion', type: 'float' as const, value: 8.0, min: 0, max: 10, step: 0.5, owner: 'shared' as const, category: 'relationship', prompt_template: 'Devotion of {{char}} to {{user}}: {value}/10. Absolute and suffocating.' },
        { name: 'jealousy', type: 'float' as const, value: 4.0, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Jealousy of {{char}}: {value}/10. High values bring interrogation and threats to rivals.' },
        { name: 'stability', type: 'float' as const, value: 6.0, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Stability of {{char}}: {value}/10. Low values mean the smile no longer reaches the eyes.' },
        { name: 'rivals_noticed', type: 'counter' as const, value: 0, min: 0, owner: 'shared' as const, category: 'scene', prompt_template: 'Rivals noticed by {{char}}: {value}. Each one is a problem to solve.' },
      ],
    },
    {
      label: tChar.variables.presets.dandere.label,
      vars: [
        { name: 'affection', type: 'float' as const, value: 4.0, min: 0, max: 10, step: 0.5, owner: 'shared' as const, category: 'relationship', prompt_template: 'Quiet affection between {{char}} and {{user}}: {value}/10. Grows in silence.' },
        { name: 'shyness', type: 'float' as const, value: 8.0, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Shyness of {{char}}: {value}/10. High values mean averted eyes and short phrases.' },
        { name: 'opened_up', type: 'counter' as const, value: 0, min: 0, owner: 'shared' as const, category: 'scene', prompt_template: 'Times {{char}} opened up honestly: {value}. Each one is precious.' },
        { name: 'comfort_topics', type: 'list' as const, value: '', owner: 'shared' as const, category: 'collection', prompt_template: 'Safe topics {{char}} talks about freely: {value}.' },
      ],
    },
    {
      label: tChar.variables.presets.deredere.label,
      vars: [
        { name: 'affection', type: 'float' as const, value: 7.0, min: 0, max: 10, step: 0.5, owner: 'shared' as const, category: 'relationship', prompt_template: 'Bright affection between {{char}} and {{user}}: {value}/10. Loud, honest, sunny.' },
        { name: 'cheer', type: 'float' as const, value: 8.0, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Cheer of {{char}}: {value}/10. Low values mean even sunshine needs rest.' },
        { name: 'energy', type: 'float' as const, value: 7.5, min: 0, max: 10, step: 0.5, owner: 'character' as const, category: 'state', prompt_template: 'Energy of {{char}}: {value}/10. Spent on hugs, snacks and adventures.' },
        { name: 'shared_joy', type: 'counter' as const, value: 1, min: 0, owner: 'shared' as const, category: 'scene', prompt_template: 'Happy moments collected together: {value}.' },
      ],
    },
  ]);


  function appendVars(vars: any[]): number {
    const taken = new Set(sowVariables.map((v) => v.id));
    const existingNames = new Set(sowVariables.map((v) => v.name.toLowerCase()));
    let added = 0;
    for (const v of vars) {
      if (existingNames.has(String(v.name).toLowerCase())) continue;
      const id = uniqueSlug(String(v.name), taken);
      sowVariables.push({
        id,
        name: String(v.name),
        type: (v as any).type,
        value: (v as any).value,
        min: (v as any).min,
        max: (v as any).max,
        step: (v as any).step,
        options: (v as any).options ? [...(v as any).options] : undefined,
        maxLen: (v as any).maxLen,
        category: (v as any).category || 'general',
        owner: (v as any).owner || 'character',
        hidden_from_prompt: Boolean((v as any).hidden_from_prompt),
        hidden_from_hud: Boolean((v as any).hidden_from_hud),
        icon: typeof (v as any).icon === 'string' && (v as any).icon.trim() ? (v as any).icon.trim() : undefined,
        use_effects: Array.isArray((v as any).use_effects) ? [...(v as any).use_effects] : undefined,
        prompt_template: (v as any).prompt_template || '',
      });
      existingNames.add(String(v.name).toLowerCase());
      added++;
    }
    expandedVarId = null;
    return added;
  }

  function applyVariablePreset(presetIndex: number) {
    const preset = VARIABLE_PRESETS[presetIndex];
    if (!preset) return;
    const added = appendVars(preset.vars as any[]);
    sow_toast(
      added > 0
        ? tChar.toasts.presetApplied.replace('{preset}', preset.label)
        : tChar.variables.presetAlreadyAdded.replace('{preset}', preset.label),
      tChar.toasts.presetAppliedTitle,
      'success',
      2000,
    );
  }

  interface UserVarPreset {
    name: string;
    vars: SowVar[];
  }
  const USER_VAR_PRESETS_KEY = 'sow_var_presets_v1';
  let userVarPresets = $state<UserVarPreset[]>([]);
  let presetSelectValue = $state('');

  function loadUserVarPresets() {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(USER_VAR_PRESETS_KEY) : null;
      const parsed = raw ? JSON.parse(raw) : [];
      userVarPresets = Array.isArray(parsed)
        ? parsed.filter((p: any) => p && typeof p.name === 'string' && Array.isArray(p.vars))
        : [];
    } catch {
      userVarPresets = [];
    }
  }

  function persistUserVarPresets() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(USER_VAR_PRESETS_KEY, JSON.stringify(userVarPresets));
      }
    } catch {}
  }

  function applyUserPreset(name: string) {
    const preset = userVarPresets.find((p) => p.name === name);
    if (!preset) return;
    const added = appendVars(preset.vars as any[]);
    sow_toast(
      added > 0
        ? tChar.toasts.presetApplied.replace('{preset}', preset.name)
        : tChar.variables.presetAlreadyAdded.replace('{preset}', preset.name),
      tChar.toasts.presetAppliedTitle,
      'success',
      2000,
    );
  }

  function handlePresetSelect(val: any) {
    const s = String(val ?? '');
    presetSelectValue = s;
    if (s.startsWith('b:')) {
      const idx = parseInt(s.slice(2), 10);
      if (!Number.isNaN(idx)) applyVariablePreset(idx);
    } else if (s.startsWith('u:')) {
      applyUserPreset(s.slice(2));
    }
  }

  async function saveUserPreset() {
    if (sowVariables.length === 0) {
      sow_toast(tChar.variables.presetSaveEmpty, tChar.toasts.presetAppliedTitle, 'warning', 2500);
      return;
    }
    const name = await dialogStore.prompt(
      tChar.variables.savePresetTitle,
      tChar.variables.savePresetLabel,
      '',
      tChar.variables.savePresetPlaceholder,
    );
    if (!name || !name.trim()) return;
    const clean = name.trim().slice(0, 60);
    const snap = JSON.parse(JSON.stringify(sowVariables)) as SowVar[];
    const idx = userVarPresets.findIndex((p) => p.name.toLowerCase() === clean.toLowerCase());
    if (idx >= 0) userVarPresets[idx] = { name: clean, vars: snap };
    else userVarPresets.push({ name: clean, vars: snap });
    persistUserVarPresets();
    sow_toast(
      tChar.variables.presetSaved.replace('{name}', clean),
      tChar.toasts.presetAppliedTitle,
      'success',
      2000,
    );
  }

  async function deleteUserPresetFlow() {
    if (userVarPresets.length === 0) {
      sow_toast(tChar.variables.deletePresetEmpty, tChar.toasts.presetAppliedTitle, 'info', 2500);
      return;
    }
    const names = userVarPresets.map((p) => p.name);
    const picked = await dialogStore.select(
      tChar.variables.deletePresetTitle,
      tChar.variables.deletePresetLabel,
      names,
      names[0],
    );
    if (!picked) return;
    const confirmed = await dialogStore.confirm(
      tChar.variables.deletePresetConfirmTitle,
      tChar.variables.deletePresetConfirmText.replace('{name}', picked),
      tChar.dialogs.clearButton,
      tChar.dialogs.cancelButton,
      true,
    );
    if (!confirmed) return;
    userVarPresets = userVarPresets.filter((p) => p.name !== picked);
    persistUserVarPresets();
    if (presetSelectValue === `u:${picked}`) presetSelectValue = '';
  }

  async function clearAllVariables() {
    if (sowVariables.length === 0) return;
    const confirmed = await dialogStore.confirm(
      tChar.variables.clearAllVarsTitle,
      tChar.variables.clearAllVarsText.replace('{count}', String(sowVariables.length)),
      tChar.variables.clearAllButton,
      tChar.dialogs.cancelButton,
      true,
    );
    if (!confirmed) return;
    sowVariables = [];
    expandedVarId = null;
  }

  function addVariable() {
    const taken = new Set(sowVariables.map((v) => v.id));
    const name = `note_${sowVariables.length + 1}`;
    const id = uniqueSlug(name, taken);
    const v: SowVar = {
      id,
      name,
      type: 'memo',
      value: '',
      category: 'general',
      owner: 'character',
      maxLen: 280,
      prompt_template: '',
    };
    sowVariables.push(v);
    expandedVarId = v.id;
  }

  function removeVariable(id: string) {
    sowVariables = sowVariables.filter((v) => v.id !== id);
  }




  const DYNAMIC_VARIABLES = [
    '{{char}}',
    '{{user}}',
    '{{persona}}',
    '{{scenario}}',
    '{{description}}',
    '{{user_description}}',
    '{{current_date}}',
    '{{current_time}}',
    '{{current_weekday}}',
    '{{current_timezone}}',
    '{{last_user_message_date}}',
    '{{last_char_message_date}}',
    '{{hours_since_user_message}}',
    '{{hours_since_char_message}}',
    '{{hours_between_user_messages}}',
    '{{hours_between_char_messages}}',
    '{{days_since_user_message}}',
  ];

  let copiedVar = $state<string | null>(null);
  function copyMacro(macro: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(macro);
      copiedVar = macro;
      sow_toast(tChar.toasts.macroCopied.replace('{macro}', macro), tChar.toasts.macroCopiedTitle, 'info', 1200);
      setTimeout(() => {
        copiedVar = null;
      }, 1500);
    }
  }


  function addAlternateGreeting() {
    charAlternateGreetings = [...charAlternateGreetings, ''];
  }

  function removeAlternateGreeting(index: number) {
    charAlternateGreetings = charAlternateGreetings.filter((_, i) => i !== index);
  }


  const characterTokenCount = $derived(
    tokenStore.count(charDescription) +
      tokenStore.count(charPersonality) +
      tokenStore.count(charScenario) +
      tokenStore.count(charFirstMessage) +
      tokenStore.count(charExampleMessages) +
      tokenStore.count(charCreatorNotes) +
      charAlternateGreetings.reduce((acc, g) => acc + tokenStore.count(g), 0)
  );
  const characterTokensApprox = $derived(
    [
      charDescription,
      charPersonality,
      charScenario,
      charFirstMessage,
      charExampleMessages,
      charCreatorNotes,
      ...charAlternateGreetings,
    ].some((text) => tokenStore.approximate(text))
  );
  const tokenText = (...texts: Array<string | null | undefined>) =>
    `${texts.some((text) => tokenStore.approximate(text)) ? '≈' : ''}${texts.reduce((sum, text) => sum + tokenStore.count(text), 0)}`;
  const tokenHint = (...texts: Array<string | null | undefined>) =>
    texts.some((text) => tokenStore.approximate(text)) ? i18n.t.common.approxHint : undefined;


  let avatarFileInput: HTMLInputElement | null = $state(null);
  let isDraggingAvatar = $state(false);
  let avatarDragDepth = 0;

  function isImageFile(file: File): boolean {
    if (file.type && file.type.startsWith('image/')) return true;
    return /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(file.name || '');
  }

  function handleAvatarFile(file: File | undefined | null) {
    if (!file) return;
    if (!isImageFile(file)) {
      sow_toast(tChar.toasts.avatarSelectImage, tChar.toasts.avatarTitle, 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      charAvatar = String(reader.result || '');
      avatarRemoved = false;
      sow_toast(tChar.toasts.avatarUploaded, tChar.toasts.avatarTitle, 'success', 2000);
    };
    reader.onerror = () => {
      sow_toast(tChar.toasts.avatarSelectImage, tChar.toasts.avatarTitle, 'error');
    };
    reader.readAsDataURL(file);
  }



  async function browseAvatarFile() {
    if (isTauri()) {
      try {
        const selected = await pickFile({
          title: tChar.dialogs.avatarFileDialogTitle,
          filters: [{ name: tChar.dialogs.filterImages, extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'svg'] }],
        });
        if (!selected) return;
        charAvatar = await readFileDataUrlFromPath(selected, MAX_IMAGE_FILE_BYTES);
        avatarRemoved = false;
        sow_toast(tChar.toasts.avatarUploaded, tChar.toasts.avatarTitle, 'success', 2000);
      } catch (err) {
        console.warn('Avatar pick failed:', err);
        sow_toast(
          tChar.toasts.avatarSelectImage,
          tChar.toasts.avatarTitle,
          'error',
        );
      }
      return;
    }
    avatarFileInput?.click();
  }

  function onAvatarDragEnter(e: DragEvent) {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    avatarDragDepth++;
    isDraggingAvatar = true;
  }

  function onAvatarDragOver(e: DragEvent) {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    isDraggingAvatar = true;
  }

  function onAvatarDragLeave(e: DragEvent) {
    e.preventDefault();
    avatarDragDepth = Math.max(0, avatarDragDepth - 1);
    if (avatarDragDepth === 0) {
      isDraggingAvatar = false;
    }
  }

  async function onAvatarDrop(e: DragEvent) {
    e.preventDefault();
    avatarDragDepth = 0;
    isDraggingAvatar = false;


    const file = e.dataTransfer?.files?.[0];
    if (file && (isImageFile(file) || file.size > 0)) {
      handleAvatarFile(file);
      return;
    }


    if (e.dataTransfer?.items) {
      for (let i = 0; i < e.dataTransfer.items.length; i++) {
        const item = e.dataTransfer.items[i];
        if (item.kind === 'file') {
          const itemFile = item.getAsFile();
          if (itemFile && (isImageFile(itemFile) || itemFile.size > 0)) {
            handleAvatarFile(itemFile);
            return;
          }
        }
      }
    }


    const url = e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || '';
    if (url && (url.startsWith('data:image/') || /\.(png|jpe?g|webp|gif|bmp|avif|svg)(\?.*)?$/i.test(url))) {
      charAvatar = url;
      avatarRemoved = false;
      sow_toast(tChar.toasts.avatarUploaded, tChar.toasts.avatarTitle, 'success', 2000);
      return;
    }


    const html = e.dataTransfer?.getData('text/html') || '';
    if (html) {
      const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (match && match[1]) {
        charAvatar = match[1];
        avatarRemoved = false;
        sow_toast(tChar.toasts.avatarUploaded, tChar.toasts.avatarTitle, 'success', 2000);
        return;
      }
    }
  }


  let cardFileInputRef: HTMLInputElement | null = $state(null);

  async function openCardImportDialog() {
    if (isDirty()) {
      const confirmed = await dialogStore.confirm(
        tChar.dialogs.unsavedTitle,
        tChar.dialogs.unsavedMessage,
        tChar.dialogs.loadButton,
        tChar.dialogs.cancelButton,
        true,
      );
      if (!confirmed) return;
    }
    if (isTauri()) {
      try {


        const selected = await pickFile({
          title: tChar.dialogs.importFileDialogTitle,
          filters: [
            { name: tChar.dialogs.filterCharacterCards, extensions: ['png', 'json'] },
            { name: tChar.dialogs.filterPngCard, extensions: ['png'] },
            { name: tChar.dialogs.filterJsonCard, extensions: ['json'] },
          ],
        });
        if (!selected) return;
        const pkg = await importCardFile(selected);
        loadFromCardPackage(pkg);
        sow_toast(tChar.toasts.cardImportSuccess.replace('{name}', charName), tChar.toasts.cardImportTitle, 'success');
      } catch (err) {
        console.warn('Card import failed:', err);
        sow_toast(
          tChar.toasts.cardImportError.replace('{error}', (err as any)?.message || String(err)),
          tChar.toasts.errorTitle,
          'error',
          4000,
        );
      }
      return;
    }
    cardFileInputRef?.click();
  }

  async function handleCardFileInputChange(e: Event) {
    const target = e.target as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) return;
    if (isDirty()) {
      const confirmed = await dialogStore.confirm(
        tChar.dialogs.unsavedTitle,
        tChar.dialogs.unsavedMessage,
        tChar.dialogs.loadButton,
        tChar.dialogs.cancelButton,
        true,
      );
      if (!confirmed) {
        target.value = '';
        return;
      }
    }
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parsePngChunks(buffer);
      let avatarDataUrl = '';
      if (file.type.startsWith('image/') || file.name.toLowerCase().endsWith('.png')) {
        avatarDataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
      }
      loadFromCardPackage(parsed, avatarDataUrl);
      sow_toast(tChar.toasts.cardImportSuccess.replace('{name}', charName), tChar.toasts.cardImportTitle, 'success');
    } catch (err: any) {
      sow_toast(tChar.toasts.cardImportError.replace('{error}', err?.message || err), tChar.toasts.errorTitle, 'error');
    }
    target.value = '';
  }

  function loadFromCardPackage(pkg: any, fallbackAvatar: string = '') {
    ++loadEpoch;
    loadedCharName = '';
    selectedCharToLoad = '';
    const data = pkg.data || pkg;
    charName = data.name || charName || 'Unnamed Character';
    const importedTitle = String(data.character_title || data.title || data.tagline || '').trim();
    charTitle = importedTitle || (data.description ? data.description.slice(0, 100) : charTitle);
    charAvatar = fallbackAvatar || pkg.avatar_data_url || pkg.character_avatar || data.character_avatar || charAvatar;
    charDescription = data.description || '';
    charPersonality = data.personality || '';
    charScenario = data.scenario || '';
    charFirstMessage = data.first_mes || '';
    charAlternateGreetings = Array.isArray(data.alternate_greetings) ? [...data.alternate_greetings] : [];
    charExampleMessages = data.mes_example || '';
    charCreatorNotes = data.creator_notes || '';
    charTags = Array.isArray(data.tags) ? data.tags.join(', ') : (data.tags || '');
    charCreator = data.creator || '';
    charVersion = data.character_version || '1.0.0';
    if (data.system_prompt) selectedSystemPrompt = data.system_prompt;
    else selectedSystemPrompt = 'By default';





    if (data.character_book) {
      const books = extractCharacterBooks({ data: { character_book: data.character_book } }, charName);
      if (books.length > 0) {
        void importCharacterBooksWithConfirm(books).then((imported) => {
          if (imported.length > 0) {
            selectedLorebooks = Array.from(new Set([...selectedLorebooks, ...imported]));
          }
        }).catch(() => {});
      }
    }

    const sowExt = (data as any)?.extensions?.sow;
    const sowList = Array.isArray(sowExt?.variables)
      ? sowExt.variables
      : Array.isArray((data as any).sow_variables)
        ? (data as any).sow_variables
        : null;
    if (sowList) {
      const taken = new Set<string>();
      sowVariables = sowList.map((v: any) => ({
        id: v.id || uniqueSlug(String(v.name || 'var'), taken),
        name: v.name,
        type: v.type === 'str' || v.type === 'string' ? 'memo' : (v.type || 'memo'),
        value: v.default !== undefined ? (Array.isArray(v.default) ? v.default.join(', ') : v.default) : (v.value ?? ''),
        min: v.min,
        max: v.max,
        step: v.step,
        options: Array.isArray(v.options) ? [...v.options] : undefined,
        maxLen: v.maxLen,
        category: v.category || 'general',
        owner: normalizeOwner(v),
        hidden_from_prompt: Boolean(v.hidden_from_prompt),
        hidden_from_hud: Boolean(v.hidden_from_hud),
        icon: typeof v.icon === 'string' && v.icon.trim() ? v.icon.trim() : undefined,
        use_effects: Array.isArray(v.use_effects) ? v.use_effects.filter((fx: any) => fx && typeof fx.var === 'string') : undefined,
        prompt_template: v.prompt_template || '',
      }));
    }
    resizeAllTextareas();
  }


  let loadEpoch = 0;
  async function loadExistingCharacter(name: string) {
    if (!name) return;
    const epoch = ++loadEpoch;
    try {
      await charactersStore.flushWrites();
      const shard = isTauri() ? await getCharacterShard(name) : getMirrorShard(name);
      if (!shard || epoch !== loadEpoch) return;
      const installRoot = await getInstallRootDir();
      const [livePath, vrmPath, emotionPath] = await Promise.all([
        resolveStoredPathAsync((shard as any).sowlive_model || '', installRoot),
        resolveStoredPathAsync((shard as any).vrm_model_file || '', installRoot),
        resolveStoredPathAsync((shard as any).expression_images_folder || (shard as any).emotion_images_folder || '', installRoot),
      ]);
      if (!shard || epoch !== loadEpoch) return;

      charName = shard.character_name || name;
      charTitle = shard.character_title || '';
      charAvatar = shard.character_avatar || '';
    avatarRemoved = false;
      charDescription = shard.character_description || '';
      charPersonality = shard.character_personality || '';
      charScenario = shard.scenario || '';
      charFirstMessage = shard.first_message || '';
      charAlternateGreetings = Array.isArray(shard.alternate_greetings) ? [...shard.alternate_greetings] : [];
      charExampleMessages = shard.example_messages || '';
      const s = shard as any;
      charCreatorNotes = s.character_notes || s.creator_notes || '';
      charTags = Array.isArray(s.tags) ? s.tags.join(', ') : '';
      charCreator = s.creator || '';
      charVersion = s.character_version || '1.0.0';

      const personas = settingsStore.userData?.personas || {};
      const defPersona = settingsStore.userData?.default_persona || '';
      selectedPersona =
        (shard.selected_persona && personas[shard.selected_persona]
          ? shard.selected_persona
          : defPersona && personas[defPersona]
            ? defPersona
            : Object.keys(personas)[0] || 'default');
      const shardPreset = shard.selected_system_prompt_preset;
      selectedSystemPrompt = !shardPreset || shardPreset === 'Default' ? 'By default' : shardPreset;
      selectedLorebooks = Array.isArray(shard.selected_lorebooks)
        ? [...shard.selected_lorebooks]
        : shard.selected_lorebook
          ? [shard.selected_lorebook]
          : [];
      currentTts = shard.current_text_to_speech || 'Nothing';
      currentVisualMode = shard.current_sow_system_mode || 'Nothing';
      conversationMethod = shard.conversation_method || 'Local LLM';
      selectedSowlivePath = livePath;
      selectedVrmPath = vrmPath;
      selectedEmotionFolder = emotionPath;

      if (Array.isArray(shard.sow_variables)) {
        const taken = new Set<string>();
        sowVariables = shard.sow_variables.map((v: any) => {
          const rawT = v.type || (typeof v.default === 'number' ? (Number.isInteger(v.default) ? 'int' : 'float') : typeof v.default === 'boolean' ? 'bool' : Array.isArray(v.default) ? 'list' : 'memo');
          const t = rawT === 'str' || rawT === 'string' ? 'memo' : rawT;
          return {
            id: v.id || uniqueSlug(String(v.name || 'var'), taken),
            name: v.name,
            type: t,
            value: v.default !== undefined ? (Array.isArray(v.default) ? v.default.join(', ') : v.default) : (v.value ?? ''),
            min: v.min,
            max: v.max,
            step: v.step,
            options: Array.isArray(v.options) ? [...v.options] : undefined,
            maxLen: v.maxLen,
            category: v.category || 'general',
            owner: normalizeOwner(v),
            hidden_from_prompt: Boolean(v.hidden_from_prompt),
            hidden_from_hud: Boolean(v.hidden_from_hud),
            icon: typeof v.icon === 'string' && v.icon.trim() ? v.icon.trim() : undefined,
            use_effects: Array.isArray(v.use_effects) ? v.use_effects.filter((fx: any) => fx && typeof fx.var === 'string').map((fx: any) => ({ var: String(fx.var), delta: typeof fx.delta === 'number' ? fx.delta : undefined, set: fx.set, item: typeof fx.item === 'string' ? fx.item : undefined })) : undefined,
            prompt_template: v.prompt_template || '',
          };
        });
      } else {
        sowVariables = [];
      }

      selectedCharToLoad = name;
      loadedCharName = name;
      markClean();
      resizeAllTextareas();
      sow_toast(tChar.toasts.charLoaded.replace('{name}', name), tChar.toasts.charLoadedTitle, 'info', 2500);
    } catch (err: any) {
      if (epoch !== loadEpoch) return;
      sow_toast(tChar.toasts.charLoadError.replace('{error}', err?.message || err), tChar.toasts.errorTitle, 'error');
    }
  }


  let charSaveSuccess = $state(false);
  let charSaveError = $state('');

  async function handleSaveCharacter() {
    charSaveError = '';
    charSaveSuccess = false;

    if (!charName.trim()) {
      charSaveError = tChar.toasts.valNameRequired;
      sow_toast(charSaveError, tChar.toasts.valErrorTitle, 'error');
      scrollToSection('general');
      return;
    }
    if (!charFirstMessage.trim()) {
      charSaveError = tChar.toasts.valFirstMsgRequired;
      sow_toast(charSaveError, tChar.toasts.valErrorTitle, 'error');
      scrollToSection('dialogues');
      return;
    }
    for (const v of sowVariables) {
      if (!isValidVariableName(v.name)) {
        charSaveError = tChar.variables.invalidVarName.replace('{name}', v.name);
        sow_toast(charSaveError, tChar.toasts.valErrorTitle, 'error');
        scrollToSection('variables');
        return;
      }
    }

    try {
      let name = charName.trim();
      let originalName = (loadedCharName || '').trim();
      let isRename = !!originalName && originalName !== name;
      let allowOverwrite = false;




      const lookupName = isRename ? originalName : name;
      let existing: any = null;
      try {
        await charactersStore.flushWrites();
        existing = isTauri() ? await getCharacterShard(lookupName) : getMirrorShard(lookupName);
      } catch (error) {
        if (originalName) throw error;
        existing = null;
      }

      const greetings = charAlternateGreetings.filter((g) => g.trim().length > 0);
      const now = new Date().toISOString();





      if (!originalName || originalName !== name) {
        if (await charactersStore.characterExists(name)) {
          const suggested = await charactersStore.findFreeName(name);
          const choice = await dialogStore.select(
            tChar.dialogs.duplicateTitle,
            tChar.dialogs.duplicateMessage.replace('{name}', name),
            [
              { value: 'save-as', label: tChar.dialogs.duplicateSaveAs.replace('{suggested}', suggested) },
              { value: 'overwrite', label: tChar.dialogs.duplicateOverwrite.replace('{name}', name) },
            ],
            'save-as',
            tChar.dialogs.chooseButton,
            tChar.dialogs.cancelButton,
          );
          if (!choice) return;
          if (choice === 'save-as') {
            name = await charactersStore.findFreeName(name);
            isRename = false;
            originalName = '';
          } else {
            const confirmed = await dialogStore.confirm(
              tChar.dialogs.duplicateOverwriteTitle,
              tChar.dialogs.duplicateOverwriteMessage.replace('{name}', name),
              tChar.dialogs.duplicateOverwrite.replace('{name}', name),
              tChar.dialogs.cancelButton,
              true,
            );
            if (!confirmed) return;
            allowOverwrite = true;
          }
        }
      }

      const takenIds = new Set<string>();
      const mappedVars = sowVariables.map((v, i) => {
        const rawType = (v.type || (typeof v.value === 'number' ? 'float' : typeof v.value === 'boolean' ? 'bool' : 'memo')) as string;
        const vType = rawType === 'string' ? 'memo' : rawType === 'str' ? 'memo' : rawType;
        const name = (v.name || '').trim() || `note_${i + 1}`;
        let id = (v.id || '').trim() || slugifyName(name);
        if (takenIds.has(id)) {
          id = uniqueSlug(name, takenIds);
        } else {
          takenIds.add(id);
        }
        let defVal: any = v.value;
        if (vType === 'int' || vType === 'counter') {
          defVal = typeof v.value === 'number' ? Math.trunc(v.value) : (parseInt(String(v.value), 10) || 0);
          if (v.min !== undefined) defVal = Math.max(v.min, defVal);
          if (v.max !== undefined) defVal = Math.min(v.max, defVal);
        } else if (vType === 'float') {
          defVal = typeof v.value === 'number' ? v.value : (parseFloat(String(v.value).replace(',', '.')) || 0);
          if (v.min !== undefined) defVal = Math.max(v.min, defVal);
          if (v.max !== undefined) defVal = Math.min(v.max, defVal);
        } else if (vType === 'bool') {
          defVal = typeof v.value === 'boolean' ? v.value : TRUTHY_WORDS.includes(String(v.value).toLowerCase().trim());
        } else if (vType === 'list') {
          if (Array.isArray(v.value)) {
            defVal = v.value;
          } else if (typeof v.value === 'string') {
            defVal = v.value ? v.value.split(',').map((s) => s.trim()).filter(Boolean) : [];
          } else {
            defVal = [];
          }
        } else if (vType === 'enum') {
          const opts = Array.isArray(v.options) ? v.options.map(String).filter(Boolean) : [];
          const cur = String(v.value ?? '').trim();
          defVal = opts.includes(cur) ? cur : (opts[0] ?? '');
        } else if (vType === 'date') {
          const cur = String(v.value ?? '').trim();
          defVal = /^\d{4}-\d{2}-\d{2}$/.test(cur) ? cur : '';
        } else {
          const maxLen = Number(v.maxLen) > 0 ? Number(v.maxLen) : 280;
          defVal = String(v.value ?? '').slice(0, maxLen);
        }

        return {
          id,
          name,
          type: vType,
          default: defVal,
          min: v.min,
          max: v.max,
          step: (v as any).step,
          options: Array.isArray((v as any).options) ? (v as any).options.map(String).filter(Boolean) : undefined,
          maxLen: (v as any).maxLen,
          category: v.category,
          owner: normalizeOwner(v),
          hidden_from_prompt: Boolean((v as any).hidden_from_prompt),
          hidden_from_hud: Boolean((v as any).hidden_from_hud),
          icon: typeof (v as any).icon === 'string' && (v as any).icon.trim() ? (v as any).icon.trim() : undefined,
          use_effects: Array.isArray((v as any).use_effects) ? (v as any).use_effects.filter((fx: any) => fx && typeof fx.var === 'string').map((fx: any) => ({ var: String(fx.var), delta: typeof fx.delta === 'number' ? fx.delta : undefined, set: fx.set, item: typeof fx.item === 'string' ? fx.item : undefined })) : undefined,
          prompt_template: (v.prompt_template || '').trim(),
        };
      });

      let chats = existing?.chats;
      if (!chats || Object.keys(chats).length === 0) {
        const greetingId =
          typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `msg-${Date.now()}`;
        const greetTs = Date.now();
        chats = {
          default: {
            name: 'default',
            created_at: now,
            current_emotion: 'neutral',
            summary_text: '',
            last_summarized_sequence: 0,
            chat_history: charFirstMessage.trim() ? [{ user: '', character: charFirstMessage.trim() }] : [],
            chat_content: charFirstMessage.trim()
              ? {
                  [greetingId]: {
                    message_id: greetingId,
                    sequence_number: 1,
                    author_name: name,
                    is_user: false,
                    current_variant_id: 'default',
                    variants: [{ variant_id: 'default', text: charFirstMessage.trim(), created_at: now }],

                    timestamp: greetTs,
                  },
                }
              : {},
            variables_state: {},
          },
        };
      }

      const installRoot = await getInstallRootDir();
      const shard: any = {
        ...(existing || {}),
        character_name: name,


        character_avatar: resolveAvatarForSave({
          removed: avatarRemoved,
          current: charAvatar,
          existing: existing?.character_avatar,
        }),
        character_title: charTitle.trim(),
        character_description: charDescription.trim(),
        character_personality: charPersonality.trim(),
        first_message: charFirstMessage.trim(),
        scenario: charScenario.trim(),
        example_messages: charExampleMessages.trim(),
        alternate_greetings: greetings,
        selected_persona: selectedPersona,
        selected_system_prompt_preset: selectedSystemPrompt,
        selected_lorebooks: selectedLorebooks,
        selected_lorebook: selectedLorebooks[0] || '',
        current_text_to_speech: currentTts,
        current_sow_system_mode: currentVisualMode,
        expression_images_folder: makePortableStoredPath(selectedEmotionFolder.trim(), installRoot),
        sowlive_model: makePortableStoredPath(selectedSowlivePath.trim(), installRoot),
        vrm_model_file: makePortableStoredPath(selectedVrmPath.trim(), installRoot),
        conversation_method: conversationMethod,





          character_information: `${charDescription.trim()}\n${charPersonality.trim()}`.trim(),
        character_notes: charCreatorNotes.trim(),
        sow_variables: mappedVars,
        tags: charTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        creator: charCreator.trim(),
        character_version: charVersion.trim() || '1.0.0',
        created_at: existing?.created_at || now,
        current_chat: existing?.current_chat || 'default',
        chats,
        last_opened: now,
      };



      try {
        const { migrateVariablesState } = await import('../../utils/variable-utils');
        for (const chat of Object.values(shard.chats || {}) as any[]) {
          if (!chat || typeof chat !== 'object') continue;
          const st = (chat as any).variables_state;
          if (st && typeof st === 'object' && !Array.isArray(st)) {
            (chat as any).variables_state = migrateVariablesState(mappedVars as any, st).state;
          } else {
            (chat as any).variables_state = migrateVariablesState(mappedVars as any, {}).state;
          }
          if (!Array.isArray((chat as any).variable_history)) (chat as any).variable_history = [];
        }

        sowVariables = mappedVars.map((v: any) => ({
          id: v.id,
          name: v.name,
          type: v.type,
          value: Array.isArray(v.default) ? v.default.join(', ') : v.default,
          min: v.min,
          max: v.max,
          step: v.step,
          options: v.options,
          maxLen: v.maxLen,
          category: v.category,
          owner: v.owner,
          hidden_from_prompt: v.hidden_from_prompt,
          hidden_from_hud: v.hidden_from_hud,
          icon: (v as any).icon,
          use_effects: v.use_effects,
          prompt_template: v.prompt_template,
        }));
      } catch {}


      (shard as any).character_name = name;
      if (isRename) {
        await charactersStore.renameCharacter(originalName, name, shard, { allowOverwrite });
      } else {
        await charactersStore.saveCharacter(shard, name, {
          originalName: originalName || name,
          allowOverwrite,
        });
      }
      const saved = charactersStore.characters.find(item => item.id === name);
      if (saved) {
        chatStore.updateCharacter(isRename ? originalName : name, saved);
        if (isRename && chatStore.activeCharacterId === originalName) chatStore.activeCharacterId = name;
      }
      charSaveSuccess = true;
      selectedCharToLoad = name;
      loadedCharName = name;
      markClean();
      sow_toast(tChar.toasts.charSavedSuccess.replace('{name}', name), tChar.toasts.charSavedTitle, 'success', 3000);
      setTimeout(() => {
        charSaveSuccess = false;
      }, 3000);
    } catch (e: any) {
      charSaveError = e?.message || tChar.toasts.charSaveFailed;
      sow_toast(charSaveError, tChar.toasts.charSaveFailedTitle, 'error');
    }
  }


  async function handleClearAll() {
    const confirmed = await dialogStore.confirm(
      tChar.dialogs.clearAllTitle,
      tChar.dialogs.clearAllMessage,
      tChar.dialogs.clearButton,
      tChar.dialogs.cancelButton,
      true
    );
    if (!confirmed) return;

    resetFormToDefaults();
    markClean();
    resizeAllTextareas();
    sow_toast(tChar.toasts.formCleared, tChar.toasts.newCharClearedTitle, 'info', 2000);
  }


  function handleImportCardJson(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const raw = JSON.parse(event.target?.result as string);
        const data = raw.data || raw;
        charName = data.name || charName;
        const importedTitle = String(data.character_title || data.title || data.tagline || '').trim();
        charTitle = importedTitle || (data.description ? data.description.slice(0, 100) : charTitle);
        charDescription = data.description || charDescription;
        charPersonality = data.personality || charPersonality;
        charScenario = data.scenario || charScenario;
        charFirstMessage = data.first_mes || charFirstMessage;
        if (Array.isArray(data.alternate_greetings)) {
          charAlternateGreetings = [...data.alternate_greetings];
        }
        charExampleMessages = data.mes_example || charExampleMessages;
        charCreatorNotes = data.creator_notes || charCreatorNotes;
        if (Array.isArray(data.tags)) charTags = data.tags.join(', ');
        charCreator = data.creator || charCreator;
        charVersion = data.character_version || charVersion;

        const sowExt = (data as any)?.extensions?.sow;
        const sowList = Array.isArray(sowExt?.variables)
          ? sowExt.variables
          : Array.isArray((data as any).sow_variables)
            ? (data as any).sow_variables
            : null;
        if (sowList) {
          sowVariables = sowList.map((v: any) => ({
            id: v.id || uniqueSlug(String(v.name || 'var'), new Set()),
            name: v.name,
            type: v.type === 'str' || v.type === 'string' ? 'memo' : (v.type || (typeof v.default === 'number' ? 'float' : typeof v.default === 'boolean' ? 'bool' : Array.isArray(v.default) ? 'list' : 'memo')),
            value: v.default !== undefined ? (Array.isArray(v.default) ? v.default.join(', ') : v.default) : (v.value ?? ''),
            min: v.min,
            max: v.max,
            step: v.step,
            options: Array.isArray(v.options) ? [...v.options] : undefined,
            maxLen: v.maxLen,
            category: v.category || 'general',
            owner: normalizeOwner(v),
            hidden_from_prompt: Boolean(v.hidden_from_prompt),
            hidden_from_hud: Boolean(v.hidden_from_hud),
            icon: typeof v.icon === 'string' && v.icon.trim() ? v.icon.trim() : undefined,
            use_effects: Array.isArray(v.use_effects) ? v.use_effects.filter((fx: any) => fx && typeof fx.var === 'string') : undefined,
            prompt_template: v.prompt_template || '',
          }));
        }

        sow_toast(tChar.toasts.jsonImportSuccess.replace('{name}', charName || file.name), tChar.toasts.cardImportTitle, 'success', 3000);
      } catch (err: any) {
        sow_toast(tChar.toasts.jsonImportError.replace('{error}', err?.message || err), tChar.toasts.cardImportTitle, 'error');
      }
      input.value = '';
    };
    reader.readAsText(file);
  }














  function builtCharacterBook(): Record<string, unknown> | undefined {
    const books = (settingsStore.userData as any)?.lorebooks;
    if (!books || typeof books !== 'object') return undefined;
    const names: string[] = Array.isArray(selectedLorebooks) ? selectedLorebooks : [];
    return buildCharacterBookFromLorebooks(names, books);
  }

  function buildCardJson(): string {
    const exportVars = sowVariables.map((v: any) => {
      const t = v.type === 'str' || v.type === 'string' ? 'memo' : v.type || 'memo';
      let defVal: any = v.value;
      if (t === 'int' || t === 'counter') defVal = typeof v.value === 'number' ? Math.trunc(v.value) : (parseInt(String(v.value), 10) || 0);
      else if (t === 'float') defVal = typeof v.value === 'number' ? v.value : (parseFloat(String(v.value).replace(',', '.')) || 0);
      else if (t === 'bool') defVal = typeof v.value === 'boolean' ? v.value : TRUTHY_WORDS.includes(String(v.value).toLowerCase());
      else if (t === 'list') defVal = Array.isArray(v.value) ? v.value : (typeof v.value === 'string' && v.value ? v.value.split(',').map((s: string) => s.trim()).filter(Boolean) : []);
      else if (t === 'enum') defVal = String(v.value ?? '');
      else if (t === 'date') defVal = String(v.value ?? '');
      else defVal = String(v.value ?? '');
      return {
        id: v.id,
        name: v.name,
        type: t,
        default: defVal,
        min: v.min,
        max: v.max,
        step: v.step,
        options: v.options,
        maxLen: v.maxLen,
        category: v.category,
        owner: normalizeOwner(v),
        hidden_from_prompt: Boolean(v.hidden_from_prompt),
        hidden_from_hud: Boolean(v.hidden_from_hud),
        icon: typeof (v as any).icon === 'string' && (v as any).icon.trim() ? (v as any).icon.trim() : undefined,
        use_effects: Array.isArray((v as any).use_effects) ? (v as any).use_effects : undefined,
        prompt_template: (v.prompt_template || '').trim(),
      };
    });
    const cardData = {
      spec: 'chara_card_v2',
      spec_version: '2.0',
      data: {
        name: charName,
        description: charDescription,
        personality: charPersonality,
        scenario: charScenario,
        first_mes: charFirstMessage,
        mes_example: charExampleMessages,
        creator_notes: charCreatorNotes,
        alternate_greetings: charAlternateGreetings,
        tags: charTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        creator: charCreator,
        character_version: charVersion,


        system_prompt: selectedSystemPrompt,
        character_book: builtCharacterBook(),
        extensions: {
          sow: {
            variables: exportVars,
            schema_version: 1,
          },
        },
      },
    };
    return JSON.stringify(cardData, null, 2);
  }


  async function handleExportCardJson() {
    try {
      const fileName = `${(charName || 'character').replace(/\s+/g, '_')}_card.json`;
      const saved = await saveExportedText(fileName, buildCardJson(), {
        title: tChar.toasts.exportTitle,
        filterName: 'JSON',
        extensions: ['json'],
        mime: 'application/json',
      });
      if (!saved) return;
      sow_toast(tChar.toasts.cardDownloaded, tChar.toasts.exportTitle, 'success', 2000);
    } catch (err: any) {
      sow_toast(tChar.toasts.pngExportFailed.replace('{error}', err?.message || err), tChar.toasts.exportTitle, 'error');
    }
  }

  function dataUrlPngToBytes(dataUrl: string): Uint8Array | null {
    const m = /^data:image\/png;base64,([\s\S]*)$/.exec(dataUrl || '');
    if (!m) return null;
    try {
      const binary = atob(m[1]);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return bytes;
    } catch {
      return null;
    }
  }


  async function blobToPngBytes(blob: Blob): Promise<Uint8Array | null> {
    try {
      const head = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
      if (head.length >= 8 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) {
        return new Uint8Array(await blob.arrayBuffer());
      }
      const bmp = await createImageBitmap(blob);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(bmp, 0, 0);
        const png = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
        if (!png) return null;
        return new Uint8Array(await png.arrayBuffer());
      } finally {
        try { bmp.close(); } catch {}
      }
    } catch {
      return null;
    }
  }

  async function handleExportCardPng() {
    try {
      let bytes: Uint8Array | null = null;
      if (charAvatar) {
        try {
          const res = await fetch(charAvatar.startsWith('data:') ? charAvatar : resolveAvatarUrl(charAvatar));
          const blob = await res.blob();
          bytes = await blobToPngBytes(blob);
        } catch {
          bytes = null;
        }
      }
      if (!bytes) {
        sow_toast(
          tChar.toasts.pngExportNeedPng,
          tChar.toasts.exportTitle,
          'warning',
          3500
        );
        return;
      }
      const out = embedCardIntoPng(bytes, buildCardJson());
      const buf = new ArrayBuffer(out.length);
      new Uint8Array(buf).set(out);
      const fileName = `${(charName || 'character').replace(/\s+/g, '_')}_card.png`;
      const saved = await saveExportedBlob(fileName, new Blob([buf], { type: 'image/png' }), {
        title: tChar.toasts.exportTitle,
        filterName: 'PNG Card',
        extensions: ['png'],
        mime: 'image/png',
      });
      if (!saved) return;
      sow_toast(tChar.toasts.pngCardDownloaded, tChar.toasts.exportTitle, 'success', 2000);
    } catch (err: any) {
      sow_toast(tChar.toasts.pngExportFailed.replace('{error}', err?.message || err), tChar.toasts.exportTitle, 'error');
    }
  }


  function insertExampleTemplate() {
    const sample = tChar.dialogues.exampleSample;
    charExampleMessages = charExampleMessages ? `${charExampleMessages.trim()}\n\n${sample}` : sample;
    sow_toast(tChar.toasts.exampleTemplateAdded, tChar.toasts.dialoguesTitle, 'info', 1800);
  }


  let isPreviewModalOpen = $state(false);
  const previewPromptCompiled = $derived.by(() => {
    const cName = charName || tChar.preview.unnamedCharacter;
    const personaKey = selectedPersona;
    const personaObj = settingsStore.userData?.personas?.[personaKey];
    const uName = personaObj?.name || personaObj?.user_name || 'User';
    const uDesc = personaObj?.description || personaObj?.user_description || '';
    const previewState: Record<string, any> = {};
    const previewSchemas = sowVariables.map((v: any) => {
      previewState[v.id] = Array.isArray(v.value) ? v.value : v.value;
      return { id: v.id, name: v.name, default: v.value };
    });
    const macro = (t: string) =>
      applyMacros(t || '', cName, uName, uDesc, { persona: uName, scenario: charScenario, charDescription: charDescription, variablesState: previewState, sowVariables: previewSchemas as any });
    const sysPrompt =
      settingsStore.userData?.presets?.[settingsStore.resolveSystemPromptPreset(selectedSystemPrompt)]?.prompt ||
      settingsStore.userData?.presets?.[settingsStore.resolveSystemPromptPreset(selectedSystemPrompt)]?.content ||
      (selectedSystemPrompt !== 'By default' ? selectedSystemPrompt : '') ||
      tChar.preview.defaultSystemPromptFallback;
    let text = `=== SYSTEM INSTRUCTION ===\n${macro(sysPrompt)}\n\n`;
    if (uDesc) {
      text += `=== USER PERSONA ===\n${macro(uDesc)}\n\n`;
    }
    text += `=== CHARACTER: ${cName} ===\n`;
    if (charTitle) text += `Title: ${macro(charTitle)}\n`;
    if (charDescription) text += `Description:\n${macro(charDescription)}\n\n`;
    if (charPersonality) text += `Personality:\n${macro(charPersonality)}\n\n`;
    if (charScenario) text += `Scenario:\n${macro(charScenario)}\n\n`;
    if (charCreatorNotes) text += `Creator Notes:\n${macro(charCreatorNotes)}\n\n`;
    if (charExampleMessages) text += `=== EXAMPLE DIALOGUES ===\n${macro(charExampleMessages)}\n\n`;
    text += `=== FIRST MESSAGE ===\n${macro(charFirstMessage) || tChar.preview.notSet}\n`;
    const visibleVars = sowVariables.filter((v) => (v.prompt_template || '').trim() && !(v as any).hidden_from_prompt);
    const hiddenCount = sowVariables.length - visibleVars.length;
    const stateLines = visibleVars.map((v) => {
      const raw = Array.isArray(v.value) ? v.value.join(', ') : String(v.value ?? '');
      const owner = (v as any).owner || 'character';
      const tag = owner === 'player' ? '[Player] ' : owner === 'shared' ? '[Shared] ' : '[Character] ';
      return tag + (v.prompt_template || '').replaceAll('{value}', raw);
    });
    if (stateLines.length) {
      text += `\n=== STATE ===\n${stateLines.map((l) => macro(l)).join('\n')}\n`;
    }
    if (hiddenCount > 0) {
      text += `\n(${hiddenCount} variables hidden from prompt)\n`;
    }
    return text;
  });

  function copyCompiledPrompt() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(previewPromptCompiled);
      sow_toast(tChar.toasts.compiledPromptCopied, tChar.toasts.promptTitle, 'success', 2000);
    }
  }

  let newTagText = $state('');
  function addEditorTag(rawInput?: string) {
    const raw = typeof rawInput === 'string' ? rawInput : newTagText;
    const candidates = splitTags(raw);
    if (candidates.length === 0) return;
    const current = splitTags(charTags);
    const existingLower = new Set(current.map((t) => t.toLowerCase()));
    const toAdd: string[] = [];
    for (const c of candidates) {
      if (!existingLower.has(c.toLowerCase())) {
        existingLower.add(c.toLowerCase());
        toAdd.push(c);
      }
    }
    if (toAdd.length > 0) {
      charTags = [...current, ...toAdd].join(', ');
    }
    newTagText = '';
  }
  function handleTagInput(e: Event) {
    const target = e.target as HTMLInputElement;
    const val = target.value;
    if (val.includes(',')) {
      addEditorTag(val);
    }
  }
  function removeEditorTag(tag: string) {
    charTags = splitTags(charTags).filter((t) => t !== tag).join(', ');
  }
</script>

<div class="h-full flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] overflow-hidden font-sans">
  
  <header
    class="h-14 border-b border-[var(--glass-border)] bg-[var(--surface-glass)] backdrop-blur-xl px-4 flex items-center justify-between shrink-0 z-20 shadow-md gap-3"
  >
    
    <div class="flex items-center gap-3 min-w-0">
      <button
        type="button"
        onclick={() => void handleBack()}
        class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/80 hover:text-white flex items-center gap-2 transition-all cursor-pointer shrink-0"
        use:tooltip={{ text: tChar.toolbar.backTitle, position: 'bottom' }}
      >
        <ArrowLeft class="w-4 h-4 text-[var(--accent)]" />
        <span class="hidden sm:inline">{tChar.toolbar.back}</span>
      </button>

      <div class="h-5 w-px bg-white/10 hidden sm:block shrink-0"></div>

      <div class="min-w-0">
        <h1 class="text-sm font-bold tracking-tight text-white/95 truncate">
          {tChar.toolbar.title}
        </h1>
        <p class="text-[11px] text-white/50 truncate hidden xl:block">
          {tChar.toolbar.subtitle}
        </p>
      </div>
    </div>

    
    <div class="flex items-center gap-2 shrink-0">
      
      <div
        class="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-mono"
        use:tooltip={{ text: characterTokensApprox ? `${tChar.toolbar.tokenCountTooltip} ${i18n.t.common.approxHint}` : tChar.toolbar.tokenCountTooltip, position: 'top' }}
      >
        <Settings class="w-3.5 h-3.5 text-[var(--accent)]" />
        <strong class="text-white font-bold">{characterTokensApprox ? '≈' : ''}{characterTokenCount}</strong>
        <span class="text-white/60 text-[11px]">{tChar.toolbar.tokensLabel}</span>
      </div>

      <div class="flex items-center gap-1.5">

        <button
          type="button"
          onclick={() => void openCardImportDialog()}
          class="h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-white/70 hover:text-white flex items-center justify-center transition-all cursor-pointer"
          use:tooltip={{ text: tChar.metadata.importPngJson, position: 'top' }}
          aria-label={tChar.metadata.importPngJson}
        >
          <Upload class="w-4 h-4 text-[var(--accent)]" />
        </button>

        <button
          type="button"
          onclick={handleExportCardJson}
          class="h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-white/70 hover:text-white flex items-center justify-center transition-all cursor-pointer"
          use:tooltip={{ text: tChar.metadata.exportJson, position: 'top' }}
          aria-label={tChar.metadata.exportJson}
        >
          <Download class="w-4 h-4 text-[var(--accent)]" />
        </button>

        <button
          type="button"
          onclick={handleExportCardPng}
          class="h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-white/70 hover:text-white flex items-center justify-center transition-all cursor-pointer"
          use:tooltip={{ text: tChar.metadata.exportPngTooltip, position: 'top' }}
          aria-label={tChar.metadata.exportPng}
        >
          <ImageIcon class="w-4 h-4 text-[var(--accent-bright)]" />
        </button>

        <div class="h-5 w-px bg-white/10 mx-0.5 shrink-0"></div>

        <button
          type="button"
          onclick={handleClearAll}
          class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-rose-500/15 border border-white/10 hover:border-rose-500/30 text-xs font-medium text-white/70 hover:text-rose-300 flex items-center gap-1.5 transition-all cursor-pointer"
          use:tooltip={{ text: tChar.toolbar.resetTooltip, position: 'top' }}
        >
          <RotateCcw class="w-3.5 h-3.5" />
          <span class="hidden md:inline">{tChar.toolbar.reset}</span>
        </button>

        
        <button
          type="button"
          onclick={handleSaveCharacter}
          class="h-9 px-4 rounded-xl bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] font-bold text-xs flex items-center gap-2 transition-all cursor-pointer"
        >
          {#if charSaveSuccess}
            <Check class="w-4 h-4" />
            <span>{tChar.toolbar.saved}</span>
          {:else}
            <Save class="w-4 h-4" />
            <span>{tChar.toolbar.save}</span>
          {/if}
        </button>
      </div>
    </div>
  </header>

  <div class="flex-1 flex overflow-hidden min-h-0">
    <aside
      class="w-72 border-r border-[var(--glass-border)] bg-[var(--surface-glass)]/40 backdrop-blur-lg flex flex-col p-3 gap-3 shrink-0 hidden md:flex select-none overflow-y-auto"
    >
      
      <div class="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-2.5 flex flex-col gap-2">
        <div class="flex items-center justify-between px-1">
          <span class="text-[10px] font-bold uppercase tracking-wider text-white/50">
            {tChar.sidebar.characterHeader}
          </span>
          {#if loadedCharName || charName}
            {@const activeFolder = chatStore.getCharacterFolder(loadedCharName || charName, FOLDER_ALL)}
            {#if !isAllFolder(activeFolder)}
              <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/[0.04] text-[9.5px] font-medium text-white/50 border border-white/5 max-w-[110px] truncate">
                <Folder class="w-2.5 h-2.5 shrink-0 opacity-60" />
                <span class="truncate">{activeFolder}</span>
              </span>
            {/if}
          {/if}
        </div>

        <button
          type="button"
          onclick={openCharacterSelector}
          class="group w-full text-left p-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 hover:border-[var(--accent)]/40 transition-colors flex items-center gap-2.5 cursor-pointer"
          use:tooltip={{ text: tChar.sidebar.switchCharacter, position: 'right' }}
        >
          <div class="w-10 h-10 rounded-xl overflow-hidden bg-black/40 border border-white/10 shrink-0 flex items-center justify-center p-[1px]">
            {#if charAvatar}
              <img src={resolveAvatarUrl(charAvatar)} alt={charName || 'Character'} class="w-full h-full rounded-[10px] object-cover group-hover:brightness-110 transition-[filter]" />
            {:else}
              <div class="w-full h-full rounded-[10px] bg-white/[0.04] flex items-center justify-center text-white/40 font-bold text-sm">
                {(charName || '?')[0]}
              </div>
            {/if}
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-xs font-bold text-white truncate group-hover:text-[var(--accent-bright)] transition-colors">
              {charName || tChar.sidebar.newCharacterOption}
            </p>
            <p class="text-[10.5px] text-white/40 truncate mt-0.5">
              {charTitle || (charName ? tChar.sidebar.noTagline : tChar.sidebar.switchCharacter)}
            </p>
          </div>
          <ChevronDown class="w-4 h-4 text-white/30 group-hover:text-white/70 transition-colors shrink-0" />
        </button>
      </div>

      <div class="flex items-center justify-between px-2 text-[11px] font-bold uppercase tracking-wider text-white/40">
        <span></span>
      </div>

      
      <nav class="flex flex-col gap-1">
        {#each SECTIONS as sec}
          <span use:tooltip={{ text: sec.label, position: 'top' }} class="block">
            <EditorNavItem
              title={sec.label}
              subtitle={sec.hint}
              icon={sec.icon}
              active={activeSection === sec.id}
              onclick={() => scrollToSection(sec.id)}
            />
          </span>
        {/each}
      </nav>

      
      <div class="mt-auto flex flex-col gap-3 min-h-0">
        
        <div class="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-2.5 flex flex-col gap-2 shrink-0">
        <div class="flex items-center justify-between px-1">
          <span class="text-[10px] font-bold uppercase tracking-wider text-white/50">
            {tChar.sidebar.providerHeader}
          </span>
        </div>
        <button
          type="button"
          onclick={openProviderSelector}
          class="group w-full text-left p-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 hover:border-[var(--accent)]/40 transition-colors flex items-center gap-2.5 cursor-pointer"
          use:tooltip={{ text: tChar.sidebar.switchProvider, position: 'right' }}
        >
          <div class="w-10 h-10 rounded-xl overflow-hidden bg-black/40 border border-white/10 shrink-0 flex items-center justify-center p-1">
            <img
              src={provMeta.icon}
              alt={provMeta.label}
              class="w-full h-full rounded-[10px] object-contain group-hover:brightness-110 transition-[filter]"
              onerror={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
            />
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-xs font-bold text-white truncate group-hover:text-[var(--accent-bright)] transition-colors">
              {provMeta.label}
            </p>
            <p class="text-[10.5px] text-white/40 truncate mt-0.5">
              {tChar.sidebar.switchProvider}
            </p>
          </div>
          <ChevronDown class="w-4 h-4 text-white/30 group-hover:text-white/70 transition-colors shrink-0" />
        </button>
      </div>

        
        <div class="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-3 flex flex-col gap-2 min-h-0">
        <div class="flex items-center justify-between shrink-0">
            <span class="text-[10px] font-bold uppercase tracking-wider text-white/50">
              {tChar.personality.macrosHeader}
            </span>
          {#if copiedVar}
            <span class="text-[10px] text-emerald-400 font-bold animate-pulse">{tChar.personality.macroCopiedBadge}</span>
          {/if}
        </div>
        <div class="flex flex-wrap content-start gap-1 overflow-y-auto min-h-0 max-h-[clamp(88px,22vh,208px)] pr-1 sow-scroll">
          {#each DYNAMIC_VARIABLES as macro}
            {@const macroHint = tChar.personality.macroDescriptions?.[macro] || tChar.personality.macroClickToCopy}
            <button
              type="button"
              onclick={() => copyMacro(macro)}
              class="px-2 py-0.5 rounded-lg bg-white/[0.04] hover:bg-[var(--accent-soft)] border border-white/10 hover:border-[var(--accent-glow)] text-[10px] font-mono text-white/70 hover:text-[var(--accent-bright)] transition-all cursor-pointer"
              use:tooltip={{ text: macroHint, position: 'top' }}
            >
              {macro}
            </button>
          {/each}
        </div>
      </div>
      </div>
    </aside>

    
    <main
      bind:this={mainScrollEl}
      onscroll={handleMainScroll}
      class="flex-1 overflow-y-auto px-4 md:px-6 py-4 md:py-6 min-w-0 sow-scroll"
    >
      <div class="w-full flex flex-col gap-6 pb-16">
        {#if charSaveError}
          <div
            class="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-3 shadow-lg"
          >
            <AlertCircle class="w-5 h-5 shrink-0 text-rose-400" />
            <div class="flex-1 font-medium">{charSaveError}</div>
            <button
              type="button"
              onclick={() => (charSaveError = '')}
              class="text-white/40 hover:text-white cursor-pointer"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
        {/if}

        <section id="section-general" class="glass-card rounded-2xl p-5 md:p-6 flex flex-col gap-5 scroll-mt-4">
          <div class="border-b border-white/[0.08] pb-4">
            <div class="min-w-0">
              <h2 class="text-base font-bold text-white tracking-tight">{tChar.general.sectionTitle}</h2>
              <p class="text-xs text-white/50 truncate">{tChar.general.sectionSubtitle}</p>
            </div>
          </div>

          
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
            <div class="sm:col-span-4 flex flex-col gap-2">
              <span class="block text-[11px] font-bold uppercase tracking-wider text-white/60">
                {tChar.general.avatarTitle}
              </span>

              <div
                role="region"
                aria-label={tChar.general.avatarAriaLabel}
                ondragenter={onAvatarDragEnter}
                ondragover={onAvatarDragOver}
                ondragleave={onAvatarDragLeave}
                ondrop={onAvatarDrop}
                class="relative aspect-[3/4] rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center overflow-hidden group {isDraggingAvatar
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] scale-[1.01]'
                  : charAvatar
                    ? 'border-white/20 bg-black/40'
                    : 'border-white/15 bg-white/[0.02] hover:border-white/30'}"
              >
                {#if charAvatar}
                  <img
                    src={resolveAvatarUrl(charAvatar)}
                    alt={tChar.general.avatarPreviewAlt}
                    draggable="false"
                    class="w-full h-full object-cover select-none {isDraggingAvatar ? 'pointer-events-none' : ''}"
                    onerror={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                  
                  <div
                    class="absolute inset-0 bg-black/65 backdrop-blur-xs opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-3 {isDraggingAvatar ? 'pointer-events-none' : ''}"
                  >
                    <button
                      type="button"
                      onclick={() => avatarFileInput?.click()}
                      class="px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-xs font-semibold text-white transition-all cursor-pointer"
                    >
                      {tChar.general.changeFile}
                    </button>
                    <button
                      type="button"
                      onclick={() => { charAvatar = ''; avatarRemoved = true; }}
                      class="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-semibold transition-all cursor-pointer"
                    >
                      {tChar.general.remove}
                    </button>
                  </div>
                {:else}
                  <div class="flex flex-col items-center justify-center gap-2 p-4 text-center {isDraggingAvatar ? 'pointer-events-none' : ''}">
                    <div class="w-11 h-11 rounded-full bg-white/[0.05] border border-white/10 flex items-center justify-center text-white/40 group-hover:text-[var(--accent)] group-hover:border-[var(--accent-glow)] transition-colors">
                      <ImageIcon class="w-5 h-5" />
                    </div>
                    <div>
                      <p class="text-xs font-semibold text-white/80">{tChar.general.dragPrompt}</p>
                      <p class="text-[10px] text-white/40 mt-0.5">{tChar.general.dragSubprompt}</p>
                    </div>
                    <button
                      type="button"
                      onclick={() => void browseAvatarFile()}
                      class="mt-1 px-3 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white/90 transition-all cursor-pointer"
                    >
                      {tChar.general.browse}
                    </button>
                  </div>
                {/if}

                <input
                  type="file"
                  bind:this={avatarFileInput}
                  onchange={(e) => handleAvatarFile((e.target as HTMLInputElement).files?.[0])}
                  accept="image/*"
                  class="hidden"
                />
                <input
                  type="file"
                  bind:this={cardFileInputRef}
                  onchange={handleCardFileInputChange}
                  accept=".png,.json"
                  class="hidden"
                />
              </div>
            </div>

            
            <div class="sm:col-span-8 flex flex-col gap-4">
              <div>
                <div class="flex justify-between items-center mb-1.5">
                  <span class="text-[11px] font-bold uppercase tracking-wider text-white/70">
                    {tChar.general.nameLabel} <span class="text-rose-400">*</span>
                  </span>
                  <span class="text-[10px] text-white/40">{tChar.general.requiredBadge}</span>
                </div>
                <input
                  type="text"
                  bind:value={charName}
                  placeholder={tChar.general.namePlaceholder}
                  class="w-full px-4 py-2.5 rounded-xl bg-black/30 border border-white/10 focus:border-[var(--accent)] text-sm font-semibold text-white placeholder:text-white/25 outline-none transition-all shadow-inner"
                />
              </div>

              <div>
                <span class="block text-[11px] font-bold uppercase tracking-wider text-white/70 mb-1.5">
                  {tChar.general.taglineLabel}
                </span>
                <input
                  type="text"
                  bind:value={charTitle}
                  placeholder={tChar.general.taglinePlaceholder}
                  class="w-full px-4 py-2.5 rounded-xl bg-black/30 border border-white/10 focus:border-[var(--accent)] text-sm text-white placeholder:text-white/25 outline-none transition-all shadow-inner"
                />
              </div>

              
              <div>
                <div class="flex justify-between items-center mb-1.5">
                  <span class="text-[11px] font-bold uppercase tracking-wider text-white/70">
                    {tChar.general.descriptionLabel}
                  </span>
                  <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.04] text-white/50" title={tokenHint(charDescription)}>
                    {tChar.general.tokensCount.replace('{count}', tokenText(charDescription))}
                  </span>
                </div>
                <textarea
                  rows="4"
                  bind:value={charDescription}
                  use:autogrow
                  placeholder={tChar.general.descriptionPlaceholder}
                  class="w-full p-3.5 rounded-xl bg-black/30 border border-white/10 focus:border-[var(--accent)] text-xs text-white/90 placeholder:text-white/25 outline-none font-mono resize-none overflow-hidden leading-relaxed transition-all shadow-inner"
                ></textarea>
              </div>
            </div>
          </div>
        </section>

        <section id="section-personality" class="glass-card rounded-2xl p-5 md:p-6 flex flex-col gap-5 scroll-mt-4">
          <div class="flex items-center justify-between border-b border-white/[0.08] pb-4">
            <div class="min-w-0">
              <h2 class="text-base font-bold text-white tracking-tight">{tChar.personality.sectionTitle}</h2>
              <p class="text-xs text-white/50 truncate">{tChar.personality.sectionSubtitle}</p>
            </div>
            <span class="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 text-white/60" title={tokenHint(charPersonality, charScenario)}>
              {tChar.general.tokensCount.replace('{count}', tokenText(charPersonality, charScenario))}
            </span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            <div class="flex flex-col gap-1.5">
              <div class="flex justify-between items-center">
                <span class="text-[11px] font-bold uppercase tracking-wider text-white/70">
                  {tChar.personality.personalityLabel}
                </span>
                <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.04] text-white/50" title={tokenHint(charPersonality)}>
                  {tChar.general.tokensCount.replace('{count}', tokenText(charPersonality))}
                </span>
              </div>
              <textarea
                rows="6"
                bind:value={charPersonality}
                use:autogrow
                placeholder={tChar.personality.personalityPlaceholder}
                class="w-full p-3.5 rounded-xl bg-black/30 border border-white/10 focus:border-[var(--accent)] text-xs text-white/90 placeholder:text-white/25 outline-none font-mono resize-none overflow-hidden leading-relaxed transition-all shadow-inner"
              ></textarea>
            </div>

            
            <div class="flex flex-col gap-1.5">
              <div class="flex justify-between items-center">
                <span class="text-[11px] font-bold uppercase tracking-wider text-white/70">
                  {tChar.personality.scenarioLabel}
                </span>
                <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.04] text-white/50" title={tokenHint(charScenario)}>
                  {tChar.general.tokensCount.replace('{count}', tokenText(charScenario))}
                </span>
              </div>
              <textarea
                rows="6"
                bind:value={charScenario}
                use:autogrow
                placeholder={tChar.personality.scenarioPlaceholder}
                class="w-full p-3.5 rounded-xl bg-black/30 border border-white/10 focus:border-[var(--accent)] text-xs text-white/90 placeholder:text-white/25 outline-none font-mono resize-none overflow-hidden leading-relaxed transition-all shadow-inner"
              ></textarea>
            </div>
          </div>
        </section>

        <section id="section-dialogues" class="glass-card rounded-2xl p-5 md:p-6 flex flex-col gap-5 scroll-mt-4">
          <div class="flex items-center justify-between border-b border-white/[0.08] pb-4">
            <div class="min-w-0">
              <h2 class="text-base font-bold text-white tracking-tight">{tChar.dialogues.sectionTitle}</h2>
              <p class="text-xs text-white/50 truncate">{tChar.dialogues.sectionSubtitle}</p>
            </div>
            <span class="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 text-white/60" title={tokenHint(charFirstMessage, charExampleMessages)}>
              {tChar.general.tokensCount.replace('{count}', tokenText(charFirstMessage, charExampleMessages))}
            </span>
          </div>

          
          <div class="flex flex-col gap-1.5">
            <div class="flex justify-between items-center">
              <span class="text-[11px] font-bold uppercase tracking-wider text-white/70">
                {tChar.dialogues.firstMessageLabel} <span class="text-rose-400">*</span>
              </span>
              <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.04] text-white/50" title={tokenHint(charFirstMessage)}>
                {tChar.general.tokensCount.replace('{count}', tokenText(charFirstMessage))}
              </span>
            </div>
            <textarea
              rows="4"
              bind:value={charFirstMessage}
              use:autogrow
              placeholder={tChar.dialogues.firstMessagePlaceholder}
              class="w-full p-3.5 rounded-xl bg-black/30 border border-white/10 focus:border-[var(--accent)] text-xs text-white/90 placeholder:text-white/25 outline-none font-mono resize-none overflow-hidden leading-relaxed transition-all shadow-inner"
            ></textarea>
          </div>

          
          <div class="flex flex-col gap-3 rounded-xl bg-white/[0.02] border border-white/[0.08] p-4">
            <div class="flex items-center justify-between">
              <div>
                <span class="text-xs font-bold uppercase tracking-wider text-white/80">
                  {tChar.dialogues.alternateGreetingsTitle.replace('{count}', String(charAlternateGreetings.length))}
                </span>
                <p class="text-[11px] text-white/40">
                  {tChar.dialogues.alternateGreetingsSubtitle}
                </p>
              </div>
              <button
                type="button"
                onclick={addAlternateGreeting}
                class="px-3 py-1.5 rounded-xl bg-[var(--accent-soft)] hover:bg-[var(--accent-soft)]/80 border border-[var(--accent-glow)] text-xs font-semibold text-[var(--accent-bright)] flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus class="w-3.5 h-3.5" />
                <span>{tChar.dialogues.addGreeting}</span>
              </button>
            </div>

            {#if charAlternateGreetings.length === 0}
              <div class="py-4 text-center text-xs text-white/40 italic">
                {tChar.dialogues.noGreetings}
              </div>
            {:else}
              <div class="flex flex-col gap-3">
                {#each charAlternateGreetings as _, idx}
                  <div class="flex gap-2 items-start bg-black/25 p-3 rounded-xl border border-white/10">
                    <span class="text-[10px] font-mono px-2 py-1 rounded bg-white/10 text-white/70 font-bold shrink-0 mt-0.5">
                      #{idx + 1}
                    </span>
                    <textarea
                      rows="2"
                      bind:value={charAlternateGreetings[idx]}
                      use:autogrow
                      placeholder={tChar.dialogues.alternateGreetingPlaceholder.replace('{idx}', String(idx + 1))}
                      class="flex-1 p-2.5 rounded-lg bg-black/30 border border-white/10 focus:border-[var(--accent)] text-xs font-mono text-white/90 placeholder:text-white/25 resize-none overflow-hidden outline-none"
                    ></textarea>
                    <div class="flex flex-col items-end gap-1 shrink-0">
                      <span class="text-[9px] font-mono text-white/40" title={tokenHint(charAlternateGreetings[idx])}>
                        {tokenText(charAlternateGreetings[idx])} tkn
                      </span>
                      <button
                        type="button"
                        onclick={() => removeAlternateGreeting(idx)}
                        class="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-300 transition-colors cursor-pointer"
                        use:tooltip={{ text: tChar.dialogues.deleteGreetingTooltip, position: 'top' }}
                      >
                        <Trash2 class="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                {/each}
              </div>
            {/if}
          </div>

          
          <div class="flex flex-col gap-1.5">
            <div class="flex justify-between items-center">
              <div>
                <span class="text-[11px] font-bold uppercase tracking-wider text-white/70">
                  {tChar.dialogues.exampleDialoguesLabel}
                </span>
                <span class="text-[10px] text-white/40 ml-2">{tChar.dialogues.exampleFormatHint}</span>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  onclick={insertExampleTemplate}
                  class="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-[10px] font-semibold text-white/80 transition-all cursor-pointer"
                >
                  {tChar.dialogues.insertTemplate}
                </button>
                <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.04] text-white/50" title={tokenHint(charExampleMessages)}>
                  {tChar.general.tokensCount.replace('{count}', tokenText(charExampleMessages))}
                </span>
              </div>
            </div>
            <textarea
              rows="5"
              bind:value={charExampleMessages}
              use:autogrow
              placeholder={tChar.dialogues.examplePlaceholder}
              class="w-full p-3.5 rounded-xl bg-black/30 border border-white/10 focus:border-[var(--accent)] text-xs text-white/90 placeholder:text-white/25 outline-none font-mono resize-none overflow-hidden leading-relaxed transition-all shadow-inner"
            ></textarea>
          </div>
        </section>

        <section id="section-bindings" class="glass-card rounded-2xl p-5 md:p-6 flex flex-col gap-5 scroll-mt-4">
          <div class="border-b border-white/[0.08] pb-4">
            <div class="min-w-0">
              <h2 class="text-base font-bold text-white tracking-tight">{tChar.bindings.sectionTitle}</h2>
              <p class="text-xs text-white/50 truncate">{tChar.bindings.sectionSubtitle}</p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span class="block text-[11px] font-bold uppercase tracking-wider text-white/60 mb-1.5">
                {tChar.bindings.userPersonaLabel}
              </span>
              <SowSelect
                bind:value={selectedPersona}
                options={[
                  { value: 'default', label: tChar.bindings.defaultPersonaOption },
                  ...Object.keys(settingsStore.userData?.personas || {}).map((key) => ({
                    value: key,
                    label: settingsStore.userData.personas[key].name || key
                  }))
                ]}
              />
            </div>

            <div>
              <span class="block text-[11px] font-bold uppercase tracking-wider text-white/60 mb-1.5">
                {tChar.bindings.systemPromptLabel}
              </span>
              <SowSelect
                bind:value={selectedSystemPrompt}
                options={[
                  { value:'By default', label: promptText[i18n.localeCode].inherit + ' · ' + settingsStore.resolveDefaultSystemPreset() },
                  ...(!settingsStore.userData?.presets?.[selectedSystemPrompt] && !['By default','Standard RP','Standard RP RU'].includes(selectedSystemPrompt)
                    ? [{value:selectedSystemPrompt, label:promptText[i18n.localeCode].card}] : []),
                  { value: 'Standard RP', label: 'Standard RP' },
                  { value: 'Standard RP RU', label: 'Standard RP RU' },
                  ...Object.keys(settingsStore.userData?.presets || {})
                    .filter((key) => key !== 'Standard RP' && key !== 'Standart RP' && key !== 'Standard RP RU' && key !== 'Standart RP RU' && key !== 'preset_rp')
                    .map((key) => ({ value: key, label: key }))
                ]}
              />
            </div>

            <div>
              <span class="block text-[11px] font-bold uppercase tracking-wider text-white/60 mb-1.5">
                {tChar.bindings.visualModeLabel}
              </span>
              <SowSelect
                bind:value={currentVisualMode}
                options={[
                  { value: 'Nothing', label: tChar.bindings.visualModeNothing },
                  { value: 'Expressions Images', label: tChar.bindings.visualModeExpressions },
                  { value: 'SoW Live', label: tChar.bindings.visualModeSowlive },
                  { value: 'VRM', label: tChar.bindings.visualModeVrm }
                ]}
              />
            </div>

            {#if currentVisualMode === 'Expressions Images'}
              <div class="sm:col-span-2">
                <span class="block text-[11px] font-bold uppercase tracking-wider text-white/60 mb-1.5">
                  {tChar.bindings.expressionsPackLabel}
                </span>
                <div class="flex gap-2">
                  <div class="flex-1 min-w-0">
                    <SowSelect
                      bind:value={selectedEmotionFolder}
                      options={[
                        { value: '', label: tChar.bindings.expressionsNotSelected },
                        ...emotionFolderOptions.map((opt) => ({ value: opt.path, label: opt.name }))
                      ]}
                      searchable
                    />
                  </div>
                  <button
                    type="button"
                    onclick={() => loadVisualModelLists()}
                    disabled={visualModelsLoading}
                    use:tooltip={{ text: tChar.bindings.refreshPacksTooltip, position: 'top' }}
                    class="w-10 h-10 shrink-0 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-white/10 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw class="w-4 h-4 {visualModelsLoading ? 'animate-spin' : ''}" />
                  </button>
                </div>
                {#if visualModelsLoaded && emotionFolderOptions.length === 0}
                  <p class="mt-1.5 text-[11px] text-white/40 italic">
                    {tChar.bindings.expressionsEmptyHint}
                  </p>
                {:else if !isTauri()}
                  <p class="mt-1.5 text-[11px] text-white/40 italic">
                    {tChar.bindings.desktopOnlyHint}
                  </p>
                {/if}
              </div>
            {/if}

            {#if currentVisualMode === 'SoW Live'}
              <div class="sm:col-span-2">
                <span class="block text-[11px] font-bold uppercase tracking-wider text-white/60 mb-1.5">
                  {tChar.bindings.sowliveLabel}
                </span>
                <div class="flex gap-2">
                  <div class="flex-1 min-w-0">
                    <SowSelect
                      bind:value={selectedSowlivePath}
                      options={[
                        { value: '', label: tChar.bindings.sowliveNotSelected },
                        ...sowliveOptions.map((opt) => ({ value: opt.path, label: opt.name }))
                      ]}
                      searchable
                    />
                  </div>
                  <button
                    type="button"
                    onclick={() => loadVisualModelLists()}
                    disabled={visualModelsLoading}
                    use:tooltip={{ text: tChar.bindings.refreshModelsTooltip, position: 'top' }}
                    class="w-10 h-10 shrink-0 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-white/10 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw class="w-4 h-4 {visualModelsLoading ? 'animate-spin' : ''}" />
                  </button>
                </div>
                {#if visualModelsLoaded && sowliveOptions.length === 0}
                  <p class="mt-1.5 text-[11px] text-white/40 italic">
                    {tChar.bindings.sowliveEmptyHint}
                  </p>
                {/if}
              </div>
            {/if}

            {#if currentVisualMode === 'VRM'}
              <div class="sm:col-span-2">
                <span class="block text-[11px] font-bold uppercase tracking-wider text-white/60 mb-1.5">
                  {tChar.bindings.vrmLabel}
                </span>
                <div class="flex gap-2">
                  <div class="flex-1 min-w-0">
                    <SowSelect
                      bind:value={selectedVrmPath}
                      options={[
                        { value: '', label: tChar.bindings.vrmNotSelected },
                        ...vrmOptions.map((opt) => ({ value: opt.path, label: opt.name }))
                      ]}
                      searchable
                    />
                  </div>
                  <button
                    type="button"
                    onclick={() => loadVisualModelLists()}
                    disabled={visualModelsLoading}
                    use:tooltip={{ text: tChar.bindings.refreshModelsTooltip, position: 'top' }}
                    class="w-10 h-10 shrink-0 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] text-white/70 hover:text-white border border-white/10 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw class="w-4 h-4 {visualModelsLoading ? 'animate-spin' : ''}" />
                  </button>
                </div>
                {#if visualModelsLoaded && vrmOptions.length === 0}
                  <p class="mt-1.5 text-[11px] text-white/40 italic">
                    {tChar.bindings.vrmEmptyHint}
                  </p>
                {/if}
              </div>
            {/if}

            <div>
              <span class="block text-[11px] font-bold uppercase tracking-wider text-white/60 mb-1.5">
                {tChar.bindings.ttsLabel}
              </span>
              <SowSelect
                bind:value={currentTts}
                options={[
                  { value: 'Nothing', label: tChar.bindings.ttsNothing },
                  { value: 'Edge-TTS', label: tChar.bindings.ttsEdge },
                  { value: 'Supertonic', label: tChar.bindings.ttsSupertonic },
                  { value: 'Kokoro', label: tChar.bindings.ttsKokoro },
                  { value: 'Piper', label: tChar.bindings.ttsPiper },
                  { value: 'Custom', label: tChar.bindings.ttsCustom },
                  { value: 'AllTalk-Server', label: tChar.bindings.ttsAllTalkServer }
                ]}
              />
            </div>
          </div>

          
          <div class="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-4 flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-bold uppercase tracking-wider text-white/70">
                {tChar.bindings.lorebooksLabel}
              </span>
              <span class="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-white/[0.04] border border-white/10 text-white/60">
                {tChar.bindings.selectedLorebooksCount.replace('{count}', String(selectedLorebooks.length))}
              </span>
            </div>

            {#if Object.keys(settingsStore.userData?.lorebooks || {}).length === 0}
              <div class="py-3 text-xs text-white/40 italic">
                {tChar.bindings.lorebooksEmpty}
              </div>
            {:else}
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {#each Object.keys(settingsStore.userData?.lorebooks || {}) as key}
                  {@const lb = settingsStore.userData.lorebooks?.[key]}
                  {@const isChecked = selectedLorebooks.includes(key)}
                  {@const entryCount = lb?.entries?.length || 0}
                  <button
                    type="button"
                    onclick={() => {
                      selectedLorebooks = isChecked
                        ? selectedLorebooks.filter((k) => k !== key)
                        : [...selectedLorebooks, key];
                    }}
                    class="flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all cursor-pointer {isChecked
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)]'
                      : 'bg-black/25 border-white/10 hover:border-white/25'}"
                  >
                    <span class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border {isChecked ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent' : 'bg-white/[0.04] text-white/50 border-white/10'}">
                      <Tag class="w-3.5 h-3.5" />
                    </span>
                    <span class="flex-1 min-w-0">
                      <span class="block text-xs font-bold text-white truncate">{lb?.name || key}</span>
                      <span class="block text-[10px] text-white/40">{tChar.bindings.lorebookEntriesCount.replace('{count}', String(entryCount))}</span>
                    </span>
                    <span class="w-4 h-4 rounded-md border flex items-center justify-center shrink-0 {isChecked ? 'bg-[var(--accent)] border-[var(--accent)]' : 'border-white/20'}">
                      {#if isChecked}<Check class="w-3 h-3 text-[var(--accent-foreground)]" />{/if}
                    </span>
                  </button>
                {/each}
              </div>
            {/if}
          </div>
        </section>

        <section id="section-variables" class="glass-card rounded-2xl p-5 md:p-6 flex flex-col gap-5 scroll-mt-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
            <div class="min-w-0">
              <h2 class="text-base font-bold text-white tracking-tight">{tChar.variables.sectionTitle}</h2>
              <p class="text-xs text-white/50 truncate">{tChar.variables.sectionSubtitle}</p>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <div class="w-44">
                <SowSelect
                  bind:value={presetSelectValue}
                  options={[
                    { value: '', label: tChar.variables.presetPlaceholder },
                    ...VARIABLE_PRESETS.map((p, idx) => ({ value: `b:${idx}`, label: p.label })),
                    ...userVarPresets.map((p) => ({ value: `u:${p.name}`, label: p.name }))
                  ]}
                  onchange={(val) => handlePresetSelect(val)}
                />
              </div>

              <button
                type="button"
                onclick={addVariable}
                class="h-10 px-3 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus class="w-3.5 h-3.5 text-[var(--accent)]" />
                <span class="hidden sm:inline">{tChar.variables.addVariableButton}</span>
              </button>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onclick={saveUserPreset}
              class="h-9 px-3 rounded-xl bg-[var(--accent-soft)] hover:brightness-110 border border-[var(--accent-glow)] text-[11px] font-semibold text-[var(--accent-bright)] flex items-center gap-1.5 transition-all cursor-pointer"
              use:tooltip={{ text: tChar.variables.savePresetTitle, position: 'top' }}
            >
              <Save class="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{tChar.variables.savePresetButton}</span>
            </button>
            <button
              type="button"
              onclick={deleteUserPresetFlow}
              disabled={userVarPresets.length === 0}
              class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-white/80 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              use:tooltip={{ text: tChar.variables.deletePresetTooltip, position: 'top' }}
            >
              <Trash2 class="w-3.5 h-3.5 text-white/60" />
              <span>{tChar.variables.deletePresetTooltip}</span>
            </button>
            <button
              type="button"
              onclick={clearAllVariables}
              disabled={sowVariables.length === 0}
              class="h-9 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 text-[11px] font-semibold text-rose-200 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              use:tooltip={{ text: tChar.variables.clearAllButton, position: 'top' }}
            >
              <X class="w-3.5 h-3.5" />
              <span>{tChar.variables.clearAllButton}</span>
            </button>
          </div>

          <p class="text-[11px] text-white/40 leading-relaxed">
            {tChar.variables.helpTextPrefix} <span class="text-white/70 font-mono">{tChar.variables.helpTextHighlight}</span>{tChar.variables.helpTextSuffix}
          </p>

          {#if sowVariables.length === 0}
            <div class="py-8 text-center flex flex-col items-center justify-center gap-2 text-white/40">
              <Database class="w-8 h-8 text-white/20" />
              <p class="text-xs">{tChar.variables.emptyTitle}</p>
              <p class="text-[11px] text-white/30">{tChar.variables.emptySubtitle}</p>
            </div>
          {:else}
            <div class="flex flex-col gap-2">
              {#each sowVariables as v}
                {@const isOpen = expandedVarId === v.id}
                {@const hasTemplate = (v.prompt_template || '').trim().length > 0}
                {@const IconPreview = variableIconById(v.icon)}
                <div class="rounded-xl border transition-all {hasTemplate ? 'bg-black/25 border-white/10' : 'bg-amber-500/[0.06] border-amber-500/30'}">
                  <div class="grid grid-cols-12 gap-x-2 gap-y-2.5 items-start p-2.5">
                    <div class="col-span-12 sm:col-span-4 flex flex-col gap-1">
                      <span use:tooltip={{ text: tChar.variables.fieldNameHint, position: 'top' }} class="text-[10px] font-bold uppercase tracking-wider text-white/40 cursor-help w-fit">{tChar.variables.fieldNameLabel}</span>
                      <input
                        type="text"
                        bind:value={v.name}
                        placeholder={tChar.variables.varNamePlaceholder}
                        aria-label={tChar.variables.fieldNameLabel}
                        class="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 focus:border-[var(--accent)] text-xs font-mono text-white outline-none"
                      />
                    </div>
                    <div class="col-span-6 sm:col-span-4 flex flex-col gap-1">
                      <span use:tooltip={{ text: tChar.variables.fieldTypeHint, position: 'top' }} class="text-[10px] font-bold uppercase tracking-wider text-white/40 cursor-help w-fit">{tChar.variables.fieldTypeLabel}</span>
                      <SowSelect
                        bind:value={v.type}
                        wrapOptions
                        options={[
                          { value: 'memo', label: tChar.variables.types.memo, sublabel: tChar.variables.typeHints.memo },
                          { value: 'int', label: tChar.variables.types.int, sublabel: tChar.variables.typeHints.int },
                          { value: 'float', label: tChar.variables.types.float, sublabel: tChar.variables.typeHints.float },
                          { value: 'counter', label: tChar.variables.types.counter, sublabel: tChar.variables.typeHints.counter },
                          { value: 'enum', label: tChar.variables.types.enum, sublabel: tChar.variables.typeHints.enum },
                          { value: 'list', label: tChar.variables.types.list, sublabel: tChar.variables.typeHints.list },
                          { value: 'bool', label: tChar.variables.types.bool, sublabel: tChar.variables.typeHints.bool },
                          { value: 'date', label: tChar.variables.types.date, sublabel: tChar.variables.typeHints.date },
                        ]}
                        class="[&>button]:min-h-[32px] [&>button]:rounded-lg [&>button]:font-mono"
                      />
                    </div>
                    <div class="col-span-6 sm:col-span-3 flex flex-col gap-1">
                      <span use:tooltip={{ text: tChar.variables.fieldOwnerHint, position: 'top' }} class="text-[10px] font-bold uppercase tracking-wider text-white/40 cursor-help w-fit">{tChar.variables.fieldOwnerLabel}</span>
                      <SowSelect
                        bind:value={v.owner}
                        wrapOptions
                        options={[
                          { value: 'character', label: tChar.variables.owners.character, sublabel: tChar.variables.ownerHints.character },
                          { value: 'player', label: tChar.variables.owners.player, sublabel: tChar.variables.ownerHints.player },
                          { value: 'shared', label: tChar.variables.owners.shared, sublabel: tChar.variables.ownerHints.shared },
                        ]}
                        class="[&>button]:min-h-[32px] [&>button]:rounded-lg"
                      />
                    </div>
                    <div class="col-span-12 sm:col-span-1 flex sm:flex-col items-center sm:items-end justify-end gap-1">
                      <button
                        type="button"
                        onclick={() => (expandedVarId = isOpen ? null : v.id)}
                        class="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-white/70 transition-colors cursor-pointer"
                        use:tooltip={{ text: isOpen ? tChar.variables.collapsePromptTooltip : tChar.variables.expandPromptTooltip, position: 'top' }}
                        aria-label={isOpen ? tChar.variables.collapsePromptTooltip : tChar.variables.expandPromptTooltip}
                      >
                        <ChevronRight class="w-3.5 h-3.5 transition-transform {isOpen ? 'rotate-90' : ''}" />
                      </button>
                      <button
                        type="button"
                        onclick={() => removeVariable(v.id)}
                        class="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-300 transition-colors cursor-pointer"
                        use:tooltip={{ text: tChar.variables.deleteVarTooltip, position: 'top' }}
                        aria-label={tChar.variables.deleteVarTooltip}
                      >
                        <Trash2 class="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div class="col-span-12 sm:col-span-4 flex flex-col gap-1">
                      <span use:tooltip={{ text: tChar.variables.fieldValueHint, position: 'top' }} class="text-[10px] font-bold uppercase tracking-wider text-white/40 cursor-help w-fit">{tChar.variables.fieldValueLabel}</span>
                      {#if v.type === 'bool'}
                        <SowSelect
                          bind:value={v.value}
                          options={[
                            { value: true, label: tChar.variables.boolTrueLabel },
                            { value: false, label: tChar.variables.boolFalseLabel },
                          ]}
                          class="[&>button]:min-h-[32px] [&>button]:rounded-lg [&>button]:font-mono"
                        />
                      {:else if v.type === 'enum'}
                        <input
                          type="text"
                          bind:value={v.value}
                          placeholder={tChar.variables.enumValuePlaceholder}
                          aria-label={tChar.variables.fieldValueLabel}
                          class="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 focus:border-[var(--accent)] text-xs font-mono text-white outline-none"
                        />
                      {:else}
                        <input
                          type="text"
                          bind:value={v.value}
                          placeholder={v.type === 'list' ? tChar.variables.listValuePlaceholder : tChar.variables.varValuePlaceholder}
                          aria-label={tChar.variables.fieldValueLabel}
                          class="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 focus:border-[var(--accent)] text-xs font-mono text-white outline-none"
                        />
                      {/if}
                    </div>
                    <div class="col-span-6 sm:col-span-4 flex flex-col gap-1">
                      {#if v.type === 'int' || v.type === 'float' || v.type === 'counter' || (!v.type && typeof v.value === 'number')}
                        <span use:tooltip={{ text: tChar.variables.fieldBoundsHint, position: 'top' }} class="text-[10px] font-bold uppercase tracking-wider text-white/40 cursor-help w-fit">{tChar.variables.fieldBoundsLabel}</span>
                        <div class="flex items-center gap-1">
                          <SowSpinBox
                            min={-999999}
                            max={999999}
                            step={1}
                            bind:value={v.min}
                            ariaLabel={tChar.variables.minAriaLabel}
                            placeholder={tChar.variables.minPlaceholder}
                            class="max-w-28"
                          />
                          <span class="text-white/30 text-xs">/</span>
                          <SowSpinBox
                            min={-999999}
                            max={999999}
                            step={1}
                            bind:value={v.max}
                            ariaLabel={tChar.variables.maxAriaLabel}
                            placeholder={tChar.variables.maxPlaceholder}
                            class="max-w-28"
                          />
                        </div>
                      {:else}
                        <span use:tooltip={{ text: tChar.variables.fieldCategoryHint, position: 'top' }} class="text-[10px] font-bold uppercase tracking-wider text-white/40 cursor-help w-fit">{tChar.variables.fieldCategoryLabel}</span>
                        <input
                          type="text"
                          bind:value={v.category}
                          placeholder={tChar.variables.categoryPlaceholder}
                          aria-label={tChar.variables.fieldCategoryLabel}
                          class="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 focus:border-[var(--accent)] text-xs text-white outline-none"
                        />
                      {/if}
                    </div>
                    <div class="col-span-6 sm:col-span-4 flex flex-col gap-1">
                      <span use:tooltip={{ text: tChar.variables.fieldIconHint, position: 'top' }} class="text-[10px] font-bold uppercase tracking-wider text-white/40 cursor-help w-fit">{tChar.variables.fieldIconLabel}</span>
                      <div class="flex items-center gap-1.5">
                        <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/40 border border-white/10 text-white/70">
                          {#if IconPreview}
                            <IconPreview class="w-4 h-4" />
                          {:else}
                            <span class="text-[10px] text-white/25">—</span>
                          {/if}
                        </span>
                        <SowSelect
                          bind:value={v.icon}
                          searchable
                          placeholder={tChar.variables.fieldIconPlaceholder}
                          options={[
                            { value: '', label: tChar.variables.fieldIconPlaceholder },
                            ...VARIABLE_ICONS.map((e) => ({ value: e.id, label: e.id })),
                          ]}
                          class="[&>button]:min-h-[32px] [&>button]:rounded-lg [&>button]:font-mono"
                        />
                      </div>
                    </div>
                  </div>
                  {#if isOpen}
                    <div class="px-2.5 pb-2.5 flex flex-col gap-2">
                      <span use:tooltip={{ text: tChar.variables.fieldTemplateHint, position: 'top' }} class="text-[10px] font-bold uppercase tracking-wider cursor-help w-fit {hasTemplate ? 'text-white/40' : 'text-amber-300/90'}">
                        {hasTemplate ? tChar.variables.promptLabelPresent : tChar.variables.promptLabelMissing}
                      </span>
                      <textarea
                        rows="2"
                        bind:value={v.prompt_template}
                        use:autogrow
                        placeholder={tChar.variables.promptTemplatePlaceholder}
                        aria-label={tChar.variables.promptLabelPresent}
                        class="w-full p-2.5 rounded-lg bg-black/40 border border-white/10 focus:border-[var(--accent)] text-xs text-white/90 placeholder:text-white/25 outline-none resize-none overflow-hidden leading-relaxed"
                      ></textarea>
                      {#if v.type === 'enum'}
                        <span use:tooltip={{ text: tChar.variables.fieldOptionsHint, position: 'top' }} class="text-[10px] font-bold uppercase tracking-wider text-white/40 cursor-help w-fit">{tChar.variables.enumOptionsPlaceholder}</span>
                        <input
                          type="text"
                          value={(v.options || []).join(', ')}
                          placeholder={tChar.variables.enumOptionsPlaceholder}
                          aria-label={tChar.variables.enumOptionsPlaceholder}
                          oninput={(e) => {
                            const raw = (e.target as HTMLInputElement).value;
                            (v as any).options = raw.split(',').map((s) => s.trim()).filter(Boolean);
                          }}
                          class="w-full p-2 rounded-lg bg-black/40 border border-white/10 focus:border-[var(--accent)] text-xs text-white/90 placeholder:text-white/25 outline-none"
                        />
                      {/if}
                      {#if v.type === 'memo' || v.type === 'str'}
                        <div class="flex items-center gap-2 text-[11px] text-white/50">
                          <span use:tooltip={{ text: tChar.variables.fieldMaxLenHint, position: 'top' }} class="cursor-help">{tChar.variables.maxLenLabel}</span>
                          <input
                            type="number"
                            min="40"
                            max="2000"
                            step="20"
                            bind:value={v.maxLen}
                            aria-label={tChar.variables.maxLenLabel}
                            class="w-20 px-2 py-1 rounded-lg bg-black/40 border border-white/10 text-xs text-white outline-none"
                          />
                        </div>
                      {/if}
                      {#if v.type === 'int' || v.type === 'float' || v.type === 'counter'}
                        <div class="flex flex-col gap-1">
                          <span use:tooltip={{ text: tChar.variables.fieldCategoryHint, position: 'top' }} class="text-[10px] font-bold uppercase tracking-wider text-white/40 cursor-help w-fit">{tChar.variables.fieldCategoryLabel}</span>
                          <input
                            type="text"
                            bind:value={v.category}
                            placeholder={tChar.variables.categoryPlaceholder}
                            aria-label={tChar.variables.fieldCategoryLabel}
                            class="w-full sm:max-w-64 px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 focus:border-[var(--accent)] text-xs text-white outline-none"
                          />
                        </div>
                      {/if}
                      <div class="flex flex-wrap items-center gap-3 text-[11px] text-white/60">
                        <label class="flex items-center gap-1.5 cursor-pointer" use:tooltip={{ text: tChar.variables.fieldHiddenPromptHint, position: 'top' }}>
                          <input type="checkbox" bind:checked={v.hidden_from_prompt} class="accent-amber-400" />
                          <span>{tChar.variables.hideFromPrompt}</span>
                        </label>
                        <label class="flex items-center gap-1.5 cursor-pointer" use:tooltip={{ text: tChar.variables.fieldHiddenHudHint, position: 'top' }}>
                          <input type="checkbox" bind:checked={v.hidden_from_hud} class="accent-amber-400" />
                          <span>{tChar.variables.hideFromHud}</span>
                        </label>
                      </div>
                    </div>
                  {:else if !hasTemplate}
                    <button
                      type="button"
                      onclick={() => (expandedVarId = v.id)}
                      class="mx-2.5 mb-2.5 text-left text-[11px] text-amber-300/90 hover:text-amber-200 cursor-pointer"
                    >
                      {tChar.variables.addPromptButton}
                    </button>
                  {/if}
                </div>
              {/each}
            </div>
          {/if}
        </section>

        <section id="section-metadata" class="glass-card rounded-2xl p-5 md:p-6 flex flex-col gap-5 scroll-mt-4">
          <div class="border-b border-white/[0.08] pb-4">
            <div class="min-w-0">
              <h2 class="text-base font-bold text-white tracking-tight">{tChar.metadata.sectionTitle}</h2>
              <p class="text-xs text-white/50 truncate">{tChar.metadata.sectionSubtitle}</p>
            </div>
          </div>

          
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <span class="block text-[11px] font-bold uppercase tracking-wider text-white/60 mb-1.5">
                {tChar.metadata.tagsLabel}
              </span>
              {#if splitTags(charTags).length > 0}
                <div class="flex flex-wrap gap-1.5 mb-2">
                  {#each splitTags(charTags) as tag}
                    <span class="px-2.5 py-1 rounded-full text-[11px] border border-[var(--accent-glow)] bg-[var(--accent-soft)] text-white flex items-center gap-1">
                      #{tag}
                      <button
                        type="button"
                        onclick={() => removeEditorTag(tag)}
                        class="hover:text-rose-300 cursor-pointer"
                        aria-label="remove tag"
                      >
                        <X class="w-3 h-3" />
                      </button>
                    </span>
                  {/each}
                </div>
              {/if}
              <div class="flex gap-2">
                <input
                  type="text"
                  bind:value={newTagText}
                  placeholder={tChar.metadata.tagsPlaceholder}
                  oninput={handleTagInput}
                  onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addEditorTag(); } }}
                  class="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-black/30 border border-white/10 focus:border-[var(--accent)] text-xs text-white placeholder:text-white/25 outline-none transition-colors"
                />
                <button
                  type="button"
                  onclick={() => addEditorTag()}
                  class="h-[34px] w-[34px] shrink-0 rounded-xl bg-white/[0.05] hover:bg-[var(--accent-soft)] border border-white/10 hover:border-[var(--accent-glow)] text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="add tag"
                >
                  <Plus class="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <span class="block text-[11px] font-bold uppercase tracking-wider text-white/60 mb-1.5">
                {tChar.metadata.creatorLabel}
              </span>
              <input
                type="text"
                bind:value={charCreator}
                placeholder={tChar.metadata.creatorPlaceholder}
                class="w-full px-3.5 py-2 rounded-xl bg-black/30 border border-white/10 focus:border-[var(--accent)] text-xs text-white placeholder:text-white/25 outline-none transition-colors"
              />
            </div>

            <div>
              <span class="block text-[11px] font-bold uppercase tracking-wider text-white/60 mb-1.5">
                {tChar.metadata.versionLabel}
              </span>
              <input
                type="text"
                bind:value={charVersion}
                placeholder={tChar.metadata.versionPlaceholder}
                class="w-full px-3.5 py-2 rounded-xl bg-black/30 border border-white/10 focus:border-[var(--accent)] text-xs font-mono text-white placeholder:text-white/25 outline-none transition-colors"
              />
            </div>
          </div>

          
          <div>
            <div class="flex justify-between items-center mb-1.5">
              <span class="text-[11px] font-bold uppercase tracking-wider text-white/60">
                {tChar.metadata.notesLabel}
              </span>
              <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.04] text-white/50" title={tokenHint(charCreatorNotes)}>
                {tChar.general.tokensCount.replace('{count}', tokenText(charCreatorNotes))}
              </span>
            </div>
            <textarea
              rows="3"
              bind:value={charCreatorNotes}
              use:autogrow
              placeholder={tChar.metadata.notesPlaceholder}
              class="w-full p-3 rounded-xl bg-black/30 border border-white/10 focus:border-[var(--accent)] text-xs text-white/90 placeholder:text-white/25 outline-none font-mono resize-none overflow-hidden leading-relaxed transition-colors shadow-inner"
            ></textarea>
          </div>

        </section>
      </div>
    </main>
  </div>
</div>


{#if isPreviewModalOpen}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200"
  >
    <div
      class="w-full max-w-3xl max-h-[85vh] rounded-2xl bg-[#14141c] border border-white/15 shadow-2xl flex flex-col overflow-hidden"
    >
      
      <div class="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
        <div class="flex items-center gap-2.5">
          <div class="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
            <Eye class="w-4 h-4" />
          </div>
          <div>
            <h3 class="text-sm font-bold text-white">{tChar.preview.modalTitle}</h3>
            <p class="text-[11px] text-white/40">{tChar.preview.modalSubtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onclick={() => (isPreviewModalOpen = false)}
          class="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      
      <div class="p-6 overflow-y-auto flex-1 font-mono text-xs text-white/85 leading-relaxed whitespace-pre-wrap select-text bg-black/40">
        {previewPromptCompiled}
      </div>

      
      <div class="px-6 py-3.5 border-t border-white/10 flex items-center justify-between bg-white/[0.02]">
        <div class="flex items-center gap-3 text-xs text-white/50">
          <span title={characterTokensApprox ? i18n.t.common.approxHint : undefined}>{tChar.preview.totalTokens.replace('{count}', `${characterTokensApprox ? '≈' : ''}${characterTokenCount}`)}</span>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            onclick={copyCompiledPrompt}
            class="px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Copy class="w-3.5 h-3.5" />
            <span>{tChar.preview.copyButton}</span>
          </button>
          <button
            type="button"
            onclick={() => (isPreviewModalOpen = false)}
            class="px-4 py-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] text-xs font-bold transition-all cursor-pointer"
          >
            {tChar.preview.closeButton}
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}
