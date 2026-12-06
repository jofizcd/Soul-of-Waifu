import type { LorebookEntry } from './types/contracts';
import { isValidRegexKey, normalizeSelectiveLogic } from './utils/lorebook-match';
export function toStringList(v: unknown, splitCommas = true): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x ?? '').trim()).filter(Boolean);
  if (v == null || v === '') return [];
  const raw = String(v);
  return (splitCommas ? raw.split(',') : raw.split(/\r?\n/))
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
export interface MappedEntry {
  entry: LorebookEntry;
  alwaysOn: boolean;
  warnings: string[];
}
export function mapImportedEntry(
  en: any,
  idx: number,
  uidBase: number,
  nameFallback: (n: number) => string
): MappedEntry {
  if (!en || typeof en !== 'object') {
    return {
      entry: {
        uid: uidBase + idx,
        name: nameFallback(idx + 1),
        content: '',
        trigger_type: 'keyword',
        injection_behavior: 'passive',
        key: [],
        exclude_key: [],
        probability: 100,
        enabled: true,
      },
      alwaysOn: false,
      warnings: [],
    };
  }
  const constant = en.constant === true;
  const rawType = typeof en.trigger_type === 'string' ? en.trigger_type : '';
  const knownType = ['keyword', 'always_on', 'random', 'chain', 'range'].includes(rawType);
  const trigger_type = constant ? 'always_on' : knownType ? rawType : 'keyword';
  const useRegex = en.use_regex === true || en.useRegex === true;
  const keys = pickList([en.key, en.keys], !useRegex);
  const secondaryKeys = pickList([en.keysecondary, en.keySecondary, en.secondary_keys], !useRegex);
  const selective = en.selective === true;
  const selectiveLogic = normalizeSelectiveLogic(en.selectiveLogic ?? en.selective_logic);
  const probability =
    en.useProbability === false ? 100 : typeof en.probability === 'number' ? en.probability : 100;
  const orderRaw = Number(en.order);
  const depthRaw = typeof en.depth === 'number' ? en.depth : en.scan_depth;
  const warnings: string[] = [];
  if (useRegex) {
    for (const key of [...keys, ...secondaryKeys]) {
      if (!isValidRegexKey(key)) warnings.push(`invalid regex: ${key}`);
    }
  }
  if (secondaryKeys.length > 0 && !selective) {
    warnings.push('secondary keys present but selective is disabled');
  }
  return {
    entry: {
      uid: typeof en.uid === 'number' && Number.isFinite(en.uid) ? en.uid : uidBase + idx,
      name: en.name || en.comment || en.title || nameFallback(idx + 1),
      content: en.content || en.text || '',
      key: keys,
      keysecondary: secondaryKeys,
      exclude_key: pickList([en.exclude_key, en.exclude_keys], !useRegex),
      trigger_type,
      injection_behavior:
        en.position === 'after_char' || en.position === 1 || en.injection_behavior === 'active'
          ? 'active'
          : 'passive',
      sticky: en.sticky ?? en.extensions?.sow_sticky ?? 0,
      cooldown: en.cooldown ?? en.extensions?.sow_cooldown ?? 0,
      delay: en.delay ?? en.extensions?.sow_delay ?? 0,
      chain_delay: en.chain_delay ?? 0,
      chain_repeat: en.chain_repeat === true,
      probability,
      enabled: en.enabled !== false && en.disable !== true && en.disabled !== true,
      depth: typeof depthRaw === 'number' && Number.isFinite(depthRaw) ? depthRaw : undefined,
      min_msg: en.min_msg ?? en.extensions?.sow_min_msg ?? 0,
      max_msg: en.max_msg ?? en.extensions?.sow_max_msg ?? 0,
      depends_on: typeof en.depends_on === 'number' ? en.depends_on : undefined,
      selective,
      selective_logic: selectiveLogic,
      order: Number.isFinite(orderRaw) ? orderRaw : 100,
      match_whole_words: en.match_whole_words === true,
      case_sensitive: en.case_sensitive === true,
      use_regex: useRegex,
      constant,
    },
    alwaysOn: trigger_type === 'always_on',
    warnings,
  };
}


export function migrateChainParents(entries: LorebookEntry[]): number {
  const byName = new Map<string, number>();
  for (const e of entries) {
    const nm = String(e?.name || '').trim().toLowerCase();
    if (nm && typeof e?.uid === 'number') byName.set(nm, e.uid as number);
  }
  let migrated = 0;
  for (const e of entries) {
    const d = e?.depends_on;
    if (typeof d === 'string' && d.trim() !== '' && !/^-?\d+$/.test(d.trim())) {
      const hit = byName.get(d.trim().toLowerCase());
      if (hit !== undefined) {
        e.depends_on = hit;
        migrated++;
      } else {
        console.warn(`[lorebook] chain parent "${d}" not found — cleared on "${e?.name || 'entry'}".`);
        delete e.depends_on;
      }
    }
  }
  return migrated;
}


export function normalizeBookEntries(list: any[]): { entries: LorebookEntry[]; migratedChains: number } {
  const seen = new Set<number>();
  let auto = Date.now();
  const entries: LorebookEntry[] = (Array.isArray(list) ? list : [])
    .filter((e) => e && typeof e === 'object')
    .map((e) => ({ ...e }));
  for (const e of entries) {
    if (typeof e.uid !== 'number' || !Number.isFinite(e.uid) || seen.has(e.uid)) {
      do {
        auto += 1;
      } while (seen.has(auto));
      e.uid = auto;
    }
    seen.add(e.uid as number);
  }
  const migratedChains = migrateChainParents(entries);
  return { entries, migratedChains };
}
