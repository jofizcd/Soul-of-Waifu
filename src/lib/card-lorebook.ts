import { dialogStore } from './stores/dialog.svelte';
import { settingsStore } from './stores/settings.svelte';
import { sow_toast } from './stores/toast.svelte';
import { i18n } from './i18n/translations.svelte';
import { normalizeSelectiveLogic } from './utils/lorebook-match';
export interface NormalizedLoreEntry {
  uid: number;
  name: string;
  content: string;
  key: string[];
  keysecondary: string[];
  probability: number;
  trigger_type: string;
  min_msg: number;
  max_msg: number;
  exclude_key: string[];
  sticky: number;
  cooldown: number;
  delay: number;
  selective: boolean;
  selective_logic: number;
  order: number;
  match_whole_words: boolean;
  case_sensitive: boolean;
  use_regex: boolean;
  enabled: boolean;
  injection_behavior: 'passive' | 'active';
  chain_delay: number;
  chain_repeat: boolean;
  depends_on?: number;
}
export interface NormalizedLoreBook {
  name: string;
  description: string;
  n_depth: number;
  recursive_scanning: boolean;
  recursion_depth: number;
  entries: NormalizedLoreEntry[];
}
function toStringList(v: unknown, splitCommas = true): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (v == null || v === '') return [];
  return (splitCommas ? String(v).split(',') : String(v).split(/\r?\n/))
    .map((s) => s.trim())
    .filter(Boolean);
}
function pickList(values: unknown[], splitCommas = true): string[] {
  for (const v of values) {
    const list = toStringList(v, splitCommas);
    if (list.length > 0) return [...new Set(list)];
  }
  return [];
}
function normalizeEntry(e: any, uidHint?: unknown): NormalizedLoreEntry {
  const ext = e?.extensions || {};
  const useRegex = e?.use_regex === true;
  const rawKeys = pickList([e?.key, e?.keys, e?.keywords], !useRegex);
  const keys = rawKeys;
  const secondaryKeys = pickList([e?.keysecondary, e?.secondary_keys], !useRegex);
  const excludeKeys = pickList([ext.sow_exclude_key, e?.exclude_key, e?.exclude_keys], !useRegex);
  const numHint = typeof uidHint === 'number' && Number.isFinite(uidHint) ? uidHint : undefined;
  const alwaysOn = e?.constant === true || ext.sow_trigger_type === 'always_on';
  const orderRaw = Number(e?.order);
  const depthRaw = typeof e?.scan_depth === 'number' ? e.scan_depth : e?.depth;
  return {
    uid: typeof e?.uid === 'number' && Number.isFinite(e.uid) ? e.uid : (numHint ?? 0),
    name: e?.name || e?.comment || e?.title || 'Unnamed Entry',
    content: e?.content || e?.text || e?.entry || '',
    key: keys.filter(Boolean),
    keysecondary: secondaryKeys.filter(Boolean),
    probability: e?.probability ?? 100,
    trigger_type: alwaysOn ? 'always_on' : (ext.sow_trigger_type || 'keyword'),
    min_msg: ext.sow_min_msg ?? e?.min_msg ?? 0,
    max_msg: ext.sow_max_msg ?? e?.max_msg ?? 0,
    exclude_key: excludeKeys.filter(Boolean),
    sticky: ext.sow_sticky ?? e?.sticky ?? 0,
    cooldown: ext.sow_cooldown ?? e?.cooldown ?? 0,
    delay: ext.sow_delay ?? e?.delay ?? 0,
    selective: e?.selective === true,
    selective_logic: normalizeSelectiveLogic(e?.selectiveLogic ?? e?.selective_logic),
    order: Number.isFinite(orderRaw) ? orderRaw : 100,
    match_whole_words: e?.match_whole_words === true,
    case_sensitive: e?.case_sensitive === true,
    use_regex: useRegex,
    enabled: e?.enabled !== false && e?.disable !== true && e?.disabled !== true,
    injection_behavior:
      e?.position === 1 || e?.position === 'after_char' || ext.sow_injection_behavior === 'active'
        ? 'active'
        : 'passive',
    chain_delay: Number(ext.sow_chain_delay ?? e?.chain_delay ?? 0),
    chain_repeat: (ext.sow_chain_repeat ?? e?.chain_repeat) === true,
    depends_on:
      typeof e?.depends_on === 'number'
        ? e.depends_on
        : typeof ext.sow_depends_on === 'number'
          ? ext.sow_depends_on
          : undefined,
  };
}
export function extractCharacterBooks(parsedPkg: any, fallbackCharName: string): NormalizedLoreBook[] {
  const data = parsedPkg?.data || parsedPkg || {};
  const cb =
    data.character_book ||
    parsedPkg?.character_book ||
    data.characterBook ||
    parsedPkg?.characterBook ||
    data.embedded_lorebook ||
    parsedPkg?.embedded_lorebook ||
    data.extensions?.world ||
    data.extensions?.lorebook ||
    data.world ||
    parsedPkg?.world;
  if (!cb) return [];
  const rawBooks = Array.isArray(cb) ? cb : [cb];
  return rawBooks
    .filter((b) => b && typeof b === 'object')
    .map((book: any, idx: number) => {
      let name = (book.name || book.title || '').trim();
      if (!name) {
        name = `Lore_${data.name || fallbackCharName || 'Unknown'}`;
        if (rawBooks.length > 1) name += `_${idx + 1}`;
      }
      const rawEntries = book.entries ?? book.items ?? book.character_book_entries ?? {};
      const pairs: Array<[string, any]> = Array.isArray(rawEntries)
        ? rawEntries.map((v, i) => [String(i), v] as [string, any])
        : Object.keys(rawEntries)
            .sort((a, b) => {
              const na = /^\d+$/.test(a) ? parseInt(a, 10) : 0;
              const nb = /^\d+$/.test(b) ? parseInt(b, 10) : 0;
              return na - nb;
            })
            .map((k) => [k, rawEntries[k]] as [string, any]);
      const base = Date.now();
      return {
        name,
        description: book.description || '',
        n_depth: book.scan_depth ?? book.n_depth ?? 3,
        recursive_scanning: book.recursive_scanning !== false,
        recursion_depth: typeof book.recursion_depth === 'number' ? book.recursion_depth : 2,
        entries: pairs
          .filter(([, v]) => v && typeof v === 'object')
          .map(([k, v], i) => normalizeEntry(v, /^\d+$/.test(k) ? parseInt(k, 10) : base + i)),
      };
    });
}






