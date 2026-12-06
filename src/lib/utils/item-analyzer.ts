export type ItemCategory =
  | 'weapon'
  | 'armor'
  | 'apparel'
  | 'potion'
  | 'food'
  | 'scroll'
  | 'key'
  | 'clue'
  | 'tech'
  | 'valuable'
  | 'tool'
  | 'misc';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export interface ItemConditionInfo {
  rawModifier: string;
  label: string;
  type: 'positive' | 'negative' | 'neutral' | 'charge';
  multiplier: number;
  chargePercent?: number;
  badgeColor: string;
}
export interface CustomItemMetadata {
  lore?: string;
  category?: ItemCategory;
  rarity?: ItemRarity;
  condition?: string;
  power?: number;
  defense?: number;
  healAmount?: number;
  weightKg?: number;
  goldValue?: number;
}
const customMetadataRegistry = new Map<string, CustomItemMetadata>();
export function registerCustomItemMetadata(itemName: string, meta: CustomItemMetadata): void {
  const clean = parseItemNameAndQty(itemName).name.toLowerCase();
  const existing = customMetadataRegistry.get(clean) || {};
  customMetadataRegistry.set(clean, { ...existing, ...meta });
}
export function getCustomItemMetadata(itemName: string): CustomItemMetadata | undefined {
  const clean = parseItemNameAndQty(itemName).name.toLowerCase();
  return customMetadataRegistry.get(clean);
}
export function getAllCustomItemMetadata(): Record<string, CustomItemMetadata> {
  const res: Record<string, CustomItemMetadata> = {};
  for (const [k, v] of customMetadataRegistry.entries()) {
    res[k] = v;
  }
  return res;
}
export function hydrateCustomItemMetadata(record: Record<string, CustomItemMetadata>): void {
  if (!record || typeof record !== 'object') return;
  for (const [k, v] of Object.entries(record)) {
    customMetadataRegistry.set(k.toLowerCase(), v);
  }
}
export function clearCustomItemMetadata(): void {
  customMetadataRegistry.clear();
}
export interface ItemStats {
  power?: number;
  defense?: number;
  healAmount?: number;
  weightKg: number;
  goldValue: number;
}
export interface AnalyzedItem {
  id: string;
  raw: string;
  name: string;
  baseName: string;
  quantity: number;
  category: ItemCategory;
  rarity: ItemRarity;
  condition?: ItemConditionInfo;
  isEquipped: boolean;
  equippedSlot?: 'weapon' | 'armor' | 'apparel' | 'tech';
  estimatedStats?: ItemStats;
  tags: string[];
  lore?: string;
}
export interface CatalogItemTemplate {
  name: string;
  category: ItemCategory;
  rarity: ItemRarity;
  genre: 'fantasy' | 'modern' | 'cyberpunk' | 'survival' | 'detective' | 'horror' | 'magic';
  weightKg: number;
  value: number;
  power?: number;
  defense?: number;
  healAmount?: number;
  lore: string;
}
export function parseItemNameAndQty(raw: string): { name: string; quantity: number } {
  if (!raw || typeof raw !== 'string') return { name: '', quantity: 1 };
  let trimmed = raw.trim();
  const suffixMatch = trimmed.match(/^(.*?)(?:\s*[\(\[]?\s*[xхXХ]\s*(\d+)\s*[\)\]]?)$/i);
  if (suffixMatch && suffixMatch[1].trim()) {
    const qty = parseInt(suffixMatch[2], 10);
    return {
      name: suffixMatch[1].trim(),
      quantity: isNaN(qty) || qty < 1 ? 1 : qty,
    };
  }
  const prefixMatch = trimmed.match(/^(\d+)\s*[xхXХ]\s*(.*?)$/i);
  if (prefixMatch && prefixMatch[2].trim()) {
    const qty = parseInt(prefixMatch[1], 10);
    return {
      name: prefixMatch[2].trim(),
      quantity: isNaN(qty) || qty < 1 ? 1 : qty,
    };
  }
  return { name: trimmed, quantity: 1 };
}
export function formatItemWithQty(name: string, quantity: number): string {
  const cleanName = name.trim();
  if (quantity <= 1) return cleanName;
  return `${cleanName} x${quantity}`;
}


