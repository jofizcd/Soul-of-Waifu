import { resolveAvatarUrl } from '../../utils/avatar';
const NPC_ICON_RULES: Array<{ re: RegExp; icon: string }> = [
  { re: /страж|охран|воин|солдат|рыцар|паладин|guard|soldier|warrior|knight|paladin|sentinel|watchman/i, icon: 'app/gui/icons/npc/guard.png' },
  { re: /торгов|купец|лавочник|продавец|барыга|диллер|травник|merchant|trader|shopkeeper|vendor|dealer|peddler/i, icon: 'app/gui/icons/npc/merchant.png' },
  { re: /трактир|бармен|таверн|хозяин|корчмар|innkeeper|bartender|tavern|host|barkeep/i, icon: 'app/gui/icons/npc/innkeeper.png' },
  { re: /дворян|знать|лорд|барон|герцог|корол|цар|принц|император|аристократ|noble|lord|baron|duke|king|prince|emperor|aristocrat/i, icon: 'app/gui/icons/npc/noble.png' },
  { re: /мудрец|маг|колдун|чародей|волшебник|учен|жрец|монах|алхимик|sage|mage|wizard|sorcerer|scholar|priest|monk|alchemist|cleric/i, icon: 'app/gui/icons/npc/sage.png' },
  { re: /злодей|бандит|разбойник|вор|убийц|ассасин|наемник|культист|пират|villain|bandit|rogue|thief|assassin|cultist|mercenary|pirate|enemy/i, icon: 'app/gui/icons/npc/villain.png' },
  { re: /монстр|чудовищ|существ|зверь|дракон|гоблин|орк|нечист|демон|creature|monster|beast|dragon|goblin|orc|demon|undead|wolf|animal/i, icon: 'app/gui/icons/npc/creature.png' },
];
export function getNpcIcon(archetype?: string | null, name?: string | null): string {
  const arch = (archetype || '').trim().toLowerCase();
  const nm = (name || '').trim().toLowerCase();
  if (!arch && !nm) {
    return resolveAvatarUrl('app/gui/icons/npc/citizen.png');
  }
  for (const rule of NPC_ICON_RULES) {
    if (arch && rule.re.test(arch)) return resolveAvatarUrl(rule.icon);
  }
  for (const rule of NPC_ICON_RULES) {
    if (nm && rule.re.test(nm)) return resolveAvatarUrl(rule.icon);
  }
  return resolveAvatarUrl('app/gui/icons/npc/citizen.png');
}
export function getStageItemIcon(item?: { name?: string | null; category?: string | null } | null): string {
  if (!item) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/box.svg');
  }
  const name = (item.name || '').toLowerCase();
  const cat = (item.category || '').toLowerCase();
  if (/ключ|отмычк|замок|key|lock|pick|padlock/i.test(name)) {
    if (/замок|висяч/i.test(name)) return resolveAvatarUrl('app/gui/icons/soul_stage/padlock.svg');
    return resolveAvatarUrl('app/gui/icons/soul_stage/key.svg');
  }
  if (/карт[аые]|атлас|план местност|map|chart|atlas/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/map.svg');
  }
  if (/компас|compass/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/compass.svg');
  }
  if (/глобус|мир|world/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/world.svg');
  }
  if (/книг|том|гримуар|book|grimoire|tome/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/book.svg');
  }
  if (/дневник|блокнот|записн|журнал|journal|notebook|diary/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/notebook.svg');
  }
  if (/послани|письм|свиток|записк|документ|грамот|бумаг|лист|letter|message|scroll|note|document|paper|parchment/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/document.svg');
  }
  if (/зель|эликсир|снадобь|настойк|флакон|колб|potion|elixir|brew|flask|vial/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/potion.svg');
  }
  if (/таблет|пилюл|лекарств|бинты|аптечк|медикамент|pill|tablet|medicine|medkit|bandage/i.test(name)) {
    if (/пилюл|таблет/i.test(name)) return resolveAvatarUrl('app/gui/icons/soul_stage/pill.svg');
    return resolveAvatarUrl('app/gui/icons/soul_stage/medicine-pills.svg');
  }
  if (/ед[аы]|хлеб|мясо|сыр|паек|яблоко|провизи|фрукт|food|bread|meat|cheese|ration|apple|meal/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/food.svg');
  }
  if (/вод[аы]|напиток|сок|вино|эль|бурдюк|water|drink|juice|wine|ale|flask_water/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/water.svg');
  }
  if (/лук|арбалет|стрел|колчан|bow|crossbow|arrow|quiver/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/bow.svg');
  }
  if (/топор|секир|колун|axe|hatchet|battleaxe/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/axe.svg');
  }
  if (/копь|пик[ае]|алебард|трезуб|гарпун|spear|pike|halberd|trident|lance/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/spear.svg');
  }
  if (/пистолет|револьвер|ружь|винтовк|автомат|мушкет|дробовик|gun|pistol|rifle|revolver|musket|shotgun/i.test(name)) {
    if (/ружь|винтовк|мушкет|rifle/i.test(name)) return resolveAvatarUrl('app/gui/icons/soul_stage/rifle.svg');
    return resolveAvatarUrl('app/gui/icons/soul_stage/pistol.svg');
  }
  if (/меч|клинок|кинжал|нож|сабл|шпаг|рапир|палаш|sword|blade|dagger|knife|saber|rapier/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/sword.svg');
  }
  if (/молот|кувалд|молоток|hammer|mallet/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/hammer.svg');
  }
  if (/инструмент|набор|кусачк|клещ|пила|tool|toolkit|wrench|pliers/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/tools.svg');
  }
  if (/факел|фонар|свеч|ламп|torch|flashlight|lantern|candle/i.test(name)) {
    if (/электрон|фонарик|flashlight/i.test(name)) return resolveAvatarUrl('app/gui/icons/soul_stage/flashlight.svg');
    return resolveAvatarUrl('app/gui/icons/soul_stage/torch.svg');
  }
  if (/веревк|канат|трос|шнур|rope|cord|cable/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/rope.svg');
  }
  if (/телефон|смартфон|кпк|phone|smartphone/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/smartphone.svg');
  }
  if (/раци|радио|приемник|radio|walkie/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/pocket-radio.svg');
  }
  if (/слиток|золотой слиток|gold bar|ingot|bar/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/gold-bar.svg');
  }
  if (/монет|золот|серебр|купюр|рубл|доллар|деньг|валют|coin|gold|silver|money|cash|currency/i.test(name)) {
    if (/купюр|бумажн|деньг|money/i.test(name)) return resolveAvatarUrl('app/gui/icons/soul_stage/money.svg');
    return resolveAvatarUrl('app/gui/icons/soul_stage/coins.svg');
  }
  if (/сумк|рюкзак|мешок|торб|кошель|bag|backpack|pouch|sack/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/bag.svg');
  }
  if (/сундук|ящик|шкатулк|коробк|ларчик|chest|box|crate|case/i.test(name)) {
    return resolveAvatarUrl('app/gui/icons/soul_stage/box.svg');
  }
  switch (cat) {
    case 'weapon':
      return resolveAvatarUrl('app/gui/icons/soul_stage/sword.svg');
    case 'armor':
      return resolveAvatarUrl('app/gui/icons/soul_stage/shield.svg');
    case 'consumable':
      return resolveAvatarUrl('app/gui/icons/soul_stage/potion.svg');
    case 'key':
      return resolveAvatarUrl('app/gui/icons/soul_stage/key.svg');
    case 'quest':
      return resolveAvatarUrl('app/gui/icons/soul_stage/document.svg');
    case 'treasure':
      return resolveAvatarUrl('app/gui/icons/soul_stage/coins.svg');
    case 'tool':
      return resolveAvatarUrl('app/gui/icons/soul_stage/tools.svg');
    default:
      return resolveAvatarUrl('app/gui/icons/soul_stage/box.svg');
  }
}