export function buildCharacterBookFromLorebooks(
  names: string[],
  books: Record<string, any>,
): Record<string, unknown> | undefined {
  const entries: Record<string, unknown>[] = [];
  for (const bookName of names) {
    const book = books?.[bookName];
    if (!book) continue;
    const list = Array.isArray(book.entries) ? book.entries : [];
    for (const e of list) {
      if (e?.enabled === false) continue;
      const key = Array.isArray(e.key) ? e.key.filter(Boolean) : [];
      const alwaysOn = e.trigger_type === 'always_on' || e.constant === true;


      const triggerType = alwaysOn ? 'always_on' : (e.trigger_type || 'keyword');
      entries.push({
        uid: typeof e.uid === 'number' ? e.uid : entries.length,
        name: e.name || 'Unnamed Entry',
        content: e.content || '',
        key,
        secondary_keys: Array.isArray(e.keysecondary) ? e.keysecondary.filter(Boolean) : [],
        constant: alwaysOn,

        position: e.injection_behavior === 'active' ? 1 : 0,
        probability: typeof e.probability === 'number' ? e.probability : 100,
        enabled: e.enabled !== false,
        selective: e.selective === true,
        selectiveLogic: normalizeSelectiveLogic(e.selective_logic),
        order: typeof e.order === 'number' ? e.order : 100,
        use_regex: e.use_regex === true,
        case_sensitive: e.case_sensitive === true,
        match_whole_words: e.match_whole_words === true,
        sticky: e.sticky ?? 0,
        cooldown: e.cooldown ?? 0,
        delay: e.delay ?? 0,
        scan_depth: typeof e.depth === 'number' ? e.depth : null,
        extensions: {
          sow_trigger_type: triggerType,
          sow_min_msg: e.min_msg ?? 0,
          sow_max_msg: e.max_msg ?? 0,
          sow_exclude_key: Array.isArray(e.exclude_key) ? e.exclude_key : [],
          sow_sticky: e.sticky ?? 0,
          sow_cooldown: e.cooldown ?? 0,
          sow_delay: e.delay ?? 0,
          sow_chain_delay: e.chain_delay ?? 0,
          sow_chain_repeat: e.chain_repeat === true,
          sow_depends_on: typeof e.depends_on === 'number' ? e.depends_on : undefined,
        },
      });
    }
  }
  if (entries.length === 0) return undefined;
  return {
    name: names.join(', '),
    description: 'Lorebooks attached to this character',
    scan_depth: 2,
    recursive_scanning: true,
    entries,
  };
}


export async function importCharacterBooksWithConfirm(
  books: NormalizedLoreBook[],
): Promise<string[]> {
  const t = i18n.t.editorLorebooks.editor;
  const saved: string[] = [];
  const existing = (settingsStore.userData?.lorebooks || {}) as Record<string, any>;

  for (const book of books) {
    const ok = await dialogStore.confirm(
      t.cardEmbedTitle,
      t.cardEmbedText.replace('{name}', book.name),
      t.cardEmbedImport,
      t.cardEmbedSkip,
      false,
    );
    if (!ok) continue;

    let newName = book.name;
    const orig = newName;
    let counter = 1;
    while (newName in existing) {
      newName = `${orig}_${counter}`;
      counter++;
    }
    const libBook = {
      name: newName,
      description: book.description,
      n_depth: book.n_depth,
      recursive_scanning: book.recursive_scanning,
      recursion_depth: book.recursion_depth,
      entries: book.entries,
    };
    settingsStore.saveLorebook(newName, libBook);
    existing[newName] = libBook;
    saved.push(newName);
    sow_toast(
      t.cardEmbedSuccess.replace('{name}', newName).replace('{n}', String(book.entries.length)),
      t.cardEmbedSuccessTitle,
      'success',
    );
  }
  return saved;
}