export function categorizeItem(name: string): ItemCategory {
  const lower = name.toLowerCase();

  if (
    /(dossier|crime scene|fingerprint|blood sample|torn photo|audio recording|tape recording|voice recorder|case file|confession|autopsy|surveillance|улик|досье|отпечат|образец крови|аудиозапис|диктофон|материалы дела|протокол|вскрыти)/i.test(
      lower
    )
  ) {
    return 'clue';
  }

  if (
    /(smartphone|phone|smartwatch|smart watch|tablet|gadget|earbuds|headphones|cyberdeck|datashard|neural|subdermal|cyberware|implant|augment|optical camo|biometric|nanite|holoprojector|hologram|drone|emp grenade|smart gun|cyberarm|cyberoptic|смартфон|телефон|наушники|гаджет|киберимплант|нейроинтерфейс|датапад|чип|оптический камуфляж|наниты|голограмм|дрон|кибердека)/i.test(
      lower
    )
  ) {
    return 'tech';
  }

  if (
    /(swiss army knife|multi-tool|multitool|lockpick|torch|flashlight|lantern|lighter|matchbox|matches|rope|hook|compass|binoculars|magnifying glass|hammer and chisel|repair kit|wirecutter|screwdriver|wrench|crowbar|batteries|tinderbox|tent|sleeping bag|scrap metal|timber|iron ore|швейцарский нож|мультитул|отмычк|фонар|зажигалка|спичк|веревк|крюк|компас|бинокль|лупа|ремонтный набор|палатк|спальник|инструмент|металлолом)/i.test(
      lower
    )
  ) {
    return 'tool';
  }

  if (
    /(scroll|grimoire|spellbook|tome of|incantation|rune of|glyph|enchantment|magic circle|свиток|гримуар|книга заклинаний|фолиант|руна|глиф)/i.test(
      lower
    )
  ) {
    return 'scroll';
  }

  if (
    /(potion|elixir|draught|brew|vial|tonic|antidote|stimpack|stim|syrup|ointment|salve|alchemical|medkit|first aid|bandage|pill|pills|tablet|aspirin|antibiotic|зелье|эликсир|настойка|флакон|колба|противоядие|стимулятор|мазь|бальзам|аптечка|бинт|таблетк|аспирин|антибиотик|лекарств)/i.test(
      lower
    )
  ) {
    return 'potion';
  }

  if (
    /(bento|bread|meat|steak|cheese|apple|berry|berries|fruit|ramen|soup|stew|meal|dinner|sandwich|burger|canned|ration|snack|cookie|cake|chocolate|\bbar\b|energy bar|protein bar|water|tea|coffee|wine|beer|ale|juice|soda|whiskey|vodka|cocktail|еда|бенто|хлеб|мясо|стейк|сыр|яблоко|ягод|фрукт|рамен|суп|рагу|обед|бутерброд|сэндвич|консерв|паек|паёк|батончик|шоколад|вода|чай|кофе|вино|пиво|сок|лимонад|виски)/i.test(
      lower
    )
  ) {
    return 'food';
  }

  if (
    /(key|keycard|passcode|\bpass\b|badge|id card|credential|license|permit|letter|note|notebook|journal|diary|contract|blueprint|schematic|token|seal|insignia|emblem|crest|relic|ключ|ключ-карта|пропуск|значок|удостоверение|лицензия|письмо|записка|карта|журнал|дневник|блокнот|документ|контракт|чертеж|чертёж|печать|эмблема|реликвия)/i.test(
      lower
    )
  ) {
    return 'key';
  }

  if (
    /(sword|blade|dagger|knife|axe|mace|hammer|spear|polearm|lance|bow|crossbow|arrow|arrows|quiver|staff|stave|wand|scepter|orb|pistol|revolver|gun|rifle|shotgun|blaster|katana|rapier|scythe|saber|glaive|halberd|whip|flail|club|\bbat\b|knuckles|firearm|cannon|launcher|weapon|нож|меч|клинок|кинжал|топор|булава|молот|копье|копьё|лук|арбалет|стрел|посох|палочка|пистолет|револьвер|ружье|ружьё|винтовка|дробовик|бластер|катана|рапира|коса|сабля|бита|кастет|оружие)/i.test(
      lower
    )
  ) {
    return 'weapon';
  }

  if (
    /(plate armor|cuirass|chainmail|hauberk|shield|buckler|greatshield|helmet|helm|chestplate|greaves|gauntlets|exoskeleton|heavy armor|броня|доспех|щит|барклер|тяжелый шлем|нагрудник|поножи|кольчуг|лат|экзоскелет)/i.test(
      lower
    )
  ) {
    return 'armor';
  }

  if (
    /(robe|cloak|cape|jacket|coat|hood|hat|\bvest\b|tunic|dress|suit|uniform|hoodie|shirt|pants|boots|shoes|sneakers|ring|amulet|necklace|pendant|bracelet|bracer|belt|gloves|scarf|choker|visor|goggles|glasses|earrings|мантия|плащ|куртка|пальто|капюшон|шляпа|жилет|туника|платье|костюм|форма|толстовка|рубашк|штаны|брюки|ботинк|сапог|кроссовк|кольцо|амулет|ожерелье|кулон|браслет|пояс|перчатк|шарф|чокер|очки|серьги)/i.test(
      lower
    )
  ) {
    return 'apparel';
  }

  if (
    /(gold|silver|platinum|coin|coins|credits|eddies|cash|dollar|ruble|gem|gems|diamond|ruby|sapphire|emerald|amethyst|topaz|pearl|crystal|ingot|nugget|treasure|chalice|crown|tiara|золот|серебр|платин|монет|кредит|деньги|доллар|рубл|драгоцен|алмаз|рубин|сапфир|изумруд|аметист|топаз|жемчуг|кристалл|слиток|сокровище|кубок|корона|тиара)/i.test(
      lower
    )
  ) {
    return 'valuable';
  }

  if (
    /(lockpick|torch|lantern|lighter|matchbox|matches|rope|hook|compass|binoculars|magnifying glass|hammer and chisel|repair kit|wirecutter|tinderbox|tent|sleeping bag|scrap metal|timber|iron ore|отмычк|фонар|зажигалка|спичк|веревк|крюк|компас|бинокль|лупа|ремонтный набор|палатк|спальник|инструмент|металлолом)/i.test(
      lower
    )
  ) {
    return 'tool';
  }

  return 'misc';
}


