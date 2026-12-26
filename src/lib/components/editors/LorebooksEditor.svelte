<script lang="ts">
  import { version as appVersion } from '../../../../package.json';
  import { settingsStore } from '../../stores/settings.svelte';
  import SowSearch from '../ui/SowSearch.svelte';
  import { i18n } from '../../i18n/translations.svelte';
  import { sow_toast } from '../../stores/toast.svelte';
  import { tokenStore } from '../../stores/tokens.svelte';
  import { dialogStore } from '../../stores/dialog.svelte';
  import { tooltip } from '../../utils/tooltip';
  import { auto_grow } from '../../utils/autogrow';
  import SowSelect from '../ui/SowSelect.svelte';
  import SowSpinBox from '../ui/SowSpinBox.svelte';
  import type { LorebookEntry } from '../../types/contracts';
  import { normalizeBookEntries, mapImportedEntry } from '../../lorebook-entry-utils';
  import { moveLorebookEntry, sortLorebookEntriesByPriority } from '../../utils/lorebook-order';
  import { saveExportedText } from '../../utils/saveExport';
  import { pickFile } from '../../utils/fileDialog';
  import { fileNameFromPath, readFileTextFromPath } from '../../utils/file-content';
  import { isTauri } from '../../ipc';
  import {
    BookOpen,
    Plus,
    Trash2,
    Save,
    Check,
    ArrowLeft,
    Upload,
    Download,
    Search,
    X,
    Sliders,
    Zap,
    Hash,
    Clock,
    Repeat,
    Calendar,
    SlidersHorizontal,
    Pencil,
    HelpCircle,
    GripVertical,
  } from 'lucide-svelte';
  interface Props {
    initialBookKey?: string | null;
    onBack?: () => void;
  }
  let { initialBookKey = null, onBack }: Props = $props();
  let lorebookFileInput: HTMLInputElement | null = $state(null);
  let selectedBookKey = $state<string>('');
  let bookName = $state('');
  let bookDepth = $state<number>(3);
  let bookRecursive = $state<boolean>(true);
  let bookRecursionDepth = $state<number>(2);
  let bookEntries = $state<LorebookEntry[]>([]);
  let selectedEntryUid = $state<number | null>(null);
  let dragUid = $state<number | null>(null);
  let isSaving = $state(false);
  let entryFilter = $state('');
  let triggerFilter = $state<string>('all');
  let entryName = $state('');
  let entryContent = $state('');
  let entryTriggerType = $state<'keyword' | 'always_on' | 'random' | 'chain' | 'range'>('keyword');
  let entryInjection = $state<'passive' | 'active'>('passive');
  let entryKeys = $state('');
  let entryExcludeKeys = $state('');
  let entrySticky = $state<number>(0);
  let entryCooldown = $state<number>(0);
  let entryDelay = $state<number>(0);
  let entryChainDelay = $state<number>(0);
  let entryChainRepeat = $state<boolean>(false);
  let entryProbability = $state<number>(100);
  let entryEnabled = $state<boolean>(true);
  let entryDepth = $state<number | null>(null);
  let entryMinMsg = $state<number>(0);
  let entryMaxMsg = $state<number>(0);
  let entryDependsOn = $state<string>('');
  let entrySecondaryKeys = $state('');
  let entrySelective = $state(false);
  let entrySelectiveLogic = $state<string>('0');
  let entryOrder = $state<number>(100);
  let entryMatchWhole = $state(false);
  let entryCaseSensitive = $state(false);
  let entryUseRegex = $state(false);
  const booksMap = $derived(settingsStore.userData?.lorebooks || {});
  const TRIGGER_TYPES = $derived([
    {
      id: 'keyword',
      label: i18n.t.editorLorebooks.editor.trigKeywordLabel,
      badge: i18n.t.editorLorebooks.editor.trigKeywordBadge,
      icon: Hash,
      color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
    },
    {
      id: 'always_on',
      label: i18n.t.editorLorebooks.editor.trigAlwaysLabel,
      badge: i18n.t.editorLorebooks.editor.trigAlwaysBadge,
      icon: Zap,
      color: 'text-amber-400 bg-amber-500/10 border-amber-500/25',
    },
    {
      id: 'random',
      label: i18n.t.editorLorebooks.editor.trigRandomLabel,
      badge: i18n.t.editorLorebooks.editor.trigRandomBadge,
      icon: Repeat,
      color: 'text-pink-400 bg-pink-500/10 border-pink-500/25',
    },
    {
      id: 'chain',
      label: i18n.t.editorLorebooks.editor.trigChainLabel,
      badge: i18n.t.editorLorebooks.editor.trigChainBadge,
      icon: Clock,
      color: 'text-purple-400 bg-purple-500/10 border-purple-500/25',
    },
    {
      id: 'range',
      label: i18n.t.editorLorebooks.editor.trigRangeLabel,
      badge: i18n.t.editorLorebooks.editor.trigRangeBadge,
      icon: Calendar,
      color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/25',
    },
  ]);
  const triggerHints = $derived<Record<string, string>>({
    keyword: i18n.t.editorLorebooks.editor.trigKeywordHint,
    always_on: i18n.t.editorLorebooks.editor.trigAlwaysHint,
    random: i18n.t.editorLorebooks.editor.trigRandomHint,
    chain: i18n.t.editorLorebooks.editor.trigChainHint,
    range: i18n.t.editorLorebooks.editor.trigRangeHint,
  });
  const chainParentOptions = $derived(
    [
      { value: '', label: i18n.t.editorLorebooks.editor.chainNone },
      ...bookEntries
        .filter((e) => e.uid !== selectedEntryUid)
        .map((e) => ({
          value: String(e.uid),
          label: `${e.name || i18n.t.editorLorebooks.editor.untitled} (#${e.uid})`,
        })),
    ]
  );
  let initialBookApplied = false;
  $effect(() => {
    if (initialBookApplied) return;
    if (initialBookKey && booksMap[initialBookKey] && selectedBookKey !== initialBookKey) {
      initialBookApplied = true;
      selectBook(initialBookKey);
      return;
    }
    const keys = Object.keys(booksMap);
    if (keys.length > 0) {
      initialBookApplied = true;
      selectBook(keys[0]);
    }
  });
  function joinKeyList(keys: unknown, regex: boolean): string {
    return Array.isArray(keys) ? keys.map((k) => String(k)).join(regex ? '\n' : ', ') : '';
  }
  function splitKeyList(value: string, regex: boolean): string[] {
    const parts = regex ? value.split(/\r?\n/) : value.split(',');
    return parts.map((k) => k.trim()).filter(Boolean);
  }
  function reformatKeySeparators(regexMode: boolean) {

    const splitRe = regexMode ? /,/ : /\r?\n/;
    const join = regexMode ? '\n' : ', ';
    const convert = (value: string) =>
      value.split(splitRe).map((k) => k.trim()).filter(Boolean).join(join);
    entryKeys = convert(entryKeys);
    entryExcludeKeys = convert(entryExcludeKeys);
    entrySecondaryKeys = convert(entrySecondaryKeys);
  }
  const shortKeys = $derived.by(() => {
    if (entryUseRegex) return [];
    return splitKeyList(entryKeys, false).filter((k) => k.length <= 2);
  });
  function selectBook(key: string) {
    if (selectedBookKey && selectedBookKey !== key) {
      syncCurrentEntryToMemory();
      if (booksMap[selectedBookKey]) persistBook(false);
    }
    selectedBookKey = key;
    const b = booksMap[key];
    if (b) {
      bookName = b.name || key;
      bookDepth = b.n_depth ?? 3;
      bookRecursive = b.recursive_scanning ?? true;
      bookRecursionDepth = b.recursion_depth ?? 2;
      const { entries, migratedChains } = normalizeBookEntries(
        Array.isArray(b.entries) ? b.entries : []
      );
      bookEntries = sortLorebookEntriesByPriority(entries);
      if (migratedChains > 0) {
        console.info(`[lorebook] migrated ${migratedChains} chain parent name(s) to uid in "${key}" (saved on next book save).`);
      }
      if (bookEntries.length > 0 && bookEntries[0].uid !== undefined) {
        selectEntry(bookEntries[0].uid as number);
      } else {
        selectedEntryUid = null;
      }
    }
  }
  function entryTrigger(entry: any): string {
    return entry?.trigger_type || (entry?.constant === true ? 'always_on' : 'keyword');
  }
  function selectEntry(uid: number) {
    const entry = bookEntries.find((e) => e.uid === uid);
    if (!entry) return;
    selectedEntryUid = uid;
    entryName = entry.name || '';
    entryContent = entry.content || '';
    entryTriggerType = entryTrigger(entry) as any;
    entryInjection = (entry.injection_behavior as any) || 'passive';
    entrySticky = entry.sticky ?? 0;
    entryCooldown = entry.cooldown ?? 0;
    entryDelay = entry.delay ?? 0;
    entryChainDelay = entry.chain_delay ?? entry.delay ?? 0;
    entryChainRepeat = entry.chain_repeat === true;
    entryProbability = entry.probability ?? 100;
    entryEnabled = entry.enabled !== false;
    entryDepth = typeof entry.depth === 'number' ? entry.depth : null;
    entryMinMsg = entry.min_msg ?? 0;
    entryMaxMsg = entry.max_msg ?? 0;
    entryDependsOn = typeof entry.depends_on === 'number' ? String(entry.depends_on) : '';
    entryUseRegex = entry.use_regex === true;
    entryKeys = joinKeyList(entry.key, entryUseRegex);
    entryExcludeKeys = joinKeyList(entry.exclude_key, entryUseRegex);
    entrySecondaryKeys = joinKeyList(entry.keysecondary, entryUseRegex);
    entrySelective = entry.selective === true;
    entrySelectiveLogic = String(entry.selective_logic ?? 0);
    entryOrder = typeof entry.order === 'number' ? entry.order : 100;
    entryMatchWhole = entry.match_whole_words === true;
    entryCaseSensitive = entry.case_sensitive === true;
  }
  function syncCurrentEntryToMemory() {
    if (selectedEntryUid === null) return;
    const index = bookEntries.findIndex((e) => e.uid === selectedEntryUid);
    if (index !== -1) {
      bookEntries[index] = {
        ...bookEntries[index],
        name: entryName,
        content: entryContent,
        trigger_type: entryTriggerType,
        injection_behavior: entryInjection,
        key: splitKeyList(entryKeys, entryUseRegex),
        keysecondary: splitKeyList(entrySecondaryKeys, entryUseRegex),
        exclude_key: splitKeyList(entryExcludeKeys, entryUseRegex),
        selective: entrySelective,
        selective_logic: Number(entrySelectiveLogic) || 0,
        order: entryOrder,
        match_whole_words: entryMatchWhole,
        case_sensitive: entryCaseSensitive,
        use_regex: entryUseRegex,
        sticky: entrySticky,
        cooldown: entryCooldown,
        delay: entryDelay,
        chain_delay: entryChainDelay,
        chain_repeat: entryChainRepeat,
        probability: entryProbability,
        enabled: entryEnabled,
        depth: entryDepth ?? undefined,
        min_msg: entryMinMsg,
        max_msg: entryMaxMsg,
        depends_on: entryDependsOn.trim() !== '' ? Number(entryDependsOn) : undefined,
      };
      bookEntries = [...bookEntries];
    }
  }
  function addLorebookEntry() {
    syncCurrentEntryToMemory();
    const maxUid = bookEntries.reduce((m, e) => (typeof e.uid === 'number' && e.uid > m ? e.uid : m), 0);
    const newUid = maxUid > 0 ? maxUid + 1 : Date.now();
    const newEntry: LorebookEntry = {
      uid: newUid,
      name: i18n.t.editorLorebooks.editor.newEntryName.replace('{n}', String(bookEntries.length + 1)),
      content: '',
      trigger_type: 'keyword',
      injection_behavior: 'passive',
      key: [],
      keysecondary: [],
      exclude_key: [],
      selective: false,
      selective_logic: 0,
      order: 100,
      match_whole_words: false,
      case_sensitive: false,
      use_regex: false,
      probability: 100,
      enabled: true,
    };
    bookEntries = [...bookEntries, newEntry];
    selectEntry(newUid);
    sow_toast(i18n.t.editorLorebooks.editor.toastEntryAdded, i18n.t.editorLorebooks.editor.toastLorebook, 'info', 1600);
  }
  function toggleEntryEnabled(uid: number) {
    syncCurrentEntryToMemory();
    const index = bookEntries.findIndex((e) => e.uid === uid);
    if (index === -1) return;
    const next = bookEntries[index].enabled === false;
    bookEntries[index] = { ...bookEntries[index], enabled: next };
    bookEntries = [...bookEntries];
    if (selectedEntryUid === uid) entryEnabled = next;
    if (selectedBookKey) {
      settingsStore.saveLorebook(selectedBookKey, {
        name: bookName,
        n_depth: bookDepth,
        recursive_scanning: bookRecursive,
        recursion_depth: bookRecursionDepth,
        entries: [...bookEntries],
      });
    }
  }
  function removeLorebookEntry(uid: number) {
    bookEntries = bookEntries.filter((e) => e.uid !== uid);
    if (selectedEntryUid === uid) {
      if (bookEntries.length > 0) {
        selectEntry(bookEntries[0].uid ?? 0);
      } else {
        selectedEntryUid = null;
      }
    }
    sow_toast(i18n.t.editorLorebooks.editor.toastEntryRemoved, i18n.t.editorLorebooks.editor.toastLorebook, 'info', 1600);
  }
  function reorderEntryByUid(dragId: number, targetId: number): boolean {
    const next = moveLorebookEntry(bookEntries, dragId, targetId);
    if (!next) return false;
    bookEntries = next;
    if (selectedEntryUid !== null) {
      const selected = next.find((e) => e.uid === selectedEntryUid);
      if (selected && typeof selected.order === 'number') entryOrder = selected.order;
    }
    return true;
  }
  function startEntryDrag(uid: number, e: PointerEvent) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    syncCurrentEntryToMemory();
    dragUid = uid;
    let dragMoved = false;
    const move = (ev: PointerEvent) => {
      if (dragUid === null) return;
      const el = document
        .elementFromPoint(ev.clientX, ev.clientY)
        ?.closest?.('[data-entry-uid]') as HTMLElement | null;
      if (!el || el.dataset.entryUid === undefined) return;
      const target = Number(el.dataset.entryUid);
      if (!Number.isFinite(target) || target === dragUid) return;
      if (reorderEntryByUid(dragUid, target)) dragMoved = true;
    };
    const up = () => {
      dragUid = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (dragMoved) persistBook(false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }
  function moveEntryWithKeyboard(uid: number, e: KeyboardEvent) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    e.stopPropagation();
    const index = visibleEntries.findIndex((entry) => entry.uid === uid);
    if (index < 0) return;
    const neighbour = visibleEntries[index + (e.key === 'ArrowUp' ? -1 : 1)];
    if (!neighbour || neighbour.uid === undefined) return;
    syncCurrentEntryToMemory();
    if (reorderEntryByUid(uid, neighbour.uid)) persistBook(false);
  }
  function persistBook(notify: boolean): boolean {
    syncCurrentEntryToMemory();
    if (!selectedBookKey) return false;
    settingsStore.saveLorebook(selectedBookKey, {
      name: bookName,
      n_depth: bookDepth,
      recursive_scanning: bookRecursive,
      recursion_depth: bookRecursionDepth,
      entries: [...bookEntries],
    });
    if (!notify) return true;
    isSaving = true;
    sow_toast(i18n.t.editorLorebooks.editor.toastBookSaved.replace('{name}', bookName || selectedBookKey), i18n.t.editorLorebooks.editor.toastLorebooks, 'success', 2000);
    setTimeout(() => {
      isSaving = false;
    }, 1800);
    return true;
  }
  function handleSaveBook() {
    persistBook(true);
  }
  async function createNewBook() {
    const name = await dialogStore.prompt(
      i18n.t.editorLorebooks.editor.newBookDlgTitle,
      i18n.t.editorLorebooks.editor.newBookDlgText,
      '',
      i18n.t.editorLorebooks.editor.newBookDlgPh
    );
    if (name && name.trim()) {
      const key = name.trim();
      if (booksMap[key]) {
        const overwrite = await dialogStore.confirm(
          i18n.t.editorLorebooks.editor.newBookDlgTitle,
          `${i18n.t.editorLorebooks.editor.newBookDlgText} "${key}"`,
        );
        if (!overwrite) return;
      }
      selectedBookKey = key;
      bookName = key;
      bookDepth = 3;
      bookRecursive = true;
      bookRecursionDepth = 2;
      bookEntries = [];
      selectedEntryUid = null;
      handleSaveBook();
    }
  }
  async function renameBook() {
    const newName = await dialogStore.prompt(
      i18n.t.editorLorebooks.editor.renameDlgTitle,
      i18n.t.editorLorebooks.editor.renameDlgText,
      bookName || selectedBookKey
    );
      if (newName && newName.trim() && newName.trim() !== selectedBookKey) {
        const oldKey = selectedBookKey;
        const newKey = newName.trim();
        if (booksMap[newKey]) {
          const overwrite = await dialogStore.confirm(
            i18n.t.editorLorebooks.editor.renameDlgTitle,
            `${i18n.t.editorLorebooks.editor.renameDlgText} "${newKey}"`,
          );
          if (!overwrite) return;
        }
        syncCurrentEntryToMemory();
        const currentData = {
          name: newKey,
          n_depth: bookDepth,
          recursive_scanning: bookRecursive,
          recursion_depth: bookRecursionDepth,
          entries: [...bookEntries],
        };
        const { touched } = await settingsStore.renameLorebook(oldKey, newKey, currentData);
        selectedBookKey = newKey;
        bookName = newKey;
        const msg = i18n.t.editorLorebooks.editor.toastRenamed.replace('{name}', newKey);
        sow_toast(
          touched > 0
            ? `${msg} (${touched})`
            : msg,
          i18n.t.editorLorebooks.editor.toastLorebooks,
          'success',
          2000
        );
      }
  }
  async function handleDeleteBook() {
    const confirmed = await dialogStore.confirm(
      i18n.t.editorLorebooks.editor.deleteDlgTitle,
      i18n.t.editorLorebooks.editor.deleteDlgText.replace('{name}', bookName || selectedBookKey)
    );
    if (confirmed) {
      const deletedKey = selectedBookKey;
      selectedBookKey = '';
      settingsStore.deleteLorebook(deletedKey);
      const remaining = Object.keys(settingsStore.userData?.lorebooks || {});
      if (remaining.length > 0) {
        selectBook(remaining[0]);
      } else {
        bookName = '';
        bookEntries = [];
        selectedEntryUid = null;
      }
      sow_toast(i18n.t.editorLorebooks.editor.toastDeleted.replace('{name}', deletedKey), i18n.t.editorLorebooks.editor.toastLorebooks, 'info', 2000);
    }
  }
  async function handleExportJson() {
    syncCurrentEntryToMemory();
    const data = {
      name: bookName,
      description: `Exported from Soul of Waifu v${appVersion}`,
      scan_depth: bookDepth,
      recursive_scanning: bookRecursive,
      recursion_depth: bookRecursionDepth,
      entries: bookEntries.map((e) => ({
        uid: e.uid,
        name: e.name,
        content: e.content || '',
        key: e.key || [],
        keysecondary: e.keysecondary || [],
        exclude_key: e.exclude_key || [],
        constant: e.trigger_type === 'always_on',
        selective: e.selective === true,
        selectiveLogic: e.selective_logic ?? 0,
        order: e.order ?? 100,
        use_regex: e.use_regex === true,
        case_sensitive: e.case_sensitive === true,
        match_whole_words: e.match_whole_words === true,

        position: e.injection_behavior === 'active' ? 1 : 0,
        probability: e.probability ?? 100,
        enabled: e.enabled !== false,
        sticky: e.sticky ?? 0,
        cooldown: e.cooldown ?? 0,
        delay: e.delay ?? 0,
        scan_depth: typeof e.depth === 'number' ? e.depth : null,
        trigger_type: e.trigger_type || 'keyword',
        injection_behavior: e.injection_behavior || 'passive',
        min_msg: e.min_msg ?? 0,
        max_msg: e.max_msg ?? 0,
        chain_delay: e.chain_delay ?? 0,
        chain_repeat: e.chain_repeat === true,
        depends_on: e.depends_on,
      })),
    };
    const fileName = `${(bookName || 'lorebook').replace(/\s+/g, '_')}.json`;
    const saved = await saveExportedText(fileName, JSON.stringify(data, null, 2), {
      title: i18n.t.editorLorebooks.editor.exportTitle,
      filterName: 'JSON',
      extensions: ['json'],
      mime: 'application/json',
    });
    if (!saved) return;
    sow_toast(i18n.t.editorLorebooks.editor.toastExported, i18n.t.editorLorebooks.editor.toastExportTitle, 'success', 2000);
  }
  function handleImportJson(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      applyImportedLorebookJson(event.target?.result as string, file.name);
    };
    reader.readAsText(file);
    input.value = '';
  }



  async function browseLorebookJson() {
    if (isTauri()) {
      try {
        const selected = await pickFile({
          title: i18n.t.editorLorebooks.editor.importTitle,
          filters: [{ name: 'JSON', extensions: ['json'] }],
        });
        if (!selected) return;
        const text = await readFileTextFromPath(selected);
        applyImportedLorebookJson(text, fileNameFromPath(selected));
      } catch (err) {
        console.error('Failed to import lorebook JSON', err);
        sow_toast(i18n.t.editorLorebooks.editor.toastParseError, i18n.t.editorLorebooks.editor.toastImportTitle, 'error', 3000);
      }
      return;
    }
    lorebookFileInput?.click();
  }

  function applyImportedLorebookJson(text: string, sourceName: string) {
    try {
      const raw = JSON.parse(text);
      const root = raw?.character_book ?? raw ?? {};
      bookName = root.name || root.title || sourceName.replace(/\.[^/.]+$/, '');
      selectedBookKey = bookName;
      bookDepth = root.scan_depth ?? root.n_depth ?? 3;
      bookRecursive = root.recursive_scanning ?? true;
      bookRecursionDepth = root.recursion_depth ?? 2;
      const rawEntries = root.entries ?? root.items ?? [];
      const items: any[] =
        Array.isArray(rawEntries)
          ? rawEntries
          : rawEntries && typeof rawEntries === 'object'
            ? Object.keys(rawEntries)
                .sort((a, b) => {
                  const na = /^\d+$/.test(a) ? parseInt(a, 10) : 0;
                  const nb = /^\d+$/.test(b) ? parseInt(b, 10) : 0;
                  return na - nb;
                })
                .map((k) => rawEntries[k])
            : [];
      const uidBase = Date.now();
      const mapped = items.map((en: any, idx: number) =>
        mapImportedEntry(
          en,
          idx,
          uidBase,
          (n) => i18n.t.editorLorebooks.editor.importEntryName.replace('{n}', String(n))
        )
      );
      const norm = normalizeBookEntries(mapped.map((m) => m.entry));
      bookEntries = sortLorebookEntriesByPriority(norm.entries);
      const always = mapped.filter((m) => m.alwaysOn).length;
      const skipped = items.length - bookEntries.length;
      const warnings = mapped.flatMap((m) => m.warnings || []);
      if (warnings.length > 0) {
        console.warn(`[lorebook] import warnings in "${bookName}":`, warnings);
      }
      if (bookEntries.length > 0 && bookEntries[0].uid !== undefined) {
        selectEntry(bookEntries[0].uid as number);
      } else {
        selectedEntryUid = null;
      }
      handleSaveBook();
      const summary = i18n.t.editorLorebooks.editor.importSummary
        .replace('{n}', String(bookEntries.length))
        .replace('{always}', String(always))
        .replace('{skipped}', String(skipped));
      sow_toast(
        warnings.length > 0
          ? `${summary} ${i18n.t.editorLorebooks.editor.importWarnings.replace('{n}', String(warnings.length))}`
          : summary,
        i18n.t.editorLorebooks.editor.toastImportTitle,
        warnings.length > 0 ? 'warning' : 'success',
        warnings.length > 0 ? 4000 : 2500,
      );
    } catch (err) {
      console.error('Failed to parse lorebook JSON', err);
      sow_toast(i18n.t.editorLorebooks.editor.toastParseError, i18n.t.editorLorebooks.editor.toastImportTitle, 'error', 3000);
    }
  }
  const visibleEntries = $derived.by(() => {
    let list = bookEntries;
    if (triggerFilter !== 'all') {
      list = list.filter((e) => entryTrigger(e) === triggerFilter);
    }
    const q = entryFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter((e) => {
      const keys = Array.isArray(e.key) ? e.key.join(' ') : '';
      return `${e.name || ''}\n${e.content || ''}\n${keys}`.toLowerCase().includes(q);
    });
  });
  const totalTokens = $derived.by(() => {
    return bookEntries.reduce((acc, e) => acc + tokenStore.count(e.content || ''), 0);
  });
  const totalTokensApprox = $derived.by(() => {
    return bookEntries.some((e) => tokenStore.approximate(e.content || ''));
  });
  const tokenText = (text: string | null | undefined) =>
    `${tokenStore.approximate(text) ? '≈' : ''}${tokenStore.count(text)}`;
  const tokenHint = (text: string | null | undefined) =>
    tokenStore.approximate(text) ? i18n.t.common.approxHint : undefined;