export function determineRarity(name: string): ItemRarity {
  const lower = name.toLowerCase();

  if (
    /(legendary|mythic|divine|ancient|godly|excalibur|celestial|cosmic|dragon|archangel|void|primordial|artifact|infinity|legend|божествен|древн|мифическ|легендарн|первозданн|драконь|артефакт)/i.test(
      lower
    )
  ) {
    return 'legendary';
  }

  if (
    /(epic|enchanted|masterwork|royal|demonic|sacred|obsidian|shadow|arcane|titanium|nano|cyberware|quantum|heroic|эпическ|зачарован|мастерск|королевск|демоническ|священн|обсидиан|тайны|арканн|титанов)/i.test(
      lower
    )
  ) {
    return 'epic';
  }

  if (
    /(rare|silver|steel|magic|enhanced|crystal|military|plasma|laser|reinforced|radiant|quality|superior|редк|серебрян|стальн|магическ|усиленн|кристал|военн|плазмен|лазерн|укреплен)/i.test(
      lower
    )
  ) {
    return 'rare';
  }

  if (
    /(uncommon|iron|leather|hardened|brass|fine|sturdy|crafted|bronze|copper|необычн|железн|кожан|закален|латун|прочн|бронзов|медн)/i.test(
      lower
    )
  ) {
    return 'uncommon';
  }

  return 'common';
}


export function estimateItemStats(
  name: string,
  category: ItemCategory,
  rarity: ItemRarity
): ItemStats {
  const rarityMultiplier =
    rarity === 'legendary' ? 4.5 : rarity === 'epic' ? 3.0 : rarity === 'rare' ? 2.0 : rarity === 'uncommon' ? 1.4 : 1.0;

  let power: number | undefined;
  let defense: number | undefined;
  let healAmount: number | undefined;
  let weightKg = 0.5;
  let goldValue = Math.round(10 * rarityMultiplier);

  if (category === 'weapon') {
    const basePower = /(great|heavy|cannon|launcher|two-handed)/i.test(name) ? 26 : /(dagger|knife|wand)/i.test(name) ? 12 : 18;
    power = Math.round(basePower * rarityMultiplier);
    weightKg = /(dagger|wand|knife|pistol)/i.test(name) ? 0.8 : /(great|hammer|cannon|axe)/i.test(name) ? 4.8 : 2.4;
    goldValue = Math.round(40 * rarityMultiplier);
  } else if (category === 'armor') {
    const baseDef = /(shield|plate|cuirass|exoskeleton)/i.test(name) ? 22 : 14;
    defense = Math.round(baseDef * rarityMultiplier);
    weightKg = /(plate|cuirass|exoskeleton|shield)/i.test(name) ? 6.5 : 2.5;
    goldValue = Math.round(45 * rarityMultiplier);
  } else if (category === 'apparel') {
    defense = Math.round(5 * rarityMultiplier);
    weightKg = /(ring|amulet|pendant|earring)/i.test(name) ? 0.05 : 1.2;
    goldValue = Math.round(25 * rarityMultiplier);
  } else if (category === 'potion') {
    healAmount = Math.round(30 * rarityMultiplier);
    weightKg = 0.3;
    goldValue = Math.round(15 * rarityMultiplier);
  } else if (category === 'food') {
    healAmount = Math.round(15 * rarityMultiplier);
    weightKg = 0.4;
    goldValue = Math.round(8 * rarityMultiplier);
  } else if (category === 'scroll') {
    power = Math.round(20 * rarityMultiplier);
    weightKg = 0.1;
    goldValue = Math.round(35 * rarityMultiplier);
  } else if (category === 'tech') {
    power = Math.round(15 * rarityMultiplier);
    defense = Math.round(10 * rarityMultiplier);
    weightKg = 0.6;
    goldValue = Math.round(80 * rarityMultiplier);
  } else if (category === 'valuable') {
    weightKg = 0.2;
    goldValue = Math.round(160 * rarityMultiplier);
  } else if (category === 'tool') {
    weightKg = 1.0;
    goldValue = Math.round(18 * rarityMultiplier);
  } else if (category === 'clue' || category === 'key') {
    weightKg = 0.1;
    goldValue = 0;
  }

  return { power, defense, healAmount, weightKg, goldValue };
}


export function generateItemLore(name: string, category: ItemCategory, rarity: ItemRarity): string {
  const rarityAdj =
    rarity === 'legendary'
      ? 'A legendary, masterfully crafted artifact radiating ancient power.'
      : rarity === 'epic'
      ? 'An exquisite, high-tier piece exhibiting remarkable craftsmanship.'
      : rarity === 'rare'
      ? 'A well-made, dependable item favored by seasoned adventurers.'
      : rarity === 'uncommon'
      ? 'A sturdy, quality item in good condition.'
      : 'A standard item showing ordinary wear and tear.';

  const typeDesc =
    category === 'weapon'
      ? 'Ready for combat or self-defense.'
      : category === 'armor'
      ? 'Provides formidable protection against incoming hazards and blows.'
      : category === 'apparel'
      ? 'Comfortable everyday wear or stylish enchanted accessory.'
      : category === 'potion'
      ? 'Brewed with potent ingredients to restore vitality or grant magical effects.'
      : category === 'food'
      ? 'Delicious and nourishing sustenance that staves off hunger.'
      : category === 'scroll'
      ? 'Inscribed with arcane incantations ready to unleash powerful spells.'
      : category === 'tech'
      ? 'Advanced cybernetic or electronic apparatus operating on cutting-edge circuitry.'
      : category === 'clue'
      ? 'A vital piece of investigative evidence shedding light on mysteries.'
      : category === 'key'
      ? 'An essential key or authorization required for unlocking sealed doors and areas.'
      : category === 'valuable'
      ? 'Highly prized by merchants and collectors alike.'
      : category === 'tool'
      ? 'A practical utility tool indispensable during wilderness travel and repair.'
      : 'A practical curiosity kept in one\'s belongings.';

  return `${name}. ${rarityAdj} ${typeDesc}`;
}