</script>
<div class="h-full flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] overflow-hidden font-sans">
  <header
    class="min-h-14 border-b border-[var(--glass-border)] bg-[var(--surface-glass)] backdrop-blur-xl px-4 py-2 flex flex-wrap items-center justify-between shrink-0 z-20 shadow-md gap-2"
  >
    <div class="flex items-center gap-3 min-w-0 mr-auto">
      <button
        type="button"
        onclick={() => onBack?.()}
        class="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-xs font-semibold text-white/80 hover:text-white flex items-center gap-2 transition-all cursor-pointer shrink-0"
        use:tooltip={{ text: i18n.t.editorLorebooks.editor.backTitle, position: 'bottom' }}
      >
        <ArrowLeft class="w-4 h-4 text-[var(--accent)]" />
        <span class="hidden sm:inline">{i18n.t.editorLorebooks.editor.back}</span>
      </button>
      <div class="h-5 w-px bg-white/10 hidden sm:block shrink-0"></div>
      <div class="min-w-0">
        <h1 class="text-sm font-bold tracking-wide text-white/95 truncate">
          {i18n.t.editorLorebooks.editor.title}
        </h1>
        <p class="text-[11px] text-white/45 truncate hidden sm:block">
          {i18n.t.editorLorebooks.editor.subtitle}
        </p>
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-end gap-2 min-w-0">
      <div class="w-[clamp(10rem,22vw,16rem)] max-w-full shrink-0">
        <SowSelect
          value={selectedBookKey}
          options={Object.keys(booksMap).map((key) => ({
            value: key,
            label: booksMap[key]?.name || key
          }))}
          placeholder={i18n.t.editorLorebooks.editor.bookPlaceholder}
          searchable
          wrapOptions
          onchange={(v) => {
            syncCurrentEntryToMemory();
            selectBook(String(v));
          }}
        />
      </div>
      <button
        type="button"
        onclick={createNewBook}
        class="h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-white/25 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
        use:tooltip={{ text: i18n.t.editorLorebooks.editor.createBookTitle, position: 'top' }}
      >
        <Plus class="w-4 h-4 text-[var(--accent)]" />
      </button>
      {#if selectedBookKey}
        <button
          type="button"
          onclick={renameBook}
          class="h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-white/25 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
          use:tooltip={{ text: i18n.t.editorLorebooks.editor.renameTitle, position: 'top' }}
        >
          <Pencil class="w-4 h-4" />
        </button>
      {/if}
      <div class="w-px h-6 bg-white/10 shrink-0"></div>
      <button
        type="button"
        onclick={() => void browseLorebookJson()}
        class="h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-white/25 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
        use:tooltip={{ text: i18n.t.editorLorebooks.editor.importTitle, position: 'top' }}
      >
        <Upload class="w-3.5 h-3.5 text-white/50" />
      </button>
      <button
        type="button"
        onclick={handleExportJson}
        class="h-9 w-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-white/25 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
        use:tooltip={{ text: i18n.t.editorLorebooks.editor.exportTitle, position: 'top' }}
      >
        <Download class="w-3.5 h-3.5 text-white/50" />
      </button>
      {#if selectedBookKey}
        <button
          type="button"
          onclick={handleDeleteBook}
          class="h-9 w-9 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-300 hover:text-rose-200 flex items-center justify-center transition-all cursor-pointer shrink-0"
          use:tooltip={{ text: i18n.t.editorLorebooks.editor.deleteTitle, position: 'top' }}
        >
          <Trash2 class="w-3.5 h-3.5" />
        </button>
      {/if}
      <button
        type="button"
        onclick={handleSaveBook}
        class="h-9 w-9 rounded-xl bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] flex items-center justify-center transition-all cursor-pointer shrink-0"
        use:tooltip={{ text: isSaving ? i18n.t.editorLorebooks.editor.saved : i18n.t.editorLorebooks.editor.save, position: 'top' }}
      >
        {#if isSaving}
          <Check class="w-4 h-4 animate-scale" />
        {:else}
          <Save class="w-4 h-4" />
        {/if}
      </button>
    </div>
  </header>
  {#if selectedBookKey}
    <div class="px-4 py-2.5 border-b border-[var(--glass-border)] bg-[var(--bg-secondary)]/30 shrink-0 text-xs">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span class="flex items-center gap-2 text-white/60">
          <SlidersHorizontal class="w-3.5 h-3.5 text-[var(--accent)]" />
          <span class="font-bold uppercase tracking-wider text-[10px]">{i18n.t.editorLorebooks.editor.scanLabel.replace('{depth}', String(bookDepth))}{bookRecursive ? i18n.t.editorLorebooks.editor.scanRecursion.replace('{depth}', String(bookRecursionDepth)) : ''}</span>
        </span>
        <span class="flex items-center gap-2 shrink-0 text-[11px] font-mono text-white/50">
          <span class="font-bold uppercase tracking-wider text-[10px]">{i18n.t.editorLorebooks.editor.entriesCountLabel}</span>
          <span>{bookEntries.length}</span>
          <span class="text-white/30">•</span>
          <span title={totalTokensApprox ? i18n.t.common.approxHint : undefined}>{i18n.t.editorLorebooks.editor.tokensShort.replace('{n}', `${totalTokensApprox ? '≈' : ''}${totalTokens}`)}</span>
        </span>
        <span class="flex items-center gap-2">
          <span class="font-bold text-white/50 uppercase text-[10px]">{i18n.t.editorLorebooks.editor.depthLabel}</span>
          <SowSpinBox
            min={1}
            max={20}
            step={1}
            bind:value={bookDepth}
            ariaLabel={i18n.t.editorLorebooks.editor.depthAria}
            class="max-w-24"
          />
        </span>
        <label class="flex items-center gap-1.5 cursor-pointer text-white/80 hover:text-white">
          <input
            type="checkbox"
            bind:checked={bookRecursive}
            class="w-4 h-4 cursor-pointer"
          />
          <span class="font-semibold text-xs">{i18n.t.editorLorebooks.editor.recursion}</span>
          <span
            class="text-white/40 hover:text-white/80 transition-colors cursor-help inline-flex items-center shrink-0"
            use:tooltip={{
              text: i18n.t.editorLorebooks.editor.recursionHint,
              position: 'top'
            }}
          >
            <HelpCircle class="w-3.5 h-3.5" />
          </span>
        </label>
        {#if bookRecursive}
          <span class="flex items-center gap-2">
            <span class="font-bold text-white/50 uppercase text-[10px]">{i18n.t.editorLorebooks.editor.passesLabel}</span>
            <SowSpinBox
              min={1}
              max={4}
              step={1}
              bind:value={bookRecursionDepth}
              ariaLabel={i18n.t.editorLorebooks.editor.passesAria}
              class="max-w-24"
            />
          </span>
        {/if}
      </div>
    </div>
  {/if}
  {#if selectedBookKey}
    <main class="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-0">
      <aside
        class="md:col-span-3 border-r border-[var(--glass-border)] bg-[var(--bg-secondary)]/40 backdrop-blur-md flex flex-col min-h-0 overflow-hidden"
      >
        <div class="p-3.5 border-b border-white/5 flex flex-col gap-2.5 shrink-0 bg-white/[0.01]">
          <SowSearch
            bind:value={entryFilter}
            placeholder={i18n.t.editorLorebooks.editor.filterPlaceholder}
            class="w-full"
          />
          <SowSelect
            bind:value={triggerFilter}
            options={[
              { value: 'all', label: i18n.t.editorLorebooks.editor.filterAll.replace('{n}', String(bookEntries.length)) },
              ...TRIGGER_TYPES.map((t) => ({
                value: t.id,
                label: i18n.t.editorLorebooks.editor.typeCount.replace('{badge}', t.badge).replace('{n}', String(bookEntries.filter((e) => entryTrigger(e) === t.id).length))
              }))
            ]}
          />
        </div>
        <div class="flex-1 overflow-y-auto p-3 space-y-2 select-none sow-scroll">
          {#each visibleEntries as entry (entry.uid)}
            {@const isSel = selectedEntryUid === entry.uid}
            {@const trigDef = TRIGGER_TYPES.find((t) => t.id === entryTrigger(entry)) || TRIGGER_TYPES[0]}
            {@const keyCount = Array.isArray(entry.key) ? entry.key.length : 0}
            {@const orderPos = bookEntries.findIndex((e) => e.uid === entry.uid) + 1}
            <div
              role="button"
              tabindex="0"
              data-entry-uid={entry.uid}
              onclick={() => {
                syncCurrentEntryToMemory();
                selectEntry(entry.uid ?? 0);
              }}
              onkeydown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  syncCurrentEntryToMemory();
                  selectEntry(entry.uid ?? 0);
                }
              }}
              class="group w-full p-3 rounded-xl border text-left transition-all flex flex-col gap-2 cursor-pointer relative overflow-hidden {isSel
                ? 'bg-[var(--accent-soft)] border-[var(--accent-glow)] shadow-sm shadow-[0_0_15px_var(--accent-soft)]'
                : 'bg-white/[0.02] border-white/5 hover:border-white/15 hover:bg-white/[0.05]'} {entry.enabled === false ? 'opacity-40' : ''} {dragUid === entry.uid ? 'opacity-40 border-dashed border-[var(--accent-glow)]' : ''}"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span
                    role="button"
                    tabindex="0"
                    aria-label={i18n.t.editorLorebooks.editor.reorderAria}
                    onclick={(e) => e.stopPropagation()}
                    onpointerdown={(e) => startEntryDrag(entry.uid ?? 0, e)}
                    onkeydown={(e) => moveEntryWithKeyboard(entry.uid ?? 0, e)}
                    use:tooltip={{ text: i18n.t.editorLorebooks.editor.reorderHint, position: 'top' }}
                    class="p-1 -ml-1 rounded-md text-white/25 hover:text-white/70 hover:bg-white/[0.08] cursor-grab active:cursor-grabbing touch-none shrink-0 transition-colors"
                  >
                    <GripVertical class="w-3.5 h-3.5" />
                  </span>
                  <span class="w-4 text-center font-mono text-[10px] font-semibold text-white/30 shrink-0">
                    {orderPos}
                  </span>
                  <span
                    class="text-xs font-bold truncate transition-colors {isSel
                      ? 'text-white'
                      : 'text-white/85 group-hover:text-white'}"
                  >
                    {entry.name || i18n.t.editorLorebooks.editor.untitled}
                  </span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <input
                    type="checkbox"
                    checked={entry.enabled !== false}
                    onclick={(e) => e.stopPropagation()}
                    onchange={() => toggleEntryEnabled(entry.uid ?? -1)}
                    use:tooltip={{
                      text: entry.enabled !== false
                        ? i18n.t.editorLorebooks.editor.active
                        : i18n.t.editorLorebooks.editor.disabled,
                      position: 'top'
                    }}
                    aria-label={entry.enabled !== false
                      ? i18n.t.editorLorebooks.editor.active
                      : i18n.t.editorLorebooks.editor.disabled}
                    class="w-4 h-4 shrink-0"
                  />
                  <button
                    type="button"
                    onclick={(e) => {
                      e.stopPropagation();
                      removeLorebookEntry(entry.uid ?? 0);
                    }}
                    class="p-1 rounded-md text-white/30 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    use:tooltip={{ text: i18n.t.editorLorebooks.editor.deleteEntryTitle, position: 'top' }}
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div class="flex items-center gap-2 text-[10px]">
                <span
                  class="px-1.5 py-0.5 rounded-md text-[10px] font-medium text-white/60 bg-white/[0.05] border border-white/[0.08] shrink-0"
                >
                  {trigDef.badge}
                </span>
                {#if keyCount > 0}
                  <span class="text-white/40 truncate font-mono">
                    {Array.isArray(entry.key) ? entry.key.join(', ') : ''}
                  </span>
                {:else}
                  <span class="text-white/30 italic">{i18n.t.editorLorebooks.editor.noKeys}</span>
                {/if}
              </div>
            </div>
          {/each}
          {#if visibleEntries.length === 0}
            <div class="py-12 px-4 text-center">
              <BookOpen class="w-8 h-8 text-white/20 mx-auto mb-2" />
              <p class="text-xs text-white/40">{i18n.t.editorLorebooks.editor.entriesEmpty}</p>
            </div>
          {/if}
        </div>
        <div class="p-3 border-t border-white/5 bg-white/[0.01] shrink-0">
          <button
            type="button"
            onclick={addLorebookEntry}
            class="w-full py-2.5 px-3 rounded-xl border border-dashed border-white/15 hover:border-[var(--accent-glow)] hover:bg-[var(--accent-soft)] text-xs font-semibold text-white/70 hover:text-white flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Plus class="w-4 h-4 text-[var(--accent)]" />
            <span>{i18n.t.editorLorebooks.editor.addArticle}</span>
          </button>
        </div>
      </aside>
      <section class="md:col-span-9 flex flex-col min-h-0 overflow-y-auto p-6 space-y-6 sow-scroll">
        {#if selectedEntryUid !== null}
          <div
            class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg space-y-4"
          >
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="flex-1">
                <label for="entry-name-input" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
                  {i18n.t.editorLorebooks.editor.entryNameLabel}
                </label>
                <input
                  id="entry-name-input"
                  type="text"
                  bind:value={entryName}
                  oninput={() => syncCurrentEntryToMemory()}
                  placeholder={i18n.t.editorLorebooks.editor.entryNamePh}
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="off"
                  class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[var(--accent)] text-sm font-bold text-white outline-none transition-all"
                />
              </div>
              <div class="flex items-center gap-2 self-end shrink-0">
                <span
                  class="px-2.5 py-1.5 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-bright)] border border-[var(--accent-glow)] text-xs font-mono font-semibold whitespace-nowrap"
                  title={tokenHint(entryContent)}
                >
                  {i18n.t.editorLorebooks.editor.tokensLong.replace('{n}', tokenText(entryContent))}
                </span>
                <button
                  type="button"
                  onclick={() => {
                    if (selectedEntryUid !== null) removeLorebookEntry(selectedEntryUid);
                  }}
                  class="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-300 hover:text-rose-200 flex items-center justify-center transition-all cursor-pointer"
                  use:tooltip={{ text: i18n.t.editorLorebooks.editor.deleteEntryTitle, position: 'top' }}
                >
                  <Trash2 class="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
          <div
            class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg space-y-3"
          >
            <div class="flex items-center justify-between">
              <div>
                <label for="entry-content-textarea" class="block text-[11px] font-bold uppercase tracking-[1px] text-white/60">
                  {i18n.t.editorLorebooks.editor.contentLabel}
                </label>
                <p class="text-[11px] text-white/40 mt-0.5">
                  {i18n.t.editorLorebooks.editor.contentHint}
                </p>
              </div>
              <span class="text-[11px] font-mono text-white/40" title={tokenHint(entryContent)}>
                {i18n.t.editorLorebooks.editor.tokensLong.replace('{n}', tokenText(entryContent))}
              </span>
            </div>
            {#key selectedEntryUid}
              <textarea
                id="entry-content-textarea"
                bind:value={entryContent}
                oninput={() => syncCurrentEntryToMemory()}
                use:auto_grow={{ min: 140, max: 500 }}
                placeholder={i18n.t.editorLorebooks.editor.contentPh}
                class="w-full px-4 py-3 rounded-xl bg-white/[0.03] border border-white/10 focus:border-[var(--accent)] focus:bg-white/[0.06] text-xs font-mono text-white leading-relaxed placeholder:text-white/20 outline-none transition-all overflow-hidden"
              ></textarea>
            {/key}
          </div>
          <div
            class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg space-y-4"
          >
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-bold uppercase tracking-[1px] text-white/60">
                {i18n.t.editorLorebooks.editor.triggerTitle}
              </span>
            </div>
            <div>
              <span class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
                {i18n.t.editorLorebooks.editor.triggerTypeLabel}
              </span>
              <SowSelect
                bind:value={entryTriggerType}
                options={TRIGGER_TYPES.map((t) => ({ value: t.id, label: `${t.label} (${t.badge})` }))}
                onchange={() => syncCurrentEntryToMemory()}
              />
              <p class="text-[11px] text-white/40 leading-relaxed mt-1.5">
                {triggerHints[entryTriggerType] || ''}
              </p>
            </div>
            {#if entryTriggerType === 'keyword'}
              <div class="space-y-3 pt-2">
                <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <label class="flex items-center gap-2 cursor-pointer text-white/80">
                    <input
                      type="checkbox"
                      bind:checked={entryMatchWhole}
                      disabled={entryUseRegex}
                      onchange={() => syncCurrentEntryToMemory()}
                      class="w-4 h-4 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    />
                    <span class="text-xs font-semibold">{i18n.t.editorLorebooks.editor.matchWhole}</span>
                  </label>
                  <label class="flex items-center gap-2 cursor-pointer text-white/80">
                    <input
                      type="checkbox"
                      bind:checked={entryCaseSensitive}
                      onchange={() => syncCurrentEntryToMemory()}
                      class="w-4 h-4 cursor-pointer"
                    />
                    <span class="text-xs font-semibold">{i18n.t.editorLorebooks.editor.caseSensitive}</span>
                  </label>
                  <label class="flex items-center gap-2 cursor-pointer text-white/80">
                    <input
                      type="checkbox"
                      bind:checked={entryUseRegex}
                      onchange={(e) => {
                        entryUseRegex = e.currentTarget.checked;
                        reformatKeySeparators(entryUseRegex);
                        syncCurrentEntryToMemory();
                      }}
                      class="w-4 h-4 cursor-pointer"
                    />
                    <span class="text-xs font-semibold">{i18n.t.editorLorebooks.editor.useRegex}</span>
                  </label>
                </div>
                <p class="text-[10px] text-white/40 leading-relaxed">
                  {entryUseRegex
                    ? i18n.t.editorLorebooks.editor.regexHint
                    : i18n.t.editorLorebooks.editor.matchHint}
                </p>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div>
                  <label for="entry-include-keys" class="block text-[10px] font-bold uppercase tracking-[1px] text-emerald-400/90 mb-1.5">
                    {i18n.t.editorLorebooks.editor.includeLabel}
                  </label>
                  {#if entryUseRegex}
                    <textarea
                      id="entry-include-keys"
                      rows="3"
                      bind:value={entryKeys}
                      oninput={() => syncCurrentEntryToMemory()}
                      placeholder={i18n.t.editorLorebooks.editor.regexPh}
                      class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-emerald-500/50 text-xs font-mono text-white outline-none resize-y"
                    ></textarea>
                  {:else}
                    <input
                      id="entry-include-keys"
                      type="text"
                      bind:value={entryKeys}
                      oninput={() => syncCurrentEntryToMemory()}
                      placeholder={i18n.t.editorLorebooks.editor.includePh}
                      autocomplete="off"
                      autocorrect="off"
                      autocapitalize="off"
                      class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-emerald-500/50 text-xs font-mono text-white outline-none"
                    />
                  {/if}
                  <p class="text-[10px] text-white/40 mt-1">
                    {i18n.t.editorLorebooks.editor.includeHint}
                  </p>
                </div>
                <div>
                  <label for="entry-exclude-keys" class="block text-[10px] font-bold uppercase tracking-[1px] text-rose-400/90 mb-1.5">
                    {i18n.t.editorLorebooks.editor.excludeLabel}
                  </label>
                  {#if entryUseRegex}
                    <textarea
                      id="entry-exclude-keys"
                      rows="3"
                      bind:value={entryExcludeKeys}
                      oninput={() => syncCurrentEntryToMemory()}
                      placeholder={i18n.t.editorLorebooks.editor.regexPh}
                      class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-rose-500/50 text-xs font-mono text-white outline-none resize-y"
                    ></textarea>
                  {:else}
                    <input
                      id="entry-exclude-keys"
                      type="text"
                      bind:value={entryExcludeKeys}
                      oninput={() => syncCurrentEntryToMemory()}
                      placeholder={i18n.t.editorLorebooks.editor.excludePh}
                      autocomplete="off"
                      autocorrect="off"
                      autocapitalize="off"
                      class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-rose-500/50 text-xs font-mono text-white outline-none"
                    />
                  {/if}
                  <p class="text-[10px] text-white/40 mt-1">
                    {i18n.t.editorLorebooks.editor.excludeHint}
                  </p>
                </div>
              </div>
              {#if shortKeys.length > 0}
                <p class="text-[10px] text-amber-200/70 leading-relaxed">
                  {i18n.t.editorLorebooks.editor.shortKeyWarning.replace('{keys}', shortKeys.map((k) => `«${k}»`).join(', '))}
                </p>
              {/if}
              <div class="pt-3 border-t border-white/5 space-y-3">
                <div>
                  <label for="entry-secondary-keys" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
                    {i18n.t.editorLorebooks.editor.secondaryLabel}
                  </label>
                  {#if entryUseRegex}
                    <textarea
                      id="entry-secondary-keys"
                      rows="3"
                      bind:value={entrySecondaryKeys}
                      oninput={() => syncCurrentEntryToMemory()}
                      placeholder={i18n.t.editorLorebooks.editor.regexPh}
                      class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[var(--accent)]/50 text-xs font-mono text-white outline-none resize-y"
                    ></textarea>
                  {:else}
                    <input
                      id="entry-secondary-keys"
                      type="text"
                      bind:value={entrySecondaryKeys}
                      oninput={() => syncCurrentEntryToMemory()}
                      placeholder={i18n.t.editorLorebooks.editor.secondaryPh}
                      autocomplete="off"
                      autocorrect="off"
                      autocapitalize="off"
                      class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[var(--accent)]/50 text-xs font-mono text-white outline-none"
                    />
                  {/if}
                  <p class="text-[10px] text-white/40 mt-1">
                    {i18n.t.editorLorebooks.editor.secondaryHint}
                  </p>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label class="flex items-center gap-2 cursor-pointer text-white/80 self-start sm:mt-5">
                    <input
                      type="checkbox"
                      bind:checked={entrySelective}
                      onchange={() => syncCurrentEntryToMemory()}
                      class="w-4 h-4 cursor-pointer"
                    />
                    <span class="text-xs font-semibold">{i18n.t.editorLorebooks.editor.selectiveLabel}</span>
                  </label>
                  {#if entrySelective}
                    <div>
                      <span class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
                        {i18n.t.editorLorebooks.editor.logicLabel}
                      </span>
                      <SowSelect
                        bind:value={entrySelectiveLogic}
                        options={[
                          { value: '0', label: i18n.t.editorLorebooks.editor.logicAny },
                          { value: '1', label: i18n.t.editorLorebooks.editor.logicNotAll },
                          { value: '2', label: i18n.t.editorLorebooks.editor.logicNone },
                          { value: '3', label: i18n.t.editorLorebooks.editor.logicAll }
                        ]}
                        onchange={() => syncCurrentEntryToMemory()}
                      />
                    </div>
                  {/if}
                </div>
              </div>
            {:else if entryTriggerType === 'always_on'}
              <div class="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/20 text-xs text-amber-200/80 flex items-center gap-3">
                <Zap class="w-5 h-5 text-amber-400 shrink-0" />
                <span>{i18n.t.editorLorebooks.editor.alwaysOn}</span>
              </div>
            {:else if entryTriggerType === 'random'}
              <div class="space-y-2 pt-2">
                <div class="flex justify-between items-center">
                  <label for="entry-prob-range" class="text-[10px] font-bold uppercase tracking-[1px] text-pink-400/90">
                    {i18n.t.editorLorebooks.editor.probLabel.replace('{n}', String(entryProbability))}
                  </label>
                </div>
                <input
                  id="entry-prob-range"
                  type="range"
                  min="1"
                  max="100"
                  bind:value={entryProbability}
                  oninput={() => syncCurrentEntryToMemory()}
                  class="w-full accent-pink-500 cursor-pointer"
                />
                <p class="text-[10px] text-white/40">
                  {i18n.t.editorLorebooks.editor.probHint.replace('{n}', String(entryProbability))}
                </p>
              </div>
            {:else if entryTriggerType === 'chain'}
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div>
                  <span class="block text-[10px] font-bold uppercase tracking-[1px] text-[var(--accent)]/90 mb-1.5">
                    {i18n.t.editorLorebooks.editor.chainParent}
                  </span>
                  <SowSelect
                    bind:value={entryDependsOn}
                    options={chainParentOptions}
                    searchable
                    onchange={() => syncCurrentEntryToMemory()}
                  />
                  <p class="text-[10px] text-white/40 mt-1">
                    {i18n.t.editorLorebooks.editor.chainParentHint}
                  </p>
                </div>
                <div>
                  <label for="entry-delay-input" class="block text-[10px] font-bold uppercase tracking-[1px] text-[var(--accent)]/90 mb-1.5">
                    {i18n.t.editorLorebooks.editor.chainDelay}
                  </label>
                  <SowSpinBox
                    id="entry-delay-input"
                    min={0}
                    max={9999}
                    step={1}
                    bind:value={entryChainDelay}
                    onchange={() => syncCurrentEntryToMemory()}
                    ariaLabel={i18n.t.editorLorebooks.editor.chainDelayAria}
                    class="max-w-36"
                  />
                </div>
              </div>
              <label class="flex items-center gap-2 pt-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  bind:checked={entryChainRepeat}
                  onchange={() => syncCurrentEntryToMemory()}
                  class="rounded accent-[var(--accent)] w-4 h-4 cursor-pointer"
                />
                <span class="text-xs font-semibold text-white/80">
                  {i18n.t.editorLorebooks.editor.chainRepeat}
                </span>
                <span class="text-[10px] text-white/40">
                  {i18n.t.editorLorebooks.editor.chainRepeatHint}
                </span>
              </label>
            {:else if entryTriggerType === 'range'}
              <p class="text-[10px] text-white/40 leading-relaxed pt-2">
                {i18n.t.editorLorebooks.editor.rangeHint}
              </p>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div>
                  <label for="entry-minmsg-input" class="block text-[10px] font-bold uppercase tracking-[1px] text-[var(--accent-bright)] mb-1.5">
                    {i18n.t.editorLorebooks.editor.rangeMin}
                  </label>
                  <SowSpinBox
                    id="entry-minmsg-input"
                    min={0}
                    max={9999}
                    step={1}
                    bind:value={entryMinMsg}
                    onchange={() => syncCurrentEntryToMemory()}
                    ariaLabel={i18n.t.editorLorebooks.editor.rangeMinAria}
                    class="max-w-36"
                  />
                </div>
                <div>
                  <label for="entry-maxmsg-input" class="block text-[10px] font-bold uppercase tracking-[1px] text-[var(--accent-bright)] mb-1.5">
                    {i18n.t.editorLorebooks.editor.rangeMax}
                  </label>
                  <SowSpinBox
                    id="entry-maxmsg-input"
                    min={0}
                    max={9999}
                    step={1}
                    bind:value={entryMaxMsg}
                    onchange={() => syncCurrentEntryToMemory()}
                    ariaLabel={i18n.t.editorLorebooks.editor.rangeMaxAria}
                    class="max-w-36"
                  />
                </div>
              </div>
            {/if}
            <div class="pt-2 border-t border-white/5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <span class="flex items-center gap-1 mb-1">
                  <label for="entry-sticky-input" class="block text-[9px] font-bold uppercase tracking-[0.8px] text-white/40">
                    {i18n.t.editorLorebooks.editor.sticky}
                  </label>
                  <span
                    class="text-white/30 hover:text-white/80 transition-colors cursor-help inline-flex items-center"
                    use:tooltip={{ text: i18n.t.editorLorebooks.editor.stickyHint, position: 'top' }}
                  >
                    <HelpCircle class="w-3 h-3" />
                  </span>
                </span>
                <SowSpinBox
                  id="entry-sticky-input"
                  min={0}
                  max={99}
                  step={1}
                  bind:value={entrySticky}
                  onchange={() => syncCurrentEntryToMemory()}
                  ariaLabel={i18n.t.editorLorebooks.editor.stickyAria}
                  class="max-w-36"
                />
              </div>
              <div>
                <span class="flex items-center gap-1 mb-1">
                  <label for="entry-cd-input" class="block text-[9px] font-bold uppercase tracking-[0.8px] text-white/40">
                    {i18n.t.editorLorebooks.editor.cooldown}
                  </label>
                  <span
                    class="text-white/30 hover:text-white/80 transition-colors cursor-help inline-flex items-center"
                    use:tooltip={{ text: i18n.t.editorLorebooks.editor.cooldownHint, position: 'top' }}
                  >
                    <HelpCircle class="w-3 h-3" />
                  </span>
                </span>
                <SowSpinBox
                  id="entry-cd-input"
                  min={0}
                  max={999}
                  step={1}
                  bind:value={entryCooldown}
                  onchange={() => syncCurrentEntryToMemory()}
                  ariaLabel={i18n.t.editorLorebooks.editor.cooldownAria}
                  class="max-w-36"
                />
              </div>
              <div>
                <span class="flex items-center gap-1 mb-1">
                  <label for="entry-delay2-input" class="block text-[9px] font-bold uppercase tracking-[0.8px] text-white/40">
                    {i18n.t.editorLorebooks.editor.delay}
                  </label>
                  <span
                    class="text-white/30 hover:text-white/80 transition-colors cursor-help inline-flex items-center"
                    use:tooltip={{ text: i18n.t.editorLorebooks.editor.delayHint, position: 'top' }}
                  >
                    <HelpCircle class="w-3 h-3" />
                  </span>
                </span>
                <SowSpinBox
                  id="entry-delay2-input"
                  min={0}
                  max={999}
                  step={1}
                  bind:value={entryDelay}
                  onchange={() => syncCurrentEntryToMemory()}
                  ariaLabel={i18n.t.editorLorebooks.editor.delayAria}
                  class="max-w-36"
                />
              </div>
              <div>
                <span class="flex items-center gap-1 mb-1">
                  <label for="entry-prob-input" class="block text-[9px] font-bold uppercase tracking-[0.8px] text-white/40">
                    {i18n.t.editorLorebooks.editor.chance}
                  </label>
                  <span
                    class="text-white/30 hover:text-white/80 transition-colors cursor-help inline-flex items-center"
                    use:tooltip={{ text: i18n.t.editorLorebooks.editor.chanceHint, position: 'top' }}
                  >
                    <HelpCircle class="w-3 h-3" />
                  </span>
                </span>
                <SowSpinBox
                  id="entry-prob-input"
                  min={0}
                  max={100}
                  step={1}
                  bind:value={entryProbability}
                  onchange={() => syncCurrentEntryToMemory()}
                  ariaLabel={i18n.t.editorLorebooks.editor.chanceAria}
                  class="max-w-24"
                />
              </div>
            </div>
          </div>
          <div
            class="rounded-2xl bg-[var(--surface-glass-card)] border border-[var(--glass-border)] p-5 backdrop-blur-xl shadow-lg space-y-4"
          >
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <span class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
                  {i18n.t.editorLorebooks.editor.injectionLabel}
                </span>
                <SowSelect
                  bind:value={entryInjection}
                  options={[
                    { value: 'passive', label: i18n.t.editorLorebooks.editor.injectionPassive },
                    { value: 'active', label: i18n.t.editorLorebooks.editor.injectionActive }
                  ]}
                  onchange={() => syncCurrentEntryToMemory()}
                />
                <p class="text-[10px] text-white/40 mt-1">
                  {entryInjection === 'active'
                    ? i18n.t.editorLorebooks.editor.injectionActiveHint
                    : i18n.t.editorLorebooks.editor.injectionPassiveHint}
                </p>
              </div>
              <div>
                <label for="entry-depth-input" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
                  {i18n.t.editorLorebooks.editor.depthOverrideLabel}
                </label>
                <SowSpinBox
                  id="entry-depth-input"
                  min={0}
                  max={20}
                  step={1}
                  bind:value={entryDepth}
                  onchange={() => {
                    syncCurrentEntryToMemory();
                  }}
                  ariaLabel={i18n.t.editorLorebooks.editor.depthOverrideAria}
                  placeholder={i18n.t.editorLorebooks.editor.depthOverridePh}
                  nullable={true}
                  class="w-full"
                />
                <p class="text-[10px] text-white/40 mt-1">
                  {i18n.t.editorLorebooks.editor.depthOverrideHint}
                </p>
              </div>
              <div>
                <label for="entry-order-input" class="block text-[10px] font-bold uppercase tracking-[1px] text-white/50 mb-1.5">
                  {i18n.t.editorLorebooks.editor.priority}
                </label>
                <SowSpinBox
                  id="entry-order-input"
                  min={0}
                  max={9999}
                  step={1}
                  bind:value={entryOrder}
                  onchange={() => syncCurrentEntryToMemory()}
                  ariaLabel={i18n.t.editorLorebooks.editor.priorityAria}
                  class="w-full"
                />
                <p class="text-[10px] text-white/40 mt-1">
                  {i18n.t.editorLorebooks.editor.priorityHint}
                </p>
              </div>
            </div>
          </div>
        {:else}
          <div class="h-full flex flex-col items-center justify-center text-center p-12">
            <BookOpen class="w-12 h-12 text-white/20 mb-3" />
            <h3 class="text-sm font-bold text-white/70">{i18n.t.editorLorebooks.editor.noEntryTitle}</h3>
            <p class="text-xs text-white/40 mt-1 max-w-sm">
              {i18n.t.editorLorebooks.editor.noEntryText}
            </p>
            <button
              type="button"
              onclick={addLorebookEntry}
              class="mt-4 px-4 py-2 rounded-xl bg-[var(--accent-soft)] hover:brightness-125 border border-[var(--accent-glow)] text-[var(--accent-bright)] text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
            >
              <Plus class="w-4 h-4" />
              <span>{i18n.t.editorLorebooks.editor.createFirst}</span>
            </button>
          </div>
        {/if}
      </section>
    </main>
  {:else}
    <div class="flex-1 flex flex-col items-center justify-center text-center p-12">
      <BookOpen class="w-16 h-16 text-[var(--accent)]/30 mb-4" />
      <h2 class="text-base font-bold text-white">{i18n.t.editorLorebooks.editor.emptyBooksTitle}</h2>
      <p class="text-xs text-white/45 mt-1 max-w-md">
        {i18n.t.editorLorebooks.editor.emptyBooksText}
      </p>
      <div class="flex items-center gap-3 mt-5">
        <button
          type="button"
          onclick={createNewBook}
          class="px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:brightness-110 text-[var(--accent-foreground)] text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
        >
          <Plus class="w-4 h-4" />
          <span>{i18n.t.editorLorebooks.editor.createBook}</span>
        </button>
        <button
          type="button"
          onclick={() => void browseLorebookJson()}
          class="px-4 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
        >
          <Upload class="w-4 h-4" />
          <span>{i18n.t.editorLorebooks.editor.importJson}</span>
        </button>
      </div>
    </div>
  {/if}
</div>
<input
  type="file"
  bind:this={lorebookFileInput}
  onchange={handleImportJson}
  accept=".json"
  class="hidden"
/>