export function parseItemCondition(rawName: string): { cleanName: string; condition?: ItemConditionInfo } {
  if (!rawName || typeof rawName !== 'string') return { cleanName: '' };

  let text = rawName.trim();

  const chargeMatch = text.match(/[\(\[]\s*(?:заряд|charge|battery|аккумулятор|energy|энергия)?\s*(\d{1,3})\s*%\s*(?:заряд|charge|ammo|патронов)?\s*[\)\]]/i);
  if (chargeMatch) {
    const pct = Math.min(100, Math.max(0, parseInt(chargeMatch[1], 10)));
    const cleanName = text.replace(chargeMatch[0], '').trim();
    let badgeColor = 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
    if (pct <= 20) {
      badgeColor = 'text-rose-400 bg-rose-500/10 border-rose-500/30';
    } else if (pct <= 50) {
      badgeColor = 'text-amber-400 bg-amber-500/10 border-amber-500/30';
    }
    return {
      cleanName: cleanName || text,
      condition: {
        rawModifier: chargeMatch[0],
        label: `⚡ ${pct}%`,
        type: 'charge',
        multiplier: pct > 0 ? (pct >= 50 ? 1.0 : 0.8) : 0.2,
        chargePercent: pct,
        badgeColor,
      },
    };
  }

  const bracketMatch = text.match(/[\(\[]\s*([a-zA-Zа-яА-ЯёЁ\s\-]+?)\s*[\)\]]/);
  if (bracketMatch) {
    const rawTag = bracketMatch[1].trim();
    const tagLower = rawTag.toLowerCase();

    if (/(заточен|освящен|освящён|зачарован|мастерск|идеальн|усилен|превосходн|sharpened|enchanted|blessed|masterwork|pristine|flawless|reinforced|fine|superior)/i.test(tagLower)) {
      const cleanName = text.replace(bracketMatch[0], '').trim();
      return {
        cleanName: cleanName || text,
        condition: {
          rawModifier: rawTag,
          label: rawTag.charAt(0).toUpperCase() + rawTag.slice(1),
          type: 'positive',
          multiplier: 1.35,
          badgeColor: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
        },
      };
    }

    if (/(поврежден|повреждён|сломан|ржав|поношен|треснут|отсыревш|туп|проклят|разбит|грязн|damaged|broken|rusty|worn|cracked|soaked|dull|cursed|battered|dirty|empty|пустой)/i.test(tagLower)) {
      const cleanName = text.replace(bracketMatch[0], '').trim();
      return {
        cleanName: cleanName || text,
        condition: {
          rawModifier: rawTag,
          label: rawTag.charAt(0).toUpperCase() + rawTag.slice(1),
          type: 'negative',
          multiplier: 0.65,
          badgeColor: 'text-rose-400 bg-rose-500/10 border-rose-500/30',
        },
      };
    }
  }

  const prefixAdjMatch = text.match(/^(Ржавый|Ржавая|Ржавое|Повреждённый|Поврежденный|Повреждённая|Поврежденная|Сломанный|Сломанная|Заточенный|Заточенная|Освящённый|Освященный|Зачарованный|Зачарованная|Мастерский|Мастерская|Проклятый|Проклятая|Поношенный|Поношенная|Rusty|Damaged|Broken|Sharpened|Enchanted|Blessed|Masterwork|Cursed|Worn)\s+(.+)$/i);
  if (prefixAdjMatch) {
    const adj = prefixAdjMatch[1].trim();
    const restName = prefixAdjMatch[2].trim();
    const adjLower = adj.toLowerCase();

    if (/(заточен|освящен|освящён|зачарован|мастерск|sharpened|enchanted|blessed|masterwork)/i.test(adjLower)) {
      return {
        cleanName: restName,
        condition: {
          rawModifier: adj,
          label: adj.charAt(0).toUpperCase() + adj.slice(1),
          type: 'positive',
          multiplier: 1.3,
          badgeColor: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
        },
      };
    }

    if (/(ржав|поврежден|повреждён|сломан|поношен|проклят|rusty|damaged|broken|worn|cursed)/i.test(adjLower)) {
      return {
        cleanName: restName,
        condition: {
          rawModifier: adj,
          label: adj.charAt(0).toUpperCase() + adj.slice(1),
          type: 'negative',
          multiplier: 0.65,
          badgeColor: 'text-rose-400 bg-rose-500/10 border-rose-500/30',
        },
      };
    }
  }

  return { cleanName: text };
}


export function analyzeItem(
  raw: string,
  equippedWeapon?: string,
  equippedArmor?: string,
  equippedApparel?: string,
  equippedTech?: string
): AnalyzedItem {
  const { name: rawName, quantity } = parseItemNameAndQty(raw);
  const { cleanName: baseName, condition } = parseItemCondition(rawName);

  const customMeta = getCustomItemMetadata(baseName) || getCustomItemMetadata(rawName);

  const category = customMeta?.category || categorizeItem(baseName);
  const rarity = customMeta?.rarity || determineRarity(baseName);
  const baseStats = estimateItemStats(baseName, category, rarity);

  const mult = condition?.multiplier ?? 1.0;
  const estimatedStats: ItemStats = {
    power: customMeta?.power !== undefined ? customMeta.power : (baseStats.power !== undefined ? Math.round(baseStats.power * mult) : undefined),
    defense: customMeta?.defense !== undefined ? customMeta.defense : (baseStats.defense !== undefined ? Math.round(baseStats.defense * mult) : undefined),
    healAmount: customMeta?.healAmount !== undefined ? customMeta.healAmount : (baseStats.healAmount !== undefined ? Math.round(baseStats.healAmount * mult) : undefined),
    weightKg: customMeta?.weightKg !== undefined ? customMeta.weightKg : baseStats.weightKg,
    goldValue: customMeta?.goldValue !== undefined ? customMeta.goldValue : Math.round(baseStats.goldValue * mult),
  };

  const lore = customMeta?.lore || generateItemLore(baseName, category, rarity);

  let isEquipped = false;
  let equippedSlot: 'weapon' | 'armor' | 'apparel' | 'tech' | undefined;

  const cleanLower = baseName.toLowerCase();
  const rawLower = rawName.toLowerCase();
  const checkEquipped = (slotVal?: string) => {
    if (!slotVal) return false;
    const s = slotVal.toLowerCase();
    return s.includes(cleanLower) || cleanLower.includes(s) || s.includes(rawLower) || rawLower.includes(s);
  };

  if (checkEquipped(equippedWeapon)) {
    isEquipped = true;
    equippedSlot = 'weapon';
  } else if (checkEquipped(equippedArmor)) {
    isEquipped = true;
    equippedSlot = 'armor';
  } else if (checkEquipped(equippedApparel)) {
    isEquipped = true;
    equippedSlot = 'apparel';
  } else if (checkEquipped(equippedTech)) {
    isEquipped = true;
    equippedSlot = 'tech';
  }

  const tags: string[] = [category, rarity];
  if (condition) tags.push(condition.label);
  if (isEquipped) tags.push('equipped');

  return {
    id: `item_${Math.abs(hashString(rawName))}`,
    raw,
    name: rawName,
    baseName,
    quantity,
    category,
    rarity,
    condition,
    isEquipped,
    equippedSlot,
    estimatedStats,
    tags,
    lore,
  };
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}


export function addItemToList(list: string[], itemToAdd: string, qtyToAdd = 1): string[] {
  const { name: targetName, quantity: parsedQty } = parseItemNameAndQty(itemToAdd);
  const totalToAdd = Math.max(1, qtyToAdd * parsedQty);
  const targetLower = targetName.toLowerCase();

  const nextList = [...list];
  const existingIdx = nextList.findIndex((it) => parseItemNameAndQty(it).name.toLowerCase() === targetLower);

  if (existingIdx >= 0) {
    const existing = parseItemNameAndQty(nextList[existingIdx]);
    const newQty = existing.quantity + totalToAdd;
    nextList[existingIdx] = formatItemWithQty(existing.name, newQty);
  } else {
    nextList.push(formatItemWithQty(targetName, totalToAdd));
  }

  return nextList;
}


export function removeItemFromList(list: string[], itemToRemove: string, qtyToRemove = 1): string[] {
  const { name: targetName, quantity: parsedQty } = parseItemNameAndQty(itemToRemove);
  const totalToRemove = Math.max(1, qtyToRemove * parsedQty);
  const targetLower = targetName.toLowerCase();

  const nextList = [...list];
  const existingIdx = nextList.findIndex((it) => parseItemNameAndQty(it).name.toLowerCase() === targetLower);

  if (existingIdx >= 0) {
    const existing = parseItemNameAndQty(nextList[existingIdx]);
    const newQty = existing.quantity - totalToRemove;
    if (newQty <= 0) {
      nextList.splice(existingIdx, 1);
    } else {
      nextList[existingIdx] = formatItemWithQty(existing.name, newQty);
    }
  }

  return nextList;
}


export function calculateTotalWeightKg(items: AnalyzedItem[]): number {
  let total = 0;
  for (const it of items) {
    const unitWeight = it.estimatedStats?.weightKg ?? 0.5;
    total += unitWeight * it.quantity;
  }
  return Math.round(total * 10) / 10;
}


export const PRESET_ITEM_CATALOG: CatalogItemTemplate[] = [
  { name: 'Steel Longsword', category: 'weapon', rarity: 'uncommon', genre: 'fantasy', weightKg: 2.2, value: 50, power: 18, lore: 'A finely balanced double-edged steel longsword.' },
  { name: 'Mithril Dagger', category: 'weapon', rarity: 'rare', genre: 'fantasy', weightKg: 0.6, value: 120, power: 22, lore: 'Forged from lightweight glowing mithril ore.' },
  { name: 'Knight Cuirass', category: 'armor', rarity: 'uncommon', genre: 'fantasy', weightKg: 6.0, value: 85, defense: 20, lore: 'Polished steel chestplate bearing the crest of the royal guard.' },
  { name: 'Healing Potion', category: 'potion', rarity: 'common', genre: 'fantasy', weightKg: 0.3, value: 20, healAmount: 30, lore: 'Red bubbling potion that rapidly knits wounds.' },
  { name: 'Mana Elixir', category: 'potion', rarity: 'uncommon', genre: 'fantasy', weightKg: 0.3, value: 35, healAmount: 40, lore: 'Shimmering azure liquid that replenishes mystical reserves.' },
  { name: 'Teleportation Scroll', category: 'scroll', rarity: 'rare', genre: 'fantasy', weightKg: 0.1, value: 90, lore: 'Single-use arcane parchment warping the caster to safety.' },
  { name: 'Ancient Dungeon Key', category: 'key', rarity: 'uncommon', genre: 'fantasy', weightKg: 0.2, value: 0, lore: 'Ornate rusted iron key inscribed with runes.' },
  { name: 'Flawless Ruby', category: 'valuable', rarity: 'epic', genre: 'fantasy', weightKg: 0.1, value: 350, lore: 'Deep crimson gemstone sparkling with inner fire.' },

  { name: 'Smartphone', category: 'tech', rarity: 'common', genre: 'modern', weightKg: 0.2, value: 600, lore: 'Latest flagship smartphone with messenger, maps, and camera.' },
  { name: 'Leather Wallet', category: 'apparel', rarity: 'common', genre: 'modern', weightKg: 0.15, value: 40, lore: 'Pocket wallet containing cash, ID, and bank cards.' },
  { name: 'Apartment Keys', category: 'key', rarity: 'common', genre: 'modern', weightKg: 0.1, value: 0, lore: 'Keyring with front door key, mailbox key, and intercom fob.' },
  { name: 'Wireless Earbuds', category: 'tech', rarity: 'uncommon', genre: 'modern', weightKg: 0.08, value: 120, lore: 'Noise-canceling Bluetooth earbuds in a compact charging case.' },
  { name: 'Stainless Thermos', category: 'food', rarity: 'common', genre: 'modern', weightKg: 0.5, value: 25, healAmount: 15, lore: 'Filled with piping hot brewed coffee or green tea.' },
  { name: 'Energy Bar', category: 'food', rarity: 'common', genre: 'modern', weightKg: 0.08, value: 4, healAmount: 10, lore: 'High-protein chocolate oat bar.' },
  { name: 'Swiss Army Knife', category: 'tool', rarity: 'uncommon', genre: 'modern', weightKg: 0.2, value: 45, power: 8, lore: 'Multi-tool with blades, screwdriver, scissors, and bottle opener.' },
  { name: 'Bandage Kit', category: 'potion', rarity: 'common', genre: 'modern', weightKg: 0.2, value: 15, healAmount: 20, lore: 'Sterile gauze, antiseptic wipes, and adhesive plaster.' },

  { name: 'Smart Pistol (Auto-Lock)', category: 'weapon', rarity: 'rare', genre: 'cyberpunk', weightKg: 1.1, value: 850, power: 28, lore: 'Fires micro-guided munitions tracking cybernetic targets.' },
  { name: 'Monomolecular Katana', category: 'weapon', rarity: 'epic', genre: 'cyberpunk', weightKg: 1.4, value: 1400, power: 42, lore: 'High-frequency blade capable of slicing through vehicle armor.' },
  { name: 'Subdermal Armor Mk IV', category: 'tech', rarity: 'rare', genre: 'cyberpunk', weightKg: 3.5, value: 1200, defense: 35, lore: 'Titanium weave implanted directly under the skin.' },
  { name: 'Encrypted Datashard', category: 'clue', rarity: 'uncommon', genre: 'cyberpunk', weightKg: 0.05, value: 200, lore: 'Contains classified megacorporation research files.' },
  { name: 'Combat Stimpack', category: 'potion', rarity: 'uncommon', genre: 'cyberpunk', weightKg: 0.25, value: 75, healAmount: 50, lore: 'Adrenaline and synthetic platelets injector.' },
  { name: 'Cyberdeck (Onyx OS)', category: 'tech', rarity: 'epic', genre: 'cyberpunk', weightKg: 1.8, value: 2200, power: 30, lore: 'Top-of-the-line military hacking rig.' },
  { name: 'Trauma Team Gold Card', category: 'key', rarity: 'legendary', genre: 'cyberpunk', weightKg: 0.05, value: 5000, lore: 'Guarantees armed medical aerodyne extraction within 3 minutes.' },

  { name: 'Baseball Bat with Nails', category: 'weapon', rarity: 'common', genre: 'survival', weightKg: 1.5, value: 15, power: 14, lore: 'Improvised brutal melee weapon.' },
  { name: 'Sawed-off Shotgun', category: 'weapon', rarity: 'rare', genre: 'survival', weightKg: 2.8, value: 300, power: 38, lore: 'Double-barrel devastating close-range firearm.' },
  { name: 'Canned Beef Ration', category: 'food', rarity: 'common', genre: 'survival', weightKg: 0.45, value: 12, healAmount: 25, lore: 'High-calorie non-perishable canned food.' },
  { name: 'Water Filter Bottle', category: 'tool', rarity: 'uncommon', genre: 'survival', weightKg: 0.6, value: 45, healAmount: 15, lore: 'Purifies contaminated river or rain water into clean drinking water.' },
  { name: 'Antiviral Injector', category: 'potion', rarity: 'rare', genre: 'survival', weightKg: 0.2, value: 250, healAmount: 60, lore: 'Halts viral replication in early infection stages.' },
  { name: 'Heavy Duty Gas Mask', category: 'apparel', rarity: 'uncommon', genre: 'survival', weightKg: 0.8, value: 65, defense: 10, lore: 'Protects respiratory system from airborne spores and biohazards.' },
  { name: 'Flashlight & Batteries', category: 'tool', rarity: 'common', genre: 'survival', weightKg: 0.4, value: 20, lore: 'High-lumen LED torch piercing dark infested corridors.' },

  { name: 'Snub-Nosed .38 Revolver', category: 'weapon', rarity: 'uncommon', genre: 'detective', weightKg: 0.9, value: 180, power: 22, lore: 'Reliable six-shot steel revolver carried in a shoulder holster.' },
  { name: 'Detective Badge & License', category: 'key', rarity: 'uncommon', genre: 'detective', weightKg: 0.1, value: 0, lore: 'Official licensed private investigator badge.' },
  { name: 'Leather Investigation Notebook', category: 'clue', rarity: 'common', genre: 'detective', weightKg: 0.2, value: 10, lore: 'Filled with handwriting notes, victim timelines, and suspect alibis.' },
  { name: 'Magnifying Glass', category: 'tool', rarity: 'common', genre: 'detective', weightKg: 0.25, value: 25, lore: 'Optical glass used for examining micro-fibers and crime scene residue.' },
  { name: 'Torn Crime Scene Photo', category: 'clue', rarity: 'rare', genre: 'detective', weightKg: 0.05, value: 0, lore: 'Crucial photographic evidence showing the suspect at midnight.' },
  { name: 'Silver Hip Flask', category: 'food', rarity: 'uncommon', genre: 'detective', weightKg: 0.35, value: 50, healAmount: 10, lore: 'Engraved flask filled with aged bourbon.' },

  { name: 'Kerosene Lantern', category: 'tool', rarity: 'uncommon', genre: 'horror', weightKg: 1.2, value: 30, lore: 'Flickering yellow light that keeps creeping darkness and terror at bay.' },
  { name: 'Matchbox (5 matches)', category: 'tool', rarity: 'common', genre: 'horror', weightKg: 0.05, value: 5, lore: 'Sulfur matches. Handle with care; drafts easily blow them out.' },
  { name: 'Torn Occult Diary Page', category: 'clue', rarity: 'rare', genre: 'horror', weightKg: 0.05, value: 0, lore: 'Frantic scrawls describing voices behind the walls.' },
  { name: 'Silver Pocket Mirror', category: 'tool', rarity: 'uncommon', genre: 'horror', weightKg: 0.15, value: 40, lore: 'Used to check around corners without exposing oneself.' },
  { name: 'Salt Pouch (Warding)', category: 'potion', rarity: 'uncommon', genre: 'horror', weightKg: 0.3, value: 20, lore: 'Purified mineral salt forming protective barrier lines.' },

  { name: 'Oak Wand with Core', category: 'weapon', rarity: 'uncommon', genre: 'magic', weightKg: 0.3, value: 110, power: 20, lore: 'Carved polished oak channeling elemental sparks.' },
  { name: 'Archmage Silk Robe', category: 'apparel', rarity: 'rare', genre: 'magic', weightKg: 1.5, value: 240, defense: 18, lore: 'Woven with enchanted silver thread deflecting hexes.' },
  { name: 'Spellbook of Arcane Arts', category: 'scroll', rarity: 'rare', genre: 'magic', weightKg: 1.8, value: 300, power: 25, lore: 'Contains incantations for barriers, fireballs, and light.' },
  { name: 'Mana Crystal (Charged)', category: 'potion', rarity: 'uncommon', genre: 'magic', weightKg: 0.2, value: 60, healAmount: 50, lore: 'Glows with stored magical energy.' },
  { name: 'Academy Gold Crest', category: 'key', rarity: 'uncommon', genre: 'magic', weightKg: 0.1, value: 0, lore: 'Grants access to the Grand Library and high alchemy labs.' },
];
